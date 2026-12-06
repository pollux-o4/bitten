<script setup lang="ts">
import './glass.css';

/** Surface: 떠 있는 탭 바. 이미지·콘텐츠 위에서 내비게이션을 운반한다. */
defineProps<{ items: { id: string; label: string }[]; current: string }>();
defineEmits<{ select: [id: string] }>();
</script>
<template>
  <nav class="gbar glass" aria-label="주요 화면">
    <button v-for="it in items" :key="it.id" :aria-current="it.id === current ? 'page' : undefined" @click="$emit('select', it.id)">{{ it.label }}</button>
  </nav>
</template>
<style scoped>
.gbar{display:flex;justify-content:space-around;border-radius:var(--r-pill);padding:6px}
.gbar button{flex:1;min-height:var(--touch);border:0;background:none;font:500 var(--fs-footnote) var(--font-sans);color:var(--ink-muted);cursor:pointer;border-radius:var(--r-pill)}
.gbar button[aria-current=page]{color:var(--tint);font-weight:700}
</style>
