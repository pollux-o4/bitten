// ASSIST-001 · Grub 표정 판정(정본). 화면 상태 → 표정만 정하고 그리기는 BGrub이 맡는다.
import type { GrubMood } from './sprite';

/** 설정 연결 단계(BLinkState). */
export type LinkPhase = 'idle' | 'checking' | 'ok' | 'live' | 'error';

/** 대화 한 턴에서 표정에 쓰는 부분만. */
export interface ChatMoodTurn {
  readonly role: 'user' | 'assistant';
  readonly content?: string | undefined;
  readonly error?: string | undefined;
  readonly images?: readonly string[] | undefined;
}

/** 실패 > 받는 중 > 사진 읽기 > 생각 > 쉼. 마지막 답과 마지막 사용자 말만 본다. */
export function chatMood(turns: readonly ChatMoodTurn[], streaming: boolean): GrubMood {
  const last = turns.at(-1);
  const answer = last?.role === 'assistant' ? last : undefined;
  if (answer?.error) return 'oops';
  if (!streaming) return 'idle';
  if (answer?.content) return 'chew';
  return turns.findLast((t) => t.role === 'user')?.images?.length ? 'read' : 'think';
}

const LINK: Record<LinkPhase, GrubMood> = {
  idle: 'sleep',
  checking: 'connect',
  ok: 'yay',
  live: 'idle',
  error: 'oops',
};
export const linkMood = (phase: LinkPhase): GrubMood => LINK[phase];
