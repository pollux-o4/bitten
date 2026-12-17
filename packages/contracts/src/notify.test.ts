import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { isPushEndpoint, NOTIFY_DEFAULT_KINDS, NOTIFY_RULES, NotifyPayload } from './notify.ts';

describe('NOTI-001 알림 사건 계약', () => {
  it('noti_001_rules: 사건마다 묶음·주소가 정해지고 게시물만 처음에 꺼져 있다', () => {
    expect(NOTIFY_DEFAULT_KINDS).not.toContain('post');
    expect(NOTIFY_RULES['job.done'].group('j1')).toBe(NOTIFY_RULES['job.failed'].group('j1'));
    expect(NOTIFY_RULES.message.hash('a/b')).toBe('gallery/dm/a%2Fb');
  });

  it('noti_001_payload_ids_only: 푸시 내용은 종류와 id뿐, 다른 칸은 거절', () => {
    expect(v.safeParse(NotifyPayload, { v: 1, kind: 'like', ref: 'p', at: 1 }).success).toBe(true);
    expect(v.safeParse(NotifyPayload, { v: 1, kind: 'like', ref: 'p', at: 1, prompt: 'x' }).success).toBe(false);
  });

  it('noti_001_endpoint_allowlist: 브라우저 회사 푸시 서버의 https 주소만', () => {
    expect(['https://fcm.googleapis.com/x', 'https://web.push.apple.com/x'].map(isPushEndpoint)).toEqual([true, true]);
    expect(
      ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://evilpush.apple.com/x'].map(
        isPushEndpoint,
      ),
    ).toEqual([false, false, false]);
  });
});
