// SHARE-009 2: 프로필 편집의 아바타 고르기 상태. 화면과 떼어 순수하게 잰다.
import { AVATAR_IMAGE } from '@bitten/contracts';
import { type Ref, ref } from 'vue';
import type { Person } from './feed';
import { blobBytes, shrinkImage } from './image-shrink';
import type { SharedGalleryApi } from './share-api';

/**
 * none 기본 · post 내 게시물 · own 이미 등록한 그림 유지 · pool 생성 풀의 그림 · file 기기 파일.
 * pool·file만 새 그림을 올린다.
 */
export type FreshAvatar = { kind: 'pool'; id: string; src: string } | { kind: 'file'; blob: Blob; src: string };
export type AvatarChoice = { kind: 'none' } | { kind: 'post'; id: string } | { kind: 'own' } | FreshAvatar;

export const draftOf = (p: Pick<Person, 'avatar' | 'avatarAt'>): AvatarChoice =>
  p.avatar ? { kind: 'post', id: p.avatar } : p.avatarAt !== undefined ? { kind: 'own' } : { kind: 'none' };

export interface AvatarDraft {
  choice: Ref<AvatarChoice>;
  fresh: Ref<FreshAvatar | undefined>;
  reset: (p?: Pick<Person, 'avatar' | 'avatarAt'>) => void;
  release: () => void;
  choose: (c: AvatarChoice) => void;
  takePool: (id: string, src: string) => void;
  takeFile: (blob: Blob) => void;
  is: (kind: AvatarChoice['kind'], id?: string) => boolean;
}

export function useAvatarDraft(): AvatarDraft {
  const choice = ref<AvatarChoice>({ kind: 'none' });
  const fresh = ref<FreshAvatar | undefined>();
  let liveUrl: string | undefined;

  const revoke = () => {
    if (liveUrl) URL.revokeObjectURL(liveUrl);
    liveUrl = undefined;
  };
  const release = () => {
    revoke();
    fresh.value = undefined;
  };
  const reset = (p?: Pick<Person, 'avatar' | 'avatarAt'>) => {
    release();
    choice.value = p ? draftOf(p) : { kind: 'none' };
  };
  const choose = (c: AvatarChoice) => {
    choice.value = c;
  };
  const takePool = (id: string, src: string) => {
    revoke();
    const next: FreshAvatar = { kind: 'pool', id, src };
    fresh.value = next;
    choice.value = next;
  };
  const takeFile = (blob: Blob) => {
    revoke();
    liveUrl = URL.createObjectURL(blob);
    const next: FreshAvatar = { kind: 'file', blob, src: liveUrl };
    fresh.value = next;
    choice.value = next;
  };
  const is = (kind: AvatarChoice['kind'], id?: string) =>
    choice.value.kind === kind && (id === undefined || ('id' in choice.value && choice.value.id === id));

  return { choice, fresh, reset, release, choose, takePool, takeFile, is };
}

/** 새로 올릴 그림(pool·file)은 줄여서, 나머지는 프로필 PATCH의 avatar 값으로. */
export async function saveAvatarProfile(
  api: Pick<SharedGalleryApi, 'updateProfile' | 'setAvatar'>,
  fields: string | { name?: string; bio: string },
  draft: AvatarChoice,
  poolBytes: (id: string) => Promise<Uint8Array>,
): Promise<void> {
  const patch =
    typeof fields === 'string'
      ? { bio: fields }
      : { ...(fields.name !== undefined ? { name: fields.name } : {}), bio: fields.bio };
  if (draft.kind === 'pool' || draft.kind === 'file') {
    const source =
      draft.kind === 'file' ? draft.blob : new Blob([(await poolBytes(draft.id)) as Uint8Array<ArrayBuffer>]);
    await api.setAvatar(await blobBytes(await shrinkImage(source, AVATAR_IMAGE.edge)));
    await api.updateProfile(patch);
    return;
  }
  const avatar = draft.kind === 'post' ? draft.id : draft.kind === 'none' ? null : undefined;
  await api.updateProfile({ ...patch, ...(avatar !== undefined ? { avatar } : {}) });
}
