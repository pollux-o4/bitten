import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { type OfflineAction, offlineAction, useHostRecovery } from './lib/desktop';

// DESK-001 사례의 정본은 features/DESK-001.feature.
const feature = await loadFeature('apps/web/features/DESK-001.feature');

const ENV: Record<string, object> = { '설치형 앱': { __TAURI_INTERNALS__: { invoke: () => {} } }, 브라우저: {} };
const ACTION: Record<string, OfflineAction> = { '다시 시작': 'restart', '앱 열기 안내': 'openApp' };

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('실행 환경에 따라 끊김 줄의 동작이 다르다', ({ Given, When, Then }, vars) => {
    let win: object = {};
    let action: OfflineAction | undefined;
    Given('화면이 "<환경>"에서 열렸다', () => {
      win = ENV[vars.환경] ?? {};
    });
    When('host 연결이 끊기면', () => {
      action = offlineAction(win);
    });
    Then('끊김 줄의 동작은 "<동작>"이다', () => {
      expect(action).toBe(ACTION[vars.동작]);
    });
  });

  Scenario('다시 시작은 host를 다시 띄운 뒤 다시 연결한다', ({ Given, When, Then }) => {
    const calls: string[] = [];
    let win: object = {};
    Given('화면이 "설치형 앱"에서 열렸다', () => {
      win = { __TAURI_INTERNALS__: { invoke: async (cmd: string) => void calls.push(cmd) } };
    });
    When('끊김 줄에서 다시 시작을 누르면', async () => {
      await useHostRecovery(async () => void calls.push('reconnect'), win).recover(true);
    });
    Then('앱에 host 다시 시작을 요청하고 그 뒤에 다시 연결한다', () => {
      expect(calls).toEqual(['host_restart', 'reconnect']);
    });
  });
});
