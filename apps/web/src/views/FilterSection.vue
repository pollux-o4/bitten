<script setup lang="ts">
/** 필터 시트의 한 칸: 벤토처럼 옅은 선과 한 톤 다른 바탕으로 묶는다. 그림자는 쓰지 않는다. */
defineProps<{ label: string }>();
</script>
<template>
  <section class="section" role="group" :aria-label="label">
    <h3 class="label">{{ label }}</h3>
    <slot />
  </section>
</template>
<style scoped>
.section{display:grid;gap:4px;min-width:0;padding:14px;border:1px solid color-mix(in srgb,var(--ink) 12%,transparent);border-radius:var(--r-control);background:color-mix(in srgb,var(--ink) 3%,transparent)}
.label{margin:0;font-size:var(--fs-body);font-weight:700}
</style>
