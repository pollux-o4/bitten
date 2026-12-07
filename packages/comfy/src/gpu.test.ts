import { type Aspect, sizeFor } from '@bitten/domain';
import { describe, expect, it } from 'vitest';
import { createComfyHttp } from './index.ts';

const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const ASPECTS: readonly Aspect[] = ['1:1', '16:9', '9:16'];
const runGpu = process.env.BITTEN_GPU === '1';

describe.skipIf(!runGpu)('GEN-001 GPU integration', () => {
  const engine = createComfyHttp({
    id: 'amd',
    label: 'AMD',
    baseUrl: 'http://127.0.0.1:18188',
  });

  it.each(ASPECTS)(
    'gen_001_gpu_%s',
    async (aspect) => {
      const { width, height } = sizeFor(aspect);
      const pid = await engine.submit('z-image-turbo', {
        prompt: 'a ceramic mug on a sunlit windowsill, photo',
        width,
        height,
        seed: 1,
        batch: 1,
      });

      const deadline = Date.now() + 120_000;
      let state = await engine.run(pid);
      while (state.status !== 'done' && state.status !== 'failed') {
        if (Date.now() > deadline) throw new Error(`Timeout waiting for ${pid}`);
        await new Promise((r) => setTimeout(r, 1000));
        state = await engine.run(pid);
      }

      expect(state.status).toBe('done');
      const first = state.images[0];
      if (!first) throw new Error('No output image');

      const bytes = await engine.image(first);
      expect(Array.from(bytes.slice(0, 8))).toEqual(PNG_SIG);
      expect(bytes.length).toBeGreaterThan(10000);
    },
    130_000,
  );
});
