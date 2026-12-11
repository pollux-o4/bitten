<script setup lang="ts">
import { computed, ref } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import { blocks } from './chat-text';

/** Structure: 채팅 답 한 칸: 글은 말풍선 없이 바탕 위 잉크로, 코드 블록은 복사·홈에서 쓰기를 단 카드로. */
const props = defineProps<{ text: string; live?: boolean }>();
const emit = defineEmits<{ use: [prompt: string] }>();
const parts = computed(() => blocks(props.text));
const copied = ref<number>();
async function copy(i: number, text: string) {
  await navigator.clipboard?.writeText(text).catch(() => undefined);
  copied.value = i;
  setTimeout(() => (copied.value = copied.value === i ? undefined : copied.value), 1400);
}
</script>
<template>
  <div class="reply" :class="{ live }">
    <template v-for="(b, i) in parts" :key="i">
      <p v-if="b.kind === 'p'"><template v-for="(s, j) in b.spans" :key="j"><strong v-if="s.kind === 'bold'">{{ s.text }}</strong><code v-else-if="s.kind === 'code'">{{ s.text }}</code><template v-else>{{ s.text }}</template></template></p>
      <h3 v-else-if="b.kind === 'h'"><template v-for="(s, j) in b.spans" :key="j">{{ s.text }}</template></h3>
      <component :is="b.ordered ? 'ol' : 'ul'" v-else-if="b.kind === 'list'">
        <li v-for="(item, k) in b.items" :key="k"><template v-for="(s, j) in item" :key="j"><strong v-if="s.kind === 'bold'">{{ s.text }}</strong><code v-else-if="s.kind === 'code'">{{ s.text }}</code><template v-else>{{ s.text }}</template></template></li>
      </component>
      <figure v-else class="snip">
        <pre><code>{{ b.text }}</code></pre>
        <figcaption v-if="!b.open">
          <button type="button" class="chip" @click="copy(i, b.text)"><BIcon :name="copied === i ? 'check' : 'copy'" :size="15" />{{ copied === i ? t('assist.action.copied') : t('assist.action.copy') }}</button>
          <button type="button" class="chip use" @click="emit('use', b.text)"><BIcon name="sparkles" :size="15" />{{ t('assist.action.usePrompt') }}</button>
        </figcaption>
      </figure>
    </template>
  </div>
</template>
<style scoped>
.reply{font-size:var(--fs-body);line-height:1.6;color:var(--ink);overflow-wrap:anywhere}
.reply > *{margin:0 0 .7em}
.reply > :last-child{margin-bottom:0}
.reply h3{font-size:var(--fs-headline);font-weight:700;letter-spacing:var(--track-tight);margin-top:.9em}
.reply ul,.reply ol{padding-left:1.3em}
.reply ul{list-style:disc}
.reply li{margin:.25em 0}
.reply li::marker{color:var(--ink-muted)}
.reply strong{font-weight:650}
.reply :not(pre) > code{font-family:var(--font-mono);font-size:var(--fs-footnote);padding:.1em .38em;border-radius:var(--r-photo);background:color-mix(in srgb,var(--ink) 7%,transparent)}
/* 스트리밍 중 끝에 깜박이는 붓끝 하나. */
.reply.live > :last-child::after{content:"";display:inline-block;width:.5em;height:.5em;margin-left:.3em;border-radius:50%;background:var(--tint);vertical-align:.08em;animation:caret var(--dur-loop) ease-in-out infinite}
@keyframes caret{50%{opacity:.25;transform:scale(.7)}}
.snip{border-radius:var(--r-control);background:color-mix(in srgb,var(--ink) 5%,transparent);border:1px solid color-mix(in srgb,var(--ink) 8%,transparent);overflow:hidden}
.snip pre{margin:0;padding:12px 14px;font-family:var(--font-mono);font-size:var(--fs-footnote);line-height:1.55;white-space:pre-wrap;word-break:break-word}
.snip figcaption{display:flex;justify-content:flex-end;gap:4px;padding:4px 6px 6px;border-top:1px solid color-mix(in srgb,var(--ink) 7%,transparent)}
.chip{display:inline-flex;align-items:center;gap:6px;min-height:var(--touch);padding:0 12px;border:0;border-radius:var(--r-pill);background:none;color:var(--ink-muted);font:inherit;font-size:var(--fs-footnote);font-weight:600;cursor:pointer;transition:background-color var(--dur-fast) ease,color var(--dur-fast) ease}
@media (hover:hover) and (pointer:fine){.chip:hover{background:color-mix(in srgb,var(--ink) 7%,transparent);color:var(--ink)}}
.chip.use{color:var(--tint-ink)}
.chip:focus-visible{outline:2px solid var(--tint);outline-offset:1px}
@media (prefers-reduced-motion:reduce){.reply.live > :last-child::after{animation:none}}
</style>
