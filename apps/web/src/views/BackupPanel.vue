<script setup lang="ts">
import type { BackupPreviewDto, BackupResultDto } from '@bitten/contracts';
import { BFileButton, BListRow, BMeter, BPressButton, BSegmented, BSheet, BTile, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from '../lib/api';

const props = withDefaults(
  defineProps<{
    vaultUnlocked?: boolean;
    initialState?: 'idle' | 'progress' | 'done' | 'error';
    initialPreview?: BackupPreviewDto | null;
    initialResult?: BackupResultDto | null;
  }>(),
  {
    vaultUnlocked: false,
    initialState: 'idle',
    initialPreview: null,
    initialResult: null,
  },
);

const includeVault = ref(false);
const selectedFile = ref<File | null>(null);
const preview = ref<BackupPreviewDto | null>(props.initialPreview);
const result = ref<BackupResultDto | null>(props.initialResult);
const mode = ref<'merge' | 'replace'>('merge');
const busy = ref(props.initialState === 'progress');
const error = ref(props.initialState === 'error' ? t('backup.restore.error') : '');
const sheetOpen = ref(props.initialPreview !== null);

const modeOptions = computed(() => [
  { value: 'merge' as const, label: t('backup.restore.modeMerge') },
  { value: 'replace' as const, label: t('backup.restore.modeReplace') },
]);

const summaryText = computed(() => {
  if (!preview.value) return '';
  const d = new Date(preview.value.createdAt);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return t('backup.restore.summary', {
    photos: preview.value.photos,
    customs: preview.value.customs,
    date,
  });
});

const resultText = computed(() => {
  if (!result.value) return '';
  return t('backup.restore.result', {
    added: result.value.added,
    skipped: result.value.skipped,
  });
});

async function onCreateBackup() {
  busy.value = true;
  error.value = '';
  try {
    const blob = await api.createBackup(props.vaultUnlocked && includeVault.value);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const d = new Date();
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    a.href = url;
    a.download = t('backup.file.name', { date });
    a.click();
    URL.revokeObjectURL(url);
  } catch {
    error.value = t('backup.restore.error');
  } finally {
    busy.value = false;
  }
}

async function onSelectFile(file: File) {
  selectedFile.value = file;
  error.value = '';
  result.value = null;
  busy.value = true;
  try {
    preview.value = await api.previewBackup(file);
    sheetOpen.value = true;
  } catch {
    preview.value = null;
    error.value = t('backup.restore.error');
  } finally {
    busy.value = false;
  }
}

async function onRestore() {
  if (!selectedFile.value) return;
  busy.value = true;
  error.value = '';
  try {
    result.value = await api.restoreBackup(selectedFile.value, mode.value);
    sheetOpen.value = false;
  } catch {
    error.value = t('backup.restore.error');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <BTile :span="4" :label="t('backup.section.title')" class="backup-panel">

    <div class="backup-actions">
      <BPressButton variant="primary" :disabled="busy" @click="onCreateBackup">
        {{ t('backup.create.button') }}
      </BPressButton>
      <BFileButton
        variant="secondary"
        accept=".bitten"
        :label="t('backup.restore.button')"
        :busy="busy"
        @pick="(files) => files[0] && onSelectFile(files[0])"
      >{{ t('backup.restore.button') }}</BFileButton>
    </div>

    <BListRow v-if="vaultUnlocked" :title="t('backup.create.includeVault')" :meta="t('backup.create.vaultHint')">
      <BSegmented
        :label="t('backup.create.includeVault')"
        :model-value="includeVault ? 'yes' : 'no'"
        :options="[
          { value: 'no', label: 'OFF' },
          { value: 'yes', label: 'ON' },
        ]"
        @update:model-value="(v) => (includeVault = v === 'yes')"
      />
    </BListRow>

    <div v-if="busy" class="backup-status">
      <BMeter indeterminate :label="t('backup.restore.progress')" />
    </div>

    <p v-else-if="error" class="backup-error">{{ error }}</p>
    <p v-else-if="result" class="backup-result">{{ resultText }}</p>
    <p v-else class="backup-empty">{{ t('backup.restore.empty') }}</p>

    <BSheet v-if="sheetOpen" :label="t('backup.restore.button')">
      <div class="backup-sheet">
        <p class="backup-summary">{{ summaryText }}</p>
        <p v-if="preview?.models.length" class="backup-note">{{ t('backup.restore.modelsNote') }}</p>
        <BSegmented v-model="mode" :label="t('backup.restore.apply')" :options="modeOptions" />
        <p v-if="mode === 'replace'" class="backup-danger">{{ t('backup.restore.replaceWarn') }}</p>
        <BPressButton :variant="mode === 'replace' ? 'danger' : 'primary'" :disabled="busy" @click="onRestore">
          {{ t('backup.restore.apply') }}
        </BPressButton>
      </div>
    </BSheet>
  </BTile>
</template>

<style scoped>
.backup-panel {
  display: flex;
  flex-direction: column;
  gap: var(--gap-tile);
}
.backup-title {
  margin: 0;
  font-size: var(--fs-large);
  color: var(--ink);
}
.backup-actions {
  display: flex;
  gap: var(--gap-photo);
  flex-wrap: wrap;
}
.backup-status,
.backup-sheet {
  display: flex;
  flex-direction: column;
  gap: var(--gap-photo);
}
.backup-error,
.backup-danger {
  color: var(--danger);
  margin: 0;
}
.backup-result,
.backup-summary {
  color: var(--ink);
  margin: 0;
}
.backup-empty,
.backup-note {
  color: var(--ink-muted);
  margin: 0;
}
</style>
