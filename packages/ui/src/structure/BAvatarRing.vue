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
.avatar{flex:none;display:inline-grid;aspect-ratio:1;border-radius:50%;box-sizing:border-box;padding:2px;background:transparent}
.sm{width:36px;height:36px}
.lg{width:66px;height:66px;padding:3px}
.ring-new,.ring-live{background:conic-gradient(from 200deg,var(--p-amber-400),var(--p-wine-500),var(--tint),var(--p-amber-400))}
.ring-seen{background:color-mix(in srgb,var(--ink) 14%,transparent)}
.ring-live{animation:spin calc(var(--dur-loop) * 2) linear infinite}
.ring-live .face{animation:spin calc(var(--dur-loop) * 2) linear infinite reverse}
.face{width:100%;height:100%;border-radius:50%;box-sizing:border-box;border:2px solid var(--canvas);display:grid;place-items:center;font-weight:700;color:var(--on-tint);font-size:var(--fs-caption);user-select:none}
.lg .face{border-width:3px;font-size:var(--fs-headline)}
.xl{width:88px;height:88px;padding:3px}
.xl .face{border-width:3px;font-size:var(--fs-title)}
.pic{object-fit:cover;display:block;background:var(--media-bg)}
.t0{background:linear-gradient(135deg,var(--p-wine-600),var(--p-amber-400))}
.t1{background:linear-gradient(135deg,var(--p-teal-400),var(--p-wine-700))}
.t2{background:linear-gradient(135deg,var(--p-green-500),var(--p-teal-700))}
.t3{background:linear-gradient(135deg,var(--p-amber-700),var(--p-sand-900))}
@keyframes spin{to{transform:rotate(1turn)}}
@media (prefers-reduced-motion:reduce){.ring-live,.ring-live .face{animation:none}}
</style>
