<script setup lang="ts">
import type { CustomDto } from '@bitten/contracts';
import { BPressButton, BSegmented, t } from '@bitten/ui';
import { computed, ref, watch, watchEffect } from 'vue';
import { useGen } from '../lib/gen-port';
import { homeLabels, initialValues, keepTouched, runFields } from '../lib/options';
import { useTask } from '../lib/task';
import EnginePicker from './EnginePicker.vue';
import FoldList from './FoldList.vue';
import ImageCarousel from './ImageCarousel.vue';
import OptionField from './OptionField.vue';
import PickRow from './PickRow.vue';
import QueueStrip from './QueueStrip.vue';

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
/** 이미지 여러 개는 캐러셀, 꺼진 묶음 안 칸은 자리를 지킨 채 흐리게. */
const fields = computed(() => runFields(exposed.value, values.value));
watchEffect(() => void gen.load(props.custom.workflow));
/** 사람이 고친 칸. 목록·옵션이 새로 와서 다시 채워도 이 칸의 값은 지키고, 홈 진입 이유가 바뀌면 그 칸만 놓아준다. */
const touched = new Set<string>();
const edit = (key: string, v: unknown) => {
  touched.add(key);
  values.value = { ...values.value, [key]: v };
};
watch(
  () => [props.image, props.prompt],
  () => touched.clear(),
);
watch(
  [opts, keys, () => props.custom.values, () => props.image, () => props.prompt],
  () => {
    const next = initialValues(opts.value, keys.value, props.custom.values);
    const slot = exposed.value.find((o) => o.kind === 'image');
    if (props.image && slot) next[slot.key] = { asset: props.image };
    const text = exposed.value.find((o) => o.role === 'prompt');
    if (props.prompt && text) next[text.key] = props.prompt;
    values.value = keepTouched(next, values.value, touched);
  },
  { immediate: true },
);

async function submit() {
  const engine = gen.engine.value;
  await run(() =>
    gen.run(props.custom.id, { values: values.value, count: count.value, ...(engine ? { engine } : {}) }),
  );
}
</script>
<template>
  <form class="b-form" @submit.prevent="submit">
    <!-- 글·이미지 칸은 한 줄 전체, 짧은 칸과 엔진·장수는 폭이 되는 만큼 나란히. -->
    <div class="fields">
      <FoldList v-slot="{ item }" :items="fields.rest" :noun="t('custom.option.noun')">
        <OptionField :model-value="values[item.key]" :option="item" :class="{ off: fields.off.has(item.key) }" :inert="fields.off.has(item.key)" @update:model-value="(v: unknown) => edit(item.key, v)" :label="labels[item.key]" :shut="3" />
      </FoldList>
      <ImageCarousel v-if="fields.images.length" :cards="fields.images" :values="values" :labels="labels" :off="fields.off" @edit="edit" />
    </div>
    <p v-if="!exposed.length" class="b-meta">{{ t('custom.run.none') }}</p>
    <div class="picks">
      <EnginePicker v-model="gen.engine.value" :engines="gen.pickable.value" />
      <PickRow :label="t('custom.run.count')"><BSegmented v-model="count" :label="t('custom.run.count')" :options="counts" even /></PickRow>
    </div>
    <QueueStrip />
    <div class="actions">
      <BPressButton v-if="gen.role === 'owner'" variant="secondary" type="button" @click="emit('setup')">{{ t('custom.run.options') }}</BPressButton>
      <BPressButton variant="primary" type="submit" class="go" :loading="busy">{{ t('custom.run.go') }}</BPressButton>
    </div>
  </form>
</template>
<style scoped>
/* 주 동작은 남은 폭을 다 쓰는 캡슐: 칸의 끝에서 가장 먼저 보인다. */
.actions{display:flex;gap:10px;align-items:center;justify-content:space-between}
.fields{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px}
.fields:empty{display:none}
.fields>:deep(.field.wide),.fields>:deep(.chip){grid-column:1/-1}
.fields>:deep(.chip){justify-self:start}
.picks{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.actions{margin-top:4px}
.go{flex:1;margin-left:auto}
.fields>.off{opacity:.4;filter:grayscale(1);transition:opacity var(--dur-fast) ease}
</style>
