// 작업 목록·취소·미리보기와 입력 업로드(JOB-·EDIT-002) 라우트.

import { randomUUID } from 'node:crypto';
import { API, type UploadDto } from '@bitten/contracts';
import type { HostDeps } from '../deps.ts';
import { HttpError } from '../errors.ts';
import { MAX_UPLOAD, type Route, readBytes, route } from '../http/route.ts';
import { imageInfo } from '../image.ts';
import { UPLOAD_PREFIX } from '../jobs/input.ts';
import { cancelJob } from '../jobs/reconcile.ts';
import { jobsFor } from '../jobs/view.ts';
import { cancelOwnerLinkJob } from '../link-poller.ts';

const OWNER = { kind: 'owner' } as const;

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

  // SHARE-008 7: 방장 목록에도 참여자 작업은 없다(대기 사유의 요약으로만 보인다).
  route('GET', API.jobs, ({ deps }) => ({ json: jobsFor(deps.store.listJobs(), OWNER) })),

  route('POST', API.jobCancel, async ({ deps, link, params }) => {
    const id = params.id ?? '';
    const job = deps.store.getJob(id);
    if (job?.link) return { json: await cancelOwnerLinkJob(deps.store, link, job) };
    return { json: await cancelJob(deps.store, deps.engines, id) };
  }),

  route('GET', API.jobPreview, ({ deps, params }) => {
    const id = params.id ?? '';
    // SHARE-008 7: 참여자 작업의 미리보기는 방장에게도 없는 것처럼(404).
    if (deps.store.getJob(id)?.sealTo) throw new HttpError(404, 'no preview', 'request.invalid');
    return previewReply(deps, id);
  }),
];

/** JOB-002: 실행 중 미리보기 응답. 방장·참여자 경로가 함께 쓴다(참여자는 자기 작업인지 먼저 거른다). */
export function previewReply(deps: Pick<Required<HostDeps>, 'store' | 'engines'>, id: string) {
  const job = deps.store.getJob(id);
  const bytes = job && deps.engines.get(job.engine)?.preview(job.promptId);
  if (!job?.preview || !bytes) throw new HttpError(404, 'no preview', 'request.invalid');
  return { file: bytes, type: 'image/jpeg', cache: 'no-store' } as const;
}
