<script setup lang="ts">
import type { CustomDto } from '@bitten/contracts';
import { BConfirm, BModalSheet, BPressButton, BSegmented, BWell, t } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { draftOf, isDirty, REACHES, type Reach, reachOf, savedFields, withReach } from '../lib/custom-draft';
import { setupLabels } from '../lib/options';
import { useBitten } from '../lib/store';
import { keyFirst } from '../lib/workflowSections';
import FoldList from './FoldList.vue';

/** CUS-001 설정: 이름과 칸마다 누가 바꾸는가(고정·나·친구). 고정 칸은 지금 값으로 실행된다. 편집본(draft)에만 쓰고 저장할 때 반영, 취소는 편집본을 버리고 실행 화면으로. */
const props = defineProps<{ custom: CustomDto }>();
const emit = defineEmits<{ done: [] }>();
const { details, detail, saveCustom, removeCustom } = useBitten();
const draft = ref(draftOf(props.custom));
watchEffect(() => void detail(props.custom.workflow));
const options = computed(() => keyFirst(details.get(props.custom.workflow)?.options ?? []));
const labels = computed(() => setupLabels(options.value));
const REACH_LABEL = {
  fixed: 'custom.reach.fixed',
  owner: 'custom.reach.owner',
  member: 'custom.reach.member',
} as const;
const reaches = REACHES.map((value) => ({ value, label: t(REACH_LABEL[value]) }));
/** 이미지 칸은 친구가 고칠 수 없다(SHARE-001 7: 참여자는 파일을 올리지 않는다). 고를 수 없게 하고 표시는 나까지. */
const ownerOnly = reaches.map((r) => (r.value === 'member' ? { ...r, disabled: true } : r));
const shownReach = (key: string, kind: string): Reach => {
  const r = reachOf(draft.value, key);
  return kind === 'image' && r === 'member' ? 'owner' : r;
};
const ask = ref<'delete' | 'discard'>();
function close() {
  if (isDirty(props.custom, draft.value)) ask.value = 'discard';
  else emit('done');
}

const setReach = (key: string, reach: Reach) => {
  draft.value = withReach(draft.value, key, reach);
};
async function save() {
  const fields = savedFields(
    draft.value,
    options.value.map((o) => o.key),
  );
  if (fields && (await saveCustom({ ...props.custom, ...fields }))) emit('done');
}
async function remove() {
  await removeCustom(props.custom.id);
  emit('done');
}
</script>
<template>
  <!-- 앱 시트 규칙: 제목 + 닫기(=취소, 편집본 버림) + 아래 고정 저장. 삭제는 본문 맨 아래 빨간 글자로 떨어뜨린다. -->
  <BModalSheet :title="t('custom.setup.title')" :close-label="t('common.action.cancel')" @close="close">
    <form id="custom-setup" class="b-form" @submit.prevent="save">
      <BWell v-model="draft.name" :label="t('custom.setup.nameLabel')" :rows="1" />
      <p class="b-meta">{{ t('custom.setup.hint') }}</p>
      <FoldList v-slot="{ item }" :items="options" :noun="t('custom.option.noun')">
        <div class="toggle">
          <span>{{ labels[item.key] ?? item.key }}</span>
          <BSegmented :model-value="shownReach(item.key, item.kind)" :label="labels[item.key] ?? item.key" :options="item.kind === 'image' ? ownerOnly : reaches" look="ink" even @update:model-value="setReach(item.key, $event)" />
        </div>
      </FoldList>
      <BPressButton variant="plain" type="button" class="del" @click="ask = 'delete'">{{ t('custom.action.delete') }}</BPressButton>
    </form>
    <template #foot>
      <BPressButton variant="primary" class="primary" type="submit" form="custom-setup" :disabled="!draft.name.trim()">{{ t('custom.action.save') }}</BPressButton>
    </template>
    <Transition name="v-sheet">
      <BConfirm v-if="ask === 'delete'" :title="t('custom.delete.confirm', { name: custom.name })" :body="t('custom.delete.body')"
        :action="t('custom.action.delete')" :cancel="t('common.action.cancel')" @confirm="remove" @cancel="ask = undefined" />
      <BConfirm v-else-if="ask === 'discard'" :title="t('custom.discard.confirm')" :body="t('custom.discard.body')"
        :action="t('custom.discard.action')" :cancel="t('common.action.cancel')" @confirm="emit('done')" @cancel="ask = undefined" />
    </Transition>
  </BModalSheet>
</template>
<style scoped>
.del{color:var(--danger);justify-self:center}
.toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:var(--fs-footnote)}
</style>
