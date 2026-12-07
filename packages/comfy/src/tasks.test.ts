import { describe, expect, it } from 'vitest';
import { qwenSigmas, TASKS, taskFiles } from './tasks.ts';

type Graph = Record<string, { class_type: string; inputs: Record<string, unknown> }>;
const base = {
  prompt: '',
  seed: 9,
  width: 832,
  height: 1216,
  source: { name: 'src.png', width: 1664, height: 2432 },
  reference: { name: 'ref.png', width: 4000, height: 3000 },
  prefix: 'bitten/amd',
};
const build = (id: string, p: Omit<typeof base, 'reference'> & { reference?: typeof base.reference } = base) =>
  (TASKS[id] ?? never()).build(p) as Graph;
const wired = (g: Graph) => {
  for (const [id, n] of Object.entries(g))
    for (const v of Object.values(n.inputs))
      if (Array.isArray(v) && typeof v[0] === 'string') expect(g[v[0]], `${id} → ${v[0]}`).toBeDefined();
};

describe('EDIT-001 작업 워크플로', () => {
  it('edit_001_registry_has_four_lumen_tasks', () => {
    expect(Object.keys(TASKS)).toEqual(['instruct-edit', 'head-swap', 'body-swap', 'pose-edit']);
    expect(Object.values(TASKS).map((t) => t.needsReference)).toEqual([false, true, true, true]);
  });

  it.each(Object.keys(TASKS))('edit_001_%s_graph_is_wired_and_sized', (id) => {
    const g = build(id);
    wired(g);
    expect(g.source?.inputs.image).toBe('src.png');
    expect(g.source_scale?.inputs).toMatchObject({ width: 832, height: 1216 });
    expect(g.lora?.inputs.lora_name).toBe(TASKS[id]?.lora);
    expect(g.latent?.inputs).toMatchObject({ width: 832, height: 1216, batch_size: 1 });
    expect(g.save?.inputs.filename_prefix).toBe('bitten/amd');
  });

  it('edit_001_head_swap_puts_source_first_and_wraps_user_instruction', () => {
    const g = build('head-swap', { ...base, prompt: 'smile' });
    const enc = g.encode?.inputs ?? {};
    expect(enc['images.image_1']).toEqual(['source_scale', 0]);
    expect(enc['images.image_2']).toEqual(['reference_scale', 0]);
    expect(String(enc.prompt)).toMatch(/^head_swap: .*\nAdditional instruction: smile$/s);
    expect(g.reference_scale?.inputs).toMatchObject({ width: 1182, height: 887 }); // 1MP 이하로만
  });

  it('edit_001_pose_edit_frames_reference_and_swaps_image_order', () => {
    const g = build('pose-edit');
    expect(g.encode?.inputs['images.image_1']).toEqual(['reference_frame', 0]);
    expect(g.encode?.inputs['images.image_2']).toEqual(['source_scale', 0]);
    // 4000×3000 → 832 폭에 맞춰 832×624, 위아래로 296씩 채움
    expect(g.reference_scale?.inputs).toMatchObject({ width: 832, height: 624 });
    expect(g.reference_frame?.inputs).toMatchObject({ left: 0, right: 0, top: 296, bottom: 296 });
    expect(String(g.encode?.inputs.prompt)).not.toMatch(/Additional/);
  });

  it('edit_001_instruct_edit_works_without_reference_and_uses_krea_patch', () => {
    const { reference: _r, ...noRef } = base;
    const g = build('instruct-edit', { ...noRef, prompt: 'make it night' });
    wired(g);
    expect(g.patch?.class_type).toBe('Krea2EditModelPatch');
    expect(g.encode?.inputs.prompt).toBe('make it night');
    expect(g.reference).toBeUndefined();
    const withRef = build('instruct-edit', { ...base, prompt: 'x' });
    expect(withRef.patch?.inputs.source_image_b).toEqual(['reference_scale', 0]);
  });

  it('edit_001_qwen_sigmas_shift_with_resolution', () => {
    const s = qwenSigmas(1024, 1024, 6).split(',').map(Number);
    expect(s).toHaveLength(7);
    expect(s[0]).toBe(1);
    expect(s.at(-1)).toBe(0);
    expect(s).toEqual([...s].sort((a, b) => b - a));
    expect(qwenSigmas(1024, 1024, 8).split(',')).toHaveLength(9);
  });

  it('edit_001_task_files_include_lora_and_nodes', () => {
    const f = taskFiles(TASKS['body-swap'] ?? never());
    expect(f.lora).toMatch(/bfs_body_swap/);
    expect(f.nodes).toContain('TextEncodeQwenImage21');
  });
});

function never(): never {
  throw new Error('missing');
}
