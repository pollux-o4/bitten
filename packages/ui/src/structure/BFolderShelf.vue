<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue';
import BIcon from '../icons/BIcon.vue';
import { useHeight } from '../measure/size';

/**
 * 폴더 선반: 폴더를 격자 칸으로 보이고, 고른 하나만 칸들 아래에 펼친다(아코디언 하나).
 * 펼침 칸의 높이만 움직이고 칸들은 제자리라, 다른 폴더를 눌러도 위쪽 화면이 밀리지 않는다.
 * 펼친 폴더는 부모가 v-model로 가진다(''이면 닫힘). 내용은 #default="{ dir }".
 */
defineProps<{ folders: readonly { dir: string; count: number }[] }>();
const open = defineModel<string>({ required: true });
defineSlots<{ default(p: { dir: string }): unknown }>();

const id = useId();
const body = ref<HTMLElement>();
const panel = ref<HTMLElement>();
const h = useHeight(body);
/** 첫 높이(처음 잰 값)는 움직이지 않고 놓는다: 기억한 폴더가 들어올 때 펼쳐지며 아래 칸을 밀지 않게. */
const ready = ref(false);
watch(h, () => requestAnimationFrame(() => (ready.value = true)), { once: true });

/**
 * 자르기는 높이가 움직이는 동안만: 멈춰 있을 땐 안쪽 카드 그림자가 칸 밖으로 자연스럽게 번진다(잘린 직선 경계 없음).
 * 목표 높이가 지금과 같거나 길이가 0(동작 줄이기)이면 끝 이벤트가 오지 않으므로 켜지 않는다.
 */
const moving = ref(false);
watch(
  () => (open.value ? h.value : 0),
  (to) => {
    const el = panel.value;
    if (!ready.value || !el || Math.abs(el.offsetHeight - to) < 1) return;
    moving.value = Number.parseFloat(getComputedStyle(el).transitionDuration) > 0;
  },
);

function pick(dir: string) {
  open.value = open.value === dir ? '' : dir;
}
/** 펼친 곳의 머리가 화면 아래쪽에 묻혀 있을 때만 위로 당긴다(이미 보이면 화면을 움직이지 않는다). */
watch(open, async (dir) => {
  await nextTick();
  const el = panel.value;
  if (dir && el && el.getBoundingClientRect().top > innerHeight * 0.75)
    el.scrollIntoView({ block: 'start', behavior: 'smooth' });
});
/** 긴 이름이 낱말 사이에서 접히게: 밑줄 뒤·소문자→대문자 사이에 줄바꿈 자리를 둔다(글자 중간 끊김 방지). */
const breakable = (name: string) => name.replace(/_/g, '_\u200b').replace(/([a-z])([A-Z])/g, '$1\u200b$2');
</script>
<template>
  <div class="shelf">
    <ul class="tiles" role="list">
      <li v-for="f in folders" :key="f.dir">
        <button type="button" class="tile" :aria-expanded="open === f.dir" :aria-controls="id" @click="pick(f.dir)">
          <BIcon name="folder" :size="30" class="tile__icon" />
          <span class="tile__name" :title="f.dir">{{ breakable(f.dir) }}</span>
          <span class="tile__count">{{ f.count }}</span>
        </button>
      </li>
    </ul>
    <div :id="id" ref="panel" @transitionend.self="moving = false" @transitioncancel.self="moving = false" class="panel" :class="{ ready, moving }" :style="{ height: `${open ? h : 0}px` }" :inert="!open || undefined">
      <div ref="body" class="panel__body">
        <Transition name="swap">
          <div v-if="open" :key="open" class="panel__page"><slot :dir="open" /></div>
        </Transition>
      </div>
    </div>
  </div>
</template>
<style scoped>
.shelf{grid-column:1/-1;min-width:0}
.tiles{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:10px}
.tile{width:100%;box-shadow:var(--tile-shadow);display:grid;justify-items:center;gap:4px;padding:14px 10px 12px;border:1px solid var(--tile-edge);border-radius:var(--r-control);background:var(--tile);color:var(--ink);font:inherit;cursor:pointer;
  transition:background-color var(--dur-fast) var(--ease-out),border-color var(--dur-fast) var(--ease-out),transform var(--dur-fast) var(--ease-out)}
.tile__icon{color:var(--ink-muted);transition:color var(--dur-fast) var(--ease-out)}
/* 긴 폴더 이름은 두 줄까지(밑줄·언더스코어 이름도 끊어 접는다). 한 줄 줄임은 이름 대부분을 가렸다. */
.tile__name{max-width:100%;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:break-word;text-align:center;font-size:var(--fs-footnote);line-height:1.3;font-weight:600}
.tile__count{font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
@media (hover:hover){.tile:hover{border-color:var(--ink-muted)}}
.tile:active{transform:scale(.97)}
.tile:focus-visible{outline:2px solid var(--tint);outline-offset:2px}
.tile[aria-expanded='true']{border-color:var(--tint)}
.tile[aria-expanded='true'] .tile__icon{color:var(--tint)}
/* 높이만 움직인다(아래쪽만 자라고 줄어 위 화면은 그대로). 움직이는 동안만 잘라 넘친 내용이 비치지 않게. */
.panel{overflow-anchor:none;scroll-margin-top:30vh}
.panel.moving{overflow:hidden}
.panel.ready{transition:height var(--dur-base) var(--ease-out)}
.panel__body{position:relative;padding-top:var(--gap-tile)}
.swap-enter-active{transition:opacity var(--dur-fade) var(--ease-out)}
.swap-leave-active{position:absolute;inset:var(--gap-tile) 0 auto;transition:opacity var(--dur-fast) var(--ease-out);pointer-events:none}
.swap-enter-from,.swap-leave-to{opacity:0}
</style>
