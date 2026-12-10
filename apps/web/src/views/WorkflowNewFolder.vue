<script setup lang="ts">
import { BError, BModalSheet, BPressButton, BSearch, BToggle, BWell, t } from '@bitten/ui';
import { computed, reactive, ref } from 'vue';
import { useAction } from '../lib/action';
import { useBitten } from '../lib/store';
import { engineTags, matcher, SEARCH_FROM } from '../lib/workflowLibrary';

/** WF-002 새 폴더: 이름을 적고 담을 워크플로를 고른다. ComfyUI는 파일이 없는 폴더를 만들 수 없어 하나 이상 골라야 한다. */
const emit = defineEmits<{ close: []; done: [notice: string] }>();
const bitten = useBitten();
const action = useAction<'save'>();
const name = ref('');
const query = ref('');
const picked = reactive(new Set<string>());
const shown = computed(() => bitten.state.workflows.filter(matcher(query.value)));
const tag = computed(() => engineTags(bitten.state.workflows));
const where = (w: { path: string; engine: string }) => [w.path, tag.value(w.engine)].filter(Boolean).join(' · ');
const ready = computed(() => !!name.value.trim() && picked.size > 0);

async function save() {
  if (!ready.value) return;
  const path = name.value.trim();
  if (await action.run('save', () => bitten.createWorkflowFolder({ path, workflows: [...picked] })))
    emit('done', t('workflow.folder.created', { name: path }));
}
</script>
<template>
  <BModalSheet :title="t('workflow.folder.new')" :close-label="t('workflow.sheet.close')" @close="emit('close')">
    <form class="b-form" @submit.prevent="save">
      <BWell v-model="name" :label="t('workflow.folder.name')" :rows="1" :placeholder="t('workflow.folder.placeholder')" @keydown.enter.prevent="!$event.isComposing && save()" />
      <p class="b-meta">{{ t('workflow.folder.pick') }}</p>
      <BSearch v-if="bitten.state.workflows.length > SEARCH_FROM" v-model="query" :label="t('workflow.folder.search')" :placeholder="t('workflow.folder.search')" />
      <ul class="picks">
        <li v-for="w in shown" :key="w.id">
          <span class="text"><b>{{ w.name }}</b><small>{{ where(w) }}</small></span>
          <BToggle :label="w.name" :model-value="picked.has(w.id)" @update:model-value="$event ? picked.add(w.id) : picked.delete(w.id)" />
        </li>
      </ul>
    </form>
    <template #foot>
      <BError :text="action.error.value" />
      <BPressButton variant="primary" class="primary" :disabled="!ready" :loading="action.is('save')" @click="save">{{ t('workflow.folder.create', { count: picked.size }) }}</BPressButton>
    </template>
  </BModalSheet>
</template>
<style scoped>
.picks{list-style:none;margin:0;padding:0;display:grid}
.picks li{display:flex;align-items:center;gap:12px;min-height:var(--touch)}
.text{flex:1;min-width:0;display:grid;gap:2px}
.text b,.text small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.text small{font-size:var(--fs-caption);color:var(--ink-muted)}
</style>
