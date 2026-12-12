<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { type GrubMood, moodSpec } from './grub/sprite';

/**
 * Structure: Grub — AI 도우미 픽셀 캐릭터(장식, aria-hidden). 표정은 프레임으로 갈아 끼우고, 몸 동작·효과는 CSS로 이어 움직인다.
 * 어떤 앱 상태에 어떤 표정인지는 grub/mood.ts(chatMood·linkMood)가 정한다(ASSIST-001).
 * 색은 캐릭터 고유(라이트·다크 공통), 움직임은 transform·opacity만, 동작 줄이기 설정이면 첫 모습에서 멈춘다.
 */
export type { GrubMood };

const props = withDefaults(defineProps<{ mood?: GrubMood; size?: number; framing?: 'body' | 'stage' }>(), {
  mood: 'idle',
  size: 32,
  framing: 'body',
});
// body: 몸(x0~16, y0~11)에 맞춰 잘라 작은 크기에서도 얼굴이 읽히게 한다(효과는 overflow로 넘침). stage: 효과까지 상자 안에 담는다.
const viewBox = computed(() => (props.framing === 'stage' ? '-4 -10 24 24' : '-1 -3.5 18 18'));

const spec = computed(() => moodSpec(props.mood));
const frame = ref(0);
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let timer: ReturnType<typeof setTimeout> | undefined;
function tick() {
  const frames = spec.value.frames;
  if (reduced || frames.length < 2) return;
  timer = setTimeout(() => {
    frame.value = (frame.value + 1) % frames.length;
    tick();
  }, frames[frame.value]?.[1]);
}
watch(
  () => props.mood,
  () => {
    clearTimeout(timer);
    frame.value = 0;
    tick();
  },
  { immediate: true },
);
onBeforeUnmount(() => clearTimeout(timer));
const pixels = computed(() => spec.value.frames[frame.value]?.[0] ?? []);
</script>
<template>
  <svg class="b-grub" :width="size" :height="size" :viewBox="viewBox" aria-hidden="true">
    <g :key="mood" class="swap"><g class="rig" :class="spec.rig">
      <rect v-for="(p, i) in pixels" :key="i" :class="p.c" :x="p.x" :y="p.y" :width="p.w + 0.02" height="1.02" />
      <g v-for="(f, i) in spec.fx" :key="`fx${i}`" class="fx" :class="f.move" :style="{ animationDelay: `${f.delay}s` }">
        <rect v-for="(p, j) in f.pixels" :key="j" :class="p.c" :x="p.x" :y="p.y" :width="p.w + 0.02" height="1.02" />
      </g>
    </g></g>
  </svg>
</template>
<style scoped>
.b-grub{display:block;flex:none;overflow:visible;shape-rendering:crispEdges}
/* 캐릭터 고유색: 복숭아 몸 · 같은 계열 외곽선 · 분홍 볼 · 초록 새싹. 효과 잉크는 테마를 따른다. */
.px{fill:#ffe6d8}.ln{fill:#d98470}.o{fill:#3a2228}.w{fill:#fff}.c{fill:#ffb0bd}.m{fill:#d0566c}.l{fill:#b86a5c}
.g{fill:#4caf6a}.G{fill:#2f7d47}.b{fill:#c98a4b}.s{fill:#ffc94a}.a{fill:#5aa9e6}.t{fill:#3fb8a8}
.p{fill:#fffaf2}.P{fill:#d9d1c4}.i{fill:#9a9184}.r{fill:#8a5a3c}
.d,.z{fill:var(--ink-muted)}.zfloat rect{fill:color-mix(in srgb,var(--ink-muted) 80%,transparent)}

/* 표정 전환: 튀지 않게 짧게 겹쳐 들어온다. */
.swap{transform-box:fill-box;transform-origin:50% 100%;animation:g-swap var(--dur-fade) var(--ease-out)}
@keyframes g-swap{from{opacity:.4;transform:scale(.94)}}
/* 몸은 발바닥 기준으로 눌리고 늘어난다. */
.rig{transform-box:fill-box;transform-origin:50% 100%}
.fx{transform-box:fill-box;transform-origin:50% 50%;animation-iteration-count:infinite;animation-fill-mode:both}
.breathe{animation:g-breathe 3.6s cubic-bezier(.45,0,.55,1) infinite}
.sleep{animation:g-breathe 4.8s cubic-bezier(.45,0,.55,1) infinite}
.chew{animation:g-chew .46s cubic-bezier(.45,0,.55,1) infinite}
.hop{animation:g-hop 1.4s infinite}
.shake{animation:g-shake 2.4s infinite}
.nod{animation:g-nod 3.2s cubic-bezier(.45,0,.55,1) infinite}
.dot{animation:g-dot 1.2s cubic-bezier(.45,0,.55,1) infinite}
.crumb{animation:g-crumb .75s cubic-bezier(.2,.7,.4,1) infinite}
.crumb2{animation:g-crumb2 .75s cubic-bezier(.2,.7,.4,1) infinite}
.crumb3{animation:g-crumb3 .75s cubic-bezier(.2,.7,.4,1) infinite}
.twinkle{animation:g-twinkle 1.4s cubic-bezier(.3,0,.3,1) infinite}
.drip{animation:g-drip 2.4s cubic-bezier(.5,0,.75,0) infinite}
.zfloat{animation:g-z 3.6s cubic-bezier(.2,.6,.3,1) infinite}
.pulse{animation:g-pulse 1.5s cubic-bezier(.3,0,.3,1) infinite}
/* 읽기: 오른쪽 장이 책등(x=9)을 축으로 넘어간다. */
.flip{transform-box:view-box;transform-origin:9px 8px;animation:g-flip 3.6s cubic-bezier(.45,0,.55,1) infinite}
@keyframes g-breathe{50%{transform:scale(1.025,.975)}}
@keyframes g-chew{50%{transform:scale(1.04,.95)}}
@keyframes g-hop{0%,62%,100%{transform:none;animation-timing-function:cubic-bezier(.3,0,.6,1)}8%{transform:scale(1.08,.9)}28%{transform:translateY(-3px) scale(.95,1.06);animation-timing-function:cubic-bezier(.4,0,.8,.6)}48%{transform:scale(1.1,.88)}56%{transform:scale(.98,1.02)}}
@keyframes g-shake{0%,30%,100%{transform:none}4%{transform:translateX(-.6px) rotate(-2deg)}10%{transform:translateX(.6px) rotate(2deg)}16%{transform:translateX(-.4px) rotate(-1deg)}22%{transform:translateX(.2px)}}
@keyframes g-nod{50%{transform:translateY(.4px) scale(1.01,.99)}}
@keyframes g-dot{0%,60%,100%{transform:none;opacity:.35}25%{transform:translateY(-1.5px);opacity:1}}
@keyframes g-crumb{to{opacity:0;transform:translate(3px,-2px) rotate(90deg)}}
@keyframes g-crumb2{to{opacity:0;transform:translate(3.5px,1.5px) rotate(-90deg)}}
@keyframes g-crumb3{to{opacity:0;transform:translate(2px,-3.5px) rotate(180deg)}}
@keyframes g-twinkle{0%,100%{opacity:0;transform:scale(.3)}30%{opacity:1;transform:scale(1.1) rotate(45deg)}60%{opacity:.9;transform:scale(.9) rotate(90deg)}}
@keyframes g-drip{0%,20%{opacity:0;transform:scale(.5)}30%{opacity:1;transform:none}70%{opacity:1;transform:translateY(1px)}100%{opacity:0;transform:translateY(4px) scale(.8)}}
@keyframes g-z{0%{opacity:0;transform:translate(-1px,1.5px) scale(.5)}20%{opacity:1;transform:none}70%{opacity:1;transform:translate(.4px,-.6px) scale(1.04)}100%{opacity:0;transform:translate(.8px,-1.4px) scale(1.1)}}
@keyframes g-pulse{0%,100%{opacity:.15}35%{opacity:1}}
@keyframes g-flip{0%,70%{opacity:0;transform:none}74%{opacity:1;transform:none}88%{opacity:1;transform:scaleX(-1)}92%,100%{opacity:0;transform:scaleX(-1)}}
@media (prefers-reduced-motion:reduce){.swap,.rig,.fx{animation:none !important}.flip{opacity:0}}
</style>
