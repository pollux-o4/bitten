<script setup lang="ts">
import type { LinkDto, LinkInviteResultDto } from '@bitten/contracts';
import { BError, BPressButton, BTile, BToggle, BWell, t } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { linkApi } from '../../lib/link-api';
import { brokenLinkNotice, formatSafetyNumber, inviteMinutesLeft } from '../../lib/link-view';
import { loadLinkedWorkflows } from '../../lib/store/links';
import ConnectionRow from './ConnectionRow.vue';

const props = defineProps<{ initialLinks?: readonly LinkDto[] }>();
const links = ref<LinkDto[]>(props.initialLinks ? [...props.initialLinks] : []);
const invite = ref<LinkInviteResultDto>();
const joinCode = ref('');
const busy = ref(false);
const error = ref('');

const pendingIn = computed(() => links.value.filter((l) => l.status === 'pending-in'));
const connected = computed(() => links.value.filter((l) => l.status !== 'pending-in'));
const inviteMinLeft = computed(() => (invite.value ? inviteMinutesLeft(invite.value.expiresAt) : 0));

function rowState(link: LinkDto): 'up' | 'down' | 'unknown' {
  if (link.status === 'broken') return 'down';
  return link.status === 'active' ? 'up' : 'unknown';
}

function usageLine(link: LinkDto): string {
  if (link.status === 'pending-out') return t('link.status.pendingOut');
  const max = link.quota.maxRuns !== undefined ? String(link.quota.maxRuns) : t('link.meta.unlimited');
  return t('link.meta.usage', { runs: link.runs, max });
}

async function reload() {
  if (props.initialLinks) return;
  try {
    links.value = await linkApi.list();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

async function makeInvite() {
  busy.value = true;
  error.value = '';
  try {
    invite.value = await linkApi.createInvite();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

async function submitJoin() {
  const code = joinCode.value.trim();
  if (!code) return;
  busy.value = true;
  error.value = '';
  try {
    const added = await linkApi.join(code);
    links.value = [added, ...links.value.filter((l) => l.id !== added.id)];
    joinCode.value = '';
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

async function approve(id: string) {
  busy.value = true;
  error.value = '';
  try {
    const next = await linkApi.approve(id);
    links.value = links.value.map((l) => (l.id === id ? next : l));
    void loadLinkedWorkflows(true);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

async function toggleMembers(link: LinkDto, on: boolean) {
  busy.value = true;
  error.value = '';
  try {
    const next = await linkApi.patch(link.id, { membersMayUse: on });
    links.value = links.value.map((l) => (l.id === link.id ? next : l));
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
    await linkApi.remove(id);
    void loadLinkedWorkflows(true);
    links.value = links.value.filter((l) => l.id !== id);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

onMounted(reload);
</script>
<template>
  <BTile :span="4" :label="t('link.invite.title')">
    <div class="b-form">
      <BPressButton variant="primary" type="button" :loading="busy" data-testid="link-invite-btn" @click="makeInvite">
        {{ t('link.invite.create') }}
      </BPressButton>
      <div v-if="invite" class="code-box" data-testid="link-invite-box">
        <code class="code">{{ invite.code }}</code>
        <span class="b-meta">{{ t('link.invite.left', { min: inviteMinLeft }) }}</span>
      </div>
    </div>
  </BTile>

  <BTile :span="4" :label="t('link.join.title')">
    <form class="b-form" @submit.prevent="submitJoin">
      <BWell v-model="joinCode" :label="t('link.join.title')" :rows="1" :placeholder="t('link.join.placeholder')" autocapitalize="off" autocomplete="off" spellcheck="false" data-testid="link-join-input" @enter="submitJoin" />
      <BPressButton variant="secondary" type="submit" :disabled="!joinCode.trim()" :loading="busy" data-testid="link-join-btn">
        {{ t('link.join.submit') }}
      </BPressButton>
    </form>
  </BTile>

  <BTile v-if="pendingIn.length" :span="4" :label="t('link.pending.title')">
    <ul class="rows" data-testid="link-pending-list">
      <li v-for="l in pendingIn" :key="l.id" class="pending">
        <span class="pending__name">{{ l.name }}</span>
        <!-- 안전 번호는 줄이지 않고 다 보인다: 상대와 소리 내어 맞춰 보는 값 -->
        <span class="code">{{ t('link.pending.safety', { num: formatSafetyNumber(l.safetyNumber) }) }}</span>
        <div class="pending__acts">
          <BPressButton variant="primary" type="button" :disabled="busy" data-testid="link-approve-btn" @click="approve(l.id)">
            {{ t('link.pending.approve') }}
          </BPressButton>
          <BPressButton variant="plain" type="button" :disabled="busy" @click="remove(l.id)">
            {{ t('link.pending.reject') }}
          </BPressButton>
        </div>
      </li>
    </ul>
  </BTile>

  <BTile :span="4" :label="t('link.list.title')">
    <p v-if="!connected.length" class="b-meta">{{ t('link.list.empty') }}</p>
    <ul v-else class="rows" data-testid="link-connected-list">
      <ConnectionRow
        v-for="l in connected"
        :key="l.id"
        :name="l.name"
        :url="usageLine(l)"
        :state="rowState(l)"
        :error="brokenLinkNotice(l)"
      >
        <BToggle
          v-if="l.status === 'active'"
          :model-value="l.membersMayUse"
          :label="t('link.option.membersMayUse')"
          @update:model-value="(v: boolean) => toggleMembers(l, v)"
        />
        <BPressButton variant="plain" type="button" :disabled="busy" @click="remove(l.id)">
          {{ t('link.action.disconnect') }}
        </BPressButton>
      </ConnectionRow>
    </ul>
    <BError :text="error" />
  </BTile>
</template>
<style scoped>
.rows{list-style:none;margin:0;padding:0;display:grid}
.code-box{display:grid;gap:4px;padding:10px;border-radius:var(--r-control);background:color-mix(in srgb,var(--ink) 5%,transparent)}
.code{font-family:var(--font-mono);font-size:var(--fs-footnote);word-break:break-all}
.pending{display:grid;gap:6px;padding-block:6px}
.pending__name{font-weight:600}
.pending__acts{display:flex;flex-wrap:wrap;gap:8px}
</style>
