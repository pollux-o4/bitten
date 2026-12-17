// GLOSSARY(DDD): 화면 문구 사전에 용어집 `피할 말`이 나온 수를 래칫으로 묶는다.
// 범위는 사용자가 읽는 문구 정본(UI-005 사전)만 — 이름 분산이 사용자에게 보이는 곳.
import type { Rule } from '../rule.ts';
import { read, stripComments } from '../source.ts';

const GLOSSARY = 'docs/product/GLOSSARY.md';
const COPY = 'packages/ui/src/copy/ko.ts';

/** 용어집 표의 마지막 열(피할 말)을 모은다. 머리줄·구분줄은 건너뛴다. */
export const avoidTerms = (md: string): string[] =>
  md
    .split('\n')
    .filter((l) => l.startsWith('|') && !/^\|\s*(-|용어)/.test(l))
    .flatMap((l) => (l.split('|').at(-2) ?? '').split(','))
    .map((t) => t.trim())
    .filter(Boolean);

/** 찾기 관련어(`*.keywords.*`)는 피할 말로 찾아도 바른 칸이 나오게 하는 자리라 세지 않는다. */
export const countedCopy = (copy: string): string =>
  copy
    .split('\n')
    // 검색 낱말과 외부 LLM 서버(도우미, 엔진이 아님) 문구는 세지 않는다.
    .filter((l) => !/^\s*'[\w.]*\.keywords\.[\w.]+'\s*:/.test(l) && !/^\s*'(settings\.)?assist\./.test(l))
    .join('\n');

export const glossary: Rule = {
  name: 'glossary',
  spec: 'GLOSSARY',
  measure() {
    const copy = countedCopy(stripComments(read(COPY)));
    const hits = avoidTerms(read(GLOSSARY))
      .map((t) => [t, copy.split(t).length - 1] as const)
      .filter(([, n]) => n > 0);
    return {
      counts: { avoidTerms: hits.reduce((s, [, n]) => s + n, 0) },
      notes: hits.map(([t, n]) => `피할 말 "${t}" ${n}회 (${COPY})`),
    };
  },
};
