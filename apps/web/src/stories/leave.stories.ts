import { BBentoGrid, t } from '@bitten/ui';
import LeavePanel from '../views/LeavePanel.vue';

// 검수용(App): 참여자 나가기(SHARE-007). 방장 쪽 칸은 하위 '방장'.
export default {
  title: 'App/참여자/방 나가기',
  component: LeavePanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'SHARE-007' },
};
const live = (args: Record<string, unknown>) => () => ({
  components: { BBentoGrid, LeavePanel },
  setup: () => ({ args }),
  template: '<BBentoGrid style="max-width:720px"><LeavePanel v-bind="args" /></BBentoGrid>',
});
export const Leave = { name: '나가기', render: live({ host: '지훈' }) };
export const WrongPassword = {
  name: '나가기 · 비밀번호 틀림',
  render: live({ host: '지훈', startAt: 'choose', notice: t('error.share.signinFailed') }),
};
