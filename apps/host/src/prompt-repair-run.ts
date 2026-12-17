// GAL-005 · GEN-001: 파일에 그래프가 없는 bitten 결과를 엔진 실행 기록(ComfyUI /history)으로 되살린다.
import { type HistoryItem, runTextsOnPrompt, usedPromptOf } from '@bitten/domain';
import type { EngineRegistry } from './engine-registry.ts';
import { type PromptRepairStore, promptFromRun, repairOnePrompt } from './prompt-repair.ts';
import type { AssetRecord, Store } from './store.ts';

type RunStore = Pick<Store, 'getJob' | 'customs'>;
type RunInfo = { item: HistoryItem; graph: NonNullable<HistoryItem['graph']>; keys: string[] };
type RepairStep = (a: AssetRecord) => Promise<AssetRecord | undefined>;

/** 결과 하나의 실행 기록과 사용자가 보낸 칸. 엔진마다 기록은 한 번만 읽고 promptId로 O(1) 색인한다. */
function runLookup(store: RunStore, engines: Pick<EngineRegistry, 'get'>) {
  const pages = new Map<string, Promise<ReadonlyMap<string, HistoryItem>>>();
  const historyOf = (engineId: string) => {
    let page = pages.get(engineId);
    if (!page) {
      page = (engines.get(engineId)?.history?.() ?? Promise.resolve({ items: [] }))
        .then((p) => new Map(p.items.map((item) => [item.promptId, item])))
        .catch(() => new Map());
      pages.set(engineId, page);
    }
    return page;
  };
  return async (a: AssetRecord): Promise<RunInfo | undefined> => {
    const job = a.jobId ? store.getJob(a.jobId) : undefined;
    if (!job?.promptId) return undefined;
    const item = (await historyOf(job.engine)).get(job.promptId);
    if (!item?.graph) return undefined;
    const custom = job.custom ? store.customs.get(job.custom) : undefined;
    return { item, graph: item.graph, keys: [...Object.keys(job.values ?? {}), ...(custom?.exposed ?? [])] };
  };
}

async function repairOneUsedPrompt(
  a: AssetRecord,
  lookup: (a: AssetRecord) => Promise<RunInfo | undefined>,
): Promise<AssetRecord | undefined> {
  if (a.usedPrompt || a.media === 'audio' || !a.jobId) return undefined;
  const run = await lookup(a);
  const used = run?.item.texts && usedPromptOf(runTextsOnPrompt(run.graph, run.item.texts), a.prompt);
  return used ? { ...a, usedPrompt: used } : undefined;
}

/** GAL-005 · GEN-001: 요청 글 복구와 실제 글 채우기를 자산 1회 순회와 엔진 기록 1회 조회로 함께 처리한다. */
export async function repairAllPrompts(
  assets: PromptRepairStore,
  store: RunStore,
  engines: Pick<EngineRegistry, 'get'>,
): Promise<void> {
  const lookup = runLookup(store, engines);
  const fromRun = async (a: AssetRecord) => {
    const run = await lookup(a);
    return run && promptFromRun(run.graph, run.keys);
  };
  const steps: readonly RepairStep[] = [
    (a) => repairOnePrompt(a, (id) => assets.bytes(id), fromRun),
    (a) => repairOneUsedPrompt(a, lookup),
  ];
  for (const a of assets.list()) {
    let current = a;
    for (const step of steps) {
      current = (await step(current)) ?? current;
    }
    if (current !== a) await assets.put(current);
  }
}
