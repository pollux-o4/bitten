import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import {
  BBentoGrid,
  BDial,
  BGlassBar,
  BHud,
  BMediaTile,
  BMetricTile,
  BPressButton,
  BTile,
  BToggle,
  BWell,
} from './index';

// 세 레이어를 조합한 화면 예시. 레이어 허용 관계(DESIGN.md §2)를 그대로 따른다.
const meta: Meta = { title: 'Screens/Home', parameters: { layout: 'centered' } };
export default meta;
export const Home: StoryObj = {
  render: () => ({
    components: { BBentoGrid, BDial, BGlassBar, BHud, BMediaTile, BMetricTile, BPressButton, BTile, BToggle, BWell },
    setup: () => ({
      p: ref('비 내린 네온 골목, 우산 든 사람'),
      r: ref('4:5'),
      n: ref(2),
      s: ref(28),
      remote: ref(true),
      cur: ref('home'),
      nav: [
        { id: 'home', label: '홈' },
        { id: 'gallery', label: '갤러리' },
        { id: 'workflow', label: '워크플로' },
        { id: 'models', label: '모델' },
      ],
    }),
    template: `<div style="position:relative;width:360px;height:740px;border-radius:44px;overflow:hidden;background:var(--canvas);padding:50px var(--pad-screen) 0;box-sizing:border-box">
      <h1 style="margin:0 4px 12px;font-size:var(--fs-large)">홈</h1>
      <BBentoGrid>
        <BTile :span="4"><BWell v-model="p" label="프롬프트" />
          <div style="display:flex;gap:8px;align-items:center;margin-top:12px"><BDial v-model="r" label="비율" :options="['1:1','4:5','16:9']" /><BDial v-model="n" label="장" :options="[1,2,4]" /><BDial v-model="s" label="스텝" :options="[20,28,40]" /><BPressButton variant="primary" style="margin-left:auto;height:56px">생성</BPressButton></div></BTile>
        <BMediaTile alt="생성 중" :rows="2" loading><BHud title="생성 중" detail="18/28 · 7초" :progress="0.64" /></BMediaTile>
        <BMetricTile label="대기열" :value="3" />
        <BMetricTile label="VRAM" value="14.2" unit="/24GB" :progress="0.58" />
        <BTile :span="4" label="원격 · Tailscale"><div style="display:flex;justify-content:space-between;align-items:center"><b style="color:var(--success)">연결됨</b><BToggle v-model="remote" label="원격 접속" /></div></BTile>
      </BBentoGrid>
      <BGlassBar :items="nav" :current="cur" @select="cur=$event" style="position:absolute;left:16px;right:16px;bottom:20px" /></div>`,
  }),
};
