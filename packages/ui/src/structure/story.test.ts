import { describe, expect, it } from 'vitest';
import { storyDismiss, storyFill, storyHop, storyNext, storyPrev, storyStart, storySwipe, storyTick } from './story';

const lanes = [
  { count: 2, fresh: true, start: 0 },
  { count: 1, fresh: false, start: 0 },
  { count: 3, fresh: true, start: 1 },
];

describe('SHARE-015 story', () => {
  it('share_015_start_index 마지막 본 시각 뒤 첫 글, 다 봤으면 0', () => {
    expect(storyStart([1, 2, 3], 0)).toBe(0);
    expect(storyStart([1, 2, 3], 2)).toBe(2);
    expect(storyStart([1, 2, 3], 3)).toBe(0);
    expect(storyStart([], 0)).toBe(0);
  });
  it('share_015_next 사람 안에서 넘기고, 끝나면 뒤쪽 안 본 사람의 시작 글, 없으면 닫힘', () => {
    expect(storyNext(lanes, { lane: 0, item: 0 })).toEqual({ lane: 0, item: 1 });
    expect(storyNext(lanes, { lane: 0, item: 1 })).toEqual({ lane: 2, item: 1 });
    expect(storyNext(lanes, { lane: 2, item: 2 })).toBeNull();
  });
  it('share_015_prev 첫 글이면 앞사람 첫 글, 맨 앞이면 제자리', () => {
    expect(storyPrev(lanes, { lane: 2, item: 1 })).toEqual({ lane: 2, item: 0 });
    expect(storyPrev(lanes, { lane: 2, item: 0 })).toEqual({ lane: 1, item: 0 });
    expect(storyPrev(lanes, { lane: 0, item: 0 })).toEqual({ lane: 0, item: 0 });
  });
  it('share_015_hop 옆 사람은 본 사람도 포함, 끝 너머는 없음', () => {
    expect(storyHop(lanes, { lane: 0 }, 1)).toEqual({ lane: 1, item: 0 });
    expect(storyHop(lanes, { lane: 0 }, -1)).toBeUndefined();
    expect(storyHop(lanes, { lane: 2 }, 1)).toBeUndefined();
  });
  it('share_015_tick 멈춘 동안 흐르지 않고 길이에서 끝난다', () => {
    let c = { elapsed: 0, duration: 5000 };
    c = storyTick(c, 2500, false).clock;
    expect(storyTick(c, 99_999, true)).toEqual({ clock: c, done: false });
    expect(storyFill(1, 1, c)).toBe(0.5);
    expect(storyFill(0, 1, c)).toBe(1);
    expect(storyFill(2, 1, c)).toBe(0);
    expect(storyTick(c, 3000, false)).toEqual({ clock: { elapsed: 5000, duration: 5000 }, done: true });
    expect(storyTick({ elapsed: 0, duration: 0 }, 10, false).done).toBe(false);
  });
  it('share_015_release 아래 쓸기는 거리나 빠르기로 닫고, 좌우는 25%나 빠르기로 넘긴다', () => {
    expect(storyDismiss(50, 0.1, 800)).toBe(false);
    expect(storyDismiss(170, 0.1, 800)).toBe(true);
    expect(storyDismiss(40, 0.9, 800)).toBe(true);
    expect(storyDismiss(-300, 2, 800)).toBe(false);
    expect(storySwipe(-30, 0.1, 400)).toBe(0);
    expect(storySwipe(-120, 0.1, 400)).toBe(1);
    expect(storySwipe(40, 0.8, 400)).toBe(-1);
  });
});
