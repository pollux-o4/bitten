<script setup lang="ts">
import { BChip, BIcon, BTile } from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import { useBitten } from '../lib/store';
import CustomAdd from './CustomAdd.vue';
import CustomRun from './CustomRun.vue';
import CustomSetup from './CustomSetup.vue';

/**
 * CUS-001: 홈의 커스텀. 모드(State)별 화면은 Run·Setup·Add가 맡고, 이 타일은 고르기와 전환만 한다.
 * 미리 들어 있는 커스텀은 없다(ADR-0003). sourceAsset이 오면 이미지 옵션을 노출한 첫 커스텀을 연다.
 */
const props = defineProps<{ sourceAsset?: string | undefined; focus?: string | undefined }>();
const { state, detail } = useBitten();
const mode = ref<'run' | 'setup' | 'add'>(props.focus ? 'setup' : 'run');
const picked = ref(props.focus ?? '');
const custom = computed(() => state.customs.find((c) => c.id === picked.value));

watch(
  () => state.customs,
  async (list) => {
    if (props.sourceAsset)
      for (const c of list) {
        const d = await detail(c.workflow);
        if (c.exposed.some((k) => d?.options.find((o) => o.key === k)?.kind === 'image')) {
          picked.value = c.id;
          return;
        }
      }
    if (!custom.value) picked.value = list[0]?.id ?? '';
  },
  { immediate: true },
);
const select = (id: string) => {
  picked.value = id;
  mode.value = 'run';
};
const created = (id: string) => {
  picked.value = id;
  mode.value = 'setup';
};
</script>
<template>
  <BTile :span="4">
    <div class="b-form">
      <div class="b-chips b-scroll-x" role="group" aria-label="커스텀">
        <BChip v-for="c in state.customs" :key="c.id" :pressed="mode === 'run' && picked === c.id" @toggle="select(c.id)">{{ c.name }}</BChip>
        <BChip :pressed="mode === 'add'" @toggle="mode = 'add'"><BIcon name="plus" :size="14" /> 추가하기</BChip>
      </div>
      <CustomAdd v-if="mode === 'add'" @created="created" @cancel="mode = 'run'" />
      <CustomSetup v-else-if="mode === 'setup' && custom" :key="custom.id" :custom="custom" @done="mode = 'run'" />
      <CustomRun v-else-if="custom" :key="custom.id + custom.exposed.join()" :custom="custom" :image="sourceAsset" @setup="mode = 'setup'" />
      <p v-else class="b-meta">아직 커스텀이 없어요. 워크플로에서 자주 쓰는 걸 추가해 주세요.</p>
      <p v-if="state.error" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ state.error }}</p>
    </div>
  </BTile>
</template>
