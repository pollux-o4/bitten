// 스토리 → 가짜 host 시나리오와 첫 탭을 고른다(fake-host.ts가 쿠키를 읽는다).
import { routeHash, type View } from '../lib/views';
import type { SCENARIOS } from './fake-host';

/** item: 화면 안 항목(#workflow/<id>). 항목 주소가 있는 화면은 그 상태도 스토리가 있어야 한다(coverage.test). */
export const scenario =
  (s: (typeof SCENARIOS)[number], tab: View, item = '') =>
  async () => {
    await cookieStore.set({ name: 'bitten-scenario', value: s, path: '/' });
    history.replaceState(null, '', `${location.pathname}${location.search}#${routeHash(tab, item)}`);
  };
