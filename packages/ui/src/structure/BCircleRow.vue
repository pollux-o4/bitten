<script setup lang="ts">
import { t } from '../copy';
import BAvatarRing from './BAvatarRing.vue';

/** Structure: 피드 맨 위 서클 줄. 사람마다 큰 링과 이름, 넘치면 가로로 민다. ring은 BAvatarRing과 같다. */
defineProps<{ people: { key: string; name: string; ring?: 'new' | 'seen' | 'live' }[] }>();
</script>
<template>
  <ul class="row b-scroll-x" :aria-label="t('feed.circle.label')">
    <li v-for="p in people" :key="p.key" class="who">
      <BAvatarRing :name="p.name" :ring="p.ring ?? 'new'" size="lg" />
      <span class="name">{{ p.name }}</span>
    </li>
  </ul>
</template>
<style scoped>
.row{display:flex;gap:14px;margin:0;padding:4px 12px 14px;list-style:none;border-bottom:1px solid var(--tile-edge)}
.who{flex:none;width:68px;display:flex;flex-direction:column;align-items:center;gap:6px}
.name{max-width:100%;font-size:var(--fs-caption);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
</style>
