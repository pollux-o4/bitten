// HELP-001 · 앱 안 도움말. 정본은 docs/tutorials/NN-*.md — 빌드 때 그대로 싣고 사본을 두지 않는다(ADR-0015).
import { parseTutorial, type Tutorial } from './help-format';

export { splitNames, type Tutorial } from './help-format';

const files = import.meta.glob<string>('../../../../docs/tutorials/[0-9][0-9]-*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** 파일 이름 순서 = 읽는 순서. */
export const HELP: readonly Tutorial[] = Object.entries(files)
  .map(([path, md]) => parseTutorial(path.slice(path.lastIndexOf('/') + 1, -'.md'.length), md))
  .sort((a, b) => a.id.localeCompare(b.id));
