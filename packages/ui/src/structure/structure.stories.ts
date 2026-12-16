import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { onUnmounted, ref } from 'vue';
import {
  BBentoGrid,
  BGlassTag,
  BHud,
  BMediaTile,
  BMetricTile,
  BSplitStage,
  BStatTile,
  BTile,
  BValue,
  useStageSequence,
} from '../index';

const meta: Meta = { title: 'Components/Structure/Tiles' };
export default meta;
export const Metrics: StoryObj = {
  render: () => ({
    components: { BBentoGrid, BMetricTile, BStatTile, BValue },
    // BStatTile: 색은 신호. 평소 무채색 · 작업 중 강조색 · 주의 · 위험.
    setup: () => ({
      stats: [
        { label: '대기열', value: 2, tone: 'active' },
        { label: 'VRAM · Radeon RX 9060 XT', value: '9.8', unit: '/15.9GB', progress: 0.62, tone: 'active' },
        { label: 'VRAM · RTX 4060', value: '0.2', unit: '/7.6GB', progress: 0.03 },
        { label: '저장 공간', value: '120', unit: 'GB 남음', progress: 0.8, tone: 'warning' },
        { label: 'RAM', value: '28.1', unit: '/30.3GB', progress: 0.93, tone: 'danger' },
      ],
    }),
    template: `<BBentoGrid style="max-width:360px"><BMetricTile label="대기열" :value="3" /><BMetricTile label="VRAM" value="14.2" unit="/24GB" :progress="0.58" /><BMetricTile label="원격" value="연결됨" tone="success" :span="4" /><BStatTile :stats="stats" :span="4" /></BBentoGrid><p style="font-size:var(--fs-headline)">처음 보일 때 차오르는 값 <BValue value="19.5" unit="GB" enter /></p>`,
  }),
};
export const Media: StoryObj = {
  render: () => ({
    components: { BBentoGrid, BMediaTile, BHud, BGlassTag },
    template: `<BBentoGrid style="max-width:360px"><BMediaTile alt="네온 골목" :span="4" :height="180"><BGlassTag>오늘 · 2장</BGlassTag></BMediaTile><BMediaTile alt="생성 중" :rows="2" loading><BHud title="생성 중" detail="18/28 · 7초" :progress="0.64" /></BMediaTile><BMediaTile alt="머그" /><BMediaTile alt="숲 영상"><BGlassTag>0:04</BGlassTag></BMediaTile></BBentoGrid>`,
  }),
};
/** JOB-002: 잠재 미리보기가 진행에 따라 선명해지고, 결과가 오면 그 위로 덮인다. */
const svg = (a: string, b: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><defs><linearGradient id="g"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="16" height="9" fill="url(#g)"/><circle cx="11" cy="4" r="2.5" fill="#fff8"/></svg>`)}`;
export const LivePreview: StoryObj = {
  render: () => ({
    components: { BBentoGrid, BMediaTile, BHud },
    setup() {
      const p = ref(0.1);
      const timer = setInterval(() => (p.value = p.value >= 1 ? 0.1 : Math.round((p.value + 0.15) * 100) / 100), 700);
      onUnmounted(() => clearInterval(timer));
      return { p, live: svg('#3a86ff', '#ff6a3d'), done: svg('#264653', '#e76f51') };
    },
    template: `<BBentoGrid style="max-width:360px"><BMediaTile alt="생성 중" :span="4" :ratio="16/9" :preview="live" :progress="p" :src="p >= 1 ? done : undefined"><BHud v-if="p < 1" title="생성 중" :detail="\`\${Math.round(p * 8)}/8단계 · 약 3초 남음\`" :progress="p" /></BMediaTile></BBentoGrid>`,
  }),
};

export const Plain: StoryObj = {
  render: () => ({
    components: { BTile },
    template: `<BTile label="빈 상태" style="max-width:300px">아직 만든 결과가 없어요.</BTile>`,
  }),
};
/** 대기 ↔ 실행: 붙은 두 칸이 그림 한 장 → 버튼을 누르면 세포처럼 갈라져 내용이 드러남(JOB-002). */
export const Split: StoryObj = {
  render: () => ({
    components: { BBentoGrid, BSplitStage, BStatTile, BTile },
    setup: () => {
      const split = ref(false);
      const ratio = ref('3/4');
      /** 보이는 무대는 단계대로(갈라진 채 비율을 바꾸면 붙었다가 새 비율로 갈라짐). */
      const { stage, settled } = useStageSequence(() => ({ split: split.value, shape: ratio.value }));
      return {
        split,
        ratio,
        stage,
        settled,
        /** 비율을 고르면 그 비율로 바로 실행(갈라짐). 대기로 돌아가는 건 「대기로」. */
        run: (r: string) => {
          ratio.value = r;
          split.value = true;
        },
        wide: (r: string) => {
          const [w, h] = r.split('/').map(Number);
          return (w ?? 1) > (h ?? 1);
        },
        stats: [
          { label: '대기열', value: 2, tone: 'active' },
          { label: 'VRAM · RTX 4090', value: 18.4, unit: '/24GB', progress: 0.77 },
          { label: 'RAM', value: 21.7, unit: '/31.3GB', progress: 0.69 },
        ],
      };
    },
    template: `<div style="max-width:420px">
      <div style="display:flex;gap:8px;margin-bottom:12px"><button data-testid="toggle" @click="split = !split">{{ split ? '대기로' : '실행' }}</button><button v-for="r in ['3/4','1/1','4/3']" :key="r" :data-testid="'ratio-' + r" :aria-pressed="ratio === r" @click="run(r)">{{ r.replace('/', ':') }}</button></div>
      <BBentoGrid>
        <BSplitStage :split="stage.split" :axis="wide(stage.shape) ? 'y' : 'x'" @settled="settled">
          <BTile :span="wide(stage.shape) ? 4 : 2" :rows="2" :style="{ aspectRatio: stage.shape }" style="padding:0;overflow:hidden"><div style="height:100%;background:var(--idle-surface)" /></BTile>
          <BStatTile :stats="stats" :span="wide(stage.shape) ? 4 : 2" :rows="wide(stage.shape) ? 1 : 2" />
        </BSplitStage>
      </BBentoGrid>
    </div>`,
  }),
};
