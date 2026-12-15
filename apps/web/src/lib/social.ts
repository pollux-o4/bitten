import {
  type CommentDto,
  commentText,
  keyId,
  type MessageDto,
  messageText,
  type Text,
  type ThreadDto,
} from '@bitten/contracts';
import { t } from '@bitten/ui';
import { computed, type Ref, ref, watch } from 'vue';
import type { DmDeviceSource } from './dm-device';
import { type DmKey, newNonce, openFrom, safetyNumber, sealFor, withIds } from './dm-seal';
import type { SharedGalleryApi } from './share-api';
import { useTask } from './task';

/**
 * SHARE-010 댓글 · SHARE-011 메시지: 둘 다 「한 대상의 글 목록 + 보내기」(Template Method의 공통 뼈대).
 * 글 판정은 contracts 함수 하나(web·host 같음), 실패 문구는 useTask 하나에 모인다.
 */
function useTextList<T extends { id: string }>(
  target: Ref<string | undefined>,
  io: { load: (on: string) => Promise<T[]>; post: (on: string, text: string) => Promise<T> },
  judge: (raw: string) => Text,
) {
  const list = ref<T[]>([]) as Ref<T[]>;
  const task = useTask();
  const load = () =>
    task.run(async () => {
      list.value = target.value ? await io.load(target.value) : [];
    });
  watch(target, load, { immediate: true });
  const send = (raw: string) =>
    task.run(async () => {
      const on = target.value;
      const checked = judge(raw);
      if (!on || 'rejected' in checked) return false;
      list.value = [...list.value, await io.post(on, checked.ok)];
      return true;
    });
  return { list, load, send, ...task };
}

/** 열린 그림의 댓글. 지우기는 화면에 바로 반영한다(실패하면 다시 불러온다). */
export function useComments(api: Ref<SharedGalleryApi>, item: Ref<string | undefined>) {
  const base = useTextList<CommentDto>(
    item,
    { load: (id) => api.value.comments(id), post: (id, text) => api.value.addComment(id, text) },
    commentText,
  );
  const remove = (comment: string) =>
    base.run(async () => {
      const id = item.value;
      if (!id) return;
      base.list.value = base.list.value.filter((c) => c.id !== comment);
      await api.value.removeComment(id, comment).catch(async (e) => {
        await base.load();
        throw e;
      });
    });
  return { ...base, remove };
}

/** 풀어 본 글. text가 없으면 이 기기에서 열 수 없는 글(열쇠 없음·검증 실패). */
export interface OpenedMessage {
  id: string;
  at: number;
  mine: boolean;
  text?: string;
}
type ThreadKeys = { partner: string; mine: DmKey[]; theirs: DmKey[] };

/** 처음 본 상대 열쇠를 기억한다(TOFU). 바뀌면 화면이 경고하고, 사람이 안전 번호를 대조한 뒤 받아들인다. */
const SEEN = 'bitten-dm-seen:';
const seenChanged = (partner: string, ids: string[]) => {
  const now = [...ids].sort().join('|');
  const before = localStorage.getItem(SEEN + partner);
  if (before === null) localStorage.setItem(SEEN + partner, now);
  return before !== null && before !== now;
};

/**
 * SHARE-011 대화 목록 + 열린 대화(종단간 암호화, ADR-0029). 열쇠·봉하기·풀기는 이 기기에서만 일어난다.
 * 열면 host가 읽음으로 바꾸므로 목록 배지도 다시 읽는다.
 */
export function useMessages(api: Ref<SharedGalleryApi>, withKey: Ref<string | undefined>, device: DmDeviceSource) {
  const keyCache = new Map<string, Promise<ThreadKeys>>();
  const keysOf = (partner: string) => {
    let k = keyCache.get(partner);
    if (!k) {
      k = api.value
        .dmKeys(partner)
        .then(async (d) => ({ partner, mine: await withIds(d.mine), theirs: await withIds(d.theirs) }));
      k.catch(() => keyCache.delete(partner));
      keyCache.set(partner, k);
    }
    return k;
  };
  const me = async (keys: ThreadKeys) => {
    const d = await device.pick({ mine: keys.mine.map((k) => k.key), theirs: [] });
    return d === 'locked' ? undefined : { priv: d.priv, id: await keyId(d.key) };
  };
  const open = async (partner: string, list: MessageDto[]): Promise<OpenedMessage[]> => {
    const keys = await keysOf(partner);
    const mine = await me(keys);
    return Promise.all(
      list.map(async (m) => {
        const text = mine ? await openFrom(mine, m, keys) : undefined;
        return { id: m.id, at: m.at, mine: m.mine, ...(text === undefined ? {} : { text }) };
      }),
    );
  };

  const threads = ref<(Omit<ThreadDto, 'last'> & { last: OpenedMessage })[]>([]);
  const loadThreads = async () => {
    const rows = await api.value.threads().catch(() => [] as ThreadDto[]);
    threads.value = await Promise.all(
      rows.map(async (th) => ({
        ...th,
        last: (await open(th.with, [th.last]).catch(() => []))[0] ?? {
          id: th.last.id,
          at: th.last.at,
          mine: th.last.mine,
        },
      })),
    );
  };

  const locked = ref(false);
  const noKeys = ref(false);
  const safety = ref<string[]>([]);
  const changed = ref(false);
  const chat = useTextList<OpenedMessage>(
    withKey,
    {
      load: async (partner) => {
        const keys = await keysOf(partner);
        const mine = await me(keys);
        locked.value = !mine;
        noKeys.value = !keys.theirs.length;
        safety.value = await safetyNumber([...keys.mine, ...keys.theirs].map((k) => k.id));
        changed.value = seenChanged(
          partner,
          keys.theirs.map((k) => k.id),
        );
        return open(partner, await api.value.thread(partner));
      },
      post: async (partner, text) => {
        const keys = await keysOf(partner);
        const sender = await me(keys);
        if (!sender || !keys.theirs.length) throw new Error(t('dm.chat.cannotSend'));
        const nonce = newNonce();
        const envelopes = await sealFor(sender, [...keys.theirs, ...keys.mine], { text, partner, nonce });
        const sent = await api.value.send(partner, { nonce, envelopes });
        return { id: sent.id, at: sent.at, mine: true, text };
      },
    },
    messageText,
  );
  watch(chat.list, loadThreads, { immediate: true });
  const unread = computed(() => threads.value.reduce((n, th) => n + th.unread, 0));
  /** 안전 번호를 대조했다: 지금 열쇠를 기억한다. */
  const accept = async () => {
    const partner = withKey.value;
    if (!partner) return;
    localStorage.removeItem(SEEN + partner);
    seenChanged(
      partner,
      (await keysOf(partner)).theirs.map((k) => k.id),
    );
    changed.value = false;
  };
  return { threads, unread, loadThreads, chat, locked, noKeys, safety, changed, accept };
}
