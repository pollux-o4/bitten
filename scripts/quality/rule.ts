// 검사 규칙의 계약(Strategy)과 실행 틀(Template Method).
// 규칙은 측정만 한다. 상한 비교·낮추기·오래된 상한 탐지는 여기 한 곳에서 한다.

/** 래칫 측정값: 이름 → 개수. 개수마다 상한이 ratchet.json에 있다. */
export type Counts = Record<string, number>;
export type Result = { errors?: string[]; counts?: Counts; notes?: string[] };
export type Rule = {
  /** 명령 이름 = ratchet.json 키 */
  name: string;
  /** 규칙의 근거 명세 ID */
  spec: string;
  measure(): Result;
  /** 상한이 없는 측정 이름의 기본 상한. 없으면 0(새 위반 금지). */
  defaultCap?: number;
};

export type Caps = Record<string, Counts>;
export type Outcome = { failures: string[]; lowered: Counts };

/** 측정값을 상한과 비교한다. 넘으면 실패, 줄었는데 상한이 그대로면 낮추라고 실패(래칫이 풀리지 않게). */
export const judge = (rule: Rule, caps: Counts, result: Result): Outcome => {
  const failures = [...(result.errors ?? [])];
  const counts = result.counts ?? {};
  const lowered: Counts = {};
  for (const [key, n] of Object.entries(counts)) {
    const cap = caps[key] ?? rule.defaultCap ?? 0;
    if (n > cap) failures.push(`${key}: ${n} > 상한 ${cap}`);
    if (n > (rule.defaultCap ?? 0)) lowered[key] = Math.min(n, cap);
  }
  for (const [key, cap] of Object.entries(caps)) {
    const n = counts[key] ?? 0;
    if (n < cap) failures.push(`${key}: 상한 ${cap}을 ${n}으로 낮출 수 있다 (--update)`);
  }
  return { failures: failures.map((f) => `[${rule.name}·${rule.spec}] ${f}`), lowered };
};
