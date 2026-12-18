import type { AppRouter } from './router-contract';
import type { View } from './views';

/**
 * NAV-001 셸 공통: 들어온 옛 해시를 새 경로로 바꾸고(부팅), 뒤로·해시 링크 등 주소가 바뀔 때마다 화면을 따라 바꾼다.
 * 방장·참여자 셸이 같은 규칙을 쓰도록 한 곳에 둔다. 반환값은 구독 해제.
 */
export function followRoute(router: AppRouter, onView: (view: View) => void): () => void {
  const legacy = router.resolveLegacyHash(location.hash);
  if (legacy) history.replaceState(history.state, '', legacy);
  return router.subscribe((route) => onView(route.view));
}
