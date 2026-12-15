<script setup lang="ts">
import { BIcon, BPressButton, t } from '@bitten/ui';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { api } from '../lib/api';
import { ago } from '../lib/format';
import type { RunTurn } from '../lib/runHistory';

/**
 * WF-002 실행 기록: 캔버스 오른쪽 위의 둥근 단추(마지막 결과 그림 + 장 수)를 누를 때만 펼친다.
 * 모션: 단추가 곧 면의 닫기 단추가 되고, 면은 그 단추 자리에서 원으로 번져 나온다(공유 요소).
 * 도는 동안 둘레 SVG 링이 진행만큼 그려지고, 끝나면 링이 닫히며 퍼져 사라지고 새 그림이 원으로 드러나며 장 수가 튄다.
 */
const props = defineProps<{
  turns: readonly (RunTurn & { note: string })[];
  /** 지금 도는 이 워크플로 작업의 진행(0~1). 0이면 아직 단계 정보가 없어 도는 호로 기다림을 보인다. */
  progress?: number | undefined;
}>();
const emit = defineEmits<{ apply: [turn: RunTurn]; open: [asset: string] }>();
const open = ref(false);
const root = ref<HTMLElement>();
const live = computed(() => props.progress !== undefined);
const waiting = computed(() => live.value && !props.progress);
/** 실행이 막 끝난 순간 한 번(완료 연출). 처음 열 때는 연출하지 않는다. */
const landed = ref(false);
let landTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => props.progress,
  (now, before) => {
    if (before === undefined || now !== undefined) return;
    landed.value = true;
    clearTimeout(landTimer);
    landTimer = setTimeout(() => {
      landed.value = false;
    }, 1100);
  },
);
const label = computed(() =>
  [
    props.turns.length ? t('workflow.history.toggle', { n: props.turns.length }) : t('workflow.history.title'),
    live.value ? t('workflow.history.running') : '',
  ]
    .filter(Boolean)
    .join(' · '),
);
function apply(turn: RunTurn) {
  emit('apply', turn);
  open.value = false;
}
const outside = (e: PointerEvent) => {
  if (!root.value?.contains(e.target as Node)) open.value = false;
};
watch(open, (on) =>
  on
    ? document.addEventListener('pointerdown', outside, true)
    : document.removeEventListener('pointerdown', outside, true),
);
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', outside, true);
  clearTimeout(landTimer);
});
</script>
<template>
  <div v-if="turns.length || live || landed" ref="root" class="history" :class="{ open }" @keydown.esc="open = false">
    <BPressButton
      shape="round" class="bubble glass thick" :class="{ live, waiting, landed }" :label="label" :aria-expanded="open" aria-controls="wf-history" :disabled="!turns.length"
      @click="open = !open"
    >
      <span class="face" aria-hidden="true">
        <img v-if="turns[0]" :key="turns[0].asset" :src="api.fileUrl(turns[0].asset, 'thumb')" alt="" />
      </span>
      <BIcon name="close" :size="18" class="x" />
      <b v-if="turns.length" :key="turns.length" class="count" aria-hidden="true">{{ turns.length }}</b>
      <!-- 진행 링: pathLength=1이라 dashoffset이 곧 남은 비율. 끝나면 완료 연출로 닫히며 퍼진다. -->
      <svg v-if="live || landed" class="ring" viewBox="0 0 52 52" aria-hidden="true">
        <circle class="track" cx="26" cy="26" r="24" pathLength="1" />
        <circle class="arc" cx="26" cy="26" r="24" pathLength="1" :style="{ strokeDashoffset: landed ? 0 : waiting ? 0.75 : 1 - (progress ?? 0) }" />
      </svg>
    </BPressButton>
    <Transition name="morph">
      <section v-if="open" id="wf-history" class="panel glass thick" :aria-label="t('workflow.history.title')">
        <h2>{{ t('workflow.history.title') }}</h2>
        <ol class="b-scroll-y">
          <li v-for="(turn, i) in turns" :key="turn.job" :style="{ '--i': i }">
            <BPressButton variant="media" class="thumb" :label="t('workflow.history.view', { name: turn.prompt })" @click="emit('open', turn.asset)"><img :src="api.fileUrl(turn.asset, 'thumb')" alt="" /></BPressButton>
            <BPressButton variant="plain" class="use" :label="t('workflow.history.apply', { name: turn.prompt })" @click="apply(turn)">
              <span class="name">{{ turn.prompt }}</span>
              <small>{{ [turn.note, ago(turn.at)].filter(Boolean).join(' · ') }}</small>
              <BIcon name="redo" :size="18" class="go" />
            </BPressButton>
          </li>
        </ol>
      </section>
    </Transition>
  </div>
</template>
<style scoped>
/* 단추와 면이 같은 칸(1/1)에 겹친다: 단추는 면의 오른쪽 위 모서리, 곧 닫기 단추가 된다. */
/* 칸 전체 폭을 받되(면이 캔버스 좌우 여백과 대칭), 빈 곳은 지도를 그대로 만지게 한다. */
.history{display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);justify-items:end;max-height:100%;min-height:0;pointer-events:none}
.history>*{pointer-events:auto}
.history>*{grid-area:1/1}
/* 접힘: 왼쪽 위 편집 막대(단추 + 안 여백 4px + 유리 테 1px)와 같은 크기·같은 8px 자리. 펼침: 면 모서리 쪽으로 안긴다. */
.bubble{position:relative;z-index:1;align-self:start;box-sizing:border-box;width:calc(var(--touch) + 10px);height:calc(var(--touch) + 10px);padding:5px;transition:transform var(--dur-base) var(--ease-in-out)}
.open .bubble{transform:translate(calc(-1 * var(--corner)),var(--corner))}
.face{position:relative;display:block;flex:none;width:var(--touch);height:var(--touch);border-radius:50%;overflow:hidden;
  transition:transform var(--dur-base) var(--ease-out),opacity var(--dur-fast) var(--ease-out)}
.face img{width:100%;height:100%;object-fit:cover;display:block;transition:opacity var(--dur-base) var(--ease-out),filter var(--dur-base) var(--ease-out)}
.x{position:absolute;inset:0;margin:auto;opacity:0;transform:rotate(-90deg) scale(.4);transition:transform var(--dur-base) var(--ease-out),opacity var(--dur-fast) var(--ease-out)}
/* 그림 ↔ ×: 그림은 줄며 사라지고 ×는 돌며 들어온다(같은 자리 교차). */
.open .face{transform:scale(.4);opacity:0}
.open .x{opacity:1;transform:none}
.open .count{transform:scale(0);opacity:0}
.count{position:absolute;z-index:1;right:-4px;bottom:-4px;min-width:20px;height:20px;padding:0 5px;border-radius:var(--r-pill);background:var(--ink);color:var(--canvas);font-size:var(--fs-caption);line-height:20px;text-align:center;font-variant-numeric:tabular-nums;
  transition:transform var(--dur-base) var(--ease-out),opacity var(--dur-fast) var(--ease-out)}

/* 진행 링(SVG). 트랙은 은은하게, 호는 시트의 진행 막대와 같은 색으로 끝이 둥글게. */
.ring{position:absolute;filter:drop-shadow(0 0 3px color-mix(in srgb,var(--tint) 55%,transparent));inset:-4px;width:calc(100% + 8px);height:calc(100% + 8px);transform:rotate(-90deg);pointer-events:none;overflow:visible}
.ring circle{fill:none;stroke-width:4}
.track{stroke:color-mix(in srgb,var(--ink) 18%,transparent)}
.arc{stroke:color-mix(in srgb,var(--tint) 55%,var(--canvas));stroke-linecap:round;stroke-dasharray:1;transition:stroke-dashoffset var(--dur-slow) var(--ease-out)}
.live .face img{opacity:.6;filter:saturate(.6)}
/* 단계 정보가 없을 때: 4분의 1 호가 돈다(대기 중의 숨). */
.waiting .arc{transform-origin:center;animation:orbit 1.1s linear infinite}
@keyframes orbit{to{transform:rotate(1turn)}}
/* 완료: 링이 닫히고 → 퍼지며 사라지고, 새 그림이 가운데서 원으로 드러나고, 장 수가 튄다. */
.landed .ring{animation:bloom var(--dur-stage) var(--ease-out) both;animation-delay:var(--dur-fade)}
@keyframes bloom{to{transform:rotate(-90deg) scale(1.45);opacity:0}}
.landed .face img{animation:reveal var(--dur-slow) var(--ease-out) both;animation-delay:var(--dur-fade)}
@keyframes reveal{from{clip-path:circle(0 at 50% 50%);transform:scale(1.25)}to{clip-path:circle(75% at 50% 50%);transform:none}}
.landed .count{animation:pop var(--dur-slow) var(--ease-out) both;animation-delay:calc(var(--dur-fade) + var(--dur-fast))}
@keyframes pop{0%{transform:scale(.4)}55%{transform:scale(1.28)}100%{transform:none}}

/* 면: 불투명 유리. 단추 중심에서 원이 번져 면이 된다(clip-path 모핑). 닫을 때는 더 빠르게 단추로 빨려 든다. */
.history{--corner:4px}
.panel.glass{box-sizing:border-box;--o:calc(var(--touch) / 2 + var(--corner));display:grid;grid-template-rows:auto minmax(0,1fr);width:min(360px,100%);max-height:min(440px,100%);min-height:0;background:var(--canvas);border-radius:var(--r-tile);overflow:hidden;
  clip-path:circle(150% at calc(100% - var(--o)) var(--o))}
.panel.morph-enter-active{transition:clip-path var(--dur-slow) var(--ease-out)}
.panel.morph-leave-active{transition:clip-path var(--dur-base) var(--ease-in-out)}
.panel.morph-enter-from,.panel.morph-leave-to{clip-path:circle(calc(var(--touch) / 2) at calc(100% - var(--o)) var(--o))}
/* 머리 높이 = × 단추 위아래 여백 포함(4 + 44 + 4): 제목과 ×의 가운데 선이 같다. 제목 왼쪽은 그림 왼쪽(16)과 맞춘다. */
h2{margin:0;display:flex;align-items:center;min-height:calc(var(--touch) + 2 * var(--corner));padding:0 calc(var(--touch) + 16px) 0 16px;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
ol{margin:0;padding:0 8px 8px;list-style:none;display:grid;align-content:start;gap:2px}
/* 넘칠 때 아래 끝이 잘린 줄 대신 옅어지며 「더 있음」을 알린다. */
ol{mask-image:linear-gradient(to bottom,var(--ink) calc(100% - 20px),transparent)}
/* 줄은 위에서부터 차례로 떠오른다(면이 번지는 동안 뒤따라). 8줄이라 지연은 최대 ~270ms. */
.morph-enter-active li{animation:rise var(--dur-base) var(--ease-out) both;animation-delay:calc(90ms + var(--i) * 26ms)}
.morph-leave-active li{opacity:0;transition:opacity var(--dur-fast) linear}
@keyframes rise{from{opacity:0;transform:translateY(10px)}}
.morph-enter-active li .thumb{animation:settle var(--dur-slow) var(--ease-out) both;animation-delay:calc(90ms + var(--i) * 26ms)}
@keyframes settle{from{transform:scale(.82)}}
/* 한 줄 = 둥근 칸 하나(면 26 − 목록 8 ≈ 칸 14 → 그림 14 − 6 = 8). 올리면 줄 전체가 밝아진다. */
li{display:grid;grid-template-columns:52px minmax(0,1fr);align-items:center;padding:6px 8px;border-radius:var(--r-control);transition:background-color var(--dur-fast) var(--ease-out)}
li:has(.use:focus-visible){background:color-mix(in srgb,var(--ink) 6%,transparent)}
.thumb{width:52px;height:52px;min-width:0;padding:0;border-radius:calc(var(--r-control) - 6px);overflow:hidden}
.thumb img{width:52px;height:52px;object-fit:cover;display:block;transition:transform var(--dur-slow) var(--ease-out)}
/* 줄 전체가 「이 값으로」. 올리면 되돌림 화살표가 한 바퀴 감기며 「다시 채움」을 말한다. */
.panel .use{width:100%;font-weight:400;white-space:normal;display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto auto;column-gap:8px;align-items:center;min-height:52px;padding:0 0 0 12px;row-gap:2px;border:0;border-radius:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;
  transition:background-color var(--dur-fast) var(--ease-out)}
.name{font-size:var(--fs-body);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.use small{grid-row:2;font-size:var(--fs-footnote);color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.go{grid-column:2;grid-row:1/3;color:var(--ink-muted);transition:transform var(--dur-slow) var(--ease-out),color var(--dur-fast) var(--ease-out)}
.use:focus-visible .go{transform:rotate(-1turn);color:var(--tint)}
@media (hover: hover){
  li:has(.use:hover){background:color-mix(in srgb,var(--ink) 6%,transparent)}
  .thumb:hover img{transform:scale(1.08)}
  .use:hover .go{transform:rotate(-1turn);color:var(--tint)}
}
@media (prefers-reduced-motion: reduce){
  .panel.morph-enter-active,.panel.morph-leave-active{transition:opacity var(--dur-fast) linear}
  .panel.morph-enter-from,.panel.morph-leave-to{clip-path:circle(150% at calc(100% - var(--o)) var(--o));opacity:0}
  .morph-enter-active li,.morph-enter-active li .thumb,.landed .ring,.landed .face img,.landed .count{animation:none}
  .waiting .arc{animation:none}
  .face,.x,.count,.go,.thumb img{transition:opacity var(--dur-fast) linear}
}
</style>
