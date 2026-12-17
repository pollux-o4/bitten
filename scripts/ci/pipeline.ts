// TEST-002 정본: CI 작업 정의. `.github/workflows/ci.yml`은 이 정의의 생성물(`pnpm ci:render`).
import { toYaml } from './yaml.ts';

type Os = 'ubuntu-latest' | 'windows-latest' | 'macos-latest';
export type Step = {
  name?: string;
  if?: string;
  uses?: string;
  shell?: string;
  run?: string;
  with?: Record<string, string | boolean>;
  env?: Record<string, string>;
};

export interface Job {
  /** 작업 하나 = 관심사 하나. */
  id: 'static' | 'unit' | 'e2e';
  needs: Job['id'][];
  /** 실측 p95의 약 2배(분). */
  timeout: number;
  /** 행렬 축 하나: 이름 → 각 칸의 값. */
  matrix?: { os: Os; [key: string]: string }[];
  /** 잠금 파일 캐시에 함께 담을 경로(예: 브라우저). */
  extraCache?: string[];
  steps: Step[];
}

/** GitHub Actions 식 `${{ … }}`(한 곳에서만 만든다). */
export const gh = (expr: string) => ['$', '{{ ', expr, ' }}'].join('');
const LOCK_HASH = gh("hashFiles('pnpm-lock.yaml')");

/** 모든 작업이 공유하는 준비 단계(Template Method): 체크아웃 → 도구 → 잠금 파일 캐시 → 설치. */
export function prepare(job: { id: string; extraCache?: string[] }): Step[] {
  return [
    { uses: 'actions/checkout@v4' },
    // mise-action이 도구 압축을 풀 때 unzip을 찾는다. 윈도 러너에는 없다.
    { if: "runner.os == 'Windows'", run: 'choco install unzip -y' },
    { uses: 'jdx/mise-action@v2' },
    { shell: 'bash', run: 'echo "PNPM_STORE=$(pnpm store path)" >> "$GITHUB_ENV"' },
    {
      uses: 'actions/cache@v4',
      with: {
        path: [gh('env.PNPM_STORE'), ...(job.extraCache ?? [])].join('\n'),
        key: `${job.id}-${gh('runner.os')}-${LOCK_HASH}`,
        'restore-keys': `${job.id}-${gh('runner.os')}-`,
      },
    },
    { run: 'pnpm install --frozen-lockfile --prefer-offline' },
  ];
}

/** e2e 묶음: Playwright 프로젝트를 관심사별로 나눈다. 가장 긴 UI-007(stories)을 따로 둬 재실행 단위를 줄인다. */
export const E2E_GROUPS: Record<string, string[]> = {
  stories: ['stories'],
  app: ['desktop', 'mobile', 'global'],
};
/** 묶음이 시간 상한에 닿으면 상한을 올리지 않고 샤드로 나눈다(TEST-002). 없으면 1. */
const E2E_SHARDS: Record<string, number> = { stories: 3 }; // UI-011 영어 축으로 1.5배

const job = (j: Omit<Job, 'steps'> & { run: Step[] }): Job => ({ ...j, steps: [...prepare(j), ...j.run] });

export const PIPELINE: Job[] = [
  job({ id: 'static', needs: [], timeout: 5, run: [{ run: 'pnpm static' }] }),
  job({
    id: 'unit',
    needs: ['static'],
    timeout: 10,
    // 리눅스는 커버리지 기준까지, 나머지 OS는 동작만 본다(CFG-001).
    matrix: [
      { os: 'ubuntu-latest', test: 'test:coverage' },
      { os: 'windows-latest', test: 'test' },
      { os: 'macos-latest', test: 'test' },
    ],
    run: [{ run: `pnpm ${gh('matrix.test')}` }],
  }),
  job({
    id: 'desktop',
    needs: ['static'],
    timeout: 15,
    // DESK-001: Tauri가 리눅스에서 webkit2gtk를 링크한다.
    run: [
      { run: 'sudo apt-get update && sudo apt-get install -y libwebkit2gtk-4.1-dev librsvg2-dev' },
      { run: 'pnpm test:desktop' },
    ],
  }),
  job({
    id: 'e2e',
    needs: ['static'],
    timeout: 10,
    extraCache: ['~/.cache/ms-playwright'],
    matrix: Object.entries(E2E_GROUPS).flatMap(([group, projects]) => {
      const n = E2E_SHARDS[group] ?? 1;
      const base = projects.map((p) => `--project=${p}`).join(' ');
      return Array.from({ length: n }, (_, i) => ({
        os: 'ubuntu-latest' as const,
        group: n > 1 ? `${group}-${i + 1}` : group,
        projects: n > 1 ? `${base} --shard=${i + 1}/${n}` : base,
      }));
    }),
    run: [
      // 한글 서체는 앱에 동봉(Pretendard)해 러너 글꼴에 기대지 않는다(UI-007).
      { run: 'pnpm exec playwright install --with-deps chromium' },
      { run: `pnpm e2e ${gh('matrix.projects')}` },
      {
        if: 'failure()',
        uses: 'actions/upload-artifact@v4',
        with: { name: `e2e-${gh('matrix.group')}`, path: 'test-results', 'retention-days': '7' },
      },
    ],
  }),
];

/** 작업 정의 → GitHub Actions 워크플로. */
export function renderWorkflow(jobs: Job[] = PIPELINE): string {
  const body = {
    name: 'ci',
    on: { pull_request: null, push: { branches: ['main', 'dev'] } },
    permissions: { contents: 'read' },
    concurrency: { group: `ci-${gh('github.ref')}`, 'cancel-in-progress': true },
    jobs: Object.fromEntries(
      jobs.map((j) => [
        j.id,
        {
          ...(j.needs.length ? { needs: j.needs } : {}),
          ...(j.matrix ? { strategy: { 'fail-fast': false, matrix: { include: j.matrix } } } : {}),
          'runs-on': j.matrix ? gh('matrix.os') : 'ubuntu-latest',
          'timeout-minutes': j.timeout,
          steps: j.steps,
        },
      ]),
    ),
  };
  return `# 생성 파일: 직접 수정 금지. 정본은 scripts/ci/pipeline.ts (\`pnpm ci:render\`, TEST-002).\n${toYaml(body)}`;
}
