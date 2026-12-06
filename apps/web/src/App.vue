<script setup lang="ts">
import { BGlassBar, BToast } from '@bitten/ui';
import { onMounted, ref } from 'vue';
import { useBitten } from './lib/store';
import CreateView from './views/CreateView.vue';
import GalleryView from './views/GalleryView.vue';
import HomeView from './views/HomeView.vue';
import ViewerOverlay from './views/ViewerOverlay.vue';

type View = 'home' | 'create' | 'gallery';
const views: View[] = ['home', 'create', 'gallery'];
const nav = [
  { id: 'home', label: '홈' },
  { id: 'create', label: '만들기' },
  { id: 'gallery', label: '갤러리' },
];
const fromHash = (): View => views.find((v) => `#${v}` === location.hash) ?? 'home';
const cur = ref<View>(fromHash());
const viewing = ref<string>();
const seed = ref<string>();
const toast = ref<{ message: string; undo?: string }>();
const { state, start, restore } = useBitten();

const go = (v: string) => {
  cur.value = (views as string[]).includes(v) ? (v as View) : 'home';
  history.replaceState(null, '', `#${cur.value}`);
};
const open = (id: string) => (viewing.value = id);
const reuse = (p: string) => {
  viewing.value = undefined;
  seed.value = p;
  go('create');
};
let toastTimer: ReturnType<typeof setTimeout> | undefined;
const hidden = (id: string) => {
  viewing.value = undefined;
  toast.value = { message: '1장을 숨겼어요', undo: id };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = undefined), 5000);
};
const undo = async () => {
  if (toast.value?.undo) await restore(toast.value.undo);
  toast.value = undefined;
};
onMounted(() => {
  start();
  addEventListener('hashchange', () => (cur.value = fromHash()));
  addEventListener('bitten:open', (e) => open((e as CustomEvent<string>).detail));
});
</script>
<template>
  <main class="shell">
    <p v-if="state.offline" class="offline" role="alert">bitten host에 연결할 수 없어요. 데몬이 켜져 있는지 확인해 주세요.</p>
    <HomeView v-if="cur === 'home'" @go="go" @open="open" />
    <CreateView v-else-if="cur === 'create'" :key="seed ?? ''" :seed-prompt="seed" @open="open" />
    <GalleryView v-else @open="open" />
    <BToast v-if="toast" class="toast" :message="toast.message" action="되돌리기" @action="undo" />
    <BGlassBar class="tab" :items="nav" :current="cur" @select="go" />
    <ViewerOverlay v-if="viewing" :id="viewing" @close="viewing = undefined" @reuse="reuse" @hidden="hidden" />
  </main>
</template>
<style scoped>
.shell{min-height:100dvh;padding:calc(24px + env(safe-area-inset-top)) var(--pad-screen) 120px;max-width:960px;margin:0 auto;box-sizing:border-box}
.tab{position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto}
.toast{position:fixed;left:16px;right:16px;bottom:calc(88px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto;z-index:10}
.offline{background:var(--tile);border:1px solid var(--danger);color:var(--danger);border-radius:var(--r-control);padding:10px 14px;font-size:var(--fs-footnote)}
:deep(.view .head){display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 4px 12px}
:deep(.view h1){font-size:var(--fs-large);margin:0}
</style>
