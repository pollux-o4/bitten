<script setup lang="ts">
import { MODEL_DIR_ROOT, type ModelDirDto, type ModelFileSort } from '@bitten/contracts';
import { BChip, BIcon, BSegmented, t } from '@bitten/ui';
import { computed, nextTick, ref, watch } from 'vue';

/** HOST-003 모델 파일 필터 막대: 결과 수 · 정렬 · 하위 폴더 칩(둘 이상일 때만). 상태는 부모가 v-model로 갖는다. */
const props = defineProps<{ total: number; shown: number; dirs: readonly ModelDirDto[] }>();
const sort = defineModel<ModelFileSort>('sort', { required: true });
const dir = defineModel<string | undefined>('dir');

const SORTS = [
  { value: 'size', label: t('models.sort.size') },
  { value: 'name', label: t('models.sort.name') },
] as const satisfies readonly { value: ModelFileSort; label: string }[];
const dirLabel = (d: string) => (d === MODEL_DIR_ROOT ? t('models.dir.root') : d);
const dirTotal = computed(() => props.dirs.reduce((n, d) => n + d.files, 0));
const pick = (d?: string) => {
  dir.value = dir.value === d ? undefined : d;
};

/** 고른 칩이 가로 스크롤 밖이면 보이게 한다(좁은 화면). */
const bar = ref<HTMLElement>();
watch(dir, async () => {
  await nextTick();
  bar.value?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
});
</script>
<template>
  <div class="toolbar">
    <p class="b-meta count" role="status" aria-live="polite">
      {{ t('models.files.total', { count: total }) }}<template v-if="shown < total">{{ t('models.files.shown', { count: shown }) }}</template>
    </p>
    <BSegmented v-model="sort" :label="t('models.sort.label')" :options="SORTS" class="sort" />
  </div>
  <div v-if="dirs.length > 1" ref="bar" class="dirs b-chips b-scroll-x" role="group" :aria-label="t('models.dir.filter')">
    <BChip :pressed="!dir" :count="dirTotal" @toggle="pick(undefined)">{{ t('models.dir.all') }}</BChip>
    <BChip v-for="d in dirs" :key="d.dir" :pressed="dir === d.dir" :count="d.files" @toggle="pick(d.dir)">
      <BIcon v-if="d.dir !== MODEL_DIR_ROOT" name="folder" :size="14" class="ico" />{{ dirLabel(d.dir) }}
    </BChip>
  </div>
</template>
<style scoped>
.toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:4px 2px 10px}
.count{margin:0;font-variant-numeric:tabular-nums}
.count strong{color:var(--ink);font-weight:700}
.sort{flex:0 0 auto}
.dirs{margin-bottom:0;scroll-padding-inline:12px}
.ico{color:var(--ink-muted)}
</style>
