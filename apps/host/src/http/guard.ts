// 요청 경계 보안: DNS 리바인딩(Host)·CSRF(Origin)·CORS·루프백 신뢰. 라우트와 무관한 정책이라 따로 둔다.

import type { IncomingMessage, ServerResponse } from 'node:http';

const OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
/** Tailscale 주소 대역 100.64.0.0/10만. */
const CGNAT = `100\\.(?:6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])\\.${OCTET}\\.${OCTET}`;
export const ALLOWED_HOST = new RegExp(
  `^(?:localhost|127\\.0\\.0\\.1|\\[::1\\]|${CGNAT}|[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.ts\\.net)(?::\\d{1,5})?$`,
  'i',
);
const ORIGIN_PATTERNS = [
  /^http:\/\/localhost(?::\d{1,5})?$/,
  /^http:\/\/127\.0\.0\.1(?::\d{1,5})?$/,
  /^http:\/\/\[::1\](?::\d{1,5})?$/,
  new RegExp(`^http:\\/\\/${CGNAT}(?::\\d{1,5})?$`),
  /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net(?::\d{1,5})?$/i,
];

export const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const LOOPBACK_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;
const isProxyHeader = (h: string) =>
  h === 'forwarded' || h === 'via' || h.startsWith('x-forwarded-') || h.startsWith('tailscale-');

/** MCP-001: 프록시(tailscale serve 등)를 거쳤거나 Host가 루프백 이름이 아니면 루프백 신뢰를 주지 않는다(DNS 리바인딩·프록시 우회 차단). */
export function isDirectLoopback(req: IncomingMessage): boolean {
  if (Object.keys(req.headers).some(isProxyHeader)) return false;
  return LOOPBACK_HOST.test(req.headers.host ?? '');
}

export function isAllowedOrigin(origin: string): boolean {
  return ORIGIN_PATTERNS.some((re) => re.test(origin));
}

export function applyCors(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader('vary', 'Origin');
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('access-control-allow-methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('access-control-allow-headers', 'content-type');
  }
}
