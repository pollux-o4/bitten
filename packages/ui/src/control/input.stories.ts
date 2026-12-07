import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BDial, BSegmented, BWell } from '../index';

const meta: Meta = { title: 'Components/Control/Input' };
export default meta;
export const Prompt: StoryObj = {
  render: () => ({
    components: { BWell },
    setup: () => ({ t: ref('') }),
    template: `<div style="max-width:340px;padding:12px"><BWell v-model="t" label="프롬프트" placeholder="어떤 장면을 만들까요?" /></div>`,
  }),
};
export const Segmented: StoryObj = {
  render: () => ({
    components: { BSegmented },
    setup: () => ({ a: ref('1:1'), opts: ['1:1', '4:5', '9:16', '16:9'].map((v) => ({ value: v, label: v })) }),
    template: `<div style="max-width:340px;padding:12px"><BSegmented v-model="a" label="비율" :options="opts" /></div>`,
  }),
};
export const Dials: StoryObj = {
  render: () => ({
    components: { BDial },
    setup: () => ({ r: ref('4:5'), n: ref(2), s: ref(28) }),
    template: `<div style="display:flex;gap:16px;padding:12px"><BDial v-model="r" label="비율" :options="['1:1','4:5','16:9']" /><BDial v-model="n" label="장" :options="[1,2,4]" /><BDial v-model="s" label="스텝" :options="[20,28,40]" /></div>`,
  }),
};
