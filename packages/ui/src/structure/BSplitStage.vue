<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import BIdleArt from './BIdleArt.vue';

/**
 * Structure:
 * 대기 ↔ 실행 무대(JOB-002). 대기면 두 칸(결과 · 상태)이 틈 없이 붙고 그림 한 장이 둘 위를 덮어 사각형 하나로 보임.
 * 실행하면 틈이 벌어지고 맞닿은 모서리가 둥글어지며(세포가 나뉘듯) 그림은 두 조각째 따라가다 사라지고 내용이 드러남.
 * axis x = 나란히(각 span 2, 높이 맞춤), y = 위아래(각 span 4, 가로 그림). 스냅샷 없이 실제 칸이 움직여 끊김이 없음.
 */
withDefaults(defineProps<{ split: boolean; axis?: 'x' | 'y' }>(), { axis: 'x' });
/** 덮개는 두 칸 자리를 그대로 따라야 이어짐: 무대·칸 크기를 변수로 넘김(subgrid라 컨테이너 단위를 못 씀). */
const stage = ref<HTMLElement>();
let ro: ResizeObserver | undefined;
const measure = () => {
  const el = stage.value;
  const [a, b] = el ? [...el.children] : [];
  if (!(el && a instanceof HTMLElement && b instanceof HTMLElement)) return;
  el.style.setProperty('--stage-w', `${el.clientWidth}px`);
  el.style.setProperty('--a-h', `${a.offsetHeight}px`);
  el.style.setProperty('--b-top', `${b.offsetTop}px`);
  el.style.setProperty('--b-h', `${b.offsetHeight}px`);
};
onMounted(() => {
  const el = stage.value;
  if (!el || typeof ResizeObserver === 'undefined') return;
  ro = new ResizeObserver(measure);
  ro.observe(el);
  for (const c of [...el.children].slice(0, 2)) ro.observe(c);
});
onBeforeUnmount(() => ro?.disconnect());
</script>
<template>
  <div ref="stage" class="stage" :class="[axis, { merged: !split }]">
    <slot />
    <div class="veil a" aria-hidden="true"><div class="frame"><BIdleArt uid="veil-a" /></div></div>
    <div class="veil b" aria-hidden="true"><div class="frame"><BIdleArt uid="veil-b" /></div></div>
  </div>
</template>
<style scoped>
/* Apple식 스프링(bounce ≈ .1): 끝에서 한 번 살짝 넘쳤다 자리 잡음. */
.stage{
  --spring:linear(0,.009,.035 2.1%,.141,.281 6.7%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1);
  --dur:680ms;--stage-w:100%;--a-h:50%;--b-top:50%;--b-h:50%;--half:calc(var(--gap-tile) / -2);
  grid-column:1 / -1;display:grid;grid-template-columns:subgrid;position:relative;isolation:isolate
}
.stage>:deep(:nth-child(-n+2)){transition:margin var(--dur) var(--spring),transform var(--dur) var(--spring),border-radius var(--dur) var(--spring)}
.stage>:deep(:nth-child(-n+2)>*){transition:opacity 320ms var(--ease-out) 300ms}
.merged>:deep(:nth-child(-n+2)>*){opacity:0;transition-delay:0s;transition-duration:160ms}
.veil{position:absolute;z-index:1;overflow:hidden;border-radius:var(--r-tile);background:color-mix(in srgb,var(--tile) 92%,var(--tint) 3%);pointer-events:none;
  opacity:0;transition:width var(--dur) var(--spring),transform var(--dur) var(--spring),border-radius var(--dur) var(--spring),opacity 360ms var(--ease-out) 240ms}
.merged .veil{opacity:1;transition-delay:0s,0s,0s,0s;transition-duration:var(--dur),var(--dur),var(--dur),200ms}
.frame{position:absolute}

/* x: 나란히. 두 칸은 같은 높이(결과 칸이 상태 칸보다 짧으면 늘림), 붙으면 틈을 반씩 메움(폭이 늘어 바깥 끝은 그대로). */
.x>:deep(:nth-child(1)){min-height:100%;box-sizing:border-box}
.x.merged>:deep(:nth-child(1)){margin-inline-end:var(--half);border-start-end-radius:0;border-end-end-radius:0}
.x.merged>:deep(:nth-child(2)){margin-inline-start:var(--half);border-start-start-radius:0;border-end-start-radius:0}
.x .veil{top:0;bottom:0;width:calc(50% + var(--half))}
.x .veil.a{left:0}.x .veil.b{right:0}
.x.merged .veil{width:calc(50% + .5px)}
.x.merged .veil.a{border-start-end-radius:0;border-end-end-radius:0}
.x.merged .veil.b{border-start-start-radius:0;border-end-start-radius:0}
.x .frame{top:0;bottom:0;width:var(--stage-w)}
.x .a .frame{left:0}.x .b .frame{right:0}

/* y: 위아래. 높이가 달라 배치를 흔들지 않게 옮김(transform)으로 틈을 닫음. */
.y.merged>:deep(:nth-child(1)){transform:translateY(calc(var(--half) * -1));border-end-start-radius:0;border-end-end-radius:0}
.y.merged>:deep(:nth-child(2)){transform:translateY(var(--half));border-start-start-radius:0;border-start-end-radius:0}
.y .veil{left:0;right:0}
.y .veil.a{top:0;height:var(--a-h)}
.y .veil.b{top:var(--b-top);height:var(--b-h)}
.y.merged .veil.a{transform:translateY(calc(var(--half) * -1 + .5px));border-end-start-radius:0;border-end-end-radius:0}
.y.merged .veil.b{transform:translateY(var(--half));border-start-start-radius:0;border-start-end-radius:0}
.y .frame{left:0;right:0;height:calc(var(--a-h) + var(--b-h))}
.y .a .frame{top:0}.y .b .frame{bottom:0}

@media (prefers-reduced-motion: reduce){.stage>:deep(:nth-child(-n+2)){transition:none}.veil{transition-property:opacity}}
</style>
