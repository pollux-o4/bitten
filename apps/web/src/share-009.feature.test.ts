import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { ProfileDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { circlePeople } from './lib/feed';
import type { Photo } from './lib/photo-source';

// SHARE-009 화면 연결의 정본은 features/SHARE-009.feature. 서클 줄은 lib/feed 하나가 정한다.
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
});
