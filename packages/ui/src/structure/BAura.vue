<script setup lang="ts">
/**
 * Structure 배경: 화면 뒤에서 번지는 빛(DESIGN.md §0 무드 · 생성 중). active일 때만 서서히 피어나고 천천히 흐른다. 조작 없음.
 * body로 옮겨 그린다: 화면 전환의 transform이 fixed 기준을 바꾸면 배경이 문서 밖으로 넘쳐 스크롤바가 생기고 화면이 들썩인다.
 */
defineProps<{ active?: boolean }>();
</script>
<template>
  <Teleport to="body"><div class="aura" :class="{ on: active }" aria-hidden="true"><span /><span /></div></Teleport>
</template>
<style scoped>
.aura{position:fixed;inset:-20vmax;z-index:-1;pointer-events:none;opacity:0;transition:opacity 1.2s ease}
.aura.on{opacity:1}
.aura span{position:absolute;width:60vmax;height:60vmax;border-radius:50%;filter:blur(80px);opacity:.30}
.aura span:first-child{left:5%;top:0;background:radial-gradient(circle,var(--tint),transparent 65%);animation:drift-a 18s ease-in-out infinite alternate}
.aura span:last-child{right:0;bottom:5%;background:radial-gradient(circle,color-mix(in srgb,var(--tint) 55%,white),transparent 65%);opacity:.35;animation:drift-b 22s ease-in-out infinite alternate}
@keyframes drift-a{to{transform:translate(18vmax,10vmax) scale(1.15)}}
@keyframes drift-b{to{transform:translate(-14vmax,-12vmax) scale(.9)}}
@media (prefers-reduced-motion:reduce){.aura span{animation:none}}
</style>
