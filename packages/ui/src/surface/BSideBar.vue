<script setup lang="ts">
import { ref } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BMark from '../icons/BMark.vue';
import { brandName } from '../tokens/tokens';
import './glass.css';
import { type NavItem, stepItem, toggleSide } from './nav';

/**
 * Surface: 넓은 화면의 왼쪽 사이드바(UI-009, 좁은 화면의 BGlassBar 자리). 접으면 아이콘 레일, 펼치면 아이콘 + 이름.
 * 접힘은 부모가 v-model:collapsed로 가진다. 폭은 자리 토큰 --side-w(tokens/nav.css)를 따른다.
 */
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
    <!-- 머리: 마크는 아이콘 열에 늘 같은 자리. 앱 이름만 접힘에서 흐려진다.
         접힌 레일에선 마크 자리에 마우스를 올리면 마크가 펼치기 단추로 바뀐다(아이콘 열이 움직이지 않게). -->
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
/* 기하(UI-009): 레일 안쪽 폭 = 단추 한 칸(--cell). 아이콘은 펼침·접힘 모두 같은 x에 있고, 바뀌는 건 폭과 글자뿐.
   폭은 한 값(--side-w)에서: 셸이 같은 값으로 본문을 비킨다. */
.side{--cell:var(--side-cell);--ico:22px;--inset:calc((var(--cell) - var(--ico)) / 2);position:fixed;z-index:6;top:var(--side-gap);bottom:var(--side-gap);left:var(--side-gap);width:calc(var(--side-w) - 2 * var(--side-gap));display:flex;flex-direction:column;gap:6px;padding:var(--side-pad);border-radius:var(--r-tile);overflow:hidden;box-sizing:border-box}
.toggle,.item{position:relative;display:flex;align-items:center;gap:12px;height:var(--cell);padding:0 var(--inset);border:0;border-radius:var(--r-control);background:none;font:500 var(--fs-body) var(--font-sans);color:var(--ink-muted);cursor:pointer;text-align:left;white-space:nowrap;transition:background-color var(--dur-fast) ease,color var(--dur-fast) ease,transform var(--dur-fast) var(--ease-out),opacity var(--dur-fade) var(--ease-out)}

/* 머리: 높이 고정(접어도 목록이 밀리지 않음). 아래 가는 선으로 앱 영역과 이동 목록을 나눈다. */
.head{position:relative;flex:none;height:var(--cell);margin-bottom:6px}
.head::after{content:"";position:absolute;left:var(--inset);right:var(--inset);bottom:-7px;height:1px;background:color-mix(in srgb,var(--ink) 8%,transparent)}
.app{display:flex;align-items:center;gap:10px;height:100%;padding-left:var(--inset);color:var(--ink);white-space:nowrap;transition:opacity var(--dur-fade) var(--ease-out)}
.word{font:700 var(--fs-title) var(--font-sans);letter-spacing:var(--track-tight)}
.toggle{position:absolute;top:0;right:0;width:var(--cell);padding:0;justify-content:center}

/* 이름은 접을 땐 폭보다 먼저 사라지고, 펼칠 땐 폭이 거의 다 열린 뒤에 나타난다: 잘린 글자가 보이지 않는다. */
.word,.name{transition:opacity var(--dur-fade) var(--ease-out) calc(var(--dur-base) * .55)}
.collapsed .word,.collapsed .name{opacity:0;transition-delay:0s}

/* 접힘: 단추는 늘 오른쪽 끝에 붙어 있어 폭이 줄면 끝을 따라 마크 자리(레일 안쪽 = 한 칸)로 미끄러진다.
   자리를 순간 이동시키면 사라지는 동안 왼쪽에 한 번 번쩍인다. 평소엔 숨고, 머리에 마우스·초점이 오면 마크와 자리를 바꾼다. */
.collapsed .toggle{opacity:0}
.collapsed .toggle:focus-visible{opacity:1}
@media (hover: hover){.collapsed .peek:hover .toggle{opacity:1}}
/* 접는 순간엔 단추·앱 이름이 바로 빠진다: 흐려지는 동안 끝을 따라오는 단추가 이름 위를 지나며 겹쳐 보이지 않게. */
.collapsed .head:not(.peek) .toggle,.collapsed .word{transition-duration:0s}
.collapsed .head:has(.toggle:focus-visible) .app{opacity:0}
@media (hover: hover){.collapsed .peek:hover .app{opacity:0}}
/* 마우스가 없으면 바꿔 볼 수 없다: 접힘에선 단추를 늘 보인다. */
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
