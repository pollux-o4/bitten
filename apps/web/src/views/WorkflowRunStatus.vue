<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BError, BMeter, BPressButton, t } from '@bitten/ui';
import { computed } from 'vue';
import { progressText, statusText } from '../lib/format';

/** WF-002 실행 상태 한 줄: 대기·진행(취소) → 완료(결과 보기) 또는 실패 까닭. 읽기 프로그램에는 단계가 바뀔 때만 알린다. */
const props = defineProps<{ job: JobDto; engine: string }>();
const emit = defineEmits<{ cancel: [id: string]; open: [asset: string] }>();
const live = computed(() => props.job.status === 'queued' || props.job.status === 'running');
const asset = computed(() => (props.job.status === 'done' ? props.job.assetIds[0] : undefined));
</script>
<template>
  <div class="run">
    <BError v-if="job.status === 'failed'" :text="`${statusText.failed} · ${job.error ?? ''}`" />
    <template v-else>
      <p class="line"><b role="status">{{ statusText[job.status] }}</b><small v-if="live">{{ progressText(job, engine) }}</small></p>
      <BPressButton v-if="live" variant="plain" type="button" @click="emit('cancel', job.id)">{{ t('workflow.run.cancel') }}</BPressButton>
      <BPressButton v-else-if="asset" variant="secondary" type="button" @click="emit('open', asset)">{{ t('workflow.run.open') }}</BPressButton>
      <BMeter v-if="live" class="meter" tone="active" :label="statusText[job.status]" :progress="job.progress" :indeterminate="job.status === 'queued' || !job.progress" />
    </template>
  </div>
</template>
<style scoped>
.run{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 10px;min-height:var(--touch)}
.run>.b-err,.meter{grid-column:1/-1}
.line{margin:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px;font-size:var(--fs-footnote)}
.line small{color:var(--ink-muted);font-variant-numeric:tabular-nums}
</style>
