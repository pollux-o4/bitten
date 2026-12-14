<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BHud, BMediaTile, morphFrom } from '@bitten/ui';
import { computed, nextTick, ref, watch } from 'vue';
import { altText, progressText, ratioOf, statusText } from '../lib/format';
import { busyShareId } from '../lib/metrics';

/**
 * JOB-002 진행 중 작업 한 장: 미리보기가 단계마다 또렷해지고 HUD가 단계·남은 시간·엔진을 보인다.
 * 방장 홈과 참여자 홈이 같이 쓴다(SSoT). 역할마다 다른 것은 미리보기 주소뿐이라 함수로 받는다(Port).
 */
const props = defineProps<{ job: JobDto; engine: string; previewUrl: (id: string, step?: number) => string }>();
/** 내 차례가 오면(대기 → 생성) 상태 칸에서 방금 사라진 점유 줄 자리에서 진행 표시가 이어 나온다(JOB-002 모프). */
const hud = ref<{ $el: HTMLElement } | null>(null);
watch(
  () => props.job.status,
  async (now, before) => {
    if (before !== 'queued' || now !== 'running') return;
    await nextTick();
    if (hud.value) void morphFrom(busyShareId(props.job.engine), hud.value.$el);
  },
);
const preview = computed(() =>
  props.job.preview ? { preview: props.previewUrl(props.job.id, props.job.step), progress: props.job.progress } : {},
);
</script>
<template>
  <BMediaTile :rows="2" :ratio="ratioOf(job.aspect)" :alt="altText(job.prompt)" loading v-bind="preview">
    <BHud ref="hud" :title="statusText[job.status]" :detail="progressText(job, engine)" :progress="job.progress" />
  </BMediaTile>
</template>
