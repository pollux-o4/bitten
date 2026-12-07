<script setup lang="ts">
import { BBentoGrid, BGlassTag, BIcon, BMediaTile, BMetricTile, BPressButton, BTile } from '@bitten/ui';
import { computed } from 'vue';
import { api } from '../lib/api';
import { ago, gpuName } from '../lib/format';
import { useBitten } from '../lib/store';

const { state, active } = useBitten();
const emit = defineEmits<{ go: [view: string]; open: [id: string] }>();
const engines = computed(() => state.health?.engines ?? []);
const hero = computed(() => state.assets[0]);
const thumbs = computed(() => state.assets.slice(1, 5));
</script>
<template>
  <section class="view">
    <header class="head">
      <h1>홈</h1>
      <BPressButton variant="primary" shape="round" label="새로 만들기" @click="emit('go', 'create')"><BIcon name="plus" /></BPressButton>
    </header>
    <BBentoGrid v-if="!state.loaded" aria-busy="true">
      <BMediaTile :span="4" :ratio="16 / 10" alt="불러오는 중" loading />
      <BMediaTile v-for="i in 2" :key="i" :span="2" :ratio="2" alt="불러오는 중" loading />
    </BBentoGrid>
    <BBentoGrid v-else>
      <BMediaTile v-if="hero" :span="4" :ratio="16 / 10" :src="api.fileUrl(hero.id)" :alt="hero.prompt" @select="emit('open', hero.id)">
        <BGlassTag class="hero-tag">최근 · {{ ago(hero.createdAt) }}</BGlassTag>
      </BMediaTile>
      <BTile v-else :span="4" class="first">
        <BIcon name="sparkles" :size="32" />
        <h2>첫 이미지를 만들어 보세요</h2>
        <p>프롬프트 한 줄이면 로컬 GPU가 바로 그려요.</p>
        <BPressButton variant="primary" @click="emit('go', 'create')">만들기 시작</BPressButton>
      </BTile>
      <BMediaTile v-for="a in thumbs" :key="a.id" :span="1" :ratio="1" :src="api.fileUrl(a.id)" :alt="a.prompt" @select="emit('open', a.id)" />
      <BMetricTile label="진행 중" :value="active.length" unit="개" :span="2" />
      <BMetricTile label="결과" :value="state.assets.length" unit="장" :span="2" />
      <BMetricTile v-for="e in engines" :key="e.id" :label="e.label" :value="e.state === 'up' ? gpuName(e.device) || '연결됨' : '꺼짐'"
        :unit="e.state === 'up' && e.queue ? ` · 대기 ${e.queue}` : ''" :tone="e.state === 'up' ? 'default' : 'danger'" :span="2" class="engine" :class="e.state" />
    </BBentoGrid>
  </section>
</template>
<style scoped>
.first{display:grid;justify-items:start;gap:6px;padding:20px;color:var(--tint)}
.first h2{margin:4px 0 0;font-size:var(--fs-title);color:var(--ink)}
.first p{margin:0 0 10px;color:var(--ink-muted)}
.hero-tag{position:absolute;left:12px;bottom:12px}
.engine :deep(.m-val){font-size:var(--fs-title);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.engine.up :deep(.b-tile__label)::before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--success);margin-right:6px;vertical-align:1px}
</style>
