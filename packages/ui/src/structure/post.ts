// SHARE-013: 게시물 화면 조각이 함께 쓰는 보기 모델. ui는 contracts를 모르므로 web이 DTO를 이 모양으로 옮긴다.

export type AttachKind = 'image' | 'video' | 'audio' | 'file';

/** 보는 쪽·쓰는 쪽 첨부 한 개. src가 없거나 failed면 「재생할 수 없어요」 자리표시. */
export interface AttachItem {
  key: string;
  kind: AttachKind;
  src?: string | undefined;
  poster?: string | undefined;
  name?: string | undefined;
  size?: number | undefined;
  failed?: boolean | undefined;
}

export interface ChannelItem {
  id: string;
  name: string;
  about?: string | undefined;
  editable?: boolean | undefined;
}

/** 넘기는 칸(이미지·영상)과 아래 줄(오디오·파일)로 가른다. 순서는 올린 순서 그대로. */
export const splitAttachments = (list: readonly AttachItem[]) => ({
  slides: list.filter((a) => a.kind === 'image' || a.kind === 'video'),
  rows: list.filter((a) => a.kind === 'audio' || a.kind === 'file'),
});

const UNITS = ['B', 'KB', 'MB', 'GB'] as const;
export function bytesLabel(n: number): string {
  let v = n;
  let i = 0;
  while (v >= 1024 && i < UNITS.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${i === 0 ? v : v.toFixed(v < 10 ? 1 : 0)} ${UNITS[i]}`;
}

/** i번째를 d칸 옮긴 새 배열. 범위를 넘으면 그대로. */
export function moved<T>(list: readonly T[], i: number, d: number): T[] {
  const j = i + d;
  if (j < 0 || j >= list.length || i < 0 || i >= list.length) return [...list];
  const next = [...list];
  const [x] = next.splice(i, 1) as [T];
  next.splice(j, 0, x);
  return next;
}

/** 채널 만들기 칸 상태(SHARE-013 8). remaining null = 방장(제한 없음). */
export type ChannelQuota = { kind: 'unlimited' } | { kind: 'open'; left: number } | { kind: 'full' };
export const channelQuota = (remaining: number | null): ChannelQuota =>
  remaining === null ? { kind: 'unlimited' } : remaining > 0 ? { kind: 'open', left: remaining } : { kind: 'full' };
