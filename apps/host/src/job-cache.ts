// HOST-007 성능: SQLite가 정본, 이 캐시는 작업 읽기 핫패스의 반복 JSON.parse만 없앤다. 넣은 기록은 얼려 공유 변경을 막는다.
import { isActive } from '@bitten/contracts';
import type { JobRecord } from './store.ts';

export interface JobRows {
  all(): JobRecord[];
  one(id: string): JobRecord | undefined;
}

export function createJobCache(rows: JobRows) {
  let byId: Map<string, JobRecord> | null = null;
  let active = new Map<string, JobRecord>();
  let sorted: JobRecord[] | null = null;

  const load = () => {
    if (byId) return byId;
    byId = new Map();
    active = new Map();
    for (const job of rows.all()) put(byId, Object.freeze(job));
    return byId;
  };
  const put = (map: Map<string, JobRecord>, job: JobRecord) => {
    map.set(job.id, job);
    if (isActive(job)) active.set(job.id, job);
    else active.delete(job.id);
  };

  return {
    list: (): JobRecord[] => {
      sorted ??= [...load().values()].sort((a, b) => b.createdAt - a.createdAt);
      return sorted.slice();
    },
    active: (): JobRecord[] => (load(), [...active.values()]),
    get: (id: string) => (byId ? byId.get(id) : rows.one(id)),
    saved: (job: JobRecord) => {
      if (!byId) return;
      put(byId, Object.freeze({ ...job }));
      sorted = null;
    },
    removed: (id: string) => {
      if (!byId) return;
      byId.delete(id);
      active.delete(id);
      sorted = null;
    },
    reset: () => {
      byId = null;
      sorted = null;
    },
  };
}
