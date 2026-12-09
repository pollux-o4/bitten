<script setup lang="ts">
import { BBentoGrid, BChip, BIcon, BMediaTile, BPressButton, BTile, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from '../lib/api';
import { dayGroups } from '../lib/format';
import { useBitten } from '../lib/store';
import TrashView from './TrashView.vue';

const { state } = useBitten();
const emit = defineEmits<{ open: [id: string]; go: [view: string] }>();
const filter = ref<'all' | 'fav' | 'trash'>('all');
const items = computed(() => (filter.value === 'fav' ? state.assets.filter((a) => a.favorite) : state.assets));
const groups = computed(() => dayGroups(items.value));
</script>
<template>
  <section class="view">
    <header class="head"><h1>{{ t('gallery.title.default') }}<span v-if="filter !== 'trash' && items.length" class="count">{{ t('gallery.count.label', { count: items.length }) }}</span></h1>
      <div class="chips" role="group" :aria-label="t('gallery.filter.label')">
        <BChip :pressed="filter === 'all'" @toggle="filter = 'all'">{{ t('gallery.filter.all') }}</BChip>
        <BChip :pressed="filter === 'fav'" @toggle="filter = 'fav'">{{ t('gallery.filter.favorite') }}</BChip>
        <BChip :pressed="filter === 'trash'" @toggle="filter = 'trash'">{{ t('gallery.filter.trash') }}</BChip>
        <BChip :pressed="false" @toggle="emit('go', 'vault')">{{ t('gallery.filter.vault') }}</BChip>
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
    <!-- 사진 앱처럼 정사각 격자로 고르게 채운다(VD-13). 원본 비율은 뷰어에서 본다. -->
    <!-- 날짜 묶음(사진 앱 패턴): 언제 만든 것인지로 찾는다. -->
    <template v-else>
    <section v-for="g in groups" :key="g.label" class="day" :aria-label="g.label">
      <h2 class="day-head">{{ g.label }}</h2>
      <BBentoGrid animate photos>
        <div v-for="a in g.items" :key="a.id" class="tile-wrap">
          <BMediaTile :span="1" :ratio="1" :src="api.fileUrl(a.id)" :alt="a.prompt" :share-id="a.id" @select="emit('open', a.id)" />
          <span v-if="a.origin === 'comfyui'" class="origin-badge">{{ t('gallery.origin.comfyui') }}</span>
        </div>
      </BBentoGrid>
    </section>
    </template>
  </section>
</template>
<style scoped>
.chips{display:flex;gap:8px}
.empty{display:grid;justify-items:center;text-align:center;gap:10px;padding:32px 20px;color:var(--ink-muted)}
.empty p{margin:0}
.count{margin-left:8px;font-size:var(--fs-footnote);font-weight:500;color:var(--ink-muted);font-variant-numeric:tabular-nums}
.day+.day{margin-top:28px}
.empty p{text-wrap:balance}
.day-head{margin:0 4px 10px;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.tile-wrap{position:relative}
.origin-badge{position:absolute;left:6px;bottom:6px;padding:2px 6px;border-radius:999px;font-size:11px;line-height:1.2;background:var(--scrim);color:var(--ink);pointer-events:none}
</style>
