<script setup lang="ts">
/** Structure: 4열 벤토 격자. 자식 Tile의 span이 중요도를 표현한다. */
withDefaults(defineProps<{ columns?: number }>(), { columns: 4 });
</script>
<template><div class="b-grid" :style="{ '--cols': columns }"><slot /></div></template>
<style scoped>
.b-grid{display:grid;grid-template-columns:repeat(var(--cols),1fr);gap:var(--gap-tile);grid-auto-flow:dense}
</style>
