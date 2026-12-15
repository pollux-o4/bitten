<script setup lang="ts">
import { BEmpty, BPressButton, t } from '@bitten/ui';
import type { ShelfPhase } from '../lib/photo-source';

/** 사진 목록의 ready 밖 갈래 한 곳(UI-012): 불러오는 중·닫힘·실패·잠김. 갤러리·사진 선반이 같이 쓴다. 잠김 입력은 #locked. */
defineProps<{ phase: Exclude<ShelfPhase, 'ready'> }>();
defineEmits<{ retry: [] }>();
</script>
<template>
  <BEmpty v-if="phase === 'loading'" icon="photos" aria-busy="true">{{ t('gallery.shelf.loading') }}</BEmpty>
  <BEmpty v-else-if="phase === 'closed'" icon="lock" :title="t('gallery.shelf.closed')">{{ t('gallery.shelf.closedNote') }}</BEmpty>
  <BEmpty v-else-if="phase === 'failed'" icon="cloud" :title="t('gallery.shelf.failed')">
    <template #action><BPressButton variant="secondary" @click="$emit('retry')">{{ t('share.join.retry') }}</BPressButton></template>
  </BEmpty>
  <BEmpty v-else icon="lock" :title="t('gallery.shelf.locked')">
    {{ t('gallery.shelf.lockedNote') }}
    <template #action><slot name="locked" /></template>
  </BEmpty>
</template>
