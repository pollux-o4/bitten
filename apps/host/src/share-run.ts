// SHARE-001 5·7·9 · SHARE-008: 참여자 생성. 판정 → 봉인 실행(runMember) → 참여자 기록 순서를 이 한 곳에서.
import { type JobDto, MEMBER_STRING_MAX, type MemberRunDto } from '@bitten/contracts';
import { quotaVerdict } from '@bitten/domain';
import { HttpError } from './errors.ts';
import type { SharePolicy } from './share.ts';
import type { MemberRecord } from './share-records.ts';
import { type RequirePro, runMember } from './workflow-run.ts';

const MEMBER_QUEUE_MAX = 2;
type RunDeps = Parameters<typeof runMember>[0];

async function admit(deps: RunDeps, share: SharePolicy, member: MemberRecord, dto: MemberRunDto): Promise<void> {
  await share.ensureOn();
  if (member.paused) throw new HttpError(503, 'member paused', 'share.paused');
  const verdict = quotaVerdict(member.quota, share.tallyOf(member, deps.now()), deps.now(), dto.count ?? 1);
  if (verdict === 'expired') throw new HttpError(410, 'member quota expired', 'share.quotaExpired');
  if (verdict === 'exhausted') throw new HttpError(429, 'member quota exhausted', 'share.quotaExhausted');
  if (!share.published().includes(dto.workflowId))
    throw new HttpError(404, 'workflow not published', 'share.notPublished');
  const long = Object.entries(dto.values).filter(
    ([, v]) => typeof v === 'string' && Buffer.byteLength(v) > MEMBER_STRING_MAX,
  );
  if (long.length) throw new HttpError(400, `value too long: ${long.map(([k]) => k).join(', ')}`, 'request.invalid');
  const waiting = member.jobs.filter((id) =>
    ['queued', 'running'].includes(deps.store.getJob(id)?.status ?? ''),
  ).length;
  if (waiting >= MEMBER_QUEUE_MAX) throw new HttpError(429, 'member queue full', 'share.queueFull');
}

export async function memberRun(
  deps: RunDeps,
  share: SharePolicy,
  member: MemberRecord,
  dto: MemberRunDto,
  require: RequirePro,
): Promise<JobDto[]> {
  await admit(deps, share, member, dto);
  const jobs = await runMember(deps, member.sealKey, dto, require, member.id);
  const fresh = deps.store.shareMembers.get(member.id) ?? member;
  deps.store.shareMembers.save({ ...fresh, jobs: [...fresh.jobs, ...jobs.map((j) => j.id)] });
  share.note('run', member.id, dto.workflowId);
  return jobs;
}
