// SHARE-001 12
import { homeName, roomTag } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { checkField, editField } from './field-check';

export interface TagField {
  preview: string;
  invalid: boolean;
  next?: string;
}

export function tagField(draft: string, saved?: string): TagField {
  return { preview: homeName(checkField(draft, roomTag).value ?? saved), ...editField(draft, saved, roomTag) };
}

export const tagSavedMessage = (tag: string) => t('share.tag.saved', { name: homeName(tag) });
