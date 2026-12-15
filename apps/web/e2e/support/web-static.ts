// e2e용 웹 화면: 한 번 빌드한 번들을 가짜 host 앞에 서빙한다.
// 개발 서버는 페이지를 열 때마다 모듈 수백 개를 따로 변환·전송해, 병렬 e2e에서 CPU를 가장 많이 먹었다(TEST-001).
import { rmSync } from 'node:fs';
import { build, preview } from 'vite';

const port = Number(process.argv[2]);
const hostUrl = process.argv[3] ?? '';
const root = new URL('../..', import.meta.url).pathname;
// 고정 경로에 덮어써 현재 빌드 하나만 남긴다(RULE-BUILD).
const out = new URL('../../../../node_modules/.cache/bitten-web', import.meta.url).pathname;
rmSync(out, { recursive: true, force: true });
await build({ root, logLevel: 'warn', build: { outDir: out, emptyOutDir: true } });
await preview({
  root,
  build: { outDir: out },
  preview: { port, host: '127.0.0.1', strictPort: true, proxy: { '/api': hostUrl } },
});
