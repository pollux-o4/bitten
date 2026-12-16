<script setup lang="ts">
import { BGlassBar, BIcon, BPressButton, BSideBar, BTile, BTooltip, type NavItem, navMode, t } from '@bitten/ui';
import { computed, onMounted, ref, watch, watchEffect } from 'vue';
import { useAssetFlow } from './lib/asset-flow';
import { useOwnerAssist } from './lib/assist-owner';
import { useHostRecovery } from './lib/desktop';
import { warmOwnerDm } from './lib/dm-device';
import { dockTaken } from './lib/dock';
import { photoActions } from './lib/gallery-acts';
import { provideGallery } from './lib/gallery-port';
import { provideGen } from './lib/gen-port';
import { keepIntent } from './lib/home-intent';
import { copyText, guide, here, install, installStatus, run, steps } from './lib/install';
import { guideFits } from './lib/install/guide';
import { SCREEN, useMedia } from './lib/media';
import { drillInto } from './lib/nav';
import { ownerGallery } from './lib/owner-gallery';
import { ownerGen } from './lib/owner-gen';
import { usePersisted } from './lib/persisted';
import { PLAN_PAGE } from './lib/plan';
import { useBitten } from './lib/store';
import { navOf } from './lib/surfaces';
import { useToast } from './lib/toast';
import { parseRoute, routeHash, VIEWS, type View } from './lib/views';
import AssetInfoEdit from './views/AssetInfoEdit.vue';
import AssistDock from './views/AssistDock.vue';
import GalleryView from './views/GalleryView.vue';
import GraceNotice from './views/GraceNotice.vue';
import HelpView from './views/HelpView.vue';
import HomeView, { type HomeIntent } from './views/HomeView.vue';
import InstallGuide from './views/InstallGuide.vue';
import InstallView from './views/InstallView.vue';
import ModelsView from './views/ModelsView.vue';
import OwnerViewerTools from './views/OwnerViewerTools.vue';
import SettingsView from './views/SettingsView.vue';
import ToolButton from './views/ToolButton.vue';
import UndoToast from './views/UndoToast.vue';
import VaultView from './views/VaultView.vue';
import ViewerOverlay from './views/ViewerOverlay.vue';
import WorkflowView from './views/WorkflowView.vue';

provideGen(ownerGen());
const gallery = ownerGallery();
provideGallery(gallery);
useOwnerAssist(); // AssistDock(공용)이 방장 길로 붙는다.

const views = VIEWS;
/** 넓은 화면은 왼쪽 사이드바, 좁은 화면은 아래 유리 탭 바(같은 목록 nav). 접힘은 이 기기에 남긴다. */
const wide = useMedia(SCREEN.desktop);
const sidebar = usePersisted('bitten-sidebar', 'open');
const sideCollapsed = computed({
  get: () => sidebar.value === 'rail',
  set: (v) => (sidebar.value = v ? 'rail' : 'open'),
});
// UI-009: 배치 정본은 html[data-nav] 하나. 자리 토큰(--side-w·--dock)은 tokens/nav.css가 여기서 바꾼다.
watchEffect(() => (document.documentElement.dataset.nav = navMode(wide.value, sideCollapsed.value)));
// 첫 배치가 그려진 뒤에만 폭 전환을 켠다: 켜자마자 0에서 펼쳐지며 화면 전체가 밀리지 않게(GAL-001 흔들림 0).
requestAnimationFrame(() => requestAnimationFrame(() => (document.documentElement.dataset.navMotion = '')));
/** 탭이 없는 아래 단계 화면 → 탭 바에서 켜 둘 위 탭. */
const PARENT: Partial<Record<View, View>> = {
  models: 'settings',
  vault: 'gallery',
  install: 'settings',
  help: 'settings',
};
// 유리 탭 바: 커스텀 SVG 선 아이콘만 표시하고, label은 aria-label·도움말 풍선으로 접근성을 유지한다.
// SHARE-003: 탭 목록 정본은 surfaces 표(역할별).
const nav = navOf('owner');
// ADR-0003: 편집 탭은 없다. 편집은 홈 커스텀(사용자가 워크플로에서 승격한 것)으로 한다.
const fromHash = (): View => parseRoute(location.hash).view;
const cur = ref<View>(fromHash());
const viewing = ref<string>();
/** 뷰어가 넘겨 볼 목록: 연 곳(갤러리·비밀 폴더). store의 목록을 그대로 봐서 옮기면 바로 빠진다. */
const viewList = ref<'assets' | 'vault'>('assets');
/** 홈을 여는 이유(SSoT, 하나만): 프롬프트 다시 쓰기 · 결과를 이미지로 편집 · 막 승격한 커스텀 설정. */
const intent = ref<HomeIntent>();
const { state, start, reconnect } = useBitten();
const { inApp, busy: retrying, recover } = useHostRecovery(reconnect);

const go = (v: string) => {
  const next = (views as readonly string[]).includes(v) ? (v as View) : 'home';
  cur.value = next;
  if (location.hash === `#${next}`) return;
  history.replaceState(null, '', `#${next}`);
  // 탭을 다시 누르면 그 탭의 맨 위(목록)로: 화면 안 항목(#workflow/<id>)도 주소를 따라 닫힌다.
  dispatchEvent(new HashChangeEvent('hashchange'));
};
const open = (id: string, list?: 'assets' | 'vault') => {
  if (list || !viewing.value) viewList.value = list ?? 'assets';
  viewing.value = id;
};
const closeViewer = () => (viewing.value = undefined);
/** 뷰어는 연 화면에 속한다: 다른 화면으로 가면 닫는다(뷰어가 새 화면을 가리지 않게). */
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
/** 뷰어 → 이 결과를 이미지 옵션이 있는 커스텀에 넣어 홈을 연다(CUS-001). */
const editFrom = (asset: string) => toHome({ kind: 'image', asset });
/** 워크플로 → 커스텀으로 승격하면 홈 커스텀에서 옵션을 고른다. */
const promoted = (custom: string) => toHome({ kind: 'custom', custom });

/** 새 화면은 맨 위에서 시작한다(IX-17). 옛 화면이 사라진 뒤에 올려, 떠나는 화면이 튀어 보이지 않게. */
const toTop = () => scrollTo({ top: 0, behavior: 'instant' });

// 토스트·되돌리기·비밀 폴더 열기는 사진 동작 흐름 하나가 맡는다(포인터·포커스가 머무는 동안 멈춤, IX-06).
const flow = useAssetFlow();
/** 잠긴 비밀 폴더를 연 뒤 기다리던 이동을 같은 흐름(알림·되돌리기)으로 마저 한다. */
const resumeMove = () => flow.resume(photoActions(gallery).move);
const toaster = useToast();
onMounted(() => {
  // SHARE-011 6: 방장 기기 메시지 열쇠를 미리 등록(함께 쓰기가 꺼져 있으면 host가 거절, 무시).
  void warmOwnerDm();
  start();
  addEventListener('hashchange', () => {
    cur.value = fromHash();
  });
});
</script>
<template>
  <main class="shell" :class="{ wide }">
    <Transition name="v-rise">
      <BTile v-if="state.offline && cur !== 'settings' && cur !== 'models'" class="offline" role="alert">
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
      <UndoToast v-if="toaster.toast.value" :message="toaster.toast.value.message" :undoable="!!toaster.toast.value.undo" @undo="toaster.undo" @pause="toaster.pause" @resume="toaster.arm" />
    </Transition>
    <BSideBar v-if="wide" v-model:collapsed="sideCollapsed" :items="nav" :current="PARENT[cur] ?? cur" :toggle-label="t('nav.sidebar.toggle')" @select="go" />
    <BGlassBar v-else-if="!dockTaken()" class="tab" :items="nav" :current="PARENT[cur] ?? cur" @select="go" />
    <Transition name="v-zoom">
      <ViewerOverlay v-if="viewing" :id="viewing" :items="state[viewList]" @close="closeViewer" @select="open" @reuse="reuse">
        <template #info="{ photo }"><AssetInfoEdit :asset="photo" /></template>
        <template #continue="{ photo }"><ToolButton icon="photos" :label="t('gallery.input.use')" @click="editFrom(photo.id)" /></template>
        <template #tools="{ photo, move }"><OwnerViewerTools :photo="photo" :move="move" @close="closeViewer" /></template>
      </ViewerOverlay>
    </Transition>
    <Transition name="v-drop">
      <InstallGuide v-if="guide.shown.value && guideFits(cur) && !!state.health?.engines.length" :status="installStatus" :role="here.role" @act="run" @close="guide.dismiss" />
    </Transition>
    <AssistDock v-if="!state.offline && !viewing" @use="reuse" />
    <BTooltip />
  </main>
</template>
<style scoped>
/* 휴대폰: 도우미 단추가 탭 바 위에 떠 있으니 스크롤 끝 내용이 가려지지 않게 --fab-clear만큼 비운다. */
.shell{--shell-fab:0px}
@media (max-width:767px){.shell{--shell-fab:var(--fab-clear)}}
.shell{min-height:100dvh;padding:calc(var(--shell-top) + var(--notice-h)) var(--pad-screen) calc(var(--shell-bottom) + var(--shell-fab));max-width:1120px;margin:0 auto;box-sizing:border-box}
.tab{position:fixed;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto;z-index:5}
/* 고르기 작업 바가 탭 바 자리를 대신하는 동안 탭 바는 물러난다. */
.tab{transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out)}
main:has([data-covers-dock]) .tab,main:has([data-covers-dock]) :deep(.fd .launch){opacity:0;transform:translateY(16px);pointer-events:none;visibility:hidden}
/* 홈의 실패 타일과 같은 문법: 타일 + 경고 아이콘 + 위험색(DESIGN.md §5). */
.offline{display:flex;flex-wrap:wrap;gap:10px;align-items:center;color:var(--danger);margin:0 0 12px}
.offline p{margin:0;flex:1;min-width:160px;font-size:var(--fs-footnote)}
.offline-actions{display:flex;gap:8px}
:deep(.view > .head){display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin:8px 4px 16px;min-height:var(--touch)}
:deep(.view h1){font-size:var(--fs-display);font-weight:800;letter-spacing:var(--track-display);line-height:1.05;margin:0}
@media (min-width:768px){.shell{padding-left:32px;padding-right:32px}}
/* 캔버스 화면(data-full-bleed)은 폭 제한 없이 화면 아래 끝까지 채우고, 탭 바 자리는 그 화면이 스스로 피한다. */
.shell:has([data-full-bleed]){max-width:none;padding-bottom:0}
/* 넓은 화면: 사이드바 폭(--side-w)만큼 비켜서고, 남은 폭 안에서 읽기 폭(1120px)으로 가운데 정렬. */
.shell.wide{max-width:none;margin:0;padding-left:calc(var(--side-w) + max(32px,calc((100% - var(--side-w) - 1056px) / 2)));padding-right:max(32px,calc((100% - var(--side-w) - 1056px) / 2))}
.shell.wide:has([data-full-bleed]){padding-left:calc(var(--side-w) + 32px);padding-right:32px;padding-bottom:0}
</style>
