<script setup lang="ts">
import BIcon from '../icons/BIcon.vue';

export interface Step {
  id: string;
  title: string;
  note?: string;
  state: 'done' | 'current' | 'next';
}
/** Structure: 세로 단계 목록(체크리스트). 끝난 단계는 체크, 지금 단계만 펼쳐 #current 슬롯을, 뒤 단계는 흐리게 보인다. */
defineProps<{ steps: readonly Step[]; label: string }>();
</script>
<template>
  <ol class="steps" :aria-label="label">
    <li v-for="(s, i) in steps" :key="s.id" class="step" :class="s.state" :aria-current="s.state === 'current' ? 'step' : undefined">
      <span class="mark" aria-hidden="true">
        <BIcon v-if="s.state === 'done'" name="check" :size="16" class="b-ink" />
        <template v-else>{{ i + 1 }}</template>
      </span>
      <div class="text">
        <p class="title">{{ s.title }}</p>
        <p v-if="s.note" class="note">{{ s.note }}</p>
        <Transition name="v-fold">
          <div v-if="s.state === 'current' && $slots.current" class="body"><slot name="current" :step="s" /></div>
        </Transition>
      </div>
    </li>
  </ol>
</template>
<style scoped>
.steps{list-style:none;margin:0;padding:0;display:grid}
.step{position:relative;display:grid;grid-template-columns:28px minmax(0,1fr);column-gap:12px;padding-bottom:18px}
.step:last-child{padding-bottom:0}
/* 단계 사이 선: 끝난 단계까지는 강조색으로 이어 진행을 보인다. */
.step:not(:last-child)::before{content:'';position:absolute;left:13px;top:32px;bottom:4px;width:2px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--ink) 12%,transparent)}
.step.done:not(:last-child)::before{background:var(--tint)}
.mark{width:28px;height:28px;box-sizing:border-box;display:grid;place-items:center;border-radius:var(--r-pill);border:1.5px solid color-mix(in srgb,var(--ink) 25%,transparent);font-size:var(--fs-footnote);font-weight:700;color:var(--ink-muted);transition:background-color var(--dur-base) ease,border-color var(--dur-base) ease,color var(--dur-base) ease}
.current .mark{border-color:var(--tint);color:var(--tint-ink)}
.done .mark{border-color:var(--tint);background:var(--tint);color:var(--on-tint)}
.text{min-width:0;padding-top:3px}
.title{margin:0;font-size:var(--fs-body);font-weight:600;word-break:keep-all}
.note{margin:2px 0 0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.45;word-break:keep-all;overflow-wrap:anywhere}
.next .text{opacity:.55}
.done .title{font-weight:500;color:var(--ink-muted)}
.body{margin-top:12px}
</style>
