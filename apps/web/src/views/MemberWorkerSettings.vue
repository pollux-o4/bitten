<script setup lang="ts">
import type { MemberWorkerDto } from '@bitten/contracts';
import { BError, BPressButton, BTile, BToggle, BWell, t } from '@bitten/ui';
import { onMounted, ref } from 'vue';
import { memberWorkerApi } from '../lib/link-api';
import { canSubmitMemberWorker } from '../lib/link-view';

const workers = ref<MemberWorkerDto[]>([]);
const code = ref('');
const agreed = ref(false);
const busy = ref(false);
const error = ref('');

async function load() {
  try {
    workers.value = await memberWorkerApi.list();
  } catch {
    workers.value = [];
  }
}

async function submit() {
  if (!canSubmitMemberWorker(code.value, agreed.value)) return;
  busy.value = true;
  error.value = '';
  try {
    const added = await memberWorkerApi.offer({ code: code.value.trim(), acknowledged: true });
    workers.value = [added, ...workers.value];
    code.value = '';
    agreed.value = false;
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

async function remove(id: string) {
  busy.value = true;
  error.value = '';
  try {
    await memberWorkerApi.remove(id);
    workers.value = workers.value.filter((w) => w.id !== id);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>
<template>
  <BTile :span="4" :label="t('member.worker.title')" data-testid="member-worker-panel">
    <form class="b-form" @submit.prevent="submit">
      <BWell v-model="code" :label="t('member.worker.code')" :rows="1" :placeholder="t('member.worker.placeholder')" autocapitalize="off" autocomplete="off" spellcheck="false" data-testid="member-worker-code" @enter="submit" />
      <p class="b-meta" data-testid="member-worker-terms">{{ t('member.worker.terms') }}</p>
      <BToggle v-model="agreed" :label="t('member.worker.agree')" data-testid="member-worker-agree" />
      <BPressButton
        variant="primary"
        type="submit"
        :disabled="!canSubmitMemberWorker(code, agreed)"
        :loading="busy"
        data-testid="member-worker-submit"
      >
        {{ t('member.worker.submit') }}
      </BPressButton>
      <BError :text="error" />
    </form>
    <ul v-if="workers.length" class="list" data-testid="member-worker-list">
      <li v-for="w in workers" :key="w.id" class="row">
        <span>{{ t(w.status === 'active' ? 'member.worker.active' : 'member.worker.pending') }}</span>
        <BPressButton variant="plain" type="button" :disabled="busy" @click="remove(w.id)">
          {{ t('member.worker.remove') }}
        </BPressButton>
      </li>
    </ul>
  </BTile>
</template>
<style scoped>
.list{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:6px}
.row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:var(--fs-footnote)}
</style>
