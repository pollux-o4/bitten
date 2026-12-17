import { describe, expect, it } from 'vitest';
import { circleRing, latestByAuthor, useCircleSeen } from './circle-seen';
import type { Photo } from './photo-source';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const photo = (author: string, createdAt: number): Photo => ({
  id: `${author}${createdAt}`,
  createdAt,
  alt: '',
  author,
});

describe('SHARE-009 서클 링', () => {
  it('share_009_ring_state 안 본 새 글만 그라데이션, 다 봤으면 옅은 테, 글 없거나 나면 링 없음', () => {
    expect(circleRing({ me: false, latestAt: 5, seenAt: 0 })).toBe('new');
    expect(circleRing({ me: false, latestAt: 5, seenAt: 5 })).toBe('seen');
    expect(circleRing({ me: false, latestAt: undefined, seenAt: 0 })).toBe('none');
    expect(circleRing({ me: true, latestAt: 9, seenAt: 0 })).toBe('none');
  });

  it('share_009_ring_latest 사람마다 가장 최근 올린 시각', () => {
    expect(latestByAuthor([photo('a', 1), photo('a', 3), photo('b', 2)])).toEqual(
      new Map([
        ['a', 3],
        ['b', 2],
      ]),
    );
  });

  it('share_009_ring_seen_persist 누르면 바로 봤음이 되고, 다시 열어도 남는다(쪽마다 따로)', () => {
    const store = memory();
    const first = useCircleSeen('guest', store);
    expect(first.seenAt('a')).toBe(0);
    first.markSeen('a', 7);
    expect(first.seenAt('a')).toBe(7);
    expect(useCircleSeen('guest', store).seenAt('a')).toBe(7);
    expect(useCircleSeen('owner', store).seenAt('a')).toBe(0);
  });
});
