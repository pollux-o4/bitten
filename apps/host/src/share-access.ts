// SHARE-001 · ADR-0016

import type { IncomingMessage } from 'node:http';
import { API, MEMBER_API_PREFIX } from '@bitten/contracts';
import { HttpError } from './errors.ts';
import type { MemberRecord } from './share-records.ts';

export const MEMBER_COOKIE = 'bitten-member';
export type Who = { kind: 'owner' } | { kind: 'guest' } | { kind: 'member'; member: MemberRecord };

const LOOPBACK = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;
const RELAYED = [
  'tailscale-user-login',
  'tailscale-funnel-request',
  'x-forwarded-for',
  'x-forwarded-host',
  'forwarded',
];

/** tailscale serve가 붙인 사용자 헤더로 주인/손님을 판정(클라이언트 헤더는 serve가 제거). */
export function callerOf(headers: IncomingMessage['headers'], ownerLogin: string | undefined): 'owner' | 'guest' {
  const login = headers['tailscale-user-login'];
  if (!login && LOOPBACK.test(headers.host ?? '') && !RELAYED.some((h) => h in headers)) return 'owner';
  return ownerLogin && login === ownerLogin ? 'owner' : 'guest';
}

/** tailscale serve 뒤에서는 모두 루프백이라 serve 헤더를 먼저 본다. */
export function originOf(req: IncomingMessage): string {
  const h = req.headers;
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return (
    pick(h['tailscale-user-login']) ??
    pick(h['x-forwarded-for'])?.split(',')[0]?.trim() ??
    req.socket.remoteAddress ??
    'unknown'
  );
}

export const memberTokenOf = (headers: IncomingMessage['headers']): string | undefined =>
  (headers.cookie ?? '')
    .split(';')
    .map((c) => c.trim().split('='))
    .find(([k]) => k === MEMBER_COOKIE)?.[1] || undefined;

const OPEN_PATHS: ReadonlySet<string> = new Set([
  API.shareJoin,
  API.ownerDevices,
  API.appManifest,
  API.memberSessionChallenges,
  API.memberSessions,
  API.memberSalts,
  API.memberPasswordSessions,
]);

export const isOpenPath = (path: string): boolean => OPEN_PATHS.has(path);

/** /api/member/ 이름공간 하나가 참여자 허용의 정본(SSoT). */
export function admit(who: Who, path: string): void {
  if (OPEN_PATHS.has(path)) return;
  if (who.kind === 'guest') throw new HttpError(401, 'owner or member session required', 'share.ownerOnly');
  if (who.kind === 'owner') {
    if (path.startsWith(MEMBER_API_PREFIX)) throw new HttpError(401, 'member session required', 'share.memberOnly');
    return;
  }
  if (path === API.uploads) throw new HttpError(415, 'uploads are not accepted from members', 'upload.type');
  if (!path.startsWith(MEMBER_API_PREFIX)) throw new HttpError(403, 'not allowed for members', 'share.notAllowed');
}

export function createWindowLimit(max: number, windowMs: number, now: () => number) {
  const hits = new Map<string, number[]>();
  return (key: string): boolean => {
    const t = now();
    for (const [k, list] of hits) if (t - (list.at(-1) ?? 0) >= windowMs) hits.delete(k);
    const recent = (hits.get(key) ?? []).filter((at) => t - at < windowMs);
    recent.push(t);
    hits.set(key, recent);
    return recent.length > max;
  };
}
