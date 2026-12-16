<script setup lang="ts">
// GAL-002 GAL-001 6
import { TRASH_RETENTION_DAYS } from '@bitten/contracts';
import {
  BBentoGrid,
  BConfirm,
  BEmpty,
  BGlassTag,
  BIcon,
  BMediaTile,
  BPressButton,
  BSelectionBar,
  t,
  tKey,
} from '@bitten/ui';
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
const asking = ref<string[]>();
const all = ref(false);
const childCount = ref(0);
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
    <!-- 사진 앱 '최근 삭제' 관례: 위에는 안내와 모두 비우기, 고르면 아래 막대가 탭 바 자리를 대신한다(알림과 겹치지 않는 한 자리). -->
    <div class="head">
      <p class="note">{{ t('gallery.trash.retention', { days: TRASH_RETENTION_DAYS }) }}<template v-if="bin.items.value.length"> · {{ t('gallery.trash.pickHint') }}</template></p>
      <BPressButton v-if="bin.items.value.length" variant="plain" class="empty-all" @click="ask(true)">{{ t('gallery.trash.emptyAll') }}</BPressButton>
    </div>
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
      <BSelectionBar v-if="count" :label="t('gallery.trash.toolbar')">
        <template #lead>
          <BPressButton variant="on-glass" shape="round" :label="t('common.action.cancel')" @click="picked = new Set()"><BIcon name="close" /></BPressButton>
          <span class="sel" aria-live="polite">{{ t('gallery.select.count', { count }) }}</span>
        </template>
        <BPressButton variant="on-glass" class="act" :loading="busy" @click="back">{{ tKey(restore.label) }}</BPressButton>
        <BPressButton variant="on-glass" class="act danger" @click="ask(false)">{{ tKey(purge.label) }}</BPressButton>
      </BSelectionBar>
    </template>
    <Transition name="v-sheet">
      <BConfirm v-if="asking" :title="title" :body="body" :action="tKey(ask_.action)" :cancel="t('common.action.cancel')" :busy="busy" @confirm="confirm" @cancel="asking = undefined" />
    </Transition>
  </div>
</template>
<style scoped>
.head{display:flex;align-items:center;gap:8px;margin:0 4px 12px;min-height:var(--touch)}
.note{flex:1;min-width:0;margin:0;font-size:var(--fs-footnote);color:var(--ink-muted)}
.empty-all{flex:none;color:var(--danger)}
.sel{min-width:0;padding:0 6px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* 좁은 폭(320): 큰 개수에도 개수와 버튼이 겹치지 않게 버튼 안쪽 여백만 줄인다. */
@media (max-width:360px){.act{padding-inline:12px}.sel{padding:0 2px}}
.danger{color:var(--danger)}
.left{font-variant-numeric:tabular-nums}
</style>
