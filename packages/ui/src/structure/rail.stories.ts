import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { BRail, BTile, BToggle } from '../index';

/** 넘기는 카드 줄(UI-007): 1장·2장·3장·12장, 띄어쓰기 없는 긴 이름. 칸(BTile) 안에서 칸 여백까지 번지는지 본다. */
const meta: Meta = { title: 'Components/Structure/Photos/Rail' };
export default meta;

const LONG = 'image_moss_image_t2i_extremely_long_group_name_without_spaces';
const cards = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `c${i}`, name: i % 3 === 2 ? LONG : `img${i + 1}`, on: i % 4 !== 3 }));
const render = (n: number) => () => ({
  components: { BRail, BToggle, BTile },
  setup: () => ({ items: cards(n) }),
  template: `
    <BTile style="max-width:620px">
      <BRail :items="items" :item-key="(c) => c.id" label="이미지">
        <template #default="{ item }">
          <div style="display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;min-height:44px">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600">{{ item.name }}</span>
            <BToggle :model-value="item.on" :label="item.name" />
          </div>
          <div :style="{aspectRatio:'1',borderRadius:'14px',background:'var(--well, #2a2a28)',opacity:item.on?1:.4}" />
        </template>
      </BRail>
    </BTile>`,
});
export const One: StoryObj = { name: '1장 · 넘기지 않음', render: render(1) };
export const Two: StoryObj = { name: '2장 · 폭에 따라 나눔/넘김', render: render(2) };
export const Three: StoryObj = { name: '3장', render: render(3) };
export const Many: StoryObj = { name: '12장 · 긴 이름', render: render(12) };
