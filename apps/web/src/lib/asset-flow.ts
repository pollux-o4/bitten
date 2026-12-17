import { ref } from 'vue';
import { api } from './api';
import { type AssetActionId, assetAction } from './asset-actions';
import { createRouter } from './router';
import { useBitten } from './store';

// GAL-001 5
const router = createRouter();
const pending = ref<{ id: AssetActionId; ids: string[] }>();

async function execute(id: AssetActionId, ids: readonly string[]): Promise<boolean> {
  if (assetAction(id).needsVault && !(await api.vaultStatus().catch(() => undefined))?.unlocked) {
    pending.value = { id, ids: [...ids] };
    router.navigate({ kind: 'vault' });
    return false;
  }
  return !!(await useBitten().act(id, [...ids]));
}

export function useAssetFlow() {
  return {
    execute,
    async resume(move: (id: AssetActionId, ids: readonly string[]) => Promise<boolean>) {
      const p = pending.value;
      pending.value = undefined;
      if (p && (await move(p.id, p.ids))) router.navigate({ kind: 'gallery' });
    },
    pending,
  };
}
