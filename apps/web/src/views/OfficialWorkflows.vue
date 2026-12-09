<script setup lang="ts">
import type { ModelDownloadState, OfficialState, OfficialWorkflowDto } from '@bitten/contracts';
import { BMeter, BPressButton, BToggle, t } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { api } from '../lib/api';
import { bytes } from '../lib/format';
import { useBitten } from '../lib/store';

const { state, loadLibrary } = useBitten();

const tr = t;
const items = ref<OfficialWorkflowDto[]>([]);
const selected = ref<Set<string>>(new Set());
const busy = ref(false);
const error = ref('');

const engineId = computed(() => state.health?.engines[0]?.id ?? '');

const actionableCount = computed(() => items.value.filter((i) => i.state === 'new' || i.state === 'update').length);

const STATE_KEY: Record<
  OfficialState,
  | 'official.state.new'
  | 'official.state.update'
  | 'official.state.deleted'
  | 'official.state.modified'
  | 'official.state.current'
> = {
  new: 'official.state.new',
  update: 'official.state.update',
  deleted: 'official.state.deleted',
  modified: 'official.state.modified',
  current: 'official.state.current',
};

function formatSize(n?: number): string {
  return n === undefined ? '' : bytes(n);
}

function toggle(path: string) {
  const next = new Set(selected.value);
  if (next.has(path)) next.delete(path);
  else next.add(path);
  selected.value = next;
}

async function load() {
  if (!engineId.value) return;
  try {
    error.value = '';
    items.value = await api.officialList(engineId.value);
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  }
}

async function syncSelected() {
  if (!engineId.value || selected.value.size === 0) return;
  busy.value = true;
  error.value = '';
  try {
    items.value = await api.officialSync(engineId.value, [...selected.value]);
    selected.value = new Set();
    await loadLibrary();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    busy.value = false;
  }
}

// 빠진 모델 받기: 받는 중인 것이 있으면 1초마다 진행을 다시 묻는다.
type Model = OfficialWorkflowDto['models'][number];
const downloads = ref<ModelDownloadState[]>([]);
const modelError = ref('');
let poll: ReturnType<typeof setInterval> | undefined;
const downloadOf = (m: Model) => downloads.value.find((d) => d.name === m.name && d.directory === m.directory);
const progressOf = (d: ModelDownloadState) => (d.total > 0 ? d.received / d.total : 0);

async function refreshDownloads() {
  downloads.value = await api.modelDownloads();
  if (!downloads.value.some((d) => d.status === 'running')) {
    clearInterval(poll);
    poll = undefined;
    await load();
  }
}

async function download(m: Model) {
  if (!engineId.value || !m.url || !m.directory) return;
  modelError.value = '';
  try {
    await api.modelDownload(engineId.value, { name: m.name, url: m.url, directory: m.directory });
    await refreshDownloads();
    poll ??= setInterval(() => void refreshDownloads().catch(() => {}), 1000);
  } catch (err) {
    modelError.value = err instanceof Error ? err.message : String(err);
  }
}

onMounted(() => {
  void load();
});
onUnmounted(() => clearInterval(poll));
</script>

<template>
  <section v-if="engineId" class="official-workflows">
    <header class="official-head">
      <h3>{{ tr('official.section.title') }}</h3>
      <span v-if="actionableCount > 0" class="official-badge">
        {{ tr('official.notice.updates', { count: actionableCount }) }}
      </span>
      <BPressButton
        variant="primary"
        :disabled="busy || selected.size === 0"
        :loading="busy"
        @click="syncSelected"
      >
        {{ busy ? tr('official.status.syncing') : tr('official.sync.action') }}
      </BPressButton>
    </header>
    <p v-if="error" class="official-error">{{ error }}</p>
    <p v-else-if="items.length === 0" class="official-empty">{{ tr('official.list.empty') }}</p>
    <ul v-else class="official-list">
      <li v-for="item in items" :key="item.path" class="official-item">
        <label>
          <BToggle
            :model-value="selected.has(item.path)"
            :label="item.title"
            :disabled="busy || item.state === 'current'"
            @update:model-value="toggle(item.path)"
          />
          <span class="official-title">{{ item.title }}</span>
          <span class="official-state">{{ tr(STATE_KEY[item.state]) }}</span>
        </label>
        <ul v-if="item.models.length > 0" class="official-models">
          <li v-for="m in item.models" :key="m.name">
            <span>{{ m.name }}</span>
            <span v-if="m.size !== undefined"> · {{ formatSize(m.size) }}</span>
            <span> · {{ m.license ?? tr('official.model.licenseUnknown') }}</span>
            <span v-if="m.present" class="official-model-state"> · {{ tr('official.model.present') }}</span>
            <template v-else-if="downloadOf(m)?.status === 'running'">
              <BMeter class="official-meter" :progress="progressOf(downloadOf(m)!)" :label="tr('official.model.downloading')" />
            </template>
            <BPressButton
              v-else-if="m.url && m.directory"
              variant="secondary"
              @click="download(m)"
            >
              {{ downloadOf(m)?.status === 'failed' ? tr('official.model.retry') : tr('official.model.download') }}
            </BPressButton>
          </li>
        </ul>
      </li>
    </ul>
    <p v-if="modelError" class="official-error" role="alert">{{ modelError }}</p>
  </section>
</template>
