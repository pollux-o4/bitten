<script setup lang="ts">
/**
 * Structure: 내용이 오기 전의 자리. 곧 나타날 모양(행·피드 글·3칸 격자)을 같은 크기로 미리 잡아 화면이 튀지 않는다.
 * 읽어 줄 문구는 label. 동작 줄이기면 숨쉬기를 멈춘다.
 */
withDefaults(defineProps<{ label: string; rows?: number; kind?: 'rows' | 'post' | 'grid'; ratio?: string }>(), {
  rows: 4,
  kind: 'rows',
  ratio: '4/5',
});
</script>
<template>
  <div v-if="kind === 'post'" class="sk-post" role="status" :aria-label="label">
    <div v-for="i in rows" :key="i" class="post" aria-hidden="true">
      <div class="head"><span class="face" /><span class="sk__line short" /></div>
      <div class="pic" />
      <span class="sk__line cap" />
    </div>
  </div>
  <div v-else-if="kind === 'grid'" class="sk-grid" role="status" :aria-label="label">
    <span v-for="i in rows * 3" :key="i" class="cell" :style="{ aspectRatio: ratio }" aria-hidden="true" />
  </div>
  <div v-else class="sk" role="status" :aria-label="label">
    <div v-for="i in rows" :key="i" class="sk__row" aria-hidden="true">
      <span class="sk__glyph" /><span class="sk__text"><span class="sk__line" /><span class="sk__line short" /></span>
    </div>
  </div>
</template>
<style scoped>
.sk{border:1px solid var(--tile-edge);background:var(--tile);border-radius:var(--r-tile);box-shadow:var(--tile-shadow);padding:6px 0}
.sk__row{display:flex;align-items:center;gap:14px;padding:10px var(--pad-tile)}
.sk__glyph{flex:none;width:36px;height:36px;border-radius:var(--r-control)}
.sk__text{flex:1;display:grid;gap:8px}
.sk__line{display:block;height:12px;width:min(280px,60%);border-radius:var(--r-pill)}
.sk__line.short{width:min(140px,30%)}
/* 피드 글: BFeedPost와 같은 머리 높이·4:5 그림 */
.post{display:flex;flex-direction:column;gap:10px;padding-bottom:16px}
.head{display:flex;align-items:center;gap:10px;padding:8px 12px;min-height:52px}
.face{flex:none;width:32px;aspect-ratio:1;border-radius:50%}
.pic{aspect-ratio:4/5}
.sk__line.cap{margin:0 12px}
/* 3칸 격자: BProfileGrid와 같은 칸·틈 */
.sk-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px}
.sk__glyph,.sk__line,.face{background:color-mix(in srgb,var(--ink) 10%,transparent)}
.pic,.cell{background:color-mix(in srgb,var(--ink) 7%,transparent)}
.sk__row,.post,.cell{animation:sk-breathe var(--dur-loop) linear infinite}
@keyframes sk-breathe{50%{opacity:.45}}
@media (prefers-reduced-motion: reduce){.sk__row,.post,.cell{animation:none}}
</style>
