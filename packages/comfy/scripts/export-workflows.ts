// WF-001: 프리셋·작업 그래프를 ComfyUI UI 워크플로로 내보낸다.
// 사용: pnpm workflows:export --engine <ComfyUI URL> [--install]   (또는 BITTEN_COMFY_URL)
//   --install: 엔진 사용자 워크플로 workflows/bitten/<id>.json에 덮어쓴다.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { toWorkflow } from '../src/layout.ts';
import type { ObjectInfo } from '../src/object-info.ts';
import { TASKS } from '../src/tasks.ts';
import { MODEL_PRESETS } from '../src/templates.ts';

const { values } = parseArgs({
  options: {
    engine: { type: 'string', default: process.env.BITTEN_COMFY_URL },
    install: { type: 'boolean', default: false },
  },
});
if (!values.engine) {
  console.error('ComfyUI 주소가 필요하다: --engine <URL> 또는 BITTEN_COMFY_URL (CFG-001)');
  process.exit(1);
}
const engine = values.engine.replace(/\/$/, '');
const info = (await (await fetch(`${engine}/object_info`)).json()) as ObjectInfo;

const sample = { prompt: '', seed: 1, width: 832, height: 1216, prefix: 'bitten' };
const image = (name: string) => ({ name, width: 832, height: 1216 });
const graphs: [string, Record<string, unknown>][] = [
  ...Object.entries(MODEL_PRESETS).map(
    ([id, p]) => [`t2i-${id}`, p.build({ ...sample, prompt: 'a fox', batch: 1 })] as [string, Record<string, unknown>],
  ),
  ...Object.entries(TASKS).map(
    ([id, t]) =>
      [id, t.build({ ...sample, source: image('source.png'), reference: image('reference.png') })] as [
        string,
        Record<string, unknown>,
      ],
  ),
];

const dir = join(import.meta.dirname, '..', 'workflows', 'ui');
await mkdir(dir, { recursive: true });
for (const [id, g] of graphs) {
  const json = `${JSON.stringify(toWorkflow(g as never, info, { name: id }), null, 2)}\n`;
  await writeFile(join(dir, `${id}.json`), json);
  if (values.install) {
    const res = await fetch(
      `${engine}/api/userdata/${encodeURIComponent(`workflows/bitten/${id}.json`)}?overwrite=true`,
      {
        method: 'POST',
        body: json,
      },
    );
    if (!res.ok) throw new Error(`${id} 설치 실패: ${res.status}`);
  }
  process.stdout.write(`${id}${values.install ? ' (설치됨)' : ''}\n`);
}
