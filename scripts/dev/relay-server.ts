import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createRequestTable,
  decodeFrame,
  encodeFrame,
  type RelayFrame,
  type RelayHeader,
  stripHopHeaders,
} from '../../packages/contracts/src/relay.ts';

export interface RelayStream {
  send(bytes: Uint8Array): void;
  onMessage(handler: (bytes: Uint8Array) => void): () => void;
}

interface RelayForwardRequest {
  method: string;
  path: string;
  headers: RelayHeader[];
  body?: Uint8Array;
}

interface RelayForwardResponse {
  status: number;
  headers: RelayHeader[];
  body?: Uint8Array;
}

export interface RelayServer {
  forward(req: RelayForwardRequest): Promise<RelayForwardResponse>;
  httpHandler(req: IncomingMessage, res: ServerResponse): Promise<void>;
  close(): void;
  pending(): number;
}

/**
 * Node 내장 WebSocket 서버가 없고 ws 의존성이 없는 환경을 위한
 * 프레임 직렬화 기반 인메모리 양방향 스트림 어댑터.
 */
export function createInMemoryRelayPair(): { serverStream: RelayStream; clientStream: RelayStream } {
  const serverHandlers = new Set<(bytes: Uint8Array) => void>();
  const clientHandlers = new Set<(bytes: Uint8Array) => void>();

  const serverStream: RelayStream = {
    send(bytes) {
      const copy = bytes.slice();
      for (const handler of clientHandlers) {
        handler(copy);
      }
    },
    onMessage(handler) {
      serverHandlers.add(handler);
      return () => {
        serverHandlers.delete(handler);
      };
    },
  };

  const clientStream: RelayStream = {
    send(bytes) {
      const copy = bytes.slice();
      for (const handler of serverHandlers) {
        handler(copy);
      }
    },
    onMessage(handler) {
      clientHandlers.add(handler);
      return () => {
        clientHandlers.delete(handler);
      };
    },
  };

  return { serverStream, clientStream };
}

function readNodeHeaders(req: IncomingMessage): RelayHeader[] {
  const out: RelayHeader[] = [];
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    const name = req.rawHeaders[i];
    const value = req.rawHeaders[i + 1];
    if (name !== undefined && value !== undefined) {
      out.push([name, value]);
    }
  }
  return stripHopHeaders(out);
}

async function readNodeBody(req: IncomingMessage): Promise<Uint8Array | undefined> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  if (chunks.length === 0) return undefined;
  return new Uint8Array(Buffer.concat(chunks));
}

export function createRelayServer(stream: RelayStream, options?: { maxConcurrent?: number }): RelayServer {
  const table = createRequestTable<RelayForwardResponse>(options?.maxConcurrent ?? 64);
  const waiters = new Map<number, (res: RelayForwardResponse) => void>();

  const unsubscribe = stream.onMessage((bytes) => {
    const frame = decodeFrame(bytes);
    if ('error' in frame || frame.t !== 'res') {
      return;
    }
    const resolve = waiters.get(frame.id);
    if (!resolve) return;
    waiters.delete(frame.id);
    const response: RelayForwardResponse = {
      status: frame.status,
      headers: frame.headers,
      ...(frame.body !== undefined ? { body: frame.body } : {}),
    };
    table.settle(frame.id, response);
    resolve(response);
  });

  function forward(req: RelayForwardRequest): Promise<RelayForwardResponse> {
    const id = table.open();
    if (id === undefined) {
      return Promise.resolve({ status: 503, headers: [] });
    }
    return new Promise<RelayForwardResponse>((resolve) => {
      waiters.set(id, resolve);
      const frame: RelayFrame = {
        t: 'req',
        id,
        method: req.method,
        path: req.path,
        headers: stripHopHeaders(req.headers),
        ...(req.body !== undefined ? { body: req.body } : {}),
      };
      stream.send(encodeFrame(frame));
    });
  }

  async function httpHandler(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const body = await readNodeBody(req);
    const forwarded = await forward({
      method: req.method ?? 'GET',
      path: req.url ?? '/',
      headers: readNodeHeaders(req),
      ...(body !== undefined ? { body } : {}),
    });
    res.statusCode = forwarded.status;
    for (const [name, value] of stripHopHeaders(forwarded.headers)) {
      res.setHeader(name, value);
    }
    res.end(forwarded.body ? Buffer.from(forwarded.body) : undefined);
  }

  return {
    forward,
    httpHandler,
    close() {
      unsubscribe();
      waiters.clear();
    },
    pending() {
      return table.pending();
    },
  };
}
