import { t } from '@bitten/ui';
import { ref } from 'vue';

/** 화면 아래 결과 알림 하나. 어느 화면이든 notify로 띄우고 App이 그린다. 되돌릴 수 있으면 undo, 다른 동작 하나면 action. */
export interface Toast {
  message: string;
  undo?: () => Promise<void>;
  action?: { label: string; run: () => unknown };
}
const toast = ref<Toast>();
let timer: ReturnType<typeof setTimeout> | undefined;
const TOAST_MS = 5000;

const arm = () => {
  clearTimeout(timer);
  timer = setTimeout(() => (toast.value = undefined), TOAST_MS);
};
export function notify(next: Toast) {
  toast.value = next;
  arm();
}
/** 되돌리기: 실패하면 그 까닭을 같은 자리에 알린다. */
export const undoWith = (task: () => Promise<{ ok: true } | { ok: false; error: string }>) => async () => {
  const out = await task();
  notify({ message: out.ok ? t('app.toast.undone') : out.error });
};

/** 토스트 단추 하나의 이름과 동작: undo는 「되돌리기」라는 이름의 동작일 뿐이다. */
export const toastAction = (x: Toast | undefined): Toast['action'] =>
  x?.action ?? (x?.undo ? { label: t('app.toast.undo'), run: x.undo } : undefined);

export const useToast = () => ({
  toast,
  pause: () => clearTimeout(timer),
  arm,
  async act() {
    const a = toastAction(toast.value);
    toast.value = undefined;
    await a?.run();
  },
});
