<script setup lang="ts">
import {
  BGlassTag,
  BIcon,
  BMediaTile,
  BPhotoFlow,
  BPhotoGroup,
  BPressButton,
  BSegmented,
  BSelectionBar,
  BStackPeek,
  BStackTile,
  interpolate,
  ko,
  t,
} from '@bitten/ui';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { api } from '../lib/api';
import { useAssetFlow } from '../lib/asset-flow';
import { useDensity } from '../lib/density';
import { galleryGroups } from '../lib/gallery';
import { useGalleryGestures } from '../lib/galleryGestures';
import { pickOf, prune, rangeSelect, toggleCell } from '../lib/selection';
import { shareAssets } from '../lib/share';
import { useStackRoute } from '../lib/stackRoute';
import { useBitten } from '../lib/store';
import { notify } from '../lib/toast';
import StackView from './StackView.vue';
import TrashView from './TrashView.vue';

const { state, setFavorite } = useBitten();
const flow = useAssetFlow();
const emit = defineEmits<{ open: [id: string]; go: [view: string] }>();
type Filter = 'all' | 'fav' | 'trash';
const filter = ref<Filter>('all');
const filters = computed(() => [
  { value: 'all' as const, label: t('gallery.filter.all') },
  { value: 'fav' as const, label: t('gallery.filter.favorite') },
  { value: 'trash' as const, label: t('gallery.filter.trash') },
]);
const items = computed(() => (filter.value === 'fav' ? state.assets.filter((a) => a.favorite) : state.assets));
const byId = computed(() => new Map(items.value.map((a) => [a.id, a])));
const groups = computed(() => galleryGroups(items.value));
type Group = (typeof groups.value)[number];
type Stack = Group['stacks'][number];
const thumb = (id: string) => api.fileUrl(id, 'thumb');

/**
 * 보이는 칸 목록 — 화면·고르기·끌기·키보드가 함께 쓰는 하나의 기준(SSoT).
 * 칸 하나 = 낱장 하나 또는 접힌 더미 전부. 한 번 계산해 index·ids를 칸에 붙여 두므로 그릴 때 찾기가 없다(O(n)).
 */
type Cell = { kind: 'one' | 'stack'; key: string; i: number; ids: string[]; stack: Stack };
const layout = computed(() => {
  let i = 0;
  const order: string[][] = [];
  const byKey = new Map<string, Cell>();
  const days = groups.value.map((g) => {
    const cells: Cell[] = [];
    for (const s of g.stacks) {
      const ids = s.items.map((a) => a.id);
      const c: Cell = { kind: ids.length > 1 ? 'stack' : 'one', key: s.key, i: i++, ids, stack: s };
      cells.push(c);
      byKey.set(s.key, c);
      order.push(ids);
    }
    return { g, cells };
  });
  return { days, order, byKey };
});
const first = (c: Cell) => byId.value.get(c.ids[0] ?? '');

// 여러 장 고르기(사진 앱): 길게 누르거나 '선택'으로 들어가고, 누르거나 끌어서 고른다.
const selecting = ref(false);
const picked = ref<ReadonlySet<string>>(new Set());
const count = computed(() => picked.value.size);
const pickedFav = computed(() => {
  let n = 0;
  for (const id of picked.value) if (byId.value.get(id)?.favorite) n++;
  return n;
});
const allFav = computed(() => count.value > 0 && pickedFav.value === count.value);
const allPicked = computed(() => count.value > 0 && count.value === items.value.length);
const stopSelect = () => {
  selecting.value = false;
  picked.value = new Set();
};
watch(filter, () => {
  stopSelect();
  peek.value = null;
});
// 목록이 바뀌면(삭제·이동·거르기) 사라진 사진은 고른 것에서 뺀다.
watch(items, (list) => (picked.value = prune(picked.value, new Set(list.map((a) => a.id)))));
const pickCell = (i: number) => {
  picked.value = toggleCell(picked.value, layout.value.order[i] ?? []);
};

const flowEl = ref<HTMLElement>();
let dragBase: ReadonlySet<string> = new Set();
let dragAdding = true;
const gestures = useGalleryGestures(flowEl, {
  selecting,
  longPress: (i) => {
    selecting.value = true;
    pickCell(i);
  },
  dragStart: (anchor) => {
    dragBase = picked.value;
    dragAdding = pickOf(picked.value, layout.value.order[anchor] ?? []) !== 'on';
  },
  dragOver: (anchor, i) => {
    picked.value = rangeSelect(layout.value.order, anchor, i, dragBase, dragAdding);
  },
  density: (step) => changeDensity(step),
});

const PEEK_MAX = 6;
const peek = ref<{ cell: Cell; anchor: { x: number; y: number; w: number; h: number } } | null>(null);
const peekItems = computed(() =>
  (peek.value?.cell.stack.items ?? []).slice(0, PEEK_MAX).map((a) => ({ src: thumb(a.id), alt: a.prompt })),
);
function openPeek(c: Cell) {
  const r = flowEl.value?.querySelector<HTMLElement>(`[data-idx="${c.i}"]`)?.getBoundingClientRect();
  if (r) peek.value = { cell: c, anchor: { x: r.left, y: r.top, w: r.width, h: r.height } };
}
const peekPick = (i: number) => {
  const id = peek.value?.cell.ids[i];
  peek.value = null;
  if (id) emit('open', id);
};
const route = useStackRoute();
const stackItems = computed(
  () => (route.key.value ? layout.value.byKey.get(route.key.value)?.stack.items : null) ?? null,
);
const peekAll = () => {
  const key = peek.value?.cell.key;
  peek.value = null;
  if (key) route.open(key);
};

/** 칸을 눌렀을 때: 고르는 중이면 켜고 끄기, 아니면 열기(더미는 펼치기). */
function press(c: Cell) {
  if (gestures.swallowClick()) return;
  if (selecting.value) pickCell(c.i);
  else if (c.kind === 'stack') openPeek(c);
  else if (c.ids[0]) emit('open', c.ids[0]);
}
const selection = (c: Cell) => (selecting.value ? pickOf(picked.value, c.ids) : undefined);
const cellLabel = (c: Cell) =>
  c.kind === 'stack' ? t('gallery.stack.open', { count: c.ids.length }) : (first(c)?.prompt ?? '');
const selectAll = () => {
  picked.value = allPicked.value ? new Set() : new Set(items.value.map((a) => a.id));
};

// 일괄 처리: 표(ASSET_ACTIONS)를 따르는 이동은 flow가 토스트·되돌리기까지 맡는다. 실패는 store.error로 드러난다.
const ids = () => [...picked.value];
const busy = ref(false);
async function bulk(job: () => Promise<unknown>) {
  if (busy.value || !count.value) return;
  busy.value = true;
  try {
    await job();
  } finally {
    busy.value = false;
  }
}
const move = (id: 'trash' | 'vault') =>
  bulk(async () => {
    if (await flow.perform(id, ids())) stopSelect();
  });
const fav = () =>
  bulk(async () => {
    const on = !allFav.value;
    const list = ids();
    if ((await setFavorite(list, on)) && on)
      notify({ message: interpolate(ko['asset.done.favorite'], { count: list.length }) });
  });
// 공유는 누른 순간(사용자 활성화)에 바로 부른다 — busy 래퍼의 await를 거치면 브라우저가 거절할 수 있다.
async function share() {
  if (busy.value || !count.value) return;
  const list = ids();
  const r = await shareAssets(list);
  if (r === 'downloaded') notify({ message: interpolate(ko['asset.done.share'], { count: list.length }) });
  if (r === 'failed') notify({ message: t('asset.fail.share') });
  else if (r !== 'canceled') stopSelect();
}

// 격자 밀도: 핀치·Ctrl+휠·+/− 키·버튼.
const width = ref(0);
const tools = computed(() => filter.value !== 'trash' && items.value.length > 0);
const density = useDensity('bitten.gallery.density', width, 4);
const { cols, can } = density;
const changeDensity = density.change;
let ro: ResizeObserver | undefined;
watch(flowEl, (el) => {
  ro?.disconnect();
  if (!el) return;
  ro = new ResizeObserver(([e]) => (width.value = e?.contentRect.width ?? 0));
  ro.observe(el);
});

function onKey(e: KeyboardEvent) {
  const target = e.target instanceof Element ? e.target : null;
  if (
    e.defaultPrevented ||
    filter.value === 'trash' ||
    target?.closest('input,textarea,select,[contenteditable],[aria-modal="true"]') ||
    document.querySelector('[aria-modal="true"]')
  )
    return;
  const key = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;
  if (key === 'escape') {
    if (selecting.value) stopSelect();
    else return;
  } else if (mod && key === 'a' && items.value.length) {
    selecting.value = true;
    picked.value = new Set(items.value.map((a) => a.id));
  } else if (!mod && !e.altKey && (key === '+' || key === '=')) void changeDensity(-1);
  else if (!mod && !e.altKey && key === '-') void changeDensity(1);
  else return;
  e.preventDefault();
}
onMounted(() => {
  addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  removeEventListener('keydown', onKey);
  ro?.disconnect();
});
</script>
<template>
  <StackView v-if="stackItems" :items="stackItems" @back="route.close" @open="(id) => emit('open', id)" />
  <section v-else class="view gal" :class="{ selecting }">
    <header class="head">
      <h1>{{ t('gallery.title.default') }}<span class="count" :class="{ gone: filter === 'trash' || !items.length }" :aria-hidden="filter === 'trash' || !items.length">{{ t('gallery.count.label', { count: items.length }) }}</span></h1>
      <!-- 서로 배타적인 보기 셋: 칩 묶음 대신 분할 선택. -->
      <BSegmented v-model="filter" look="ink" class="filter" :label="t('gallery.filter.label')" :options="filters" />
      <div class="head-end">
        <!-- 밀도: 손가락은 핀치, 그 밖은 이 버튼·Ctrl+휠·+/− 키(한 손가락 대안, WCAG 2.5.1). -->
        <div class="zoom" :class="{ off: !tools }" :inert="!tools" role="group" :aria-label="t('gallery.density.label')">
          <BPressButton variant="plain" shape="round" :label="t('gallery.density.smaller')" :disabled="!can(1)" @click="changeDensity(1)"><BIcon name="minus" :size="16" /></BPressButton>
          <BPressButton variant="plain" shape="round" :label="t('gallery.density.larger')" :disabled="!can(-1)" @click="changeDensity(-1)"><BIcon name="plus" :size="16" /></BPressButton>
        </div>
        <!-- 고르기 진입(사진 앱 '선택'). 끝내기는 엄지 닿는 아래 작업 바의 취소. -->
        <BPressButton variant="plain" class="select" :class="{ off: !tools || selecting }" :inert="!tools || selecting" @click="selecting = true">{{ t('gallery.select.start') }}</BPressButton>
        <!-- 비밀 폴더는 거르개가 아니라 다른 장소: 자물쇠 + 화살표로 '들어간다'를 보인다(사진 앱 '가려진 항목'). -->
        <BPressButton v-if="!selecting" variant="plain" class="vault-link" :label="t('gallery.filter.vault')" @click="emit('go', 'vault')"><BIcon name="lock" :size="16" /><span class="vault-text">{{ t('gallery.filter.vault') }}</span><BIcon class="vault-chev" name="chevron" :size="14" /></BPressButton>
      </div>
    </header>
    <TrashView v-if="filter === 'trash'" />
    <div v-else-if="!items.length" class="empty">
      <span class="empty__mark"><BIcon :name="filter === 'fav' ? 'heart' : 'photos'" :size="28" /></span>
      <p>{{ filter === 'fav' ? t('gallery.empty.favorite') : t('gallery.empty.all') }}</p>
      <BPressButton v-if="filter === 'all'" variant="primary" @click="emit('go', 'home')">{{ t('gallery.empty.cta') }}</BPressButton>
    </div>
    <!-- 연속 흐름: 사진이 적은 날짜는 줄을 끊지 않고 옆에 이어 놓는다. 칸은 화면 전체 열 격자에 맞춘다(VD-13 정사각, 원본 비율은 뷰어). -->
    <div v-else ref="flowEl" class="flow-wrap" v-on="gestures.handlers" @wheel="gestures.onWheel">
      <BPhotoFlow :cols="cols">
        <BPhotoGroup v-for="d in layout.days" :key="d.g.label" :label="d.g.label" :cells="d.cells">
          <template #default="{ cell: c }">
            <!-- 더미: 누르면 그 자리에서 몇 장이 떠올라 펼쳐지고(살짝 보기), '모두 보기'로 묶음 화면에 간다. 고르는 중이면 묶음 전체를 고른다. -->
            <BStackTile v-if="c.kind === 'stack'" :data-idx="c.i" :srcs="c.ids.slice(0, 3).map(thumb)" :count="c.ids.length" :alt="cellLabel(c)" :share-id="c.ids[0]" :selection="selection(c)" @select="press(c)">
              <BGlassTag v-if="c.stack.items.some((a) => a.favorite)" class="fav" :aria-label="t('gallery.favorite.badge')"><BIcon name="heart" :size="12" /></BGlassTag>
            </BStackTile>
            <BMediaTile v-else :data-idx="c.i" :span="1" :ratio="1" :src="thumb(c.ids[0] ?? '')" :alt="cellLabel(c)" :share-id="c.ids[0]" :selection="selection(c)" @select="press(c)">
              <BGlassTag v-if="first(c)?.origin === 'comfyui'" class="origin">{{ t('gallery.origin.comfyui') }}</BGlassTag>
              <BGlassTag v-if="first(c)?.favorite" class="fav" :aria-label="t('gallery.favorite.badge')"><BIcon name="heart" :size="12" /></BGlassTag>
            </BMediaTile>
          </template>
        </BPhotoGroup>
      </BPhotoFlow>
    </div>
    <!-- 고른 사진 작업 바: 고르는 동안 탭 바 자리를 덮는다. 왼쪽 = 취소·개수, 오른쪽 = 동작(엄지 닿는 곳). -->
    <BSelectionBar v-if="selecting" :label="t('gallery.select.toolbar')">
      <template #lead>
        <BPressButton variant="on-glass" shape="round" :label="t('common.action.cancel')" @click="stopSelect"><BIcon name="close" /></BPressButton>
        <BPressButton variant="on-glass" class="sel" :aria-pressed="allPicked" @click="selectAll"><span aria-live="polite">{{ count ? t('gallery.select.count', { count }) : allPicked ? t('gallery.select.none') : t('gallery.select.all') }}</span></BPressButton>
      </template>
      <BPressButton variant="on-glass" shape="round" :disabled="!count || busy" :label="allFav ? t('asset.action.unfavorite') : t('asset.action.favorite')" :aria-pressed="allFav" @click="fav"><BIcon name="heart" :filled="allFav" /></BPressButton>
      <BPressButton variant="on-glass" shape="round" :disabled="!count || busy" :label="t('asset.action.share')" @click="share"><BIcon name="share" /></BPressButton>
      <BPressButton variant="on-glass" shape="round" :disabled="!count || busy" :label="t('asset.action.vault')" @click="move('vault')"><BIcon name="lock" /></BPressButton>
      <BPressButton variant="on-glass" shape="round" class="danger" :disabled="!count || busy" :label="t('asset.action.trash')" @click="move('trash')"><BIcon name="trash" /></BPressButton>
    </BSelectionBar>
    <BStackPeek v-if="peek" :key="peek.cell.key" :anchor="peek.anchor" :items="peekItems" :caption="peek.cell.stack.items[0]?.prompt" :seed="peek.cell.key" :label="t('gallery.stack.open', { count: peek.cell.ids.length })" :all-label="t('gallery.stack.all', { count: peek.cell.ids.length })" @pick="peekPick" @all="peekAll" @close="peek = null" />
  </section>
</template>
<style scoped>
/* 머리: 넓은 화면은 제목 · 보기 · 끝 조작 한 줄. 좁은 화면은 보기를 아래 줄 전체 폭으로. 좌우는 격자 가장자리에 맞춘다. */
.gal{container-type:inline-size}
.gal .head{display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;margin:0 0 20px;padding:0}
.head h1{margin:0;white-space:nowrap;display:flex;align-items:baseline;gap:10px;min-width:0}
.head-end{margin-left:auto;display:flex;align-items:center;gap:2px}
.zoom{display:flex;border-radius:var(--r-pill);background:color-mix(in srgb,var(--ink) 6%,transparent);margin-right:4px}
.select{font-weight:600;color:var(--tint-ink)}
.filter{order:3;flex-basis:100%;max-width:360px}
@container (min-width:720px){.filter{order:0;flex-basis:auto;min-width:300px}}
.count{min-width:4.5em;font-size:var(--fs-footnote);font-weight:500;letter-spacing:0;color:var(--ink-muted);font-variant-numeric:tabular-nums;transition:opacity var(--dur-fade) var(--ease-out)}
.count.gone{opacity:0}
@container (max-width:520px){
  .vault-text,.vault-chev,.count{display:none}
  .gal .head{column-gap:8px;flex-wrap:wrap}
  .head-end{flex-wrap:nowrap}
  .filter{max-width:none;margin-top:6px}
  .flow-wrap{--gap-photo:2px;--r-photo:2px;margin-inline:calc(-1 * var(--pad-screen))}
  .flow-wrap :deep(.pgrp__head){padding-inline:var(--pad-screen)}
  .flow-wrap :deep(.pgrp + .pgrp .pgrp__head){padding-left:10px}
}
@container (max-width:300px){.zoom{display:none}}
.off{visibility:hidden}
.empty{display:grid;place-content:center;justify-items:center;text-align:center;gap:14px;min-height:min(56dvh,480px);padding:24px 20px;color:var(--ink-muted)}
.empty__mark{display:grid;place-items:center;width:64px;height:64px;border-radius:50%;background:color-mix(in srgb,var(--ink) 6%,transparent);color:var(--ink-muted)}
.empty p{margin:0 0 4px;font-size:var(--fs-body);text-wrap:balance}
/* 고르는 동안 작업 바가 마지막 줄을 가리지 않게 아래 여백. */
.selecting .flow-wrap{padding-bottom:96px}
.fav{left:auto;bottom:auto;right:6px;top:6px;display:grid;place-items:center;padding:4px;color:var(--tint)}
/* 칸이 작으면(밀도 높음) 글 꼬리표는 숨긴다 — 하트만 남긴다. */
@container (max-width:72px){.origin{display:none}}
.danger{color:var(--danger)}
.sel{font-variant-numeric:tabular-nums;min-width:0}
.fade-enter-active,.fade-leave-active{transition:opacity var(--dur-fade) var(--ease-out)}
.fade-enter-from,.fade-leave-to{opacity:0}
</style>
