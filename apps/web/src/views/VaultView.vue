<script setup lang="ts">
import type { AssetDto, VaultStatusDto } from '@bitten/contracts';
import { BBentoGrid, BIcon, BMediaTile, BPinPad, BPressButton, BToggle, t } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { api } from '../lib/api';

const emit = defineEmits<{
  back: [];
  open: [asset: AssetDto];
}>();

const status = ref<VaultStatusDto>({ configured: false, unlocked: false });
const items = ref<AssetDto[]>([]);
const error = ref('');
const busy = ref(false);

// Setup state
const setupPin = ref('');
const setupRecovery = ref('');
const acknowledged = ref(false);
const canSetup = computed(
  () => acknowledged.value && /^\d{4}$/.test(setupPin.value) && /^\d{6}$/.test(setupRecovery.value) && !busy.value,
);

// Unlock state
const pinInput = ref('');
const showReset = ref(false);
const resetRecovery = ref('');
const resetNewPin = ref('');

// Check recovery state
const checkRecoveryInput = ref('');
const checkResult = ref<'ok' | 'fail' | ''>('');

async function refresh() {
  error.value = '';
  status.value = await api.vaultStatus();
  if (status.value.unlocked) {
    items.value = await api.assets('vault');
  } else {
    items.value = [];
  }
}

async function submitSetup() {
  if (!canSetup.value) return;
  busy.value = true;
  error.value = '';
  try {
    await api.vaultSetup({ pin: setupPin.value, recovery: setupRecovery.value, acknowledged: true });
    setupPin.value = '';
    setupRecovery.value = '';
    acknowledged.value = false;
    await refresh();
  } catch (e) {
    error.value = e instanceof Error ? e.message : t('error.internal.default');
  } finally {
    busy.value = false;
  }
}

async function submitUnlock() {
  if (!/^\d{4}$/.test(pinInput.value) || busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await api.vaultUnlock({ pin: pinInput.value });
    pinInput.value = '';
    await refresh();
  } catch (e) {
    pinInput.value = '';
    error.value = e instanceof Error ? e.message : t('error.vault.wrongPin');
    status.value = await api.vaultStatus();
  } finally {
    busy.value = false;
  }
}

async function submitLock() {
  busy.value = true;
  try {
    await api.vaultLock();
    await refresh();
  } finally {
    busy.value = false;
  }
}

async function submitResetPin() {
  if (!/^\d{6}$/.test(resetRecovery.value) || !/^\d{4}$/.test(resetNewPin.value)) return;
  busy.value = true;
  error.value = '';
  try {
    await api.vaultResetPin({ recovery: resetRecovery.value, pin: resetNewPin.value });
    resetRecovery.value = '';
    resetNewPin.value = '';
    showReset.value = false;
    await refresh();
  } catch (e) {
    error.value = e instanceof Error ? e.message : t('error.vault.wrongRecovery');
  } finally {
    busy.value = false;
  }
}

async function submitCheckRecovery() {
  if (!/^\d{6}$/.test(checkRecoveryInput.value)) return;
  const res = await api.vaultCheckRecovery({ recovery: checkRecoveryInput.value });
  checkResult.value = res.ok ? 'ok' : 'fail';
}

async function unvaultOne(id: string) {
  await api.unvault([id]);
  items.value = items.value.filter((a) => a.id !== id);
}

onMounted(() => void refresh());
</script>

<template>
  <section class="vault-view">
    <header class="vault-head">
      <BPressButton :label="t('common.action.back')" @click="emit('back')"><BIcon name="back" /></BPressButton>
      <h1>{{ t('vault.title.default') }}</h1>
      <BPressButton v-if="status.unlocked" :label="t('vault.lock.action')" @click="submitLock">
        {{ t('vault.lock.action') }}
      </BPressButton>
    </header>

    <p v-if="error" class="vault-error" role="alert">{{ error }}</p>

    <!-- 1. Setup -->
    <div v-if="!status.configured" class="vault-card">
      <h2>{{ t('vault.setup.title') }}</h2>
      <BPinPad v-model="setupPin" :label="t('vault.setup.pinLabel')" :length="4" :disabled="busy" />
      <BPinPad v-model="setupRecovery" :label="t('vault.setup.recoveryLabel')" :length="6" :disabled="busy" />
      <p class="vault-warning">{{ t('vault.setup.warning') }}</p>
      <div class="vault-check">
        <BToggle v-model="acknowledged" :label="t('vault.setup.acknowledge')" :disabled="busy" />
        <!-- BToggle 라벨은 읽기용(aria)이라 보이는 문구는 따로 둔다. 화면 읽기에는 한 번만 -->
        <span aria-hidden="true">{{ t('vault.setup.acknowledge') }}</span>
      </div>
      <BPressButton variant="primary" :disabled="!canSetup" :loading="busy" @click="submitSetup">
        {{ t('vault.setup.submit') }}
      </BPressButton>
    </div>

    <!-- 2. Locked: Keypad or Recovery Reset -->
    <div v-else-if="!status.unlocked" class="vault-card">
      <template v-if="!showReset">
        <h2>{{ t('vault.unlock.title') }}</h2>
        <BPinPad
          v-model="pinInput"
          :label="t('vault.unlock.title')"
          :length="4"
          :disabled="busy"
          @complete="submitUnlock"
        />
        <BPressButton @click="showReset = true">{{ t('vault.unlock.forgot') }}</BPressButton>
      </template>

      <div v-else class="vault-reset">
        <h2>{{ t('vault.recovery.resetTitle') }}</h2>
        <BPinPad v-model="resetRecovery" :label="t('vault.setup.recoveryLabel')" :length="6" :disabled="busy" />
        <BPinPad v-model="resetNewPin" :label="t('vault.recovery.newPinLabel')" :length="4" :disabled="busy" />
        <div class="vault-actions">
          <BPressButton
            variant="primary"
            :disabled="busy || !/^\d{6}$/.test(resetRecovery) || !/^\d{4}$/.test(resetNewPin)"
            @click="submitResetPin"
          >
            {{ t('vault.recovery.resetSubmit') }}
          </BPressButton>
          <BPressButton @click="showReset = false">{{ t('common.action.cancel') }}</BPressButton>
        </div>
      </div>
    </div>

    <!-- 3. Unlocked: List & Recovery Check -->
    <div v-else class="vault-unlocked">
      <p class="vault-warning-inline">{{ t('vault.setup.warning') }}</p>

      <div class="vault-check-recovery">
        <span>{{ t('vault.recovery.checkTitle') }}</span>
        <BPinPad v-model="checkRecoveryInput" :label="t('vault.recovery.checkTitle')" :length="6" />
        <BPressButton :disabled="!/^\d{6}$/.test(checkRecoveryInput)" @click="submitCheckRecovery">
          {{ t('vault.recovery.checkSubmit') }}
        </BPressButton>
        <span v-if="checkResult === 'ok'" class="check-ok">{{ t('vault.recovery.checkOk') }}</span>
        <span v-else-if="checkResult === 'fail'" class="check-fail">{{ t('vault.recovery.checkFail') }}</span>
      </div>

      <p v-if="items.length === 0" class="vault-empty">{{ t('vault.empty.default') }}</p>
      <BBentoGrid v-else photos>
        <BMediaTile
          v-for="item in items"
          :key="item.id"
          :span="1"
          :ratio="1"
          :src="api.fileUrl(item.id)"
          :alt="item.prompt"
          @select="emit('open', item)"
        >
          <BPressButton class="vault-unvault" @click.stop="unvaultOne(item.id)">
            {{ t('vault.unvault.action') }}
          </BPressButton>
        </BMediaTile>
      </BBentoGrid>
    </div>
  </section>
</template>

<style scoped>
.vault-view { padding: 16px; max-width: 720px; margin: 0 auto; }
.vault-head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.vault-head h1 { margin: 0; font-size: var(--fs-title); flex: 1; }
.vault-error { color: var(--danger); margin-bottom: 12px; }
.vault-card { display: flex; flex-direction: column; gap: 16px; max-width: 360px; margin: 24px auto; }
.vault-warning { font-size: var(--fs-body); color: var(--warning); margin: 0; }
.vault-warning-inline { font-size: var(--fs-footnote); opacity: 0.75; margin: 0 0 12px; }
.vault-check { display: flex; align-items: center; gap: 8px; font-size: var(--fs-body); }
.vault-reset { display: flex; flex-direction: column; gap: 16px; }
.vault-actions { display: flex; gap: 8px; }
.vault-check-recovery { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; margin-bottom: 16px; font-size: var(--fs-footnote); }
.check-ok { color: var(--success); }
.check-fail { color: var(--danger); }
</style>
