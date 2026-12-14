// SHARE-001 · JOB-002: 참여자 작업의 실패 문구(홈 실패 줄).
import type { JobDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
/** 실패 문구: 그림이 안 나온 경우만 따로 알리고 나머지는 한 문구. */
export const failText = (j: JobDto, host: string) =>
  j.error === 'job.noOutput' || (j.status === 'done' && !j.assetIds.length)
    ? t('error.job.noOutput', { host })
    : t('share.mine.failed');
