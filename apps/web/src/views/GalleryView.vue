<script setup lang="ts">
import { BBentoGrid, BChip, BGlassTag, BIcon, BMediaTile, BPressButton, BTile, t } from '@bitten/ui';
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
      </div>
      <!-- 비밀 폴더는 거르개가 아니라 다른 장소: 칩 대신 자물쇠 + 화살표로 '들어간다'를 보인다(사진 앱 '가려진 항목'). -->
      <BPressButton variant="secondary" class="vault-link" @click="emit('go', 'vault')"><BIcon name="lock" :size="16" />{{ t('gallery.filter.vault') }}<BIcon name="chevron" :size="14" /></BPressButton>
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
        <BMediaTile v-for="a in g.items" :key="a.id" :span="1" :ratio="1" :src="api.fileUrl(a.id, 'thumb')" :alt="a.prompt" :share-id="a.id" @select="emit('open', a.id)">
          <BGlassTag v-if="a.origin === 'comfyui'">{{ t('gallery.origin.comfyui') }}</BGlassTag>
        </BMediaTile>
      </BBentoGrid>
    </section>
    </template>
  </section>
</template>
<style scoped>
.chips{display:flex;gap:8px}
.head{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.head h1{flex:1}
.head .chips{order:2;flex-basis:100%}
.head h1{white-space:nowrap}
.vault-link{margin-left:auto}
.empty{display:grid;justify-items:center;text-align:center;gap:10px;padding:32px 20px;color:var(--ink-muted)}
.empty p{margin:0}
.count{margin-left:8px;font-size:var(--fs-footnote);font-weight:500;color:var(--ink-muted);font-variant-numeric:tabular-nums}
.day+.day{margin-top:28px}
.empty p{text-wrap:balance}
.day-head{margin:0 4px 10px;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
</style>
