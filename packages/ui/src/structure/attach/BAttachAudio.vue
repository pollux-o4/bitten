<script setup lang="ts">
import BIcon from '../../icons/BIcon.vue';
import type { AttachItem } from '../post';

/** AttachmentView 전략: 오디오. 이름 + 기본 재생 막대. */
defineProps<{ item: AttachItem }>();
const emit = defineEmits<{ failed: [] }>();
</script>
<template>
  <div class="aud">
    <span class="name"><BIcon name="wave" :size="16" />{{ item.name }}</span>
    <audio :src="item.src" controls preload="none" @error="emit('failed')" />
  </div>
</template>
<style scoped>
.aud{display:grid;gap:6px;padding:10px 12px;border-radius:var(--r-tile);background:var(--tile)}
.name{display:flex;align-items:center;gap:6px;min-width:0;font-size:var(--fs-footnote);color:var(--ink-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
audio{width:100%;height:40px}
</style>
