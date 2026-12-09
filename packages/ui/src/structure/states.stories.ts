import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { BBentoGrid, BMediaTile, BMeter } from '../index';

const meta: Meta = { title: 'Components/Structure/States' };
export default meta;
// 진행 막대: 무채색 기본, 성공·위험만 색. 확정 진행과 불확정(끝을 모름)을 구분한다.
export const Meter: StoryObj = {
  render: () => ({
    components: { BMeter },
    template: `<div style="display:grid;gap:14px;width:320px">
      <BMeter label="내려받는 중" :progress="0.42" /><BMeter label="준비 중" indeterminate /><BMeter label="거의 가득" :progress="0.93" tone="danger" /></div>`,
  }),
};
// 사진 칸 상태: 고르기 전·골라짐·못 불러옴(아이콘)·생성 중(무드 빛). 결과와 자리표시가 헷갈리지 않게.
export const MediaTileStates: StoryObj = {
  render: () => ({
    components: { BBentoGrid, BMediaTile },
    template: `<BBentoGrid photos style="width:360px">
      <BMediaTile :span="1" :ratio="1" alt="고르기 전" selection="off" />
      <BMediaTile :span="1" :ratio="1" alt="골라짐" selection="on" />
      <BMediaTile :span="1" :ratio="1" alt="못 불러옴" src="/missing.png" />
      <BMediaTile :span="1" :ratio="1" alt="생성 중" loading /></BBentoGrid>`,
  }),
};
