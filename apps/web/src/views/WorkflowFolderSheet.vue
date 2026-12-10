<script setup lang="ts">
import { BConfirm, BIcon, BModalSheet, BPressButton, BWell, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { useBusy } from '../lib/busy';
import { useBitten } from '../lib/store';
import { inFolder } from '../lib/workflowLibrary';

/** WF-002 폴더 관리: 이름 바꾸기·삭제(확인 후). 하위 폴더까지 함께 바뀐다. 끝나면 결과 문구를 done으로 알린다. */
const props = defineProps<{ dir: string }>();
const emit = defineEmits<{ close: []; done: [notice: string] }>();
const bitten = useBitten();
const busy = useBusy<'save' | 'delete'>();
const name = ref(props.dir);
const confirming = ref(false);
const failed = ref(false);
/** 찾기로 걸러진 줄이 아니라 폴더 전체 개수: 지울 때 실제로 사라지는 수를 알린다. */
const count = computed(() => bitten.state.workflows.filter((w) => inFolder(w.path, props.dir)).length);
const changed = computed(() => !!name.value.trim() && name.value.trim() !== props.dir);

async function save() {
  if (!changed.value || busy.is('save')) return;
  const to = name.value.trim();
  failed.value = false;
  if (await busy.during('save', () => bitten.renameWorkflowFolder({ from: props.dir, to })))
    emit('done', t('workflow.folder.renamed', { name: to }));
  else failed.value = true;
}
async function remove() {
  failed.value = false;
  if (await busy.during('delete', () => bitten.removeWorkflowFolder(props.dir)))
    emit('done', t('workflow.folder.removed', { name: props.dir }));
  else {
    confirming.value = false;
    failed.value = true;
  }
}
</script>
<template>
  <BModalSheet :title="t('workflow.folder.title')" :close-label="t('workflow.sheet.close')" @close="emit('close')">
    <form class="b-form" @submit.prevent="save">
      <BWell v-model="name" :label="t('workflow.folder.name')" :rows="1" @keydown.enter.prevent="!$event.isComposing && save()" />
      <div class="b-row">
        <BPressButton variant="secondary" type="submit" :disabled="!changed" :loading="busy.is('save')">{{ t('workflow.folder.rename') }}</BPressButton>
        <BPressButton variant="danger" type="button" @click="confirming = true"><BIcon name="trash" :size="18" />{{ t('workflow.file.remove') }}</BPressButton>
      </div>
      <p v-if="failed && bitten.state.error" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ bitten.state.error }}</p>
    </form>
    <Transition name="v-rise">
      <BConfirm v-if="confirming" :title="t('workflow.folder.confirm', { name: dir, count })" :body="t('workflow.file.confirmBody')"
        :action="t('workflow.file.confirmAction')" :cancel="t('common.action.cancel')" :busy="busy.is('delete')" @confirm="remove" @cancel="confirming = false" />
    </Transition>
  </BModalSheet>
</template>
