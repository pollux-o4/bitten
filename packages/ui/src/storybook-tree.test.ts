// UI-001: Storybook 사이드바는 독자별 입구(App=검수 · Components=조립 · Foundations=토큰)를 가진 top-down 트리다.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const MAX_CHILDREN = 5;
const ROOT = import.meta.dirname;
const SPECS = join(ROOT, '../../../docs/specs');
// App(검수) 스토리는 실제 화면 코드가 있는 web에 둔다. ui에 두면 화면을 흉내 낸 목업이 된다.
const WEB_STORIES = join(ROOT, '../../../apps/web/src/stories');

// 폴더 첫 단계 → 사이드바 경로 접두. 파일 위치만 보고 사이드바 위치를 알 수 있어야 한다.
const PREFIX: Record<string, string> = {
  web: 'App/',
  foundations: 'Foundations/',
  control: 'Components/Control/',
  structure: 'Components/Structure/',
  surface: 'Components/Surface/',
};

type Story = { file: string; title: string; stories: string[]; tags: string[]; spec: string | undefined };

const storyFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return storyFiles(p);
    return e.name.endsWith('.stories.ts') ? [p] : [];
  });

const parse = (file: string): Story => {
  const src = readFileSync(file, 'utf8');
  const rel = file.startsWith(WEB_STORIES) ? join('web', relative(WEB_STORIES, file)) : relative(ROOT, file);
  const title = src.match(/title:\s*'([^']+)'/)?.[1];
  if (!title) throw new Error(`${rel}: meta.title이 없다`);
  const stories = [...src.matchAll(/^export const (\w+)/gm)].map((m) => m[1] as string);
  const tags = [...(src.match(/tags:\s*\[([^\]]*)\]/)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1] as string);
  return { file: rel, title, stories, tags, spec: src.match(/spec:\s*'([^']+)'/)?.[1] };
};

const all = [...storyFiles(ROOT), ...storyFiles(WEB_STORIES)].map(parse);

type Node = Map<string, Node>;
const tree = (): Node => {
  const root: Node = new Map();
  for (const s of all) {
    let node = root;
    for (const seg of s.title.split('/')) {
      if (!node.has(seg)) node.set(seg, new Map());
      node = node.get(seg) as Node;
    }
    for (const name of s.stories) node.set(name, new Map());
  }
  return root;
};

const overflows = (node: Node, path: string[] = []): string[] => [
  ...(node.size > MAX_CHILDREN
    ? [`${path.join('/') || '(root)'}: ${node.size}개 [${[...node.keys()].join(', ')}]`]
    : []),
  ...[...node].flatMap(([k, child]) => overflows(child, [...path, k])),
];

const specExists = (id: string): boolean =>
  readdirSync(SPECS, { recursive: true, encoding: 'utf8' }).some((f) => f.split(sep).pop()?.startsWith(`${id}--`));

describe('UI-001 Storybook 사이드바 트리', () => {
  it('ui_001_story_exports: 스토리 파일은 함수·글자·배열·수를 내보내지 않는다(이름 있는 내보내기는 모두 스토리가 된다) — 도우미는 따로 둔다', () => {
    const bad = [...storyFiles(ROOT), ...storyFiles(WEB_STORIES)].flatMap((f) =>
      [
        ...readFileSync(f, 'utf8').matchAll(/^export const (\w+)\s*(?::[^=]+)?=\s*(\(|async\b|function\b|[`'"[\d])/gm),
      ].map((m) => `${relative(ROOT, f)}: ${m[1]}`),
    );
    expect(bad).toEqual([]);
  });
  it(`ui_001_fan_out: 모든 단계의 자식이 ${MAX_CHILDREN}개 이하`, () => {
    expect(overflows(tree())).toEqual([]);
  });

  it('ui_001_folder_title: 파일 폴더와 사이드바 경로 접두가 일치', () => {
    const bad = all.filter((s) => {
      const prefix = PREFIX[s.file.split(sep)[0] as string];
      return !prefix || !s.title.startsWith(prefix);
    });
    expect(bad.map((s) => `${s.file} → ${s.title}`)).toEqual([]);
  });

  it('ui_001_app_review: App 스토리는 review 태그와 실재하는 명세 ID를 가진다', () => {
    const bad = all
      .filter((s) => s.title.startsWith('App/'))
      .filter((s) => !s.tags.includes('review') || !s.spec || !specExists(s.spec));
    expect(bad.map((s) => `${s.file} (tags=${s.tags.join(',')}, spec=${s.spec ?? '-'})`)).toEqual([]);
  });

  it('ui_001_every_app_group_has_error_story: App 기능 그룹마다 오류·빈 상태 스토리가 1개 이상', () => {
    const ROUGH = /실패|오류|비어|빈 |없음|없는|끊김|만료|부족|꺼짐|거부/;
    const groups = new Map<string, boolean>();
    for (const f of storyFiles(WEB_STORIES)) {
      const src = readFileSync(f, 'utf8');
      const group = src.match(/title:\s*'App\/([^/']+)/)?.[1];
      if (!group) continue;
      const names = [...src.matchAll(/^export const \w+ = \{\s*name:\s*'([^']+)'/gm)].map((m) => m[1] ?? '');
      groups.set(group, (groups.get(group) ?? false) || names.some((n) => ROUGH.test(n)));
    }
    expect(groups.size).toBeGreaterThanOrEqual(5);
    expect([...groups].filter(([, ok]) => !ok).map(([g]) => g)).toEqual([]);
  });

  it('ui_001_app_real_screen: App 스토리는 실제 web 화면 코드를 렌더한다', () => {
    const bad = storyFiles(WEB_STORIES).filter(
      (f) => !/from '\.\.\/(App|views\/\w+)\.vue'/.test(readFileSync(f, 'utf8')),
    );
    expect(bad).toEqual([]);
  });

  it('ui_001_component_dev: App 밖 스토리는 review 태그·명세 ID를 갖지 않는다', () => {
    const bad = all.filter((s) => !s.title.startsWith('App/') && (s.tags.includes('review') || s.spec));
    expect(bad.map((s) => s.file)).toEqual([]);
  });
});
