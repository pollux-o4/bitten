import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { isIos } from './browser';
import { createGuide } from './guide';
import { statusOf } from './status';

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
    expect(guideWith(stored).g.opened.value === 'auto').toBe(want);
  });

  it.each([
    [undefined, '', 1],
    ['week', String(1000 + 7 * 86_400_000), 0],
    ['never', 'never', 1],
  ] as const)('ui_002_install_guide_dismiss: %s', (choice, stored, toasts) => {
    const { g, rest, dismissed } = guideWith('');
    g.dismiss(choice);
    expect([g.opened.value, rest.value, dismissed.value]).toEqual([undefined, stored, toasts]);
  });

  it('ui_002_install_guide_asked: 설정에서 연 안내는 닫아도 쉬는 기간을 바꾸지 않는다', () => {
    const { g, rest, dismissed } = guideWith('never');
    g.open();
    expect(g.opened.value).toBe('asked');
    g.dismiss();
    expect([g.opened.value, rest.value, dismissed.value]).toEqual([undefined, 'never', 0]);
  });

  it('ui_002_install_ipad: Mac으로 알리는 iPad를 가려낸다', () => {
    const userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
    expect(isIos({ userAgent, maxTouchPoints: 5 })).toBe(true);
    expect(isIos({ userAgent, maxTouchPoints: 0 })).toBe(false);
  });
});
