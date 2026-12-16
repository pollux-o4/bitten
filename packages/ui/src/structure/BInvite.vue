<script setup lang="ts">
import { computed } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';

/**
 * Structure: 초대 한 장(SHARE-014). 손님이 따라 할 순서대로 링크마다 QR·주소·복사를 한 칸씩.
 * QR 모듈은 부르는 쪽이 계산해 넘긴다(ui는 그리기만). 휴대폰에서 찍기 쉽게 어두운 모듈·밝은 바탕은 테마와 무관하게 고정.
 */
export interface InviteItem {
  id: string;
  label: string;
  note?: string;
  url: string;
  /** QR 모듈(행 우선, true = 검정). */
  modules: readonly (readonly boolean[])[];
}
const props = defineProps<{ items: readonly InviteItem[]; note?: string }>();
const emit = defineEmits<{ copy: [text: string]; copyAll: [] }>();

/** 모듈 하나 = 1×1 사각형. 이어진 가로 칸을 한 획으로 묶어 경로를 줄인다. O(모듈 수). */
const path = (m: InviteItem['modules']) =>
  m
    .map((row, y) => {
      let d = '';
      for (let x = 0; x < row.length; x++) {
        if (!row[x]) continue;
        const start = x;
        while (row[x + 1]) x++;
        d += `M${start} ${y}h${x - start + 1}v1h-${x - start + 1}z`;
      }
      return d;
    })
    .join('');
const qrs = computed(() => props.items.map((i) => ({ ...i, d: path(i.modules), size: i.modules.length })));
</script>
<template>
  <section class="iv" :aria-label="t('share.invite.title')">
    <ol class="iv__list">
      <li v-for="(it, n) in qrs" :key="it.id" class="iv__item" :data-invite="it.id">
        <div class="iv__qr">
          <svg :viewBox="`-2 -2 ${it.size + 4} ${it.size + 4}`" role="img" :aria-label="t('share.invite.qr', { label: it.label })" shape-rendering="crispEdges">
            <rect x="-2" y="-2" :width="it.size + 4" :height="it.size + 4" class="iv__bg" />
            <path :d="it.d" class="iv__fg" />
          </svg>
        </div>
        <div class="iv__text">
          <p class="iv__label"><span v-if="qrs.length > 1" class="iv__n">{{ n + 1 }}</span>{{ it.label }}</p>
          <p v-if="it.note" class="iv__note">{{ it.note }}</p>
          <p class="iv__url">{{ it.url }}</p>
          <BPressButton variant="secondary" @click="emit('copy', it.url)">{{ t('share.invite.copy') }}</BPressButton>
        </div>
      </li>
    </ol>
    <div class="iv__foot">
      <BPressButton v-if="qrs.length > 1" variant="primary" @click="emit('copyAll')">{{ t('share.invite.copyAll') }}</BPressButton>
      <span v-if="note" class="iv__note">{{ note }}</span>
    </div>
  </section>
</template>
<style scoped>
.iv{display:grid;gap:var(--gap-tile)}
.iv__list{list-style:none;margin:0;padding:0;display:grid;gap:var(--gap-tile);grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}
.iv__item{display:grid;grid-template-columns:112px minmax(0,1fr);gap:16px;align-items:start;padding:16px;border-radius:calc(var(--r-tile) - 8px);background:var(--field)}
.iv__qr{border-radius:var(--r-photo);overflow:hidden;line-height:0}
.iv__qr svg{width:112px;height:112px}
.iv__bg{fill:var(--p-white)}
.iv__fg{fill:var(--p-black)}
.iv__text{display:grid;gap:6px;justify-items:start;min-width:0}
.iv__label{margin:0;font-size:var(--fs-body);font-weight:600;display:flex;align-items:center;gap:8px}
.iv__n{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:var(--tint);color:var(--on-tint);font-size:var(--fs-footnote);font-weight:700;flex:none}
.iv__note{margin:0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.5;word-break:keep-all;text-wrap:pretty}
.iv__url{margin:0;max-width:100%;font-size:var(--fs-footnote);color:var(--ink-muted);overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.iv__foot{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
</style>
