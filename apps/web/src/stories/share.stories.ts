import { BBentoGrid } from '@bitten/ui';
import { ref } from 'vue';
import SharePanel from '../views/SharePanel.vue';

// 검수용(App): 함께 쓰기 제공자 칸(SHARE-001) + 누구와 쓰는지(SHARE-002). host가 아직 없어 상태를 직접 넘긴다.
export default {
  title: 'App/방장/설정/방 공유/초대와 사람',
  component: SharePanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'SHARE-002' }, // 초대 한 장·포트: SHARE-014,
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
  name: '켜짐 · 누구와 쓸지 고르기 전 · 도우미 꺼짐',
  render: live({ on: true, workflows: flows.map((w) => ({ ...w, shared: false })), members: [] }),
};
export const Stranger = {
  name: '잘 모르는 사람 · 접근 규칙',
  render: live({
    on: true,
    trust: 'stranger',
    tag: 'KKA',
    ip: '100.64.0.7',
    assistReady: true,
    memberAssist: false,
    workflows: flows,
    members: [],
  }),
};
export const StrangerNoTailscale = {
  name: '잘 모르는 사람 · Tailscale 연결 전',
  render: live({ on: true, trust: 'stranger', workflows: flows, members: [] }),
};
export const Members = {
  name: '가족·지인 · 초대 한 장(QR 두 장)과 2명',
  render: live({
    on: true,
    trust: 'close',
    workflows: flows,
    invite: 'https://pc.example.ts.net:41873/#join/7KqZx2mPw9LrT4vB',
    deviceLink: 'https://login.tailscale.com/admin/invite/AbCdEf123456',
    assistReady: true,
    memberAssist: true,
    members: [
      { id: '1', name: '민지', paused: false, runs: 12, quota: { maxRuns: 20, until: Date.UTC(2026, 11, 19, 14, 0) } },
      { id: '3', name: '지수', paused: false, noAssist: true, runs: 3, quota: { maxRuns: 10 } },
      { id: '2', name: '아주아주긴별명을가진친구입니다스무자', paused: true, runs: 0 },
    ],
  }),
};
