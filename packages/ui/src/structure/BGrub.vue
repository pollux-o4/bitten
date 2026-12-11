<script setup lang="ts">
/**
 * Structure: Grub — bitten을 한 입 뜯어먹은 애벌레, AI 도우미 캐릭터(장식용).
 * mood: idle = 숨 쉬고 깜빡임 · think = 고개 갸웃 · chew = 오물오물 + 부스러기(답을 받는 중).
 * 색은 캐릭터 고유(라이트·다크 공통), 움직임은 transform만 쓰고 동작 줄이기 설정이면 멈춘다.
 */
export type GrubMood = 'idle' | 'think' | 'chew';
withDefaults(defineProps<{ mood?: GrubMood; size?: number }>(), { mood: 'idle', size: 32 });
</script>
<template>
  <svg class="b-grub" :class="mood" :width="size" :height="size" viewBox="0 0 64 64" aria-hidden="true">
    <ellipse class="shadow" cx="30" cy="57" rx="22" ry="3" />
    <g class="body">
      <g class="seg s3"><ellipse cx="12" cy="45" rx="7" ry="6.5" /><ellipse class="shine" cx="10" cy="42" rx="2.4" ry="1.4" /></g>
      <g class="seg s2"><circle cx="21.5" cy="44" r="9" /><ellipse class="shine" cx="18.5" cy="39.5" rx="3" ry="1.7" /></g>
      <g class="seg s1"><circle cx="33" cy="42" r="11" /><ellipse class="shine" cx="29" cy="36" rx="3.6" ry="2" /></g>
      <path class="foot" d="M19 52.5v2.5M25 52.5v2.5M30 52.5v2.5M37 52.5v2.5" />
      <g class="head">
        <path class="sprout" d="M45 19c0-4 1-6.5 3.5-8.5M48.5 10.5c3-2 7-1.5 8.5.5-2.5 2.5-6 3-8.5-.5Z" />
        <circle class="skull" cx="46" cy="31" r="13.5" />
        <ellipse class="shine" cx="40" cy="23.5" rx="4" ry="2.2" transform="rotate(-25 40 23.5)" />
        <ellipse class="cheek" cx="37.5" cy="35.5" rx="2.8" ry="1.7" />
        <ellipse class="cheek" cx="55" cy="34.5" rx="2.8" ry="1.7" />
        <g class="eyes">
          <g class="eye"><circle cx="41.5" cy="30.5" r="2.9" /><circle class="glint" cx="40.6" cy="29.4" r="1" /></g>
          <g class="eye"><circle cx="51" cy="30" r="2.9" /><circle class="glint" cx="50.1" cy="28.9" r="1" /></g>
        </g>
        <path class="smile" d="M44 35.6q2.3 2.4 4.6 0" />
        <ellipse class="mouth" cx="46.3" cy="36.6" rx="2" ry="1.7" />
      </g>
    </g>
    <g class="crumbs">
      <rect x="58" y="38" width="2.6" height="2.6" rx=".6" />
      <rect x="55.5" y="43" width="2" height="2" rx=".5" />
      <rect x="60.5" y="44.5" width="1.8" height="1.8" rx=".5" />
    </g>
  </svg>
</template>
<style scoped>
.b-grub{display:block;flex:none;overflow:visible;
  --g-body:#fbe9dc;--g-line:#7a2338;--g-eye:#2a1218;--g-cheek:#f4a3b2;--g-leaf:#4caf6a;--g-crumb:#c98a4b}
.seg circle,.seg > ellipse:first-child,.skull{fill:var(--g-body);stroke:var(--g-line);stroke-width:2}
.shine{fill:#fff;opacity:.75}
.foot{stroke:var(--g-line);stroke-width:2;stroke-linecap:round}
.sprout{fill:var(--g-leaf);stroke:var(--g-line);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.cheek{fill:var(--g-cheek);opacity:.85}
.eye circle:first-child{fill:var(--g-eye)}
.glint{fill:#fff}
.smile{fill:none;stroke:var(--g-eye);stroke-width:1.6;stroke-linecap:round}
.mouth{fill:var(--g-eye);opacity:0}
.shadow{fill:var(--g-line);opacity:.12}
.crumbs{fill:var(--g-crumb);opacity:0}

/* 모든 움직임은 transform·opacity만(합성 전용). 기준점은 몸 바닥. */
.body,.head,.eye,.eyes,.mouth,.crumbs rect,.seg{transform-box:fill-box}
.body{transform-origin:50% 100%;animation:g-breathe 3.2s ease-in-out infinite}
.eye{transform-origin:50% 50%;animation:g-blink 4.4s infinite}
.head{transform-origin:30% 90%;transition:transform var(--dur-base,240ms) var(--ease-out,ease-out)}
.eyes{transition:transform var(--dur-fast,160ms) var(--ease-out,ease-out)}

.think .head{animation:g-tilt 1.6s ease-in-out infinite}
.think .eyes{transform:translate(1px,-1.3px)}

.chew .body{animation:g-wiggle .72s ease-in-out infinite}
.chew .seg.s2{animation:g-inch .72s ease-in-out infinite;transform-origin:50% 100%}
.chew .seg.s3{animation:g-inch .72s ease-in-out .12s infinite;transform-origin:50% 100%}
.chew .smile{opacity:0}
.chew .mouth{opacity:1;transform-origin:50% 0;animation:g-chomp .36s ease-in-out infinite}
.chew .crumbs{opacity:1}
.chew .crumbs rect{animation:g-crumb 1.08s ease-out infinite}
.chew .crumbs rect:nth-child(2){animation-delay:.36s}
.chew .crumbs rect:nth-child(3){animation-delay:.72s}

@keyframes g-breathe{50%{transform:scale(1.02,.97)}}
@keyframes g-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.12)}}
@keyframes g-tilt{50%{transform:rotate(-7deg) translateY(-1px)}}
@keyframes g-wiggle{50%{transform:translateX(.6px) scale(1.015,.985)}}
@keyframes g-inch{50%{transform:translateY(-1.4px)}}
@keyframes g-chomp{50%{transform:scaleY(.35)}}
@keyframes g-crumb{0%{transform:translate(0,0);opacity:1}100%{transform:translate(3px,6px) rotate(40deg);opacity:0}}
@media (prefers-reduced-motion:reduce){.b-grub *{animation:none !important}}
</style>
