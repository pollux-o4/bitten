import type { Page } from '@playwright/test';

/** GAL-001 극한 값 시드: 갤러리가 받을 수 있는 가장 나쁜 목록들. 사진 파일은 크기만 맞춘 그라데이션 SVG. */
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 10, 12);
const P = [
  '안개 낀 숲길',
  'a ceramic teapot on a wooden table, soft daylight',
  '비 내린 네온 골목, 우산 든 사람',
  'lighthouse',
  '고양이',
];

type Seed = { prompt: string; t: number; width?: number; height?: number; model?: string };
const asset = (s: Seed, i: number) => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
  jobId: `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
  prompt: s.prompt,
  model: s.model ?? 'z-image-turbo',
  width: s.width ?? 1024,
  height: s.height ?? 1024,
  seed: i,
  createdAt: s.t,
  favorite: i % 7 === 0,
  location: 'library',
});
const seeds = (list: Seed[]) => list.map(asset);
/** 워크플로 JSON을 통째로 프롬프트에 붙여 넣은 경우: 수천 자, 줄바꿈·따옴표·긴 무공백 토큰. */
export const WORKFLOW_PROMPT = JSON.stringify(
  Object.fromEntries(
    Array.from({ length: 24 }, (_, i) => [
      String(i),
      {
        class_type: 'CreateBoundingBoxes',
        inputs: { desc: `A knight in moss-covered armour, line ${i}\n"ALL THAT FADES"`, palette: [] },
      },
    ]),
  ),
);
const at = (i: number) => P[i % P.length] as string;

export const SCENARIOS = {
  empty: () => [],
  one: () => seeds([{ prompt: at(0), t: NOW }]),
  many: () =>
    seeds(Array.from({ length: 400 }, (_, i) => ({ prompt: at(i), t: NOW - Math.floor(i / 7) * DAY * 1.3 - i }))),
  bigStack: () =>
    seeds([...Array.from({ length: 120 }, (_, i) => ({ prompt: at(1), t: NOW - i })), { prompt: at(0), t: NOW - DAY }]),
  longText: () =>
    seeds(
      Array.from({ length: 12 }, (_, i) => ({
        prompt: i % 2 ? 'x'.repeat(2000) : '아주 긴 프롬프트 문장, 시네마틱, 필름 그레인, '.repeat(80),
        t: NOW - i,
        model: 'very-long-model-name-without-any-breaks-'.repeat(4),
      })),
    ),
  workflowPrompt: () =>
    seeds([
      { prompt: WORKFLOW_PROMPT, t: NOW, model: 'very-long-model-name-without-any-breaks-'.repeat(4) },
      { prompt: 'x'.repeat(3000), t: NOW - 1, width: 4096, height: 256 },
      { prompt: at(0), t: NOW - 2, width: 256, height: 4096 },
    ]),
  aspect: () =>
    seeds([
      { prompt: at(0), t: NOW, width: 512, height: 2048 },
      { prompt: at(1), t: NOW - 1, width: 2048, height: 512 },
      { prompt: at(3), t: NOW - DAY * 40 },
      { prompt: at(4), t: NOW - DAY * 400 },
    ]),
} as const;
export type Scenario = keyof typeof SCENARIOS;

/** 갤러리 목록·파일 요청을 시드로 바꾼다(host 데이터는 건드리지 않는다). */
export async function seedGallery(page: Page, scenario: Scenario) {
  const list = SCENARIOS[scenario]();
  await page.route(/\/api\/assets\?location=library/, (r) => r.fulfill({ json: list }));
  await page.route(/\/api\/assets\?location=(trash|vault)/, (r) => r.fulfill({ json: [] }));
  await page.route(/\/api\/assets\/00000000-[^/]+\/file/, (r) => {
    const id = /assets\/([^/]+)/.exec(r.request().url())?.[1] ?? '';
    const a = list.find((x) => x.id === id);
    const hue = (Number.parseInt(id.slice(-4), 10) * 47) % 360;
    r.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${a?.width ?? 1} ${a?.height ?? 1}"><rect width="100%" height="100%" fill="hsl(${hue} 40% 40%)"/></svg>`,
    });
  });
}

/** 지금까지 쌓인 레이아웃 이동 합(CLS 근사). addInitScript로 관찰을 미리 건다. */
export const watchShift = (page: Page) =>
  page.addInitScript(() => {
    const w = window as Window & { __shift?: number };
    w.__shift = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.__shift = (w.__shift ?? 0) + (e as PerformanceEntry & { value: number }).value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
export const takeShift = (page: Page) =>
  page.evaluate(() => {
    const w = window as Window & { __shift?: number };
    const v = w.__shift ?? 0;
    w.__shift = 0;
    return v;
  });
