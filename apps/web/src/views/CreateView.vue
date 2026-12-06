<script setup lang="ts">
import { ASPECTS, type Aspect } from '@bitten/contracts';
import { BBentoGrid, BDial, BHud, BMediaTile, BPressButton, BSegmented, BTile, BWell } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { api } from '../lib/api';
import { ratioOf, statusText } from '../lib/format';
import { useBitten } from '../lib/store';

const { state, create } = useBitten();
const emit = defineEmits<{ open: [id: string] }>();
const props = defineProps<{ seedPrompt?: string | undefined }>();

const prompt = ref(props.seedPrompt ?? '');
const aspect = ref<Aspect>('1:1');
const count = ref(1);
const model = ref('');
const busy = ref(false);
watchEffect(() => {
  if (!model.value && state.models[0]) model.value = state.models[0].id;
});
const models = computed(() => state.models.map((m) => ({ value: m.id, label: m.label })));
const aspects = ASPECTS.map((a) => ({ value: a, label: a }));
const ready = computed(() => prompt.value.trim().length > 0 && !!model.value && !busy.value);
const recent = computed(() => state.jobs.slice(0, 8));

async function submit() {
  if (!ready.value) return;
  busy.value = true;
  await create({ prompt: prompt.value.trim(), model: model.value, aspect: aspect.value, count: count.value });
  busy.value = false;
}
</script>
<template>
  <section class="view">
    <header class="head"><h1>만들기</h1></header>
    <BBentoGrid>
      <BTile :span="4" label="프롬프트">
        <form class="form" @submit.prevent="submit">
          <BWell v-model="prompt" label="프롬프트" :rows="3" placeholder="어떤 장면을 만들까요?" @keydown.meta.enter="submit" @keydown.ctrl.enter="submit" />
          <BSegmented v-if="models.length > 1" v-model="model" label="모델" :options="models" />
          <BSegmented v-model="aspect" label="비율" :options="aspects">
            <template #option="{ option }"><i class="shape" :style="{ aspectRatio: String(ratioOf(option.value)) }" aria-hidden="true" />{{ option.label }}</template>
          </BSegmented>
          <div class="row">
            <BDial v-model="count" label="장" :options="[1, 2, 3, 4]" />
            <span class="meta">{{ state.models.find((m) => m.id === model)?.label ?? '모델 없음' }} · 1MP</span>
            <BPressButton variant="primary" type="submit" :disabled="!ready">{{ busy ? '보내는 중…' : '생성' }}</BPressButton>
          </div>
          <p v-if="state.error" class="err" role="alert">{{ state.error }}</p>
        </form>
      </BTile>
      <template v-for="j in recent" :key="j.id">
        <BMediaTile :span="2" :ratio="ratioOf(j.aspect)" :alt="j.prompt" :loading="j.status === 'queued' || j.status === 'running'"
          v-bind="j.assetIds[0] ? { src: api.fileUrl(j.assetIds[0]) } : {}" @select="j.assetIds[0] && emit('open', j.assetIds[0])">
          <BHud v-if="j.status === 'queued' || j.status === 'running'" :title="statusText[j.status]" :detail="`${Math.round(j.progress * 100)}% · ${j.engine}`" :progress="j.progress" />
        </BMediaTile>
      </template>
    </BBentoGrid>
    <p v-for="j in recent.filter((x) => x.status === 'failed')" :key="j.id" class="err">실패: {{ j.error }}</p>
  </section>
</template>
<style scoped>
.form{display:grid;gap:12px}
.row{display:flex;align-items:center;gap:12px}
.meta{flex:1;color:var(--ink-muted);font-size:var(--fs-footnote)}
.shape{display:inline-block;height:12px;border:1.5px solid currentColor;border-radius:2px}
.err{color:var(--danger);font-size:var(--fs-footnote);margin:0}
</style>
