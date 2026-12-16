<script setup lang="ts">
import type { NoteBlock, NotePart } from '../lib/workflowNotes';

/**
 * WF-002 노트 본문 한 곳: 안내 패널과 지도 노트 노드가 같은 글로 보인다(ComfyUI MarkdownNote처럼).
 * v-html 없이 조각으로 그려 스크립트를 막는다. 링크는 새 창.
 */
defineProps<{ blocks: readonly NoteBlock[] }>();
const cellKey = (row: readonly NotePart[][], j: number) => `${j}:${row[j]?.[0]?.text ?? ''}`;
</script>
<template>
  <div class="note-blocks">
    <template v-for="(b, i) in blocks" :key="i">
      <div v-if="b.kind === 'table'" class="table b-scroll-x">
        <table>
          <tbody>
            <tr v-for="(row, r) in b.rows" :key="r">
              <component :is="b.head && r === 0 ? 'th' : 'td'" v-for="(cell, j) in row" :key="cellKey(row, j)">
                <template v-for="(p, k) in cell" :key="k">
                  <a v-if="p.href" :href="p.href" target="_blank" rel="noopener noreferrer">{{ p.text }}</a>
                  <strong v-else-if="p.strong">{{ p.text }}</strong>
                  <code v-else-if="p.code">{{ p.text }}</code>
                  <template v-else>{{ p.text }}</template>
                </template>
              </component>
            </tr>
          </tbody>
        </table>
      </div>
      <pre v-else-if="b.kind === 'code'" class="code b-scroll-x">{{ b.parts[0]?.text }}</pre>
      <component :is="b.kind === 'h' ? 'h4' : 'p'" v-else :class="b.kind">
        <template v-for="(p, k) in b.parts" :key="k">
          <a v-if="p.href" :href="p.href" target="_blank" rel="noopener noreferrer">{{ p.text }}</a>
          <strong v-else-if="p.strong">{{ p.text }}</strong>
          <code v-else-if="p.code">{{ p.text }}</code>
          <template v-else>{{ p.text }}</template>
        </template>
      </component>
    </template>
  </div>
</template>
<style scoped>
.note-blocks{display:grid;grid-auto-rows:max-content;gap:8px;min-width:0}
.h{margin:6px 0 0;font-size:var(--fs-body);font-weight:650;color:var(--ink);text-wrap:balance}
.note-blocks>.h:first-child{margin-top:0}
.p,.li{margin:0;color:var(--ink);line-height:1.6;word-break:keep-all;overflow-wrap:anywhere;max-width:68ch}
.li{position:relative;padding-left:16px}
.li::before{content:'';position:absolute;left:4px;top:.72em;width:5px;height:5px;border-radius:50%;background:var(--tint)}
.code{margin:0;padding:10px 12px;border-radius:var(--r-control);background:color-mix(in srgb,var(--ink) 7%,transparent);font:.92em/1.55 var(--font-mono);color:var(--ink);white-space:pre}
code{padding:1px 5px;border-radius:var(--r-control);background:color-mix(in srgb,var(--ink) 9%,transparent);font:.9em var(--font-mono)}
.table{min-width:0}
table{border-collapse:collapse;font-size:var(--fs-footnote);font-variant-numeric:tabular-nums;color:var(--ink)}
th,td{padding:5px 10px;border:1px solid color-mix(in srgb,var(--ink) 14%,transparent);text-align:left;white-space:nowrap;vertical-align:top}
th{font-weight:600;background:color-mix(in srgb,var(--ink) 6%,transparent)}
tbody tr:nth-child(even) td{background:color-mix(in srgb,var(--ink) 3%,transparent)}
a{color:var(--tint);text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}
</style>
