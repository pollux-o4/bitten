// UI-002
import { computed, type Ref, ref, watch } from 'vue';

const IDLE_POLL_MS = 2_000;
const BUSY = 'input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable="true"]';
const OPEN_LAYER = '[aria-modal="true"], [role="dialog"]';

/** 쓰는 중(입력 칸에 손이 있음)이거나 시트·뷰어·도우미 창이 열려 있으면 끼어들지 않는다. */
export const busyIn = (doc: Pick<Document, 'activeElement' | 'querySelector'>) =>
  Boolean(doc.activeElement?.matches(BUSY) || doc.querySelector(OPEN_LAYER));

interface NoticeDeps {
  ready: Readonly<Ref<boolean>>;
  busy: () => boolean;
}

/** 새 버전 알림: 쉬는 순간에 한 번 뜨고, 뜬 뒤에는 바쁘다고 숨지 않으며, 닫으면 이 화면에서는 다시 뜨지 않는다. */
export function createUpdateNotice({ ready, busy }: NoticeDeps) {
  const raised = ref(false);
  const dismissed = ref(false);
  const look = () => {
    if (ready.value && !dismissed.value && !raised.value && !busy()) raised.value = true;
  };
  let timer: ReturnType<typeof setInterval> | undefined;
  watch(
    () => ready.value && !raised.value && !dismissed.value,
    (waiting) => {
      clearInterval(timer);
      if (!waiting) return;
      look();
      if (!raised.value) timer = setInterval(look, IDLE_POLL_MS);
    },
    { immediate: true },
  );
  return {
    shown: computed(() => ready.value && raised.value && !dismissed.value),
    look,
    dismiss() {
      dismissed.value = true;
    },
  };
}
