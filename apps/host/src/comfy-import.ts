// GAL-005
import { randomUUID } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { type ComfyPort, type HistoryPage, isApiGraph, isSafeRelativePath, readWorkflowFile } from '@bitten/domain';

import { mediaFields } from './media.ts';
import { safePrompt } from './prompt-repair.ts';
import { type AssetRecord, type JobRecord, type Store, sha256Hex } from './store.ts';

export interface EngineSource {
  list(): readonly ComfyPort[];
}

export interface ComfyImporter {
  tick(): Promise<number>;
}

type HistoryItem = HistoryPage['items'][number];
type ImageRef = HistoryItem['images'][number];

const CURSOR_V = 'v2:';
/** GAL-001 7: 소리를 모르던 판의 커서는 버리고 한 번 처음부터 훑는다(있는 파일은 sha256으로 건너뜀). */
const cursorOf = (store: Store, engine: string): string | undefined => {
  const saved = store.importCursors.get(engine)?.cursor;
  return saved?.startsWith(CURSOR_V) ? saved.slice(CURSOR_V.length) : undefined;
};

type ImageOutcome = 'imported' | 'known' | 'failed';

/** GAL-001 7: 결과를 못 알아봐 빈 채 끝난 bitten 작업(예: 소리)은 엔진 기록에서 다시 채운다. */
const emptyDone = (j: JobRecord | undefined): j is JobRecord =>
  j?.status === 'done' && !j.sealTo && j.assetIds.length === 0;
/** 외부 결과는 전부, 빈 bitten 작업은 temp 빼고, 나머지 bitten 작업은 건너뜀. */
const pickRefs = (item: HistoryItem, job: JobRecord | undefined): { refs: readonly ImageRef[]; job?: JobRecord } => {
  if (!job) return { refs: item.images };
  if (!emptyDone(job)) return { refs: [] };
  return { refs: item.images.filter((r) => r.type !== 'temp'), job };
};
const ownedBy = (j: JobRecord): Partial<AssetRecord> => ({
  jobId: j.id,
  origin: 'bitten',
  prompt: j.prompt,
  model: j.model,
  seed: j.seed,
  createdAt: j.createdAt,
});

export function createComfyImporter(store: Store, engines: EngineSource, now: () => number = Date.now): ComfyImporter {
  const importImage = async (
    engine: ComfyPort,
    item: HistoryItem,
    ref: ImageRef,
    job?: JobRecord,
  ): Promise<ImageOutcome> => {
    let bytes: Uint8Array;
    try {
      bytes = await engine.image(ref);
    } catch {
      return 'failed';
    }
    const sha256 = sha256Hex(bytes);
    if (store.assets.hasSha256(sha256)) return 'known';

    const wf = readWorkflowFile(ref.filename, bytes);
    const relPath = ref.subfolder ? `${ref.subfolder}/${ref.filename}` : ref.filename;
    const record: AssetRecord = {
      id: randomUUID(),
      jobId: item.promptId,
      origin: 'comfyui',
      location: 'library',
      createdAt: now(),
      prompt: isApiGraph(wf?.prompt) ? safePrompt(wf.prompt) : '',
      model: 'comfyui',
      favorite: false,
      seed: 0,
      sourceId: relPath,
      sha256,
      ...mediaFields(bytes),
      ...(job ? ownedBy(job) : {}),
    };
    await store.assets.put(record, bytes);
    if (job) store.saveJob({ ...job, assetIds: [...(store.getJob(job.id)?.assetIds ?? []), record.id] });
    return 'imported';
  };

  const importEngine = async (engine: ComfyPort, jobs: ReadonlyMap<string, JobRecord>): Promise<number> => {
    if (!engine.history) return 0;
    const prev = cursorOf(store, engine.id);
    let page: HistoryPage;
    try {
      page = await engine.history(prev);
    } catch {
      return 0;
    }
    // 한 장이라도 못 받으면 커서를 앞당기지 않는다: 다음 틱에 다시 받고, 받은 것은 sha256으로 건너뛴다.
    const outcomes: ImageOutcome[] = [];
    for (const item of page.items) {
      const { refs, job } = pickRefs(item, jobs.get(item.promptId));
      for (const ref of refs) outcomes.push(await importImage(engine, item, ref, job));
    }
    const complete = !outcomes.includes('failed');
    const imported = outcomes.filter((o) => o === 'imported').length;
    if (complete && page.cursor && page.cursor !== prev) {
      store.importCursors.save({ id: engine.id, createdAt: now(), cursor: CURSOR_V + page.cursor });
    }
    return imported;
  };

  return {
    async tick(): Promise<number> {
      let imported = 0;
      const jobs = new Map(store.listJobs().map((j) => [j.promptId, j]));
      for (const engine of engines.list()) imported += await importEngine(engine, jobs);
      return imported;
    },
  };
}

// GAL-005
export async function removeEngineOutput(
  asset: Pick<AssetRecord, 'origin' | 'sourceId' | 'sha256'>,
  outputDirs: readonly string[],
): Promise<boolean> {
  if (asset.origin !== 'comfyui' || !asset.sourceId || !isSafeRelativePath(asset.sourceId)) return false;
  let removed = false;
  for (const dir of outputDirs) {
    // sourceId는 엔진이 준 값이라 위에서 상대 경로 규칙으로 output 밖을 막았다.
    const target = join(dir, asset.sourceId);
    try {
      if (asset.sha256 && sha256Hex(await readFile(target)) !== asset.sha256) continue;
      await unlink(target);
      removed = true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }
  return removed;
}
