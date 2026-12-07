import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BChip, BDial, BPressButton, BSegmented, BToggle, BWell } from '../index';

const meta: Meta = { title: 'Control (Neumorphic)/Controls' };
export default meta;
export const Buttons: StoryObj = {
  render: () => ({
    components: { BPressButton },
    template: `<div style="display:flex;gap:16px;flex-wrap:wrap;padding:12px"><BPressButton variant="primary">생성</BPressButton><BPressButton>다시</BPressButton><BPressButton shape="round" label="즐겨찾기">♡</BPressButton><BPressButton disabled>비활성</BPressButton></div>`,
  }),
};
export const Dials: StoryObj = {
  render: () => ({
    components: { BDial },
    setup: () => ({ r: ref('4:5'), n: ref(2), s: ref(28) }),
    template: `<div style="display:flex;gap:16px;padding:12px"><BDial v-model="r" label="비율" :options="['1:1','4:5','16:9']" /><BDial v-model="n" label="장" :options="[1,2,4]" /><BDial v-model="s" label="스텝" :options="[20,28,40]" /></div>`,
  }),
};
export const ChipsAndToggle: StoryObj = {
  render: () => ({
    components: { BChip, BToggle },
    setup: () => ({ f: ref('전체'), on: ref(true) }),
    template: `<div style="display:flex;gap:10px;align-items:center;padding:12px"><BChip v-for="c in ['전체','영상','♥']" :key="c" :pressed="f===c" @toggle="f=c">{{ c }}</BChip><BToggle v-model="on" label="원격 접속" /></div>`,
  }),
};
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
