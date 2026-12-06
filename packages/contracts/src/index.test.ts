import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { CreateJobDto, JobDto } from './index.ts';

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
  it('gen_001 CreateJobDto는 빈 프롬프트·잘못된 비율을 거부하고 count 기본값 1', () => {
    expect(v.safeParse(CreateJobDto, { prompt: '  ', model: 'z', aspect: '1:1' }).success).toBe(false);
    expect(v.safeParse(CreateJobDto, { prompt: 'a', model: 'z', aspect: '7:1' }).success).toBe(false);
    expect(v.parse(CreateJobDto, { prompt: 'a', model: 'z', aspect: '1:1' }).count).toBe(1);
  });
});
