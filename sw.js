/* 노르미브 (Normiv) 서비스 워커 — v44 PWA · 앱 홈(/app/)·도구·스토어·통합검색 인덱스 프리캐시
   - HTML 문서: Network-first (실패 시 캐시 → /offline.html)
   - 정적 자산(CSS·JS·이미지·폰트·아이콘·search-index.json): Stale-while-revalidate
   - 외부 도메인(tawk.to · api.open-meteo.com · normiv-ai-helper.globalbriefdaily1.workers.dev AI 도우미 API 포함) · POST 등 비-GET 요청 · 분석/결제/제휴 링크는 캐시하지 않음 */
// v40 — 노르미브 뉴스 Vol. 07 발행(search-index.json 105건·news/vol-07)을 기존 Android 캐시에 강제 반영하기 위해 v7 → v8
// v41 — 앱(/app/) 드로어·전체 시트 「관리자」 링크 추가를 기존 Android 캐시에 강제 반영하기 위해 v8 → v9
// v42 — 무료 도구 2종(예·적금 이자 계산기·QR 코드 생성기)·실제 방문/다운로드 통계·피클 초대 배너를 기존 Android 캐시에 강제 반영하기 위해 v9 → v10
// v43 — 익명 통계 대시보드(/admin/)·익명 통계 훅(pwa.js)·AI 답변 카드 잘림 수정(search.js)을 기존 Android 캐시에 강제 반영하기 위해 v10 → v11
// v44 — 사진 합성·콜라주 편집기(/tools/photo-editor/)·검색 문서 첨부 요약(search.js)·목적별 3묶음 진입 UI·사진 다운로드 통계(pwa.js)를 기존 Android 캐시에 강제 반영하기 위해 v11 → v12
// v45 — 이상형 월드컵(/entertainment/worldcup/)·홈·앱 메인 배너·오늘 쇼츠 5편 반영을 기존 Android 캐시에 강제 반영하기 위해 v12 → v13
// v46 — 검색 문서 첨부 확장(워드 DOCX·한글 HWPX·엑셀 XLSX·PDF·구형 HWP 로컬 파싱: search.js·assets/doc-parser.js·로컬 벤더 번들)
//       + /entertainment/worldcup/ Tawk.to 자동 말풍선 숨김(pwa.js) 반영을 기존 Android 캐시에 강제 반영하기 위해 v13 → v14
// v47 — 부동산 공식 허브(/real-estate/)·안전 중고거래 허브(/used-safe/)·약관 허브(/legal/)·허브/앱 생활 허브 카드 반영을 기존 Android 캐시에 강제 반영하기 위해 v14 → v15
// v48 — 노르미브 뉴스 Vol. 08(첫 4컷 만화·환급금 사칭 스미싱 Q&A·news/vol-08·search-index v48 129건)과 /entertainment/ 오늘 쇼츠 2편 반영을 기존 Android 캐시에 강제 반영하기 위해 v15 → v16
const CACHE_NAME = 'normiv-pwa-v16';
// Cloudflare Pages는 /offline.html → /offline(308)로 정규화하므로 캐시 키는 최종 URL인 /offline을 쓴다.
// (리다이렉트된 응답은 cache.addAll에서 거부되므로 리다이렉트 없는 최종 주소를 프리캐시한다.)
const OFFLINE_URL = '/offline';
const PRECACHE_URLS = [
  '/app/',
  '/tools/',
  '/tools/deposit-interest/',
  '/tools/qr-generator/',
  '/tools/photo-editor/',
  '/entertainment/worldcup/',
  '/real-estate/',
  '/used-safe/',
  '/legal/',
  '/store/',
  '/search.js',
  '/assets/doc-parser.js',
  '/search-index.json',
  '/i18n.js',
  '/i18n.css',
  '/locales/ko.json',
  '/locales/en.json',
  '/locales/ja.json',
  '/locales/zh.json',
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
  // v36 — 통합검색 인덱스(정적 JSON)도 오프라인에서 쓰도록 캐시 대상에 포함
  if (url.pathname === '/search-index.json') return true;
  if (url.pathname.indexOf('/locales/') === 0 && /\.json$/i.test(url.pathname)) return true;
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
