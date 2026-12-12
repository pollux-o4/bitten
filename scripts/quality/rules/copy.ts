// UI-005: 화면 문구는 문구 사전 한 곳에. 사전 밖 한글 리터럴과 문구 없는 호스트 오류 수를 래칫으로 묶는다.
import type { Rule } from '../rule.ts';
import { read, sources, stripComments } from '../source.ts';

const HANGUL = /[가-힣]/;
const STRING = /'([^'\\\n]|\\.)*'|"([^"\\\n]|\\.)*"|`([^`\\]|\\.)*`/g;

const hangulLiterals = (file: string): number => {
  const src = stripComments(read(file));
  let n = 0;
  for (const m of src.matchAll(STRING)) if (HANGUL.test(m[0])) n += 1;
  if (file.endsWith('.vue')) {
    const tpl = src.match(/<template(?:\s[^>]*)?>([\s\S]*)<\/template>/)?.[1] ?? '';
    for (const m of tpl.matchAll(/>([^<]+)</g)) if (HANGUL.test(m[1] ?? '')) n += 1;
  }
  return n;
};

/** `new HttpError(` 호출 중 인자가 셋 미만(문구 키 없음)인 수. 괄호·따옴표를 한 번 훑어 O(n). */
const plainHttpErrors = (file: string): number => {
  const src = stripComments(read(file));
  const marker = 'new HttpError(';
  let n = 0;
  for (let at = src.indexOf(marker); at !== -1; ) {
    let i = at + marker.length;
    let depth = 1;
    let commas = 0;
    let quote: string | null = null;
    while (i < src.length && depth > 0) {
      const ch = src[i];
      if (quote) {
        if (ch === '\\') i += 1;
        else if (ch === quote) quote = null;
      } else if (ch === "'" || ch === '"' || ch === '`') quote = ch;
      else if (ch === '(' || ch === '[' || ch === '{') depth += 1;
      else if (ch === ')' || ch === ']' || ch === '}') depth -= 1;
      else if (ch === ',' && depth === 1) commas += 1;
      i += 1;
    }
    if (commas < 2) n += 1;
    at = src.indexOf(marker, i);
  }
  return n;
};

const sum = (files: string[], count: (f: string) => number): number => files.reduce((n, f) => n + count(f), 0);

export const copy: Rule = {
  name: 'copy',
  spec: 'UI-005',
  measure: () => ({
    counts: {
      hangulLiterals: sum(
        sources({ under: ['apps/web/src/', 'packages/ui/src/'], ext: /\.(ts|vue)$/, skip: /\/copy\// }),
        hangulLiterals,
      ),
      hostPlainHttpErrors: sum(sources({ under: ['apps/host/src/'], ext: /\.(ts|vue)$/ }), plainHttpErrors),
    },
  }),
};
