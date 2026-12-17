// UI-007 e2e용 Storybook: 한 번 빌드한 번들을 가짜 host와 함께 서빙한다.
// 개발 서버는 스토리를 열 때마다 모듈 수백 개를 따로 보내 검사 시간의 대부분을 차지했다.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { preview } from 'vite';
import { fakeHost } from '../../src/stories/fake-host.ts';

const port = Number(process.argv[2]);
// 고정 경로에 덮어써 현재 빌드 하나만 남긴다(RULE-BUILD). 강제 종료돼도 쌓이지 않는다.
const out = new URL('../../../../node_modules/.cache/bitten-storybook', import.meta.url).pathname;
// TEST-003 입력(스토리가 닿는 소스)이 그대로면 지난 번들을 다시 쓴다: 실패만 다시 돌리는 반복마다 빌드하지 않는다.
const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 26 });
const scope = ['packages/ui', 'apps/web/src', 'pnpm-lock.yaml'];
const untracked = git('ls-files', '--others', '--exclude-standard', ...scope)
  .split('\n')
  .filter(Boolean);
const stamp = createHash('sha1')
  .update(git('ls-files', '-s', ...scope))
  .update(git('diff', 'HEAD', '--', ...scope))
  .update(untracked.map((f) => f + readFileSync(f, 'utf8')).join('\0'))
  .digest('hex');
const stampFile = `${out}/.stamp`;
if (!existsSync(stampFile) || readFileSync(stampFile, 'utf8') !== stamp) {
  rmSync(out, { recursive: true, force: true });
  execFileSync('pnpm', ['--filter', '@bitten/ui', 'exec', 'storybook', 'build', '--quiet', '-o', out], {
    stdio: 'inherit',
  });
  writeFileSync(stampFile, stamp);
}
await preview({
  configFile: false,
  root: out,
  build: { outDir: out },
  plugins: [fakeHost()],
  preview: { port, host: '127.0.0.1', strictPort: true },
});
