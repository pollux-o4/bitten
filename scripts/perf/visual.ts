import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { withServers } from './harness.ts';

const OUT_BASE = '/tmp/bitten-perf-visual';
const mode = process.argv[2] ?? 'save';
const label = process.argv[3] ?? 'before';

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
] as const;

const ROUTES = [
  { name: 'home', hash: '' },
  { name: 'gallery', hash: '#gallery' },
  { name: 'settings', hash: '#settings' },
] as const;

const captureAll = async (targetDir: string): Promise<string[]> => {
  mkdirSync(targetDir, { recursive: true });
  return withServers('bitten-vis-', async ({ webUrl }) => {
    const browser = await chromium.launch();
    const files: string[] = [];
    const storageState = {
      cookies: [],
      origins: [{ origin: webUrl, localStorage: [{ name: 'bitten-install-guide', value: 'never' }] }],
    };

    try {
      for (const vp of VIEWPORTS) {
        const ctx = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          locale: 'ko-KR',
          serviceWorkers: 'block',
          storageState,
        });
        const page = await ctx.newPage();
        await page.addInitScript(() => {
          const fixed = Date.UTC(2026, 11, 18, 12, 0, 0);
          Date.now = () => fixed;
        });
        for (const rt of ROUTES) {
          await page.goto(`${webUrl}/${rt.hash}`, { waitUntil: 'networkidle' });
          await page.waitForTimeout(300);
          const name = `${vp.name}-${rt.name}.png`;
          const buf = await page.screenshot({ animations: 'disabled' });
          writeFileSync(join(targetDir, name), buf);
          files.push(name);
        }
        await ctx.close();
      }
    } finally {
      await browser.close();
    }
    return files;
  });
};

const compareDirs = async (baseDir: string, curDir: string, files: string[]) => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const results: Record<string, { totalPixels: number; diffPixels: number; diffPercent: number }> = {};
    for (const file of files) {
      const a = readFileSync(join(baseDir, file)).toString('base64');
      const b = readFileSync(join(curDir, file)).toString('base64');
      const res = await page.evaluate(
        async ({ imgA, imgB }) => {
          const load = (src: string) =>
            new Promise<HTMLImageElement>((ok, fail) => {
              const img = new Image();
              img.onload = () => ok(img);
              img.onerror = fail;
              img.src = `data:image/png;base64,${src}`;
            });
          const [elA, elB] = await Promise.all([load(imgA), load(imgB)]);
          const w = Math.max(elA.width, elB.width);
          const h = Math.max(elA.height, elB.height);
          const draw = (el: HTMLImageElement) => {
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const g = c.getContext('2d');
            if (!g) throw new Error('no 2d context');
            g.drawImage(el, 0, 0);
            return g.getImageData(0, 0, w, h).data;
          };
          const dA = draw(elA);
          const dB = draw(elB);
          let diff = 0;
          const differs = (idx: number) =>
            [0, 1, 2, 3].some((k) => Math.abs((dA[idx + k] ?? 0) - (dB[idx + k] ?? 0)) > 2);
          for (let i = 0; i < dA.length; i += 4) {
            if (differs(i)) diff++;
          }
          const total = w * h;
          return { totalPixels: total, diffPixels: diff, diffPercent: Math.round((diff / total) * 10000) / 100 };
        },
        { imgA: a, imgB: b },
      );
      results[file] = res;
    }
    return results;
  } finally {
    await browser.close();
  }
};

if (mode === 'save') {
  const dir = join(OUT_BASE, label);
  const files = await captureAll(dir);
  process.stdout.write(`${JSON.stringify({ mode: 'save', dir, files }, null, 2)}\n`);
} else {
  const baseDir = join(OUT_BASE, label);
  const curDir = join(OUT_BASE, 'after');
  const files = await captureAll(curDir);
  const diff = await compareDirs(baseDir, curDir, files);
  process.stdout.write(`${JSON.stringify({ mode: 'compare', baseDir, curDir, diff }, null, 2)}\n`);
}
