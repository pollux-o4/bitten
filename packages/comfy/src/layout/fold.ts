// 큰 단계 하나를 서브그래프로 접는다.
import { createHash } from 'node:crypto';
import { type counter, emit } from './emit.ts';
import { BOUNDARY_W, GAP_COL, type LNode, NODE_TITLE, type Src, snap } from './node.ts';
import { place } from './place.ts';
import { STAGES, type Stage } from './stages.ts';
import type { Port, Subgraph } from './ui.ts';

const uuid = (seed: string) => {
  const h = createHash('sha1').update(seed).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

/** 한 단계를 서브그래프로 접는다: 정의 하나 + 루트에서 그 자리를 대신할 인스턴스 노드 하나. */
export function fold(all: LNode[], stage: Stage, name: string, wfName: string, ids: ReturnType<typeof counter>) {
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
