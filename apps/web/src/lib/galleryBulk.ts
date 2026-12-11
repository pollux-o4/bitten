// GAL: 고른 사진 일괄 처리. 이동은 asset-flow가 토스트·되돌리기까지 맡고, 실패는 store.error로 드러난다.
import { interpolate, ko, t } from '@bitten/ui';
import { ref } from 'vue';
import { useAssetFlow } from './asset-flow';
import type { useGallerySelection } from './gallerySelection';
import { shareAssets } from './share';
import { useBitten } from './store';
import { notify } from './toast';

export function useGalleryBulk(sel: ReturnType<typeof useGallerySelection>) {
  const { setFavorite } = useBitten();
  const flow = useAssetFlow();
  const busy = ref(false);
  async function run(job: () => Promise<unknown>) {
    if (busy.value || !sel.count.value) return;
    busy.value = true;
    try {
      await job();
    } finally {
      busy.value = false;
    }
  }
  return {
    busy,
    move: (id: 'trash' | 'vault') =>
      run(async () => {
        if (await flow.perform(id, sel.ids())) sel.stop();
      }),
    fav: () =>
      run(async () => {
        const on = !sel.allFav.value;
        const list = sel.ids();
        if ((await setFavorite(list, on)) && on)
          notify({ message: interpolate(ko['asset.done.favorite'], { count: list.length }) });
      }),
    // 공유는 누른 순간(사용자 활성화)에 바로 부른다: run의 await를 거치면 브라우저가 거절할 수 있다.
    async share() {
      if (busy.value || !sel.count.value) return;
      const list = sel.ids();
      const r = await shareAssets(list);
      if (r === 'downloaded') notify({ message: interpolate(ko['asset.done.share'], { count: list.length }) });
      if (r === 'failed') notify({ message: t('asset.fail.share') });
      else if (r !== 'canceled') sel.stop();
    },
  };
}
