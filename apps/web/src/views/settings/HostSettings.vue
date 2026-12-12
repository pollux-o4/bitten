<script setup lang="ts">
import { BActionRow, BPressButton, BTile, t } from '@bitten/ui';
import { ref } from 'vue';
import { offlineAction, restartHost } from '../../lib/desktop';
import { useBitten } from '../../lib/store';

/** 연결 끊김 복구만 맡는다. host는 늘 화면을 보낸 곳(origin)이라 고를 서버가 없다. */
const emit = defineEmits<{ connected: [] }>();
const { state, reconnect } = useBitten();
const connecting = ref(false);
const inApp = offlineAction() === 'restart';
/** DESK-001: 설치형 앱이면 host를 다시 띄운 뒤 다시 연결한다. */
async function retry(restart = false) {
  connecting.value = true;
  try {
    if (restart) await restartHost();
    await reconnect();
    emit('connected');
  } finally {
    connecting.value = false;
  }
}
</script>
<template>
  <BTile v-if="state.offline" :span="4" :label="t('settings.host.offlineLabel')">
    <BActionRow tone="danger" :title="t('settings.host.offlineStatus')" :note="t('settings.host.offlineHint', { reason: state.offlineReason || t('settings.host.noResponse'), action: t(inApp ? 'app.offline.restartHint' : 'app.offline.openApp') })">
      <BPressButton v-if="inApp" variant="secondary" :loading="connecting" @click="retry(true)">{{ t('app.offline.restart') }}</BPressButton>
      <BPressButton variant="secondary" :loading="connecting" @click="retry()">{{ t('settings.action.reconnect') }}</BPressButton>
    </BActionRow>
  </BTile>
</template>
