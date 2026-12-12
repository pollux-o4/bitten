// SHARE-001 4: 참여 이름 규칙. web(입력 중 단추 막기)과 host(400 판정)가 같은 함수를 쓴다.

export const MEMBER_NAME_MAX = 20;
export type MemberName = { ok: string } | { rejected: 'empty' | 'long' };

/** 참여자 표시 이름(신원 아님). 글자 수는 사람이 보는 글자(코드 포인트) 기준. */
export function memberName(raw: string): MemberName {
  const name = raw.trim();
  if (!name) return { rejected: 'empty' };
  return [...name].length > MEMBER_NAME_MAX ? { rejected: 'long' } : { ok: name };
}
