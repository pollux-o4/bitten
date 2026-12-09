<script setup lang="ts">
import type { ImageInput } from '@bitten/contracts';
import { BImagePick, BPressButton, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from '../lib/api.ts';

type SourceKind = 'device' | 'gallery' | 'engine';

interface SourceTab {
  readonly id: SourceKind;
  readonly label: string;
}

const props = defineProps<{
  label: string;
  src?: string;
  busy?: boolean;
  engineId?: string;
  assets?: readonly { readonly id: string; readonly prompt: string }[];
}>();

const emit = defineEmits<{
  pickFile: [file: File];
  pickInput: [input: ImageInput];
  clear: [];
}>();

const tabs: readonly SourceTab[] = [
  { id: 'device', label: t('inputSource.device') },
  { id: 'gallery', label: t('inputSource.gallery') },
  { id: 'engine', label: t('inputSource.engine') },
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
      @pick="(f) => emit('pickFile', f)"
      @clear="emit('clear')"
    />

    <div v-else-if="active === 'gallery'" class="source-list">
      <p v-if="!galleryAssets.length" class="source-empty">{{ t('inputSource.empty') }}</p>
      <button
        v-for="item in galleryAssets"
        :key="item.id"
        type="button"
        class="source-item"
        @click="emit('pickInput', { asset: item.id })"
      >
        <img :src="api.fileUrl(item.id)" :alt="item.prompt" />
      </button>
    </div>

    <div v-else class="source-list">
      <p v-if="!engineInputs.length" class="source-empty">{{ t('inputSource.empty') }}</p>
      <button
        v-for="name in engineInputs"
        :key="name"
        type="button"
        class="source-item-text"
        @click="emit('pickInput', { engineInput: name })"
      >
        {{ name }}
      </button>
    </div>
  </div>
</template>
