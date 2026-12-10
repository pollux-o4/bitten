<script setup lang="ts">
import { BChip, BPressButton, BSearch, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import FilterSection from './FilterSection.vue';

/**
 * WF-002 여러 개 고르는 조건 하나. 한 번에 다섯 개까지만 보이고(4±1), 더 있으면 찾거나 펼친다.
 * 개수는 다른 조건을 적용한 결과라서, 0개인 값은 고를 수 없다(빈 화면으로 가는 길을 막는다).
 */
const props = defineProps<{
  label: string;
  options: readonly { value: string; label: string }[];
  counts: ReadonlyMap<string, number>;
  picked: readonly string[];
  search?: string;
}>();
const emit = defineEmits<{ toggle: [value: string] }>();
const FIRST = 5;

const query = ref('');
const open = ref(false);
const root = ref<{ $el: HTMLElement }>();
const found = computed(() => {
  const q = query.value.trim().toLowerCase();
  return q ? props.options.filter((o) => o.label.toLowerCase().includes(q)) : props.options;
});
/** 접혀 있어도 고른 것은 늘 보인다. */
const shown = computed(() =>
  open.value || query.value.trim()
    ? found.value
    : found.value.filter((o, i) => i < FIRST || props.picked.includes(o.value)),
);
</script>
<template>
  <FilterSection ref="root" :class="{ searchable: search }" :label="label">
    <BSearch v-if="search" v-model="query" :label="search" :placeholder="search" @focusin="root?.$el.scrollIntoView({ block: 'start' })" />
    <div class="chips">
      <BChip v-for="o in shown" :key="o.value" :pressed="picked.includes(o.value)"
        :count="counts.get(o.value) ?? 0" :disabled="!counts.get(o.value) && !picked.includes(o.value)" @toggle="emit('toggle', o.value)">
        {{ o.label }}
      </BChip>
    </div>
    <p v-if="!found.length" class="b-meta" role="status">{{ t('official.model.none') }}</p>
    <BPressButton v-if="options.length > FIRST && !query.trim()" class="more" :aria-expanded="open" @click="open = !open">
      {{ open ? t('official.facet.less') : t('official.facet.more', { count: options.length }) }}
    </BPressButton>
  </FilterSection>
</template>
<style scoped>
/* 찾는 동안 위로 붙여, 결과가 줄어도 검색 칸이 움직이거나 아래 버튼에 가리지 않게 한다. */
.searchable{min-height:60dvh;align-content:start;scroll-margin-top:8px}
.chips>*{max-width:100%}
.chips>:disabled{opacity:.4}
.more{justify-self:start;font-size:var(--fs-footnote)}
</style>
