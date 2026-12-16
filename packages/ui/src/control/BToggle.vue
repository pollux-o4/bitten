<script setup lang="ts">
import './neu.css';

/** Control: on/off 스위치. 켜짐은 success 채움으로 그림자 외 단서를 준다. */
defineProps<{ label: string; disabled?: boolean }>();
const on = defineModel<boolean>({ required: true });
</script>
<template>
  <button type="button" class="tog" role="switch" :aria-checked="on" :aria-label="label" :disabled="disabled" @click="on = !on"><span class="track neu-well" /></button>
</template>
<style scoped>
.tog{min-width:var(--touch);min-height:var(--touch);display:inline-grid;place-items:center;padding:0;border:0;background:none;cursor:pointer;flex:none}
.track{display:block;box-sizing:border-box;width:52px;height:30px;border-radius:15px;position:relative;background:color-mix(in srgb,var(--ink-muted) 38%,transparent)}
.track::after{content:"";position:absolute;top:2px;left:2px;width:24px;height:24px;border-radius:50%;background:var(--on-tint);box-shadow:var(--raise-sm);transition:transform var(--dur-base) var(--ease-out)}
.tog[aria-checked=true] .track{background:var(--success)}
.tog[aria-checked=true] .track::after{transform:translateX(22px)}
.tog:disabled{opacity:.4}
</style>
