// CFG-001: 코드 기본값에 특정 기기 구성(개인 경로, 개발 PC 엔진 id·포트)이 들어오면 실패한다.
import { execFileSync } from 'node:child_process';

/** 개인 경로 · 개발 PC ComfyUI 포트 · GPU 제조사/모델 이름을 값으로 쓴 것. 공식 기본 포트 8188은 예시로 허용. */
const PATTERN = [
  String.raw`/home/[a-z]|/run/media/|/Users/[A-Za-z]|C:\\\\?Users`, // 개인 경로
  String.raw`\b1819[0-9]\b|\b1818[89]\b`, // 개발 PC 엔진 포트
  String.raw`\b(amd|nvidia|rocm|cuda)=`, // 제조사 이름을 엔진 id로
  '[\'"`](amd|nvidia|rocm|cuda)[\'"`]', // 제조사 이름 문자열 값
  String.raw`\bRTX ?[0-9]{4}\b|\bRX ?[0-9]{4}\b`, // 특정 GPU 모델명
].join('|');
const SCOPE = [
  'apps',
  'packages',
  'scripts',
  'docs/specs',
  'playwright.config.ts',
  'mise.toml',
  ':!*.test.ts',
  ':!**/e2e/**',
  ':!**/*.stories.ts',
  ':!**/stories/**',
  ':!scripts/check-device-neutral.ts',
];

const grep = (): string => {
  try {
    return execFileSync('git', ['grep', '--untracked', '-nIiE', PATTERN, '--', ...SCOPE], { encoding: 'utf8' }).trim();
  } catch (err) {
    if ((err as { status?: number }).status === 1) return ''; // 일치 없음
    throw err;
  }
};
// 실제 장치 문자열을 해석하는 예시처럼 의도된 줄은 `cfg-001-ok`로 표시한다.
const hits = grep()
  .split('\n')
  .filter((line) => line && !line.includes('cfg-001-ok'))
  .join('\n');
if (hits) {
  console.error(`cfg_001: 기기 종속 값이 코드에 있다. .env 또는 사용자 설정으로 옮긴다(CFG-001).\n${hits}`);
  process.exit(1);
}
