import { describe, expect, it } from 'vitest';
import info from './fixtures/object-info.json' with { type: 'json' };
import { SUBGRAPH_THRESHOLD } from './layout/stages.ts';
import type { UiNode, Workflow } from './layout/ui.ts';
import { groupsOf, toWorkflow } from './layout.ts';
import type { ObjectInfo } from './object-info.ts';
import { TASKS } from './tasks.ts';
import { MODEL_PRESETS } from './templates.ts';

const oi = info as unknown as ObjectInfo;
const img = (name: string, width: number, height: number) => ({ name, width, height });
const edit = {
  prompt: 'make it night',
  seed: 3,
  width: 832,
  height: 1216,
  source: img('src.png', 1000, 1500),
  reference: img('ref.png', 1200, 900),
  prefix: 'bitten',
};
const t2i = MODEL_PRESETS['qwen-image-turbo']?.build({ ...edit, batch: 1 }) ?? {};
const pose = TASKS['pose-edit']?.build(edit) ?? {};
const krea = TASKS['instruct-edit']?.build(edit) ?? {};
const head = TASKS['head-swap']?.build(edit) ?? {};

type Rect = { x: number; y: number; w: number; h: number; id: string };
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const rects = (nodes: readonly UiNode[]): Rect[] =>
  nodes.map((n) => ({ x: n.pos[0], y: n.pos[1] - 30, w: n.size[0], h: n.size[1] + 30, id: String(n.id) }));
const noOverlap = (rs: Rect[]) => {
  for (const [i, a] of rs.entries())
    for (const b of rs.slice(i + 1)) expect(overlaps(a, b), `${a.id} × ${b.id}`).toBe(false);
};
/** 모든 그래프(루트 + 서브그래프)의 링크가 왼쪽 → 오른쪽으로만 흐른다. */
const flowsRight = (wf: Workflow) => {
  const check = (nodes: readonly UiNode[], links: { origin: number; target: number }[]) => {
    const at = new Map(nodes.map((n) => [n.id, n]));
    for (const l of links) {
      const o = at.get(l.origin);
      const t = at.get(l.target);
      if (!o || !t) continue; // 서브그래프 경계(-10/-20)
      expect(o.pos[0] + o.size[0], `${o.title} → ${t.title}`).toBeLessThan(t.pos[0]);
    }
  };
  check(
    wf.nodes,
    wf.links.map((l) => ({ origin: l[1], target: l[3] })),
  );
  for (const sg of wf.definitions?.subgraphs ?? [])
    check(
      sg.nodes,
      sg.links.map((l) => ({ origin: l.origin_id, target: l.target_id })),
    );
};

describe('WF-001 워크플로 배치', () => {
  it.each([
    ['t2i', t2i],
    ['head', head],
    ['pose', pose],
    ['krea', krea],
  ])('wf_001_%s_nodes_and_groups_do_not_overlap_and_flow_right', (_n, g) => {
    const wf = toWorkflow(g, oi, { name: 'x' });
    noOverlap(rects(wf.nodes));
    noOverlap(
      wf.groups.map((gr) => ({
        x: gr.bounding[0],
        y: gr.bounding[1],
        w: gr.bounding[2],
        h: gr.bounding[3],
        id: gr.title,
      })),
    );
    for (const sg of wf.definitions?.subgraphs ?? []) noOverlap(rects(sg.nodes));
    flowsRight(wf);
    for (const n of [...wf.nodes, ...(wf.definitions?.subgraphs ?? []).flatMap((s) => s.nodes)])
      expect(
        n.pos.every((v) => v % 10 === 0),
        `${n.title} 격자`,
      ).toBe(true);
  });

  it('wf_001_every_api_node_appears_once_with_a_role_title', () => {
    const wf = toWorkflow(head, oi, { name: 'head' });
    const all = [...wf.nodes, ...(wf.definitions?.subgraphs ?? []).flatMap((s) => s.nodes)].filter(
      (n) => !n.type.includes('-'),
    );
    expect(all).toHaveLength(Object.keys(head).length);
    expect(all.find((n) => n.type === 'LoraLoaderModelOnly')?.title).toBe('LoRA');
    expect(all.find((n) => n.type === 'SamplerCustomAdvanced')?.title).toBe('샘플러');
  });

  it('wf_001_widgets_follow_input_order_and_seed_gets_control_value', () => {
    const wf = toWorkflow(t2i, oi, { name: 't2i' });
    const ks = wf.nodes.find((n) => n.type === 'KSampler');
    expect(ks?.widgets_values).toEqual([3, 'fixed', 6, 1, 'euler', 'simple', 1]);
    const enc = wf.nodes.find((n) => n.type === 'TextEncodeQwenImage21');
    expect(enc?.inputs.map((i) => i.name)).toContain('clip');
    expect(enc?.widgets_values).toEqual(['make it night', '', 1024]);
  });

  it('wf_001_autogrow_images_become_optional_image_sockets', () => {
    const wf = toWorkflow(head, oi, { name: 'head' });
    const enc = [...wf.nodes, ...(wf.definitions?.subgraphs ?? []).flatMap((s) => s.nodes)].find(
      (n) => n.type === 'TextEncodeQwenImage21',
    );
    const sockets = enc?.inputs.filter((i) => i.name.startsWith('images.'));
    expect(sockets?.map((i) => [i.name, i.type, i.shape])).toEqual([
      ['images.image_1', 'IMAGE', 7],
      ['images.image_2', 'IMAGE', 7],
    ]);
  });

  it('wf_001_stage_over_threshold_folds_into_a_subgraph', () => {
    const wf = toWorkflow(pose, oi, { name: 'pose' });
    const subs = wf.definitions?.subgraphs ?? [];
    expect(subs.map((s) => s.name)).toEqual(['입력']);
    const sg = subs[0];
    if (!sg) throw new Error('no subgraph');
    expect(sg.nodes.length).toBeGreaterThan(SUBGRAPH_THRESHOLD);
    const inst = wf.nodes.find((n) => n.type === sg.id);
    // 입력 단계는 바깥(VAE 등)에서 받는 것 없이 이미지·잠재만 내보낸다.
    expect(inst?.outputs.map((o) => o.type).sort()).toEqual(['IMAGE', 'IMAGE', 'LATENT']);
    expect(sg.outputs.map((o) => o.linkIds.length).every((n) => n > 0)).toBe(true);
    // 경계 링크 id는 서브그래프 입출력 목록과 일치한다.
    for (const o of sg.outputs)
      for (const id of o.linkIds) expect(sg.links.find((l) => l.id === id)?.target_id).toBe(-20);
    // 루트 링크는 인스턴스 노드에 이어진다.
    expect(wf.links.filter((l) => l[1] === inst?.id).length).toBeGreaterThanOrEqual(3);
  });

  it('wf_001_small_graphs_stay_flat_and_output_is_deterministic', () => {
    const a = toWorkflow(t2i, oi, { name: 't2i' });
    expect(a.definitions).toBeUndefined();
    expect(JSON.stringify(toWorkflow(pose, oi, { name: 'p' }))).toBe(
      JSON.stringify(toWorkflow(pose, oi, { name: 'p' })),
    );
  });
});

describe('WF-002 보기 묶음', () => {
  it('wf_002_단계 순으로 묶고 빈 단계는 빼며 5개 넘으면 접는다', () => {
    const many = Object.fromEntries(
      Array.from({ length: 6 }, (_, i) => [`c${i}`, { class_type: 'CLIPTextEncode', inputs: {} }]),
    );
    const groups = groupsOf({
      s: { class_type: 'SaveImage', inputs: {} },
      x: { class_type: 'Mystery', inputs: {} },
      ...many,
    });
    expect(groups.map((g) => [g.stage, g.nodes.length, g.folded])).toEqual([
      ['condition', 6, true],
      ['sample', 1, false],
      ['output', 1, false],
    ]);
  });
});
