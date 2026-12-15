<script setup lang="ts">
import { BPressButton, t } from '@bitten/ui';
import { ref } from 'vue';
import { deviceKey } from '../lib/member-keys';
import { useTask } from '../lib/task';
import FormField from './FormField.vue';

/** SHARE-005 9: 이 기기 봉인 열쇠를 복구 비밀번호로 푸는 칸 하나. 잠긴 곳(내 그림·메시지)이 그 자리에서 연다. */
const emit = defineEmits<{ unlocked: [] }>();
const { busy, error, run } = useTask();
const recovery = ref('');
const unlock = () =>
  run(async () => {
    await deviceKey.unlock(recovery.value);
    recovery.value = '';
    emit('unlocked');
  });
</script>
<template>
  <form class="unlock" @submit.prevent="unlock">
    <FormField v-model="recovery" secret :label="t('share.account.recovery')" :error="error || undefined" @enter="unlock" />
    <BPressButton variant="primary" :disabled="!recovery.trim()" :loading="busy" @click="unlock">{{ t('gallery.shelf.unlock') }}</BPressButton>
  </form>
</template>
<style scoped>
.unlock{display:grid;gap:12px;width:min(100%,320px);text-align:left}
</style>
