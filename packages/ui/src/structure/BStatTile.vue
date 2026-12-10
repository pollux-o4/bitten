<script setup lang="ts">
import BMeter from './BMeter.vue';
import BTile from './BTile.vue';
import BValue from './BValue.vue';
import type { Stat } from './stat';

/** Structure: 여러 수치를 한 타일에 줄로 쌓는다(Composite: BTile + n × (라벨 + BValue + BMeter)). 대시보드 숫자가 화면을 차지하지 않게 묶는다. */
withDefaults(defineProps<{ label?: string; stats: readonly Stat[]; span?: 1 | 2 | 3 | 4; rows?: 1 | 2 }>(), {
  span: 2,
  rows: 1,
});
</script>
<template>
  <BTile v-bind="label ? { label } : {}" :span="span" :rows="rows" class="stat">
    <dl class="s-list">
      <div v-for="(s, i) in stats" :key="`${i}:${s.label}`" class="s-row">
        <dt :data-tip="s.label">{{ s.label }}</dt>
        <dd><BValue :value="s.value" :unit="s.unit" :tone="s.tone" /></dd>
        <BMeter v-if="s.progress != null" class="s-bar" :progress="s.progress" :label="s.label" :tone="s.tone" />
      </div>
    </dl>
  </BTile>
</template>
<style scoped>
.stat{display:flex;flex-direction:column;container-type:inline-size}
.s-list{margin:4px 0 0;display:flex;flex-direction:column;gap:18px}
/* 넓은 타일: 수치를 가로로 나란히 둔다(긴 막대 한 줄 대신 비교 가능한 열). */
@container (min-width:560px){.s-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));column-gap:32px}}
.s-row{display:grid;row-gap:4px;min-width:0}
.s-row dt{font-size:var(--fs-footnote);font-weight:500;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s-row dd{margin:0;font-size:var(--fs-title)}
.s-bar{--meter-h:3px;margin-top:4px}
</style>
