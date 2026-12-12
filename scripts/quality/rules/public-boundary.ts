// PRIV-001: 사업 근거(가격·수수료·세금·매출·지표·결제 업체 비교·법률 검토)는 공개 파일에 두지 않는다.
import type { Rule } from '../rule.ts';
import { gitGrep } from '../source.ts';

/** 민감어 정본. 제품 동작 용어(페이월·등급·Pro·Ko-fi 안내)는 공개 계약이라 넣지 않는다. */
const TERMS = [
  '수수료',
  '요율',
  '부가세',
  '판매세',
  String.raw`\bVAT\b`,
  '매출',
  '사업자등록',
  '변호사',
  '지불 의사',
  '전환율',
  '가격 형태',
  '페이월 위치',
  String.raw`\bMoR\b`,
  'Polar',
  'Paddle',
  'Lemon ?Squeezy',
].join('|');
const SELF = 'scripts/quality/rules/public-boundary.ts';
const SCOPE = ['.', `:!${SELF}`, ':!scripts/quality/features/PRIV-001.feature', ':!docs/specs/quality/PRIV-001--*'];

export const PRIVATE_DIR = 'docs/private';
export const sensitive = (line: string): boolean => new RegExp(TERMS, 'i').test(line);

export const publicBoundary: Rule = {
  name: 'public-boundary',
  spec: 'PRIV-001',
  measure: () => ({
    errors: gitGrep(['--untracked', '-nIiE', TERMS, '--', ...SCOPE]).map(
      (line) => `사업 근거는 ${PRIVATE_DIR}/로(공개엔 결과만): ${line}`,
    ),
  }),
};
