// UI-002 설치 안내를 언제 열고 언제까지 쉴지(정책). 브라우저를 모른다.
import { computed, type Ref, ref } from 'vue';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const NEVER = 'never';
export type Rest = 'week' | 'never';

interface GuideDeps {
  /** 저절로 열어도 되는 상황인가. */
  auto: Readonly<Ref<boolean>>;
  /** 기억하는 값: ''=바로 · 시각(ms)=그때부터 · 'never'=저절로 열지 않음. */
  rest: Ref<string>;
  /** 사용자가 설치를 미룬 채 닫았다. */
  onDismiss(): void;
  now?: () => number;
}

export function createGuide({ auto, rest, onDismiss, now = Date.now }: GuideDeps) {
  const asked = ref(false);
  /** 이번 접속에서 닫았다. 다시 접속하면 또 뜬다. */
  const closed = ref(false);
  /** 연 까닭. 없으면 닫힘. */
  const opened = computed<'asked' | 'auto' | undefined>(() => {
    if (asked.value) return 'asked';
    if (!auto.value || closed.value || rest.value === NEVER || Number(rest.value) > now()) return undefined;
    return 'auto';
  });
  const close = () => {
    closed.value = true;
    asked.value = false;
  };
  return {
    opened,
    open: () => {
      asked.value = true;
    },
    close,
    /** 쉬는 기간은 사용자가 고를 때만 바뀐다. */
    dismiss(choice?: Rest) {
      if (opened.value === 'auto' && choice !== 'week') onDismiss();
      if (choice) rest.value = choice === 'never' ? NEVER : String(now() + WEEK_MS);
      close();
    },
  };
}
