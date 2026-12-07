<script setup lang="ts">
import './neu.css';

/** Control: 켜고 끄는 필터 칩. 켜짐 표현은 neu.css가 맡는다. */
defineProps<{ pressed?: boolean }>();
defineEmits<{ toggle: [] }>();
</script>
<template><button type="button" class="chip neu" :aria-pressed="!!pressed" @click="$emit('toggle')"><slot /></button></template>
<style scoped>
.chip{min-height:32px;padding:0 14px;border-radius:var(--r-pill);font-weight:500;font-size:var(--fs-footnote)}
.chip[aria-pressed=true]{background:var(--neu-well);font-weight:700}
</style>
