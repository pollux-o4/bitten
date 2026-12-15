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
  /** 저절로 띄우지 않음('다시 보지 않기'와 같은 기억). 개발용 패널이 켜고 끈다: 끄면 바로 다시 뜬다. */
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
    /** 그냥 닫으면 1주일 쉰다. '다시 보지 않기'만 설정에서 다시 할 수 있다고 알린다. */
    dismiss(choice: Rest = 'week') {
      if (shown.value && choice === 'never') onDismiss();
      rest.value = choice === 'never' ? NEVER : String(now() + WEEK_MS);
      close();
    },
  };
}

/** 설치 알림이 설 자리: 둘러보는 화면만. 값을 고치고 실행하는 작업 화면(워크플로·모델 등)에선 머리를 가리지 않는다. O(1). */
const CALM = new Set(['home', 'gallery', 'settings']);
export const guideFits = (view: string) => CALM.has(view);
