<script setup lang="ts">
import { type EngineDto, type HostSessionDto, sessionLeft, type UsageDto } from '@bitten/contracts';
import { BTile, t } from '@bitten/ui';
import { computed } from 'vue';
import UsageTable from './UsageTable.vue';

const props = withDefaults(
  defineProps<{
    engines: readonly EngineDto[];
    session?: HostSessionDto | undefined;
    usage?: UsageDto | undefined;
    now?: number;
  }>(),
  { now: () => Date.now() },
);

const sessionStatus = computed(() => (props.session ? sessionLeft(props.session.endsAt, props.now) : undefined));

const sessionText = computed(() => {
  const s = sessionStatus.value;
  if (!s) return '';
  if (s.phase === 'ended') return t('settings.resource.sessionEnded');
  return t('settings.resource.sessionLeft', { minutes: s.minutes });
});
const userRows = computed(() =>
  (props.usage?.users ?? []).map((u) => ({
    ...u,
    label: u.kind === 'owner' ? t('settings.resource.owner') : u.name,
  })),
);
const workflowRows = computed(() => (props.usage?.workflows ?? []).map((w) => ({ ...w, label: w.id })));
</script>
<template>
  <BTile :span="4" :label="t('settings.resource.title')">
    <div class="res">
      <p v-if="sessionText" class="session" :data-phase="sessionStatus?.phase">{{ sessionText }}</p>
      <ul v-if="engines.length" class="engines">
        <li v-for="e in engines" :key="e.id" class="engine">
          <strong class="engine__name">{{ e.label }}</strong>
          <span v-if="e.device" class="b-meta">{{ e.device }}</span>
          <span v-if="e.vram" class="b-meta">{{ t('settings.resource.vram', { used: e.vram.used, total: e.vram.total }) }}</span>
          <span class="b-meta">{{ t('settings.resource.queue', { n: e.queue }) }}</span>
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
.engines{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.engine{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px}
.engine__name{margin-right:4px}
</style>
