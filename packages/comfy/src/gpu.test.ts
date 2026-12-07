import { type Aspect, sizeFor } from '@bitten/domain';
import { describe, expect, it } from 'vitest';
import { createComfyHttp, MODEL_PRESETS } from './index.ts';

// GEN-002 · JOB-002: 프리셋 × 비율을 실제 GPU(1MP 고정)로 생성하고, 웹소켓 단계 진행을 관측한다.
// 시드는 매번 바꾼다(같은 그래프면 ComfyUI가 캐시로 건너뛰어 진행 이벤트가 없다).
const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const ASPECTS: readonly Aspect[] = ['1:1', '16:9', '9:16'];
const runGpu = process.env.BITTEN_GPU === '1';
const baseUrl = process.env.BITTEN_GPU_URL ?? 'http://127.0.0.1:18188';
const cases = Object.keys(MODEL_PRESETS).flatMap((model) => ASPECTS.map((aspect) => [model, aspect] as const));

describe.skipIf(!runGpu)('GEN-002 GPU integration', () => {
  const engine = createComfyHttp({ id: 'gpu', label: 'GPU', baseUrl });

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

      let maxStep = 0;
      let state = await engine.run(pid);
      while (state.status !== 'done' && state.status !== 'failed') {
        if (Date.now() - started > 280_000) throw new Error(`Timeout waiting for ${pid}`);
        await new Promise((r) => setTimeout(r, 250));
        state = await engine.run(pid);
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
      console.log(
        `${model} ${aspect} ${width}x${height} ${((Date.now() - started) / 1000).toFixed(1)}s steps≤${maxStep}`,
      );
    },
    300_000,
  );
});
