<script setup lang="ts">
import { sessionLeft } from '@bitten/contracts';
import { BIcon, BTile, t } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useBitten } from '../lib/store';

/** HOST-006 7: 시간이 정해진 호스트(Colab)의 남은 시간 알림 한 줄. */
const props = defineProps<{ endsAt?: number; now?: number }>();
const { state } = useBitten();
const tick = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;

onMounted(() => {
  if (props.now !== undefined) return;
  timer = setInterval(() => {
    tick.value = Date.now();
  }, 30_000);
});
onUnmounted(() => {
  if (timer) clearInterval(timer);
});

const status = computed(() => {
  const endsAt = props.endsAt ?? state.health?.session?.endsAt;
  if (endsAt === undefined) return undefined;
  const left = sessionLeft(endsAt, props.now ?? tick.value);
  return left.phase === 'ok' ? undefined : left;
});
</script>
<template>
  <BTile v-if="status" class="session-notice" :class="status.phase">
    <BIcon name="alert" />
    <p>{{ status.phase === 'ended' ? t('app.session.ended') : t('app.session.ending', { minutes: status.minutes }) }}</p>
  </BTile>
</template>
<style scoped>
.session-notice{display:flex;gap:10px;align-items:center;margin:0 0 12px}
.session-notice.ending{color:var(--warning)}
.session-notice.ended{color:var(--danger)}
.session-notice p{margin:0;flex:1;min-width:0;word-break:keep-all;font-size:var(--fs-footnote);color:var(--ink)}
</style>
