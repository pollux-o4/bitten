// HOST-003: 저장소 스냅숏 하나에서 세 리소스(요약·종류별 합·파일 쪽)를 만든다. 스캔은 비싸므로(파일마다 stat)
// 짧게 기억하고 동시 요청은 한 번만 읽는다. 응답 모양을 만드는 함수는 모두 순수 함수다.
import {
  MODEL_FILES_LIMIT,
  type ModelFileDto,
  type ModelFilePageDto,
  type ModelKindDto,
  type StorageDto,
} from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import { readStorage, resolveModelFolders, type StorageScan } from './storage.ts';

/** 스캔을 다시 쓰는 시간. 설정 폴링(30초)보다 짧게, 화면 이동(종류 → 파일) 사이에는 다시 읽지 않게. */
const CATALOG_TTL_MS = 10_000;

/** 크기 큰 순(모르는 크기는 뒤), 같으면 종류·이름. 쪽 나누기가 요청마다 같은 순서를 보게 스냅숏에서 한 번 정렬한다. */
const bySize = (a: ModelFileDto, b: ModelFileDto) =>
  (b.bytes ?? -1) - (a.bytes ?? -1) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name);

export interface Catalog {
  readonly scan: StorageScan;
  /** bySize로 정렬된 파일. */
  readonly sorted: readonly ModelFileDto[];
}

export function toCatalog(scan: StorageScan): Catalog {
  return { scan, sorted: [...scan.models].sort(bySize) };
}

export function summarize({ scan }: Catalog): StorageDto {
  let bytes = 0;
  let unknown = 0;
  for (const m of scan.models) {
    if (m.bytes === undefined) unknown++;
    else bytes += m.bytes;
  }
  const { disks, roots, unreadable, truncated } = scan;
  return { disks, roots, files: scan.models.length, bytes, unknown, unreadable, truncated };
}

/** 종류별 합, 큰 순. 시간 O(n). */
export function kindsOf({ scan }: Catalog): ModelKindDto[] {
  const acc = new Map<string, ModelKindDto>();
  for (const m of scan.models) {
    const k = acc.get(m.kind) ?? { kind: m.kind, files: 0, bytes: 0, unknown: 0 };
    acc.set(m.kind, {
      kind: m.kind,
      files: k.files + 1,
      bytes: k.bytes + (m.bytes ?? 0),
      unknown: k.unknown + (m.bytes === undefined ? 1 : 0),
    });
  }
  return [...acc.values()].sort((a, b) => b.bytes - a.bytes || b.files - a.files);
}

export interface FileQuery {
  readonly kind?: string;
  readonly q?: string;
  readonly offset: number;
  readonly limit: number;
}

/** 쿼리 문자열 → 검증된 쿼리. 잘못된 수는 기본값으로, limit은 1~max로 자른다. */
export function parseFileQuery(params: URLSearchParams): FileQuery {
  const int = (raw: string | null, fallback: number) => {
    const n = raw === null ? Number.NaN : Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : fallback;
  };
  const kind = params.get('kind')?.trim();
  const q = params.get('q')?.trim();
  return {
    ...(kind ? { kind } : {}),
    ...(q ? { q: q.slice(0, 200) } : {}),
    offset: int(params.get('offset'), 0),
    limit: Math.min(Math.max(int(params.get('limit'), MODEL_FILES_LIMIT.default), 1), MODEL_FILES_LIMIT.max),
  };
}

/** 종류·검색어(이름·종류, 대소문자 무시)로 거른 뒤 한 쪽. 시간 O(n). */
export function pageOf({ sorted }: Catalog, query: FileQuery): ModelFilePageDto {
  const q = query.q?.toLowerCase();
  const hits = sorted.filter(
    (m) =>
      (!query.kind || m.kind === query.kind) &&
      (!q || m.name.toLowerCase().includes(q) || m.kind.toLowerCase().includes(q)),
  );
  return {
    items: hits.slice(query.offset, query.offset + query.limit),
    total: hits.length,
    offset: query.offset,
    limit: query.limit,
  };
}

/**
 * 스냅숏을 TTL 동안 재사용하고, 읽는 중에 온 요청은 같은 읽기를 기다린다(single-flight).
 * 엔진이 추가·삭제되면(id 목록이 바뀌면) 바로 다시 읽는다.
 */
export function createCatalogCache(
  read: () => Promise<StorageScan>,
  key: () => string,
  now: () => number = Date.now,
  ttlMs = CATALOG_TTL_MS,
) {
  let held: { key: string; at: number; value: Promise<Catalog> } | undefined;
  return (): Promise<Catalog> => {
    const k = key();
    if (held && held.key === k && now() - held.at < ttlMs) return held.value;
    const value = read().then(toCatalog);
    const mine = { key: k, at: now(), value };
    held = mine;
    value.catch(() => {
      if (held === mine) held = undefined; // 실패는 기억하지 않는다
    });
    return value;
  };
}

/** host 의존성으로 캐시를 만든다. */
export function catalogFor(
  engines: readonly ComfyPort[],
  modelDirs: Record<string, string>,
  now: () => number,
): () => Promise<Catalog> {
  return createCatalogCache(
    async () => {
      const labels = Object.fromEntries(engines.map((e) => [e.id, e.label]));
      const folders = await resolveModelFolders(engines, modelDirs);
      return readStorage(engines, folders, labels);
    },
    () => engines.map((e) => `${e.id}=${e.label}`).join(','),
    now,
  );
}
