<script setup lang="ts">
import { BAvatarRing, BFileButton, BIcon, BPressButton, t } from '@bitten/ui';
import { computed } from 'vue';
import type { AvatarChoice, AvatarDraft } from '../lib/avatar-draft';

/** SHARE-009 2: 아바타 칸 한 줄(기본 · 새로 고른 그림 · 등록해 둔 그림 · 내 게시물) + 출처 버튼(갤러리 · 이 기기). */
const props = defineProps<{
  draft: AvatarDraft;
  name: string;
  /** 지금 등록해 둔 그림 주소(있을 때만 칸이 생긴다). */
  own?: string | undefined;
  posts: readonly { id: string; alt: string; src?: string | undefined }[];
}>();
const emit = defineEmits<{ browse: []; reject: [] }>();
const ACCEPT = '.png,.jpg,.jpeg,.webp';
interface Cell {
  key: string;
  label: string;
  src?: string | undefined;
  choice: AvatarChoice;
}
// 새로 고른 그림이 있으면 등록해 둔 그림 자리를 대신한다(한 사람 한 장이라 저장하면 덮어쓴다).
const cells = computed<Cell[]>(() => {
  const fresh = props.draft.fresh.value;
  const own: Cell[] = fresh
    ? [{ key: 'new', label: t('profile.edit.avatarOwn'), src: fresh.src, choice: fresh }]
    : props.own
      ? [{ key: 'own', label: t('profile.edit.avatarOwn'), src: props.own, choice: { kind: 'own' } }]
      : [];
  return [
    { key: 'none', label: t('profile.edit.avatarReset'), choice: { kind: 'none' } },
    ...own,
    ...props.posts.map((p) => ({
      key: p.id,
      label: p.alt || t('profile.edit.avatar'),
      src: p.src,
      choice: { kind: 'post', id: p.id } as const,
    })),
  ];
});
const on = (c: AvatarChoice) => props.draft.is(c.kind, 'id' in c ? c.id : undefined);
</script>
<template>
  <div class="avatar-picks">
    <ul class="picks b-scroll-x">
      <li v-for="c in cells" :key="c.key">
        <BPressButton variant="plain" class="pick" :class="{ on: on(c.choice) }" :label="c.label" :aria-pressed="on(c.choice)" @click="draft.choose(c.choice)">
          <BAvatarRing :name="name" :src="c.src" ring="none" size="lg" />
        </BPressButton>
      </li>
    </ul>
    <div class="sources">
      <BPressButton variant="secondary" @click="emit('browse')"><BIcon name="photos" :size="16" />{{ t('profile.edit.fromGallery') }}</BPressButton>
      <BFileButton variant="secondary" :accept="ACCEPT" :label="t('profile.edit.fromDevice')" @pick="(f) => f[0] && draft.takeFile(f[0])" @reject="emit('reject')"><BIcon name="upload" :size="16" />{{ t('profile.edit.fromDevice') }}</BFileButton>
    </div>
  </div>
</template>
<style scoped>
.avatar-picks{display:flex;flex-direction:column;gap:10px}
.picks{display:flex;gap:12px;margin:0;padding:6px;list-style:none}
.picks>li{flex:none}
.pick{padding:0;min-height:0;border-radius:50%;aspect-ratio:1;outline:2px solid transparent;outline-offset:2px;transition:outline-color var(--dur-fast) var(--ease-out)}
.pick.on{outline-color:var(--tint)}
.sources{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10em),1fr));gap:8px}
</style>
