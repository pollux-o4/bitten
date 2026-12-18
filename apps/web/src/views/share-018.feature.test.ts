import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { API, apiPath, type JobDto, type LinkDto, type LinkInviteResultDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { afterAll, expect, vi } from 'vitest';
import { linkApi } from '../lib/link-api';
import {
  brokenLinkNotice,
  canSubmitMemberWorker,
  formatSafetyNumber,
  inviteMinutesLeft,
  peerFailNotice,
} from '../lib/link-view';
import { linkState, loadLinkedWorkflows, runLinkedWorkflow } from '../lib/store/links';
import { state } from '../lib/store/state';

const feature = await loadFeature('apps/web/features/SHARE-018.feature');

const BASE_LINK: Omit<LinkDto, 'id' | 'name' | 'status'> = {
  fingerprint: 'a'.repeat(43),
  safetyNumber: '123456789012345678901234567890',
  createdAt: 1_700_000_000_000,
  quota: { maxRuns: 20, per: 'day', maxQueued: 2 },
  runs: 1,
  gpuMin: 2,
  published: [],
  membersMayUse: false,
  reachable: true,
};

function jsonRes(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

afterAll(() => {
  vi.restoreAllMocks();
  linkState.links = [];
  linkState.workflows = [];
  state.jobs = [];
});

describeFeature(feature, ({ Scenario }) => {
  Scenario('연결 코드를 만들고 붙여 넣은 상대 요청을 안전 번호와 함께 승인한다', ({ Given, When, Then }) => {
    let invite: LinkInviteResultDto;
    let pending: LinkDto;
    let links: LinkDto[] = [];

    Given('연결 기능이 켜진 방장 설정', () => {
      links = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input);
          const method = init?.method ?? 'GET';
          if (url === API.shareLinkInvites && method === 'POST') {
            return jsonRes({ code: 'bl1.testcode', expiresAt: Date.now() + 60 * 60_000 }, 201);
          }
          if (url === apiPath(API.shareLinkApproval, { id: 'l-pending' }) && method === 'PUT') {
            const approved: LinkDto = { ...BASE_LINK, id: 'l-pending', name: '나래 방', status: 'active' };
            links = [approved];
            return jsonRes(approved);
          }
          return jsonRes(links);
        }),
      );
    });

    When('「다른 방과 연결」에서 연결 코드를 만들면', async () => {
      invite = await linkApi.createInvite();
    });

    Then('코드와 남은 시간이 보인다', () => {
      expect(invite.code).toBe('bl1.testcode');
      expect(inviteMinutesLeft(invite.expiresAt)).toBeGreaterThan(0);
    });

    When('대기 요청이 오면', () => {
      pending = { ...BASE_LINK, id: 'l-pending', name: '나래 방', status: 'pending-in' };
      links = [pending];
    });

    Then('상대 방 이름과 안전 번호 30자리가 5자리씩 보이고 「연결」을 누르면 연결 목록으로 옮겨진다', async () => {
      expect(pending.name).toBe('나래 방');
      expect(formatSafetyNumber(pending.safetyNumber)).toBe('12345 67890 12345 67890 12345 67890');
      const approved = await linkApi.approve(pending.id);
      expect(approved.status).toBe('active');
    });
  });

  Scenario('열쇠가 바뀐 연결은 빨간 줄로 다시 연결을 알린다', ({ Given, When, Then }) => {
    let broken: LinkDto;
    let notice: string | undefined;

    Given('상태가 broken인 연결', () => {
      broken = { ...BASE_LINK, id: 'l-broken', name: '나래 방', status: 'broken' };
    });

    When('연결 목록을 보면', () => {
      notice = brokenLinkNotice(broken);
    });

    Then('"상대 방 열쇠가 바뀜 · 다시 연결 필요"가 보인다', () => {
      expect(notice).toBe('상대 방 열쇠가 바뀜 · 다시 연결 필요');
    });
  });

  Scenario(
    '연결된 방 워크플로는 내 워크플로 옆에 방 이름 표지로 나오고 방 전환 없이 실행된다',
    ({ Given, When, Then }) => {
      Given('연결 "나래 방"이 공개한 워크플로 "풍경"', () => {
        vi.stubGlobal(
          'fetch',
          vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            const method = init?.method ?? 'GET';
            if (url.endsWith(API.shareLinks)) {
              return jsonRes([{ ...BASE_LINK, id: 'l-1', name: '나래 방', status: 'active' }]);
            }
            if (url.endsWith(apiPath(API.shareLinkWorkflows, { id: 'l-1' }))) {
              return jsonRes([{ id: 'wf-1', name: '풍경', exposed: [], output: 'image', waiting: 0 }]);
            }
            if (url.endsWith(apiPath(API.shareLinkRuns, { id: 'l-1' })) && method === 'POST') {
              const job: JobDto = {
                id: 'j-1',
                engine: 'a',
                progress: 0,
                status: 'queued',
                prompt: '풍경',
                model: '풍경',
                aspect: '1:1',
                width: 1024,
                height: 1024,
                createdAt: Date.now(),
                assetIds: [],
                link: { id: 'l-1', name: '나래 방' },
              };
              return jsonRes([job], 201);
            }
            return jsonRes([]);
          }),
        );
      });

      When('홈 실행 목록을 보면', async () => {
        await loadLinkedWorkflows();
      });

      Then('"풍경"이 "나래 방" 표지와 함께 내 워크플로 옆에 있다', () => {
        expect(linkState.workflows).toEqual([
          expect.objectContaining({ id: 'wf-1', name: '풍경', linkId: 'l-1', linkName: '나래 방' }),
        ]);
      });

      When('"풍경"을 실행하면', async () => {
        await runLinkedWorkflow('l-1', { workflowId: 'wf-1', values: {} });
      });

      Then('내 대기열에 "나래 방" 표지가 붙은 작업이 생기고 주소는 그대로다', () => {
        expect(state.jobs[0]?.link?.name).toBe('나래 방');
      });
    },
  );

  Scenario('상대 방에서 실패한 작업은 어느 방 문제인지 보인다', ({ Given, When, Then }) => {
    let failedJob: JobDto;
    let notice: string | undefined;

    Given('연결된 방에 맡긴 작업이 origin peer로 실패', () => {
      failedJob = {
        id: 'j-fail',
        engine: 'a',
        progress: 0,
        status: 'failed',
        prompt: '풍경',
        model: '풍경',
        aspect: '1:1',
        width: 1024,
        height: 1024,
        createdAt: Date.now(),
        assetIds: [],
        error: 'link.unreachable',
        link: { id: 'l-1', name: '나래 방', origin: 'peer' },
      };
    });

    When('홈 대기열을 보면', () => {
      notice = peerFailNotice(failedJob);
    });

    Then('실패 줄에 "나래 방에서 실패"가 보인다', () => {
      expect(notice).toBe('나래 방에서 실패');
    });
  });

  Scenario('참여자는 약관 동의 뒤에만 일꾼을 보탤 수 있다', ({ Given, When, Then }) => {
    let code = '';
    const agreed = false;

    Given('참여자 화면의 사람·GPU', () => {
      code = '';
    });

    When('일꾼 코드를 붙여 넣으면', () => {
      code = 'bw1.dummy';
    });

    Then('유료 연산 약관 문구가 보이고 동의 전에는 보태기 단추가 꺼져 있다', () => {
      expect(t('member.worker.terms')).toContain('유료 연산');
      expect(canSubmitMemberWorker(code, agreed)).toBe(false);
      expect(canSubmitMemberWorker(code, true)).toBe(true);
    });
  });
});
