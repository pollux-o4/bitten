<script setup lang="ts">
import { ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import './glass.css';
import { useModal } from './modal';

/**
 * Surface: 되돌릴 수 없는 동작 확인(iOS 액션 시트). 좁은 화면은 아래에서 올라와 엄지가 닿고 넓은 화면은 가운데에 뜨며(<Transition name="v-sheet">: 바탕은 페이드, 카드만 움직임),
 * 무엇이 어떻게 되는지(title·body)를 버튼 바로 위에 둔다. 위험 버튼이 위, 취소가 아래(가장 닿기 쉬운 자리).
 * 첫 포커스는 취소: 실수로 Enter를 눌러도 지워지지 않는다.
 */
defineProps<{ title: string; body?: string; action: string; cancel: string; busy?: boolean }>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
const root = ref<HTMLElement>();
const cancelBtn = ref<{ $el: HTMLElement }>();
useModal(root, { close: () => emit('cancel'), initialFocus: () => cancelBtn.value?.$el });
</script>
<template>
  <div class="scrim" @click.self="emit('cancel')">
    <section ref="root" class="b-modal-sheet confirm glass" role="alertdialog" aria-modal="true" :aria-label="title">
      <p class="title">{{ title }}</p>
      <p v-if="body" class="body">{{ body }}</p>
      <BPressButton variant="danger" class="act" :loading="busy" @click="emit('confirm')">{{ action }}</BPressButton>
      <BPressButton ref="cancelBtn" variant="secondary" class="act" @click="emit('cancel')">{{ cancel }}</BPressButton>
    </section>
  </div>
</template>
<style scoped>
.scrim{position:fixed;inset:0;z-index:30;display:flex;align-items:flex-end;justify-content:center;background:color-mix(in srgb,var(--media-bg) 40%,transparent);padding:0 12px calc(12px + env(safe-area-inset-bottom))}
.confirm{width:100%;max-width:420px;display:grid;gap:10px;padding:20px 16px 16px;border-radius:var(--r-sheet);text-align:center}
.title{margin:0;font-weight:700;font-size:var(--fs-body)}
.body{margin:0 0 6px;color:var(--ink-muted);font-size:var(--fs-footnote)}
/* 어두운 바탕이 비쳐 탁해지지 않게: 결정 카드는 불투명하게. */
.confirm.glass{background:var(--canvas)}
.act{width:100%}
@media (min-width:720px){.scrim{align-items:center;padding-bottom:12px}}
</style>
