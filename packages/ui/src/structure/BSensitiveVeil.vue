<script setup lang="ts">
import { ref, watch } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';

/**
 * Structure: 민감한 콘텐츠 가림막(SHARE-006 5a). on이면 감싼 그림을 흐리게 가리고 「보기」로 드러낸다.
 * 드러냄은 이 자리에서만(기억하지 않음), 드러낸 뒤 오른쪽 아래 단추로 다시 가린다. compact = 격자 칸: 표시만 두고 누름은 칸에 넘긴다(열면 자세히 화면이 가린다).
 */
const props = defineProps<{ on?: boolean | undefined; compact?: boolean }>();
const shown = ref(false);
watch(
  () => props.on,
  () => {
    shown.value = false;
  },
);
</script>
<template>
  <div class="veil" :class="{ hide: on && !shown }">
    <slot />
    <div v-if="on && !shown" class="cover" :class="{ compact }" :role="compact ? 'img' : undefined" :aria-label="compact ? t('gallery.shared.sensitiveNote') : undefined">
      <BIcon name="eye" :size="compact ? 18 : 24" />
      <template v-if="!compact">
        <p class="note">{{ t('gallery.shared.sensitiveNote') }}</p>
        <BPressButton variant="secondary" @click.stop="shown = true">{{ t('gallery.shared.sensitiveShow') }}</BPressButton>
      </template>
    </div>
    <BPressButton v-else-if="on && !compact" variant="plain" shape="round" class="rehide" :label="t('gallery.shared.sensitiveHide')" @click.stop="shown = false"><BIcon name="hide" :size="18" /></BPressButton>
  </div>
</template>
<style scoped>
.veil{position:relative;display:block;width:100%;height:100%}
.hide{overflow:hidden}
.hide > :deep(:not(.cover)){filter:blur(28px);transform:scale(1.08)}
.cover{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:10px;padding:16px;background:color-mix(in srgb,var(--p-black) 35%,transparent);color:var(--on-tint);text-align:center}
.cover.compact{pointer-events:none}
.veil > .rehide{position:absolute;right:10px;bottom:10px;background:color-mix(in srgb,var(--p-black) 45%,transparent);color:var(--on-tint)}
.note{margin:0;font-weight:600}
</style>
