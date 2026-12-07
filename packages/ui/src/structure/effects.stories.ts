import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { BAura, BBentoGrid, BHud, BMediaTile } from '../index';

/** 화면 뒤 연출(번지는 빛). 조작 없는 배경 효과만 둔다. */
const meta: Meta = { title: 'Components/Structure/Effects' };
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
