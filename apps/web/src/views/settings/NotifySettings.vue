<script setup lang="ts">
// NOTI-002 설정: 상태 한 줄(상태표 rows.ts가 정함) + 켜져 있으면 받을 알림 종류. 이 기기에만 적용.
import { NOTIFY_KINDS, type NotifyKind } from '@bitten/contracts';
import { BActionRow, BPressButton, BTile, BToggle, t, tKey } from '@bitten/ui';
import { computed, onMounted } from 'vue';
import { isIos } from '../../lib/install/browser';
import { drillInto } from '../../lib/nav';
import { useNotify } from '../../lib/notify/app';
import { KIND_COPY } from '../../lib/notify/copy';
import { type DeviceKind, stateRow } from '../../lib/notify/rows';

const n = useNotify();
const device = (): DeviceKind =>
  isIos(navigator) ? 'ios' : matchMedia('(hover: none) and (pointer: coarse)').matches ? 'phone' : 'desktop';
const row = computed(() => stateRow(n.state.value, device()));
const on = computed({
  get: () => n.state.value === 'on',
  set: (v: boolean) => void (v ? n.enable() : n.disable()),
});
const kindOn = (k: NotifyKind) =>
  computed({ get: () => n.kinds.value.includes(k), set: (v: boolean) => void n.setKind(k, v) });
const kinds = NOTIFY_KINDS.map((k) => ({ k, label: tKey(KIND_COPY[k].label), model: kindOn(k) }));
onMounted(() => void n.refresh());
</script>
<template>
  <BTile :span="4">
    <BActionRow :title="row.title" :note="n.error.value || row.note" :tone="n.error.value ? 'danger' : row.tone">
      <BToggle v-if="row.act === 'toggle'" v-model="on" :label="row.title" :disabled="n.busy.value" />
      <BPressButton v-else-if="row.act === 'install'" variant="primary" @click="drillInto('install')">{{ t('settings.install.guide') }}</BPressButton>
      <BPressButton v-else-if="row.act === 'recheck'" @click="n.refresh()">{{ t('notify.denied.recheck') }}</BPressButton>
    </BActionRow>
  </BTile>
  <Transition name="v-rise">
    <BTile v-if="n.state.value === 'on'" :span="4" :label="t('notify.settings.kinds')">
      <ul class="kinds">
        <li v-for="x in kinds" :key="x.k">
          <span>{{ x.label }}</span>
          <BToggle v-model="x.model.value" :label="x.label" />
        </li>
      </ul>
      <p class="b-meta">{{ t('notify.settings.kindsNote') }}</p>
    </BTile>
  </Transition>
</template>
<style scoped>
.kinds{list-style:none;margin:0 0 4px;padding:0}
.kinds li{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:var(--touch);border-bottom:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.kinds li:last-child{border-bottom:0}
.kinds span{font-size:var(--fs-body)}
</style>
