<script setup lang="ts">
import { t } from '../copy';
import BAvatarRing from './BAvatarRing.vue';

/**
 * Structure: 프로필 머리(인스타 문법). 왼쪽 큰 아바타, 오른쪽 이름 · 「게시물 N」 · 소개. 아래 #actions(편집·저장함 등).
 * 팔로워 수는 두지 않는다: 서클은 모두가 서로를 본다(SHARE-009).
 */
defineProps<{
  name: string;
  src?: string | undefined;
  bio?: string | undefined;
  posts: number;
  badge?: string | undefined;
  editable?: boolean | undefined;
}>();
const emit = defineEmits<{ edit: [] }>();
</script>
<template>
  <header class="head">
    <div class="top">
      <button v-if="editable" type="button" class="avatar-btn" :aria-label="t('profile.head.editAvatar')" @click="emit('edit')">
        <BAvatarRing :name="name" :src="src" ring="none" size="xl" />
      </button>
      <BAvatarRing v-else :name="name" :src="src" ring="none" size="xl" />
      <div class="who">
        <h2 class="name"><span>{{ name }}</span><span v-if="badge" class="badge">{{ badge }}</span></h2>
        <p class="stat"><span>{{ t('profile.head.posts') }}</span> <b>{{ posts }}</b></p>
      </div>
    </div>
    <p v-if="bio" class="bio">{{ bio }}</p>
    <button v-else-if="editable" type="button" class="bio-nudge" @click="emit('edit')">{{ t('profile.head.addBio') }}</button>
    <div v-if="$slots.actions" class="acts"><slot name="actions" /></div>
  </header>
</template>
<style scoped>
.head{display:flex;flex-direction:column;gap:12px;padding:16px 16px 12px}
.top{display:flex;align-items:center;gap:20px;min-width:0}
.avatar-btn{position:relative;flex:none;padding:0;border:0;background:none;border-radius:50%;aspect-ratio:1;cursor:pointer;transition:transform var(--dur-fast) var(--ease-out),opacity var(--dur-fast) ease}
.avatar-btn:active{transform:scale(0.96)}
.avatar-btn:focus-visible{outline:2px solid var(--tint);outline-offset:3px}
@media (hover: hover) and (pointer: fine){.avatar-btn:hover{opacity:0.88}}
.who{min-width:0;display:flex;flex-direction:column;gap:6px}
.name{margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:var(--fs-title);font-weight:700;line-height:var(--lh-tight);overflow-wrap:anywhere}
.badge{flex:none;padding:2px 8px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--tint) 14%,transparent);color:var(--tint-ink);font-size:var(--fs-footnote);font-weight:600}
.stat{margin:0;font-size:var(--fs-caption);color:var(--ink-muted)}
.stat b{color:var(--ink);font-weight:700;font-variant-numeric:tabular-nums}
.bio{margin:0;font-size:var(--fs-caption);line-height:1.45;white-space:pre-line;overflow-wrap:anywhere}
.bio-nudge{align-self:flex-start;margin:0;padding:2px 0;border:0;background:none;color:var(--ink-muted);font:inherit;font-size:var(--fs-caption);cursor:pointer;transition:color var(--dur-fast) ease}
@media (hover: hover) and (pointer: fine){.bio-nudge:hover{color:var(--ink)}}
.bio-nudge:focus-visible{outline:2px solid var(--tint);outline-offset:2px;border-radius:var(--r-photo)}
.acts{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:8px}
@media (prefers-reduced-motion: reduce){.avatar-btn{transition:opacity var(--dur-fast) ease}.avatar-btn:active{transform:none}}
</style>
