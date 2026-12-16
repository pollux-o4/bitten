<script setup lang="ts">
import { BPageBar, type NavItem } from '@bitten/ui';

/** SHARE-009~012 */
defineProps<{
  label: string;
  title?: string | undefined;
  backLabel: string;
  actions?: readonly NavItem[];
  dock?: boolean;
  fill?: boolean;
}>();
const emit = defineEmits<{ back: []; select: [id: string] }>();
</script>
<template>
  <!-- 조상의 transform(쪽 전환)이 fixed를 가두지 않게 body로 옮긴다. -->
  <Teleport to="body">
    <section class="page" :class="{ dock, fill }" :aria-label="label">
      <BPageBar :title="title" :back="backLabel" :actions="actions" @back="emit('back')" @select="emit('select', $event)">
        <template v-if="$slots.title" #title><slot name="title" /></template>
      </BPageBar>
      <div class="body b-scroll-y"><slot /></div>
    </section>
  </Teleport>
</template>
<style scoped>
.page{position:fixed;inset:0 0 0 var(--side-w);z-index:20;display:flex;flex-direction:column;background:var(--canvas);padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}
.body{flex:1;min-height:0}
.dock .body{padding-bottom:var(--shell-bottom)}
.fill .body{display:flex;flex-direction:column;overflow:hidden}
</style>
