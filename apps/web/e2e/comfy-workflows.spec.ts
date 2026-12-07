// WF-001 화면 검사: 내보낸 UI 워크플로를 실제 ComfyUI 프런트엔드에 불러와 렌더 크기 기준으로 겹침·그룹 이탈을 잰다.
// 실행: BITTEN_COMFY_URL=http://127.0.0.1:18188 pnpm e2e comfy-workflows --project desktop (먼저 pnpm workflows:export)
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const engine = process.env.BITTEN_COMFY_URL;
const dir = join(import.meta.dirname, '../../../packages/comfy/workflows/ui');
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

test.skip(!engine, 'BITTEN_COMFY_URL이 없으면 건너뛴다');
test.skip(({ isMobile }) => isMobile, '엔진 화면은 데스크톱만');

for (const file of files)
  test(`wf_001_${file.replace('.json', '')}_renders_in_comfyui_without_overlap`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(engine ?? '');
    await page.waitForFunction(() => (window as never as { app?: { graph?: unknown } }).app?.graph);
    const wf = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    const r = await page.evaluate(async (data) => {
      type Box = [number, number, number, number];
      type N = { title: string; type?: string; getBounding(): Box };
      type G = { _bounding: Box };
      const app = (
        window as never as {
          app: { graph: { _nodes: N[]; _groups: G[] }; loadGraphData(...a: unknown[]): Promise<void> };
        }
      ).app;
      await app.loadGraphData(data, true, true, 'check');
      const ns = app.graph._nodes.map((n) => ({ t: n.title, b: n.getBounding(), known: !!n.type }));
      const hit = (a: Box, b: Box) =>
        a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
      const inside = (a: Box, g: Box) =>
        a[0] >= g[0] && a[1] >= g[1] && a[0] + a[2] <= g[0] + g[2] && a[1] + a[3] <= g[1] + g[3];
      const overlaps = ns.flatMap((a, i) =>
        ns
          .slice(i + 1)
          .filter((b) => hit(a.b, b.b))
          .map((b) => `${a.t}×${b.t}`),
      );
      const outside = ns.filter((n) => !app.graph._groups.some((g) => inside(n.b, g._bounding))).map((n) => n.t);
      return { count: ns.length, unknown: ns.filter((n) => !n.known).length, overlaps, outside };
    }, wf);
    expect(r.count).toBeGreaterThan(0);
    expect(r.unknown).toBe(0);
    expect(r.overlaps).toEqual([]);
    expect(r.outside).toEqual([]);
    expect(errors).toEqual([]);
  });
