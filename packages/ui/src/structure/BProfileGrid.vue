<script setup lang="ts">
import { reactive } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import BIcon from '../icons/BIcon.vue';
import BSensitiveVeil from './BSensitiveVeil.vue';

/**
 * Structure: 프로필 격자(인스타 문법). 3칸 · 4:5 · 2px 틈, 가장자리까지. 누르면 select(id). 비면 #empty.
 * 그림을 못 받은 칸(지워진 글 등)은 빈 그림 자리 대신 표식과 goneLabel을 보이고 gone(id)을 한 번 알린다.
 */
defineProps<{
  items: readonly { id: string; src?: string | undefined; alt: string; sensitive?: boolean | undefined }[];
  goneLabel?: string | undefined;
}>();
const emit = defineEmits<{ select: [id: string]; gone: [id: string] }>();
const gone = reactive(new Set<string>());
const lost = (id: string) => {
  if (gone.has(id)) return;
  gone.add(id);
  emit('gone', id);
};
</script>
<template>
  <ul v-if="items.length" class="grid">
    <li v-for="p in items" :key="p.id">
      <BPressButton variant="plain" class="cell" :label="gone.has(p.id) && goneLabel ? goneLabel : p.alt" @click="emit('select', p.id)">
        <span v-if="gone.has(p.id)" class="gone"><BIcon name="photos" :size="20" /><small v-if="goneLabel">{{ goneLabel }}</small></span>
        <BSensitiveVeil v-else-if="p.src" :on="p.sensitive" compact><img :src="p.src" alt="" draggable="false" loading="lazy" decoding="async" @error="lost(p.id)" /></BSensitiveVeil>
      </BPressButton>
    </li>
  </ul>
  <slot v-else name="empty" />
</template>
<style scoped>
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;margin:0;padding:0;list-style:none}
.cell{display:block;width:100%;aspect-ratio:4/5;min-height:0;padding:0;border-radius:0;background:var(--media-bg);overflow:hidden}
.cell img{width:100%;height:100%;object-fit:cover;display:block;transition:opacity var(--dur-base) var(--ease-out)}
.gone{background:color-mix(in srgb,var(--ink) 7%,transparent);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;height:100%;padding:8px;color:var(--ink-muted);text-align:center}
.gone small{max-width:100%;overflow:hidden;text-overflow:ellipsis;font-size:var(--fs-caption);line-height:1.3}
@media (hover:hover){.cell:hover img{opacity:.86}}
</style>
