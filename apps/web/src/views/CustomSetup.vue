<script setup lang="ts">
import type { CustomDto } from '@bitten/contracts';
import { BPressButton, BToggle, BWell, t } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { optionLabel } from '../lib/options';
import { useBitten } from '../lib/store';
import FoldList from './FoldList.vue';

/** CUS-001 설정: 이름과 노출 토글. 끈 옵션은 지금 값으로 고정된다. 편집본(draft)에만 쓰고 저장할 때 반영한다. */
const props = defineProps<{ custom: CustomDto }>();
const emit = defineEmits<{ done: [] }>();
const { details, detail, saveCustom, removeCustom } = useBitten();
const name = ref(props.custom.name);
const exposed = ref(new Set(props.custom.exposed));
watchEffect(() => void detail(props.custom.workflow));
const options = computed(() => details.get(props.custom.workflow)?.options ?? []);

function setExposed(key: string, on: boolean) {
  const next = new Set(exposed.value);
  if (on) next.add(key);
  else next.delete(key);
  exposed.value = next;
}
async function save() {
  if (!name.value.trim()) return;
  // 노출 순서는 그래프 옵션 순서를 따른다(화면 배치가 그래프 흐름과 같다).
  const keys = options.value.map((o) => o.key).filter((k) => exposed.value.has(k));
  if (await saveCustom({ ...props.custom, name: name.value.trim(), exposed: keys })) emit('done');
}
async function remove() {
  await removeCustom(props.custom.id);
  emit('done');
}
</script>
<template>
  <form class="b-form" @submit.prevent="save">
    <BWell v-model="name" :label="t('custom.setup.nameLabel')" :rows="1" />
    <p class="b-meta">{{ t('custom.setup.hint') }}</p>
    <FoldList v-slot="{ item }" :items="options" :noun="t('custom.option.noun')">
      <div class="toggle">
        <span>{{ optionLabel(item) }}</span>
        <BToggle :model-value="exposed.has(item.key)" :label="optionLabel(item)" @update:model-value="setExposed(item.key, $event)" />
      </div>
    </FoldList>
    <div class="b-row">
      <BPressButton variant="secondary" type="button" @click="remove">{{ t('custom.action.delete') }}</BPressButton>
      <BPressButton variant="primary" type="submit" class="b-go" :disabled="!name.trim()">{{ t('custom.action.save') }}</BPressButton>
    </div>
  </form>
</template>
<style scoped>
.toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:var(--fs-footnote)}
</style>
