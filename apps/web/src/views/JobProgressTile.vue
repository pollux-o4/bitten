<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BHud, BMediaTile, morphFrom } from '@bitten/ui';
import { computed, nextTick, ref, watch } from 'vue';
import { altText, progressText, softBreaks, statusText } from '../lib/format';
import type { StageShape } from '../lib/home-layout';
import { busyShareId } from '../lib/metrics';

/** JOB-002 */
const props = defineProps<{
  cell: StageShape['result'];
  job: JobDto;
  engine: string;
  previewUrl: (id: string, step?: number) => string;
  name?: string | undefined;
}>();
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
    <BHud ref="hud" :title="title" :detail="detail" :progress="job.progress" />
  </BMediaTile>
</template>
