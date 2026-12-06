<script setup lang="ts">
/** Control: 값을 돌려 고르는 다이얼. 클릭=다음 값, ↑/↓=이동. options 안에서만 순환한다. */
const props = defineProps<{ label: string; options: (string | number)[]; modelValue: string | number }>();
const emit = defineEmits<{ 'update:modelValue': [v: string | number] }>();
const step = (d: number) => {
  const i = props.options.indexOf(props.modelValue);
  const next = props.options[(i + d + props.options.length) % props.options.length];
  if (next !== undefined) emit('update:modelValue', next);
};
</script>
<template>
  <button class="dial" role="spinbutton" :aria-label="label" :aria-valuetext="String(modelValue)"
    @click="step(1)" @keydown.up.prevent="step(1)" @keydown.down.prevent="step(-1)">
    <b>{{ modelValue }}</b><span>{{ label }}</span>
  </button>
</template>
<style scoped>
.dial{width:56px;height:56px;border-radius:50%;border:1px solid var(--neu-edge);background:var(--neu-control);box-shadow:var(--neu-raised-sm);display:grid;place-content:center;text-align:center;color:var(--ink-muted);font:var(--fs-caption) var(--font-sans);cursor:pointer;transition:box-shadow var(--dur-fast)}
.dial b{display:block;font-size:15px;color:var(--ink)}
.dial:active{box-shadow:var(--neu-pressed)}
</style>
