<script setup lang="ts">
/**
 * 대기 그림: 글·수치 없는 추상화. 제품의 뜻을 세 겹으로 담음.
 * - 등고선: 바깥은 흔들리는 잠재(노이즈), 안으로 갈수록 매끈해짐 = 디노이즈로 그림이 맺힘.
 * - 궤도: 고리 하나에 와인 호 10% = ComfyUI 원형 90 · bitten 조작면 10(`ADR-0001`). 고리에 매달린 점 = 휴대폰이 이 PC를 도는 것.
 * - 씨앗: 가운데 점과 퍼지는 고리 = 내 PC에서 뛰는 엔진(Local-First).
 * 색은 토큰(`--ink`·`--tint`)만. 움직임은 transform·opacity만(합성기), 첫 등장만 선 그리기.
 */
defineProps<{ uid: string }>();

const CX = 236;
const CY = 156;
const RINGS = 9;
/** 고정된 의사 난수 대신 주파수 둘의 합: 매번 같은 모양, 바깥 고리일수록 진폭↑. */
const ring = (i: number) => {
  const r = 16 + i * 19;
  const amp = i * i * 0.42;
  const pts: string[] = [];
  for (let k = 0; k <= 96; k++) {
    const t = (k / 96) * Math.PI * 2;
    const rr = r + amp * (0.6 * Math.sin(3 * t + i * 0.7) + 0.4 * Math.sin(5 * t - i * 1.3));
    pts.push(`${(CX + rr * Math.cos(t) * 1.3).toFixed(1)} ${(CY + rr * Math.sin(t)).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
};
const rings = Array.from({ length: RINGS }, (_, i) => ({
  d: ring(i),
  // 안쪽 = 맺힌 쪽이라 진하게, 바깥 = 잠재라 옅게.
  o: (0.4 - i * 0.036).toFixed(2),
  delay: `${120 + i * 70}ms`,
}));
const ORBIT = 92;
</script>
<template>
  <svg class="art" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient :id="`${uid}-glow`" cx=".5" cy=".5" r=".5">
        <stop offset="0" style="stop-color:var(--tint);stop-opacity:.42" />
        <stop offset=".55" style="stop-color:var(--tint);stop-opacity:.12" />
        <stop offset="1" style="stop-color:var(--tint);stop-opacity:0" />
      </radialGradient>
      <radialGradient :id="`${uid}-haze`" cx=".5" cy=".5" r=".5">
        <stop offset="0" style="stop-color:var(--ink);stop-opacity:.10" />
        <stop offset="1" style="stop-color:var(--ink);stop-opacity:0" />
      </radialGradient>
      <!-- 잠재 격자: 점 행렬이 씨앗 둘레에서만 보임. 정지 층이라 비용 없음. -->
      <pattern :id="`${uid}-dots`" width="10" height="10" patternUnits="userSpaceOnUse">
        <circle cx="5" cy="5" r=".7" style="fill:var(--ink)" />
      </pattern>
      <radialGradient :id="`${uid}-fade`" :cx="CX / 400" :cy="CY / 300" r=".62">
        <stop offset=".15" stop-color="#fff" stop-opacity="0" />
        <stop offset=".5" stop-color="#fff" stop-opacity=".9" />
        <stop offset="1" stop-color="#fff" stop-opacity="0" />
      </radialGradient>
      <mask :id="`${uid}-m`"><rect width="400" height="300" :fill="`url(#${uid}-fade)`" /></mask>
    </defs>

    <g class="drift d1"><ellipse cx="150" cy="110" rx="240" ry="190" :fill="`url(#${uid}-glow)`" /></g>
    <g class="drift d2"><ellipse cx="320" cy="230" rx="200" ry="150" :fill="`url(#${uid}-haze)`" /></g>
    <rect class="dots" width="400" height="300" :fill="`url(#${uid}-dots)`" :mask="`url(#${uid}-m)`" />

    <g class="field">
      <path
        v-for="(r, i) in rings"
        :key="i"
        class="ring"
        :d="r.d"
        pathLength="1"
        :style="{ strokeOpacity: r.o, animationDelay: r.delay }"
      />
    </g>

    <!-- 궤도 리그: 부모(고리)가 돌면 자식(점·호)이 따라감. -->
    <g class="orbit">
      <ellipse class="track" :cx="CX" :cy="CY" :rx="ORBIT * 1.3" :ry="ORBIT" pathLength="100" />
      <ellipse class="arc" :cx="CX" :cy="CY" :rx="ORBIT * 1.3" :ry="ORBIT" pathLength="100" />
      <circle class="sat" :cx="CX + ORBIT * 1.3" :cy="CY" r="3.2" />
    </g>

    <g class="seed">
      <circle class="pulse p1" :cx="CX" :cy="CY" r="6" />
      <circle class="pulse p2" :cx="CX" :cy="CY" r="6" />
      <circle class="core" :cx="CX" :cy="CY" r="3.6" />
    </g>
  </svg>
</template>
<style scoped>
.art{position:absolute;inset:0;width:100%;height:100%}
.field,.orbit,.pulse{transform-box:view-box;transform-origin:236px 156px}
.drift{transform-box:fill-box;transform-origin:center}
.d1{animation:d1 16s ease-in-out infinite alternate}
.d2{animation:d2 21s ease-in-out infinite alternate}
.dots{opacity:.16}

.ring{fill:none;stroke:var(--ink);stroke-width:.6;vector-effect:non-scaling-stroke;
  stroke-dasharray:1;stroke-dashoffset:1;animation:draw 1.6s cubic-bezier(.22,1,.36,1) forwards}
.ring:first-child{stroke:var(--tint);stroke-width:1.2}
.field{animation:breathe 10s ease-in-out infinite alternate}

.track{fill:none;stroke:var(--ink);stroke-opacity:.14;stroke-width:.8;vector-effect:non-scaling-stroke}
.arc{fill:none;stroke:var(--tint);stroke-width:2;stroke-linecap:round;stroke-dasharray:10 90;vector-effect:non-scaling-stroke}
.sat{fill:var(--tint)}
.orbit{opacity:0;animation:spin 48s linear infinite,rise .9s ease-out .9s forwards}

.core{fill:var(--tint)}
.pulse{fill:none;stroke:var(--tint);stroke-width:1;vector-effect:non-scaling-stroke;opacity:0;animation:pulse 4.2s cubic-bezier(.2,.7,.3,1) infinite}
.p2{animation-delay:2.1s}

@keyframes draw{to{stroke-dashoffset:0}}
@keyframes breathe{from{transform:scale(1) rotate(0)}to{transform:scale(1.035) rotate(-2deg)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes rise{to{opacity:1}}
@keyframes pulse{0%{transform:scale(1);opacity:.55}100%{transform:scale(6);opacity:0}}
@keyframes d1{to{transform:translate(26px,14px) scale(1.08)}}
@keyframes d2{to{transform:translate(-30px,-12px) scale(.94)}}
@media (prefers-reduced-motion: reduce){
  .drift,.field,.orbit,.pulse{animation:none}
  .ring{animation:none;stroke-dashoffset:0}
  .orbit{opacity:1}
}
</style>
