// SHARE-001 12: 방 이름표 칸의 상태. 규칙 판정은 host와 같은 함수(roomTag), 여기는 화면 상태만 정한다.
import { homeName, roomTag } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { checkField } from './field-check';

export interface TagField {
  /** 친구 홈 화면 이름. 입력이 규칙 밖이면 저장된 이름을 그대로 보인다. */
  preview: string;
  /** 규칙 밖 입력(빈칸은 아직 입력 중이라 오류로 보지 않는다). */
  invalid: boolean;
  /** 바꿀 값. 규칙 안이고 저장된 값과 다를 때만 있다. */
  next?: string;
}

export function tagField(draft: string, saved?: string): TagField {
  const { value, reason } = checkField(draft, roomTag);
  if (value === undefined) return { preview: homeName(saved), invalid: reason !== undefined };
  return { preview: homeName(value), invalid: false, ...(value !== saved ? { next: value } : {}) };
}

/** 바꾼 뒤 알림: 새 이름과, 이미 설치한 친구 홈 화면은 바로 바뀌지 않을 수 있다는 안내. */
export const tagSavedMessage = (tag: string) => t('share.tag.saved', { name: homeName(tag) });
