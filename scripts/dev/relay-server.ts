// RELAY-001: 눈먼 중계. 폰 소켓 바이트를 PC 터널로 옮기기만 하고 내용(종단간 암호문)을 열지 않는다.
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';
import { type RawData, WebSocket, WebSocketServer } from 'ws';
import {
  decodePipe,
  encodePipe,
  PIPE_CLOSE,
  PIPE_DATA,
  PIPE_OPEN,
  roomIdFromToken,
} from '../../packages/contracts/src/e2e.ts';

export interface RelayServerOptions {
  port?: number;
  host?: string;
  roomTokens?: string[];
  tunnelMaxMs?: number;
  maxSessions?: number;
  pingMs?: number;
  staticDir?: string;
  recordSeen?: boolean;
}

export interface RunningRelayServer {
  server: Server;
  port: number;
  httpUrl: string;
  wsUrl: string;
  /** 시험용: 중계가 본 모든 바이트(암호문만 지나가야 한다). */
  seen: Uint8Array[];
  close(): Promise<void>;
}

interface Room {
  host: WebSocket;
  phones: Map<number, WebSocket>;
  nextSid: number;
}

const MAX_MESSAGE_BYTES = 9 * 1024 * 1024;
const SECURITY_HEADERS = {
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=31536000',
};

function toBytes(data: RawData): Uint8Array {
  if (Array.isArray(data)) return new Uint8Array(Buffer.concat(data));
  return data instanceof Uint8Array ? data : new Uint8Array(data);
}

function loadStatic(dir: string | undefined): { loader: string; sw: string } {
  const read = (name: string, fallback: string) => {
    try {
      return dir ? readFileSync(`${dir}/${name}`, 'utf8') : fallback;
    } catch {
      return fallback;
    }
  };
  return { loader: read('index.html', '<!doctype html><title>bitten</title>'), sw: read('sw.js', '') };
}

export async function startRelayServer(options: RelayServerOptions = {}): Promise<RunningRelayServer> {
  const tokens = options.roomTokens ?? (process.env.RELAY_ROOM_TOKENS ?? '').split(',');
  const roomOfToken = new Map<string, string>();
  for (const token of tokens.map((t) => t.trim()).filter(Boolean)) roomOfToken.set(token, await roomIdFromToken(token));
  const tunnelMaxMs = options.tunnelMaxMs ?? 600_000;
  const maxSessions = options.maxSessions ?? 32;
  const files = loadStatic(options.staticDir ?? process.env.RELAY_STATIC_DIR);
  const rooms = new Map<string, Room>();
  const seen: Uint8Array[] = [];
  const record = options.recordSeen === true;

  function handleHttp(req: IncomingMessage, res: ServerResponse): void {
    const path = (req.url ?? '/').split('?')[0] ?? '/';
    if (req.method !== 'GET') return void res.writeHead(405).end();
    if (path === '/sw.js' && files.sw) {
      res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': 'text/javascript; charset=utf-8' }).end(files.sw);
      return;
    }
    if (/^\/r\/[\w-]{8,64}\/$/.test(path)) {
      res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': 'text/html; charset=utf-8' }).end(files.loader);
      return;
    }
    res.writeHead(404, SECURITY_HEADERS).end('not found');
  }

  const server = createServer(handleHttp);
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });

  function attachHost(ws: WebSocket, roomId: string): void {
    rooms.get(roomId)?.host.close(1000, 'replaced');
    const room: Room = { host: ws, phones: new Map(), nextSid: 1 };
    rooms.set(roomId, room);
    // 배포 후 옛 인스턴스에 붙은 터널이 남지 않도록 주기적으로 다시 붙게 한다.
    const rotate = setTimeout(() => ws.close(1012, 'rotate'), tunnelMaxMs);
    ws.on('message', (data) => {
      const msg = decodePipe(toBytes(data));
      const phone = msg && room.phones.get(msg.sid);
      if (!msg || !phone) return;
      if (msg.kind === PIPE_DATA) phone.send(msg.payload);
      else if (msg.kind === PIPE_CLOSE) phone.close(1000);
    });
    ws.on('close', () => {
      clearTimeout(rotate);
      if (rooms.get(roomId) === room) rooms.delete(roomId);
      for (const phone of room.phones.values()) phone.close(1013, 'host offline');
    });
  }

  function attachPhone(ws: WebSocket, roomId: string): void {
    const room = rooms.get(roomId);
    if (!room || room.host.readyState !== WebSocket.OPEN) return void ws.close(1013, 'host offline');
    if (room.phones.size >= maxSessions) return void ws.close(1013, 'busy');
    const sid = room.nextSid++;
    room.phones.set(sid, ws);
    room.host.send(encodePipe(sid, PIPE_OPEN));
    ws.on('message', (data) => {
      const bytes = toBytes(data);
      if (record) seen.push(bytes);
      room.host.send(encodePipe(sid, PIPE_DATA, bytes));
    });
    ws.on('close', () => {
      room.phones.delete(sid);
      if (room.host.readyState === WebSocket.OPEN) room.host.send(encodePipe(sid, PIPE_CLOSE));
    });
  }

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://relay');
    const phoneRoom = /^\/r\/([\w-]{8,64})\/e2e$/.exec(url.pathname)?.[1];
    if (url.pathname !== '/tunnel' && !phoneRoom) return void socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      if (phoneRoom) return attachPhone(ws, phoneRoom);
      const roomId = roomOfToken.get(url.searchParams.get('room') ?? '');
      if (!roomId) return ws.close(4401, 'unauthorized');
      attachHost(ws, roomId);
    });
  });

  const ping = setInterval(() => {
    for (const ws of wss.clients) ws.ping();
  }, options.pingMs ?? 25_000);

  await new Promise<void>((resolve) => server.listen(options.port ?? 0, options.host ?? '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  const host = options.host ?? '127.0.0.1';
  return {
    server,
    port: addr.port,
    httpUrl: `http://${host}:${addr.port}`,
    wsUrl: `ws://${host}:${addr.port}`,
    seen,
    async close() {
      clearInterval(ping);
      for (const ws of wss.clients) ws.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  const running = await startRelayServer({
    port: Number(process.env.RELAY_PORT ?? '8787'),
    host: process.env.RELAY_HOST ?? '0.0.0.0',
  });
  const shutdown = () => void running.close().finally(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
