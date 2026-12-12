// goal-backup/m1 · BAK-001: 전체 백업(.bitten = zip)·미리보기·되살리기·PNG 내보내기.
import type { IncomingMessage } from 'node:http';
import type { AssetLocation, BackupPreviewDto, BackupResultDto, CustomDto } from '@bitten/contracts';
import { allOrNothing } from './all-or-nothing.ts';
import type { AssetService } from './assets.ts';
import { HttpError } from './errors.ts';
import { embedPngTextChunks } from './png-text.ts';
import { ensureSpace, type SpaceProbe } from './space.ts';
import type { AssetRecord, Store } from './store.ts';
import type { VaultService } from './vault.ts';
import { invalidBackup, readZip, UTF8_DEC, UTF8_ENC, ZipBuilder } from './zip.ts';

export { readZip } from './zip.ts';

interface BackupManifestV1 {
  version: 1;
  createdAt: number;
  assets: AssetRecord[];
  customs: CustomDto[];
  models: Array<{ name: string; size: number }>;
}

/** 버전별 Strategy 표: 옛 백업 형식도 v1으로 정규화한다. */
const MANIFEST_STRATEGIES: Record<number, (raw: Record<string, unknown>) => BackupManifestV1> = {
  1: (raw) => {
    if (
      typeof raw.createdAt !== 'number' ||
      !Array.isArray(raw.assets) ||
      !Array.isArray(raw.customs) ||
      !Array.isArray(raw.models)
    ) {
      invalidBackup();
    }
    return {
      version: 1,
      createdAt: raw.createdAt,
      assets: raw.assets as AssetRecord[],
      customs: raw.customs as CustomDto[],
      models: raw.models as Array<{ name: string; size: number }>,
    };
  },
};

function parseManifest(files: Map<string, Uint8Array>): BackupManifestV1 {
  const rawBytes = files.get('manifest.json');
  if (!rawBytes) invalidBackup();
  let parsed: unknown;
  try {
    parsed = JSON.parse(UTF8_DEC.decode(rawBytes));
  } catch {
    invalidBackup();
  }
  if (!parsed || typeof parsed !== 'object') invalidBackup();
  const obj = parsed as Record<string, unknown>;
  const strategy = typeof obj.version === 'number' ? MANIFEST_STRATEGIES[obj.version] : undefined;
  if (!strategy) invalidBackup();
  return strategy(obj);
}

/** 영구 삭제는 휴지통을 거친다(정문 규칙). */
async function discard(assets: AssetService, ids: string[]): Promise<void> {
  assets.trash(ids);
  await assets.purge(ids);
}

export interface BackupDeps {
  store: Store;
  assets: AssetService;
  vault?: VaultService;
  spaceProbe?: SpaceProbe;
  models?: () => Array<{ name: string; size: number }>;
  now?: () => number;
}

export async function createBackup(
  deps: BackupDeps,
  opts: { includeVault: boolean; req?: IncomingMessage },
): Promise<{ bytes: Uint8Array; filename: string }> {
  if (opts.includeVault && deps.vault && !deps.vault.isUnlocked(opts.req)) {
    throw new HttpError(403, '비밀 폴더 잠김', 'vault.locked');
  }

  const locations: AssetLocation[] = opts.includeVault ? ['library', 'trash', 'vault'] : ['library', 'trash'];
  const records = locations.flatMap((loc) => deps.store.assets.list(loc));
  const estimatedBytes = records.length * 1024 * 64 + 1024 * 64;
  if (deps.spaceProbe) {
    await ensureSpace(deps.spaceProbe, estimatedBytes);
  }

  const builder = new ZipBuilder();
  const exportedAssets: AssetRecord[] = [];

  for (const record of records) {
    let fileBytes: Uint8Array;
    if (record.location === 'vault') {
      // 비밀 폴더는 암호화된 채로 백업한다.
      const enc = await deps.vault?.blobs?.get(record.id);
      if (!enc) continue;
      fileBytes = enc;
    } else {
      const res = await deps.assets.file(record.id, opts.req);
      fileBytes = res.bytes;
    }
    builder.add(`images/${record.id}.png`, fileBytes);
    exportedAssets.push(record);
  }

  const nowMs = (deps.now ?? Date.now)();
  const manifest: BackupManifestV1 = {
    version: 1,
    createdAt: nowMs,
    assets: exportedAssets,
    customs: deps.store.customs.list(),
    models: deps.models ? deps.models() : [],
  };
  builder.add('manifest.json', UTF8_ENC.encode(JSON.stringify(manifest)));

  const d = new Date(nowMs);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const filename = `bitten-백업-${yyyy}-${mm}-${dd}.bitten`;

  return { bytes: builder.build(), filename };
}

export function previewBackup(zipBytes: Uint8Array): BackupPreviewDto {
  const files = readZip(zipBytes);
  const manifest = parseManifest(files);
  const vaultPhotos = manifest.assets.filter((a) => a.location === 'vault').length;
  return {
    createdAt: manifest.createdAt,
    photos: manifest.assets.length - vaultPhotos,
    customs: manifest.customs.length,
    vaultPhotos,
    models: manifest.models.map((m) => m.name),
  };
}

type Asset = BackupManifestV1['assets'][number];
type OnUndo = (undo: () => unknown) => void;

interface RestoreContext {
  deps: BackupDeps;
  files: Map<string, Uint8Array>;
  replacedIds: Set<string>;
  existingBySha: Set<string>;
  onUndo: OnUndo;
}

// 같은 내용(sha256)이나 남아 있는 같은 id면 건너뛴다.
function isDuplicate(ctx: RestoreContext, record: Asset): boolean {
  if (record.sha256 && ctx.existingBySha.has(record.sha256)) return true;
  return Boolean(ctx.deps.store.assets.get(record.id)) && !ctx.replacedIds.has(record.id);
}

async function restoreAsset(ctx: RestoreContext, record: Asset): Promise<void> {
  const { deps, onUndo } = ctx;
  const imgBytes = ctx.files.get(`images/${record.id}.png`);
  if (!imgBytes) invalidBackup();
  // replace 대상과 id가 겹치면 새 id로 들여 기존 행을 지우기 전까지 둘 다 유지한다.
  const id = ctx.replacedIds.has(record.id) ? `${record.id}-r${(deps.now ?? Date.now)()}` : record.id;
  const row = { ...record, id };
  if (record.location === 'vault') {
    // 비밀 폴더 항목은 암호문 그대로 암호문 저장소로(평문 저장소에 쓰지 않는다).
    if (!deps.vault) invalidBackup();
    await deps.vault.blobs.put(id, imgBytes);
    await deps.store.assets.put(row);
    onUndo(async () => {
      deps.store.assets.delete(id);
      await deps.vault?.blobs.remove(id);
    });
  } else {
    await deps.store.assets.put(row, imgBytes);
    onUndo(() => discard(deps.assets, [id]));
  }
  if (record.sha256) ctx.existingBySha.add(record.sha256);
}

function restoreCustoms(
  deps: BackupDeps,
  customs: BackupManifestV1['customs'],
  mode: 'merge' | 'replace',
  onUndo: OnUndo,
): number {
  const existingCustoms = new Map(deps.store.customs.list().map((c) => [c.id, c] as const));
  let count = 0;
  for (const custom of customs) {
    const prev = existingCustoms.get(custom.id);
    if (mode === 'merge' && prev) continue;
    deps.store.customs.save(custom);
    onUndo(() => (prev ? deps.store.customs.save(prev) : deps.store.customs.remove(custom.id)));
    count++;
  }
  return count;
}

export async function restoreBackup(
  deps: BackupDeps,
  zipBytes: Uint8Array,
  mode: 'merge' | 'replace',
): Promise<BackupResultDto> {
  const files = readZip(zipBytes);
  const manifest = parseManifest(files);

  const requiredBytes = manifest.assets.length * 1024 * 64 + 1024 * 64;
  if (deps.spaceProbe) {
    await ensureSpace(deps.spaceProbe, requiredBytes);
  }

  // replace는 지울 대상을 먼저 정하고, 모든 가져오기가 성공한 뒤에만 영구 삭제한다(중간 실패 시 기존 데이터 보존).
  const replaced = mode === 'replace' ? [...deps.store.assets.list('library'), ...deps.store.assets.list('trash')] : [];
  const replacedIds = new Set(replaced.map((a) => a.id));
  const existingBySha = new Set<string>();
  for (const loc of ['library', 'trash', 'vault'] as const) {
    for (const a of deps.store.assets.list(loc)) {
      if (a.sha256 && !replacedIds.has(a.id)) existingBySha.add(a.sha256);
    }
  }

  let added = 0;
  let skipped = 0;
  let customsCount = 0;

  await allOrNothing(async (onUndo) => {
    const ctx: RestoreContext = { deps, files, replacedIds, existingBySha, onUndo };
    for (const record of manifest.assets) {
      if (isDuplicate(ctx, record)) {
        skipped++;
        continue;
      }
      await restoreAsset(ctx, record);
      added++;
    }
    customsCount = restoreCustoms(deps, manifest.customs, mode, onUndo);
  });
  if (replaced.length > 0)
    await discard(
      deps.assets,
      replaced.map((a) => a.id),
    );
  return { added, skipped, customs: customsCount };
}

export async function exportAssets(
  deps: BackupDeps,
  ids: readonly string[],
  req?: IncomingMessage,
): Promise<Uint8Array> {
  const builder = new ZipBuilder();
  const used = new Map<string, number>();
  for (const id of ids) {
    const record = deps.store.assets.get(id);
    if (!record) continue;
    const { bytes } = await deps.assets.file(id, req);
    const d = new Date(record.createdAt);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    const model = (record.model || 'unknown').replace(/[/\\:*?"<>|]/g, '_');
    const base = `${yyyy}-${mm} 생성/${yyyy}-${mm}-${dd}_${hh}-${min}_${model}`;
    // 같은 분·같은 모델이면 (2), (3)… 을 붙여 zip 안에서 덮어쓰지 않게 한다.
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    const entryName = n === 1 ? `${base}.png` : `${base} (${n}).png`;

    const chunks: Record<string, string> = {};
    if (record.model || record.seed !== undefined) {
      chunks.workflow = JSON.stringify({ model: record.model, seed: record.seed });
    }
    if (record.prompt) {
      chunks.prompt = JSON.stringify({ prompt: record.prompt });
    }
    const pngWithMeta = embedPngTextChunks(bytes, chunks);
    builder.add(entryName, pngWithMeta);
  }
  return builder.build();
}
