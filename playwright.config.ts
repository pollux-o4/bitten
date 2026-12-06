import { defineConfig, devices } from '@playwright/test';

// 다른 로컬 앱과 섞이지 않도록 전용 포트를 쓰고, 이미 떠 있는 서버는 재사용하지 않는다.
const port = Number(process.env.BITTEN_E2E_PORT ?? 5311);
const url = `http://127.0.0.1:${port}`;

// AGENTS.md: 데스크톱·모바일 뷰포트 둘 다, 격리 브라우저.
export default defineConfig({
  testDir: 'apps/web/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: url, trace: 'on-first-retry' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `BITTEN_WEB_PORT=${port} pnpm --filter @bitten/web dev`,
    url,
    reuseExistingServer: false,
  },
});
