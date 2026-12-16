<script lang="ts">
export type HomeIntent =
  | { kind: 'prompt'; prompt: string }
  | { kind: 'image'; asset: string }
  | { kind: 'custom'; custom: string };
</script>
<script setup lang="ts">
import { BAura, BBentoGrid, BIcon, BPressButton, BSplitStage, BStatTile, BTile, type Stat, t, useStageSequence } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { altText, bytes, ratioOf, statusText } from '../lib/format';
import { busyMetric, engineMetric, ramMetric } from '../lib/metrics';
import { useGen } from '../lib/gen-port';
import { heroJob, homeLayout, lastFailure, sharePictures, stageShape, waitingCount } from '../lib/home-layout';
import CustomTile from './CustomTile.vue';
import HomeHero from './HomeHero.vue';
import RecentStrip from './RecentStrip.vue';

const props = defineProps<{ intent?: HomeIntent | undefined }>();
const seedPrompt = computed(() => (props.intent?.kind === 'prompt' ? props.intent.prompt : undefined));
const sourceAsset = computed(() => (props.intent?.kind === 'image' ? props.intent.asset : undefined));
const focusCustom = computed(() => (props.intent?.kind === 'custom' ? props.intent.custom : undefined));
const emit = defineEmits<{ open: [id: string] }>();
const gen = useGen();
const { active, engineLabel } = gen;
const engines = computed(() => gen.engines.value.filter((e) => e.state === 'up'));
const layout = computed(() =>
  homeLayout(gen.role, { loaded: gen.loaded.value, registered: gen.engines.value.length, up: engines.value.length }),
);
const now = computed(() => heroJob(active.value));
const idle = computed(() => layout.value.results && !now.value && !layout.value.engineOff);
const shelf = computed(() => sharePictures(gen.pictures.value, !!now.value || idle.value));
const latest = computed(() => shelf.value.latest);
// SHARE-008: 참여자만 표시
const used = computed(() => (gen.role === 'member' && !now.value ? gen.pictures.value[0]?.prompt : undefined) || undefined);
const shape = computed(() => stageShape(now.value ? ratioOf(now.value.aspect) : latest.value?.ratio));
const { stage, settled } = useStageSequence(
  () => ({ split: !idle.value, shape: shape.value }),
  (a, b) => a.axis === b.axis && a.result.ratio === b.result.ratio,
);
const failed = computed(() => lastFailure(gen.jobs.value));
const recent = computed(() =>
  shelf.value.recent
    .map((a) => ({ id: a.id, src: a.thumb, alt: altText(a.prompt), ...(gen.role === 'owner' ? { shareId: a.id } : {}) })),
);
const waiting = computed(() => waitingCount(engines.value, active.value));
const stats = computed<Stat[]>(() => {
  const ram = gen.ram.value;
  return [
    { label: t('home.stat.queue'), value: waiting.value, tone: waiting.value > 0 ? 'active' : 'default' },
    ...engines.value.flatMap((e) => busyMetric(e, engines.value.length > 1) ?? []),
    ...engines.value.filter((e) => e.vram).map(engineMetric),
    ...(ram ? [ramMetric(ram)] : []),
    ...(layout.value.engineOff ? [{ label: t('home.stat.engine'), value: t('home.stat.off'), tone: 'danger' as const }] : []),
  ];
});
const lowSpace = ref(false);
const lowFreeLabel = ref('');
onMounted(async () => {
  if (!gen.space) return;
  try {
    const s = await gen.space();
    lowSpace.value = s.low;
    lowFreeLabel.value = bytes(s.free);
  } catch {
    lowSpace.value = false;
  }
});
</script>
<template>
  <section class="view">
    <BAura :active="!!now" />
    <header class="head"><h1 class="b-tab-title">{{ t('home.title.default') }}</h1></header>
    <p v-if="lowSpace" data-testid="home-space-low" class="b-meta">{{ t('space.low.banner', { free: lowFreeLabel }) }}</p>
    <BBentoGrid>
      <BTile v-if="layout.connect" :span="4" class="connect">
        <p class="connect-title">{{ t('home.connect.title') }}</p>
        <p class="connect-note">{{ t('home.connect.note') }}</p>
        <BPressButton variant="primary" href="#settings/engine">{{ t('home.connect.cta') }}</BPressButton>
      </BTile>
      <CustomTile v-if="!layout.connect" :source-asset="sourceAsset" :prompt="seedPrompt" :focus="focusCustom" />
      <BSplitStage v-if="layout.results" :split="stage.split" :axis="stage.shape.axis" @settled="settled">
        <BStatTile :stats="stats" v-bind="stage.shape.status" />
        <HomeHero :cell="stage.shape.result" :now="now" :latest="latest" :gen="gen" @open="(id) => emit('open', id)" />
      </BSplitStage>
      <BStatTile v-else :stats="stats" :span="4" :rows="1" />
      <BTile v-if="failed" :key="failed.id" :span="4" class="failed">
        <BIcon name="alert" />
        <p><b>{{ statusText[failed.status] }}</b> {{ gen.failText(failed) }}</p>
      </BTile>
      <RecentStrip v-if="layout.results" :items="recent" @select="(id) => emit('open', id)" />
      <p v-if="used" class="b-meta used" data-testid="home-used">{{ t('home.result.used', { prompt: used }) }}</p>
    </BBentoGrid>
  </section>
</template>
<style scoped>
.connect{display:grid;gap:8px;justify-items:start}
.connect-title{margin:0;font-size:var(--fs-body);font-weight:600}
.connect-note{margin:0 0 4px;color:var(--ink-muted);font-size:var(--fs-footnote)}
.failed{display:flex;gap:10px;align-items:center;color:var(--danger)}
.failed p{margin:0;color:var(--ink-muted);font-size:var(--fs-footnote)}
.failed b{color:var(--danger)}
.used{grid-column:1/-1;margin:-4px 0 0;padding:0 var(--pad-tile);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
</style>

