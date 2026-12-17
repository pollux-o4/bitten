// 검사 규칙의 계약(Strategy)과 실행 틀(Template Method).
// 규칙은 측정만 한다. 상한 비교·낮추기·오래된 상한 탐지는 여기 한 곳에서 한다.

/** 래칫 측정값: 이름 → 개수. 개수마다 상한이 ratchet.json에 있다. */
export type Counts = Record<string, number>;
/** where: 측정 이름 → 센 자리(파일). 넘치면 실패 문구에 앞 몇 곳을 붙여 바로 고칠 곳을 보인다(TEST-003). */
export type Result = {
  errors?: string[];
  counts?: Counts;
  notes?: string[];
  warnings?: string[];
  where?: Record<string, string[]>;
};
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
export type Outcome = { failures: string[]; warnings: string[]; lowered: Counts };
/** baseline: 상한이 없는 키를 현재 값으로 처음 기록(새 규칙 도입 때만). */
export type JudgeOptions = { baseline?: boolean };

const capOf = (rule: Rule, caps: Counts, key: string, n: number, opts: JudgeOptions): number => {
  if (key in caps) return caps[key] ?? 0;
  return opts.baseline ? n : (rule.defaultCap ?? 0);
};

const at = (files?: string[]): string => {
  if (!files?.length) return '';
  const n = new Map<string, number>();
  for (const f of files) n.set(f, (n.get(f) ?? 0) + 1);
  const top = [...n].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return ` — ${top.map(([f, c]) => `${f}×${c}`).join(', ')}${n.size > 5 ? ` 외 ${n.size - 5}곳` : ''}`;
};

/** 측정값을 상한과 비교한다. 넘으면 실패, 줄었는데 상한이 그대로면 낮추라고 실패(래칫이 풀리지 않게). */
export const judge = (rule: Rule, caps: Counts, result: Result, opts: JudgeOptions = {}): Outcome => {
  const failures = [...(result.errors ?? [])];
  const counts = result.counts ?? {};
  const lowered: Counts = {};
  for (const [key, n] of Object.entries(counts)) {
    const cap = capOf(rule, caps, key, n, opts);
    if (n > cap) failures.push(`${key}: ${n} > 상한 ${cap}${at(result.where?.[key])}`);
    if (n > (rule.defaultCap ?? 0)) lowered[key] = Math.min(n, cap);
  }
  for (const [key, cap] of Object.entries(caps)) {
    const n = counts[key] ?? 0;
    if (n < cap) failures.push(`${key}: 상한 ${cap}을 ${n}으로 낮출 수 있다 (--update)`);
  }
  const tag = (f: string) => `[${rule.name}·${rule.spec}] ${f}`;
  return { failures: failures.map(tag), warnings: (result.warnings ?? []).map(tag), lowered };
};
