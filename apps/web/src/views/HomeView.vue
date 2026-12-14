<script lang="ts">
/** 홈을 여는 이유. App이 하나만 정해 넘긴다. */
export type HomeIntent =
  | { kind: 'prompt'; prompt: string }
  | { kind: 'image'; asset: string }
  | { kind: 'custom'; custom: string };
</script>
<script setup lang="ts">
import { BAura, BBentoGrid, BIcon, BPressButton, BSplitStage, BStatTile, BTile, type Stat, t, useStageSequence } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { altText, bytes, ratioOf, statusText } from '../lib/format';
import { busyMetric, engineMetric, ramMetric } from '../lib/metrics';
import { useGen } from '../lib/gen-port';
import { homeLayout, lastFailure, sharePictures, stageShape, waitingCount } from '../lib/home-layout';
import CustomTile from './CustomTile.vue';
import HomeHero from './HomeHero.vue';
import RecentStrip from './RecentStrip.vue';

/** 홈 = 커스텀(기본 생성 워크플로, ADR-0005) + 지금 상황(정본: Storybook App/생성). 크기 = 중요도(DESIGN.md §2). 커스텀은 ADR-0003. */
const props = defineProps<{ intent?: HomeIntent | undefined }>();
const seedPrompt = computed(() => (props.intent?.kind === 'prompt' ? props.intent.prompt : undefined));
const sourceAsset = computed(() => (props.intent?.kind === 'image' ? props.intent.asset : undefined));
const focusCustom = computed(() => (props.intent?.kind === 'custom' ? props.intent.custom : undefined));
const emit = defineEmits<{ open: [id: string] }>();
/** 데이터는 역할 포트(방장 = 스토어·api, 참여자 = memberApi·봉인본). 화면은 하나. */
const gen = useGen();
const { active, engineLabel } = gen;
const engines = computed(() => gen.engines.value.filter((e) => e.state === 'up'));
/** 골조 정본(homeLayout): 계정·그림 유무와 무관, HOST-004 연결 안내만 방장 예외. */
const layout = computed(() =>
  homeLayout(gen.role, { loaded: gen.loaded.value, registered: gen.engines.value.length, up: engines.value.length }),
);
const now = computed(() => active.value[0]);
/**
 * 대기: 돌고 있는 내 작업이 없으면 수치 대신 그림 한 장 덮인 사각형 하나, 마지막 그림은 「최근」 맨 앞으로. 엔진 꺼짐은 위험이라 숨기지 않음.
 * 실행하면 그 사각형이 결과·상태 칸으로 갈라지고, 끝나면 다시 붙는다(BSplitStage).
 */
const idle = computed(() => layout.value.results && !now.value && !layout.value.engineOff);
/** 결과 자리·「최근」 그림 나눔과 최근 실패는 home-layout의 규칙 하나를 따른다. */
const shelf = computed(() => sharePictures(gen.pictures.value, !!now.value || idle.value));
const latest = computed(() => shelf.value.latest);
/** 친구 결과에 실제로 쓴 프롬프트(SHARE-008). 방장은 자기가 친 글이라 비움. */
const used = computed(() => (gen.role === 'member' && !now.value ? gen.pictures.value[0]?.prompt : undefined) || undefined);
/** 무대 모양 정본은 stageShape: 지금 만드는 그림 → 없으면 마지막 그림의 비율. */
const shape = computed(() => stageShape(now.value ? ratioOf(now.value.aspect) : latest.value?.ratio));
/** 보이는 무대: 모양이 바뀌면 붙었다가 새 모양으로 갈라짐(stageSteps). 같은 모양 = 같은 축·결과 비율. */
const { stage, settled } = useStageSequence(
  () => ({ split: !idle.value, shape: shape.value }),
  (a, b) => a.axis === b.axis && a.result.ratio === b.result.ratio,
);
const failed = computed(() => lastFailure(gen.jobs.value));
const recent = computed(() =>
  shelf.value.recent
    .map((a) => ({ id: a.id, src: a.thumb, alt: altText(a.prompt), ...(gen.role === 'owner' ? { shareId: a.id } : {}) })),
);
/** 홈 상태의 단일 목록: 대기열 · 켜진 엔진 VRAM · RAM. 엔진이 하나도 없으면 꺼짐을 같은 목록에 위험으로 둔다. */
const waiting = computed(() => waitingCount(engines.value, active.value));
const stats = computed<Stat[]>(() => {
  const ram = gen.ram.value;
  return [
    // 대기 중인 작업이 있을 때만 강조색: 지금 일하고 있다는 신호.
    { label: t('home.stat.queue'), value: waiting.value, tone: waiting.value > 0 ? 'active' : 'default' },
    // JOB-002 엔진 점유: 대기열 바로 아래에 '왜 바로 안 되는지'(누가·몇 단계). 내 작업이면 결과 칸이 말한다.
    ...engines.value.flatMap((e) => busyMetric(e, engines.value.length > 1) ?? []),
    ...engines.value.filter((e) => e.vram).map(engineMetric),
    ...(ram ? [ramMetric(ram)] : []),
    ...(layout.value.engineOff ? [{ label: t('home.stat.engine'), value: t('home.stat.off'), tone: 'danger' as const }] : []),
  ];
});
const lowSpace = ref(false);
const lowFreeLabel = ref('');
onMounted(async () => {
  if (!gen.space) return; // 저장 공간은 방장 PC 일(방장 포트만 준다)
  try {
    const s = await gen.space();
    lowSpace.value = s.low;
    lowFreeLabel.value = bytes(s.free);
  } catch {
    lowSpace.value = false;
  }
});
</script>
<template>
  <section class="view">
    <BAura :active="!!now" />
    <header class="head"><h1 class="b-tab-title">{{ t('home.title.default') }}</h1></header>
    <p v-if="lowSpace" data-testid="home-space-low" class="b-meta">{{ t('space.low.banner', { free: lowFreeLabel }) }}</p>
    <BBentoGrid>
      <BTile v-if="layout.connect" :span="4" class="connect">
        <p class="connect-title">{{ t('home.connect.title') }}</p>
        <p class="connect-note">{{ t('home.connect.note') }}</p>
        <BPressButton variant="primary" href="#settings/engine">{{ t('home.connect.cta') }}</BPressButton>
      </BTile>
      <!-- 만들기 칸: 역할과 무관하게 같은 커스텀 타일(데이터는 GenPort). -->
      <CustomTile v-if="!layout.connect" :source-asset="sourceAsset" :prompt="seedPrompt" :focus="focusCustom" />
      <!-- 작업 흐름 순서: 입력(만들기 칸) → 상태 → 결과. 무대는 대기엔 한 장, 실행하면 결과·상태로 갈라짐. -->
      <BSplitStage v-if="layout.results" :split="stage.split" :axis="stage.shape.axis" @settled="settled">
        <BStatTile :stats="stats" v-bind="stage.shape.status" />
        <HomeHero :cell="stage.shape.result" :now="now" :latest="latest" :gen="gen" @open="(id) => emit('open', id)" />
      </BSplitStage>
      <BStatTile v-else :stats="stats" :span="4" :rows="1" />
      <!-- 실패는 결과 바로 아래: 무슨 일이 났는지 결과 자리에서 이어 읽음. -->
      <BTile v-if="failed" :key="failed.id" :span="4" class="failed">
        <BIcon name="alert" />
        <p><b>{{ statusText[failed.status] }}</b> {{ gen.failText(failed) }}</p>
      </BTile>
      <RecentStrip v-if="layout.results" :items="recent" @select="(id) => emit('open', id)" />
      <!-- 친구: 가장 최근 그림(결과 자리든 「최근」 맨 앞이든)에 실제로 쓴 프롬프트. 두 줄까지. -->
      <p v-if="used" class="b-meta used" data-testid="home-used">{{ t('home.result.used', { prompt: used }) }}</p>
    </BBentoGrid>
  </section>
</template>
<style scoped>
.connect{display:grid;gap:8px;justify-items:start}
.connect-title{margin:0;font-size:var(--fs-body);font-weight:600}
.connect-note{margin:0 0 4px;color:var(--ink-muted);font-size:var(--fs-footnote)}
.failed{display:flex;gap:10px;align-items:center;color:var(--danger)}
.failed p{margin:0;color:var(--ink-muted);font-size:var(--fs-footnote)}
.failed b{color:var(--danger)}
.used{grid-column:1/-1;margin:-4px 0 0;padding:0 var(--pad-tile);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
</style>

