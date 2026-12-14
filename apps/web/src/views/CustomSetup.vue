<script setup lang="ts">
import type { CustomDto } from '@bitten/contracts';
import { BConfirm, BModalSheet, BPressButton, BSegmented, BWell, t } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { draftOf, isDirty, REACHES, type Reach, savedFields } from '../lib/custom-draft';
import {
  groupPreview,
  groupReach,
  groupsOf,
  type OptionGroup,
  suggestedGroups,
  withGroupReach,
} from '../lib/option-groups';
import { inputName, setupLabels } from '../lib/options';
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
/** 한 줄 = 한 묶음(박스 하나). 자주 바꾸는 칸이 먼저 나온 순서를 그대로 따른다. */
const groups = computed(() => groupsOf(options.value));
/** 묶음 이름: 객체 안이면 「박스 1 · 지금 글」, 아니면 칸 이름. */
function title(g: OptionGroup): string {
  const [first] = g.members;
  if (!first) return g.id;
  if (first.key === g.id) return labels.value[first.key] ?? first.key;
  const base = inputName((first.input ?? '').split(' ').slice(0, 2).join(' '), first.label);
  const text = groupPreview(g);
  return text ? `${base} · ${text}` : base;
}
const suggested = computed(() => suggestedGroups(draft.value, groups.value));
const openSuggested = () => {
  draft.value = suggested.value.reduce((d, g) => withGroupReach(d, g, 'member'), draft.value);
};
const REACH_LABEL = {
  fixed: 'custom.reach.fixed',
  owner: 'custom.reach.owner',
  member: 'custom.reach.member',
} as const;
const reaches = REACHES.map((value) => ({ value, label: t(REACH_LABEL[value]) }));
/** 이미지 칸은 친구가 고칠 수 없다(SHARE-001 7: 참여자는 파일을 올리지 않는다). 고를 수 없게 하고 표시는 나까지. */
const ownerOnly = reaches.map((r) => (r.value === 'member' ? { ...r, disabled: true } : r));
const imageOnly = (g: OptionGroup) => g.members.some((o) => o.kind === 'image');
const shownReach = (g: OptionGroup): Reach | undefined => {
  const r = groupReach(draft.value, g);
  return imageOnly(g) && r === 'member' ? 'owner' : r;
};
const ask = ref<'delete' | 'discard'>();
function close() {
  if (isDirty(props.custom, draft.value)) ask.value = 'discard';
  else emit('done');
}

const setReach = (g: OptionGroup, reach: Reach) => {
  draft.value = withGroupReach(draft.value, g, reach);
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
      <div v-if="suggested.length" class="suggest">
        <p class="b-meta">{{ t('custom.setup.suggest', { count: suggested.length }) }}</p>
        <BPressButton variant="plain" type="button" @click="openSuggested">{{ t('custom.setup.suggestAction') }}</BPressButton>
      </div>
      <FoldList v-slot="{ item }" :items="groups" :noun="t('custom.option.noun')">
        <div class="toggle">
          <span class="name" :title="item.members[0]?.hint">{{ title(item) }}</span>
          <BSegmented :model-value="shownReach(item)" :label="title(item)" :options="imageOnly(item) ? ownerOnly : reaches" look="ink" even @update:model-value="(r: Reach) => setReach(item, r)" />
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
.name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.suggest{display:grid;gap:4px;justify-items:start;font-size:var(--fs-footnote);color:var(--ink-muted)}
</style>
