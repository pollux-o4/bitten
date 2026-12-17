/**
 * SHARE-015 스토리 보기의 순서·시계·손짓 판정. 화면과 떨어진 순수 함수라 타이머 없이 검사한다.
 * 칸(lane)은 열 때 한 번 정한다: 글 수·안 본 글 있었는지·시작 글. 자리(StoryAt) null = 닫힘.
 * 다음: 그 사람 끝이면 뒤쪽 안 본 사람, 없으면 닫힘. 이전: 첫 글이면 앞사람 첫 글. 건너뛰기: 없으면 undefined(저항만).
 * 시계는 멈춘 동안 흐르지 않는다. 놓기: 아래는 높이 20%·빠르기로 닫힘, 좌우는 폭 25%·빠르기로 넘김.
 */

export interface StoryItem {
  key: string;
  kind: 'image' | 'video';
  src?: string | undefined;
  poster?: string | undefined;
  alt?: string | undefined;
  text?: string | undefined;
  when: string;
  liked?: boolean | undefined;
}
export interface StoryPerson {
  key: string;
  name: string;
  src?: string | undefined;
  items: StoryItem[];
  start: number;
  fresh: boolean;
}
export interface StoryLane {
  count: number;
  fresh: boolean;
  start: number;
}
export type StoryAt = { lane: number; item: number } | null;

export function storyStart(ats: readonly number[], seenAt: number): number {
  const i = ats.findIndex((at) => at > seenAt);
  return Math.max(i, 0);
}

const at = (lanes: readonly StoryLane[], lane: number): StoryAt => {
  const l = lanes[lane];
  return l ? { lane, item: l.start } : null;
};

export function storyNext(lanes: readonly StoryLane[], now: { lane: number; item: number }): StoryAt {
  const l = lanes[now.lane];
  if (l && now.item + 1 < l.count) return { lane: now.lane, item: now.item + 1 };
  const next = lanes.findIndex((x, i) => i > now.lane && x.fresh && x.count > 0);
  return next < 0 ? null : at(lanes, next);
}

export function storyPrev(_lanes: readonly StoryLane[], now: { lane: number; item: number }): StoryAt {
  if (now.item > 0) return { lane: now.lane, item: now.item - 1 };
  return now.lane > 0 ? { lane: now.lane - 1, item: 0 } : { ...now };
}

export function storyHop(lanes: readonly StoryLane[], now: { lane: number }, dir: -1 | 1): StoryAt | undefined {
  const target = now.lane + dir;
  return target < 0 || target >= lanes.length ? undefined : at(lanes, target);
}

export interface StoryClock {
  elapsed: number;
  duration: number;
}
export function storyTick(clock: StoryClock, dt: number, paused: boolean): { clock: StoryClock; done: boolean } {
  if (paused || clock.duration <= 0) return { clock, done: false };
  const elapsed = Math.min(clock.duration, clock.elapsed + Math.max(0, dt));
  return { clock: { ...clock, elapsed }, done: elapsed >= clock.duration };
}
export function storyFill(index: number, current: number, clock: StoryClock): number {
  if (index < current) return 1;
  if (index > current) return 0;
  return clock.duration > 0 ? clock.elapsed / clock.duration : 0;
}

const STORY_DISMISS = { ratio: 0.2, velocity: 0.5 } as const;
export function storyDismiss(dy: number, velocity: number, height: number): boolean {
  if (dy <= 0) return false;
  return dy >= height * STORY_DISMISS.ratio || velocity >= STORY_DISMISS.velocity;
}
export function storySwipe(dx: number, velocity: number, width: number): -1 | 0 | 1 {
  if (Math.abs(dx) < width * 0.25 && Math.abs(velocity) < STORY_DISMISS.velocity) return 0;
  return dx < 0 ? 1 : -1;
}
export const rubber = (d: number, k = 0.2) => d * k;
