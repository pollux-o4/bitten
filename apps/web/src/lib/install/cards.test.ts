import { describe, expect, it } from 'vitest';
import { deviceCards, settled } from './cards';

const brief = (cs: ReturnType<typeof deviceCards>) =>
  cs.map((c) => `${c.device}${c.here ? '*' : ''}:${c.tone}:${c.act ?? '-'}`);

describe('UI-002 기기별 설치 칸', () => {
  it('ui_002_cards_desktop: PC 칸은 이 기기 상태, 휴대폰 칸은 단계 진행', () => {
    expect(brief(deviceCards('desktop', 'ready', { done: 1, total: 4 }))).toEqual([
      'desktop*:ready:install',
      'phone:todo:steps',
    ]);
    expect(brief(deviceCards('desktop', 'installed', { done: 4, total: 4 }))).toEqual([
      'desktop*:done:-',
      'phone:done:-',
    ]);
  });

  it('ui_002_cards_desktop_no_phone_guide: PC 칸은 휴대폰용 단계 안내를 열지 않는다', () => {
    expect(brief(deviceCards('desktop', 'manual', { done: 0, total: 4 }))[0]).toBe('desktop*:todo:-');
  });

  it('ui_002_cards_phone: 휴대폰에서는 PC 칸이 안내만', () => {
    expect(brief(deviceCards('phone', 'insecure', { done: 0, total: 3 }))).toEqual([
      'desktop:todo:-',
      'phone*:todo:steps',
    ]);
  });

  it.each([
    ['desktop', 'installed', 4, true],
    ['desktop', 'installed', 2, false],
    ['desktop', 'ready', 4, false],
    ['phone', 'installed', 3, true],
    ['phone', 'update', 3, false],
  ] as const)('ui_002_cards_settled: %s %s %d단계 → %s', (here, status, done, want) => {
    expect(settled(deviceCards(here, status, { done, total: here === 'desktop' ? 4 : 3 }))).toBe(want);
  });
});
