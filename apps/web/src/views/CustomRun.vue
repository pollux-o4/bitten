<script setup lang="ts">
import type { CustomDto } from '@bitten/contracts';
import { BDial, BPressButton, t } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { initialValues } from '../lib/options';
import { useBitten } from '../lib/store';
import { useTask } from '../lib/task';
import FoldList from './FoldList.vue';
import OptionField from './OptionField.vue';

/** CUS-001 실행: 노출 옵션만 채운다. image는 첫 이미지 옵션, prompt는 첫 프롬프트 옵션에 넣는다(뷰어 "편집"·"이 프롬프트로"). */
const props = defineProps<{ custom: CustomDto; image?: string | undefined; prompt?: string | undefined }>();
const emit = defineEmits<{ setup: [] }>();
const { details, detail, runCustom } = useBitten();
const values = ref<Record<string, unknown>>({});
const count = ref(1);
const { busy, run } = useTask();

const wf = computed(() => details.get(props.custom.workflow));
const exposed = computed(() => props.custom.exposed.flatMap((k) => wf.value?.options.find((o) => o.key === k) ?? []));
watchEffect(() => void detail(props.custom.workflow));
watchEffect(() => {
  const next = initialValues(wf.value?.options ?? [], props.custom.exposed, props.custom.values);
  const slot = exposed.value.find((o) => o.kind === 'image');
  if (props.image && slot) next[slot.key] = { asset: props.image };
  const text = exposed.value.find((o) => o.role === 'prompt');
  if (props.prompt && text) next[text.key] = props.prompt;
  values.value = next;
});

async function submit() {
  await run(() => runCustom(props.custom.id, { values: values.value, count: count.value }));
}
</script>
<template>
  <form class="b-form" @submit.prevent="submit">
    <FoldList v-slot="{ item }" :items="exposed" :noun="t('custom.option.noun')">
      <OptionField v-model="values[item.key]" :option="item" />
    </FoldList>
    <p v-if="!exposed.length" class="b-meta">{{ t('custom.run.none') }}</p>
    <div class="b-row">
      <BPressButton variant="secondary" type="button" @click="emit('setup')">{{ t('custom.run.options') }}</BPressButton>
      <BDial v-model="count" :label="t('custom.run.count')" :options="[1, 2, 3, 4]" />
      <BPressButton variant="primary" type="submit" class="b-go" :loading="busy">{{ t('custom.run.go') }}</BPressButton>
    </div>
  </form>
</template>
