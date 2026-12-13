// PLAN-001 · 계획 상태는 코드에서 계산한다. 마일스톤의 `- 검사:` 줄(테스트 이름 접두·명세 ID)이 저장소에
// 얼마나 있는지로 todo·in-progress·done을 정한다. 손으로 쓴 `상태:`는 검사로 못 재는 마일스톤에만 둔다.
// 마일스톤은 제목과 머리 필드(`- 키:`)만 둔다. 설계 글은 명세·ADR이 정본이라 계획에 두면 낡는다.
//   node scripts/quality/plan.ts   모든 계획의 상태표(정본 화면)

type Status = 'todo' | 'in-progress' | 'done' | 'blocked';
export type PlanStatus =
  | { status: Status; source: 'tests'; missing: readonly string[] }
  | { status: Status; source: 'manual' }
  | { error: 'double-source' | 'untracked' };

/** 마일스톤에 허용되는 머리 필드. 이 밖의 글 줄은 설계 글로 센다. */
const FIELD = /^- (목표|선행|후행|근거|계약|검사|승인|리팩토링):/;
/** PLAN-001 7: 마일스톤마다 리팩토링 단계 한 줄(대상 · 관점). */
const REFACTOR_LINE = /^- 리팩토링:\s*\S/m;

/** 리팩토링 줄이 없는 마일스톤인가. 줄이 있는지만 본다 — 실제 수행은 커밋·리뷰가 확인. */
export const missingRefactor = (md: string): boolean => !REFACTOR_LINE.test(md);
const CHECK_LINE = /^- 검사:\s*(.+)$/m;
const MANUAL = /상태:\s*(todo|in-progress|done|blocked)/;

/** 제목·빈 줄·머리 필드 밖의 줄(설계·범위 글). 줄 수 n에 O(n). */
export const proseLines = (md: string): string[] =>
  md.split('\n').filter((l) => l.trim() && !/^# /.test(l) && !FIELD.test(l));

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

/** 마일스톤 파일 하나의 경로·상태. */
export interface PlanRow {
  readonly file: string;
  readonly result: PlanStatus;
}

/** 끝난(done) 마일스톤: 지운다(정본은 ADR·명세, 경위는 git). 마일스톤이 다 지워지면 목표도 사라진다. */
export const doneMilestones = (rows: readonly PlanRow[]): string[] =>
  rows.filter((r) => 'status' in r.result && r.result.status === 'done').map((r) => r.file);

/** 계획 폴더에 없는 목표를 가리키는 이름: 마일스톤을 지우면 참조가 낡으므로 코드·문서는 명세·ADR ID로 가리킨다. */
export const staleGoalRefs = (text: string, live: ReadonlySet<string>): string[] =>
  [...new Set([...text.matchAll(/\bgoal-[a-z][a-z-]*[a-z]\b/g)].map(([g]) => g))].filter((g) => !live.has(g));

/** 명세가 `검수:`로 선언한 화면(Storybook 경로). 명세가 화면의 정본이라 계획은 따로 적지 않는다. */
/** 검수 화면은 명세의 `## 화면(검수: …)` 제목 줄에만 선언한다(본문에서 「검수:」를 말해도 화면이 아니다). */
export const REVIEW_HEADING = /^## 화면\(검수:/;
export const screensOf = (spec: string): string[] =>
  spec
    .split('\n')
    .filter((l) => REVIEW_HEADING.test(l))
    .flatMap((l) => [...l.matchAll(/`(App\/[^`]+)`/g)].map(([, t]) => t ?? ''));
