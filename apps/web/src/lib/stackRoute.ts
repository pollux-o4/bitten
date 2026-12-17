import { onBeforeUnmount, onMounted, ref } from 'vue';
import { createRouter } from './router';

const router = createRouter();

/**
 * 묶음 화면 주소(/gallery/posts/<key>)와 동기화되는 열린 묶음 키.
 * 앱 안에서 연 화면은 뒤로 가기로 닫고(기록 한 칸), 주소로 바로 들어온 화면은 갤러리로 바꿔 닫는다.
 */
function galleryRouteKey(): string {
  const r = router.current();
  switch (r.kind) {
    case 'gallery.post':
      return r.params.postId ?? '';
    case 'gallery.author':
      return r.params.authorId ? `@${r.params.authorId}` : '';
    case 'gallery.messages':
      return 'dm';
    case 'gallery.dm':
      return r.params.authorId ? `dm/${r.params.authorId}` : 'dm';
    case 'gallery.activity':
      return 'activity';
    default:
      return '';
  }
}

function galleryTarget(k: string) {
  if (k === 'activity') return { kind: 'gallery.activity' as const };
  if (k === 'dm') return { kind: 'gallery.messages' as const };
  if (k.startsWith('dm/')) return { kind: 'gallery.dm' as const, params: { authorId: k.slice(3) } };
  if (k.startsWith('@')) return { kind: 'gallery.author' as const, params: { authorId: k.slice(1) } };
  return { kind: 'gallery.post' as const, params: { postId: k } };
}

export function useStackRoute() {
  const key = ref(galleryRouteKey());
  let pushed = false;
  const sync = () => {
    key.value = galleryRouteKey();
    if (!key.value) pushed = false;
  };
  function open(k: string) {
    pushed = true;
    router.navigate(galleryTarget(k));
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
