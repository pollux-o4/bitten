<script setup lang="ts">
import './glass.css';

/** Surface: 이미지 위로 올라오는 바텀 시트. 안의 버튼은 Control(on-glass)이다. */
defineProps<{ label: string }>();
</script>
<template>
  <section class="sheet glass" role="dialog" :aria-label="label">
    <div class="grab" aria-hidden="true" />
    <slot />
  </section>
</template>
<style scoped>
.sheet{border-radius:var(--r-sheet);padding:8px 14px 16px}
.grab{width:36px;height:5px;border-radius:3px;background:var(--ink-muted);opacity:.5;margin:0 auto 10px}
</style>
