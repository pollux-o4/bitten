<script setup lang="ts">
import { BIcon, BModalSheet, BPressButton, BSearch, BToggle, BWell, t } from '@bitten/ui';
import { computed, reactive, ref } from 'vue';
import { useBusy } from '../lib/busy';
import { useBitten } from '../lib/store';

/** WF-002 새 폴더: 이름을 적고 담을 워크플로를 고른다. ComfyUI는 파일이 없는 폴더를 만들 수 없어 하나 이상 골라야 한다. */
const SEARCH_FROM = 8;
const emit = defineEmits<{ close: []; done: [notice: string] }>();
const bitten = useBitten();
const busy = useBusy<'save'>();
const name = ref('');
const query = ref('');
const picked = reactive(new Set<string>());
const failed = ref(false);
const shown = computed(() => {
  const q = query.value.trim().toLowerCase();
  return bitten.state.workflows.filter((w) => w.path.toLowerCase().includes(q));
});
const multiEngine = computed(() => new Set(bitten.state.workflows.map((w) => w.engine)).size > 1);
const where = (w: { path: string; engine: string }) =>
  multiEngine.value ? `${w.path} · ${w.engine.toUpperCase()}` : w.path;
const ready = computed(() => !!name.value.trim() && picked.size > 0);

async function save() {
  if (!ready.value || busy.is('save')) return;
  const folder = name.value.trim();
  failed.value = false;
  const ok = await busy.during('save', () => bitten.moveWorkflows([...picked], folder, (id) => picked.delete(id)));
  if (ok) emit('done', t('workflow.folder.created', { name: folder }));
  else failed.value = true;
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
      <p v-if="failed && bitten.state.error" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ bitten.state.error }}</p>
      <BPressButton variant="primary" class="primary" :disabled="!ready" :loading="busy.is('save')" @click="save">{{ t('workflow.folder.create', { count: picked.size }) }}</BPressButton>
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
