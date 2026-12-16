export type Checked<R extends string> = { ok: string } | { rejected: R };

export interface FieldState<R extends string> {
  value?: string;
  /** 보일 거절 이유. 빈칸은 아직 입력 중이라 이유로 보지 않는다. */
  reason?: R;
}

export function checkField<R extends string>(raw: string, rule: (raw: string) => Checked<R>): FieldState<R> {
  const got = rule(raw);
  if ('ok' in got) return { value: got.ok };
  return raw.trim() === '' ? {} : { reason: got.rejected };
}

export interface EditState {
  invalid: boolean;
  next?: string;
}
export function editField<R extends string>(
  draft: string,
  saved: string | undefined,
  rule: (raw: string) => Checked<R>,
): EditState {
  const { value, reason } = checkField(draft, rule);
  return { invalid: reason !== undefined, ...(value && value !== saved ? { next: value } : {}) };
}
