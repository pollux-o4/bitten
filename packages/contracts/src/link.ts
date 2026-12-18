// SHARE-018: 방 연결 계약(방 키·도달 주소·요청·한도·위임 실행·참여자 일꾼).
import * as v from 'valibot';
import { MemberQuotaDto, type MemberWorkflowDto, SealKeyDto } from './share.ts';

const B64 = /^[\w-]+$/;
const B64_43 = v.pipe(v.string(), v.regex(B64), v.length(43));
const HttpsUrl = v.pipe(v.string(), v.regex(/^https:\/\/\S+$/i), v.maxLength(256));
const RoomName = v.pipe(v.string(), v.minLength(1), v.maxLength(32));

export const RoomKeyDto = v.strictObject({
  kty: v.literal('EC'),
  crv: v.literal('P-256'),
  x: B64_43,
  y: B64_43,
});
export type RoomKeyDto = v.InferOutput<typeof RoomKeyDto>;

export const LinkEndpointDto = v.variant('kind', [
  v.strictObject({
    kind: v.literal('relay'),
    url: HttpsUrl,
    key: v.pipe(v.string(), v.regex(B64), v.minLength(1), v.maxLength(256)),
    psk: v.pipe(v.string(), v.regex(B64), v.minLength(1), v.maxLength(256)),
  }),
  v.strictObject({
    kind: v.literal('tailnet'),
    url: HttpsUrl,
  }),
]);
export type LinkEndpointDto = v.InferOutput<typeof LinkEndpointDto>;

export const LinkInviteCreateDto = v.strictObject({
  ttlMin: v.optional(v.pipe(v.number(), v.integer(), v.minValue(10), v.maxValue(1440)), 60),
});
export type LinkInviteCreateDto = v.InferOutput<typeof LinkInviteCreateDto>;

export interface LinkInviteResultDto {
  code: string;
  expiresAt: number;
}

export const LinkJoinDto = v.strictObject({
  code: v.pipe(v.string(), v.minLength(1), v.maxLength(2048)),
});
export type LinkJoinDto = v.InferOutput<typeof LinkJoinDto>;

export const LinkRequestDto = v.strictObject({
  secret: B64_43,
  roomKey: RoomKeyDto,
  name: RoomName,
  endpoint: LinkEndpointDto,
  ts: v.pipe(v.number(), v.integer(), v.minValue(0)),
  sig: v.pipe(v.string(), v.regex(B64), v.minLength(1), v.maxLength(256)),
});
export type LinkRequestDto = v.InferOutput<typeof LinkRequestDto>;

export type LinkRequestStatus = 'pending' | 'active' | 'rejected' | 'expired';

export interface LinkRequestResultDto {
  requestId: string;
  roomKey: RoomKeyDto;
  sig: string;
  status: LinkRequestStatus;
}

export const LinkQuotaDto = v.strictObject({
  ...MemberQuotaDto.entries,
  maxQueued: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(10)), 2),
});
export type LinkQuotaDto = v.InferOutput<typeof LinkQuotaDto>;

export type LinkStatus = 'pending-in' | 'pending-out' | 'active' | 'broken';

export interface LinkDto {
  id: string;
  name: string;
  fingerprint: string;
  safetyNumber: string;
  status: LinkStatus;
  createdAt: number;
  quota: LinkQuotaDto;
  runs: number;
  gpuMin: number;
  published: string[];
  membersMayUse: boolean;
  reachable: boolean;
}

export const LinkSettingsDto = v.strictObject({
  membersMayUse: v.optional(v.boolean()),
});
export type LinkSettingsDto = v.InferOutput<typeof LinkSettingsDto>;

export interface LinkWorkflowDto {
  id: string;
  name: string;
  exposed: MemberWorkflowDto['exposed'];
  output: 'image' | 'audio';
  waiting: number;
}

export const LinkRunDto = v.strictObject({
  requestId: v.pipe(v.string(), v.uuid()),
  workflowId: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  values: v.record(v.string(), v.union([v.string(), v.number(), v.boolean()])),
  recipient: SealKeyDto,
});
export type LinkRunDto = v.InferOutput<typeof LinkRunDto>;

/** 방장이 자기 host에 내는 위임 실행(받는 키·requestId는 host가 채움). 응답은 `link`가 붙은 내 작업. */
export const LinkOwnerRunDto = v.strictObject({
  workflowId: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  values: v.optional(v.record(v.string(), v.union([v.string(), v.number(), v.boolean()])), {}),
});
export type LinkOwnerRunDto = v.InferOutput<typeof LinkOwnerRunDto>;

export type LinkJobStatus = 'queued' | 'running' | 'done' | 'failed' | 'canceled';

export interface LinkJobDto {
  jobId: string;
  status: LinkJobStatus;
  position?: number;
  error?: string;
  gpuMin?: number;
  resultExpiresAt?: number;
}

export interface LinkResultDto {
  jobId: string;
  to: string;
  parts: number;
  bytes: number;
  kind: 'image' | 'audio';
}

export const MemberWorkerOfferDto = v.strictObject({
  code: v.pipe(v.string(), v.startsWith('bw1.'), v.maxLength(2048)),
  acknowledged: v.literal(true),
});
export type MemberWorkerOfferDto = v.InferOutput<typeof MemberWorkerOfferDto>;

export interface MemberWorkerDto {
  id: string;
  status: 'pending' | 'active';
  endsAt?: number;
  provider: string;
}

/** HOST-007: 연결된 방이 보여 주는 실행 엔진 자원. 주소·엔진 id·토큰·일꾼 없음. */
export interface LinkResourceDto {
  gpu?: string;
  vram?: { used: number; total: number };
  state: 'up' | 'starting' | 'down';
  queue: number;
}
