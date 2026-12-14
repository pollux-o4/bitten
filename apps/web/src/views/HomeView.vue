<script lang="ts">
/** 홈을 여는 이유. App이 하나만 정해 넘긴다. */
export type HomeIntent =
  | { kind: 'prompt'; prompt: string }
  | { kind: 'image'; asset: string }
  | { kind: 'custom'; custom: string };
</script>
<script setup lang="ts">
import { BAura, BBentoGrid, BIcon, BPressButton, BStatTile, BTile, type Stat, t } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { altText, bytes, ratioOf, shapeOf, statusText } from '../lib/format';
import { busyMetric, engineMetric, ramMetric } from '../lib/metrics';
import { useGen } from '../lib/gen-port';
import { homeLayout, lastFailure, sharePictures } from '../lib/home-layout';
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
const queue = computed(() => engines.value.reduce((n, e) => n + e.queue, 0));
const now = computed(() => active.value[0]);
/** 결과 칸 모양: 가로 그림(4:3 묶음)이면 폭 전체로 넓히고 상태 칸은 아래 한 줄. 세로·정사각은 상태 칸과 나란히. */
const wide = computed(() => {
  const r = now.value ? ratioOf(now.value.aspect) : latest.value?.ratio;
  return r !== undefined && shapeOf(r) > 1;
});
/** 결과 자리·「최근」 그림 나눔과 최근 실패는 home-layout의 규칙 하나를 따른다. */
const shelf = computed(() => sharePictures(gen.pictures.value, !!now.value));
const latest = computed(() => shelf.value.latest);
const failed = computed(() => lastFailure(gen.jobs.value));
const recent = computed(() =>
  shelf.value.recent
    .map((a) => ({ id: a.id, src: a.thumb, alt: altText(a.prompt), ...(gen.role === 'owner' ? { shareId: a.id } : {}) })),
);
/** 홈 상태의 단일 목록: 대기열 · 켜진 엔진 VRAM · RAM. 엔진이 하나도 없으면 꺼짐을 같은 목록에 위험으로 둔다. */
const waiting = computed(() => queue.value + active.value.length);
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
      <CustomTile v-else :source-asset="sourceAsset" :prompt="seedPrompt" :focus="focusCustom" />
      <HomeHero v-if="layout.results" :wide="wide" :now="now" :latest="latest" :gen="gen" @open="(id) => emit('open', id)" />
      <BStatTile :stats="stats" :span="layout.results && !wide ? 2 : 4" :rows="layout.results && !wide ? 2 : 1" />
      <BTile v-if="failed" :key="failed.id" :span="4" class="failed">
        <BIcon name="alert" />
        <p><b>{{ statusText[failed.status] }}</b> {{ gen.failText(failed) }}</p>
      </BTile>
      <RecentStrip v-if="layout.results" :items="recent" @select="(id) => emit('open', id)" />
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
</style>
