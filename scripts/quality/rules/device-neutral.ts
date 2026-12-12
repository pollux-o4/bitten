// CFG-001: 코드 기본값에 특정 기기 구성(개인 경로, 개발 PC 엔진 id·포트)이 들어오면 실패한다.
import type { Rule } from '../rule.ts';
import { gitGrep } from '../source.ts';

/** 개인 경로 · 개발 PC ComfyUI 포트 · GPU 제조사/모델 이름을 값으로 쓴 것. 공식 기본 포트 8188은 예시로 허용. */
const PATTERN = [
  String.raw`/home/[a-z]|/run/media/|/Users/[A-Za-z]|C:\\\\?Users`, // 개인 경로
  String.raw`\b1819[0-9]\b|\b1818[89]\b`, // 개발 PC 엔진 포트
  String.raw`\b(amd|nvidia|rocm|cuda)=`, // 제조사 이름을 엔진 id로
  '[\'"`](amd|nvidia|rocm|cuda)[\'"`]', // 제조사 이름 문자열 값
  String.raw`\bRTX ?[0-9]{4}\b|\bRX ?[0-9]{4}\b`, // 특정 GPU 모델명
  String.raw`/proc/`, // OS 전용 파일(ADR-0005 4: 제품 실행 경로에서 금지)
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
  ':!scripts/quality/rules/device-neutral.ts',
];

/** 한 줄이 기기·OS 종속 값을 담았는지(git grep과 같은 패턴, 대소문자 무시). */
export const deviceSpecific = (line: string): boolean =>
  new RegExp(PATTERN, 'i').test(line) && !line.includes('cfg-001-ok');

export const deviceNeutral: Rule = {
  name: 'device-neutral',
  spec: 'CFG-001',
  measure: () => ({
    // 실제 장치 문자열을 해석하는 예시처럼 의도된 줄은 `cfg-001-ok`로 표시한다.
    errors: gitGrep(['--untracked', '-nIiE', PATTERN, '--', ...SCOPE])
      .filter((line) => !line.includes('cfg-001-ok'))
      .map((line) => `기기 종속 값 — .env 또는 사용자 설정으로: ${line}`),
  }),
};
