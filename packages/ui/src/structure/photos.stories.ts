import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { type Component, ref } from 'vue';
import {
  BBentoGrid,
  BIcon,
  BMediaTile,
  BPhotoFlow,
  BPhotoGroup,
  BPressButton,
  BSelectionBar,
  BStackTile,
} from '../index';
import { src } from './story-photo';

/** 사진 흐름 격자: 날짜 묶음이 적으면 한 줄에 이어지고, 같은 프롬프트는 더미로 접힌다. 고르기 상태(on·mixed·off)와 작업 바. */
// 제네릭 부품(칸 타입 T)은 스토리 components 표의 Component 타입에 바로 맞지 않아 넓혀 둔다.
const PhotoGroup = BPhotoGroup as unknown as Component;
const meta: Meta = { title: 'Components/Structure/Photos' };
export default meta;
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
export const Grid: StoryObj = {
  name: 'Photos (갤러리 격자)',
  render: () => ({
    components: { BBentoGrid, BMediaTile },
    setup: () => ({ n: Array.from({ length: 9 }, (_, i) => i) }),
    template: `<BBentoGrid photos style="max-width:360px"><BMediaTile v-for="i in n" :key="i" :alt="'사진 ' + i" :span="1" :ratio="1" /></BBentoGrid>`,
  }),
};
