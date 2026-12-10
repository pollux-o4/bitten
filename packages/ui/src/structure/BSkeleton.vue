<script setup lang="ts">
/** Structure: 내용이 오기 전의 자리(행 모양). 곧 나타날 모양을 미리 잡아 화면이 튀지 않는다. 읽어 줄 문구는 label. */
withDefaults(defineProps<{ label: string; rows?: number }>(), { rows: 4 });
</script>
<template>
  <div class="sk" role="status" :aria-label="label">
    <div v-for="i in rows" :key="i" class="sk__row" aria-hidden="true">
      <span class="sk__glyph" /><span class="sk__text"><span class="sk__line" /><span class="sk__line short" /></span>
    </div>
  </div>
</template>
<style scoped>
.sk{border:1px solid var(--tile-edge);background:var(--tile);border-radius:var(--r-tile);box-shadow:var(--tile-shadow);padding:6px 0}
.sk__row{display:flex;align-items:center;gap:14px;padding:10px var(--pad-tile);animation:sk-breathe var(--dur-loop) linear infinite}
.sk__glyph{flex:none;width:36px;height:36px;border-radius:var(--r-control)}
.sk__text{flex:1;display:grid;gap:8px}
.sk__line{height:12px;width:min(280px,60%);border-radius:var(--r-pill)}
.sk__line.short{width:min(140px,30%)}
.sk__glyph,.sk__line{background:color-mix(in srgb,var(--ink) 10%,transparent)}
@keyframes sk-breathe{50%{opacity:.45}}
</style>
