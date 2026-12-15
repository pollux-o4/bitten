<script setup lang="ts">
import BPressButton from '../control/BPressButton.vue';
import BAvatarRing from './BAvatarRing.vue';

/**
 * 사람 줄 목록: 대화(SHARE-011 3)·활동(SHARE-012 5)이 같이 쓴다. 아바타·이름·한 줄 글·시각,
 * 안 읽은 줄은 굵게 + 점, thumb가 있으면 오른쪽에 그 그림.
 */
defineProps<{
  threads: readonly {
    key: string;
    name: string;
    src?: string | undefined;
    last: string;
    when: string;
    unread: number;
    thumb?: string | undefined;
  }[];
}>();
const emit = defineEmits<{ open: [key: string] }>();
</script>
<template>
  <ul v-if="threads.length" class="threads">
    <li v-for="th in threads" :key="th.key">
      <BPressButton variant="plain" class="row" :class="{ new: th.unread > 0 }" @click="emit('open', th.key)">
        <BAvatarRing :name="th.name" :src="th.src" ring="none" size="lg" />
        <span class="txt">
          <span class="name">{{ th.name }}</span>
          <span class="last"><span class="text">{{ th.last }}</span><span v-if="th.when" class="when">· {{ th.when }}</span></span>
        </span>
        <span v-if="th.unread" class="dot" aria-hidden="true" />
        <img v-if="th.thumb" class="thumb" :src="th.thumb" alt="" loading="lazy" />
      </BPressButton>
    </li>
  </ul>
  <slot v-else name="empty" />
</template>
<style scoped>
.threads{margin:0;padding:0;list-style:none}
.row{width:100%;min-height:72px;padding:8px 16px;border:0;border-radius:0;justify-content:flex-start;gap:12px;font-weight:400;text-align:left}
.txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;line-height:var(--lh-tight)}
.name{font-size:var(--fs-body);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.last{display:flex;gap:4px;min-width:0;color:var(--ink-muted);font-size:var(--fs-caption)}
.text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.when{flex:none}
.new .name,.new .text{font-weight:650;color:var(--ink)}
.thumb{flex:none;width:44px;height:44px;border-radius:var(--r-photo);object-fit:cover}
.dot{flex:none;width:8px;height:8px;border-radius:50%;background:var(--tint)}
</style>
