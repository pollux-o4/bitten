<script setup lang="ts">
import type { AssetDto } from '@bitten/contracts';
import { BGlassTag, BIcon, BMediaTile, BPressButton, t } from '@bitten/ui';
import { computed } from 'vue';
import { api } from '../lib/api';
import { ago } from '../lib/format';

const props = defineProps<{ items: readonly AssetDto[] }>();
const emit = defineEmits<{ back: []; open: [id: string] }>();
const cover = computed(() => props.items[0]);
const models = computed(() => [...new Set(props.items.map((a) => a.model).filter(Boolean))]);
</script>
<template>
  <section class="view stk-view" :aria-label="cover?.prompt">
    <header class="sv-head">
      <BPressButton variant="plain" shape="round" :label="t('common.action.back')" @click="emit('back')"><BIcon name="back" /></BPressButton>
    </header>
    <h1 class="sv-title">{{ cover?.prompt }}</h1>
    <p class="sv-meta">
      <span>{{ t('gallery.count.label', { count: items.length }) }}<template v-if="cover"> · {{ ago(cover.createdAt) }}</template></span>
      <span v-for="m in models" :key="m" class="sv-model">{{ m }}</span>
    </p>
    <div class="sv-grid">
      <div v-for="(a, i) in items" :key="a.id" class="sv-cell" :style="{ '--i': i }">
        <BMediaTile :span="1" :ratio="1" :src="api.fileUrl(a.id, 'thumb')" :alt="a.prompt" :share-id="a.id" @select="emit('open', a.id)">
          <BGlassTag v-if="a.favorite" class="fav" :aria-label="t('gallery.favorite.badge')"><BIcon name="heart" :size="12" /></BGlassTag>
        </BMediaTile>
      </div>
    </div>
  </section>
</template>
<style scoped>
.stk-view{container-type:inline-size}
.sv-head{display:flex;align-items:center;margin:0 0 4px -10px}
.stk-view .sv-title{margin:0 0 8px;font-size:var(--fs-headline);font-weight:700;line-height:1.3;letter-spacing:var(--track-tight);text-wrap:balance;max-width:40ch;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.sv-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin:0 0 24px;font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.sv-model{padding:2px 9px;border-radius:var(--r-pill);font-size:var(--fs-caption);font-weight:600;background:color-mix(in srgb,var(--ink) 7%,transparent)}
.sv-grid{--r-tile:var(--r-photo);--tile-shadow:none;display:grid;grid-template-columns:repeat(2,1fr);gap:var(--gap-photo)}
@container (min-width:560px){.sv-grid{grid-template-columns:repeat(3,1fr)}}
@container (min-width:900px){.sv-grid{grid-template-columns:repeat(4,1fr)}}
@container (max-width:520px){.sv-grid{--gap-photo:2px;--r-photo:2px;margin-inline:calc(-1 * var(--pad-screen))}}
.sv-cell{--i:0;display:grid;animation:sv-in var(--dur-slow) var(--ease-out) backwards;animation-delay:calc(min(var(--i), 12) * var(--stagger) * 1.5)}
.sv-cell > *{transition:transform var(--dur-base) var(--spring)}
.sv-cell:active > *{transform:scale(.97);transition-duration:var(--dur-fast)}
.fav{left:auto;bottom:auto;right:6px;top:6px;display:grid;place-items:center;padding:4px;color:var(--tint)}
@keyframes sv-in{from{opacity:0;transform:scale(.96) translateY(8px)}}
@media (prefers-reduced-motion:reduce){.sv-cell{animation:none}}
</style>
