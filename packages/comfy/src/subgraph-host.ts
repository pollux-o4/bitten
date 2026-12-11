// WF-002: 서브그래프 컨테이너(바깥 상자)의 입력·위젯 값 해석. 지도(nodeWidgets)와 실행 변환(toPrompt)이 함께 쓰는 유일한 규칙.
import { linkOf, type SubgraphDef, type UiNode } from './ui-workflow.ts';

/** 컨테이너 위젯 하나: 정의 입력 자리 · 저장 값 · 값이 들어가는 안쪽 노드 id(예전 형식이면 없음) · 편집기에서 붙인 이름. */
export interface HostWidget {
  readonly slot: number;
  readonly name: string;
  readonly value: unknown;
  readonly target?: string;
  readonly label?: string;
}

/** 정의 입력 자리(slot) 기준으로 본 컨테이너. */
export interface HostView {
  /** 정의 입력 자리 → 컨테이너 inputs 자리(저장된 컨테이너 inputs는 정의보다 낡을 수 있어 이름으로 맞춘다). */
  inputAt(slot: number): number;
  /** 정의 입력 자리 → 위젯 값. 컨테이너에서 연결된 입력은 값이 아니라 빠진다. 자리 순서. */
  readonly widgets: ReadonlyMap<number, HostWidget>;
}

/** 위젯 달린 입력 하나(값 붙이기 전). */
type Slot = Omit<HostWidget, 'value'> & { readonly linked: boolean };

/**
 * 현재 형식: 프론트엔드는 정의 입력으로 컨테이너 위젯을 다시 만들고 widgets_values를 그 순서로 저장한다.
 * 위젯 달린 정의 입력 = 안쪽 대상 입력에 widget이 있는 것.
 */
function fromDefinition(def: SubgraphDef, isLinked: (slot: number) => boolean): Slot[] {
  const links = new Map(def.links.map((l) => [linkOf(l).id, linkOf(l)]));
  const nodes = new Map(def.nodes.map((n) => [String(n.id), n]));
  return def.inputs.flatMap((port, slot) => {
    const link = links.get(port.linkIds?.[0] ?? Number.NaN);
    const widget = link && nodes.get(String(link.target_id))?.inputs?.[link.target_slot]?.widget;
    if (!link || !widget) return [];
    const target = String(link.target_id);
    return [{ slot, name: widget.name, target, linked: isLinked(slot), ...(port.label ? { label: port.label } : {}) }];
  });
}

/** 예전 형식(정의로 알 수 없을 때): 컨테이너 inputs 중 위젯 달린 것의 순서. */
function fromHostInputs(host: UiNode): Slot[] {
  return (host.inputs ?? []).flatMap((input, slot) =>
    input.widget ? [{ slot, name: input.widget.name, linked: input.link != null }] : [],
  );
}

const cache = new WeakMap<UiNode, HostView>();

/** 컨테이너 해석. 컨테이너마다 한 번만 계산한다 — 시간 O(입력 + 연결), 이후 조회 O(1). */
export function hostView(host: UiNode, def: SubgraphDef): HostView {
  const hit = cache.get(host);
  if (hit) return hit;
  const inputs = host.inputs ?? [];
  const byName = new Map(inputs.map((input, i) => [input.name, i]));
  const inputAt = (slot: number) => byName.get(def.inputs[slot]?.name ?? '') ?? slot;
  const isLinked = (slot: number) => inputs[inputAt(slot)]?.link != null;
  const defined = fromDefinition(def, isLinked);
  const slots = defined.length ? defined : fromHostInputs(host);
  const wv = Array.isArray(host.widgets_values) ? host.widgets_values : [];
  const widgets = new Map<number, HostWidget>();
  slots.forEach(({ linked, ...w }, i) => {
    if (i < wv.length && !linked) widgets.set(w.slot, { ...w, value: wv[i] });
  });
  const view = { inputAt, widgets };
  cache.set(host, view);
  return view;
}
