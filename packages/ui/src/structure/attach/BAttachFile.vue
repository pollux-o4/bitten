<script setup lang="ts">
import { t } from '../../copy';
import BIcon from '../../icons/BIcon.vue';
import { type AttachItem, bytesLabel } from '../post';

/** AttachmentView 전략: 파일. 이름·크기, 누르면 받는다. */
defineProps<{ item: AttachItem }>();
</script>
<template>
  <a class="file" :href="item.src" :download="item.name ?? ''" :aria-label="t('feed.attach.download', { name: item.name ?? '' })">
    <BIcon name="disk" :size="20" />
    <span class="txt"><span class="name">{{ item.name }}</span><span v-if="item.size !== undefined" class="size">{{ bytesLabel(item.size) }}</span></span>
    <BIcon name="download" :size="18" />
  </a>
</template>
<style scoped>
.file{display:flex;align-items:center;gap:10px;min-height:var(--touch);padding:8px 12px;border-radius:var(--r-tile);background:var(--tile);color:var(--ink);text-decoration:none}
.txt{flex:1;min-width:0;contain:inline-size;display:flex;flex-direction:column;line-height:var(--lh-tight)}
.name{font-size:var(--fs-footnote);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.size{font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
</style>
