<script setup lang="ts">
import BIcon from '../icons/BIcon.vue';

export interface Step {
  id: string;
  /** 알약에 들어갈 짧은 이름. */
  label: string;
  /** 제목 아래 짧은 설명(세로 목록에서만 보인다). */
  note?: string;
  state: 'done' | 'current' | 'next';
}
/** Structure: 가로 단계 표시(마법사 머리). 끝난 단계는 체크, 지금 단계는 강조색 알약, 뒤 단계는 흐림. 누를 수 없는 표시다. */
defineProps<{ steps: readonly Step[]; label: string }>();
</script>
<template>
  <ol class="stepper" :aria-label="label">
    <li v-for="(s, i) in steps" :key="s.id" class="pill" :class="s.state" :aria-current="s.state === 'current' ? 'step' : undefined">
      <span class="num" aria-hidden="true">
        <BIcon v-if="s.state === 'done'" name="check" :size="12" class="b-ink" />
        <template v-else>{{ i + 1 }}</template>
      </span>
      <span class="name">{{ s.label }}</span>
    </li>
  </ol>
</template>
<style scoped>
.stepper{list-style:none;margin:0;padding:0;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.pill{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px 0 6px;border-radius:var(--r-pill);font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted);background:color-mix(in srgb,var(--ink) 5%,transparent);transition:background-color var(--dur-base) ease,color var(--dur-base) ease}
/* 단계 사이 짧은 선(참고: 1 — 2 — 3) */
.pill + .pill{position:relative;margin-left:14px}
.pill + .pill::before{content:'';position:absolute;left:-17px;top:50%;width:10px;height:2px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--ink) 18%,transparent)}
.pill.done + .pill::before{background:var(--tint)}
.num{width:20px;height:20px;display:grid;place-items:center;border-radius:var(--r-pill);font-size:var(--fs-caption);background:color-mix(in srgb,var(--ink) 10%,transparent);transition:background-color var(--dur-base) ease,color var(--dur-base) ease}
.current{background:color-mix(in srgb,var(--tint) 14%,transparent);color:var(--tint-ink)}
.current .num,.done .num{background:var(--tint);color:var(--on-tint)}
.done{color:var(--ink)}
.next{opacity:.7}
</style>
