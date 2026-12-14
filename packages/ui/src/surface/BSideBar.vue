<script setup lang="ts">
import { ref } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BMark from '../icons/BMark.vue';
import './glass.css';
import { type NavItem, stepItem } from './nav';

/**
 * Surface: 넓은 화면의 왼쪽 사이드바(UI-009, 좁은 화면의 BGlassBar 자리). 접으면 아이콘 레일, 펼치면 아이콘 + 이름.
 * 접힘은 부모가 v-model:collapsed로 가진다. 폭은 자리 토큰 --side-w(tokens/nav.css)를 따른다.
 */
const props = defineProps<{ items: readonly NavItem[]; current: string; toggleLabel: string }>();
const emit = defineEmits<{ select: [id: string] }>();
const collapsed = defineModel<boolean>('collapsed', { default: false });
const list = ref<HTMLElement>();
function move(delta: number) {
  const to = stepItem(props.items, props.current, delta);
  if (!to) return;
  emit('select', to.item.id);
  list.value?.querySelectorAll('button')[to.index]?.focus();
}
</script>
<template>
  <nav class="side glass" :class="{ collapsed }" :aria-label="t('nav.main.label')">
    <!-- 머리: 앱 마크·이름(어느 앱인지) + 접기. 화면 이름은 본문 제목이 말하므로 여기서 되풀이하지 않는다. -->
    <div class="head">
      <span class="brand" :aria-hidden="collapsed"><BMark :size="22" /><span class="wordmark">bitten</span></span>
      <button type="button" class="toggle" :aria-label="toggleLabel" :aria-expanded="!collapsed" :data-tip="collapsed ? toggleLabel : undefined" @click="collapsed = !collapsed">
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
/* 폭은 한 값(--side-w)에서: 셸이 같은 값으로 본문을 비킨다. 이름은 폭이 줄기 전에 먼저 흐려져 잘린 글자가 보이지 않는다. */
.side{position:fixed;z-index:6;top:12px;bottom:12px;left:12px;width:calc(var(--side-w) - 24px);display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:var(--r-tile);overflow:hidden;box-sizing:border-box}
.toggle,.item{position:relative;display:flex;align-items:center;gap:12px;width:100%;min-height:44px;padding:0 13px;border:0;border-radius:var(--r-control);background:none;font:500 var(--fs-body) var(--font-sans);color:var(--ink-muted);cursor:pointer;text-align:left;white-space:nowrap;transition:background-color var(--dur-fast) ease,color var(--dur-fast) ease,transform var(--dur-fast) var(--ease-out)}
.head{display:flex;align-items:center;justify-content:space-between;min-height:44px;margin-bottom:10px;padding-left:12px}
.brand{display:flex;align-items:center;gap:9px;min-width:0;transition:opacity var(--dur-fade) var(--ease-out)}
.wordmark{font:700 var(--fs-title) var(--font-sans);letter-spacing:var(--track-tight);color:var(--ink)}
.collapsed .head{padding-left:0}
.collapsed .brand{opacity:0;width:0;overflow:hidden}
.toggle{width:44px;flex:none;padding:0;justify-content:center}
.toggle:active,.item:active{transform:scale(.97)}
.list{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.ico{flex:none}
.name{transition:opacity var(--dur-fade) var(--ease-out)}
.collapsed .name{opacity:0}
.item[aria-current=page]{color:var(--tint-ink);background:color-mix(in srgb,var(--tint) 14%,transparent)}
.toggle:focus-visible,.item:focus-visible{outline:2px solid var(--tint);outline-offset:-2px}
@media (hover:hover) and (pointer:fine){
  .toggle:hover,.item:not([aria-current=page]):hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 6%,transparent)}
}
</style>
