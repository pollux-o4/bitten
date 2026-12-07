// 작업 오케스트레이션: 제출, 폴링(tick), 취소, 에셋 생성.
import { randomUUID } from 'node:crypto';
import type { AssetDto, CreateJobDto, JobDto, ModelDto } from '@bitten/contracts';
import { type ComfyPort, nextStatus, sizeFor } from '@bitten/domain';
import type { AssetRecord, JobRecord, Store } from './store.ts';

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const MODEL_PRESETS: Record<string, ModelDto> = {
  'z-image-turbo': { id: 'z-image-turbo', label: 'Z-Image Turbo', steps: 8 },
  'krea2-turbo': { id: 'krea2-turbo', label: 'Krea2 Turbo', steps: 8 },
  'qwen-image-turbo': { id: 'qwen-image-turbo', label: 'Qwen Image Turbo', steps: 8 },
};

const TERMINAL = new Set(['done', 'failed', 'canceled']);

export const toJobDto = ({ promptId: _p, seed: _s, ...dto }: JobRecord): JobDto => dto;
export const toAssetDto = ({ hidden: _h, ...dto }: AssetRecord): AssetDto => dto;

async function pickEngine(engines: ComfyPort[], preferredId?: string): Promise<ComfyPort> {
  const healths = await Promise.all(
    engines.map(async (engine) => {
      try {
        return { engine, health: await engine.health() };
      } catch {
        return { engine, health: { state: 'down' as const, queue: 0 } };
      }
    }),
  );

  if (preferredId) {
    const found = healths.find((h) => h.engine.id === preferredId);
    if (!found) throw new HttpError(400, `unknown engine: ${preferredId}`);
    if (found.health.state !== 'up') throw new HttpError(503, `engine ${preferredId} is down`);
    return found.engine;
  }

  const up = healths.filter((h) => h.health.state === 'up').sort((a, b) => a.health.queue - b.health.queue);
  const picked = up[0];
  if (!picked) throw new HttpError(503, 'no engine available');
  return picked.engine;
}

export async function submitJobs(
  deps: { engines: ComfyPort[]; store: Store; now: () => number; random: () => number },
  input: CreateJobDto,
): Promise<JobDto[]> {
  const modelSets = await Promise.all(deps.engines.map((e) => e.models().catch(() => [] as readonly string[])));
  const availableModels = new Set(modelSets.flat());
  if (!availableModels.has(input.model)) {
    throw new HttpError(400, `unknown model: ${input.model}`);
  }

  const engine = await pickEngine(deps.engines, input.engine);
  const { width, height } = sizeFor(input.aspect);
  const count = input.count ?? 1;
  const created: JobDto[] = [];

  for (let i = 0; i < count; i++) {
    const seed = input.seed !== undefined ? input.seed + i : Math.floor(deps.random() * 2 ** 31);
    const promptId = await engine.submit(input.model, {
      prompt: input.prompt,
      width,
      height,
      seed,
      batch: 1,
    });
    const record: JobRecord = {
      id: randomUUID(),
      prompt: input.prompt,
      model: input.model,
      aspect: input.aspect,
      width,
      height,
      engine: engine.id,
      status: 'queued',
      progress: 0,
      assetIds: [],
      createdAt: deps.now(),
      promptId,
      seed,
    };
    deps.store.saveJob(record);
    created.push(toJobDto(record));
  }

  return created;
}

export async function cancelJob(store: Store, engines: ComfyPort[], id: string): Promise<JobDto> {
  const job = store.getJob(id);
  if (!job) throw new HttpError(404, 'job not found');
  if (TERMINAL.has(job.status)) return toJobDto(job);

  const engine = engines.find((e) => e.id === job.engine);
  await engine?.cancel(job.promptId).catch(() => {});
  const updated: JobRecord = { ...job, status: 'canceled' };
  store.saveJob(updated);
  return toJobDto(updated);
}

/** 실행 중인 작업을 폴링해 상태를 전이하고 완료 시 에셋을 저장한다. */
export async function tick(store: Store, engines: ComfyPort[], now: () => number = Date.now): Promise<void> {
  const active = store.listJobs().filter((j) => !TERMINAL.has(j.status));
  await Promise.all(
    active.map(async (job) => {
      const engine = engines.find((e) => e.id === job.engine);
      if (!engine) {
        store.saveJob({ ...job, status: 'failed', error: `engine ${job.engine} not found` });
        return;
      }
      try {
        const state = await engine.run(job.promptId);
        const status = nextStatus(job.status, state.status);
        if (status === 'done') {
          const assetIds: string[] = [];
          for (const ref of state.images) {
            const bytes = await engine.image(ref);
            const assetId = randomUUID();
            await store.saveImage(assetId, bytes);
            store.saveAsset({
              id: assetId,
              jobId: job.id,
              prompt: job.prompt,
              model: job.model,
              width: job.width,
              height: job.height,
              seed: job.seed,
              createdAt: now(),
              favorite: false,
              hidden: false,
            });
            assetIds.push(assetId);
          }
          store.saveJob({ ...job, status: 'done', progress: 1, assetIds });
        } else if (status === 'failed') {
          store.saveJob({ ...job, status: 'failed', error: state.error ?? 'engine failed' });
        } else {
          store.saveJob({ ...job, status, progress: Math.max(job.progress, state.progress) });
        }
      } catch (err) {
        store.saveJob({
          ...job,
          status: 'failed',
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }),
  );
}
