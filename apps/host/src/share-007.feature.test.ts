import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { canLeave, type LeaveChoice, type LeaveCleanup, leaveCleanup, roomTransition } from '@bitten/domain';
import { expect } from 'vitest';

// SHARE-007 사례의 정본은 features/SHARE-007.feature. 앱 흐름 연결은 share_007_leave_wiring.
const feature = await loadFeature('apps/host/features/SHARE-007.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('기본으로 나가면 모두 지운다', ({ Given, When, Then }) => {
    let choice: LeaveChoice;
    let got: LeaveCleanup;
    Given('아무것도 남기지 않기로 고른 참여자', () => {
      choice = { keepOutcomes: false, keepShared: false };
    });
    When('나가면', () => {
      got = leaveCleanup(choice);
    });
    Then('세션·대기 작업·봉인본·계정을 지우고 공용 사본을 내린다', () =>
      expect(got).toEqual({ sessions: true, queued: true, outcomes: true, account: true, shared: 'remove' }),
    );
  });

  Scenario('남겨 두기와 공용에 남기기를 고르면', ({ Given, When, Then }) => {
    let choice: LeaveChoice;
    let got: LeaveCleanup;
    Given('그림 남겨 두기와 공용에 남기기를 고른 참여자', () => {
      choice = { keepOutcomes: true, keepShared: true };
    });
    When('나가면', () => {
      got = leaveCleanup(choice);
    });
    Then('세션·대기 작업만 끊고 봉인본·계정은 두며 공용 사본은 익명으로 남는다', () =>
      expect(got).toEqual({ sessions: true, queued: true, outcomes: false, account: false, shared: 'anonymize' }),
    );
  });

  Scenario('방장은 나갈 수 없다', ({ Given, Then }) => {
    Given('방장', () => {});
    Then('나가기가 막힌다', () => expect(canLeave({ host: true })).toBe(false));
  });

  Scenario('나간 참여자는 다시 바뀌지 않는다', ({ Given, Then }) => {
    Given('나간 참여자', () => {});
    Then('멈춤·내보내기·나가기가 모두 막힌다', () => {
      for (const [event, host] of [
        ['pause', true],
        ['kick', true],
        ['leave', false],
      ] as const)
        expect(roomTransition('gone', event, { host })).toEqual({ rejected: 'state' });
    });
  });
});
