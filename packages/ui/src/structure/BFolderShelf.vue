<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue';
import BIcon from '../icons/BIcon.vue';
import { useHeight } from '../measure/size';

defineProps<{ folders: readonly { dir: string; count: number }[] }>();
const open = defineModel<string>({ required: true });
defineSlots<{ default(p: { dir: string }): unknown }>();

const id = useId();
const body = ref<HTMLElement>();
const panel = ref<HTMLElement>();
const h = useHeight(body);
/** 초기 측정값에는 애니메이션을 걸지 않아 복원 시 아래 칸이 밀리지 않게 함. */
const ready = ref(false);
watch(h, () => requestAnimationFrame(() => (ready.value = true)), { once: true });

/** 목표 높이가 같거나 0이면 transitionend가 오지 않아 moving을 켜지 않음. */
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
watch(open, async (dir) => {
  await nextTick();
  const el = panel.value;
  if (dir && el && el.getBoundingClientRect().top > innerHeight * 0.75)
    el.scrollIntoView({ block: 'start', behavior: 'smooth' });
});
/** 밑줄 뒤·카멜케이스 경계에 zero-width space를 넣어 단어 단위로 줄바꿈. */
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
.tile__name{max-width:100%;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:break-word;text-align:center;font-size:var(--fs-footnote);line-height:1.3;font-weight:600}
.tile__count{font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
@media (hover:hover){.tile:hover{border-color:var(--ink-muted)}}
.tile:active{transform:scale(.97)}
.tile:focus-visible{outline:2px solid var(--tint);outline-offset:2px}
.tile[aria-expanded='true']{border-color:var(--tint)}
.tile[aria-expanded='true'] .tile__icon{color:var(--tint)}
.panel{overflow-anchor:none;scroll-margin-top:30vh}
.panel.moving{overflow:hidden}
.panel.ready{transition:height var(--dur-base) var(--ease-out)}
.panel__body{position:relative;padding-top:var(--gap-tile)}
.swap-enter-active{transition:opacity var(--dur-fade) var(--ease-out)}
.swap-leave-active{position:absolute;inset:var(--gap-tile) 0 auto;transition:opacity var(--dur-fast) var(--ease-out);pointer-events:none}
.swap-enter-from,.swap-leave-to{opacity:0}
</style>
