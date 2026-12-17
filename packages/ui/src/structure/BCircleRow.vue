<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BAvatarRing from './BAvatarRing.vue';

/** Structure: 피드 맨 위 서클 줄. 사람마다 큰 링과 이름, 누르면 select(그 사람 프로필). me는 맨 앞 내 칸(「+」 표시, 링 없음). ring을 안 주면 링 없음(새 글 신호는 부르는 쪽이 정한다). 넘치면 가로로 민다. */
defineProps<{
  people: {
    key: string;
    name: string;
    src?: string | undefined;
    me?: boolean;
    ring?: 'new' | 'seen' | 'live' | 'none';
  }[];
}>();
/** from = 누른 칸(스토리 보기가 거기서 커지며 열린다, SHARE-015). */
const emit = defineEmits<{ select: [key: string, from: HTMLElement | null] }>();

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
      <li v-for="p in people" :key="p.key">
        <BPressButton
          variant="plain"
          class="who"
          v-bind="p.ring === 'new' || p.ring === 'live' ? { label: t('feed.circle.fresh', { name: p.name }) } : {}"
          @click="emit('select', p.key, ($event as MouseEvent).currentTarget as HTMLElement | null)"
        >
          <span class="face">
            <BAvatarRing :name="p.name" :src="p.src" :ring="p.me ? 'none' : (p.ring ?? 'none')" size="lg" />
            <span v-if="p.me" class="plus" aria-hidden="true"><BIcon name="plus" :size="12" /></span>
          </span>
          <span class="name" :class="{ me: p.me }">{{ p.name }}</span>
        </BPressButton>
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
.row>li{flex:none}
.who{width:72px;min-height:0;padding:0;display:flex;flex-direction:column;align-items:center;gap:6px;font-weight:400;color:var(--ink)}
.face{position:relative;display:inline-grid}
/* 사람 원은 투명도 대신 살짝 눌림(UI-006 칸·버튼 누름): 링 색이 흐려지지 않게. */
.who.pb.plain:active:not(:disabled){opacity:1;transform:scale(.96)}
@media (prefers-reduced-motion:reduce){.who.pb.plain:active:not(:disabled){transform:none}}
.face :deep(.ring-none){padding:0}
.face :deep(.ring-none .face){border-width:0}
.plus{position:absolute;z-index:2;right:0;bottom:0;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;background:var(--tint);color:var(--on-tint);border:2px solid var(--canvas);box-sizing:border-box}
.me{color:var(--ink-muted)}
.name{max-width:100%;font-size:var(--fs-caption);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nav{display:none;position:absolute;top:37px;translate:0 -50%;z-index:1}
.prev{left:8px}
.next{right:8px}
.flip{transform:scaleX(-1)}
@media (hover:hover) and (pointer:fine){
  .nav{display:inline-flex}
}
</style>
