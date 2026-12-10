<script setup lang="ts">
import type { ImageInput } from '@bitten/contracts';
import { BImagePick, BListRow, BPressButton, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from '../lib/api.ts';

type SourceKind = 'device' | 'gallery' | 'engine';

interface SourceTab {
  readonly id: SourceKind;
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
  { id: 'device', label: t('inputSource.tab.device') },
  { id: 'gallery', label: t('inputSource.tab.gallery') },
  { id: 'engine', label: t('inputSource.tab.engine') },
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
    <div class="source-tabs" role="tablist">
      <BPressButton
        v-for="tab in tabs"
        :key="tab.id"
        :variant="active === tab.id ? 'primary' : 'secondary'"
        role="tab"
        :aria-selected="active === tab.id"
        @click="selectTab(tab.id)"
      >
        {{ tab.label }}
      </BPressButton>
    </div>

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
      <BPressButton
        v-for="item in galleryAssets"
        :key="item.id"
        variant="secondary"
        class="source-item"
        @click="emit('pickInput', { asset: item.id }); active = 'device'"
      >
        <img :src="api.fileUrl(item.id, 'thumb')" :alt="item.prompt" />
      </BPressButton>
    </div>

    <div v-else class="source-list">
      <p v-if="!engineInputs.length" class="source-empty">{{ t('inputSource.list.empty') }}</p>
      <BListRow
        v-for="name in engineInputs"
        :key="name"
        :title="name"
        class="source-item-text"
        @click="emit('pickInput', { engineInput: name }); active = 'device'"
      />
    </div>
  </div>
</template>
