<script setup lang="ts">
import type { StorageDto } from '@bitten/contracts';
import { BBentoGrid, BMetricTile, BSegmented, BTile } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { api } from '../lib/api';
import { bytes, gpuName } from '../lib/format';
import { useBitten } from '../lib/store';
import { applyTheme, loadTheme, saveTheme, type Theme } from '../lib/theme';

/** 설정(UI-002): 화면 테마 · 엔진 VRAM · 저장 공간 · 모델 크기. 크기 = 중요도(DESIGN.md §2). */
const { state } = useBitten();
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

const storage = ref<StorageDto>();
const storageError = ref(false);
async function loadStorage() {
  try {
    storage.value = await api.storage();
    storageError.value = false;
  } catch {
    storageError.value = true;
  }
}
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  void loadStorage();
  timer = setInterval(loadStorage, 30_000); // 디스크는 천천히 바뀐다
});
onUnmounted(() => clearInterval(timer));

const engines = computed(() => state.health?.engines ?? []);
const stateText = { up: '켜짐', starting: '켜는 중', down: '꺼짐' } as const;
const models = computed(() => [...(storage.value?.models ?? [])].sort((a, b) => b.bytes - a.bytes));
</script>
<template>
  <section class="view">
    <header class="head"><h1>설정</h1></header>
    <BBentoGrid>
      <BTile :span="4" label="화면 테마">
        <BSegmented v-model="theme" label="화면 테마" :options="themes" class="seg" />
      </BTile>

      <template v-for="e in engines" :key="e.id">
        <BMetricTile v-if="e.vram && e.state === 'up'" :label="`VRAM · ${gpuName(e.device) || e.label}`"
          :value="e.vram.used.toFixed(1)" :unit="`/${e.vram.total}GB`" :progress="e.vram.used / (e.vram.total || 1)" />
        <BMetricTile v-else :label="`엔진 · ${e.label}`" :value="stateText[e.state]" :tone="e.state === 'down' ? 'danger' : 'default'" />
      </template>

      <BMetricTile v-for="d in storage?.disks ?? []" :key="d.engine" :label="`저장 공간 · ${d.label}`"
        :value="(d.free / 1e9).toFixed(0)" unit="GB 남음"
        :progress="(d.total - d.free) / (d.total || 1)" :tone="d.free / (d.total || 1) < 0.1 ? 'danger' : 'default'" />

      <BTile :span="4" label="모델">
        <p v-if="storageError" class="note danger" role="alert">용량 정보를 불러오지 못했어요.</p>
        <p v-else-if="storage && !storage.disks.length" class="note">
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
    </BBentoGrid>
  </section>
</template>
<style scoped>
.seg{margin-top:8px}
.note{margin:6px 0 0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.5}
.note.danger{color:var(--danger)}
.note code{font-size:var(--fs-caption)}
.models{list-style:none;margin:6px 0 0;padding:0}
.models li{display:flex;align-items:center;gap:8px;min-height:var(--touch);border-top:1px solid var(--tile-edge);font-size:var(--fs-body)}
.models li:first-child{border-top:0}
.name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.miss{color:var(--danger);font-size:var(--fs-footnote);white-space:nowrap}
.size{font-variant-numeric:tabular-nums;color:var(--ink-muted);white-space:nowrap}
</style>
