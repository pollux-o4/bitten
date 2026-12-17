// GAL-005: 파일에 그래프가 없는 bitten 결과의 프롬프트를 엔진 실행 기록(ComfyUI /history)으로 되살린다.
import type { HistoryItem } from '@bitten/domain';
import type { EngineRegistry } from './engine-registry.ts';
import { promptFromRun } from './prompt-repair.ts';
import type { AssetRecord, Store } from './store.ts';

/** 엔진마다 기록을 한 번만 읽는다. 엔진이 다시 시작돼 기록이 없으면 undefined(그대로 둔다). */
export function runPromptSource(store: Pick<Store, 'getJob' | 'customs'>, engines: Pick<EngineRegistry, 'get'>) {
  const pages = new Map<string, Promise<readonly HistoryItem[]>>();
  const historyOf = (engineId: string) => {
    let page = pages.get(engineId);
    if (!page) {
      const engine = engines.get(engineId);
      page = (engine?.history?.() ?? Promise.resolve({ items: [] })).then((p) => p.items).catch(() => []);
      pages.set(engineId, page);
    }
    return page;
  };
  return async (a: AssetRecord): Promise<string | undefined> => {
    const job = a.jobId ? store.getJob(a.jobId) : undefined;
    if (!job?.promptId) return undefined;
    const graph = (await historyOf(job.engine)).find((i) => i.promptId === job.promptId)?.graph;
    if (!graph) return undefined;
    const custom = job.custom ? store.customs.get(job.custom) : undefined;
    return promptFromRun(graph, [...Object.keys(job.values ?? {}), ...(custom?.exposed ?? [])]);
  };
}
