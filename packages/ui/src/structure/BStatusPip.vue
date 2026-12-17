<script setup lang="ts">
import BIcon from '../icons/BIcon.vue';

/**
 * Structure: 결론 표식 하나. tone이 모양을 정한다(ok 체크·warn 경고·busy 깜빡이는 점·idle 빈 고리).
 * 등장은 delay(ms, 차례 지연) 뒤에 부풀며 자리 잡고 체크가 그려진다. 결론(ok·warn)일 때만.
 */
export type StatusTone = 'ok' | 'warn' | 'busy' | 'idle';
withDefaults(defineProps<{ tone: StatusTone; delay?: number }>(), { delay: 0 });
</script>
<template>
  <span class="pip" :data-tone="tone" :style="{ '--d': `${delay}ms` }" aria-hidden="true">
    <svg v-if="tone === 'ok'" class="tick" viewBox="0 0 24 24" width="13" height="13"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" /></svg>
    <BIcon v-else-if="tone === 'warn'" name="alert" :size="13" />
  </span>
</template>
<style scoped>
.pip{--c:var(--ink-muted);flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;color:var(--c);background:color-mix(in srgb,var(--glow,var(--c)) 20%,transparent)}
.pip[data-tone=ok]{--c:var(--success)}
.pip[data-tone=warn]{--c:var(--warning);--glow:var(--p-amber-400)}
.pip[data-tone=idle]{background:none;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink) 22%,transparent)}
.pip[data-tone=busy]{width:8px;height:8px;margin:0 7px;background:var(--ink-muted);animation:pulse calc(var(--dur-stage) * 2) ease-in-out infinite}
.pip[data-tone=ok],.pip[data-tone=warn]{animation:pop var(--dur-slow) var(--ease-out) calc(var(--d) + var(--dur-fast)) both}
.tick path{fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;animation:draw var(--dur-slow) var(--ease-out) calc(var(--d) + var(--dur-base)) forwards}
@keyframes pop{0%{transform:scale(.6);opacity:0;box-shadow:0 0 0 0 color-mix(in srgb,var(--glow,var(--c)) 45%,transparent)}60%{transform:scale(1.06);opacity:1}100%{transform:none;box-shadow:0 0 0 8px transparent}}
@keyframes draw{to{stroke-dashoffset:0}}
@keyframes pulse{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){.pip,.pip[data-tone=ok],.pip[data-tone=warn]{animation:none}.tick path{animation:none;stroke-dashoffset:0}}
</style>
