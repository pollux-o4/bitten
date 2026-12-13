// UI-001 화면 지도를 보는 유일한 화면. `pnpm screens`
import { screensOf } from './plan.ts';
import { type Story, screenMap } from './screens.ts';
import { plans, read, specs, stories, storyPaths } from './source.ts';

const SPEC = /\b[A-Z]+-\d{3}\b/g;
const SPEC_OF = /spec: '([A-Z]+-\d{3})'/;
// 화면·스토리 경로(정본 storyPaths) 중 App의 맨 끝 단계만, 스토리 파일의 명세 ID와 함께.
const specOf = new Map(
  stories().flatMap((f) => {
    const text = read(f);
    const title = text.match(/title: '([^']+)'/)?.[1];
    const spec = text.match(SPEC_OF)?.[1];
    return title && spec ? [[title, spec] as const] : [];
  }),
);
const leaves = [...storyPaths()].filter(
  (p) => p.startsWith('App/') && ![...storyPaths()].some((q) => q.startsWith(`${p}/`)),
);
const appStories: Story[] = leaves
  .filter((p) => !p.includes(' › '))
  .map((title) => ({ title, specs: specOf.has(title) ? [specOf.get(title) ?? ''] : [] }));
const storyNames = new Set(leaves.filter((p) => p.includes(' › ')));
const declared = new Map(
  specs()
    .map((f) => [f.match(/\/([A-Z]+-\d{3})--/)?.[1] ?? '', screensOf(read(f))] as const)
    .filter(([id, s]) => id && s.length),
);
// 끝난 마일스톤은 지우므로(PLAN-001) 남은 마일스톤이 가리키는 명세가 곧 개정·추가 대상이다.
const pending = new Set(plans().flatMap((f) => read(f).match(SPEC) ?? []));

for (const r of screenMap(appStories, declared, pending, storyNames))
  process.stdout.write(`${r.state.padEnd(6)} ${r.screen.padEnd(32)} ${r.specs.join(' ')}\n`);
