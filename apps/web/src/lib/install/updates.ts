// 서비스 워커의 새 버전을 지켜보고, 사용자가 고를 때만 바꾼다.
import { shallowRef } from 'vue';

export function useUpdates() {
  const waiting = shallowRef<ServiceWorker>();
  return {
    waiting,
    async start() {
      // 개발 서버에는 sw.js가 없다(빌드가 만든다).
      if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
      try {
        const sw = navigator.serviceWorker;
        const reg = await sw.register('/sw.js');
        // 처음 받은 것(controller 없음)은 업데이트가 아니다.
        const check = () => {
          waiting.value = sw.controller && reg.waiting ? reg.waiting : undefined;
        };
        const follow = () => reg.installing?.addEventListener('statechange', check);
        check();
        follow();
        reg.addEventListener('updatefound', follow);
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) reg.update().catch(() => {}); // 오프라인이면 다음에 다시 본다
        });
      } catch (err) {
        console.warn('service worker', err);
      }
    },
    apply() {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
      waiting.value?.postMessage('update');
    },
  };
}
