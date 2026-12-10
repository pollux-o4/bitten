<script setup lang="ts">
/** 필터 시트의 한 묶음: 이름과 그 아래 조작부. */
defineProps<{ label: string }>();
</script>
<template>
  <section class="section" role="group" :aria-label="label">
    <h3 class="label">{{ label }}</h3>
    <slot />
  </section>
</template>
<style scoped>
.section{display:grid;gap:12px}
.label{margin:0;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.section :slotted(.chips){display:flex;flex-wrap:wrap;gap:10px}
</style>
