import {
  createRequestTable,
  decodeFrame,
  encodeFrame,
  type RelayFrame,
  type RelayHeader,
  stripHopHeaders,
} from '../../../packages/contracts/src/relay.ts';

interface RelayTransport {
  send(bytes: Uint8Array): void;
  onMessage(handler: (bytes: Uint8Array) => void): () => void;
  close(): void;
  waitForOpen(): Promise<void>;
  waitForClose(): Promise<number>;
}

interface RelayClientOptions {
  targetOrigin: string;
  maxConcurrent?: number;
  forwardedFor?: string;
  fetchImpl?: typeof fetch;
}

interface RelayClient {
  close(): void;
  pending(): number;
}

const textEncoder = new TextEncoder();

function ensureRemoteHeader(headers: RelayHeader[], forwardedFor: string): RelayHeader[] {
  let found = false;
  const out: RelayHeader[] = headers.map(([name, value]) => {
    if (name.toLowerCase() === 'x-forwarded-for') {
      found = true;
      return [name, `${value}, ${forwardedFor}`];
    }
    return [name, value];
  });
  if (!found) {
    out.push(['x-forwarded-for', forwardedFor]);
  }
  return out;
}

function toFetchHeaders(headers: RelayHeader[]): Headers {
  const out = new Headers();
  for (const [name, value] of headers) {
    out.append(name, value);
  }
  return out;
}

function fromFetchHeaders(headers: Headers): RelayHeader[] {
  const raw: RelayHeader[] = [];
  headers.forEach((value, name) => {
    raw.push([name, value]);
  });
  return stripHopHeaders(raw);
}

function createRelayClient(
  transport: Pick<RelayTransport, 'send' | 'onMessage'>,
  options: RelayClientOptions,
): RelayClient {
  const table = createRequestTable<RelayFrame>(options.maxConcurrent ?? 64);
  const forwardedFor = options.forwardedFor ?? 'relay';
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  async function handleReq(frame: Extract<RelayFrame, { t: 'req' }>): Promise<void> {
    const slotId = table.open();
    if (slotId === undefined) {
      transport.send(
        encodeFrame({
          t: 'res',
          id: frame.id,
          status: 503,
          headers: [['content-type', 'text/plain; charset=utf-8']],
          body: textEncoder.encode('relay concurrency limit exceeded'),
        }),
      );
      return;
    }

    let resFrame: RelayFrame = { t: 'res', id: frame.id, status: 502, headers: [] };
    try {
      const cleanHeaders = ensureRemoteHeader(stripHopHeaders(frame.headers), forwardedFor);
      const url = new URL(frame.path, options.targetOrigin).toString();
      const hasBody = frame.body !== undefined && frame.method !== 'GET' && frame.method !== 'HEAD';
      const response = await fetchImpl(url, {
        method: frame.method,
        headers: toFetchHeaders(cleanHeaders),
        ...(hasBody && frame.body ? { body: frame.body as BodyInit } : {}),
        redirect: 'manual',
      });
      const resBody = new Uint8Array(await response.arrayBuffer());
      resFrame = {
        t: 'res',
        id: frame.id,
        status: response.status,
        headers: fromFetchHeaders(response.headers),
        ...(resBody.byteLength > 0 ? { body: resBody } : {}),
      };
    } catch {
      resFrame = {
        t: 'res',
        id: frame.id,
        status: 502,
        headers: [['content-type', 'text/plain; charset=utf-8']],
        body: textEncoder.encode('relay upstream error'),
      };
    } finally {
      table.settle(slotId, resFrame);
    }
    transport.send(encodeFrame(resFrame));
  }

  const unsubscribe = transport.onMessage((bytes) => {
    const frame = decodeFrame(bytes);
    if ('error' in frame) return;
    if (frame.t === 'ping') {
      transport.send(encodeFrame({ t: 'pong' }));
      return;
    }
    if (frame.t === 'req') {
      void handleReq(frame);
    }
  });

  return {
    close: unsubscribe,
    pending: () => table.pending(),
  };
}

export interface ConnectRelayOptions {
  maxConcurrent?: number;
  forwardedFor?: string;
  pingIntervalMs?: number;
  initialBackoffMs?: number;
  maxBackoffMs?: number;
}

export interface RelayConnection {
  close(): void;
  waitForOpen(): Promise<void>;
  waitForClose(): Promise<number>;
}

function buildTunnelUrl(baseUrl: string, roomToken: string): string {
  const parsed = new URL(baseUrl);
  if (parsed.pathname === '' || parsed.pathname === '/') {
    parsed.pathname = '/tunnel';
  }
  parsed.searchParams.set('room', roomToken);
  return parsed.toString();
}

interface WsTransportOptions {
  pingIntervalMs?: number;
  initialBackoffMs?: number;
  maxBackoffMs?: number;
}

function createWsTransport(tunnelUrl: string, options: WsTransportOptions = {}): RelayTransport {
  const pingIntervalMs = options.pingIntervalMs ?? 25_000;
  const initialBackoffMs = options.initialBackoffMs ?? 1_000;
  const maxBackoffMs = options.maxBackoffMs ?? 30_000;

  let closed = false;
  let backoffMs = initialBackoffMs;
  let socket: WebSocket | undefined;
  let pingTimer: ReturnType<typeof setInterval> | undefined;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  const handlers = new Set<(bytes: Uint8Array) => void>();

  let opened = false;
  let resolveOpen: (() => void) | undefined;
  const openPromise = new Promise<void>((resolve) => {
    resolveOpen = resolve;
  });

  let closedCode: number | undefined;
  let resolveClose: ((code: number) => void) | undefined;
  const closePromise = new Promise<number>((resolve) => {
    resolveClose = resolve;
  });

  function clearPing(): void {
    if (pingTimer !== undefined) {
      clearInterval(pingTimer);
      pingTimer = undefined;
    }
  }

  function clearTimers(): void {
    clearPing();
    if (reconnectTimer !== undefined) {
      clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
    }
  }

  function openSocket(): void {
    if (closed) return;
    const ws = new WebSocket(tunnelUrl);
    ws.binaryType = 'arraybuffer';
    socket = ws;

    ws.addEventListener('open', () => {
      backoffMs = initialBackoffMs;
      if (!opened) {
        opened = true;
        resolveOpen?.();
      }
      pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(encodeFrame({ t: 'ping' }));
        }
      }, pingIntervalMs);
    });

    ws.addEventListener('message', (event) => {
      const data = event.data;
      const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data instanceof Uint8Array ? data : undefined;
      if (!bytes) return;
      for (const handler of handlers) {
        handler(bytes);
      }
    });

    ws.addEventListener('close', (event) => {
      clearPing();
      if (closedCode === undefined) {
        closedCode = event.code;
        resolveClose?.(event.code);
      }
      if (closed || event.code === 4401) return;
      const delay = backoffMs;
      backoffMs = Math.min(backoffMs * 2, maxBackoffMs);
      reconnectTimer = setTimeout(openSocket, delay);
    });
  }

  openSocket();

  return {
    send(bytes) {
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(bytes);
      }
    },
    onMessage(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    close() {
      closed = true;
      clearTimers();
      socket?.close();
    },
    waitForOpen: () => openPromise,
    waitForClose: () => closePromise,
  };
}

export function connectRelay(
  url: string,
  roomToken: string,
  localPort: number,
  options: ConnectRelayOptions = {},
): RelayConnection {
  const transport = createWsTransport(buildTunnelUrl(url, roomToken), options);
  const client = createRelayClient(transport, {
    targetOrigin: `http://127.0.0.1:${localPort}`,
    ...(options.maxConcurrent !== undefined ? { maxConcurrent: options.maxConcurrent } : {}),
    ...(options.forwardedFor !== undefined ? { forwardedFor: options.forwardedFor } : {}),
  });

  return {
    close() {
      client.close();
      transport.close();
    },
    waitForOpen: () => transport.waitForOpen(),
    waitForClose: () => transport.waitForClose(),
  };
}
