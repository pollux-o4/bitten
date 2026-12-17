import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';
import { type RawData, WebSocket, WebSocketServer } from 'ws';
import {
  createRequestTable,
  decodeFrame,
  encodeFrame,
  type RelayFrame,
  type RelayHeader,
  type RequestTable,
  stripHopHeaders,
} from '../../packages/contracts/src/relay.ts';

export interface RelayServerOptions {
  port?: number;
  host?: string;
  roomTokens?: string[];
  requestTimeoutMs?: number;
  tunnelMaxMs?: number;
  maxConcurrent?: number;
}

export interface RunningRelayServer {
  server: Server;
  wss: WebSocketServer;
  port: number;
  httpUrl: string;
  wsUrl: string;
  close(): Promise<void>;
}

interface RelayResponse {
  status: number;
  headers: RelayHeader[];
  body?: Uint8Array;
}

interface PendingEntry {
  resolve: (res: RelayResponse) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface RoomConnection {
  ws: WebSocket;
  table: RequestTable<RelayResponse>;
  waiters: Map<number, PendingEntry>;
}

function parseRoomTokens(explicit?: string[]): Set<string> {
  const source = explicit ?? (process.env.RELAY_ROOM_TOKENS ?? '').split(',');
  const tokens = new Set<string>();
  for (const item of source) {
    const trimmed = item.trim();
    if (trimmed.length > 0) {
      tokens.add(trimmed);
    }
  }
  return tokens;
}

function rawDataToUint8Array(data: RawData): Uint8Array {
  if (data instanceof Uint8Array) {
    return data;
  }
  if (Array.isArray(data)) {
    return new Uint8Array(Buffer.concat(data));
  }
  return new Uint8Array(data);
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

function parsePublicRoute(rawUrl: string): { room: string; forwardPath: string } | undefined {
  const qIndex = rawUrl.indexOf('?');
  const pathname = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);
  const query = qIndex === -1 ? '' : rawUrl.slice(qIndex);
  if (!pathname.startsWith('/r/')) return undefined;
  const rest = pathname.slice(3);
  const slashIndex = rest.indexOf('/');
  const room = slashIndex === -1 ? rest : rest.slice(0, slashIndex);
  if (room.length === 0) return undefined;
  const subPath = slashIndex === -1 ? '/' : rest.slice(slashIndex);
  return { room: decodeURIComponent(room), forwardPath: `${subPath}${query}` };
}

// 앱 셸은 절대 경로(/assets, /api)를 쓰므로 /r/<방>/ 첫 방문에 방을 쿠키로 기억한다.
const ROOM_COOKIE = 'bitten_relay_room';

function roomFromCookie(req: IncomingMessage): { room: string; forwardPath: string } | undefined {
  const pair = (req.headers.cookie ?? '')
    .split(';')
    .map((c) => c.trim().split('='))
    .find(([k]) => k === ROOM_COOKIE);
  const room = pair?.[1] ? decodeURIComponent(pair[1]) : '';
  return room ? { room, forwardPath: req.url ?? '/' } : undefined;
}

function enterRoom(
  direct: { room: string; forwardPath: string } | undefined,
  allowed: Set<string>,
  res: ServerResponse,
): boolean {
  if (!direct || !allowed.has(direct.room) || !/^\/(\?|$)/.test(direct.forwardPath)) return false;
  const cookie = `${ROOM_COOKIE}=${encodeURIComponent(direct.room)}; Path=/; Secure; HttpOnly; SameSite=Lax`;
  res.writeHead(302, { location: direct.forwardPath, 'set-cookie': cookie }).end();
  return true;
}

function failAllWaiters(conn: RoomConnection, status: number): void {
  for (const [id, entry] of conn.waiters) {
    clearTimeout(entry.timer);
    conn.table.settle(id, { status, headers: [] });
    entry.resolve({ status, headers: [] });
  }
  conn.waiters.clear();
}

export async function startRelayServer(options: RelayServerOptions = {}): Promise<RunningRelayServer> {
  const allowedTokens = parseRoomTokens(options.roomTokens);
  const requestTimeoutMs = options.requestTimeoutMs ?? 30_000;
  const tunnelMaxMs = options.tunnelMaxMs ?? 600_000;
  const maxConcurrent = options.maxConcurrent ?? 64;
  const rooms = new Map<string, RoomConnection>();

  async function handleHttp(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const direct = parsePublicRoute(req.url ?? '/');
    if (enterRoom(direct, allowedTokens, res)) return;
    const route = direct ?? roomFromCookie(req);
    if (!route) {
      res.statusCode = 404;
      res.end('not found');
      return;
    }

    const conn = rooms.get(route.room);
    if (!conn || conn.ws.readyState !== WebSocket.OPEN) {
      res.statusCode = 502;
      res.end('host offline');
      return;
    }

    const id = conn.table.open();
    if (id === undefined) {
      res.statusCode = 503;
      res.end('relay concurrency limit exceeded');
      return;
    }

    const body = await readNodeBody(req);
    const response = await new Promise<RelayResponse>((resolve) => {
      const timer = setTimeout(() => {
        conn.waiters.delete(id);
        const timeoutRes: RelayResponse = { status: 504, headers: [] };
        conn.table.settle(id, timeoutRes);
        resolve(timeoutRes);
      }, requestTimeoutMs);

      conn.waiters.set(id, { resolve, timer });
      const frame: RelayFrame = {
        t: 'req',
        id,
        method: req.method ?? 'GET',
        path: route.forwardPath,
        headers: readNodeHeaders(req),
        ...(body !== undefined ? { body } : {}),
      };
      conn.ws.send(encodeFrame(frame));
    });

    res.statusCode = response.status;
    for (const [name, value] of stripHopHeaders(response.headers)) {
      res.setHeader(name, value);
    }
    res.end(response.body ? Buffer.from(response.body) : undefined);
  }

  const server = createServer((req, res) => {
    void handleHttp(req, res);
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== '/tunnel') {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const room = url.searchParams.get('room') ?? '';
    if (!room || !allowedTokens.has(room)) {
      ws.close(4401, 'unauthorized');
      return;
    }

    const existing = rooms.get(room);
    if (existing) {
      failAllWaiters(existing, 502);
      existing.ws.close(1000, 'replaced');
    }

    const conn: RoomConnection = {
      ws,
      table: createRequestTable<RelayResponse>(maxConcurrent),
      waiters: new Map(),
    };
    rooms.set(room, conn);
    // 배포 후 옛 인스턴스에 붙은 터널이 남지 않도록 주기적으로 다시 붙게 한다.
    const rotate = setTimeout(() => ws.close(1012, 'rotate'), tunnelMaxMs);
    ws.on('close', () => clearTimeout(rotate));

    ws.on('message', (data) => {
      const frame = decodeFrame(rawDataToUint8Array(data));
      if ('error' in frame) return;
      if (frame.t === 'ping') {
        ws.send(encodeFrame({ t: 'pong' }));
        return;
      }
      if (frame.t !== 'res') return;

      const entry = conn.waiters.get(frame.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      conn.waiters.delete(frame.id);
      const response: RelayResponse = {
        status: frame.status,
        headers: frame.headers,
        ...(frame.body !== undefined ? { body: frame.body } : {}),
      };
      conn.table.settle(frame.id, response);
      entry.resolve(response);
    });

    ws.on('close', () => {
      if (rooms.get(room) === conn) {
        rooms.delete(room);
      }
      failAllWaiters(conn, 502);
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(options.port ?? 0, options.host ?? '127.0.0.1', resolve);
  });

  const addr = server.address() as AddressInfo;
  const host = options.host ?? '127.0.0.1';

  return {
    server,
    wss,
    port: addr.port,
    httpUrl: `http://${host}:${addr.port}`,
    wsUrl: `ws://${host}:${addr.port}`,
    async close() {
      for (const conn of rooms.values()) {
        failAllWaiters(conn, 502);
        conn.ws.close(1001, 'server closing');
      }
      rooms.clear();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  const port = Number(process.env.RELAY_PORT ?? '8787');
  const host = process.env.RELAY_HOST ?? '0.0.0.0';
  const running = await startRelayServer({ port, host });
  const shutdown = () => {
    void running.close().finally(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
