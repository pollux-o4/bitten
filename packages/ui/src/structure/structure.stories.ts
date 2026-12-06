import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { BBentoGrid, BGlassTag, BHud, BMediaTile, BMetricTile, BTile } from '../index';

const meta: Meta = { title: 'Structure (Bento)/Tiles' };
export default meta;
export const Metrics: StoryObj = {
  render: () => ({
    components: { BBentoGrid, BMetricTile },
    template: `<BBentoGrid style="max-width:360px"><BMetricTile label="대기열" :value="3" /><BMetricTile label="VRAM" value="14.2" unit="/24GB" :progress="0.58" /><BMetricTile label="원격" value="연결됨" tone="success" :span="4" /></BBentoGrid>`,
  }),
};
export const Media: StoryObj = {
  render: () => ({
    components: { BBentoGrid, BMediaTile, BHud, BGlassTag },
    template: `<BBentoGrid style="max-width:360px"><BMediaTile alt="네온 골목" :span="4" :height="180"><BGlassTag>오늘 · 2장</BGlassTag></BMediaTile><BMediaTile alt="생성 중" :rows="2" loading><BHud title="생성 중" detail="18/28 · 7초" :progress="0.64" /></BMediaTile><BMediaTile alt="머그" /><BMediaTile alt="숲 영상"><BGlassTag>0:04</BGlassTag></BMediaTile></BBentoGrid>`,
  }),
};
export const Plain: StoryObj = {
  render: () => ({
    components: { BTile },
    template: `<BTile label="빈 상태" style="max-width:300px">아직 만든 결과가 없어요.</BTile>`,
  }),
};
