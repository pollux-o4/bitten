<script setup lang="ts">
import { BConfirm, BError, BIcon, BModalSheet, BPressButton, BWell, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { useAction } from '../lib/action';
import { useBitten } from '../lib/store';
import { inFolder } from '../lib/workflowLibrary';

/** WF-002 폴더 관리: 이름 바꾸기·삭제(확인 후). 하위 폴더까지 함께 바뀐다. 끝나면 결과 문구를 done으로 알린다. */
const props = defineProps<{ dir: string }>();
const emit = defineEmits<{ close: []; done: [notice: string] }>();
const bitten = useBitten();
const action = useAction<'save' | 'delete'>();
const name = ref(props.dir);
const confirming = ref(false);
/** 찾기로 걸러진 줄이 아니라 폴더 전체 개수: 지울 때 실제로 사라지는 수를 알린다. */
const count = computed(() => bitten.state.workflows.filter((w) => inFolder(w.path, props.dir)).length);
const changed = computed(() => !!name.value.trim() && name.value.trim() !== props.dir);

async function save() {
  if (!changed.value) return;
  const to = name.value.trim();
  if (await action.run('save', () => bitten.renameWorkflowFolder({ from: props.dir, to })))
    emit('done', t('workflow.folder.renamed', { name: to }));
}
async function remove() {
  const done = await action.run('delete', () => bitten.removeWorkflowFolder(props.dir));
  confirming.value = false;
  if (done) emit('done', t('workflow.folder.removed', { name: props.dir }));
}
</script>
<template>
  <BModalSheet :title="t('workflow.folder.title')" :close-label="t('workflow.sheet.close')" @close="emit('close')">
    <form class="b-form" @submit.prevent="save">
      <BWell v-model="name" :label="t('workflow.folder.name')" :rows="1" @keydown.enter.prevent="!$event.isComposing && save()" />
      <div class="b-row">
        <BPressButton variant="secondary" type="submit" :disabled="!changed" :loading="action.is('save')">{{ t('workflow.folder.rename') }}</BPressButton>
        <BPressButton variant="danger" type="button" @click="confirming = true"><BIcon name="trash" :size="18" />{{ t('workflow.file.remove') }}</BPressButton>
      </div>
      <BError :text="action.error.value" />
    </form>
    <Transition name="v-rise">
      <BConfirm v-if="confirming" :title="t('workflow.folder.confirm', { name: dir, count })" :body="t('workflow.file.confirmBody')"
        :action="t('workflow.file.confirmAction')" :cancel="t('common.action.cancel')" :busy="action.is('delete')" @confirm="remove" @cancel="confirming = false" />
    </Transition>
  </BModalSheet>
</template>
