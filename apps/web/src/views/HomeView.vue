<script lang="ts">
/** 홈을 여는 이유. App이 하나만 정해 넘긴다. */
export type HomeIntent =
  | { kind: 'prompt'; prompt: string }
  | { kind: 'image'; asset: string }
  | { kind: 'custom'; custom: string };
</script>
<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BAura, BBentoGrid, BHud, BIcon, BMediaTile, BPressButton, BSegmented, BStatTile, BTile, type Stat, t } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { api } from '../lib/api';
import { altText, bytes, progressText, ratioOf, statusText } from '../lib/format';
import { engineMetric, ramMetric } from '../lib/metrics';
import { useBitten } from '../lib/store';
import CustomTile from './CustomTile.vue';
import GenerateTile from './GenerateTile.vue';

/** 홈 = 생성·커스텀 + 지금 상황(정본: Storybook App/생성). 크기 = 중요도(DESIGN.md §2). 커스텀은 ADR-0003. */
const props = defineProps<{ intent?: HomeIntent | undefined }>();
const mode = ref<'gen' | 'custom'>(props.intent && props.intent.kind !== 'prompt' ? 'custom' : 'gen');
const seedPrompt = computed(() => (props.intent?.kind === 'prompt' ? props.intent.prompt : undefined));
const sourceAsset = computed(() => (props.intent?.kind === 'image' ? props.intent.asset : undefined));
const focusCustom = computed(() => (props.intent?.kind === 'custom' ? props.intent.custom : undefined));
const modes = [
  { value: 'gen' as const, label: t('home.mode.gen') },
  { value: 'custom' as const, label: t('home.mode.custom') },
];
const emit = defineEmits<{ open: [id: string] }>();
const { state, active } = useBitten();
/** HOST-004: 등록된 엔진이 없음(꺼짐과 다르다). */
const unconnected = computed(() => state.loaded && !!state.health && state.health.engines.length === 0);
const engines = computed(() => (state.health?.engines ?? []).filter((e) => e.state === 'up'));
const queue = computed(() => engines.value.reduce((n, e) => n + e.queue, 0));
const now = computed(() => active.value[0]);
const latest = computed(() => state.assets[0]);
/** 마지막 성공보다 늦은 실패만: 그 뒤에 이미 잘 만들었으면 지난 실패는 지금 상황이 아니다. */
const failed = computed(() => {
  const lastDone = Math.max(0, ...state.jobs.filter((j) => j.status === 'done').map((j) => j.createdAt));
  return state.jobs.filter((j) => j.status === 'failed' && j.createdAt > lastDone).slice(0, 1);
});
const recent = computed(() => state.assets.slice(latest.value && !now.value ? 1 : 0, 9));
/** 홈 상태의 단일 목록: 대기열 · 켜진 엔진 VRAM · RAM. 엔진이 하나도 없으면 꺼짐을 같은 목록에 위험으로 둔다. */
const waiting = computed(() => queue.value + active.value.length);
const stats = computed<Stat[]>(() => {
  const ram = state.health?.ram;
  return [
    // 대기 중인 작업이 있을 때만 강조색: 지금 일하고 있다는 신호.
    { label: t('home.stat.queue'), value: waiting.value, tone: waiting.value > 0 ? 'active' : 'default' },
    ...engines.value.filter((e) => e.vram).map(engineMetric),
    ...(ram ? [ramMetric(ram)] : []),
    ...(!engines.value.length && state.loaded && !unconnected.value ? [{ label: t('home.stat.engine'), value: t('home.stat.off'), tone: 'danger' as const }] : []),
  ];
});
const hero = computed(() => !!(now.value || latest.value));
const engineLabel = (id: string) => state.health?.engines.find((e) => e.id === id)?.label ?? id;
const preview = (j: JobDto) => (j.preview ? { preview: api.previewUrl(j.id, j.step), progress: j.progress } : {});
const lowSpace = ref(false);
const lowFreeLabel = ref('');
onMounted(async () => {
  try {
    const s = await api.space();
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
    <header class="head"><h1>{{ t('home.title.default') }}</h1><BSegmented v-model="mode" :label="t('home.mode.label')" :options="modes" /></header>
    <p v-if="lowSpace" data-testid="home-space-low" class="b-meta">{{ t('space.low.banner', { free: lowFreeLabel }) }}</p>
    <BBentoGrid>
      <BTile v-if="unconnected" :span="4" class="connect">
        <p class="connect-title">{{ t('home.connect.title') }}</p>
        <p class="connect-note">{{ t('home.connect.note') }}</p>
        <BPressButton href="#settings">{{ t('home.connect.cta') }}</BPressButton>
      </BTile>
      <GenerateTile v-else-if="mode === 'gen'" :seed-prompt="seedPrompt" />
      <CustomTile v-else :source-asset="sourceAsset" :focus="focusCustom" />
      <BMediaTile v-if="now" :rows="2" :ratio="ratioOf(now.aspect)" :alt="altText(now.prompt)" loading v-bind="preview(now)">
        <BHud :title="statusText[now.status]" :detail="progressText(now, engineLabel(now.engine))" :progress="now.progress" />
      </BMediaTile>
      <BMediaTile v-else-if="latest" :rows="2" :src="api.fileUrl(latest.id)" :placeholder="api.fileUrl(latest.id, 'thumb')" :alt="altText(latest.prompt)" :share-id="latest.id" @select="emit('open', latest.id)" />
      <BStatTile :stats="stats" :span="hero ? 2 : 4" :rows="hero ? 2 : 1" />
      <BTile v-for="j in failed" :key="j.id" :span="4" class="failed">
        <BIcon name="alert" />
        <p><b>{{ statusText[j.status] }}</b> {{ j.error ?? '' }}</p>
      </BTile>
      <h2 v-if="recent.length" class="section">{{ t('home.recent.title') }}</h2>
      <BMediaTile v-for="a in recent" :key="a.id" :span="1" :ratio="1" :src="api.fileUrl(a.id, 'thumb')" :alt="altText(a.prompt)" :share-id="a.id" @select="emit('open', a.id)" />
    </BBentoGrid>
  </section>
</template>
<style scoped>
.connect{display:grid;gap:8px;justify-items:start}
.connect-title{margin:0;font-size:var(--fs-body);font-weight:600}
.connect-note{margin:0 0 4px;color:var(--ink-muted);font-size:var(--fs-footnote)}
.section{grid-column:1/-1;margin:10px 2px -4px;font-size:var(--fs-title);font-weight:700;letter-spacing:var(--track-tight)}
.failed{display:flex;gap:10px;align-items:center;color:var(--danger)}
.failed p{margin:0;color:var(--ink-muted);font-size:var(--fs-footnote)}
.failed b{color:var(--danger)}
</style>
