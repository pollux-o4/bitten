<script setup lang="ts">
import type { NotePart } from '../lib/workflowNotes';

/** WF-002 노트 한 줄의 조각(링크·굵게·코드·글): 문단·목록·제목·표 칸이 모두 이 하나로 그린다. */
defineProps<{ parts: readonly NotePart[] }>();
</script>
<template>
  <template v-for="(p, k) in parts" :key="k">
    <a v-if="p.href" :href="p.href" target="_blank" rel="noopener noreferrer">{{ p.text }}</a>
    <strong v-else-if="p.strong">{{ p.text }}</strong>
    <code v-else-if="p.code">{{ p.text }}</code>
    <template v-else>{{ p.text }}</template>
  </template>
</template>
