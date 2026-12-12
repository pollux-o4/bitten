// 생성·편집 작업과 입력 업로드(JOB-·EDIT-) 라우트.

import { randomUUID } from 'node:crypto';
import { API, CreateEditDto, CreateJobDto, type UploadDto } from '@bitten/contracts';
import { HttpError } from '../errors.ts';
import { MAX_UPLOAD, parseDto, type Route, readBytes, readJson, route } from '../http/route.ts';
import { imageInfo } from '../image.ts';
import { submitJobs } from '../jobs/dispatch.ts';
import { submitEdits } from '../jobs/edits.ts';
import { UPLOAD_PREFIX } from '../jobs/input.ts';
import { cancelJob } from '../jobs/reconcile.ts';
import { toJobDto } from '../jobs/record.ts';

export const jobsRoutes: Route[] = [
  route('POST', API.jobs, async ({ deps, req }) => {
    const dto = parseDto(CreateJobDto, await readJson(req));
    return { json: await submitJobs(deps, dto) };
  }),

  route('POST', API.uploads, async ({ deps, req }) => {
    const bytes = await readBytes(req, MAX_UPLOAD);
    const info = imageInfo(bytes);
    if (!info) throw new HttpError(415, 'unsupported image type', 'upload.type');
    const id = `${UPLOAD_PREFIX}${randomUUID()}`;
    await deps.store.saveImage(id, bytes);
    const body: UploadDto = { id, width: info.width, height: info.height };
    return { json: body };
  }),

  route('POST', API.edits, async ({ deps, req }) => {
    const dto = parseDto(CreateEditDto, await readJson(req));
    return { json: await submitEdits(deps, dto) };
  }),

  route('GET', API.jobs, ({ deps }) => ({ json: deps.store.listJobs().map(toJobDto) })),

  route('POST', API.jobCancel, async ({ deps, params }) => ({
    json: await cancelJob(deps.store, deps.engines, params.id ?? ''),
  })),

  route('GET', API.jobPreview, ({ deps, params }) => {
    const job = deps.store.getJob(params.id ?? '');
    const bytes = job && deps.engines.get(job.engine)?.preview(job.promptId);
    if (!job?.preview || !bytes) throw new HttpError(404, 'no preview');
    return { file: bytes, type: 'image/jpeg', cache: 'no-store' };
  }),
];
