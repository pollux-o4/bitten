<script setup lang="ts">
import { ASPECTS, type Aspect } from '@bitten/contracts';
import { BDial, BIcon, BPressButton, BTile, BWell } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { useBitten } from '../lib/store';
import { useTask } from '../lib/task';

/** 홈의 생성 타일(정본: Storybook App/생성). 프롬프트 우물 + 다이얼(비율·장·모델) + 생성 버튼. */
const props = defineProps<{ seedPrompt?: string | undefined }>();
const { state, create } = useBitten();
const prompt = ref(props.seedPrompt ?? '');
const aspect = ref<Aspect>('1:1');
const count = ref(1);
const model = ref('');
const { busy, run } = useTask();
watchEffect(() => {
  if (!model.value && state.models[0]) model.value = short(state.models[0].label);
});
/** 다이얼 안에 들어갈 짧은 이름(첫 낱말). */
function short(label: string) {
  return label.split(/[\s-]/)[0] ?? label;
}
const models = computed(() => state.models.map((m) => short(m.label)));
const modelId = computed(() => state.models.find((m) => short(m.label) === model.value)?.id ?? '');
const ready = computed(() => prompt.value.trim().length > 0 && !!modelId.value);

async function submit() {
  if (!ready.value) return;
  await run(() =>
    create({ prompt: prompt.value.trim(), model: modelId.value, aspect: aspect.value, count: count.value }),
  );
}
</script>
<template>
  <BTile :span="4">
    <form class="gen" @submit.prevent="submit">
      <BWell v-model="prompt" label="프롬프트" :rows="2" placeholder="어떤 장면을 만들까요?" @keydown.meta.enter="submit" @keydown.ctrl.enter="submit" />
      <div class="b-row">
        <BDial v-model="aspect" label="비율" :options="ASPECTS" />
        <BDial v-model="count" label="장" :options="[1, 2, 3, 4]" />
        <BDial v-if="models.length > 1" v-model="model" label="모델" :options="models" />
        <BPressButton variant="primary" type="submit" class="b-go" :disabled="!ready" :loading="busy"><BIcon v-if="!busy" name="sparkles" :size="18" />생성</BPressButton>
      </div>
    </form>
  </BTile>
</template>
<style scoped>
.gen{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
</style>
