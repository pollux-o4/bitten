<script setup lang="ts">
import { BPressButton, BTile, t } from '@bitten/ui';
import { ref } from 'vue';
import { inviteCodeFrom } from '../lib/share-api';
import { useAsk } from '../lib/use-ask';
import FormField from './FormField.vue';

/**
 * SHARE-001 4a 처음 온 사람의 입구: 받은 초대 링크 붙여넣기 · 초대 부탁하기 · 이미 계정 있음(로그인).
 * 붙여넣은 글은 이 칸이 판정하고(inviteCodeFrom) 찾은 코드만 올려 보낸다.
 */
const props = defineProps<{ host: string; busy?: boolean; passkey?: boolean; notice?: string | undefined }>();
const emit = defineEmits<{ code: [code: string]; signin: []; passkey: [] }>();
const pasted = ref('');
const bad = ref(false);
function submit() {
  if (!pasted.value.trim()) return;
  const code = inviteCodeFrom(pasted.value);
  bad.value = !code;
  if (code) emit('code', code);
}
const { copied, ask } = useAsk(() => t('share.welcome.askText', { host: props.host }));
</script>
<template>
  <BTile :span="4" :label="t('share.welcome.title', { host })">
    <form class="welcome" @submit.prevent="submit">
      <p class="b-meta">{{ t('share.welcome.note', { host }) }}</p>
      <FormField v-model="pasted" :label="t('share.welcome.paste')" :note="t('share.welcome.pasteNote')" :error="bad ? t('share.welcome.pasteBad') : undefined" @enter="submit" />
      <div class="acts">
        <BPressButton variant="primary" :disabled="!pasted.trim()" @click="submit">{{ t('share.welcome.next') }}</BPressButton>
        <BPressButton variant="secondary" @click="ask">{{ copied ? t('share.join.askCopied') : t('share.welcome.ask') }}</BPressButton>
      </div>
      <div class="acts">
        <BPressButton variant="plain" @click="emit('signin')">{{ t('share.welcome.signin') }}</BPressButton>
        <BPressButton v-if="passkey" variant="plain" :loading="busy" @click="emit('passkey')">{{ t('share.join.passkey') }}</BPressButton>
      </div>
      <p v-if="notice" class="b-err" role="alert">{{ notice }}</p>
    </form>
  </BTile>
</template>
<style scoped>
.welcome{display:grid;gap:var(--gap-tile)}
.acts{display:flex;flex-wrap:wrap;gap:8px}
.acts > *{flex:1 1 140px}
</style>
