<script setup lang="ts">
import { ref } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import './glass.css';
import { type NavItem, stepItem } from './nav';

/** Surface: 떠 있는 탭 바(좁은 화면, UI-009). 현재 항목은 밝은 알약이 미끄러져 따라간다(IX-07). */
const props = defineProps<{ items: readonly NavItem[]; current: string; iconOnly?: boolean; label?: string }>();
const emit = defineEmits<{ select: [id: string] }>();
const nav = ref<HTMLElement>();
const index = () =>
  Math.max(
    0,
    props.items.findIndex((i) => i.id === props.current),
  );
function move(delta: number) {
  const to = stepItem(props.items, props.current, delta);
  if (!to) return;
  emit('select', to.item.id);
  nav.value?.querySelectorAll('button')[to.index]?.focus();
}
</script>
<template>
  <nav ref="nav" class="gbar glass" :aria-label="label ?? t('nav.main.label')" :style="{ '--n': items.length, '--i': index() }"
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
      <span class="ico">
        <BIcon :name="it.icon" :size="iconOnly ? 24 : 22" />
        <span v-if="it.badge" class="badge" aria-hidden="true">{{ it.badge > 99 ? "99+" : it.badge }}</span>
      </span>
      <template v-if="!iconOnly">{{ it.label }}</template>
    </button>
  </nav>
</template>
<style scoped>
.gbar{position:relative;display:flex;border-radius:var(--r-pill);padding:6px}
.pill{position:absolute;top:6px;bottom:6px;left:6px;width:calc((100% - 12px) / var(--n));border-radius:var(--r-pill);background:color-mix(in srgb,var(--tint) 14%,transparent);transform:translateX(calc(var(--i) * 100%));transition:transform var(--dur-base) var(--ease-in-out)}
.gbar button{position:relative;flex:1;min-height:52px;border:0;background:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:600 var(--fs-caption) var(--font-sans);white-space:nowrap;min-width:0;color:var(--ink-muted);cursor:pointer;border-radius:var(--r-pill);transition:color var(--dur-fast),transform var(--dur-fast) var(--ease-out)}
.ico{position:relative;display:inline-flex}
.badge{position:absolute;top:-6px;left:calc(100% - 8px);min-width:18px;height:18px;padding:0 5px;border-radius:var(--r-pill);background:var(--danger);color:var(--on-tint);font-size:var(--fs-footnote);font-weight:650;line-height:18px;text-align:center;box-shadow:0 0 0 2px var(--canvas)}
.gbar button:active{transform:scale(.94)}
.gbar button[aria-current=page]{color:var(--tint-ink)}
@media (hover:hover){.gbar button:not([aria-current=page]):hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 6%,transparent)}}
</style>
