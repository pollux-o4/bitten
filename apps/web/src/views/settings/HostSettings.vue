<script setup lang="ts">
import { BActionRow, BPressButton, BTile, t } from '@bitten/ui';
import { useHostRecovery } from '../../lib/desktop';
import { useBitten } from '../../lib/store';

/** 연결 끊김 복구만 맡는다. host는 늘 화면을 보낸 곳(origin)이라 고를 서버가 없다. */
const emit = defineEmits<{ connected: [] }>();
const { state, reconnect } = useBitten();
const {
  inApp,
  busy: connecting,
  recover,
} = useHostRecovery(async () => {
  await reconnect();
  emit('connected');
});
</script>
<template>
  <BTile v-if="state.offline" :span="4" :label="t('settings.host.offlineLabel')">
    <BActionRow tone="danger" :title="t('settings.host.offlineStatus')" :note="t('settings.host.offlineHint', { reason: state.offlineReason || t('settings.host.noResponse'), action: t(inApp ? 'app.offline.restartHint' : 'app.offline.openApp') })">
      <BPressButton v-if="inApp" variant="secondary" :loading="connecting" @click="recover(true)">{{ t('app.offline.restart') }}</BPressButton>
      <BPressButton variant="secondary" :loading="connecting" @click="recover()">{{ t('settings.action.reconnect') }}</BPressButton>
    </BActionRow>
  </BTile>
</template>
