<script setup lang="ts">
import { BGlassBar, BToast, type IconName } from '@bitten/ui';
import { onMounted, ref } from 'vue';
import { useBitten } from './lib/store';
import EditView from './views/EditView.vue';
import GalleryView from './views/GalleryView.vue';
import HomeView from './views/HomeView.vue';
import SettingsView from './views/SettingsView.vue';
import ViewerOverlay from './views/ViewerOverlay.vue';

type View = 'home' | 'edit' | 'gallery' | 'settings';
const views: View[] = ['home', 'edit', 'gallery', 'settings'];
const nav: { id: View; label: string; icon: IconName }[] = [
  { id: 'home', label: '홈', icon: 'home' },
  { id: 'edit', label: '편집', icon: 'sparkles' },
  { id: 'gallery', label: '갤러리', icon: 'photos' },
  { id: 'settings', label: '설정', icon: 'sliders' },
];
const fromHash = (): View => views.find((v) => `#${v}` === location.hash) ?? 'home';
const cur = ref<View>(fromHash());
const viewing = ref<string>();
const seed = ref<string>();
const editSource = ref<string>();
const toast = ref<{ message: string; undo?: string }>();
const { state, start, restore } = useBitten();

const go = (v: string) => {
  const next = (views as string[]).includes(v) ? (v as View) : 'home';
  if (next !== cur.value) scrollTo({ top: 0, behavior: 'instant' }); // IX-17
  cur.value = next;
  history.replaceState(null, '', `#${next}`);
};
const open = (id: string) => (viewing.value = id);
const reuse = (p: string) => {
  viewing.value = undefined;
  editSource.value = undefined;
  seed.value = p;
  go('home');
};
/** 뷰어 → 이 결과를 원본으로 편집(EDIT-002). */
const editFrom = (id: string) => {
  viewing.value = undefined;
  seed.value = undefined;
  editSource.value = id;
  go('edit');
};

// 토스트: 5초 뒤 사라지되, 포인터·포커스가 머무는 동안은 멈춘다(IX-06).
let toastTimer: ReturnType<typeof setTimeout> | undefined;
const armToast = () => {
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = undefined), 5000);
};
const pauseToast = () => clearTimeout(toastTimer);
const hidden = (id: string) => {
  viewing.value = undefined;
  toast.value = { message: '1장을 숨겼어요', undo: id };
  armToast();
};
const undo = async () => {
  if (toast.value?.undo) await restore(toast.value.undo);
  toast.value = undefined;
};
onMounted(() => {
  start();
  addEventListener('hashchange', () => (cur.value = fromHash()));
});
</script>
<template>
  <main class="shell">
    <Transition name="v-rise">
      <p v-if="state.offline" class="offline" role="alert">bitten host에 연결할 수 없어요. 데몬이 켜져 있는지 확인해 주세요.</p>
    </Transition>
    <Transition name="v-view" mode="out-in">
      <HomeView v-if="cur === 'home'" :key="seed ?? ''" :seed-prompt="seed" @open="open" />
      <EditView v-else-if="cur === 'edit'" :key="editSource ?? ''" :source-asset="editSource" />
      <GalleryView v-else-if="cur === 'gallery'" @open="open" @go="go" />
      <SettingsView v-else />
    </Transition>
    <div class="scrim" aria-hidden="true" />
    <Transition name="v-rise">
      <BToast v-if="toast" class="toast" :message="toast.message" action="되돌리기" @action="undo"
        @pointerenter="pauseToast" @pointerleave="armToast" @focusin="pauseToast" @focusout="armToast" />
    </Transition>
    <BGlassBar class="tab" :items="nav" :current="cur" @select="go" />
    <Transition name="v-zoom">
      <ViewerOverlay v-if="viewing" :id="viewing" @close="viewing = undefined" @select="open" @reuse="reuse" @edit="editFrom" @hidden="hidden" />
    </Transition>
  </main>
</template>
<style scoped>
.shell{min-height:100dvh;padding:calc(20px + env(safe-area-inset-top)) var(--pad-screen) calc(120px + env(safe-area-inset-bottom));max-width:1120px;margin:0 auto;box-sizing:border-box}
.tab{position:fixed;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:420px;margin:0 auto;z-index:5}
.scrim{position:fixed;left:0;right:0;bottom:0;height:calc(110px + env(safe-area-inset-bottom));background:linear-gradient(to top,var(--scrim),transparent);pointer-events:none;z-index:4}
.toast{position:fixed;left:16px;right:16px;bottom:calc(92px + env(safe-area-inset-bottom));z-index:6}
.offline{display:flex;gap:8px;background:var(--tile);border:1px solid var(--danger);color:var(--danger);border-radius:var(--r-control);padding:10px 14px;font-size:var(--fs-footnote);margin:0 0 12px}
:deep(.view .head){display:flex;align-items:center;justify-content:space-between;gap:12px;margin:8px 4px 16px;min-height:var(--touch)}
:deep(.view h1){font-size:var(--fs-large);margin:0}
@media (min-width:768px){.shell{padding-left:32px;padding-right:32px}}
</style>
