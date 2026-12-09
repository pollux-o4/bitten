<script setup lang="ts">
// goal-gallery/m2: 휴지통. 눌러 고르고 → 복구 또는 영구 삭제. 영구 삭제는 확인을 한 번 더 받는다.
import { TRASH_RETENTION_DAYS } from '@bitten/contracts';
import { BBentoGrid, BIcon, BMediaTile, BPressButton, BTile, t } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { api } from '../lib/api';
import { useBitten } from '../lib/store';

const { state, loadTrash, restore, purge, emptyTrash } = useBitten();
const picked = ref(new Set<string>());
/** 확인을 기다리는 영구 삭제: 고른 것 또는 전체. */
const asking = ref<'picked' | 'all'>();
const childCount = ref(0);
const count = computed(() => picked.value.size);

onMounted(loadTrash);
const toggle = (id: string) => {
  const next = new Set(picked.value);
  next.has(id) ? next.delete(id) : next.add(id);
  picked.value = next;
};
const clear = () => (picked.value = new Set());
/** 진행 중에는 버튼을 막아 연타로 같은 요청이 두 번 가지 않게 한다. */
const busy = ref(false);
async function once(fn: () => Promise<unknown>) {
  if (busy.value) return;
  busy.value = true;
  try {
    await fn();
    asking.value = undefined;
    clear();
  } finally {
    busy.value = false;
  }
}
const back = () => once(() => restore([...picked.value]));
const confirm = () => once(() => (asking.value === 'all' ? emptyTrash() : purge([...picked.value])));
async function ask(mode: 'picked' | 'all') {
  const ids = mode === 'all' ? state.trash.map((a) => a.id) : [...picked.value];
  childCount.value = ids.length ? (await api.childrenCount(ids)).count : 0;
  asking.value = mode;
}
</script>
<template>
  <div class="trash">
    <p class="note">{{ t('gallery.trash.retention', { days: TRASH_RETENTION_DAYS }) }}</p>
    <BBentoGrid v-if="!state.trash.length">
      <BTile :span="4" class="empty">
        <BIcon name="photos" :size="32" />
        <p>{{ t('gallery.trash.empty') }}</p>
      </BTile>
    </BBentoGrid>
    <template v-else>
      <BBentoGrid photos>
        <BMediaTile
          v-for="a in state.trash"
          :key="a.id"
          :span="1"
          :ratio="1"
          :src="api.fileUrl(a.id)"
          :alt="a.prompt"
          :class="{ picked: picked.has(a.id) }"
          :aria-pressed="picked.has(a.id)"
          @select="toggle(a.id)"
        />
      </BBentoGrid>
      <div class="bar" role="toolbar" :aria-label="t('gallery.trash.toolbar')">
        <template v-if="asking">
          <div class="ask" role="alertdialog" :aria-label="t('gallery.delete.title')">
            <b>{{ t('gallery.delete.title') }}</b>
            <span>{{ t('gallery.delete.confirm') }}</span>
            <span v-if="childCount">{{ t('gallery.delete.children', { count: childCount }) }}</span>
          </div>
          <BPressButton @click="asking = undefined">{{ t('common.action.cancel') }}</BPressButton>
          <BPressButton variant="danger" :loading="busy" @click="confirm">{{ t('gallery.delete.action') }}</BPressButton>
        </template>
        <template v-else-if="count">
          <span class="sel">{{ t('gallery.select.count', { count }) }}</span>
          <BPressButton :loading="busy" @click="back">{{ t('gallery.trash.restore') }}</BPressButton>
          <BPressButton variant="danger" @click="ask('picked')">{{ t('gallery.delete.action') }}</BPressButton>
        </template>
        <BPressButton v-else variant="danger" @click="ask('all')">{{ t('gallery.trash.emptyAll') }}</BPressButton>
      </div>
    </template>
  </div>
</template>
<style scoped>
.note{margin:0 4px 12px;font-size:var(--fs-footnote);color:var(--ink-muted)}
.empty{display:grid;justify-items:center;text-align:center;gap:10px;padding:32px 20px;color:var(--ink-muted)}
.empty p{margin:0}
.picked{outline:3px solid var(--accent);outline-offset:-3px}
.bar{position:sticky;bottom:12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px;margin-top:16px;padding:10px;border-radius:var(--r-card,16px);background:var(--surface)}
.sel{margin-right:auto;font-variant-numeric:tabular-nums}
.ask{display:grid;gap:2px;margin-right:auto}
.ask span{font-size:var(--fs-footnote);color:var(--ink-muted)}
</style>
