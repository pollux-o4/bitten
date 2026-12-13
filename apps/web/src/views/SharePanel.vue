<script setup lang="ts">
import type { GuestNodeDto, GuestNodeState } from '@bitten/contracts';
import {
  BActionRow,
  BEmpty,
  BIcon,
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
import { isManual, type ReachStep, reachFor, STEP_LINK, stepStates, type Trust } from '../lib/share-reach';
import { tagField } from '../lib/share-tag';
import ShareReach from './ShareReach.vue';

/**
 * SHARE-001 제공자 칸: 켜기 → 워크플로 공개 → 초대 링크 → 사람 관리. 위에서 아래로 한 방향.
 * 공개한 워크플로가 없거나, 믿음 수준(SHARE-002)을 고르지 않았거나, 보호 모드 경로인데 아직 안 켜졌으면 초대 단추를 막는다.
 */
interface ShareWorkflow {
  id: string;
  name: string;
  shared: boolean;
}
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
  /** SHARE-002 보호 모드(게스트 노드) 상태. 없으면 칸을 숨긴다. */
  guest?: GuestNodeDto | undefined;
  /** SHARE-001 12: 방 이름표(host 정본). 친구 홈 화면 이름 `bitten-<이름표>`. */
  tag?: string | undefined;
}>();
const trust = defineModel<Trust | undefined>('trust', { required: true });
const on = defineModel<boolean>('on', { required: true });
const emit = defineEmits<{
  publish: [id: string, shared: boolean];
  invite: [];
  copy: [url: string];
  pause: [id: string, paused: boolean];
  remove: [id: string];
  guest: [on: boolean];
  tag: [tag: string];
}>();
const GUEST_NOTE = {
  off: 'share.guest.off',
  starting: 'share.guest.starting',
  on: 'share.guest.on',
  stopped: 'share.guest.stopped',
} as const satisfies Record<Exclude<GuestNodeState, 'unavailable'>, string>;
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
const reach = computed(() => reachFor(trust.value, props.ip, props.guest));
/** 보호 모드 스위치 상태(unavailable이면 칸이 없다). */
const guarded = computed(() =>
  reach.value.guard && props.guest?.state !== 'unavailable' ? props.guest?.state : undefined,
);
/** 잘 모르는 사람인데 보호 모드 준비 전: 지금 길(접근 규칙)로 가되 더 안전한 길이 있다고 알린다. */
const later = computed(() => trust.value === 'stranger' && props.guest?.state === 'unavailable');
/** 본인이 「했어요」로 확인한 단계. 믿음 수준을 바꾸면 새 안내라 비운다. */
const acked = ref<ReadonlySet<string>>(new Set());
watch(trust, () => {
  acked.value = new Set();
});
/** 전용 동작이 있는 단계. 나머지 사람 단계는 「완료」 단추 하나. */
const OWN: ReadonlySet<ReachStep> = new Set(['share.reach.guestOn', 'share.reach.pasteRule', 'share.reach.sendInvite']);
const manual = computed(() => reach.value.steps.filter((s) => isManual(s) && !OWN.has(s)));
const ack = (id: string) => {
  acked.value = new Set([...acked.value, id]);
};
const steps = computed(() => {
  const ids = reach.value.steps;
  const states = stepStates(ids, { guestOn: props.guest?.state === 'on', invited: !!props.invite, acked: acked.value });
  // 문구 관례 「제목 · 설명」을 제목과 설명으로 나눈다.
  return ids.map((id, i) => {
    const [label = '', ...rest] = t(id).split(' · ');
    const note = rest.join(' · ');
    return { id, label, state: states[i] ?? 'next', ...(note ? { note } : {}) };
  });
});
const inviteNote = computed(() =>
  !anyShared.value ? 'share.workflow.none' : reach.value.ready ? 'share.invite.note' : 'share.invite.needGuest',
);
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
          :meta="t(w.shared ? 'share.workflow.public' : 'share.workflow.private')"
          :checked="w.shared"
          @select="emit('publish', w.id, !w.shared)"
        />
      </BListGroup>
      <ShareReach v-model:trust="trust" />
      <BStepList v-if="steps.length" :title="t('share.reach.stepsTitle')" icon="check" :steps="steps" :keep="['share.reach.guestOn']">
        <template #['share.reach.guestOn']>
          <BToggle
            v-if="guarded"
            :model-value="guarded === 'on' || guarded === 'starting'"
            :label="t('share.guest.title')"
            @update:model-value="emit('guest', $event)"
          />
          <span v-if="guarded" class="share__note">{{ t(GUEST_NOTE[guarded]) }}</span>
        </template>
        <template #['share.reach.pasteRule']>
          <BPressButton v-if="reach.acl" variant="secondary" @click="emit('copy', reach.acl)">{{ t('share.reach.copyRule') }}</BPressButton>
          <BPressButton variant="plain" @click="ack('share.reach.pasteRule')">{{ t('share.reach.didIt') }}</BPressButton>
          <span class="share__note">{{ t('share.reach.ruleNote') }}</span>
        </template>
        <template #['share.reach.sendInvite']>
          <BPressButton variant="primary" :disabled="!anyShared || !reach.ready" @click="emit('invite')">{{ t('share.invite.make') }}</BPressButton>
          <span class="share__note">{{ t(inviteNote) }}</span>
        </template>
        <template v-for="id in manual" :key="id" #[id]>
          <BPressButton v-if="STEP_LINK[id]" variant="primary" :href="STEP_LINK[id]" target="_blank">{{ t('share.reach.openAdmin') }}</BPressButton>
          <BPressButton variant="secondary" @click="ack(id)">{{ t('share.reach.didIt') }}</BPressButton>
        </template>
        <template v-if="later" #footer>{{ t('share.reach.guestLater') }}</template>
      </BStepList>
      <BActionRow v-if="invite" :title="invite" :note="t('share.invite.note')">
        <BPressButton variant="primary" @click="emit('copy', invite)">{{ t('share.invite.copy') }}</BPressButton>
      </BActionRow>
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
.share__tag-note--bad{color:var(--danger)}
</style>
