<script setup lang="ts">
/** Control: 켜고 끄는 필터 칩. 켜짐은 눌림 그림자 + 강조색 글자로 이중 표시. */
defineProps<{ pressed?: boolean }>();
defineEmits<{ toggle: [] }>();
</script>
<template><button class="chip" :aria-pressed="!!pressed" @click="$emit('toggle')"><slot /></button></template>
<style scoped>
.chip{min-height:32px;padding:0 14px;border-radius:var(--r-pill);border:1px solid var(--neu-edge);background:var(--neu-control);box-shadow:var(--neu-raised-sm);font:500 var(--fs-footnote) var(--font-sans);color:var(--ink);cursor:pointer}
.chip[aria-pressed=true]{box-shadow:var(--neu-pressed);background:var(--neu-well);color:var(--tint);font-weight:700}
</style>
