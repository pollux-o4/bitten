// NOTI-001·NOTI-002: 알림 사건(순서 = 설정 화면 순서)과 웹 푸시 계약의 정본. 구독은 같은 endpoint면 덮어쓰고 id도 endpoint에서 정해진다.
import * as v from 'valibot';

export const NOTIFY_KINDS = ['job.done', 'job.failed', 'comment', 'like', 'message', 'post'] as const;
export type NotifyKind = (typeof NOTIFY_KINDS)[number];

/** on: 처음 켤 때 받는지(게시물은 방 전체라 끔) · group: 같은 키면 기기 알림 한 장(tag·Topic) · hash: 누르면 열 주소 · ttl: 푸시 서버 보관 초. */
interface KindRule {
  on: boolean;
  group: (ref: string) => string;
  hash: (ref: string) => string;
  ttl: number;
  urgency: 'normal' | 'high';
}

const HOUR = 3600;
export const NOTIFY_RULES: Readonly<Record<NotifyKind, KindRule>> = {
  'job.done': { on: true, group: (r) => `job:${r}`, hash: () => 'gallery', ttl: 24 * HOUR, urgency: 'high' },
  'job.failed': { on: true, group: (r) => `job:${r}`, hash: () => 'home', ttl: 24 * HOUR, urgency: 'high' },
  comment: {
    on: true,
    group: (r) => `comment:${r}`,
    hash: () => 'gallery/activity',
    ttl: 72 * HOUR,
    urgency: 'normal',
  },
  like: { on: true, group: (r) => `like:${r}`, hash: () => 'gallery/activity', ttl: 24 * HOUR, urgency: 'normal' },
  message: {
    on: true,
    group: (r) => `message:${r}`,
    hash: (r) => `gallery/dm/${encodeURIComponent(r)}`,
    ttl: 72 * HOUR,
    urgency: 'high',
  },
  post: { on: false, group: () => 'post', hash: () => 'gallery', ttl: 24 * HOUR, urgency: 'normal' },
};

export const NOTIFY_DEFAULT_KINDS: readonly NotifyKind[] = NOTIFY_KINDS.filter((k) => NOTIFY_RULES[k].on);

/**
 * 푸시 내용: 종류와 대상 id뿐(ADR-0035). 프롬프트·그림·이름·댓글 본문은 외부 푸시 서버를 지나지 않는다.
 * ref: job.* = 작업 id, comment·like = 그림 id, message = 보낸 사람 열쇠(SHARE-009), post = 그림 id.
 */
export const NotifyPayload = v.strictObject({
  v: v.literal(1),
  kind: v.picklist(NOTIFY_KINDS),
  ref: v.pipe(v.string(), v.maxLength(128)),
  at: v.number(),
});
export type NotifyPayload = v.InferOutput<typeof NotifyPayload>;

/** 받을 수 있는 푸시 서버(브라우저 회사). 그 밖의 주소는 거절해 host를 거친 임의 요청(SSRF)을 막는다. */
export const PUSH_SERVICE_HOSTS: readonly string[] = [
  'fcm.googleapis.com',
  'push.apple.com',
  'push.services.mozilla.com',
  'notify.windows.com',
];

export function isPushEndpoint(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.port !== '') return false;
  const host = url.hostname.toLowerCase();
  return PUSH_SERVICE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

const B64URL = v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]+={0,2}$/), v.maxLength(256));

export const PushSubscriptionDto = v.strictObject({
  endpoint: v.pipe(v.string(), v.maxLength(1024), v.check(isPushEndpoint, 'push.endpoint')),
  keys: v.strictObject({ p256dh: B64URL, auth: B64URL }),
  kinds: v.pipe(v.array(v.picklist(NOTIFY_KINDS)), v.maxLength(NOTIFY_KINDS.length)),
});
export type PushSubscriptionDto = v.InferOutput<typeof PushSubscriptionDto>;

export interface PushKeyDto {
  key: string;
}

export interface PushSubscriptionRefDto {
  id: string;
  kinds: NotifyKind[];
}
