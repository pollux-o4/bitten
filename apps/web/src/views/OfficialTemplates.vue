<script setup lang="ts">
import type { OfficialWorkflowDto } from '@bitten/contracts';
import { BIcon, BMeter, BPressButton, BSearch, BSegmented, BTile, t } from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import { bytes } from '../lib/format';
import {
  findTemplates,
  isReceived,
  missingOf,
  officialWorkflowId,
  progressOf,
  type Scope,
  type useOfficialTemplates,
} from '../lib/officialTemplates';

/**
 * WF-002 공식 템플릿 찾기(워크플로 탭의 아래 단계 화면, #workflow/templates).
 * 인지 부하를 줄이는 순서: 찾기 칸 → 범위(기본 '바로 실행' = 모델이 다 있어 받자마자 돌릴 수 있는 것) → 결과 30개씩.
 * 한 줄 = 제목 + 한 가지 사실(준비됨 · 받아야 할 모델과 용량 · 받음) + 행동 하나. 라이선스를 모르는 등 빈 정보는 그리지 않는다.
 * 받은 템플릿은 줄 전체가 내 워크플로처럼 열린다. 빠진 모델은 그 줄 아래에서만 받는다.
 */
const props = defineProps<{ official: ReturnType<typeof useOfficialTemplates>; engine: string }>();
const emit = defineEmits<{ back: []; open: [id: string] }>();
const o = props.official;
const PAGE = 30;

const query = ref('');
const scope = ref<Scope>(o.summary.value.ready ? 'ready' : 'all');
const shown = ref(PAGE);
watch([query, scope], () => (shown.value = PAGE));

const hits = computed(() => findTemplates(o.items.value, query.value, scope.value));
const page = computed(() => hits.value.slice(0, shown.value));
const scopes = computed(() => [
  { value: 'ready' as const, label: `${t('official.scope.ready')} ${o.summary.value.ready}` },
  { value: 'all' as const, label: `${t('official.scope.all')} ${o.summary.value.total}` },
]);

/** 줄의 한 가지 사실. 우선순위: 업데이트 > 받음 > 고친 파일 > 모델 상태. */
function fact(i: OfficialWorkflowDto) {
  if (i.state === 'update') return t('official.item.updated');
  if (i.state === 'modified') return t('official.item.modified');
  if (isReceived(i.state)) return t('official.item.received');
  const need = missingOf(i);
  if (!need.models.length) return t('official.item.ready');
  return need.bytes === undefined
    ? t('official.item.needCount', { count: need.models.length })
    : t('official.item.need', { count: need.models.length, size: bytes(need.bytes) });
}
const opens = (i: OfficialWorkflowDto) => i.state === 'current';
</script>
<template>
  <section class="catalog">
    <header class="head">
      <BPressButton shape="round" :label="t('official.page.back')" @click="emit('back')"><BIcon name="chevron" class="flip" :size="20" /></BPressButton>
      <h1 class="title">{{ t('official.page.title') }}</h1>
    </header>

    <div class="tools glass">
      <BSearch v-model="query" :label="t('official.search.label')" :placeholder="t('official.search.placeholder')" />
      <BSegmented v-model="scope" :label="t('official.scope.label')" :options="scopes" />
    </div>

    <p v-if="o.error.value" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ o.error.value }}</p>
    <p v-if="o.modelError.value" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ o.modelError.value }}</p>
    <p v-if="!o.loaded.value" class="b-meta" role="status">{{ t('official.list.loading') }}</p>
    <p v-else-if="!o.items.value.length" class="b-meta">{{ t('official.list.empty') }}</p>
    <p v-else-if="!hits.length" class="b-meta" role="status">
      {{ query.trim() ? t('official.list.none', { query: query.trim() }) : t('official.list.noneReady') }}
    </p>

    <BTile v-if="page.length" :span="4" flush>
    <ul class="rows">
      <li v-for="i in page" :key="i.path" class="row">
        <component :is="opens(i) ? 'button' : 'div'" class="main" :type="opens(i) ? 'button' : undefined"
          @click="opens(i) && emit('open', officialWorkflowId(engine, i.path))">
          <span class="text">
            <b class="name" :title="i.title">{{ i.title }}</b>
            <span class="fact" :data-tone="i.state === 'update' ? 'tint' : undefined">{{ fact(i) }}</span>
          </span>
          <BIcon v-if="opens(i)" name="chevron" :size="16" class="go" />
          <BPressButton v-else :variant="i.state === 'update' ? 'primary' : 'secondary'" :loading="o.isGetting([i.path])"
            :aria-label="`${i.title} ${i.state === 'update' ? t('official.item.update') : t('official.item.get')}`" @click="o.get([i.path])">
            {{ i.state === 'update' ? t('official.item.update') : t('official.item.get') }}
          </BPressButton>
        </component>
        <ul v-if="missingOf(i).models.length" class="models">
          <li v-for="m in missingOf(i).models" :key="`${m.directory}/${m.name}`" class="model">
            <span class="m-name" :title="m.name">{{ m.name }}</span>
            <span v-if="m.size !== undefined" class="m-size">{{ bytes(m.size) }}</span>
            <BMeter v-if="o.downloadOf(m)?.status === 'running'" class="m-meter" :progress="progressOf(o.downloadOf(m)!)" :label="t('official.model.downloading')" />
            <BPressButton v-else-if="m.url && m.directory" variant="secondary" @click="o.download(m)">
              {{ o.downloadOf(m)?.status === 'failed' ? t('official.model.retry') : t('official.model.download') }}
            </BPressButton>
          </li>
        </ul>
      </li>
    </ul>
    </BTile>
    <BPressButton v-if="hits.length > shown" variant="secondary" class="more" @click="shown += PAGE">
      {{ t('official.list.more', { count: Math.min(PAGE, hits.length - shown) }) }}
    </BPressButton>
  </section>
</template>
<style scoped>
.head{display:flex;align-items:center;gap:10px}
.title{flex:1;min-width:0;margin:0}
.flip{transform:rotate(180deg)}
/* 찾기 도구는 목록을 내려도 손 닿는 곳에 남는다(탭 바와 같은 유리 재질, 내용이 아래로 흐른다). */
.tools{position:sticky;top:8px;z-index:3;display:grid;gap:10px;margin:12px 0;padding:10px;border-radius:var(--r-tile)}
.b-err,.b-meta{display:flex;align-items:center;gap:6px;margin:4px 2px}
.rows{list-style:none;margin:0;padding:6px 0}
.row{position:relative}
/* 구분선은 글자 시작점부터(BListRow와 같은 문법). */
.row+.row::before{content:'';position:absolute;top:0;left:var(--pad-tile);right:0;border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.main{display:flex;align-items:center;gap:12px;width:100%;min-height:calc(var(--touch) + 12px);padding:8px 10px 8px var(--pad-tile);border:0;background:none;font:inherit;color:inherit;text-align:left}
button.main{cursor:pointer;transition:background-color var(--dur-fast) ease}
@media (hover:hover){button.main:hover{background:color-mix(in srgb,var(--ink) 4%,transparent)}}
button.main:active{background:color-mix(in srgb,var(--ink) 8%,transparent)}
button.main:focus-visible{outline:2px solid var(--tint);outline-offset:-2px}
.text{flex:1;min-width:0;display:grid;gap:2px}
.name{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fact{font-size:var(--fs-footnote);color:var(--ink-muted)}
.fact[data-tone=tint]{color:var(--tint-ink);font-weight:600}
.go{color:var(--ink-muted);flex:none}
.models{list-style:none;margin:0;padding:0 10px 10px var(--pad-tile);display:grid;gap:6px}
.model{display:flex;align-items:center;gap:10px;font-size:var(--fs-caption);color:var(--ink-muted)}
.m-name{flex:1;min-width:0;font-family:var(--font-mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--ink)}
.m-size{font-variant-numeric:tabular-nums}
.m-meter{width:120px}
.more{display:flex;margin:14px auto 0}
</style>
