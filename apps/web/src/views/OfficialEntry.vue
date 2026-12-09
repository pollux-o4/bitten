<script setup lang="ts">
import { BIcon, BListGroup, BListRow, BPressButton, t } from '@bitten/ui';
import type { useOfficialTemplates } from '../lib/officialTemplates';

/**
 * WF-002 워크플로 목록 아래의 공식 템플릿 입구(한 줄). 664개를 늘어놓지 않는다:
 * 알릴 일(받은 템플릿의 업데이트)이 있을 때만 그 줄이 하나 더 뜨고, 나머지는 '찾기'를 눌렀을 때만 본다.
 */
const props = defineProps<{ official: ReturnType<typeof useOfficialTemplates> }>();
const emit = defineEmits<{ browse: [] }>();
const updatePaths = () => props.official.summary.value.updates.map((i) => i.path);
</script>
<template>
  <div v-if="official.loaded.value && official.summary.value.total" class="entry">
    <section v-if="official.summary.value.updates.length" class="update" role="status">
      <BIcon name="download" :size="18" />
      <p>{{ t('official.updates.title', { count: official.summary.value.updates.length }) }}</p>
      <BPressButton variant="primary" :loading="official.isGetting(updatePaths())" @click="official.get(updatePaths())">
        {{ t('official.updates.action') }}
      </BPressButton>
    </section>
    <BListGroup :title="t('official.page.title')" icon="sparkles">
      <BListRow :title="t('official.entry.title')" icon="search"
        :meta="t('official.entry.meta', { total: official.summary.value.total, ready: official.summary.value.ready })"
        @select="emit('browse')" />
    </BListGroup>
  </div>
</template>
<style scoped>
.entry{display:grid;gap:var(--gap-tile);margin-top:var(--gap-tile)}
/* 알릴 일은 강조색 한 줄(배너가 아니라 행동 하나). */
.update{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:10px 10px 10px var(--pad-tile);border-radius:var(--r-tile);background:color-mix(in srgb,var(--tint) 10%,var(--canvas));color:var(--tint-ink)}
.update p{flex:1;min-width:12ch;margin:0;font-weight:600;color:var(--ink)}
</style>
