import type { LinkEndpointDto } from '@bitten/contracts';
import { connectE2e, type E2eTunnel } from '../../../packages/contracts/src/e2e-client.ts';
import type { RelayHeader } from '../../../packages/contracts/src/relay.ts';

export interface LinkTransportReq {
  readonly method: string;
  readonly path: string;
  readonly headers?: Record<string, string>;
  readonly body?: string;
}

interface LinkTransportRes {
  readonly status: number;
  readonly json: unknown;
  readonly bytes?: Uint8Array | undefined;
}

export type LinkTransport = (endpoint: LinkEndpointDto, req: LinkTransportReq) => Promise<LinkTransportRes>;

interface Raw {
  status: number;
  type: string;
  bytes: Uint8Array;
}

function toRes({ status, type, bytes }: Raw): LinkTransportRes {
  if (!type.includes('json')) return { status, json: undefined, bytes };
  let json: unknown;
  try {
    json = bytes.length ? JSON.parse(Buffer.from(bytes).toString('utf8')) : undefined;
  } catch {
    json = undefined;
  }
  return { status, json, bytes };
}

// SHARE-018 15: relay 주소면 그 방 중계의 RELAY-001 종단간 채널(이 host가 폰 자리). 중계는 암호문만 봄.
const tunnels = new Map<string, Promise<E2eTunnel>>();
function tunnelFor(endpoint: Extract<LinkEndpointDto, { kind: 'relay' }>): Promise<E2eTunnel> {
  const ws = `${endpoint.url.replace(/^http/, 'ws').replace(/\/+$/, '')}/e2e`;
  const id = `${ws}#${endpoint.key}`;
  let t = tunnels.get(id);
  if (!t) {
    t = connectE2e(ws, `${endpoint.key}.${endpoint.psk}`, (url) => {
      const socket = new WebSocket(url);
      socket.addEventListener('close', () => tunnels.delete(id));
      return socket;
    });
    t.catch(() => tunnels.delete(id));
    tunnels.set(id, t);
  }
  return t;
}

async function viaRelay(endpoint: Extract<LinkEndpointDto, { kind: 'relay' }>, req: LinkTransportReq): Promise<Raw> {
  const headers: RelayHeader[] = Object.entries(req.headers ?? {});
  const frame = {
    method: req.method,
    path: req.path,
    headers,
    ...(req.body !== undefined ? { body: new TextEncoder().encode(req.body) } : {}),
  };
  let res = await (await tunnelFor(endpoint)).request(frame);
  // 터널 교체(RELAY-001 11) 직후 끊긴 요청은 새 터널로 한 번만 다시(서명 nonce가 재전송을 막음)
  if (res.status === 502 && res.headers.length === 0) {
    tunnels.clear();
    res = await (await tunnelFor(endpoint)).request(frame);
  }
  const type = res.headers.find(([n]) => n.toLowerCase() === 'content-type')?.[1] ?? '';
  return { status: res.status, type, bytes: res.body ?? new Uint8Array() };
}

async function viaTailnet(
  endpoint: Extract<LinkEndpointDto, { kind: 'tailnet' }>,
  req: LinkTransportReq,
): Promise<Raw> {
  const res = await fetch(`${endpoint.url.replace(/\/+$/, '')}${req.path}`, {
    method: req.method,
    ...(req.headers ? { headers: req.headers } : {}),
    ...(req.body !== undefined ? { body: req.body } : {}),
  });
  return {
    status: res.status,
    type: res.headers.get('content-type') ?? '',
    bytes: new Uint8Array(await res.arrayBuffer()),
  };
}

export const defaultLinkTransport: LinkTransport = async (endpoint, req) =>
  toRes(endpoint.kind === 'relay' ? await viaRelay(endpoint, req) : await viaTailnet(endpoint, req));
