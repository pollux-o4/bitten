<script setup lang="ts">
import { diskUsage, type EngineConfigDto, type SpaceDto, type StorageDto } from '@bitten/contracts';
import { BIcon, BPressButton, BStackedMeter, BTile, t } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { api } from '../lib/api.ts';
import { bytes } from '../lib/format';
import { shortPath } from '../lib/modelLibrary';
import { drillInto } from '../lib/nav';
import { diskName, diskParts } from '../lib/storage-view';
import { useTask } from '../lib/task';

/** HOST-003: 저장 공간 — 디스크마다 누적 막대(모델·보관함·기타·남은 공간)와 그 디스크의 모델 위치. 계산은 diskUsage 한 곳. */
const props = defineProps<{ storage: StorageDto | null; failed: boolean; engines: readonly EngineConfigDto[] }>();
const emit = defineEmits<{ retry: [] }>();

const space = ref<SpaceDto | null>(null);
const { busy, run } = useTask();
const loadSpace = async () => {
  space.value = await api.space().catch(() => null);
};
onMounted(loadSpace);

const disks = computed(() => {
  const s = space.value;
  const library = s && {
    disk: s.disk,
    total: s.total,
    free: s.free,
    used: s.parts.library + s.parts.trash + s.parts.vault,
  };
  return diskUsage(props.storage ?? { disks: [], roots: [] }, library ?? undefined).map((u) => ({
    ...u,
    title: diskName(u),
    parts: diskParts(u),
    low: s?.low === true && s.disk.id === u.id,
  }));
});
const labelOf = computed(() => Object.fromEntries(props.engines.map((e) => [e.id, e.label])));
const unreadable = computed(() => (props.storage?.unreadable ?? []).map((id) => labelOf.value[id] ?? id));
const count = computed(() => props.storage?.files ?? 0);
const sizeUnknown = computed(() => count.value > 0 && props.storage?.unknown === count.value);

async function emptyTrash() {
  await run(async () => {
    await api.emptyTrash();
    await loadSpace();
  });
}
</script>
<template>
  <BTile :span="4" :label="t('space.section.title')" data-testid="space-bar">
    <div v-if="failed" class="line">
      <p class="note danger" role="alert">{{ t('models.list.failed') }}</p>
      <BPressButton variant="secondary" type="button" @click="emit('retry')">{{ t('settings.action.retry') }}</BPressButton>
    </div>
    <p v-else-if="!storage" class="note" role="status">{{ t('space.state.loading') }}</p>

    <section v-for="d in disks" :key="d.id" class="disk" :aria-label="d.title">
      <div class="line">
        <h3 class="name">{{ d.title }}</h3>
        <p class="free"><b>{{ bytes(d.free) }}</b> {{ t('space.disk.free', { total: bytes(d.total) }) }}</p>
      </div>
      <BStackedMeter :parts="d.parts" :total="d.total" :label="d.title" :warning="d.low" />
      <ul v-if="d.roots.length" class="roots">
        <li v-for="r in d.roots" :key="r.path" :data-tip="r.path">
          <span class="path">{{ shortPath(r.path) }}</span><span class="meta">{{ t('space.root.meta', { count: r.files, size: bytes(r.bytes) }) }}</span>
        </li>
      </ul>
    </section>

    <p v-if="unreadable.length" class="note danger" role="alert">{{ t('models.list.partial', { where: unreadable.join(' · ') }) }}</p>
    <p v-if="sizeUnknown" class="note">{{ t('models.size.unknown') }}</p>
    <p v-if="storage?.truncated" class="note">{{ t('models.count.truncated') }}</p>

    <div v-if="storage" class="line foot">
      <span class="meta">{{ count ? t('space.models.total', { count, size: bytes(storage.bytes) }) : t('models.folder.empty') }}</span>
      <span class="actions">
        <BPressButton v-if="space && space.parts.trash > 0" variant="secondary" data-testid="space-empty-trash" :loading="busy" @click="emptyTrash">
          {{ t('space.action.emptyTrash') }}
        </BPressButton>
        <BPressButton v-if="count" variant="secondary" type="button" @click="drillInto('models')">
          {{ t('space.action.library') }}<BIcon name="chevron" :size="16" />
        </BPressButton>
      </span>
    </div>
  </BTile>
</template>
<style scoped>
.disk{margin-top:12px}.disk+.disk{margin-top:20px}
.line{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:6px 12px;margin-bottom:8px}
.name{margin:0;font-size:var(--fs-body);font-weight:650}
.free{margin:0;font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.free b{font-size:var(--fs-title);color:var(--ink);margin-right:2px}
.roots{list-style:none;margin:10px 0 0;padding:8px 0 0;border-top:1px solid color-mix(in srgb,var(--ink) 10%,transparent);display:grid;gap:6px}
.roots li{display:flex;gap:12px;align-items:baseline;font-size:var(--fs-footnote)}
.path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.meta{color:var(--ink-muted);font-size:var(--fs-footnote);font-variant-numeric:tabular-nums;white-space:nowrap}
.foot{margin:16px 0 0;padding-top:12px;border-top:1px solid color-mix(in srgb,var(--ink) 10%,transparent);align-items:center}
.actions{display:flex;gap:8px;flex-wrap:wrap}
.note{margin:10px 0 0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.5}
.note.danger{color:var(--danger)}
</style>
