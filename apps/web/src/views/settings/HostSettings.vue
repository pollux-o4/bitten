<script setup lang="ts">
import { BActionRow, BPressButton, BTile, t } from '@bitten/ui';
import { ref } from 'vue';
import { useBitten } from '../../lib/store';

/** 연결 끊김 복구만 맡는다. host는 늘 화면을 보낸 곳(origin)이라 고를 서버가 없다. */
const emit = defineEmits<{ connected: [] }>();
const { state, reconnect } = useBitten();
const connecting = ref(false);
async function retry() {
  connecting.value = true;
  try {
    await reconnect();
    emit('connected');
  } finally {
    connecting.value = false;
  }
}
</script>
<template>
  <BTile v-if="state.offline" :span="4" :label="t('settings.host.offlineLabel')">
    <BActionRow tone="danger" :title="t('settings.host.offlineStatus')" :note="t('settings.host.offlineHint', { reason: state.offlineReason || t('settings.host.noResponse') })">
      <BPressButton variant="secondary" :loading="connecting" @click="retry">{{ t('settings.action.reconnect') }}</BPressButton>
    </BActionRow>
  </BTile>
</template>
