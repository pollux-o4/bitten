// GAL-001
import type { JobDto, MemberShelfAct, MemberShelfDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { computed, type Ref, ref, shallowRef, watch } from 'vue';
import type { AssetActionId } from './asset-actions';
import type { GalleryPhoto, GalleryPort } from './gallery-port';
import { mineSource, openMine, type Photo, photoPrompt, usePhotoList } from './photo-source';
import { memberApi } from './share-api';

export function memberPhotos(jobs: Ref<readonly JobDto[]>) {
  // 폴링마다 다시 풀지 않도록 작업의 에셋 목록이 바뀔 때만 소스를 갱신.
  const sealedKey = computed(() => jobs.value.flatMap((j) => j.assetIds).join());
  const source = shallowRef(mineSource([]));
  watch(sealedKey, () => (source.value = mineSource(jobs.value)), { immediate: true });
  return usePhotoList(source);
}
export type MemberPhotos = ReturnType<typeof memberPhotos>;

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
  // GAL-001
  const shelf = ref<MemberShelfDto>({ favorites: [], trash: [] });
  const favs = computed(() => new Set(shelf.value.favorites));
  const binned = computed(() => new Map(shelf.value.trash.map((t) => [t.id, t.at])));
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
  async function favorite(ids: readonly string[], on: boolean) {
    const before = shelf.value;
    const next = new Set(before.favorites);
    for (const id of ids) on ? next.add(id) : next.delete(id);
    shelf.value = { ...before, favorites: [...next] };
    try {
      return await send(on ? 'favorite' : 'unfavorite', ids);
    } catch (e) {
      shelf.value = before;
      throw e;
    }
  }
  const MOVES: Partial<Record<AssetActionId, MemberShelfAct>> = { trash: 'trash', restore: 'restore', purge: 'purge' };
  async function move(id: AssetActionId, ids: readonly string[]) {
    const act = MOVES[id];
    if (!act) return false;
    await send(act, ids);
    if (act === 'purge') await reload();
    return true;
  }
  return {
    role: 'member',
    photos: computed(() => opened.value.filter((p) => !binned.value.has(p.id))),
    phase: computed(() => phase.value),
    sharing: computed(() => true),
    note: computed(() => t('share.mine.room', { host: s.room.value })),
    thumb: src,
    src,
    reload: () => Promise.all([reload(), load()]),
    favorite,
    move,
    async publishable(id) {
      return { bytes: await openMine(id), settings: items.value.find((p) => p.id === id)?.settings };
    },
    publishing: ref<string>(),
    bin: {
      items: computed(() =>
        opened.value.flatMap((p) => {
          const at = binned.value.get(p.id);
          return at === undefined ? [] : [{ ...p, trashedAt: at }];
        }),
      ),
      load,
      empty: () =>
        move(
          'purge',
          shelf.value.trash.map((t) => t.id),
        ),
      dependents: async () => 0,
    },
  };
}
