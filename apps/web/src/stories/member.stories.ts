import MemberApp from '../views/MemberApp.vue';
import { scenario } from './scenario';

// 검수용(App): 참여자 앱 4탭(SHARE-003). 탭·칸은 surfaces 표가 정한다.
const joined = async () => {
  localStorage.setItem('bitten-member', '1');
  await scenario('idle', 'home')();
};
export default {
  title: 'App/홈/참여자 앱',
  component: MemberApp,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'SHARE-003' },
  loaders: [joined],
};
export const Home = { name: '홈' };
