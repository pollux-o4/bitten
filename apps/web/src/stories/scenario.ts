// 스토리 → 가짜 host 시나리오와 첫 탭을 고른다(fake-host.ts가 쿠키를 읽는다).
import { deviceKey } from '../lib/member-keys';
import { routeHash, type View } from '../lib/views';
import { DM_FIXTURE, dmPrivate } from './dm-fixture';
import type { SCENARIOS } from './fake-host';

/** item: 화면 안 항목(#workflow/<id>). 항목 주소가 있는 화면은 그 상태도 스토리가 있어야 한다(coverage.test). */
export const scenario =
  (s: (typeof SCENARIOS)[number], tab: View, item = '') =>
  async () => {
    await cookieStore.set({ name: 'bitten-scenario', value: s, path: '/' });
    // 이 브라우저는 서클의 '나'(a-민지): 메시지를 열 계정 열쇠를 둔다(SHARE-011, 가짜 host 시나리오와 짝).
    if (s.startsWith('shared-'))
      await deviceKey.keep(await dmPrivate(DM_FIXTURE['a-민지']), { wrapSalt: '', wrappedKey: 'a-민지' });
    history.replaceState(null, '', `${location.pathname}${location.search}#${routeHash(tab, item)}`);
  };

/** 참여자로 들어온 상태의 시나리오(참여자 앱 스토리 공용). */
export const joined =
  (s: Parameters<typeof scenario>[0], view: Parameters<typeof scenario>[1] = 'home') =>
  async () => {
    localStorage.setItem('bitten-member', '1');
    await scenario(s, view)();
  };
