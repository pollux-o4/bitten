import MemberApp from '../views/MemberApp.vue';
import { scenario } from './scenario';

// 검수용(App): 참여자 앱 4탭(SHARE-003). 탭·칸은 surfaces 표가 정한다. 진행 칸은 방장 홈과 같은 JobProgressTile(JOB-002).
const joined =
  (s: Parameters<typeof scenario>[0], view: Parameters<typeof scenario>[1] = 'home') =>
  async () => {
    localStorage.setItem('bitten-member', '1');
    await scenario(s, view)();
  };
export default {
  title: 'App/참여자/앱',
  component: MemberApp,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'SHARE-003' },
};
export const Home = { name: '홈 · 다 만듦', loaders: [joined('idle')] };
export const Running = { name: '홈 · 만드는 중(미리보기)', loaders: [joined('member-running')] };
export const WaitingExtreme = {
  name: '홈 · 대기 중(극한: 긴 이름·큰 수, 보통 값은 App/방장/홈/생성)',
  loaders: [joined('member-waiting-extreme')],
};
export const Failed = { name: '홈 · 그림 안 나옴', loaders: [joined('member-failed')] };
export const TwoEngines = {
  name: '홈 · 엔진 둘(하나 꺼짐) · 박스 글까지 연 워크플로',
  loaders: [joined('member-two-engines')],
};
export const Settings = {
  name: '설정 · 설치 카드·테마/언어',
  loaders: [joined('idle', 'settings')],
};
