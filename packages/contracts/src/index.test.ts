import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { JobDto } from './index';

describe('JobDto', () => {
  it('범위 밖 진행률을 거부한다', () => {
    expect(v.safeParse(JobDto, { id: 'a', workflowId: 'w', status: 'running', progress: 1.2 }).success).toBe(false);
  });
});
