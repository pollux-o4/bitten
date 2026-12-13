// ASSIST-001·003 · 설정 카드 화면 규칙(점진적 공개·연결 목록). 보일지 말지만 정하고 그리기·저장은 AssistSettings·AssistLinkForm이 맡는다.
import type { AssistSettingsDto } from '@bitten/contracts';
/** 선택 칸(키)은 저장된 키·입력·펼침 중 하나가 있을 때만 보인다. */
export const showKeyField = (s: { keyOpened: boolean; hasKey: boolean; keyDraft: string }) =>
  s.keyOpened || s.hasKey || s.keyDraft !== '';

/** 스위치는 켤 수 있거나 이미 켜져 있을 때만 보인다. */
export const showToggle = (s: { canToggle: boolean; on: boolean }) => s.canToggle || s.on;

/** ASSIST-003 · 연결 목록 화면 규칙: 행마다 쓰는 중 표시, 연결이 없으면 추가 폼을 연다. 이름은 host가 채운다(`assistLinkName`). */
export function assistLinkRows(s: AssistSettingsDto) {
  const rows = s.links.map((link) => ({ link, active: link.id === s.activeId }));
  return { rows, addOpen: rows.length === 0 };
}

/**
 * ASSIST-003 · 모델 고르기 규칙. 목록 전에는 저장된 모델을 그대로 보이고,
 * 목록을 받으면 저장된 모델을 유지하거나 첫 모델로 바꾼다. 고를 것이 둘 이상일 때만 선택 칸을 연다.
 */
export function modelChoice(current: string, found?: readonly string[]) {
  if (!found) return { model: current, options: current ? [current] : undefined };
  const model = found.includes(current) ? current : (found[0] ?? '');
  return { model, options: found.length > 1 ? [...found] : undefined };
}
