<script setup lang="ts">
import { ref } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BMark from '../icons/BMark.vue';
import { brandName } from '../tokens/tokens';
import './glass.css';
import { type NavItem, stepItem, toggleSide } from './nav';

const props = defineProps<{ items: readonly NavItem[]; current: string; toggleLabel: string }>();
const emit = defineEmits<{ select: [id: string] }>();
const collapsed = defineModel<boolean>('collapsed', { default: false });
const list = ref<HTMLElement>();
const peek = ref(true);
function toggle() {
  ({ collapsed: collapsed.value, peek: peek.value } = toggleSide(collapsed.value));
}
function move(delta: number) {
  const to = stepItem(props.items, props.current, delta);
  if (!to) return;
  emit('select', to.item.id);
  list.value?.querySelectorAll('button')[to.index]?.focus();
}
</script>
<template>
  <nav class="side glass" :class="{ collapsed }" :aria-label="t('nav.main.label')">
    <div class="head" :class="{ peek }" @pointerleave="peek = true">
      <span class="app" aria-hidden="true">
        <BMark :size="22" />
        <span class="word">{{ brandName }}</span>
      </span>
      <button type="button" class="toggle" :aria-label="toggleLabel" :aria-expanded="!collapsed" :data-tip="toggleLabel" :data-tip-side="collapsed ? 'end' : 'below'" @click="toggle">
        <BIcon name="sidebar" :size="20" />
      </button>
    </div>
    <ul ref="list" class="list" @keydown.up.prevent="move(-1)" @keydown.down.prevent="move(1)">
      <li v-for="it in items" :key="it.id">
        <button
          type="button"
          class="item"
          :aria-current="it.id === current ? 'page' : undefined"
          :aria-label="collapsed ? it.label : undefined"
          :data-tip="collapsed ? it.label : undefined"
          data-tip-side="end"
          @click="emit('select', it.id)"
        >
          <BIcon :name="it.icon" :size="22" class="ico" />
          <span class="name" :aria-hidden="collapsed">{{ it.label }}</span>
        </button>
      </li>
    </ul>
  </nav>
</template>
<style scoped>
.side{--cell:var(--side-cell);--ico:22px;--inset:calc((var(--cell) - var(--ico)) / 2);position:fixed;z-index:6;top:var(--side-gap);bottom:var(--side-gap);left:var(--side-gap);width:calc(var(--side-w) - 2 * var(--side-gap));display:flex;flex-direction:column;gap:6px;padding:var(--side-pad);border-radius:var(--r-tile);overflow:hidden;box-sizing:border-box}
.toggle,.item{position:relative;display:flex;align-items:center;gap:12px;height:var(--cell);padding:0 var(--inset);border:0;border-radius:var(--r-control);background:none;font:500 var(--fs-body) var(--font-sans);color:var(--ink-muted);cursor:pointer;text-align:left;white-space:nowrap;transition:background-color var(--dur-fast) ease,color var(--dur-fast) ease,transform var(--dur-fast) var(--ease-out),opacity var(--dur-fade) var(--ease-out)}

.head{position:relative;flex:none;height:var(--cell);margin-bottom:6px}
.head::after{content:"";position:absolute;left:var(--inset);right:var(--inset);bottom:-7px;height:1px;background:color-mix(in srgb,var(--ink) 8%,transparent)}
.app{display:flex;align-items:center;gap:10px;height:100%;padding-left:var(--inset);color:var(--ink);white-space:nowrap;transition:opacity var(--dur-fade) var(--ease-out)}
.word{font:700 var(--fs-title) var(--font-sans);letter-spacing:var(--track-tight)}
.toggle{position:absolute;top:0;right:0;width:var(--cell);padding:0;justify-content:center}

.word,.name{transition:opacity var(--dur-fade) var(--ease-out) calc(var(--dur-base) * .55)}
.collapsed .word,.collapsed .name{opacity:0;transition-delay:0s}

/* 순간 이동 시 왼쪽에 번쩍이는 현상 방지용으로 평소엔 숨기고 hover/focus 시 전환. */
.collapsed .toggle{opacity:0}
.collapsed .toggle:focus-visible{opacity:1}
@media (hover: hover){.collapsed .peek:hover .toggle{opacity:1}}
/* 접는 순간 단추·앱 이름이 겹쳐 보이지 않도록 즉시 전환. */
.collapsed .head:not(.peek) .toggle,.collapsed .word{transition-duration:0s}
.collapsed .head:has(.toggle:focus-visible) .app{opacity:0}
@media (hover: hover){.collapsed .peek:hover .app{opacity:0}}
/* 터치 전용 기기는 hover가 없어 접힘 상태에서 단추를 항상 표시. */
@media (hover:none){
  .collapsed .toggle{opacity:1}
  .collapsed .app{opacity:0}
}

.list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:minmax(0,1fr);gap:2px}
.item{width:100%;overflow:hidden}
.ico{flex:none}
.toggle:active,.item:active{transform:scale(.97)}
.item[aria-current=page]{color:var(--tint-ink);background:color-mix(in srgb,var(--tint) 14%,transparent)}
.item[aria-current=page] .name{font-weight:600}
.toggle:focus-visible,.item:focus-visible{outline:2px solid var(--tint);outline-offset:-2px}
@media (hover:hover) and (pointer:fine){
  .toggle:hover,.item:not([aria-current=page]):hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 6%,transparent)}
}
@media (prefers-reduced-motion:reduce){
  .toggle,.item,.app,.word,.name{transition:none}
}
</style>
