<script setup lang="ts">
import { computed } from 'vue';

/** Structure: 칸 단위 진행 막대. label이 있으면 progressbar로, 없으면 장식(aria-hidden)으로 렌더한다. */
const props = defineProps<{
  done: number;
  total: number;
  label?: string;
}>();

const count = computed(() => Math.max(0, Math.floor(props.total)));
const filled = computed(() => Math.max(0, Math.min(props.done, count.value)));
</script>
<template>
  <span
    class="meter"
    :role="label ? 'progressbar' : undefined"
    :aria-label="label || undefined"
    :aria-valuemin="label ? 0 : undefined"
    :aria-valuemax="label ? count : undefined"
    :aria-valuenow="label ? filled : undefined"
    :aria-hidden="label ? undefined : 'true'"
  >
    <i v-for="k in count" :key="k" :class="{ on: k <= filled }" />
  </span>
</template>
<style scoped>
.meter{display:flex;gap:4px}
.meter i{flex:1;max-width:28px;height:4px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--ink) 12%,transparent);transition:background-color var(--dur-base) ease}
.meter i.on{background:var(--tint)}
</style>
