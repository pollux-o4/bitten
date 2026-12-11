// ADR-0009: ComfyUI 화면 안에서 도는 코드(문자열로 읽어 보낸다). 변환은 하지 않고, 화면이 하는 일을 부르고 읽기만 한다.
// biome-ignore lint/correctness/noUnusedVariables: reader.ts가 이름으로 부른다.
const bittenPage = (() => {
  const app = window.app;
  /** bitten에서 고칠 수 있는 칸. 나머지는 ComfyUI 전용 편집기다. */
  const BASIC = new Set([
    'number',
    'slider',
    'gradientslider',
    'knob',
    'text',
    'string',
    'customtext',
    'textarea',
    'markdown',
    'toggle',
    'combo',
  ]);
  const DYNAMIC = 'COMFY_DYNAMICCOMBO_V3';

  /** 노드 등록이 1초 동안 늘지 않으면 확장까지 다 실린 것으로 본다. */
  async function ready(deadline) {
    let count = 0;
    let since = Date.now();
    while (Date.now() < deadline) {
      const types = window.LiteGraph?.registered_node_types ?? {};
      const n = window.app?.extensionManager && window.app.graph ? Object.keys(types).length : 0;
      if (n !== count) {
        count = n;
        since = Date.now();
      } else if (types.KSampler && Date.now() - since > 1000) {
        // 무작위 문구({a|b})는 실행 때마다 뽑는 값이라 저장된 글 그대로 읽는다(변환을 기억해 두므로).
        for (const e of window.app.extensions ?? []) if (e.name === 'Comfy.DynamicPrompts') e.nodeCreated = undefined;
        return true;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    return false;
  }

  function* walk(graph, prefix = '') {
    for (const node of graph.nodes ?? graph._nodes) {
      const id = prefix + node.id;
      yield { id, node, graph };
      if (node.subgraph) yield* walk(node.subgraph, `${id}:`);
    }
  }

  /** 서브그래프 상자의 위젯 → 값의 원래 자리 { from, name }. 겹친 상자는 끝까지 따라간다. */
  function originOf(id, node, widget) {
    const slot = (node.inputs ?? []).findIndex((i) => i.widget?.name === widget.name);
    const link = node.subgraph?.links?.get?.(node.subgraph.inputs?.[slot]?.linkIds?.[0]);
    const target = link && node.subgraph.getNodeById(link.target_id);
    const name = target?.inputs?.[link.target_slot]?.widget?.name;
    if (!name) return undefined;
    const from = `${id}:${target.id}`;
    if (!target.subgraph) return { from, name };
    const inner = target.widgets?.find((w) => w.name === name);
    return inner && originOf(from, target, inner);
  }

  const known = (node) => node.subgraph || node.isVirtualNode || node.type in window.LiteGraph.registered_node_types;
  const wired = (node) =>
    (node.inputs ?? []).some((i) => i.link != null) || (node.outputs ?? []).some((o) => o.links?.length);
  const plain = (v) => {
    try {
      return v === undefined ? null : JSON.parse(JSON.stringify(v) ?? 'null');
    } catch {
      return null;
    }
  };
  const specOf = (node, name) => {
    const input = node.constructor?.nodeData?.input;
    return input?.required?.[name] ?? input?.optional?.[name];
  };

  function survey() {
    const widgets = {};
    const slots = new Map();
    const shape = [];
    const special = [];
    const missing = new Set();
    const notes = [];
    for (const { id, node } of walk(app.rootGraph ?? app.graph)) {
      if (!known(node)) {
        widgets[id] = { widgets: [], missing: true };
        if (node.mode === 2 || node.mode === 4) continue;
        if (wired(node)) missing.add(node.type);
        else notes.push(`${node.type} #${node.id}`);
        continue;
      }
      const rows = [];
      for (const w of node.widgets ?? []) {
        if (w.hidden && !node.subgraph) {
          if (!slots.has(`${id}.${w.name}`)) slots.set(`${id}.${w.name}`, w);
          if (specOf(node, w.name)?.[0] === DYNAMIC) shape.push(`${id}.${w.name}`);
          continue;
        }
        const origin = node.subgraph ? originOf(id, node, w) : undefined;
        // 상자가 먼저 나오므로 안쪽 위젯이 값의 주인(상자)을 덮지 않는다.
        const key = origin ? `${origin.from}.${origin.name}` : `${id}.${w.name}`;
        if (!slots.has(key)) slots.set(key, w);
        if (specOf(node, w.name)?.[0] === DYNAMIC) shape.push(key);
        if (w.type === 'button' || w.serialize === false || w.options?.serialize === false) continue;
        if (w.type !== 'imagecompare' && !BASIC.has(String(w.type).toLowerCase())) special.push(key);
        const value = plain(w.value);
        if (value === null || value === '') continue;
        // 상자 위젯의 label = 서브그래프 입력에 붙인 이름(같은 위젯 이름 switch 둘을 구분, WF-002).
        const label = origin && typeof w.label === 'string' && w.label !== origin.name ? w.label : undefined;
        rows.push({
          name: origin?.name ?? w.name,
          value,
          ...(origin ? { from: origin.from } : {}),
          ...(label ? { label } : {}),
        });
      }
      if (rows.length) widgets[id] = { widgets: rows };
    }
    return { widgets, slots, shape, special, missing: [...missing].sort(), notes };
  }

  /** 워크플로를 열어 실행 형식과 화면 값을 읽는다. values는 입력 칸 구성이 바뀌는 값(shape)만 온다. */
  async function read(workflow, values) {
    try {
      await app.loadGraphData(workflow, true, false, null);
    } catch (err) {
      // 그래프를 다 편 뒤 탭을 만들다 실패하는 수가 있다(1.57 곡선 위젯). 노드가 모두 섰으면 읽을 수 있다.
      if (app.graph.nodes.length !== workflow.nodes.length) throw err;
    }
    for (const [key, value] of Object.entries(values)) {
      const w = survey().slots.get(key);
      if (!w) continue;
      w.value = value;
      w.callback?.(value);
      await new Promise((r) => setTimeout(r, 0));
    }
    const { slots: _, missing, notes, ...seen } = survey();
    if (missing.length) return JSON.stringify({ ...seen, notes, blocked: `missing node types: ${missing.join(', ')}` });
    let output;
    try {
      ({ output } = await app.graphToPrompt());
    } catch (err) {
      return JSON.stringify({ ...seen, notes, blocked: String(err?.message ?? err) });
    }
    const prompt = {};
    for (const [id, n] of Object.entries(output))
      if (n.class_type) prompt[id] = { class_type: n.class_type, inputs: n.inputs };
    return JSON.stringify({ ...seen, notes, prompt });
  }
  return { ready, read };
})();
