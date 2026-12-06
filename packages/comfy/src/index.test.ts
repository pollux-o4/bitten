import { describe, expect, it } from 'vitest';
import { createFakeComfy } from './index';

describe('createFakeComfy', () => {
  it('큐에 넣으면 queued 작업을 돌려준다', async () => {
    const job = await createFakeComfy().queue('portrait', {});
    expect(job).toMatchObject({ workflowId: 'portrait', status: 'queued', progress: 0 });
  });
});
