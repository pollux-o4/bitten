// SHARE-018: 화면 표시·판정 순수 헬퍼(Vue·테스트 공유).
import type { JobDto, LinkDto } from '@bitten/contracts';
import { t } from '@bitten/ui';

export function formatSafetyNumber(raw: string): string {
  return raw.replace(/\s+/g, '').replace(/(.{5})(?=.)/g, '$1 ');
}

export function inviteMinutesLeft(expiresAt: number, now = Date.now()): number {
  return Math.max(1, Math.ceil((expiresAt - now) / 60_000));
}

export function brokenLinkNotice(link: Pick<LinkDto, 'status'>): string | undefined {
  return link.status === 'broken' ? t('link.status.broken') : undefined;
}

export function peerFailNotice(job: Pick<JobDto, 'status' | 'link'>): string | undefined {
  if (job.status === 'failed' && job.link?.origin === 'peer') {
    return t('link.queue.peerFailed', { room: job.link.name });
  }
  return undefined;
}

export function canSubmitMemberWorker(code: string, agreed: boolean): boolean {
  return agreed && code.trim().length > 0;
}
