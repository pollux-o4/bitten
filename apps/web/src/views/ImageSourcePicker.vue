<script setup lang="ts">
import type { ImageInput } from '@bitten/contracts';
import { BBentoGrid, BIcon, BImagePick, BListRow, BMediaTile, BModalSheet, BPressButton, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from '../lib/api.ts';
import { altText } from '../lib/format';

/**
 * EDIT-002 입력 이미지 칸: 칸 하나가 입력 자리이고, 누르면 출처 시트(넓은 화면은 칸 옆 팝오버)에서 셋 중 하나를 고른다.
 * 이 기기에서(파일 창을 바로 연다) · bitten 갤러리 · ComfyUI 입력 폴더. 뒤의 둘은 같은 시트 안 다음 단계다. 끌어 놓기는 시트 없이 바로 올린다.
 */
type Step = 'root' | 'gallery' | 'engine';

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

const pick = ref<InstanceType<typeof BImagePick>>();
/** 시트를 띄운 칸(팝오버 자리). 없으면 닫힘. */
const anchor = ref<HTMLElement>();
const step = ref<Step>('root');
const engineInputs = ref<readonly string[]>();
const galleryAssets = computed(() => props.assets ?? []);
const TITLES: Record<Step, () => string> = {
  root: () => props.label,
  gallery: () => t('inputSource.gallery.title'),
  engine: () => t('inputSource.engine.title'),
};

function open(el: HTMLElement) {
  step.value = 'root';
  anchor.value = el;
}
const close = () => (anchor.value = undefined);
/** 파일 창은 사용자 탭 안에서 열어야 하므로 시트를 닫기 전에 연다. */
function fromDevice() {
  pick.value?.browse();
  close();
}
async function toEngine() {
  step.value = 'engine';
  if (props.engineId) engineInputs.value = (await api.engineInputs(props.engineId)).inputs;
}
function choose(input: ImageInput) {
  emit('pickInput', input);
  close();
}
</script>

<template>
  <div class="source-picker">
    <BImagePick ref="pick" choose :label="label" :src="src" :busy="busy" :hint="hint" ratio="square"
      @choose="open" @pick="(f: File) => emit('pickFile', f)" @clear="emit('clear')" />
    <!-- 인스펙터(멈춤 시트)는 제 안에 가두므로(contain) 겹침 시트는 body로 옮긴다. -->
    <Teleport to="body">
    <Transition name="v-sheet">
      <BModalSheet v-if="anchor" fit :anchor="anchor" :title="TITLES[step]()" :close-label="t('workflow.sheet.close')" @close="close">
        <template v-if="step !== 'root'" #lead>
          <BPressButton variant="plain" shape="round" :label="t('inputSource.nav.back', { name: label })" @click="step = 'root'"><BIcon name="chevron" class="flip" :size="18" /></BPressButton>
        </template>
        <Transition :name="step === 'root' ? 'v-push-back' : 'v-push-fwd'" mode="out-in">
          <ul v-if="step === 'root'" key="root" class="rows">
            <BListRow icon="upload" :title="t('inputSource.device.title')" :meta="t('inputSource.device.meta')" @select="fromDevice" />
            <BListRow icon="photos" :title="t('inputSource.gallery.title')" :meta="t('inputSource.gallery.meta')" @select="step = 'gallery'" />
            <BListRow icon="folder" :title="t('inputSource.engine.title')" :meta="t('inputSource.engine.meta')" @select="toEngine" />
          </ul>
          <div v-else :key="step">
            <template v-if="step === 'gallery'">
              <p v-if="!galleryAssets.length" class="empty">{{ t('inputSource.list.empty') }}</p>
              <BBentoGrid v-else photos class="grid">
                <BMediaTile v-for="item in galleryAssets" :key="item.id" :span="1" :ratio="1" :src="api.fileUrl(item.id, 'thumb')" :alt="altText(item.prompt)"
                  @select="choose({ asset: item.id })" />
              </BBentoGrid>
            </template>
            <template v-else>
              <p v-if="!engineInputs" class="empty">{{ t('inputSource.list.loading') }}</p>
              <p v-else-if="!engineInputs.length" class="empty">{{ t('inputSource.list.empty') }}</p>
              <ul v-else class="rows">
                <BListRow v-for="name in engineInputs" :key="name" icon="landscape" :title="name" @select="choose({ engineInput: name })" />
              </ul>
            </template>
          </div>
        </Transition>
      </BModalSheet>
    </Transition>
    </Teleport>
  </div>
</template>
<style scoped>
.source-picker{min-width:0}
.rows{margin:0;padding:0;list-style:none}
.flip{transform:rotate(180deg)}
.empty{margin:0;padding:24px 14px;text-align:center;font-size:var(--fs-footnote);color:var(--ink-muted)}
.grid.b-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
</style>
