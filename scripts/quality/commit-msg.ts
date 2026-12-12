// GIT-001: 커밋 제목 형식. lefthook commit-msg가 부른다.
//   node scripts/quality/commit-msg.ts <메시지 파일>
import { readFileSync } from 'node:fs';

const TYPES = 'feat|fix|refactor|perf|test|docs|style|build|ci|chore|revert|merge|release';
const CONVENTIONAL = new RegExp(`^(${TYPES})(\\([^)\\s]+\\))?!?: \\S`);
/** Git이 직접 만드는 제목. */
const GENERATED = /^(Merge |Revert "|fixup! |squash! |amend! )/;

export const commitSubjectOk = (subject: string): boolean => GENERATED.test(subject) || CONVENTIONAL.test(subject);

const file = process.argv[2];
if (file && import.meta.url === `file://${process.argv[1]}`) {
  const subject =
    readFileSync(file, 'utf8')
      .split('\n')
      .find((l) => l.trim() && !l.startsWith('#')) ?? '';
  if (!commitSubjectOk(subject)) {
    console.error(
      `커밋 제목 형식 오류(GIT-001): "${subject}"\n  <타입>(<범위>)?: <요약> · 타입: ${TYPES.replaceAll('|', ' ')}`,
    );
    process.exit(1);
  }
}
