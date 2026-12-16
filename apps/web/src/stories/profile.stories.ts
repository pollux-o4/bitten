import { sharedGalleryApi } from '../lib/share-api';
import FeedView from '../views/FeedView.vue';
import ProfileEditSheet from '../views/ProfileEditSheet.vue';
import { scenario, withGallery } from './scenario';

// 검수용(App): 서클 프로필(SHARE-009). 피드 서클 줄에서 사람을 눌러 들어간다. 부품은 Components/Structure/Photos/Circle/Feed.
// 프로필은 주소 항목(#gallery/@<author>)이다. 가짜 host의 열쇠는 a-<이름>, 방장은 host.
const MINE = '@a-민지';
const JISU = '@a-지수';
const HOST = '@host';
export default {
  title: 'App/공통/프로필',
  component: FeedView,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'SHARE-009' },
  args: { side: 'member' },
  decorators: [withGallery],
};
export const Mine = {
  name: '내 프로필 · 아바타·소개·편집',
  loaders: [scenario('shared-circle', 'gallery', MINE)],
};
export const Other = {
  name: '지수 프로필 · 게시물 격자',
  loaders: [scenario('shared-circle', 'gallery', JISU)],
};
export const Plain = {
  name: '방장 · 소개·아바타 없음',
  loaders: [scenario('shared-circle', 'gallery', HOST)],
};

// 편집 시트만 바로 띄운다: 기본 · 등록해 둔 그림 · 게시물 칸, 갤러리·기기 출처, 이름·소개.
export const Edit = {
  name: '편집 시트 · 아바타 출처·이름·소개',
  loaders: [scenario('shared-circle', 'gallery')],
  render: () => ({
    components: { ProfileEditSheet },
    setup: () => ({
      api: sharedGalleryApi.member,
      person: {
        key: 'a-민지',
        name: '민지',
        host: false,
        me: true,
        bio: '노을 수집가 · 매일 한 장',
        avatarAt: 1,
        posts: 1,
      },
    }),
    template: '<ProfileEditSheet open :api="api" :person="person" :posts="[]" />',
  }),
};
