<script setup lang="ts" generic="T extends string | number">
import './neu.css';

/** Control: 여러 값 중 하나를 고르는 세그먼트. 움푹한 홈(well) 안에서 선택 항목만 돌출한다. ←/→로 이동. */
const props = defineProps<{ label: string; options: readonly { value: T; label: string }[] }>();
const model = defineModel<T>({ required: true });
const move = (delta: number) => {
  const i = props.options.findIndex((o) => o.value === model.value);
  const next = props.options[(i + delta + props.options.length) % props.options.length];
  if (next) model.value = next.value;
};
</script>
<template>
  <div class="seg neu-well" role="radiogroup" :aria-label="label" @keydown.right.prevent="move(1)" @keydown.left.prevent="move(-1)">
    <button v-for="o in options" :key="o.value" type="button" role="radio" class="seg__opt"
      :class="{ 'neu on': o.value === model }" :aria-checked="o.value === model" :tabindex="o.value === model ? 0 : -1"
      @click="model = o.value">
      <slot name="option" :option="o" :selected="o.value === model">{{ o.label }}</slot>
    </button>
  </div>
</template>
<style scoped>
.seg{display:flex;gap:2px;padding:3px;border-radius:var(--r-control);overflow-x:auto;scrollbar-width:none}
.seg__opt{flex:1 0 auto;min-height:36px;padding:0 12px;border:1px solid transparent;border-radius:calc(var(--r-control) - 3px);background:none;color:var(--ink-muted);font:500 var(--fs-footnote) var(--font-sans);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}
.seg__opt.on{color:var(--tint);font-weight:700}
</style>
