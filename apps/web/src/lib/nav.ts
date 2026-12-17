import { onMounted, onUnmounted, ref } from 'vue';
import { createRouter, type RouteKind } from './router';
import { parseRoute, type View } from './views';

// 아래 단계 화면(/models 등)으로 들어가고 나오는 규칙. 탭 전환은 기록을 남기지 않고(App.go), 아래 단계만 기록을 쌓아 '뒤로'가 한 단계 위로 간다.
const MARK = 'bitten-drill';
const router = createRouter();

function galleryIdToTarget(id: string): { kind: RouteKind; params?: Record<string, string> } {
  if (id === 'activity') return { kind: 'gallery.activity' };
  if (id === 'dm') return { kind: 'gallery.messages' };
  if (id.startsWith('dm/')) return { kind: 'gallery.dm', params: { authorId: id.slice(3) } };
  if (id.startsWith('@')) return { kind: 'gallery.author', params: { authorId: id.slice(1) } };
  return { kind: 'gallery.post', params: { postId: id } };
}

function viewToTarget(view: string, id = ''): { kind: RouteKind; params?: Record<string, string> } {
  if (view === 'workflow' && id) return { kind: 'workflow', params: { workflowId: id } };
  if (view === 'settings' && id) return { kind: 'settings', params: { section: id } };
  if (view === 'gallery' && id) return galleryIdToTarget(id);
  return { kind: (view || 'home') as RouteKind };
}

export function drillInto(view: string) {
  const r = parseRoute(view);
  const url = router.serialize(viewToTarget(r.view, r.item));
  history.pushState({ [MARK]: true }, '', url);
  dispatchEvent(new PopStateEvent('popstate'));
}

/** 우리가 쌓은 기록이면 되돌아가고, 바로 열린 주소면 위 화면으로 바꾼다(앱 밖으로 나가지 않는다). */
export function backTo(parent: string) {
  if ((history.state as Record<string, unknown> | null)?.[MARK]) {
    history.back();
    return;
  }
  const r = parseRoute(parent);
  const url = router.serialize(viewToTarget(r.view, r.item));
  history.replaceState(null, '', url);
  dispatchEvent(new PopStateEvent('popstate'));
}

/**
 * 화면 안 항목(/workflows/<id>)을 주소와 묶는다. 열기는 기록을 쌓아 폰의 '뒤로'가 목록으로 오고,
 * 이름 바꾸기·복제처럼 같은 자리의 항목이 바뀌면 기록을 늘리지 않는다. 주소가 원본(SSoT)이다.
 */
function routeItemFor(view: View): string {
  const r = router.current();
  if (r.view !== view) return '';
  switch (r.kind) {
    case 'gallery.author':
      return r.params.authorId ? `@${r.params.authorId}` : '';
    case 'gallery.messages':
      return 'dm';
    case 'gallery.dm':
      return r.params.authorId ? `dm/${r.params.authorId}` : 'dm';
    case 'gallery.activity':
      return 'activity';
    default:
      return r.params.workflowId ?? r.params.section ?? r.params.postId ?? r.params.authorId ?? '';
  }
}

export function useRouteItem(view: View) {
  const item = ref(routeItemFor(view));
  const read = () => {
    item.value = routeItemFor(view);
  };
  let unsub: (() => void) | undefined;
  onMounted(() => {
    unsub = router.subscribe(read);
  });
  onUnmounted(() => {
    unsub?.();
  });
  return {
    item,
    open: (id: string) => {
      router.navigate(viewToTarget(view, id), { state: { [MARK]: true } });
    },
    replace: (id: string) => {
      router.navigate(viewToTarget(view, id), { replace: true, state: history.state });
      read();
    },
    close: () => backTo(view),
  };
}
