import { expect, type Page, type Request, test } from '@playwright/test';
import { layoutFaults } from './support/layout-probe';

// UI-007: Storybook의 모든 화면·부품을 실제 폭에서, 보통 값과 가장 긴 값으로 띄워 깨짐을 잡는다.
// 목록은 Storybook에서 읽으므로 새 스토리는 저절로 검사 대상이 된다(빠진 화면은 UI-001이 막는다).
const STORYBOOK = `http://127.0.0.1:${Number(process.env.BITTEN_E2E_PORT ?? 5311) + 3}`;
const WIDTHS = [320, 390, 768, 1280];
const GROUPS = 8;

type Story = { id: string; type: string; title: string };
const stories = async (page: Page) => {
  const { entries } = (await (await page.request.get(`${STORYBOOK}/index.json`)).json()) as {
    entries: Record<string, Story>;
  };
  return Object.values(entries).filter((s) => s.type === 'story' && !s.title.startsWith('Foundations'));
};

async function open(page: Page, id: string) {
  // networkidle은 요청이 끝난 뒤에도 500ms를 더 기다려 스토리마다 고정 비용이 된다. 남은 요청 수가 0이 되는 순간을 직접 잰다.
  // 요청 단위로 센다: 끝남·실패가 같은 요청에 둘 다 와도, 듣기 전에 시작한 요청이 끝나도 음수가 되지 않는다.
  const pending = new Set<Request>();
  const up = (r: Request) => pending.add(r);
  const down = (r: Request) => pending.delete(r);
  page.on('request', up);
  page.on('requestfinished', down);
  page.on('requestfailed', down);
  await page.goto(`${STORYBOOK}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
  // body로 옮겨 그리는(Teleport) 시트는 root 밖에 붙는다.
  await page.locator('#storybook-root > *, [role=dialog]').first().waitFor({ state: 'attached' });
  await expect.poll(() => pending.size, { intervals: [20] }).toBe(0);
  page.off('request', up);
  page.off('requestfinished', down);
  page.off('requestfailed', down);
}
/** 끝이 있는 전환을 끝 상태로 건너뛰고 글꼴이 그려진 자리에서 잰다(기다리지 않으므로 전환 길이와 무관). */
const settle = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    for (const a of document.getAnimations())
      if (a.effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY) a.finish();
    await new Promise((r) => requestAnimationFrame(r));
  });

// 헤드리스는 스크롤 막대를 숨긴다. 막대가 폭을 깎는 어긋남도 보이게 켠다.
test.use({
  launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] },
});

// UI-011: 기준(보통 값·한국어)과 가장 나쁜 경우(긴 값·영어, 영어가 대개 더 길다) 두 번만 연다.
// 여는 횟수가 시간의 대부분이라 축마다 따로 돌리지 않는다(TEST-001).
const RUNS = [
  { data: 'normal', lang: 'ko' },
  { data: 'long', lang: 'en' },
] as const;

for (const { data, lang } of RUNS)
  for (let g = 0; g < GROUPS; g++)
    test(`ui_007_layout ${data} ${lang} ${g + 1}/${GROUPS}`, async ({ page, context }) => {
      await context.addCookies([{ name: 'bitten-data', value: data, url: STORYBOOK }]);
      await context.addInitScript((l) => localStorage.setItem('bitten-locale', l), lang);
      // 부품 스토리는 값이 고정이라 가장 나쁜 경우는 화면(App)에서만 달라진다.
      const all = (await stories(page)).filter((s) => data === 'normal' || s.title.startsWith('App'));
      expect(all.length).toBeGreaterThan(GROUPS);
      const mine = all.filter((_, i) => i % GROUPS === g);
      // 스토리가 늘어도 조각 수는 고정이라, 시간 예산을 맡은 스토리 수(× 폭 4개)에 비례시킨다.
      test.setTimeout(Math.max(30_000, mine.length * WIDTHS.length * 1_500));
      const found: string[] = [];
      for (const { id } of mine) {
        await page.setViewportSize({ width: WIDTHS[0] as number, height: 800 });
        await open(page, id);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          await settle(page);
          found.push(...(await layoutFaults(page)).map((f) => `${id} @${width} · ${f}`));
        }
      }
      expect(found).toEqual([]);
    });
