// HOST-003: 엔진이 알려 준 모델 파일 이름(정본)에 host가 읽을 수 있는 크기를 붙이고, 같은 실제 파일을 한 줄로 합친다.
import { realpath, stat } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import type { ModelFileDto, ModelRootDto } from '@bitten/contracts';
import { type ComfyPort, MODEL_FILE } from '@bitten/domain';
import { limited } from './concurrency.ts';

export type ModelFolders = Readonly<Record<string, readonly string[]>>;

/** 표준 종류 폴더. 덮어쓰기(env) 구성과, 폴더를 모르는 엔진(다른 기기·옛 ComfyUI)에 물어볼 종류로 쓴다. */
export const STANDARD_FOLDERS = [
  'diffusion_models',
  'unet',
  'text_encoders',
  'clip',
  'vae',
  'checkpoints',
  'loras',
] as const;

/** 한 번에 담는 파일 수 상한(엔진 여럿 합계). 넘으면 truncated. */
const FILES_MAX = 5000;
const STAT_CONCURRENCY = 8;

/** 한 종류의 검색 순서: 자기 폴더 먼저, 그다음 같은 엔진의 다른 종류 폴더(옛 별칭 clip→text_encoders 등). 종류마다 한 번 만든다. */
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
  /** 실제 파일 정체(장치:inode). 심볼릭 링크·하드 링크로 여러 경로에 보여도 한 파일. */
  readonly id: string;
  /** 파일을 찾은 종류 폴더. */
  readonly dir: string;
  readonly bytes: number;
  /** 자기 종류 폴더에서 찾았는가. 아니면 별칭이라 같은 파일의 원래 종류 줄에 합친다. */
  readonly direct: boolean;
}

const identify = async (path: string) => {
  try {
    const s = await stat(path); // 링크를 따라간다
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

/** 엔진마다 종류별 파일 이름을 받는다. 종류를 하나도 못 받은 엔진은 unreadable. */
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

/**
 * 같은 파일(절대 경로, 경로를 모르면 종류·이름)을 한 줄로 합치고 보는 엔진을 잇는다.
 * 별칭 종류가 먼저 들어왔으면 파일이 실제로 있는 종류로 바꾼다.
 * 시간: 파일 F·종류당 폴더 R일 때 stat O(F·R)(동시 8), 합치기 O(F). 공간 O(F + 종류 수·R).
 * 같은 파일 판정은 장치:inode라 링크로 여러 번 보여도 한 번만 센다.
 */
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

/**
 * 모델이 실제로 놓인 폴더: 종류 폴더의 실제 경로(링크 해제)의 부모. 다른 루트 안에 든 루트는 바깥 루트로 합친다.
 * 시간 O(F + D log D)(D = 종류 폴더 수), realpath는 폴더마다 한 번.
 */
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
  // 루트마다 stat 한 번으로 디스크(장치 번호)를 단다.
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
