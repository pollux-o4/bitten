<script setup lang="ts">
import { ASSIST_IMAGE } from '@bitten/contracts';
import { BChatPanel, BFloatDock, t } from '@bitten/ui';
import { computed, onMounted } from 'vue';
import { useAssist } from '../lib/assist';

/** ASSIST-001: 어느 화면에서나 오른쪽 아래에서 여는 채팅. 설정에서 켠 동안만 보인다. 코드 블록은 홈 프롬프트로 보낸다. */
const emit = defineEmits<{ use: [prompt: string] }>();
const { state, enabled, load, ask, stop, reset, retry, attachFiles, detach } = useAssist();
const shots = computed(() => state.pending.map((p) => p.src));
onMounted(load);

const starters = [t('assist.starter.prompt'), t('assist.starter.polish'), t('assist.starter.fix')];
const model = computed(() => state.settings?.model || t('settings.assist.anyModel'));
function use(prompt: string) {
  state.open = false;
  emit('use', prompt);
}
</script>
<template>
  <BFloatDock v-if="enabled" v-model:open="state.open" :label="t('assist.panel.title')" :open-label="t('assist.panel.open')" icon="sparkles" :busy="state.streaming">
    <BChatPanel :title="t('assist.panel.title')" :subtitle="model" :turns="state.turns" :streaming="state.streaming" :starters="starters"
      :attachments="shots" :attachable="shots.length < ASSIST_IMAGE.max" :notice="state.notice"
      @attach="attachFiles" @detach="detach" @send="ask" @stop="stop" @reset="reset" @retry="retry" @close="state.open = false" @use="use" />
  </BFloatDock>
</template>
