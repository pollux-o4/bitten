<script setup lang="ts">
import type { ActiveJobDto } from '@bitten/contracts';
import { BIcon, BPressButton, t } from '@bitten/ui';
import { workflowLabel } from '../../lib/workflow-label';

defineProps<{ jobs: readonly ActiveJobDto[] }>();
const emit = defineEmits<{ cancel: [job: ActiveJobDto] }>();

const labelOf = (job: ActiveJobDto) => (job.owner === 'owner' ? t('settings.resource.owner') : job.name);
const pctOf = (job: ActiveJobDto) => Math.round(job.progress * 100);

function onCancel(job: ActiveJobDto) {
  if (!window.confirm(t('settings.resource.activeCancelConfirm', { name: labelOf(job) }))) return;
  emit('cancel', job);
}
</script>
<template>
  <section v-if="jobs.length" class="active">
    <h3 class="active__title">{{ t('settings.resource.activeTitle') }}</h3>
    <ul class="active__list">
      <li v-for="j in jobs" :key="j.jobId" class="active__row">
        <div class="active__info">
          <div class="active__meta">
            <strong>{{ labelOf(j) }}</strong>
            <span v-if="j.workflow" class="b-meta">{{ workflowLabel(j.workflow) }}</span>
            <span class="b-meta">{{ j.status === 'running' ? `${pctOf(j)}%` : t('settings.resource.activeQueued') }}</span>
          </div>
          <div v-if="j.status === 'running'" class="active__bar" aria-hidden="true">
            <div class="active__fill" :style="{ transform: `scaleX(${j.progress})` }" />
          </div>
        </div>
        <BPressButton shape="round" variant="plain" :label="t('settings.resource.activeCancel')" @click="onCancel(j)">
          <BIcon name="close" :size="16" />
        </BPressButton>
      </li>
    </ul>
  </section>
</template>
<style scoped>
.active{display:grid;gap:6px}
.active__title{margin:0;font-size:var(--fs-footnote);font-weight:600}
.active__list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.active__row{display:flex;align-items:center;gap:8px}
.active__info{flex:1;min-width:0;display:grid;gap:4px}
.active__meta{font-variant-numeric:tabular-nums;display:flex;flex-wrap:wrap;align-items:baseline;gap:8px;font-size:var(--fs-footnote)}
.active__bar{height:4px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--ink) 12%,transparent);overflow:hidden}
.active__fill{height:100%;background:var(--accent);transform-origin:left;transition:transform var(--dur-fast) var(--ease-out)}
</style>
