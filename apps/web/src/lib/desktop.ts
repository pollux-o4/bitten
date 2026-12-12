// 설치형 앱(Tauri) 안인지 판정과 host 다시 시작(DESK-001). @tauri-apps/api 없이 주입 객체만 얇게 감싼다.
type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
type TauriWindow = { __TAURI_INTERNALS__?: { invoke?: Invoke } };

/** 끊김 줄의 동작: 앱이면 다시 시작, 브라우저(휴대폰 포함)면 PC 앱 열기 안내. */
export type OfflineAction = 'restart' | 'openApp';

export const offlineAction = (win: object = globalThis): OfflineAction =>
  typeof (win as TauriWindow).__TAURI_INTERNALS__?.invoke === 'function' ? 'restart' : 'openApp';

/** 앱에 host 다시 시작을 요청한다. 앱 밖에서는 부르지 않는다. */
export const restartHost = (win: object = globalThis): Promise<unknown> => {
  const invoke = (win as TauriWindow).__TAURI_INTERNALS__?.invoke;
  if (!invoke) return Promise.reject(new Error('not in desktop app'));
  return invoke('host_restart');
};
