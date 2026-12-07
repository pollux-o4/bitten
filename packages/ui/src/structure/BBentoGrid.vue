<script setup lang="ts">
/** Structure: 벤토 격자. 자식 Tile의 span이 중요도를 표현한다. animate면 항목 추가·제거·이동을 전환한다. */
withDefaults(defineProps<{ columns?: number; animate?: boolean }>(), { columns: 4 });
</script>
<template>
  <TransitionGroup v-if="animate" tag="div" name="v-tile" class="b-grid" :style="{ '--cols': columns }"><slot /></TransitionGroup>
  <div v-else class="b-grid" :style="{ '--cols': columns }"><slot /></div>
</template>
<style scoped>
.b-grid{position:relative;display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:var(--gap-tile);grid-auto-flow:dense}
</style>
