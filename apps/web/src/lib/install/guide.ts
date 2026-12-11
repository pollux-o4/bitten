// UI-002 상단 설치 알림을 언제 띄우고 언제까지 쉴지(정책). 브라우저를 모른다.
import { computed, type Ref, ref } from 'vue';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const NEVER = 'never';
export type Rest = 'week' | 'never';

interface GuideDeps {
  /** 저절로 띄워도 되는 상황인가. */
  auto: Readonly<Ref<boolean>>;
  /** 기억하는 값: ''=바로 · 시각(ms)=그때부터 · 'never'=저절로 띄우지 않음. */
  rest: Ref<string>;
  /** 사용자가 설치를 미룬 채 닫았다. */
  onDismiss(): void;
  now?: () => number;
}

export function createGuide({ auto, rest, onDismiss, now = Date.now }: GuideDeps) {
  /** 이번 접속에서 닫았다. 다시 접속하면 또 뜬다. */
  const closed = ref(false);
  const shown = computed(() => auto.value && !closed.value && rest.value !== NEVER && !(Number(rest.value) > now()));
  const close = () => {
    closed.value = true;
  };
  return {
    shown,
    close,
    /** 쉬는 기간은 사용자가 고를 때만 바뀐다. 1주일 쉼 말고는 설정에서 다시 할 수 있다고 알린다. */
    dismiss(choice?: Rest) {
      if (shown.value && choice !== 'week') onDismiss();
      if (choice) rest.value = choice === 'never' ? NEVER : String(now() + WEEK_MS);
      close();
    },
  };
}
