<script setup lang="ts">
import { BActionRow, BConfirm, BError, BPressButton, BTile, BToggle, t } from '@bitten/ui';
import { ref, watch } from 'vue';
import type { LeaveChoice } from '../lib/member-account';
import FormField from './FormField.vue';

/**
 * SHARE-007 참여자 나가기(그리기만). 차례: 「내 그림 받기」 안내 → 남길 것 고르기 + 비밀번호 → 되돌릴 수 없음 확인(UI-012 3).
 * 기본은 모두 지움(SHARE-007 3). 비밀번호 틀림 등 host 알림은 notice로 받아 그 자리에 보인다.
 */
const props = defineProps<{ host: string; busy?: boolean; notice?: string | undefined; startAt?: 'save' | 'choose' }>();
const emit = defineEmits<{ download: []; leave: [password: string, choice: LeaveChoice] }>();
const stage = ref<'save' | 'choose'>(props.startAt ?? 'save');
const keepOutcomes = ref(false);
const keepShared = ref(false);
const password = ref('');
const asking = ref(false);
/** 거절 알림은 다시 입력하기 시작하면 지운다(지난 시도의 오류가 새 입력에 남지 않게). */
const stale = ref(false);
watch(password, () => (stale.value = true));
watch(
  () => props.notice,
  () => (stale.value = false),
);
function confirm() {
  asking.value = false;
  emit('leave', password.value, { keepOutcomes: keepOutcomes.value, keepShared: keepShared.value });
}
</script>
<template>
  <BTile :span="4" :label="t('share.leave.label')" class="leave">
    <template v-if="stage === 'save'">
      <p class="b-meta">{{ t('share.leave.saveFirst') }}</p>
      <div class="acts">
        <BPressButton variant="primary" @click="emit('download')">{{ t('share.leave.download') }}</BPressButton>
        <BPressButton variant="secondary" @click="stage = 'choose'">{{ t('share.account.next') }}</BPressButton>
      </div>
    </template>
    <form v-else class="leave__form" @submit.prevent="asking = !!password">
      <BActionRow :title="t('share.leave.keepOutcomes')" :note="t('share.leave.keepOutcomesNote')">
        <BToggle v-model="keepOutcomes" :label="t('share.leave.keepOutcomes')" />
      </BActionRow>
      <BActionRow :title="t('share.leave.keepShared')" :note="t('share.leave.keepSharedNote', { left: t('share.gallery.leftMember') })">
        <BToggle v-model="keepShared" :label="t('share.leave.keepShared')" />
      </BActionRow>
      <FormField v-model="password" secret :label="t('share.account.password')" :note="t('share.leave.passwordNote')" @enter="asking = !!password" />
      <BError v-if="notice && !stale" :text="notice" />
      <div class="acts">
        <BPressButton variant="danger" :disabled="!password" :loading="busy" @click="asking = true">{{ t('share.leave.action') }}</BPressButton>
        <BPressButton variant="secondary" @click="stage = 'save'">{{ t('share.account.back') }}</BPressButton>
      </div>
    </form>
    <BConfirm
      v-if="asking"
      :title="t('share.leave.confirmTitle', { host })"
      :body="t('share.leave.confirmBody')"
      :action="t('share.leave.action')"
      :cancel="t('common.action.cancel')"
      @confirm="confirm"
      @cancel="asking = false"
    />
  </BTile>
</template>
<style scoped>
.leave,.leave__form{display:grid;gap:var(--gap-tile)}
.acts{display:flex;flex-wrap:wrap;gap:8px}
</style>
