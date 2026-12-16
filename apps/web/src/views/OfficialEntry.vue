<script setup lang="ts">
import { BIcon, BListGroup, BListRow, BPressButton, t } from '@bitten/ui';
import type { useOfficialTemplates } from '../lib/officialTemplates';

/** WF-002 */
const props = defineProps<{ official: ReturnType<typeof useOfficialTemplates> }>();
const emit = defineEmits<{ browse: [] }>();
const empty = () => props.official.loaded.value && !props.official.summary.value.total;
const updatePaths = () => props.official.summary.value.updates.map((i) => i.path);
</script>
<template>
  <div v-if="!empty()" class="entry">
    <section v-if="official.summary.value.updates.length" class="update b-enter" role="status">
      <BIcon name="download" :size="18" />
      <p>{{ t('official.updates.title', { count: official.summary.value.updates.length }) }}</p>
      <BPressButton variant="primary" :loading="official.isGetting(updatePaths())" @click="official.get(updatePaths())">
        {{ t('official.updates.action') }}
      </BPressButton>
    </section>
    <BListGroup class="b-enter" :title="t('official.page.title')" icon="sparkles">
      <BListRow :title="t('official.entry.title')" icon="search"
        :meta="official.loaded.value ? t('official.entry.meta', { total: official.summary.value.total, ready: official.summary.value.ready }) : '\u00a0'"
        @select="emit('browse')" />
    </BListGroup>
  </div>
</template>
<style scoped>
.entry{--enter-k:3;display:grid;gap:var(--gap-tile);margin-top:var(--gap-tile)}
.update{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:10px 10px 10px var(--pad-tile);border-radius:var(--r-tile);background:color-mix(in srgb,var(--tint) 10%,var(--canvas));color:var(--tint-ink)}
.update p{flex:1;min-width:12ch;margin:0;font-weight:600;color:var(--ink)}
</style>
