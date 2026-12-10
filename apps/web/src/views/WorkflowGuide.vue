<script setup lang="ts">
import { BIcon } from '@bitten/ui';
import type { WorkflowNote } from '../lib/workflowNotes';

/**
 * WF-002 워크플로 안내: 작성자가 그래프에 남긴 노트(사용법·모델 받는 곳·주의)를 읽기 좋은 글로 보여준다.
 * 지도에서는 확대해야 보이므로, 값 바로 옆에서 읽게 한다. 링크는 새 창으로 연다.
 */
defineProps<{ notes: readonly WorkflowNote[] }>();
</script>
<template>
  <div class="guide">
    <article v-for="n in notes" :key="n.id" class="note">
      <h3 class="note__title"><BIcon name="quill" :size="15" />{{ n.title }}</h3>
      <template v-for="(b, i) in n.blocks" :key="i">
        <pre v-if="b.kind === 'code'" class="code b-scroll-x">{{ b.parts[0]?.text }}</pre>
        <component :is="b.kind === 'h' ? 'h4' : 'p'" v-else :class="b.kind">
          <template v-for="(p, j) in b.parts" :key="j">
            <a v-if="p.href" :href="p.href" target="_blank" rel="noopener noreferrer">{{ p.text }}</a>
            <strong v-else-if="p.strong">{{ p.text }}</strong>
            <template v-else>{{ p.text }}</template>
          </template>
        </component>
      </template>
    </article>
  </div>
</template>
<style scoped>
.guide{display:grid;gap:0}
.note{display:grid;gap:8px;padding:4px 0 16px}
.note+.note{padding-top:16px;border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.note__title{display:flex;align-items:center;gap:6px;margin:0 0 2px;font-size:var(--fs-footnote);font-weight:600;letter-spacing:.02em;color:var(--ink-muted)}
.h{margin:6px 0 0;font-size:var(--fs-body);font-weight:650;color:var(--ink);text-wrap:balance}
.p,.li{margin:0;color:var(--ink);line-height:1.6;word-break:keep-all;overflow-wrap:anywhere;max-width:68ch}
.li{position:relative;padding-left:16px}
.li::before{content:'';position:absolute;left:4px;top:.72em;width:5px;height:5px;border-radius:50%;background:var(--tint)}
.code{margin:4px 0;padding:10px 12px;border-radius:var(--r-control);background:color-mix(in srgb,var(--ink) 7%,transparent);font:12px/1.55 var(--font-mono);color:var(--ink);white-space:pre}
a{color:var(--tint);text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}
</style>
