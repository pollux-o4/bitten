// ASSIST-001 · Grub 표정 판정(정본). 화면 상태 → 표정만 정하고 그리기는 BGrub이 맡는다.
import type { GrubMood } from './sprite';

/** 설정 연결 단계(BLinkState). */
export type LinkPhase = 'idle' | 'checking' | 'ok' | 'live' | 'error';

export interface ChatMoodInput {
  readonly streaming: boolean;
  /** 마지막 사용자 말(사진이 있으면 읽는 표정). */
  readonly asked?: { readonly images?: readonly string[] | undefined } | undefined;
  /** 마지막 답. */
  readonly answer?: { readonly content?: string | undefined; readonly error?: string | undefined } | undefined;
}

/** 실패 > 받는 중 > 사진 읽기 > 생각 > 쉼. */
export function chatMood({ streaming, asked, answer }: ChatMoodInput): GrubMood {
  if (answer?.error) return 'oops';
  if (!streaming) return 'idle';
  if (answer?.content) return 'chew';
  return asked?.images?.length ? 'read' : 'think';
}

const LINK: Record<LinkPhase, GrubMood> = {
  idle: 'sleep',
  checking: 'connect',
  ok: 'yay',
  live: 'idle',
  error: 'oops',
};
export const linkMood = (phase: LinkPhase): GrubMood => LINK[phase];
