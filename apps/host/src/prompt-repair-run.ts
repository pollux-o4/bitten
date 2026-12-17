// GAL-005 · GEN-001: 파일에 그래프가 없는 bitten 결과를 엔진 실행 기록(ComfyUI /history)으로 되살린다.
import { type HistoryItem, runTextsOnPrompt, usedPromptOf } from '@bitten/domain';
import type { EngineRegistry } from './engine-registry.ts';
import { promptFromRun } from './prompt-repair.ts';
import type { AssetRecord, Store } from './store.ts';

type RunStore = Pick<Store, 'getJob' | 'customs'>;

/** 결과 하나의 실행 기록과 사용자가 보낸 칸. 엔진마다 기록은 한 번만 읽고, 기록이 없으면(엔진 재시작) undefined. */
function runLookup(store: RunStore, engines: Pick<EngineRegistry, 'get'>) {
  const pages = new Map<string, Promise<readonly HistoryItem[]>>();
  const historyOf = (engineId: string) => {
    let page = pages.get(engineId);
    if (!page) {
      page = (engines.get(engineId)?.history?.() ?? Promise.resolve({ items: [] }))
        .then((p) => p.items)
        .catch(() => []);
      pages.set(engineId, page);
    }
    return page;
  };
  return async (a: AssetRecord) => {
    const job = a.jobId ? store.getJob(a.jobId) : undefined;
    if (!job?.promptId) return undefined;
    const item = (await historyOf(job.engine)).find((i) => i.promptId === job.promptId);
    if (!item?.graph) return undefined;
    const custom = job.custom ? store.customs.get(job.custom) : undefined;
    return { item, graph: item.graph, keys: [...Object.keys(job.values ?? {}), ...(custom?.exposed ?? [])] };
  };
}

export function runPromptSource(store: RunStore, engines: Pick<EngineRegistry, 'get'>) {
  const lookup = runLookup(store, engines);
  return async (a: AssetRecord): Promise<string | undefined> => {
    const run = await lookup(a);
    return run && promptFromRun(run.graph, run.keys);
  };
}

/** GEN-001: 탐침 전 결과도 프롬프트 선에 글을 남긴 노드가 있었으면 실제 들어간 글을 채운다. 채운 수. */
export async function repairUsedPrompts(
  assets: { list(): AssetRecord[]; put(r: AssetRecord): Promise<void> },
  store: RunStore,
  engines: Pick<EngineRegistry, 'get'>,
): Promise<number> {
  const lookup = runLookup(store, engines);
  let filled = 0;
  for (const a of assets.list()) {
    if (a.usedPrompt || a.media === 'audio' || !a.jobId) continue;
    const run = await lookup(a);
    const used = run?.item.texts && usedPromptOf(runTextsOnPrompt(run.graph, run.item.texts), a.prompt);
    if (!used) continue;
    await assets.put({ ...a, usedPrompt: used });
    filled++;
  }
  return filled;
}
