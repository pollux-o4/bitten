<script setup lang="ts">
import { BModalSheet, BPressButton, t } from '@bitten/ui';
import type { Rest } from '../lib/install/guide';
import { type InstallStatus, LOOK } from '../lib/install/status';

/** UI-002 설치 안내: 설치 버튼이나 방법 한 줄. 저절로 떴을 때(auto)만 쉬는 기간을 고른다. */
defineProps<{ status: InstallStatus; auto: boolean }>();
const emit = defineEmits<{ install: []; close: [rest?: Rest] }>();
</script>
<template>
  <BModalSheet fit :title="t('settings.install.guideTitle')" :close-label="t('workflow.sheet.close')" @close="emit('close')">
    <p class="lead">{{ t('settings.install.guideNote') }}</p>
    <BPressButton v-if="status === 'ready'" variant="primary" class="act" @click="emit('install')">{{ t('settings.install.action') }}</BPressButton>
    <p v-else class="how">{{ LOOK[status].note }}</p>
    <div v-if="auto" class="rest">
      <BPressButton variant="plain" @click="emit('close', 'week')">{{ t('settings.install.later') }}</BPressButton>
      <BPressButton variant="plain" @click="emit('close', 'never')">{{ t('settings.install.never') }}</BPressButton>
    </div>
  </BModalSheet>
</template>
<style scoped>
.lead{margin:0 0 16px;color:var(--ink-muted);font-size:var(--fs-body)}
.how{margin:0;font-size:var(--fs-body);font-weight:600;word-break:keep-all}
.act{width:100%}
.rest{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}
.rest :deep(.pb){padding:0 4px;font-size:var(--fs-footnote);font-weight:500;color:var(--ink-muted)}
</style>
