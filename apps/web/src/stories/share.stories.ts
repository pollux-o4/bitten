import { BBentoGrid } from '@bitten/ui';
import { ref } from 'vue';
import SharePanel from '../views/SharePanel.vue';

// 검수용(App): 함께 쓰기 제공자 칸(SHARE-001) + 누구와 쓰는지(SHARE-002). host가 아직 없어 상태를 직접 넘긴다.
export default {
  title: 'App/설정/함께 쓰기',
  component: SharePanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'SHARE-002' },
};
const flows = [
  { id: 'a', name: 'Z-Image 텍스트→이미지', shared: true },
  { id: 'b', name: 'SDXL 인물', shared: false },
];
const live = (args: Record<string, unknown>) => () => ({
  components: { BBentoGrid, SharePanel },
  setup: () => ({ args, on: ref(Boolean(args.on)), trust: ref(args.trust) }),
  template:
    '<BBentoGrid style="max-width:720px"><SharePanel v-bind="args" v-model:on="on" v-model:trust="trust" /></BBentoGrid>',
});

export const Off = { name: '꺼짐', render: live({ on: false, workflows: flows, members: [] }) };
export const NoTrust = {
  name: '켜짐 · 누구와 쓸지 고르기 전',
  render: live({ on: true, workflows: flows.map((w) => ({ ...w, shared: false })), members: [] }),
};
export const Stranger = {
  name: '잘 모르는 사람 · 보호 모드 켜짐',
  render: live({
    on: true,
    trust: 'stranger',
    tag: 'KKA',
    ip: '100.64.0.7',
    guest: { state: 'on', url: 'https://bitten.guest.ts.net' },
    workflows: flows,
    members: [],
  }),
};
export const StrangerNoTailscale = {
  name: '잘 모르는 사람 · 보호 모드 준비 전·Tailscale 연결 전',
  render: live({ on: true, trust: 'stranger', guest: { state: 'unavailable' }, workflows: flows, members: [] }),
};
export const Members = {
  name: '가족·지인 · 초대 링크와 2명',
  render: live({
    on: true,
    trust: 'close',
    workflows: flows,
    invite: 'https://pc.example.ts.net/#join/7Kq…',
    members: [
      { id: '1', name: '민지', paused: false },
      { id: '2', name: '아주아주긴별명을가진친구입니다스무자', paused: true },
    ],
  }),
};
