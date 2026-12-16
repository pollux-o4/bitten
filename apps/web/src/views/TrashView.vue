<script setup lang="ts">
// GAL-002 휴지통(GAL-001 6 참여자도 같은 화면): 눌러 고르고 → 복구(되돌릴 수 있어 바로) 또는 영구 삭제(되돌릴 수 없어 확인 시트).
// 문구·확인 여부는 ASSET_ACTIONS 표, 목록과 동작은 역할 포트(TrashBin)가 정한다. 이 화면은 고르기와 확인 시트만 맡는다.
import { TRASH_RETENTION_DAYS } from '@bitten/contracts';
import { BBentoGrid, BConfirm, BEmpty, BGlassTag, BMediaTile, BPressButton, t, tKey } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { assetAction, PURGE_CONFIRM } from '../lib/asset-actions';
import { altText } from '../lib/format';
import { photoActions } from '../lib/gallery-acts';
import { trashDaysLeft, useGallery } from '../lib/gallery-port';
import { useTask } from '../lib/task';

const g = useGallery();
const bin = g.bin;
const acts = photoActions(g);
const now = Date.now();
const { busy, run } = useTask();
const picked = ref(new Set<string>());
/** 확인을 기다리는 영구 삭제 대상(고른 것 또는 전체). */
const asking = ref<string[]>();
const all = ref(false);
const childCount = ref(0);
/** 고른 것 중 아직 휴지통에 있는 것만(목록이 다시 읽히면 사라진 id는 빠진다). */
const chosen = computed(() => bin.items.value.filter((a) => picked.value.has(a.id)).map((a) => a.id));
const count = computed(() => chosen.value.length);
const purge = assetAction('purge');
const ask_ = PURGE_CONFIRM;
const restore = assetAction('restore');

onMounted(bin.load);
const toggle = (id: string) => {
  const next = new Set(picked.value);
  next.has(id) ? next.delete(id) : next.add(id);
  picked.value = next;
};
const back = () =>
  run(async () => {
    if (await acts.move('restore', chosen.value)) picked.value = new Set();
  });
async function ask(everything: boolean) {
  const ids = everything ? bin.items.value.map((a) => a.id) : chosen.value;
  // 편집본 수는 알림용 부가 정보: 못 읽어도 확인 시트는 연다.
  childCount.value = ids.length ? await bin.dependents(ids).catch(() => 0) : 0;
  all.value = everything;
  asking.value = ids;
}
const confirm = () =>
  run(async () => {
    const ids = asking.value ?? [];
    let ok = true;
    if (all.value) await bin.empty();
    else ok = await acts.move('purge', ids);
    if (ok) {
      asking.value = undefined;
      picked.value = new Set();
    }
  });
const title = computed(() => tKey(ask_.title, { count: asking.value?.length ?? 0 }));
const body = computed(() =>
  [tKey(ask_.body), childCount.value ? t('gallery.delete.children', { count: childCount.value }) : '']
    .filter(Boolean)
    .join(' '),
);
</script>
<template>
  <div class="trash">
    <p class="note">{{ t('gallery.trash.retention', { days: TRASH_RETENTION_DAYS }) }}</p>
    <BEmpty v-if="!bin.items.value.length" size="page" icon="trash">{{ t('gallery.trash.empty') }}</BEmpty>
    <template v-else>
      <BBentoGrid photos>
        <BMediaTile
          v-for="a in bin.items.value"
          :key="a.id"
          :span="1"
          :ratio="1"
          :src="g.thumb(a.id)"
          :alt="altText(a.prompt)"
          :selection="picked.has(a.id) ? 'on' : 'off'"
          @select="toggle(a.id)"
        >
          <BGlassTag class="left" :aria-label="t('gallery.trash.leftLabel', { days: trashDaysLeft(a.trashedAt, now) })">{{ t('gallery.trash.left', { days: trashDaysLeft(a.trashedAt, now) }) }}</BGlassTag>
        </BMediaTile>
      </BBentoGrid>
      <!-- 화면 아래 바: 탭 바 위(--dock)에 붙는다. 고른 게 있으면 그 장수에 대한 동작, 없으면 전체 비우기. -->
      <div class="bar glass" role="toolbar" :aria-label="t('gallery.trash.toolbar')">
        <template v-if="count">
          <span class="sel">{{ t('gallery.select.count', { count }) }}</span>
          <BPressButton :loading="busy" @click="back">{{ tKey(restore.label) }}</BPressButton>
          <BPressButton variant="danger" @click="ask(false)">{{ tKey(purge.label) }}</BPressButton>
        </template>
        <template v-else>
          <span class="sel muted">{{ t('gallery.trash.pickHint') }}</span>
          <BPressButton variant="danger" @click="ask(true)">{{ t('gallery.trash.emptyAll') }}</BPressButton>
        </template>
      </div>
    </template>
    <Transition name="v-sheet">
      <BConfirm v-if="asking" :title="title" :body="body" :action="tKey(ask_.action)" :cancel="t('common.action.cancel')" :busy="busy" @confirm="confirm" @cancel="asking = undefined" />
    </Transition>
  </div>
</template>
<style scoped>
.note{margin:0 4px 12px;font-size:var(--fs-footnote);color:var(--ink-muted)}
.bar{position:sticky;bottom:var(--dock);z-index:4;display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px;margin-top:16px;padding:10px;border-radius:var(--r-tile)}
.sel{margin-right:auto;font-variant-numeric:tabular-nums}
.left{font-variant-numeric:tabular-nums}
.muted{color:var(--ink-muted);font-size:var(--fs-footnote)}
</style>
