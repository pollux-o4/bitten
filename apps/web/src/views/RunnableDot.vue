<script setup lang="ts">
import type { RunnableDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { computed } from 'vue';

const props = defineProps<{ runnable: RunnableDto }>();

const label = computed(() => {
  const r = props.runnable;
  if (r.verdict === 'go') return t('runnable.verdict.go');
  if (r.verdict === 'wait') {
    if (r.waitSec === undefined) return t('runnable.verdict.wait');
    if (r.waitSec >= 60) return t('runnable.verdict.waitMin', { min: Math.round(r.waitSec / 60) });
    return t('runnable.verdict.waitSec', { sec: r.waitSec });
  }
  if (r.reason === 'vram') return t('runnable.no.vram', { need: r.needGb ?? 0 });
  if (r.reason === 'session') return t('runnable.no.session');
  if (r.reason === 'ending') return t('runnable.no.ending', { min: Math.max(1, Math.ceil((r.leftSec ?? 0) / 60)) });
  return t('runnable.no.down');
});
</script>
<template>
  <span class="runnable" :data-verdict="runnable.verdict" :title="label">
    <span class="runnable__dot" aria-hidden="true" />
    <span class="runnable__text">{{ label }}</span>
  </span>
</template>
<style scoped>
.runnable{display:inline-flex;align-items:center;gap:6px;font-size:var(--fs-caption);color:var(--ink-muted)}
.runnable__dot{width:8px;height:8px;border-radius:50%;flex:none}
.runnable[data-verdict='go'] .runnable__dot{background:var(--success)}
.runnable[data-verdict='wait'] .runnable__dot{background:var(--warning)}
.runnable[data-verdict='no'] .runnable__dot{background:var(--danger)}
</style>
