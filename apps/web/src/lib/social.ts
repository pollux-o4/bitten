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
import { computed, onScopeDispose, type Ref, ref, watch } from 'vue';
import { createDmCipher, type OpenedMessage } from './dm-cipher';
import type { DmDeviceSource } from './dm-device';
import { safetyNumber } from './dm-seal';
import type { SharedGalleryApi } from './share-api';
import { useTask } from './task';

// SHARE-010, SHARE-011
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

/** TOFU: 처음 본 상대 열쇠를 기억하고 변경 시 경고. */
const SEEN = 'bitten-dm-seen:';
const POLL_MS = 3000;
const POLL_IDLE_TICKS = 10;
const seenChanged = (partner: string, ids: string[]) => {
  const now = [...ids].sort().join('|');
  const before = localStorage.getItem(SEEN + partner);
  if (before === null) localStorage.setItem(SEEN + partner, now);
  return before !== null && before !== now;
};

// ADR-0029
export function useMessages(api: Ref<SharedGalleryApi>, withKey: Ref<string | undefined>, device: DmDeviceSource) {
  const { keysOf, me, open, seal } = createDmCipher(api, device);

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
  const post = async (partner: string, text: string): Promise<OpenedMessage> => {
    const sealed = await seal(partner, text);
    noKeys.value = sealed === 'noKeys';
    if (typeof sealed === 'string') throw new Error(t(sealed === 'noKeys' ? 'dm.chat.cannotSend' : 'dm.chat.locked'));
    const sent = await api.value.send(partner, sealed);
    return { id: sent.id, at: sent.at, mine: true, text };
  };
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
      post,
    },
    messageText,
  );
  watch(chat.list, loadThreads, { immediate: true });

  const outbox = ref<(OpenedMessage & { to: string })[]>([]);
  let seq = 0;
  const deliver = async (id: string) => {
    const o = outbox.value.find((x) => x.id === id);
    if (!o?.text) return;
    o.state = 'sending';
    chat.error.value = '';
    try {
      const sent = await post(o.to, o.text);
      outbox.value = outbox.value.filter((x) => x.id !== id);
      if (withKey.value === o.to && !chat.list.value.some((m) => m.id === sent.id))
        chat.list.value = [...chat.list.value, sent];
    } catch (e) {
      o.state = 'failed';
      chat.error.value = e instanceof Error ? e.message : String(e);
    }
  };
  const send = (raw: string) => {
    const to = withKey.value;
    const checked = messageText(raw);
    if (!to || 'rejected' in checked) return;
    seq += 1;
    const id = `out-${seq}`;
    outbox.value = [...outbox.value, { id, to, at: Date.now(), mine: true, text: checked.ok, state: 'sending' }];
    void deliver(id);
  };
  const discard = (id: string) => {
    outbox.value = outbox.value.filter((x) => x.id !== id);
  };
  const lines = computed(() => [...chat.list.value, ...outbox.value.filter((o) => o.to === withKey.value)]);

  const refresh = async () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const partner = withKey.value;
    if (!partner) return loadThreads();
    if (noKeys.value) noKeys.value = !(await keysOf(partner).catch(() => undefined))?.theirs.length;
    const fresh = await api.value
      .thread(partner)
      .then((list) => open(partner, list))
      .catch(() => undefined);
    // 다른 대화로 옮겼거나 변경 없으면 스크롤 유지를 위해 건너뜀.
    if (!fresh || withKey.value !== partner) return;
    const last = (xs: readonly OpenedMessage[]) => xs.at(-1)?.id;
    if (fresh.length !== chat.list.value.length || last(fresh) !== last(chat.list.value)) chat.list.value = fresh;
  };
  let tick = 0;
  const timer = setInterval(() => {
    tick += 1;
    if (withKey.value || tick % POLL_IDLE_TICKS === 0) void refresh();
  }, POLL_MS);
  onScopeDispose(() => clearInterval(timer));
  const unread = computed(() => threads.value.reduce((n, th) => n + th.unread, 0));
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
  return {
    threads,
    unread,
    loadThreads,
    chat: { ...chat, send, retry: deliver, discard, lines },
    locked,
    noKeys,
    safety,
    changed,
    accept,
  };
}
