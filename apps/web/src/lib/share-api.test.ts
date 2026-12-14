import { afterEach, expect, it, vi } from 'vitest';
import { ApiError } from './http';
import { memberApi } from './share-api';

afterEach(() => vi.unstubAllGlobals());

// 전송 한 길(api.ts request): 오류 본문의 계약 코드가 ApiError로 화면 갈래(member-session)까지 간다.
it('share_001_error_code 실패 응답은 본문을 읽어 상태·코드를 실은 ApiError가 된다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () => new Response(JSON.stringify({ code: 'share.inviteUsed', message: 'invite used' }), { status: 409 }),
    ),
  );
  const err = await memberApi.join('c', 'n').catch((e: unknown) => e);
  expect(err).toBeInstanceOf(ApiError);
  expect(err).toMatchObject({ status: 409, code: 'share.inviteUsed' });
});
