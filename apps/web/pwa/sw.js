// UI-002: 화면 파일만 보관한다. FILES·VERSION은 빌드가 앞에 붙인다(pwa/plugin.ts).
const CACHE = `bitten-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('bitten-') && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

// 새 버전은 사용자가 업데이트를 누를 때만 켠다.
self.addEventListener('message', (e) => {
  if (e.data === 'update') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname === '/' && request.mode === 'navigate') {
    e.respondWith(fetch(request).catch(async () => (await caches.match('/')) ?? Response.error()));
    // 이름에 내용 해시가 있어 Vary가 달라도 같은 파일이다.
  } else if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request)));
  }
});
