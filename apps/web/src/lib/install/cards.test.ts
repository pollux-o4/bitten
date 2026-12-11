import { describe, expect, it } from 'vitest';
import { deviceCards, settled } from './cards';

type At = {
  role: 'server' | 'remote';
  device: 'phone' | 'desktop';
  status: Parameters<typeof deviceCards>[1];
  progress: { done: number; total: number };
};
const cards = (at: At) => deviceCards({ role: at.role, device: at.device }, at.status, at.progress);
const brief = (at: At) => cards(at).map((c) => `${c.role}${c.here ? '*' : ''}:${c.tone}:${c.act ?? '-'}`);
const server = (status: At['status'], done: number): At => ({
  role: 'server',
  device: 'desktop',
  status,
  progress: { done, total: 4 },
});
const remote = (status: At['status'], device: At['device'] = 'phone'): At => ({
  role: 'remote',
  device,
  status,
  progress: { done: 3, total: 3 },
});

describe('UI-002 설치 칸(서버 PC · 다른 기기)', () => {
  it('ui_002_cards_server: 서버 PC 칸은 이 기기 상태, 다른 기기 칸은 단계 진행', () => {
    expect(brief(server('ready', 1))).toEqual(['server*:ready:install', 'remote:todo:steps']);
    expect(brief(server('installed', 4))).toEqual(['server*:done:-', 'remote:done:-']);
  });

  it('ui_002_cards_server_no_guide_for_self: 서버 PC 칸은 다른 기기용 단계 안내를 열지 않는다', () => {
    expect(brief(server('manual', 0))[0]).toBe('server*:todo:-');
  });

  it('ui_002_cards_remote_laptop: 노트북도 다른 기기 — 서버 PC는 연결됨, 이 기기 칸에서 바로 설치', () => {
    expect(brief(remote('ready', 'desktop'))).toEqual(['server:done:-', 'remote*:ready:install']);
    expect(cards(remote('ready', 'desktop'))[1]?.icons).toEqual(['monitor']);
    expect(cards(remote('ready', 'phone'))[1]?.icons).toEqual(['phone']);
  });

  it.each([
    [server('installed', 4), true],
    [server('installed', 2), false],
    [server('ready', 4), false],
    [remote('installed'), true],
    [remote('update'), false],
  ])('ui_002_cards_settled: %# → %s', (at, want) => {
    expect(settled(cards(at))).toBe(want);
  });
});
