<script setup lang="ts">
import { BChatPanel, BFloatDock, BGrub, chatMood, t } from '@bitten/ui';
import { computed, onMounted } from 'vue';
import { toView, useAssist } from '../lib/assist';

/** ASSIST-001: 캐릭터 Grub이 어느 화면에서나 오른쪽 아래에서 여는 채팅. 설정에서 켠 동안만 보인다. 코드 블록은 홈 프롬프트로 보낸다. */
const emit = defineEmits<{ use: [prompt: string] }>();
const { state, enabled, canAttach, load, ask, stop, reset, retry, attachFiles, detach } = useAssist();
const shots = computed(() => state.pending.map((p) => p.src));
const turns = computed(() => state.turns.map(toView));
const launcherMood = computed(() => {
  const last = turns.value.at(-1);
  return chatMood({
    streaming: state.streaming,
    asked: turns.value.findLast((t) => t.role === 'user'),
    answer: last?.role === 'assistant' ? last : undefined,
  });
});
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
    <BChatPanel :title="t('assist.panel.title')" :subtitle="model" :turns="turns" :streaming="state.streaming" :starters="starters"
      :attachments="shots" :attachable="canAttach" :notice="state.notice"
      @attach="attachFiles" @detach="detach" @send="ask" @stop="stop" @reset="reset" @retry="retry" @close="state.open = false" @use="use">
      <template #avatar="{ mood, size }"><BGrub :mood="mood" :size="size" /></template>
    </BChatPanel>
    <template #launcher><BGrub :mood="launcherMood" :size="40" /></template>
  </BFloatDock>
</template>
