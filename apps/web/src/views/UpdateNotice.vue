<script setup lang="ts">
import { BNotice, BPressButton, t } from '@bitten/ui';

/** UI-002 새 버전 알림: 설치 안내와 같은 상단 자리. 닫기는 「나중에」(다음 실행 때 조용히 바뀜). */
const emit = defineEmits<{ reopen: []; later: [] }>();
const roomy = typeof matchMedia === 'function' && matchMedia('(min-width: 768px)').matches;
</script>
<template>
  <BNotice :title="t('settings.install.updateTitle')" v-bind="roomy ? { note: t('settings.install.laterNote') } : {}" :close-label="t('settings.install.later')" @close="emit('later')">
    <template #icon><img class="app" src="/icons/icon-192.png" alt="" width="36" height="36" /></template>
    <BPressButton variant="primary" @click="emit('reopen')">{{ t('settings.install.reopen') }}</BPressButton>
  </BNotice>
</template>
<style scoped>
.app{border-radius:var(--r-control)}
</style>
