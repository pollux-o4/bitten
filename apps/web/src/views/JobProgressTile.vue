<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BHud, BMediaTile, morphFrom } from '@bitten/ui';
import { computed, nextTick, ref, watch } from 'vue';
import { altText, progressText, softBreaks, statusText } from '../lib/format';
import type { StageShape } from '../lib/home-layout';
import { busyShareId } from '../lib/metrics';

/**
 * JOB-002 진행 중 작업 한 장: 미리보기가 단계마다 또렷해지고 HUD가 단계·남은 시간·엔진을 보인다.
 * 방장 홈과 참여자 홈이 같이 쓴다(SSoT). 역할마다 다른 것은 미리보기 주소뿐이라 함수로 받는다(Port).
 */
const props = defineProps<{
  /** 칸 모양(stageShape). 그림 비율 묶음도 여기서 온다. */
  cell: StageShape['result'];
  job: JobDto;
  engine: string;
  previewUrl: (id: string, step?: number) => string;
  name?: string | undefined;
}>();
/** 위계: 무엇(워크플로 이름) → 어디쯤(상태·단계). 이름을 모르면 상태가 제목. 엔진은 여럿일 때만 부모가 넘긴다. */
const title = computed(() => (props.name ? softBreaks(props.name) : statusText[props.job.status]));
const detail = computed(() =>
  [props.name ? statusText[props.job.status] : '', progressText(props.job, props.engine)].filter(Boolean).join(' · '),
);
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
/** 칸 모양 + 미리보기(있을 때만)를 한 묶음으로: 템플릿은 v-bind 하나. */
const tile = computed(() => ({
  ...props.cell,
  ...(props.job.preview
    ? { preview: props.previewUrl(props.job.id, props.job.step), progress: props.job.progress }
    : {}),
}));
</script>
<template>
  <BMediaTile :alt="altText(job.prompt)" loading v-bind="tile">
    <BHud ref="hud" :title="title" :detail="detail" :progress="job.progress" />
  </BMediaTile>
</template>
