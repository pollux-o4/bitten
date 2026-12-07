import { type Aspect, type ComfyPort, editSize, sizeFor } from '@bitten/domain';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { guardGpuSuite } from './gpu-guard.ts';
import { createComfyHttp, MODEL_PRESETS, TASKS } from './index.ts';
import { runOf } from './run-of.test-support.ts';

// GEN-002 · JOB-002: 프리셋 × 비율을 실제 GPU(1MP 고정)로 생성하고, 웹소켓 단계 진행을 관측한다.
// 시드는 매번 바꾼다(같은 그래프면 ComfyUI가 캐시로 건너뛰어 진행 이벤트가 없다).
const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const ASPECTS: readonly Aspect[] = ['1:1', '16:9', '9:16'];
const runGpu = process.env.BITTEN_GPU === '1';
const baseUrl = process.env.BITTEN_GPU_URL ?? process.env.BITTEN_COMFY_URL ?? ''; // CFG-001: 대상은 .env·셸에서만
const cases = Object.keys(MODEL_PRESETS).flatMap((model) => ASPECTS.map((aspect) => [model, aspect] as const));

describe.skipIf(!runGpu || !baseUrl)('GEN-002 GPU integration', () => {
  const engine = createComfyHttp({ id: 'gpu', label: 'GPU', baseUrl });
  guardGpuSuite(baseUrl, { beforeAll, beforeEach, afterEach }); // GPU-001

  it.each(cases)(
    'gen_002_gpu_%s_%s',
    async (model, aspect) => {
      const { width, height } = sizeFor(aspect);
      const started = Date.now();
      const pid = await engine.submit(model, {
        prompt: 'a ceramic mug on a sunlit windowsill, photo',
        width,
        height,
        seed: Math.floor(Math.random() * 2 ** 31),
        batch: 1,
      });

      let maxStep = 0; // 걸린 시간은 vitest --reporter=verbose의 테스트 시간으로 본다.
      let state = await runOf(engine, pid);
      while (state.status !== 'done' && state.status !== 'failed') {
        if (Date.now() - started > 280_000) throw new Error(`Timeout waiting for ${pid}`);
        await new Promise((r) => setTimeout(r, 250));
        state = await runOf(engine, pid);
        maxStep = Math.max(maxStep, state.step ?? 0);
      }

      expect(state.status, state.error).toBe('done');
      const first = state.images[0];
      if (!first) throw new Error('No output image');
      const bytes = await engine.image(first);
      expect(Array.from(bytes.slice(0, 8))).toEqual(PNG_SIG);
      // PNG IHDR의 너비·높이가 1MP 표와 같다(SIZE-001).
      const dv = new DataView(bytes.buffer, bytes.byteOffset);
      expect([dv.getUint32(16), dv.getUint32(20)]).toEqual([width, height]);
      expect(maxStep, 'websocket progress observed').toBeGreaterThan(0);
    },
    300_000,
  );
});

const seed = () => Math.floor(Math.random() * 2 ** 31);
async function finish(engine: ComfyPort, pid: string): Promise<Uint8Array> {
  const started = Date.now();
  let state = await runOf(engine, pid);
  while (state.status !== 'done' && state.status !== 'failed') {
    if (Date.now() - started > 280_000) throw new Error(`Timeout waiting for ${pid}`);
    await new Promise((r) => setTimeout(r, 250));
    state = await runOf(engine, pid);
  }
  expect(state.status, state.error).toBe('done');
  const first = state.images[0];
  if (!first) throw new Error('No output image');
  return engine.image(first);
}
const pngSize = (b: Uint8Array) => {
  const dv = new DataView(b.buffer, b.byteOffset);
  return [dv.getUint32(16), dv.getUint32(20)];
};

// EDIT-001·002: 생성한 인물 두 장을 올려 작업 4종을 실제 GPU로 돌린다. 출력은 원본 비율 1MP.
describe.skipIf(!runGpu)('EDIT-001 GPU integration', () => {
  const engine = createComfyHttp({ id: 'gpu', label: 'GPU', baseUrl });
  guardGpuSuite(baseUrl, { beforeAll, beforeEach, afterEach }); // GPU-001
  const people: { name: string; width: number; height: number }[] = [];

  beforeAll(async () => {
    const make = async (prompt: string, aspect: Aspect, name: string) => {
      const { width, height } = sizeFor(aspect);
      const pid = await engine.submit('z-image-turbo', { prompt, width, height, seed: seed(), batch: 1 });
      const bytes = await finish(engine, pid);
      people.push({ name: await engine.upload(bytes, name), width, height });
    };
    await make('full body photo of a woman in a red coat standing in a park, natural light', '2:3', 'gpu-src.png');
    await make(
      'full body photo of a man with curly black hair in a blue suit, arms crossed, studio',
      '3:2',
      'gpu-ref.png',
    );
  }, 600_000);

  it.each(Object.keys(TASKS))(
    'edit_001_gpu_%s',
    async (task) => {
      const [source, reference] = people;
      if (!source || !reference) throw new Error('no inputs');
      const size = editSize(source.width, source.height);
      const pid = await engine.submitEdit({
        task,
        prompt: task === 'instruct-edit' ? 'make it a snowy night' : '',
        seed: seed(),
        ...size,
        source,
        reference,
      });
      const bytes = await finish(engine, pid);
      expect(Array.from(bytes.slice(0, 8))).toEqual(PNG_SIG);
      expect(pngSize(bytes)).toEqual([size.width, size.height]);
    },
    300_000,
  );
});
