import type { LinkEndpointDto } from '@bitten/contracts';

interface LinkTransportReq {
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

export const defaultLinkTransport: LinkTransport = async (endpoint, req) => {
  if (endpoint.kind === 'relay') {
    // shortcut: relay 종단간 채널 미구현(1단계 tailnet만), 2단계 relay 통합 시 구현
    return { status: 503, json: { code: 'link.unreachable' } };
  }
  const base = endpoint.url.replace(/\/+$/, '');
  const res = await fetch(`${base}${req.path}`, {
    method: req.method,
    ...(req.headers ? { headers: req.headers } : {}),
    ...(req.body !== undefined ? { body: req.body } : {}),
  });
  const buf = new Uint8Array(await res.arrayBuffer());
  const ct = res.headers.get('content-type') ?? '';
  if (!ct.includes('json')) return { status: res.status, json: undefined, bytes: buf };
  let json: unknown;
  try {
    json = buf.length ? JSON.parse(Buffer.from(buf).toString('utf8')) : undefined;
  } catch {
    json = undefined;
  }
  return { status: res.status, json, bytes: buf };
};
