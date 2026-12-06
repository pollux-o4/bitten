<script setup lang="ts">
import { BBentoGrid, BGlassBar, BMetricTile } from '@bitten/ui';
import { ref } from 'vue';

const cur = ref('home');
const nav = [
  { id: 'home', label: '홈' },
  { id: 'gallery', label: '갤러리' },
  { id: 'workflow', label: '워크플로' },
  { id: 'models', label: '모델' },
];
</script>
<template>
  <main class="shell">
    <h1>홈</h1>
    <BBentoGrid><BMetricTile label="대기열" :value="0" /><BMetricTile label="엔진" value="꺼짐" tone="danger" /></BBentoGrid>
    <BGlassBar class="tab" :items="nav" :current="cur" @select="cur = $event" />
  </main>
</template>
<style scoped>
.shell{min-height:100dvh;padding:48px var(--pad-screen) 120px}
h1{font-size:var(--fs-large);margin:0 4px 12px}
.tab{position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom))}
</style>
