<script setup lang="ts">
import BIcon from '../icons/BIcon.vue';

/**
 * Structure: 그림 위 더블탭 하트. play가 바뀔 때마다 한 번 튀어 오르고 사라진다(0이면 그리지 않음).
 * 부모 상자는 position:relative. 누르기를 가로채지 않는다.
 */
defineProps<{ play: number }>();
</script>
<template>
  <span v-if="play" :key="play" class="burst" aria-hidden="true"><BIcon name="heart" filled :size="96" /></span>
</template>
<style scoped>
.burst{position:absolute;inset:0;display:grid;place-items:center;color:var(--on-tint);pointer-events:none;filter:drop-shadow(0 6px 16px var(--scrim));animation:pop var(--dur-stage) var(--spring) forwards}
@keyframes pop{0%{transform:scale(0);opacity:0}15%{transform:scale(1.15);opacity:1}30%{transform:scale(.95)}45%,75%{transform:scale(1);opacity:1}100%{transform:scale(1) translateY(-16px);opacity:0}}
@media (prefers-reduced-motion:reduce){.burst{animation-duration:1ms}}
</style>
