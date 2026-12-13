// 작업 목록·취소·미리보기와 입력 업로드(JOB-·EDIT-002) 라우트.

import { randomUUID } from 'node:crypto';
import { API, type UploadDto } from '@bitten/contracts';
import { HttpError } from '../errors.ts';
import { MAX_UPLOAD, type Route, readBytes, route } from '../http/route.ts';
import { imageInfo } from '../image.ts';
import { UPLOAD_PREFIX } from '../jobs/input.ts';
import { cancelJob } from '../jobs/reconcile.ts';
import { toJobDto } from '../jobs/record.ts';

export const jobsRoutes: Route[] = [
  route('POST', API.uploads, async ({ deps, req }) => {
    const bytes = await readBytes(req, MAX_UPLOAD);
    const info = imageInfo(bytes);
    if (!info) throw new HttpError(415, 'unsupported image type', 'upload.type');
    const id = `${UPLOAD_PREFIX}${randomUUID()}`;
    await deps.store.saveImage(id, bytes);
    const body: UploadDto = { id, width: info.width, height: info.height };
    return { json: body };
  }),

  route('GET', API.jobs, ({ deps }) => ({ json: deps.store.listJobs().map(toJobDto) })),

  route('POST', API.jobCancel, async ({ deps, params }) => ({
    json: await cancelJob(deps.store, deps.engines, params.id ?? ''),
  })),

  route('GET', API.jobPreview, ({ deps, params }) => {
    const job = deps.store.getJob(params.id ?? '');
    const bytes = job && deps.engines.get(job.engine)?.preview(job.promptId);
    if (!job?.preview || !bytes) throw new HttpError(404, 'no preview', 'request.invalid');
    return { file: bytes, type: 'image/jpeg', cache: 'no-store' };
  }),
];
