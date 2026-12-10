<script setup lang="ts">
/** Structure: 정보를 담는 타일. 조작은 안에 Control 컴포넌트로 넣는다. */
withDefaults(
  defineProps<{ span?: 1 | 2 | 3 | 4; rows?: 1 | 2; label?: string; interactive?: boolean; flush?: boolean }>(),
  { span: 2, rows: 1 },
);
defineEmits<{ select: [] }>();
</script>
<template>
  <component :is="interactive ? 'button' : 'section'" class="b-tile" :class="{ flush, interactive, small: span === 1 }"
    :style="{ gridColumn: `span ${span}`, gridRow: `span ${rows}` }" @click="interactive && $emit('select')">
    <span v-if="label" class="b-tile__label" :data-tip="label">{{ label }}</span>
    <slot />
  </component>
</template>
<style scoped>
.b-tile{position:relative;overflow:hidden;display:block;text-align:left;font:inherit;color:inherit;border:1px solid var(--tile-edge);background:var(--tile);border-radius:var(--r-tile);padding:var(--pad-tile);box-shadow:var(--tile-shadow);min-width:0}
.b-tile.flush{padding:0}
.b-tile.small{border-radius:calc(var(--r-tile) * .7)}
.b-tile.interactive{cursor:pointer;transition:transform var(--dur-fast) var(--ease-out)}
.b-tile.interactive:active{transform:scale(.98)}
.b-tile__label{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:var(--fs-footnote);font-weight:500;color:var(--ink-muted);margin-bottom:4px}
</style>
