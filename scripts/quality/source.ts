// 검사 규칙이 공유하는 저장소 읽기. 파일 목록은 git 한 번, 내용은 파일당 한 번만 읽는다.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const TEST = /\.(test|spec)\.ts$|^apps\/[^/]+\/src-tauri\/tests\/.+\.rs$/;
const STORY = /\.stories\.ts$|\/stories\//;

let listed: string[] | undefined;
/** 추적·새 파일(무시 규칙 적용) 전체. 지운 파일은 뺀다. */
export const all = (): string[] => {
  listed ??= execFileSync(
    'git',
    ['ls-files', '-co', '--exclude-standard', '--', 'apps', 'packages', 'docs', 'plan', 'scripts'],
    {
      encoding: 'utf8',
    },
  )
    .split('\n')
    .filter((f) => f && existsSync(f));
  return listed;
};

const cache = new Map<string, string>();
export const read = (file: string): string => {
  let text = cache.get(file);
  if (text === undefined) {
    text = readFileSync(file, 'utf8');
    cache.set(file, text);
  }
  return text;
};

export type Filter = { under: readonly string[]; ext: RegExp; skip?: RegExp };
/** 제품 소스: 테스트·스토리 제외. */
export const sources = ({ under, ext, skip }: Filter): string[] =>
  all().filter(
    (f) => under.some((d) => f.startsWith(d)) && ext.test(f) && !TEST.test(f) && !STORY.test(f) && !skip?.test(f),
  );
const tests = (): string[] =>
  all()
    .filter((f) => f.startsWith('apps/') || f.startsWith('packages/') || f.startsWith('scripts/'))
    .filter((f) => TEST.test(f));
/** Playwright e2e spec. */
export const e2eSpecs = (): string[] => all().filter((f) => /^apps\/web\/e2e\/.+\.spec\.ts$/.test(f));
export const plans = (): string[] => all().filter((f) => /^plan\/goal-[^/]+\/m\d+-.+\.md$/.test(f));
export const specs = (): string[] => all().filter((f) => /^docs\/specs\/.+\.md$/.test(f));
export const stories = (): string[] => all().filter((f) => /\.stories\.ts$/.test(f));
let paths: Set<string> | undefined;
/** Storybook 제목과 그 상위 경로 전체(`App/홈/초대` → `App`·`App/홈`·`App/홈/초대`), 스토리는 `제목 › 이름`. 화면 존재 확인의 정본. */
export const storyPaths = (): Set<string> =>
  (paths ??= new Set(
    stories().flatMap((f) => {
      const text = read(f);
      const title = text.match(/title: '([^']+)'/)?.[1] ?? '';
      const names = [...text.matchAll(/^export const \w+ = \{\s*name:\s*'([^']+)'/gm)].map(
        ([, n]) => `${title} › ${n}`,
      );
      return [...title.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/')), ...names];
    }),
  ));
export const decisions = (): string[] => all().filter((f) => /^docs\/decisions\/.+\.md$/.test(f));

let text: string | undefined;
/** 테스트 소스 전체를 이은 문자열(테스트 이름 존재 확인용). */
export const testText = (): string => {
  text ??= tests().map(read).join('\n');
  return text;
};

let names: string[] | undefined;
/** 테스트 이름으로 쓰인 `gen_001_…` 꼴 식별자(따옴표로 시작하거나 Rust `fn` 이름). 한 번만 훑는다. */
export const testNames = (): string[] => {
  names ??= [...new Set([...testText().matchAll(/(?:['"`]|\bfn )([a-z]+_\d{3}\w*)/g)].map(([, n]) => n ?? ''))];
  return names;
};

let ids: Set<string> | undefined;
/** 테스트가 검증하는 명세 ID: `gen_001` 접두 이름, 또는 Gherkin `loadFeature('…/GEN-001.feature')`. 조회 O(1). */
export const testedSpecIds = (): Set<string> => {
  const t = testText();
  ids ??= new Set([
    ...[...t.matchAll(/\b([a-z]+)_(\d{3})/g)].map(([, a, n]) => `${a?.toUpperCase()}-${n}`),
    ...[...t.matchAll(/loadFeature\('[^']*\/([A-Z]+-\d{3})\.feature'\)/g)].map(([, id]) => id ?? ''),
  ]);
  return ids;
};

/** 블록 주석과 줄 전체 주석만 지운다(문자열 안 `//`은 남김). */
export const stripComments = (s: string): string =>
  s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

/** git grep. 일치 없음(종료 코드 1)은 빈 목록. */
export const gitGrep = (args: readonly string[]): string[] => {
  try {
    return execFileSync('git', ['grep', ...args], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .filter(Boolean);
  } catch (err) {
    if ((err as { status?: number }).status === 1) return [];
    throw err;
  }
};
