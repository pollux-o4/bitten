<script setup lang="ts">
import { BBentoGrid, BMediaTile, BMetricTile, BPressButton, BTile } from '@bitten/ui';
import { computed } from 'vue';
import { api } from '../lib/api';
import { useBitten } from '../lib/store';

const { state, active } = useBitten();
const emit = defineEmits<{ go: [view: string]; open: [id: string] }>();
const engines = computed(() => state.health?.engines ?? []);
const latest = computed(() => state.assets.slice(0, 5));
</script>
<template>
  <section class="view">
    <header class="head"><h1>홈</h1><BPressButton variant="primary" @click="emit('go', 'create')">＋ 새로 만들기</BPressButton></header>
    <BBentoGrid>
      <BMediaTile v-if="latest[0]" :span="4" :ratio="16 / 10" :src="api.fileUrl(latest[0].id)" :alt="latest[0].prompt" @select="emit('open', latest[0].id)" />
      <BTile v-else :span="4" label="첫 이미지">
        <p class="empty">아직 만든 이미지가 없어요. 프롬프트 한 줄로 시작해 보세요.</p>
        <BPressButton variant="primary" @click="emit('go', 'create')">만들기 시작</BPressButton>
      </BTile>
      <BMetricTile label="진행 중" :value="active.length" unit="개" :span="2" />
      <BMetricTile label="결과" :value="state.assets.length" unit="장" :span="2" />
      <BMetricTile v-for="e in engines" :key="e.id" :label="`${e.label} · ${e.device ?? ''}`" :value="e.state === 'up' ? '연결됨' : '꺼짐'"
        :tone="e.state === 'up' ? 'success' : 'danger'" :span="2" />
      <BMediaTile v-for="a in latest.slice(1)" :key="a.id" :span="1" :ratio="1" :src="api.fileUrl(a.id)" :alt="a.prompt" @select="emit('open', a.id)" />
    </BBentoGrid>
  </section>
</template>
<style scoped>
.empty{margin:4px 0 14px;color:var(--ink-muted)}
</style>
