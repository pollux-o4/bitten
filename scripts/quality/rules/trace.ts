// PRD 핵심 흐름 표: 사용 사례 → 명세 → 검수 화면. 가리킨 명세·화면은 실재해야 하고, 빈 칸(`없음`)은 래칫으로 줄인다.
import type { Rule } from '../rule.ts';
import { read, specs, stories } from '../source.ts';

const PRD = 'docs/product/PRD.md';

/** `## 핵심 흐름` 절의 표 본문 줄. */
const flowRows = (md: string): string[] => {
  const section = md.split(/^## /m).find((s) => s.startsWith('핵심 흐름')) ?? '';
  return section.split('\n').filter((l) => l.startsWith('|') && !/^\|\s*(-|흐름)/.test(l));
};

export const trace: Rule = {
  name: 'trace',
  spec: 'PRD',
  measure() {
    const rows = flowRows(read(PRD));
    const specIds = new Set(specs().map((f) => f.match(/\/([A-Z]+-\d{3})--/)?.[1]));
    const titles = stories().flatMap((f) => [...read(f).matchAll(/title: '([^']+)'/g)].map((m) => m[1] ?? ''));
    const errors: string[] = [];
    for (const row of rows) {
      for (const [, id] of row.matchAll(/`([A-Z]+-\d{3})`/g)) if (!specIds.has(id)) errors.push(`없는 명세: ${id}`);
      for (const [, path] of row.matchAll(/`(App\/[^`]+)`/g))
        if (!titles.some((t) => t === path || t.startsWith(`${path}/`))) errors.push(`없는 검수 화면: ${path}`);
    }
    const empty = rows.reduce((n, r) => n + (r.match(/\|\s*없음/g)?.length ?? 0), 0);
    return { errors, counts: { emptyCells: empty } };
  },
};
