<script setup lang="ts" generic="T extends GalleryPhoto">
import { assetFileName } from '@bitten/contracts';
import {
  BAudioPlayer,
  BClampText,
  BFoldToggle,
  BIcon,
  BPressButton,
  BProgressiveImage,
  BSegmented,
  BSheet,
  clock,
  t,
  useModal,
  useSharedEnter,
} from '@bitten/ui';
import { computed, onUnmounted, ref, watch } from 'vue';
import type { AssetActionId } from '../lib/asset-actions';
import { ago, altText, looksStructured } from '../lib/format';
import { photoActions } from '../lib/gallery-acts';
import { ACT_LOOK, type GalleryPhoto, useGallery, viewerActs } from '../lib/gallery-port';
import { useListCursor } from '../lib/listCursor';
import { type PromptView, promptViews } from '../lib/prompt-views';
import { useViewerGesture } from '../lib/useViewerGesture';
import { fitAbove, NO_FIT, useBoxes } from '../lib/viewer-fit';

const props = defineProps<{ id: string; items: readonly T[] }>();
const g = useGallery();
const emit = defineEmits<{
  close: [];
  select: [id: string];
  reuse: [prompt: string];
}>();
defineSlots<{
  info?: (p: { photo: T }) => unknown;
  continue?: (p: { photo: T }) => unknown;
  tools?: (p: { photo: T; move: (id: AssetActionId) => Promise<void> }) => unknown;
}>();
const failed = ref(false);
const expanded = ref(false);
const clamped = ref(false);
const view = ref<PromptView>('asked');
watch(
  () => props.id,
  () => {
    failed.value = false;
    expanded.value = false;
    view.value = 'asked';
  },
);
const cursor = useListCursor(
  () => props.items,
  () => props.id,
);
const { current: asset, index, total } = cursor;
const meta = computed(() => {
  const a = asset.value;
  if (!a) return '';
  return [
    a.model,
    a.width && a.height ? `${a.width}×${a.height}` : '',
    a.media === 'audio' && a.duration ? clock(a.duration) : '',
    a.seed !== undefined ? `seed ${a.seed}` : '',
    ago(a.createdAt),
  ]
    .filter(Boolean)
    .join(' · ');
});
/** 요청·실제 들어간 글. 보이는 글이 곧 '이 프롬프트로'가 쓰는 글(보이는 그대로). */
const views = computed(() => (asset.value ? promptViews(asset.value) : []));
const viewOptions = computed(() =>
  views.value.map((v) => ({
    value: v.value,
    label: v.value === 'used' ? t('viewer.prompt.used') : t('viewer.prompt.asked'),
    ...(v.value === 'used' ? { icon: 'sparkles' as const } : {}),
  })),
);
const text = computed(() => views.value.find((v) => v.value === view.value)?.text ?? asset.value?.prompt ?? '');
const close = () => emit('close');
const sound = computed(() => asset.value?.media === 'audio');

const actions = photoActions(g);
const shown = computed(
  () =>
    new Set(
      viewerActs(g.role, {
        inGallery: g.photos.value.some((p) => p.id === asset.value?.id),
        sharing: g.sharing.value,
      }),
    ),
);
let gone = false;
onUnmounted(() => {
  gone = true;
});
const moveHere = (id: AssetActionId) =>
  cursor
    .hold(async (item, after) => {
      if (!(await actions.move(id, [item.id])) || gone) return;
      if (after) emit('select', after.id);
      else close();
    })
    .then(() => undefined);
const toggleFavorite = () => asset.value && void actions.favorite([asset.value]);
// GalleryView가 publishing을 보고 카드를 연다
const publish = () => {
  g.publishing.value = asset.value?.id;
  close();
};
const root = ref<HTMLElement>();
const chrome = ref(true);
const fly = useSharedEnter(props.id);

const step = (d: number) => {
  const next = cursor.neighbor(d);
  if (next) emit('select', next.id);
};

const stage = ref<HTMLElement>();
const gesture = useViewerGesture({
  stage,
  pic: () => stage.value?.querySelector<HTMLElement>('[data-testid="viewer-pic"]') ?? undefined,
  key: () => props.id,
  swipe: (i) => (i === 'close' ? close() : step(i === 'next' ? 1 : -1)),
  tap: () => {
    chrome.value = !chrome.value;
  },
});
const topBar = ref<HTMLElement>();
const sheetBox = ref<{ $el: HTMLElement }>();
const sheetEl = computed(() => sheetBox.value?.$el);
const { size } = useBoxes({ stage, top: topBar, sheet: sheetEl });
/** 정보가 보이면 사진을 가림 사이로 줄여 옮기고, 접으면 화면 전체로. transform만 바뀐다. */
const fit = computed(() => {
  const a = asset.value;
  if (!chrome.value || !a || sound.value || failed.value || gesture.zoomed.value) return NO_FIT;
  return fitAbove({ ...size.value, ratio: a.width && a.height ? a.width / a.height : 1 });
});
const fitStyle = computed(() => ({ transform: `translate3d(0, ${fit.value.y}px, 0) scale(${fit.value.s})` }));
// 확대하면 사진에 집중: 정보를 걷는다(사진 앱 관례)
watch(gesture.zoomed, (z) => {
  if (z) chrome.value = false;
});

useModal(root, {
  initialFocus: () => root.value,
  close,
  keys: { ArrowRight: () => step(1), ArrowLeft: () => step(-1), ...gesture.keys },
  lockScroll: true,
});
</script>
<template>
  <div v-if="asset" ref="root" class="viewer" data-theme="dark" role="dialog" tabindex="-1" aria-modal="true" :aria-label="t('viewer.dialog.label')">
    <div class="bg" :style="gesture.backdrop.value" />
    <header ref="topBar" class="top" :class="{ off: !chrome }" :inert="!chrome">
      <span class="count">{{ index + 1 }} / {{ total }}</span>
      <BPressButton variant="on-glass" shape="round" :label="t('viewer.close.label')" @click="close"><BIcon name="close" :size="20" /></BPressButton>
    </header>
    <div ref="stage" class="stage" :data-zoomed="gesture.zoomed.value || undefined" data-testid="viewer-stage" v-on="gesture.on">
      <div class="fit" :style="fitStyle">
      <div v-if="failed" class="broken" role="img" :aria-label="t('viewer.image.failed')"><BIcon name="alert" :size="28" /><span>{{ t('viewer.image.failed') }}</span></div>
      <div v-else-if="sound" :key="asset.id" class="sound" data-testid="viewer-sound">
        <img class="art" :src="g.thumb(asset.id)" alt="" />
        <BAudioPlayer class="deck" :src="g.src(asset.id)" :duration="asset.duration" @pointerdown.stop @failed="failed = true" />
      </div>
      <BProgressiveImage
        v-else
        :key="asset.id"
        class="pic"
        data-testid="viewer-pic"
        :style="{ ...gesture.style.value, '--r': `${asset.width} / ${asset.height}` }"
        :src="g.src(asset.id)"
        :placeholder="g.thumb(asset.id)"
        :alt="altText(asset.prompt)"
        @shown="fly"
        @error="failed = true"
      />
      </div>
    </div>
    <!-- 시트는 사진 위에 뜬다: 접고 펴도 배치는 그대로, 사진은 transform으로만 맞춘다 -->
    <BSheet ref="sheetBox" :label="t('viewer.info.label')" class="sheet" :class="{ off: !chrome }" :inert="!chrome || undefined" :aria-hidden="!chrome || undefined">
        <div class="title-row">
          <div class="prompt-wrap">
            <BSegmented v-if="views.length > 1" v-model="view" class="views" :label="t('viewer.prompt.label')" :options="viewOptions" data-testid="viewer-prompt-views" />
            <BClampText :id="`prompt-${asset.id}`" :key="view" v-model:open="expanded" v-model:overflow="clamped" class="prompt" :class="{ strong: !looksStructured(text) }" :text="text" :code="looksStructured(text)" data-testid="viewer-prompt" />
          </div>
          <slot name="info" :photo="asset" />
        </div>
        <div class="meta-row">
          <p class="meta">{{ meta }}</p>
          <BFoldToggle v-if="clamped" v-model="expanded" class="more" :controls="`prompt-${asset.id}`" />
        </div>
        <div class="continue">
          <BPressButton variant="primary" class="reuse" @click="emit('reuse', text)"><BIcon name="redo" :size="18" />{{ t('viewer.reuse.action') }}</BPressButton>
          <slot name="continue" :photo="asset" />
        </div>
        <div class="tools" role="toolbar" :aria-label="t('viewer.tools.label')">
          <BPressButton v-if="shown.has('favorite')" variant="on-glass" shape="round" :label="asset.favorite ? t('viewer.favorite.remove') : t('viewer.favorite.add')" :aria-pressed="asset.favorite" class="fav" :class="{ on: asset.favorite }" @click="toggleFavorite"><BIcon name="heart" :filled="asset.favorite" /></BPressButton>
          <slot name="tools" :photo="asset" :move="moveHere" />
          <BPressButton v-if="shown.has('publish')" variant="on-glass" shape="round" :label="t(ACT_LOOK.publish.label)" @click="publish"><BIcon :name="ACT_LOOK.publish.icon" /></BPressButton>
          <BPressButton variant="on-glass" shape="round" :label="t('viewer.download.label')" :href="g.src(asset.id)" :download="assetFileName(asset)"><BIcon name="download" /></BPressButton>
          <BPressButton v-if="shown.has('trash')" variant="on-glass" shape="round" :label="t(ACT_LOOK.trash.label)" class="danger" @click="moveHere('trash')"><BIcon :name="ACT_LOOK.trash.icon" /></BPressButton>
        </div>
    </BSheet>
  </div>
</template>
<style scoped>
.viewer:focus{outline:none}
.viewer{position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;color:var(--ink);touch-action:none}
.bg{position:absolute;inset:0;background:var(--media-bg)}
.top{position:absolute;top:0;left:0;right:0;z-index:2;display:flex;align-items:center;justify-content:space-between;padding:calc(10px + env(safe-area-inset-top)) 12px 6px 20px;transition:opacity var(--dur-base)}
.top.off{opacity:0}
.count{font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.stage{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden;cursor:grab}
.fit{display:grid;place-items:center;width:100%;height:100%;transition:transform var(--dur-base) var(--ease-out)}
.stage{container-type:size}
.stage[data-zoomed]{cursor:move}
.pic{width:min(100cqw,100cqh * (var(--r)));height:min(100cqh,100cqw / (var(--r)));transition:transform var(--dur-base) var(--spring)}
.pic[data-flying]{transition:none}
.sheet{position:absolute;z-index:2;left:0;right:0;bottom:0;margin:0 auto calc(12px + env(safe-area-inset-bottom));max-width:560px;width:calc(100% - 24px);box-sizing:border-box;transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out),visibility 0s}
.sheet.off{opacity:0;transform:translateY(16px);visibility:hidden;pointer-events:none;transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out),visibility 0s var(--dur-base)}
.title-row{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px}
.prompt-wrap{flex:1 1 0;min-width:0;margin:0 0 4px}
.strong{font-weight:600}
.views{margin:0 0 8px}
.meta-row{display:flex;align-items:center;gap:8px;min-height:var(--touch);margin:0 0 6px}
.more{flex:none;margin-right:-10px}
.meta{flex:1;min-width:0;margin:0;color:var(--ink-muted);font-size:var(--fs-footnote);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.continue{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px}
.continue>*,.continue>:slotted(*){flex:1 1 auto;white-space:nowrap}
@media (max-width:380px){.continue{gap:8px}.continue>.pb{padding-inline:8px}}
.tools{display:flex;justify-content:space-between;padding-top:12px;border-top:1px solid color-mix(in srgb,var(--ink) 12%,transparent)}
.fav.on,.danger{color:var(--danger)}
.sound{display:grid;justify-items:center;gap:20px;width:min(100cqw - 32px,440px);cursor:default}
/* 키가 낮으면 그림만 줄고 재생기는 폭을 지킨다(iPhone 8에서 파형이 밖으로 새던 문제) */
.art{width:max(96px,min(100%,100cqh - 96px));aspect-ratio:1;border-radius:var(--r-photo);display:block}
.deck{width:100%;box-sizing:border-box}
@media (prefers-reduced-motion: reduce){.fit,.pic{transition:none}.sheet,.sheet.off{transform:none}}
.broken{display:grid;justify-items:center;gap:8px;color:var(--ink-muted);font-size:var(--fs-footnote)}
</style>
