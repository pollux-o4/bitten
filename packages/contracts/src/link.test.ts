import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import {
  LinkEndpointDto,
  LinkInviteCreateDto,
  LinkJoinDto,
  LinkQuotaDto,
  LinkRequestDto,
  LinkRunDto,
  LinkSettingsDto,
  MemberWorkerOfferDto,
  RoomKeyDto,
} from './link.ts';
import { API } from './paths.ts';
import { MemberRunDto } from './share.ts';

const B43 = 'A'.repeat(43);
const KEY = { kty: 'EC' as const, crv: 'P-256' as const, x: B43, y: B43 };

describe('share_018_contracts', () => {
  it('share_018_contracts_dtos: 주요 DTO 스키마가 유효 입력을 통과하고 경계 밖을 거부한다', () => {
    expect(v.parse(RoomKeyDto, KEY)).toEqual(KEY);
    expect(v.safeParse(RoomKeyDto, { ...KEY, x: 'short' }).success).toBe(false);

    expect(v.parse(LinkInviteCreateDto, {})).toEqual({ ttlMin: 60 });
    expect(v.safeParse(LinkInviteCreateDto, { ttlMin: 9 }).success).toBe(false);
    expect(v.safeParse(LinkInviteCreateDto, { ttlMin: 1441 }).success).toBe(false);

    expect(v.parse(LinkQuotaDto, { maxRuns: 20, per: 'day' })).toEqual({ maxRuns: 20, per: 'day', maxQueued: 2 });
    expect(v.safeParse(LinkQuotaDto, { maxQueued: 0 }).success).toBe(false);
    expect(v.safeParse(LinkQuotaDto, { maxQueued: 11 }).success).toBe(false);

    expect(v.safeParse(LinkEndpointDto, { kind: 'tailnet', url: 'https://a.ts.net' }).success).toBe(true);
    expect(v.safeParse(LinkEndpointDto, { kind: 'tailnet', url: 'http://a.ts.net' }).success).toBe(false);

    expect(v.safeParse(LinkJoinDto, { code: 'bl1.abc' }).success).toBe(true);
    expect(v.safeParse(LinkSettingsDto, { membersMayUse: true }).success).toBe(true);
    expect(v.safeParse(LinkSettingsDto, { extra: 1 }).success).toBe(false);

    expect(
      v.safeParse(LinkRequestDto, {
        secret: B43,
        roomKey: KEY,
        name: 'Room B',
        endpoint: { kind: 'tailnet', url: 'https://b.ts.net' },
        ts: 1_800_000_000_000,
        sig: 'sig123',
      }).success,
    ).toBe(true);

    expect(
      v.safeParse(LinkRunDto, {
        requestId: '550e8400-e29b-41d4-a716-446655440000',
        workflowId: 'wf-1',
        values: { prompt: 'hi', steps: 20, hd: true },
        recipient: KEY,
      }).success,
    ).toBe(true);

    expect(v.safeParse(MemberWorkerOfferDto, { code: 'bw1.abc', acknowledged: true }).success).toBe(true);
    expect(v.safeParse(MemberWorkerOfferDto, { code: 'bw1.abc', acknowledged: false }).success).toBe(false);
    expect(v.safeParse(MemberRunDto, { workflowId: 'wf-1', values: {}, link: 'lnk-1' }).success).toBe(true);
  });

  it('share_018_contracts_api_paths: 방 연결·참여자 일꾼 API 경로가 정의돼 있다', () => {
    expect(API.shareLinks).toBe('/api/share/links');
    expect(API.shareLinkInvites).toBe('/api/share/link-invites');
    expect(API.linkRequests).toBe('/api/link/requests');
    expect(API.linkJobResultPart).toBe('/api/link/jobs/:id/result/parts/:n');
    expect(API.memberWorkers).toBe('/api/member/workers');
    expect(API.shareWorkerApproval).toBe('/api/share/workers/:id/approval');
  });
});
