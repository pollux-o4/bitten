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
