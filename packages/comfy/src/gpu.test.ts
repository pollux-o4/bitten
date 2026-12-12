import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { guardGpuSuite } from './gpu-guard.ts';
import { createComfyHttp } from './index.ts';
import { runOf } from './run-of.test-support.ts';

// GPU-001 · WF-002: 엔진 workflows/에 있는 사용자 워크플로 하나를 실제 GPU로 실행한다(내장 레시피 없음, ADR-0005).
// 대상 엔진·워크플로는 .env·셸에서만 정한다(CFG-001).
const runGpu = process.env.BITTEN_GPU === '1';
const baseUrl = process.env.BITTEN_GPU_URL ?? process.env.BITTEN_COMFY_URL ?? '';
const workflow = process.env.BITTEN_GPU_WORKFLOW ?? '';

describe.skipIf(!runGpu || !baseUrl || !workflow)('WF-002 GPU integration', () => {
  const engine = createComfyHttp({ id: 'gpu', label: 'GPU', baseUrl });
  guardGpuSuite(baseUrl, { beforeAll, beforeEach, afterEach }); // GPU-001

  it('wf_002_gpu_runs_user_workflow', async () => {
    const reading = await engine.interpret(await engine.readWorkflow(workflow));
    if (!reading.prompt) throw new Error(reading.blocked ?? 'no prompt');
    const pid = await engine.submitGraph(reading.prompt);
    let state = await runOf(engine, pid);
    for (let i = 0; i < 600 && (state.status === 'queued' || state.status === 'running'); i++) {
      await new Promise((r) => setTimeout(r, 1000));
      state = await runOf(engine, pid);
    }
    expect(state.status).toBe('done');
    expect(state.images.length).toBeGreaterThan(0);
  }, 660_000);
});
