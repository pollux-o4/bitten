<script setup lang="ts">
import type { EngineConfigDto, StorageDto } from '@bitten/contracts';
import { BIcon, BMeter, BPressButton, BTile, t } from '@bitten/ui';
import { computed } from 'vue';
import { bytes } from '../lib/format';
import { shortPath } from '../lib/modelLibrary';
import { drillInto } from '../lib/nav';

/** HOST-003: 설정의 모델 요약. 개수·크기·위치만 보이고, 목록은 모델 라이브러리(#models)가 맡는다. */
const props = defineProps<{
  storage: StorageDto | null;
  failed: boolean;
  engines: readonly EngineConfigDto[];
}>();
defineEmits<{ retry: [] }>();

const engineLabels = computed(() => Object.fromEntries(props.engines.map((e) => [e.id, e.label])));
const count = computed(() => props.storage?.files ?? 0);
const sizeUnknown = computed(() => count.value > 0 && props.storage?.unknown === count.value);
const unreadable = computed(() => (props.storage?.unreadable ?? []).map((id) => engineLabels.value[id] ?? id));

/** 모델이 실제로 놓인 폴더, 전체 대비 비중. 경로는 끝 두 조각만 보이고 전체는 title로. */
const roots = computed(() => {
  const list = props.storage?.roots ?? [];
  const sum = list.reduce((acc, r) => acc + r.bytes, 0) || 1;
  return list.map((r) => ({ ...r, short: shortPath(r.path), share: r.bytes / sum }));
});
</script>
<template>
  <BTile :span="4" label="모델" class="lib">
    <div v-if="failed" class="sum-line">
      <p class="note danger" role="alert">{{ t('models.list.failed') }}</p>
      <BPressButton variant="secondary" type="button" @click="$emit('retry')">{{ t('settings.action.retry') }}</BPressButton>
    </div>
    <p v-else-if="!storage" class="note" role="status">모델 세는 중…</p>
    <template v-else>
      <div v-if="count" class="sum-line">
        <p class="model-sum">
          <b>{{ count }}개</b>
          <span v-if="!sizeUnknown">· {{ bytes(storage.bytes) }}</span>
        </p>
        <BPressButton variant="secondary" type="button" @click="drillInto('models')">
          모델 라이브러리<BIcon name="chevron" :size="16" />
        </BPressButton>
      </div>
      <p v-else-if="!unreadable.length" class="note">{{ t('models.folder.empty') }}</p>
      <p v-if="sizeUnknown" class="note">{{ t('models.size.unknown') }}</p>
      <p v-if="unreadable.length" class="note danger" role="alert">
        {{ t('models.list.partial', { where: unreadable.join(' · ') }) }}
      </p>
      <p v-if="storage.truncated" class="note">{{ t('models.count.truncated') }}</p>

      <section v-if="roots.length" class="block" aria-label="모델 위치">
        <h3 class="block-title">위치</h3>
        <ul class="roots">
          <li v-for="r in roots" :key="r.path" class="root">
            <div class="root-line">
              <span class="root-path" :data-tip="r.path">{{ r.short }}</span>
              <span class="size">{{ r.files }}개 · {{ bytes(r.bytes) }}</span>
            </div>
            <BMeter :progress="r.share" :label="`${r.path} 모델 비중`" />
          </li>
        </ul>
      </section>
    </template>
  </BTile>
</template>
<style scoped>
.note{margin:10px 0 0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.5}
.note.danger{color:var(--danger)}
.sum-line{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;margin-top:8px}
.model-sum{margin:0;font-size:var(--fs-body);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.model-sum b{font-size:var(--fs-title);color:var(--ink);margin-right:4px}
.block{margin-top:16px;padding-top:12px;border-top:1px solid color-mix(in srgb,var(--ink) 10%,transparent)}
.block-title{margin:0 0 8px;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.roots{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.root{display:grid;grid-template-columns:minmax(0,1fr);gap:6px}
.root-line{display:flex;flex-wrap:wrap;align-items:baseline;gap:12px}
.root-path{flex:1;min-width:0;font-size:var(--fs-body);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.size{font-variant-numeric:tabular-nums;color:var(--ink-muted);white-space:nowrap;font-size:var(--fs-footnote)}
</style>
