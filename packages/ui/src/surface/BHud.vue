<script setup lang="ts">
import './glass.css';

/** Surface: BMediaTile 안에 뜨는 진행 표시. progress 0~1. */
defineProps<{ title: string; detail?: string; progress: number }>();
</script>
<template>
  <div class="hud glass" role="status">
    <span class="ring" :style="{ '--p': progress }" aria-hidden="true" />
    <span class="text"><b>{{ title }}</b><small v-if="detail">{{ detail }}</small></span>
  </div>
</template>
<style scoped>
.hud{position:absolute;left:10px;right:10px;bottom:10px;border-radius:16px;padding:10px;display:flex;gap:10px;align-items:center;font-size:var(--fs-caption)}
.text{min-width:0}
.hud small{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.hud b{display:block;font-size:13px}.hud small{color:var(--ink-muted)}
.ring{transition:--p var(--dur-slow) linear;width:30px;height:30px;flex:none;border-radius:50%;background:conic-gradient(var(--tint) calc(var(--p) * 360deg),var(--glass-edge) 0);-webkit-mask:radial-gradient(circle,transparent 10px,#000 11px);mask:radial-gradient(circle,transparent 10px,#000 11px)}
</style>
<style>
/* 진행률을 보간 가능하게 등록해 폴링 사이를 부드럽게 잇는다(IX-12). */
@property --p{syntax:'<number>';inherits:false;initial-value:0}
</style>
