<script setup lang="ts">
import { BIcon, BPressButton, BSteps, t } from '@bitten/ui';
import { computed } from 'vue';
import type { Device } from '../lib/install/browser';
import type { Action, StepId, StepView } from '../lib/install/steps';

/**
 * UI-008 단계별 설치 안내 전용 화면(#install, 설정 아래 단계): 다른 정보 없이 단계만 보인다(탭 바도 물러남).
 * 지금 단계만 펼쳐 그때 할 일을 보인다. 첫 할 일이 주 버튼, 다시 확인은 글자 버튼.
 */
const props = defineProps<{ steps: readonly StepView[]; device: Device; checking?: boolean }>();
const emit = defineEmits<{ back: []; install: []; recheck: []; confirm: [id: StepId]; copy: [value: string] }>();
const current = computed(() => props.steps.find((s) => s.state === 'current'));
const done = computed(() => !current.value);
const main = (a: Action) => current.value?.actions.find((x) => x.kind !== 'recheck') === a;
</script>
<template>
  <section class="view install" data-covers-dock>
    <header class="head safe-top">
      <BPressButton shape="round" :label="t('install.steps.back')" @click="emit('back')"><BIcon name="chevron" class="back" :size="20" /></BPressButton>
      <h1 class="grow">{{ t('install.steps.title') }}</h1>
    </header>
    <p class="lead">{{ t(device === 'phone' ? 'install.steps.leadPhone' : 'install.steps.leadDesktop') }}</p>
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
        <BPressButton variant="primary" @click="emit('back')">{{ t('install.steps.finish') }}</BPressButton>
      </div>
    </Transition>
  </section>
</template>
<style scoped>
.install{max-width:560px;margin:0 auto}
.back{transform:rotate(180deg)}
.grow{flex:1;min-width:0}
.lead{margin:0 4px 24px;color:var(--ink-muted);font-size:var(--fs-body);line-height:1.5;word-break:keep-all}
.acts{display:flex;flex-wrap:wrap;gap:8px}
.done{margin-top:16px;padding-top:14px;border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent);display:grid;gap:12px;justify-items:start}
.done p{margin:0;font-size:var(--fs-body);font-weight:600;color:var(--tint-ink);word-break:keep-all}
</style>
