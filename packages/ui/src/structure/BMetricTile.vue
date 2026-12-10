<script setup lang="ts">
import BMeter from './BMeter.vue';
import BTile from './BTile.vue';
import BValue from './BValue.vue';
import type { Stat } from './stat';

/** Structure: 수치 하나를 크게 보여 주는 타일(Composite: BTile + BValue + BMeter). */
defineProps<Stat & { span?: 1 | 2 | 3 | 4 }>();
</script>
<template>
  <BTile :label="label" :span="span ?? 2">
    <BValue class="m-val" :value="value" :unit="unit" :tone="tone" />
    <BMeter v-if="progress != null" class="m-bar" :progress="progress" :label="label" :tone="tone" />
  </BTile>
</template>
<style scoped>
.m-val{display:block;white-space:normal;margin-top:6px;line-height:1.1;font-size:var(--fs-metric)}
.m-bar{margin-top:12px}
</style>
