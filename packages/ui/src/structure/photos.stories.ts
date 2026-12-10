import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { type Component, ref } from 'vue';
import {
  BIcon,
  BMediaTile,
  BPhotoFlow,
  BPhotoGroup,
  BPressButton,
  BSelectionBar,
  BStackPeek,
  BStackTile,
} from '../index';

/** 사진 흐름 격자: 날짜 묶음이 적으면 한 줄에 이어지고, 같은 프롬프트는 더미로 접힌다. 고르기 상태(on·mixed·off)와 작업 바. */
// 제네릭 부품(칸 타입 T)은 스토리 components 표의 Component 타입에 바로 맞지 않아 넓혀 둔다.
const PhotoGroup = BPhotoGroup as unknown as Component;
const meta: Meta = { title: 'Components/Structure/Photos' };
export default meta;
// 바깥 네트워크 없이 그리도록 색 그라데이션 SVG(스토리 검사가 외부 요청에 기대지 않게).
const HUES = [12, 48, 96, 160, 200, 240, 280, 320];
const src = (n: number) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="hsl(${HUES[n % 8]} 60% 55%)"/><stop offset="1" stop-color="hsl(${(HUES[n % 8] ?? 0) + 40} 50% 30%)"/></linearGradient></defs><rect width="8" height="8" fill="url(#g)"/></svg>`)}`;

export const Flow: StoryObj = {
  render: () => ({
    components: { BMediaTile, BPhotoFlow, BPhotoGroup: PhotoGroup, BStackTile },
    setup: () => ({
      cols: ref(4),
      src,
      days: [
        {
          label: '오늘',
          cells: [
            { key: 'a', n: 1, stack: true },
            { key: 'b', n: 4 },
            { key: 'c', n: 5 },
          ],
        },
        { label: '어제', cells: [{ key: 'd', n: 6 }] },
        {
          label: '아주 긴 날짜 이름은 말줄임으로 끝난다 2026년 12월 1일 월요일',
          cells: [
            { key: 'e', n: 7 },
            { key: 'f', n: 0 },
          ],
        },
      ],
    }),
    template: `<div style="max-width:520px;padding:12px">
      <BPhotoFlow :cols="cols">
        <BPhotoGroup v-for="d in days" :key="d.label" :label="d.label" :cells="d.cells" v-slot="{ cell }">
          <BStackTile v-if="cell.stack" :srcs="[src(cell.n), src(cell.n + 1), src(cell.n + 2)]" :count="5" alt="같은 프롬프트 5장 펼치기" />
          <BMediaTile v-else :span="1" :ratio="1" :src="cell.n ? src(cell.n) : undefined" alt="한 장" />
        </BPhotoGroup>
      </BPhotoFlow>
    </div>`,
  }),
};
export const Selecting: StoryObj = {
  render: () => ({
    components: { BIcon, BMediaTile, BPhotoFlow, BPhotoGroup: PhotoGroup, BPressButton, BSelectionBar, BStackTile },
    setup: () => ({ src }),
    template: `<div style="max-width:520px;padding:12px 12px 100px">
      <BPhotoFlow :cols="3">
        <BPhotoGroup label="오늘" :cells="[{ key: 'on' }, { key: 'mixed' }, { key: 'off' }]" v-slot="{ cell }">
          <BStackTile v-if="cell.key === 'mixed'" :srcs="[src(2), src(3)]" :count="2" alt="일부만 고른 더미" selection="mixed" />
          <BMediaTile v-else :span="1" :ratio="1" :src="src(cell.key === 'on' ? 1 : 4)" :alt="cell.key" :selection="cell.key" />
        </BPhotoGroup>
      </BPhotoFlow>
      <BSelectionBar label="고른 사진 작업">
        <template #lead><BPressButton variant="on-glass" shape="round" label="취소"><BIcon name="close" /></BPressButton><BPressButton variant="on-glass">3장 선택</BPressButton></template>
        <BPressButton variant="on-glass" shape="round" label="즐겨찾기"><BIcon name="heart" /></BPressButton>
        <BPressButton variant="on-glass" shape="round" label="휴지통"><BIcon name="trash" /></BPressButton>
      </BSelectionBar>
    </div>`,
  }),
};
export const StackPeek: StoryObj = {
  render: () => ({
    components: { BStackPeek, BStackTile },
    setup: () => ({ src, open: ref(false), anchor: { x: 125, y: 420, w: 124, h: 124 } }),
    template: `<div style="height:640px">
      <div style="position:fixed;left:125px;top:420px;width:124px;height:124px"><BStackTile :srcs="[src(1), src(2), src(3)]" :count="4" alt="같은 프롬프트 4장" @select="open = true" /></div>
      <BStackPeek v-if="open" :anchor="anchor" :items="[1, 2, 3, 4].map((n) => ({ src: src(n), alt: 'n' + n }))" label="같은 프롬프트 4장" all-label="4장 모두 보기" @close="open = false" @pick="open = false" @all="open = false" />
    </div>`,
  }),
};
const peekCase = (n: number, place: 'top-left' | 'bottom-right', caption: string): StoryObj => ({
  render: () => ({
    components: { BStackPeek },
    setup: () => {
      const w = 124;
      const anchor =
        place === 'top-left' ? { x: 8, y: 8, w, h: w } : { x: innerWidth - w - 8, y: innerHeight - w - 8, w, h: w };
      return { src, n, caption, anchor };
    },
    template: `<div style="height:640px"><BStackPeek :anchor="anchor" :items="Array.from({ length: n }, (_, i) => ({ src: src(i + 1), alt: 'n' + i }))" :caption="caption" :label="n + '장'" :all-label="n + '장 모두 보기'" /></div>`,
  }),
});
export const StackPeekLongCaption = peekCase(4, 'top-left', '비 내린 네온 골목, 우산 든 사람, 시네마틱, '.repeat(30));
export const StackPeekUnbreakable = peekCase(2, 'bottom-right', 'x'.repeat(600));
