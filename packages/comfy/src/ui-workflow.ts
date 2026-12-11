// 저장된 ComfyUI UI 워크플로(0.4)를 읽을 때의 모양.
interface UiInput {
  readonly name: string;
  readonly type?: string;
  readonly link?: number | null;
  readonly widget?: { readonly name: string };
}
export interface UiNode {
  readonly id: number | string;
  readonly type: string;
  readonly mode?: number;
  readonly title?: string;
  readonly inputs?: readonly UiInput[];
  readonly outputs?: readonly { readonly type?: string; readonly links?: readonly number[] | null }[];
  readonly widgets_values?: readonly unknown[] | Readonly<Record<string, unknown>>;
  readonly properties?: Readonly<Record<string, unknown>>;
}
export type LinkTuple = readonly [number, number | string, number, number | string, number, string?];
export interface LinkObj {
  readonly id: number;
  readonly origin_id: number | string;
  readonly origin_slot: number;
  readonly target_id: number | string;
  readonly target_slot: number;
}
interface Port {
  readonly name: string;
  /** 편집기에서 붙인 이름. */
  readonly label?: string;
  readonly linkIds?: readonly number[];
}
export interface SubgraphDef {
  readonly id: string;
  readonly nodes: readonly UiNode[];
  readonly links: readonly (LinkObj | LinkTuple)[];
  readonly inputs: readonly Port[];
  readonly outputs: readonly Port[];
}
export interface UiWorkflow {
  readonly nodes: readonly UiNode[];
  readonly links: readonly (LinkObj | LinkTuple)[];
  readonly definitions?: { readonly subgraphs?: readonly SubgraphDef[] };
}

/** 저장 형식이 둘(객체·튜플)인 연결을 객체로. */
export function linkOf(l: LinkObj | LinkTuple): LinkObj {
  if (!Array.isArray(l)) return l as LinkObj;
  const [id, origin_id, origin_slot, target_id, target_slot] = l as LinkTuple;
  return { id, origin_id, origin_slot, target_id, target_slot };
}

/** 엔진에 없는, 프론트엔드에만 있는 노드. 프롬프트에 들어가지 않고 연결은 건너 뛴다. */
export const VIRTUAL = new Set(['Reroute', 'PrimitiveNode', 'Note', 'MarkdownNote']);
