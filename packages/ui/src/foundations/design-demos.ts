// DESIGN.md 절 번호별 시연(Strategy 레지스트리). 새 시연 = DEMO_IDS에 번호 추가 + 여기 항목 추가(타입이 누락을 잡는다).
// 시연 라벨은 컴포넌트·토큰 이름만 쓴다. 규칙 문장은 DESIGN.md에만 둔다.

import { type Component, defineComponent, ref } from 'vue';
import { t } from '../copy';
import { BBentoGrid, BChip, BHud, BMediaTile, BMetricTile, BPressButton, BToggle } from '../index';
import { scale } from '../tokens/tokens';
import type { DemoId } from './design-doc';

const pick = (pre: string) => Object.entries(scale).filter(([k]) => k.startsWith(pre));
const frame = (label: string, body: string) =>
  `<div class="demo"><span class="demo-label">${label}</span>${body}</div>`;

const Tokens = defineComponent({
  setup: () => ({
    t,
    groups: [
      { name: 'fs', items: pick('fs-'), kind: 'type' },
      { name: 'gap · pad · touch', items: [...pick('gap-'), ...pick('pad-'), ['touch', scale.touch]], kind: 'space' },
      { name: 'r', items: pick('r-'), kind: 'radius' },
      { name: 'dur', items: pick('dur-'), kind: 'text' },
    ],
  }),
  template: frame(
    'scale · tokens.ts',
    `<div class="grid"><div v-for="g in groups" :key="g.name" class="card"><b>{{ g.name }}</b><ul>
  <li v-for="[k, v] in g.items" :key="k">
    <span v-if="g.kind === 'type'" :style="{ fontSize: v }">{{ t('demo.type.sample') }}</span>
    <span v-else-if="g.kind === 'space'" class="bar" :style="{ width: v }"></span>
    <span v-else-if="g.kind === 'radius'" class="swatch" :style="{ borderRadius: v }"></span>
    <span v-else>{{ k }}</span>
    <code>--{{ k }} {{ v }}</code>
  </li></ul></div></div>`,
  ),
});

const Layers = defineComponent({
  components: { BBentoGrid, BChip, BHud, BMediaTile, BMetricTile, BPressButton, BToggle },
  setup: () => ({ chip: ref('A'), on: ref(true) }),
  template: frame(
    'Structure · Control · Surface',
    `<div class="grid">
  <div class="card stage"><BBentoGrid style="width:100%"><BMetricTile label="BMetricTile" value="2" :span="2" /><BMetricTile label="progress" value="0.7" :progress="0.7" :span="2" /></BBentoGrid></div>
  <div class="card stage"><BPressButton variant="primary">BPressButton</BPressButton><BChip v-for="c in ['A','B']" :key="c" :pressed="chip===c" @toggle="chip=c">BChip {{ c }}</BChip><BToggle v-model="on" label="BToggle" /></div>
  <div class="card stage" style="padding:0;overflow:hidden"><BBentoGrid style="width:100%"><BMediaTile alt="BMediaTile" :span="4" :height="140" loading><BHud title="BHud" detail="progress 0.64" :progress="0.64" /></BMediaTile></BBentoGrid></div>
</div>`,
  ),
});

const States = defineComponent({
  setup: () => ({
    ratio: [
      [60, '--canvas', '--ink-muted'],
      [30, '--ink', '--canvas'],
      [10, '--tint', '--on-tint'],
    ],
    tones: [
      ['active', '--tint'],
      ['warning', '--warning'],
      ['danger', '--danger'],
      ['success', '--success'],
    ],
  }),
  template: frame(
    '60 · 30 · 10 · tone',
    `<div class="ratio"><div v-for="[n, bg, fg] in ratio" :key="bg" :style="{ flex: n, background: 'var(' + bg + ')', color: 'var(' + fg + ')' }">{{ n }} {{ bg }}</div></div>
<div class="tones"><span v-for="[name, c] in tones" :key="name"><span class="dot" :style="{ background: 'var(' + c + ')' }"></span>{{ name }}</span></div>`,
  ),
});

export const demos: Record<DemoId, Component> = { '1': Tokens, '2': Layers, '5': States };
