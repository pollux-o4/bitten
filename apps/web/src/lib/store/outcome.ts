// 동작 실패를 다루는 두 길: 화면이 동작 자리에 보이거나(attempt), 앱 공통 자리에 보인다(run).
import { state } from './state';

/** 동작 자리에서 보여 줄 결과. 실패 문구는 전역 state.error에 섞지 않는다. */
export type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };

export async function attempt<T>(fn: () => Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await fn() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
  state.error = '';
  const out = await attempt(fn);
  if (out.ok) return out.value;
  state.error = out.error;
  return undefined;
}
