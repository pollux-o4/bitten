<script setup lang="ts">
import { BBentoGrid, BEmpty, BGlassBar, BMediaTile, BPressButton, BTile, BWell, type NavItem, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { passkeySupported } from '../lib/member-passkey';
import { hostName, memberApi } from '../lib/share-api';
import { navOf, sectionsOf, type Tab } from '../lib/surfaces';
import { useMemberSession } from '../lib/use-member-session';
import AccountPanel from './AccountPanel.vue';
import JoinPanel from './JoinPanel.vue';

/** SHARE-001·003 참여자 앱(그리기만). 탭·칸은 surfaces 표, 갈래·호출은 useMemberSession. 제공자 화면(App)과 섞지 않는다. */
const host = hostName();
const {
  step,
  busy,
  name,
  workflows,
  values,
  jobs,
  recovery,
  join,
  signin,
  toSignin,
  signout,
  make,
  retry,
  passkey,
  link,
  linked,
} = useMemberSession();
const canPasskey = passkeySupported();
const phase = computed(() => step.value.phase);
const gate = computed(() => (phase.value === 'expired' || phase.value === 'offline' ? phase.value : undefined));
const notice = computed(() => step.value.notice && t(step.value.notice));

// SHARE-003: 탭 목록 정본은 surfaces 표(역할별).
const nav = navOf('owner');
const tab = ref<Tab>('home');
const has = (section: 'personal' | 'shared') => sectionsOf('member', tab.value).some((s) => s.section === section);
/** 워크플로 탭에서 고른 것을 홈 맨 앞에 둔다(한 곳에서 만들기). */
const picked = ref<string>();
const ordered = computed(() =>
  [...workflows.value].sort((a, b) => Number(b.id === picked.value) - Number(a.id === picked.value)),
);
const use = (id: string) => {
  picked.value = id;
  tab.value = 'home';
};
</script>
<template>
  <main class="member">
    <BBentoGrid v-if="phase === 'invite' || phase === 'signin'" class="gate">
      <AccountPanel :mode="phase === 'invite' ? 'create' : 'signin'" :host="host" :recovery="recovery" :busy="busy" :passkey="canPasskey" :notice="notice" :retry-at="step.retryAt" @create="join" @signin="signin" @passkey="passkey" />
    </BBentoGrid>
    <BBentoGrid v-else-if="gate" class="gate">
      <JoinPanel :state="gate" :host="host" :busy="busy" :passkey="canPasskey" :notice="notice" @retry="retry" @passkey="passkey" @signin="toSignin" />
    </BBentoGrid>
    <template v-else-if="phase === 'in'">
      <section v-if="tab === 'home' && has('personal')" class="view">
        <header class="head"><h1>{{ t('share.mine.hello', { name }) }}</h1></header>
        <BEmpty v-if="!workflows.length" icon="workflow" size="inline">{{ t('share.mine.noWorkflow', { host }) }}</BEmpty>
        <BBentoGrid v-else>
          <BTile v-for="w in ordered" :key="w.id" :span="4" :label="w.name">
            <form class="run" @submit.prevent="make(w)">
              <BWell v-for="k in w.exposed" :key="k" v-model="values[w.id]![k]!" :label="k" :rows="2" :placeholder="k" />
              <BPressButton variant="primary" :loading="busy" @click="make(w)">{{ t('share.mine.make') }}</BPressButton>
            </form>
          </BTile>
          <p v-if="step.notice" class="b-meta" role="alert">{{ t(step.notice) }}</p>
        </BBentoGrid>
      </section>
      <section v-else-if="tab === 'gallery' && has('personal')" class="view">
        <header class="head"><h1>{{ t('share.mine.title') }}</h1></header>
        <p class="b-meta">{{ t('share.mine.room', { host }) }}</p>
        <BEmpty v-if="!jobs.length" icon="photos" size="inline">{{ t('share.mine.none') }}</BEmpty>
        <BBentoGrid v-else>
          <template v-for="j in jobs" :key="j.id">
            <BMediaTile v-for="a in j.assetIds" :key="a" :src="memberApi.fileUrl(a)" :alt="j.prompt || t('share.mine.title')" :span="2" />
            <BTile v-if="!j.assetIds.length" :span="2" role="status">{{ t(j.status === 'failed' ? 'share.mine.failed' : 'share.mine.waiting') }}</BTile>
          </template>
        </BBentoGrid>
      </section>
      <section v-else-if="tab === 'workflow' && has('shared')" class="view">
        <header class="head"><h1>{{ t('share.mine.shared', { host }) }}</h1></header>
        <BEmpty v-if="!workflows.length" icon="workflow" size="inline">{{ t('share.mine.noWorkflow', { host }) }}</BEmpty>
        <BBentoGrid v-else>
          <BTile v-for="w in workflows" :key="w.id" :span="4" :label="w.name">
            <BPressButton variant="secondary" @click="use(w.id)">{{ t('share.mine.use') }}</BPressButton>
          </BTile>
        </BBentoGrid>
      </section>
      <section v-else-if="tab === 'settings' && has('personal')" class="view">
        <header class="head"><h1>{{ t('nav.settings.label') }}</h1></header>
        <BBentoGrid>
          <BTile :span="4" :label="t('share.mine.me')">{{ name }}</BTile>
          <BTile v-if="canPasskey" :span="4" :label="t('share.mine.passkeyAdd')">
            <p class="b-meta">{{ linked ? t('share.mine.passkeyAdded') : t('share.mine.passkeyNote') }}</p>
            <BPressButton v-if="!linked" variant="secondary" :loading="busy" @click="link">{{ t('share.mine.passkeyAdd') }}</BPressButton>
          </BTile>
          <BTile :span="4" :label="t('share.account.signout')">
            <p class="b-meta">{{ t('share.account.signoutNote') }}</p>
            <BPressButton variant="secondary" :loading="busy" @click="signout">{{ t('share.account.signout') }}</BPressButton>
          </BTile>
        </BBentoGrid>
      </section>
      <BGlassBar class="tab" :items="nav" :current="tab" @select="(id: string) => (tab = id as Tab)" />
    </template>
  </main>
</template>
<style scoped>
.member{min-height:100dvh;padding:calc(var(--shell-top) + 8px) var(--pad-screen) var(--shell-bottom);max-width:720px;margin:0 auto;box-sizing:border-box}
.gate{min-height:calc(100dvh - var(--shell-top) - var(--shell-bottom));display:grid;align-content:center}
.head{margin:8px 4px 16px}
h1{font-size:var(--fs-display);font-weight:800;letter-spacing:var(--track-display);line-height:1.05;margin:0;overflow-wrap:anywhere}
.b-meta{margin:0 4px 12px}
.run{display:grid;gap:var(--gap-tile)}
.tab{position:fixed;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto;z-index:5}
</style>
