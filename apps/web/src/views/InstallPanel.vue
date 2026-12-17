<script setup lang="ts">
import { BDeviceMark, BIcon, BPressButton, BSegmentMeter, BTile, t } from '@bitten/ui';
import { computed, onMounted } from 'vue';
import { ACT_LABEL } from '../lib/install/acts';
import type { Here } from '../lib/install/browser';
import { deviceCards, type Progress, settled } from '../lib/install/cards';
import type { InstallAct, InstallStatus } from '../lib/install/status';
import { SCREEN, useMedia } from '../lib/media';

const props = defineProps<{
  status: InstallStatus;
  here: Here;
  progress: Progress;
  folded: boolean;
  single?: boolean;
  /** 「업데이트 확인」 중. */
  updating?: boolean;
}>();
const emit = defineEmits<{ act: [act: InstallAct]; fold: [folded: boolean]; check: []; checkUpdate: [] }>();
/** 새 버전이 이미 대기 중이면 「업데이트」가 그 자리를 맡는다. */
const canCheck = computed(() => props.status !== 'update');
onMounted(() => emit('check'));
const cards = computed(() => {
  const all = deviceCards(props.here, props.status, props.progress);
  return props.single ? all.filter((c) => c.here) : all;
});
const phone = computed(() => props.here.device === 'phone');
const narrow = useMedia(SCREEN.compact);
const shown = computed(() =>
  phone.value ? cards.value.toSorted((a, b) => Number(b.here) - Number(a.here)) : cards.value,
);
const done = computed(() => settled(cards.value));
const showAct = (act?: InstallAct) => !!act && !(props.single && act === 'steps');
const manualHints = computed<string[]>(() => {
  if (!props.single) return [];
  if (props.status === 'ios') return [t('settings.install.iosStep1'), t('settings.install.iosStep2')];
  if (props.status === 'manual') return [t('settings.install.browserStep1'), t('settings.install.browserStep2')];
  return [];
});
</script>
<template>
  <BTile v-if="done && folded" key="install-folded" :span="4" :label="t('settings.install.label')">
    <div class="row">
      <span class="devs">
        <BDeviceMark v-for="c in cards" :key="c.role" :icons="c.icons.slice(0, 1)" tone="done" size="sm" />
      </span>
      <div class="text">
        <p class="title">{{ t('settings.install.settled') }}</p>
        <p class="note">{{ cards.map((c) => c.name).join(' · ') }}</p>
      </div>
      <BPressButton variant="plain" :loading="updating" @click="emit('checkUpdate')">{{ t('settings.install.check') }}</BPressButton>
      <BPressButton variant="plain" :aria-expanded="false" @click="emit('fold', false)">{{ t('settings.install.unfold') }}<BIcon name="chevron" :size="16" class="down" /></BPressButton>
    </div>
  </BTile>
  <template v-else>
    <BTile v-for="c in shown" :key="`install-${c.role}`" :span="single || phone || narrow ? 4 : 2" :label="single ? t('settings.install.label') : c.name">
      <span v-if="c.here && !single" class="here">{{ t('settings.install.here') }}</span>
      <div class="card">
        <BDeviceMark class="dev" :icons="[...c.icons]" :tone="c.tone" size="md" />
        <p class="title">{{ c.title }}</p>
        <p class="note">{{ c.note }}</p>
        <ol v-if="manualHints.length" class="hints">
          <li v-for="h in manualHints" :key="h">{{ h }}</li>
        </ol>
        <BSegmentMeter v-if="c.progress" class="meter" :done="c.progress.done" :total="c.progress.total" />
        <div v-if="showAct(c.act) || c.here" class="acts">
          <BPressButton v-if="showAct(c.act)" :variant="c.act === 'steps' ? 'secondary' : 'primary'" @click="emit('act', c.act!)">{{ t(ACT_LABEL[c.act!]) }}</BPressButton>
          <BPressButton v-if="c.here && canCheck" variant="plain" :loading="updating" @click="emit('checkUpdate')">{{ t('settings.install.check') }}</BPressButton>
          <BPressButton v-if="done && c.here" variant="plain" :aria-expanded="true" @click="emit('fold', true)">{{ t('settings.install.fold') }}</BPressButton>
        </div>
      </div>
    </BTile>
  </template>
</template>
<style scoped>
.card{display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:14px;row-gap:2px;align-content:start}
.card>*:not(.dev){grid-column:2}
.dev{grid-row:1 / span 2;align-self:center}
.here{position:absolute;top:var(--pad-tile);right:var(--pad-tile);white-space:nowrap;padding:3px 8px;border-radius:var(--r-pill);font-size:var(--fs-caption);font-weight:700;color:var(--tint-ink);background:color-mix(in srgb,var(--tint) 12%,transparent)}
.title{margin:0;font-size:var(--fs-body);font-weight:700;word-break:keep-all}
.note{margin:0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.45;word-break:keep-all}
.hints{margin:8px 0 0;padding-left:18px;display:grid;gap:4px;font-size:var(--fs-footnote);color:var(--ink);line-height:1.45}
.acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.meter{margin-top:6px}
.row{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.devs{display:flex;gap:6px}
.text{flex:1 1 12ch;min-width:0}
.down{transform:rotate(90deg);margin-left:4px}
</style>
