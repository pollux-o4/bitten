import { onBeforeUnmount, onMounted, ref } from 'vue';
import { createRouter } from './router';

const router = createRouter();

/**
 * 묶음 화면 주소(/gallery/posts/<key>)와 동기화되는 열린 묶음 키.
 * 앱 안에서 연 화면은 뒤로 가기로 닫고(기록 한 칸), 주소로 바로 들어온 화면은 갤러리로 바꿔 닫는다.
 */
export function useStackRoute() {
  const readKey = () => {
    const r = router.current();
    return r.kind === 'gallery.post' ? (r.params.postId ?? '') : '';
  };
  const key = ref(readKey());
  let pushed = false;
  const sync = () => {
    key.value = readKey();
    if (!key.value) pushed = false;
  };
  function open(k: string) {
    pushed = true;
    router.navigate({ kind: 'gallery.post', params: { postId: k } });
  }
  function close() {
    if (pushed) router.back();
    else router.navigate({ kind: 'gallery' }, { replace: true });
    pushed = false;
  }
  let unsub: (() => void) | undefined;
  onMounted(() => {
    unsub = router.subscribe(sync);
  });
  onBeforeUnmount(() => {
    unsub?.();
  });
  return { key, open, close };
}
