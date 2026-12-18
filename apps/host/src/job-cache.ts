// HOST-007 성능: SQLite가 정본, 이 캐시는 작업 읽기 핫패스의 반복 JSON.parse만 없앤다. 넣은 기록은 얼려 공유 변경을 막는다.
import { isActive, type JobDto } from '@bitten/contracts';

export interface JobRows<J> {
  all(): J[];
  one(id: string): J | undefined;
}

export function createJobCache<J extends JobDto>(rows: JobRows<J>) {
  let byId: Map<string, J> | null = null;
  let active = new Map<string, J>();
  let sorted: J[] | null = null;

  const load = () => {
    if (byId) return byId;
    byId = new Map();
    active = new Map();
    for (const job of rows.all()) put(byId, Object.freeze(job));
    return byId;
  };
  const put = (map: Map<string, J>, job: J) => {
    map.set(job.id, job);
    if (isActive(job)) active.set(job.id, job);
    else active.delete(job.id);
  };

  return {
    list: (): J[] => {
      sorted ??= [...load().values()].sort((a, b) => b.createdAt - a.createdAt);
      return sorted.slice();
    },
    active: (): J[] => (load(), [...active.values()]),
    get: (id: string) => (byId ? byId.get(id) : rows.one(id)),
    saved: (job: J) => {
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
