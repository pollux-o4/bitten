import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { type OfflineAction, offlineAction } from './lib/desktop';

// DESK-001 사례의 정본은 features/DESK-001.feature.
const feature = await loadFeature('apps/web/features/DESK-001.feature');

const ENV: Record<string, object> = { '설치형 앱': { __TAURI_INTERNALS__: { invoke: () => {} } }, 브라우저: {} };
const ACTION: Record<string, OfflineAction> = { '다시 시작': 'restart', '앱 열기 안내': 'openApp' };

describeFeature(feature, ({ ScenarioOutline }) => {
  ScenarioOutline('실행 환경에 따라 끊김 줄의 동작이 다르다', ({ Given, When, Then }, vars) => {
    let win: object = {};
    let action: OfflineAction | undefined;
    Given('화면이 "<환경>"에서 열렸다', () => {
      win = ENV[vars['환경']] ?? {};
    });
    When('host 연결이 끊기면', () => {
      action = offlineAction(win);
    });
    Then('끊김 줄의 동작은 "<동작>"이다', () => {
      expect(action).toBe(ACTION[vars['동작']]);
    });
  });
});
