// HELP-001 · 앱 안 도움말. 정본은 docs/tutorials/NN-*.md — 빌드 때 그대로 싣고 사본을 두지 않는다(ADR-0015).
import { locale } from '@bitten/ui';
import { parseTutorial, type Tutorial, tutorialFile } from './help-format';

export { splitNames, type Tutorial } from './help-format';

const files = import.meta.glob<string>('../../../../docs/tutorials/[0-9][0-9]-*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const all = Object.entries(files).map(([path, md]) => ({
  ...tutorialFile(path.slice(path.lastIndexOf('/') + 1)),
  md,
}));

/** UI-011: 한 언어의 튜토리얼. 그 언어판이 없는 튜토리얼은 원본(ko)을 싣는다. 파일 이름 순서 = 읽는 순서. */
function helpFor(lang: string): readonly Tutorial[] {
  const ids = [...new Set(all.map((f) => f.id))].sort();
  return ids.map((id) => {
    const f = all.find((x) => x.id === id && x.lang === lang) ?? all.find((x) => x.id === id && x.lang === 'ko');
    return parseTutorial(id, f?.md ?? '');
  });
}

export const HELP: readonly Tutorial[] = helpFor(locale());
