import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { JobDto } from './index.ts';

describe('contracts', () => {
  it('JobDto는 범위 밖 진행률을 거부한다', () => {
    const job = {
      id: 'a',
      prompt: 'p',
      model: 'm',
      aspect: '1:1',
      width: 1024,
      height: 1024,
      engine: 'amd',
      status: 'running',
      progress: 1.2,
      assetIds: [],
      createdAt: 0,
    };
    expect(v.safeParse(JobDto, job).success).toBe(false);
  });
});
