<script setup lang="ts">
import { BEmpty, BIcon, BListGroup, BListRow, BPressButton, BWell, t } from '@bitten/ui';
import { ref } from 'vue';
import { type HostEntry, hostStatus, normalizeHostUrl } from '../lib/host-book';

// HOST-008: 호스트 바꾸기 목록. 지금 호스트는 지우기 숨김, 상태 점은 RunnableDot 색 규칙을 따른다.
const props = defineProps<{
  hosts: readonly HostEntry[];
  currentUrl: string;
  now?: number;
}>();
const emit = defineEmits<{
  select: [url: string];
  rename: [url: string, label: string];
  remove: [url: string];
}>();

const editingUrl = ref<string>();
const draft = ref('');

const STATUS_KEY = {
  live: 'host.book.live',
  seen: 'host.book.seen',
  ended: 'host.book.ended',
} as const;
const isCurrent = (url: string) => normalizeHostUrl(url) === normalizeHostUrl(props.currentUrl);
const statusOf = (h: HostEntry) => hostStatus(h, props.now ?? Date.now());
const metaOf = (h: HostEntry) => {
  const kind = t(h.kind === 'colab' ? 'host.book.kindColab' : 'host.book.kindPc');
  const status = t(STATUS_KEY[statusOf(h)]);
  return isCurrent(h.url) ? `${kind} · ${t('host.book.current')} · ${status}` : `${kind} · ${status}`;
};

function startRename(h: HostEntry) {
  editingUrl.value = h.url;
  draft.value = h.label;
}
function saveRename(url: string) {
  const next = draft.value.trim();
  if (next) emit('rename', url, next);
  editingUrl.value = undefined;
}
</script>
<template>
  <div class="hosts">
    <BListGroup v-if="hosts.length" :title="t('host.book.title')" :count="hosts.length">
      <template v-for="h in hosts" :key="h.url">
        <BListRow
          :title="h.label"
          :meta="metaOf(h)"
          :checked="isCurrent(h.url)"
          @select="!isCurrent(h.url) && emit('select', h.url)"
        >
          <template #actions>
            <span class="hosts__dot" :data-status="statusOf(h)" :title="t(STATUS_KEY[statusOf(h)])" aria-hidden="true" />
            <BPressButton shape="round" variant="plain" :label="t('host.book.rename')" @click.stop="startRename(h)">
              <BIcon name="edit" />
            </BPressButton>
            <BPressButton
              v-if="!isCurrent(h.url)"
              shape="round"
              variant="plain"
              :label="t('host.book.remove')"
              @click.stop="emit('remove', h.url)"
            >
              <BIcon name="close" />
            </BPressButton>
          </template>
        </BListRow>
        <div v-if="editingUrl === h.url" class="hosts__edit">
          <BWell v-model="draft" :label="t('host.book.rename')" :rows="1" @enter="saveRename(h.url)" />
          <BPressButton variant="primary" :disabled="!draft.trim()" @click="saveRename(h.url)">{{ t('host.book.save') }}</BPressButton>
        </div>
      </template>
    </BListGroup>
    <BEmpty v-else icon="chip" size="inline">{{ t('host.book.empty') }}</BEmpty>
  </div>
</template>
<style scoped>
.hosts{display:grid;gap:var(--gap-tile)}
.hosts__dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--ink-muted)}
.hosts__dot[data-status='live']{background:var(--success)}
.hosts__dot[data-status='ended']{background:var(--danger)}
.hosts__edit{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:var(--gap-tile);padding:6px var(--pad-tile)}
</style>
