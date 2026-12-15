// SHARE-001 · ADR-0016: 요청 주인·출발지·허용 목록 판정(상태 없음). 참여자 정책(share.ts)이 이 판정만 쓴다.

import type { IncomingMessage } from 'node:http';
import { API, MEMBER_API_PREFIX } from '@bitten/contracts';
import { HttpError } from './errors.ts';
import type { MemberRecord } from './share-records.ts';

export const MEMBER_COOKIE = 'bitten-member';
export type Who = { kind: 'owner' } | { kind: 'guest' } | { kind: 'member'; member: MemberRecord };

const LOOPBACK = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;
/** 프록시를 거쳤다는 표시. 하나라도 있으면 이 PC에서 직접 온 요청이 아니다. */
const RELAYED = [
  'tailscale-user-login',
  'tailscale-funnel-request',
  'x-forwarded-for',
  'x-forwarded-host',
  'forwarded',
];

/**
 * 13: 참여자 쿠키가 없는 요청의 주인 판정. host는 127.0.0.1에만 열려 밖의 요청은 모두 tailscale serve를 거치고,
 * serve는 보낸 사람의 tailnet 로그인을 머리글로 붙인다(클라이언트가 보낸 같은 머리글은 serve가 지운다).
 * 이 PC에서 직접 온 요청 또는 이 PC 주인 로그인 → owner, 그 밖(공유받은 사람·태그 기기·로그인 모름) → guest.
 */
export function callerOf(headers: IncomingMessage['headers'], ownerLogin: string | undefined): 'owner' | 'guest' {
  const login = headers['tailscale-user-login'];
  if (!login && LOOPBACK.test(headers.host ?? '') && !RELAYED.some((h) => h in headers)) return 'owner';
  return ownerLogin && login === ownerLogin ? 'owner' : 'guest';
}

/** 2: 출발지 키. tailscale serve 뒤에서는 모두 루프백이라 serve가 붙인 사용자·주소 머리글을 먼저 본다. */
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

/** 요청 쿠키 속 참여자 세션 토큰(없으면 undefined). */
export const memberTokenOf = (headers: IncomingMessage['headers']): string | undefined =>
  (headers.cookie ?? '')
    .split(';')
    .map((c) => c.trim().split('='))
    .find(([k]) => k === MEMBER_COOKIE)?.[1] || undefined;

/** 세션 없이도 열리는 경로: 초대 참여, 앱 정보, 새 기기 들어가기(패스키 SHARE-004 3 · 비밀번호 SHARE-005 7). */
const OPEN_PATHS: ReadonlySet<string> = new Set([
  API.shareJoin,
  API.appManifest,
  API.memberSessionChallenges,
  API.memberSessions,
  API.memberSalts,
  API.memberPasswordSessions,
]);

/** 8: 참여자 세션이 부를 수 있는 경로. 그 밖은 전부 403(허용 목록). */
const MEMBER_ROUTES: ReadonlyArray<{ method: string; path: RegExp }> = [
  { method: 'GET', path: /^\/api\/member\/(?:me|workflows|jobs|engines)$/ },
  { method: 'POST', path: /^\/api\/member\/(?:runs|departures|passkeys(?:\/challenges)?)$/ },
  { method: 'GET', path: /^\/api\/member\/assets\/[\w-]{1,64}\/file$/ },
  { method: 'GET', path: /^\/api\/member\/jobs\/[\w-]{1,64}\/(?:preview|settings)$/ },
  // SHARE-006: 공용 갤러리 보기·올리기·내리기.
  { method: 'GET', path: /^\/api\/member\/gallery(?:\/[\w-]{1,64}\/file)?$/ },
  { method: 'POST', path: /^\/api\/member\/gallery$/ },
  { method: 'DELETE', path: /^\/api\/member\/gallery\/[\w-]{1,64}$/ },
  { method: 'DELETE', path: /^\/api\/member\/sessions\/current$/ },
  // SHARE-009~012: 프로필·댓글·메시지·열쇠·좋아요·활동. 사람 열쇠(author)는 %-인코딩될 수 있어 '/'만 막는다.
  { method: 'GET', path: /^\/api\/member\/(?:profiles|messages|activity)$/ },
  { method: 'PATCH', path: /^\/api\/member\/profiles\/me$/ },
  { method: 'GET', path: /^\/api\/member\/gallery\/[\w-]{1,64}\/comments$/ },
  { method: 'POST', path: /^\/api\/member\/gallery\/[\w-]{1,64}\/comments$/ },
  { method: 'DELETE', path: /^\/api\/member\/gallery\/[\w-]{1,64}\/comments\/[\w-]{1,64}$/ },
  { method: 'PUT', path: /^\/api\/member\/gallery\/[\w-]{1,64}\/like$/ },
  { method: 'DELETE', path: /^\/api\/member\/gallery\/[\w-]{1,64}\/like$/ },
  { method: 'GET', path: /^\/api\/member\/(?:messages|dm-keys)\/[^/]{1,200}$/ },
  { method: 'POST', path: /^\/api\/member\/messages\/[^/]{1,200}$/ },
  { method: 'POST', path: /^\/api\/member\/dm-keys$/ },
];

/** 세션 없이 열리는 경로인가(지난 세션 쿠키가 남아도 막지 않는다). */
export const isOpenPath = (path: string): boolean => OPEN_PATHS.has(path);

/** 8: 허용 목록 판정. 업로드는 1차에서 받지 않는다(415). 참여자 경로는 참여자만. */
export function admit(who: Who, method: string, path: string): void {
  if (OPEN_PATHS.has(path)) return;
  if (who.kind === 'guest') throw new HttpError(401, 'owner or member session required', 'share.ownerOnly');
  if (who.kind === 'owner') {
    if (path.startsWith(MEMBER_API_PREFIX)) throw new HttpError(401, 'member session required', 'share.memberOnly');
    return;
  }
  if (path === API.uploads) throw new HttpError(415, 'uploads are not accepted from members', 'upload.type');
  if (!MEMBER_ROUTES.some((r) => r.method === method && r.path.test(path)))
    throw new HttpError(403, 'not allowed for members', 'share.notAllowed');
}

/** 2: 열쇠별 미끄럼 창 한도. 창 밖 기록은 버려 열쇠 수만큼만 메모리를 쓴다. 넘치면 true. */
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
