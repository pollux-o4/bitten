<script setup lang="ts" generic="T extends GalleryPhoto">
import {
  BClampText,
  BFoldToggle,
  BIcon,
  BPressButton,
  BProgressiveImage,
  BSheet,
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
import { swipeIntent } from '../lib/swipe';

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
watch(
  () => props.id,
  () => {
    failed.value = false;
    expanded.value = false;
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
    a.seed !== undefined ? `seed ${a.seed}` : '',
    ago(a.createdAt),
  ]
    .filter(Boolean)
    .join(' · ');
});
const close = () => emit('close');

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

const drag = ref({ x: 0, y: 0, on: false });
let start = { x: 0, y: 0, t: 0, id: -1 };
const down = (e: PointerEvent) => {
  if (drag.value.on || e.button !== 0) return;
  (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId);
  start = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
  drag.value = { x: 0, y: 0, on: true };
};
const move = (e: PointerEvent) => {
  if (!drag.value.on || e.pointerId !== start.id) return;
  const x = e.clientX - start.x;
  const y = e.clientY - start.y;
  drag.value = Math.abs(x) > Math.abs(y) ? { x, y: 0, on: true } : { x: 0, y: Math.max(0, y), on: true };
};
const up = (e: PointerEvent) => {
  if (!drag.value.on || e.pointerId !== start.id) return;
  const { x, y } = drag.value;
  drag.value = { x: 0, y: 0, on: false };
  // pointercancel은 원위치만
  if (e.type === 'pointercancel') return;
  const intent = swipeIntent(x, y, Date.now() - start.t);
  if (intent === 'close') return close();
  if (intent === 'next') return step(1);
  if (intent === 'prev') return step(-1);
  if (intent === 'tap') chrome.value = !chrome.value;
};
const imgStyle = computed(() => ({
  transform: `translate(${drag.value.x}px, ${drag.value.y}px) scale(${1 - drag.value.y / 1600})`,
  transition: drag.value.on ? 'none' : undefined,
}));
const backdrop = computed(() => ({ opacity: 1 - Math.min(drag.value.y / 400, 0.6) }));

useModal(root, {
  initialFocus: () => root.value,
  close,
  keys: { ArrowRight: () => step(1), ArrowLeft: () => step(-1) },
  lockScroll: true,
});
</script>
<template>
  <div v-if="asset" ref="root" class="viewer" data-theme="dark" role="dialog" tabindex="-1" aria-modal="true" :aria-label="t('viewer.dialog.label')">
    <div class="bg" :style="backdrop" />
    <header class="top" :class="{ off: !chrome }" :inert="!chrome">
      <span class="count">{{ index + 1 }} / {{ total }}</span>
      <BPressButton variant="on-glass" shape="round" :label="t('viewer.close.label')" @click="close"><BIcon name="close" :size="20" /></BPressButton>
    </header>
    <div class="stage" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
      <div v-if="failed" class="broken" role="img" :aria-label="t('viewer.image.failed')"><BIcon name="alert" :size="28" /><span>{{ t('viewer.image.failed') }}</span></div>
      <BProgressiveImage
        v-else
        :key="asset.id"
        class="pic"
        data-testid="viewer-pic"
        :style="{ ...imgStyle, '--r': `${asset.width} / ${asset.height}` }"
        :src="g.src(asset.id)"
        :placeholder="g.thumb(asset.id)"
        :alt="altText(asset.prompt)"
        @shown="fly"
        @error="failed = true"
      />
    </div>
    <!-- 자리 유지로 사진 크기 튐 방지 -->
    <BSheet :label="t('viewer.info.label')" class="sheet" :class="{ off: !chrome }" :inert="!chrome || undefined" :aria-hidden="!chrome || undefined">
        <div class="title-row">
          <div class="prompt-wrap">
            <BClampText :id="`prompt-${asset.id}`" v-model:open="expanded" v-model:overflow="clamped" class="prompt" :class="{ strong: !looksStructured(asset.prompt) }" :text="asset.prompt" :code="looksStructured(asset.prompt)" data-testid="viewer-prompt" />
          </div>
          <slot name="info" :photo="asset" />
        </div>
        <div class="meta-row">
          <p class="meta">{{ meta }}</p>
          <BFoldToggle v-if="clamped" v-model="expanded" class="more" :controls="`prompt-${asset.id}`" />
        </div>
        <div class="continue">
          <BPressButton variant="primary" class="reuse" @click="emit('reuse', asset.prompt)"><BIcon name="redo" :size="18" />{{ t('viewer.reuse.action') }}</BPressButton>
          <slot name="continue" :photo="asset" />
        </div>
        <div class="tools" role="toolbar" :aria-label="t('viewer.tools.label')">
          <BPressButton v-if="shown.has('favorite')" variant="on-glass" shape="round" :label="asset.favorite ? t('viewer.favorite.remove') : t('viewer.favorite.add')" :aria-pressed="asset.favorite" class="fav" :class="{ on: asset.favorite }" @click="toggleFavorite"><BIcon name="heart" :filled="asset.favorite" /></BPressButton>
          <slot name="tools" :photo="asset" :move="moveHere" />
          <BPressButton v-if="shown.has('publish')" variant="on-glass" shape="round" :label="t(ACT_LOOK.publish.label)" @click="publish"><BIcon :name="ACT_LOOK.publish.icon" /></BPressButton>
          <BPressButton variant="on-glass" shape="round" :label="t('viewer.download.label')" :href="g.src(asset.id)" :download="`bitten-${asset.id}.png`"><BIcon name="download" /></BPressButton>
          <BPressButton v-if="shown.has('trash')" variant="on-glass" shape="round" :label="t(ACT_LOOK.trash.label)" class="danger" @click="moveHere('trash')"><BIcon :name="ACT_LOOK.trash.icon" /></BPressButton>
        </div>
    </BSheet>
  </div>
</template>
<style scoped>
.viewer:focus{outline:none}
.viewer{position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;color:var(--ink);touch-action:none}
.bg{position:absolute;inset:0;background:var(--media-bg)}
.top{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;padding:calc(10px + env(safe-area-inset-top)) 12px 6px 20px;transition:opacity var(--dur-base)}
.top.off{opacity:0}
.count{font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.stage{position:relative;flex:1;min-height:0;display:grid;place-items:center;overflow:hidden;cursor:grab}
.stage{container-type:size}
.pic{width:min(100cqw,100cqh * (var(--r)));height:min(100cqh,100cqw / (var(--r)));transition:transform var(--dur-base) var(--spring)}
.pic[data-flying]{transition:none}
.sheet{position:relative;margin:0 12px calc(12px + env(safe-area-inset-bottom));max-width:560px;width:calc(100% - 24px);align-self:center;box-sizing:border-box;transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out),visibility 0s}
.sheet.off{opacity:0;transform:translateY(16px);visibility:hidden;pointer-events:none;transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out),visibility 0s var(--dur-base)}
.title-row{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px}
.prompt-wrap{flex:1 1 0;min-width:0;margin:0 0 4px}
.strong{font-weight:600}
.meta-row{display:flex;align-items:center;gap:8px;min-height:var(--touch);margin:0 0 6px}
.more{flex:none;margin-right:-10px}
.meta{flex:1;min-width:0;margin:0;color:var(--ink-muted);font-size:var(--fs-footnote);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.continue{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px}
.continue>*,.continue>:slotted(*){flex:1 1 auto;white-space:nowrap}
@media (max-width:380px){.continue{gap:8px}.continue>.pb{padding-inline:8px}}
.tools{display:flex;justify-content:space-between;padding-top:12px;border-top:1px solid color-mix(in srgb,var(--ink) 12%,transparent)}
.fav.on,.danger{color:var(--danger)}
.broken{display:grid;justify-items:center;gap:8px;color:var(--ink-muted);font-size:var(--fs-footnote)}
</style>
