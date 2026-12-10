<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import { afterPaint } from '../motion/flip';
import { useModal } from './modal';
import { type Box, peekLayout } from './stack-peek';

/**
 * Surface: 묶음 칸을 누르면 그 자리에서 뒤의 사진 몇 장이 떠올라 부채처럼 펼쳐진다(살짝 보기).
 * 한 장을 누르면 pick, '모두 보기'는 all, 바깥·Esc는 close. 닫힐 때 칸으로 되돌아간 뒤 close를 보낸다.
 */
const props = defineProps<{
  anchor: Box;
  items: readonly { src: string; alt: string }[];
  label: string;
  allLabel: string;
  caption?: string | undefined;
  seed?: string;
}>();
const emit = defineEmits<{ pick: [index: number]; all: []; close: [] }>();

const layout = computed(() => peekLayout(props.anchor, props.items.length, innerWidth, innerHeight, props.seed));
const shown = ref(false);
const root = ref<HTMLElement>();
let timer: ReturnType<typeof setTimeout> | undefined;

function close(then: () => void = () => emit('close')) {
  if (!shown.value) return;
  shown.value = false;
  const ms = Number.parseFloat(getComputedStyle(root.value ?? document.body).getPropertyValue('--dur-fade')) || 0;
  timer = setTimeout(then, ms);
}
const pick = (i: number) => emit('pick', i);
const LAND = [0, 40, 95, 140, 200, 250];
const land = (i: number) => LAND[Math.min(props.items.length - 1 - i, LAND.length - 1)];
const onResize = () => close();
// 창 자체에 초점: 키보드는 바로 받되 첫 장에 테두리가 뜨지 않는다(Tab이면 첫 장으로, UI-007).
useModal(root, { close, initialFocus: () => root.value });
onMounted(() => {
  addEventListener('resize', onResize);
  afterPaint(() => (shown.value = true));
});
onBeforeUnmount(() => {
  removeEventListener('resize', onResize);
  clearTimeout(timer);
});
defineExpose({ close });
</script>
<template>
  <Teleport to="body">
    <div ref="root" class="peek" :class="{ on: shown }" role="dialog" tabindex="-1" aria-modal="true" :aria-label="label">
      <div class="peek__scrim" @click="close()" />
      <button
        v-for="(it, i) in items"
        :key="it.src"
        type="button"
        class="peek__card"
        :aria-label="it.alt"
        :style="{
          left: `${layout.cards[i]?.x}px`,
          top: `${layout.cards[i]?.y}px`,
          width: `${layout.size}px`,
          '--rot': `${layout.cards[i]?.rot}deg`,
          '--s': layout.cards[i]?.s,
          '--fx': `${layout.cards[i]?.fx}px`,
          '--fy': `${layout.cards[i]?.fy}px`,
          '--k': layout.cards[i]?.k,
          '--z': layout.cards[i]?.z,
          '--d': `${land(i)}ms`,
        }"
        @click="pick(i)"
      >
        <span class="peek__face"><img :src="it.src" alt="" draggable="false" /></span>
      </button>
      <div class="peek__act" :style="{ top: `${layout.actionY}px`, left: `${layout.actionX}px`, width: `${layout.actionW}px` }">
        <p v-if="caption" class="peek__cap" :title="caption">{{ caption }}</p>
        <BPressButton variant="secondary" class="peek__all" @click="emit('all')">{{ allLabel }}</BPressButton>
      </div>
    </div>
  </Teleport>
</template>
<style scoped>
.peek{position:fixed;inset:0;z-index:20}
.peek__scrim{position:absolute;inset:0;background:color-mix(in srgb,var(--canvas) 90%,transparent);opacity:0;transition:opacity var(--dur-fade) var(--ease-out)}
.on .peek__scrim{opacity:1}
/* 카드(button) = 자리·펼침 움직임과 누르는 자리. 마우스 올림·누름의 들썩임은 안쪽 면(face)만 움직인다:
   누를 자리가 커서 밑에서 빠져나가 올림이 풀렸다 걸렸다 떨리는 일이 없다. */
.peek__card{position:absolute;z-index:var(--z);aspect-ratio:1;padding:0;border:0;background:none;cursor:pointer;
  transform:translate(var(--fx),var(--fy)) scale(var(--k)) rotate(0deg);opacity:0;will-change:transform,opacity;
  transition:transform var(--dur-fade) var(--ease-out),opacity var(--dur-fast) var(--ease-out),z-index 0s linear var(--dur-base)}
.on .peek__card{transform:rotate(var(--rot)) scale(var(--s));opacity:1;
  transition:transform calc(var(--dur-base) * 1.6) var(--ease-out) var(--d),opacity var(--dur-fade) var(--ease-out) var(--d),z-index 0s linear var(--dur-base)}
.peek__face{display:block;width:100%;height:100%;border-radius:calc(var(--r-tile) * .7);overflow:hidden;background:var(--meter-track);
  box-shadow:0 0 0 .5px color-mix(in srgb,var(--ink) 18%,transparent),0 1px 2px color-mix(in srgb,var(--media-bg) 30%,transparent),0 8px 16px -6px color-mix(in srgb,var(--media-bg) 45%,transparent),0 28px 56px -18px color-mix(in srgb,var(--media-bg) 70%,transparent);
  transition:transform var(--dur-base) var(--ease-out)}
.peek__face img{width:100%;height:100%;object-fit:cover;display:block;pointer-events:none}
.on .peek__card:active .peek__face{transform:scale(.96);transition-duration:var(--dur-fast)}
/* 올린 카드는 곧바로 맨 앞으로, 내려놓을 때는 제자리로 돌아간 뒤에 뒤로(z-index 지연): 도중에 이웃 밑으로 툭 꺼지지 않는다. */
@media (hover:hover) and (pointer:fine){.on .peek__card:hover{z-index:9;transition-delay:var(--d),var(--d),0s}.on .peek__card:hover .peek__face{transform:rotate(calc(var(--rot) * -1)) translateY(-6px) scale(1.04)}}
.peek:focus{outline:none}.peek__card:focus-visible{outline:none}.peek__card:focus-visible .peek__face{outline:2px solid var(--tint);outline-offset:3px}
.peek__act{position:absolute;display:grid;justify-items:center;gap:10px;opacity:0;transform:translate(-50%,-6px);transition:opacity var(--dur-fast) var(--ease-out),transform var(--dur-fast) var(--ease-out)}
.on .peek__act{opacity:1;transform:translateX(-50%);transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out);transition-delay:280ms}
.peek__all{font-size:var(--fs-footnote)}
.peek__cap{margin:0;overflow-wrap:anywhere;max-width:100%;font-size:var(--fs-footnote);line-height:1.4;color:var(--ink-muted);text-align:center;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
@media (prefers-reduced-motion:reduce){.peek__card{transform:rotate(var(--rot)) scale(var(--s))}}
</style>
