import { ref } from 'vue';
import { api } from './api';
import { type AssetActionId, assetAction } from './asset-actions';
import { useBitten } from './store';

/**
 * 방장 사진 동작 실행(GAL-001 5 방장 포트의 move): 잠긴 비밀 폴더 열기 → 실행. 알림·되돌리기는 gallery-acts가 맡는다.
 * 화면 이동은 해시로만 해서 App에 묶이지 않는다.
 */
/** 비밀 폴더를 열어야 이어 갈 수 있는 동작(연 뒤 자동으로 마저 한다). */
const pending = ref<{ id: AssetActionId; ids: string[] }>();

async function execute(id: AssetActionId, ids: readonly string[]): Promise<boolean> {
  if (assetAction(id).needsVault && !(await api.vaultStatus().catch(() => undefined))?.unlocked) {
    // 잠겨 있으면 하던 일을 기억하고 비밀 폴더로 간다: 열고 나면 resume이 마저 한다.
    pending.value = { id, ids: [...ids] };
    location.hash = '#vault';
    return false;
  }
  return !!(await useBitten().act(id, [...ids]));
}

export function useAssetFlow() {
  return {
    execute,
    /** 비밀 폴더가 열린 직후: 기다리던 동작을 마저 하고(알림 포함) 원래 갤러리로 돌아간다. */
    async resume(move: (id: AssetActionId, ids: readonly string[]) => Promise<boolean>) {
      const p = pending.value;
      pending.value = undefined;
      if (p && (await move(p.id, p.ids))) location.hash = '#gallery';
    },
    pending,
  };
}
