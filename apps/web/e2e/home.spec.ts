import { expect, test } from '@playwright/test';
import { expectTab } from './support/nav';
import { seedJob } from './support/seed-job';

test('홈 셸이 탭 바·엔진 상태와 함께 뜬다', { tag: '@layout' }, async ({ page }) => {
  await page.goto('/');
  await expectTab(page, '홈');
  await expect(page.getByRole('navigation', { name: '주요 화면' })).toBeVisible();
  await expect(page.getByRole('button', { name: '홈' })).toHaveAttribute('aria-current', 'page');
  // HOST-001: 켜진 엔진의 VRAM이 홈 상태 타일에 보인다(가짜 엔진 이름은 fake).
  await expect(page.getByText('VRAM · fake', { exact: true }).first()).toBeVisible();
});

// job_002_stop: 생성 중 결과 칸의 ■ 를 누르면 취소 요청이 가고 칸이 빠진다(desktop·mobile 같은 자리)
test('job_002_stop 홈에서 생성 중 작업을 멈춘다', { tag: '@layout' }, async ({ page, request }) => {
  const prompt = `멈춤 ${test.info().project.name} ${Date.now()}`;
  let stopped = false;
  await page.route('**/api/jobs/*/events', () => {});
  await page.route('**/api/events', (route) => route.abort());
  await page.route('**/api/jobs', async (route) => {
    const res = await route.fetch();
    const jobs = (await res.json()) as { prompt?: string; status: string }[];
    const mine = jobs.filter((j) => j.prompt === prompt);
    await route.fulfill({
      response: res,
      json: stopped ? [] : mine.map((j) => ({ ...j, status: 'running', progress: 0.3 })),
    });
  });
  await page.route('**/api/jobs/*/cancellations', async (route) => {
    stopped = true;
    const res = await route.fetch();
    await route.fulfill({ response: res });
  });
  await page.clock.install();
  await page.goto('/#home');
  await seedJob(request, prompt);
  const stop = page.getByTestId('job-stop');
  // 스트림을 막았으므로 목록 폴링으로 안다: 시계를 앞당기며 기다린다(부하로 첫 폴링이 시드보다 먼저 와도).
  const tick = (want: boolean) =>
    expect
      .poll(async () => {
        await page.clock.fastForward(4_000);
        return stop.isVisible();
      })
      .toBe(want);
  await tick(true);
  await expect(stop).toHaveAccessibleName('생성 멈추기');
  await stop.click();
  await tick(false);
  expect(stopped).toBe(true);
  await page.unrouteAll({ behavior: 'ignoreErrors' }); // 시계를 앞당긴 폴링이 테스트 끝과 겹친다
});
