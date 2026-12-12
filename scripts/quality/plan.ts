// PLAN-001 · 계획 상태는 코드에서 계산한다. 마일스톤의 `- 검사:` 줄(테스트 이름 접두·명세 ID)이 저장소에
// 얼마나 있는지로 todo·in-progress·done을 정한다. 손으로 쓴 `상태:`는 검사로 못 재는 마일스톤에만 둔다.
//   node scripts/quality/plan.ts   모든 계획의 상태표(정본 화면)

type Status = 'todo' | 'in-progress' | 'done' | 'blocked';
export type PlanStatus =
  | { status: Status; source: 'tests'; missing: readonly string[] }
  | { status: Status; source: 'manual' }
  | { error: 'double-source' | 'untracked' };

const CHECK_LINE = /^- 검사:\s*(.+)$/m;
const MANUAL = /상태:\s*(todo|in-progress|done|blocked)/;

/** `exists(접두)`는 저장소에 그 접두로 시작하는 테스트 이름(또는 명세 ID 검증)이 있는지. 검사 수 k에 O(k). */
export function planStatus(md: string, exists: (check: string) => boolean): PlanStatus {
  const line = CHECK_LINE.exec(md)?.[1];
  const manual = MANUAL.exec(md)?.[1] as Status | undefined;
  if (line && manual) return { error: 'double-source' };
  if (!line) return manual ? { status: manual, source: 'manual' } : { error: 'untracked' };
  const checks = line
    .split(',')
    .map((c) => c.trim().replace(/`/g, ''))
    .filter(Boolean);
  const missing = checks.filter((c) => !exists(c));
  const status: Status = !missing.length ? 'done' : missing.length === checks.length ? 'todo' : 'in-progress';
  return { status, source: 'tests', missing };
}

/** 마일스톤 파일 하나의 경로·제목·상태. */
export interface PlanRow {
  readonly file: string;
  readonly result: PlanStatus;
}
