// GAL-001 5 방장 쪽 GalleryPort: 평문 에셋(store가 정본)과 방장 PC 동작(즐겨찾기·공유·이동).
import { t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from './api';
import { useAssetFlow } from './asset-flow';
import type { GalleryPort } from './gallery-port';
import { assetBlob, shareAssets } from './share';
import { shareApi } from './share-api';
import { useBitten } from './store';
import { notify } from './toast';

export function ownerGallery(): GalleryPort {
  const { state, setFavorite, loadTrash, emptyTrash } = useBitten();
  const flow = useAssetFlow();
  const sharing = ref(false);
  const byId = computed(() => new Map(state.assets.map((a) => [a.id, a])));
  const reload = () =>
    shareApi
      .state()
      .then((s) => (sharing.value = s.enabled))
      .catch(() => undefined);
  return {
    role: 'owner',
    photos: computed(() => state.assets),
    // 연결 전에도 이미 든 사진은 바로 보인다(빈 화면 깜박임 대신 불러오는 중).
    phase: computed(() => (state.loaded || state.assets.length ? 'ready' : 'loading')),
    sharing: computed(() => sharing.value),
    note: computed(() => ''),
    thumb: (id) => api.fileUrl(id, 'thumb'),
    src: (id) => api.fileUrl(id),
    reload,
    bin: {
      items: computed(() => state.trash),
      load: loadTrash,
      restore: (ids) => flow.perform('restore', [...ids]),
      purge: (ids) => flow.perform('purge', [...ids]),
      empty: emptyTrash,
      dependents: (ids) => api.childrenCount([...ids]).then((r) => r.count),
    },
    async act(act, ids) {
      const list = [...ids];
      if (act === 'share') {
        // 공유는 누른 순간(사용자 활성화)에 부른다: 앞에 await가 있으면 브라우저가 거절할 수 있다.
        const r = await shareAssets(list);
        if (r === 'downloaded') notify({ message: t('asset.done.share', { count: list.length }) });
        if (r === 'failed') notify({ message: t('asset.fail.share') });
        return r === 'shared' || r === 'downloaded';
      }
      if (act === 'favorite') {
        const on = !list.every((id) => byId.value.get(id)?.favorite);
        if ((await setFavorite(list, on)) && on) notify({ message: t('asset.done.favorite', { count: list.length }) });
        return false;
      }
      return flow.perform(act, list);
    },
    async publishable(id) {
      const bytes = new Uint8Array(await (await assetBlob(id)).arrayBuffer());
      return { bytes, settings: { prompt: byId.value.get(id)?.prompt } };
    },
  };
}
