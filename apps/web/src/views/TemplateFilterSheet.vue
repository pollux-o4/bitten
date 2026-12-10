<script setup lang="ts">
import { BChip, BModalSheet, BPressButton, BSegmented, BToggle, t } from '@bitten/ui';
import { computed } from 'vue';
import {
  activePicks,
  clearPicks,
  familiesOf,
  SORTS,
  setPick,
  TASKS,
  type TemplateAnswer,
  type TemplateFilter,
  type TemplateFinder,
  togglePick,
} from '../lib/templateFilter';
import { SORT_LABEL, TASK_LABEL } from '../lib/templateLabels';
import FilterSection from './FilterSection.vue';
import TemplateFacet from './TemplateFacet.vue';

/**
 * WF-002 필터와 정렬 한 장. 고르는 즉시 뒤 목록에 반영되고(적용 단추 없음), 아래 버튼은 결과 수를 알리며 닫는다.
 * 순서는 자주 쓰는 것부터: 정렬 → 실행 환경 → 작업 → 모델.
 */
const props = defineProps<{ finder: TemplateFinder; answer: TemplateAnswer; anchor?: HTMLElement | undefined }>();
const emit = defineEmits<{ close: [] }>();
const find = defineModel<TemplateFilter>('find', { required: true });

const runs = [
  { value: '', label: t('official.runs.all') },
  { value: 'local', label: t('official.runs.local') },
  { value: 'api', label: t('official.runs.api') },
];
const tasks = TASKS.map((value) => ({ value, label: TASK_LABEL[value] }));
const models = computed(() => familiesOf(props.finder).map((value) => ({ value, label: value })));
const hits = computed(() => props.answer.hits.length);
</script>
<template>
  <BModalSheet :title="t('official.filter.open')" :close-label="t('official.filter.close')" :anchor="anchor" @close="emit('close')">
    <template #lead>
      <BPressButton :disabled="!activePicks(find).length" @click="clearPicks(find)">{{ t('official.filter.clear') }}</BPressButton>
    </template>
    <div class="sections">
      <FilterSection :label="t('official.sort.label')">
        <div class="chips">
          <BChip v-for="s in SORTS" :key="s" :pressed="find.sort === s" @toggle="find.sort = s">{{ SORT_LABEL[s] }}</BChip>
        </div>
      </FilterSection>
      <FilterSection :label="t('official.runs.label')">
        <BSegmented :model-value="find.picks.runs[0] ?? ''" :label="t('official.runs.label')" :options="runs" @update:model-value="setPick(find, 'runs', $event)" />
        <div v-if="finder.totals.ready.size" class="row">
          <p class="row-text">{{ t('official.filter.ready') }}<small>{{ t('official.filter.readyHint') }}</small></p>
          <BToggle :model-value="find.picks.ready.length > 0" @update:model-value="togglePick(find, 'ready', 'ready')" :label="t('official.filter.ready')" />
        </div>
      </FilterSection>
      <TemplateFacet :picked="find.picks.tasks" @toggle="togglePick(find, 'tasks', $event)" :label="t('official.task.label')" :options="tasks" :counts="answer.counts.tasks" />
      <TemplateFacet v-if="models.length" :picked="find.picks.families" @toggle="togglePick(find, 'families', $event)" :label="t('official.model.label')" :options="models" :counts="answer.counts.families" :search="t('official.model.search')" />
    </div>
    <template #foot>
      <BPressButton variant="primary" :disabled="!hits" @click="emit('close')">
        <span aria-live="polite">{{ hits ? t('official.filter.show', { count: hits }) : t('official.filter.none') }}</span>
      </BPressButton>
    </template>
  </BModalSheet>
</template>
<style scoped>
.sections{display:grid;gap:28px}
.row{display:flex;align-items:center;gap:12px;min-height:var(--touch)}
.row-text{flex:1;margin:0;display:grid;gap:2px}
.row-text small{font-size:var(--fs-caption);color:var(--ink-muted)}
</style>
