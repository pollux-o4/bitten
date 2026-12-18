<script setup lang="ts">
import { t } from '@bitten/ui';
import { gpuTime } from '../../lib/format';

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
      <colgroup><col class="usage__name" /><col /><col /><col /></colgroup>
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
          <td>{{ gpuTime(row.gpuSec) }}</td>
          <td>{{ row.running }}</td>
        </tr>
      </tbody>
    </table>
    <p v-else class="b-meta">{{ t('settings.resource.usageEmpty') }}</p>
  </div>
</template>
<style scoped>
.usage__title{margin:0 0 6px;font-size:var(--fs-footnote);font-weight:600}
/* 두 표(사람별·워크플로별)가 같은 열 폭을 쓰도록 고정 배치. 숫자 열은 오른쪽 정렬·고정폭 숫자 */
.usage__table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:var(--fs-footnote);font-variant-numeric:tabular-nums}
.usage__name{width:40%}
.usage__table th,.usage__table td{padding:6px 8px;text-align:right;border-bottom:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.usage__table th:first-child,.usage__table td:first-child{text-align:left;padding-left:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.usage__table th:last-child,.usage__table td:last-child{padding-right:0}
.usage__table th{font-weight:500;color:var(--ink-muted);white-space:nowrap}
.usage__table tbody tr:last-child td{border-bottom:0}
</style>
