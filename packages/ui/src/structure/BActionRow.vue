<script setup lang="ts">
/** Structure: 왼쪽에 상태 한 줄과 설명, 오른쪽에 그때 할 일(기본 슬롯). 설정 타일의 한 줄에 쓴다. */
withDefaults(defineProps<{ title: string; note?: string; tone?: 'ink' | 'danger' }>(), { tone: 'ink' });
</script>
<template>
  <div class="ar">
    <div class="ar__text" role="status">
      <p class="ar__title" :class="tone">{{ title }}</p>
      <p v-if="note" class="ar__note">{{ note }}</p>
    </div>
    <div v-if="$slots.default" class="ar__act"><slot /></div>
  </div>
</template>
<style scoped>
.ar{display:flex;align-items:center;justify-content:space-between;gap:16px}
.ar__text{min-width:0}
.ar__act{flex:none}
.ar__title{margin:0;font-size:var(--fs-body);font-weight:600}
.ar__title.danger{color:var(--danger)}
.ar__note{margin:4px 0 0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.5;word-break:keep-all;text-wrap:pretty;overflow-wrap:anywhere}
</style>
