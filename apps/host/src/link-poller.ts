// SHARE-018: 맡긴 방(방장) 위임 실행·폴링 회수·취소 전달·원격 워크플로 조회.
import { randomUUID } from 'node:crypto';
import {
  API,
  apiPath,
  type ErrorCode,
  isActive,
  type JobDto,
  type LinkJobDto,
  type LinkOwnerRunDto,
  type LinkResultDto,
} from '@bitten/contracts';
import { DAY_MS } from '@bitten/domain';
import { HttpError } from './errors.ts';
import { imageInfo } from './image.ts';
import { idle, toJobDto } from './jobs/record.ts';
import type { LinkRecord } from './link-records.ts';
import type { LinkService } from './link-service.ts';
import { open } from './seal.ts';
import type { JobRecord, Store } from './store.ts';

const POLL_MIN_MS = 5_000;

function requireActiveLink(store: Store, linkId: string): LinkRecord {
  const rec = store.links.get(linkId);
  if (!rec) throw new HttpError(404, 'link not found', 'link.notFound');
  if (rec.status !== 'active') throw new HttpError(403, 'link not active', 'link.notActive');
  return rec;
}

/** 상대 방이 연결에 보여 주는 목록(워크플로·자원)을 서명 호출로 그대로 가져옴. */
export async function fetchLinkList<T>(store: Store, link: LinkService, linkId: string, path: string): Promise<T[]> {
  const rec = requireActiveLink(store, linkId);
  const res = await link.signedCall(rec.endpoint, 'GET', path);
  if (res.status !== 200 || !Array.isArray(res.json)) {
    const code = ((res.json as { code?: ErrorCode } | undefined)?.code ?? 'link.unreachable') as ErrorCode;
    throw new HttpError(res.status >= 400 ? res.status : 503, code, code);
  }
  return res.json as T[];
}

export async function startOwnerLinkRun(params: {
  store: Store;
  link: LinkService;
  linkId: string;
  dto: LinkOwnerRunDto;
  now: () => number;
}): Promise<JobDto[]> {
  const { store, link, linkId, dto, now } = params;
  const rec = requireActiveLink(store, linkId);
  const key = await link.getKey();
  const res = await link.signedCall(rec.endpoint, 'POST', API.linkRuns, {
    requestId: randomUUID(),
    workflowId: dto.workflowId,
    values: dto.values,
    recipient: key.sealPublicKey,
  });
  if (res.status >= 400) {
    const code = ((res.json as { code?: ErrorCode } | undefined)?.code ?? 'link.unreachable') as ErrorCode;
    throw new HttpError(res.status, code, code);
  }
  const remote = res.json as LinkJobDto;
  const job: JobRecord = {
    id: randomUUID(),
    workflow: dto.workflowId,
    engine: `link:${rec.id}`,
    link: { id: rec.id, name: rec.name },
    prompt: String(dto.values.prompt ?? ''),
    model: '',
    aspect: '1:1',
    width: 0,
    height: 0,
    steps: 0,
    status: 'queued',
    progress: 0,
    createdAt: now(),
    assetIds: [],
    promptId: remote.jobId,
    seed: 0,
  };
  store.saveJob(job);
  return [toJobDto(job)];
}

export async function cancelOwnerLinkJob(store: Store, link: LinkService, job: JobRecord): Promise<JobDto> {
  if (!isActive(job)) return toJobDto(job);
  const rec = job.link ? store.links.get(job.link.id) : undefined;
  if (rec) {
    await link
      .signedCall(rec.endpoint, 'POST', apiPath(API.linkJobCancel, { id: job.promptId }))
      .catch(() => undefined);
  }
  const updated: JobRecord = { ...idle(job), status: 'canceled' };
  store.saveJob(updated);
  return toJobDto(updated);
}

export function createLinkPoller(params: {
  store: Store;
  link: LinkService;
  now?: () => number;
  minIntervalMs?: number;
}) {
  const { store, link, now = Date.now, minIntervalMs = POLL_MIN_MS } = params;
  const lastPoll = new Map<string, number>();
  const lastReach = new Map<string, number>();

  function failJob(job: JobRecord, error: string, origin: 'local' | 'peer'): void {
    const baseLink = job.link ? { ...job.link, origin } : undefined;
    store.saveJob({ ...idle(job), status: 'failed', error, ...(baseLink ? { link: baseLink } : {}) });
    lastPoll.delete(job.id);
    lastReach.delete(job.id);
  }

  async function fetchResultParts(job: JobRecord, rec: LinkRecord, parts: number): Promise<Uint8Array[] | undefined> {
    const chunks: Uint8Array[] = [];
    for (let i = 0; i < parts; i += 1) {
      const partRes = await link.signedCall(
        rec.endpoint,
        'GET',
        apiPath(API.linkJobResultPart, { id: job.promptId, n: String(i) }),
      );
      if (partRes.status === 410) {
        failJob(job, 'link.resultExpired', 'local');
        return undefined;
      }
      if (partRes.status !== 200 || !partRes.bytes) {
        failJob(job, 'link.unreachable', 'local');
        return undefined;
      }
      chunks.push(partRes.bytes);
    }
    return chunks;
  }

  async function collectDone(job: JobRecord, rec: LinkRecord, at: number): Promise<void> {
    const metaRes = await link.signedCall(rec.endpoint, 'GET', apiPath(API.linkJobResult, { id: job.promptId }));
    if (metaRes.status === 410) return failJob(job, 'link.resultExpired', 'local');
    if (metaRes.status !== 200 || !metaRes.json) return failJob(job, 'link.unreachable', 'local');
    const meta = metaRes.json as LinkResultDto;
    const chunks = await fetchResultParts(job, rec, meta.parts);
    if (!chunks) return;
    const key = await link.getKey();
    const plain = new Uint8Array(open(key.sealPrivateKey, new Uint8Array(Buffer.concat(chunks))));
    const info = imageInfo(plain);
    const assetId = `lnk-${randomUUID().slice(0, 8)}`;
    await store.assets.put(
      {
        id: assetId,
        jobId: job.id,
        prompt: job.prompt,
        model: job.model,
        width: info?.width ?? 0,
        height: info?.height ?? 0,
        seed: job.seed,
        createdAt: at,
        favorite: false,
        location: 'library',
      },
      plain,
    );
    store.saveJob({ ...idle(job), status: 'done', progress: 1, finishedAt: at, assetIds: [assetId] });
    await link
      .signedCall(rec.endpoint, 'DELETE', apiPath(API.linkJobResult, { id: job.promptId }))
      .catch(() => undefined);
    lastPoll.delete(job.id);
    lastReach.delete(job.id);
  }

  function finishRemoteTerminal(job: JobRecord, remote: LinkJobDto): void {
    const baseLink = job.link ? { ...job.link, origin: 'peer' as const } : undefined;
    store.saveJob({
      ...idle(job),
      status: remote.status === 'canceled' ? 'canceled' : 'failed',
      ...(remote.error ? { error: remote.error } : {}),
      ...(baseLink ? { link: baseLink } : {}),
    });
    lastPoll.delete(job.id);
    lastReach.delete(job.id);
  }

  async function applyRemoteStatus(job: JobRecord, rec: LinkRecord, remote: LinkJobDto, at: number): Promise<void> {
    if (remote.status === 'queued' || remote.status === 'running') {
      const progress = remote.status === 'running' ? Math.max(job.progress, 0.1) : 0;
      // 바뀐 때만 저장(저장마다 SSE로 작업 목록이 나감)
      if (job.status !== remote.status || job.progress !== progress)
        store.saveJob({ ...job, status: remote.status, progress });
      return;
    }
    if (remote.status === 'failed' || remote.status === 'canceled') {
      finishRemoteTerminal(job, remote);
      return;
    }
    await collectDone(job, rec, at);
  }

  function handlePollError(job: JobRecord, res: { status: number; json?: unknown } | undefined, at: number): void {
    if (!res || res.status >= 500 || !res.json) {
      const seen = lastReach.get(job.id) ?? job.createdAt;
      if (at - seen >= DAY_MS) failJob(job, 'link.unreachable', 'local');
      return;
    }
    const code = (res.json as { code?: string }).code ?? 'link.unreachable';
    failJob(job, code, 'peer');
  }

  async function pollOne(job: JobRecord, at: number): Promise<void> {
    const prev = lastPoll.get(job.id);
    if (prev !== undefined && at - prev < minIntervalMs) return;
    lastPoll.set(job.id, at);
    const rec = job.link ? store.links.get(job.link.id) : undefined;
    if (!rec) return failJob(job, 'link.revoked', 'local');

    const res = await link
      .signedCall(rec.endpoint, 'GET', apiPath(API.linkJob, { id: job.promptId }))
      .catch(() => undefined);
    if (!res || res.status >= 400 || !res.json) return handlePollError(job, res, at);
    lastReach.set(job.id, at);
    await applyRemoteStatus(job, rec, res.json as LinkJobDto, at);
  }

  return {
    async tick(): Promise<void> {
      const at = now();
      for (const job of store.listActiveJobs()) {
        if (!job.link) continue;
        await pollOne(job, at);
      }
    },
  };
}
