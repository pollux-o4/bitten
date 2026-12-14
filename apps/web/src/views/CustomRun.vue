<script setup lang="ts">
import type { CustomDto } from '@bitten/contracts';
import { BIcon, BPressButton, BSegmented, t } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { busyText } from '../lib/format';
import { useGen } from '../lib/gen-port';
import { homeLabels, initialValues } from '../lib/options';
import { useTask } from '../lib/task';
import EnginePicker from './EnginePicker.vue';
import FoldList from './FoldList.vue';
import OptionField from './OptionField.vue';
import PickRow from './PickRow.vue';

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
/** 고른 엔진의 점유 한 줄(남의 작업만, 단계까지). 실행 단추 아래라 생기고 사라져도 단추는 밀리지 않는다. */
const occupied = computed(() => {
  const e = gen.engines.value.find((x) => x.id === gen.engine.value);
  return e ? busyText(e) : undefined;
});
</script>
<template>
  <form class="b-form" @submit.prevent="submit">
    <FoldList v-slot="{ item }" :items="exposed" :noun="t('custom.option.noun')">
      <OptionField v-model="values[item.key]" :option="item" :label="labels[item.key]" :shut="3" />
    </FoldList>
    <p v-if="!exposed.length" class="b-meta">{{ t('custom.run.none') }}</p>
    <EnginePicker v-model="gen.engine.value" :engines="gen.pickable.value" />
    <PickRow :label="t('custom.run.count')"><BSegmented v-model="count" :label="t('custom.run.count')" :options="counts" even /></PickRow>
    <div class="actions">
      <BPressButton v-if="gen.role === 'owner'" variant="secondary" type="button" @click="emit('setup')">{{ t('custom.run.options') }}</BPressButton>
      <BPressButton variant="primary" type="submit" class="go" :loading="busy">{{ t('custom.run.go') }}</BPressButton>
    </div>
    <!-- JOB-002 엔진 점유: 고른 엔진을 남이 쓰는 중이면 실행 전에도 보인다(바로 시작 안 되는 이유). -->
    <p class="occupied b-meta" data-testid="engine-busy" aria-live="polite"><template v-if="occupied"><BIcon name="person" :size="14" /> {{ occupied }}</template></p>
  </form>
</template>
<style scoped>
/* 주 동작은 남은 폭을 다 쓰는 캡슐: 칸의 끝에서 가장 먼저 보인다. */
.actions{display:flex;gap:10px;align-items:center;justify-content:space-between}
.go{flex:1;max-width:320px;margin-left:auto}
/* 긴 이름은 말줄임 대신 줄바꿈: '누가'가 이 줄의 핵심이다. 비면 자리도 없다(aria-live 영역은 남김). */
.occupied{display:flex;gap:6px;align-items:flex-start;margin:0;overflow-wrap:anywhere;min-width:0}
.occupied:empty{display:none}
</style>
