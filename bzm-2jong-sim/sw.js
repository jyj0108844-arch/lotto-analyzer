// 바즐모 2종소형 기능시험 연습장 — v4 서비스워커 (network-first)
// 목적: Chrome Android '앱 설치(WebAPK)' 조건 충족 + 오프라인 백업.
// 정책: network-first — 항상 네트워크에서 최신(?v=33 등)을 먼저 받고, 실패할 때만 캐시 사용.
const CACHE = 'bzm-2jong-v33';
// v4.8: 공유 · QR 이미지는 첫 화면 썸네일·모달에서 바로 쓰므로 install 때 미리 캐시해 둔다(오프라인에서도 즉시 표시).
const PRECACHE = ['./img/share-qr.png'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      await cache.addAll(PRECACHE);
    } catch (e) { /* ignore */ }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('bzm-2jong-') && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    } catch (e) { /* ignore */ }
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  // 외부 CDN(three.js, 폰트)은 그대로 네트워크로 통과
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      const fresh = await fetch(req, { cache: 'no-cache' });
      if (fresh && fresh.ok) {
        try {
          const cache = await caches.open(CACHE);
          cache.put(req, fresh.clone());
        } catch (e) { /* ignore */ }
      }
      return fresh;
    } catch (err) {
      try {
        const cached = await caches.match(req);
        if (cached) return cached;
      } catch (e) { /* ignore */ }
      throw err;
    }
  })());
});
