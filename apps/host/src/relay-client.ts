import {
  decodePipe,
  type E2eChannel,
  encodePipe,
  PIPE_CLOSE,
  PIPE_DATA,
  PIPE_OPEN,
  respond,
} from '../../../packages/contracts/src/e2e.ts';
import { createRelayClient, type RelayClient, type RelayClientOptions, type RelayTransport } from './relay-forward.ts';
import type { RelayIdentity } from './relay-identity.ts';

export interface ConnectRelayOptions {
  maxConcurrent?: number;
  forwardedFor?: string;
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
  initialBackoffMs?: number;
  maxBackoffMs?: number;
}

function createWsTransport(tunnelUrl: string, options: WsTransportOptions = {}): RelayTransport {
  const initialBackoffMs = options.initialBackoffMs ?? 1_000;
  const maxBackoffMs = options.maxBackoffMs ?? 30_000;
  let closed = false;
  let backoffMs = initialBackoffMs;
  let socket: WebSocket | undefined;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  const handlers = new Set<(bytes: Uint8Array) => void>();
  let resolveOpen: (() => void) | undefined;
  const openPromise = new Promise<void>((resolve) => {
    resolveOpen = resolve;
  });
  let resolveClose: ((code: number) => void) | undefined;
  const closePromise = new Promise<number>((resolve) => {
    resolveClose = resolve;
  });

  function openSocket(): void {
    if (closed) return;
    const ws = new WebSocket(tunnelUrl);
    ws.binaryType = 'arraybuffer';
    socket = ws;
    ws.addEventListener('open', () => {
      backoffMs = initialBackoffMs;
      resolveOpen?.();
    });
    ws.addEventListener('message', (event) => {
      if (!(event.data instanceof ArrayBuffer)) return;
      const bytes = new Uint8Array(event.data);
      for (const handler of handlers) handler(bytes);
    });
    ws.addEventListener('close', (event) => {
      resolveClose?.(event.code);
      if (closed || event.code === 4401) return;
      const delay = backoffMs;
      backoffMs = Math.min(backoffMs * 2, maxBackoffMs);
      reconnectTimer = setTimeout(openSocket, delay);
    });
  }

  openSocket();

  return {
    send(bytes) {
      if (socket && socket.readyState === WebSocket.OPEN) socket.send(bytes);
    },
    onMessage(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    close() {
      closed = true;
      if (reconnectTimer !== undefined) clearTimeout(reconnectTimer);
      socket?.close();
    },
    waitForOpen: () => openPromise,
    waitForClose: () => closePromise,
  };
}

interface Session {
  channel?: E2eChannel;
  deliver?: (bytes: Uint8Array) => void;
  client?: RelayClient;
  queue: Promise<void>;
}

/** 폰 세션 하나 = 복호화 채널 하나 + 기존 요청 처리기(createRelayClient) 하나. */
function createSessionMux(
  tunnel: Pick<RelayTransport, 'send' | 'onMessage'>,
  identity: RelayIdentity,
  options: RelayClientOptions,
): () => void {
  const sessions = new Map<number, Session>();

  async function onData(sid: number, session: Session, payload: Uint8Array): Promise<void> {
    if (!session.channel) {
      const done = await respond(identity, identity.psk, payload);
      if (!done) return void tunnel.send(encodePipe(sid, PIPE_CLOSE));
      session.channel = done.channel;
      tunnel.send(encodePipe(sid, PIPE_DATA, done.reply));
      const channel = done.channel;
      let out = Promise.resolve();
      session.client = createRelayClient(
        {
          send: (bytes) => {
            out = out.then(async () => tunnel.send(encodePipe(sid, PIPE_DATA, await channel.seal(bytes))));
          },
          onMessage: (handler) => {
            session.deliver = handler;
            return () => undefined;
          },
        },
        options,
      );
      return;
    }
    const plain = await session.channel.open(payload);
    if (!plain) return void tunnel.send(encodePipe(sid, PIPE_CLOSE));
    session.deliver?.(plain);
  }

  return tunnel.onMessage((bytes) => {
    const msg = decodePipe(bytes);
    if (!msg) return;
    if (msg.kind === PIPE_OPEN) return void sessions.set(msg.sid, { queue: Promise.resolve() });
    const session = sessions.get(msg.sid);
    if (!session) return;
    if (msg.kind === PIPE_CLOSE) {
      session.client?.close();
      sessions.delete(msg.sid);
      return;
    }
    session.queue = session.queue.then(() => onData(msg.sid, session, msg.payload)).catch(() => undefined);
  });
}

export function connectRelay(
  url: string,
  roomToken: string,
  localPort: number,
  identity: RelayIdentity,
  options: ConnectRelayOptions = {},
): RelayConnection {
  const transport = createWsTransport(buildTunnelUrl(url, roomToken), options);
  const stop = createSessionMux(transport, identity, {
    targetOrigin: `http://127.0.0.1:${localPort}`,
    ...(options.maxConcurrent !== undefined ? { maxConcurrent: options.maxConcurrent } : {}),
    ...(options.forwardedFor !== undefined ? { forwardedFor: options.forwardedFor } : {}),
  });
  return {
    close() {
      stop();
      transport.close();
    },
    waitForOpen: () => transport.waitForOpen(),
    waitForClose: () => transport.waitForClose(),
  };
}
