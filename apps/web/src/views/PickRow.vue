<script setup lang="ts">
/** 고르는 줄 한 꼴: 작은 라벨 왼쪽, 고르는 부품(세그먼트)이 남은 폭. 만들기 칸의 엔진·장수가 같은 꼴로 선다. */
defineProps<{ label: string }>();
</script>
<template>
  <div class="pick">
    <span class="pick__label" aria-hidden="true">{{ label }}</span>
    <slot />
  </div>
</template>
<style scoped>
.pick{display:grid;grid-template-columns:auto minmax(0,420px);align-items:center;gap:12px}
.pick__label{min-width:4.5em;font-size:var(--fs-footnote);color:var(--ink-muted);margin:0 4px}
</style>
