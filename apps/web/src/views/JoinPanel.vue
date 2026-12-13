<script setup lang="ts">
import { BEmpty, BPressButton, BTile, t } from '@bitten/ui';
import { ref } from 'vue';
import { shareOrCopy } from '../lib/clipboard';

/**
 * SHARE-001 4 참여자 입구의 막힌 갈래: 초대 만료·PC 꺼짐. 초대가 살아 있으면 계정 만들기(AccountPanel, SHARE-005).
 * 만료 화면에서도 계정이 있으면 로그인으로 들어온다(다른 기기).
 */
type GateState = 'expired' | 'offline';
const props = defineProps<{
  state: GateState;
  host: string;
  busy?: boolean;
  passkey?: boolean;
  notice?: string | undefined;
}>();
const emit = defineEmits<{ retry: []; passkey: []; signin: [] }>();
/** 만료 화면의 다음 행동: 방장에게 보낼 부탁 문장을 공유 시트로(없으면 복사). */
const asked = ref(false);
async function askAgain() {
  asked.value = (await shareOrCopy(t('share.join.askText', { host: props.host }))) === 'copied';
}
</script>
<template>
  <BTile :span="4" :label="t('share.join.title', { host })">
    <BEmpty v-if="state === 'expired'" icon="lock" :title="t('share.join.expired')" size="inline">
      {{ t('share.join.expiredNote', { host }) }}
      <template #action>
        <div class="acts">
          <BPressButton variant="primary" @click="askAgain">{{ asked ? t('share.join.askCopied') : t('share.join.ask') }}</BPressButton>
          <BPressButton variant="secondary" @click="emit('signin')">{{ t('share.join.signin') }}</BPressButton>
          <BPressButton v-if="passkey" variant="secondary" :loading="busy" @click="emit('passkey')">{{ t('share.join.passkey') }}</BPressButton>
        </div>
        <p v-if="notice" class="b-err" role="alert">{{ notice }}</p>
      </template>
    </BEmpty>
    <BEmpty v-else icon="cloud" :title="t('share.join.offline', { host })" size="inline">
      {{ t('share.join.offlineNote') }}
      <template #action>
        <BPressButton variant="primary" :loading="busy" @click="emit('retry')">{{ t('share.join.retry') }}</BPressButton>
      </template>
    </BEmpty>
  </BTile>
</template>
<style scoped>
.acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
</style>
