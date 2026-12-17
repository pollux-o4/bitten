// 스토리 → 가짜 host 시나리오와 첫 탭을 고른다(fake-host.ts가 쿠키를 읽는다).
import { provideGallery } from '../lib/gallery-port';
import { deviceKey } from '../lib/member-keys';
import { ownerGallery } from '../lib/owner-gallery';
import { createRouter, type RouteKind, type RouteTarget } from '../lib/router';
import type { View } from '../lib/views';
import { DM_FIXTURE, dmPrivate } from './dm-fixture';
import type { SCENARIOS } from './fake-host';

const router = createRouter();

function toRouteTarget(tab: View, item: string): RouteTarget {
  if (tab === 'gallery' && item) {
    if (item === 'activity') return { kind: 'gallery.activity' };
    if (item.startsWith('dm/')) return { kind: 'gallery.dm', params: { authorId: item.slice(3) } };
    if (item.startsWith('@')) return { kind: 'gallery.author', params: { authorId: item.slice(1) } };
    return { kind: 'gallery.post', params: { postId: item } };
  }
  if (tab === 'workflow' && item) return { kind: 'workflow', params: { workflowId: item } };
  return { kind: tab as RouteKind };
}

/** item: 화면 안 항목(/workflows/<id>). 항목 주소가 있는 화면은 그 상태도 스토리가 있어야 한다(coverage.test). */
export const scenario =
  (s: (typeof SCENARIOS)[number], tab: View, item = '') =>
  async () => {
    await cookieStore.set({ name: 'bitten-scenario', value: s, path: '/' });
    // 이 브라우저는 서클의 '나'(a-민지): 메시지를 열 계정 열쇠를 둔다(SHARE-011, 가짜 host 시나리오와 짝).
    if (s.startsWith('shared-'))
      await deviceKey.keep(await dmPrivate(DM_FIXTURE['a-민지']), { wrapSalt: '', wrappedKey: 'a-민지' });
    router.navigate(toRouteTarget(tab, item), { replace: true });
  };

/** 참여자로 들어온 상태의 시나리오(참여자 앱 스토리 공용). */
export const joined =
  (s: Parameters<typeof scenario>[0], view: Parameters<typeof scenario>[1] = 'home') =>
  async () => {
    localStorage.setItem('bitten-member', '1');
    await scenario(s, view)();
  };

/** 피드 묶음(FeedView)의 프로필 편집이 생성 풀(GalleryPort)을 읽는다. 앱에서는 App·MemberApp이 꽂는다. */
/** 앱 셸과 같은 화면 여백(--pad-screen). 화면 끝까지 붙는(full-bleed) 칸이 셸 여백을 기준으로 계산하므로 Storybook 기본 여백 대신 쓴다. */
export const withScreen = () => ({ template: '<div style="padding:16px var(--pad-screen)"><story /></div>' });
export const withGallery = () => ({ setup: () => provideGallery(ownerGallery()), template: '<story />' });
