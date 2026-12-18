<script setup lang="ts">
import { nextTick, onUnmounted, ref, watch } from 'vue';
import BIcon from '../icons/BIcon.vue';
import BPressButton from './BPressButton.vue';

/**
 * Control: 더보기(⋯) 메뉴. 드문 동작을 모아 둔다(점진적 공개). 단추 위로 떠서 둘레 배치를 바꾸지 않는다.
 * 고르면 닫히고, Esc·바깥 누르기도 닫는다(Esc는 바깥 창까지 닫지 않게 여기서 멈춘다). 줄은 BMenuItem.
 */
defineProps<{ label: string }>();
const open = ref(false);
const root = ref<HTMLElement>();
const button = ref<{ $el: HTMLElement }>();
const shut = (focusBack = false) => {
  open.value = false;
  if (focusBack) button.value?.$el.focus();
};
/** 첫 줄에 초점. 지연 컴포넌트 줄이 앞에 늦게 붙으면 사용자가 옮기기 전까지 따라 옮긴다. */
let watcher: MutationObserver | undefined;
const first = () => root.value?.querySelector<HTMLElement>('[role=menuitem]') ?? undefined;
const focusFirst = () => {
  let auto = first();
  auto?.focus();
  const menu = root.value?.querySelector('[role=menu]');
  if (!menu) return;
  watcher = new MutationObserver(() => {
    const now = first();
    if (
      !now ||
      now === auto ||
      (auto && document.activeElement !== auto && document.activeElement !== button.value?.$el)
    )
      return;
    auto = now;
    now.focus();
  });
  watcher.observe(menu, { childList: true, subtree: true });
};
const unwatch = () => {
  watcher?.disconnect();
  watcher = undefined;
};
const outside = (e: PointerEvent) => {
  if (!root.value?.contains(e.target as Node)) shut();
};
watch(open, async (v) => {
  if (v) {
    document.addEventListener('pointerdown', outside, true);
    await nextTick();
    focusFirst();
  } else {
    unwatch();
    document.removeEventListener('pointerdown', outside, true);
  }
});
onUnmounted(() => {
  unwatch();
  document.removeEventListener('pointerdown', outside, true);
});
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation();
    shut(true);
    return;
  }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  unwatch();
  const items = [...(root.value?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
  const at = items.indexOf(document.activeElement as HTMLElement);
  items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
}
defineExpose({ shut });
</script>
<template>
  <div ref="root" class="more" @keydown="onKey">
    <Transition name="menu">
      <div v-if="open" class="menu" role="menu" :aria-label="label" @click="shut()"><slot /></div>
    </Transition>
    <BPressButton ref="button" variant="on-glass" shape="round" :label="label" aria-haspopup="menu" :aria-expanded="open" @click="open = !open"><BIcon name="more" /></BPressButton>
  </div>
</template>
<style scoped>
.more{position:relative}
/* 누른 단추 쪽(오른쪽 아래)에서 자란다. 열기 180ms, 닫기는 더 빠르게 */
.menu{position:absolute;right:-8px;bottom:calc(100% + 8px);z-index:3;min-width:220px;padding:4px;border-radius:var(--r-control);background:var(--glass-solid);border:1px solid var(--glass-edge);transform-origin:calc(100% - 30px) 100%;box-shadow:var(--glass-shadow)}
.menu-enter-active{transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-fade) var(--ease-out)}
.menu-leave-active{transition:opacity var(--dur-fast) var(--ease-out),transform var(--dur-fast) var(--ease-out)}
.menu-enter-from,.menu-leave-to{opacity:0;transform:scale(.95)}
</style>
