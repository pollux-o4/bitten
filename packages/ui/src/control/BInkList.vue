<script setup lang="ts">
import { computed } from 'vue';
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';

/**
 * Control: 여러 개 고르는 목록(Surface 위). 상자도 그림자도 없이 줄과 글만 둔다.
 * 줄 사이 선이 곧 양이다: 옅은 선 위에 개수만큼의 잉크가 얹히고, 고르면 강조색이 되며 체크가 그어진다.
 */
const props = defineProps<{
  options: readonly { value: string; label: string; count: number; icon?: IconName }[];
  picked: readonly string[];
}>();
defineEmits<{ toggle: [value: string] }>();
const rows = computed(() => {
  const most = Math.max(1, ...props.options.map((o) => o.count));
  const on = new Set(props.picked);
  return props.options.map((o) => ({ ...o, on: on.has(o.value), share: o.count / most }));
});
</script>
<template>
  <div class="list">
    <button v-for="o in rows" :key="o.value" type="button" class="row" :aria-pressed="o.on" :disabled="!o.count && !o.on" @click="$emit('toggle', o.value)">
      <BIcon v-if="o.icon" :name="o.icon" :size="20" :class="{ 'b-ink': o.on }" />
      <span class="name">{{ o.label }}</span>
      <span class="count">{{ o.count }}</span>
      <span class="mark"><BIcon v-if="o.on" name="check" :size="18" class="b-ink" /></span>
      <span class="ink" aria-hidden="true" :style="{ transform: `scaleX(${o.share})` }" />
    </button>
  </div>
</template>
<style scoped>
.list{display:grid}
.row{position:relative;display:flex;align-items:center;gap:12px;min-height:50px;padding:0;border:0;background:none;color:var(--ink-muted);font:500 var(--fs-body)/1.3 var(--font-sans);text-align:left;cursor:pointer;transition:color var(--dur-fast) ease,opacity var(--dur-fast) ease}
.row:active:not(:disabled){opacity:.6}
.row:disabled{opacity:.4;cursor:default}
.row::after,.ink{content:'';position:absolute;inset:auto 0 0;height:1px;background:color-mix(in srgb,var(--ink) 10%,transparent)}
.ink{z-index:1;height:2px;clip-path:polygon(0 0,55% 0,100% 80%,100% 100%,0 100%);background:color-mix(in srgb,var(--ink) 34%,transparent);transform-origin:left;transition:transform var(--dur-base) var(--ease-in-out),background-color var(--dur-fast) ease}
/* 마지막 줄은 바깥 칸의 선과 겹치지 않게 바탕선을 뺀다(개수 잉크만 남긴다). */
.row:last-child::after{display:none}
.name{flex:1;min-width:0;color:var(--ink)}
.count{font-size:var(--fs-footnote);font-variant-numeric:tabular-nums}
.mark{width:18px;flex:none}
.row[aria-pressed=true],.row[aria-pressed=true] .name{color:var(--tint-ink);font-weight:700}
.row[aria-pressed=true] .count{font-weight:500}
.row[aria-pressed=true] .ink{background:var(--tint)}
</style>
