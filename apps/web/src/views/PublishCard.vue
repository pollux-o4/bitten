<script setup lang="ts">
import { BMediaTile, BPressButton, BTile, BToggle, t } from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import type { PublishChoice } from '../lib/photo-source';

/**
 * SHARE-006 2·3·5a 「피드에 올리기」 한 장 카드(방장·참여자 공통). 동의는 누르기 바로 위, 설정값·민감 표시는 기본 꺼짐.
 * 보내기는 부르는 쪽이 한다(그림을 푸는 방법이 방장·참여자마다 다르다).
 */
const props = defineProps<{ src: string; alt: string; canSettings: boolean; busy?: boolean; error?: string }>();
const emit = defineEmits<{ cancel: []; publish: [choice: PublishChoice] }>();
const agreed = ref(false);
const withSettings = ref(false);
const sensitive = ref(false);
watch(
  () => props.src,
  () => {
    agreed.value = false;
    withSettings.value = false;
    sensitive.value = false;
  },
);
const options = computed(() => [
  ...(props.canSettings ? [{ key: 'settings', model: withSettings, label: t('gallery.shared.withSettings') }] : []),
  { key: 'sensitive', model: sensitive, label: t('gallery.shared.sensitive') },
  { key: 'agree', model: agreed, label: t('gallery.shared.agree') },
]);
</script>
<template>
  <BTile :span="4" class="publish">
    <div class="pick">
      <BMediaTile bleed :span="1" :ratio="1" :src="src" :alt="alt" class="thumb" />
      <div class="opts">
        <p class="title">{{ t('gallery.shared.publish') }}</p>
        <label v-for="o in options" :key="o.key" class="opt"><BToggle v-model="o.model.value" :label="o.label" /><span aria-hidden="true">{{ o.label }}</span></label>
      </div>
    </div>
    <p v-if="error" class="b-err" role="alert">{{ error }}</p>
    <div class="acts">
      <BPressButton variant="secondary" @click="emit('cancel')">{{ t('common.action.cancel') }}</BPressButton>
      <BPressButton variant="primary" :disabled="!agreed" :loading="busy" @click="emit('publish', { withSettings, sensitive })">{{ t('gallery.shared.publish') }}</BPressButton>
    </div>
  </BTile>
</template>
<style scoped>
.publish{display:grid;gap:12px}
.pick{display:grid;grid-template-columns:minmax(88px,140px) 1fr;gap:16px;align-items:center}
.thumb{border-radius:var(--r-photo);overflow:hidden}
.opts{display:grid;gap:10px;min-width:0}
.title{margin:0;font-weight:600}
.opt{display:flex;align-items:center;gap:12px;cursor:pointer}
.acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}
</style>
