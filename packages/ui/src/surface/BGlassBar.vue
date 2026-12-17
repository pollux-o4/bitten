<script setup lang="ts">
import { ref } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import './glass.css';
import BCountBadge from '../structure/BCountBadge.vue';
import { type NavItem, stepItem } from './nav';

/** Surface: 떠 있는 탭 바(좁은 화면, UI-009). 현재 항목은 밝은 알약이 미끄러져 따라간다(IX-07). */
const props = defineProps<{
  items: readonly NavItem[];
  current: string;
  iconOnly?: boolean;
  label?: string;
  edge?: boolean;
}>();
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
  <nav ref="nav" class="gbar glass" :class="{ edge }" :aria-label="label ?? t('nav.main.label')" :style="{ '--n': items.length, '--i': index() }"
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
        <BCountBadge :count="it.badge" />
      </span>
      <template v-if="!iconOnly">{{ it.label }}</template>
    </button>
  </nav>
</template>
<style scoped>
:where(.gbar){position:relative}
.gbar{display:flex;border-radius:var(--r-pill);padding:6px}
.pill{position:absolute;top:6px;bottom:6px;left:6px;width:calc((100% - 12px) / var(--n));border-radius:var(--r-pill);background:color-mix(in srgb,var(--tint) 14%,transparent);transform:translateX(calc(var(--i) * 100%));transition:transform var(--dur-base) var(--ease-in-out)}
.gbar button{position:relative;flex:1;min-height:52px;border:0;background:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:600 var(--fs-caption) var(--font-sans);white-space:nowrap;min-width:0;color:var(--ink-muted);cursor:pointer;border-radius:var(--r-pill);transition:color var(--dur-fast),transform var(--dur-fast) var(--ease-out)}
.ico{position:relative;display:inline-flex;transition:transform var(--dur-fast) var(--ease-out)}
.gbar button:active{transform:scale(.94)}
.gbar button[aria-current=page]{color:var(--tint-ink)}
/* edge: 화면 아래에 딱 붙는 탭 막대(SNS 관례). 모서리·떠 있는 알약 없이 윗선 하나, 홈 표시줄만큼 아래 여백. */
.edge{border-radius:0;padding:0 max(8px,env(safe-area-inset-left)) env(safe-area-inset-bottom) max(8px,env(safe-area-inset-right));border:0;border-top:.5px solid color-mix(in srgb,var(--ink) 12%,transparent);box-shadow:none}
.edge .pill{display:none}
.edge button{min-height:50px;border-radius:0}
.edge button[aria-current=page]{color:var(--ink)}
.edge button[aria-current=page] .ico{transform:scale(1.06)}
@media (hover:hover){.gbar button:not([aria-current=page]):hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 6%,transparent)}}
</style>
