import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { isIos, isShareable, roleOf } from './browser';
import { createGuide } from './guide';
import { guideLook, LOOK, statusOf, worthGuiding } from './status';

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
    ['처음', '', true],
    ['쉬는 중', '2000', false],
    ['기간 끝', '1000', true],
    ['자동 끔', 'never', false],
    ['읽을 수 없는 값', 'x', true],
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
    ['ready', true],
    ['manual', true],
    ['insecure', true],
    ['installed', false],
    ['update', false],
  ] as const)('ui_002_install_guide_worth: %s', (status, want) => {
    expect(worthGuiding(status)).toBe(want);
  });

  it.each([
    ['ready', 'remote', 'install'], // 노트북·휴대폰 모두: 다른 기기에서 설치할 수 있으면 바로 설치
    ['insecure', 'remote', 'steps'],
    ['ready', 'server', 'steps'], // 서버 PC는 다른 기기 연결을 권한다
  ] as const)('ui_002_install_guide_act: %s · %s', (status, role, want) => {
    expect(guideLook({ status, role }).act).toBe(want);
  });

  it.each([
    ['localhost', 'server'],
    ['127.0.0.1', 'server'],
    ['pc.example.ts.net', 'remote'],
    ['192.168.0.10', 'remote'],
  ] as const)('ui_002_install_role: %s → %s', (hostname, want) => {
    expect(roleOf({ hostname })).toBe(want);
  });

  it.each([
    ['https:', 'pc.example.ts.net', true],
    ['http:', 'pc.example.ts.net', false],
    ['https:', 'localhost', false],
    ['https:', '127.0.0.1', false],
  ])('ui_002_install_shareable: %s//%s', (protocol, hostname, want) => {
    expect(isShareable({ protocol, hostname })).toBe(want);
  });

  it('ui_002_install_ipad: Mac으로 알리는 iPad를 가려낸다', () => {
    const userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
    expect(isIos({ userAgent, maxTouchPoints: 5 })).toBe(true);
    expect(isIos({ userAgent, maxTouchPoints: 0 })).toBe(false);
  });

  it.each([
    ['ready', 'ready', 'install'],
    ['update', 'ready', 'update'],
    ['installed', 'done', undefined],
    ['ios', 'todo', 'steps'],
    ['manual', 'todo', 'steps'],
    ['insecure', 'todo', 'steps'],
  ] as const)('ui_002_look_table: %s → %s · %s (상태 표 하나가 색과 할 일을 정한다)', (status, tone, act) => {
    expect(LOOK[status].tone).toBe(tone);
    expect(LOOK[status].act).toBe(act);
  });
});
