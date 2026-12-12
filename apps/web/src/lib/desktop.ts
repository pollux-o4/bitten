// 설치형 앱(Tauri) 안인지 판정과 host 복구(DESK-001). @tauri-apps/api 없이 주입 객체만 얇게 감싼다.
import { ref } from 'vue';

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
type TauriWindow = { __TAURI_INTERNALS__?: { invoke?: Invoke } };

/** 끊김 줄의 동작: 앱이면 다시 시작, 브라우저(휴대폰 포함)면 PC 앱 열기 안내. */
export type OfflineAction = 'restart' | 'openApp';

const invokeOf = (win: object): Invoke | undefined => {
  const invoke = (win as TauriWindow).__TAURI_INTERNALS__?.invoke;
  return typeof invoke === 'function' ? invoke : undefined;
};

export const offlineAction = (win: object = globalThis): OfflineAction => (invokeOf(win) ? 'restart' : 'openApp');

/** 끊김 복구 한 곳: `recover(true)`는 앱에 host 다시 시작을 요청한 뒤 다시 연결한다. 화면은 상태만 그린다. */
export function useHostRecovery(reconnect: () => Promise<unknown>, win: object = globalThis) {
  const invoke = invokeOf(win);
  const busy = ref(false);
  async function recover(restart = false): Promise<void> {
    busy.value = true;
    try {
      if (restart && invoke) await invoke('host_restart');
      await reconnect();
    } finally {
      busy.value = false;
    }
  }
  return { inApp: !!invoke, busy, recover };
}
