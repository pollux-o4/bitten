// UI-013: 낭독 전용 칸·라이브 영역·움직임 줄이기 분기는 0으로 묶는다(ADR-0035·ADR-0027).
import type { Rule } from '../rule.ts';
import { all, read } from '../source.ts';

const PATTERNS = {
  srOnly: /clip-path:\s*inset\(50%\)|class="[^"]*\b(?:sr|sr-only|b-sr)\b[^"]*"/g,
  liveRegion: /aria-live|role="(?:status|alert)"|role: '(?:status|alert)'/g,
  reducedMotion: /prefers-reduced-motion|reducedMotion/g,
  e2eLiveRole: /getByRole\(\s*'(?:status|alert)'|\[role="?(?:status|alert)/g,
} as const;
type Kind = keyof typeof PATTERNS;

export const assistive: Rule = {
  name: 'assistive',
  spec: 'UI-013',
  measure: () => {
    const under = ['apps/web/src/', 'apps/web/e2e/', 'packages/ui/src/'];
    const files = all().filter((f) => under.some((d) => f.startsWith(d)) && /\.(ts|vue|css)$/.test(f));
    const counts = Object.fromEntries(Object.keys(PATTERNS).map((k) => [k, 0])) as Record<Kind, number>;
    const notes: string[] = [];
    for (const f of files) {
      const src = read(f);
      for (const k of Object.keys(PATTERNS) as Kind[]) {
        const n = src.match(PATTERNS[k])?.length ?? 0;
        if (!n) continue;
        counts[k] += n;
        notes.push(`${f}: ${k} ${n}`);
      }
    }
    return { counts, notes };
  },
};
