import type { IncomingMessage, ServerResponse } from 'node:http';

const OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const CGNAT = `100\\.(?:6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])\\.${OCTET}\\.${OCTET}`;
const ALLOWED_HOST = new RegExp(
  `^(?:localhost|127\\.0\\.0\\.1|\\[::1\\]|${CGNAT}|[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.ts\\.net)(?::\\d{1,5})?$`,
  'i',
);
const FIXED_ORIGINS = new Set(['http://localhost', 'http://127.0.0.1', 'http://[::1]']);
const ALLOWED_ORIGIN = new RegExp(
  `^(?:http:\\/\\/(?:localhost|127\\.0\\.0\\.1|\\[::1\\]|${CGNAT})(?::\\d{1,5})?|https:\\/\\/[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.ts\\.net(?::\\d{1,5})?)$`,
  'i',
);

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const LOOPBACK_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;
const isProxyHeader = (h: string) =>
  h === 'forwarded' || h === 'via' || h.startsWith('x-forwarded-') || h.startsWith('tailscale-');

// MCP-001
export function isDirectLoopback(req: IncomingMessage): boolean {
  if (Object.keys(req.headers).some(isProxyHeader)) return false;
  return LOOPBACK_HOST.test(req.headers.host ?? '');
}

const trustedOrigins = new Set<string>();
// RELAY-001: 중계 공개 주소 하나만 정확히 허용(.env의 BITTEN_RELAY_URL에서).
export function trustRelayOrigin(relayUrl: string): void {
  const u = new URL(relayUrl);
  trustedOrigins.add(`${u.protocol === 'ws:' ? 'http:' : 'https:'}//${u.host}`);
}

function isAllowedOrigin(origin: string): boolean {
  return trustedOrigins.has(origin) || FIXED_ORIGINS.has(origin) || ALLOWED_ORIGIN.test(origin);
}

function applyCors(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader('vary', 'Origin');
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('access-control-allow-methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('access-control-allow-headers', 'content-type');
  }
}

export function admitHost(req: IncomingMessage, res: ServerResponse): URL | undefined {
  let url: URL;
  try {
    url = new URL(req.url ?? '/', 'http://localhost');
  } catch {
    res.writeHead(400).end();
    return undefined;
  }
  // DNS 리바인딩: Host가 루프백·tailnet 이름이 아니면 거부한다.
  if (!ALLOWED_HOST.test(req.headers.host ?? '')) {
    res.writeHead(421).end();
    return undefined;
  }
  return url;
}

/** 브라우저 요청 관문: CORS를 붙이고 CSRF·preflight를 끝낸다. 계속 처리할 요청이면 true. */
export function admitBrowser(req: IncomingMessage, res: ServerResponse): boolean {
  applyCors(req, res);
  const origin = req.headers.origin;
  if (origin && !SAFE_METHODS.has(req.method ?? 'GET') && !isAllowedOrigin(origin)) {
    res.writeHead(403).end();
    return false;
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return false;
  }
  return true;
}
