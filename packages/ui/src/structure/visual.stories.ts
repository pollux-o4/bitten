import type { Meta, StoryObj } from '@storybook/vue3-vite';
import {
  BAura,
  BBentoGrid,
  BDeviceMark,
  BHud,
  BLinkMap,
  BMediaTile,
  BSegmentMeter,
  BStepList,
  BStepper,
} from '../index';

/** 보이는 연출: 화면 뒤 번지는 빛, 단계별 안내의 가로 단계 표시와 PC–휴대폰 연결 지도. 조작 없는 그림만 둔다. */
const meta: Meta = { title: 'Components/Structure/Visual' };
export default meta;

/** 생성 중 배경 빛: 켜고 끄며 피어남·사라짐을 본다. */
export const Aura: StoryObj = {
  args: { active: true },
  render: (args) => ({
    components: { BAura, BBentoGrid, BMediaTile, BHud },
    setup: () => ({ args }),
    template: `<div style="position:relative;min-height:320px;isolation:isolate"><BAura :active="args.active" /><BBentoGrid style="max-width:360px"><BMediaTile alt="생성 중" :span="4" :ratio="1" loading><BHud title="생성 중" detail="3/8단계" :progress="0.4" /></BMediaTile></BBentoGrid></div>`,
  }),
};

const steps = (at: number) =>
  ['이 PC', '주소', '휴대폰', '열기'].map((label, i) => ({
    id: label,
    label,
    state: i < at ? 'done' : i === at ? 'current' : 'next',
  }));

export const Stepper: StoryObj = {
  render: () => ({
    components: { BStepper, BStepList },
    setup: () => ({ rows: [0, 2, 4].map(steps), list: steps(1) }),
    // 가로(마법사 머리) 세 상태 + 세로(설정 체크리스트): 지금 단계만 동작 슬롯을 편다.
    template: `<div style="display:grid;gap:16px;max-width:520px"><BStepper v-for="(s, i) in rows" :key="i" label="설치 단계" :steps="s" /><BStepList title="설치 단계" :steps="list"><template v-for="s in list" #[s.id]><button type="button">계속</button></template></BStepList></div>`,
  }),
};

const map = (pc: string, link: string, phone: string, app: string) => ({ pc, link, phone, app });
export const LinkMap: StoryObj = {
  render: () => ({
    components: { BLinkMap },
    setup: () => ({
      rows: [
        map('active', 'off', 'off', 'off'),
        map('done', 'active', 'off', 'off'),
        map('done', 'done', 'done', 'active'),
        map('done', 'done', 'done', 'done'),
      ],
    }),
    template: `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:24px"><BLinkMap v-for="(p, i) in rows" :key="i" :parts="p" label="연결 상태" pc-label="이 PC" link-label="Tailscale" phone-label="휴대폰" /></div>`,
  }),
};

export const DeviceMark: StoryObj = {
  render: () => ({
    components: { BDeviceMark },
    setup: () => ({
      tones: ['todo', 'ready', 'done'] as const,
      sizes: ['sm', 'md', 'lg'] as const,
    }),
    template: `<div style="display:grid;gap:16px">
      <div v-for="size in sizes" :key="size" style="display:flex;flex-wrap:wrap;align-items:center;gap:16px">
        <BDeviceMark v-for="tone in tones" :key="tone" :icons="['monitor']" :tone="tone" :size="size" />
        <BDeviceMark v-for="tone in tones" :key="tone + '-m'" :icons="['phone', 'monitor']" :tone="tone" :size="size" />
      </div>
    </div>`,
  }),
};

export const SegmentMeter: StoryObj = {
  render: () => ({
    components: { BSegmentMeter },
    setup: () => ({ rows: [0, 2, 4] }),
    template: `<div style="display:grid;gap:12px;max-width:200px"><BSegmentMeter v-for="done in rows" :key="done" :done="done" :total="4" label="설치 진행" /></div>`,
  }),
};
