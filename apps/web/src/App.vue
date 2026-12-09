<script setup lang="ts">
import { BGlassBar, BIcon, BPressButton, BTile, BToast, type IconName, t } from '@bitten/ui';
import { onMounted, ref } from 'vue';
import { useBitten } from './lib/store';
import GalleryView from './views/GalleryView.vue';
import HomeView, { type HomeIntent } from './views/HomeView.vue';
import ModelsView from './views/ModelsView.vue';
import SettingsView from './views/SettingsView.vue';
import VaultView from './views/VaultView.vue';
import ViewerOverlay from './views/ViewerOverlay.vue';
import WorkflowView from './views/WorkflowView.vue';

// 화면 목록 정본 하나: 타입과 해시 라우팅이 같은 배열에서 나온다.
const views = ['home', 'gallery', 'workflow', 'settings', 'models', 'vault'] as const;
type View = (typeof views)[number];
/** 탭이 없는 아래 단계 화면 → 탭 바에서 켜 둘 위 탭. */
const PARENT: Partial<Record<View, View>> = { models: 'settings', vault: 'gallery' };
// 유리 탭 바: 커스텀 SVG 선 아이콘만 표시하고, label은 aria-label·title로 접근성을 유지한다.
const nav: { id: View; label: string; icon: IconName }[] = [
  { id: 'home', label: t('nav.home.label'), icon: 'home' },
  { id: 'gallery', label: t('nav.gallery.label'), icon: 'photos' },
  { id: 'workflow', label: t('nav.workflow.label'), icon: 'workflow' },
  { id: 'settings', label: t('nav.settings.label'), icon: 'settings' },
];
// ADR-0003: 편집 탭은 없다. 편집은 홈 커스텀(사용자가 워크플로에서 승격한 것)으로 한다.
const fromHash = (): View => views.find((v) => `#${v}` === location.hash) ?? 'home';
const cur = ref<View>(fromHash());
const viewing = ref<string>();
/** 홈을 여는 이유(SSoT, 하나만): 프롬프트 다시 쓰기 · 결과를 이미지로 편집 · 막 승격한 커스텀 설정. */
const intent = ref<HomeIntent>();
const toast = ref<{ message: string; undo?: string }>();
const retrying = ref(false);
const { state, start, restore, reconnect } = useBitten();
async function retry() {
  retrying.value = true;
  await reconnect();
  retrying.value = false;
}

const go = (v: string) => {
  const next = (views as readonly string[]).includes(v) ? (v as View) : 'home';
  if (next !== cur.value) scrollTo({ top: 0, behavior: 'instant' }); // IX-17
  cur.value = next;
  history.replaceState(null, '', `#${next}`);
};
const open = (id: string) => (viewing.value = id);
const toHome = (next: HomeIntent) => {
  viewing.value = undefined;
  intent.value = next;
  go('home');
};
const reuse = (prompt: string) => toHome({ kind: 'prompt', prompt });
/** 뷰어 → 이 결과를 이미지 옵션이 있는 커스텀에 넣어 홈을 연다(CUS-001). */
const editFrom = (asset: string) => toHome({ kind: 'image', asset });
/** 워크플로 → 커스텀으로 승격하면 홈 커스텀에서 옵션을 고른다. */
const promoted = (custom: string) => toHome({ kind: 'custom', custom });

// 토스트: 5초 뒤 사라지되, 포인터·포커스가 머무는 동안은 멈춘다(IX-06).
let toastTimer: ReturnType<typeof setTimeout> | undefined;
const armToast = () => {
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = undefined), 5000);
};
const pauseToast = () => clearTimeout(toastTimer);
const hidden = (id: string) => {
  viewing.value = undefined;
  toast.value = { message: t('gallery.trash.movedCount', { count: 1 }), undo: id };
  armToast();
};
const undo = async () => {
  if (toast.value?.undo) await restore([toast.value.undo]);
  toast.value = undefined;
};
onMounted(() => {
  start();
  addEventListener('hashchange', () => {
    const next = fromHash();
    if (next !== cur.value) scrollTo({ top: 0, behavior: 'instant' }); // IX-17
    cur.value = next;
  });
});
</script>
<template>
  <main class="shell">
    <Transition name="v-rise">
      <BTile v-if="state.offline && cur !== 'settings' && cur !== 'models'" class="offline" role="alert">
        <BIcon name="alert" />
        <p>{{ t('app.offline.message') }}</p>
        <div class="offline-actions">
          <BPressButton variant="secondary" :loading="retrying" @click="retry">{{ t('app.offline.retry') }}</BPressButton>
          <BPressButton variant="secondary" @click="go('settings')">{{ t('app.offline.settings') }}</BPressButton>
        </div>
      </BTile>
    </Transition>
    <Transition name="v-view" mode="out-in">
      <HomeView v-if="cur === 'home'" :key="JSON.stringify(intent ?? {})" :intent="intent" @open="open" />
      <GalleryView v-else-if="cur === 'gallery'" @open="open" @go="go" />
      <VaultView v-else-if="cur === 'vault'" @back="go('gallery')" @open="(a) => open(a.id)" />
      <WorkflowView v-else-if="cur === 'workflow'" @promoted="promoted" />
      <ModelsView v-else-if="cur === 'models'" />
      <SettingsView v-else />
    </Transition>
    <Transition name="v-rise">
      <BToast v-if="toast" class="toast" :message="toast.message" :action="t('app.toast.undo')" @action="undo"
        @pointerenter="pauseToast" @pointerleave="armToast" @focusin="pauseToast" @focusout="armToast" />
    </Transition>
    <BGlassBar class="tab" :items="nav" :current="PARENT[cur] ?? cur" icon-only @select="go" />
    <Transition name="v-zoom">
      <ViewerOverlay v-if="viewing" :id="viewing" @close="viewing = undefined" @select="open" @reuse="reuse" @edit="editFrom" @hidden="hidden" />
    </Transition>
  </main>
</template>
<style scoped>
.shell{min-height:100dvh;padding:calc(20px + env(safe-area-inset-top)) var(--pad-screen) calc(120px + env(safe-area-inset-bottom));max-width:1120px;margin:0 auto;box-sizing:border-box}
.tab{position:fixed;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto;z-index:5}
.toast{position:fixed;left:16px;right:16px;bottom:calc(92px + env(safe-area-inset-bottom));z-index:6}
/* 홈의 실패 타일과 같은 문법: 타일 + 경고 아이콘 + 위험색(DESIGN.md §5). */
.offline{display:flex;flex-wrap:wrap;gap:10px;align-items:center;color:var(--danger);margin:0 0 12px}
.offline p{margin:0;flex:1;min-width:160px;font-size:var(--fs-footnote)}
.offline-actions{display:flex;gap:8px}
:deep(.view .head){display:flex;align-items:center;justify-content:space-between;gap:12px;margin:8px 4px 16px;min-height:var(--touch)}
:deep(.view h1){font-size:var(--fs-display);font-weight:800;letter-spacing:var(--track-display);line-height:1.05;margin:0}
@media (min-width:768px){.shell{padding-left:32px;padding-right:32px}}
</style>
