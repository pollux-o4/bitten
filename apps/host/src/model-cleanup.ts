// LIB-001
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
/** safetensors 머리 상한(넘으면 깨진 것으로 간주). */
const HEADER_MAX = 100 * 1024 * 1024;
export const TRASH_DIR = '.bitten-trash';

interface Found {
  readonly kind: string;
  readonly name: string;
  readonly path: string;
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

export async function scanFolders(dirs: Record<string, ModelFolders>) {
  const scan = { seen: new Set<string>(), found: [] as Found[], truncated: false };
  for (const folders of Object.values(dirs))
    for (const [kind, roots] of Object.entries(folders)) for (const root of roots) await scanRoot(scan, kind, root);
  return { found: scan.found, truncated: scan.truncated };
}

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

/** 크기가 유일하면 해시하지 않는다. */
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

function collectStrings(value: unknown, out: Set<string>): void {
  if (typeof value === 'string') out.add(value.replaceAll('\\', '/'));
  else if (Array.isArray(value)) for (const v of value) collectStrings(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) collectStrings(v, out);
}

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
