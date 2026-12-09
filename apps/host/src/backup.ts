// goal-backup/m1 · BAK-001: 전체 백업(.bitten = zip)·미리보기·되살리기·PNG 내보내기.
import type { IncomingMessage } from 'node:http';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import type { AssetLocation, BackupPreviewDto, BackupResultDto, CustomDto } from '@bitten/contracts';
import type { AssetService } from './assets.ts';
import { HttpError } from './jobs.ts';
import { ensureSpace, type SpaceProbe } from './space.ts';
import type { AssetRecord, Store } from './store.ts';
import type { VaultService } from './vault.ts';

const ZIP_LOCAL_SIG = 0x04034b50;
const ZIP_CENTRAL_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;
const UTF8_ENC = new TextEncoder();
const UTF8_DEC = new TextDecoder();

/** Builder: 파일 하나씩 deflateRawSync + crc32로 zip을 조립한다. */
class ZipBuilder {
  private entries: Array<{
    nameBytes: Uint8Array;
    data: Uint8Array;
    crc: number;
    compressed: Uint8Array;
    method: number;
  }> = [];

  add(name: string, data: Uint8Array): this {
    const nameBytes = UTF8_ENC.encode(name);
    const crc = crc32(data) >>> 0;
    const deflated = deflateRawSync(data);
    const useDeflate = deflated.length < data.length;
    this.entries.push({
      nameBytes,
      data,
      crc,
      compressed: useDeflate ? deflated : data,
      method: useDeflate ? 8 : 0,
    });
    return this;
  }

  build(): Uint8Array {
    const localParts: Uint8Array[] = [];
    const centralParts: Uint8Array[] = [];
    let offset = 0;

    for (const e of this.entries) {
      const localHeader = new Uint8Array(30 + e.nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, ZIP_LOCAL_SIG, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, e.method, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x5421, true);
      lv.setUint32(14, e.crc, true);
      lv.setUint32(18, e.compressed.length, true);
      lv.setUint32(22, e.data.length, true);
      lv.setUint16(26, e.nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(e.nameBytes, 30);

      localParts.push(localHeader, e.compressed);

      const centralHeader = new Uint8Array(46 + e.nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, ZIP_CENTRAL_SIG, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, e.method, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, e.crc, true);
      cv.setUint32(20, e.compressed.length, true);
      cv.setUint32(24, e.data.length, true);
      cv.setUint16(28, e.nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(e.nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + e.compressed.length;
    }

    const cdSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, ZIP_EOCD_SIG, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, this.entries.length, true);
    ev.setUint16(10, this.entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const total = offset + cdSize + eocd.length;
    const out = new Uint8Array(total);
    let pos = 0;
    for (const p of [...localParts, ...centralParts, eocd]) {
      out.set(p, pos);
      pos += p.length;
    }
    return out;
  }
}

function invalidBackup(): never {
  throw new HttpError(400, '백업 파일이 손상되었어요.', 'backup.invalid');
}

/** zip 바이트를 읽어 파일명 → 압축 해제된 바이트 맵으로 반환. CRC·구조 불일치 시 backup.invalid. */
export function readZip(bytes: Uint8Array): Map<string, Uint8Array> {
  if (bytes.length < 22) invalidBackup();
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let eocdPos = -1;
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (dv.getUint32(i, true) === ZIP_EOCD_SIG) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) invalidBackup();

  const totalEntries = dv.getUint16(eocdPos + 10, true);
  const cdOffset = dv.getUint32(eocdPos + 16, true);
  if (cdOffset > eocdPos) invalidBackup();

  const files = new Map<string, Uint8Array>();
  let pos = cdOffset;
  let totalRaw = 0;
  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > eocdPos || dv.getUint32(pos, true) !== ZIP_CENTRAL_SIG) invalidBackup();
    const method = dv.getUint16(pos + 10, true);
    const expectedCrc = dv.getUint32(pos + 16, true);
    const compSize = dv.getUint32(pos + 20, true);
    const rawSize = dv.getUint32(pos + 24, true);
    // 압축 폭탄 방지: 선언 크기 합에 상한을 두고, 풀 때도 선언 크기까지만 푼다.
    totalRaw += rawSize;
    if (totalRaw > MAX_RESTORE_BYTES) invalidBackup();
    const nameLen = dv.getUint16(pos + 28, true);
    const extraLen = dv.getUint16(pos + 30, true);
    const commentLen = dv.getUint16(pos + 32, true);
    const localOffset = dv.getUint32(pos + 42, true);
    const name = UTF8_DEC.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    if (localOffset + 30 > bytes.length || dv.getUint32(localOffset, true) !== ZIP_LOCAL_SIG) invalidBackup();
    const lNameLen = dv.getUint16(localOffset + 26, true);
    const lExtraLen = dv.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    if (dataStart + compSize > bytes.length) invalidBackup();

    const compSlice = bytes.subarray(dataStart, dataStart + compSize);
    let data: Uint8Array;
    try {
      data =
        method === 0
          ? new Uint8Array(compSlice)
          : method === 8
            ? new Uint8Array(inflateRawSync(compSlice, { maxOutputLength: Math.max(rawSize, 1) }))
            : invalidBackup();
    } catch {
      invalidBackup();
    }
    if (data.length !== rawSize || crc32(data) >>> 0 !== expectedCrc) invalidBackup();
    files.set(name, data);
  }
  return files;
}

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

/** 되살리기 한 번에 풀 수 있는 최대 바이트(메모리 상한). */
const MAX_RESTORE_BYTES = 2 * 2 ** 30;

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
    throw new HttpError(403, '비밀 폴더가 잠겨 있어요.', 'vault.locked');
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

  // Command 목록: 중간 실패 시 이번에 바꾼 것을 역순으로 되돌린다.
  const undoCommands: Array<() => Promise<void> | void> = [];
  let added = 0;
  let skipped = 0;
  let customsCount = 0;

  try {
    for (const record of manifest.assets) {
      if (
        (record.sha256 && existingBySha.has(record.sha256)) ||
        (deps.store.assets.get(record.id) && !replacedIds.has(record.id))
      ) {
        skipped++;
        continue;
      }
      const imgBytes = files.get(`images/${record.id}.png`);
      if (!imgBytes) invalidBackup();
      // replace 대상과 id가 겹치면 새 id로 들여 기존 행을 지우기 전까지 둘 다 유지한다.
      const id = replacedIds.has(record.id) ? `${record.id}-r${(deps.now ?? Date.now)()}` : record.id;
      const row = { ...record, id };
      if (record.location === 'vault') {
        // 비밀 폴더 항목은 암호문 그대로 암호문 저장소로(평문 저장소에 쓰지 않는다).
        if (!deps.vault) invalidBackup();
        await deps.vault.blobs.put(id, imgBytes);
        await deps.store.assets.put(row);
        undoCommands.push(async () => {
          deps.store.assets.delete(id);
          await deps.vault?.blobs.remove(id);
        });
      } else {
        await deps.store.assets.put(row, imgBytes);
        undoCommands.push(() => discard(deps.assets, [id]));
      }
      if (record.sha256) existingBySha.add(record.sha256);
      added++;
    }

    const existingCustoms = new Map(deps.store.customs.list().map((c) => [c.id, c] as const));
    for (const custom of manifest.customs) {
      const prev = existingCustoms.get(custom.id);
      if (mode === 'merge' && prev) continue;
      deps.store.customs.save(custom);
      undoCommands.push(() => (prev ? deps.store.customs.save(prev) : deps.store.customs.remove(custom.id)));
      customsCount++;
    }
  } catch (err) {
    for (let i = undoCommands.length - 1; i >= 0; i--) {
      await undoCommands[i]?.();
    }
    throw err;
  }
  if (replaced.length > 0)
    await discard(
      deps.assets,
      replaced.map((a) => a.id),
    );
  return { added, skipped, customs: customsCount };
}

const PNG_SIG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

/** PNG 바이트의 IEND 청크 앞에 tEXt 청크(workflow, prompt)를 삽입한다. */
function embedPngTextChunks(pngBytes: Uint8Array, chunks: Record<string, string>): Uint8Array {
  if (pngBytes.length < 8 || PNG_SIG.some((b, i) => pngBytes[i] !== b)) {
    return pngBytes;
  }
  const textChunks: Uint8Array[] = [];
  for (const [key, value] of Object.entries(chunks)) {
    if (!value) continue;
    const kBytes = UTF8_ENC.encode(key);
    const vBytes = UTF8_ENC.encode(value);
    const data = new Uint8Array(kBytes.length + 1 + vBytes.length);
    data.set(kBytes, 0);
    data[kBytes.length] = 0;
    data.set(vBytes, kBytes.length + 1);

    const chunk = new Uint8Array(12 + data.length);
    const dv = new DataView(chunk.buffer);
    dv.setUint32(0, data.length, false);
    chunk.set([0x74, 0x45, 0x58, 0x74], 4); // 'tEXt'
    chunk.set(data, 8);
    const crc = crc32(chunk.subarray(4, 8 + data.length)) >>> 0;
    dv.setUint32(8 + data.length, crc, false);
    textChunks.push(chunk);
  }
  if (textChunks.length === 0) return pngBytes;

  // IEND 위치 찾기 (보통 마지막 12바이트)
  const iendPos = pngBytes.length >= 12 ? pngBytes.length - 12 : pngBytes.length;
  const before = pngBytes.subarray(0, iendPos);
  const after = pngBytes.subarray(iendPos);
  const extraLen = textChunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(before.length + extraLen + after.length);
  out.set(before, 0);
  let pos = before.length;
  for (const c of textChunks) {
    out.set(c, pos);
    pos += c.length;
  }
  out.set(after, pos);
  return out;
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
