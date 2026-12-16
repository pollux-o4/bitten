<script setup lang="ts">
import { BPressButton, BSkeleton, t } from '@bitten/ui';
import { ref } from 'vue';
import type { MorePhase } from '../lib/photo-source';
import { useReachEnd } from '../lib/reach-end';

/** UI-012 목록 끝: 닿기 전에 다음 쪽을 부르고, 더 있으면 올 모양의 자리, 실패면 다시 버튼. 끝이면 아무것도 없다. */
const props = withDefaults(defineProps<{ state: MorePhase; kind?: 'post' | 'grid'; ratio?: string }>(), {
  kind: 'post',
  ratio: '4/5',
});
const emit = defineEmits<{ more: [] }>();
const mark = ref<HTMLElement>();
// 실패는 자동으로 다시 부르지 않는다(끊긴 망에서 요청이 계속 쌓이지 않게): 누를 때만.
useReachEnd(mark, () => props.state === 'idle' && emit('more'));
</script>
<template>
  <div v-if="state !== 'done'" ref="mark" :class="['end', { wait: state !== 'failed' }]">
    <!-- 다음 쪽 자리는 올 모양 그대로(한 줄): 붙을 때 화면이 튀지 않는다 -->
    <BSkeleton v-if="state !== 'failed'" :kind="kind" :ratio="ratio" :rows="1" :label="t('gallery.shelf.loading')" />
    <BPressButton v-else variant="secondary" @click="emit('more')">{{ t('list.more.retry') }}</BPressButton>
  </div>
</template>
<style scoped>
.end{display:grid;place-items:center;min-height:56px;padding:12px 0}
.end.wait{display:block;padding:2px 0 0}
</style>
