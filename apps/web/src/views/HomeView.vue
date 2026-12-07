<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BBentoGrid, BHud, BIcon, BMediaTile, BMetricTile, BTile } from '@bitten/ui';
import { computed } from 'vue';
import { api } from '../lib/api';
import { progressText, ratioOf, statusText } from '../lib/format';
import { engineMetric, ramMetric } from '../lib/metrics';
import { useBitten } from '../lib/store';
import GenerateTile from './GenerateTile.vue';

/** 홈 = 생성 + 지금 상황(정본: Storybook App/생성). 크기 = 중요도(DESIGN.md §2). */
defineProps<{ seedPrompt?: string | undefined }>();
const emit = defineEmits<{ open: [id: string] }>();
const { state, active } = useBitten();
const engines = computed(() => (state.health?.engines ?? []).filter((e) => e.state === 'up'));
const vram = computed(() => engines.value.filter((e) => e.vram).map((e) => ({ key: e.id, metric: engineMetric(e) })));
const ram = computed(() => state.health?.ram && ramMetric(state.health.ram));
const queue = computed(() => engines.value.reduce((n, e) => n + e.queue, 0));
const now = computed(() => active.value[0]);
const latest = computed(() => state.assets[0]);
const failed = computed(() => state.jobs.filter((j) => j.status === 'failed').slice(0, 1));
const recent = computed(() => state.assets.slice(latest.value && !now.value ? 1 : 0, 9));
const engineLabel = (id: string) => state.health?.engines.find((e) => e.id === id)?.label ?? id;
const preview = (j: JobDto) => (j.preview ? { preview: api.previewUrl(j.id, j.step), progress: j.progress } : {});
</script>
<template>
  <section class="view">
    <header class="head"><h1>홈</h1></header>
    <BBentoGrid>
      <GenerateTile :seed-prompt="seedPrompt" />
      <BMediaTile v-if="now" :rows="2" :ratio="ratioOf(now.aspect)" :alt="now.prompt" loading v-bind="preview(now)">
        <BHud :title="statusText[now.status]" :detail="progressText(now, engineLabel(now.engine))" :progress="now.progress" />
      </BMediaTile>
      <BMediaTile v-else-if="latest" :rows="2" :src="api.fileUrl(latest.id)" :alt="latest.prompt" @select="emit('open', latest.id)" />
      <BMetricTile label="대기열" :value="queue + active.length" />
      <BMetricTile v-for="e in vram" :key="e.key" v-bind="e.metric" />
      <BMetricTile v-if="ram" v-bind="ram" />
      <BTile v-for="j in failed" :key="j.id" :span="4" class="failed">
        <BIcon name="alert" />
        <p><b>{{ statusText[j.status] }}</b> {{ j.error ?? '' }}</p>
      </BTile>
      <BMediaTile v-for="a in recent" :key="a.id" :span="1" :ratio="1" :src="api.fileUrl(a.id)" :alt="a.prompt" @select="emit('open', a.id)" />
      <BMetricTile v-if="!engines.length && state.loaded" label="엔진" value="꺼짐" tone="danger" :span="4" />
    </BBentoGrid>
  </section>
</template>
<style scoped>
.failed{display:flex;gap:10px;align-items:center;color:var(--danger)}
.failed p{margin:0;color:var(--ink-muted);font-size:var(--fs-footnote)}
.failed b{color:var(--danger)}
</style>
