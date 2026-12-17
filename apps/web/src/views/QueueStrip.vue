<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BIcon, BPressButton, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { progressText, statusText } from '../lib/format';
import { useGen } from '../lib/gen-port';
import { isStopping, stopJob } from '../lib/job-stop';
import { summarizeQueue } from '../lib/queue';

/**
 * JOB-005: 실행 버튼 바로 위의 대기열 줄. 누르기 전에 "몇 번째로 서는지·누가 돌리는지"를 보이고,
 * 펼치면 줄 선 순서대로 내 작업마다 멈춤. 멈춤 상태는 진행 타일과 같은 job-stop을 쓴다(SSoT). 포트에 cancel이 없으면 보이기만 한다(방장·참여자 모두 연결, JOB-005 8).
 */
const gen = useGen();
const q = computed(() => summarizeQueue(gen.active.value, gen.engines.value));
const lineup = computed(() => q.value.lineup);
const busy = computed(() => q.value.total > 0);
const label = (j: JobDto) => j.prompt.trim() || t('queue.row.mine');
const notice = ref('');
async function stop(ids: readonly string[]) {
  const done = await Promise.all(ids.map((id) => stopJob(id, gen.cancel)));
  notice.value = done.some(Boolean) ? t('queue.notice.canceled') : '';
}
</script>
<template>
  <details class="queue" :class="{ busy }" data-testid="queue-strip" :aria-label="t('queue.strip.title')">
    <summary :aria-disabled="!busy || undefined" @click="!busy && $event.preventDefault()">
      <span class="dot" aria-hidden="true" />
      <span class="head">
        <b v-if="!busy">{{ t('queue.strip.title') }} {{ t('queue.strip.idle') }}</b>
        <b v-else class="turn">{{ t('queue.strip.turn', { n: q.total + 1 }) }}</b>
        <small>{{ !busy ? t('queue.strip.empty') : q.outside ? t('queue.strip.mixed', { mine: lineup.length, outside: q.outside }) : t('queue.strip.summary', { n: lineup.length }) }}</small>
      </span>
      <BIcon v-if="busy" class="chev" name="chevron" :size="16" />
    </summary>
    <ol v-if="busy" class="list b-scroll-y">
      <li v-for="j in lineup" :key="j.id" class="row" :class="j.status">
        <span class="mark" aria-hidden="true" />
        <span class="what"><b>{{ label(j) }}</b><small>{{ statusText[j.status] }} · {{ progressText(j, gen.engineLabel(j.engine)) }}</small></span>
        <BPressButton v-if="gen.cancel" variant="plain" type="button" :loading="isStopping(j.id)" :label="t('queue.action.label', { what: label(j) })" @click="stop([j.id])">
          {{ isStopping(j.id) ? t('queue.action.canceling') : t('queue.action.cancel') }}
        </BPressButton>
      </li>
      <li v-if="q.outside" class="row outside">
        <BIcon class="mark-icon" name="monitor" :size="14" />
        <span class="what"><b>{{ t('queue.row.outside', { n: q.outside }) }}</b></span>
      </li>
      <li v-if="gen.cancel && lineup.length > 1" class="all">
        <BPressButton variant="plain" type="button" @click="stop(lineup.map((j) => j.id))">{{ t('queue.action.all') }}</BPressButton>
      </li>
    </ol>
    <p class="b-sr" role="status">{{ notice }}</p>
  </details>
</template>
<style scoped>
/* 모바일 먼저: 결정에 필요한 "몇 번째"를 굵게 한 줄, 내역은 아래 작은 줄. 어떤 폭에서도 두 줄을 넘지 않는다. */
.queue{border-radius:var(--r-control);background:color-mix(in srgb,var(--ink) 4%,transparent);font-size:var(--fs-footnote);min-width:0}
summary{list-style:none;display:flex;align-items:center;gap:10px;min-height:var(--touch);padding:6px 12px;cursor:pointer;border-radius:inherit;-webkit-tap-highlight-color:transparent}
summary::-webkit-details-marker{display:none}
summary[aria-disabled]{cursor:default}
summary:focus-visible{outline:2px solid var(--tint);outline-offset:2px}
.head{flex:1;min-width:0;display:grid}
.head b,.head small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.head b{font-weight:600}
.head small{color:var(--ink-muted);font-variant-numeric:tabular-nums}
.turn{color:var(--tint);font-variant-numeric:tabular-nums}
.chev{flex:none;color:var(--ink-muted);transform:rotate(90deg);transition:transform var(--dur-fast) var(--ease-out)}
.queue[open] .chev{transform:rotate(-90deg)}
.dot{width:8px;height:8px;flex:none;border-radius:50%;background:var(--ink-muted);opacity:.5}
.busy .dot{background:var(--tint);opacity:1;animation:breathe 1.6s ease-in-out infinite}
@keyframes breathe{50%{opacity:.35}}
.list{list-style:none;margin:0;padding:0 6px 6px;display:grid;gap:2px;max-height:min(50vh,320px)}
.row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:10px;min-height:var(--touch);padding:4px 4px 4px 10px;border-radius:var(--r-control)}
.row.running{background:color-mix(in srgb,var(--tint) 10%,transparent)}
.mark{width:6px;height:6px;border-radius:50%;background:var(--ink-muted);opacity:.5}
.running .mark{background:var(--tint);opacity:1}
.mark-icon{color:var(--ink-muted)}
.what{min-width:0;display:grid}
.what b,.what small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.what b{font-weight:600}
.what small{color:var(--ink-muted);font-variant-numeric:tabular-nums}
.outside{color:var(--ink-muted)}
.all{display:flex;justify-content:flex-end}
.b-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;margin:0}
@media (prefers-reduced-motion:reduce){.busy .dot{animation:none}.chev{transition:none}}
</style>
