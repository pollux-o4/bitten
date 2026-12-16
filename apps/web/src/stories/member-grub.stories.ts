import { BBentoGrid } from '@bitten/ui';
import { useAssist } from '../lib/assist';
import MemberGrubSettings from '../views/MemberGrubSettings.vue';

// 검수용(App): 참여자 설정 › Grub(SHARE-001 13). 방장이 열었는지에 따라 스위치가 생긴다.
export default {
  title: 'App/참여자/설정/Grub',
  component: MemberGrubSettings,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'SHARE-001' },
};
const live = (enabled: boolean) => () => ({
  components: { BBentoGrid, MemberGrubSettings },
  setup: () => {
    useAssist().state.brief = enabled ? { enabled, model: 'qwen3-vl-8b' } : { enabled };
  },
  template: '<BBentoGrid style="max-width:720px"><MemberGrubSettings /></BBentoGrid>',
});
export const Open = { name: '방장이 열어 줌', render: live(true) };
export const Closed = { name: '방장이 아직 안 엶', render: live(false) };
