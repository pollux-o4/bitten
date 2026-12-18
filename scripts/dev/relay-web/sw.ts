// RELAY-001 폰 서비스 워커: 이 출처의 모든 요청을 PC와의 종단간 암호 터널로 보낸다. 중계는 암호문만 본다.
import {
  connectE2e,
  type E2eTunnel,
  type TunnelRequest,
  type TunnelResponse,
} from '../../../packages/contracts/src/e2e-client.ts';
import type { RelayHeader } from '../../../packages/contracts/src/relay.ts';

declare const self: ServiceWorkerGlobalScope;
const STORE = 'bitten-e2e';
const ROOM_PATH = /^\/r\/([\w-]{8,64})(\/.*)?$/;
type Saved = { rooms: Record<string, string>; jar: Record<string, Record<string, string>>; last?: string };

let saved: Saved | undefined;
const tunnels = new Map<string, Promise<E2eTunnel>>();

async function load(): Promise<Saved> {
  if (saved) return saved;
  const hit = await (await caches.open(STORE)).match('/__e2e');
  saved = hit ? ((await hit.json()) as Saved) : { rooms: {}, jar: {} };
  return saved;
}
async function persist(): Promise<void> {
  await (await caches.open(STORE)).put('/__e2e', new Response(JSON.stringify(saved)));
}

function tunnelFor(room: string, key: string): Promise<E2eTunnel> {
  let t = tunnels.get(room);
  if (!t) {
    const ws = `${self.location.origin.replace(/^http/, 'ws')}/r/${room}/e2e`;
    t = connectE2e(ws, key, (url) => {
      const socket = new WebSocket(url);
      socket.addEventListener('close', () => tunnels.delete(room));
      return socket;
    });
    t.catch(() => tunnels.delete(room));
    tunnels.set(room, t);
  }
  return t;
}

function storeCookies(jar: Record<string, string>, headers: RelayHeader[]): RelayHeader[] {
  const kept: RelayHeader[] = [];
  for (const [name, value] of headers) {
    if (name.toLowerCase() !== 'set-cookie') {
      kept.push([name, value]);
      continue;
    }
    const [pair = '', ...attrs] = value.split(';');
    const eq = pair.indexOf('=');
    const key = pair.slice(0, eq).trim();
    const gone = attrs.some((a) => /^\s*max-age\s*=\s*0\s*$/i.test(a));
    if (gone) delete jar[key];
    else if (key) jar[key] = pair.slice(eq + 1).trim();
  }
  return kept;
}

async function roomOf(event: FetchEvent, url: URL, s: Saved): Promise<{ room: string; path: string } | undefined> {
  const direct = ROOM_PATH.exec(url.pathname);
  if (direct?.[1] && s.rooms[direct[1]]) return { room: direct[1], path: `${direct[2] ?? '/'}${url.search}` };
  const client = event.clientId ? await self.clients.get(event.clientId) : undefined;
  const fromClient = client && ROOM_PATH.exec(new URL(client.url).pathname)?.[1];
  const room = fromClient && s.rooms[fromClient] ? fromClient : s.last;
  return room ? { room, path: `${url.pathname}${url.search}` } : undefined;
}

async function toTunnelRequest(req: Request, path: string, jar: Record<string, string>): Promise<TunnelRequest> {
  const headers: RelayHeader[] = [];
  req.headers.forEach((value, name) => {
    headers.push([name, value]);
  });
  const cookie = Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
  if (cookie) headers.push(['cookie', cookie]);
  const read = req.method === 'GET' || req.method === 'HEAD';
  if (!read) headers.push(['origin', self.location.origin]);
  const body = read ? undefined : new Uint8Array(await req.arrayBuffer());
  return { method: req.method, path, headers, ...(body ? { body } : {}) };
}

// 터널 교체(배포·주기 회전) 직후 끊긴 읽기 요청은 새 터널로 한 번만 다시 보낸다.
async function send(room: string, key: string, tunnelReq: TunnelRequest, retry: boolean): Promise<TunnelResponse> {
  const res = await (await tunnelFor(room, key)).request(tunnelReq).catch(() => undefined);
  if (res && !(res.status === 502 && res.headers.length === 0)) return res;
  tunnels.delete(room);
  if (!retry) throw new Error('tunnel down');
  return send(room, key, tunnelReq, false);
}

async function viaTunnel(event: FetchEvent, url: URL): Promise<Response> {
  const s = await load();
  const target = await roomOf(event, url, s);
  if (!target) return fetch(event.request);
  // 서버 푸시(SSE)는 터널이 통째 응답만 옮기므로 끊어 두면 앱이 폴링으로 바꾼다.
  if (target.path.startsWith('/api/events')) return new Response(null, { status: 503 });
  const req = event.request;
  s.jar[target.room] ??= {};
  const jar = s.jar[target.room] as Record<string, string>;
  const tunnelReq = await toTunnelRequest(req, target.path, jar);
  try {
    const res = await send(target.room, s.rooms[target.room] as string, tunnelReq, req.method === 'GET');
    const resHeaders = storeCookies(jar, res.headers);
    if (resHeaders.length !== res.headers.length) await persist();
    const empty = res.status === 204 || res.status === 304 || req.method === 'HEAD';
    return new Response(empty ? null : ((res.body ?? null) as BodyInit | null), {
      status: res.status,
      headers: resHeaders,
    });
  } catch {
    if (req.mode === 'navigate') return fetch(req); // 키가 바뀌었으면 안내 페이지가 새 QR을 받는다
    return new Response('PC에 연결할 수 없습니다. PC에서 bitten이 켜져 있는지 확인해 주세요.', {
      status: 502,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
}

self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('message', (event) => {
  const data = event.data as { type?: string; room?: string; key?: string };
  const reply = (ok: boolean) => event.ports[0]?.postMessage({ ok });
  event.waitUntil(
    (async () => {
      const s = await load();
      if (data.type === 'pair' && data.room && data.key) {
        s.rooms[data.room] = data.key;
        s.last = data.room;
        tunnels.delete(data.room);
        await persist();
      }
      reply(Boolean(data.room && s.rooms[data.room]));
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname === '/sw.js') return;
  event.respondWith(viaTunnel(event, url));
});
