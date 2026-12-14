// SHARE-001 공개 목록 한 줄의 규칙(화면과 분리). 그림을 만들지 않는 워크플로는 친구에게 늘 보이지 않으므로
// 까닭을 줄 설명에 두고 새로 공개는 막는다. 이미 공개돼 있으면 거두는 길은 남긴다.
import type { CopyKey } from '@bitten/ui';

export interface ShareRow {
  readonly id: string;
  readonly name: string;
  readonly shared: boolean;
  /** 그림을 만드는가. 아직 모르면(상세를 못 읽음) undefined — 막지 않는다. */
  readonly picture?: boolean | undefined;
  /** 친구 프롬프트보다 고정 글이 그림을 더 정하는가(promptOverridden). 고칠 곳은 홈 「편집」. */
  readonly overridden?: boolean | undefined;
}

export function rowState(w: ShareRow): { meta: CopyKey; disabled: boolean } {
  if (w.picture === false) return { meta: 'share.workflow.noPicture', disabled: !w.shared };
  if (w.shared && w.overridden) return { meta: 'share.workflow.overridden', disabled: false };
  return { meta: w.shared ? 'share.workflow.public' : 'share.workflow.private', disabled: false };
}
