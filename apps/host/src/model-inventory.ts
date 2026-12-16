// HOST-003
import { realpath, stat } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import type { ModelFileDto, ModelRootDto } from '@bitten/contracts';
import { type ComfyPort, MODEL_FILE } from '@bitten/domain';
import { limited } from './concurrency.ts';

export type ModelFolders = Readonly<Record<string, readonly string[]>>;

export const STANDARD_FOLDERS = [
  'diffusion_models',
  'unet',
  'text_encoders',
  'clip',
  'vae',
  'checkpoints',
  'loras',
] as const;

const FILES_MAX = 5000;
const STAT_CONCURRENCY = 8;

interface KindScope {
  readonly engine: string;
  readonly kind: string;
  readonly own: readonly string[];
  readonly other: readonly string[];
}
interface Seen {
  readonly scope: KindScope;
  readonly name: string;
}
interface Located {
  /** 장치:inode(링크로 여러 경로에 보여도 한 파일). */
  readonly id: string;
  readonly dir: string;
  readonly bytes: number;
  readonly direct: boolean;
}

const identify = async (path: string) => {
  try {
    const s = await stat(path);
    return s.isFile() ? { id: `${s.dev}:${s.ino}`, bytes: s.size } : undefined;
  } catch {
    return undefined;
  }
};

async function firstFile(dirs: readonly string[], name: string) {
  for (const dir of dirs) {
    const hit = await identify(join(dir, name));
    if (hit) return { ...hit, dir };
  }
  return undefined;
}

async function locate({ scope, name }: Seen): Promise<Located | undefined> {
  const own = await firstFile(scope.own, name);
  if (own) return { ...own, direct: true };
  const other = await firstFile(scope.other, name);
  return other && { ...other, direct: false };
}

function scopesOf(engine: string, folders: ModelFolders | undefined): KindScope[] {
  const known = Object.keys(folders ?? {});
  const kinds = known.length ? known : [...STANDARD_FOLDERS];
  return kinds.map((kind) => ({
    engine,
    kind,
    own: folders?.[kind] ?? [],
    other: known.flatMap((k) => (k === kind ? [] : (folders?.[k] ?? []))),
  }));
}

async function listFiles(engines: readonly ComfyPort[], dirs: Record<string, ModelFolders>) {
  const unreadable: string[] = [];
  const perEngine = await Promise.all(
    engines.map(async (engine) => {
      const lists = await Promise.all(
        scopesOf(engine.id, dirs[engine.id]).map(async (scope) => {
          try {
            return { scope, names: await engine.modelFiles(scope.kind), ok: true };
          } catch {
            return { scope, names: [] as readonly string[], ok: false };
          }
        }),
      );
      if (!lists.some((l) => l.ok)) unreadable.push(engine.id);
      return lists.flatMap(({ scope, names }) =>
        names.filter((n) => MODEL_FILE.test(n)).map((name) => ({ scope, name })),
      );
    }),
  );
  const all: Seen[] = perEngine.flat();
  return { seen: all.slice(0, FILES_MAX), unreadable, truncated: all.length > FILES_MAX };
}

type Row = { kind: string; name: string; bytes?: number; engines: Set<string>; direct: boolean; dir?: string };

function merge(seen: readonly Seen[], located: readonly (Located | undefined)[]): Row[] {
  const byKey = new Map<string, Row>();
  seen.forEach(({ scope, name }, i) => {
    const at = located[i];
    const key = at ? `file:${at.id}` : `name:${scope.kind}/${name}`;
    const hit = byKey.get(key);
    if (!hit) {
      byKey.set(key, {
        kind: scope.kind,
        name,
        ...(at ? { bytes: at.bytes, dir: at.dir } : {}),
        engines: new Set([scope.engine]),
        direct: at?.direct ?? false,
      });
      return;
    }
    hit.engines.add(scope.engine);
    if (at?.direct && !hit.direct) Object.assign(hit, { kind: scope.kind, name, direct: true });
  });
  return [...byKey.values()];
}

const toDto = ({ direct: _, dir: __, engines, ...row }: Row): ModelFileDto => ({ ...row, engines: [...engines] });

async function rootsOf(rows: readonly Row[]): Promise<ModelRootDto[]> {
  const dirs = [...new Set(rows.flatMap((r) => (r.dir ? [r.dir] : [])))];
  const parentOf = new Map(
    await Promise.all(dirs.map(async (d) => [d, dirname(await realpath(d).catch(() => d))] as const)),
  );
  const outer = [...new Set(parentOf.values())].sort();
  const top = new Map<string, string>();
  let current: string | undefined;
  for (const p of outer) {
    if (!current || !(p === current || p.startsWith(current + sep))) current = p;
    top.set(p, current);
  }
  const acc = new Map<string, Omit<ModelRootDto, 'disk'>>();
  for (const r of rows) {
    if (!r.dir || r.bytes === undefined) continue;
    const path = top.get(parentOf.get(r.dir) ?? '') ?? r.dir;
    const hit = acc.get(path) ?? { path, bytes: 0, files: 0 };
    acc.set(path, { path, bytes: hit.bytes + r.bytes, files: hit.files + 1 });
  }
  const withDisk = await Promise.all(
    [...acc.values()].map(async (r) => ({
      ...r,
      disk: String((await stat(r.path).catch(() => undefined))?.dev ?? ''),
    })),
  );
  return withDisk.sort((a, b) => b.bytes - a.bytes);
}

export async function readModels(engines: readonly ComfyPort[], dirs: Record<string, ModelFolders>) {
  const { seen, unreadable, truncated } = await listFiles(engines, dirs);
  const located = await limited(
    seen.map((s) => () => locate(s)),
    STAT_CONCURRENCY,
  );
  const rows = merge(seen, located);
  return { models: rows.map(toDto), roots: await rootsOf(rows), unreadable, truncated };
}
