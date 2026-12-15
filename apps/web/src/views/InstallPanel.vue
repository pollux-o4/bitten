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
const props = defineProps<{
  status: InstallStatus;
  here: Here;
  progress: Progress;
  folded: boolean;
  /** 참여자 등 이 기기 설치 카드 1장만 보여줄 때 true(서버 PC·Tailscale 4단계 카드 제외). */
  single?: boolean;
}>();
const emit = defineEmits<{ act: [act: InstallAct]; fold: [folded: boolean]; check: [] }>();
// 다른 기기 칸 진행은 서버 PC의 Tailscale 상태에 달려 있다: 보일 때 한 번 읽는다.
onMounted(() => emit('check'));
const cards = computed(() => {
  const all = deviceCards(props.here, props.status, props.progress);
  return props.single ? all.filter((c) => c.here) : all;
});
const phone = computed(() => props.here.device === 'phone');
/** 쌓기는 화면 폭이 정한다(좁은 창의 노트북도 한 줄씩). 기기 종류는 순서·크기만 바꾼다. */
const narrow = useMedia(SCREEN.compact);
/** 넓은 화면은 두 칸 나란히, 휴대폰은 이 기기 칸을 위 한 줄 전체로, 다른 칸은 아래 낮은 줄로. */
const shown = computed(() =>
  phone.value ? cards.value.toSorted((a, b) => Number(b.here) - Number(a.here)) : cards.value,
);
const done = computed(() => settled(cards.value));
/** 참여자 단일 카드(single)에서는 이미 설정 안에 있으므로 '안내 보기(steps)' 무반응 버튼을 숨기고, 수동 설치 시 바로 따라 할 2단계 안내를 보여준다. */
const showAct = (act?: InstallAct) => !!act && !(props.single && act === 'steps');
const manualHints = computed<string[]>(() => {
  if (!props.single) return [];
  if (props.status === 'ios') return ['아래 공유(□↑) 누르기', '「홈 화면에 추가」 선택'];
  if (props.status === 'manual')
    return ['브라우저 오른쪽 위 메뉴(⋮) 누르기', '「앱 설치」 또는 「홈 화면에 추가」 선택'];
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
        <div v-if="showAct(c.act) || (done && c.here)" class="acts">
          <BPressButton v-if="showAct(c.act)" :variant="c.act === 'steps' ? 'secondary' : 'primary'" @click="emit('act', c.act!)">{{ t(ACT_LABEL[c.act!]) }}</BPressButton>
          <BPressButton v-if="done && c.here" variant="plain" :aria-expanded="true" @click="emit('fold', true)">{{ t('settings.install.fold') }}</BPressButton>
        </div>
      </div>
    </BTile>
  </template>
</template>
<style scoped>
/* 기기 그림은 글 왼쪽 한 칸(설정 목록의 아이콘 자리). 세로로 쌓으면 칸이 비어 보인다. */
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
/* 좁으면(영어 등 긴 문구) 버튼을 아래 줄로 보내 글이 세로로 쪼개지지 않게. */
.text{flex:1 1 12ch;min-width:0}
.down{transform:rotate(90deg);margin-left:4px}
</style>
