// UI-002
import { computed, type Ref, ref } from 'vue';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const NEVER = 'never';
export type Rest = 'week' | 'never';

interface GuideDeps {
  auto: Readonly<Ref<boolean>>;
  /** 기억하는 값: ''=바로 · 시각(ms)=그때부터 · 'never'=저절로 띄우지 않음. */
  rest: Ref<string>;
  onDismiss(): void;
  now?: () => number;
}

export function createGuide({ auto, rest, onDismiss, now = Date.now }: GuideDeps) {
  const closed = ref(false);
  const shown = computed(() => auto.value && !closed.value && rest.value !== NEVER && !(Number(rest.value) > now()));
  const close = () => {
    closed.value = true;
  };
  const muted = computed({
    get: () => rest.value === NEVER,
    set: (on: boolean) => {
      rest.value = on ? NEVER : '';
      closed.value = false;
    },
  });
  return {
    shown,
    close,
    muted,
    dismiss(choice: Rest = 'week') {
      if (shown.value && choice === 'never') onDismiss();
      rest.value = choice === 'never' ? NEVER : String(now() + WEEK_MS);
      close();
    },
  };
}

const CALM = new Set(['home', 'gallery', 'settings']);
export const guideFits = (view: string) => CALM.has(view);
