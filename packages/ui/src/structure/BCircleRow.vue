<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BAvatarRing from './BAvatarRing.vue';

/** Structure: 피드 맨 위 서클 줄. 사람마다 큰 링과 이름, 넘치면 가로로 민다. ring은 BAvatarRing과 같다. */
defineProps<{ people: { key: string; name: string; ring?: 'new' | 'seen' | 'live' }[] }>();

const rowRef = ref<HTMLUListElement | null>(null);
const canPrev = ref(false);
const canNext = ref(false);
let observer: ResizeObserver | null = null;

function updateScrollState() {
  const el = rowRef.value;
  if (!el) return;
  canPrev.value = el.scrollLeft > 1;
  canNext.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
}

function scrollByPage(direction: -1 | 1) {
  const el = rowRef.value;
  if (!el) return;
  el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' });
}

onMounted(() => {
  const el = rowRef.value;
  if (!el) return;
  updateScrollState();
  el.addEventListener('scroll', updateScrollState, { passive: true });
  observer = new ResizeObserver(updateScrollState);
  observer.observe(el);
});

onBeforeUnmount(() => {
  rowRef.value?.removeEventListener('scroll', updateScrollState);
  observer?.disconnect();
  observer = null;
});
</script>
<template>
  <div class="wrap">
    <ul ref="rowRef" class="row b-scroll-x" :aria-label="t('feed.circle.label')">
      <li v-for="p in people" :key="p.key" class="who">
        <BAvatarRing :name="p.name" :ring="p.ring ?? 'new'" size="lg" />
        <span class="name">{{ p.name }}</span>
      </li>
    </ul>
    <BPressButton
      v-if="canPrev"
      class="nav prev"
      variant="media"
      shape="round"
      :label="t('feed.circle.prev')"
      @click="scrollByPage(-1)"
    >
      <BIcon name="chevron" :size="16" class="flip" />
    </BPressButton>
    <BPressButton
      v-if="canNext"
      class="nav next"
      variant="media"
      shape="round"
      :label="t('feed.circle.next')"
      @click="scrollByPage(1)"
    >
      <BIcon name="chevron" :size="16" />
    </BPressButton>
  </div>
</template>
<style scoped>
.wrap{position:relative}
.row{display:flex;gap:14px;margin:0;padding:4px 12px 14px;list-style:none;border-bottom:1px solid var(--tile-edge)}
.who{flex:none;width:68px;display:flex;flex-direction:column;align-items:center;gap:6px}
.name{max-width:100%;font-size:var(--fs-caption);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nav{display:none;position:absolute;top:37px;transform:translateY(-50%);z-index:1}
.prev{left:8px}
.next{right:8px}
.flip{transform:scaleX(-1)}
@media (hover:hover) and (pointer:fine){
  .nav{display:inline-flex}
}
</style>
