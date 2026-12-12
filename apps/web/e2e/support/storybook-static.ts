// UI-007 e2e용 Storybook: 한 번 빌드한 번들을 가짜 host와 함께 서빙한다.
// 개발 서버는 스토리를 열 때마다 모듈 수백 개를 따로 보내 검사 시간의 대부분을 차지했다.
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { preview } from 'vite';
import { fakeHost } from '../../src/stories/fake-host.ts';

const port = Number(process.argv[2]);
// 고정 경로에 덮어써 현재 빌드 하나만 남긴다(RULE-BUILD). 강제 종료돼도 쌓이지 않는다.
const out = new URL('../../../../node_modules/.cache/bitten-storybook', import.meta.url).pathname;
rmSync(out, { recursive: true, force: true });
execFileSync('pnpm', ['--filter', '@bitten/ui', 'exec', 'storybook', 'build', '--quiet', '-o', out], {
  stdio: 'inherit',
});
await preview({
  configFile: false,
  root: out,
  build: { outDir: out },
  plugins: [fakeHost()],
  preview: { port, host: '127.0.0.1', strictPort: true },
});
