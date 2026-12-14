<script setup lang="ts">
import {
  BIcon,
  BListGroup,
  BListRow,
  BPressButton,
  BSearch,
  BSegmented,
  BTile,
  type Locale,
  locale,
  saveLocale,
  t,
} from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useAssist } from '../lib/assist';
import { here, installStatus, run, steps } from '../lib/install';
import { useRouteItem } from '../lib/nav';
import { planView, usePlan } from '../lib/plan';
import { groupTitle, pageTitle, type SettingsPage, searchItems, settingsPage, visibleMap } from '../lib/settings-pages';
import { useSettingsSearch } from '../lib/settings-search';
import { useBitten } from '../lib/store';
import { loadTheme, saveTheme, switchTheme, type Theme } from '../lib/theme';
import BackupPanel from './BackupPanel.vue';
import InstallPanel from './InstallPanel.vue';
import StorageCard from './StorageCard.vue';
import AssistSettings from './settings/AssistSettings.vue';
import EngineSettings from './settings/EngineSettings.vue';
import HostSettings from './settings/HostSettings.vue';
import McpSettings from './settings/McpSettings.vue';
import PlanSettings from './settings/PlanSettings.vue';
import PrivacySettings from './settings/PrivacySettings.vue';
import SettingsGroup from './settings/SettingsGroup.vue';
import ShareSettings from './settings/ShareSettings.vue';

/**
 * 설정(UI-002). 첫 화면 = 묶음별 행 목록(행 끝에 현재 값 한 줄), 행을 누르면 #settings/<id> 상세(iOS 설정 관례).
 * 지도는 lib/settings-pages가 원본. 상세 = 머리글(뒤로 · 제목) + 칸들. 도움말은 목록 머리글 ? 버튼.
 */
const { state, loadStorage, loadEngines } = useBitten();
const route = useRouteItem('settings');
const page = computed(() => settingsPage(route.item.value, state.offline));
const groups = computed(() => visibleMap(state.offline));
// 행 끝의 현재 값: 들어가 보지 않아도 상태를 안다.
const { enabled: assistOn, activeLink } = useAssist();
const { plan } = usePlan();
const onOff = (on: boolean) => t(on ? 'settings.meta.on' : 'settings.meta.off');
const meta = computed<Record<SettingsPage, string>>(() => ({
  engine: state.engines.length ? t('settings.meta.engines', { n: state.engines.length }) : t('settings.meta.noEngine'),
  assist: assistOn.value ? (activeLink.value?.model ?? onOff(true)) : onOff(false),
  share: t('settings.meta.share'),
  mcp: t('settings.meta.mcp'),
  device: t('settings.meta.device'),
  look: `${themes.find((x) => x.value === theme.value)?.label} · ${langs.find((x) => x.value === lang.value)?.label}`,
  plan: plan.value ? planView(plan.value).title : '',
  privacy: t('settings.meta.report', { state: onOff(plan.value?.reportConsent === 'granted') }),
}));
// UI-002 찾기: 제목·행 끝 값·관련어. 결과는 한 묶음으로 모으고 행 끝에 원래 묶음을 붙인다(iOS·Android 설정 관례).
const { query, searching, hits } = useSettingsSearch(() => searchItems(state.offline, meta.value));
/** 결과 행: 원래 묶음 이름을 행 끝 값 앞에 붙인다. 찾기는 보이는 행만 하니 모두 지도에 있다. */
const hitRows = computed(() => {
  const rows = new Map(groups.value.flatMap((g) => g.rows.map((r) => [r.id, { ...r, group: g.group }] as const)));
  return hits.value.flatMap((id) => {
    const r = rows.get(id);
    return r ? [{ ...r, meta: [groupTitle(r.group), meta.value[id]].filter(Boolean).join(' · ') }] : [];
  });
});
/** Enter는 첫 결과를 연다(키보드로 끝까지). */
function openFirst() {
  const id = hitRows.value[0]?.id;
  if (id) route.open(id);
}
const theme = ref<Theme>(loadTheme());
watch(theme, (value) => {
  saveTheme(value);
  switchTheme(value);
});
const themes = [
  { value: 'system' as const, label: t('settings.theme.system') },
  { value: 'light' as const, label: t('settings.theme.light') },
  { value: 'dark' as const, label: t('settings.theme.dark') },
];
// UI-011: 언어를 바꾸면 기기에 남기고 화면을 다시 연다(문구는 그릴 때 한 번 읽는다).
const lang = ref<Locale>(locale());
watch(lang, (value) => {
  saveLocale(value);
  location.reload();
});
const langs = [
  { value: 'ko' as const, label: t('settings.locale.ko') },
  { value: 'en' as const, label: t('settings.locale.en') },
];
function loadAll() {
  if (state.offline) return;
  void loadStorage();
  void loadEngines();
}
const STORAGE_POLL_MS = 30_000; // 디스크는 천천히 바뀐다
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
        <h1 class="b-tab-title">{{ t('settings.title.default') }}</h1>
        <!-- 찾기는 머리글 한 줄 안에(제목이 숨는 좁은 화면에서 빈 줄을 만들지 않는다). -->
        <BSearch v-model="query" class="find" :label="t('settings.search.label')" :placeholder="t('settings.search.label')" @keydown.enter="openFirst" />
        <!-- HELP-001: 도움말 진입점은 이 버튼 하나(연결 없이도 열림). -->
        <BPressButton shape="round" href="#help" :label="t('settings.help.open')"><BIcon name="help" :size="20" /></BPressButton>
      </header>
      <div v-if="searching" class="map">
        <BListGroup v-if="hitRows.length" :title="t('settings.search.label')" :count="hitRows.length">
          <BListRow v-for="r in hitRows" :key="r.id" :title="pageTitle(r.id)" :meta="r.meta" :icon="r.icon" @select="route.open(r.id)" />
        </BListGroup>
        <p v-else class="b-meta none" role="status">{{ t('settings.search.none', { query: query.trim() }) }}</p>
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
      <!-- HOST-004: 엔진 상세는 연결 → 저장 공간 → 백업 차례. -->
      <SettingsGroup v-if="page === 'engine'" :order="0">
        <EngineSettings @reload="loadAll" />
        <template v-if="state.engines.length">
          <StorageCard :storage="state.storage" :failed="!!state.storageError" :engines="state.engines" @retry="loadAll" />
          <BackupPanel />
        </template>
      </SettingsGroup>
      <SettingsGroup v-else-if="page === 'look'" :order="0">
        <BTile :span="4" class="theme">
          <span class="theme__label" aria-hidden="true">{{ t('settings.theme.label') }}</span>
          <BSegmented v-model="theme" :label="t('settings.theme.label')" :options="themes" class="theme__seg" />
        </BTile>
        <BTile :span="4" class="theme">
          <span class="theme__label" aria-hidden="true">{{ t('settings.locale.label') }}</span>
          <BSegmented v-model="lang" :label="t('settings.locale.label')" :options="langs" class="theme__seg" />
        </BTile>
      </SettingsGroup>
      <SettingsGroup v-else-if="page === 'device'" :order="0">
        <InstallPanel :status="installStatus" :here="here" :progress="steps.progress.value" :folded="steps.folded.value" @act="run" @fold="steps.fold" @check="steps.recheck" />
        <HostSettings @connected="loadAll" />
      </SettingsGroup>
      <SettingsGroup v-else-if="page === 'assist'" :order="0"><AssistSettings /></SettingsGroup>
      <SettingsGroup v-else-if="page === 'share'" :order="0"><ShareSettings /></SettingsGroup>
      <SettingsGroup v-else-if="page === 'mcp'" :order="0" pro="mcp"><McpSettings /></SettingsGroup>
      <SettingsGroup v-else-if="page === 'plan'" :order="0"><PlanSettings /></SettingsGroup>
      <SettingsGroup v-else-if="page === 'privacy'" :order="0"><PrivacySettings /></SettingsGroup>
    </template>
  </section>
</template>
<style scoped>
/* 설정은 폼: 넓은 화면에서도 라벨과 값이 멀어지지 않게 읽기 폭으로 묶는다. */
.view{max-width:720px;margin-inline:auto}
.head{margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.head__title{flex:1;min-width:0;margin:0;}
.back{transform:rotate(180deg)}
.find{flex:1;min-width:0}
.map{display:grid;gap:28px;margin-top:20px}
.none{margin:8px 6px;text-align:center}
.theme{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.theme__label{font-size:var(--fs-body);font-weight:650}
.theme__seg{flex:0 1 320px;min-width:240px}
</style>
