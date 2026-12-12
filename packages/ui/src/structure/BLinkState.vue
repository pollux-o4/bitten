<script setup lang="ts">
import { computed } from 'vue';
import BIcon from '../icons/BIcon.vue';
import BGrub from './BGrub.vue';
import { type LinkPhase, linkMood } from './grub/mood';

/**
 * Structure: 연결 상태 아바타(ASSIST-001, 장식). Grub을 고리가 감싸고, 고리·배지·표정이 상태를 함께 알린다.
 * idle = 옅은 고리 · checking = 도는 호 + 갸웃 · ok = 강조 고리 + 체크 · live = 숨 쉬는 빛 · error = 경고 고리 + 느낌표.
 * 상태 문구는 옆 글(BActionRow note)이 맡는다(DESIGN.md §5: 색 + 다른 단서).
 */
export type { LinkPhase };

const props = defineProps<{ phase: LinkPhase }>();

const mood = computed(() => linkMood(props.phase));
const badge = computed(() =>
  props.phase === 'error' ? 'alert' : props.phase === 'ok' || props.phase === 'live' ? 'check' : undefined,
);
</script>
<template>
  <span class="avatar" :class="phase" aria-hidden="true">
    <svg class="ring" viewBox="0 0 48 48">
      <circle class="base" cx="24" cy="24" r="22" />
      <circle class="arc" cx="24" cy="24" r="22" pathLength="1" />
    </svg>
    <span class="face"><BGrub :mood="mood" :size="60" /></span>
    <span v-if="badge" :key="badge" class="badge"><BIcon :name="badge" :size="11" /></span>
  </span>
</template>
<style scoped>
.avatar{--c:var(--ink-muted);position:relative;flex:none;display:grid;place-items:center;width:60px;height:60px}
.ok,.live{--c:var(--tint)}
.error{--c:var(--danger)}
.ring{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.ring circle{fill:none;stroke-width:2.5}
.base{stroke:color-mix(in srgb,var(--ink-muted) 45%,transparent)}
/* 호: 확인 중엔 4분의 1 길이로 돌고, 확인되면 한 바퀴로 닫힌다(길이 전환 = 같은 선이 이어짐). */
.arc{stroke:var(--c);stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1;transform-origin:center;transform:rotate(-90deg);
  transition:stroke-dashoffset var(--dur-slow) var(--ease-out),stroke var(--dur-base) ease}
.checking .arc{stroke-dashoffset:.75;animation:r-spin .9s linear infinite}
.ok .arc,.live .arc,.error .arc{stroke-dashoffset:0}
.face{display:grid;place-items:center;width:56px;height:56px;overflow:hidden;border-radius:50%}
.live .ring{animation:r-glow var(--dur-loop) ease-in-out infinite}
.badge{position:absolute;right:-4px;bottom:-4px;display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:var(--c);color:var(--on-tint);box-shadow:0 0 0 3px var(--tile);animation:r-pop var(--dur-base) var(--ease-out)}
@keyframes r-spin{to{transform:rotate(270deg)}}
@keyframes r-pop{from{transform:scale(.6);opacity:0}}
@keyframes r-glow{50%{opacity:.55}}
@media (prefers-reduced-motion:reduce){.avatar *{animation:none !important}}
</style>
