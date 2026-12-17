// NOTI-002: 수신자 결정(revoked·paused·행위자 본인 제외), fire-and-forget 발송(404/410이면 구독 삭제), 저장소 Decorator.
import { NOTIFY_RULES, type NotifyKind, type NotifyPayload } from '@bitten/contracts';
import { authorOf, HOST_ID } from '../share-actor.ts';
import type { Store } from '../store.ts';
import type { PushPort } from './sender.ts';

type SocialEvent =
  | { kind: 'comment'; itemId: string; itemOwner: string; actor: string }
  | { kind: 'like'; itemId: string; itemOwner: string; actor: string }
  | { kind: 'message'; to: string; fromAuthor: string; actor: string }
  | { kind: 'post'; itemId: string; actor: string };

type JobEvent = { kind: 'job.done' | 'job.failed'; jobId: string };

function isActiveRecipient(store: Store, who: string): boolean {
  if (who === 'owner') return true;
  const member = store.shareMembers.get(who);
  return Boolean(member && !member.revoked && !member.paused);
}

function jobRecipient(store: Store, jobId: string): string[] {
  const ownerMember = store.shareMembers.list().find((m) => !m.revoked && m.jobs.includes(jobId));
  const target = ownerMember ? ownerMember.id : 'owner';
  return isActiveRecipient(store, target) ? [target] : [];
}

function directRecipient(store: Store, target: string, actor: string): string[] {
  if (target === actor) return [];
  return isActiveRecipient(store, target) ? [target] : [];
}

function resolveRecipients(store: Store, event: SocialEvent | JobEvent): string[] {
  if (event.kind === 'job.done' || event.kind === 'job.failed') return jobRecipient(store, event.jobId);
  if (event.kind === 'comment' || event.kind === 'like') return directRecipient(store, event.itemOwner, event.actor);
  if (event.kind === 'message') return directRecipient(store, event.to, event.actor);
  if (event.kind === 'post') {
    const activeMembers = store.shareMembers
      .list()
      .filter((m) => !m.revoked && !m.paused)
      .map((m) => m.id);
    return ['owner', ...activeMembers].filter((who) => who !== event.actor);
  }
  return [];
}

function eventRef(event: SocialEvent | JobEvent): string {
  if (event.kind === 'job.done' || event.kind === 'job.failed') return event.jobId;
  if (event.kind === 'message') return event.fromAuthor;
  if (event.kind === 'comment' || event.kind === 'like' || event.kind === 'post') return event.itemId;
  return '';
}

export interface Notifier {
  notifySocial(event: SocialEvent): void;
  notifyJob(jobId: string, kind: 'job.done' | 'job.failed'): void;
}

export function createNotifier(deps: { store: Store; push: PushPort; now: () => number }): Notifier {
  const dispatch = (kind: NotifyKind, ref: string, recipients: string[]) => {
    if (recipients.length === 0) return;
    const rule = NOTIFY_RULES[kind];
    const payload: NotifyPayload = { v: 1, kind, ref, at: deps.now() };
    const targets = new Set(recipients);
    for (const sub of deps.store.pushSubscriptions.list()) {
      if (!targets.has(sub.who) || !sub.kinds.includes(kind)) continue;
      void deps.push
        .send(sub, payload, rule)
        .then((res) => {
          if (res === 'gone') deps.store.pushSubscriptions.remove(sub.id);
        })
        .catch(() => undefined);
    }
  };

  return {
    notifySocial(event) {
      dispatch(event.kind, eventRef(event), resolveRecipients(deps.store, event));
    },
    notifyJob(jobId, kind) {
      const event: JobEvent = { kind, jobId };
      dispatch(kind, eventRef(event), resolveRecipients(deps.store, event));
    },
  };
}

/** 공용 갤러리 행위자 id(방장 = HOST_ID) → 푸시 구독 주인(방장 = 'owner'). */
const subscriberOf = (actor: string): string => (actor === HOST_ID ? 'owner' : actor);

/**
 * NOTI-002 Decorator: 저장소의 「새 기록」에서 사건을 읽는다(작업 전이·댓글·좋아요·메시지·게시).
 * 서비스 코드는 알림을 모르고, 같은 id를 다시 저장(읽음 표시·고정 등)하면 사건이 아니다.
 */
type Saving<T> = { get(id: string): T | undefined; save(doc: T): void };
const onNew = <C extends Saving<{ id: string }>>(c: C, emit: (doc: Parameters<C['save']>[0]) => void): C => ({
  ...c,
  save(doc: Parameters<C['save']>[0]) {
    const isNew = !c.get(doc.id);
    c.save(doc);
    if (isNew) emit(doc);
  },
});

export function withNotify(store: Store, n: Notifier): Store {
  const ownerOf = (item: string) => store.sharedItems.get(item)?.owner ?? '';
  return {
    ...store,
    saveJob(job) {
      const prev = store.getJob(job.id);
      store.saveJob(job);
      if (prev?.status !== 'queued' && prev?.status !== 'running') return;
      if (job.status === 'done' || job.status === 'failed') n.notifyJob(job.id, `job.${job.status}`);
    },
    comments: onNew(store.comments, (r) =>
      n.notifySocial({
        kind: 'comment',
        itemId: r.item,
        itemOwner: subscriberOf(ownerOf(r.item)),
        actor: subscriberOf(r.owner),
      }),
    ),
    likes: onNew(store.likes, (r) =>
      n.notifySocial({
        kind: 'like',
        itemId: r.item,
        itemOwner: subscriberOf(ownerOf(r.item)),
        actor: subscriberOf(r.owner),
      }),
    ),
    messages: onNew(store.messages, (r) =>
      n.notifySocial({
        kind: 'message',
        to: subscriberOf(r.to),
        fromAuthor: authorOf(r.from),
        actor: subscriberOf(r.from),
      }),
    ),
    sharedItems: onNew(store.sharedItems, (r) =>
      n.notifySocial({ kind: 'post', itemId: r.id, actor: subscriberOf(r.owner) }),
    ),
  };
}
