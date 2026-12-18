<script setup lang="ts">
import type { UsageDto } from '@bitten/contracts';
import { BIcon, BListGroup, BListRow, BPressButton, BSearch, BSheet, locale, t } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { api } from '../lib/api';
import { useOwnerAssist } from '../lib/assist-owner';
import { currentHostUrl, type HostEntry, loadHostBook, removeHost, renameHost, saveHostBook } from '../lib/host-book';
import { checkUpdate, here, installStatus, run, steps, updateChecking } from '../lib/install';
import { isLoopbackHost } from '../lib/loopback';
import { useRouteItem } from '../lib/nav';
import { useNotify } from '../lib/notify/app';
import { planView, usePlan } from '../lib/plan';
import { groupTitle, pageTitle, type SettingsPage, searchItems, settingsPage, visibleMap } from '../lib/settings-pages';
import { useSettingsSearch } from '../lib/settings-search';
import { useBitten } from '../lib/store';
import { loadTheme } from '../lib/theme';
import BackupPanel from './BackupPanel.vue';
import HostSwitcher from './HostSwitcher.vue';
import InstallPanel from './InstallPanel.vue';
import LookSettings from './LookSettings.vue';
import StorageCard from './StorageCard.vue';
import AssistSettings from './settings/AssistSettings.vue';
import EngineSettings from './settings/EngineSettings.vue';
import HostSettings from './settings/HostSettings.vue';
import LinkSettings from './settings/LinkSettings.vue';
import McpSettings from './settings/McpSettings.vue';
import NotifySettings from './settings/NotifySettings.vue';
import OwnerPairSettings from './settings/OwnerPairSettings.vue';
import PlanSettings from './settings/PlanSettings.vue';
import PrivacySettings from './settings/PrivacySettings.vue';
import ResourceTile from './settings/ResourceTile.vue';
import SettingsGroup from './settings/SettingsGroup.vue';
import ShareSettings from './settings/ShareSettings.vue';

const { state, loadStorage, loadEngines } = useBitten();
const hostSheet = ref(false);
const hostList = ref<HostEntry[]>([]);
const hostUrl = currentHostUrl();
function openHosts() {
  hostList.value = loadHostBook();
  hostSheet.value = !hostSheet.value;
}
function onHostSelect(url: string) {
  location.assign(url);
}
function onHostRename(url: string, label: string) {
  hostList.value = renameHost(hostList.value, url, label);
  saveHostBook(hostList.value);
}
function onHostRemove(url: string) {
  hostList.value = removeHost(hostList.value, url, hostUrl);
  saveHostBook(hostList.value);
}
const usage = ref<UsageDto>();
const route = useRouteItem('settings');
/** SHARE-016: 폰 연결 QR은 이 PC 화면에서만 만든다. */
const atThisPc = isLoopbackHost(location.hostname);
const page = computed(() => settingsPage(route.item.value, state.offline));
const groups = computed(() => visibleMap(state.offline));
const { enabled: assistOn, activeLink } = useOwnerAssist();
const { plan } = usePlan();
const notifyState = useNotify().state;
const onOff = (on: boolean) => t(on ? 'settings.meta.on' : 'settings.meta.off');
const meta = computed<Record<SettingsPage, string>>(() => ({
  engine: state.engines.length ? t('settings.meta.engines', { n: state.engines.length }) : t('settings.meta.noEngine'),
  assist: assistOn.value ? (activeLink.value?.model ?? onOff(true)) : onOff(false),
  share: t('settings.meta.share'),
  link: t('settings.meta.link'),
  mcp: t('settings.meta.mcp'),
  device: t('settings.meta.device'),
  notify: onOff(notifyState.value === 'on'),
  look: `${t(`settings.theme.${loadTheme()}`)} · ${t(`settings.locale.${locale()}`)}`,
  plan: plan.value ? planView(plan.value).title : '',
  privacy: t('settings.meta.report', { state: onOff(plan.value?.reportConsent === 'granted') }),
}));
const { query, searching, hits } = useSettingsSearch(() => searchItems(state.offline, meta.value));
const hitRows = computed(() => {
  const rows = new Map(groups.value.flatMap((g) => g.rows.map((r) => [r.id, { ...r, group: g.group }] as const)));
  return hits.value.flatMap((id) => {
    const r = rows.get(id);
    return r ? [{ ...r, meta: [groupTitle(r.group), meta.value[id]].filter(Boolean).join(' · ') }] : [];
  });
});
function openFirst() {
  const id = hitRows.value[0]?.id;
  if (id) route.open(id);
}
function loadUsage() {
  if (state.offline) return;
  void api
    .usage()
    .then((u) => {
      usage.value = u;
    })
    .catch(() => {});
}
function loadAll() {
  if (state.offline) return;
  void loadStorage();
  void loadEngines();
  loadUsage();
}
async function cancelActiveJob(job: UsageDto['active'][number]) {
  try {
    if (job.owner === 'owner') await api.cancel(job.jobId);
    else await api.cancelShareJob(job.jobId);
  } finally {
    loadUsage();
  }
}
const STORAGE_POLL_MS = 30_000;
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  loadAll();
  timer = setInterval(() => {
    if (!state.offline) void loadStorage();
  }, STORAGE_POLL_MS);
});
onUnmounted(() => clearInterval(timer));
watch(() => state.offline, loadAll);
</script>
<template>
  <section class="view">
    <template v-if="!page">
      <header class="head">
        <BPressButton shape="round" :label="t('host.book.switch')" @click="openHosts"><BIcon name="chip" :size="20" /></BPressButton>
        <BSearch v-model="query" class="find" :label="t('settings.search.label')" :placeholder="t('settings.search.label')" @keydown.enter="openFirst" />
        <BPressButton shape="round" href="#help" :label="t('settings.help.open')"><BIcon name="help" :size="20" /></BPressButton>
      </header>
      <BSheet v-if="hostSheet" :label="t('host.book.switch')">
        <HostSwitcher :hosts="hostList" :current-url="hostUrl" @select="onHostSelect" @rename="onHostRename" @remove="onHostRemove" />
      </BSheet>
      <div v-if="searching" class="map">
        <BListGroup v-if="hitRows.length" :title="t('settings.search.label')" :count="hitRows.length">
          <BListRow v-for="r in hitRows" :key="r.id" :title="pageTitle(r.id)" :meta="r.meta" :icon="r.icon" @select="route.open(r.id)" />
        </BListGroup>
        <p v-else class="b-meta none">{{ t('settings.search.none', { query: query.trim() }) }}</p>
      </div>
      <div v-else class="map">
        <BListGroup v-for="g in groups" :key="g.group" :title="groupTitle(g.group)">
          <BListRow v-for="r in g.rows" :key="r.id" :title="pageTitle(r.id)" :meta="meta[r.id]" :icon="r.icon" @select="route.open(r.id)" />
        </BListGroup>
      </div>
    </template>
    <template v-else>
      <header class="head head--detail">
        <BPressButton shape="round" :label="t('common.action.back')" @click="route.close"><BIcon name="chevron" class="back" :size="20" /></BPressButton>
        <h1 class="head__title">{{ pageTitle(page) }}</h1>
      </header>
      <SettingsGroup v-if="page === 'engine'" :order="0">
        <EngineSettings @reload="loadAll" />
        <ResourceTile :engines="state.health?.engines ?? []" :usage="usage" :storage="state.storage" @cancel-job="cancelActiveJob" />
        <template v-if="state.engines.length">
          <StorageCard :storage="state.storage" :failed="!!state.storageError" :engines="state.engines" @retry="loadAll" />
          <BackupPanel />
        </template>
      </SettingsGroup>
      <SettingsGroup v-else-if="page === 'look'" :order="0">
        <LookSettings />
      </SettingsGroup>
      <SettingsGroup v-else-if="page === 'device'" :order="0">
        <InstallPanel :status="installStatus" :here="here" :progress="steps.progress.value" :folded="steps.folded.value" @act="run" @fold="steps.fold" @check="steps.recheck" :updating="updateChecking" @check-update="checkUpdate" />
        <HostSettings @connected="loadAll" />
        <OwnerPairSettings v-if="atThisPc" />
      </SettingsGroup>
      <SettingsGroup v-else-if="page === 'assist'" :order="0"><AssistSettings /></SettingsGroup>
      <SettingsGroup v-else-if="page === 'share'" :order="0"><ShareSettings /></SettingsGroup>
      <SettingsGroup v-else-if="page === 'link'" :order="0"><LinkSettings /></SettingsGroup>
      <SettingsGroup v-else-if="page === 'mcp'" :order="0" pro="mcp"><McpSettings /></SettingsGroup>
      <SettingsGroup v-else-if="page === 'plan'" :order="0"><PlanSettings /></SettingsGroup>
      <SettingsGroup v-else-if="page === 'notify'" :order="0"><NotifySettings /></SettingsGroup>
      <SettingsGroup v-else-if="page === 'privacy'" :order="0"><PrivacySettings /></SettingsGroup>
    </template>
  </section>
</template>
<style scoped>
.view{max-width:720px;margin-inline:auto}
.head{margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.head__title{flex:1;min-width:0;margin:0;}
.back{transform:rotate(180deg)}
.find{flex:1;min-width:0}
.map{display:grid;gap:28px;margin-top:20px}
.none{margin:8px 6px;text-align:center}
</style>
