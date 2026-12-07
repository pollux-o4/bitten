<script setup lang="ts">
import { BBentoGrid, BMetricTile, BPressButton, BSegmented, BTile } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { bytes } from '../lib/format';
import { bySize, diskMetric, engineMetric } from '../lib/metrics';
import { useBitten } from '../lib/store';
import { applyTheme, loadTheme, saveTheme, type Theme } from '../lib/theme';

/** 설정(UI-002): 화면 테마 · 엔진 · 저장 공간 · 모델 크기. 값 계산은 lib/metrics(Adapter), 상태는 store(SSoT). */
const { state, loadStorage, reconnect } = useBitten();
const retrying = ref(false);
async function retry() {
  retrying.value = true;
  await reconnect();
  if (!state.offline) await loadStorage();
  retrying.value = false;
}
const theme = ref<Theme>(loadTheme());
watch(theme, (t) => {
  saveTheme(t);
  applyTheme(t);
});
const themes = [
  { value: 'system' as const, label: '시스템' },
  { value: 'light' as const, label: '라이트' },
  { value: 'dark' as const, label: '다크' },
];

const STORAGE_POLL_MS = 30_000; // 디스크는 천천히 바뀐다
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  void loadStorage();
  timer = setInterval(loadStorage, STORAGE_POLL_MS);
});
onUnmounted(() => clearInterval(timer));

const tiles = computed(() => [
  ...(state.health?.engines ?? []).map((e) => ({ key: `engine-${e.id}`, metric: engineMetric(e) })),
  ...(state.storage?.disks ?? []).map((d) => ({ key: `disk-${d.engine}`, metric: diskMetric(d) })),
]);
const models = computed(() => bySize(state.storage?.models ?? []));
</script>
<template>
  <section class="view">
    <header class="head"><h1>설정</h1></header>
    <BBentoGrid>
      <BTile :span="4" label="화면 테마">
        <BSegmented v-model="theme" label="화면 테마" :options="themes" class="seg" />
      </BTile>

      <BTile :span="4" label="bitten host">
        <div class="host-row">
          <span class="host-status" :class="{ danger: state.offline }">
            {{ state.offline ? '연결 끊김' : state.health ? `연결됨 · 엔진 ${state.health.engines.length}대` : '확인 중' }}
          </span>
          <BPressButton variant="secondary" :loading="retrying" @click="retry">다시 연결</BPressButton>
        </div>
        <p v-if="state.offline" class="note">
          host가 꺼져 있으면 브라우저에서 직접 켤 수 없어요. 로컬에서 데몬을 실행한 뒤 다시 연결해 주세요.
        </p>
      </BTile>

      <template v-if="!state.offline">
        <BMetricTile v-for="t in tiles" :key="t.key" v-bind="t.metric" />

        <BTile :span="4" label="모델">
          <p v-if="state.storageError" class="note danger" role="alert">용량 정보를 불러오지 못했어요.</p>
          <p v-else-if="state.storage && !state.storage.disks.length" class="note">
            모델 폴더가 설정되지 않아 크기를 알 수 없어요. host에 <code>BITTEN_MODEL_DIRS</code>를 지정해 주세요.
          </p>
          <ul v-if="models.length" class="models">
            <li v-for="m in models" :key="m.id">
              <span class="name">{{ m.label }}</span>
              <span v-if="m.missing" class="miss">파일 {{ m.missing }}개 없음</span>
              <span class="size">{{ m.bytes ? bytes(m.bytes) : '—' }}</span>
            </li>
          </ul>
        </BTile>
      </template>
    </BBentoGrid>
  </section>
</template>
<style scoped>
.seg{margin-top:8px}
.host-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:8px}
.host-status{font-size:var(--fs-body);font-weight:600}
.host-status.danger{color:var(--danger)}
.note{margin:10px 0 0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.5}
.note.danger{color:var(--danger)}
.note code{font-size:var(--fs-caption)}
.models{list-style:none;margin:6px 0 0;padding:0}
.models li{display:flex;align-items:center;gap:8px;min-height:var(--touch);font-size:var(--fs-body)}
.name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.miss{color:var(--danger);font-size:var(--fs-footnote);white-space:nowrap}
.size{font-variant-numeric:tabular-nums;color:var(--ink-muted);white-space:nowrap}
</style>
