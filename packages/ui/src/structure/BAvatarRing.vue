<script setup lang="ts">
import { computed } from 'vue';

/**
 * Structure: 사람 한 명의 둥근 얼굴(첫 글자) + 상태 링. 피드 서클 줄·게시물 머리가 같이 쓴다.
 * ring: new = 새 글(그라데이션) · seen = 다 봄(옅은 테) · live = 지금 생성 중(링이 돈다) · none = 링 없음.
 * src(그 사람이 고른 아바타 그림)가 있으면 그림, 없으면 첫 글자. 색은 이름에서 정해져 같은 사람은 어디서나 같은 색이다.
 */
const props = withDefaults(
  defineProps<{
    name: string;
    src?: string | undefined;
    ring?: 'new' | 'seen' | 'live' | 'none';
    size?: 'sm' | 'lg' | 'xl';
  }>(),
  { ring: 'new', size: 'sm' },
);
const TONES = 4;
/** FNV-1a: 짧은 한글 이름도 색이 고르게 갈린다. */
const tone = computed(() => {
  let n = 2166136261;
  for (const c of props.name) n = Math.imul(n ^ (c.codePointAt(0) ?? 0), 16777619) >>> 0;
  return (n >>> 13) % TONES;
});
</script>
<template>
  <span class="avatar" :class="[size, `ring-${ring}`]" aria-hidden="true">
    <img v-if="src" class="face pic" :src="src" alt="" draggable="false" decoding="async" />
    <span v-else class="face" :class="`t${tone}`">{{ name.slice(0, 1) }}</span>
  </span>
</template>
<style scoped>
.avatar{position:relative;flex:none;display:inline-grid;aspect-ratio:1;border-radius:50%;box-sizing:border-box;padding:2px}
/* 링 두 겹(새 글 그라데이션·다 봄 머리카락 선, 굵기로도 갈림)을 늘 깔고 투명도만 바꾼다: 자리는 padding이 늘 잡고, 바뀔 때 크로스페이드(UI-006). */
.avatar::before,.avatar::after{content:'';position:absolute;inset:0;border-radius:50%;opacity:0;transition:opacity var(--dur-fade) var(--ease-out)}
.avatar::before{background:conic-gradient(from 200deg,var(--p-amber-400),var(--p-wine-500),var(--tint),var(--p-amber-400))}
.avatar::after{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 22%,transparent)}
.ring-new::before,.ring-live::before,.ring-seen::after{opacity:1}
.sm{width:36px;height:36px}
.lg{width:66px;height:66px;padding:3px}
.ring-live{animation:spin calc(var(--dur-loop) * 2) linear infinite}
.ring-live .face{animation:spin calc(var(--dur-loop) * 2) linear infinite reverse}
.face{position:relative;z-index:1;width:100%;height:100%;border-radius:50%;box-sizing:border-box;border:2px solid var(--canvas);display:grid;place-items:center;font-weight:700;color:var(--on-tint);font-size:var(--fs-caption);user-select:none}
.lg .face{border-width:3px;font-size:var(--fs-headline)}
.xl{width:88px;height:88px;padding:3px}
.xl .face{border-width:3px;font-size:var(--fs-title)}
.pic{object-fit:cover;display:block;background:var(--media-bg)}
.t0{background:linear-gradient(135deg,var(--p-wine-600),var(--p-amber-400))}
.t1{background:linear-gradient(135deg,var(--p-teal-400),var(--p-wine-700))}
.t2{background:linear-gradient(135deg,var(--p-green-500),var(--p-teal-700))}
.t3{background:linear-gradient(135deg,var(--p-amber-700),var(--p-sand-900))}
@keyframes spin{to{transform:rotate(1turn)}}
@media (prefers-reduced-motion:reduce){.ring-live,.ring-live .face{animation:none}.avatar::before,.avatar::after{transition:none}}
</style>
