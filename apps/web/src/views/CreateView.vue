<script setup lang="ts">
import { ASPECTS, type Aspect, type JobDto } from '@bitten/contracts';
import { BBentoGrid, BHud, BIcon, BMediaTile, BPressButton, BSegmented, BTile, BWell } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { api } from '../lib/api';
import { progressText, ratioOf, statusText } from '../lib/format';
import { useBitten } from '../lib/store';
import EditForm from './EditForm.vue';

const { state, create } = useBitten();
const emit = defineEmits<{ open: [id: string] }>();
const props = defineProps<{ seedPrompt?: string | undefined; editSource?: string | undefined }>();
/** 생성 / 편집(EDIT-001). 편집 작업이 하나도 없으면 전환을 숨긴다. */
const mode = ref<'gen' | 'edit'>(props.editSource ? 'edit' : 'gen');
const modes = [
  { value: 'gen', label: '새로 만들기' },
  { value: 'edit', label: '편집' },
] as const;

const prompt = ref(props.seedPrompt ?? '');
const aspect = ref<Aspect>('1:1');
const count = ref(1);
const model = ref('');
const busy = ref(false);
const well = ref<HTMLElement>();
watchEffect(() => {
  if (!model.value && state.models[0]) model.value = state.models[0].id;
});
const models = computed(() => state.models.map((m) => ({ value: m.id, label: m.label })));
const aspects = ASPECTS.map((a) => ({ value: a, label: a }));
const counts = [1, 2, 3, 4].map((n) => ({ value: n, label: `${n}장` }));
const ready = computed(() => prompt.value.trim().length > 0 && !!model.value);
const recent = computed(() => state.jobs.slice(0, 8));
const live = (j: JobDto) => j.status === 'queued' || j.status === 'running';
const engineLabel = (id: string) => state.health?.engines.find((e) => e.id === id)?.label ?? id;
const chosen = computed(() => state.models.find((m) => m.id === model.value));
/** 결과가 있으면 결과, 생성 중이면 잠재 미리보기(JOB-002). */
const media = (j: JobDto) => ({
  ...(j.assetIds[0] ? { src: api.fileUrl(j.assetIds[0]) } : {}),
  ...(j.preview ? { preview: api.previewUrl(j.id, j.step), progress: j.progress } : {}),
});

async function submit() {
  if (!ready.value || busy.value) return;
  busy.value = true;
  await create({ prompt: prompt.value.trim(), model: model.value, aspect: aspect.value, count: count.value });
  busy.value = false;
}
/** 실패한 작업을 같은 설정으로 다시 채운다(IX-18). */
function retry(j: JobDto) {
  prompt.value = j.prompt;
  aspect.value = j.aspect;
  well.value?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
</script>
<template>
  <section class="view">
    <header class="head"><h1>만들기</h1></header>
    <BBentoGrid>
      <BTile :span="4">
        <BSegmented v-if="state.tasks.length" v-model="mode" label="방식" :options="[...modes]" class="mode" />
        <EditForm v-if="mode === 'edit'" :source-asset="editSource" />
        <form v-else ref="well" class="form" @submit.prevent="submit">
          <BWell v-model="prompt" label="프롬프트" :rows="3" placeholder="어떤 장면을 만들까요?" @keydown.meta.enter="submit" @keydown.ctrl.enter="submit" />
          <BSegmented v-if="models.length > 1" v-model="model" label="모델" :options="models" />
          <BSegmented v-model="aspect" label="비율" :options="aspects">
            <template #option="{ option }"><i class="shape" :style="{ aspectRatio: String(ratioOf(option.value)) }" aria-hidden="true" />{{ option.label }}</template>
          </BSegmented>
          <div class="row">
            <BSegmented v-model="count" label="장수" :options="counts" class="count" />
            <BPressButton variant="primary" type="submit" class="go" :disabled="!ready" :loading="busy">
              <BIcon v-if="!busy" name="sparkles" :size="18" />생성
            </BPressButton>
          </div>
          <p class="meta">{{ chosen ? `${chosen.label} · ${chosen.steps}단계` : '모델 없음' }} · 1MP · ⌘/Ctrl + Enter</p>
          <p v-if="state.error" class="err" role="alert"><BIcon name="alert" :size="16" />{{ state.error }}</p>
        </form>
      </BTile>
    </BBentoGrid>
    <h2 v-if="recent.length" class="section">최근 생성</h2>
    <BBentoGrid animate>
      <template v-for="j in recent" :key="j.id">
        <BTile v-if="j.status === 'failed' || j.status === 'canceled'" :span="2" class="failed">
          <BIcon name="alert" />
          <p><b>{{ statusText[j.status] }}</b> {{ j.error ?? '' }}</p>
          <BPressButton @click="retry(j)"><BIcon name="redo" :size="18" />다시 채우기</BPressButton>
        </BTile>
        <BMediaTile v-else :span="2" :ratio="ratioOf(j.aspect)" :alt="j.prompt" :loading="live(j)"
          v-bind="media(j)" @select="j.assetIds[0] && emit('open', j.assetIds[0])">
          <Transition name="v-rise">
            <BHud v-if="live(j)" :title="statusText[j.status]" :detail="progressText(j, engineLabel(j.engine))" :progress="j.progress" />
          </Transition>
        </BMediaTile>
      </template>
    </BBentoGrid>
  </section>
</template>
<style scoped>
.form{display:grid;gap:12px;scroll-margin:24px}
.mode{margin-bottom:12px}
.row{display:flex;align-items:center;gap:10px}
.count{flex:1}
.go{min-width:112px}
.meta{margin:-2px 4px 0;color:var(--ink-muted);font-size:var(--fs-caption)}
.shape{display:inline-block;height:12px;border:1.5px solid currentColor;border-radius:2px}
.err{display:flex;gap:6px;align-items:center;color:var(--danger);font-size:var(--fs-footnote);margin:0}
.section{font-size:var(--fs-title);margin:24px 4px 10px}
.failed{display:grid;align-content:center;justify-items:start;gap:8px;color:var(--danger);min-height:140px}
.failed p{margin:0;color:var(--ink-muted);font-size:var(--fs-footnote)}
.failed b{color:var(--danger)}
</style>
