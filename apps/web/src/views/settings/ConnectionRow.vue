<script setup lang="ts">
import { BIcon, t } from '@bitten/ui';

/** 연결 하나의 줄: 앞(상태 점 또는 고르기 단추) · 이름과 주소 · 뒤(동작). 아래에 그 줄의 오류를 보인다. */
defineProps<{ name?: string; url: string; state?: 'up' | 'down' | 'unknown'; error?: string | undefined }>();
/** 상태는 점 색만으로 알리지 않는다(DESIGN.md: 색 + 다른 단서). */
const STATE_TEXT = {
  up: 'settings.engine.up',
  down: 'settings.engine.down',
  unknown: 'settings.engine.unknown',
} as const;
</script>
<template>
  <li class="connection" :class="{ dotted: state }">
    <div class="item-row">
      <slot name="lead"><span v-if="state" class="dot" :class="state" aria-hidden="true" /></slot>
      <div class="item-info">
        <span v-if="name" class="item-name">{{ name }}</span>
        <span class="item-url"><template v-if="state">{{ t(STATE_TEXT[state]) }} · </template>{{ url }}</span>
      </div>
      <div class="tail"><slot /></div>
    </div>
    <p v-if="error" class="b-err inline-err" role="alert"><BIcon name="alert" :size="16" />{{ error }}</p>
  </li>
</template>
<style scoped>
.connection{display:grid;gap:6px;container-type:inline-size;padding-block:4px}
/* 애플 묶음 목록처럼 줄 사이는 머리선 하나. 간격 대신 선이 줄을 나눈다. */
.connection+.connection{border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.item-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-height:var(--touch)}
.item-info{display:flex;flex-direction:column;gap:2px;flex:1 1 0;min-width:120px}
.item-name{font-size:var(--fs-body);font-weight:600}
.item-url{color:var(--ink-muted);font-size:var(--fs-footnote);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tail{display:flex;gap:4px;margin-left:auto;flex:none}
.tail:empty{display:none}
.inline-err{margin:0 0 4px 18px}
.dot{width:8px;height:8px;flex:none;border-radius:50%;background:color-mix(in srgb,var(--ink) 25%,transparent)}
.dot.up{background:var(--success);box-shadow:0 0 0 3px color-mix(in srgb,var(--success) 18%,transparent)}
.dot.down{background:var(--danger);box-shadow:0 0 0 3px color-mix(in srgb,var(--danger) 18%,transparent)}
</style>
