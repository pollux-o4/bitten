<script setup lang="ts">
/** 대기 그림: 빛 덩어리 셋과 등고선. 글·수치 없음. transform만 움직여 합성기에서 돎. */
defineProps<{ uid: string }>();
</script>
<template>
  <svg class="art" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient :id="`${uid}-a`" cx=".5" cy=".5" r=".5">
        <stop offset="0" style="stop-color:var(--tint);stop-opacity:.5" />
        <stop offset=".6" style="stop-color:var(--tint);stop-opacity:.14" />
        <stop offset="1" style="stop-color:var(--tint);stop-opacity:0" />
      </radialGradient>
      <radialGradient :id="`${uid}-b`" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#f2b48a" stop-opacity=".6" />
        <stop offset="1" stop-color="#f2b48a" stop-opacity="0" />
      </radialGradient>
      <radialGradient :id="`${uid}-c`" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#9fb7d9" stop-opacity=".5" />
        <stop offset="1" stop-color="#9fb7d9" stop-opacity="0" />
      </radialGradient>
      <linearGradient :id="`${uid}-l`" x1="0" x2="1">
        <stop offset="0" style="stop-color:var(--tint);stop-opacity:0" />
        <stop offset=".5" style="stop-color:var(--tint);stop-opacity:.32" />
        <stop offset="1" style="stop-color:var(--tint);stop-opacity:0" />
      </linearGradient>
    </defs>
    <g class="drift d1"><ellipse cx="140" cy="120" rx="230" ry="180" :fill="`url(#${uid}-a)`" /></g>
    <g class="drift d2"><ellipse cx="280" cy="160" rx="210" ry="160" :fill="`url(#${uid}-b)`" /></g>
    <g class="drift d3"><circle cx="240" cy="60" r="150" :fill="`url(#${uid}-c)`" /></g>
    <g class="contour" fill="none" :stroke="`url(#${uid}-l)`" stroke-width="1">
      <path d="M-10 180 C 80 120, 160 220, 240 160 S 380 120, 420 170" />
      <path d="M-10 198 C 90 142, 170 232, 250 176 S 380 140, 420 190" />
      <path d="M-10 216 C 100 166, 180 244, 260 194 S 380 162, 420 210" />
    </g>
  </svg>
</template>
<style scoped>
.art{position:absolute;inset:0;width:100%;height:100%}
.drift{transform-box:fill-box;transform-origin:center}
.d1{animation:d1 14s ease-in-out infinite alternate}
.d2{animation:d2 17s ease-in-out infinite alternate}
.d3{animation:d3 11s ease-in-out infinite alternate}
.contour{animation:breathe 9s ease-in-out infinite alternate}
@keyframes d1{to{transform:translate(28px,14px) scale(1.08)}}
@keyframes d2{to{transform:translate(-34px,-10px) scale(.94)}}
@keyframes d3{to{transform:translate(-18px,26px) scale(1.12)}}
@keyframes breathe{to{transform:translateY(-12px);opacity:.6}}
@media (prefers-reduced-motion: reduce){.drift,.contour{animation:none}}
</style>
