<script setup lang="ts">
import type { EngineDto } from '@bitten/contracts';
import { BSegmented, t } from '@bitten/ui';
import { computed } from 'vue';
import { needsPicker } from '../lib/engine-choice';
import { engineName } from '../lib/metrics';

/** HOST-004 · SHARE-008: 만들 엔진 고르기. 1대면 그리지 않고, 꺼진 엔진은 보이되 못 고른다. 대기열·VRAM은 옆 상태 칸(engineMetric)이 보인다. */
const props = defineProps<{ engines: readonly EngineDto[] }>();
const model = defineModel<string>({ required: true });
const options = computed(() =>
  props.engines.map((e) => ({
    value: e.id,
    label:
      e.state === 'up'
        ? e.label
        : `${e.label} · ${e.state === 'starting' ? t('engine.state.starting') : t('engine.state.down')}`,
    disabled: e.state !== 'up',
  })),
);
</script>
<template>
  <div v-if="needsPicker(engines)" class="pick">
    <span class="pick__label" aria-hidden="true">{{ t('job.engine.pick') }}</span>
    <BSegmented v-model="model" :label="t('job.engine.pick')" :options="options" />
  </div>
</template>
<style scoped>
/* 한 줄: 작은 라벨 왼쪽, 세그먼트가 남은 폭. 만들기 칸의 세로 길이를 줄인다. */
.pick{display:grid;grid-template-columns:auto minmax(0,420px);align-items:center;gap:12px}
.pick__label{min-width:4.5em;font-size:var(--fs-footnote);color:var(--ink-muted);margin:0 4px}
</style>
