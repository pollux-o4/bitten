// 미룬 기술 제약(`shortcut:` 주석) 개수의 상한 검사. 줄이면 MAX도 함께 낮춘다(래칫).
import { execFileSync } from 'node:child_process';

const MAX = 0;
// git grep은 일치가 없으면 종료 코드 1이다. 그 경우는 0개로 본다.
const grep = (): string => {
  try {
    return execFileSync('git', ['grep', '-n', 'shortcut:', '--', 'apps', 'packages'], { encoding: 'utf8' }).trim();
  } catch (err) {
    if ((err as { status?: number }).status === 1) return '';
    throw err;
  }
};
const out = grep();
const hits = out ? out.split('\n') : [];
if (hits.length > MAX) {
  console.error(`shortcut 주석 ${hits.length}개 > 상한 ${MAX}\n${hits.join('\n')}`);
  process.exit(1);
}
