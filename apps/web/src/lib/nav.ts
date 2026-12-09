import { onMounted, onUnmounted, ref } from 'vue';
import { parseRoute, routeHash, type View } from './views';

// 아래 단계 화면(#models 등)으로 들어가고 나오는 규칙. 탭 전환은 기록을 남기지 않고(App.go), 아래 단계만 기록을 쌓아 '뒤로'가 한 단계 위로 간다.
const MARK = 'bitten-drill';

export function drillInto(view: string) {
  history.pushState({ [MARK]: true }, '', `#${view}`);
  dispatchEvent(new HashChangeEvent('hashchange'));
}

/** 우리가 쌓은 기록이면 되돌아가고, 바로 열린 주소면 위 화면으로 바꾼다(앱 밖으로 나가지 않는다). */
export function backTo(parent: string) {
  if ((history.state as Record<string, unknown> | null)?.[MARK]) {
    history.back();
    return;
  }
  history.replaceState(null, '', `#${parent}`);
  dispatchEvent(new HashChangeEvent('hashchange'));
}

/**
 * 화면 안 항목(#view/<id>)을 주소와 묶는다. 열기는 기록을 쌓아 폰의 '뒤로'가 목록으로 오고,
 * 이름 바꾸기·복제처럼 같은 자리의 항목이 바뀌면 기록을 늘리지 않는다. 주소가 원본(SSoT)이다.
 */
export function useRouteItem(view: View) {
  const item = ref(parseRoute(location.hash).item);
  const read = () => {
    const r = parseRoute(location.hash);
    item.value = r.view === view ? r.item : '';
  };
  onMounted(() => addEventListener('hashchange', read));
  onUnmounted(() => removeEventListener('hashchange', read));
  return {
    item,
    open: (id: string) => drillInto(routeHash(view, id)),
    replace: (id: string) => {
      history.replaceState(history.state, '', `#${routeHash(view, id)}`);
      read();
    },
    close: () => backTo(view),
  };
}
