<script setup lang="ts">
import { BEmpty, BPressButton, BTile, BWell, t } from '@bitten/ui';
import { computed, ref } from 'vue';

/**
 * SHARE-001 4 참여자 첫 화면: 링크를 열면 이름 하나만 묻는다(계정·설치·로그인 없음).
 * 이름 규칙의 정본은 domain `memberName`(host가 다시 검사), 여기는 입력 중 단추 막기만 한다.
 */
export type JoinState = 'invite' | 'expired' | 'offline';
const props = defineProps<{ state: JoinState; host: string; busy?: boolean }>();
const emit = defineEmits<{ join: [name: string]; retry: [] }>();
const name = ref('');
const ready = computed(() => {
  const n = [...name.value.trim()].length;
  return n > 0 && n <= 20;
});
function join() {
  if (ready.value && !props.busy) emit('join', name.value.trim());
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
</style>
