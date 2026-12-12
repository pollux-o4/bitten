// LIB-001: 모델 저장소 정리 제안(중복·안 쓰는 모델·깨진 파일)과 휴지통 이동.
// 엔진이 보고한 종류 폴더만 훑는다(HOST-003 폴더 출처). 영구 삭제는 하지 않는다.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, readdir, rename, stat } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import type { CleanupFileDto, DuplicateGroupDto, ModelCleanupDto, ModelTrashDto } from '@bitten/contracts';
import { type ComfyPort, MODEL_FILE } from '@bitten/domain';
import { limited } from './concurrency.ts';
import { HttpError } from './errors.ts';
import type { ModelFolders } from './model-inventory.ts';

const FILES_MAX = 5000;
const IO_CONCURRENCY = 4;
/** safetensors 머리 상한(실제 머리는 수 MB 이하). 넘으면 깨진 것으로 본다. */
const HEADER_MAX = 100 * 1024 * 1024;
export const TRASH_DIR = '.bitten-trash';

interface Found {
  readonly kind: string;
  /** 종류 폴더 기준 경로(`/` 구분). */
  readonly name: string;
  readonly path: string;
  /** 종류 폴더의 절대 경로. 휴지통은 그 부모(모델 루트) 아래. */
  readonly root: string;
  readonly bytes: number;
}

const toPosix = (p: string) => p.split(sep).join('/');

async function walk(dir: string, out: string[], budget: number): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const e of entries) {
    if (out.length >= budget) return;
    if (e.name === TRASH_DIR) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) await walk(full, out, budget);
    else if (MODEL_FILE.test(e.name)) out.push(full);
  }
}

/** 종류 폴더를 훑어 모델 파일을 모은다. 같은 실제 파일(장치:inode)은 한 번. 시간 O(F) stat. */
export async function scanFolders(dirs: Record<string, ModelFolders>) {
  const scan = { seen: new Set<string>(), found: [] as Found[], truncated: false };
  for (const folders of Object.values(dirs))
    for (const [kind, roots] of Object.entries(folders)) for (const root of roots) await scanRoot(scan, kind, root);
  return { found: scan.found, truncated: scan.truncated };
}

/** 루트 하나를 훑어 처음 보는 실제 파일만 더한다. 상한에 닿으면 truncated. */
async function scanRoot(
  scan: { seen: Set<string>; found: Found[]; truncated: boolean },
  kind: string,
  root: string,
): Promise<void> {
  const paths: string[] = [];
  await walk(root, paths, FILES_MAX + 1 - scan.found.length);
  for (const path of paths) {
    if (scan.found.length >= FILES_MAX) {
      scan.truncated = true;
      return;
    }
    const s = await stat(path).catch(() => undefined);
    if (!s?.isFile()) continue;
    const id = `${s.dev}:${s.ino}`;
    if (scan.seen.has(id)) continue;
    scan.seen.add(id);
    scan.found.push({ kind, name: toPosix(relative(root, path)), path, root, bytes: s.size });
  }
}

const dto = ({ kind, name, bytes }: Found): CleanupFileDto => ({ kind, name, bytes });

async function sha256(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

/** 크기가 같은 파일끼리만 해시한다(크기가 유일하면 읽지 않음). 묶음은 아낄 바이트 큰 순. */
export async function findDuplicates(
  files: readonly Found[],
  hashOf: (path: string) => Promise<string> = sha256,
): Promise<DuplicateGroupDto[]> {
  const bySize = new Map<number, Found[]>();
  for (const f of files) if (f.bytes > 0) bySize.set(f.bytes, [...(bySize.get(f.bytes) ?? []), f]);
  const candidates = [...bySize.values()].filter((g) => g.length > 1).flat();
  const hashes = await limited(
    candidates.map((f) => () => hashOf(f.path).catch(() => undefined)),
    IO_CONCURRENCY,
  );
  const byHash = new Map<string, Found[]>();
  candidates.forEach((f, i) => {
    const h = hashes[i];
    if (h) byHash.set(h, [...(byHash.get(h) ?? []), f]);
  });
  return [...byHash]
    .filter(([, g]) => g.length > 1)
    .map(([hash, g]) => ({ hash, files: g.map(dto), savable: (g[0]?.bytes ?? 0) * (g.length - 1) }))
    .sort((a, b) => b.savable - a.savable);
}

/** 워크플로 JSON 안의 모든 문자열 값(구분자는 `/`로). */
function collectStrings(value: unknown, out: Set<string>): void {
  if (typeof value === 'string') out.add(value.replaceAll('\\', '/'));
  else if (Array.isArray(value)) for (const v of value) collectStrings(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) collectStrings(v, out);
}

/** 저장된 워크플로가 쓰는 문자열들. 하나도 못 읽으면 undefined(판단 불가). */
async function workflowStrings(engines: readonly ComfyPort[]): Promise<Set<string> | undefined> {
  const out = new Set<string>();
  let read = 0;
  for (const engine of engines) {
    const files = await engine.workflowFiles().catch(() => []);
    for (const f of files) {
      const data = await engine.readWorkflow(f.path).catch(() => undefined);
      if (data === undefined) continue;
      read++;
      collectStrings(data, out);
    }
  }
  return read ? out : undefined;
}

const baseName = (name: string) => name.slice(name.lastIndexOf('/') + 1);

function findUnused(files: readonly Found[], used: ReadonlySet<string>): CleanupFileDto[] {
  return files.filter((f) => !used.has(f.name) && !used.has(baseName(f.name))).map(dto);
}

/** 크기 0, 또는 safetensors 머리(8바이트 길이 + JSON)가 어긋난 파일. */
async function isBroken(f: Pick<Found, 'path' | 'bytes'>): Promise<boolean> {
  if (f.bytes === 0) return true;
  if (!/\.safetensors$/i.test(f.path)) return false;
  if (f.bytes < 8) return true;
  const fh = await open(f.path, 'r');
  try {
    const head = Buffer.alloc(8);
    await fh.read(head, 0, 8, 0);
    const len = head.readBigUInt64LE(0);
    if (len > BigInt(Math.min(f.bytes - 8, HEADER_MAX))) return true;
    const body = Buffer.alloc(Number(len));
    await fh.read(body, 0, body.length, 8);
    JSON.parse(body.toString('utf8'));
    return false;
  } catch {
    return true;
  } finally {
    await fh.close();
  }
}

export async function cleanupReport(
  engines: readonly ComfyPort[],
  dirs: Record<string, ModelFolders>,
): Promise<ModelCleanupDto> {
  const { found, truncated } = await scanFolders(dirs);
  const [duplicates, used, brokenFlags] = await Promise.all([
    findDuplicates(found),
    workflowStrings(engines),
    limited(
      found.map((f) => () => isBroken(f).catch(() => true)),
      IO_CONCURRENCY,
    ),
  ]);
  return {
    duplicates,
    unused: used ? findUnused(found, used) : [],
    broken: found.filter((_, i) => brokenFlags[i]).map(dto),
    unusedKnown: used !== undefined,
    truncated,
  };
}

const stamp = (now: number) => new Date(now).toISOString().replace(/[:.]/g, '-');

/** 고른 파일을 같은 모델 루트의 `.bitten-trash/<시각>/<종류>/<이름>`으로 옮긴다. 스캔에 없는 파일은 거부(전부 또는 무). */
export async function moveToTrash(dirs: Record<string, ModelFolders>, req: ModelTrashDto, now: number) {
  const { found } = await scanFolders(dirs);
  const byKey = new Map(found.map((f) => [`${f.kind}\0${f.name}`, f]));
  const picked = req.files.map((r) => {
    const hit = byKey.get(`${r.kind}\0${r.name}`);
    if (!hit) throw new HttpError(400, `not a scanned model: ${r.kind}/${r.name}`, 'request.invalid');
    return hit;
  });
  const trashDirs = new Set<string>();
  for (const f of picked) {
    const trash = join(dirname(f.root), TRASH_DIR, stamp(now));
    const target = join(trash, f.kind, ...f.name.split('/'));
    await mkdir(dirname(target), { recursive: true });
    await rename(f.path, target);
    trashDirs.add(trash);
  }
  return { moved: picked.length, trashDirs: [...trashDirs] };
}
