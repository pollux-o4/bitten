<script setup lang="ts">
import type { McpStatusDto } from '@bitten/contracts';
import { BIcon, BPressButton, BSegmented, BTile, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { MCP_CLIENTS, type McpClient, type McpWhere, mcpConfig, mcpSeen, TOKEN_SLOT } from '../lib/mcp-guide';

/**
 * MCP-001 안내 화면(그리기만): 연결 상태 한 줄 → 주소(이 PC·원격) 복사 → 쓰는 앱 고르기 → 설정 글 복사.
 * 주소·상태는 McpSettings가 host에서 받아 넘긴다. 토큰 값은 받지 않는다(자리표시만, 3).
 */
const props = defineProps<{
  addresses: Record<McpWhere, string | undefined>;
  status?: McpStatusDto | undefined;
  failed?: boolean;
  now?: number;
}>();
const emit = defineEmits<{ copy: [text: string] }>();

const wheres = [
  { value: 'local' as const, label: t('mcp.guide.local') },
  { value: 'remote' as const, label: t('mcp.guide.remote') },
];
const where = ref<McpWhere>(props.addresses.local ? 'local' : 'remote');
const client = ref<McpClient>('claude-desktop');
const url = computed(() => props.addresses[where.value]);
const config = computed(() => url.value && mcpConfig(client.value, url.value, !!props.status?.tokenSet));
const seen = computed(() => (props.failed ? t('mcp.status.failed') : props.status && mcpSeen(props.status, props.now)));

/** 복사하면 그 단추만 잠깐 "복사됨"(결과 자체로 피드백, UI-012 2). */
const copied = ref<string>();
function copy(key: string, text: string) {
  emit('copy', text);
  copied.value = key;
}
const copyLabel = (key: string) =>
  t(copied.value === key ? 'mcp.guide.copied' : key === 'config' ? 'mcp.guide.copyConfig' : 'mcp.guide.copy');
</script>
<template>
  <BTile :span="4" :label="t('mcp.guide.label')" class="mcp">
    <p v-if="seen" class="mcp__seen" :class="{ 'is-on': status?.lastClient, 'is-failed': failed }" role="status">
      <BIcon :name="failed ? 'alert' : status?.lastClient ? 'check' : 'cloud'" :size="18" /><span>{{ seen }}</span>
    </p>
    <section class="mcp__part" :aria-label="t('mcp.guide.address')">
      <BSegmented v-model="where" even :label="t('mcp.guide.address')" :options="wheres" />
      <div v-if="url" class="mcp__row">
        <code class="mcp__code mcp__code--line">{{ url }}</code>
        <BPressButton variant="secondary" @click="copy('url', url)">{{ copyLabel('url') }}</BPressButton>
      </div>
      <p v-else class="b-meta">{{ t(where === 'local' ? 'mcp.guide.localNone' : 'mcp.guide.remoteNone') }}</p>
    </section>
    <section v-if="config" class="mcp__part" :aria-label="t('mcp.guide.config')">
      <BSegmented v-model="client" :label="t('mcp.guide.client')" :options="MCP_CLIENTS" />
      <!-- 할 일은 복사 하나: 단추를 앞에, 긴 설정 글은 펼쳐 볼 때만(점진 공개). -->
      <div class="mcp__row">
        <p v-if="config.includes(TOKEN_SLOT)" class="b-meta mcp__note">{{ t('mcp.guide.tokenNote') }}</p>
        <BPressButton variant="secondary" @click="copy('config', config)">{{ copyLabel('config') }}</BPressButton>
      </div>
      <details class="mcp__more">
        <summary class="mcp__summary"><BIcon name="chevron" :size="16" class="mcp__chev" />{{ t('mcp.guide.preview') }}</summary>
        <pre class="mcp__code">{{ config }}</pre>
      </details>
    </section>
  </BTile>
</template>
<style scoped>
.mcp,.mcp__part{display:grid;gap:var(--gap-tile)}
.mcp__part{gap:10px}
.mcp__seen{margin:0;display:flex;align-items:center;gap:8px;font-size:var(--fs-body);color:var(--ink-muted)}
.mcp__seen.is-on{color:var(--success)}
.mcp__seen.is-failed{color:var(--danger)}
.mcp__row{display:flex;align-items:center;justify-content:space-between;gap:8px 12px;flex-wrap:wrap}
.mcp__note{flex:1 1 20ch;margin:0}
.mcp__code{margin:0;padding:12px;border-radius:var(--r-control);background:color-mix(in srgb,var(--ink) 7%,transparent);font:500 var(--fs-footnote)/1.5 var(--font-mono);white-space:pre-wrap;overflow-wrap:anywhere}
.mcp__more{display:grid;gap:10px}
.mcp__summary{display:flex;align-items:center;gap:6px;min-height:44px;cursor:pointer;list-style:none;font-size:var(--fs-body);color:var(--ink-muted)}
.mcp__summary::-webkit-details-marker{display:none}
.mcp__chev{transition:transform var(--dur-fast) var(--ease-out)}
.mcp__more[open] .mcp__chev{transform:rotate(90deg)}
.mcp__more[open] > .mcp__code{margin-top:4px}
.mcp__code--line{flex:1 1 24ch;min-width:0;padding:8px 12px}
</style>
