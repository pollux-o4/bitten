<script setup lang="ts">
import type { SpaceDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { api } from '../lib/api.ts';

const space = ref<SpaceDto | null>(null);
const busy = ref(false);

async function load() {
  try {
    space.value = await api.space();
  } catch {
    space.value = null;
  }
}

onMounted(load);

function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(1)} GB`;
}

const segments = computed(() => {
  const s = space.value;
  if (!s) return [];
  const total = Math.max(s.total, 1);
  return [
    {
      key: 'library',
      label: t('space.library'),
      bytes: s.parts.library,
      pct: (s.parts.library / total) * 100,
      cls: 'bg-sky-500',
    },
    {
      key: 'trash',
      label: t('space.trash'),
      bytes: s.parts.trash,
      pct: (s.parts.trash / total) * 100,
      cls: 'bg-amber-500',
    },
    {
      key: 'vault',
      label: t('space.vault'),
      bytes: s.parts.vault,
      pct: (s.parts.vault / total) * 100,
      cls: 'bg-violet-500',
    },
    {
      key: 'models',
      label: t('space.models'),
      bytes: s.parts.models,
      pct: (s.parts.models / total) * 100,
      cls: 'bg-emerald-500',
    },
    { key: 'free', label: t('space.free'), bytes: s.free, pct: (s.free / total) * 100, cls: 'bg-neutral-700' },
  ];
});

async function emptyTrash() {
  if (busy.value) return;
  busy.value = true;
  try {
    await api.emptyTrash();
    await load();
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section v-if="space" data-testid="space-bar" class="rounded-lg border border-neutral-800 bg-neutral-900/60 p-4 space-y-3">
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-sm font-medium text-neutral-200">{{ t('space.title') }}</h3>
      <button
        v-if="space.parts.trash > 0"
        type="button"
        data-testid="space-empty-trash"
        :disabled="busy"
        class="text-xs px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 disabled:opacity-50"
        @click="emptyTrash"
      >
        {{ t('space.emptyTrash') }} ({{ fmtBytes(space.parts.trash) }})
      </button>
    </div>

    <div class="flex h-3 w-full overflow-hidden rounded-full bg-neutral-800">
      <div
        v-for="seg in segments"
        :key="seg.key"
        :class="seg.cls"
        :style="{ width: `${Math.max(seg.pct, seg.bytes > 0 ? 1 : 0)}%` }"
        :title="`${seg.label}: ${fmtBytes(seg.bytes)}`"
      />
    </div>

    <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-400">
      <span v-for="seg in segments" :key="seg.key" class="inline-flex items-center gap-1.5">
        <span class="inline-block h-2 w-2 rounded-full" :class="seg.cls" />
        <span>{{ seg.label }} {{ fmtBytes(seg.bytes) }}</span>
      </span>
    </div>
  </section>
</template>
