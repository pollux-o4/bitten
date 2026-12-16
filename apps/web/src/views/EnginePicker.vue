<script setup lang="ts">
import type { EngineDto } from '@bitten/contracts';
import { BSegmented, t } from '@bitten/ui';
import { computed } from 'vue';
import { needsPicker } from '../lib/engine-choice';
import { engineName } from '../lib/metrics';
import PickRow from './PickRow.vue';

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
  <PickRow v-if="needsPicker(engines)" :label="t('job.engine.pick')"><BSegmented v-model="model" :label="t('job.engine.pick')" :options="options" even /></PickRow>
</template>
