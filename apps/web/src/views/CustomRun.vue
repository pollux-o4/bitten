<script setup lang="ts">
import type { CustomDto } from '@bitten/contracts';
import { BPressButton, BSegmented, t } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { useGen } from '../lib/gen-port';
import { homeLabels, initialValues } from '../lib/options';
import { useTask } from '../lib/task';
import EnginePicker from './EnginePicker.vue';
import FoldList from './FoldList.vue';
import OptionField from './OptionField.vue';

/** CUS-001 실행: 노출 옵션만 채운다. image는 첫 이미지 옵션, prompt는 첫 프롬프트 옵션에 넣는다(뷰어 "편집"·"이 프롬프트로"). */
const props = defineProps<{ custom: CustomDto; image?: string | undefined; prompt?: string | undefined }>();
const emit = defineEmits<{ setup: [] }>();
const gen = useGen();
const values = ref<Record<string, unknown>>({});
const count = ref(1);
const counts = [1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }));
const { busy, run } = useTask();

const opts = computed(() => gen.options(props.custom.workflow) ?? []);
const keys = computed(() => props.custom.exposed);
const exposed = computed(() => keys.value.flatMap((k) => opts.value.find((o) => o.key === k) ?? []));
const labels = computed(() => homeLabels(exposed.value));
watchEffect(() => void gen.load(props.custom.workflow));
watchEffect(() => {
  const next = initialValues(opts.value, keys.value, props.custom.values);
  const slot = exposed.value.find((o) => o.kind === 'image');
  if (props.image && slot) next[slot.key] = { asset: props.image };
  const text = exposed.value.find((o) => o.role === 'prompt');
  if (props.prompt && text) next[text.key] = props.prompt;
  values.value = next;
});

async function submit() {
  const engine = gen.engine.value;
  await run(() =>
    gen.run(props.custom.id, { values: values.value, count: count.value, ...(engine ? { engine } : {}) }),
  );
}
</script>
<template>
  <form class="b-form" @submit.prevent="submit">
    <FoldList v-slot="{ item }" :items="exposed" :noun="t('custom.option.noun')">
      <OptionField v-model="values[item.key]" :option="item" :label="labels[item.key]" :shut="3" />
    </FoldList>
    <p v-if="!exposed.length" class="b-meta">{{ t('custom.run.none') }}</p>
    <EnginePicker v-model="gen.engine.value" :engines="gen.pickable.value" />
    <!-- 장수는 엔진 줄과 같은 꼴(라벨 + 세그먼트): 고르는 값이 한눈에 보인다. -->
    <div class="pick">
      <span class="pick__label" aria-hidden="true">{{ t('custom.run.count') }}</span>
      <BSegmented v-model="count" :label="t('custom.run.count')" :options="counts" even />
    </div>
    <div class="actions">
      <BPressButton v-if="gen.role === 'owner'" variant="secondary" type="button" @click="emit('setup')">{{ t('custom.run.options') }}</BPressButton>
      <BPressButton variant="primary" type="submit" class="go" :loading="busy">{{ t('custom.run.go') }}</BPressButton>
    </div>
  </form>
</template>
<style scoped>
.pick{display:grid;grid-template-columns:auto minmax(0,420px);align-items:center;gap:12px}
.pick__label{min-width:4.5em;font-size:var(--fs-footnote);color:var(--ink-muted);margin:0 4px}
/* 주 동작은 남은 폭을 다 쓰는 캡슐: 칸의 끝에서 가장 먼저 보인다. */
.actions{display:flex;gap:10px;align-items:center;justify-content:space-between}
.go{flex:1;max-width:320px;margin-left:auto}
</style>
