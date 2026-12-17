<script setup lang="ts">
import type {
  EngineInstallFailReasonDto,
  EngineInstallPlanDto,
  EngineInstallStatusDto,
  EngineInstallStepDto,
} from '@bitten/contracts';
import { BPressButton, BTile, BToggle, t } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { engineInstallApi } from '../../lib/engine-install-api';

const emit = defineEmits<{ done: [] }>();
const POLL_MS = 500;

const plan = ref<EngineInstallPlanDto>();
const status = ref<EngineInstallStatusDto>({ state: 'idle' });
const consented = ref(false);
const dir = ref('comfyui');
const requestError = ref('');
let timer: ReturnType<typeof setTimeout> | undefined;

const running = computed(() => status.value.state === 'running');
const canStart = computed(() => !!plan.value?.source && consented.value && !running.value && dir.value.trim() !== '');

const gpuLine = computed(() => {
  const gpu = plan.value?.gpu;
  if (!gpu) return '';
  return gpu.vramGiB !== undefined
    ? t('engine.install.gpuVram', { vendor: gpu.vendor, vram: gpu.vramGiB })
    : t('engine.install.gpu', { vendor: gpu.vendor });
});

const STEP_KEY = {
  consent: 'engineInstall.step.consent',
  download: 'engineInstall.step.download',
  verify: 'engineInstall.step.verify',
  extract: 'engineInstall.step.extract',
  register: 'engineInstall.step.register',
  done: 'engineInstall.step.done',
  failed: 'engineInstall.step.failed',
} as const;

const FAIL_KEY = {
  no_consent: 'engineInstall.fail.noConsent',
  no_space: 'engineInstall.fail.noSpace',
  hash_mismatch: 'engineInstall.fail.hashMismatch',
  download_failed: 'engineInstall.fail.downloadFailed',
  extract_failed: 'engineInstall.fail.extractFailed',
} as const;

function stepText(step: EngineInstallStepDto | undefined): string {
  return t(STEP_KEY[step ?? 'consent']);
}

function errorText(reason: EngineInstallFailReasonDto | undefined): string {
  return t(reason ? FAIL_KEY[reason] : 'engineInstall.fail.unknown');
}

function stopPoll() {
  if (timer !== undefined) {
    clearTimeout(timer);
    timer = undefined;
  }
}

async function pollOnce() {
  try {
    const next = await engineInstallApi.status();
    status.value = next;
    if (next.state === 'done') emit('done');
    if (next.state === 'running' && timer !== undefined) timer = setTimeout(() => void pollOnce(), POLL_MS);
    else stopPoll();
  } catch {
    stopPoll();
    requestError.value = t('engineInstall.fail.unknown');
  }
}

async function startInstall() {
  if (!canStart.value) return;
  requestError.value = '';
  try {
    status.value = await engineInstallApi.start(dir.value.trim(), consented.value);
    stopPoll();
    // 응답을 받은 뒤 다음 조회를 잡아 느린 응답끼리 겹치지 않게 한다.
    timer = setTimeout(() => void pollOnce(), POLL_MS);
  } catch {
    requestError.value = t('engineInstall.fail.unknown');
  }
}

onMounted(async () => {
  try {
    plan.value = await engineInstallApi.plan();
  } catch {
    requestError.value = t('engineInstall.fail.unknown');
  }
});

onUnmounted(stopPoll);
</script>
<template>
  <BTile :span="4" :label="t('engine.install.title')">
    <div v-if="plan" class="install-box">
      <p class="note">{{ gpuLine }}</p>
      <p class="note">{{ t('engine.install.route', { route: plan.gpu.route }) }}</p>
      <p v-if="!plan.source" class="note">{{ t('engine.install.noSource') }}</p>
      <template v-else>
        <label class="consent">
          <BToggle v-model="consented" :label="t('engine.install.consent')" :disabled="running" />
          <span>{{ t('engine.install.consent') }}</span>
        </label>
        <div class="b-row">
          <BPressButton variant="primary" type="button" :loading="running" :disabled="!canStart" @click="startInstall">
            {{ t('engine.install.start') }}
          </BPressButton>
        </div>
      </template>
    </div>
    <p v-if="running" class="note">{{ t('engine.install.running', { step: stepText(status.step) }) }}</p>
    <p v-else-if="status.state === 'done'" class="note">{{ t('engine.install.done') }}</p>
    <p v-else-if="status.state === 'failed'" class="note err">
      {{ errorText(status.result && !status.result.ok ? status.result.reason : undefined) }}
    </p>
    <p v-if="requestError" class="note err">{{ requestError }}</p>
  </BTile>
</template>
<style scoped>
.install-box{display:grid;gap:8px;margin-top:6px}
.consent{display:flex;align-items:center;gap:8px;font-size:var(--fs-footnote)}
.err{color:var(--danger)}
</style>
