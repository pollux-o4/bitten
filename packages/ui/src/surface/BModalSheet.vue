<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import BIcon from '../icons/BIcon.vue';
import { useModal } from './modal';
import { useSheetDrag } from './sheet-drag';

/**
 * Surface: 뒤 화면을 잠그는 시트. 좁은 화면은 아래에서 올라와 머리글을 끌어내려 닫고, 넓은 화면(720px~)은 anchor 버튼 아래 팝오버.
 * 여닫는 전환은 부르는 쪽이 <Transition name="v-sheet">로 감싼다. 머리글 왼쪽은 #lead, 아래 고정 줄은 #foot.
 */
const props = defineProps<{ title: string; closeLabel: string; anchor?: HTMLElement | undefined }>();
const emit = defineEmits<{ close: [] }>();
const root = ref<HTMLElement>();
useModal(root, { close: () => emit('close'), lockScroll: true });

/** 팝오버 자리: 누른 버튼의 아래·오른쪽 끝. 뒤 화면이 움직이면 따라간다. */
const spot = ref<Record<string, string>>({});
function place() {
  const r = props.anchor?.getBoundingClientRect();
  if (r)
    spot.value = { '--top': `${r.bottom + 8}px`, '--right': `${document.documentElement.clientWidth - r.right}px` };
}
place();
onMounted(() => {
  addEventListener('resize', place);
  addEventListener('scroll', place, { passive: true });
});
onUnmounted(() => {
  removeEventListener('resize', place);
  removeEventListener('scroll', place);
});

const { down, move, up } = useSheetDrag(root, () => emit('close'));
</script>
<template>
  <div class="scrim" @click.self="emit('close')">
    <section ref="root" class="b-modal-sheet sheet" role="dialog" aria-modal="true" :aria-label="title" :style="spot">
      <header class="head" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
        <div class="grab" aria-hidden="true" />
        <div class="lead"><slot name="lead" /></div>
        <h2 class="title">{{ title }}</h2>
        <BPressButton variant="plain" shape="round" class="close" :label="closeLabel" @click="emit('close')"><BIcon name="close" :size="18" /></BPressButton>
      </header>
      <div class="body b-scroll-y"><slot /></div>
      <footer v-if="$slots.foot" class="foot"><slot name="foot" /></footer>
    </section>
  </div>
</template>
<style scoped>
/* 뒤의 결과가 비치도록 옅게 덮는다. */
.scrim{position:fixed;inset:0;z-index:30;display:flex;align-items:flex-end;background:color-mix(in srgb,var(--media-bg) 40%,transparent)}
.sheet{position:relative;width:100%;height:min(86dvh,760px);display:flex;flex-direction:column;border-radius:var(--r-sheet) var(--r-sheet) 0 0;background:var(--canvas)}
/* 위로 당길 때 아래가 비지 않게 바탕을 잇는다. */
.sheet::after{content:'';position:absolute;inset:100% 0 auto;height:80px;background:var(--canvas)}
.head{flex:none;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;padding:8px 16px 10px;touch-action:none;user-select:none;-webkit-user-select:none}
.grab{grid-column:1/-1;width:36px;height:5px;margin:0 auto 4px;border-radius:var(--r-pill);background:var(--ink-muted);opacity:.4}
/* 글자만 있는 버튼은 안쪽 여백만큼 당겨 본문 가장자리에 글자를 맞춘다. */
.lead{justify-self:start;margin-left:-16px}
.title{margin:0;font-size:var(--fs-title);font-weight:600}
.close{justify-self:end;margin-right:-11px}
.body{flex:1;min-height:0;padding:6px 18px 20px}
.foot :slotted(.primary){box-shadow:none}
.foot{flex:none;display:grid;padding:12px 16px calc(12px + env(safe-area-inset-bottom));border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
/* 넓은 화면: 결과를 보면서 고르도록 덮지 않고 버튼 아래에 띄운다. */
@media (min-width:720px){
  .scrim{background:none}
  .sheet{position:fixed;top:var(--top,80px);right:var(--right,32px);width:420px;height:auto;max-height:min(720px,calc(100dvh - var(--top,80px) - 24px));border:1px solid color-mix(in srgb,var(--ink) 12%,transparent);border-radius:var(--r-tile);box-shadow:var(--glass-shadow);transform-origin:top right;overflow:hidden}
  .sheet::after,.grab{display:none}
  .head{padding-top:12px}
}
</style>
