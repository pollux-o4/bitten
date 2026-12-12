// 테스트 지원: 빈 그래프를 워크플로 실행과 같은 경로(candidates → enqueue → submitGraph)로 넣는다.
import type { JobDto } from '@bitten/contracts';
import { candidates, enqueue, type JobDeps } from './dispatch.ts';

export async function runGraph(
  deps: JobDeps,
  req: { count?: number; engine?: string; seed?: number } = {},
): Promise<JobDto[]> {
  return enqueue(deps, {
    pool: await candidates(deps.engines.list(), req.engine),
    count: req.count ?? 1,
    seed: req.seed,
    fields: { prompt: 'x', model: 'wf', aspect: '1:1', width: 1024, height: 1024, workflow: 'wf' },
    submit: (e) => e.submitGraph({}),
  });
}
