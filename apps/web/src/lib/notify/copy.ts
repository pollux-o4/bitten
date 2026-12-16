// NOTI-001·NOTI-002 9: 사건 종류 → 문구 키(설정 이름·기기 알림 제목·본문·여럿일 때). 키는 글자 그대로(UI-005 사용 검사).
import type { NotifyKind } from '@bitten/contracts';
import type { CopyKey } from '@bitten/ui';

export interface KindCopy {
  label: CopyKey;
  title: CopyKey;
  body: CopyKey;
  many?: CopyKey;
}
export const KIND_COPY: Readonly<Record<NotifyKind, KindCopy>> = {
  'job.done': { label: 'notify.kind.jobDone', title: 'push.jobDone.title', body: 'push.jobDone.body' },
  'job.failed': { label: 'notify.kind.jobFailed', title: 'push.jobFailed.title', body: 'push.jobFailed.body' },
  comment: {
    label: 'notify.kind.comment',
    title: 'push.comment.title',
    body: 'push.comment.body',
    many: 'push.comment.many',
  },
  like: { label: 'notify.kind.like', title: 'push.like.title', body: 'push.like.body', many: 'push.like.many' },
  message: {
    label: 'notify.kind.message',
    title: 'push.message.title',
    body: 'push.message.body',
    many: 'push.message.many',
  },
  post: { label: 'notify.kind.post', title: 'push.post.title', body: 'push.post.body', many: 'push.post.many' },
};

/** 서비스 워커가 그릴 한 언어 분량: 종류마다 제목·본문·여럿(`{count}`). */
export type KindText = Readonly<Record<NotifyKind, { title: string; body: string; many?: string }>>;
export const kindText = (dict: Readonly<Record<string, string>>): KindText =>
  Object.fromEntries(
    Object.entries(KIND_COPY).map(([k, c]) => [
      k,
      { title: dict[c.title] ?? '', body: dict[c.body] ?? '', ...(c.many ? { many: dict[c.many] ?? '' } : {}) },
    ]),
  ) as unknown as KindText;
