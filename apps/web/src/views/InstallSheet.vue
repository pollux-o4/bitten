<script setup lang="ts">
import { BModalSheet, BPressButton, BSteps, t } from '@bitten/ui';
import { computed } from 'vue';
import type { Device } from '../lib/install/browser';
import type { Action, StepId, StepView } from '../lib/install/steps';

/** UI-008 단계별 설치 안내: 지금 단계만 펼쳐 그때 할 일을 보인다. 첫 할 일이 주 버튼, 다시 확인은 글자 버튼. */
const props = defineProps<{ steps: readonly StepView[]; device: Device; checking?: boolean }>();
const emit = defineEmits<{ close: []; install: []; recheck: []; confirm: [id: StepId]; copy: [value: string] }>();
const current = computed(() => props.steps.find((s) => s.state === 'current'));
const done = computed(() => !current.value);
const main = (a: Action) => current.value?.actions.find((x) => x.kind !== 'recheck') === a;
</script>
<template>
  <BModalSheet fit :title="t('install.steps.title')" :close-label="t('workflow.sheet.close')" @close="emit('close')">
    <BSteps :steps="steps" :label="t('install.steps.title')">
      <template #current>
        <div v-if="current" class="acts">
          <template v-for="a in current.actions" :key="a.kind">
            <BPressButton v-if="a.kind === 'install'" variant="primary" @click="emit('install')">{{ t('settings.install.action') }}</BPressButton>
            <BPressButton v-else-if="a.kind === 'link'" :variant="main(a) ? 'primary' : 'secondary'" :href="a.href" :target="a.href.startsWith('https://tailscale.com') ? '_blank' : undefined">{{ a.label }}</BPressButton>
            <BPressButton v-else-if="a.kind === 'copy'" :variant="main(a) ? 'primary' : 'secondary'" @click="emit('copy', a.value)">{{ a.label }}</BPressButton>
            <BPressButton v-else-if="a.kind === 'recheck'" variant="plain" :loading="checking" @click="emit('recheck')">{{ t('install.step.recheck') }}</BPressButton>
          </template>
          <BPressButton v-if="current.confirm" variant="secondary" @click="emit('confirm', current.id)">{{ current.confirm }}</BPressButton>
        </div>
      </template>
    </BSteps>
    <Transition name="v-fold">
      <div v-if="done" class="done">
        <p role="status">{{ t(device === 'phone' ? 'install.steps.donePhone' : 'install.steps.doneDesktop') }}</p>
        <BPressButton variant="primary" @click="emit('close')">{{ t('install.steps.finish') }}</BPressButton>
      </div>
    </Transition>
  </BModalSheet>
</template>
<style scoped>
.acts{display:flex;flex-wrap:wrap;gap:8px}
.done{margin-top:16px;padding-top:14px;border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent);display:grid;gap:12px;justify-items:start}
.done p{margin:0;font-size:var(--fs-body);font-weight:600;color:var(--tint-ink);word-break:keep-all}
</style>
