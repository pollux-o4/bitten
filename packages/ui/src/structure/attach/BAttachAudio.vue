<script setup lang="ts">
import BIcon from '../../icons/BIcon.vue';
import BAudioPlayer from '../audio/BAudioPlayer.vue';
import type { AttachItem } from '../post';

/** AttachmentView 전략: 오디오. 파일 이름 + 재생기(재생·멈춤·파형 탐색, 동시에 하나만). */
defineProps<{ item: AttachItem }>();
const emit = defineEmits<{ failed: [] }>();
</script>
<template>
  <div class="aud">
    <span class="name"><BIcon name="wave" :size="16" />{{ item.name }}</span>
    <BAudioPlayer class="player" :src="item.src" @failed="emit('failed')" />
  </div>
</template>
<style scoped>
.aud{display:grid;gap:4px;padding:10px 6px 6px;border-radius:var(--r-tile);background:var(--tile)}
.name{display:flex;align-items:center;gap:6px;min-width:0;padding:0 8px;font-size:var(--fs-footnote);color:var(--ink-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.player{background:none;padding-left:2px}
</style>
