<script setup lang="ts">
import { BGlassBar, BIcon, BPressButton, BSideBar, BTile, BTooltip, type NavItem, navMode, t } from '@bitten/ui';
import { computed, defineAsyncComponent, onMounted, ref, watch, watchEffect } from 'vue';
import { useAssetFlow } from './lib/asset-flow';
import { useOwnerAssist } from './lib/assist-owner';
import { useHostRecovery } from './lib/desktop';
import { dockTaken } from './lib/dock';
import { provideGallery } from './lib/gallery-port';
import { askAfterRun, provideGen } from './lib/gen-port';
import { keepIntent } from './lib/home-intent';
import { copyText, guide, here, install, installStatus, run, steps, update, updateNotice } from './lib/install';
import { guideFits } from './lib/install/guide';
import { SCREEN, useMedia } from './lib/media';
import { drillInto } from './lib/nav';
import { startNotify } from './lib/notify/app';
import { ownerGallery } from './lib/owner-gallery';
import { ownerGen } from './lib/owner-gen';
import { usePersisted } from './lib/persisted';
import { PLAN_PAGE } from './lib/plan';
import { createRouter } from './lib/router';
import { useBitten } from './lib/store';
import { navOf } from './lib/surfaces';
import { useToast } from './lib/toast';
import { routeHash, VIEWS, type View } from './lib/views';
import type { HomeIntent } from './views/HomeView.vue';

const AssetInfoEdit = defineAsyncComponent(() => import('./views/AssetInfoEdit.vue'));
const AssistDock = defineAsyncComponent(() => import('./views/AssistDock.vue'));
const GalleryView = defineAsyncComponent(() => import('./views/GalleryView.vue'));
const GraceNotice = defineAsyncComponent(() => import('./views/GraceNotice.vue'));
const HelpView = defineAsyncComponent(() => import('./views/HelpView.vue'));
const HomeView = defineAsyncComponent(() => import('./views/HomeView.vue'));
const InstallGuide = defineAsyncComponent(() => import('./views/InstallGuide.vue'));
const InstallView = defineAsyncComponent(() => import('./views/InstallView.vue'));
const ModelsView = defineAsyncComponent(() => import('./views/ModelsView.vue'));
const NotifyAsk = defineAsyncComponent(() => import('./views/NotifyAsk.vue'));
const OwnerViewerTools = defineAsyncComponent(() => import('./views/OwnerViewerTools.vue'));
const SessionNotice = defineAsyncComponent(() => import('./views/SessionNotice.vue'));
const SettingsView = defineAsyncComponent(() => import('./views/SettingsView.vue'));
const UndoToast = defineAsyncComponent(() => import('./views/UndoToast.vue'));
const UpdateNotice = defineAsyncComponent(() => import('./views/UpdateNotice.vue'));
const VaultView = defineAsyncComponent(() => import('./views/VaultView.vue'));
const ViewerOverlay = defineAsyncComponent(() => import('./views/ViewerOverlay.vue'));
const WorkflowView = defineAsyncComponent(() => import('./views/WorkflowView.vue'));

const notifier = startNotify('owner');
provideGen(askAfterRun(ownerGen(), () => notifier.ask('generate')));
const gallery = ownerGallery();
provideGallery(gallery);
useOwnerAssist();

const views = VIEWS;
const wide = useMedia(SCREEN.desktop);
const sidebar = usePersisted('bitten-sidebar', 'open');
const sideCollapsed = computed({
  get: () => sidebar.value === 'rail',
  set: (v) => (sidebar.value = v ? 'rail' : 'open'),
});
// UI-009
watchEffect(() => (document.documentElement.dataset.nav = navMode(wide.value, sideCollapsed.value)));
// 첫 배치 후 폭 전환을 켜 초기 0→펼침 밀림 방지(GAL-001).
requestAnimationFrame(() => requestAnimationFrame(() => (document.documentElement.dataset.navMotion = '')));
const PARENT: Partial<Record<View, View>> = {
  models: 'settings',
  vault: 'gallery',
  install: 'settings',
  help: 'settings',
};
const nav = navOf('owner');
const router = createRouter();
const legacyRedirect = router.resolveLegacyHash(location.hash);
if (legacyRedirect) history.replaceState(history.state, '', legacyRedirect);
const cur = ref<View>(router.current().view);
const viewing = ref<string>();
const viewList = ref<'assets' | 'vault'>('assets');
const intent = ref<HomeIntent>();
const { state, start, reconnect } = useBitten();
const { inApp, busy: retrying, recover } = useHostRecovery(reconnect);

const go = (v: string) => {
  const next = (views as readonly string[]).includes(v) ? (v as View) : 'home';
  cur.value = next;
  router.navigate({ kind: next }, { replace: true });
};
const open = (id: string, list?: 'assets' | 'vault') => {
  if (list || !viewing.value) viewList.value = list ?? 'assets';
  viewing.value = id;
};
const closeViewer = () => (viewing.value = undefined);
watch(cur, closeViewer);
watch(cur, (v) => {
  intent.value = keepIntent(v, intent.value);
});
const toHome = (next: HomeIntent) => {
  viewing.value = undefined;
  intent.value = next;
  go('home');
};
const reuse = (prompt: string) => toHome({ kind: 'prompt', prompt });
const editFrom = (asset: string) => toHome({ kind: 'image', asset });
const promoted = (custom: string) => toHome({ kind: 'custom', custom });

// IX-17
const toTop = () => scrollTo({ top: 0, behavior: 'instant' });

const flow = useAssetFlow();
const resumeMove = async () => {
  const { photoActions } = await import('./lib/gallery-acts');
  return flow.resume(photoActions(gallery).move);
};
const toaster = useToast();
onMounted(() => {
  void import('./lib/dm-device').then((m) => m.warmOwnerDm());
  start();
  router.subscribe((route) => {
    cur.value = route.view;
  });
});
</script>
<template>
  <main class="shell" :class="{ wide }">
    <Transition name="v-rise">
      <BTile v-if="state.offline && cur !== 'settings' && cur !== 'models'" class="offline">
        <BIcon name="alert" />
        <p>{{ t('app.offline.message') }}<template v-if="!inApp"> · {{ t('app.offline.openApp') }}</template></p>
        <div class="offline-actions">
          <BPressButton v-if="inApp" variant="secondary" :loading="retrying" @click="recover(true)">{{ t('app.offline.restart') }}</BPressButton>
          <BPressButton variant="secondary" :loading="retrying" @click="recover()">{{ t('app.offline.retry') }}</BPressButton>
          <BPressButton variant="secondary" @click="go('settings')">{{ t('app.offline.settings') }}</BPressButton>
        </div>
      </BTile>
    </Transition>
    <Transition name="v-rise">
      <GraceNotice v-if="!state.offline && cur !== 'settings'" @renew="drillInto(routeHash('settings', PLAN_PAGE))" />
    </Transition>
    <Transition name="v-rise">
      <SessionNotice v-if="!state.offline" />
    </Transition>
    <Transition name="v-view" mode="out-in" @before-enter="toTop">
      <HomeView v-if="cur === 'home'" :key="JSON.stringify(intent ?? {})" :intent="intent" @open="open" />
      <GalleryView v-else-if="cur === 'gallery'" @open="open" @go="go" />
      <VaultView v-else-if="cur === 'vault'" @back="go('gallery')" @open="(a) => open(a.id, 'vault')" @unlocked="resumeMove" />
      <WorkflowView v-else-if="cur === 'workflow'" @promoted="promoted" @open="open($event)" />
      <ModelsView v-else-if="cur === 'models'" />
      <InstallView v-else-if="cur === 'install'" :steps="steps.list.value" :here="here" :checking="steps.checking.value" @vue:mounted="steps.recheck" @back="steps.back" @install="install" @recheck="steps.recheck" @confirm="steps.confirm" @copy="copyText" />
      <HelpView v-else-if="cur === 'help'" @back="go('settings')" />
      <SettingsView v-else />
    </Transition>
    <Transition name="v-rise">
      <UndoToast v-if="toaster.toast.value" :toast="toaster.toast.value" @act="toaster.act" @pause="toaster.pause" @resume="toaster.arm" />
    </Transition>
    <NotifyAsk />
    <BSideBar v-if="wide" v-model:collapsed="sideCollapsed" :items="nav" :current="PARENT[cur] ?? cur" :toggle-label="t('nav.sidebar.toggle')" @select="go" />
    <BGlassBar v-else-if="!dockTaken()" class="tab" :items="nav" :current="PARENT[cur] ?? cur" @select="go" />
    <Transition name="v-zoom">
      <ViewerOverlay v-if="viewing" :id="viewing" :items="state[viewList]" @close="closeViewer" @select="open" @reuse="reuse">
        <template #info="{ photo, done }"><AssetInfoEdit :asset="photo" @done="done" /></template>
        <template #more="{ photo, move }"><OwnerViewerTools :photo="photo" :move="move" @close="closeViewer" @input="editFrom" /></template>
      </ViewerOverlay>
    </Transition>
    <Transition name="v-drop">
      <UpdateNotice v-if="updateNotice.shown.value && guideFits(cur)" @reopen="update" @later="updateNotice.dismiss" />
      <InstallGuide v-else-if="guide.shown.value && guideFits(cur) && !!state.health?.engines.length" :status="installStatus" :role="here.role" @act="run" @close="guide.dismiss" />
    </Transition>
    <AssistDock v-if="!state.offline && !viewing" @use="reuse" />
    <BTooltip />
  </main>
</template>
<style scoped>
.shell{--shell-fab:0px;--shell-content:1056px}
/* 도우미 단추가 내용을 덮지 않게: 휴대폰은 아래, 넓은 화면은 오른쪽 여백 확보. 넓은 내용을 청한 화면(data-wide-content)은 폭을 넓힌다. */
.shell.wide:has([data-wide-content]){--shell-content:1440px}
.shell.wide:has(.fd){--shell-gutter-r:calc(var(--fab-size) + 32px)}
@media (max-width:767px){.shell{--shell-fab:var(--fab-clear)}}
.shell{min-height:100dvh;padding:calc(var(--shell-top) + var(--notice-h)) var(--pad-screen) calc(var(--shell-bottom) + var(--shell-fab));max-width:1120px;margin:0 auto;box-sizing:border-box}
.tab{position:fixed;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto;z-index:5}
.tab{transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out)}
main:has([data-covers-dock]) .tab,main:has([data-covers-dock]) :deep(.fd .launch){opacity:0;transform:translateY(16px);pointer-events:none;visibility:hidden}
.offline{display:flex;flex-wrap:wrap;gap:10px;align-items:center;color:var(--danger);margin:0 0 12px}
.offline p{margin:0;flex:1;min-width:160px;font-size:var(--fs-footnote)}
.offline-actions{display:flex;gap:8px}
:deep(.view > .head){display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin:8px 4px 16px;min-height:var(--touch)}
:deep(.view h1){font-size:var(--fs-display);font-weight:800;letter-spacing:var(--track-display);line-height:1.05;margin:0}
@media (min-width:768px){.shell{padding-left:32px;padding-right:32px}}
.shell:has([data-full-bleed]){max-width:none;padding-bottom:0}
.shell.wide{max-width:none;margin:0;padding-left:calc(var(--side-w) + max(32px,calc((100% - var(--side-w) - var(--shell-content)) / 2)));padding-right:max(var(--shell-gutter-r,32px),calc((100% - var(--side-w) - var(--shell-content)) / 2))}
.shell.wide:has([data-full-bleed]){padding-left:calc(var(--side-w) + 32px);padding-right:32px;padding-bottom:0}
</style>
