<script setup lang="ts">
import {
  type ActiveJobDto,
  diskUsage,
  type EngineDto,
  type HostSessionDto,
  type StorageDto,
  sessionLeft,
  type UsageDto,
} from '@bitten/contracts';
import { BTile, t } from '@bitten/ui';
import { computed } from 'vue';
import { bytes } from '../../lib/format';
import { workflowLabel } from '../../lib/workflow-label';
import ActiveJobs from './ActiveJobs.vue';
import UsageTable from './UsageTable.vue';

const props = withDefaults(
  defineProps<{
    engines: readonly EngineDto[];
    session?: HostSessionDto | undefined;
    usage?: UsageDto | undefined;
    storage?: StorageDto | null | undefined;
    now?: number;
  }>(),
  { now: () => Date.now() },
);
const emit = defineEmits<{ cancelJob: [job: ActiveJobDto] }>();

const sessionStatus = computed(() => (props.session ? sessionLeft(props.session.endsAt, props.now) : undefined));

const sessionText = computed(() => {
  const s = sessionStatus.value;
  if (!s) return '';
  if (s.phase === 'ended') return t('settings.resource.sessionEnded');
  return t('settings.resource.sessionLeft', { minutes: s.minutes });
});
const disks = computed(() => (props.storage ? diskUsage(props.storage) : []));
const userRows = computed(() =>
  (props.usage?.users ?? []).map((u) => ({
    ...u,
    label: u.kind === 'owner' ? t('settings.resource.owner') : u.name,
  })),
);
const workflowRows = computed(() => (props.usage?.workflows ?? []).map((w) => ({ ...w, label: workflowLabel(w.id) })));
</script>
<template>
  <BTile :span="4" :label="t('settings.resource.title')">
    <div class="res">
      <ActiveJobs v-if="usage?.active?.length" :jobs="usage.active" @cancel="emit('cancelJob', $event)" />
      <p v-if="sessionText" class="session" :data-phase="sessionStatus?.phase">{{ sessionText }}</p>
      <ul v-if="engines.length" class="engines">
        <li v-for="e in engines" :key="e.id" class="res-engine">
          <strong class="res-engine__name">{{ e.label }}</strong>
          <span v-if="e.device" class="b-meta">{{ e.device }}</span>
          <span v-if="e.gpuUtil !== undefined" class="b-meta">{{ t('settings.resource.gpuUtil', { pct: e.gpuUtil }) }}</span>
          <span v-if="e.vram" class="b-meta">{{ t('settings.resource.vram', { used: e.vram.used, total: e.vram.total }) }}</span>
          <span class="b-meta">{{ t('settings.resource.queue', { n: e.queue }) }}</span>
        </li>
      </ul>
      <ul v-if="disks.length" class="disks">
        <li v-for="d in disks" :key="d.id" class="b-meta">
          {{ t('settings.resource.diskFree', { name: d.name || d.id, free: bytes(d.free) }) }}
        </li>
      </ul>
      <UsageTable :title="t('settings.resource.usageTitle')" :rows="userRows" />
      <UsageTable :title="t('settings.resource.workflowTitle')" :rows="workflowRows" />
    </div>
  </BTile>
</template>
<style scoped>
.res{display:grid;gap:12px}
.session{margin:0;font-weight:600}
.session[data-phase='ended']{color:var(--danger)}
.engines,.disks{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.res-engine{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px}
.res-engine__name{margin-right:4px}
</style>
