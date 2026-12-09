// HOST-003: 저장소 스냅숏 하나에서 세 리소스(요약·종류별 합·파일 쪽)를 만든다. 스캔은 비싸므로(파일마다 stat)
// 짧게 기억하고 동시 요청은 한 번만 읽는다. 응답 모양을 만드는 함수는 모두 순수 함수다.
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

/** 스캔을 다시 쓰는 시간. 설정 폴링(30초)보다 짧게, 화면 이동(종류 → 파일) 사이에는 다시 읽지 않게. */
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

/** 종류별 합, 큰 순. */
export const kindsOf = ({ scan }: Catalog): ModelKindDto[] => modelKinds(scan.models);

/** 종류·검색어·폴더로 거른 한 쪽(알고리즘은 contracts pageModelFiles). */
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

/** host 의존성으로 캐시를 만든다. */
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
