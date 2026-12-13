// 입력 칸 한 개의 화면 상태(계정·이름표 공통). 규칙 판정은 contracts 함수(host와 같은 것), 여기는 화면 갈래만 정한다.

/** contracts 규칙 함수의 결과 모양(memberName·accountPassword·roomTag). */
export type Checked<R extends string> = { ok: string } | { rejected: R };

export interface FieldState<R extends string> {
  /** 보낼 값. 규칙 안일 때만 있다. */
  value?: string;
  /** 보일 거절 이유. 빈칸은 아직 입력 중이라 이유로 보지 않는다. */
  reason?: R;
}

export function checkField<R extends string>(raw: string, rule: (raw: string) => Checked<R>): FieldState<R> {
  const got = rule(raw);
  if ('ok' in got) return { value: got.ok };
  return raw.trim() === '' ? {} : { reason: got.rejected };
}
