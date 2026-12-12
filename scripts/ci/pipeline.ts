// TEST-002 정본: CI 작업 정의. `.github/workflows/ci.yml`은 이 정의의 생성물(`pnpm ci:render`).
import { toYaml } from './yaml.ts';

type Os = 'ubuntu-latest' | 'windows-latest' | 'macos-latest';
type Step = { name?: string; if?: string; uses?: string; shell?: string; run?: string; with?: Record<string, string> };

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
const gh = (expr: string) => ['$', '{{ ', expr, ' }}'].join('');
const LOCK_HASH = gh("hashFiles('pnpm-lock.yaml')");

/** 모든 작업이 공유하는 준비 단계(Template Method): 체크아웃 → 도구 → 잠금 파일 캐시 → 설치. */
function prepare(job: Pick<Job, 'id' | 'extraCache'>): Step[] {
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
    id: 'e2e',
    needs: ['static'],
    timeout: 10,
    extraCache: ['~/.cache/ms-playwright'],
    matrix: Object.entries(E2E_GROUPS).map(([group, projects]) => ({
      os: 'ubuntu-latest',
      group,
      projects: projects.map((p) => `--project=${p}`).join(' '),
    })),
    run: [
      // UI-007 배치 검사는 한글 글꼴 폭에 의존한다. 러너에 없으면 대체 글리프로 넘친다.
      {
        run: 'pnpm exec playwright install --with-deps chromium && sudo apt-get install -y --no-install-recommends fonts-noto-cjk',
      },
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
