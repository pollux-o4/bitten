<script setup lang="ts">
import type { CustomDto } from '@bitten/contracts';
import { BDial, BPressButton } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { initialValues } from '../lib/options';
import { useBitten } from '../lib/store';
import FoldList from './FoldList.vue';
import OptionField from './OptionField.vue';

/** CUS-001 실행: 노출 옵션만 채운다. image가 오면 첫 이미지 옵션에 넣는다(뷰어 "편집"). */
const props = defineProps<{ custom: CustomDto; image?: string | undefined }>();
const emit = defineEmits<{ setup: [] }>();
const { details, detail, runCustom } = useBitten();
const values = ref<Record<string, unknown>>({});
const count = ref(1);
const busy = ref(false);

const wf = computed(() => details.get(props.custom.workflow));
const exposed = computed(() => props.custom.exposed.flatMap((k) => wf.value?.options.find((o) => o.key === k) ?? []));
watchEffect(() => void detail(props.custom.workflow));
watchEffect(() => {
  const next = initialValues(wf.value?.options ?? [], props.custom.exposed, props.custom.values);
  const slot = exposed.value.find((o) => o.kind === 'image');
  if (props.image && slot) next[slot.key] = { asset: props.image };
  values.value = next;
});

async function submit() {
  if (busy.value) return;
  busy.value = true;
  await runCustom(props.custom.id, { values: values.value, count: count.value });
  busy.value = false;
}
</script>
<template>
  <form class="b-form" @submit.prevent="submit">
    <FoldList v-slot="{ item }" :items="exposed" noun="옵션">
      <OptionField v-model="values[item.key]" :option="item" />
    </FoldList>
    <p v-if="!exposed.length" class="b-meta">노출한 옵션이 없어요. 지금 값 그대로 실행해요.</p>
    <div class="b-row">
      <BPressButton variant="secondary" type="button" @click="emit('setup')">옵션</BPressButton>
      <BDial v-model="count" label="장" :options="[1, 2, 3, 4]" />
      <BPressButton variant="primary" type="submit" class="b-go" :loading="busy">실행</BPressButton>
    </div>
  </form>
</template>
