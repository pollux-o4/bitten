<script setup lang="ts">
import { BIcon, BPressButton, BSegmented, BTile, type Locale, locale, saveLocale, t } from '@bitten/ui';
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { here, installStatus, run, steps } from '../lib/install';
import { PLAN_ANCHOR } from '../lib/plan';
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
import SettingsGroup from './settings/SettingsGroup.vue';
import ShareSettings from './settings/ShareSettings.vue';

/**
 * 설정(UI-002). 과업 순서로 묶음: 생성 엔진 · 화면 · 기기 · AI 도우미 · 함께 쓰기 · MCP · 이용. 도움말은 머리글 ? 버튼.
 * 묶음 = 제목 + 칸들. 칸 안에 칸을 넣지 않는다. 실시간 사용량(VRAM·디스크 수치)은 홈이 맡는다.
 */
const { state, loadStorage, loadEngines } = useBitten();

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
    <header class="head">
      <h1>{{ t('settings.title.default') }}</h1>
      <!-- HELP-001: 도움말 진입점은 이 버튼 하나(연결 없이도 열림). -->
      <BPressButton shape="round" href="#help" :label="t('settings.help.open')"><BIcon name="help" :size="20" /></BPressButton>
    </header>

    <!-- HOST-004: 연결이 첫 할 일이라 엔진 칸을 맨 위에 둔다. -->
    <SettingsGroup v-if="!state.offline" :title="t('settings.section.engine')" :order="0">
        <EngineSettings @reload="loadAll" />
        <template v-if="state.engines.length">
          <StorageCard :storage="state.storage" :failed="!!state.storageError" :engines="state.engines" @retry="loadAll" />
          <BackupPanel />
        </template>
    </SettingsGroup>
    <SettingsGroup :title="t('settings.section.look')" :order="1">
      <BTile :span="4" class="theme">
        <span class="theme__label" aria-hidden="true">{{ t('settings.theme.label') }}</span>
        <BSegmented v-model="theme" :label="t('settings.theme.label')" :options="themes" class="theme__seg" />
      </BTile>
      <BTile :span="4" class="theme">
        <span class="theme__label" aria-hidden="true">{{ t('settings.locale.label') }}</span>
        <BSegmented v-model="lang" :label="t('settings.locale.label')" :options="langs" class="theme__seg" />
      </BTile>
    </SettingsGroup>
    <SettingsGroup :title="t('settings.section.device')" :order="2">
      <InstallPanel :status="installStatus" :here="here" :progress="steps.progress.value" :folded="steps.folded.value" @act="run" @fold="steps.fold" @check="steps.recheck" />
      <HostSettings @connected="loadAll" />
    </SettingsGroup>
    <SettingsGroup v-if="!state.offline" :title="t('settings.section.assist')" :order="3"><AssistSettings /></SettingsGroup>
    <SettingsGroup v-if="!state.offline" :title="t('settings.section.share')" :order="4"><ShareSettings /></SettingsGroup>
    <SettingsGroup v-if="!state.offline" :title="t('settings.section.mcp')" :order="5" pro="mcp"><McpSettings /></SettingsGroup>
    <SettingsGroup v-if="!state.offline" :title="t('settings.section.plan')" :order="6" :anchor="PLAN_ANCHOR"><PlanSettings /></SettingsGroup>
  </section>
</template>
<style scoped>
/* 설정은 폼: 넓은 화면에서도 라벨과 값이 멀어지지 않게 읽기 폭으로 묶는다. */
.view{max-width:720px;margin-inline:auto}
.head{margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.theme{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.theme__label{font-size:var(--fs-body);font-weight:650}
.theme__seg{flex:0 1 320px;min-width:240px}
</style>
