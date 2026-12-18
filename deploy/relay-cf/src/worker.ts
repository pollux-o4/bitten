// RELAY-001 Cloudflare 판: 방마다 Durable Object 하나. 잠자는 웹소켓(hibernation)이라 쉬는 동안 과금이 거의 없다.
import {
  decodePipe,
  encodePipe,
  PIPE_CLOSE,
  PIPE_DATA,
  PIPE_OPEN,
  roomIdFromToken,
} from '../../../packages/contracts/src/e2e.ts';

interface Env {
  ROOMS: { idFromName(name: string): unknown; get(id: unknown): { fetch(req: Request): Promise<Response> } };
  ASSETS: { fetch(req: Request | string): Promise<Response> };
  RELAY_ROOM_TOKENS: string;
}
interface HibernatingState {
  acceptWebSocket(ws: WebSocket, tags: string[]): void;
  getWebSockets(tag?: string): WebSocket[];
  getTags(ws: WebSocket): string[];
}
type Upgraded = WebSocket & { accept(): void; serializeAttachment(v: unknown): void; deserializeAttachment(): unknown };
declare const WebSocketPair: { new (): { 0: WebSocket; 1: Upgraded } };

const ROOM = /^\/r\/([\w-]{8,64})\/(e2e)?$/;
const MAX_PHONES = 32;
const SECURITY = {
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=31536000',
};

const secured = (res: Response) => {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY)) out.headers.set(k, v);
  return out;
};
const bytesOf = (msg: ArrayBuffer | string) =>
  typeof msg === 'string' ? new TextEncoder().encode(msg) : new Uint8Array(msg);
const upgraded = (client: WebSocket) => new Response(null, { status: 101, webSocket: client } as ResponseInit);

function roomFetch(env: Env, roomId: string, role: string, req: Request): Promise<Response> {
  const headers = new Headers(req.headers);
  headers.set('x-bitten-role', role);
  return env.ROOMS.get(env.ROOMS.idFromName(roomId)).fetch(new Request(req, { headers }));
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const upgrade = req.headers.get('upgrade') === 'websocket';
    if (url.pathname === '/tunnel' && upgrade) {
      const token = url.searchParams.get('room') ?? '';
      const allowed = env.RELAY_ROOM_TOKENS.split(',').map((t) => t.trim());
      if (!token || !allowed.includes(token)) {
        const pair = new WebSocketPair(); // 호스트가 재시도를 멈추도록 4401로 닫는다
        pair[1].accept();
        pair[1].close(4401, 'unauthorized');
        return upgraded(pair[0]);
      }
      return roomFetch(env, await roomIdFromToken(token), 'host', req);
    }
    const room = ROOM.exec(url.pathname);
    if (room?.[1] && room[2] && upgrade) return roomFetch(env, room[1], 'phone', req);
    if (req.method !== 'GET') return new Response(null, { status: 405 });
    if (url.pathname === '/sw.js') return secured(await env.ASSETS.fetch(new URL('/sw.js', url).toString()));
    if (room?.[1] && !room[2]) return secured(await env.ASSETS.fetch(new URL('/index.html', url).toString()));
    return secured(new Response('not found', { status: 404 }));
  },
};

export class Room {
  constructor(private readonly state: HibernatingState) {}

  private host(): WebSocket | undefined {
    return this.state.getWebSockets('host')[0];
  }

  async fetch(req: Request): Promise<Response> {
    const pair = new WebSocketPair();
    if (req.headers.get('x-bitten-role') === 'host') {
      for (const old of this.state.getWebSockets('host')) old.close(1000, 'replaced');
      this.state.acceptWebSocket(pair[1], ['host']);
      return upgraded(pair[0]);
    }
    const host = this.host();
    if (!host) return new Response('host offline', { status: 503 });
    if (this.state.getWebSockets('phone').length >= MAX_PHONES) return new Response('busy', { status: 503 });
    const sid = crypto.getRandomValues(new Uint32Array(1))[0] as number;
    this.state.acceptWebSocket(pair[1], ['phone', `p:${sid}`]);
    pair[1].serializeAttachment({ sid });
    host.send(encodePipe(sid, PIPE_OPEN));
    return upgraded(pair[0]);
  }

  webSocketMessage(ws: Upgraded, msg: ArrayBuffer | string): void {
    const bytes = bytesOf(msg);
    if (this.state.getTags(ws).includes('host')) {
      const frame = decodePipe(bytes);
      const phone = frame && this.state.getWebSockets(`p:${frame.sid}`)[0];
      if (!frame || !phone) return;
      if (frame.kind === PIPE_DATA) phone.send(frame.payload);
      else if (frame.kind === PIPE_CLOSE) phone.close(1000, 'closed');
      return;
    }
    const { sid } = ws.deserializeAttachment() as { sid: number };
    this.host()?.send(encodePipe(sid, PIPE_DATA, bytes));
  }

  webSocketClose(ws: Upgraded): void {
    if (this.state.getTags(ws).includes('host')) {
      for (const phone of this.state.getWebSockets('phone')) phone.close(1013, 'host offline');
      return;
    }
    const { sid } = ws.deserializeAttachment() as { sid: number };
    this.host()?.send(encodePipe(sid, PIPE_CLOSE));
  }
}
