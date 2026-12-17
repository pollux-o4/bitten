import type { AttachItem, StoryPerson } from '@bitten/ui';
import { computed, type Ref, ref, shallowRef } from 'vue';
import type { useCircle } from './circle';
import type { StoryLaneOf } from './circle-seen';
import type { hostLikes } from './feed';
import { ago } from './format';
import { type Photo, photoPrompt } from './photo-source';
import { attachItems } from './post-draft';
import type { SharedGalleryApi } from './share-api';

/** 글의 그림·동영상 칸: 첨부가 있으면 첨부, 옛 글은 목록이 받은 그림 하나. */
export const postMedia =
  (api: Ref<SharedGalleryApi>, srcs: Ref<Record<string, string | null>>) =>
  (p: Photo): AttachItem[] => {
    if (p.attachments?.length) return attachItems({ id: p.id, attachments: p.attachments }, api.value.attachmentUrl);
    const src = srcs.value[p.id];
    return src ? [{ key: `${p.id}:0`, kind: 'image', src }] : [];
  };

/**
 * SHARE-015 피드 스토리 연결: 순서·시작은 열 때 한 번(lanes), 글 내용(좋아요 등)은 피드 목록을 그대로 따른다.
 * 서클 칸에 글이 있으면 스토리, 없으면(또는 나) 프로필. 답장은 댓글(SHARE-010): 실패하면 sent가 오지 않아 칸의 글이 남는다.
 */
export function useStory(o: {
  api: Ref<SharedGalleryApi>;
  items: Ref<readonly Photo[]>;
  circle: ReturnType<typeof useCircle>;
  likes: ReturnType<typeof hostLikes>;
  name: (key: string) => string;
  media: (p: Photo) => AttachItem[];
}) {
  const shown = shallowRef<{ lanes: StoryLaneOf[]; lane: number; origin: DOMRect | undefined }>();
  const sent = ref(false);
  const byId = computed(() => new Map(o.items.value.map((p) => [p.id, p])));
  const itemOf = (p: Photo): StoryPerson['items'][number] => {
    const m = o.media(p).find((a) => a.kind === 'image' || a.kind === 'video');
    return {
      key: p.id,
      kind: m?.kind === 'video' ? 'video' : 'image',
      src: m?.src,
      poster: m?.poster,
      alt: p.alt,
      text: m ? undefined : (p.body ?? photoPrompt(p)),
      when: ago(p.createdAt),
      liked: !!p.liked,
    };
  };
  const people = computed<StoryPerson[]>(() =>
    (shown.value?.lanes ?? []).map((l) => ({
      key: l.key,
      name: o.name(l.key),
      src: o.circle.face(l.key),
      start: l.start,
      fresh: l.fresh,
      items: l.ids.flatMap((id) => {
        const p = byId.value.get(id);
        return p ? [itemOf(p)] : [];
      }),
    })),
  );
  let sentTimer = 0;
  const view = computed(() =>
    shown.value
      ? { people: people.value, lane: shown.value.lane, origin: shown.value.origin, sent: sent.value }
      : undefined,
  );
  const open = (key: string, from: HTMLElement | null) => {
    const lanes = o.circle.stories();
    const lane = lanes.findIndex((l) => l.key === key);
    if (lane < 0) return o.circle.visit(key);
    shown.value = { lanes, lane, origin: from?.querySelector('.face')?.getBoundingClientRect() };
  };
  const on = {
    seen(key: string, id: string) {
      const p = byId.value.get(id);
      if (p) o.circle.markSeen(key, p.createdAt);
    },
    like(id: string, on: boolean) {
      const p = byId.value.get(id);
      if (p) void o.likes.set(p, on);
    },
    async reply(id: string, text: string) {
      sent.value = false;
      const ok = await o.api.value.addComment(id, text).then(
        () => true,
        () => false,
      );
      if (!ok) return;
      sent.value = true;
      clearTimeout(sentTimer);
      sentTimer = window.setTimeout(() => (sent.value = false), 2000);
    },
    profile(key: string) {
      shown.value = undefined;
      o.circle.visit(key);
    },
    close: () => {
      shown.value = undefined;
    },
  };
  return { view, on, open };
}
