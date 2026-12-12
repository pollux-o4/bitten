<script setup lang="ts">
import type { SpaceDto } from '@bitten/contracts';
import { BMeter, BPressButton, BTile, t } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { api } from '../lib/api.ts';
import { bytes } from '../lib/format.ts';
import { useTask } from '../lib/task';

/** HOST-003: 저장 공간 — 디스크 사용률 막대 하나와 위치별 크기 목록, 휴지통 비우기 바로가기. */
const space = ref<SpaceDto | null>(null);
const { busy, run } = useTask();

async function load() {
  space.value = await api.space().catch(() => null);
}
onMounted(load);

const used = computed(() => (space.value ? 1 - space.value.free / Math.max(space.value.total, 1) : 0));
const rows = computed(() => {
  const s = space.value;
  if (!s) return [];
  return [
    { key: 'library', title: t('space.category.library'), n: s.parts.library },
    { key: 'trash', title: t('space.category.trash'), n: s.parts.trash },
    { key: 'vault', title: t('space.category.vault'), n: s.parts.vault },
  ].map((r) => ({ ...r, meta: bytes(r.n) }));
});
/** 막대는 보관함이 있는 디스크 한 장 기준. 모델은 다른 디스크에도 있어 여기 섞으면 수치가 틀린다(모델 위치별 막대가 맡음). */
const caption = computed(() =>
  space.value ? t('space.disk.caption', { total: bytes(space.value.total), free: bytes(space.value.free) }) : '',
);

async function emptyTrash() {
  await run(async () => {
    await api.emptyTrash();
    await load();
  });
}
</script>
<template>
  <BTile v-if="space" :span="4" :label="t('space.section.title')" data-testid="space-bar">
    <BMeter :progress="used" :label="t('space.section.title')" :tone="space.low ? 'warning' : undefined" />
    <p class="caption">{{ caption }}</p>
    <dl class="parts">
      <div v-for="r in rows" :key="r.key" class="part"><dt>{{ r.title }}</dt><dd>{{ r.meta }}</dd></div>
    </dl>
    <BPressButton v-if="space.parts.trash > 0" variant="secondary" data-testid="space-empty-trash" :loading="busy" @click="emptyTrash">
      {{ t('space.action.emptyTrash') }}
    </BPressButton>
  </BTile>
</template>
<style scoped>
.parts{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin:12px 0}
.caption{margin:8px 0 0;font-size:var(--fs-caption);color:var(--ink-muted)}
.part dt{font-size:var(--fs-caption);color:var(--ink-muted)}
.part dd{margin:0;font-weight:600;color:var(--ink)}
</style>
