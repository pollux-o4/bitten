// ASSIST-001 · 설정 카드 화면 규칙(점진적 공개). 보일지 말지만 정하고 그리기·저장은 AssistSettings가 맡는다.
export interface AssistFormState {
  readonly keyOpened: boolean;
  readonly hasKey: boolean;
  readonly keyDraft: string;
  readonly canToggle: boolean;
  readonly on: boolean;
}

/** 선택 칸(키)은 값이 있거나 펼쳤을 때만, 스위치는 켤 수 있거나 이미 켜져 있을 때만 보인다. */
export function assistFormView(s: AssistFormState) {
  return {
    keyField: s.keyOpened || s.hasKey || s.keyDraft !== '',
    toggle: s.canToggle || s.on,
  };
}
