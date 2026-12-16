<script setup lang="ts">
import { BPressButton, t } from '@bitten/ui';
import { ref } from 'vue';
import type { MorePhase } from '../lib/photo-source';
import { useReachEnd } from '../lib/reach-end';

/** UI-012 목록 끝: 닿기 전에 다음 쪽을 부르고, 부르는 중·실패(다시)만 보인다. 끝이면 아무것도 없다. */
const props = defineProps<{ state: MorePhase }>();
const emit = defineEmits<{ more: [] }>();
const mark = ref<HTMLElement>();
// 실패는 자동으로 다시 부르지 않는다(끊긴 망에서 요청이 계속 쌓이지 않게): 누를 때만.
useReachEnd(mark, () => props.state === 'idle' && emit('more'));
</script>
<template>
  <div v-if="state !== 'done'" ref="mark" class="end" role="status">
    <span v-if="state === 'loading'" class="b-meta">{{ t('gallery.shelf.loading') }}</span>
    <BPressButton v-else-if="state === 'failed'" variant="secondary" @click="emit('more')">{{ t('list.more.retry') }}</BPressButton>
  </div>
</template>
<style scoped>
.end{display:grid;place-items:center;min-height:56px;padding:12px 0}
</style>
