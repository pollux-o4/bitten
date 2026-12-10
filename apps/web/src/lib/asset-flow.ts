import { interpolate, ko } from '@bitten/ui';
import { ref } from 'vue';
import { api } from './api';
import { type AssetActionId, assetAction } from './asset-actions';
import { useBitten } from './store';
import { notify } from './toast';

/**
 * 사진 동작의 흐름 하나(Facade): 잠긴 비밀 폴더 열기 → 실행 → 결과 토스트(되돌리기 포함).
 * 뷰어·휴지통·비밀 폴더가 같은 규칙을 쓴다. 화면 이동은 해시로만 해서 App에 묶이지 않는다.
 */
/** 비밀 폴더를 열어야 이어 갈 수 있는 동작(연 뒤 자동으로 마저 한다). */
const pending = ref<{ id: AssetActionId; ids: string[] }>();

async function perform(id: AssetActionId, ids: string[]): Promise<boolean> {
  const a = assetAction(id);
  if (a.needsVault && !(await api.vaultStatus().catch(() => undefined))?.unlocked) {
    // 잠겨 있으면 하던 일을 기억하고 비밀 폴더로 간다: 열고 나면 resume이 마저 한다.
    pending.value = { id, ids };
    location.hash = '#vault';
    return false;
  }
  if (!(await useBitten().act(id, ids))) return false;
  const back = a.undo;
  notify({
    message: interpolate(ko[a.done], { count: ids.length }),
    ...(back ? { undo: async () => void (await perform(back, ids)) } : {}),
  });
  return true;
}

export function useAssetFlow() {
  return {
    perform,
    /** 비밀 폴더가 열린 직후: 기다리던 동작을 마저 하고 원래 갤러리로 돌아간다. */
    async resume() {
      const p = pending.value;
      pending.value = undefined;
      if (p && (await perform(p.id, p.ids))) location.hash = '#gallery';
    },
    pending,
  };
}
