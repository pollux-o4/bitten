// EDIT-001: 편집 작업 제출.
import { TASKS } from '@bitten/comfy';
import type { CreateEditDto, JobDto } from '@bitten/contracts';
import { type ComfyPort, editSize, nearestAspect } from '@bitten/domain';
import { HttpError } from '../errors.ts';
import { createInputUploader, type InputUploader } from '../input-upload.ts';
import { byTask, candidates, enqueue, type JobDeps } from './dispatch.ts';
import { type LoadedInput, loadInput } from './input.ts';

/** EDIT-001: 편집 작업 제출. 엔진을 고른 뒤 그 엔진에 입력을 올리고 그래프를 넣는다. */
export async function submitEdits(deps: JobDeps, input: CreateEditDto): Promise<JobDto[]> {
  const task = TASKS[input.task];
  if (!task) throw new HttpError(400, `unknown task: ${input.task}`);
  const prompt = input.prompt ?? '';
  if (task.needsPrompt && !prompt) throw new HttpError(400, `${task.label}: 지시가 필요하다`);
  if (task.needsReference && !input.reference) throw new HttpError(400, `${task.label}: 참고 이미지가 필요하다`);
  const engines = deps.engines.list().filter((e) => !input.engine || e.id === input.engine);
  const source = await loadInput(deps.store, input.source, engines);
  const reference = input.reference ? await loadInput(deps.store, input.reference, engines) : undefined;
  const pool = await candidates(deps.engines.list(), byTask, task.id, input.engine);
  const { width, height } = editSize(source.width, source.height);
  const uploaders = new Map<ComfyPort, InputUploader>();
  const uploaderOf = (e: ComfyPort) => {
    let u = uploaders.get(e);
    if (!u) {
      u = createInputUploader(e, deps.store);
      uploaders.set(e, u);
    }
    return u;
  };
  return enqueue(deps, {
    pool,
    count: input.count ?? 1,
    seed: input.seed,
    fields: {
      prompt: prompt || task.label,
      model: task.model,
      aspect: nearestAspect(width, height),
      width,
      height,
      task: task.id,
      sourceId: source.id,
    },
    submit: async (e, seed) => {
      const upload = uploaderOf(e);
      const put = async (img: LoadedInput) => ({
        name: img.engineInput ?? (await upload(img.bytes, img.name)),
        width: img.width,
        height: img.height,
      });
      return e.submitEdit({
        task: task.id,
        prompt,
        seed,
        width,
        height,
        source: await put(source),
        ...(reference ? { reference: await put(reference) } : {}),
      });
    },
  });
}
