<script setup lang="ts">
import { BModalSheet, BPressButton, BSegmented, BToggle, t } from '@bitten/ui';
import { computed } from 'vue';
import {
  activePicks,
  clearPicks,
  familiesOf,
  SORTS,
  setPick,
  setSort,
  TASKS,
  type TemplateAnswer,
  type TemplateFilter,
  type TemplateFinder,
  togglePick,
} from '../lib/templateFilter';
import { SORT_DIRECTIONS, SORT_ICON, SORT_LABEL, TASK_ICON, TASK_LABEL } from '../lib/templateLabels';
import FilterSection from './FilterSection.vue';
import TemplateFacet from './TemplateFacet.vue';

/**
 * WF-002 정렬과 필터 한 장. 고르는 즉시 뒤 목록에 반영되고(적용 단추 없음), 아래 버튼은 결과 수를 알리며 닫는다.
 * 순서는 큰 것에서 작은 것으로: 목록 전체의 순서(기준 → 방향) → 어디서 → 무엇을 → 어떤 모델로.
 */
const props = defineProps<{ finder: TemplateFinder; answer: TemplateAnswer; anchor?: HTMLElement | undefined }>();
const emit = defineEmits<{ close: [] }>();
const find = defineModel<TemplateFilter>('find', { required: true });

const runs = [
  { value: '', label: t('official.runs.all'), icon: 'layers' },
  { value: 'local', label: t('official.runs.local'), icon: 'monitor' },
  { value: 'api', label: t('official.runs.api'), icon: 'cloud' },
] as const;
const tasks = TASKS.map((value) => ({ value, label: TASK_LABEL[value], icon: TASK_ICON[value] }));
const sorts = SORTS.map((value) => ({ value, label: SORT_LABEL[value], icon: SORT_ICON[value] }));
const directions = computed(() => SORT_DIRECTIONS[find.value.sort]?.map((d, value) => ({ ...d, value })));
const models = computed(() => familiesOf(props.finder).map((value) => ({ value, label: value })));
const hits = computed(() => props.answer.hits.length);
</script>
<template>
  <BModalSheet :title="t('official.filter.open')" :close-label="t('official.filter.close')" :anchor="anchor" @close="emit('close')">
    <template #lead>
      <BPressButton variant="plain" :disabled="!activePicks(find).length" @click="clearPicks(find)">{{ t('official.filter.clear') }}</BPressButton>
    </template>
    <div class="sections">
      <FilterSection :label="t('official.sort.label')">
        <BSegmented :model-value="find.sort" look="ink" :label="t('official.sort.label')" :options="sorts" @update:model-value="setSort(find, $event)" />
        <!-- 기준을 고른 다음 그 기준의 방향을 고른다. 방향이 없는 추천은 같은 자리에 무슨 순서인지 적어 아래가 흔들리지 않는다. -->
        <BSegmented v-if="directions" :key="find.sort" class="direction" look="ink" :label="t('official.sort.direction')" :options="directions"
          :model-value="Number(find.reverse)" @update:model-value="find.reverse = $event === 1" />
        <p v-else class="hint">{{ t('official.sort.bestHint') }}</p>
      </FilterSection>
      <FilterSection :label="t('official.runs.label')">
        <BSegmented look="ink" :model-value="find.picks.runs[0] ?? ''" :label="t('official.runs.label')" :options="runs" @update:model-value="setPick(find, 'runs', $event)" />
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
/* 칸이 생긴 만큼 시트 여백을 조금 내어 준다. */
.sections{display:grid;gap:6px;margin-inline:-6px}
.direction :deep(.seg__opt){flex-direction:row;gap:8px;padding-block:6px 10px}
.hint{display:flex;align-items:center;justify-content:center;min-height:var(--touch);margin:0;font-size:var(--fs-footnote);color:var(--ink-muted)}
.row{display:flex;align-items:center;gap:12px;min-height:var(--touch)}
.row-text{flex:1;margin:0;display:grid;gap:2px}
.row-text small{font-size:var(--fs-caption);color:var(--ink-muted)}
</style>
