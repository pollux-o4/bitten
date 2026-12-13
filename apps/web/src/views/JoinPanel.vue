<script setup lang="ts">
import { memberName } from '@bitten/contracts';
import { BEmpty, BPressButton, BTile, BWell, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { shareOrCopy } from '../lib/clipboard';

/**
 * SHARE-001 4 참여자 첫 화면: 링크를 열면 이름 하나만 묻는다(계정·설치·로그인 없음).
 * 이름 규칙의 정본은 contracts `memberName`(host도 같은 함수로 다시 검사).
 */
type JoinState = 'invite' | 'expired' | 'offline';
const props = defineProps<{
  state: JoinState;
  host: string;
  busy?: boolean;
  passkey?: boolean;
  notice?: string | undefined;
}>();
const emit = defineEmits<{ join: [name: string]; retry: []; passkey: [] }>();
const name = ref('');
const checked = computed(() => memberName(name.value));
const ready = computed(() => 'ok' in checked.value);
/** 만료 화면의 다음 행동: 방장에게 보낼 부탁 문장을 공유 시트로(없으면 복사). */
const asked = ref(false);
async function askAgain() {
  asked.value = (await shareOrCopy(t('share.join.askText', { host: props.host }))) === 'copied';
}
function join() {
  if ('ok' in checked.value && !props.busy) emit('join', checked.value.ok);
}
</script>
<template>
  <BTile :span="4" :label="t('share.join.title', { host })">
    <form v-if="state === 'invite'" class="join" @submit.prevent="join">
      <label class="field">
        <span class="b-meta">{{ t('share.join.nameLabel') }}</span>
        <BWell v-model="name" :label="t('share.join.nameLabel')" :rows="1" :placeholder="t('share.join.namePlaceholder')" @enter="join" />
        <span class="b-meta">{{ t('share.join.nameNote', { host }) }}</span>
      </label>
      <BPressButton variant="primary" :disabled="!ready" :loading="busy" @click="join">{{ t('share.join.enter') }}</BPressButton>
    </form>
    <BEmpty v-else-if="state === 'expired'" icon="lock" :title="t('share.join.expired')" size="inline">
      {{ t('share.join.expiredNote', { host }) }}
      <template #action>
        <div class="acts">
          <BPressButton variant="primary" @click="askAgain">{{ asked ? t('share.join.askCopied') : t('share.join.ask') }}</BPressButton>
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
.join{display:grid;gap:var(--gap-tile)}
.field{display:grid;gap:calc(var(--gap-tile) / 2)}
.acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
</style>
