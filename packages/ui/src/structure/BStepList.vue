<script setup lang="ts">
import BIcon from '../icons/BIcon.vue';
import type { Step } from './BStepper.vue';

/**
 * Structure: 세로 단계 목록(설정 체크리스트). BStepper와 같은 상태 낱말(done·current·next).
 * 지금 단계만 펼쳐 동작(슬롯 `step.id`)을 보이고, 끝난 단계는 체크로 접고(keep은 동작 유지), 뒤 단계는 흐리게 둔다.
 */
const props = defineProps<{
  steps: readonly Step[];
  label: string;
  /** 끝난 뒤에도 동작을 남길 단계(설정 스위치처럼 되돌릴 수 있는 것). */
  keep?: readonly string[];
}>();
const open = (s: Step) => s.state === 'current' || (s.state === 'done' && !!props.keep?.includes(s.id));
</script>
<template>
  <ol class="steplist" :aria-label="label">
    <li
      v-for="(s, i) in steps"
      :key="s.id"
      class="step"
      :class="s.state"
      :aria-current="s.state === 'current' ? 'step' : undefined"
    >
      <span class="mark" aria-hidden="true">
        <BIcon v-if="s.state === 'done'" name="check" :size="12" />
        <template v-else>{{ i + 1 }}</template>
      </span>
      <div class="body">
        <span class="title">{{ s.label }}</span>
        <div v-if="open(s) && $slots[s.id]" class="action"><slot :name="s.id" /></div>
      </div>
    </li>
  </ol>
</template>
<style scoped>
.steplist{list-style:none;margin:0;padding:0;display:grid}
.step{position:relative;display:grid;grid-template-columns:24px 1fr;gap:12px;padding:10px 0;color:var(--ink-muted);transition:color var(--dur-base) ease}
/* 단계 사이 세로 선: 표시 아래에서 다음 표시까지 끊김 없이. 끝난 단계 아래는 강조색 */
.step:not(:last-child)::after{content:'';position:absolute;left:11px;top:38px;bottom:-6px;width:2px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--ink) 14%,transparent)}
.step.done:not(:last-child)::after{background:var(--tint)}
.mark{width:24px;height:24px;display:grid;place-items:center;border-radius:var(--r-pill);font-size:var(--fs-caption);font-weight:600;font-variant-numeric:tabular-nums;background:color-mix(in srgb,var(--ink) 8%,transparent);position:relative;z-index:1;transition:background-color var(--dur-base) ease,color var(--dur-base) ease}
.done .mark,.current .mark{background:var(--tint);color:var(--on-tint)}
.body{min-width:0;display:grid;gap:10px;align-self:center}
.title{font-size:var(--fs-body);line-height:1.4;text-wrap:pretty}
.current{color:var(--ink)}
.current .title{font-weight:600}
.done .title{color:var(--ink-muted)}
.next{opacity:.6}
.action{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
@media (prefers-reduced-motion:reduce){.step,.mark{transition:none}}
</style>
