<script setup lang="ts">
import type { MemberQuotaDto } from '@bitten/contracts';
import { BPressButton, BSegmented, BToggle, t } from '@bitten/ui';
import { computed, ref } from 'vue';

// SHARE-017 5: 참여자 한 명의 한도 편집. 칸은 모두 프리셋(0 = 없음), 지금 값이 프리셋 밖이면 끼운다.
const props = defineProps<{ quota?: MemberQuotaDto | undefined }>();
const emit = defineEmits<{ save: [quota: MemberQuotaDto] }>();
const DAY = 86_400_000;
const KEEP = -1;
const runs = ref(props.quota?.maxRuns ?? 0);
const gpu = ref(props.quota?.maxGpuMin ?? 0);
const perDay = ref(props.quota?.per === 'day');
const days = ref(props.quota?.until ? KEEP : 0);
const NONE = { value: 0, label: t('share.member.quotaNone') };
const presets = (list: readonly number[], cur: number | undefined, label: (n: number) => string) => [
  NONE,
  ...[...new Set([...list, ...(cur ? [cur] : [])])].sort((x, y) => x - y).map((n) => ({ value: n, label: label(n) })),
];
const runOptions = computed(() =>
  presets([10, 30, 100], props.quota?.maxRuns, (n) => t('share.member.quotaRunsN', { n })),
);
const gpuOptions = computed(() =>
  presets([30, 60, 180], props.quota?.maxGpuMin, (n) => t('share.member.quotaMinN', { n })),
);
const dayOptions = computed(() => [
  NONE,
  ...(props.quota?.until ? [{ value: KEEP, label: t('share.member.quotaKeep') }] : []),
  ...[1, 7, 30].map((n) => ({ value: n, label: t('share.member.quotaDays', { n }) })),
]);
const save = () => {
  const until = days.value === KEEP ? props.quota?.until : days.value ? Date.now() + days.value * DAY : 0;
  emit('save', {
    ...(runs.value ? { maxRuns: runs.value } : {}),
    ...(gpu.value ? { maxGpuMin: gpu.value } : {}),
    ...(perDay.value ? { per: 'day' as const } : {}),
    ...(until ? { until } : {}),
  });
};
</script>
<template>
  <div class="quota">
    <BSegmented v-model="runs" :label="t('share.member.quotaMaxLabel')" :options="runOptions" />
    <BSegmented v-model="gpu" :label="t('share.member.quotaGpuLabel')" :options="gpuOptions" />
    <BToggle v-model="perDay" :label="t('share.member.quotaPerDay')" />
    <BSegmented v-model="days" :label="t('share.member.quotaUntilLabel')" :options="dayOptions" />
    <BPressButton variant="primary" @click="save">{{ t('share.member.quotaSave') }}</BPressButton>
    <BPressButton variant="plain" @click="emit('save', {})">{{ t('share.member.quotaClear') }}</BPressButton>
  </div>
</template>
<style scoped>
.quota{display:flex;flex-wrap:wrap;align-items:center;gap:var(--gap-tile);padding:8px var(--pad-tile)}
</style>
