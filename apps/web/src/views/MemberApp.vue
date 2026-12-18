<script setup lang="ts">
import { BBentoGrid, BEmpty, BGlassBar, BMark, BPressButton, BSearch, BSideBar, BTile, navMode, t } from '@bitten/ui';
import { computed, nextTick, onMounted, ref, watch, watchEffect } from 'vue';
import { useMemberAssist } from '../lib/assist';
import { dockTaken } from '../lib/dock';
import { followRoute } from '../lib/follow-route';
import { provideGallery } from '../lib/gallery-port';
import { askAfterRun, provideGen } from '../lib/gen-port';
import { guestInstall } from '../lib/install/core';
import type { InstallAct } from '../lib/install/status';
import { SCREEN, useMedia } from '../lib/media';
import { memberGallery, memberPhotos } from '../lib/member-gallery';
import { memberGen } from '../lib/member-gen';
import { passkeySupported } from '../lib/member-passkey';
import { screenOf } from '../lib/member-session';
import { type MemberSetting, memberSettings } from '../lib/member-settings';
import { startNotify } from '../lib/notify/app';
import { createRouter } from '../lib/router';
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
import MemberGrubSettings from './MemberGrubSettings.vue';
import MemberWorkerSettings from './MemberWorkerSettings.vue';
import NotifyAsk from './NotifyAsk.vue';
import NotifySettings from './settings/NotifySettings.vue';
import UndoToast from './UndoToast.vue';
import UpdateNotice from './UpdateNotice.vue';
import ViewerOverlay from './ViewerOverlay.vue';
import WelcomePanel from './WelcomePanel.vue';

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

const router = createRouter();
const nav = navOf('member');
const TABS: readonly Tab[] = ['home', 'gallery', 'workflow', 'settings'];
const tabFromRoute = (): Tab => {
  const v = router.current().view as Tab;
  return TABS.includes(v) ? v : 'home';
};
const tab = ref<Tab>('home');
followRoute(router, () => (tab.value = tabFromRoute()));
tab.value = tabFromRoute();
useMemberAssist();
const intent = ref<HomeIntent>();
const reuse = (prompt: string) => {
  intent.value = { kind: 'prompt', prompt };
  tab.value = 'home';
};
const wide = useMedia(SCREEN.desktop);
const sideCollapsed = ref(false);
watchEffect(() => (document.documentElement.dataset.nav = navMode(wide.value, sideCollapsed.value)));
const toaster = useToast();
const { installStatus, guide, here, steps, run, startInstall, checkUpdate, updateChecking, updateNotice, update } =
  guestInstall;
onMounted(startInstall);
const installAnchor = ref<HTMLElement>();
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
const mine = memberPhotos(jobs);
const gallery = memberGallery({ jobs, room: host, list: mine });
provideGallery(gallery);
const viewing = ref<string>();
const go = (view: string) => {
  if (TABS.includes(view as Tab)) tab.value = view as Tab;
};
const notifier = startNotify('member');
// NOTI-002 2: 초대로 막 들어온 순간에 한 번 묻는다(로그인으로 들어온 것은 아님).
watch(phase, (now, before) => {
  if (now === 'in' && (before === 'invite' || before === 'welcome')) void notifier.ask('invite');
});
provideGen(
  askAfterRun(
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
    () => notifier.ask('generate'),
  ),
);
const { query, searching, hits } = useSettingsSearch(() => memberSettings(canPasskey));
const shows = (id: MemberSetting) => !searching.value || hits.value.includes(id);
const use = () => {
  tab.value = 'home';
};
</script>
<template>
  <main class="member" :class="{ wide }">
    <section v-if="screen === 'account' || screen === 'gate'" class="gate">
      <header><BMark :size="52" wordmark="stack" /></header>
      <BBentoGrid>
        <AccountPanel v-if="phase === 'invite' || phase === 'signin'" :mode="phase === 'invite' ? 'create' : 'signin'" :host="host" :recovery="recovery" :busy="busy" :passkey="canPasskey" :notice="notice" :retry-at="step.retryAt" @create="join" @signin="signin" @passkey="passkey" @first="toWelcome" />
        <WelcomePanel v-else-if="phase === 'welcome'" :host="host" :busy="busy" :passkey="canPasskey" :notice="notice" @code="acceptInvite" @signin="toSignin" @passkey="passkey" />
        <JoinPanel v-else-if="phase === 'expired' || phase === 'offline'" :state="phase" :host="host" :busy="busy" :passkey="canPasskey" :notice="notice" @retry="retry" @passkey="passkey" @signin="toSignin" />
      </BBentoGrid>
    </section>
    <template v-else-if="screen === 'app'">
      <UpdateNotice v-if="updateNotice.shown.value" @reopen="update" @later="updateNotice.dismiss" />
      <InstallGuide v-else-if="guide.shown.value" :status="installStatus" :role="here.role" @act="actInstall" @close="guide.dismiss" />
      <NotifyAsk />
      <UndoToast v-if="toaster.toast.value" :toast="toaster.toast.value" @act="toaster.act" @pause="toaster.pause" @resume="toaster.arm" />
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
        <BSearch v-model="query" class="find" :label="t('settings.search.label')" :placeholder="t('settings.search.label')" />
        <p v-if="searching && !hits.length" class="b-meta none">{{ t('settings.search.none', { query: query.trim() }) }}</p>
        <BBentoGrid>
          <BTile v-if="shows('me')" :span="4" :label="t('share.mine.me')">{{ name }}</BTile>
          <LookSettings v-if="shows('look')" />
          <MemberGrubSettings v-if="shows('grub')" />
          <NotifySettings v-if="shows('notify')" />
          <div v-if="shows('install')" ref="installAnchor" class="install-anchor">
            <InstallPanel single :status="installStatus" :here="here" :progress="steps.progress.value" :folded="steps.folded.value" @act="actInstall" @fold="steps.fold" @check="steps.recheck" :updating="updateChecking" @check-update="checkUpdate" />
          </div>
          <BTile v-if="shows('giveBack')" :span="4" :label="t('share.giveBack.label')">
            <p class="b-meta">{{ t('share.giveBack.note') }}</p>
            <p class="b-meta">{{ t('share.giveBack.how') }}</p>
          </BTile>
          <MemberWorkerSettings v-if="shows('giveBack')" />
          <BTile v-if="canPasskey && shows('passkey')" :span="4" :label="t('share.mine.passkeyAdd')">
            <p class="b-meta">{{ linked ? t('share.mine.passkeyAdded') : t('share.mine.passkeyNote') }}</p>
            <BPressButton v-if="!linked" variant="secondary" :loading="busy" @click="link">{{ t('share.mine.passkeyAdd') }}</BPressButton>
          </BTile>
          <BTile v-if="shows('signout')" :span="4" :label="t('share.account.signout')">
            <p class="b-meta">{{ t('share.account.signoutNote') }}</p>
            <BPressButton variant="secondary" :loading="busy" @click="signout">{{ t('share.account.signout') }}</BPressButton>
          </BTile>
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
