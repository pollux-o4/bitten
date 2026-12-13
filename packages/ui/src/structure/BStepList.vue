<script setup lang="ts">
import { computed } from 'vue';
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';
import type { Step } from './BStepper.vue';

/**
 * Structure: 단계 체크리스트 카드(설정 안내). 머리에 제목·진행(끝난 수/전체, 칸 막대), 몸에 세로 단계.
 * 상태 낱말은 BStepper와 같다(done·current·next). 지금 단계는 줄 전체를 강조하고 설명·동작(슬롯 `step.id`)을 편다.
 * 끝난 단계는 체크로 접고(keep에 든 단계는 되돌릴 동작을 남김), 뒤 단계는 흐리게 둔다. #footer는 카드 바닥 한 줄 안내.
 */
const props = defineProps<{
  steps: readonly Step[];
  title: string;
  icon?: IconName;
  /** 끝난 뒤에도 동작을 남길 단계(설정 스위치처럼 되돌릴 수 있는 것). */
  keep?: readonly string[];
}>();
const doneCount = computed(() => props.steps.filter((s) => s.state === 'done').length);
const open = (s: Step) => s.state === 'current' || (s.state === 'done' && !!props.keep?.includes(s.id));
</script>
<template>
  <section class="sl">
    <header class="sl__head">
      <BIcon v-if="icon" :name="icon" :size="18" />
      <h2 class="sl__title">{{ title }}</h2>
      <span class="sl__count" aria-hidden="true">{{ doneCount }}/{{ steps.length }}</span>
      <span class="sl__bar" aria-hidden="true">
        <i v-for="s in steps" :key="s.id" :class="s.state" />
      </span>
    </header>
    <ol class="sl__steps" :aria-label="title">
      <li
        v-for="(s, i) in steps"
        :key="s.id"
        class="step"
        :class="s.state"
        :aria-current="s.state === 'current' ? 'step' : undefined"
      >
        <span class="mark" aria-hidden="true">
          <BIcon v-if="s.state === 'done'" name="check" :size="12" />
          <template v-else>{{ i + 1 }}</template>
        </span>
        <div class="body">
          <span class="name">{{ s.label }}</span>
          <span v-if="s.note && s.state !== 'next'" class="note">{{ s.note }}</span>
          <div v-if="open(s) && $slots[s.id]" class="action"><slot :name="s.id" /></div>
        </div>
      </li>
    </ol>
    <footer v-if="$slots.footer" class="sl__foot"><slot name="footer" /></footer>
  </section>
</template>
<style scoped>
.sl{container-type:inline-size;border:1px solid var(--tile-edge);background:var(--tile);border-radius:var(--r-tile);box-shadow:var(--tile-shadow);overflow:hidden;min-width:0}
.b-tile .sl{margin-block:var(--gap-tile)}
.sl__head{display:flex;align-items:center;gap:10px;padding:16px 20px;border-bottom:1px solid var(--tile-edge);color:var(--ink-muted)}
.sl__title{margin:0;flex:1;font-size:var(--fs-footnote);font-weight:600;color:var(--ink)}
.sl__count{font-size:var(--fs-caption);font-weight:600;font-variant-numeric:tabular-nums}
.sl__bar{display:flex;gap:3px}
.sl__bar i{width:16px;height:4px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--ink) 12%,transparent);transition:background-color var(--dur-base) ease}
.sl__bar i.done{background:var(--tint)}
.sl__bar i.current{background:color-mix(in srgb,var(--tint) 40%,transparent)}
.sl__foot{padding:14px 20px;border-top:1px solid var(--tile-edge);font-size:var(--fs-footnote);color:var(--ink-muted);background:color-mix(in srgb,var(--ink) 3%,transparent)}
.sl__steps{list-style:none;margin:0;padding:8px}
.step{position:relative;display:grid;grid-template-columns:24px minmax(0,1fr);gap:14px;padding:12px;border-radius:calc(var(--r-tile) - 10px);color:var(--ink-muted);transition:background-color var(--dur-base) ease,color var(--dur-base) ease}
/* 단계 사이 세로 선: 표시 아래에서 다음 표시까지. 끝난 단계 아래는 강조색 */
.step:not(:last-child)::after{content:'';position:absolute;left:23px;top:40px;bottom:-8px;width:2px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--ink) 12%,transparent)}
.step.done:not(:last-child)::after{background:var(--tint)}
.mark{width:24px;height:24px;display:grid;place-items:center;border-radius:var(--r-pill);font-size:var(--fs-caption);font-weight:600;font-variant-numeric:tabular-nums;background:color-mix(in srgb,var(--ink) 8%,transparent);position:relative;z-index:1;transition:background-color var(--dur-base) ease,color var(--dur-base) ease}
.done .mark,.current .mark{background:var(--tint);color:var(--on-tint)}
.body{min-width:0;display:grid;gap:4px;align-self:center}
.name{font-size:var(--fs-body);font-weight:600;line-height:1.35;text-wrap:pretty}
.note{font-size:var(--fs-footnote);line-height:1.4;text-wrap:pretty}
.current{background:color-mix(in srgb,var(--tint) 8%,transparent);color:var(--ink)}
.current .note{color:var(--ink-muted)}
.done .name{font-weight:500}
.next{opacity:.55}
.next .name{font-weight:500}
.action{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:8px}
/* 좁은 칸(폰 320px 타일 안): 바깥 여백을 줄여 단계 동작 단추가 한 줄에 들어갈 폭을 만든다 */
@container (max-width:280px){.sl__steps{padding:4px}.step{gap:10px;padding:8px}.step:not(:last-child)::after{left:19px;top:36px}}
@media (prefers-reduced-motion:reduce){.step,.mark,.sl__bar i{transition:none}}
</style>
