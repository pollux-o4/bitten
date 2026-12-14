import { BBentoGrid } from '@bitten/ui';
import JoinPanel from '../views/JoinPanel.vue';

// 검수용(App): 참여자 입구의 막힌 갈래(SHARE-001 4). 살아 있는 초대는 App/홈/계정(SHARE-005).
export default {
  title: 'App/홈/초대',
  component: JoinPanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'SHARE-001' },
  decorators: [
    () => ({ components: { BBentoGrid }, template: '<BBentoGrid style="max-width:480px"><story /></BBentoGrid>' }),
  ],
};
export const Expired = { name: '링크 만료', args: { state: 'expired', host: '지훈' } };
export const Offline = { name: 'PC 꺼짐', args: { state: 'offline', host: '지훈' } };
export const Welcome = { name: '처음 온 사람', args: { state: 'welcome', host: '지훈', passkey: true } };
export const WelcomeBad = {
  name: '처음 온 사람 · 링크 못 알아봄',
  args: { state: 'welcome', host: '지훈', bad: true },
};
