<script setup lang="ts">
import { BIcon, BPressButton, BTile, t } from '@bitten/ui';
import { computed, onMounted } from 'vue';
import type { Device } from '../lib/install/browser';
import { type DeviceCard, deviceCards, settled } from '../lib/install/cards';
import type { InstallStatus } from '../lib/install/status';

/**
 * UI-002 앱 설치: PC 칸 · 휴대폰 칸(벤토 두 칸). 기기 그림과 상태 색으로 어느 기기가 어디까지 됐는지 한눈에.
 * 모두 끝나면 한 줄로 접히고, 펼치기·접기는 기기에 남는다(folded).
 */
const props = defineProps<{
  status: InstallStatus;
  device: Device;
  progress: { done: number; total: number };
  folded: boolean;
}>();
const emit = defineEmits<{ steps: []; install: []; update: []; fold: [folded: boolean]; check: [] }>();
// 휴대폰 칸 진행은 이 PC의 Tailscale 상태에 달려 있다: 보일 때 한 번 읽는다.
onMounted(() => emit('check'));
const cards = computed(() => deviceCards(props.device, props.status, props.progress));
/** 넓은 화면은 PC|휴대폰 나란히(2칸씩), 휴대폰은 이 기기 칸을 위 한 줄 전체로, 다른 기기는 아래 낮은 줄로. */
const shown = computed(() =>
  props.device === 'phone' ? [...cards.value].sort((a, b) => Number(b.here) - Number(a.here)) : cards.value,
);
const span = computed(() => (props.device === 'phone' ? 4 : 2));
const done = computed(() => settled(cards.value));
const ACT_LABEL = {
  install: 'settings.install.action',
  update: 'settings.install.update',
  steps: 'settings.install.guide',
} as const;
const press = (c: DeviceCard) => {
  if (c.act === 'install') emit('install');
  else if (c.act === 'update') emit('update');
  else emit('steps');
};
const name = (d: Device) => t(d === 'desktop' ? 'install.map.pc' : 'install.map.phone');
</script>
<template>
  <BTile v-if="done && folded" key="install-folded" :span="4" :label="t('settings.install.label')">
    <div class="row">
      <span class="devs" aria-hidden="true">
        <span v-for="c in cards" :key="c.device" class="dev done sm"><BIcon :name="c.device === 'desktop' ? 'monitor' : 'phone'" :size="18" /></span>
      </span>
      <div class="text">
        <p class="title">{{ t('settings.install.settled') }}</p>
        <p class="note">{{ cards.map((c) => name(c.device)).join(' · ') }}</p>
      </div>
      <BPressButton variant="plain" :aria-expanded="false" @click="emit('fold', false)">{{ t('settings.install.unfold') }}<BIcon name="chevron" :size="16" class="down" /></BPressButton>
    </div>
  </BTile>
  <template v-else>
    <BTile v-for="c in shown" :key="`install-${c.device}`" :span="span" :label="name(c.device)">
      <div class="card" :class="[c.tone, { slim: span === 4 && !c.here }]">
        <div class="top">
          <span class="dev" :class="c.tone" aria-hidden="true">
            <BIcon :name="c.device === 'desktop' ? 'monitor' : 'phone'" :size="28" />
            <span v-if="c.tone === 'done'" class="badge"><BIcon name="check" :size="12" class="b-ink" /></span>
          </span>
          <span v-if="c.here" class="here">{{ t('settings.install.here') }}</span>
        </div>
        <p class="title">{{ c.title }}</p>
        <p class="note">{{ c.note }}</p>
        <span v-if="c.progress" class="meter" aria-hidden="true">
          <i v-for="k in c.progress.total" :key="k" :class="{ on: k <= c.progress.done }" />
        </span>
        <div v-if="c.act || (done && c.here)" class="acts">
          <BPressButton v-if="c.act" :variant="c.act === 'steps' ? 'secondary' : 'primary'" @click="press(c)">{{ t(ACT_LABEL[c.act]) }}</BPressButton>
          <BPressButton v-if="done && c.here" variant="plain" :aria-expanded="true" @click="emit('fold', true)">{{ t('settings.install.fold') }}</BPressButton>
        </div>
      </div>
    </BTile>
  </template>
</template>
<style scoped>
.card{display:grid;gap:4px;align-content:start;height:100%}
.top{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:8px}
.dev{position:relative;width:52px;height:52px;display:grid;place-items:center;border-radius:var(--r-control);color:var(--ink-muted);background:color-mix(in srgb,var(--ink) 6%,transparent);transition:background-color var(--dur-base) ease,color var(--dur-base) ease}
.dev.ready{color:var(--tint-ink);background:color-mix(in srgb,var(--tint) 14%,transparent)}
.dev.done{color:var(--tint-ink);background:color-mix(in srgb,var(--tint) 14%,transparent)}
.dev.sm{width:34px;height:34px}
.badge{position:absolute;right:-5px;bottom:-5px;width:20px;height:20px;display:grid;place-items:center;border-radius:var(--r-pill);background:var(--tint);color:var(--on-tint)}
.here{padding:3px 8px;border-radius:var(--r-pill);font-size:var(--fs-caption);font-weight:700;color:var(--tint-ink);background:color-mix(in srgb,var(--tint) 12%,transparent)}
.title{margin:0;font-size:var(--fs-body);font-weight:700;word-break:keep-all}
.note{margin:0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.45;word-break:keep-all}
.acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.meter{display:flex;gap:4px;margin-top:6px}
.meter i{flex:1;max-width:28px;height:4px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--ink) 12%,transparent);transition:background-color var(--dur-base) ease}
.meter i.on{background:var(--tint)}
.slim{grid-template-columns:auto minmax(0,1fr);column-gap:12px;align-items:center}
.slim .top{grid-row:span 2;margin:0}
.slim .top .dev{width:40px;height:40px}
.row{display:flex;align-items:center;gap:12px}
.devs{display:flex;gap:6px}
.text{flex:1;min-width:0}
.down{transform:rotate(90deg);margin-left:4px}
</style>
