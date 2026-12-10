<script setup lang="ts">
import {
  BBentoGrid,
  BChip,
  BGlassTag,
  BIcon,
  BMediaTile,
  BPhotoFlow,
  BPhotoGroup,
  BPressButton,
  BSegmented,
  BSelectionBar,
  BStackTile,
  BTile,
  interpolate,
  ko,
  t,
} from '@bitten/ui';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { api } from '../lib/api';
import { useAssetFlow } from '../lib/asset-flow';
import { galleryGroups } from '../lib/gallery';
import { useGalleryGestures } from '../lib/galleryGestures';
import { canStep, columns, pickOf, prune, rangeSelect, stepDensity, toggleCell } from '../lib/selection';
import { shareAssets } from '../lib/share';
import { useBitten } from '../lib/store';
import { notify } from '../lib/toast';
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
/** 펼친 더미 하나(아코디언): 여러 개를 펼치면 어느 사진이 어느 묶음인지 흐려진다. 1장만 남으면 펼칠 게 없다. */
const opened = ref<string | null>(null);
const isOpen = (s: Stack) => opened.value === s.key && s.items.length > 1;
const openedIn = (g: Group) => g.stacks.find(isOpen);
const thumb = (id: string) => api.fileUrl(id, 'thumb');

/**
 * 보이는 칸 목록 — 화면·고르기·끌기·키보드가 함께 쓰는 하나의 기준(SSoT).
 * 칸 하나 = 낱장 하나 또는 접힌 더미 전부. 한 번 계산해 index·ids를 칸에 붙여 두므로 그릴 때 찾기가 없다(O(n)).
 */
type Cell = { kind: 'one' | 'member' | 'stack'; key: string; i: number; ids: string[]; stack: Stack };
const layout = computed(() => {
  let i = 0;
  const order: string[][] = [];
  const days = groups.value.map((g) => {
    const cells: Cell[] = [];
    for (const s of g.stacks) {
      const parts = isOpen(s)
        ? s.items.map((a) => ({ kind: 'member' as const, key: a.id, ids: [a.id] }))
        : [
            {
              kind: s.items.length > 1 ? ('stack' as const) : ('one' as const),
              key: s.key,
              ids: s.items.map((a) => a.id),
            },
          ];
      for (const c of parts) {
        cells.push({ ...c, i: i++, stack: s });
        order.push(c.ids);
      }
    }
    return { g, cells, open: openedIn(g) };
  });
  return { days, order };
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
  opened.value = null;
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

/** 펼치고 접을 때 포커스를 잃지 않게 바뀐 자리의 칸으로 옮긴다. */
async function focusCell(i: number) {
  await nextTick();
  // 떠나는 칸(전환 중 display:none)도 같은 번호를 가질 수 있어 보이는 것만 고른다.
  const hits = flowEl.value?.querySelectorAll<HTMLElement>(`button[data-idx="${i}"], [data-idx="${i}"] button`) ?? [];
  [...hits].find((el) => el.offsetParent !== null)?.focus({ preventScroll: true });
}
function toggleStack(s: Stack | null) {
  const anchor = s ? layout.value.order.findIndex((ids) => ids.includes(s.items[0]?.id ?? '')) : -1;
  opened.value = s?.key ?? null;
  if (anchor >= 0) void focusCell(anchor);
}
const collapse = (g: { cells: Cell[]; open: Stack | undefined }) => {
  const at = g.cells.find((c) => c.stack === g.open)?.i;
  opened.value = null;
  if (at !== undefined) void focusCell(at);
};
/** 칸을 눌렀을 때: 고르는 중이면 켜고 끄기, 아니면 열기(더미는 펼치기). */
function press(c: Cell) {
  if (gestures.swallowClick()) return;
  if (selecting.value) pickCell(c.i);
  else if (c.kind === 'stack') toggleStack(c.stack);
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

// 격자 밀도: 핀치·Ctrl+휠·+/− 키·버튼. 열 수는 폭과 함께 selection.columns 한 곳에서 정한다. 기기마다 기억한다.
const DENSITY_KEY = 'bitten.gallery.density';
const width = ref(0);
const GAP = 4;
const density = ref(Math.max(-8, Math.min(8, Number(localStorage.getItem(DENSITY_KEY)) || 0)));
const cols = computed(() => columns(width.value || 375, GAP, density.value));
const can = (step: -1 | 1) => canStep(width.value || 375, GAP, density.value, step);
async function changeDensity(step: -1 | 1) {
  const next = stepDensity(width.value || 375, GAP, density.value, step);
  if (next === density.value) return;
  const apply = async () => {
    density.value = next;
    localStorage.setItem(DENSITY_KEY, String(next));
    await nextTick();
  };
  // 열 수가 바뀌는 재배치는 View Transition으로 잇는다(DOM 갱신이 끝날 때까지 기다리게 async).
  const vt = (document as Document & { startViewTransition?: (cb: () => Promise<void>) => unknown })
    .startViewTransition;
  if (vt && !matchMedia('(prefers-reduced-motion: reduce)').matches) vt.call(document, apply);
  else await apply();
}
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
    else if (opened.value) opened.value = null;
    else return;
  } else if (mod && key === 'a' && items.value.length) {
    selecting.value = true;
    picked.value = new Set(items.value.map((a) => a.id));
  } else if (!mod && !e.altKey && (key === '+' || key === '=')) void changeDensity(-1);
  else if (!mod && !e.altKey && key === '-') void changeDensity(1);
  else return;
  e.preventDefault();
}
onMounted(() => addEventListener('keydown', onKey));
onBeforeUnmount(() => {
  removeEventListener('keydown', onKey);
  ro?.disconnect();
});
</script>
<template>
  <section class="view gal" :class="{ selecting }">
    <header class="head">
      <h1>{{ t('gallery.title.default') }}<span v-if="filter !== 'trash' && items.length" class="count">{{ t('gallery.count.label', { count: items.length }) }}</span></h1>
      <!-- 서로 배타적인 보기 셋: 칩 묶음 대신 분할 선택. -->
      <BSegmented v-model="filter" class="filter" :label="t('gallery.filter.label')" :options="filters" />
      <div class="head-end">
        <!-- 밀도: 손가락은 핀치, 그 밖은 이 버튼·Ctrl+휠·+/− 키(한 손가락 대안, WCAG 2.5.1). -->
        <div v-if="filter !== 'trash' && items.length" class="zoom" role="group" :aria-label="t('gallery.density.label')">
          <BPressButton variant="secondary" shape="round" :label="t('gallery.density.smaller')" :disabled="!can(1)" @click="changeDensity(1)"><BIcon name="minus" :size="16" /></BPressButton>
          <BPressButton variant="secondary" shape="round" :label="t('gallery.density.larger')" :disabled="!can(-1)" @click="changeDensity(-1)"><BIcon name="plus" :size="16" /></BPressButton>
        </div>
        <!-- 고르기 진입(사진 앱 '선택'). 끝내기는 엄지 닿는 아래 작업 바의 취소. -->
        <BPressButton v-if="filter !== 'trash' && items.length && !selecting" variant="secondary" @click="selecting = true">{{ t('gallery.select.start') }}</BPressButton>
        <!-- 비밀 폴더는 거르개가 아니라 다른 장소: 자물쇠 + 화살표로 '들어간다'를 보인다(사진 앱 '가려진 항목'). -->
        <BPressButton v-if="!selecting" variant="secondary" class="vault-link" :label="t('gallery.filter.vault')" @click="emit('go', 'vault')"><BIcon name="lock" :size="16" /><span class="vault-text">{{ t('gallery.filter.vault') }}</span><BIcon name="chevron" :size="14" /></BPressButton>
      </div>
    </header>
    <TrashView v-if="filter === 'trash'" />
    <BBentoGrid v-else-if="!items.length">
      <BTile :span="4" class="empty">
        <BIcon :name="filter === 'fav' ? 'heart' : 'photos'" :size="32" />
        <p>{{ filter === 'fav' ? t('gallery.empty.favorite') : t('gallery.empty.all') }}</p>
        <BPressButton v-if="filter === 'all'" variant="primary" @click="emit('go', 'home')">{{ t('gallery.empty.cta') }}</BPressButton>
      </BTile>
    </BBentoGrid>
    <!-- 연속 흐름: 사진이 적은 날짜는 줄을 끊지 않고 옆에 이어 놓는다. 칸은 화면 전체 열 격자에 맞춘다(VD-13 정사각, 원본 비율은 뷰어). -->
    <div v-else ref="flowEl" class="flow-wrap" v-on="gestures.handlers" @wheel="gestures.onWheel">
      <BPhotoFlow :cols="cols">
        <BPhotoGroup v-for="d in layout.days" :key="d.g.label" :label="d.g.label" :cells="d.cells">
          <template #actions>
            <Transition name="fade">
              <BChip v-if="d.open" pressed class="collapse" @toggle="collapse(d)"><BIcon name="layers" :size="14" /><span class="cp">{{ d.open.items[0]?.prompt }}</span><span class="cx">{{ t('gallery.stack.collapse') }}</span></BChip>
            </Transition>
          </template>
          <template #default="{ cell: c }">
            <!-- 접힌 더미: 뒤 사진 두 장이 위로 살짝 비친다(연사 묶음). 누르면 제자리에서 펼친다. 고르는 중이면 묶음 전체를 고른다. -->
            <BStackTile v-if="c.kind === 'stack'" :data-idx="c.i" :srcs="c.ids.slice(0, 3).map(thumb)" :count="c.ids.length" :alt="cellLabel(c)" :share-id="c.ids[0]" :selection="selection(c)" @select="press(c)">
              <BGlassTag v-if="c.stack.items.some((a) => a.favorite)" class="fav" :aria-label="t('gallery.favorite.badge')"><BIcon name="heart" :size="12" /></BGlassTag>
            </BStackTile>
            <BMediaTile v-else :data-idx="c.i" :class="{ member: c.kind === 'member' }" :span="1" :ratio="1" :src="thumb(c.ids[0] ?? '')" :alt="cellLabel(c)" :share-id="c.ids[0]" :selection="selection(c)" @select="press(c)">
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
  </section>
</template>
<style scoped>
/* 머리: 넓은 화면은 제목 · 보기 · 끝 조작 한 줄. 좁은 화면은 보기를 아래 줄 전체 폭으로. 좌우는 격자 가장자리에 맞춘다. */
.gal{container-type:inline-size}
.gal .head{display:flex;flex-wrap:wrap;align-items:center;gap:12px 16px;margin:0 0 16px;padding:0}
.head h1{margin:0;white-space:nowrap;display:flex;align-items:baseline;min-width:0}
.head-end{margin-left:auto;display:flex;gap:8px}
.filter{order:3;flex-basis:100%}
@container (min-width:720px){.filter{order:0;flex-basis:auto}}
@container (max-width:420px){.vault-text,.count{display:none}.head-end{gap:4px}}
.count{margin-left:10px;font-size:var(--fs-footnote);font-weight:500;color:var(--ink-muted);font-variant-numeric:tabular-nums}
.empty{display:grid;justify-items:center;text-align:center;gap:10px;padding:32px 20px;color:var(--ink-muted)}
.empty p{margin:0;text-wrap:balance}
/* 고르는 동안 작업 바가 마지막 줄을 가리지 않게 아래 여백. */
.selecting .flow-wrap{padding-bottom:96px}
.collapse{max-width:min(360px,100%);min-width:0;overflow:hidden;flex-shrink:1;margin-block:calc((28px - var(--touch)) / 2)}
.cp{overflow:hidden;text-overflow:ellipsis;color:var(--ink);font-weight:500}.cx{flex-shrink:0}.cx::before{content:'·';margin-right:4px;opacity:.6}
.fav{left:auto;bottom:auto;right:6px;top:6px;display:grid;place-items:center;padding:4px;color:var(--tint)}
/* 칸이 작으면(밀도 높음) 글 꼬리표는 숨긴다 — 하트만 남긴다. */
@container (max-width:72px){.origin{display:none}}
/* 펼친 더미의 낱장: 아래 강조선으로 묶는다(포커스 링과 겹치지 않게 outline 대신). */
.member::after{content:'';position:absolute;z-index:1;left:8px;right:8px;bottom:4px;height:3px;border-radius:var(--r-pill);background:var(--tint);box-shadow:0 0 0 1px color-mix(in srgb,var(--canvas) 50%,transparent);pointer-events:none}
.danger{color:var(--danger)}
.sel{font-variant-numeric:tabular-nums;min-width:0}
.fade-enter-active,.fade-leave-active{transition:opacity var(--dur-fade) var(--ease-out)}
.fade-enter-from,.fade-leave-to{opacity:0}
</style>
