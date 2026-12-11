<script setup lang="ts">
import { BIcon, BLinkMap, BPressButton, BStepper, t } from '@bitten/ui';
import { computed } from 'vue';
import type { Device, Role } from '../lib/install/browser';
import { type Action, mapOf, type StepId, type StepView } from '../lib/install/steps';

/**
 * UI-008 단계별 설치 안내 전용 화면(#install, 설정 아래 단계). 마법사 문법:
 * 위 단계 표시(어디쯤인가) → 연결 지도(무엇을 잇는가) → 한 번에 한 단계 패널(지금 할 일 하나).
 * 단계가 바뀌면 패널이 앞으로 밀려 바뀐다(v-push-fwd). 넓은 화면은 지도와 패널을 나란히 둔다.
 */
const props = defineProps<{ steps: readonly StepView[]; role: Role; device: Device; checking?: boolean }>();
const emit = defineEmits<{ back: []; install: []; recheck: []; confirm: [id: StepId]; copy: [value: string] }>();
const index = computed(() => props.steps.findIndex((s) => s.state === 'current'));
const current = computed(() => props.steps[index.value]);
const map = computed(() => mapOf(props.steps, props.role));
const main = (a: Action) => current.value?.actions.find((x) => x.kind !== 'recheck') === a;
const phone = computed(() => props.role === 'remote');
</script>
<template>
  <section class="view install" data-covers-dock>
    <header class="head safe-top">
      <BPressButton shape="round" :label="t('install.steps.back')" @click="emit('back')"><BIcon name="chevron" class="back" :size="20" /></BPressButton>
      <h1 class="grow">{{ t('install.steps.title') }}</h1>
    </header>
    <BStepper class="stepper" :steps="steps" :label="t('install.steps.title')" />
    <div class="stage">
      <figure class="figure">
        <BLinkMap :parts="map" :label="t('install.map.label')" :pc-label="t('install.map.pc')" :link-label="t('install.map.link')" :phone-label="t(role === 'remote' ? 'install.map.here' : 'install.map.phone')" :other="role === 'remote' && device === 'desktop' ? 'laptop' : 'phone'" />
      </figure>
      <div class="panel">
        <Transition name="v-push-fwd" mode="out-in">
          <article v-if="current" :key="current.id" class="card">
            <p class="eyebrow">{{ t('install.steps.count', { n: index + 1, total: steps.length }) }}</p>
            <h2>{{ current.title }}</h2>
            <p class="note">{{ current.note }}</p>
            <div class="acts">
              <template v-for="a in current.actions" :key="a.kind">
                <BPressButton v-if="a.kind === 'install'" variant="primary" @click="emit('install')">{{ t('settings.install.action') }}</BPressButton>
                <BPressButton v-else-if="a.kind === 'link'" :variant="main(a) ? 'primary' : 'secondary'" :href="a.href" :target="a.href.startsWith('https://tailscale.com') ? '_blank' : undefined">{{ a.label }}</BPressButton>
                <BPressButton v-else-if="a.kind === 'copy'" :variant="main(a) ? 'primary' : 'secondary'" @click="emit('copy', a.value)">{{ a.label }}</BPressButton>
              </template>
              <BPressButton v-if="current.confirm" variant="secondary" @click="emit('confirm', current.id)">{{ current.confirm }}</BPressButton>
              <BPressButton v-if="current.actions.some((a) => a.kind === 'recheck')" variant="plain" :loading="checking" @click="emit('recheck')">{{ t('install.step.recheck') }}</BPressButton>
            </div>
          </article>
          <article v-else key="done" class="card finish" role="status">
            <span class="seal" aria-hidden="true"><BIcon name="check" :size="32" class="b-ink" /></span>
            <h2>{{ t(phone ? 'install.steps.donePhone' : 'install.steps.doneDesktop') }}</h2>
            <p class="note">{{ t(phone ? 'install.steps.donePhoneNote' : 'install.steps.doneDesktopNote') }}</p>
            <div class="acts"><BPressButton variant="primary" @click="emit('back')">{{ t('install.steps.finish') }}</BPressButton></div>
          </article>
        </Transition>
      </div>
    </div>
  </section>
</template>
<style scoped>
.install{max-width:880px;margin:0 auto}
.back{transform:rotate(180deg)}
.grow{flex:1;min-width:0}
.stepper{margin:0 4px 20px}
.stage{display:grid;gap:16px}
.figure{margin:0;padding:24px 16px 14px;border-radius:var(--r-tile);background:color-mix(in srgb,var(--ink) 4%,transparent);display:grid;place-items:center}
.card{display:grid;gap:8px;align-content:start;padding:4px}
.eyebrow{margin:0;font-size:var(--fs-caption);font-weight:700;letter-spacing:.04em;color:var(--tint-ink)}
h2{margin:0;font-size:var(--fs-headline);font-weight:800;line-height:1.2;word-break:keep-all}
.note{margin:0;color:var(--ink-muted);font-size:var(--fs-body);line-height:1.5;word-break:keep-all;overflow-wrap:anywhere}
.acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.seal{width:56px;height:56px;display:grid;place-items:center;border-radius:var(--r-pill);background:var(--tint);color:var(--on-tint);margin-bottom:4px}
/* 휴대폰: 주 버튼을 엄지 닿는 폭으로 */
@media (max-width:719px){
  .acts{display:grid}
}
/* 넓은 화면: 지도(무엇) | 패널(할 일) 나란히 */
@media (min-width:720px){
  .stage{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:center;gap:32px}
  .figure{padding:40px 24px 28px}
}
</style>
