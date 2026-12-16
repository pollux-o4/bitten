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
import { type PublishChoice, publishBody } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';
import { useStackRoute } from '../lib/stackRoute';
import { useTask } from '../lib/task';
import PublishCard from './PublishCard.vue';
import SharedGallery from './SharedGallery.vue';
import ShelfPhase from './ShelfPhase.vue';
import StackView from './StackView.vue';
import TrashView from './TrashView.vue';
import UnlockKeyForm from './UnlockKeyForm.vue';

/** GAL-001 5: 방장·참여자가 같은 갤러리. 사진·동작은 역할 포트(useGallery)가, 보기·동작 차례는 역할 표가 정한다. */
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
  const r = flowEl.value?.querySelector<HTMLElement>(`[data-idx="${c.i}"]`)?.getBoundingClientRect();
  if (r) peek.value = { cell: c, anchor: { x: r.left, y: r.top, w: r.width, h: r.height } };
}
const peekPick = (i: number) => {
  const id = peek.value?.cell.ids[i];
  peek.value = null;
  if (id) emit('open', id);
};
const route = useStackRoute();
// 피드 안 자리(프로필·메시지·활동) 주소로 들어오면 공용 보기를 연다(링크·뒤로가기로 바로 그 자리).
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

/** 칸을 눌렀을 때: 고르는 중이면 켜고 끄기, 아니면 열기(더미는 펼치기). */
function press(c: Cell) {
  if (gestures.swallowClick()) return;
  if (selecting.value) sel.toggle(c.i);
  else if (c.kind === 'stack') openPeek(c);
  else if (c.ids[0]) emit('open', c.ids[0]);
}
const selection = (c: Cell) => sel.stateOf(c.ids);

// 고른 사진 동작: 역할 표 차례로 그리고, 지금 못 쓰는 것은 끈다(자리는 그대로).
const acts = actsOf(g.role);
const usable = computed(() => new Set(galleryActs(g.role, count.value, g.sharing.value)));
const busy = ref(false);
const actions = photoActions(g);
/** 공유는 누른 순간(사용자 활성화)에 포트를 부른다: 여기서 먼저 await하지 않는다. */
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

// SHARE-006 올리기: 입구는 고르기 한 장(격자)과 뷰어. 둘 다 포트의 publishing 하나에 적고 카드는 여기 하나.
const publishing = computed(() => {
  const p = g.publishing.value ? g.photos.value.find((a) => a.id === g.publishing.value) : undefined;
  return p && { id: p.id, src: g.src(p.id), alt: altText(p.prompt), canSettings: !!p.prompt.trim() };
});
// 뷰어에서 시작하면 전체 보기에서 카드를 연다.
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
    const { bytes, settings } = await g.publishable(id);
    await sharedGalleryApi[g.role].publish(publishBody(bytes, settings, choice));
    cancelPublish();
    stopSelect();
    filter.value = 'shared';
  });
/** 피드 「+」로 들어온 고르기: 막대가 무엇을 고르는지 알린다. */
const composing = ref(false);
async function compose() {
  filter.value = 'all';
  await nextTick();
  if (!items.value.length) return;
  selecting.value = true;
  composing.value = true;
}
watch(selecting, (on) => {
  if (!on) composing.value = false;
});
const selLabel = computed(() => {
  if (count.value) return t('gallery.select.count', { count: count.value });
  if (composing.value) return t('gallery.shared.pick');
  return allPicked.value ? t('gallery.select.none') : t('gallery.select.all');
});

// 격자 밀도: 핀치·Ctrl+휠·+/− 키·버튼. 폭은 흐름(BPhotoFlow)이 재어 알린다.
const width = ref(0);
const own = computed(() => filter.value === 'all' || filter.value === 'fav');
const ready = computed(() => g.phase.value === 'ready');
const tools = computed(() => own.value && ready.value && items.value.length > 0);
const density = useDensity('bitten.gallery.density', width, 4);
const { cols, can } = density;
const changeDensity = density.change;

// 단축키를 받지 않는 상황: 이미 처리됨·휴지통·입력 중·모달 열림
function ignoresKey(e: KeyboardEvent) {
  const target = e.target instanceof Element ? e.target : null;
  return (
    e.defaultPrevented ||
    !own.value ||
    !!target?.closest('input,textarea,select,[contenteditable],[aria-modal="true"]') ||
    !!document.querySelector('[aria-modal="true"]')
  );
}
// 키 → 명령. 처리했으면 true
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
// 다른 기기에서 정리한 것(즐겨찾기·휴지통·함께 쓰기)을 돌아올 때 맞춘다(방장은 SSE도 있지만 같은 길로).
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
        <!-- 비밀 폴더는 거르개가 아니라 다른 장소: 자물쇠 + 화살표로 '들어간다'를 보인다(사진 앱 '가려진 항목'). 숨길 땐 자리를 남겨 머리가 밀리지 않게(.off). -->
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
    <!-- 연속 흐름: 사진이 적은 날짜는 줄을 끊지 않고 옆에 이어 놓는다. 칸은 화면 전체 열 격자에 맞춘다(VD-13 정사각, 원본 비율은 뷰어). -->
    <div v-else ref="flowEl" class="flow-wrap" v-on="gestures.handlers" @wheel="gestures.onWheel">
      <BPhotoFlow v-model:width="width" :cols="cols">
        <BPhotoGroup v-for="d in layout.days" :key="d.g.label" :label="d.g.label" :cells="d.cells">
          <template #default="{ cell: c }">
            <!-- 더미: 누르면 그 자리에서 몇 장이 떠올라 펼쳐지고(살짝 보기), '모두 보기'로 묶음 화면에 간다. 고르는 중이면 묶음 전체를 고른다. -->
            <BStackTile v-if="c.kind === 'stack'" :data-idx="c.i" :srcs="c.srcs" :count="c.ids.length" :alt="c.label" :share-id="c.ids[0]" :selection="selection(c)" @select="press(c)">
              <BGlassTag v-if="c.fav" class="fav" :aria-label="t('gallery.favorite.badge')"><BIcon name="heart" :size="12" /></BGlassTag>
            </BStackTile>
            <BMediaTile v-else :data-idx="c.i" :span="1" :ratio="1" :src="c.srcs[0]" :alt="c.label" :share-id="c.ids[0]" :selection="selection(c)" @select="press(c)">
              <BGlassTag v-if="c.comfy" class="origin">{{ t('gallery.origin.comfyui') }}</BGlassTag>
              <BGlassTag v-if="c.fav" class="fav" :aria-label="t('gallery.favorite.badge')"><BIcon name="heart" :size="12" /></BGlassTag>
            </BMediaTile>
          </template>
        </BPhotoGroup>
      </BPhotoFlow>
    </div>
    <!-- 고른 사진 작업 바: 고르는 동안 탭 바 자리를 덮는다. 왼쪽 = 취소·개수, 오른쪽 = 동작(엄지 닿는 곳). -->
    <BSelectionBar v-if="selecting && !publishing" :label="t('gallery.select.toolbar')">
      <template #lead>
        <BPressButton variant="on-glass" shape="round" :label="t('common.action.cancel')" @click="stopSelect"><BIcon name="close" /></BPressButton>
        <!-- 피드 「+」로 들어왔으면 고를 것을 글로 알린다(모두 선택은 올리기와 맞지 않아 숨긴다). -->
        <span v-if="composing && !count" class="sel hint" role="status">{{ selLabel }}</span>
        <BPressButton v-else variant="on-glass" class="sel" :aria-pressed="allPicked" @click="sel.toggleAll"><span aria-live="polite">{{ selLabel }}</span></BPressButton>
      </template>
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
.filter{order:3;flex-basis:100%;max-width:440px}
@container (min-width:720px){.filter{order:0;flex-basis:auto;min-width:300px}}
.count{min-width:4.5em;font-size:var(--fs-footnote);font-weight:500;letter-spacing:0;color:var(--ink-muted);font-variant-numeric:tabular-nums;transition:opacity var(--dur-fade) var(--ease-out)}
.count.gone{opacity:0}
@container (max-width:520px){
  /* 휴대폰은 두 손가락으로 사진 크기를 바꾸니 −/+ 대신 비밀 폴더 이름을 글자로 보인다. */
  .vault-chev,.count,.zoom{display:none}
  .gal .head{column-gap:8px;flex-wrap:wrap}
  .head-end{flex-wrap:nowrap}
  .filter{max-width:none;margin-top:6px}
  .flow-wrap{--gap-photo:2px;--r-photo:2px;margin-inline:calc(-1 * var(--pad-screen))}
  .flow-wrap :deep(.pgrp__head){padding-inline:var(--pad-screen)}
  .flow-wrap :deep(.pgrp + .pgrp .pgrp__head){padding-left:10px}
}
.off{visibility:hidden}
/* 고르는 동안 작업 바가 마지막 줄을 가리지 않게 아래 여백. */
.selecting .flow-wrap{padding-bottom:96px}
.fav{left:auto;bottom:auto;right:6px;top:6px;display:grid;place-items:center;padding:4px;color:var(--tint)}
/* 칸이 작으면(밀도 높음) 글 꼬리표는 숨긴다 — 하트만 남긴다. */
@container (max-width:72px){.origin{display:none}}
.danger{color:var(--danger)}
.sel{font-variant-numeric:tabular-nums;min-width:0}
.hint{padding:0 12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fade-enter-active,.fade-leave-active{transition:opacity var(--dur-fade) var(--ease-out)}
.fade-enter-from,.fade-leave-to{opacity:0}
</style>
