import * as v from 'valibot';

export const ModelFileDto = v.object({
  kind: v.string(),
  name: v.string(),
  bytes: v.optional(v.number()),
  engines: v.array(v.string()),
});
export type ModelFileDto = v.InferOutput<typeof ModelFileDto>;
export const ModelKindDto = v.object({ kind: v.string(), files: v.number(), bytes: v.number(), unknown: v.number() });
export type ModelKindDto = v.InferOutput<typeof ModelKindDto>;
export const MODEL_FILE_SORTS = ['size', 'name'] as const;
export type ModelFileSort = (typeof MODEL_FILE_SORTS)[number];
export const MODEL_DIR_ROOT = '.';
export const ModelDirDto = v.object({ dir: v.string(), files: v.number(), bytes: v.number() });
export type ModelDirDto = v.InferOutput<typeof ModelDirDto>;
export const ModelFilePageDto = v.object({
  items: v.array(ModelFileDto),
  dirs: v.array(ModelDirDto),
  total: v.number(),
  offset: v.number(),
  limit: v.number(),
});
export type ModelFilePageDto = v.InferOutput<typeof ModelFilePageDto>;
export const MODEL_FILES_LIMIT = { default: 50, max: 200 } as const;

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
export const MODEL_FILE_ORDER: Readonly<Record<ModelFileSort, Order>> = {
  size: (a, b) => (b.bytes ?? -1) - (a.bytes ?? -1) || tie(a, b),
  name: (a, b) => natural.compare(splitModelName(a.name).base, splitModelName(b.name).base) || tie(a, b),
};

export interface Tally {
  files: number;
  bytes: number;
  unknown: number;
}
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

export function modelKinds(files: Iterable<ModelFileDto>): ModelKindDto[] {
  return [...tally(files, (f) => f.kind)]
    .map(([kind, t]) => ({ kind, ...t }))
    .sort((a, b) => b.bytes - a.bytes || b.files - a.files);
}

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
