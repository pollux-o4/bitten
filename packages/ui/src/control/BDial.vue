<script setup lang="ts" generic="T extends string | number">
import { cycle } from './cycle';
import './neu.css';

/** Control: 값을 돌려 고르는 다이얼. 클릭=다음 값, ↑/↓=이동. options 안에서만 순환한다. */
const props = defineProps<{ label: string; options: readonly T[] }>();
const model = defineModel<T>({ required: true });
const step = (delta: number) => {
  const next = cycle(props.options, model.value, delta);
  if (next !== undefined) model.value = next;
};
</script>
<template>
  <button type="button" class="dial neu" role="spinbutton" :aria-label="label" :aria-valuetext="String(model)"
    @click="step(1)" @keydown.up.prevent="step(1)" @keydown.down.prevent="step(-1)">
    <Transition name="tick" mode="out-in"><b :key="String(model)">{{ model }}</b></Transition><span>{{ label }}</span>
  </button>
</template>
<style scoped>
.dial{width:56px;height:56px;border-radius:50%;display:grid;place-content:center;text-align:center;color:var(--ink-muted);font-size:var(--fs-caption)}
.dial b{display:block;font-size:var(--fs-body);color:var(--ink)}
.dial:active{transform:scale(.94)}
.tick-enter-active,.tick-leave-active{transition:opacity var(--dur-fast),transform var(--dur-fast) var(--spring)}
.tick-enter-from{opacity:0;transform:translateY(6px)}.tick-leave-to{opacity:0;transform:translateY(-6px)}
</style>
