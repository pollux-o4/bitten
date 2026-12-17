import { defineConfig, devices } from '@playwright/test';

// 다른 로컬 앱과 섞이지 않도록 전용 포트를 쓰고, 이미 떠 있는 서버는 재사용하지 않는다.
const port = Number(process.env.BITTEN_E2E_PORT ?? 5311);
const url = `http://127.0.0.1:${port}`;
const hostPort = port + 1;
/** HOST-004: 연결 성공 e2e가 실제 host로 등록할 가짜 ComfyUI(first-connection.spec이 같은 규칙으로 고른다). */
const fakeComfyPort = port + 2;
/** UI-007: 모든 스토리의 깨짐을 잴 Storybook(stories-layout.spec이 같은 규칙으로 고른다). */
const storybookPort = port + 3;
const data = `${process.env.TMPDIR ?? '/tmp'}/bitten-e2e-${Date.now()}`;

// AGENTS.md: 데스크톱·모바일 뷰포트 둘 다, 격리 브라우저. 모바일은 화면 폭·터치에 따라 결과가 달라지는 @layout 테스트만 다시 돈다.
export default defineConfig({
  testDir: 'apps/web/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // TEST-001: 재시도로 불안정을 가리지 않고, 멈춘 실행은 끊는다.
  retries: 0,
  timeout: 30_000,
  globalTimeout: 180_000,
  // TEST-003: 결과는 늘 JSON으로도 남겨 부채 장부(`pnpm debt`)가 다시 돌리지 않고 읽는다.
  reporter: [[process.env.CI ? 'github' : 'list'], ['json', { outputFile: 'reports/e2e/last.json' }]],
  use: {
    baseURL: url,
    // UI-011: 화면 언어는 브라우저 언어를 따른다. 기본 검사는 한국어로 고정하고 영어는 따로 돈다.
    locale: 'ko-KR',
    trace: 'retain-on-failure',
    // 빌드 번들은 서비스 워커를 등록한다. 캐시가 검사 사이에 끼지 않게 막는다(설치·갱신 검사는 단위 테스트 몫).
    serviceWorkers: 'block',
    // UI-002: 접속 직후 뜨는 설치 안내는 다른 화면 검사를 가리므로 끈다.
    storageState: {
      cookies: [],
      origins: [{ origin: url, localStorage: [{ name: 'bitten-install-guide', value: 'never' }] }],
    },
  },
  projects: [
    // 가장 긴 UI-007 스토리 검사를 먼저 배정한다(설정 순서 = 배정 순서): 끝에 몰려 꼬리 시간을 늘리지 않게.
    { name: 'stories', use: { ...devices['Desktop Chrome'] }, testMatch: /stories-layout\.spec/ },
    // @global: 공유 호스트 전체를 바꾸는 테스트(휴지통 비우기 등)는 다른 테스트가 끝난 뒤 따로 돈다.
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'] },
      grepInvert: /@global/,
      testIgnore: /stories-layout\.spec/,
    },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, grep: /@layout/, grepInvert: /@global/ },
    {
      name: 'global',
      use: { ...devices['Desktop Chrome'] },
      grep: /@global/,
      // 모두 같은 host 상태(함께 쓰기 켜기·끄기 등)를 바꾸므로 서로 겹치지 않게 한 줄로 돈다.
      workers: 1,
      // 스토리 검사는 공유 host를 쓰지 않으므로 기다리지 않는다(TEST-002 e2e 묶음 분리).
      dependencies: ['desktop', 'mobile'],
    },
  ],
  // 가짜 엔진(GPU 불필요) + 임시 데이터 폴더로 host를 띄운다(AGENTS.md 테스트 격리).
  webServer: [
    {
      command: `node apps/web/e2e/support/fake-comfy.ts ${fakeComfyPort}`,
      url: `http://127.0.0.1:${fakeComfyPort}/system_stats`,
      reuseExistingServer: false,
    },
    {
      command: `BITTEN_FAKE=1 BITTEN_ENGINES= BITTEN_MODEL_DIRS= BITTEN_PORT=${hostPort} BITTEN_DATA_DIR=${data} pnpm --filter @bitten/host start`,
      url: `http://127.0.0.1:${hostPort}/api/health`,
      reuseExistingServer: false,
    },
    {
      command: `node apps/web/e2e/support/web-static.ts ${port} http://127.0.0.1:${hostPort}`,
      url,
      reuseExistingServer: false,
    },
    {
      command: `node apps/web/e2e/support/storybook-static.ts ${storybookPort}`,
      url: `http://127.0.0.1:${storybookPort}/index.json`,
      reuseExistingServer: false,
    },
  ],
});
