import { t } from '@bitten/ui';
import { ref } from 'vue';

/** 화면 아래 결과 알림 하나. 어느 화면이든 notify로 띄우고 App이 그린다. 되돌릴 수 있으면 undo를 싣는다. */
export interface Toast {
  message: string;
  undo?: () => Promise<void>;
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
/** 새 작업이 시작되면 앞 작업의 되돌리기는 낡는다(GAL-001 6): 결과가 오기 전에 눌러 엉뚱한 것을 되돌리지 않게 걷는다. */
export function retire() {
  if (!toast.value?.undo) return;
  clearTimeout(timer);
  toast.value = undefined;
}
/** 되돌리기: 실패하면 그 까닭을 같은 자리에 알린다. */
export const undoWith = (task: () => Promise<{ ok: true } | { ok: false; error: string }>) => async () => {
  const out = await task();
  notify({ message: out.ok ? t('app.toast.undone') : out.error });
};

export const useToast = () => ({
  toast,
  pause: () => clearTimeout(timer),
  arm,
  async undo() {
    const u = toast.value?.undo;
    toast.value = undefined;
    await u?.();
  },
});
