// DESK-002 정본: 3OS 데스크톱 릴리스 패키징 워크플로. `.github/workflows/release.yml`은 생성물(`pnpm ci:render`).
import { gh, prepare, type Step } from './pipeline.ts';
import { toYaml } from './yaml.ts';

export const RELEASE_MATRIX = [
  { os: 'windows-latest', target: 'x86_64-pc-windows-msvc' },
  { os: 'macos-latest', target: 'aarch64-apple-darwin' },
  { os: 'ubuntu-22.04', target: 'x86_64-unknown-linux-gnu' },
] as const;

export const SIGNING_SECRETS = [
  'TAURI_SIGNING_PRIVATE_KEY',
  'TAURI_SIGNING_PRIVATE_KEY_PASSWORD',
  'APPLE_CERTIFICATE',
  'APPLE_CERTIFICATE_PASSWORD',
  'APPLE_SIGNING_IDENTITY',
  'APPLE_ID',
  'APPLE_PASSWORD',
  'APPLE_TEAM_ID',
  'WINDOWS_CERTIFICATE',
  'WINDOWS_CERTIFICATE_PASSWORD',
] as const;

/** 3OS 데스크톱 릴리스 패키징 워크플로 생성(초안 릴리스 + updater latest.json). */
export function renderRelease(): string {
  const env: Record<string, string> = {
    GITHUB_TOKEN: gh('secrets.GITHUB_TOKEN'),
    ...Object.fromEntries(SIGNING_SECRETS.map((name) => [name, gh(`secrets.${name}`)])),
  };

  const steps: Step[] = [
    ...prepare({ id: 'release' }),
    {
      if: "runner.os == 'Linux'",
      run: 'sudo apt-get update && sudo apt-get install -y libwebkit2gtk-4.1-dev librsvg2-dev',
    },
    {
      uses: 'tauri-apps/tauri-action@v0',
      env,
      with: {
        projectPath: 'apps/desktop',
        tagName: 'v__VERSION__',
        releaseName: 'bitten v__VERSION__',
        releaseDraft: true,
        includeUpdaterJson: true,
        args: `--target ${gh('matrix.target')}`,
      },
    },
  ];

  const body = {
    name: 'release',
    on: {
      push: { tags: ['v*'] },
      workflow_dispatch: null,
    },
    permissions: { contents: 'write' },
    jobs: {
      release: {
        strategy: {
          'fail-fast': false,
          matrix: { include: RELEASE_MATRIX.map((entry) => ({ ...entry })) },
        },
        'runs-on': gh('matrix.os'),
        'timeout-minutes': 45,
        steps,
      },
    },
  };

  return `# 생성 파일: 직접 수정 금지. 정본은 scripts/ci/release.ts (\`pnpm ci:render\`, DESK-002).\n${toYaml(body)}`;
}
