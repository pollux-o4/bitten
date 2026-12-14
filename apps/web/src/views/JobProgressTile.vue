<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BHud, BMediaTile } from '@bitten/ui';
import { computed } from 'vue';
import { altText, progressText, ratioOf, statusText } from '../lib/format';

/**
 * JOB-002 진행 중 작업 한 장: 미리보기가 단계마다 또렷해지고 HUD가 단계·남은 시간·엔진을 보인다.
 * 방장 홈과 참여자 홈이 같이 쓴다(SSoT). 역할마다 다른 것은 미리보기 주소뿐이라 함수로 받는다(Port).
 */
const props = defineProps<{ job: JobDto; engine: string; previewUrl: (id: string, step?: number) => string }>();
const preview = computed(() =>
  props.job.preview ? { preview: props.previewUrl(props.job.id, props.job.step), progress: props.job.progress } : {},
);
</script>
<template>
  <BMediaTile :rows="2" :ratio="ratioOf(job.aspect)" :alt="altText(job.prompt)" loading v-bind="preview">
    <BHud :title="statusText[job.status]" :detail="progressText(job, engine)" :progress="job.progress" />
  </BMediaTile>
</template>
