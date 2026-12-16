// SHARE-013 1~4: 글쓰기 초안. 첨부 목록(AttachItem) 순서가 정본이고 File은 열쇠로 찾는다.
import { attachmentKind } from '@bitten/contracts';
import type { AttachItem } from '@bitten/ui';
import { computed, onBeforeUnmount, type Ref, ref } from 'vue';
import { admitFiles, draftToDto, feedErrorCopy } from './post-draft';
import type { SharedGalleryApi } from './share-api';

export function usePostDraft(
  api: Ref<SharedGalleryApi>,
  defaultChannel: Ref<string | undefined>,
  onPublished: () => Promise<void>,
) {
  const open = ref(false);
  const body = ref('');
  const attachments = ref<AttachItem[]>([]);
  const channel = ref<string | undefined>();
  const sensitive = ref(false);
  const agreed = ref(false);
  const notice = ref<string>();
  const busy = ref(false);
  const files = new Map<string, File>();
  let seq = 0;

  const drop = (key: string) => {
    const a = attachments.value.find((x) => x.key === key);
    if (a?.src) URL.revokeObjectURL(a.src);
    files.delete(key);
  };
  function reset(): void {
    for (const a of attachments.value) drop(a.key);
    body.value = '';
    attachments.value = [];
    sensitive.value = false;
    agreed.value = false;
    notice.value = undefined;
  }
  function add(picked: File[]): void {
    const r = admitFiles(picked, attachments.value.length);
    notice.value = r.notice;
    const added = r.accepted.map((f): AttachItem => {
      const key = `draft:${++seq}`;
      files.set(key, f);
      return { key, kind: attachmentKind(f.type), src: URL.createObjectURL(f), name: f.name, size: f.size };
    });
    attachments.value = [...attachments.value, ...added];
  }
  function setAttachments(next: AttachItem[]): void {
    const keep = new Set(next.map((a) => a.key));
    for (const a of attachments.value) if (!keep.has(a.key)) drop(a.key);
    attachments.value = next;
  }
  const ordered = computed(() => attachments.value.flatMap((a) => files.get(a.key) ?? []));
  async function publish(): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    notice.value = undefined;
    try {
      const dto = await draftToDto({
        body: body.value,
        files: ordered.value,
        channel: channel.value,
        sensitive: sensitive.value,
        agreed: agreed.value,
      });
      await api.value.publishPost(dto);
      close();
      await onPublished();
    } catch (err) {
      notice.value = feedErrorCopy(err);
    } finally {
      busy.value = false;
    }
  }
  function show(): void {
    channel.value = defaultChannel.value;
    notice.value = undefined;
    open.value = true;
  }
  function close(): void {
    open.value = false;
    reset();
  }
  onBeforeUnmount(reset);
  return {
    open,
    body,
    attachments,
    channel,
    sensitive,
    agreed,
    notice,
    busy,
    add,
    setAttachments,
    publish,
    show,
    close,
  };
}
