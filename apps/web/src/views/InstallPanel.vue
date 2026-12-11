<script setup lang="ts">
import { BDeviceMark, BIcon, BPressButton, BSegmentMeter, BTile, t } from '@bitten/ui';
import { computed, onMounted } from 'vue';
import { ACT_LABEL } from '../lib/install/acts';
import type { Here } from '../lib/install/browser';
import { deviceCards, type Progress, settled } from '../lib/install/cards';
import type { InstallAct, InstallStatus } from '../lib/install/status';
import { SCREEN, useMedia } from '../lib/media';

/**
 * UI-002 앱 설치: 서버 PC 칸 · 다른 기기 칸(벤토 두 칸). 기기 그림과 상태 색으로 어디까지 됐는지 한눈에.
 * 모두 끝나면 한 줄로 접히고, 펼치기·접기는 기기에 남는다(folded). 할 일은 이름만 내보낸다(act).
 */
const props = defineProps<{ status: InstallStatus; here: Here; progress: Progress; folded: boolean }>();
const emit = defineEmits<{ act: [act: InstallAct]; fold: [folded: boolean]; check: [] }>();
// 다른 기기 칸 진행은 서버 PC의 Tailscale 상태에 달려 있다: 보일 때 한 번 읽는다.
onMounted(() => emit('check'));
const cards = computed(() => deviceCards(props.here, props.status, props.progress));
const phone = computed(() => props.here.device === 'phone');
/** 쌓기는 화면 폭이 정한다(좁은 창의 노트북도 한 줄씩). 기기 종류는 순서·크기만 바꾼다. */
const narrow = useMedia(SCREEN.compact);
/** 넓은 화면은 두 칸 나란히, 휴대폰은 이 기기 칸을 위 한 줄 전체로, 다른 칸은 아래 낮은 줄로. */
const shown = computed(() =>
  phone.value ? cards.value.toSorted((a, b) => Number(b.here) - Number(a.here)) : cards.value,
);
const done = computed(() => settled(cards.value));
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
      <BPressButton variant="plain" :aria-expanded="false" @click="emit('fold', false)">{{ t('settings.install.unfold') }}<BIcon name="chevron" :size="16" class="down" /></BPressButton>
    </div>
  </BTile>
  <template v-else>
    <BTile v-for="c in shown" :key="`install-${c.role}`" :span="phone || narrow ? 4 : 2" :label="c.name">
      <div class="card" :class="{ slim: phone && !c.here }">
        <div class="top">
          <BDeviceMark :icons="[...c.icons]" :tone="c.tone" :size="phone && !c.here ? 'md' : 'lg'" />
          <span v-if="c.here" class="here">{{ t('settings.install.here') }}</span>
        </div>
        <p class="title">{{ c.title }}</p>
        <p class="note">{{ c.note }}</p>
        <BSegmentMeter v-if="c.progress" class="meter" :done="c.progress.done" :total="c.progress.total" />
        <div v-if="c.act || (done && c.here)" class="acts">
          <BPressButton v-if="c.act" :variant="c.act === 'steps' ? 'secondary' : 'primary'" @click="emit('act', c.act)">{{ t(ACT_LABEL[c.act]) }}</BPressButton>
          <BPressButton v-if="done && c.here" variant="plain" :aria-expanded="true" @click="emit('fold', true)">{{ t('settings.install.fold') }}</BPressButton>
        </div>
      </div>
    </BTile>
  </template>
</template>
<style scoped>
.card{display:grid;gap:4px;align-content:start;height:100%}
.top{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:8px}
.here{flex:none;white-space:nowrap;padding:3px 8px;border-radius:var(--r-pill);font-size:var(--fs-caption);font-weight:700;color:var(--tint-ink);background:color-mix(in srgb,var(--tint) 12%,transparent)}
.title{margin:0;font-size:var(--fs-body);font-weight:700;word-break:keep-all}
.note{margin:0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.45;word-break:keep-all}
.acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.meter{margin-top:6px}
.slim{grid-template-columns:auto minmax(0,1fr);column-gap:12px;align-items:center}
.slim .top{grid-row:span 2;margin:0}
.row{display:flex;align-items:center;gap:12px}
.devs{display:flex;gap:6px}
.text{flex:1;min-width:0}
.down{transform:rotate(90deg);margin-left:4px}
</style>
