// 소스 크기·미룬 작업 래칫.
import type { Rule } from '../rule.ts';
import { gitGrep, read, sources } from '../source.ts';

const LINE_LIMIT = 300;
/** 파일 줄 수 상한. 넘은 파일만 파일별 상한을 둔다. */
export const fileSize: Rule = {
  name: 'file-size',
  spec: 'TEST-001',
  defaultCap: LINE_LIMIT,
  measure() {
    const counts: Record<string, number> = {};
    for (const f of sources({ under: ['apps/', 'packages/'], ext: /\.(ts|vue)$/, skip: /\/copy\/[a-z]{2}\.ts$/ })) {
      const lines = read(f).split('\n').length - 1;
      if (lines > LINE_LIMIT) counts[f] = lines;
    }
    return { counts };
  },
};

/** 미룬 기술 제약(`shortcut:` 주석) 개수. */
export const shortcuts: Rule = {
  name: 'shortcuts',
  spec: 'TEST-001',
  measure() {
    const hits = gitGrep(['-n', 'shortcut:', '--', 'apps', 'packages']);
    return { counts: { shortcuts: hits.length }, notes: hits };
  },
};

const COMMENT_WARN = 4;
const COMMENT_LIMIT = 5;
/** 세지 않는 주석: 도구 지시·미룬 작업(별도 래칫)·명세 ID만 있는 참조. */
const DIRECTIVE = /biome-ignore|@ts-|shortcut:|<reference/;
const ID_ONLY = /^[\s(]*(?:[A-Z]+-\d+[\s·,/0-9]*)+[)\s]*$/;
const TRAILING = /[;,)\]}]\s+\/\/\s(.*)$/;
/** 설명 주석 줄 수(줄 전체 주석 + 문장 끝 `// …`). 이름·구조로 못 말한 것만 주석으로 남긴다. */
export function explanatoryComments(source: string): number {
  let n = 0;
  for (const line of source.split('\n')) {
    const s = line.trim();
    const body = /^(\/\/|\/\*|\*(?!\/)|<!--)/.test(s)
      ? s
          .replace(/^(\/\/+|\/\*+|\*|<!--)/, '')
          .replace(/(\*\/|-->)$/, '')
          .trim()
      : TRAILING.exec(line)?.[1];
    if (body && !DIRECTIVE.test(body) && !ID_ONLY.test(body)) n++;
  }
  return n;
}
/** 파일당 설명 주석: 4 초과 경고, 5 초과 실패(Cowan 4±1). 기존 초과 파일만 파일별 상한(줄기만 한다). */
export const comments: Rule = {
  name: 'comments',
  spec: 'TEST-001',
  defaultCap: COMMENT_LIMIT,
  measure() {
    const counts: Record<string, number> = {};
    const warnings: string[] = [];
    for (const f of sources({
      under: ['apps/', 'packages/'],
      ext: /\.(ts|vue)$/,
      skip: /\/copy\/[a-z]{2}\.ts$|\/gen\//,
    })) {
      const n = explanatoryComments(read(f));
      if (n > COMMENT_LIMIT) counts[f] = n;
      else if (n > COMMENT_WARN) warnings.push(`${f}: ${n} > 경고 ${COMMENT_WARN}`);
    }
    return { counts, warnings };
  },
};
