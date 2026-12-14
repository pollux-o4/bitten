<script setup lang="ts">
import type { CustomDto } from '@bitten/contracts';
import { BChoiceList, BConfirm, BListGroup, BListRow, BModalSheet, BPressButton, BSearch, BWell, t } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { draftOf, isDirty, openCount, type Reach, savedFields, withValue } from '../lib/custom-draft';
import {
  currentOf,
  filterSections,
  reachChoices,
  reachTag,
  rowPreview,
  rowsReach,
  type SheetRow,
  sheetSections,
} from '../lib/custom-sheet';
import { withGroupReach } from '../lib/option-groups';
import { useBitten } from '../lib/store';
import OptionField from './OptionField.vue';

/**
 * CUS-001 설정: 이름과 칸마다 누가 바꾸는가(고정·나·친구)와 커스텀 값. 목록은 「홈에 보이는 칸」 → 값 배치 묶음, 찾기로 거른다.
 * 줄을 누르면 그 칸 시트(값 + 범위), 묶음 머리 「모두 바꾸기」는 묶음 전체 범위. 편집본(draft)에만 쓰고 저장할 때 반영.
 */
const props = defineProps<{ custom: CustomDto }>();
const emit = defineEmits<{ done: [] }>();
const { details, detail, saveCustom, removeCustom } = useBitten();
const draft = ref(draftOf(props.custom));
watchEffect(() => void detail(props.custom.workflow));
const wf = computed(() => details.get(props.custom.workflow));
const options = computed(() => wf.value?.options ?? []);
const sections = computed(() => sheetSections(options.value, props.custom.exposed, wf.value?.layout));
const query = ref('');
const shown = computed(() => filterSections(sections.value, query.value, draft.value.values));
const rowCount = computed(() => sections.value.reduce((n, s) => n + s.rows.length, 0));
/** 찾기는 한 화면(4±1 묶음)을 넘을 때만. */
const searchable = computed(() => rowCount.value > 8);

function setReach(rows: readonly SheetRow[], reach: Reach) {
  draft.value = rows.reduce((d, r) => withGroupReach(d, r.group, reach), draft.value);
}

/** 열린 칸 시트: 줄 하나(값 + 범위) 또는 묶음 전체(범위만). */
const target = ref<{ title: string; rows: readonly SheetRow[] }>();
const single = computed(() => (target.value?.rows.length === 1 ? target.value.rows[0] : undefined));
const setValue = (key: string, v: unknown) => {
  draft.value = withValue(draft.value, key, v);
};

const tagProps = (r: SheetRow) => {
  const { tag, tone } = reachTag(rowsReach(draft.value, [r]));
  return { tag, tagTone: tone };
};

const ask = ref<'delete' | 'discard'>();
function close() {
  if (isDirty(props.custom, draft.value)) ask.value = 'discard';
  else emit('done');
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
    <form id="custom-setup" class="b-form setup" @submit.prevent="save">
      <BWell v-model="draft.name" :label="t('custom.setup.nameLabel')" :rows="1" />
      <BSearch v-if="searchable" v-model="query" :label="t('custom.setup.search')" :placeholder="t('custom.setup.searchHint')" />
      <BListGroup v-for="s in shown" :key="s.key" :title="s.title" :count="s.rows.length">
        <template v-if="s.rows.length > 1" #actions>
          <BPressButton variant="plain" type="button" class="all" @click="target = { title: t('custom.setup.allTitle', { name: s.title, count: s.rows.length }), rows: s.rows }">
            {{ t('custom.setup.all') }}
          </BPressButton>
        </template>
        <BListRow v-for="r in s.rows" :key="r.id" :title="r.title" :meta="rowPreview(r, draft.values) || r.type" v-bind="tagProps(r)"
          @select="target = { title: r.title, rows: [r] }" />
      </BListGroup>
      <p v-if="!shown.length" class="b-meta empty">{{ t('custom.setup.empty') }}</p>
      <BPressButton variant="plain" type="button" class="del" @click="ask = 'delete'">{{ t('custom.action.delete') }}</BPressButton>
    </form>
    <template #foot>
      <BPressButton variant="primary" class="primary" type="submit" form="custom-setup" :disabled="!draft.name.trim()">
        {{ t('custom.setup.saveCount', { count: openCount(draft) }) }}
      </BPressButton>
    </template>
    <Transition name="v-sheet">
      <BModalSheet v-if="target" :title="target.title" :close-label="t('custom.setup.close')" fit @close="target = undefined">
        <div class="b-form field">
          <template v-if="single">
            <OptionField v-for="o in single.group.members" :key="o.key" :option="o" :label="single.group.members.length > 1 ? o.input : t('custom.setup.value')"
              :model-value="currentOf(o, draft.values)" @update:model-value="(v: unknown) => setValue(o.key, v)" />
          </template>
          <BChoiceList :model-value="rowsReach(draft, target.rows)" :label="target.title" :options="reachChoices(target.rows)" @update:model-value="(r: Reach) => target && setReach(target.rows, r)" />
        </div>
        <template #foot>
          <BPressButton variant="primary" class="primary" type="button" @click="target = undefined">{{ t('custom.setup.done') }}</BPressButton>
        </template>
      </BModalSheet>
    </Transition>
    <Transition name="v-sheet">
      <BConfirm v-if="ask === 'delete'" :title="t('custom.delete.confirm', { name: custom.name })" :body="t('custom.delete.body')"
        :action="t('custom.action.delete')" :cancel="t('common.action.cancel')" @confirm="remove" @cancel="ask = undefined" />
      <BConfirm v-else-if="ask === 'discard'" :title="t('custom.discard.confirm')" :body="t('custom.discard.body')"
        :action="t('custom.discard.action')" :cancel="t('common.action.cancel')" @confirm="emit('done')" @cancel="ask = undefined" />
    </Transition>
  </BModalSheet>
</template>
<style scoped>
.b-form.setup{gap:16px}
.setup .lg{margin-block:0}
.all{font-size:var(--fs-footnote);color:var(--tint-ink)}
.empty{text-align:center;padding:24px 0}
.del{color:var(--danger);justify-self:center}
.field{gap:16px}
</style>
