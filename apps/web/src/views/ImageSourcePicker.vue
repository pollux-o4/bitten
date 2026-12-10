<script setup lang="ts">
import type { ImageInput } from '@bitten/contracts';
import { BBentoGrid, BImagePick, BListRow, BMediaTile, BSegmented, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from '../lib/api.ts';

type SourceKind = 'device' | 'gallery' | 'engine';

interface SourceTab {
  readonly value: SourceKind;
  readonly label: string;
}

const props = defineProps<{
  label: string;
  src?: string | undefined;
  /** 미리보기 없는 값(엔진 input 파일 이름 등)을 보여 줄 글. */
  hint?: string | undefined;
  busy?: boolean;
  engineId?: string | undefined;
  assets?: readonly { readonly id: string; readonly prompt: string }[];
}>();

const emit = defineEmits<{
  pickFile: [file: File];
  pickInput: [input: ImageInput];
  clear: [];
}>();

const tabs: readonly SourceTab[] = [
  { value: 'device', label: t('inputSource.tab.device') },
  { value: 'gallery', label: t('inputSource.tab.gallery') },
  { value: 'engine', label: t('inputSource.tab.engine') },
];

const active = ref<SourceKind>('device');
const engineInputs = ref<readonly string[]>([]);

const galleryAssets = computed(() => props.assets ?? []);

async function selectTab(id: SourceKind) {
  active.value = id;
  if (id === 'engine' && props.engineId) {
    const res = await api.engineInputs(props.engineId);
    engineInputs.value = res.inputs;
  }
}
</script>

<template>
  <div class="source-picker">
    <BSegmented :model-value="active" :label="label" :options="tabs" @update:model-value="selectTab" />

    <!-- 출처를 바꾸면 아래 칸이 통째로 바뀐다: 접힘 전환으로 잇는다(가끔 쓰는 조작, 위치 이동 없이 짧게). -->
    <Transition name="v-fold" mode="out-in">
    <BImagePick
      v-if="active === 'device'"
      :label="label"
      :src="src"
      :busy="busy"
      :hint="hint"
      @pick="(f) => emit('pickFile', f)"
      @clear="emit('clear')"
    />

    <div v-else-if="active === 'gallery'" class="source-list">
      <p v-if="!galleryAssets.length" class="source-empty">{{ t('inputSource.list.empty') }}</p>
      <BBentoGrid v-else photos class="source-grid">
        <BMediaTile v-for="item in galleryAssets" :key="item.id" :span="1" :ratio="1" :src="api.fileUrl(item.id, 'thumb')" :alt="item.prompt"
          @select="emit('pickInput', { asset: item.id }); active = 'device'" />
      </BBentoGrid>
    </div>

    <div v-else class="source-list">
      <p v-if="!engineInputs.length" class="source-empty">{{ t('inputSource.list.empty') }}</p>
      <ul v-else class="source-rows">
        <BListRow v-for="name in engineInputs" :key="name" :title="name" @select="emit('pickInput', { engineInput: name }); active = 'device'" />
      </ul>
    </div>
    </Transition>
  </div>
</template>
<style scoped>
.source-picker{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.source-picker>:deep(.pick){width:100%}
/* 빈 칸은 정사각으로 낮게(세로 3:4는 빈 칸만 키운다). */
.source-picker>:deep(.pick .area){aspect-ratio:1;max-height:200px}
.source-picker>:deep(.seg .seg__opt){flex:1 1 0;min-width:0;padding:0 2px;white-space:nowrap}
.source-list{max-height:280px;overflow:hidden auto;overscroll-behavior:contain;border-radius:var(--r-control);background:color-mix(in srgb,var(--ink) 4.5%,transparent)}
.source-empty{margin:0;padding:20px 14px;text-align:center;font-size:var(--fs-footnote);color:var(--ink-muted)}
.source-grid.b-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
.source-rows{--pad-tile:14px;--glyph:0px;--glyph-gap:0px;margin:0;padding:0;list-style:none}
</style>
