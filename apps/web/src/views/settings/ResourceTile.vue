<script setup lang="ts">
import { type EngineDto, type HostSessionDto, sessionLeft, type UsageDto } from '@bitten/contracts';
import { BTile, t } from '@bitten/ui';
import { computed } from 'vue';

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
      <div class="usage">
        <h3 class="usage__title">{{ t('settings.resource.usageTitle') }}</h3>
        <table v-if="usage && usage.users.length" class="usage__table">
          <thead>
            <tr>
              <th>{{ t('settings.resource.colName') }}</th>
              <th>{{ t('settings.resource.colRuns') }}</th>
              <th>{{ t('settings.resource.colGpu') }}</th>
              <th>{{ t('settings.resource.colRunning') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="u in usage.users" :key="u.id">
              <td>{{ u.kind === 'owner' ? t('settings.resource.owner') : u.name }}</td>
              <td>{{ u.runs }}</td>
              <td>{{ t('settings.resource.sec', { n: u.gpuSec }) }}</td>
              <td>{{ u.running }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="b-meta">{{ t('settings.resource.usageEmpty') }}</p>
      </div>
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
.usage__title{margin:0 0 6px;font-size:var(--fs-footnote);font-weight:600}
.usage__table{width:100%;border-collapse:collapse;font-size:var(--fs-footnote)}
.usage__table th,.usage__table td{text-align:left;padding:4px 8px;border-bottom:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
</style>
