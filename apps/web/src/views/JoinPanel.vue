<script setup lang="ts">
import { BEmpty, BPressButton, BTile, t } from '@bitten/ui';
import { ref } from 'vue';
import { shareOrCopy } from '../lib/clipboard';
import FormField from './FormField.vue';

/**
 * SHARE-001 4·4a 참여자 입구 중 계정 칸이 아닌 갈래: 처음 온 사람(환영)·초대 만료·PC 꺼짐.
 * 초대가 살아 있으면 계정 만들기(AccountPanel, SHARE-005). 환영·만료 화면에서도 계정이 있으면 로그인으로 들어온다(다른 기기).
 */
type GateState = 'welcome' | 'expired' | 'offline';
const props = defineProps<{
  state: GateState;
  host: string;
  busy?: boolean;
  passkey?: boolean;
  notice?: string | undefined;
}>();
const emit = defineEmits<{ retry: []; passkey: []; signin: []; paste: [text: string] }>();
/** 4a: 붙여넣은 초대 링크. 못 알아보면 부모가 bad를 켠다. */
const pasted = ref('');
const bad = defineModel<boolean>('bad', { default: false });
/** 환영·만료 화면의 다음 행동: 방장에게 보낼 부탁 문장을 공유 시트로(없으면 복사). */
const asked = ref(false);
async function askAgain() {
  const text = t(props.state === 'welcome' ? 'share.welcome.askText' : 'share.join.askText', { host: props.host });
  asked.value = (await shareOrCopy(text)) === 'copied';
}
function submitPaste() {
  bad.value = false;
  if (pasted.value.trim()) emit('paste', pasted.value);
}
</script>
<template>
  <BTile v-if="state === 'welcome'" :span="4" :label="t('share.welcome.title', { host })">
    <form class="welcome" @submit.prevent="submitPaste">
      <p class="b-meta">{{ t('share.welcome.note', { host }) }}</p>
      <FormField v-model="pasted" :label="t('share.welcome.paste')" :note="t('share.welcome.pasteNote')" :error="bad ? t('share.welcome.pasteBad') : undefined" @enter="submitPaste" />
      <div class="acts">
        <BPressButton variant="primary" :disabled="!pasted.trim()" @click="submitPaste">{{ t('share.welcome.next') }}</BPressButton>
        <BPressButton variant="secondary" @click="askAgain">{{ asked ? t('share.join.askCopied') : t('share.welcome.ask') }}</BPressButton>
      </div>
      <div class="acts">
        <BPressButton variant="plain" @click="emit('signin')">{{ t('share.welcome.signin') }}</BPressButton>
        <BPressButton v-if="passkey" variant="plain" :loading="busy" @click="emit('passkey')">{{ t('share.join.passkey') }}</BPressButton>
      </div>
      <p v-if="notice" class="b-err" role="alert">{{ notice }}</p>
    </form>
  </BTile>
  <BTile v-else :span="4" :label="t('share.join.title', { host })">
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
.welcome{display:grid;gap:var(--gap-tile)}
.welcome .acts > *{flex:1 1 140px}
</style>
