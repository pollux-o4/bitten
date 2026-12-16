import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { ProfileDto } from '@bitten/contracts';
import { expect, vi } from 'vitest';
import { saveAvatarProfile, useAvatarDraft } from './lib/avatar-draft';
import { circlePeople } from './lib/feed';
import type { Photo } from './lib/photo-source';

// SHARE-009 화면 연결의 정본은 features/SHARE-009.feature. 서클 줄은 lib/feed 하나가 정한다.
vi.mock('./lib/image-shrink', () => ({
  shrinkImage: async (b: Blob) => b,
  blobBytes: async (b: Blob) => new Uint8Array(await b.arrayBuffer()),
}));

const feature = await loadFeature('apps/web/features/SHARE-009.feature');

const key = (n: string) => (n === '방장' ? 'host' : `a-${n}`);
const profile = (n: string): ProfileDto => ({
  author: key(n),
  host: n === '방장',
  mine: n === '나',
  posts: n === '지수' ? 2 : 0,
  ...(n === '방장' || n === '나' ? {} : { name: n }),
  ...(n === '지수' ? { avatar: 'p0' } : {}),
});

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'share_009_circle_order 서클 줄은 나를 맨 앞에, 다음은 최근에 올린 순, 안 올린 사람은 끝에 둔다',
    ({ Given, Then, And }) => {
      let people: ReturnType<typeof circlePeople> = [];
      Given('프로필 {string}과 최근 순으로 {string}가 올린 목록', (_, all: string, posted: string) => {
        const items: Photo[] = posted.split(',').map((n, i) => ({
          id: `p${i}`,
          createdAt: -i,
          alt: '',
          author: key(n),
          ...(n === '방장' ? {} : { by: n }),
        }));
        people = circlePeople(items, all.split(',').map(profile));
      });
      Then('서클 줄은 {string}이다', (_, names: string) => {
        expect(people.map((p) => p.name).join()).toBe(names);
      });
      And('{string}의 아바타와 게시물 수는 프로필 값을 따른다', (_, n: string) => {
        expect(people.find((p) => p.name === n)).toMatchObject({ avatar: 'p0', posts: 2 });
      });
    },
  );

  Scenario(
    'share_009_avatar_pick 새로 고른 그림은 다른 칸을 눌렀다 돌아와도 남고, 저장은 고른 출처대로 나간다',
    ({ Given, When, Then, And }) => {
      const draft = useAvatarDraft();
      const revoked: string[] = [];
      const api = { updateProfile: vi.fn(async () => ({}) as never), setAvatar: vi.fn(async () => ({}) as never) };
      Given('게시물 "p1"을 아바타로 쓰는 내 프로필 편집을 연다', () => {
        // 단계마다 mock이 복원되므로 spy 대신 직접 바꿔 시나리오 끝까지 기록한다.
        URL.createObjectURL = () => 'blob:x';
        URL.revokeObjectURL = (u) => void revoked.push(u);
        draft.reset({ avatar: 'p1' });
        expect(draft.is('post', 'p1')).toBe(true);
      });
      When('기기 파일을 고르고 "기본"을 눌렀다가 새 그림 칸을 다시 누른다', () => {
        draft.takeFile(new Blob([new Uint8Array([7])]));
        draft.choose({ kind: 'none' });
        const fresh = draft.fresh.value;
        if (fresh) draft.choose(fresh);
      });
      Then('새 그림이 골라져 있고 저장하면 줄인 그림을 올린 뒤 소개만 고친다', async () => {
        expect(draft.is('file')).toBe(true);
        await saveAvatarProfile(api, { bio: '소개' }, draft.choice.value, vi.fn());
        expect(api.setAvatar).toHaveBeenCalledWith(new Uint8Array([7]));
        expect(api.updateProfile).toHaveBeenCalledWith({ bio: '소개' });
      });
      And('다시 열면 미리보기 주소는 놓이고 "p1"이 골라져 있다', () => {
        draft.reset({ avatar: 'p1' });
        expect(revoked).toEqual(['blob:x']);
        expect(draft.fresh.value).toBeUndefined();
        expect(draft.is('post', 'p1')).toBe(true);
      });
    },
  );
});
