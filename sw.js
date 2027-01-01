/* 노르미브 (Normiv) 서비스 워커 — v35 PWA · 앱 홈(/app/)·도구·스토어 프리캐시
   - HTML 문서: Network-first (실패 시 캐시 → /offline.html)
   - 정적 자산(CSS·JS·이미지·폰트·아이콘): Stale-while-revalidate
   - 외부 도메인(tawk.to 포함) · POST 등 비-GET 요청 · 분석/결제/제휴 링크는 캐시하지 않음 */
const CACHE_NAME = 'normiv-pwa-v3';
// Cloudflare Pages는 /offline.html → /offline(308)로 정규화하므로 캐시 키는 최종 URL인 /offline을 쓴다.
// (리다이렉트된 응답은 cache.addAll에서 거부되므로 리다이렉트 없는 최종 주소를 프리캐시한다.)
const OFFLINE_URL = '/offline';
const PRECACHE_URLS = [
  '/app/',
  '/tools/',
  '/store/',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  OFFLINE_URL
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.indexOf('normiv-') === 0 && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function isStaticAsset(url, request) {
  if (url.origin !== self.location.origin) return false;
  if (request.method !== 'GET') return false;
  if (url.pathname.indexOf('/api/') === 0) return false;
  const dest = request.destination;
  if (dest === 'style' || dest === 'script' || dest === 'image' || dest === 'font') return true;
  return /\.(?:css|js|png|jpe?g|webp|svg|ico|woff2?)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 1) HTML 문서(페이지 이동): Network-first
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(request).then((hit) => hit || caches.match(OFFLINE_URL))
        )
    );
    return;
  }

  // 2) 정적 자산: Stale-while-revalidate
  if (isStaticAsset(url, request)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((res) => {
            if (res && res.ok && res.type === 'basic') {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
});
