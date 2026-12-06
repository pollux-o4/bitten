import { describe, expect, it } from 'vitest';
import { createFakeComfy } from './index.ts';

describe('createFakeComfy', () => {
  it('job_001 run()을 반복하면 done과 이미지에 도달한다', async () => {
    const c = createFakeComfy();
    const pid = await c.submit('z-image-turbo', { prompt: 'a', width: 1024, height: 1024, seed: 1, batch: 1 });
    await c.run(pid);
    await c.run(pid);
    expect((await c.run(pid)).status).toBe('done');
  });
});
