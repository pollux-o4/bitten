<script setup lang="ts">
import { BBentoGrid, BMetricTile, BSegmented, BTile, t } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { here, installStatus, run, steps } from '../lib/install';
import { diskMetric, engineMetric } from '../lib/metrics';
import { useBitten } from '../lib/store';
import { loadTheme, saveTheme, switchTheme, type Theme } from '../lib/theme';
import BackupPanel from './BackupPanel.vue';
import InstallPanel from './InstallPanel.vue';
import ModelLibrary from './ModelLibrary.vue';
import SpaceBar from './SpaceBar.vue';
import AssistSettings from './settings/AssistSettings.vue';
import EngineSettings from './settings/EngineSettings.vue';
import HostSettings from './settings/HostSettings.vue';

/** 설정(UI-002): 화면 테마 · 앱 설치 · 엔진 · 저장 공간 · 모델 크기 · host 프로필. */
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

const tiles = computed(() => [
  ...(state.health?.engines ?? []).map((e) => ({ key: `engine-${e.id}`, metric: engineMetric(e) })),
  ...(state.storage?.disks ?? []).map((d, i) => ({ key: `disk-${d.engine}-${i}`, metric: diskMetric(d) })),
]);
</script>
<template>
  <section class="view">
    <header class="head"><h1>{{ t('settings.title.default') }}</h1></header>
    <BBentoGrid>
      <BTile :span="4" :label="t('settings.theme.label')">
        <BSegmented v-model="theme" :label="t('settings.theme.label')" :options="themes" class="seg" />
      </BTile>
      <InstallPanel :status="installStatus" :here="here" :progress="steps.progress.value" :folded="steps.folded.value" @act="run" @fold="steps.fold" @check="steps.recheck" />
      <template v-if="!state.offline">
        <EngineSettings @reload="loadAll" />
        <BMetricTile v-for="(tile, i) in tiles" :key="tile.key" v-bind="tile.metric" :span="tiles.length % 2 && i === tiles.length - 1 ? 4 : 2" />
        <template v-if="state.engines.length">
          <SpaceBar />
          <BackupPanel />
          <ModelLibrary :storage="state.storage" :failed="!!state.storageError" :engines="state.engines" @retry="loadAll" />
        </template>
      </template>
      <AssistSettings v-if="!state.offline" />
      <HostSettings @connected="loadAll" />
    </BBentoGrid>
  </section>
</template>
<style scoped>
/* 설정은 폼: 넓은 화면에서도 라벨과 값이 멀어지지 않게 읽기 폭으로 묶는다. */
.view{max-width:720px;margin-inline:auto}
.seg{margin-top:8px}
</style>
