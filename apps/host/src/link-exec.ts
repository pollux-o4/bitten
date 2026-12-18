// SHARE-018: 위임 실행·봉인 회수·한도·해제 시 작업 취소.
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import {
  API,
  apiPath,
  keyId,
  type LinkJobDto,
  type LinkQuotaDto,
  type LinkResultDto,
  type LinkRunDto,
  type LinkWorkflowDto,
  MEMBER_STRING_MAX,
  type SealKeyDto,
} from '@bitten/contracts';
import { DAY_MS, linkQuotaVerdict, tallyLinkQuota } from '@bitten/domain';
import { HttpError } from './errors.ts';
import type { LinkRecord } from './link-records.ts';
import { open } from './seal.ts';
import type { SharePolicy } from './share.ts';
import type { JobRecord, Store } from './store.ts';
import { type RequirePro, runMember } from './workflow-run.ts';

const PART_BYTES = 4 * 1024 * 1024;
type RunDeps = Parameters<typeof runMember>[0];

function jobToLinkDto(job: JobRecord, now: number): LinkJobDto {
  return {
    jobId: job.id,
    status: job.status,
    ...(job.error ? { error: job.error } : {}),
    ...(job.startedAt !== undefined ? { gpuMin: Math.max(0, ((job.finishedAt ?? now) - job.startedAt) / 60_000) } : {}),
    ...(job.status === 'done' && job.finishedAt !== undefined ? { resultExpiresAt: job.finishedAt + DAY_MS } : {}),
  };
}

function linkUses(store: Store, link: LinkRecord) {
  const uses = [];
  for (const id of link.jobs ?? []) {
    const j = store.getJob(id);
    if (!j) continue;
    uses.push({
      at: j.createdAt,
      status: j.status,
      ...(j.startedAt !== undefined ? { startedAt: j.startedAt } : {}),
      ...(j.finishedAt !== undefined ? { finishedAt: j.finishedAt } : {}),
    });
  }
  return uses;
}

export function setLinkPublished(store: Store, share: SharePolicy, linkId: string, customIds: readonly string[]): void {
  const link = store.links.get(linkId);
  if (!link) throw new HttpError(404, 'link not found', 'link.notFound');
  const allowed = new Set(share.published());
  const next = customIds.filter((id) => allowed.has(id));
  store.links.save({ ...link, published: next });
}

export function setLinkQuota(store: Store, linkId: string, quota: LinkQuotaDto): void {
  const link = store.links.get(linkId);
  if (!link) throw new HttpError(404, 'link not found', 'link.notFound');
  store.links.save({ ...link, quota });
}

export function listLinkWorkflows(store: Store, share: SharePolicy, link: LinkRecord): LinkWorkflowDto[] {
  const allowed = new Set(share.published());
  const waiting = store.listActiveJobs().length;
  const out: LinkWorkflowDto[] = [];
  for (const id of link.published) {
    if (!allowed.has(id)) continue;
    const custom = store.customs.get(id);
    if (!custom) continue;
    out.push({ id: custom.id, name: custom.name, exposed: custom.exposed, output: 'image', waiting });
  }
  return out;
}

export async function startLinkRun(
  deps: RunDeps,
  share: SharePolicy,
  link: LinkRecord,
  dto: LinkRunDto,
  require: RequirePro,
): Promise<LinkJobDto> {
  const now = deps.now();
  const prev = link.requests?.[dto.requestId];
  if (prev && now - prev.at < DAY_MS) {
    const existing = deps.store.getJob(prev.jobId);
    if (existing) return jobToLinkDto(existing, now);
  }
  const allowed = new Set(share.published());
  if (!link.published.includes(dto.workflowId) || !allowed.has(dto.workflowId)) {
    throw new HttpError(404, 'workflow not shared', 'link.notShared');
  }
  const long = Object.entries(dto.values).filter(
    ([, v]) => typeof v === 'string' && Buffer.byteLength(v) > MEMBER_STRING_MAX,
  );
  if (long.length) throw new HttpError(400, 'value too long', 'request.invalid');

  const uses = linkUses(deps.store, link);
  const queued = uses.filter((u) => u.status === 'queued' || u.status === 'running').length;
  const quota = {
    ...(link.quota.maxRuns !== undefined ? { maxRuns: link.quota.maxRuns } : {}),
    ...(link.quota.maxGpuMin !== undefined ? { maxGpuMin: link.quota.maxGpuMin } : {}),
    ...(link.quota.per !== undefined ? { per: link.quota.per } : {}),
    ...(link.quota.until !== undefined ? { until: link.quota.until } : {}),
    maxQueued: link.quota.maxQueued,
  };
  const verdict = linkQuotaVerdict(quota, tallyLinkQuota(quota, uses, now), queued, now, 1);
  if (verdict === 'expired') throw new HttpError(410, 'quota expired', 'link.quotaExpired');
  if (verdict === 'exhausted') throw new HttpError(429, 'quota exhausted', 'link.quotaExhausted');
  if (verdict === 'queueFull') throw new HttpError(429, 'queue full', 'link.queueFull');

  const jobs = await runMember(deps, dto.recipient, { workflowId: dto.workflowId, values: dto.values, count: 1 }, require);
  const job = deps.store.getJob(jobs[0]!.id)!;
  const fresh = deps.store.links.get(link.id) ?? link;
  const requests = { ...(fresh.requests ?? {}), [dto.requestId]: { jobId: job.id, at: now } };
  deps.store.links.save({ ...fresh, jobs: [...(fresh.jobs ?? []), job.id], requests });
  return jobToLinkDto(job, now);
}

function requireLinkJob(store: Store, link: LinkRecord, jobId: string): JobRecord {
  if (!(link.jobs ?? []).includes(jobId)) throw new HttpError(404, 'job not found', 'link.notFound');
  const job = store.getJob(jobId);
  if (!job) throw new HttpError(404, 'job not found', 'link.notFound');
  return job;
}

export function getLinkJob(store: Store, link: LinkRecord, jobId: string, now: number): LinkJobDto {
  return jobToLinkDto(requireLinkJob(store, link, jobId), now);
}

export async function cancelLinkJob(
  store: Store,
  cancel: (id: string) => Promise<unknown>,
  link: LinkRecord,
  jobId: string,
): Promise<void> {
  requireLinkJob(store, link, jobId);
  await cancel(jobId).catch(() => undefined);
}

function sealedBytesOf(store: Store, job: JobRecord, now: number): Uint8Array {
  if (job.finishedAt !== undefined && now - job.finishedAt >= DAY_MS) {
    deleteSealedForJob(store, job);
    throw new HttpError(410, 'result expired', 'link.resultExpired');
  }
  const assetId = job.assetIds[0];
  const rec = assetId ? store.sealed.get(assetId) : undefined;
  if (!rec) throw new HttpError(410, 'result expired', 'link.resultExpired');
  return new Uint8Array(Buffer.from(rec.data, 'base64url'));
}

function deleteSealedForJob(store: Store, job: JobRecord): void {
  store.sealed.remove(job.id);
  for (const id of job.assetIds) store.sealed.remove(id);
}

export async function getLinkJobResult(
  store: Store,
  link: LinkRecord,
  jobId: string,
  now: number,
): Promise<LinkResultDto> {
  const job = requireLinkJob(store, link, jobId);
  const bytes = sealedBytesOf(store, job, now);
  const to = job.sealTo ? await keyId(job.sealTo) : '';
  return { jobId, to, parts: Math.max(1, Math.ceil(bytes.length / PART_BYTES)), bytes: bytes.length, kind: 'image' };
}

export function getLinkJobResultPart(
  store: Store,
  link: LinkRecord,
  jobId: string,
  partIndex: number,
  now: number,
): Uint8Array {
  const job = requireLinkJob(store, link, jobId);
  const bytes = sealedBytesOf(store, job, now);
  const start = partIndex * PART_BYTES;
  if (!Number.isInteger(partIndex) || partIndex < 0 || start >= bytes.length) {
    throw new HttpError(404, 'part not found', 'link.notFound');
  }
  return bytes.subarray(start, Math.min(bytes.length, start + PART_BYTES));
}

export function deleteLinkJobResult(store: Store, link: LinkRecord, jobId: string): void {
  const job = requireLinkJob(store, link, jobId);
  deleteSealedForJob(store, job);
}

export async function cancelAllLinkJobs(
  store: Store,
  cancel: (id: string) => Promise<unknown>,
  link: LinkRecord,
): Promise<void> {
  for (const id of link.jobs ?? []) {
    const job = store.getJob(id);
    if (!job) continue;
    if (job.status === 'queued' || job.status === 'running') {
      await cancel(id).catch(() => undefined);
      const after = store.getJob(id);
      if (after && after.status !== 'done') store.saveJob({ ...after, status: 'canceled', error: 'link.revoked' });
    }
    deleteSealedForJob(store, job);
  }
}

export async function collectLinkResultToGallery(
  store: Store,
  signedCall: (method: string, path: string, body?: unknown) => Promise<{ status: number; json: unknown; bytes?: Uint8Array | undefined }>,
  workflowId: string,
  values: Record<string, string | number | boolean>,
  now: () => number,
): Promise<{ jobId: string; assetId: string; image: Uint8Array }> {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' });
  const recipient: SealKeyDto = { kty: 'EC', crv: 'P-256', x: jwk.x ?? '', y: jwk.y ?? '' };
  const runRes = await signedCall('POST', API.linkRuns, { requestId: randomUUID(), workflowId, values, recipient });
  if (runRes.status >= 400) throw new HttpError(runRes.status, 'link run failed', 'link.unreachable');
  const { jobId } = runRes.json as LinkJobDto;
  const metaRes = await signedCall('GET', apiPath(API.linkJobResult, { id: jobId }));
  if (metaRes.status !== 200) throw new HttpError(metaRes.status, 'result unavailable', 'link.resultExpired');
  const meta = metaRes.json as LinkResultDto;
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < meta.parts; i += 1) {
    const partRes = await signedCall('GET', apiPath(API.linkJobResultPart, { id: jobId, n: String(i) }));
    if (partRes.status !== 200 || !partRes.bytes) throw new HttpError(502, 'part missing', 'link.unreachable');
    chunks.push(partRes.bytes);
  }
  const plain = new Uint8Array(open(privateKey, new Uint8Array(Buffer.concat(chunks))));
  const assetId = `lnk-${randomUUID().slice(0, 8)}`;
  await store.assets.put(
    {
      id: assetId,
      jobId,
      createdAt: now(),
      prompt: String(values.prompt ?? ''),
      model: '',
      seed: 0,
      width: 0,
      height: 0,
      favorite: false,
      location: 'library',
    },
    plain,
  );
  await signedCall('DELETE', apiPath(API.linkJobResult, { id: jobId }));
  return { jobId, assetId, image: plain };
}
