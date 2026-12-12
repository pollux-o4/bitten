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

const OPEN = new Set(['(', '[', '{']);
const CLOSE = new Set([')', ']', '}']);
const QUOTES = new Set(["'", '"', '`']);

type Scan = { i: number; depth: number; commas: number; quote: string | null };
/** 따옴표 안: 이스케이프는 한 글자 건너뛰고, 같은 따옴표에서 닫는다. */
const inQuote = (s: Scan, ch: string): void => {
  if (ch === '\\') s.i += 1;
  else if (ch === s.quote) s.quote = null;
};
/** 따옴표 밖: 괄호 깊이와 최상위 쉼표를 센다. */
const outside = (s: Scan, ch: string): void => {
  if (QUOTES.has(ch)) s.quote = ch;
  else if (OPEN.has(ch)) s.depth += 1;
  else if (CLOSE.has(ch)) s.depth -= 1;
  else if (ch === ',' && s.depth === 1) s.commas += 1;
};
/** start(여는 괄호 다음)부터 짝 괄호까지 훑어 끝 위치와 최상위 쉼표 수를 낸다. 따옴표 안은 건너뛴다. */
const scanArgs = (src: string, start: number): { end: number; commas: number } => {
  const s: Scan = { i: start, depth: 1, commas: 0, quote: null };
  for (; s.i < src.length && s.depth > 0; s.i += 1) (s.quote ? inQuote : outside)(s, src[s.i] ?? '');
  return { end: s.i, commas: s.commas };
};

/** `new HttpError(` 호출 중 인자가 셋 미만(문구 키 없음)인 수. 괄호·따옴표를 한 번 훑어 O(n). */
const plainHttpErrors = (file: string): number => {
  const src = stripComments(read(file));
  const marker = 'new HttpError(';
  let n = 0;
  for (let at = src.indexOf(marker); at !== -1; ) {
    const { end, commas } = scanArgs(src, at + marker.length);
    if (commas < 2) n += 1;
    at = src.indexOf(marker, end);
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
