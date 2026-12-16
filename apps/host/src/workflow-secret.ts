// SEC-001: 비밀 칸 가림의 호스트 한 곳. 상세는 값을 비우고 상태만, 값 묶음은 비밀 칸을 뺀다.
import type { WorkflowDetailDto, WorkflowLayoutDto } from '@bitten/contracts';
import { isSecretInput, isSecretKey, secretState } from '@bitten/domain';

type Parts = Pick<WorkflowLayoutDto, 'nodes'>;

const hide = <T extends { value: unknown }>(item: T, secret: boolean): T =>
  secret ? { ...item, value: '', secret: secretState(item.value) } : item;

function hideNodes<T extends Parts>(layout: T): T {
  return {
    ...layout,
    nodes: layout.nodes.map((n) =>
      n.widgets ? { ...n, widgets: n.widgets.map((w) => hide(w, isSecretInput(w.name))) } : n,
    ),
  };
}

function hideLayout(layout: WorkflowLayoutDto): WorkflowLayoutDto {
  const subs = layout.subgraphs;
  return {
    ...hideNodes(layout),
    ...(subs ? { subgraphs: Object.fromEntries(Object.entries(subs).map(([k, s]) => [k, hideNodes(s)])) } : {}),
  };
}

function hideGraph(graph: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(graph).map(([id, node]) => {
      const inputs = (node as { inputs?: Record<string, unknown> }).inputs;
      if (!inputs || !Object.keys(inputs).some(isSecretInput)) return [id, node];
      const shown = Object.fromEntries(
        Object.entries(inputs).map(([k, val]) => [k, isSecretInput(k) && !Array.isArray(val) ? '' : val]),
      );
      return [id, { ...(node as object), inputs: shown }];
    }),
  );
}

export function redactDetail(detail: WorkflowDetailDto): WorkflowDetailDto {
  return {
    ...detail,
    options: detail.options.map((o) => hide(o, isSecretKey(o.key))),
    ...(detail.layout ? { layout: hideLayout(detail.layout) } : {}),
    graph: hideGraph(detail.graph),
  };
}

export const withoutSecrets = (values: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(values).filter(([k]) => !isSecretKey(k)));
