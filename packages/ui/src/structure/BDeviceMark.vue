<script setup lang="ts">
import { computed } from 'vue';
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';

export type DeviceTone = 'done' | 'ready' | 'todo';

const ICON_SIZE = {
  single: { sm: 18, md: 22, lg: 28 },
  multi: { sm: 14, md: 18, lg: 22 },
} as const;

/** Structure: 기기 그림 상자(장식용). 하나면 크게, 둘 이상이면 줄여 담고 done일 때 체크 배지를 붙인다. */
const props = withDefaults(
  defineProps<{
    icons: readonly IconName[];
    tone: DeviceTone;
    size?: 'sm' | 'md' | 'lg';
  }>(),
  { size: 'lg' },
);

const iconSize = computed(() => ICON_SIZE[props.icons.length > 1 ? 'multi' : 'single'][props.size]);
</script>
<template>
  <span class="mark" :class="[tone, size]" aria-hidden="true">
    <BIcon v-for="(ic, i) in icons" :key="`${ic}-${i}`" :name="ic" :size="iconSize" />
    <span v-if="tone === 'done'" class="badge"><BIcon name="check" :size="12" class="b-ink" /></span>
  </span>
</template>
<style scoped>
.mark{position:relative;flex:none;width:52px;height:52px;display:inline-flex;align-items:center;justify-content:center;border-radius:var(--r-control);color:var(--ink-muted);background:color-mix(in srgb,var(--ink) 6%,transparent);transition:background-color var(--dur-base) ease,color var(--dur-base) ease}
.mark.sm{width:34px;height:34px}
.mark.md{width:40px;height:40px}
.mark.ready,.mark.done{color:var(--tint-ink);background:color-mix(in srgb,var(--tint) 14%,transparent)}
.badge{position:absolute;right:-5px;bottom:-5px;width:20px;height:20px;display:grid;place-items:center;border-radius:var(--r-pill);background:var(--tint);color:var(--on-tint)}
</style>
