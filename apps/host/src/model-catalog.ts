// HOST-003
import {
  MODEL_FILE_ORDER,
  type ModelFileDto,
  type ModelFilePageDto,
  type ModelFileQuery,
  type ModelFileSort,
  type ModelKindDto,
  modelKinds,
  pageModelFiles,
  type StorageDto,
  tally,
} from '@bitten/contracts';
import type { EngineSource } from './engine-registry.ts';
import { readStorage, resolveModelFolders, type StorageScan } from './storage.ts';

const CATALOG_TTL_MS = 10_000;

export interface Catalog {
  readonly scan: StorageScan;
  /** 정렬별 파일. 처음 쓸 때 한 번 정렬해 스냅숏 동안 재사용한다(쓰지 않는 정렬은 비용 0). */
  readonly sorted: (sort: ModelFileSort) => readonly ModelFileDto[];
}

export function toCatalog(scan: StorageScan): Catalog {
  const memo = new Map<ModelFileSort, readonly ModelFileDto[]>();
  return {
    scan,
    sorted: (sort) => {
      const list = memo.get(sort) ?? [...scan.models].sort(MODEL_FILE_ORDER[sort]);
      memo.set(sort, list);
      return list;
    },
  };
}

export function summarize({ scan }: Catalog): StorageDto {
  const all = tally(scan.models, () => '').get('') ?? { files: 0, bytes: 0, unknown: 0 };
  const { disks, roots, unreadable, truncated } = scan;
  return { disks, roots, ...all, unreadable, truncated };
}

export const kindsOf = ({ scan }: Catalog): ModelKindDto[] => modelKinds(scan.models);

export const pageOf = (catalog: Catalog, query: ModelFileQuery): ModelFilePageDto =>
  pageModelFiles(catalog.sorted(query.sort), query);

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

export function catalogFor(
  source: EngineSource,
  modelDirs: Record<string, string>,
  now: () => number,
): () => Promise<Catalog> {
  return createCatalogCache(
    async () => {
      const engines = source.list();
      const labels = Object.fromEntries(engines.map((e) => [e.id, e.label]));
      const folders = await resolveModelFolders(engines, modelDirs);
      return readStorage(engines, folders, labels);
    },
    () =>
      source
        .list()
        .map((e) => `${e.id}=${e.label}`)
        .join(','),
    now,
  );
}
