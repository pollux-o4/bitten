<script setup lang="ts">
import type { CustomDto } from '@bitten/contracts';
import { BConfirm, BModalSheet, BPressButton, BToggle, BWell, t } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { draftOf, isDirty, savedFields } from '../lib/custom-draft';
import { setupLabels } from '../lib/options';
import { useBitten } from '../lib/store';
import FoldList from './FoldList.vue';

/** CUS-001 설정: 이름과 노출 토글. 끈 옵션은 지금 값으로 고정된다. 편집본(draft)에만 쓰고 저장할 때 반영, 취소는 편집본을 버리고 실행 화면으로. */
const props = defineProps<{ custom: CustomDto }>();
const emit = defineEmits<{ done: [] }>();
const { details, detail, saveCustom, removeCustom } = useBitten();
const name = ref(props.custom.name);
const exposed = ref<ReadonlySet<string>>(draftOf(props.custom).exposed);
watchEffect(() => void detail(props.custom.workflow));
const options = computed(() => details.get(props.custom.workflow)?.options ?? []);
const labels = computed(() => setupLabels(options.value));
const draft = computed(() => ({ name: name.value, exposed: exposed.value }));
const ask = ref<'delete' | 'discard'>();
function close() {
  if (isDirty(props.custom, draft.value)) ask.value = 'discard';
  else emit('done');
}

function setExposed(key: string, on: boolean) {
  const next = new Set(exposed.value);
  if (on) next.add(key);
  else next.delete(key);
  exposed.value = next;
}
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
      <BWell v-model="name" :label="t('custom.setup.nameLabel')" :rows="1" />
      <p class="b-meta">{{ t('custom.setup.hint') }}</p>
      <FoldList v-slot="{ item }" :items="options" :noun="t('custom.option.noun')">
        <div class="toggle">
          <span>{{ labels[item.key] ?? item.key }}</span>
          <BToggle :model-value="exposed.has(item.key)" :label="labels[item.key] ?? item.key" @update:model-value="setExposed(item.key, $event)" />
        </div>
      </FoldList>
      <BPressButton variant="plain" type="button" class="del" @click="ask = 'delete'">{{ t('custom.action.delete') }}</BPressButton>
    </form>
    <template #foot>
      <BPressButton variant="primary" class="primary" type="submit" form="custom-setup" :disabled="!name.trim()">{{ t('custom.action.save') }}</BPressButton>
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
