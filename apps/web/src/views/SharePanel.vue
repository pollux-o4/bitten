<script setup lang="ts">
import { deviceLink as linkRule, type MemberQuotaDto } from '@bitten/contracts';
import {
  BActionRow,
  BEmpty,
  BIcon,
  BInvite,
  BListGroup,
  BListRow,
  BPressButton,
  BStepList,
  BTile,
  BToggle,
  BWell,
  t,
} from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import { editField } from '../lib/field-check';
import { inviteItems, inviteMessage } from '../lib/share-invite';
import { isManual, type ReachStep, reachFor, STEP_LINK, stepStates, type Trust } from '../lib/share-reach';
import { rowState, type ShareRow } from '../lib/share-rows';
import { tagField } from '../lib/share-tag';
import ShareReach from './ShareReach.vue';

type ShareWorkflow = ShareRow;
interface ShareMember {
  id: string;
  name: string;
  paused: boolean;
  noAssist?: boolean;
  quota?: MemberQuotaDto;
  runs?: number;
}
const props = defineProps<{
  workflows: readonly ShareWorkflow[];
  members: readonly ShareMember[];
  invite?: string | undefined;
  ip?: string | undefined;
  tag?: string | undefined;
  port?: number | undefined;
  deviceLink?: string | undefined;
  memberAssist?: boolean;
  assistReady?: boolean;
}>();
const trust = defineModel<Trust | undefined>('trust', { required: true });
const on = defineModel<boolean>('on', { required: true });
const emit = defineEmits<{
  publish: [id: string, shared: boolean];
  invite: [];
  copy: [url: string];
  pause: [id: string, paused: boolean];
  quota: [id: string, quota: MemberQuotaDto];
  remove: [id: string];
  tag: [tag: string];
  deviceLink: [url: string];
  memberAssist: [on: boolean];
  memberAssistOf: [id: string, on: boolean];
  openAssist: [];
}>();
const linkDraft = ref(props.deviceLink ?? '');
watch(
  () => props.deviceLink,
  (v) => {
    linkDraft.value = v ?? '';
  },
);
const linkEdit = computed(() => editField(linkDraft.value, props.deviceLink, linkRule));
const saveLink = () => {
  if (linkEdit.value.next) emit('deviceLink', linkEdit.value.next);
};
const ADMIN = STEP_LINK['share.reach.shareDevice'] ?? '';
const invites = computed(() => (props.invite ? inviteItems({ join: props.invite, device: props.deviceLink }) : []));
const tagDraft = ref(props.tag ?? '');
watch(
  () => props.tag,
  (v) => {
    tagDraft.value = v ?? '';
  },
);
const tagState = computed(() => tagField(tagDraft.value, props.tag));
const saveTag = () => {
  if (tagState.value.next) emit('tag', tagState.value.next);
};
const anyShared = computed(() => props.workflows.some((w) => w.shared));
const reach = computed(() => reachFor(trust.value, props.ip, props.port));
const acked = ref<ReadonlySet<string>>(new Set());
watch(trust, () => {
  acked.value = new Set();
});
const OWN: ReadonlySet<ReachStep> = new Set([
  'share.reach.shareDevice',
  'share.reach.pasteRule',
  'share.reach.sendInvite',
]);
const manual = computed(() => reach.value.steps.filter((s) => isManual(s) && !OWN.has(s)));
const ack = (id: string) => {
  acked.value = new Set([...acked.value, id]);
};
const steps = computed(() => {
  const ids = reach.value.steps;
  const states = stepStates(ids, { invited: !!props.invite, linked: !!props.deviceLink, acked: acked.value });
  // 「제목 · 설명」 형식 분리
  return ids.map((id, i) => {
    const [label = '', ...rest] = t(id).split(' · ');
    const note = rest.join(' · ');
    return { id, label, state: states[i] ?? 'next', ...(note ? { note } : {}) };
  });
});
const grubNote = computed(() => {
  if (!props.assistReady) return t('share.grub.needAssist');
  if (!props.memberAssist) return t('share.grub.offNote');
  return t(props.members.length ? 'share.grub.onNote' : 'share.grub.noMembers');
});
const grub = computed({
  get: () => !!props.assistReady && !!props.memberAssist,
  set: (v: boolean) => emit('memberAssist', v),
});
const inviteNote = computed(() => (anyShared.value ? 'share.invite.note' : 'share.workflow.none'));
const editingQuotaId = ref<string>();
const maxRunsDraft = ref('');
const untilDraft = ref('');
const formatUntil = (ms: number): string => {
  const d = new Date(ms);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
};
const toLocalInput = (ms: number): string => {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
};
const memberMeta = (m: ShareMember): string => {
  if (m.paused) return t('share.member.paused');
  const parts: string[] = [];
  if (m.quota?.maxRuns !== undefined) {
    parts.push(t('share.member.quotaRuns', { used: m.runs ?? 0, max: m.quota.maxRuns }));
  }
  if (m.quota?.until !== undefined) {
    parts.push(t('share.member.quotaUntil', { date: formatUntil(m.quota.until) }));
  }
  return parts.length ? parts.join(' · ') : t('share.member.active');
};
const openQuota = (m: ShareMember) => {
  if (editingQuotaId.value === m.id) {
    editingQuotaId.value = undefined;
    return;
  }
  editingQuotaId.value = m.id;
  maxRunsDraft.value = m.quota?.maxRuns !== undefined ? String(m.quota.maxRuns) : '';
  untilDraft.value = m.quota?.until !== undefined ? toLocalInput(m.quota.until) : '';
};
const saveQuota = (id: string) => {
  const maxRuns = maxRunsDraft.value.trim() ? Number.parseInt(maxRunsDraft.value, 10) : undefined;
  const until = untilDraft.value.trim() ? new Date(untilDraft.value).getTime() : undefined;
  emit('quota', id, {
    ...(maxRuns && Number.isFinite(maxRuns) && maxRuns >= 1 ? { maxRuns } : {}),
    ...(until && Number.isFinite(until) ? { until } : {}),
  });
  editingQuotaId.value = undefined;
};
const clearQuota = (id: string) => {
  emit('quota', id, {});
  editingQuotaId.value = undefined;
};
</script>
<template>
  <BTile :span="4" :label="t('share.panel.label')">
    <BActionRow :title="t('share.panel.toggle')" :note="on ? t('share.panel.onNote') : t('share.panel.offNote')">
      <BToggle v-model="on" :label="t('share.panel.toggle')" />
    </BActionRow>
    <Transition name="v-fold">
    <div v-if="on" class="share__body">
      <div class="share__tag">
        <BWell v-model="tagDraft" :label="t('share.tag.label')" :placeholder="t('share.tag.label')" :rows="1" @enter="saveTag" />
        <BPressButton variant="secondary" :disabled="!tagState.next" @click="saveTag">{{ t('share.tag.save') }}</BPressButton>
        <span class="share__note share__tag-note" :class="{ 'share__tag-note--bad': tagState.invalid }">{{
          tagState.invalid ? t('share.tag.invalid') : t('share.tag.note', { name: tagState.preview })
        }}</span>
      </div>
      <BListGroup :title="t('share.workflow.title')" icon="workflow">
        <BListRow
          v-for="w in workflows"
          :key="w.id"
          :title="w.name"
          :meta="t(rowState(w).meta)"
          :checked="w.shared"
          :disabled="rowState(w).disabled"
          @select="emit('publish', w.id, !w.shared)"
        />
      </BListGroup>
      <BListGroup :title="t('share.grub.toggle')" icon="sparkles">
        <template #actions>
          <BPressButton v-if="!assistReady" variant="plain" @click="emit('openAssist')">{{ t('share.grub.openAssist') }}</BPressButton>
          <BToggle v-else v-model="grub" :label="t('share.grub.toggle')" />
        </template>
        <BListRow
          v-for="m in members"
          :key="m.id"
          :title="m.name"
          :meta="t(grub && !m.noAssist ? 'share.grub.uses' : 'share.grub.blocked')"
          :checked="grub && !m.noAssist"
          :disabled="!grub"
          @select="emit('memberAssistOf', m.id, !!m.noAssist)"
        />
      </BListGroup>
      <p class="share__note share__grub">{{ grubNote }}</p>
      <ShareReach v-model:trust="trust" />
      <BStepList v-if="steps.length" :title="t('share.reach.stepsTitle')" icon="check" :steps="steps">
        <template #['share.reach.shareDevice']>
          <BPressButton variant="secondary" :href="ADMIN" target="_blank">{{ t('share.reach.openAdmin') }}</BPressButton>
          <div class="share__link">
            <BWell v-model="linkDraft" :label="t('share.device.label')" placeholder="https://login.tailscale.com/…" :rows="1" @enter="saveLink" />
            <BPressButton variant="primary" :disabled="!linkEdit.next" @click="saveLink">{{ t('share.device.save') }}</BPressButton>
          </div>
          <span v-if="linkEdit.invalid" class="share__note share__tag-note--bad">{{ t('share.device.invalid') }}</span>
        </template>
        <template #['share.reach.pasteRule']>
          <BPressButton v-if="reach.acl" variant="secondary" @click="emit('copy', reach.acl)">{{ t('share.reach.copyRule') }}</BPressButton>
          <BPressButton variant="plain" @click="ack('share.reach.pasteRule')">{{ t('share.reach.didIt') }}</BPressButton>
          <span class="share__note">{{ t('share.reach.ruleNote') }}</span>
        </template>
        <template #['share.reach.sendInvite']>
          <BPressButton variant="primary" :disabled="!anyShared" @click="emit('invite')">{{ t('share.invite.make') }}</BPressButton>
          <span class="share__note">{{ t(inviteNote) }}</span>
        </template>
        <template v-for="id in manual" :key="id" #[id]>
          <BPressButton v-if="STEP_LINK[id]" variant="primary" :href="STEP_LINK[id]" target="_blank">{{ t('share.reach.openAdmin') }}</BPressButton>
          <BPressButton variant="secondary" @click="ack(id)">{{ t('share.reach.didIt') }}</BPressButton>
        </template>
      </BStepList>
      <BActionRow v-if="deviceLink && steps.length" class="share__linkrow" :title="t('share.device.label')" :note="deviceLink">
        <BPressButton variant="plain" @click="emit('deviceLink', '')">{{ t('share.device.change') }}</BPressButton>
      </BActionRow>
      <BInvite
        v-if="invite"
        :items="invites"
        @copy="(u) => emit('copy', u)"
        @copy-all="emit('copy', inviteMessage({ join: invite, device: deviceLink }))"
      />
      <BListGroup :title="t('share.member.title')" icon="person" :count="members.length">
        <template v-for="m in members" :key="m.id">
          <BListRow :title="m.name" :meta="memberMeta(m)">
            <template #actions>
              <BPressButton variant="plain" @click="openQuota(m)">{{ t('share.member.quota') }}</BPressButton>
              <BPressButton
                shape="round"
                variant="plain"
                :label="t(m.paused ? 'share.member.resume' : 'share.member.pause')"
                @click="emit('pause', m.id, !m.paused)"
              ><BIcon :name="m.paused ? 'eye' : 'hide'" /></BPressButton>
              <BPressButton shape="round" variant="plain" :label="t('share.member.remove')" @click="emit('remove', m.id)"><BIcon name="close" /></BPressButton>
            </template>
          </BListRow>
          <div v-if="editingQuotaId === m.id" class="share__quota">
            <input
              v-model="maxRunsDraft"
              type="number"
              min="1"
              max="100000"
              class="share__quota-input"
              :aria-label="t('share.member.quotaMaxLabel')"
              :placeholder="t('share.member.quotaMaxLabel')"
            />
            <input
              v-model="untilDraft"
              type="datetime-local"
              class="share__quota-input"
              :aria-label="t('share.member.quotaUntilLabel')"
            />
            <BPressButton variant="primary" @click="saveQuota(m.id)">{{ t('share.member.quotaSave') }}</BPressButton>
            <BPressButton variant="plain" @click="clearQuota(m.id)">{{ t('share.member.quotaClear') }}</BPressButton>
          </div>
        </template>
      </BListGroup>
      <BEmpty v-if="!members.length" icon="person" size="inline">{{ t('share.member.none') }}</BEmpty>
    </div>
    </Transition>
  </BTile>
</template>
<style scoped>
.share__body{padding-top:var(--gap-tile)}
.share__note{color:var(--ink-muted);font-size:var(--fs-footnote)}
.share__tag{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:var(--gap-tile);padding-bottom:var(--gap-tile)}
.share__tag-note{grid-column:1/-1}
.share__grub{margin:0;padding:6px var(--pad-tile) var(--gap-tile)}
.share__linkrow{padding-block:var(--gap-tile)}
.share__link{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:var(--gap-tile);width:100%}
.share__tag-note--bad{color:var(--danger)}
.share__quota{display:flex;flex-wrap:wrap;align-items:center;gap:var(--gap-tile);padding:8px var(--pad-tile)}
.share__quota-input{min-width:120px;padding:6px 8px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--well);color:var(--ink);font:inherit}
</style>
