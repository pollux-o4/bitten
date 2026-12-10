import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BStackPeek, BStackTile } from '../index';
import { src } from '../structure/photos.stories';

/** 묶음 살짝 보기: 같은 프롬프트 사진이 탁자에 흩어지듯 펼쳐진다. 장 수·자리·긴 프롬프트 극한 값. */
const meta: Meta = { title: 'Components/Surface/StackPeek' };
export default meta;
export const Default: StoryObj = {
  render: () => ({
    components: { BStackPeek, BStackTile },
    setup: () => ({ src, open: ref(false), anchor: { x: 125, y: 420, w: 124, h: 124 } }),
    template: `<div style="height:640px">
      <div style="position:fixed;left:125px;top:420px;width:124px;height:124px"><BStackTile :srcs="[src(1), src(2), src(3)]" :count="4" alt="같은 프롬프트 4장" @select="open = true" /></div>
      <BStackPeek v-if="open" :anchor="anchor" :items="[1, 2, 3, 4].map((n) => ({ src: src(n), alt: 'n' + n }))" label="같은 프롬프트 4장" all-label="4장 모두 보기" @close="open = false" @pick="open = false" @all="open = false" />
    </div>`,
  }),
};
const peekCase = (n: number, place: 'top-left' | 'bottom-right' | 'center', caption: string): StoryObj => ({
  render: () => ({
    components: { BStackPeek },
    setup: () => {
      const w = 124;
      const anchor =
        place === 'top-left' ? { x: 8, y: 8, w, h: w } : { x: innerWidth - w - 8, y: innerHeight - w - 8, w, h: w };
      return { src, n, caption, anchor };
    },
    template: `<div style="height:640px"><BStackPeek :anchor="anchor" :items="Array.from({ length: n }, (_, i) => ({ src: src(i + 1), alt: 'n' + i }))" :caption="caption" :seed="caption.slice(0, 12) + n" :label="n + '장'" :all-label="n + '장 모두 보기'" /></div>`,
  }),
});
export const LongCaption = peekCase(4, 'top-left', '비 내린 네온 골목, 우산 든 사람, 시네마틱, '.repeat(30));
export const Unbreakable = peekCase(2, 'bottom-right', 'x'.repeat(600));
export const Six = peekCase(6, 'center', '안개 낀 숲길, 이른 아침, 필름 사진');
export const Three = peekCase(3, 'center', '창가의 머그잔, 부드러운 빛');
