<script setup lang="ts">
import { BNotice, BPressButton, t } from '@bitten/ui';
import { computed } from 'vue';
import { ACT_LABEL } from '../lib/install/acts';
import type { Role } from '../lib/install/browser';
import type { Rest } from '../lib/install/guide';
import { guideLook, type InstallAct, type InstallStatus } from '../lib/install/status';

/** UI-002 상단 설치 알림: 휴대폰에서 바로 설치할 수 있으면 설치, 그 밖에는 단계 안내(UI-008)를 연다. */
const props = defineProps<{ status: InstallStatus; role: Role }>();
const emit = defineEmits<{ act: [act: InstallAct]; close: [rest?: Rest] }>();
const look = computed(() => guideLook(props));
/** 휴대폰은 한 줄 알림(제목·할 일·닫기): 첫 화면을 덜 가리게 부연은 넓은 화면만. */
const roomy = typeof matchMedia === 'function' && matchMedia('(min-width: 768px)').matches;
</script>
<template>
  <BNotice :title="look.title" v-bind="roomy ? { note: look.note } : {}" :close-label="t('workflow.sheet.close')" @close="emit('close')">
    <template #icon><img class="app" src="/icons/icon-192.png" alt="" width="36" height="36" /></template>
    <BPressButton variant="primary" @click="emit('act', look.act)">{{ t(ACT_LABEL[look.act]) }}</BPressButton>
    <template v-if="roomy" #more>
      <BPressButton variant="plain" @click="emit('close', 'never')">{{ t('settings.install.never') }}</BPressButton>
    </template>
  </BNotice>
</template>
<style scoped>
.app{border-radius:var(--r-control)}
</style>
