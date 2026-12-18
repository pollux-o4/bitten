<script setup lang="ts">
import type { EngineDto, HostSessionDto } from '@bitten/contracts';
import { BIcon, BTile } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { sessionAlert, sessionAlertText } from '../lib/session-alert';
import { useBitten } from '../lib/store';

/** HOST-006: 시간이 정해진 자원(호스트 세션·Colab 일꾼) 중 가장 먼저 끝나는 하나의 알림 한 줄. 값을 주면 상태 대신 쓴다(스토리). */
const props = defineProps<{ session?: HostSessionDto; engines?: readonly EngineDto[]; now?: number }>();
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

const alert = computed(() =>
  sessionAlert(
    { session: props.session ?? state.health?.session, engines: props.engines ?? state.health?.engines ?? [] },
    props.now ?? tick.value,
  ),
);
</script>
<template>
  <BTile v-if="alert" class="session-notice" :class="alert.phase">
    <BIcon name="alert" />
    <p>{{ sessionAlertText(alert) }}</p>
  </BTile>
</template>
<style scoped>
.session-notice{display:flex;gap:10px;align-items:center;margin:0 0 12px}
.session-notice.ending{color:var(--warning)}
.session-notice.ended{color:var(--danger)}
.session-notice p{margin:0;flex:1;min-width:0;word-break:keep-all;font-size:var(--fs-footnote);color:var(--ink)}
</style>
