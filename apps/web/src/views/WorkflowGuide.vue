<script setup lang="ts">
import { BIcon } from '@bitten/ui';
import type { WorkflowNote } from '../lib/workflowNotes';
import NoteBlocks from './NoteBlocks.vue';

/**
 * WF-002 워크플로 안내: 작성자가 그래프에 남긴 노트(사용법·모델 받는 곳·주의)를 읽기 좋은 글로 보여준다.
 * 지도에서는 확대해야 보이므로, 값 바로 옆에서 읽게 한다. 링크는 새 창으로 연다.
 */
defineProps<{ notes: readonly WorkflowNote[] }>();
</script>
<template>
  <div class="guide">
    <article v-for="n in notes" :key="n.id" class="note">
      <h3 class="note__title"><BIcon name="quill" :size="15" />{{ n.title }}</h3>
      <NoteBlocks :blocks="n.blocks" />
    </article>
  </div>
</template>
<style scoped>
.guide{display:grid;gap:0}
.note{display:grid;gap:8px;padding:4px 0 16px}
.note+.note{padding-top:16px;border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.note__title{display:flex;align-items:center;gap:6px;margin:0 0 2px;font-size:var(--fs-footnote);font-weight:600;letter-spacing:.02em;color:var(--ink-muted)}
</style>
