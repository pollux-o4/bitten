import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BDetentSheet, BPressButton } from '../index';

const meta: Meta = { title: 'Components/Surface/Sheet/Detent' };
export default meta;

const body =
  '<div style="padding:12px 18px;display:grid;gap:12px"><BPressButton variant="primary">실행</BPressButton><p v-for="i in 12" :key="i" style="margin:0">값 {{ i }}</p></div>';

// 좁은 화면: 손잡이를 끌거나 탭·↑↓로 살짝·반·전체를 오간다.
export const Docked: StoryObj = {
  name: '바텀시트 · 세 멈춤',
  render: () => ({
    components: { BDetentSheet, BPressButton },
    setup: () => ({ detent: ref(0) }),
    template: `<BDetentSheet v-model:detent="detent" label="실행 값">${body}</BDetentSheet>`,
  }),
};

// 넓은 화면: 제 칸을 채우는 떠 있는 카드(멈춤 없음).
export const Floating: StoryObj = {
  name: '떠 있는 카드',
  render: () => ({
    components: { BDetentSheet, BPressButton },
    template: `<div style="height:420px;width:min(360px,100%)"><BDetentSheet floating label="실행 값">${body}</BDetentSheet></div>`,
  }),
};
