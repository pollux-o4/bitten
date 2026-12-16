<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import BIcon from '../icons/BIcon.vue';
import { popoverSpot } from '../measure/popover-spot';
import { useModal } from './modal';
import { useSheetDrag } from './sheet-drag';

const props = defineProps<{
  title: string;
  closeLabel: string;
  anchor?: HTMLElement | undefined;
  fit?: boolean;
  wide?: boolean;
  /** 글쓰기 같은 양식: 좁은 화면은 아래 시트, 넓은 화면은 가운데 대화 상자(제목·여백 유지, X·Threads 작성 창 관례). */
  dialog?: boolean;
}>();
const emit = defineEmits<{ close: [] }>();
const root = ref<HTMLElement>();
useModal(root, { close: () => emit('close'), lockScroll: true, initialFocus: () => root.value });

const spot = ref<Record<string, string>>({
  '--top': '80px',
  '--bottom': 'auto',
  '--right': '32px',
  '--max-h': 'calc(100dvh - 104px)',
  '--origin': 'top right',
});
const body = ref<HTMLElement>();
function place() {
  const el = root.value;
  if (!el || !body.value || !props.anchor?.isConnected) return;
  const height = el.offsetHeight + body.value.scrollHeight - body.value.clientHeight;
  const { clientWidth: width, clientHeight } = document.documentElement;
  spot.value = popoverSpot(
    props.anchor.getBoundingClientRect(),
    { width: el.offsetWidth, height: Math.min(height, 720) },
    { width, height: clientHeight },
  );
}
onMounted(() => {
  place();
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
  <div class="scrim" :class="{ wide, dialog }" @click.self="emit('close')">
    <section ref="root" class="b-modal-sheet sheet" :class="{ fit }" role="dialog" tabindex="-1" aria-modal="true" :aria-label="title" :style="spot">
      <header class="head" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
        <div class="grab" aria-hidden="true" />
        <div class="lead"><slot name="lead" /></div>
        <h2 class="title">{{ title }}</h2>
        <BPressButton variant="plain" shape="round" class="close" :label="closeLabel" @click="emit('close')"><BIcon name="close" :size="18" /></BPressButton>
      </header>
      <div ref="body" class="body b-scroll-y"><slot /></div>
      <footer v-if="$slots.foot" class="foot"><slot name="foot" /></footer>
    </section>
  </div>
</template>
<style scoped>
.scrim{position:fixed;inset:0;z-index:30;display:flex;align-items:flex-end;background:color-mix(in srgb,var(--media-bg) 40%,transparent)}
.sheet{position:relative;width:100%;height:min(86dvh,760px);display:flex;flex-direction:column;border-radius:var(--r-sheet) var(--r-sheet) 0 0;background:var(--canvas)}
.sheet:focus{outline:none}
.sheet.fit{height:auto;max-height:86dvh}
.fit .body{padding-bottom:calc(20px + env(safe-area-inset-bottom))}
/* 위로 당길 때 아래가 비지 않게 바탕 연장. */
.sheet::after{content:'';position:absolute;inset:100% 0 auto;height:80px;background:var(--canvas)}
.head{flex:none;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;padding:8px 18px 10px;touch-action:none;user-select:none;-webkit-user-select:none}
.grab{grid-column:1/-1;width:36px;height:5px;margin:0 auto 4px;border-radius:var(--r-pill);background:var(--ink-muted);opacity:.4}
.lead{justify-self:start;margin-left:-16px}
.title{margin:0;font-size:var(--fs-title);font-weight:600}
.close{justify-self:end;margin-right:-13px}
.head :deep(:focus-visible){outline-offset:-6px}
.body{flex:1;min-height:0;padding:8px 18px 24px}
.scrim.wide .body{padding:0}
/* 스크롤바가 본문 폭을 깎아 하단 고정 줄과 어긋나는 것 방지. */
.body{scrollbar-width:none}
.body::-webkit-scrollbar{display:none}
.foot :slotted(.primary){box-shadow:none}
.foot{flex:none;display:grid;gap:8px;padding:14px 18px calc(16px + env(safe-area-inset-bottom));border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
@media (min-width:720px){
  .scrim{background:none}
  .sheet,.sheet.fit{position:fixed;top:var(--top);bottom:var(--bottom);right:var(--right);width:420px;height:auto;max-height:min(720px,var(--max-h));border:1px solid color-mix(in srgb,var(--ink) 12%,transparent);border-radius:var(--r-tile);box-shadow:var(--glass-shadow);transform-origin:var(--origin);overflow:hidden}
  .sheet::after,.grab{display:none}
  .head{padding-top:12px}
  .scrim.wide{align-items:center;justify-content:center;background:color-mix(in srgb,var(--media-bg) 72%,transparent)}
  .scrim.wide .sheet{position:relative;inset:auto;width:auto;max-width:calc(100vw - 96px);max-height:none;transform-origin:center}
  .scrim.wide .head{position:absolute;top:0;right:0;z-index:1;display:block;padding:10px 12px}
  .scrim.wide .title{display:none}
  .scrim.wide .close{margin:0}
  .scrim.dialog{align-items:center;justify-content:center;padding:48px 24px;box-sizing:border-box;background:color-mix(in srgb,var(--media-bg) 56%,transparent)}
  .scrim.dialog .sheet{position:relative;inset:auto;width:min(600px,100%);max-height:min(760px,100%);transform-origin:center}
  .scrim.dialog .head{grid-template-columns:44px 1fr 44px;padding:10px 12px 6px;border-bottom:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
  .scrim.dialog .title{grid-column:2;justify-self:center}
  .scrim.dialog .close{grid-column:3;grid-row:1;margin:0}
  .scrim.dialog .body{padding:16px 20px 20px}
}
</style>
