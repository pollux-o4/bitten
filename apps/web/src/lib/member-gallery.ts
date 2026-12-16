// GAL-001 5 참여자 쪽 GalleryPort: 이 기기에서 푼 봉인본(SHARE-008)을 방장 에셋과 같은 모양으로.
import type { JobDto, MemberShelfAct, MemberShelfDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { computed, type Ref, ref, shallowRef, watch } from 'vue';
import type { GalleryPhoto, GalleryPort } from './gallery-port';
import { mineSource, openMine, type Photo, photoPrompt, usePhotoList } from './photo-source';
import { memberApi } from './share-api';

/** 참여자 내 그림 목록 하나(SSoT): 홈(GenPort)과 갤러리가 같은 풀이 결과를 쓴다(두 번 풀지 않는다). */
export function memberPhotos(jobs: Ref<readonly JobDto[]>) {
  // 폴링마다 다시 풀지 않게: 그림이 있는 작업이 바뀔 때만 소스를 갈아 끼운다.
  const sealedKey = computed(() => jobs.value.flatMap((j) => j.assetIds).join());
  const source = shallowRef(mineSource([]));
  watch(sealedKey, () => (source.value = mineSource(jobs.value)), { immediate: true });
  return usePhotoList(source);
}
export type MemberPhotos = ReturnType<typeof memberPhotos>;

/** 푼 한 장 → 갤러리 한 장. 만든 작업에서 모델·크기·때를 가져온다. */
export function memberPhoto(p: Photo, job: JobDto | undefined, favorite = false): GalleryPhoto {
  return {
    id: p.id,
    prompt: photoPrompt(p) ?? job?.prompt ?? '',
    model: job?.model ?? '',
    width: job?.width ?? 0,
    height: job?.height ?? 0,
    createdAt: p.createdAt,
    favorite,
  };
}

export function memberGallery(s: { jobs: Ref<readonly JobDto[]>; room: Ref<string>; list: MemberPhotos }): GalleryPort {
  const { items, srcs, phase, reload } = s.list;
  const jobOf = computed(() => new Map(s.jobs.value.flatMap((j) => j.assetIds.map((id) => [id, j] as const))));
  const src = (id: string) => srcs.value[id] ?? '';
  // GAL-001 6: 정리 상태는 host가 정본, 화면은 받은 값만 비춘다.
  const shelf = ref<MemberShelfDto>({ favorites: [], trash: [] });
  const favs = computed(() => new Set(shelf.value.favorites));
  const binned = computed(() => new Set(shelf.value.trash.map((t) => t.id)));
  /** 풀린 장만 칸이 된다(못 푼 장은 잠김 상태가 알린다). */
  const opened = computed(() =>
    items.value.filter((p) => srcs.value[p.id]).map((p) => memberPhoto(p, jobOf.value.get(p.id), favs.value.has(p.id))),
  );
  const send = async (act: MemberShelfAct, ids: readonly string[]) => {
    shelf.value = await memberApi.shelfAct(act, ids);
    return true;
  };
  const load = () =>
    memberApi.shelf().then(
      (v) => (shelf.value = v),
      () => undefined,
    );
  const purge = async (ids: readonly string[]) => {
    await send('purge', ids);
    await reload(); // 지운 봉인본은 목록에서도 빠진다.
    return true;
  };
  return {
    role: 'member',
    photos: computed(() => opened.value.filter((p) => !binned.value.has(p.id))),
    phase: computed(() => phase.value),
    sharing: computed(() => true),
    note: computed(() => t('share.mine.room', { host: s.room.value })),
    thumb: src,
    src,
    reload: () => Promise.all([reload(), load()]),
    async act(act, ids) {
      if (act === 'favorite') {
        await send(ids.every((id) => favs.value.has(id)) ? 'unfavorite' : 'favorite', ids);
        return false;
      }
      return act === 'trash' ? send('trash', ids) : false;
    },
    async publishable(id) {
      return { bytes: await openMine(id), settings: items.value.find((p) => p.id === id)?.settings };
    },
    bin: {
      items: computed(() => opened.value.filter((p) => binned.value.has(p.id))),
      load,
      restore: (ids) => send('restore', ids),
      purge,
      empty: () => purge(shelf.value.trash.map((t) => t.id)),
      dependents: async () => 0,
    },
  };
}
