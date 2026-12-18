// HOST-006: Colab 노트북이 host를 띄운 뒤 부르는 진입점. 결과 한 줄(JSON)을 stdout 마지막에 남긴다.
// 사용: pnpm -s colab:ready  (BITTEN_PORT · BITTEN_COLAB_ENGINE · BITTEN_COLAB_TEMPLATE)
import { colabReady } from './colab-ready.ts';

const { BITTEN_PORT, BITTEN_COLAB_ENGINE, BITTEN_COLAB_TEMPLATE } = process.env;
if (!BITTEN_PORT || !BITTEN_COLAB_ENGINE || !BITTEN_COLAB_TEMPLATE) {
  process.stderr.write('BITTEN_PORT · BITTEN_COLAB_ENGINE · BITTEN_COLAB_TEMPLATE가 필요하다\n');
  process.exit(2);
}
const base = `http://127.0.0.1:${BITTEN_PORT}`;

const result = await colabReady(
  {
    call: async (method, path, body) => {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: { 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${method} ${path}`);
      return res.status === 204 ? undefined : res.json();
    },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    log: (line) => process.stdout.write(`[bitten] ${line}\n`),
    now: Date.now,
  },
  { engine: BITTEN_COLAB_ENGINE, template: BITTEN_COLAB_TEMPLATE },
);
process.stdout.write(`BITTEN_READY ${JSON.stringify(result)}\n`);
process.exit(result.ok ? 0 : 1);
