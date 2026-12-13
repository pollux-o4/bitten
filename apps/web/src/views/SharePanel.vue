<script setup lang="ts">
import type { GuestNodeDto, GuestNodeState } from '@bitten/contracts';
import { BActionRow, BEmpty, BIcon, BListGroup, BListRow, BPressButton, BTile, BToggle, t } from '@bitten/ui';
import { computed } from 'vue';
import { reachFor, type Trust } from '../lib/share-reach';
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
}>();
const GUEST_NOTE = {
  off: 'share.guest.off',
  starting: 'share.guest.starting',
  on: 'share.guest.on',
  stopped: 'share.guest.stopped',
} as const satisfies Record<Exclude<GuestNodeState, 'unavailable'>, string>;
const anyShared = computed(() => props.workflows.some((w) => w.shared));
const reach = computed(() => reachFor(trust.value, props.ip, props.guest));
/** 보호 모드 스위치 상태(unavailable이면 칸이 없다). */
const guarded = computed(() =>
  reach.value.guard && props.guest?.state !== 'unavailable' ? props.guest?.state : undefined,
);
/** 잘 모르는 사람인데 보호 모드 준비 전: 지금 길(접근 규칙)로 가되 더 안전한 길이 있다고 알린다. */
const later = computed(() => trust.value === 'stranger' && props.guest?.state === 'unavailable');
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
      <ShareReach v-model:trust="trust" :reach="reach" @copy="emit('copy', $event)" />
      <p v-if="later" class="share__hint">{{ t('share.reach.guestLater') }}</p>
      <BActionRow v-if="guarded" :title="t('share.guest.title')" :note="t(GUEST_NOTE[guarded])">
        <BToggle
          :model-value="guarded === 'on' || guarded === 'starting'"
          :label="t('share.guest.title')"
          @update:model-value="emit('guest', $event)"
        />
      </BActionRow>
      <BActionRow
        v-if="reach.invite"
        :title="invite ?? t('share.invite.title')"
        :note="t(inviteNote)"
      >
        <BPressButton v-if="invite" variant="primary" @click="emit('copy', invite)">{{ t('share.invite.copy') }}</BPressButton>
        <BPressButton v-else variant="primary" :disabled="!anyShared || !reach.ready" @click="emit('invite')">{{ t('share.invite.make') }}</BPressButton>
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
.share__hint{margin:0 0 var(--gap-tile);color:var(--ink-muted)}
</style>
