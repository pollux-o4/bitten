<script setup lang="ts">
import type { AssetDto, VaultStatusDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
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

async function pressDigit(d: string) {
  if (busy.value || pinInput.value.length >= 4) return;
  pinInput.value += d;
  if (pinInput.value.length === 4) {
    await submitUnlock();
  }
}

function backspace() {
  if (busy.value) return;
  pinInput.value = pinInput.value.slice(0, -1);
}

async function submitUnlock() {
  if (!/^\d{4}$/.test(pinInput.value)) return;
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
      <button type="button" class="vault-btn" @click="emit('back')">←</button>
      <h1>{{ t('vault.title') }}</h1>
      <button v-if="status.unlocked" type="button" class="vault-btn" @click="submitLock">
        {{ t('vault.lock.action') }}
      </button>
    </header>

    <p v-if="error" class="vault-error" role="alert">{{ error }}</p>

    <!-- 1. Setup -->
    <form v-if="!status.configured" class="vault-card" @submit.prevent="submitSetup">
      <h2>{{ t('vault.setup.title') }}</h2>
      <label class="vault-field">
        <span>{{ t('vault.setup.pinLabel') }}</span>
        <input v-model="setupPin" type="password" inputmode="numeric" maxlength="4" pattern="\d{4}" required />
      </label>
      <label class="vault-field">
        <span>{{ t('vault.setup.recoveryLabel') }}</span>
        <input v-model="setupRecovery" type="password" inputmode="numeric" maxlength="6" pattern="\d{6}" required />
      </label>
      <p class="vault-warning">{{ t('vault.setup.warning') }}</p>
      <label class="vault-check">
        <input v-model="acknowledged" type="checkbox" />
        <span>{{ t('vault.setup.acknowledge') }}</span>
      </label>
      <button type="submit" class="vault-btn primary" :disabled="!canSetup">{{ t('vault.setup.submit') }}</button>
    </form>

    <!-- 2. Locked: Keypad or Recovery Reset -->
    <div v-else-if="!status.unlocked" class="vault-card">
      <template v-if="!showReset">
        <h2>{{ t('vault.unlock.title') }}</h2>
        <div class="pin-dots" aria-label="PIN">
          <span v-for="i in 4" :key="i" class="pin-dot" :class="{ filled: pinInput.length >= i }" />
        </div>
        <div class="keypad">
          <button v-for="d in ['1','2','3','4','5','6','7','8','9']" :key="d" type="button" class="key" @click="pressDigit(d)">
            {{ d }}
          </button>
          <span />
          <button type="button" class="key" @click="pressDigit('0')">0</button>
          <button type="button" class="key" @click="backspace">⌫</button>
        </div>
        <button type="button" class="vault-btn" @click="showReset = true">{{ t('vault.unlock.forgot') }}</button>
      </template>

      <form v-else class="vault-reset" @submit.prevent="submitResetPin">
        <h2>{{ t('vault.recovery.resetTitle') }}</h2>
        <label class="vault-field">
          <span>{{ t('vault.setup.recoveryLabel') }}</span>
          <input v-model="resetRecovery" type="password" inputmode="numeric" maxlength="6" pattern="\d{6}" required />
        </label>
        <label class="vault-field">
          <span>{{ t('vault.recovery.newPinLabel') }}</span>
          <input v-model="resetNewPin" type="password" inputmode="numeric" maxlength="4" pattern="\d{4}" required />
        </label>
        <div class="vault-actions">
          <button type="submit" class="vault-btn primary">{{ t('vault.recovery.resetSubmit') }}</button>
          <button type="button" class="vault-btn" @click="showReset = false">{{ t('common.action.cancel') }}</button>
        </div>
      </form>
    </div>

    <!-- 3. Unlocked: List & Recovery Check -->
    <div v-else class="vault-unlocked">
      <p class="vault-warning-inline">{{ t('vault.setup.warning') }}</p>

      <form class="vault-check-recovery" @submit.prevent="submitCheckRecovery">
        <span>{{ t('vault.recovery.checkTitle') }}</span>
        <input v-model="checkRecoveryInput" type="password" inputmode="numeric" maxlength="6" pattern="\d{6}" />
        <button type="submit" class="vault-btn">{{ t('vault.recovery.checkSubmit') }}</button>
        <span v-if="checkResult === 'ok'" class="check-ok">{{ t('vault.recovery.checkOk') }}</span>
        <span v-else-if="checkResult === 'fail'" class="check-fail">{{ t('vault.recovery.checkFail') }}</span>
      </form>

      <p v-if="items.length === 0" class="vault-empty">{{ t('vault.empty') }}</p>
      <div v-else class="vault-grid">
        <div v-for="item in items" :key="item.id" class="vault-item">
          <img :src="`/api/assets/${item.id}/file`" :alt="item.id" @click="emit('open', item)" />
          <button type="button" class="vault-btn" @click="unvaultOne(item.id)">{{ t('vault.unvault.action') }}</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.vault-view { padding: 16px; max-width: 720px; margin: 0 auto; }
.vault-head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.vault-head h1 { margin: 0; font-size: 1.25rem; flex: 1; }
.vault-error { color: var(--color-danger, #c62828); margin-bottom: 12px; }
.vault-card { display: flex; flex-direction: column; gap: 12px; max-width: 360px; margin: 24px auto; }
.vault-field { display: flex; flex-direction: column; gap: 4px; }
.vault-field input { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--color-border, #ccc); }
.vault-warning { font-size: 0.9rem; color: var(--color-warning, #b45309); margin: 0; }
.vault-warning-inline { font-size: 0.8rem; opacity: 0.75; margin: 0 0 12px; }
.vault-check { display: flex; align-items: flex-start; gap: 8px; font-size: 0.9rem; }
.pin-dots { display: flex; justify-content: center; gap: 12px; margin: 12px 0; }
.pin-dot { width: 14px; height: 14px; border-radius: 50%; border: 2px solid currentColor; opacity: 0.35; }
.pin-dot.filled { background: currentColor; opacity: 1; }
.keypad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; max-width: 240px; margin: 0 auto; }
.key { min-height: 48px; min-width: 48px; font-size: 1.25rem; border-radius: 12px; border: 1px solid var(--color-border, #ccc); background: transparent; color: inherit; cursor: pointer; }
.vault-check-recovery { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 16px; font-size: 0.85rem; }
.vault-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; }
.vault-item { display: flex; flex-direction: column; gap: 6px; }
.vault-item img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 8px; cursor: pointer; }
</style>
