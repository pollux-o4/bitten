import { BBentoGrid } from '@bitten/ui';
import JoinPanel from '../views/JoinPanel.vue';

// 검수용(App): 참여자가 초대 링크를 열면 보는 첫 화면(SHARE-001 4). 이름만 묻는다.
export default {
  title: 'App/홈/초대',
  component: JoinPanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'SHARE-001' },
  decorators: [
    () => ({ components: { BBentoGrid }, template: '<BBentoGrid style="max-width:480px"><story /></BBentoGrid>' }),
  ],
};
export const Invite = { name: '이름 입력', args: { state: 'invite', host: '지훈' } };
export const Expired = { name: '링크 만료', args: { state: 'expired', host: '지훈' } };
export const Offline = { name: 'PC 꺼짐', args: { state: 'offline', host: '지훈' } };
