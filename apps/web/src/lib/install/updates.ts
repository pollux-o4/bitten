// UI-002: 쓰던 화면은 사용자가 고를 때만 바꾸고, 날아갈 것이 없는 앱 시작 순간에는 조용히 바꾼다.
import { shallowRef } from 'vue';

/** none = 서비스 워커가 없는 화면(개발 서버·보안 연결 아님). */
export type UpdateCheck = 'found' | 'latest' | 'offline' | 'none';
const INSTALL_WAIT_MS = 15_000;
const VISIBLE_POLL_MS = 30 * 60_000;

export function useUpdates() {
  const waiting = shallowRef<ServiceWorker>();
  const apply = () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    waiting.value?.postMessage('update');
  };
  const checking = shallowRef(false);
  let reg: ServiceWorkerRegistration | undefined;
  const settleInstall = (sw: ServiceWorker) =>
    new Promise<void>((done) => {
      const timer = setTimeout(done, INSTALL_WAIT_MS);
      const step = () => {
        if (sw.state === 'installing') return;
        clearTimeout(timer);
        sw.removeEventListener('statechange', step);
        done();
      };
      sw.addEventListener('statechange', step);
      step();
    });
  return {
    waiting,
    checking,
    async start() {
      if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
      try {
        const sw = navigator.serviceWorker;
        const r = await sw.register('/sw.js');
        reg = r;
        const check = () => {
          waiting.value = sw.controller && r.waiting ? r.waiting : undefined;
        };
        const follow = () => r.installing?.addEventListener('statechange', check);
        check();
        if (waiting.value) return apply(); // 앱을 막 연 순간: 쓰던 것이 없으니 조용히 새 버전으로
        follow();
        r.addEventListener('updatefound', follow);
        const ask = () => {
          if (!document.hidden) r.update().catch(() => {});
        };
        document.addEventListener('visibilitychange', ask);
        setInterval(ask, VISIBLE_POLL_MS);
      } catch (err) {
        console.warn('service worker', err);
      }
    },
    async check(): Promise<UpdateCheck> {
      if (!reg) return 'none';
      checking.value = true;
      try {
        await reg.update();
        if (reg.installing) await settleInstall(reg.installing);
        waiting.value = navigator.serviceWorker.controller && reg.waiting ? reg.waiting : undefined;
        return waiting.value ? 'found' : 'latest';
      } catch {
        return 'offline';
      } finally {
        checking.value = false;
      }
    },
    apply,
  };
}
