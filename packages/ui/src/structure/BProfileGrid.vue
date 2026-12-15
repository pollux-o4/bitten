<script setup lang="ts">
import BPressButton from '../control/BPressButton.vue';
import BSensitiveVeil from './BSensitiveVeil.vue';

/**
 * Structure: 프로필 격자(인스타 문법). 3칸 · 4:5 · 2px 틈, 가장자리까지. 누르면 select(id). 비면 #empty.
 */
defineProps<{
  items: readonly { id: string; src?: string | undefined; alt: string; sensitive?: boolean | undefined }[];
}>();
const emit = defineEmits<{ select: [id: string] }>();
</script>
<template>
  <ul v-if="items.length" class="grid">
    <li v-for="p in items" :key="p.id">
      <BPressButton variant="plain" class="cell" :label="p.alt" @click="emit('select', p.id)">
        <BSensitiveVeil v-if="p.src" :on="p.sensitive" compact><img :src="p.src" alt="" draggable="false" loading="lazy" decoding="async" /></BSensitiveVeil>
      </BPressButton>
    </li>
  </ul>
  <slot v-else name="empty" />
</template>
<style scoped>
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;margin:0;padding:0;list-style:none}
.cell{display:block;width:100%;aspect-ratio:4/5;min-height:0;padding:0;border-radius:0;background:var(--media-bg);overflow:hidden}
.cell img{width:100%;height:100%;object-fit:cover;display:block;transition:opacity var(--dur-base) var(--ease-out)}
@media (hover:hover){.cell:hover img{opacity:.86}}
</style>
