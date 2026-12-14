<script setup lang="ts">
import './glass.css';

/** Surface: BMediaTile 안에 뜨는 진행 표시. progress 0~1. */
defineProps<{ title: string; detail?: string; progress: number }>();
</script>
<template>
  <!-- 위계(Live Activity): 무엇(제목, 폭 전체) → 어디쯤(작은 링 + 상태). 좁은 칸에서도 제목이 링에 폭을 뺏기지 않는다. -->
  <div class="hud glass" role="status">
    <b class="title">{{ title }}</b>
    <span class="row"><span class="ring" :style="{ '--p': progress }" aria-hidden="true" /><small v-if="detail">{{ detail }}</small></span>
  </div>
</template>
<style scoped>
.hud{position:absolute;left:10px;right:10px;bottom:10px;border-radius:16px;padding:10px 12px;display:grid;gap:4px;font-size:var(--fs-caption)}
.title{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;overflow-wrap:anywhere;font-size:13px;line-height:1.3}
.row{display:flex;gap:6px;align-items:center;min-width:0}
.row small{color:var(--ink-muted);overflow-wrap:anywhere;line-height:1.3;font-variant-numeric:tabular-nums}
.ring{transition:--p var(--dur-slow) linear;width:14px;height:14px;flex:none;border-radius:50%;background:conic-gradient(var(--tint) calc(var(--p) * 360deg),var(--glass-edge) 0);-webkit-mask:radial-gradient(circle,transparent 4px,#000 5px);mask:radial-gradient(circle,transparent 4px,#000 5px)}
</style>
<style>
/* 진행률을 보간 가능하게 등록해 폴링 사이를 부드럽게 잇는다(IX-12). */
@property --p{syntax:'<number>';inherits:false;initial-value:0}
</style>
