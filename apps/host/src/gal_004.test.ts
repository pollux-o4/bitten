import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeComfy } from '@bitten/comfy';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEngineRegistry } from './engine-registry.ts';
import { createInputUploader } from './input-upload.ts';
import { loadInput } from './jobs/input.ts';
import { createFileStore } from './store.ts';
import { runWorkflow } from './workflow-run.ts';

/** 이미지 입력 하나를 받는 사용자 워크플로(WF-002). */
const WF = {
  '1': { class_type: 'LoadImage', inputs: { image: 'x.png' } },
  '9': { class_type: 'SaveImage', inputs: { images: ['1', 0], filename_prefix: 'x' } },
};
const image = (graph: unknown) => (graph as typeof WF)['1'].inputs.image;

const dirs: string[] = [];
function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), 'bitten-gal004-'));
  dirs.push(dir);
  return createFileStore(dir);
}

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('gal_004_image_reuse', () => {
  it('gal_004_reuses_uploaded_input_across_requests', async () => {
    const store = tempStore();
    const base = createFakeComfy('amd');
    const upload = vi.fn(base.upload);
    const engine = { ...base, upload };
    const bytes = Uint8Array.from([137, 80, 78, 71, 1, 2, 3]);

    const first = await createInputUploader(engine, store)(bytes, 'a.png');
    const second = await createInputUploader(engine, store)(bytes, 'a.png');

    expect(first).toBe('bitten/a.png');
    expect(second).toBe('bitten/a.png');
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('gal_004_reuploads_when_missing_on_engine', async () => {
    const store = tempStore();
    let exists = true;
    const base = createFakeComfy('amd');
    const upload = vi.fn(base.upload);
    const engine = { ...base, upload, inputExists: async () => exists };
    const bytes = Uint8Array.from([137, 80, 78, 71, 4, 5, 6]);

    await createInputUploader(engine, store)(bytes, 'b.png');
    exists = false;
    await createInputUploader(engine, store)(bytes, 'b.png');

    expect(upload).toHaveBeenCalledTimes(2);
  });

  it('gal_004_engineInput_passes_name_directly_without_upload', async () => {
    const store = tempStore();
    const base = createFakeComfy('amd', { inputs: ['existing.png'], workflows: { 'w.json': WF } });
    const upload = vi.fn(base.upload);
    const submitGraph = vi.fn(base.submitGraph);
    const engine = { ...base, upload, submitGraph };

    const loaded = await loadInput(store, { engineInput: 'existing.png' }, [engine]);
    expect(loaded.width).toBeGreaterThan(0);
    expect(loaded.engineInput).toBe('existing.png');

    const deps = { store, engines: createEngineRegistry([engine]), now: () => Date.now(), random: () => 0 };
    await runWorkflow(deps, 'amd:w.json', { values: { '1.image': { engineInput: 'existing.png' } }, count: 1 });

    expect(upload).not.toHaveBeenCalled();
    expect(image(submitGraph.mock.calls[0]?.[0])).toBe('existing.png');
  });

  it('gal_004_result_as_input_count4_uploads_once_and_submits_runnable_graph', async () => {
    const store = tempStore();
    // 1x1 PNG 결과 사진 하나를 갤러리에 둔다
    const png = Uint8Array.from([
      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 8, 0, 0, 0, 8, 8, 6, 0, 0, 0,
    ]);
    await store.assets.put(
      {
        id: 'res-1',
        jobId: 'j',
        favorite: false,
        location: 'library',
        createdAt: 1,
        width: 8,
        height: 8,
        prompt: 'p',
        model: 'm',
        seed: 1,
      },
      png,
    );
    const base = createFakeComfy('amd', { workflows: { 'w.json': WF } });
    const upload = vi.fn(base.upload);
    const submitGraph = vi.fn(base.submitGraph);
    const engine = { ...base, upload, submitGraph };
    const jobs = await runWorkflow(
      { store, engines: createEngineRegistry([engine]), now: () => Date.now(), random: () => 0 },
      'amd:w.json',
      { values: { '1.image': { asset: 'res-1' } }, count: 4 },
    );
    expect(jobs).toHaveLength(4);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(submitGraph).toHaveBeenCalledTimes(4);
    // 엔진에 넣는 그래프는 올린 파일 이름을 가리키는 실행 가능한 그래프다
    const uploaded = await upload.mock.results[0]?.value;
    for (const [graph] of submitGraph.mock.calls) expect(image(graph)).toBe(uploaded);
  });
});
