import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BChip, BPressButton, BToggle } from '../index';

const meta: Meta = { title: 'Components/Control/Action' };
export default meta;
export const Buttons: StoryObj = {
  render: () => ({
    components: { BPressButton },
    template: `<div style="display:flex;gap:16px;flex-wrap:wrap;padding:12px"><BPressButton variant="primary">생성</BPressButton><BPressButton>다시</BPressButton><BPressButton shape="round" label="즐겨찾기">♡</BPressButton><BPressButton disabled>비활성</BPressButton><BPressButton href="#" download="a.png">내려받기 링크</BPressButton></div>`,
  }),
};
export const ChipsAndToggle: StoryObj = {
  render: () => ({
    components: { BChip, BToggle },
    setup: () => ({ f: ref('전체'), on: ref(true) }),
    template: `<div style="display:flex;gap:10px;align-items:center;padding:12px"><BChip v-for="c in ['전체','영상','♥']" :key="c" :pressed="f===c" @toggle="f=c">{{ c }}</BChip><BToggle v-model="on" label="원격 접속" /></div>`,
  }),
};
