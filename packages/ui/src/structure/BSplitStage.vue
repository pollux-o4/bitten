<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import BIdleArt from './BIdleArt.vue';

/**
 * Structure:
 * 대기 ↔ 실행 무대(JOB-002). 대기면 두 칸(결과 · 상태)이 틈 없이 붙고 그림 한 장이 둘 위를 덮어 사각형 하나로 보임.
 * 실행하면 틈이 벌어지고 맞닿은 모서리가 둥글어지며(세포가 나뉘듯) 그림은 두 조각째 따라가다 사라지고 내용이 드러남.
 * 스냅샷 없이 실제 칸이 움직여 끊김이 없음. 자식은 두 칸(각 span 2)을 순서대로.
 */
defineProps<{ split: boolean }>();
/**
 * Structure: 그림은 무대 폭 그대로 그려야 두 조각이 이어짐: 무대 폭을 변수로 넘김(subgrid라 컨테이너 단위를 못 씀). */
const stage = ref<HTMLElement>();
let ro: ResizeObserver | undefined;
onMounted(() => {
  if (!stage.value || typeof ResizeObserver === 'undefined') return;
  ro = new ResizeObserver(([e]) => stage.value?.style.setProperty('--stage-w', `${e?.contentRect.width ?? 0}px`));
  ro.observe(stage.value);
});
onBeforeUnmount(() => ro?.disconnect());
</script>
<template>
  <div ref="stage" class="stage" :class="{ merged: !split }">
    <slot />
    <div class="veil a" aria-hidden="true"><div class="frame"><BIdleArt uid="veil-a" /></div></div>
    <div class="veil b" aria-hidden="true"><div class="frame"><BIdleArt uid="veil-b" /></div></div>
  </div>
</template>
<style scoped>
/* Apple식 스프링(bounce ≈ .1): 끝에서 한 번 살짝 넘쳤다 자리 잡음. */
.stage{
  --spring:linear(0,.009,.035 2.1%,.141,.281 6.7%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1);
  --dur:680ms;--stage-w:100%;--half:calc(var(--gap-tile) / -2);
  grid-column:1 / -1;display:grid;grid-template-columns:subgrid;position:relative;isolation:isolate
}
/* 그림 덮개는 격자 밖(절대 위치): 칸 자동 배치를 건드리지 않음. */
.veil.a{left:0}.veil.b{right:0}
.stage>:deep(:nth-child(-n+2)){transition:margin var(--dur) var(--spring),border-radius var(--dur) var(--spring)}
.stage>:deep(:nth-child(-n+2)>*){transition:opacity 320ms var(--ease-out) 300ms}
/* 붙은 상태: 틈을 반씩 메우고 맞닿은 모서리는 각지게. */
.merged>:deep(:nth-child(1)){margin-inline-end:var(--half);border-start-end-radius:0;border-end-end-radius:0}
.merged>:deep(:nth-child(2)){margin-inline-start:var(--half);border-start-start-radius:0;border-end-start-radius:0}
.merged>:deep(:nth-child(-n+2)>*){opacity:0;transition-delay:0s;transition-duration:160ms}
.merged .veil{width:calc(50% + .5px)}
.merged .veil.a{border-start-end-radius:0;border-end-end-radius:0}
.merged .veil.b{border-start-start-radius:0;border-end-start-radius:0}
.veil{position:absolute;top:0;bottom:0;width:calc(50% + var(--half));z-index:1;overflow:hidden;border-radius:var(--r-tile);background:color-mix(in srgb,var(--tile) 92%,var(--tint) 3%);pointer-events:none;
  opacity:0;transition:width var(--dur) var(--spring),border-radius var(--dur) var(--spring),opacity 360ms var(--ease-out) 240ms}
.merged .veil{opacity:1;transition-delay:0s,0s,0s;transition-duration:var(--dur),var(--dur),200ms}
/* 그림은 무대 전체 폭으로 그려 두 조각에 이어지게: 왼쪽 조각은 왼쪽에, 오른쪽 조각은 오른쪽에 붙임. */
.frame{position:absolute;top:0;bottom:0;width:var(--stage-w)}
.a .frame{left:0}.b .frame{right:0}
@media (prefers-reduced-motion: reduce){.stage>:deep(:nth-child(-n+2)){transition:none}.veil{transition-property:opacity}}
</style>
