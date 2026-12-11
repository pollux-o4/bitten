// 생성 작업 넣기·취소.
import type { CreateJobDto, JobDto, RunDto } from '@bitten/contracts';
import { api } from '../api';
import { mergeById } from '../merge';
import { loop, refresh } from './connection';
import { run } from './outcome';
import { land, state } from './state';

/** 작업을 넣고 목록에 합친다(SSE가 먼저 왔을 수 있다). */
async function queued(load: Promise<JobDto[]>): Promise<JobDto[]> {
  const jobs = await land(load, (added) => {
    state.jobs = mergeById(added, state.jobs);
  });
  loop();
  return jobs;
}

export const jobs = {
  create: (req: CreateJobDto) =>
    run(async () => {
      const hasPrimary =
        state.primaryEngine !== 'auto' && state.health?.engines.some((e) => e.id === state.primaryEngine);
      return queued(api.create(req.engine || !hasPrimary ? req : { ...req, engine: state.primaryEngine }));
    }),
  runWorkflow: (id: string, req: RunDto) => run(async () => queued(api.runWorkflow(id, req))),
  runCustom: (id: string, req: RunDto) => run(async () => queued(api.runCustom(id, req))),
  upload: (file: Blob) => run(() => api.upload(file)),
  cancel: (id: string) => run(() => api.cancel(id).then(refresh)),
};
