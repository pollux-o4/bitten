<script setup lang="ts">
import { BChip, BError, BIcon, BPressButton, BTile, t } from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import { useGen } from '../lib/gen-port';
import CustomRun from './CustomRun.vue';

/**
 * CUS-001: 홈의 커스텀. 모드(State)별 화면은 Run·Setup·Add가 맡고, 이 타일은 고르기와 전환만 한다.
 * 미리 들어 있는 커스텀은 없다(ADR-0003). sourceAsset이 오면 이미지 옵션을 노출한 첫 커스텀을 연다.
 */
const props = defineProps<{
  sourceAsset?: string | undefined;
  prompt?: string | undefined;
  focus?: string | undefined;
}>();
const gen = useGen();
/** 고치기·더하기 부품은 역할 포트가 준다(방장만, SHARE-003). 없으면 만들기만. */
const editors = gen.editors;
const owner = !!editors;
const mode = ref<'run' | 'setup' | 'add'>(props.focus ? 'setup' : 'run');
const picked = ref(props.focus ?? '');
const custom = computed(() => gen.customs.value.find((c) => c.id === picked.value));

watch(
  () => gen.customs.value,
  async (list) => {
    if (props.sourceAsset)
      for (const c of list) {
        await gen.load(c.workflow);
        const d = gen.options(c.workflow);
        if (c.exposed.some((k) => d?.find((o) => o.key === k)?.kind === 'image')) {
          picked.value = c.id;
          return;
        }
      }
    if (props.prompt)
      for (const c of list) {
        await gen.load(c.workflow);
        const d = gen.options(c.workflow);
        if (c.exposed.some((k) => d?.find((o) => o.key === k)?.role === 'prompt')) {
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
      <div class="b-chips chips" role="group" :aria-label="t('custom.tile.group')">
        <BChip v-for="c in gen.customs.value" :key="c.id" :pressed="mode !== 'add' && picked === c.id" @toggle="select(c.id)"><span class="name" :title="c.name">{{ c.name }}</span></BChip>
        <BChip v-if="owner" :pressed="mode === 'add'" @toggle="mode = 'add'"><BIcon name="plus" :size="14" /> {{ t('custom.tile.add') }}</BChip>
      </div>
      <component :is="editors.add" v-if="editors && mode === 'add'" @created="created" @cancel="mode = 'run'" />
      <CustomRun v-else-if="custom" :key="custom.id" :custom="custom" :image="sourceAsset" :prompt="prompt" @setup="mode = 'setup'" />
      <div v-else class="empty">
        <p class="b-meta">{{ t('custom.tile.empty') }}</p>
        <BPressButton v-if="owner" variant="primary" href="#workflow">{{ t('custom.tile.pick') }}</BPressButton>
      </div>
      <BError :text="gen.error.value" />
      <Transition name="v-sheet">
        <component :is="editors.setup" v-if="editors && mode === 'setup' && custom" :key="custom.id" :custom="custom" @done="mode = 'run'" />
      </Transition>
    </div>
  </BTile>
</template>
<style scoped>
.empty{display:grid;gap:10px;justify-items:start}
/* 커스텀 칩은 넘기지 않고 줄을 바꾼다: 추가하기가 늘 보인다. */
.chips{flex-wrap:wrap;row-gap:8px}
.chips>*{max-width:100%}
.name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
</style>
