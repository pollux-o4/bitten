import type { ActivityDto } from '@bitten/contracts';
import { computed, type Ref, ref } from 'vue';
import type { SharedGalleryApi } from './share-api';

/** 마지막으로 본 시각을 두는 곳(기기 로컬). 테스트는 메모리를 넘긴다. */
type SeenStore = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * SHARE-012 5~7: 활동(남이 내 그림에 남긴 좋아요·댓글). 원본은 host, 「새 활동」은 이 기기가 마지막으로 본 시각 이후 수.
 * 읽음은 host에 쓰지 않는다. 방장·참여자는 키가 달라 한 기기에서 섞이지 않는다.
 */
export function useActivity(
  api: Ref<Pick<SharedGalleryApi, 'activity'>>,
  side: string,
  seen: SeenStore = localStorage,
) {
  const key = `bitten-activity-seen:${side}`;
  const list = ref<ActivityDto[]>([]);
  const seenAt = ref(Number(seen.getItem(key) ?? 0));
  const load = async () => {
    list.value = await api.value.activity().catch(() => list.value);
  };
  const fresh = computed(() => list.value.filter((a) => a.at > seenAt.value).length);
  /** 활동을 열면 지금까지를 본 것으로. */
  const markSeen = () => {
    const newest = list.value.reduce((m, a) => Math.max(m, a.at), seenAt.value);
    seenAt.value = newest;
    seen.setItem(key, String(newest));
  };
  return { list, fresh, seenAt, load, markSeen };
}
