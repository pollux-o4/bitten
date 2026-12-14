<script setup lang="ts">
import { onBeforeUnmount } from 'vue';
import { shared } from '../motion/shared';
import BMeter from './BMeter.vue';
import BTile from './BTile.vue';
import BValue from './BValue.vue';
import type { Stat } from './stat';

/** Structure: 여러 수치를 한 타일에 줄로 쌓는다(Composite: BTile + n × (라벨 + BValue + BMeter)). 대시보드 숫자가 화면을 차지하지 않게 묶는다. */
withDefaults(defineProps<{ label?: string; stats: readonly Stat[]; span?: 1 | 2 | 3 | 4; rows?: 1 | 2 }>(), {
  span: 2,
  rows: 1,
});
// 공유 id가 있는 줄은 자리를 등록하고, 지워질 때 마지막 자리를 남긴다(다른 칸이 그 자리에서 이어 나온다).
const rowEls = new Map<string, HTMLElement>();
const bind = (id: string | undefined) => (el: unknown) => {
  if (!id) return;
  if (el instanceof HTMLElement) {
    rowEls.set(id, el);
    shared.set(id, el);
    return;
  }
  const old = rowEls.get(id);
  rowEls.delete(id);
  if (old) shared.leave(id, old);
};
onBeforeUnmount(() => {
  for (const [id, el] of rowEls) shared.leave(id, el);
});
</script>
<template>
  <BTile v-bind="label ? { label } : {}" :span="span" :rows="rows" class="stat">
    <dl class="s-list">
      <div v-for="(s, i) in stats" :key="s.shareId ?? `${i}:${s.label}`" :ref="bind(s.shareId)" class="s-row" :class="{ wrap: s.wrap }">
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
/* 휴대폰 전체 폭(~320px)부터 2열: 결과 칸이 가로 그림으로 넓어져 상태 칸이 아래 한 줄이 될 때 세로로 길게 늘어지지 않게. */
@container (min-width:280px){.s-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));column-gap:24px}}
.s-row{display:grid;row-gap:4px;min-width:0}
.s-row dt{font-size:var(--fs-footnote);font-weight:500;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s-row dd{margin:0;font-size:var(--fs-title)}
/* 라벨이 핵심(누가)인 줄: 말줄임 대신 줄바꿈, 무공백 긴 이름도 칸 안에서 끊는다. */
.s-row.wrap dt{white-space:normal;overflow-wrap:anywhere}
.s-bar{--meter-h:3px;margin-top:4px}
</style>
