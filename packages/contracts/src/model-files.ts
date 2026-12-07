// HOST-003: 모델 파일 계약(스키마·상수)과 질의의 핵심 알고리즘(SSoT). host와 화면의 가짜 host가 같은 함수를 쓴다.
// 순수 함수만 둔다: 입출력·캐시·HTTP는 부르는 쪽 몫.
import * as v from 'valibot';

/**
 * HOST-003: ComfyUI가 실제로 가진 모델 파일 하나. kind = ComfyUI 폴더 종류(loras 등), name = 그 종류 폴더 기준 경로.
 * bytes는 host가 파일을 읽을 수 있을 때만(엔진이 다른 기기면 없다). engines = 이 파일을 보는 엔진 id들.
 */
export const ModelFileDto = v.object({
  kind: v.string(),
  name: v.string(),
  bytes: v.optional(v.number()),
  engines: v.array(v.string()),
});
export type ModelFileDto = v.InferOutput<typeof ModelFileDto>;
/** HOST-003: 종류 하나의 합(라이브러리 첫 화면). 큰 순. */
export const ModelKindDto = v.object({ kind: v.string(), files: v.number(), bytes: v.number(), unknown: v.number() });
export type ModelKindDto = v.InferOutput<typeof ModelKindDto>;
/** HOST-003: 파일 정렬. size = 크기 큰 순(모르는 크기는 뒤), name = 이름 순. 같으면 종류·이름. */
export const MODEL_FILE_SORTS = ['size', 'name'] as const;
export type ModelFileSort = (typeof MODEL_FILE_SORTS)[number];
/** HOST-003: 종류 폴더 바로 아래 하위 폴더를 고르는 값 중 '하위 폴더 없음(최상위)'. */
export const MODEL_DIR_ROOT = '.';
/** HOST-003: 하위 폴더 하나의 합. dir = 이름의 첫 경로 조각, 최상위 파일은 MODEL_DIR_ROOT. */
export const ModelDirDto = v.object({ dir: v.string(), files: v.number(), bytes: v.number() });
export type ModelDirDto = v.InferOutput<typeof ModelDirDto>;
/** HOST-003: 모델 파일 한 쪽. dirs = 폴더 필터를 빼고 같은 조건으로 센 하위 폴더별 합(많은 순). */
export const ModelFilePageDto = v.object({
  items: v.array(ModelFileDto),
  dirs: v.array(ModelDirDto),
  total: v.number(),
  offset: v.number(),
  limit: v.number(),
});
export type ModelFilePageDto = v.InferOutput<typeof ModelFilePageDto>;
/** GET /api/model-files 쿼리(검증은 parseModelFileQuery). kind·q·dir·sort는 선택, limit 1~200(기본 50). */
export const MODEL_FILES_LIMIT = { default: 50, max: 200 } as const;

/** 검증을 마친 파일 질의. 빈 값은 없는 것으로 친다. */
export interface ModelFileQuery {
  readonly kind?: string;
  readonly q?: string;
  readonly dir?: string;
  readonly sort: ModelFileSort;
  readonly offset: number;
  readonly limit: number;
}

const QUERY_TEXT_MAX = 200;
const SEP = /[\\/]/;

/** 종류 폴더 기준 이름 → 하위 폴더(첫 경로 조각, 없으면 MODEL_DIR_ROOT)와 파일 이름. 구분자는 / 와 \\ 둘 다. O(길이). */
export function splitModelName(name: string): { readonly top: string; readonly dir: string; readonly base: string } {
  const first = name.search(SEP);
  const last = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
  return {
    top: first < 0 ? MODEL_DIR_ROOT : name.slice(0, first),
    dir: last < 0 ? '' : name.slice(0, last),
    base: name.slice(last + 1),
  };
}

type Order = (a: ModelFileDto, b: ModelFileDto) => number;
const tie: Order = (a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name);
const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
/** 정렬 전략(Strategy). 새 정렬은 MODEL_FILE_SORTS와 여기에 한 줄씩. 같으면 종류·이름으로 안정된 순서. */
export const MODEL_FILE_ORDER: Readonly<Record<ModelFileSort, Order>> = {
  size: (a, b) => (b.bytes ?? -1) - (a.bytes ?? -1) || tie(a, b),
  name: (a, b) => natural.compare(splitModelName(a.name).base, splitModelName(b.name).base) || tie(a, b),
};

export interface Tally {
  files: number;
  bytes: number;
  /** 크기를 모르는 파일 수. */
  unknown: number;
}
/** 키별 수·바이트 합(group-by-sum). 종류별 합과 폴더별 합이 같은 알고리즘이다. 시간 O(n), 공간 O(키 수). */
export function tally(files: Iterable<ModelFileDto>, keyOf: (f: ModelFileDto) => string): Map<string, Tally> {
  const acc = new Map<string, Tally>();
  for (const f of files) {
    const key = keyOf(f);
    const t = acc.get(key) ?? { files: 0, bytes: 0, unknown: 0 };
    acc.set(key, t);
    t.files++;
    if (f.bytes === undefined) t.unknown++;
    else t.bytes += f.bytes;
  }
  return acc;
}

/** 종류별 합, 큰 순(같으면 많은 순). */
export function modelKinds(files: Iterable<ModelFileDto>): ModelKindDto[] {
  return [...tally(files, (f) => f.kind)]
    .map(([kind, t]) => ({ kind, ...t }))
    .sort((a, b) => b.bytes - a.bytes || b.files - a.files);
}

/** 쿼리 문자열 → 검증된 질의. 모르는 정렬·잘못된 수는 기본값, limit은 1~max, 글자는 200자까지. */
export function parseModelFileQuery(params: URLSearchParams): ModelFileQuery {
  const int = (raw: string | null, fallback: number) => {
    const n = raw === null ? Number.NaN : Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : fallback;
  };
  const text = (key: string) => params.get(key)?.trim().slice(0, QUERY_TEXT_MAX) || undefined;
  const kind = text('kind');
  const q = text('q');
  const dir = text('dir');
  return {
    ...(kind ? { kind } : {}),
    ...(q ? { q } : {}),
    ...(dir ? { dir } : {}),
    sort: MODEL_FILE_SORTS.find((s) => s === params.get('sort')) ?? 'size',
    offset: int(params.get('offset'), 0),
    limit: Math.min(Math.max(int(params.get('limit'), MODEL_FILES_LIMIT.default), 1), MODEL_FILES_LIMIT.max),
  };
}

/**
 * 이미 query.sort 순서로 정렬된 파일에서 한 쪽을 만든다.
 * 종류·검색어로 거르고, 폴더별 합(폴더 필터 전 기준이라 다른 폴더로 바로 옮겨 간다)을 세고, 폴더로 거른다.
 * 시간 O(n + d log d), 공간 O(맞은 수 + d). 정렬은 부르는 쪽이 한 번만 한다(O(n log n)을 요청마다 하지 않게).
 */
export function pageModelFiles(sorted: readonly ModelFileDto[], query: ModelFileQuery): ModelFilePageDto {
  const q = query.q?.toLowerCase();
  const matched = sorted.filter(
    (f) =>
      (!query.kind || f.kind === query.kind) &&
      (!q || f.name.toLowerCase().includes(q) || f.kind.toLowerCase().includes(q)),
  );
  const topOf = (f: ModelFileDto) => splitModelName(f.name).top;
  const dirs: ModelDirDto[] = [...tally(matched, topOf)]
    .map(([dir, t]) => ({ dir, files: t.files, bytes: t.bytes }))
    .sort((a, b) => b.files - a.files || a.dir.localeCompare(b.dir));
  const hits = query.dir ? matched.filter((f) => topOf(f) === query.dir) : matched;
  return {
    items: hits.slice(query.offset, query.offset + query.limit),
    dirs,
    total: hits.length,
    offset: query.offset,
    limit: query.limit,
  };
}
