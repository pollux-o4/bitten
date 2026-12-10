<script setup lang="ts">
/**
 * Structure: 사진 흐름 격자. 열 수(cols)를 받아 칸 폭(--cell)을 정하고, 안의 BPhotoGroup(날짜 묶음)들이
 * 칸이 적으면 같은 줄에 이어 놓이게 한다. 칸이 모두 같은 열 격자에 맞으므로 묶음이 나란해도 열이 어긋나지 않는다.
 * 열 수 계산은 화면(앱)이 맡는다 — 이 부품은 받은 수대로 그리기만 한다.
 */
import { provide, toRef } from 'vue';
import { PHOTO_COLS } from './photo-flow';

const props = defineProps<{ cols: number }>();
provide(PHOTO_COLS, toRef(props, 'cols'));
</script>
<template>
  <div class="pflow"><slot /></div>
</template>
<style scoped>
.pflow{--r-tile:var(--r-photo);--tile-shadow:none;container-type:inline-size;display:flex;flex-wrap:wrap;column-gap:var(--gap-photo);row-gap:20px;align-items:flex-start;touch-action:pan-y}
</style>
