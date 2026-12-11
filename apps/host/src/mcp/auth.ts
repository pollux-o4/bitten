import { timingSafeEqual } from 'node:crypto';

const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

// 토큰 상수시간 비교 또는 loopback 주소 기반 MCP 접근 제어
export function authorizeMcp(opts: {
  authorization?: string;
  remoteAddress?: string;
  token?: string;
}): 200 | 401 | 403 {
  if (opts.token) {
    if (!opts.authorization?.startsWith('Bearer ')) {
      return 401;
    }
    const provided = Buffer.from(opts.authorization.slice(7), 'utf8');
    const expected = Buffer.from(opts.token, 'utf8');
    if (provided.length !== expected.length) {
      return 401;
    }
    return timingSafeEqual(provided, expected) ? 200 : 401;
  }

  if (opts.remoteAddress && LOOPBACK_ADDRESSES.has(opts.remoteAddress)) {
    return 200;
  }
  return 403;
}
