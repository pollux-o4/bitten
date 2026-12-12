<script setup lang="ts">
import type { PatchPlanDto, PlanDto } from '@bitten/contracts';
import { BActionRow, BSegmented, BTile, BToggle, type CopyKey, t } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { api } from '../../lib/api';

/**
 * LIC-001·REP-001: 이용 등급(무료·체험·Pro)과 오류 보고 동의. 판정은 host가 하고 여기는 보여 주기만 한다.
 * LIC-002 개발자 스위치는 host가 `dev`를 줄 때(개발 빌드)만 보인다 — 무료·Pro 화면을 재시작 없이 번갈아 비교.
 * 동의 스위치는 켜기 전까지 아무것도 보내지 않는다는 약속을 바로 옆 설명으로 보인다.
 */
const DAY_MS = 86_400_000;
const NOTE: Record<PlanDto['tier'], CopyKey> = {
  free: 'plan.note.free',
  trial: 'plan.note.trial',
  pro: 'plan.note.pro',
};
const plan = ref<PlanDto>();
onMounted(async () => {
  plan.value = await api.plan().catch(() => undefined);
});
const title = computed(() => {
  const p = plan.value;
  if (!p) return '';
  if (p.tier === 'free') return t('plan.tier.free');
  if (p.tier === 'pro') return t('plan.tier.pro');
  return t('plan.tier.trial', { days: Math.max(1, Math.ceil(((p.trialEndsAt ?? 0) - Date.now()) / DAY_MS)) });
});
const consent = computed({
  get: () => plan.value?.reportConsent === 'granted',
  set: async (on: boolean) => {
    plan.value = await api.patchPlan({ reportConsent: on ? 'granted' : 'denied' });
  },
});
type DevTier = NonNullable<NonNullable<PatchPlanDto['dev']>['tier']>;
const tiers: { value: DevTier; label: string }[] = [
  { value: 'auto', label: t('plan.dev.auto') },
  { value: 'free', label: t('plan.tier.free') },
  { value: 'trial', label: t('plan.dev.trial') },
  { value: 'pro', label: t('plan.tier.pro') },
];
const paywalls = [
  { value: 'on' as const, label: t('plan.dev.on') },
  { value: 'off' as const, label: t('plan.dev.off') },
];
const setDev = async (dev: NonNullable<PatchPlanDto['dev']>) => {
  plan.value = await api.patchPlan({ dev });
};
</script>
<template>
  <BTile v-if="plan" :span="4" :label="t('plan.panel.label')" class="plan">
    <BActionRow :title="title" :note="t(NOTE[plan.tier])" />
    <template v-if="plan.dev">
      <BActionRow :title="t('plan.dev.title')" :note="t('plan.dev.note')">
        <BSegmented :model-value="plan.dev.tier ?? 'auto'" :label="t('plan.dev.title')" :options="tiers" @update:model-value="(tier) => setDev({ tier })" />
      </BActionRow>
      <BActionRow :title="t('plan.dev.paywall')">
        <BSegmented :model-value="plan.dev.paywall" :label="t('plan.dev.paywall')" :options="paywalls" @update:model-value="(paywall) => setDev({ paywall })" />
      </BActionRow>
    </template>
    <BActionRow :title="t('plan.report.title')" :note="t('plan.report.note')">
      <BToggle v-model="consent" :label="t('plan.report.title')" />
    </BActionRow>
  </BTile>
</template>
<style scoped>
.plan{display:grid;gap:var(--gap-tile)}
</style>
