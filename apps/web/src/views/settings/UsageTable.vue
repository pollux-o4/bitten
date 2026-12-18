<script setup lang="ts">
import { t } from '@bitten/ui';

interface UsageTableRow {
  readonly id: string;
  readonly label: string;
  readonly runs: number;
  readonly gpuSec: number;
  readonly running: number;
}

defineProps<{
  title: string;
  rows: readonly UsageTableRow[];
}>();
</script>
<template>
  <div class="usage">
    <h3 class="usage__title">{{ title }}</h3>
    <table v-if="rows.length" class="usage__table">
      <thead>
        <tr>
          <th>{{ t('settings.resource.colName') }}</th>
          <th>{{ t('settings.resource.colRuns') }}</th>
          <th>{{ t('settings.resource.colGpu') }}</th>
          <th>{{ t('settings.resource.colRunning') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id">
          <td>{{ row.label }}</td>
          <td>{{ row.runs }}</td>
          <td>{{ t('settings.resource.sec', { n: row.gpuSec }) }}</td>
          <td>{{ row.running }}</td>
        </tr>
      </tbody>
    </table>
    <p v-else class="b-meta">{{ t('settings.resource.usageEmpty') }}</p>
  </div>
</template>
<style scoped>
.usage__title{margin:0 0 6px;font-size:var(--fs-footnote);font-weight:600}
.usage__table{width:100%;border-collapse:collapse;font-size:var(--fs-footnote)}
.usage__table th,.usage__table td{text-align:left;padding:4px 8px;border-bottom:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
</style>
