<script setup lang="ts">
import type { CustomDto } from '@bitten/contracts';
import {
  BChoiceList,
  BConfirm,
  BIcon,
  BListGroup,
  BListRow,
  BModalSheet,
  BPressButton,
  BSearch,
  BWell,
  t,
} from '@bitten/ui';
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

/** CUS-001 */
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
const searchable = computed(() => rowCount.value > 8);

function setReach(rows: readonly SheetRow[], reach: Reach) {
  draft.value = rows.reduce((d, r) => withGroupReach(d, r.group, reach), draft.value);
}

const target = ref<{ title: string; rows: readonly SheetRow[] }>();
const single = computed(() => (target.value?.rows.length === 1 ? target.value.rows[0] : undefined));
const setValue = (key: string, v: unknown) => {
  draft.value = withValue(draft.value, key, v);
};

// 홈 노출은 줄 끝 스위치로 바로: 켜면 '나', 끄면 '고정'. 누가 바꾸는지는 줄을 눌러 고름.
const shownHome = (r: SheetRow) => rowsReach(draft.value, [r]) !== 'fixed';
const setHome = (r: SheetRow, on: boolean) => setReach([r], on ? 'owner' : 'fixed');
// 꼬리표는 기본(나)과 다를 때만: 친구도 바꿈·섞임.
const tagProps = (r: SheetRow) => {
  const reach = rowsReach(draft.value, [r]);
  if (reach === 'owner' || reach === 'fixed') return {};
  const { tag, tone } = reachTag(reach);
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
          @select="target = { title: r.title, rows: [r] }">
          <template #actions>
            <!-- 홈 노출은 눈 단추: 값 자체가 스위치인 칸(묶음 켜기 등)과 헷갈리지 않게(레이어 보이기 관례). -->
            <BPressButton variant="plain" shape="round" class="eye" :class="{ on: shownHome(r) }" :aria-pressed="shownHome(r)" :label="t('custom.setup.showHome', { name: r.title })"
              :title="t('custom.setup.showHome', { name: r.title })" @click="setHome(r, !shownHome(r))">
              <BIcon :name="shownHome(r) ? 'eye' : 'hide'" :size="20" />
            </BPressButton>
          </template>
        </BListRow>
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
.eye{color:var(--ink-muted);opacity:.55;transition:color var(--dur-fast) ease,opacity var(--dur-fast) ease}
.eye.on{color:var(--tint-ink);opacity:1}
</style>
