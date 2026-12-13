<script setup lang="ts">
// GAL-003 비밀 폴더. 세 상태(설정 전·잠김·열림)를 한 화면이 순서대로 보인다.
// 첫 설정은 한 번에 하나만 정한다(PIN → 복구 비밀번호 → 다짐): 키패드가 한 화면에 하나뿐이다.
import type { AssetDto, VaultStatusDto } from '@bitten/contracts';
import { BDisclosure, BIcon, BPinPad, BPressButton, BToggle, t } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { api } from '../lib/api';
import { altText } from '../lib/format';
import { heldSource } from '../lib/photo-source';
import { useBitten } from '../lib/store';
import { useTask } from '../lib/task';
import PhotoShelf from './PhotoShelf.vue';

const emit = defineEmits<{
  back: [];
  open: [asset: AssetDto];
  /** 방금 열렸다(설정·잠금 해제·PIN 재설정): 기다리던 "비밀 폴더로" 동작을 이어 간다. */
  unlocked: [];
}>();

const status = ref<VaultStatusDto | null>(null);
const { busy, error, run } = useTask();
const { state, loadVault } = useBitten();
/** 열린 목록은 store가 정본: 사진 목록 부품에는 손에 든 소스로 넘긴다. */
const shelf = computed(() =>
  heldSource(
    'vault',
    state.vault.map((a) => ({ id: a.id, createdAt: a.createdAt, alt: altText(a.prompt) })),
    (id) => api.fileUrl(id, 'thumb'),
  ),
);
const openPhoto = (id: string) => {
  const asset = state.vault.find((a) => a.id === id);
  if (asset) emit('open', asset);
};

// 설정 단계(Wizard): 앞 단계가 끝나야 다음 단계 키패드가 나온다.
const step = ref<'pin' | 'recovery' | 'confirm'>('pin');
const setupPin = ref('');
const setupRecovery = ref('');
const acknowledged = ref(false);

const pinInput = ref('');
const showReset = ref(false);
const resetRecovery = ref('');
const resetNewPin = ref('');
const checkOpen = ref(false);
const checkRecoveryInput = ref('');
const checkResult = ref<'ok' | 'fail' | ''>('');
const resetReady = computed(() => /^\d{6}$/.test(resetRecovery.value) && /^\d{4}$/.test(resetNewPin.value));

async function refresh() {
  status.value = await api.vaultStatus();
  if (status.value.unlocked) await loadVault();
  else state.vault = [];
}
/** 여는 동작 공통: 실행 → 다시 읽기 → 열렸으면 알린다. */
const opening = (fn: () => Promise<unknown>) =>
  run(async () => {
    await fn();
    await refresh();
    if (status.value?.unlocked) emit('unlocked');
  });

const submitSetup = () =>
  opening(() => api.vaultSetup({ pin: setupPin.value, recovery: setupRecovery.value, acknowledged: true }));
async function submitUnlock() {
  const pin = pinInput.value;
  pinInput.value = '';
  await opening(() => api.vaultUnlock({ pin }));
}
const submitLock = () =>
  run(async () => {
    await api.vaultLock();
    await refresh();
  });
const submitResetPin = () =>
  opening(async () => {
    await api.vaultResetPin({ recovery: resetRecovery.value, pin: resetNewPin.value });
    showReset.value = false;
  });
async function submitCheckRecovery() {
  const res = await api.vaultCheckRecovery({ recovery: checkRecoveryInput.value });
  checkResult.value = res.ok ? 'ok' : 'fail';
}

onMounted(() => void run(refresh));
</script>

<template>
  <section class="vault-view">
    <header class="vault-head">
      <BPressButton shape="round" :label="t('common.action.back')" @click="emit('back')"><BIcon name="back" /></BPressButton>
      <h1>{{ t('vault.title.default') }}</h1>
      <BPressButton v-if="status?.unlocked" variant="secondary" @click="submitLock"><BIcon name="lock" :size="16" />{{ t('vault.lock.action') }}</BPressButton>
    </header>

    <p v-if="error" class="vault-error" role="alert">{{ error }}</p>

    <!-- 1. 설정: 단계마다 키패드 하나 -->
    <template v-if="status">
    <div v-if="!status.configured" class="vault-card">
      <p class="vault-step" aria-live="polite">{{ t('vault.setup.step', { step: step === 'pin' ? 1 : step === 'recovery' ? 2 : 3 }) }}</p>
      <template v-if="step === 'pin'">
        <h2>{{ t('vault.setup.pinTitle') }}</h2>
        <BPinPad v-model="setupPin" :label="t('vault.setup.pinLabel')" :length="4" @complete="step = 'recovery'" />
      </template>
      <template v-else-if="step === 'recovery'">
        <h2>{{ t('vault.setup.recoveryTitle') }}</h2>
        <p class="vault-hint">{{ t('vault.setup.recoveryHint') }}</p>
        <BPinPad v-model="setupRecovery" :label="t('vault.setup.recoveryLabel')" :length="6" @complete="step = 'confirm'" />
        <BPressButton variant="secondary" @click="(step = 'pin'), (setupPin = '')">{{ t('common.action.back') }}</BPressButton>
      </template>
      <template v-else>
        <h2>{{ t('vault.setup.confirmTitle') }}</h2>
        <p class="vault-warning">{{ t('vault.setup.warning') }}</p>
        <label class="vault-check">
          <BToggle v-model="acknowledged" :label="t('vault.setup.acknowledge')" :disabled="busy" />
          <span aria-hidden="true">{{ t('vault.setup.acknowledge') }}</span>
        </label>
        <BPressButton variant="primary" :disabled="!acknowledged" :loading="busy" @click="submitSetup">{{ t('vault.setup.submit') }}</BPressButton>
        <BPressButton variant="secondary" @click="(step = 'recovery'), (setupRecovery = '')">{{ t('common.action.back') }}</BPressButton>
      </template>
    </div>

    <!-- 2. 잠김: PIN 하나, 잊었으면 복구 비밀번호로 재설정 -->
    <div v-else-if="!status.unlocked" class="vault-card">
      <template v-if="!showReset">
        <h2>{{ t('vault.unlock.title') }}</h2>
        <BPinPad v-model="pinInput" :label="t('vault.setup.pinLabel')" :length="4" :disabled="busy" @complete="submitUnlock" />
        <BPressButton variant="secondary" @click="showReset = true">{{ t('vault.unlock.forgot') }}</BPressButton>
      </template>
      <template v-else>
        <h2>{{ t('vault.recovery.resetTitle') }}</h2>
        <BPinPad v-if="!/^\d{6}$/.test(resetRecovery)" v-model="resetRecovery" :label="t('vault.setup.recoveryLabel')" :length="6" :disabled="busy" />
        <BPinPad v-else v-model="resetNewPin" :label="t('vault.recovery.newPinLabel')" :length="4" :disabled="busy" />
        <BPressButton variant="primary" :disabled="busy || !resetReady" @click="submitResetPin">{{ t('vault.recovery.resetSubmit') }}</BPressButton>
        <BPressButton variant="secondary" @click="(showReset = false), (resetRecovery = ''), (resetNewPin = '')">{{ t('common.action.cancel') }}</BPressButton>
      </template>
    </div>

    <!-- 3. 열림: 사진이 주인공, 관리 기능은 접어 둔다 -->
    <div v-else class="vault-unlocked">
      <PhotoShelf :source="shelf" icon="lock" :empty="t('vault.empty.default')" @select="(p) => openPhoto(p.id)" />
      <BDisclosure v-model:open="checkOpen" :title="t('vault.recovery.checkTitle')" class="vault-more">
        <p class="vault-hint">{{ t('vault.setup.warning') }}</p>
        <BPinPad v-model="checkRecoveryInput" :label="t('vault.recovery.checkTitle')" :length="6" @complete="submitCheckRecovery" />
        <p v-if="checkResult" :class="checkResult === 'ok' ? 'check-ok' : 'check-fail'" role="status">{{ t(checkResult === 'ok' ? 'vault.recovery.checkOk' : 'vault.recovery.checkFail') }}</p>
      </BDisclosure>
    </div>
    </template>
  </section>
</template>

<style scoped>
.vault-view{max-width:720px;margin:0 auto}
.vault-head{display:flex;align-items:center;gap:12px;margin-bottom:16px}
.vault-head h1{margin:0;font-size:var(--fs-headline);flex:1;min-width:0;padding-block:.12em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vault-error{color:var(--danger);margin:0 0 12px}
.vault-card{display:flex;flex-direction:column;align-items:stretch;gap:16px;max-width:360px;margin:8px auto 0;text-align:center}
.vault-card h2{margin:0;font-size:var(--fs-title)}
.vault-step,.vault-hint{margin:0;font-size:var(--fs-footnote);color:var(--ink-muted)}
.vault-warning{font-size:var(--fs-body);color:var(--warning);margin:0}
.vault-check{display:flex;align-items:center;gap:12px;text-align:left;font-size:var(--fs-body);cursor:pointer}
.vault-unlocked{display:grid;gap:20px}
.check-ok{color:var(--success)}
.check-fail{color:var(--danger)}
</style>
