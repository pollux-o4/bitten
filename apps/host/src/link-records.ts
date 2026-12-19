import type { LinkEndpointDto, LinkQuotaDto, LinkStatus, RoomKeyDto } from '@bitten/contracts';

export interface LinkRecord {
  id: string;
  createdAt: number;
  name: string;
  fingerprint: string;
  roomKey: RoomKeyDto;
  status: LinkStatus;
  endpoint: LinkEndpointDto;
  quota: LinkQuotaDto;
  published: string[];
  membersMayUse: boolean;
  requestId?: string;
  jobs?: string[];
  requests?: Record<string, { jobId: string; at: number }>;
}

export interface LinkInviteRecord {
  id: string;
  createdAt: number;
  secretHash: string;
  expiresAt: number;
  used: boolean;
}

export interface LinkNonceRecord {
  id: string;
  createdAt: number;
}

/** SHARE-018 33~36: 참여자가 보탠 일꾼. token은 비밀값(응답·로그 금지). */
export interface MemberWorkerRecord {
  id: string;
  memberId: string;
  provider: string;
  url: string;
  token: string;
  endsAt?: number;
  status: 'pending' | 'active';
  engineId?: string;
  createdAt: number;
}
