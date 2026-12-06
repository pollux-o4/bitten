// 미룬 기술 제약(`shortcut:` 주석) 개수의 상한 검사. 줄이면 MAX도 함께 낮춘다(래칫).
import { execFileSync } from 'node:child_process';

const MAX = 1;
const out = execFileSync('git', ['grep', '-n', 'shortcut:', '--', 'apps', 'packages'], { encoding: 'utf8' }).trim();
const hits = out ? out.split('\n') : [];
if (hits.length > MAX) {
  console.error(`shortcut 주석 ${hits.length}개 > 상한 ${MAX}\n${hits.join('\n')}`);
  process.exit(1);
}
