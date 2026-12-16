<script setup lang="ts">
import './neu.css';

/** Control: 켜고 끄는 칩. 켜짐 표현은 neu.css가 맡는다. count는 이 칩을 골랐을 때 나올 개수. */
defineProps<{ pressed?: boolean; count?: number }>();
defineEmits<{ toggle: [] }>();
</script>
<template><button type="button" class="chip neu" :aria-pressed="!!pressed" @click="$emit('toggle')"><slot /><span v-if="count !== undefined" class="count">{{ count }}</span></button></template>
<style scoped>
.chip{--lift:var(--raise-md);--sink:var(--inset-sm);min-height:var(--touch);display:inline-flex;align-items:center;gap:6px;max-width:var(--chip-max,100%);overflow-wrap:anywhere;text-align:start;padding:6px 14px;border-radius:var(--r-pill);font-weight:500;font-size:var(--fs-footnote)}
.chip{--lift:none}
.chip[aria-pressed=true]{font-weight:700}
.count{color:var(--ink-muted);font-variant-numeric:tabular-nums;font-weight:500}
</style>
