// 관심사별 스크린샷 하네스: `pnpm shot <관심사|스토리 id 일부> [--vp tablet,desktop] [--label before]`
// Storybook 스토리를 실제 폭에서 찍어 reports/shots/<관심사>/<라벨>/에 남긴다(가짜 host, GPU 불필요).
// 이 작업 폴더의 코드로 e2e용 정적 번들을 빌드해 빈 포트에 띄운다. 다른 체크아웃의 Storybook을 잘못 찍지 않게 SHOT_URL을 줄 때만 떠 있는 서버를 쓴다.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

/** 관심사 → 스토리 id 접두. 없는 이름은 id 일부로 그대로 찾는다. */
const CONCERNS: Record<string, string[]> = {
  home: ['app-방장-홈-생성--', 'app-방장-홈-만들기-폼--'],
};
const VIEWPORTS: Record<string, { width: number; height: number }> = {
  mobile: { width: 390, height: 844 },
  tablet: { width: 768, height: 1024 },
  'tablet-wide': { width: 1024, height: 768 },
  desktop: { width: 1280, height: 800 },
  laptop: { width: 1440, height: 900 },
  wide: { width: 1920, height: 1080 },
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    vp: { type: 'string', default: 'tablet,tablet-wide,desktop,wide' },
    label: { type: 'string', default: 'now' },
  },
});
const concern = positionals[0] ?? 'home';
const prefixes = CONCERNS[concern] ?? [concern];
const vps = values.vp.split(',').map((v) => {
  const s = VIEWPORTS[v];
  if (!s) throw new Error(`알 수 없는 viewport: ${v} (${Object.keys(VIEWPORTS).join(', ')})`);
  return [v, s] as const;
});

const reachable = (u: string) =>
  fetch(`${u}/index.json`).then(
    (r) => r.ok,
    () => false,
  );
const freePort = () =>
  new Promise<number>((done) => {
    const srv = createServer().listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as { port: number };
      srv.close(() => done(port));
    });
  });
let base = process.env.SHOT_URL ?? '';
let server: ChildProcess | undefined;
if (!base) {
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn('node', ['apps/web/e2e/support/storybook-static.ts', String(port)], { stdio: 'inherit' });
  for (let i = 0; i < 600 && !(await reachable(base)); i++) await new Promise((r) => setTimeout(r, 500));
}
try {
  const { entries } = (await (await fetch(`${base}/index.json`)).json()) as {
    entries: Record<string, { id: string; type: string }>;
  };
  const ids = Object.values(entries)
    .filter((e) => e.type === 'story' && prefixes.some((p) => e.id.startsWith(p) || e.id.includes(p)))
    .map((e) => e.id);
  if (!ids.length) throw new Error(`스토리 없음: ${concern}`);
  const out = `reports/shots/${concern}/${values.label}`;
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const [name, size] of vps) {
    const page = await browser.newPage({ viewport: size });
    for (const id of ids) {
      await page.goto(`${base}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
      await page.locator('#storybook-root > *').first().waitFor();
      await page.waitForLoadState('networkidle');
      await page.evaluate(async () => {
        await document.fonts.ready;
        for (const a of document.getAnimations())
          if (a.effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY) a.finish();
      });
      const file = `${out}/${id.split('--')[1]}-${name}.png`;
      await page.screenshot({ path: file });
      process.stdout.write(`${file}\n`);
    }
    await page.close();
  }
  await browser.close();
} finally {
  server?.kill();
}
