<script setup lang="ts">
import { type ActiveJobDto, diskUsage, type EngineDto, type StorageDto, type UsageDto } from '@bitten/contracts';
import { BStackedMeter, BTile, t } from '@bitten/ui';
import { computed, onMounted } from 'vue';
import { bytes } from '../../lib/format';
import { workerSessionFact } from '../../lib/session-alert';
import { type LinkedRoomResource, linkState, loadLinkedResources, roomUserLabel } from '../../lib/store/links';
import { workflowLabel } from '../../lib/workflow-label';
import ActiveJobs from './ActiveJobs.vue';
import UsageTable from './UsageTable.vue';

const props = withDefaults(
  defineProps<{
    engines: readonly EngineDto[];
    usage?: UsageDto | undefined;
    storage?: StorageDto | null | undefined;
    linkedResources?: readonly LinkedRoomResource[] | undefined;
    now?: number;
  }>(),
  { now: () => Date.now() },
);
const emit = defineEmits<{ cancelJob: [job: ActiveJobDto] }>();

/** VRAM 남은 몫이 이보다 적으면 막대를 경고 색으로(저장 공간 카드와 같은 규칙). */
const LOW_VRAM = 0.1;
const gb = (n: number) => `${Math.round(n * 10) / 10}GB`;

const diskText = computed(() =>
  (props.storage ? diskUsage(props.storage) : [])
    .map((d) => t('settings.resource.diskFree', { name: d.name || d.id, free: bytes(d.free) }))
    .join(' · '),
);
const vramBar = (v: EngineDto['vram']) =>
  v && {
    free: gb(Math.max(0, v.total - v.used)),
    total: gb(v.total),
    low: v.total > 0 && (v.total - v.used) / v.total < LOW_VRAM,
    parts: [
      {
        key: 'used',
        label: t('settings.resource.vramUsed'),
        value: v.used,
        tone: 'tint' as const,
        text: gb(v.used),
      },
    ],
  };

const rows = computed(() =>
  props.engines.map((e) => {
    const plain = (text: string) => ({ text, phase: undefined });
    const facts = [
      plain(e.role === 'worker' ? t('settings.resource.worker') : ''), // HOST-007: RemoteWorker 일꾼(ADR-0041)
      workerSessionFact(e, props.now) ?? plain(''), // HOST-006: 일꾼 세션 끝(Colab)
      plain(e.gpuUtil === undefined ? '' : t('settings.resource.gpuUtil', { pct: e.gpuUtil })),
      plain(t('settings.resource.queue', { n: e.queue })),
      plain(props.engines.length === 1 ? diskText.value : ''), // 엔진 하나면 디스크도 같은 줄(따로 떠 있는 줄을 줄인다)
    ].filter((f) => f.text);
    return { e, facts, vram: vramBar(e.vram) };
  }),
);
const roomRows = computed(() =>
  (props.linkedResources ?? linkState.resources).map((r, i) => ({
    key: `${r.linkId}:${i}`,
    label: r.linkName,
    device: r.gpu,
    vram: vramBar(r.vram),
    vramTotal: r.vram?.total ?? 0,
    facts: [t('settings.resource.room'), t('settings.resource.queue', { n: r.queue })].join(' · '),
  })),
);
onMounted(() => {
  if (!props.linkedResources) void loadLinkedResources();
});
const userRows = computed(() => (props.usage?.users ?? []).map((u) => ({ ...u, label: roomUserLabel(u) })));
const workflowRows = computed(() => (props.usage?.workflows ?? []).map((w) => ({ ...w, label: workflowLabel(w.id) })));
const hasUsage = computed(() => userRows.value.length + workflowRows.value.length > 0);
</script>
<template>
  <BTile :span="4" :label="t('settings.resource.title')">
    <div class="res">
      <section v-for="r in rows" :key="r.e.id" class="engine" :aria-label="r.e.label">
        <div class="line">
          <h3 class="name">{{ r.e.label }}<span v-if="r.e.device" class="device">{{ r.e.device }}</span></h3>
          <p v-if="r.vram" class="free"><b>{{ r.vram.free }}</b> {{ t('space.disk.free', { total: r.vram.total }) }}</p>
        </div>
        <BStackedMeter v-if="r.vram" :parts="r.vram.parts" :total="r.e.vram?.total ?? 0" :label="r.e.label" :warning="r.vram.low" />
        <p class="facts">
          <template v-for="(f, i) in r.facts" :key="i">{{ i ? ' · ' : '' }}<span :data-phase="f.phase">{{ f.text }}</span></template>
        </p>
      </section>
      <section v-for="r in roomRows" :key="r.key" class="engine" :aria-label="r.label">
        <div class="line">
          <h3 class="name">{{ r.label }}<span v-if="r.device" class="device">{{ r.device }}</span></h3>
          <p v-if="r.vram" class="free"><b>{{ r.vram.free }}</b> {{ t('space.disk.free', { total: r.vram.total }) }}</p>
        </div>
        <BStackedMeter v-if="r.vram" :parts="r.vram.parts" :total="r.vramTotal" :label="r.label" :warning="r.vram.low" />
        <p class="facts">{{ r.facts }}</p>
      </section>
      <p v-if="diskText && engines.length > 1" class="facts disk">{{ diskText }}</p>
      <ActiveJobs v-if="usage?.active?.length" :jobs="usage.active" @cancel="emit('cancelJob', $event)" />
      <template v-if="hasUsage">
        <UsageTable :title="t('settings.resource.usageTitle')" :rows="userRows" />
        <UsageTable :title="t('settings.resource.workflowTitle')" :rows="workflowRows" />
      </template>
      <p v-else class="empty">{{ t('settings.resource.usageEmpty') }}</p>
    </div>
  </BTile>
</template>
<style scoped>
.res{display:grid;gap:20px}
.engine+.engine{padding-top:16px;border-top:1px solid color-mix(in srgb,var(--ink) 10%,transparent)}
.line{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:6px 12px;margin-bottom:8px}
.name{margin:0;font-size:var(--fs-body);font-weight:650}
.device{margin-left:8px;font-weight:400;font-size:var(--fs-footnote);color:var(--ink-muted)}
.free{margin:0;font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.free b{font-size:var(--fs-title);color:var(--ink);margin-right:2px}
.facts,.empty{margin:6px 0 0;font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.empty,.disk{margin:0}
.facts [data-phase='ending']{color:var(--warning);font-weight:600}
.facts [data-phase='ended']{color:var(--danger);font-weight:600}
</style>
