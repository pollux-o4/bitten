import { existsSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import type { AssetDto, AssetLocation } from '@bitten/contracts';

type LegacyAsset = AssetDto & { sha256?: string; hidden?: boolean };

export function migrateLegacyAssets(
  dir: string,
  assets: { put(record: AssetDto & { sha256?: string }): unknown },
): void {
  const legacy = join(dir, 'assets.json');
  if (!existsSync(legacy)) return;
  const now = Date.now();
  for (const raw of JSON.parse(readFileSync(legacy, 'utf8')) as LegacyAsset[]) {
    const { hidden, ...rest } = raw;
    const location: AssetLocation = rest.location ?? (hidden ? 'trash' : 'library');
    void assets.put({
      ...rest,
      location,
      ...(location === 'trash' && rest.trashedAt === undefined ? { trashedAt: now } : {}),
    });
  }
  renameSync(legacy, `${legacy}.migrated`);
}
