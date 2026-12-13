<script setup lang="ts">
import type { AssistLinkDto } from '@bitten/contracts';
import {
  BActionRow,
  BConfirm,
  BDisclosure,
  BError,
  BIcon,
  BLinkState,
  BListGroup,
  BListRow,
  BPressButton,
  BTile,
  BToggle,
  type LinkPhase,
  t,
} from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { useAssist } from '../../lib/assist';
import { assistLinkRows, showToggle } from '../../lib/assist-form';
import AssistLinkForm from './AssistLinkForm.vue';

/** ASSIST-001·003: AI 도우미 카드 — 머리(상태·스위치) · 연결 목록(고르기·고치기·지우기) · 추가/고치기 폼(AssistLinkForm). */
const { state, load, patch, links, activeLink } = useAssist();
onMounted(load);

const s = computed(() => state.settings);
const list = computed(() => s.value && assistLinkRows(s.value));

/** 폼 대상: 'new' = 추가, id = 고치기, undefined = 닫힘(연결이 없으면 추가가 열려 있다). */
/** 펼친 폼 대상. undefined = 기본(연결이 없으면 새 연결 폼을 편다), null = 사용자가 접음. */
const target = ref<string | null>();
const formFor = computed(() =>
  target.value === null ? undefined : (target.value ?? (list.value?.addOpen ? 'new' : undefined)),
);
const editing = computed(() => s.value?.links.find((l) => l.id === formFor.value));
const formBusy = ref(false);
const busy = ref(false);
const error = ref('');
const removing = ref<AssistLinkDto>();

async function run(job: () => Promise<unknown>) {
  busy.value = true;
  error.value = '';
  try {
    await job();
  } catch (err) {
    error.value = (err as Error).message;
  } finally {
    busy.value = false;
  }
}
const choose = (id: string) => id !== s.value?.activeId && run(() => patch({ activeId: id }));
async function confirmRemove() {
  const id = removing.value?.id;
  if (!id) return;
  await run(() => links.remove(id));
  removing.value = undefined;
  if (target.value === id) target.value = undefined;
}

const on = computed({
  get: () => Boolean(s.value?.enabled),
  set: (next: boolean) => void run(() => patch({ enabled: next })),
});
const canToggle = computed(() => Boolean(s.value?.activeId) && !busy.value);
const phase = computed<LinkPhase>(() => {
  if ((busy.value || formBusy.value) && !on.value) return 'checking';
  if (error.value) return 'error';
  if (on.value) return 'live';
  return activeLink.value ? 'ok' : 'idle';
});
const note = computed(() => {
  const model = activeLink.value?.model || t('settings.assist.anyModel');
  if (phase.value === 'checking') return t('settings.assist.linkChecking');
  if (phase.value === 'error') return t('settings.assist.linkError');
  if (phase.value === 'live') return t('settings.assist.onNote', { model });
  if (phase.value === 'ok') return `${activeLink.value?.name} · ${model}`;
  return t('settings.assist.offNote');
});
const meta = (link: AssistLinkDto) => [link.url, link.model].filter(Boolean).join(' · ');
</script>
<template>
  <BTile v-if="s && list" :span="4">
    <div class="head">
      <BLinkState :phase="phase" />
      <BActionRow class="row" :title="t('settings.assist.title')" :note="note">
        <Transition name="pop">
          <BToggle v-if="showToggle({ canToggle, on })" v-model="on" :label="t('settings.assist.toggle')" :disabled="!canToggle" />
        </Transition>
      </BActionRow>
    </div>

    <BListGroup v-if="list.rows.length" class="links" :title="t('settings.assist.links')" :count="list.rows.length">
      <BListRow v-for="r in list.rows" :key="r.link.id" :title="r.link.name" :meta="meta(r.link)" :checked="r.active" @select="choose(r.link.id)">
        <template #actions>
          <BPressButton variant="plain" type="button" :aria-label="t('settings.assist.edit', { name: r.link.name })" @click="target = r.link.id"><BIcon name="edit" :size="18" /></BPressButton>
          <BPressButton variant="plain" type="button" :aria-label="`${r.link.name} ${t('settings.assist.forget')}`" @click="removing = r.link"><BIcon name="trash" :size="18" /></BPressButton>
        </template>
      </BListRow>
    </BListGroup>
    <BError :text="error" />

    <BDisclosure :open="Boolean(formFor)" class="fold" :title="editing ? t('settings.assist.edit', { name: editing.name }) : t('settings.assist.connect')" @update:open="(v: boolean) => (target = v ? 'new' : null)">
      <AssistLinkForm v-if="formFor" :key="formFor" :link="editing" :cancelable="list.rows.length > 0" @done="target = undefined" @cancel="target = undefined" @busy="formBusy = $event" />
    </BDisclosure>

    <Transition name="v-sheet">
      <BConfirm v-if="removing" :title="t('settings.assist.removeTitle', { name: removing.name })"
        :body="removing.id === s.activeId ? `${t('settings.assist.removeBody')} · ${t('settings.assist.removeActive')}` : t('settings.assist.removeBody')"
        :action="t('settings.assist.forget')" :cancel="t('settings.assist.cancel')" :busy="busy"
        @confirm="confirmRemove" @cancel="removing = undefined" />
    </Transition>
  </BTile>
</template>
<style scoped>
/* 문법: 머리 행 → 연결 목록 → 폼. */
.head{display:flex;align-items:center;gap:14px}
.row{flex:1;min-width:0}
.links{margin-top:16px}
.fold{margin:16px -4px 0;padding-top:4px;border-top:1px solid color-mix(in srgb,var(--ink) 10%,transparent)}
.pop-enter-active{transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-fade) var(--ease-out)}
.pop-enter-from{opacity:0;transform:scale(.9)}
@media (prefers-reduced-motion:reduce){.pop-enter-from{transform:none}}
</style>
