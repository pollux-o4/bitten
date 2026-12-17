<script setup lang="ts" generic="T extends GalleryPhoto">
import { assetFileName } from '@bitten/contracts';
import {
  BAudioPlayer,
  BClampText,
  BFoldToggle,
  BIcon,
  BMenu,
  BMenuItem,
  BPressButton,
  BProgressiveImage,
  BSegmented,
  BSheet,
  clock,
  flyBack,
  t,
  useModal,
  useSharedEnter,
} from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref, useSlots, watch } from 'vue';
import type { AssetActionId } from '../lib/asset-actions';
import { canShareFiles } from '../lib/can-share';
import { ago, altText, looksStructured } from '../lib/format';
import { photoActions } from '../lib/gallery-acts';
import { ACT_LOOK, type GalleryPhoto, useGallery, viewerActs } from '../lib/gallery-port';
import { useListCursor } from '../lib/listCursor';
import { type PromptView, promptViews } from '../lib/prompt-views';
import { useViewerGesture } from '../lib/useViewerGesture';

const props = defineProps<{ id: string; items: readonly T[] }>();
const g = useGallery();
const emit = defineEmits<{
  close: [];
  select: [id: string];
  reuse: [prompt: string];
}>();
defineSlots<{
  info?: (p: { photo: T; done: () => void }) => unknown;
  more?: (p: { photo: T; move: (id: AssetActionId) => Promise<void> }) => unknown;
}>();
const failed = ref(false);
const expanded = ref(false);
const clamped = ref(false);
const view = ref<PromptView>('asked');
const editing = ref(false);
const swapFrom = ref('auto');
const setEditing = (v: boolean) => {
  const el = root.value?.querySelector<HTMLElement>('.prompt-wrap,.edit-wrap');
  swapFrom.value = el ? `${el.offsetHeight}px` : 'auto';
  editing.value = v;
};
const shareable = canShareFiles();
watch(
  () => props.id,
  () => {
    failed.value = false;
    editing.value = false;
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
const views = computed(() => (asset.value ? promptViews(asset.value) : []));
const viewOptions = computed(() =>
  views.value.map((v) => ({
    value: v.value,
    label: v.value === 'used' ? t('viewer.prompt.used') : t('viewer.prompt.asked'),
  })),
);
const text = computed(() => views.value.find((v) => v.value === view.value)?.text ?? asset.value?.prompt ?? '');
const close = () => emit('close');
/** 태그는 # 없이 저장하지만 옛 값엔 #이 붙어 있어 화면에서 한 번만 붙인다 */
const tags = computed(() => (asset.value?.tags ?? []).map((x) => x.replace(/^#+/, '')).filter(Boolean));
const closing = ref(false);
const dismiss = async () => {
  if (closing.value) return;
  closing.value = true;
  const pic = root.value?.querySelector<HTMLElement>('.pic');
  if (pic && asset.value) await flyBack(asset.value.id, pic);
  close();
};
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
const slots = useSlots();
const hasMore = computed(() => !!slots.more || !!slots.info || shown.value.has('publish') || (shareable && !!g.share));
const toggleFavorite = () => asset.value && void actions.favorite([asset.value]);
const publish = () => {
  g.publishing.value = asset.value?.id;
  close();
};
const root = ref<HTMLElement>();
const chrome = ref(true);
const fly = useSharedEnter(props.id);

const enter = ref<-1 | 0 | 1>(0);
const step = (d: number, from: -1 | 0 | 1 = 0) => {
  const next = cursor.neighbor(d);
  if (!next) return;
  enter.value = from;
  emit('select', next.id);
};
const opening = ref(true);
onMounted(() => setTimeout(() => (opening.value = false), 480));

const stage = ref<HTMLElement>();
const gesture = useViewerGesture({
  stage,
  pic: () => stage.value?.querySelector<HTMLElement>('[data-testid="viewer-pic"]') ?? undefined,
  key: () => props.id,
  swipe: (i) => (i === 'close' ? void dismiss() : i === 'next' ? step(1, 1) : step(-1, -1)),
  tap: () => {
    chrome.value = !chrome.value;
  },
});
watch(gesture.zoomed, (z) => {
  if (z) chrome.value = false;
});

useModal(root, {
  initialFocus: () => root.value,
  close: () => void dismiss(),
  keys: { ArrowRight: () => step(1), ArrowLeft: () => step(-1), ...gesture.keys },
  lockScroll: true,
});
</script>
<template>
  <div v-if="asset" ref="root" class="viewer" :class="{ opening, closing }" data-theme="dark" role="dialog" tabindex="-1" aria-modal="true" :aria-label="t('viewer.dialog.label')">
    <div class="bg" :style="closing ? undefined : gesture.backdrop.value" />
    <header class="top" :class="{ off: !chrome }" :inert="!chrome">
      <span class="count">{{ index + 1 }} / {{ total }}</span>
      <BPressButton variant="on-glass" shape="round" :label="t('viewer.close.label')" @click="dismiss"><BIcon name="close" :size="20" /></BPressButton>
    </header>
    <div ref="stage" class="stage" :data-zoomed="gesture.zoomed.value || undefined" data-testid="viewer-stage" v-on="gesture.on">
      <div class="fit">
      <div v-if="failed" class="broken" role="img" :aria-label="t('viewer.image.failed')"><BIcon name="alert" :size="28" /><span>{{ t('viewer.image.failed') }}</span></div>
      <div v-else-if="sound" :key="asset.id" class="sound" :class="{ 'in-next': enter === 1, 'in-prev': enter === -1 }" data-testid="viewer-sound">
        <img class="art" :src="g.thumb(asset.id)" alt="" />
        <BAudioPlayer class="deck" :src="g.src(asset.id)" :duration="asset.duration" @pointerdown.stop @failed="failed = true" />
      </div>
      <BProgressiveImage
        v-else
        :key="asset.id"
        class="pic"
        :class="{ 'in-next': enter === 1, 'in-prev': enter === -1 }"
        data-testid="viewer-pic"
        :style="{ ...gesture.style.value, '--r': `${asset.width} / ${asset.height}` }"
        :src="g.view?.(asset.id) ?? g.src(asset.id)"
        :placeholder="g.thumb(asset.id)"
        :alt="altText(asset.prompt)"
        @shown="fly"
        @error="failed = true"
      />
      </div>
    </div>
    <BSheet :label="t('viewer.info.label')" class="sheet" :class="{ off: !chrome }" :inert="!chrome || undefined" :aria-hidden="!chrome || undefined">
        <div class="head-row">
          <BSegmented v-if="views.length > 1" v-model="view" class="views" :label="t('viewer.prompt.label')" :options="viewOptions" data-testid="viewer-prompt-views" />
        </div>
        <div v-if="editing && $slots.info" class="edit-wrap" :style="{ '--from': swapFrom }"><slot name="info" :photo="asset" :done="() => setEditing(false)" /></div>
        <div v-else class="prompt-wrap" :style="{ '--from': swapFrom }">
          <BClampText :id="`prompt-${asset.id}`" :key="view" v-model:open="expanded" v-model:overflow="clamped" class="prompt" :class="{ strong: !looksStructured(text) }" :text="text" :code="looksStructured(text)" data-testid="viewer-prompt" />
        </div>
        <div class="meta-row">
          <p class="meta"><span v-if="asset.name" class="name">{{ asset.name }}</span><span v-for="tag in tags" :key="tag" class="tag">#{{ tag }}</span>{{ meta }}</p>
          <BFoldToggle v-if="clamped && !editing" v-model="expanded" class="more-text" :controls="`prompt-${asset.id}`" />
        </div>
        <BPressButton variant="primary" class="reuse" @click="emit('reuse', text)"><BIcon name="redo" :size="18" />{{ t('viewer.reuse.action') }}</BPressButton>
        <div class="tools" role="toolbar" :aria-label="t('viewer.tools.label')">
          <BPressButton v-if="shown.has('favorite')" variant="on-glass" shape="round" :label="asset.favorite ? t('viewer.favorite.remove') : t('viewer.favorite.add')" :aria-pressed="asset.favorite" class="fav" :class="{ on: asset.favorite }" @click="toggleFavorite"><BIcon name="heart" :filled="asset.favorite" /></BPressButton>
          <BPressButton v-if="shareable && g.share" variant="on-glass" shape="round" :label="t('asset.action.share')" @click="g.share?.([asset.id])"><BIcon name="share" /></BPressButton>
          <BPressButton v-else variant="on-glass" shape="round" :label="t('viewer.download.label')" :href="g.src(asset.id)" :download="assetFileName(asset)"><BIcon name="download" /></BPressButton>
          <BMenu v-if="hasMore" :label="t('viewer.more.label')" data-testid="viewer-more">
            <slot name="more" :photo="asset" :move="moveHere" />
            <BMenuItem v-if="$slots.info" icon="edit" :label="t('viewer.info.edit')" @click="setEditing(true)" />
            <BMenuItem v-if="shown.has('publish')" :icon="ACT_LOOK.publish.icon" :label="t(ACT_LOOK.publish.label)" @click="publish" />
            <BMenuItem v-if="shareable && g.share" icon="download" :label="t('viewer.download.label')" :href="g.src(asset.id)" :download="assetFileName(asset)" />
          </BMenu>
          <BPressButton v-if="shown.has('trash')" variant="on-glass" shape="round" :label="t(ACT_LOOK.trash.label)" class="danger" @click="moveHere('trash')"><BIcon :name="ACT_LOOK.trash.icon" /></BPressButton>
        </div>
    </BSheet>
  </div>
</template>
<style scoped>
.viewer:focus{outline:none}
.viewer{position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;color:var(--ink);touch-action:none}
.bg{position:absolute;inset:0;background:var(--media-bg)}
.closing .top,.closing .sheet{opacity:0;transition:opacity var(--dur-fade) var(--ease-out)}
.closing .bg{opacity:0;transition:opacity var(--dur-enter) var(--ease-out)}
.closing{pointer-events:none}
.top{position:absolute;top:0;left:0;right:0;z-index:2;display:flex;align-items:center;justify-content:space-between;padding:calc(10px + env(safe-area-inset-top)) 12px 6px 20px;transition:opacity var(--dur-base)}
.top.off{opacity:0}
/* 머리줄 빈 자리는 사진 위다: 탭이 사진(무대)으로 지나가게 하고 단추만 받는다 */
.top{pointer-events:none}.top>*{pointer-events:auto}
.count{font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.stage{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden;cursor:grab}
.fit{display:grid;place-items:center;width:100%;height:100%}
.stage{container-type:size}
.stage[data-zoomed]{cursor:move}
.pic{width:min(100cqw,100cqh * (var(--r)));height:min(100cqh,100cqw / (var(--r)));transition:transform var(--dur-base) var(--ease-out)}
.pic[data-flying]{transition:none}
.sheet{position:absolute;z-index:2;left:0;right:0;bottom:0;margin:0 auto calc(12px + env(safe-area-inset-bottom));max-width:560px;width:calc(100% - 24px);box-sizing:border-box;transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out),visibility 0s}
@starting-style{.sheet{opacity:0;transform:translateY(16px)}}
.opening .sheet{transition-delay:140ms}
.pic.in-next,.sound.in-next{animation:pic-in-next var(--dur-base) var(--ease-out)}
.pic.in-prev,.sound.in-prev{animation:pic-in-prev var(--dur-base) var(--ease-out)}
@keyframes pic-in-next{from{translate:12% 0;opacity:.4}}
@keyframes pic-in-prev{from{translate:-12% 0;opacity:.4}}
.sheet.off{opacity:0;transform:translateY(16px);visibility:hidden;pointer-events:none;transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out),visibility 0s var(--dur-base)}
.head-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;min-height:38px;margin:0 0 10px}
/* 고르기가 있든 없든 머리 줄 키는 같다: 사진을 넘겨도 시트가 덜컹이지 않게 */
.views{flex:none;margin:0}
.views :deep(.seg__opt){min-height:32px;padding:0 14px}
.prompt-wrap,.edit-wrap{margin:0 0 6px;interpolate-size:allow-keywords;transition:height var(--dur-base) var(--ease-out)}
.edit-wrap{overflow:clip;overflow-clip-margin:4px}
@starting-style{.prompt-wrap,.edit-wrap{height:var(--from,auto)}}
.prompt-wrap>*,.edit-wrap>*{interpolate-size:numeric-only}
.strong{font-weight:600}
.meta-row{display:flex;align-items:center;gap:8px;min-height:var(--touch);margin:-6px 0 8px}
.more-text{flex:none;margin-right:-10px}
.meta{flex:1;min-width:0;margin:0;color:var(--ink-muted);font-size:var(--fs-footnote);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.meta>.name{color:var(--ink);font-weight:600;margin-right:6px}
.meta>.tag{margin-right:6px}
.reuse{width:100%;margin-bottom:14px}
.tools{display:flex;justify-content:space-between;margin:0 -6px}
.fav.on,.danger{color:var(--danger)}
.sound{display:grid;justify-items:center;gap:20px;width:min(100cqw - 32px,440px);cursor:default}
/* 키가 낮으면 그림만 줄고 재생기는 폭을 지킨다(iPhone 8에서 파형이 밖으로 새던 문제) */
.art{width:max(96px,min(100%,100cqh - 96px));aspect-ratio:1;border-radius:var(--r-photo);display:block}
.deck{width:100%;box-sizing:border-box}
@media (prefers-reduced-motion: reduce){.pic{transition:none}.sheet,.sheet.off{transform:none}@keyframes pic-in-next{from{opacity:.4}}@keyframes pic-in-prev{from{opacity:.4}}}
.broken{display:grid;justify-items:center;gap:8px;color:var(--ink-muted);font-size:var(--fs-footnote)}
</style>
