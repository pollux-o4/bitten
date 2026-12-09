import { statfs } from 'node:fs/promises';
import type { SpaceDto } from '@bitten/contracts';
import { HttpError } from './jobs.ts';
import { type Catalog, summarize } from './model-catalog.ts';
import type { Store } from './store.ts';

/** 남은 공간이 이 기준(5 GiB) 아래면 홈에 경고를 띄운다. */
export const LOW_SPACE_BYTES = 5 * 1024 * 1024 * 1024;

export interface SpaceProbe {
  statfs(): Promise<{ total: number; free: number }>;
}

export function createNodeSpaceProbe(dir: string): SpaceProbe {
  return {
    async statfs() {
      const s = await statfs(dir);
      const bsize = Number(s.bsize);
      return {
        total: bsize * Number(s.blocks),
        free: bsize * Number(s.bavail),
      };
    },
  };
}

/** 큰 작업(모델 받기·백업·이동) 전에 호출한다. 부족하면 507 space.insufficient로 거부한다. */
export async function ensureSpace(probe: SpaceProbe, requiredBytes: number): Promise<void> {
  if (requiredBytes <= 0) return;
  const { free } = await probe.statfs();
  if (free < requiredBytes) {
    throw new HttpError(507, '저장 공간이 부족해요.', 'space.insufficient');
  }
}

export async function getSpace(deps: {
  probe: SpaceProbe;
  store: Store;
  catalog: () => Promise<Catalog>;
  lowThresholdBytes?: number;
}): Promise<SpaceDto> {
  const [{ total, free }, catalog] = await Promise.all([deps.probe.statfs(), deps.catalog()]);
  const byLoc = deps.store.assets.sumSizeByLocation();
  const models = summarize(catalog).bytes;
  const threshold = deps.lowThresholdBytes ?? LOW_SPACE_BYTES;
  return {
    total,
    free,
    parts: {
      library: byLoc.library,
      trash: byLoc.trash,
      vault: byLoc.vault,
      models,
    },
    low: free < threshold,
  };
}
