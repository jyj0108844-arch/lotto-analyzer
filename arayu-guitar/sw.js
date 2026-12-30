/* 아라유 기타 선생 - 서비스 워커 (오프라인 캐시 · 상대 경로 ./ 기준: 하위 폴더 배포에서도 동작) */
/* v5: 16:9 가로 영상 모드 + 통기타 위 2D 양손 애니메이션 (js/video_mode.js) 추가 */
const CACHE = 'arayu-v5';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/chords.js',
  './js/audio.js',
  './js/analyzer.js',
  './js/game.js',
  './js/library.js',
  './js/sync.js',
  './js/video_mode.js',
  './js/app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/qr.png',
  './icons/qr-card.png'
];

self.addEventListener('install', (e) => {
  /* v4: cache:'reload' 로 브라우저 HTTP 캐시를 건너뛰고 새 파일을 받아 둔다 (버전 올릴 때 옛 JS가 캐시에 남지 않게) */
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((u) => fetch(new Request(u, { cache: 'reload' })).then((res) => {
        if (!res || !res.ok) throw new Error('cache failed: ' + u);
        return c.put(u, res);
      }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    /* 페이지(HTML)는 네트워크 우선, 오프라인이면 캐시된 index.html */
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  /* 그 밖의 파일은 캐시 우선(빠르고 오프라인 동작), 없으면 네트워크 → 캐시에 저장 */
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
