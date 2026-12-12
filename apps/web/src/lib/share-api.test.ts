import { afterEach, describe, expect, it, vi } from 'vitest';
import { hostName, inviteUrl, memberApi, memberEntry, ShareError, shareApi } from './share-api';

describe('SHARE-001 함께 쓰기 클라이언트', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('share_001_member_entry 초대 해시만 참여자 입구로 읽고 짧거나 이상한 코드는 무시한다', () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    expect(memberEntry('#join/abcdefghijklmnop')).toEqual({ code: 'abcdefghijklmnop' });
    expect(memberEntry('#join/short')).toBeUndefined();
    expect(memberEntry('#join/abcdefghijklmnop/../x')).toBeUndefined();
    expect(memberEntry('#settings')).toBeUndefined();
    vi.stubGlobal('localStorage', { getItem: () => '1' });
    expect(memberEntry('#home')).toEqual({});
  });

  it('share_001_invite_url 초대 링크는 받은 주소 + 해시, PC 이름은 주소 첫 조각', () => {
    expect(inviteUrl('CODE', 'https://pc.example.ts.net')).toBe('https://pc.example.ts.net/#join/CODE');
    expect(hostName('pc.example.ts.net')).toBe('pc');
  });

  it('share_001_error_status 오류 응답은 본문을 비우고 상태 코드를 그대로 돌려준다', async () => {
    const cancel = vi.fn(async () => undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 410, body: { cancel } })),
    );
    const err = await memberApi.join('c', 'n').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ShareError);
    expect((err as ShareError).status).toBe(410);
    expect(cancel).toHaveBeenCalled();
  });

  it('share_001_no_content 204는 본문 없이 끝나고 JSON은 그대로 넘긴다', async () => {
    const fetch = vi.fn(async (_: string, init: RequestInit) =>
      init.method === 'GET'
        ? { ok: true, status: 200, json: async () => ({ enabled: false, published: [], members: [] }) }
        : { ok: true, status: 204 },
    );
    vi.stubGlobal('fetch', fetch);
    await expect(shareApi.kick('m1')).resolves.toBeUndefined();
    await expect(shareApi.state()).resolves.toMatchObject({ enabled: false });
    expect(memberApi.fileUrl('a b')).toContain('a%20b');
  });
});
