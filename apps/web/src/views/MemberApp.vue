<script setup lang="ts">
import { BBentoGrid, BEmpty, BGlassBar, BMark, BPressButton, BSearch, BSideBar, BTile, navMode, t } from '@bitten/ui';
import { computed, nextTick, onMounted, ref, watchEffect } from 'vue';
import { useMemberAssist } from '../lib/assist';
import { dockTaken } from '../lib/dock';
import { provideGallery } from '../lib/gallery-port';
import { provideGen } from '../lib/gen-port';
import { guestInstall } from '../lib/install/core';
import type { InstallAct } from '../lib/install/status';
import { SCREEN, useMedia } from '../lib/media';
import { memberGallery, memberPhotos } from '../lib/member-gallery';
import { memberGen } from '../lib/member-gen';
import { passkeySupported } from '../lib/member-passkey';
import { screenOf } from '../lib/member-session';
import { type MemberSetting, memberSettings } from '../lib/member-settings';
import { useSettingsSearch } from '../lib/settings-search';
import { navOf, sectionsOf, type Tab } from '../lib/surfaces';
import { useToast } from '../lib/toast';
import { useMemberSession } from '../lib/use-member-session';
import AccountPanel from './AccountPanel.vue';
import AssistDock from './AssistDock.vue';
import GalleryView from './GalleryView.vue';
import HomeView, { type HomeIntent } from './HomeView.vue';
import InstallGuide from './InstallGuide.vue';
import InstallPanel from './InstallPanel.vue';
import JoinPanel from './JoinPanel.vue';
import LeavePanel from './LeavePanel.vue';
import LookSettings from './LookSettings.vue';
import UndoToast from './UndoToast.vue';
import ViewerOverlay from './ViewerOverlay.vue';
import WelcomePanel from './WelcomePanel.vue';

/** SHARE-001·003 참여자 앱(그리기만). 탭·칸은 surfaces 표, 갈래·호출은 useMemberSession. 제공자 화면(App)과 섞지 않는다. */
const {
  step,
  busy,
  name,
  room: host,
  workflows,
  jobs,
  engines,
  recovery,
  join,
  signin,
  toSignin,
  toWelcome,
  acceptInvite,
  signout,
  leave,
  runWith,
  runError,
  retry,
  passkey,
  link,
  linked,
} = useMemberSession();
const canPasskey = passkeySupported();
const phase = computed(() => step.value.phase);
const screen = computed(() => screenOf(phase.value));
const notice = computed(() => step.value.notice && t(step.value.notice));

// SHARE-003: 탭 목록 정본은 surfaces 표(역할별).
const nav = navOf('member');
const TABS: readonly Tab[] = ['home', 'gallery', 'workflow', 'settings'];
const tabFromHash = (): Tab => {
  const h = location.hash.slice(1).split('/')[0] as Tab;
  return TABS.includes(h) ? h : 'home';
};
const tab = ref<Tab>(tabFromHash());
// ASSIST-001: 방장이 켠 도우미를 참여자 길로. 「홈에서 쓰기」는 참여자 홈 프롬프트로.
useMemberAssist();
const intent = ref<HomeIntent>();
const reuse = (prompt: string) => {
  intent.value = { kind: 'prompt', prompt };
  tab.value = 'home';
};
const wide = useMedia(SCREEN.desktop);
const sideCollapsed = ref(false);
// UI-009: 배치 정본은 html[data-nav] 하나(사이드바 폭 토큰 --side-w 활성화).
watchEffect(() => (document.documentElement.dataset.nav = navMode(wide.value, sideCollapsed.value)));
const toaster = useToast();
const { installStatus, guide, here, steps, run, startInstall } = guestInstall;
onMounted(startInstall);
const installAnchor = ref<HTMLElement>();
/** 참여자는 방장 PC 4단계 마법사가 없으므로 '안내 보기(steps)' 시 설정 탭의 앱 설치 카드로 부드럽게 스크롤한다. */
const actInstall = (act: InstallAct) => {
  if (act === 'steps') {
    guide.close();
    tab.value = 'settings';
    void nextTick(() => {
      installAnchor.value?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    return;
  }
  run(act);
};
const has = (section: 'personal' | 'shared') => sectionsOf('member', tab.value).some((s) => s.section === section);
/** 홈·갤러리·뷰어는 방장과 같은 화면: 데이터만 참여자 포트로(SHARE-003·GAL-001 5). 내 그림은 한 번만 푼다. */
const mine = memberPhotos(jobs);
const gallery = memberGallery({ jobs, room: host, list: mine });
provideGallery(gallery);
const viewing = ref<string>();
const go = (view: string) => {
  if (TABS.includes(view as Tab)) tab.value = view as Tab;
};
provideGen(
  memberGen({
    gallery,
    jobs,
    engines,
    room: host,
    loaded: computed(() => phase.value === 'in'),
    workflows,
    runError,
    run: runWith,
  }),
);
// UI-002 찾기: 방장 설정과 같은 엔진. 찾는 중에는 맞는 칸만 남긴다(차례는 그대로).
const { query, searching, hits } = useSettingsSearch(() => memberSettings(canPasskey));
const shows = (id: MemberSetting) => !searching.value || hits.value.includes(id);
const use = () => {
  tab.value = 'home';
};
</script>
<template>
  <main class="member" :class="{ wide }">
    <!-- 들어가기 화면: 앱 마크·이름을 위에 두고 좁은 카드 하나(로그인 화면의 업계 꼴). -->
    <section v-if="screen === 'account' || screen === 'gate'" class="gate">
      <header><BMark :size="52" wordmark="stack" /></header>
      <BBentoGrid>
        <AccountPanel v-if="phase === 'invite' || phase === 'signin'" :mode="phase === 'invite' ? 'create' : 'signin'" :host="host" :recovery="recovery" :busy="busy" :passkey="canPasskey" :notice="notice" :retry-at="step.retryAt" @create="join" @signin="signin" @passkey="passkey" @first="toWelcome" />
        <WelcomePanel v-else-if="phase === 'welcome'" :host="host" :busy="busy" :passkey="canPasskey" :notice="notice" @code="acceptInvite" @signin="toSignin" @passkey="passkey" />
        <JoinPanel v-else-if="phase === 'expired' || phase === 'offline'" :state="phase" :host="host" :busy="busy" :passkey="canPasskey" :notice="notice" @retry="retry" @passkey="passkey" @signin="toSignin" />
      </BBentoGrid>
    </section>
    <template v-else-if="screen === 'app'">
      <InstallGuide v-if="guide.shown.value" :status="installStatus" :role="here.role" @act="actInstall" @close="guide.dismiss" />
      <UndoToast v-if="toaster.toast.value" :message="toaster.toast.value.message" :undoable="!!toaster.toast.value.undo" @undo="toaster.undo" @pause="toaster.pause" @resume="toaster.arm" />
      <HomeView v-if="tab === 'home' && has('personal')" :intent="intent" @open="tab = 'gallery'" />
      <GalleryView v-else-if="tab === 'gallery' && has('personal')" @open="(id) => (viewing = id)" @go="go" />
      <section v-else-if="tab === 'workflow' && has('shared')" class="view">
        <header class="head"><h1>{{ t('share.mine.shared', { host }) }}</h1></header>
        <BEmpty v-if="!workflows.length" icon="workflow" size="inline">{{ t('share.mine.noWorkflow', { host }) }}</BEmpty>
        <BBentoGrid v-else>
          <BTile v-for="w in workflows" :key="w.id" :span="4" :label="w.name">
            <BPressButton variant="secondary" @click="use">{{ t('share.mine.use') }}</BPressButton>
          </BTile>
        </BBentoGrid>
      </section>
      <section v-else-if="tab === 'settings' && has('personal')" class="view">
        <header class="head"><h1 class="b-tab-title">{{ t('nav.settings.label') }}</h1></header>
        <BSearch v-model="query" class="find" :label="t('settings.search.label')" :placeholder="t('settings.search.label')" />
        <p v-if="searching && !hits.length" class="b-meta none" role="status">{{ t('settings.search.none', { query: query.trim() }) }}</p>
        <BBentoGrid>
          <BTile v-if="shows('me')" :span="4" :label="t('share.mine.me')">{{ name }}</BTile>
          <LookSettings v-if="shows('look')" />
          <div v-if="shows('install')" ref="installAnchor" class="install-anchor">
            <InstallPanel single :status="installStatus" :here="here" :progress="steps.progress.value" :folded="steps.folded.value" @act="actInstall" @fold="steps.fold" @check="steps.recheck" />
          </div>
          <!-- SHARE-012 8: 받은 쪽도 자기 PC가 있으면 되돌려 초대한다(관계는 각 PC가 따로 허락). -->
          <BTile v-if="shows('giveBack')" :span="4" :label="t('share.giveBack.label')">
            <p class="b-meta">{{ t('share.giveBack.note') }}</p>
            <p class="b-meta">{{ t('share.giveBack.how') }}</p>
          </BTile>
          <BTile v-if="canPasskey && shows('passkey')" :span="4" :label="t('share.mine.passkeyAdd')">
            <p class="b-meta">{{ linked ? t('share.mine.passkeyAdded') : t('share.mine.passkeyNote') }}</p>
            <BPressButton v-if="!linked" variant="secondary" :loading="busy" @click="link">{{ t('share.mine.passkeyAdd') }}</BPressButton>
          </BTile>
          <BTile v-if="shows('signout')" :span="4" :label="t('share.account.signout')">
            <p class="b-meta">{{ t('share.account.signoutNote') }}</p>
            <BPressButton variant="secondary" :loading="busy" @click="signout">{{ t('share.account.signout') }}</BPressButton>
          </BTile>
          <!-- SHARE-007 4: 「내 그림 받기」는 내 그림 탭에서 한 장씩 받는다(봉인본 일괄 받기는 SHARE-008). -->
          <LeavePanel v-if="shows('leave')" :host="host" :busy="busy" :notice="notice" @download="tab = 'gallery'" @leave="leave" />
        </BBentoGrid>
      </section>
      <ViewerOverlay v-if="viewing" :id="viewing" :items="gallery.photos.value" @close="viewing = undefined" @select="(id) => (viewing = id)" @reuse="(p) => ((viewing = undefined), reuse(p))" />
      <AssistDock @use="reuse" />
      <BSideBar v-if="wide" v-model:collapsed="sideCollapsed" :items="nav" :current="tab" :toggle-label="t('nav.sidebar.toggle')" @select="(id: string) => (tab = id as Tab)" />
      <BGlassBar v-else-if="!dockTaken()" class="tab" :items="nav" :current="tab" @select="(id: string) => (tab = id as Tab)" />
    </template>
  </main>
</template>
<style scoped>
.member{min-height:100dvh;padding:calc(var(--shell-top) + var(--notice-h) + 8px) var(--pad-screen) var(--shell-bottom);max-width:720px;margin:0 auto;box-sizing:border-box}
.member.wide{max-width:none;margin:0;padding-left:calc(var(--side-w) + max(32px,calc((100% - var(--side-w) - 720px) / 2)));padding-right:max(32px,calc((100% - var(--side-w) - 720px) / 2))}
.gate{min-height:calc(100dvh - var(--shell-top) - var(--shell-bottom));display:grid;align-content:center;gap:24px;max-width:440px;margin:0 auto}
.head{margin:8px 4px 16px}
h1{font-size:var(--fs-display);font-weight:800;letter-spacing:var(--track-display);line-height:1.05;margin:0;overflow-wrap:anywhere}
.b-meta{margin:0 4px 12px}
.find{margin:0 0 16px}
.none{text-align:center}
.install-anchor{grid-column:1 / -1;display:grid}
.run{display:grid;gap:var(--gap-tile)}
.tab{position:fixed;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto;z-index:5}
</style>
