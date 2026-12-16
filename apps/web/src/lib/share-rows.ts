// SHARE-001 공개 목록 한 줄의 규칙(화면과 분리). 친구가 실행할 수 없는 워크플로(ADR-0034 판정)는
// 까닭을 줄 설명에 두고 새로 공개는 막는다. 이미 공개돼 있으면 거두는 길은 남긴다.
import type { MemberBlock } from '@bitten/contracts';
import type { CopyKey } from '@bitten/ui';

export interface ShareRow {
  readonly id: string;
  readonly name: string;
  readonly shared: boolean;
  /** host 판정. 실행 가능하거나 아직 모르면(상세를 못 읽음) undefined — 막지 않는다. */
  readonly block?: MemberBlock | undefined;
}

const BLOCKED: Record<MemberBlock, CopyKey> = {
  noResult: 'share.workflow.noResult',
  unsupported: 'share.workflow.unsupported',
  nodeMissing: 'share.workflow.nodeMissing',
};

export function rowState(w: ShareRow): { meta: CopyKey; disabled: boolean } {
  if (w.block) return { meta: BLOCKED[w.block], disabled: !w.shared };
  return { meta: w.shared ? 'share.workflow.public' : 'share.workflow.private', disabled: false };
}
