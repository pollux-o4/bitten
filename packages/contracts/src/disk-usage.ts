// HOST-003: 디스크별 사용량. 화면과 테스트가 같은 계산을 쓴다(SSoT). 시간 O(D + R), 공간 O(D + R).
import type { DiskRefDto, StorageDto } from './engines.ts';

export interface DiskUsage extends DiskRefDto {
  readonly total: number;
  readonly free: number;
  readonly models: number;
  /** 보관함(사진·휴지통·비밀 폴더). 보관함이 없는 디스크는 0. */
  readonly library: number;
  /** 전체 − 남은 공간 − 모델 − 보관함. 다른 앱·시스템이 쓴 몫. */
  readonly other: number;
  readonly roots: StorageDto['roots'];
}

export interface LibraryDisk {
  readonly disk: DiskRefDto;
  readonly total: number;
  readonly free: number;
  readonly used: number;
}

/** 모델 폴더는 자기 디스크에, 보관함은 그 디스크에만 더한다. 보관함 디스크가 모델 디스크 밖이면 한 칸을 더한다. */
export function diskUsage(storage: Pick<StorageDto, 'disks' | 'roots'>, library?: LibraryDisk): DiskUsage[] {
  const acc = new Map<string, { ref: DiskRefDto; total: number; free: number; roots: StorageDto['roots'][number][] }>();
  for (const d of storage.disks)
    acc.set(d.id, { ref: { id: d.id, name: d.name }, total: d.total, free: d.free, roots: [] });
  if (library && !acc.has(library.disk.id)) {
    acc.set(library.disk.id, { ref: library.disk, total: library.total, free: library.free, roots: [] });
  }
  for (const r of storage.roots) acc.get(r.disk)?.roots.push(r);
  return [...acc.values()].map(({ ref, total, free, roots }) => {
    const models = roots.reduce((sum, r) => sum + r.bytes, 0);
    const lib = library?.disk.id === ref.id ? library.used : 0;
    return { ...ref, total, free, models, library: lib, other: Math.max(0, total - free - models - lib), roots };
  });
}
