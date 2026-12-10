import type { WorkflowDetailDto } from '@bitten/contracts';

/**
 * 노드를 사람에게 보일 이름. 작성자가 붙인 제목(또는 서브그래프 이름)이 있으면 그것, 아니면 용어집 한국어 이름,
 * 그것도 없으면(커스텀 노드) ComfyUI 이름. 지도·값 목록·노드 시트가 같은 규칙을 쓴다.
 */
export type Terms = NonNullable<WorkflowDetailDto['terms']>;

export function nodeLabel(node: { type: string; title?: string | undefined }, terms: Terms | undefined): string {
  const own = node.title && node.title !== node.type ? node.title : undefined;
  return own ?? terms?.[node.type]?.name ?? node.title ?? node.type;
}

/** 한 줄 설명(용어집). 모르는 노드는 undefined. */
export const nodeDesc = (type: string, terms: Terms | undefined) => terms?.[type]?.desc;
