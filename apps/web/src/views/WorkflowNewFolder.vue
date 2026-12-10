<script setup lang="ts">
import { BError, BListRow, BModalSheet, BPressButton, BSearch, BWell, t } from '@bitten/ui';
import { computed, reactive, ref } from 'vue';
import { useAction } from '../lib/action';
import { useBitten } from '../lib/store';
import { notify } from '../lib/toast';
import { dirOf, engineTags, matcher, SEARCH_FROM } from '../lib/workflowLibrary';

/** WF-002 새 폴더: 이름을 적고 담을 워크플로를 고른다. ComfyUI는 파일이 없는 폴더를 만들 수 없어 하나 이상 골라야 한다. */
defineProps<{ anchor?: HTMLElement | undefined }>();
const emit = defineEmits<{ close: [] }>();
const bitten = useBitten();
const action = useAction<'save'>();
const name = ref('');
const query = ref('');
const picked = reactive(new Set<string>());
const shown = computed(() => bitten.state.workflows.filter(matcher(query.value)));
const tag = computed(() => engineTags(bitten.state.workflows, bitten.engineLabels.value));
const where = (w: { path: string; engine: string }) =>
  [dirOf(w.path) || t('workflow.file.top'), tag.value(w.engine)].filter(Boolean).join(' · ');
function toggle(id: string) {
  if (!picked.delete(id)) picked.add(id);
}
const ready = computed(() => !!name.value.trim() && picked.size > 0);

async function save() {
  if (!ready.value) return;
  const path = name.value.trim();
  if (!(await action.run('save', () => bitten.createWorkflowFolder({ path, workflows: [...picked] })))) return;
  notify({ message: t('workflow.folder.created', { name: path }) });
  emit('close');
}
</script>
<template>
  <BModalSheet :anchor="anchor" :title="t('workflow.folder.new')" :close-label="t('workflow.sheet.close')" @close="emit('close')">
    <form class="b-form" @submit.prevent="save">
      <BWell v-model="name" :label="t('workflow.folder.name')" :rows="1" :placeholder="t('workflow.folder.placeholder')" @enter="save" />
      <p class="b-meta">{{ t('workflow.folder.pick') }}</p>
      <BSearch v-if="bitten.state.workflows.length > SEARCH_FROM" v-model="query" :label="t('workflow.folder.search')" :placeholder="t('workflow.folder.search')" />
      <ul class="picks">
        <BListRow v-for="w in shown" :key="w.id" :title="w.name" :meta="where(w)" :checked="picked.has(w.id)" @select="toggle(w.id)" />
      </ul>
    </form>
    <template #foot>
      <BError :text="action.error.value" />
      <BPressButton variant="primary" class="primary" :disabled="!ready" :loading="action.is('save')" @click="save">{{ picked.size ? t('workflow.folder.create', { count: picked.size }) : t('workflow.folder.createEmpty') }}</BPressButton>
    </template>
  </BModalSheet>
</template>
<style scoped>
/* 시트 여백까지 눌리는 행. 아이콘이 없으니 구분선은 글자에 맞춘다. */
.picks{--glyph:0px;--glyph-gap:0px;--pad-tile:18px;list-style:none;margin:0 -18px;padding:0}
</style>
