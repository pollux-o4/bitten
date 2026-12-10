import { onBeforeUnmount, onMounted, ref } from 'vue';
import { parseRoute, routeHash } from './views';

/**
 * 묶음 화면 주소(#gallery/<key>)와 동기화되는 열린 묶음 키.
 * 앱 안에서 연 화면은 뒤로 가기로 닫고(기록 한 칸), 주소로 바로 들어온 화면은 갤러리로 바꿔 닫는다.
 */
export function useStackRoute() {
  const key = ref(parseRoute(location.hash).item);
  let pushed = false;
  const sync = () => {
    key.value = parseRoute(location.hash).item;
    if (!key.value) pushed = false;
  };
  function open(k: string) {
    pushed = true;
    location.hash = routeHash('gallery', k);
  }
  function close() {
    if (pushed) history.back();
    else location.hash = routeHash('gallery');
    pushed = false;
  }
  onMounted(() => addEventListener('hashchange', sync));
  onBeforeUnmount(() => removeEventListener('hashchange', sync));
  return { key, open, close };
}
