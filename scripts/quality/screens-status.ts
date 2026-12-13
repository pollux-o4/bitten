// UI-001 화면 지도를 보는 유일한 화면. `pnpm screens`
import { screensOf } from './plan.ts';
import { type Story, screenMap } from './screens.ts';
import { plans, read, specs, stories } from './source.ts';

const SPEC = /\b[A-Z]+-\d{3}\b/g;
const appStories: Story[] = stories().flatMap((f) => {
  const text = read(f);
  const ids = [...text.matchAll(/spec: '([A-Z]+-\d{3})'/g)].map(([, id]) => id ?? '');
  return [...text.matchAll(/title: '(App\/[^']+)'/g)].map(([, title]) => ({ title: title ?? '', specs: ids }));
});
const declared = new Map(
  specs()
    .map((f) => [f.match(/\/([A-Z]+-\d{3})--/)?.[1] ?? '', screensOf(read(f))] as const)
    .filter(([id, s]) => id && s.length),
);
// 끝난 마일스톤은 지우므로(PLAN-001) 남은 마일스톤이 가리키는 명세가 곧 개정·추가 대상이다.
const pending = new Set(plans().flatMap((f) => read(f).match(SPEC) ?? []));

for (const r of screenMap(appStories, declared, pending))
  process.stdout.write(`${r.state.padEnd(6)} ${r.screen.padEnd(32)} ${r.specs.join(' ')}\n`);
