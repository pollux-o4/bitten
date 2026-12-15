import { BBentoGrid } from '@bitten/ui';
import JoinPanel from '../views/JoinPanel.vue';
import WelcomePanel from '../views/WelcomePanel.vue';

// 검수용(App): 참여자 입구 중 계정 칸이 아닌 갈래(SHARE-001 4·4a). 살아 있는 초대는 App/홈/계정(SHARE-005).
export default {
  title: 'App/참여자/초대',
  component: JoinPanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'SHARE-001' },
  decorators: [
    () => ({ components: { BBentoGrid }, template: '<BBentoGrid style="max-width:480px"><story /></BBentoGrid>' }),
  ],
};
export const Expired = { name: '링크 만료', args: { state: 'expired', host: '지훈' } };
export const Offline = { name: 'PC 꺼짐', args: { state: 'offline', host: '지훈' } };
export const Welcome = {
  name: '처음 온 사람',
  render: () => ({ components: { WelcomePanel }, template: '<WelcomePanel host="지훈" passkey />' }),
};
