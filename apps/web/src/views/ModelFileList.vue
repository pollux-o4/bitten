<script setup lang="ts">
import { MODEL_DIR_ROOT, MODEL_FILES_LIMIT } from '@bitten/contracts';
import { BIcon, BPressButton, BTile, t } from '@bitten/ui';
import { bytes } from '../lib/format';
import { type ModelRow, nameParts } from '../lib/modelLibrary';

/** HOST-003 모델 파일 줄 목록과 `더 보기`. 고른 폴더(dir)가 있으면 줄마다 그 폴더를 반복하지 않는다. */
const props = defineProps<{ rows: readonly ModelRow[]; total: number; loading: boolean; dir?: string | undefined }>();
defineEmits<{ more: [] }>();

const rowDir = (d: string) => (props.dir && props.dir !== MODEL_DIR_ROOT ? d.slice(props.dir.length + 1) : d);
const meta = (m: ModelRow) => [rowDir(m.dir), m.only].filter(Boolean).join(' · ');
</script>
<template>
  <BTile :span="4" class="list" :class="{ busy: loading }" :aria-busy="loading">
    <ul class="files">
      <li v-for="m in rows" :key="m.key" class="model">
        <span class="text">
          <span class="name" :data-tip="m.dir ? `${m.dir}/${m.base}` : m.base"><template v-for="(p, i) in nameParts(m.base)" :key="i">{{ p }}<wbr /></template></span>
          <span v-if="meta(m)" class="meta">{{ meta(m) }}</span>
          <span v-if="m.fit" class="fit" :data-fit="m.fit"><BIcon name="chip" :size="13" />{{ t(`official.fit.${m.fit}`) }}</span>
        </span>
        <span class="size">{{ m.bytes === undefined ? '—' : bytes(m.bytes) }}</span>
      </li>
    </ul>
    <div v-if="rows.length < total" class="more">
      <BPressButton variant="secondary" type="button" :loading="loading" @click="$emit('more')">
        {{ t('models.files.more', { count: Math.min(MODEL_FILES_LIMIT.default, total - rows.length) }) }}
      </BPressButton>
    </div>
  </BTile>
</template>
<style scoped>
.list{transition:opacity var(--dur-fast)}
.list.busy{opacity:.55}
.files{list-style:none;margin:0;padding:0}
.model{display:flex;align-items:center;gap:12px;min-height:var(--touch);padding:10px 0}
.model+.model{border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
/* 모델 이름은 끝(양자화·버전)이 구분점이라 자르지 않고 두 줄까지 감는다. 터치 기기에는 title 툴팁이 없다. */
.name{font-size:var(--fs-body);line-height:1.3;overflow-wrap:break-word;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden}
.meta{font-size:var(--fs-footnote);color:var(--ink-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fit{display:inline-flex;align-items:center;gap:4px;font-size:var(--fs-footnote)}
/* 톤은 WF-002 판정 카드와 같다(빠듯·부족 모두 warning). */
.fit{color:var(--warning)}
.size{font-variant-numeric:tabular-nums;color:var(--ink-muted);white-space:nowrap;font-size:var(--fs-footnote)}
.more{margin-top:8px}
</style>
