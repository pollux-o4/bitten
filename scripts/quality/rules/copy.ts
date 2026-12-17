// UI-005: 화면 문구는 문구 사전 한 곳에. 사전 밖 한글 리터럴 수를 래칫으로 묶는다. host 오류의 문구 코드는 HttpError 타입이 필수로 강제한다.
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

const sum = (files: string[], count: (f: string) => number): number => files.reduce((n, f) => n + count(f), 0);

export const copy: Rule = {
  name: 'copy',
  spec: 'UI-005',
  measure: () => {
    const files = sources({
      under: ['apps/web/src/', 'packages/ui/src/'],
      ext: /\.(ts|vue)$/,
      skip: /\/(copy|noteTranslations)\//,
    });
    const per = files.map((f) => [f, hangulLiterals(f)] as const);
    return {
      counts: { hangulLiterals: sum(files, (f) => per.find(([g]) => g === f)?.[1] ?? 0) },
      where: { hangulLiterals: per.flatMap(([f, n]) => Array<string>(n).fill(f)) },
    };
  },
};
