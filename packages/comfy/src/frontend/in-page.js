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

  // WF-002: 확장은 그래프를 편 뒤 비동기로 값을 채운다(원격 목록 조회 등). 진행 중인 요청 수를 세어 끝날 때까지 기다린다.
  let inflight = 0;
  const rawFetch = window.fetch?.bind(window);
  if (rawFetch)
    window.fetch = (...args) => {
      inflight += 1;
      return rawFetch(...args).finally(() => {
        inflight -= 1;
      });
    };
  const frame = () => new Promise((r) => setTimeout(r, 16));
  /** 요청이 모두 끝날 때까지(최대 limit ms). ComfyUI 화면이 보여 줄 값을 같은 시점에 읽기 위해서다. */
  async function settle(limit = 5000) {
    const until = Date.now() + limit;
    // 확장은 마이크로태스크·타이머 뒤에 요청을 내기도 하므로 몇 프레임은 늘 기다린다.
    for (let i = 0; i < 3; i++) await frame();
    while (inflight > 0 && Date.now() < until) await frame();
  }

  /** 확장까지 실렸는지 볼 노드 등록 수. 화면이 아직이면 0. */
  function registeredCount() {
    const types = window.LiteGraph?.registered_node_types ?? {};
    return window.app?.extensionManager && window.app.graph ? Object.keys(types).length : 0;
  }

  // 무작위 문구({a|b})는 실행 때마다 뽑는 값이라 저장된 글 그대로 읽는다(변환을 기억해 두므로).
  function freezeDynamicPrompts() {
    for (const e of window.app.extensions ?? []) if (e.name === 'Comfy.DynamicPrompts') e.nodeCreated = undefined;
  }

  // WF-002 실행 중 이름: 노드가 만들어진 직후(확장의 nodeCreated 전) 위젯 이름을 적어 둔다.
  // 지금 이름이 이와 다르면 확장(또는 작성자)이 바꾼 이름이다. 화면 언어의 번역 이름은 여기에 들어 있어 바뀜으로 세지 않는다.
  const born = new WeakMap();
  function watchBirthNames() {
    for (const type of Object.values(window.LiteGraph?.registered_node_types ?? {})) {
      const proto = type?.prototype;
      if (!proto || Object.hasOwn(proto, '__bittenBorn')) continue;
      const created = proto.onNodeCreated;
      proto.onNodeCreated = function (...args) {
        for (const w of this.widgets ?? []) born.set(w, w.label);
        return created?.apply(this, args);
      };
      proto.__bittenBorn = true;
    }
  }
  /** 처음 이름이 적힌 위젯의 지금 이름이 처음과 다르면 그 이름. */
  const renamed = (w) =>
    born.has(w) && typeof w.label === 'string' && w.label && w.label !== born.get(w) && w.label !== w.name
      ? w.label
      : undefined;

  /** 노드 등록이 400ms 동안 늘지 않으면 확장까지 다 실린 것으로 본다. */
  async function ready(deadline) {
    let count = 0;
    let since = Date.now();
    while (Date.now() < deadline) {
      const n = registeredCount();
      if (n !== count) {
        count = n;
        since = Date.now();
      } else if (window.LiteGraph?.registered_node_types?.KSampler && Date.now() - since > 400) {
        freezeDynamicPrompts();
        watchBirthNames();
        return true;
      }
      await new Promise((r) => setTimeout(r, 50));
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

  const isDynamic = (node, name) => specOf(node, name)?.[0] === DYNAMIC;
  /** WF-004: 확장 단추. 이미지 올리기 단추는 올리기 칸이 맡는다. */
  const isAction = (node, w) => w.type === 'button' && w.name !== 'upload' && !node.subgraph;
  const skipped = (w) => w.type === 'button' || w.serialize === false || w.options?.serialize === false;
  const isSpecial = (w) => w.type !== 'imagecompare' && !BASIC.has(String(w.type).toLowerCase());

  /** 설치 안 된 노드: 꺼진 노드는 무시, 연결됐으면 막힘, 아니면 메모. */
  function noteUnknown(acc, id, node) {
    acc.widgets[id] = { widgets: [], missing: true };
    if (node.mode === 2 || node.mode === 4) return;
    if (wired(node)) acc.missing.add(node.type);
    else acc.notes.push(`${node.type} #${node.id}`);
  }

  /**
   * 칸 등록(SSoT): 칸 하나 = 값을 들고 있는 위젯 사슬(바깥 상자 → 안쪽 리프).
   * 상자도 승격 값을 widgets_values에 저장하고 불러올 때 안쪽을 덮으므로, 값은 사슬 전체에 함께 쓴다.
   */
  function register(acc, key, node, w, id) {
    const chain = acc.chains.get(key) ?? [];
    chain.push({ id, node, widget: w });
    acc.chains.set(key, chain);
    if (isDynamic(node, w.name)) acc.shape.push(key);
  }

  const KIND_MAP = {
    customtext: 'textarea',
    textarea: 'textarea',
    markdown: 'textarea',
    text: 'text',
    string: 'text',
    number: 'number',
    slider: 'number',
    gradientslider: 'number',
    knob: 'number',
    int: 'number',
    float: 'number',
    toggle: 'toggle',
    boolean: 'toggle',
  };
  const hasUploadButton = (node) => (node.widgets ?? []).some((x) => x.type === 'button' && x.name === 'upload');
  const hasUploadOpt = (spec) => {
    const opts = spec?.[1];
    return Boolean(opts?.image_upload || opts?.video_upload || opts?.audio_upload);
  };
  const kindOf = (node, w) => {
    if (isSpecial(w)) return 'special';
    const t = String(w.type ?? '').toLowerCase();
    if (t === 'combo') return hasUploadOpt(specOf(node, w.name)) || hasUploadButton(node) ? 'upload' : 'combo';
    return KIND_MAP[t] ?? 'text';
  };
  /** 위젯 입력 칸 번호(선이 꽂혔을 때만). */
  const linkedSlot = (node, name) => {
    const at = (node.inputs ?? []).findIndex((i) => i.widget?.name === name && i.link != null);
    return at < 0 ? undefined : at;
  };

  /** 묶음의 칸 노드 이름(`group:[<서브그래프 id>/]<순번>`). 최상위·서브그래프 어디에도 없으면 undefined. */
  function groupNodeOf(group) {
    const root = app.rootGraph ?? app.graph;
    const graphs = [['', root], ...[...(root?.subgraphs?.values?.() ?? [])].map((g) => [g.id, g])];
    for (const [scope, g] of graphs) {
      const at = (g?.groups ?? []).indexOf(group);
      if (at >= 0) return `group:${scope ? `${scope}/` : ''}${at}`;
    }
    return undefined;
  }

  /**
   * WF-002 묶음 켜기: 묶음을 가리키는 켜기 위젯(rgthree 묶음 우회기·뮤터 줄 등, value.toggled + widget.group)은
   * host의 묶음 스위치 칸(`group:[<서브그래프 id>/]<순번>.on`)을 가리키는 줄이 된다.
   */
  function groupSwitchRow(w) {
    if (!w.group || typeof w.value?.toggled !== 'boolean') return undefined;
    const from = groupNodeOf(w.group);
    if (!from) return undefined;
    const label = (typeof w.label === 'string' && w.label) || w.group.title;
    return { name: 'on', from, value: w.value.toggled, kind: 'toggle', ...(label ? { label } : {}) };
  }

  /** 위젯 하나를 칸(chains)·shape·special·uploads에 올리고, 보일 값이면 행을 돌려준다. */
  function visitWidget(acc, id, node, w) {
    const toggle = id.includes(':') ? undefined : groupSwitchRow(w);
    if (toggle) return toggle;
    if (w.hidden && !node.subgraph) {
      register(acc, `${id}.${w.name}`, node, w, id);
      return undefined;
    }
    const origin = node.subgraph ? originOf(id, node, w) : undefined;
    // 상자가 먼저 나오므로 안쪽 위젯이 값의 주인(상자)을 덮지 않는다.
    const key = origin ? `${origin.from}.${origin.name}` : `${id}.${w.name}`;
    register(acc, key, node, w, id);
    if (isAction(node, w)) return actionRow(id, node, w);
    return skipped(w) ? undefined : valueRow(acc, key, node, w, origin);
  }

  /** 값 칸 줄. 고칠 수 없는 칸(special)·올리기 칸은 따로 적어 둔다. */
  function valueRow(acc, key, node, w, origin) {
    const kind = kindOf(node, w);
    if (kind === 'special') acc.special.push(key);
    if (kind === 'upload') acc.uploads.push(key);
    const value = plain(w.value);
    if (value === null) return undefined;
    return rowOf(node, w, origin, value, kind);
  }

  const socketsIn = (node, emittedWidgets) =>
    (node.inputs ?? []).flatMap((i, slot) =>
      i.widget && (i.link == null || emittedWidgets.has(i.widget.name))
        ? []
        : [{ name: i.label ?? i.name, type: String(i.type), slot, ...(i.link != null ? { linked: true } : {}) }],
    );
  const socketsOut = (node) =>
    (node.outputs ?? []).map((o, slot) => ({
      name: o.label ?? o.name,
      type: String(o.type),
      slot,
      ...(o.links?.length ? { linked: true } : {}),
    }));

  function visitNode(acc, id, node) {
    if (!known(node)) return noteUnknown(acc, id, node);
    const widgets = (node.widgets ?? []).map((w) => visitWidget(acc, id, node, w)).filter(Boolean);
    const emittedWidgets = new Set(widgets.map((w) => w.name));
    const inputs = socketsIn(node, emittedWidgets);
    const outputs = socketsOut(node);
    if (!widgets.length && !inputs.length && !outputs.length) return;
    acc.widgets[id] = {
      widgets,
      ...(inputs.length ? { inputs } : {}),
      ...(outputs.length ? { outputs } : {}),
    };
  }

  /** 단추 줄: 이름은 지금 보이는 글(확장이 바꾸는 상태 글 포함), action은 누를 자리(노드 경로#위젯 순번). */
  function actionRow(id, node, w) {
    const name = String(w.label ?? w.name ?? '');
    return { name, value: name, kind: 'action', action: `${id}#${node.widgets.indexOf(w)}` };
  }

  // WF-002 label: 상자 위젯은 서브그래프 입력에 붙인 이름(같은 위젯 이름 switch 둘을 구분), 그 밖은 실행 중 바뀐 이름.
  function rowOf(node, w, origin, value, kind) {
    const boxed = origin && typeof w.label === 'string' && w.label !== origin.name ? w.label : undefined;
    const label = origin ? boxed : renamed(w);
    const slot = linkedSlot(node, w.name);
    return {
      name: origin?.name ?? w.name,
      value,
      kind,
      ...(slot === undefined ? {} : { linked: true, slot }),
      ...(origin ? { from: origin.from } : {}),
      ...(label ? { label } : {}),
    };
  }

  function survey() {
    const acc = {
      widgets: {},
      chains: new Map(),
      shape: [],
      uploads: [],
      special: [],
      missing: new Set(),
      notes: [],
    };
    for (const { id, node } of walk(app.rootGraph ?? app.graph)) visitNode(acc, id, node);
    const { widgets, chains, shape, uploads, special, missing, notes } = acc;
    return { widgets, chains, shape, uploads, special, missing: [...missing].sort(), notes };
  }

  let loadedSig = '';

  /** 배치(pos·size·bounding)를 제외한 논리 그래프 서명. widgetValues 직후 read의 중복 loadGraphData를 건너뛴다. */
  function graphSignature(workflow, overrides = {}) {
    if (!workflow || typeof workflow !== 'object') return '';
    const subById = new Map((workflow.definitions?.subgraphs ?? []).map((s) => [s.id, s]));
    const parts = [];
    const visit = (g, prefix) => {
      for (const n of g?.nodes ?? []) {
        const path = prefix + n.id;
        const wv = Object.hasOwn(overrides, path) ? overrides[path] : n.widgets_values;
        parts.push([path, n.type, n.mode ?? 0, wv ?? null]);
        const sub = subById.get(n.type);
        if (sub) visit(sub, `${path}:`);
      }
      parts.push(g?.links ?? []);
    };
    visit(workflow, '');
    return JSON.stringify(parts);
  }

  async function load(workflow) {
    const sig = graphSignature(workflow);
    if (sig && sig === loadedSig) return;
    loadedSig = '';
    try {
      await app.loadGraphData(workflow, true, false, null);
    } catch (err) {
      // 그래프를 다 편 뒤 탭을 만들다 실패하는 수가 있다(1.57 곡선 위젯). 노드가 모두 섰으면 읽을 수 있다.
      if (app.graph.nodes.length !== workflow.nodes.length) throw err;
    }
    await settle();
    loadedSig = sig;
  }

  /** 칸 값을 사슬의 모든 위젯에 쓰고, 값이 든 노드들을 돌려준다. */
  function write(chain, value) {
    for (const { widget } of chain) {
      if (widget.value === value) continue;
      widget.value = value;
      widget.callback?.(value);
    }
    return chain;
  }

  async function applyShape(values) {
    if (!Object.keys(values).length) return;
    loadedSig = '';
    for (const [key, value] of Object.entries(values)) {
      const chain = survey().chains.get(key);
      if (!chain) continue;
      write(chain, value);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  /** 실행 형식 → { prompt } 또는 { blocked }. */
  async function toPrompt() {
    let output;
    try {
      ({ output } = await app.graphToPrompt());
    } catch (err) {
      return { blocked: String(err?.message ?? err) };
    }
    const prompt = {};
    for (const [id, n] of Object.entries(output))
      if (n.class_type) prompt[id] = { class_type: n.class_type, inputs: n.inputs };
    return { prompt };
  }

  /** 워크플로를 열어 실행 형식과 화면 값을 읽는다. values는 입력 칸 구성이 바뀌는 값(shape)만 온다. */
  /** WF-002: 확장이 실행 중에 채운 콤보 목록(예: 원격 프로필). ComfyUI 드롭다운이 실제로 보여 주는 값이다. */
  const liveCombos = (chains) => {
    const out = {};
    for (const [key, chain] of chains) {
      const values = chain.map(({ widget }) => widget.options?.values).find(Array.isArray);
      const list = values?.filter((v) => typeof v === 'string');
      if (list?.length) out[key] = list;
    }
    return out;
  };

  async function read(workflow, values) {
    await load(workflow);
    await applyShape(values);
    const { chains, missing, notes, ...seen } = survey();
    seen.combos = liveCombos(chains);
    if (missing.length) return JSON.stringify({ ...seen, notes, blocked: `missing node types: ${missing.join(', ')}` });
    return JSON.stringify({ ...seen, notes, ...(await toPrompt()) });
  }
  /**
   * WF-003 기본값: 값을 위젯에 넣고 ComfyUI가 직렬화한 widgets_values를 노드 경로별로 돌려준다(바뀐 칸이 든 노드만).
   * 입력 칸 구성을 바꾸는 값(shape)을 먼저 넣어 안쪽 칸이 생긴 뒤 나머지를 넣는다.
   */
  async function widgetValues(workflow, values) {
    await load(workflow);
    const touched = await assign(values);
    const out = {};
    for (const [id, node] of touched) out[id] = plain(node.serialize?.().widgets_values ?? node.widgets_values ?? []);
    loadedSig = graphSignature(workflow, out);
    return JSON.stringify(out);
  }

  /** 입력 칸 구성을 바꾸는 값(shape)을 먼저 넣어 안쪽 칸이 생긴 뒤 나머지를 넣는다. 값이 든 노드를 돌려준다. */
  async function assign(values) {
    let seen = survey();
    const shapeKeys = new Set(seen.shape);
    const shapeEntries = Object.entries(values).filter(([k]) => shapeKeys.has(k));
    if (shapeEntries.length) {
      await applyShape(Object.fromEntries(shapeEntries));
      seen = survey();
    }
    const touched = new Map();
    for (const [key, value] of Object.entries(values)) {
      const chain = seen.chains.get(key);
      if (chain) for (const { id, node } of write(chain, value)) touched.set(id, node);
    }
    return touched;
  }

  // WF-004: 확장 단추·대화창. 누른 뒤 확장 요청이 끝날 때까지 기다려 결과를 한 번에 돌려준다.
  const ACT_MS = 15000;
  let base = new Map();
  const valuesOf = (chains) => new Map([...chains].map(([k, c]) => [k, JSON.stringify(plain(c[0].widget.value))]));

  /** 누름·입력 뒤의 화면: 확장이 바꾼 칸 값(누르기 전과 다른 것만)·위젯 줄·콤보 목록·떠 있는 층·알림. */
  function outcome(extra = {}) {
    const { chains, widgets } = survey();
    const values = {};
    for (const [k, v] of valuesOf(chains)) if (base.has(k) && base.get(k) !== v) values[k] = JSON.parse(v);
    return JSON.stringify({ values, widgets, combos: liveCombos(chains), ...bittenSurface.snapshot(), ...extra });
  }

  function nodeAt(path) {
    for (const { id, node } of walk(app.rootGraph ?? app.graph)) if (id === path) return node;
    return undefined;
  }

  /** 단추(노드 경로#위젯 순번)를 ComfyUI 캔버스가 부르는 것과 같은 인자로 부른다. */
  async function act(workflow, values, action) {
    await load(workflow);
    await assign(values);
    loadedSig = '';
    const at = action.lastIndexOf('#');
    const node = nodeAt(action.slice(0, at));
    const widget = node?.widgets?.[Number(action.slice(at + 1))];
    base = valuesOf(survey().chains);
    bittenSurface.begin();
    if (widget?.type !== 'button') return outcome({ error: `button not found: ${action}` });
    try {
      await widget.callback?.(widget, app.canvas, node, [0, 0], undefined);
    } catch (err) {
      await settle(ACT_MS);
      return outcome({ error: String(err?.message ?? err) });
    }
    await settle(ACT_MS);
    return outcome();
  }

  /** 비춘 대화창에서 온 손(누름·입력·닫기)을 그 요소에 전한다. 워크플로는 다시 열지 않는다. */
  async function interact(event) {
    if (!bittenSurface.dispatch(event)) return outcome({ gone: true });
    await settle(ACT_MS);
    return outcome();
  }

  return { ready, read, widgetValues, act, interact };
})();
