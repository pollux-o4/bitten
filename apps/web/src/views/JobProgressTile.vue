<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BHud, BIcon, BMediaTile, BPressButton, morphFrom, t } from '@bitten/ui';
import { computed, nextTick, ref, watch } from 'vue';
import { altText, progressText, softBreaks, statusText } from '../lib/format';
import type { StageShape } from '../lib/home-layout';
import { useJobStop } from '../lib/job-stop';
import { busyShareId } from '../lib/metrics';

/** JOB-002 */
const props = defineProps<{
  cell: StageShape['result'];
  job: JobDto;
  engine: string;
  previewUrl: (id: string, step?: number) => string;
  name?: string | undefined;
  /** 있으면 멈춤 버튼(누르면 바로 '멈추는 중', 응답 뒤 타일이 빠진다) */
  cancel?: ((job: string) => Promise<unknown>) | undefined;
}>();
const { stopping, stop } = useJobStop(
  () => props.job.id,
  () => props.cancel,
);
const title = computed(() => (props.name ? softBreaks(props.name) : statusText[props.job.status]));
const detail = computed(() =>
  [props.name ? statusText[props.job.status] : '', progressText(props.job, props.engine)].filter(Boolean).join(' · '),
);
/** JOB-002 */
const hud = ref<{ $el: HTMLElement } | null>(null);
watch(
  () => props.job.status,
  async (now, before) => {
    if (before !== 'queued' || now !== 'running') return;
    await nextTick();
    if (hud.value) void morphFrom(busyShareId(props.job.engine), hud.value.$el);
  },
);
const tile = computed(() => ({
  ...props.cell,
  ...(props.job.preview
    ? { preview: props.previewUrl(props.job.id, props.job.step), progress: props.job.progress }
    : {}),
}));
</script>
<template>
  <BMediaTile :alt="altText(job.prompt)" loading v-bind="tile">
    <BPressButton
      v-if="cancel"
      variant="on-glass"
      shape="round"
      class="stop"
      data-testid="job-stop"
      :label="t('job.cancel.action')"
      :disabled="stopping"
      :aria-busy="stopping || undefined"
      @click.stop="stop"
    >
      <span class="sq" aria-hidden="true" />
    </BPressButton>
    <BHud ref="hud" :title="title" :detail="detail" :progress="job.progress" />
  </BMediaTile>
</template>
<style scoped>
/* 미디어 재생기 관례의 ■: 둥근 유리 버튼 안 작은 사각. 멈추는 중엔 사각이 숨쉰다. */
.stop{position:absolute;top:10px;right:10px;z-index:2;width:36px;height:36px}
.sq{width:11px;height:11px;border-radius:calc(var(--r-photo) / 2);background:currentColor;transition:transform var(--dur-fast) var(--ease-out)}
.stop[aria-busy] .sq{animation:breathe var(--dur-loop) ease-in-out infinite}
@keyframes breathe{50%{transform:scale(.6);opacity:.5}}
@media (prefers-reduced-motion:reduce){.stop[aria-busy] .sq{animation:none;opacity:.5}}
</style>
