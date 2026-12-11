// 배치된 노드를 ComfyUI UI 노드·링크로 옮긴다.
import type { LNode, Src } from './node.ts';
import { type Placed, topo } from './place.ts';
import type { SubLink, UiInput, UiNode } from './ui.ts';

/** 노드·링크 id 발급기. 루트와 서브그래프가 같은 발급기를 써서 id가 겹치지 않는다. */
export function counter() {
  let node = 0;
  let link = 0;
  let group = 0;
  return { node: () => ++node, link: () => ++link, group: () => ++group, last: () => ({ node, link, group }) };
}

export interface Scope {
  nodes: UiNode[];
  links: SubLink[];
  ids: Map<string, number>;
}

/** 배치된 노드를 UI 노드와 링크로 만든다. '@in'/'@out'은 서브그래프 경계(-10/-20). */
export function emit(nodes: LNode[], placed: Placed, ids: ReturnType<typeof counter>, order0 = 0): Scope {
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
