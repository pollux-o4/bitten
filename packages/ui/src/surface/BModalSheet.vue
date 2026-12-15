<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import BIcon from '../icons/BIcon.vue';
import { useModal } from './modal';
import { popoverSpot } from './popover-spot';
import { useSheetDrag } from './sheet-drag';

/**
 * Surface: 뒤 화면을 잠그는 시트. 좁은 화면은 아래에서 올라와 머리글을 끌어내려 닫고, 넓은 화면(720px~)은 anchor 버튼 옆 팝오버. fit이면 좁은 화면에서도 내용 높이만큼만(짧은 폼). wide면 넓은 화면에서 가운데 큰 창(그림 상세).
 * 여닫는 전환은 부르는 쪽이 <Transition name="v-sheet">로 감싼다. 머리글 왼쪽은 #lead, 아래 고정 줄은 #foot.
 */
const props = defineProps<{
  title: string;
  closeLabel: string;
  anchor?: HTMLElement | undefined;
  fit?: boolean;
  wide?: boolean;
}>();
const emit = defineEmits<{ close: [] }>();
const root = ref<HTMLElement>();
useModal(root, { close: () => emit('close'), lockScroll: true, initialFocus: () => root.value });

/** 팝오버 자리: 누른 버튼 옆(규칙은 popoverSpot). 뒤 화면이 움직이면 따라간다. */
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
  // 지금 잘려 있어도 내용이 다 보일 때의 높이로 자리를 정한다.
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
  <div class="scrim" :class="{ wide }" @click.self="emit('close')">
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
/* 뒤의 결과가 비치도록 옅게 덮는다. */
.scrim{position:fixed;inset:0;z-index:30;display:flex;align-items:flex-end;background:color-mix(in srgb,var(--media-bg) 40%,transparent)}
.sheet{position:relative;width:100%;height:min(86dvh,760px);display:flex;flex-direction:column;border-radius:var(--r-sheet) var(--r-sheet) 0 0;background:var(--canvas)}
.sheet:focus{outline:none}
.sheet.fit{height:auto;max-height:86dvh}
.fit .body{padding-bottom:calc(20px + env(safe-area-inset-bottom))}
/* 위로 당길 때 아래가 비지 않게 바탕을 잇는다. */
.sheet::after{content:'';position:absolute;inset:100% 0 auto;height:80px;background:var(--canvas)}
.head{flex:none;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;padding:8px 18px 10px;touch-action:none;user-select:none;-webkit-user-select:none}
.grab{grid-column:1/-1;width:36px;height:5px;margin:0 auto 4px;border-radius:var(--r-pill);background:var(--ink-muted);opacity:.4}
/* 글자만 있는 버튼은 안쪽 여백만큼 당겨 본문 가장자리에 글자를 맞춘다. */
.lead{justify-self:start;margin-left:-16px}
.title{margin:0;font-size:var(--fs-title);font-weight:600}
.close{justify-self:end;margin-right:-13px}
.head :deep(:focus-visible){outline-offset:-6px}
.body{flex:1;min-height:0;padding:8px 18px 24px}
.scrim.wide .body{padding:0}
/* 막대가 본문 폭을 깎아 아래 고정 줄과 어긋나지 않게 숨긴다. 남은 양은 잘린 행이 알린다. */
.body{scrollbar-width:none}
.body::-webkit-scrollbar{display:none}
.foot :slotted(.primary){box-shadow:none}
.foot{flex:none;display:grid;gap:8px;padding:14px 18px calc(16px + env(safe-area-inset-bottom));border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
/* 넓은 화면: 결과를 보면서 고르도록 덮지 않고 버튼 아래에 띄운다. */
@media (min-width:720px){
  .scrim{background:none}
  .sheet,.sheet.fit{position:fixed;top:var(--top);bottom:var(--bottom);right:var(--right);width:420px;height:auto;max-height:min(720px,var(--max-h));border:1px solid color-mix(in srgb,var(--ink) 12%,transparent);border-radius:var(--r-tile);box-shadow:var(--glass-shadow);transform-origin:var(--origin);overflow:hidden}
  .sheet::after,.grab{display:none}
  .head{padding-top:12px}
  .scrim.wide{align-items:center;justify-content:center;background:color-mix(in srgb,var(--media-bg) 72%,transparent)}
  .scrim.wide .sheet{position:relative;inset:auto;width:auto;max-width:calc(100vw - 96px);max-height:none;transform-origin:center}
  /* 큰 창은 내용이 머리를 대신한다: 닫기만 오른쪽 위에 띄운다(이름은 aria-label). */
  .scrim.wide .head{position:absolute;top:0;right:0;z-index:1;display:block;padding:10px 12px}
  .scrim.wide .title{display:none}
  .scrim.wide .close{margin:0}
}
</style>
