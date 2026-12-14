<script setup lang="ts">
import { BClampText, BPressButton, BTile, t } from '@bitten/ui';
import { computed } from 'vue';
import { ago } from '../lib/format';
import { author, type Photo, photoPrompt } from '../lib/photo-source';

/** SHARE-006 공용 항목 한 장: 그림 · 올린 사람 · 언제 · (함께 보낸) 프롬프트 · 내리기. 넓으면 그림 옆에 글. */
const props = defineProps<{ photo: Photo; src: string; busy?: boolean; error?: string }>();
const emit = defineEmits<{ back: []; remove: [] }>();
const who = computed(() => author(props.photo));
const prompt = computed(() => photoPrompt(props.photo));
</script>
<template>
  <BTile :span="4" class="post" :aria-label="who.label">
    <div class="pic"><img :src="src" :alt="photo.alt" /></div>
    <div class="info">
      <header class="who">
        <span class="avatar" :class="{ host: who.kind === 'host' }" aria-hidden="true">{{ who.label.slice(0, 1) }}</span>
        <span class="name">{{ who.label }}</span>
        <span class="b-meta when">{{ ago(photo.createdAt) }}</span>
      </header>
      <BClampText v-if="prompt" class="prompt" :text="prompt" />
      <p v-else class="b-meta">{{ t('gallery.shared.noSettings') }}</p>
      <p v-if="error" class="b-err" role="alert">{{ error }}</p>
      <div class="acts">
        <BPressButton variant="secondary" @click="emit('back')">{{ t('common.action.back') }}</BPressButton>
        <BPressButton v-if="photo.removable" variant="secondary" class="danger" :loading="busy" @click="emit('remove')">{{ t('gallery.shared.remove') }}</BPressButton>
      </div>
    </div>
  </BTile>
</template>
<style scoped>
.post{display:grid;gap:16px}
.pic{border-radius:var(--r-photo);overflow:hidden;background:var(--ink);display:grid;place-items:center}
.pic img{display:block;width:100%;max-height:min(70vh,640px);object-fit:contain}
.info{display:flex;flex-direction:column;gap:12px;min-width:0;padding:4px}
.who{display:flex;align-items:center;gap:10px;min-width:0}
.avatar{flex:none;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-weight:700;background:var(--tint);color:var(--on-tint)}
.avatar.host{background:var(--tint-ink);color:var(--on-tint)}
.name{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.when{flex:none}
.prompt{margin:0}
.acts{margin-top:auto;display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}
.danger{color:var(--danger)}
@container (min-width:720px){.post{grid-template-columns:minmax(0,3fr) minmax(240px,2fr)}}
</style>
