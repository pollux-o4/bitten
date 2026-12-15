import {
  type CommentDto,
  commentText,
  type MessageDto,
  messageText,
  type Text,
  type ThreadDto,
} from '@bitten/contracts';
import { computed, type Ref, ref, watch } from 'vue';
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

/** 대화 목록 + 열린 대화. 열면 host가 읽음으로 바꾸므로 목록 배지도 다시 읽는다. */
export function useMessages(api: Ref<SharedGalleryApi>, withKey: Ref<string | undefined>) {
  const threads = ref<ThreadDto[]>([]);
  const loadThreads = async () => {
    threads.value = await api.value.threads().catch(() => []);
  };
  const chat = useTextList<MessageDto>(
    withKey,
    { load: (a) => api.value.thread(a), post: (a, text) => api.value.send(a, text) },
    messageText,
  );
  watch(chat.list, loadThreads, { immediate: true });
  const unread = computed(() => threads.value.reduce((n, th) => n + th.unread, 0));
  return { threads, unread, loadThreads, chat };
}
