<script setup lang="ts">
import { deviceLink as linkRule } from '@bitten/contracts';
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

/**
 * SHARE-001 제공자 칸: 켜기 → 워크플로 공개 → 초대 링크 → 사람 관리. 위에서 아래로 한 방향.
 * 공개한 워크플로가 없거나 믿음 수준(SHARE-002)을 고르지 않았으면 초대 단추를 막는다.
 */
type ShareWorkflow = ShareRow;
interface ShareMember {
  id: string;
  name: string;
  paused: boolean;
}
const props = defineProps<{
  workflows: readonly ShareWorkflow[];
  members: readonly ShareMember[];
  invite?: string | undefined;
  /** 이 PC의 tailnet IPv4(`/api/remote`). 모르면 접근 규칙 대신 연결 안내. */
  ip?: string | undefined;
  /** SHARE-001 12: 방 이름표(host 정본). 친구 홈 화면 이름 `bitten-<이름표>`. */
  tag?: string | undefined;
  /** SHARE-012: serve 포트(host 설정값). 접근 규칙이 이 포트만 연다. */
  port?: number | undefined;
  /** SHARE-012: 저장된 이 PC 기기 공유 링크(host 정본). */
  deviceLink?: string | undefined;
  /** SHARE-001 13: 친구도 Grub 쓰기(host 정본). */
  memberAssist?: boolean;
  /** 방장 도우미가 켜져 있는가. 꺼져 있으면 위 스위치를 막는다. */
  assistReady?: boolean;
}>();
const trust = defineModel<Trust | undefined>('trust', { required: true });
const on = defineModel<boolean>('on', { required: true });
const emit = defineEmits<{
  publish: [id: string, shared: boolean];
  invite: [];
  copy: [url: string];
  pause: [id: string, paused: boolean];
  remove: [id: string];
  tag: [tag: string];
  deviceLink: [url: string];
  memberAssist: [on: boolean];
  openAssist: [];
}>();
/** 기기 공유 링크 칸. 판정은 contracts deviceLink 하나(host 400과 같은 함수). */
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
/** 이름표 고치는 중인 값. host 값이 바뀌면 따라간다. 칸 상태(미리보기·오류·바꿀 값)는 tagField 하나가 정한다. */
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
/** 본인이 「했어요」로 확인한 단계. 믿음 수준을 바꾸면 새 안내라 비운다. */
const acked = ref<ReadonlySet<string>>(new Set());
watch(trust, () => {
  acked.value = new Set();
});
/** 전용 동작이 있는 단계. 나머지 사람 단계는 「완료」 단추 하나. */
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
  // 문구 관례 「제목 · 설명」을 제목과 설명으로 나눈다.
  return ids.map((id, i) => {
    const [label = '', ...rest] = t(id).split(' · ');
    const note = rest.join(' · ');
    return { id, label, state: states[i] ?? 'next', ...(note ? { note } : {}) };
  });
});
/** 스위치 옆 글: 막힘(먼저 할 일) → 켜짐(친구에게 보이는 것) → 꺼짐(켜면 생기는 일). */
const grubNote = computed(() =>
  t(!props.assistReady ? 'share.grub.needAssist' : props.memberAssist ? 'share.grub.onNote' : 'share.grub.offNote'),
);
const grub = computed({
  get: () => !!props.assistReady && !!props.memberAssist,
  set: (v: boolean) => emit('memberAssist', v),
});
const inviteNote = computed(() => (anyShared.value ? 'share.invite.note' : 'share.workflow.none'));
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
        <span class="share__note share__tag-note" :class="{ 'share__tag-note--bad': tagState.invalid }" role="status">{{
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
      <BActionRow class="share__grub" :title="t('share.grub.toggle')" :note="grubNote">
        <BPressButton v-if="!assistReady" variant="secondary" @click="emit('openAssist')">{{ t('share.grub.openAssist') }}</BPressButton>
        <BToggle v-else v-model="grub" :label="t('share.grub.toggle')" />
      </BActionRow>
      <ShareReach v-model:trust="trust" />
      <BStepList v-if="steps.length" :title="t('share.reach.stepsTitle')" icon="check" :steps="steps">
        <template #['share.reach.shareDevice']>
          <BPressButton variant="secondary" :href="ADMIN" target="_blank">{{ t('share.reach.openAdmin') }}</BPressButton>
          <div class="share__link">
            <BWell v-model="linkDraft" :label="t('share.device.label')" placeholder="https://login.tailscale.com/…" :rows="1" @enter="saveLink" />
            <BPressButton variant="primary" :disabled="!linkEdit.next" @click="saveLink">{{ t('share.device.save') }}</BPressButton>
          </div>
          <span v-if="linkEdit.invalid" class="share__note share__tag-note--bad" role="status">{{ t('share.device.invalid') }}</span>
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
        <BListRow
          v-for="m in members"
          :key="m.id"
          :title="m.name"
          :meta="t(m.paused ? 'share.member.paused' : 'share.member.active')"
        >
          <template #actions>
            <BPressButton
              shape="round"
              variant="plain"
              :label="t(m.paused ? 'share.member.resume' : 'share.member.pause')"
              @click="emit('pause', m.id, !m.paused)"
            ><BIcon :name="m.paused ? 'eye' : 'hide'" /></BPressButton>
            <BPressButton shape="round" variant="plain" :label="t('share.member.remove')" @click="emit('remove', m.id)"><BIcon name="close" /></BPressButton>
          </template>
        </BListRow>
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
.share__grub{padding-block:var(--gap-tile)}
.share__linkrow{padding-block:var(--gap-tile)}
.share__link{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:var(--gap-tile);width:100%}
.share__tag-note--bad{color:var(--danger)}
</style>
