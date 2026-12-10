<script setup lang="ts">
import { ref } from 'vue';
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';
import './glass.css';

/** Surface: 떠 있는 탭 바. 현재 항목은 밝은 알약이 미끄러져 따라간다(IX-07). */
const props = defineProps<{
  items: { id: string; label: string; icon?: IconName }[];
  current: string;
  iconOnly?: boolean;
}>();
const emit = defineEmits<{ select: [id: string] }>();
const nav = ref<HTMLElement>();
const index = () =>
  Math.max(
    0,
    props.items.findIndex((i) => i.id === props.current),
  );
function move(delta: number) {
  if (!props.items.length) return;
  const next = (index() + delta + props.items.length) % props.items.length;
  const item = props.items[next];
  if (!item) return;
  emit('select', item.id);
  nav.value?.querySelectorAll('button')[next]?.focus();
}
</script>
<template>
  <nav ref="nav" class="gbar glass" aria-label="주요 화면" :style="{ '--n': items.length, '--i': index() }"
    @keydown.left.prevent="move(-1)" @keydown.right.prevent="move(1)">
    <span class="pill" aria-hidden="true" />
    <button
      v-for="it in items"
      :key="it.id"
      type="button"
      :aria-label="iconOnly ? it.label : undefined"
      :data-tip="iconOnly ? it.label : undefined"
      :aria-current="it.id === current ? 'page' : undefined"
      @click="$emit('select', it.id)"
    >
      <BIcon v-if="it.icon" :name="it.icon" :size="iconOnly ? 24 : 22" />
      <template v-if="!iconOnly">{{ it.label }}</template>
    </button>
  </nav>
</template>
<style scoped>
.gbar{position:relative;display:flex;border-radius:var(--r-pill);padding:6px}
.pill{position:absolute;top:6px;bottom:6px;left:6px;width:calc((100% - 12px) / var(--n));border-radius:var(--r-pill);background:color-mix(in srgb,var(--tint) 14%,transparent);transform:translateX(calc(var(--i) * 100%));transition:transform var(--dur-base) var(--ease-in-out)}
.gbar button{position:relative;flex:1;min-height:52px;border:0;background:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:600 var(--fs-caption) var(--font-sans);color:var(--ink-muted);cursor:pointer;border-radius:var(--r-pill);transition:color var(--dur-fast),transform var(--dur-fast) var(--ease-out)}
.gbar button:active{transform:scale(.94)}
.gbar button[aria-current=page]{color:var(--tint-ink)}
@media (hover:hover){.gbar button:not([aria-current=page]):hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 6%,transparent)}}
</style>
