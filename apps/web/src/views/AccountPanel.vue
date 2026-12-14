<script setup lang="ts">
import { accountPassword, memberName } from '@bitten/contracts';
import { BError, BPressButton, BTile, BToggle, t } from '@bitten/ui';
import { computed, onUnmounted, ref, watch } from 'vue';
import { copyText } from '../lib/clipboard';
import { checkField } from '../lib/field-check';
import { minutesLeft } from '../lib/member-account';
import FormField from './FormField.vue';

/**
 * SHARE-005 화면: 초대로 처음 오면 계정 만들기(닉네임·비밀번호 → 복구 비밀번호·동의), 다른 기기는 로그인.
 * 칸 규칙의 정본은 contracts(memberName·accountPassword, host도 같은 함수). 비밀번호는 부모가 기기 안에서만 쓴다.
 */
const props = defineProps<{
  mode: 'create' | 'signin';
  host: string;
  /** 만들기 2단계에 보일 복구 비밀번호(기기가 만든 값). */
  recovery?: string;
  busy?: boolean;
  passkey?: boolean;
  /** host가 거절한 이유 한 줄(틀림·잠김·닉네임 겹침). */
  notice?: string | undefined;
  /** 잠금이 풀리는 시각(ms). 지나기 전에는 로그인 단추를 막고 남은 시간을 보인다. */
  retryAt?: number | undefined;
  /** 처음 단계(검수 스토리용). */
  startAt?: 'form' | 'keep';
}>();
const emit = defineEmits<{
  create: [name: string, password: string];
  signin: [name: string, password: string];
  passkey: [];
  /** SHARE-001 4a: 처음이라 계정이 없을 때 환영 화면으로. */
  first: [];
}>();

const name = ref('');
const password = ref('');
const nameField = computed(() => checkField(name.value, memberName));
const passwordField = computed(() => checkField(password.value, accountPassword));
/** 거절 이유 → 문구. 빈칸은 이유로 보지 않으므로(checkField) 이름은 긴 것만 남는다. */
/** 만들기에서 host가 거절하는 일은 닉네임 겹침뿐이라 그 칸 바로 밑에 둔다. */
const nameError = computed(() =>
  nameField.value.reason === 'long' ? t('share.account.nameLong') : props.mode === 'create' ? props.notice : undefined,
);
const PASSWORD_REASON = { short: 'share.account.passwordShort', long: 'share.account.passwordLong' } as const;
const passwordError = computed(() => {
  const r = passwordField.value.reason;
  return r ? t(PASSWORD_REASON[r]) : undefined;
});
const filled = computed(() => nameField.value.value !== undefined && passwordField.value.value !== undefined);

/** 만들기는 두 단계: 칸 채우기 → 복구 비밀번호 받아 적기·동의. host가 거절하면 칸으로 돌아간다. */
const stage = ref<'form' | 'keep'>(props.startAt ?? 'form');
watch(
  () => props.notice,
  (n) => {
    if (n) stage.value = 'form';
  },
);
const kept = ref(false);
const agreed = ref(false);
const copied = ref(false);
async function copy() {
  if (props.recovery) copied.value = await copyText(props.recovery);
}

/** 8: 잠금 남은 시간은 30초마다 다시 센다. */
const now = ref(Date.now());
const tick = setInterval(() => (now.value = Date.now()), 30_000);
onUnmounted(() => clearInterval(tick));
const locked = computed(() => props.retryAt !== undefined && props.retryAt > now.value);
/** 잠겨 있으면 host 문구 대신 남은 시간을 담은 한 줄(같은 말을 두 줄로 하지 않는다). */
const problem = computed(() =>
  locked.value && props.retryAt !== undefined
    ? t('share.account.lockedLeft', { minutes: minutesLeft(props.retryAt, now.value) })
    : props.notice,
);

function submit() {
  const who = nameField.value.value;
  if (who === undefined || !filled.value || props.busy) return;
  if (props.mode === 'signin') {
    if (!locked.value) emit('signin', who, password.value);
  } else if (stage.value === 'form') stage.value = 'keep';
  else if (kept.value && agreed.value) emit('create', who, password.value);
}
</script>
<template>
  <BTile :span="4" :label="t(mode === 'create' ? 'share.account.createTitle' : 'share.account.signinTitle', { host })">
    <form class="account" @submit.prevent="submit">
      <template v-if="mode === 'signin' || stage === 'form'">
        <FormField v-model="name" :label="t('share.account.name')" :note="mode === 'create' ? t('share.account.nameNote') : undefined" :error="nameError" @enter="submit" />
        <FormField v-model="password" secret :label="t('share.account.password')" :note="t('share.account.passwordNote')" :error="passwordError" @enter="submit" />
      </template>
      <template v-else>
        <div class="recovery">
          <span class="b-meta">{{ t('share.account.recovery') }}</span>
          <div class="code-row">
            <code class="code">{{ recovery }}</code>
            <BPressButton variant="secondary" @click="copy">{{ t(copied ? 'share.account.copied' : 'share.account.copy') }}</BPressButton>
          </div>
          <span class="b-meta">{{ t('share.account.recoveryNote') }}</span>
        </div>
        <label class="check"><BToggle v-model="kept" :label="t('share.account.keep')" /><span aria-hidden="true">{{ t('share.account.keep') }}</span></label>
        <label class="check"><BToggle v-model="agreed" :label="t('share.account.lose')" /><span aria-hidden="true">{{ t('share.account.lose') }} · {{ t('share.account.rule') }}</span></label>
      </template>
      <BError v-if="mode === 'signin'" :text="problem" />
      <div class="acts">
        <BPressButton v-if="mode === 'signin'" variant="primary" :disabled="!filled || locked" :loading="busy" @click="submit">{{ t('share.account.signin') }}</BPressButton>
        <BPressButton v-else-if="stage === 'form'" variant="primary" :disabled="!filled" @click="submit">{{ t('share.account.next') }}</BPressButton>
        <template v-else>
          <BPressButton variant="primary" :disabled="!kept || !agreed" :loading="busy" @click="submit">{{ t('share.account.enter') }}</BPressButton>
          <BPressButton variant="secondary" @click="stage = 'form'">{{ t('share.account.back') }}</BPressButton>
        </template>
        <BPressButton v-if="mode === 'signin' && passkey" variant="secondary" :loading="busy" @click="emit('passkey')">{{ t('share.account.passkey') }}</BPressButton>
      </div>
      <p v-if="mode === 'signin'" class="b-meta">{{ t('share.account.forgot') }}</p>
      <BPressButton v-if="mode === 'signin'" variant="plain" @click="emit('first')">{{ t('share.account.first') }}</BPressButton>
    </form>
  </BTile>
</template>
<style scoped>
.account{display:grid;gap:var(--gap-tile)}
.recovery{display:grid;gap:calc(var(--gap-tile) / 2)}
.code-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.code{flex:1 1 14ch;font:600 var(--fs-body)/1.4 var(--font-mono, ui-monospace, monospace);letter-spacing:.06em;overflow-wrap:anywhere;padding:4px 0}
.check{display:flex;align-items:center;gap:8px}
.acts{display:flex;flex-wrap:wrap;gap:8px}
/* 들어가기 카드의 동작은 폭을 채운다(로그인 화면 꼴: 누를 곳이 분명하게). */
.acts > *{flex:1 1 140px}
</style>
