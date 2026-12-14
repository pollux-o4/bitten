<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { markShape as m } from '../tokens/tokens';
import { idleFrames, idleInitial, idlePhase, syncToDocumentClock } from './idle/shared';

/**
 * 대기 그림: 한 입 베인 브랜드 마크(UI-010)가 유리 구슬이 되어 화면 가운데 떠 있다. 글·수치 없음.
 * 움직임: 속에서 녹은 빛 하나가 모양을 바꾸며 색이 오가고(UI-006, `idle/`), 구슬이 숨 쉬듯 뜨고, 베어 나간 조각이 곁에서 떠돈다.
 * 이 파일은 그리기만 한다: 윤곽 계산·프레임·위상은 페이지 공유 장면이 정한다.
 */
/** 그림 크기(px, 4:3). 배경은 놓인 층 전체를 채우고 중심은 그림 가운데. */
const props = defineProps<{ uid: string; w: number; h: number }>();
const fill = computed(() => ({
  background: `radial-gradient(${props.w * 0.7}px ${props.h * 0.7}px at 50% ${props.h / 2}px,var(--idle-in),var(--idle-out))`,
}));

const S = 2.7;
const OX = 200 - (m.view / 2) * S;
const OY = 156 - (m.view / 2) * S;
const body = { cx: OX + m.body.cx * S, cy: OY + m.body.cy * S, r: m.body.r * S };
const bite = { cx: OX + m.bite.cx * S, cy: OY + m.bite.cy * S, r: m.bite.r * S };
const crumb = { x: OX + m.crumb.x * S, y: OY + m.crumb.y * S, size: m.crumb.size * S, rx: m.crumb.rx * S };
const crumbC = { x: crumb.x + crumb.size / 2, y: crumb.y + crumb.size / 2 };
const spec = { x: body.cx - body.r * 0.42, y: body.cy - body.r * 0.5 };
const at = (x: number, y: number) => ({ transformOrigin: `${x}px ${y}px` });
/** 윤곽은 구슬 반지름 1 단위라 구슬 자리로 옮겨 키운다. */
const unit = `translate(${body.cx} ${body.cy}) scale(${body.r})`;

/** 같은 흐름 윤곽의 두 색 층: 장밋빛(toneB)이 호박빛 위에서 나타났다 사라진다. */
const tones = ['blobA', 'toneB'] as const;
const art = ref<SVGSVGElement | null>(null);
const flow = ref<SVGPathElement[]>([]);
const core = ref<SVGPathElement | null>(null);
let off = () => {};
onMounted(() => {
  syncToDocumentClock(art.value);
  off = idleFrames.subscribe(([outer = '', inner = '']) => {
    for (const el of flow.value) el.setAttribute('d', outer);
    core.value?.setAttribute('d', inner);
  });
});
onBeforeUnmount(() => off());
</script>
<template>
  <div class="idle" :style="fill">
  <svg ref="art" class="art" :width="w" :height="h" :style="{ '--phase': idlePhase }" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient :id="`${uid}-glow`">
        <stop offset="0.45" class="glow-in" />
        <stop offset="1" class="glow-out" />
      </radialGradient>
      <radialGradient :id="`${uid}-blobA`" r="0.6">
        <stop offset="0" class="ba0" />
        <stop offset="0.6" class="ba1" />
        <stop offset="1" class="ba2" />
      </radialGradient>
      <radialGradient :id="`${uid}-hot`" r="0.6">
        <stop offset="0" class="ht0" />
        <stop offset="1" class="ht1" />
      </radialGradient>
      <radialGradient :id="`${uid}-toneB`" r="0.6">
        <stop offset="0" class="bb0" />
        <stop offset="0.6" class="bb1" />
        <stop offset="1" class="bb2" />
      </radialGradient>
      <linearGradient :id="`${uid}-glass`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" class="g0" />
        <stop offset="1" class="g1" />
      </linearGradient>
      <linearGradient :id="`${uid}-rim`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" class="rim0" />
        <stop offset="0.5" class="rim1" />
        <stop offset="1" class="rim2" />
      </linearGradient>
      <radialGradient :id="`${uid}-shade`" cx="0.38" cy="0.3" r="0.8">
        <stop offset="0" class="sh0" />
        <stop offset="0.55" class="sh1" />
        <stop offset="1" class="sh2" />
      </radialGradient>
      <mask :id="`${uid}-bite`" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="300">
        <rect width="400" height="300" fill="#fff" />
        <circle :cx="bite.cx" :cy="bite.cy" :r="bite.r" fill="#000" />
      </mask>
      <clipPath :id="`${uid}-body`"><circle :cx="body.cx" :cy="body.cy" :r="body.r" /></clipPath>
    </defs>


    <g class="float" :style="at(body.cx, body.cy)">
      <!-- 바닥 번짐: 구슬 아래로 퍼지는 빛. 숨에 맞춰 옅어졌다 짙어진다. -->
      <ellipse class="glow" :cx="body.cx" :cy="body.cy + body.r * 0.55" :rx="body.r * 1.6" :ry="body.r * 1.1" :fill="`url(#${uid}-glow)`" />

      <g :mask="`url(#${uid}-bite)`">
        <circle :cx="body.cx" :cy="body.cy" :r="body.r" :fill="`url(#${uid}-glass)`" />
        <g :clip-path="`url(#${uid}-body)`">
          <!-- 하나의 덩어리: 호박빛 위에 장밋빛 층을 교차시켜 색이 옮겨 가고, 속에서 뜨거운 심이 따로 일렁인다. -->
          <g :transform="unit">
            <path v-for="t in tones" :key="t" ref="flow" :class="t" :d="idleInitial[0]" :fill="`url(#${uid}-${t})`" />
            <path ref="core" :d="idleInitial[1]" :fill="`url(#${uid}-hot)`" />
          </g>
          <circle :cx="body.cx" :cy="body.cy" :r="body.r" :fill="`url(#${uid}-shade)`" />
        </g>
        <circle class="rim" :cx="body.cx" :cy="body.cy" :r="body.r - 0.75" :stroke="`url(#${uid}-rim)`" />
      </g>
      <!-- 베어 문 자리의 단면: 안쪽 곡선에도 유리 테두리. -->
      <g :clip-path="`url(#${uid}-body)`">
        <circle class="rim bite-rim" :cx="bite.cx" :cy="bite.cy" :r="bite.r + 0.75" />
      </g>
      <ellipse class="spec" :cx="spec.x" :cy="spec.y" :rx="body.r * 0.2" :ry="body.r * 0.09"
        :transform="`rotate(-38 ${spec.x} ${spec.y})`" />

      <!-- 베어 나간 조각: 같은 유리로, 곁에서 떠돈다. -->
      <g class="crumb" :style="at(crumbC.x, crumbC.y)">
        <rect :x="crumb.x" :y="crumb.y" :width="crumb.size" :height="crumb.size" :rx="crumb.rx" :fill="`url(#${uid}-glass)`" />
        <rect class="crumb-core" :x="crumb.x + 3" :y="crumb.y + 4" :width="crumb.size - 6" :height="crumb.size - 7" :rx="crumb.rx" />
        <rect class="rim" :x="crumb.x + 0.5" :y="crumb.y + 0.5" :width="crumb.size - 1" :height="crumb.size - 1" :rx="crumb.rx" :stroke="`url(#${uid}-rim)`" />
      </g>
    </g>
  </svg>
  <!-- 결: 그라데이션 디더링 체크무늬를 덮는 정지 노이즈. 따로 합성되는 층이라 그림이 바뀌어도 다시 그리지 않는다. -->
  <div class="grain" />
  </div>
</template>

<style scoped>
.idle{position:absolute;inset:0;overflow:hidden}
.art{position:absolute;left:0;top:0}
.grain{position:absolute;inset:0;opacity:.07;will-change:transform;pointer-events:none;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
.art *{transform-box:view-box}
.glow-in{stop-color:var(--p-amber-400);stop-opacity:.32}
.glow-out{stop-color:var(--p-wine-500);stop-opacity:0}
.ba0{stop-color:var(--p-amber-400);stop-opacity:.95}
.ba1{stop-color:var(--p-red-400);stop-opacity:.6}
.ba2{stop-color:var(--p-wine-500);stop-opacity:.15}
.ht0{stop-color:var(--p-amber-400);stop-opacity:.9}
.ht1{stop-color:var(--p-amber-400);stop-opacity:0}
.bb0{stop-color:var(--p-wine-500);stop-opacity:.95}
.bb1{stop-color:var(--p-wine-500);stop-opacity:.6}
.bb2{stop-color:var(--p-wine-600);stop-opacity:.15}
.g0{stop-color:var(--p-amber-400);stop-opacity:.22}
.g1{stop-color:var(--p-wine-600);stop-opacity:.55}
.rim0{stop-color:var(--p-sand-50);stop-opacity:.95}
.rim1{stop-color:var(--p-sand-50);stop-opacity:.15}
.rim2{stop-color:var(--p-wine-600);stop-opacity:.9}
.sh0{stop-color:var(--p-sand-50);stop-opacity:.16}
.sh1{stop-color:var(--p-sand-50);stop-opacity:0}
.sh2{stop-color:var(--p-wine-700);stop-opacity:.5}
.rim{fill:none;stroke-width:1.5}
.bite-rim{stroke:var(--p-sand-50);opacity:.55}
.spec{fill:var(--p-sand-50);opacity:.7}
.crumb-core{fill:var(--p-amber-400);opacity:.7}
.toneB{animation:tone 12s ease-in-out infinite;animation-delay:var(--phase)}
.float{animation:float 6s ease-in-out infinite}
.glow{animation:glow 6s ease-in-out infinite}
.crumb{animation:crumb 7s ease-in-out infinite}
@keyframes tone{0%,100%{opacity:0}50%{opacity:1}}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
@keyframes glow{0%,100%{opacity:1}50%{opacity:.7}}
@keyframes crumb{0%,100%{transform:translate(0,0) rotate(0deg)}50%{transform:translate(9px,-10px) rotate(18deg)}}
</style>
