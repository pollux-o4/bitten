import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { isIos, isShareable, roleOf } from './browser';
import { createGuide } from './guide';
import { guideLook, statusOf } from './status';

const base = { update: false, installed: false, secure: true, prompt: false, ios: false };

const guideWith = (stored: string) => {
  const rest = ref(stored);
  const dismissed = ref(0);
  const g = createGuide({ auto: ref(true), rest, onDismiss: () => dismissed.value++, now: () => 1000 });
  return { g, rest, dismissed };
};

describe('UI-002 앱 설치 상태', () => {
  it.each([
    ['update', { update: true, installed: true }],
    ['installed', { installed: true, prompt: true }],
    ['insecure', { secure: false, ios: true }],
    ['ready', { prompt: true }],
    ['ios', { ios: true }],
    ['manual', {}],
  ])('ui_002_install_%s: 지금 할 수 있는 일 하나를 고른다', (want, signals) => {
    expect(statusOf({ ...base, ...signals })).toBe(want);
  });

  it.each([
    ['쉬는 중', '2000', false],
    ['기간 끝', '1000', true],
    ['자동 끔', 'never', false],
  ])('ui_002_install_guide_due: %s', (_, stored, want) => {
    expect(guideWith(stored).g.shown.value).toBe(want);
  });

  it.each([
    [undefined, '', 1],
    ['week', String(1000 + 7 * 86_400_000), 0],
    ['never', 'never', 1],
  ] as const)('ui_002_install_guide_dismiss: %s', (choice, stored, toasts) => {
    const { g, rest, dismissed } = guideWith('');
    g.dismiss(choice);
    expect([g.shown.value, rest.value, dismissed.value]).toEqual([false, stored, toasts]);
  });

  it.each([
    ['ready', 'remote', 'install'], // 노트북·휴대폰 모두: 다른 기기에서 설치할 수 있으면 바로 설치
    ['insecure', 'remote', 'steps'],
    ['ready', 'server', 'steps'], // 서버 PC는 다른 기기 연결을 권한다
  ] as const)('ui_002_install_guide_act: %s · %s', (status, role, want) => {
    expect(guideLook({ status, role }).act).toBe(want);
  });

  it.each([
    ['127.0.0.1', 'server'],
    ['pc.example.ts.net', 'remote'],
  ] as const)('ui_002_install_role: %s → %s', (hostname, want) => {
    expect(roleOf({ hostname })).toBe(want);
  });

  it.each([
    ['https:', 'pc.example.ts.net', true],
    ['http:', 'pc.example.ts.net', false],
    ['https:', 'localhost', false],
  ])('ui_002_install_shareable: %s//%s', (protocol, hostname, want) => {
    expect(isShareable({ protocol, hostname })).toBe(want);
  });

  it('ui_002_install_ipad: Mac으로 알리는 iPad를 가려낸다', () => {
    const userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
    expect(isIos({ userAgent, maxTouchPoints: 5 })).toBe(true);
    expect(isIos({ userAgent, maxTouchPoints: 0 })).toBe(false);
  });
});
