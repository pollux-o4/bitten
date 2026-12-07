// WF-001: API 그래프 → ComfyUI UI 워크플로(0.4). 단계별 열·그룹, 왼쪽→오른쪽 흐름, 큰 단계는 서브그래프로 접는다.
// 노드 소켓·위젯 순서는 엔진의 /object_info가 원본이다(이 파일은 값을 추측하지 않는다).
import { createHash } from 'node:crypto';

type ApiNode = { readonly class_type: string; readonly inputs: Readonly<Record<string, unknown>> };
type ApiGraph = Readonly<Record<string, ApiNode>>;
type Spec = readonly [unknown, Readonly<Record<string, unknown>>?];

export type ObjectInfo = Record<
  string,
  {
    input: { required?: Record<string, Spec>; optional?: Record<string, Spec> };
    input_order?: { required?: string[]; optional?: string[] };
    output: string[];
    output_name: string[];
  }
>;

interface UiInput {
  name: string;
  localized_name: string;
  type: string;
  link: number | null;
  shape?: number;
  widget?: { name: string };
}
interface UiOutput {
  name: string;
  localized_name: string;
  type: string;
  links: number[];
}
export interface UiNode {
  id: number;
  type: string;
  title: string;
  pos: [number, number];
  size: [number, number];
  flags: Record<string, never>;
  order: number;
  mode: 0;
  inputs: UiInput[];
  outputs: UiOutput[];
  properties: Record<string, unknown>;
  widgets_values: unknown[];
}
interface Group {
  id: number;
  title: string;
  bounding: [number, number, number, number];
  color: string;
  flags: Record<string, never>;
}
interface SubLink {
  id: number;
  origin_id: number;
  origin_slot: number;
  target_id: number;
  target_slot: number;
  type: string;
}
interface Port {
  id: string;
  name: string;
  type: string;
  linkIds: number[];
  localized_name: string;
}
interface Subgraph {
  id: string;
  version: 1;
  state: { lastGroupId: number; lastNodeId: number; lastLinkId: number; lastRerouteId: 0 };
  revision: 0;
  config: Record<string, never>;
  name: string;
  inputNode: { id: -10; bounding: [number, number, number, number] };
  outputNode: { id: -20; bounding: [number, number, number, number] };
  inputs: Port[];
  outputs: Port[];
  widgets: [];
  nodes: UiNode[];
  groups: Group[];
  links: SubLink[];
  extra: Record<string, never>;
}
export interface Workflow {
  last_node_id: number;
  last_link_id: number;
  nodes: UiNode[];
  links: [number, number, number, number, number, string][];
  groups: Group[];
  config: Record<string, never>;
  extra: { ds: { scale: number; offset: [number, number] } };
  version: 0.4;
  definitions?: { subgraphs: Subgraph[] };
}

/** 한 단계의 노드가 이 수를 넘으면 서브그래프로 접는다. */
export const SUBGRAPH_THRESHOLD = 5;

const STAGES = [
  { id: 'model', title: '모델', color: '#3f789e' },
  { id: 'input', title: '입력', color: '#8A8' },
  { id: 'condition', title: '조건', color: '#b58b2a' },
  { id: 'sample', title: '샘플링', color: '#a1309b' },
  { id: 'output', title: '출력', color: '#b06634' },
] as const;
type Stage = (typeof STAGES)[number]['id'];

const STAGE_OF: Record<string, Stage> = {
  UNETLoader: 'model',
  CLIPLoader: 'model',
  VAELoader: 'model',
  LoraLoaderModelOnly: 'model',
  ModelSamplingAuraFlow: 'model',
  QwenImage21Cache: 'model',
  LoadImage: 'input',
  ImageScale: 'input',
  ImagePadForOutpaint: 'input',
  VAEEncode: 'input',
  EmptySD3LatentImage: 'input',
  EmptyLatentImage: 'input',
  CLIPTextEncode: 'condition',
  ConditioningZeroOut: 'condition',
  TextEncodeQwenImage21: 'condition',
  Krea2EditGroundedEncode: 'condition',
  Krea2EditModelPatch: 'condition',
  VAEDecode: 'output',
  SaveImage: 'output',
};

/** 역할 이름(작업 그래프의 노드 키) → 제목. 없으면 노드 종류로 정한다. */
const TITLE_BY_KEY: Record<string, string> = {
  model: '모델',
  lora: 'LoRA',
  clip: '텍스트 인코더',
  vae: 'VAE',
  cache: 'Qwen 캐시',
  source: '원본 이미지',
  source_scale: '원본 크기 맞춤',
  source_latent: '원본 잠재',
  reference: '참고 이미지',
  reference_scale: '참고 크기 맞춤',
  reference_frame: '포즈 캔버스',
  reference_latent: '참고 잠재',
  latent: '빈 잠재',
  patch: 'Krea 편집 패치',
  encode: '프롬프트',
  negative: '빈 부정 조건',
  noise: '노이즈',
  guider: '가이더',
  sigmas: '시그마',
  sampler_select: '샘플러 종류',
  sampler: '샘플러',
  decode: '디코드',
  save: '저장',
};
const TITLE_BY_TYPE: Record<string, string> = {
  UNETLoader: '모델',
  CLIPLoader: '텍스트 인코더',
  VAELoader: 'VAE',
  ModelSamplingAuraFlow: '샘플링 이동',
  CLIPTextEncode: '프롬프트',
  TextEncodeQwenImage21: '프롬프트',
  ConditioningZeroOut: '빈 부정 조건',
  EmptySD3LatentImage: '빈 잠재',
  EmptyLatentImage: '빈 잠재',
  KSampler: '샘플러',
  VAEDecode: '디코드',
  SaveImage: '저장',
};

// 배치 상수(px). 모두 10의 배수라 위치가 격자에 맞는다.
const GRID = 10;
const NODE_TITLE = 30;
const GROUP_TITLE = 50;
const PAD = 30;
const GAP_ROW = 40;
const GAP_COL = 60;
const GAP_STAGE = 80;
const BOUNDARY_W = 140;

const snap = (v: number) => Math.ceil(v / GRID) * GRID;
const isLink = (v: unknown): v is [string, number] =>
  Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'number';
const WIDGET_TYPES = new Set(['INT', 'FLOAT', 'STRING', 'BOOLEAN', 'COMBO']);

/** 소켓의 출처. 서브그래프 안에서는 key가 '@in'(경계 입력)일 수 있다. */
interface Src {
  key: string;
  slot: number;
}
interface LInput {
  name: string;
  type: string;
  src?: Src;
  shape?: number;
  widget?: boolean;
}
/** 배치 전 노드 모델. 서브그래프 인스턴스도 같은 모양이다. */
interface LNode {
  key: string;
  type: string;
  title: string;
  stage: Stage;
  inputs: LInput[];
  outputs: { name: string; type: string }[];
  widgets: unknown[];
  width: number;
  height: number;
}

function toLNode(key: string, node: ApiNode, info: ObjectInfo): LNode {
  const def = info[node.class_type];
  if (!def) throw new Error(`object_info에 ${node.class_type}가 없다`);
  const sockets: LInput[] = [];
  const widgetInputs: LInput[] = [];
  const widgets: unknown[] = [];
  let multiline = false;
  for (const section of ['required', 'optional'] as const) {
    const specs = def.input[section] ?? {};
    for (const name of def.input_order?.[section] ?? Object.keys(specs)) {
      const [t, o = {}] = specs[name] ?? [];
      const v = node.inputs[name];
      if (t === 'COMFY_AUTOGROW_V3') {
        const tpl = (o.template as { input?: { required?: Record<string, Spec> } } | undefined)?.input?.required ?? {};
        const type = String(Object.values(tpl)[0]?.[0] ?? '*');
        const keys = Object.keys(node.inputs)
          .filter((k) => k.startsWith(`${name}.`))
          .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
        for (const k of keys) {
          const src = node.inputs[k];
          if (isLink(src)) sockets.push({ name: k, type, shape: 7, src: { key: src[0], slot: src[1] } });
        }
        continue;
      }
      const combo = Array.isArray(t);
      if (combo || WIDGET_TYPES.has(String(t))) {
        const type = combo ? 'COMBO' : String(t);
        widgetInputs.push({ name, type, widget: true, ...(isLink(v) ? { src: { key: v[0], slot: v[1] } } : {}) });
        widgets.push(isLink(v) || v === undefined ? (o.default ?? null) : v);
        if (o.control_after_generate) widgets.push('fixed');
        if (o.multiline) multiline = true;
      } else if (isLink(v)) {
        sockets.push({
          name,
          type: String(t),
          src: { key: v[0], slot: v[1] },
          ...(section === 'optional' ? { shape: 7 } : {}),
        });
      } else if (section === 'required') {
        sockets.push({ name, type: String(t) });
      }
    }
  }
  const outputs = def.output.map((type, i) => ({ name: def.output_name[i] ?? type, type }));
  // 실제 그려지는 크기보다 넉넉히 잡아 겹치지 않게 한다(ComfyUI는 최소 크기보다 작으면 늘린다).
  const slots = Math.max(sockets.length, outputs.length);
  const height = snap(
    NODE_TITLE / 2 +
      24 * slots +
      28 * widgetInputs.length +
      (multiline ? 130 : 0) +
      (node.class_type === 'LoadImage' ? 280 : 0),
  );
  return {
    key,
    type: node.class_type,
    title: TITLE_BY_KEY[key] ?? TITLE_BY_TYPE[node.class_type] ?? node.class_type,
    stage: STAGE_OF[node.class_type] ?? 'sample',
    inputs: [...sockets, ...widgetInputs],
    outputs,
    widgets,
    width: multiline || node.class_type === 'LoadImage' ? 360 : 320,
    height,
  };
}

/** Kahn 위상 정렬. 동률은 그래프에 넣은 순서. */
function topo(nodes: LNode[]): LNode[] {
  const by = new Map(nodes.map((n) => [n.key, n]));
  const indeg = new Map(nodes.map((n) => [n.key, n.inputs.filter((i) => i.src && by.has(i.src.key)).length]));
  const out: LNode[] = [];
  const ready = nodes.filter((n) => indeg.get(n.key) === 0);
  while (ready.length) {
    const n = ready.shift() as LNode;
    out.push(n);
    for (const m of nodes)
      for (const i of m.inputs)
        if (i.src?.key === n.key) {
          const d = (indeg.get(m.key) ?? 0) - 1;
          indeg.set(m.key, d);
          if (d === 0) ready.push(m);
        }
  }
  if (out.length !== nodes.length) throw new Error('그래프에 순환이 있다');
  return out;
}

interface Placed {
  pos: Map<string, [number, number]>;
  groups: { stage: Stage; bounding: [number, number, number, number] }[];
  right: number;
  bottom: number;
}

/** 단계 = 열 묶음, 단계 안은 같은 단계 선행 노드 기준 깊이별 열. */
function place(nodes: LNode[], x0: number, y0: number, withGroups: boolean): Placed {
  const ordered = topo(nodes);
  const by = new Map(ordered.map((n) => [n.key, n]));
  const depth = new Map<string, number>();
  for (const n of ordered) {
    const preds = n.inputs.map((i) => (i.src ? by.get(i.src.key) : undefined)).filter((p) => p?.stage === n.stage);
    depth.set(n.key, preds.length ? Math.max(...preds.map((p) => (depth.get(p?.key ?? '') ?? 0) + 1)) : 0);
  }
  const pos = new Map<string, [number, number]>();
  const groups: Placed['groups'] = [];
  let x = x0;
  let bottom = y0;
  for (const { id: stage } of STAGES) {
    const inStage = ordered.filter((n) => n.stage === stage);
    if (!inStage.length) continue;
    const pad = withGroups ? PAD : 0;
    const top = y0 + (withGroups ? GROUP_TITLE : 0);
    let cx = x + pad;
    let stageBottom = top;
    const cols = Math.max(...inStage.map((n) => depth.get(n.key) ?? 0)) + 1;
    for (let c = 0; c < cols; c++) {
      const col = inStage.filter((n) => depth.get(n.key) === c);
      let y = top;
      for (const n of col) {
        pos.set(n.key, [snap(cx), snap(y + NODE_TITLE)]);
        y = snap(y + NODE_TITLE + n.height + GAP_ROW);
      }
      stageBottom = Math.max(stageBottom, y - GAP_ROW);
      cx = snap(cx + Math.max(...col.map((n) => n.width)) + GAP_COL);
    }
    const right = cx - GAP_COL + pad;
    if (withGroups) groups.push({ stage, bounding: [x, y0, right - x, stageBottom + pad - y0] });
    bottom = Math.max(bottom, stageBottom + pad);
    x = snap(right + GAP_STAGE);
  }
  return { pos, groups, right: x - GAP_STAGE, bottom };
}

/** 노드·링크 id 발급기. 루트와 서브그래프가 같은 발급기를 써서 id가 겹치지 않는다. */
function counter() {
  let node = 0;
  let link = 0;
  let group = 0;
  return { node: () => ++node, link: () => ++link, group: () => ++group, last: () => ({ node, link, group }) };
}

interface Scope {
  nodes: UiNode[];
  links: SubLink[];
  ids: Map<string, number>;
}

/** 배치된 노드를 UI 노드와 링크로 만든다. '@in'/'@out'은 서브그래프 경계(-10/-20). */
function emit(nodes: LNode[], placed: Placed, ids: ReturnType<typeof counter>, order0 = 0): Scope {
  const ordered = topo(nodes);
  const idOf = new Map<string, number>([['@in', -10]]);
  for (const n of ordered) idOf.set(n.key, ids.node());
  const typeOf = (src: Src) => nodes.find((n) => n.key === src.key)?.outputs[src.slot]?.type ?? '*';
  const ui: UiNode[] = ordered.map((n, i) => ({
    id: idOf.get(n.key) as number,
    type: n.type,
    title: n.title,
    pos: placed.pos.get(n.key) ?? [0, 0],
    size: [n.width, n.height],
    flags: {},
    order: order0 + i,
    mode: 0,
    inputs: n.inputs.map((inp) => ({
      name: inp.name,
      localized_name: inp.name,
      type: inp.type,
      link: null,
      ...(inp.shape ? { shape: inp.shape } : {}),
      ...(inp.widget ? { widget: { name: inp.name } } : {}),
    })),
    outputs: n.outputs.map((o) => ({ name: o.name, localized_name: o.name, type: o.type, links: [] })),
    properties: { 'Node name for S&R': n.type },
    widgets_values: n.widgets,
  }));
  const links: SubLink[] = [];
  for (const [ti, n] of ordered.entries())
    for (const [slot, inp] of n.inputs.entries()) {
      if (!inp.src) continue;
      const origin = idOf.get(inp.src.key);
      if (origin === undefined) continue;
      const id = ids.link();
      const target = ui[ti] as UiNode;
      (target.inputs[slot] as UiInput).link = id;
      ui.find((u) => u.id === origin)?.outputs[inp.src.slot]?.links.push(id);
      links.push({
        id,
        origin_id: origin,
        origin_slot: inp.src.slot,
        target_id: target.id,
        target_slot: slot,
        type: inp.type === 'COMBO' ? typeOf(inp.src) : inp.type,
      });
    }
  return { nodes: ui, links, ids: idOf };
}

const uuid = (seed: string) => {
  const h = createHash('sha1').update(seed).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

/** 한 단계를 서브그래프로 접는다: 정의 하나 + 루트에서 그 자리를 대신할 인스턴스 노드 하나. */
function fold(all: LNode[], stage: Stage, name: string, wfName: string, ids: ReturnType<typeof counter>) {
  const inner = all.filter((n) => n.stage === stage);
  const innerKeys = new Set(inner.map((n) => n.key));
  const title = STAGES.find((s) => s.id === stage)?.title ?? stage;
  // 경계 입력: 바깥 출처(키·슬롯)마다 하나.
  const ins: { src: Src; type: string }[] = [];
  const inIndex = (src: Src, type: string) => {
    let i = ins.findIndex((x) => x.src.key === src.key && x.src.slot === src.slot);
    if (i < 0) i = ins.push({ src, type }) - 1;
    return i;
  };
  const rewired: LNode[] = inner.map((n) => ({
    ...n,
    inputs: n.inputs.map((inp) =>
      inp.src && !innerKeys.has(inp.src.key) ? { ...inp, src: { key: '@in', slot: inIndex(inp.src, inp.type) } } : inp,
    ),
  }));
  // 경계 출력: 바깥이 쓰는 안쪽 출처마다 하나.
  const outs: { src: Src; type: string; name: string }[] = [];
  for (const n of all)
    if (!innerKeys.has(n.key))
      for (const inp of n.inputs)
        if (
          inp.src &&
          innerKeys.has(inp.src.key) &&
          !outs.some((o) => o.src.key === inp.src?.key && o.src.slot === inp.src.slot)
        ) {
          const from = inner.find((x) => x.key === inp.src?.key);
          outs.push({ src: inp.src, type: inp.type, name: `${from?.title ?? inp.src.key}` });
        }

  const placed = place(rewired, BOUNDARY_W + GAP_COL, 0, false);
  const scope = emit(rewired, placed, ids);
  const id = uuid(`${wfName}/${stage}`);
  const inPorts: Port[] = ins.map((x, i) => ({
    id: uuid(`${id}/in/${i}`),
    name: `${x.type.toLowerCase()}_${i + 1}`,
    localized_name: x.type,
    type: x.type,
    linkIds: scope.links.filter((l) => l.origin_id === -10 && l.origin_slot === i).map((l) => l.id),
  }));
  const outPorts: Port[] = outs.map((o, i) => {
    const lid = ids.link();
    const origin = scope.ids.get(o.src.key) as number;
    scope.links.push({
      id: lid,
      origin_id: origin,
      origin_slot: o.src.slot,
      target_id: -20,
      target_slot: i,
      type: o.type,
    });
    scope.nodes.find((u) => u.id === origin)?.outputs[o.src.slot]?.links.push(lid);
    return { id: uuid(`${id}/out/${i}`), name: o.name, localized_name: o.name, type: o.type, linkIds: [lid] };
  });
  const last = ids.last();
  const def: Subgraph = {
    id,
    version: 1,
    state: { lastGroupId: last.group, lastNodeId: last.node, lastLinkId: last.link, lastRerouteId: 0 },
    revision: 0,
    config: {},
    name: title,
    inputNode: { id: -10, bounding: [0, 0, BOUNDARY_W - 20, snap(40 + 24 * Math.max(1, ins.length))] },
    outputNode: {
      id: -20,
      bounding: [placed.right + GAP_COL, 0, BOUNDARY_W - 20, snap(40 + 24 * Math.max(1, outs.length))],
    },
    inputs: inPorts,
    outputs: outPorts,
    widgets: [],
    nodes: scope.nodes,
    groups: [],
    links: scope.links,
    extra: {},
  };
  const instance: LNode = {
    key: `@${stage}`,
    type: id,
    title: `${title} (${inner.length}개 노드)`,
    stage,
    inputs: ins.map((x, i) => ({ name: inPorts[i]?.name ?? '', type: x.type, src: x.src })),
    outputs: outs.map((o) => ({ name: o.name, type: o.type })),
    widgets: [],
    width: 280,
    height: snap(NODE_TITLE / 2 + 24 * Math.max(ins.length, outs.length, 1)),
  };
  // 바깥 노드가 안쪽 출처를 가리키던 것을 인스턴스 출력으로 바꾼다.
  const rest = all
    .filter((n) => !innerKeys.has(n.key))
    .map((n) => ({
      ...n,
      inputs: n.inputs.map((inp) => {
        if (!inp.src || !innerKeys.has(inp.src.key)) return inp;
        const k = outs.findIndex((o) => o.src.key === inp.src?.key && o.src.slot === inp.src.slot);
        return { ...inp, src: { key: instance.key, slot: k } };
      }),
    }));
  return { def, nodes: [...rest, instance], name };
}

export function toWorkflow(graph: ApiGraph, info: ObjectInfo, opts: { name: string }): Workflow {
  const ids = counter();
  let nodes = Object.entries(graph).map(([k, n]) => toLNode(k, n, info));
  const subgraphs: Subgraph[] = [];
  for (const { id: stage } of STAGES)
    if (nodes.filter((n) => n.stage === stage).length > SUBGRAPH_THRESHOLD) {
      const f = fold(nodes, stage, stage, opts.name, ids);
      subgraphs.push(f.def);
      nodes = f.nodes;
    }
  const placed = place(nodes, 0, 0, true);
  const root = emit(nodes, placed, ids);
  const groups: Group[] = placed.groups.map((g) => {
    const s = STAGES.find((x) => x.id === g.stage);
    return { id: ids.group(), title: s?.title ?? g.stage, bounding: g.bounding, color: s?.color ?? '#888', flags: {} };
  });
  const last = ids.last();
  return {
    last_node_id: last.node,
    last_link_id: last.link,
    nodes: root.nodes,
    links: root.links.map((l) => [l.id, l.origin_id, l.origin_slot, l.target_id, l.target_slot, l.type]),
    groups,
    config: {},
    extra: { ds: { scale: 0.75, offset: [40, 40] } },
    version: 0.4,
    ...(subgraphs.length ? { definitions: { subgraphs } } : {}),
  };
}

/** WF-002: 화면 보기용 묶음. 단계 순(왼쪽→오른쪽), 빈 단계는 뺀다. folded = SUBGRAPH_THRESHOLD를 넘어 접어 보여줄 묶음. */
export function groupsOf(graph: ApiGraph) {
  return STAGES.map((s) => {
    const nodes = Object.entries(graph)
      .filter(([, n]) => (STAGE_OF[n.class_type] ?? 'sample') === s.id)
      .map(([id, n]) => ({ id, type: n.class_type }));
    return { stage: s.id, title: s.title, color: s.color, nodes, folded: nodes.length > SUBGRAPH_THRESHOLD };
  }).filter((g) => g.nodes.length);
}
