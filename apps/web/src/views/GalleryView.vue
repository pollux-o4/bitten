<script setup lang="ts">
import {
  BEmpty,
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
  fixedRect,
  t,
} from '@bitten/ui';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { placeOf } from '../lib/circle';
import { useDensity } from '../lib/density';
import { altText } from '../lib/format';
import { photoActions } from '../lib/gallery-acts';
import {
  ACT_LOOK,
  actsOf,
  type GalleryAct,
  type GalleryView,
  galleryActs,
  galleryViews,
  hasVault,
  useGallery,
} from '../lib/gallery-port';
import { type Cell, galleryCells } from '../lib/galleryCells';
import { useGalleryGestures } from '../lib/galleryGestures';
import { useGallerySelection } from '../lib/gallerySelection';
import { type PublishChoice, publishPostBody } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';
import { useStackRoute } from '../lib/stackRoute';
import { useTask } from '../lib/task';
import PublishCard from './PublishCard.vue';
import SharedGallery from './SharedGallery.vue';
import ShelfPhase from './ShelfPhase.vue';
import StackView from './StackView.vue';
import TrashView from './TrashView.vue';
import UnlockKeyForm from './UnlockKeyForm.vue';

const g = useGallery();
const emit = defineEmits<{ open: [id: string]; go: [view: string] }>();
const filter = ref<GalleryView>('all');
onMounted(() => void g.reload());
const VIEW_LABEL = {
  all: 'gallery.filter.all',
  fav: 'gallery.filter.favorite',
  shared: 'gallery.shelf.shared',
  trash: 'gallery.filter.trash',
} as const satisfies Record<GalleryView, string>;
const filters = computed(() =>
  galleryViews(g.role, g.sharing.value).map((value) => ({ value, label: t(VIEW_LABEL[value]) })),
);
const items = computed(() => (filter.value === 'fav' ? g.photos.value.filter((a) => a.favorite) : g.photos.value));
const thumb = g.thumb;
const vault = hasVault(g.role);

const layout = computed(() => galleryCells(items.value, thumb));

const sel = useGallerySelection(
  items,
  computed(() => layout.value.order),
);
const { selecting, count, allFav, allPicked } = sel;
const stopSelect = sel.stop;
watch(filter, () => {
  stopSelect();
  peek.value = null;
  if (filter.value !== 'all') g.publishing.value = undefined;
});

const flowEl = ref<HTMLElement>();
const gestures = useGalleryGestures(flowEl, {
  selecting,
  longPress: sel.startAt,
  dragStart: sel.dragStart,
  dragOver: sel.dragOver,
  density: (step) => changeDensity(step),
});

const PEEK_MAX = 6;
const peek = ref<{ cell: Cell; anchor: { x: number; y: number; w: number; h: number } } | null>(null);
const peekItems = computed(() =>
  (peek.value?.cell.stack.items ?? []).slice(0, PEEK_MAX).map((a) => ({ src: thumb(a.id), alt: altText(a.prompt) })),
);
function openPeek(c: Cell) {
  const cellEl = flowEl.value?.querySelector<HTMLElement>(`[data-idx="${c.i}"]`);
  const r = cellEl && fixedRect(cellEl);
  if (r) peek.value = { cell: c, anchor: { x: r.left, y: r.top, w: r.width, h: r.height } };
}
const peekPick = (i: number) => {
  const id = peek.value?.cell.ids[i];
  peek.value = null;
  if (!id) return;
  if (composing.value) g.publishing.value = id;
  else emit('open', id);
};
const route = useStackRoute();
watch(
  [() => route.key.value, g.sharing],
  ([key, on]) => {
    if (on && key && placeOf(key).kind !== 'feed') filter.value = 'shared';
  },
  { immediate: true },
);
const stackItems = computed(
  () => (route.key.value ? layout.value.byKey.get(route.key.value)?.stack.items : null) ?? null,
);
const peekAll = () => {
  const key = peek.value?.cell.key;
  peek.value = null;
  if (key) route.open(key);
};

function press(c: Cell) {
  if (gestures.swallowClick()) return;
  if (composing.value) {
    if (c.kind === 'stack') openPeek(c);
    else if (c.ids[0]) g.publishing.value = c.ids[0];
    return;
  }
  if (selecting.value) sel.toggle(c.i);
  else if (c.kind === 'stack') openPeek(c);
  else if (c.ids[0]) emit('open', c.ids[0]);
}
const selection = (c: Cell) => sel.stateOf(c.ids);

const acts = actsOf(g.role);
const usable = computed(() => new Set(galleryActs(g.role, count.value, g.sharing.value)));
const busy = ref(false);
const actions = photoActions(g);
// 사용자 활성화 유지를 위해 먼저 await하지 않는다
async function runAct(act: GalleryAct) {
  if (busy.value || !usable.value.has(act)) return;
  if (act === 'publish') {
    g.publishing.value = sel.ids()[0];
    return;
  }
  busy.value = true;
  try {
    const picked = new Set(sel.ids());
    if (
      await actions.run(
        act,
        items.value.filter((p) => picked.has(p.id)),
      )
    )
      stopSelect();
  } finally {
    busy.value = false;
  }
}
const actLabel = (act: GalleryAct) =>
  act === 'favorite' && allFav.value ? t('asset.action.unfavorite') : t(ACT_LOOK[act].label);

const publishing = computed(() => {
  const p = g.publishing.value ? g.photos.value.find((a) => a.id === g.publishing.value) : undefined;
  return p && { id: p.id, src: g.src(p.id), alt: altText(p.prompt), canSettings: !!p.prompt.trim() };
});
watch(
  () => g.publishing.value,
  (id) => {
    if (id) filter.value = 'all';
  },
  { immediate: true },
);
const publishTask = useTask();
const cancelPublish = () => {
  g.publishing.value = undefined;
};
const publish = (choice: PublishChoice) =>
  publishTask.run(async () => {
    const id = publishing.value?.id;
    if (!id) return;
    const { bytes, settings, file } = await g.publishable(id);
    await sharedGalleryApi[g.role].publishPost(publishPostBody(bytes, settings, choice, file));
    cancelPublish();
    stopSelect();
    filter.value = 'shared';
  });
const composing = ref(false);
async function compose() {
  filter.value = 'all';
  await nextTick();
  if (!items.value.length) return;
  selecting.value = true;
  composing.value = true;
}
function cancelBar() {
  const backToFeed = composing.value;
  stopSelect();
  if (backToFeed) filter.value = 'shared';
}
watch(selecting, (on) => {
  if (!on) composing.value = false;
});
const selLabel = computed(() => {
  if (count.value) return t('gallery.select.count', { count: count.value });
  if (composing.value) return t('gallery.shared.pick');
  return allPicked.value ? t('gallery.select.none') : t('gallery.select.all');
});

const width = ref(0);
const own = computed(() => filter.value === 'all' || filter.value === 'fav');
const ready = computed(() => g.phase.value === 'ready');
const tools = computed(() => own.value && ready.value && items.value.length > 0);
const density = useDensity('bitten.gallery.density', width, 4);
const { cols, can } = density;
const changeDensity = density.change;

function ignoresKey(e: KeyboardEvent) {
  const target = e.target instanceof Element ? e.target : null;
  return (
    e.defaultPrevented ||
    !own.value ||
    !!target?.closest('input,textarea,select,[contenteditable],[aria-modal="true"]') ||
    !!document.querySelector('[aria-modal="true"]')
  );
}
function keyCommand(key: string, mod: boolean, alt: boolean): boolean {
  if (key === 'escape') {
    if (publishing.value) {
      cancelPublish();
      return true;
    }
    if (!selecting.value) return false;
    stopSelect();
    return true;
  }
  if (mod && key === 'a' && items.value.length) {
    sel.selectEverything();
    return true;
  }
  if (mod || alt) return false;
  const step = key === '+' || key === '=' ? -1 : key === '-' ? 1 : 0;
  if (step) changeDensity(step);
  return step !== 0;
}
function onKey(e: KeyboardEvent) {
  if (ignoresKey(e)) return;
  if (keyCommand(e.key.toLowerCase(), e.ctrlKey || e.metaKey, e.altKey)) e.preventDefault();
}
const refresh = () => document.visibilityState === 'visible' && void g.reload();
onMounted(() => {
  addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', refresh);
});
onBeforeUnmount(() => {
  removeEventListener('keydown', onKey);
  document.removeEventListener('visibilitychange', refresh);
});
</script>
<template>
  <StackView v-if="stackItems" :items="stackItems" @back="route.close" @open="(id) => emit('open', id)" />
  <section v-else class="view gal" :class="{ selecting }">
    <header class="head">
      <h1 class="b-tab-title">{{ t('gallery.title.default') }}</h1><span class="count" :class="{ gone: !own || !items.length }" :aria-hidden="!own || !items.length">{{ t('gallery.count.label', { count: items.length }) }}</span>
      <BSegmented v-model="filter" look="ink" class="filter" :label="t('gallery.filter.label')" :options="filters" />
      <div class="head-end">
        <!-- 한 손가락 대안(WCAG 2.5.1) -->
        <div class="zoom" :class="{ off: !tools }" :inert="!tools" role="group" :aria-label="t('gallery.density.label')">
          <BPressButton variant="plain" shape="round" :label="t('gallery.density.smaller')" :disabled="!can(1)" @click="changeDensity(1)"><BIcon name="minus" :size="16" /></BPressButton>
          <BPressButton variant="plain" shape="round" :label="t('gallery.density.larger')" :disabled="!can(-1)" @click="changeDensity(-1)"><BIcon name="plus" :size="16" /></BPressButton>
        </div>
        <BPressButton variant="plain" class="select" :class="{ off: !tools || selecting }" :inert="!tools || selecting" @click="selecting = true">{{ t('gallery.select.start') }}</BPressButton>
        <!-- 숨길 땐 자리를 남겨 머리 밀림 방지(.off) -->
        <BPressButton v-if="vault" variant="plain" class="vault-link" :class="{ off: selecting || !own }" :inert="selecting || !own" :label="t('gallery.filter.vault')" @click="emit('go', 'vault')"><BIcon name="lock" :size="16" /><span class="vault-text">{{ t('gallery.filter.vault') }}</span><BIcon class="vault-chev" name="chevron" :size="14" /></BPressButton>
      </div>
    </header>
    <p v-if="g.note.value && own" class="b-meta note">{{ g.note.value }}</p>
    <PublishCard v-if="publishing" class="publish" :src="publishing.src" :alt="publishing.alt" :can-settings="publishing.canSettings" :busy="publishTask.busy.value" :error="publishTask.error.value" @cancel="cancelPublish" @publish="publish" />
    <TrashView v-if="filter === 'trash'" />
    <SharedGallery v-else-if="filter === 'shared'" :side="g.role" @compose="compose" @exit="filter = 'all'" />
    <ShelfPhase v-else-if="g.phase.value !== 'ready'" :phase="g.phase.value" @retry="g.reload">
      <template #locked><UnlockKeyForm @unlocked="g.reload" /></template>
    </ShelfPhase>
    <BEmpty v-else-if="!items.length" size="page" :icon="filter === 'fav' ? 'heart' : 'photos'">
      {{ filter === 'fav' ? t('gallery.empty.favorite') : t('gallery.empty.all') }}
      <template v-if="filter === 'all'" #action><BPressButton variant="primary" @click="emit('go', 'home')">{{ t('gallery.empty.cta') }}</BPressButton></template>
    </BEmpty>
    <div v-else ref="flowEl" class="flow-wrap" v-on="gestures.handlers" @wheel="gestures.onWheel">
      <BPhotoFlow v-model:width="width" :cols="cols" :ratio="layout.ratio">
        <BPhotoGroup v-for="d in layout.days" :key="d.g.label" :label="d.g.label" :cells="d.cells">
          <template #default="{ cell: c }">
            <BStackTile v-if="c.kind === 'stack'" :data-idx="c.i" :srcs="c.srcs" :count="c.ids.length" :ratio="c.ratio" :alt="c.label" :share-id="c.ids[0]" :selection="selection(c)" @select="press(c)">
              <BGlassTag v-if="c.fav" class="fav" :aria-label="t('gallery.favorite.badge')"><BIcon name="heart" :size="12" /></BGlassTag>
            </BStackTile>
            <BMediaTile v-else :data-idx="c.i" :span="1" :ratio="c.ratio" :fit="c.whole ? 'contain' : 'cover'" :src="c.srcs[0]" :alt="c.label" :share-id="c.ids[0]" :selection="selection(c)" @select="press(c)">
              <BGlassTag v-if="c.comfy" class="origin">{{ t('gallery.origin.comfyui') }}</BGlassTag>
              <BGlassTag v-if="c.fav" class="fav" :aria-label="t('gallery.favorite.badge')"><BIcon name="heart" :size="12" /></BGlassTag>
            </BMediaTile>
          </template>
        </BPhotoGroup>
      </BPhotoFlow>
    </div>
    <BSelectionBar v-if="selecting && !publishing" :label="t('gallery.select.toolbar')">
      <template #lead>
        <BPressButton variant="on-glass" shape="round" :label="t('common.action.cancel')" @click="cancelBar"><BIcon name="close" /></BPressButton>
        <!-- 피드 「+」 진입 시 한 장만 고르면 바로 올리기로 넘어가므로 안내만 둔다 -->
        <span v-if="composing" class="sel hint" role="status">{{ t('gallery.shared.pick') }}</span>
        <BPressButton v-else variant="on-glass" class="sel" :aria-pressed="allPicked" @click="sel.toggleAll"><span aria-live="polite">{{ selLabel }}</span></BPressButton>
      </template>
      <template v-if="!composing">
        <BPressButton
          v-for="act in acts"
          :key="act"
          variant="on-glass"
          shape="round"
          :class="{ danger: ACT_LOOK[act].danger }"
          :disabled="!usable.has(act) || busy"
          :label="actLabel(act)"
          :aria-pressed="act === 'favorite' ? allFav : undefined"
          @click="runAct(act)"
        ><BIcon :name="ACT_LOOK[act].icon" :filled="act === 'favorite' && allFav" /></BPressButton>
      </template>
    </BSelectionBar>
    <BStackPeek v-if="peek" :key="peek.cell.key" :anchor="peek.anchor" :items="peekItems" :caption="peek.cell.stack.items[0]?.prompt" :seed="peek.cell.key" :label="t('gallery.stack.open', { count: peek.cell.ids.length })" :all-label="t('gallery.stack.all', { count: peek.cell.ids.length })" @pick="peekPick" @all="peekAll" @close="peek = null" />
  </section>
</template>
<style scoped>
.gal{container-type:inline-size}
.gal .head{display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;margin:0 0 20px;padding:0}
.head h1{margin:0;white-space:nowrap;display:flex;align-items:baseline;gap:10px;min-width:0}
.head-end{margin-left:auto;display:flex;align-items:center;gap:2px}
.zoom{display:flex;border-radius:var(--r-pill);background:color-mix(in srgb,var(--ink) 6%,transparent);margin-right:4px}
.select{font-weight:600;color:var(--tint-ink)}
.filter{order:3;flex-basis:100%;max-width:440px}
@container (min-width:720px){.filter{order:0;flex-basis:auto;min-width:300px}}
.count{min-width:4.5em;font-size:var(--fs-footnote);font-weight:500;letter-spacing:0;color:var(--ink-muted);font-variant-numeric:tabular-nums;transition:opacity var(--dur-fade) var(--ease-out)}
.count.gone{opacity:0}
@container (max-width:520px){
  .vault-chev,.count,.zoom{display:none}
  .gal .head{column-gap:8px;flex-wrap:wrap}
  .head-end{flex-wrap:nowrap}
  .filter{max-width:none;margin-top:6px}
  .flow-wrap{--gap-photo:2px;--r-photo:2px;margin-inline:calc(-1 * var(--pad-screen))}
  .flow-wrap :deep(.pgrp__head){padding-inline:var(--pad-screen)}
  .flow-wrap :deep(.pgrp + .pgrp .pgrp__head){padding-left:10px}
}
.off{visibility:hidden}
.selecting .flow-wrap{padding-bottom:96px}
.fav{left:auto;bottom:auto;right:6px;top:6px;display:grid;place-items:center;padding:4px;color:var(--tint)}
@container (max-width:72px){.origin{display:none}}
.danger{color:var(--danger)}
.sel{font-variant-numeric:tabular-nums;min-width:0}
.hint{padding:0 12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fade-enter-active,.fade-leave-active{transition:opacity var(--dur-fade) var(--ease-out)}
.fade-enter-from,.fade-leave-to{opacity:0}
</style>
