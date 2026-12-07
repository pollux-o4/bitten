// 스토리 → 가짜 host 시나리오와 첫 탭을 고른다(fake-host.ts가 쿠키를 읽는다).
import type { SCENARIOS } from './fake-host';

export const scenario =
  (s: (typeof SCENARIOS)[number], tab: 'home' | 'gallery' | 'workflow' | 'settings' | 'models') => async () => {
    await cookieStore.set({ name: 'bitten-scenario', value: s, path: '/' });
    history.replaceState(null, '', `${location.pathname}${location.search}#${tab}`);
  };
