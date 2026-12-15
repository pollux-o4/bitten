import MemberApp from '../views/MemberApp.vue';
import { joined } from './scenario';

// 검수용(App): 참여자 설정 탭(SHARE-003). 칸은 surfaces 표가 정한다.
export default {
  title: 'App/참여자/설정/전체',
  component: MemberApp,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'SHARE-003' },
};
export const Settings = { name: '설정 · 설치 카드·테마/언어', loaders: [joined('idle', 'settings')] };
