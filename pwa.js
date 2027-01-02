/* 노르미브 (Normiv) PWA — v35
   1) 서비스 워커 등록 + 「앱처럼 홈 화면에 추가」 슬림 배너(설치 가능 시)
   2) 고정 하단 5탭 앱 바 (홈 · 뉴스 · 도구 · 스토어 · 전체)
      - 모바일 폭(≤768px) 또는 앱(standalone) 실행에서만 표시 (데스크톱 웹 디자인 보존)
      - 현재 경로에 맞춰 활성 탭 #00645E 강조
   3) 「전체」 탭 → 바텀시트(전체 메뉴: 실시간 상담·회사소개서·PDF·엔터·영문 허브·브리핑·문의·홈 화면에 설치)
   4) Tawk.to 무료 실시간 채팅 위젯 — 전 페이지 공통 탑재, 모바일에서는 하단 5탭 바 위로 오프셋
      - window.NormivChat.open() / .hide() / .show() 공개
   5) 앱 설치 — 허브 헤더·히어로, /app/ 히어로·드로어, 전체 바텀시트 [data-nv-install] 버튼
      - beforeinstallprompt 프롬프트 즉시 호출, 없으면 기기별 1화면 설치 안내 모달 / 설치됨 표시
   - 외부 라이브러리 0 · 자체 인라인 CSS 주입 · 모든 링크는 같은 출처(http) */
(function () {
  'use strict';

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {});
    });
  }

  var HIDE_KEY = 'normiv_pwa_banner_hidden_until';
  var HIDE_MS = 7 * 24 * 60 * 60 * 1000;
  var deferredPrompt = null;
  var banner = null;
  var lastInstallTrigger = null;

  /* ---------- Tawk.to 무료 실시간 채팅 (v35) ---------- */
  var TAWK_EMBED = 'https://embed.tawk.to/6b376a4b9a0e4843176b91ce/1kb87edlo';
  var TAWK_DIRECT = 'https://tawk.to/chat/6b376a4b9a0e4843176b91ce/1kb87edlo?layout=modern';
  /* v46 — /entertainment/worldcup/ 모바일 390px에서 하단 Tawk.to 말풍선이 「💚 좋아요」 원형 버튼 우측 가장자리를 가리던 문제:
     이 페이지에서는 말풍선을 자동 로드하지 않는다(실시간 상담을 열 때 NormivChat.open()으로만 로드). */
  var NO_AUTO_CHAT = /^\/entertainment\/worldcup(\/|$)/.test(String((window.location && window.location.pathname) || ''));
  var tawkRequested = false;
  var chatPending = false;

  function chatReady() {
    return !!(window.Tawk_API && typeof window.Tawk_API.maximize === 'function');
  }

  function loadChat() {
    if (tawkRequested) return;
    tawkRequested = true;
    window.Tawk_API = window.Tawk_API || {};
    window.Tawk_LoadStart = new Date();
    // 모바일: 하단 5탭 바(57px + safe-area) + 여백 만큼 위로 띄워 겹치지 않게 한다.
    // 좌우 폭 ≤768px(탭 바가 실제로 보이는 폭)에서는 desktop 설정도 같은 오프셋을 쓴다.
    var mobileY = 86;
    var narrow = false;
    try {
      var tb = document.querySelector('.nv-tabbar');
      if (tb) {
        var h = tb.getBoundingClientRect().height;
        if (h > 0) { mobileY = Math.round(h + 14); narrow = true; }
      }
    } catch (e) {}
    window.Tawk_API.customStyle = {
      zIndex: 1000000,
      visibility: {
        desktop: { position: 'br', xOffset: narrow ? 14 : 20, yOffset: narrow ? mobileY : 22 },
        mobile: { position: 'br', xOffset: 14, yOffset: mobileY }
      }
    };
    window.Tawk_API.onLoad = function () {
      if (chatPending) {
        chatPending = false;
        try { if (window.Tawk_API.showWidget) window.Tawk_API.showWidget(); } catch (e) {}
        try { window.Tawk_API.maximize(); } catch (e) {}
      }
    };
    var s1 = document.createElement('script');
    s1.async = true;
    s1.src = TAWK_EMBED;
    s1.charset = 'UTF-8';
    s1.setAttribute('crossorigin', '*');
    document.head.appendChild(s1);
  }

  function openChat() {
    if (!tawkRequested) loadChat();
    if (chatReady()) {
      try { if (window.Tawk_API.showWidget) window.Tawk_API.showWidget(); } catch (e) {}
      try { window.Tawk_API.maximize(); return; } catch (e) {}
    }
    chatPending = true;
    // 위젯 로딩이 오래 걸리면 Tawk 직접 채팅 링크로 이어 준다.
    window.setTimeout(function () {
      if (chatPending && !chatReady()) {
        chatPending = false;
        window.open(TAWK_DIRECT, '_blank', 'noopener');
      }
    }, 6000);
  }

  function hideChat() {
    if (chatReady() && window.Tawk_API.hideWidget) {
      try { window.Tawk_API.hideWidget(); } catch (e) {}
    }
  }

  function showChat() {
    if (chatReady() && window.Tawk_API.showWidget) {
      try { window.Tawk_API.showWidget(); } catch (e) {}
    }
  }

  window.NormivChat = { open: openChat, hide: hideChat, show: showChat, ready: chatReady };

  /* ---------- v43 익명 통계 (normiv-stats Worker + KV · 0원 · 개인정보 0) ----------
     방문: path · 유입경로(document.referrer 호스트만 분류한 카테고리) · 기기(mobile/desktop) 익명 전송
     클릭: [data-nv-track] · 피클 초대 · 크몽 CTA · 앱 설치 · QR/파일 다운로드 hook
     검색: search.js submit 시 정규화 검색어(최대 30자) — 개인정보 패턴이면 로컬에서 먼저 차단(전송 안 함) */
  var STATS_API = 'https://normiv-stats.globalbriefdaily1.workers.dev';
  var STATS_VISIT_KEY = 'normiv_stat_visit';
  var statsLastSearch = { q: '', t: 0 };

  function statsDevice(){
    try {
      var ua = window.navigator.userAgent || '';
      if (/iPad|iPhone|iPod|Android|Mobile|Mobi/i.test(ua)) return 'mobile';
      return 'desktop';
    } catch (e) { return 'desktop'; }
  }
  function statsRef(){
    try {
      var r = document.referrer || '';
      if (!r) return 'direct';
      var u = new URL(r);
      if (!u.hostname || u.hostname === window.location.hostname) return 'direct';
      var h = u.hostname.toLowerCase().replace(/^www\./, '');
      if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)youtube-nocookie\.com$/.test(h)) return 'youtube';
      if (/(^|\.)instagram\.com$/.test(h)) return 'instagram';
      if (/(^|\.)threads\.net$|(^|\.)threads\.com$/.test(h)) return 'threads';
      if (/(^|\.)x\.com$|(^|\.)twitter\.com$|(^|\.)t\.co$/.test(h)) return 'x';
      if (/(^|\.)tiktok\.com$/.test(h)) return 'tiktok';
      if (/(^|\.)naver\.com$|(^|\.)naver\.me$/.test(h)) return 'naver';
      if (/(^|\.)google\.[a-z.]+$/.test(h)) return 'google';
      return 'other';
    } catch (e) { return 'other'; }
  }
  function statsPath(){
    try {
      var p = window.location.pathname || '/';
      return p.length > 60 ? '/other' : p;
    } catch (e) { return '/'; }
  }
  function statsSend(payload){
    try {
      fetch(STATS_API + '/hit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true
      }).then(function () {
        if (payload.type === 'visit' || payload.type === 'download') statsLoad();
      }).catch(function () {});
    } catch (e) {}
  }
  function statsHit(type, extra){
    var p = { type: type };
    if (extra && typeof extra === 'object') {
      for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) p[k] = extra[k];
    }
    if (p.type === 'visit') { p.path = statsPath(); p.ref = statsRef(); p.device = statsDevice(); }
    statsSend(p);
  }
  function statsNormQuery(q){
    return String(q == null ? '' : q).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function statsLooksPII(q){
    if (/[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/i.test(q)) return true;
    if (/0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}/.test(q)) return true;
    if (/\+?\d{2,3}[-.\s]\d{3,4}[-.\s]\d{4}/.test(q)) return true;
    if (/\d{6,}/.test(q)) return true;
    var d = (q.match(/\d/g) || []).length;
    if (d >= 10) return true;
    return false;
  }
  function statsSearch(q){
    var s = statsNormQuery(q);
    if (!s) return;
    if (statsLooksPII(s)) return;              /* 개인정보 패턴은 전송조차 하지 않음 (로컬 1차 필터) */
    s = s.slice(0, 30).trim();
    if (!s) return;
    var now = Date.now();
    if (statsLastSearch.q === s && now - statsLastSearch.t < 3000) return;   /* 중복 전송 방지 */
    statsLastSearch.q = s; statsLastSearch.t = now;
    statsSend({ type: 'search', query: s });
  }
  function statsClickKey(el){
    if (!el || !el.closest) return null;
    var t = el.closest('[data-nv-track]');
    if (t) { var k = t.getAttribute('data-nv-track'); if (k) return k; }
    if (el.closest('[data-nv-install]')) return 'app_install';
    var a = el.closest('a[href]');
    if (a) {
      var href = a.getAttribute('href') || '';
      if (/pickle\.com\/i\//i.test(href)) return 'pickle_invite';
      var mk = href.match(/kmong\.com\/gig\/(\d{1,9})/i);
      if (mk) return 'kmong_' + mk[1];
    }
    return null;
  }
  function statsFill(els, d){
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var map = { today: d.today, total: d.total, downloads: d.downloads };
      for (var k in map) {
        if (!Object.prototype.hasOwnProperty.call(map, k)) continue;
        var b = el.querySelector('[data-nv-stat="' + k + '"]');
        if (b && typeof map[k] === 'number' && isFinite(map[k])) b.textContent = map[k].toLocaleString('en-US');
      }
      el.classList.add('is-live');
    }
  }
  function statsLoad(){
    var els = document.querySelectorAll('[data-nv-stats]');
    if (!els.length) return;
    try {
      fetch(STATS_API + '/stats', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (d) { if (d && typeof d.today === 'number') statsFill(els, d); })
        .catch(function () { /* 실패·오프라인: 가짜 숫자 대신 대시(-) 유지 */ });
    } catch (e) {}
  }
  function statsVisitOnce(){
    try {
      if (window.sessionStorage.getItem(STATS_VISIT_KEY) === '1') return;
      window.sessionStorage.setItem(STATS_VISIT_KEY, '1');
    } catch (e) {}
    statsHit('visit');
  }
  window.NormivStats = {
    hit: statsHit,
    refresh: statsLoad,
    search: statsSearch,
    download: function () { statsHit('download'); },
    track: function (key) { if (key) statsHit('click', { key: String(key) }); }
  };

  /* v43 클릭 훅 — [data-nv-track] · 피클 초대 · 크몽 CTA · 앱 설치 (캡처 단계에서 한 번만 기록) */
  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest) return;
    var key = statsClickKey(e.target);
    if (key && /^[a-z0-9_]{1,40}$/.test(key)) statsHit('click', { key: key });
  }, true);

  /* ---------- 앱 설치 (PWA · v35) ---------- */
  var installModal = null, installOv = null, installReturnFocus = null;

  function isIOSDevice() {
    var ua = window.navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isAndroidDevice() { return /Android/i.test(window.navigator.userAgent || ''); }
  function currentPlatformIndex() {
    if (isAndroidDevice()) return 0;
    if (isIOSDevice()) return 1;
    return 2;
  }

  function syncInstallLabels() {
    var st = isStandalone();
    var tx = st ? T.installed : T.install;
    var els = document.querySelectorAll('.nv-install-tx');
    for (var i = 0; i < els.length; i++) els[i].textContent = tx;
    var btns = document.querySelectorAll('[data-nv-install]');
    for (var j = 0; j < btns.length; j++) {
      if (st) btns[j].classList.add('is-installed'); else btns[j].classList.remove('is-installed');
      btns[j].setAttribute('aria-label', tx);
    }
  }

  function ensureInstallModal() {
    if (installModal) return;
    injectStyle();
    installOv = document.createElement('div');
    installOv.className = 'nv-install-ov';
    installOv.id = 'nvInstallOv';
    installOv.addEventListener('click', closeInstallGuide);
    installModal = document.createElement('div');
    installModal.className = 'nv-install-modal';
    installModal.id = 'nvInstallModal';
    installModal.setAttribute('role', 'dialog');
    installModal.setAttribute('aria-modal', 'true');
    installModal.setAttribute('aria-labelledby', 'nvInstallTitle');
    document.body.appendChild(installOv);
    document.body.appendChild(installModal);
  }

  function renderInstallModal() {
    var st = isStandalone();
    var body = '';
    if (st) {
      body = '<p class="nv-im-done">✓ ' + T.installDone + '</p>';
    } else {
      if (deferredPrompt) {
        body += '<button type="button" class="nv-im-now" id="nvInstallNow">' + IC.install + '<span>' + T.installNow + '</span></button>';
      }
      var cur = currentPlatformIndex();
      body += '<div class="nv-im-steps">';
      for (var i = 0; i < T.installOs.length; i++) {
        body += '<div class="nv-im-step' + (i === cur ? ' is-cur' : '') + '">' +
          '<div class="nv-im-os"><span>' + T.installOs[i] + '</span>' +
          (i === cur ? '<span class="nv-im-cur-tag">✓ ' + pvEsc(pvT('pwa.thisDevice', LANG === 'en' ? 'This device' : '이 기기')) + '</span>' : '') +
          '</div><p>' + T.installSteps[i] + '</p></div>';
      }
      body += '</div><p class="nv-im-note">' + T.installNote + '</p>';
    }
    installModal.innerHTML =
      '<div class="nv-im-head"><span class="nv-im-badge">' + IC.install + '</span>' +
      '<div><h2 class="nv-im-title" id="nvInstallTitle">' + T.installTitle + '</h2>' +
      '<p class="nv-im-lead">' + T.installLead + '</p></div>' +
      '<button type="button" class="nv-im-x" id="nvInstallX" aria-label="' + T.close + '">×</button></div>' +
      body +
      (st ? '' : '<button type="button" class="nv-im-close" id="nvInstallClose">' + T.close + '</button>');
    var x = installModal.querySelector('#nvInstallX');
    if (x) x.addEventListener('click', closeInstallGuide);
    var cl = installModal.querySelector('#nvInstallClose');
    if (cl) cl.addEventListener('click', closeInstallGuide);
    var now = installModal.querySelector('#nvInstallNow');
    if (now) now.addEventListener('click', function () { closeInstallGuide(); doInstallPrompt(); });
  }

  function openInstallGuide() {
    ensureInstallModal();
    renderInstallModal();
    hideChat();
    installReturnFocus = document.activeElement;
    installOv.classList.add('is-open');
    installModal.classList.add('is-open');
    document.documentElement.classList.add('nv-install-open');
    try { installModal.querySelector('#nvInstallX').focus({ preventScroll: true }); } catch (e) {}
  }

  function closeInstallGuide() {
    if (!installModal) return;
    installOv.classList.remove('is-open');
    installModal.classList.remove('is-open');
    document.documentElement.classList.remove('nv-install-open');
    if (chatPending || (window.Tawk_API && window.Tawk_API.maximize)) showChat();
    if (installReturnFocus && installReturnFocus.focus) {
      try { installReturnFocus.focus({ preventScroll: true }); } catch (e) {}
    }
    installReturnFocus = null;
  }

  function doInstallPrompt() {
    if (!deferredPrompt) return false;
    var ev = deferredPrompt;
    deferredPrompt = null;
    try { ev.prompt(); } catch (e) {}
    try { ev.userChoice && ev.userChoice.then(function () { syncInstallLabels(); }, function () {}); } catch (e) {}
    hideFor7Days();
    removeBanner();
    return true;
  }

  function startInstall() {
    try {
      var d = document.getElementById('nvDrawer');
      if (d && d.classList.contains('is-open')) { var c = document.getElementById('nvDrawerClose'); if (c) c.click(); }
    } catch (e) {}
    if (sheet && sheet.classList.contains('is-open')) closeSheet();
    if (isStandalone()) { openInstallGuide(); return; }
    if (deferredPrompt) { doInstallPrompt(); return; }
    openInstallGuide();
  }

  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-nv-install]') : null;
    if (!t) return;
    e.preventDefault();
    statsHit('download');
    startInstall();
  });

  /* v42 — 회사소개서 PDF(a[download])·QR 다운로드 버튼([data-nv-download]) 클릭 시 다운로드 +1 */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[download], [data-nv-download]') : null;
    if (a) statsHit('download');
  }, true);

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) {}
    return window.navigator.standalone === true;
  }

  function isHidden() {
    try {
      var until = parseInt(window.localStorage.getItem(HIDE_KEY) || '0', 10);
      return until > Date.now();
    } catch (e) {
      return false;
    }
  }

  function hideFor7Days() {
    try {
      window.localStorage.setItem(HIDE_KEY, String(Date.now() + HIDE_MS));
    } catch (e) {}
  }

  /* ---------- SVG icons (단색 인라인, currentColor) ---------- */
  function svg(inner, size) {
    return '<svg viewBox="0 0 24 24" width="' + (size || 24) + '" height="' + (size || 24) +
      '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      inner + '</svg>';
  }
  var IC = {
    home: svg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.2V21h13V9.2"/><path d="M9.5 21v-6h5v6"/>'),
    news: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M7.5 8.5h9M7.5 12h9M7.5 15.5h5.5"/>'),
    tools: svg('<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7h7"/><path d="M8.5 11.4h.01M12 11.4h.01M15.5 11.4h.01M8.5 15.2h.01M12 15.2h.01M15.5 15.2h.01M8.5 18.4h7"/>'),
    store: svg('<path d="M5.8 8h12.4l1.1 12.2H4.7L5.8 8z"/><path d="M9 8V6.2a3 3 0 0 1 6 0V8"/>'),
    more: svg('<rect x="4" y="4" width="6.4" height="6.4" rx="1.6"/><rect x="13.6" y="4" width="6.4" height="6.4" rx="1.6"/><rect x="4" y="13.6" width="6.4" height="6.4" rx="1.6"/><rect x="13.6" y="13.6" width="6.4" height="6.4" rx="1.6"/>'),
    spark: svg('<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9L12 3.5z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z"/>'),
    doc: svg('<path d="M7 3.5h7l4 4V20.5H7z"/><path d="M14 3.5v4h4"/><path d="M9.5 12h5M9.5 15.5h5"/>'),
    pdf: svg('<path d="M12 4v10"/><path d="M8 10.5 12 14.5l4-4"/><path d="M5 19.5h14"/>'),
    brief: svg('<path d="M4.5 5.5h15v13h-15z"/><path d="M8 9.5h8M8 12.5h8M8 15.5h5"/>'),
    globe: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.9 5.2 3.9 8.5s-1.3 6.1-3.9 8.5c-2.6-2.4-3.9-5.2-3.9-8.5s1.3-6.1 3.9-8.5z"/>'),
    mail: svg('<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4.5 7 7.5 6 7.5-6"/>'),
    chat: svg('<path d="M4 5.5h16v10.6H9.6L5 19.6V16H4z"/><path d="M8.4 10.2h.01M12 10.2h.01M15.6 10.2h.01"/>'),
    lock: svg('<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><path d="M12 14.3v2.2"/>'),
    install: svg('<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M12 7v7M9 11.2l3 3 3-3"/>')
  };

  /* ---------- i18n (한국어 / English) ---------- */
  var LANG = (document.documentElement.lang || 'ko').toLowerCase().indexOf('en') === 0 ? 'en' : 'ko';
  var TXT = {
    ko: {
      tabbar: '앱 메뉴',
      tabs: [
        { key: 'home', label: '홈', href: '/app/', icon: 'home' },
        { key: 'news', label: '뉴스', href: '/news/', icon: 'news' },
        { key: 'tools', label: '도구', href: '/tools/', icon: 'tools' },
        { key: 'store', label: '스토어', href: '/store/', icon: 'store' },
        { key: 'more', label: '전체', icon: 'more' }
      ],
      sheetTitle: '전체 메뉴',
      sheetClose: '메뉴 닫기',
      sheetItems: [
        { label: '앱 홈', href: '/app/', icon: 'home' },
        { label: '노르미브 뉴스', href: '/news/', icon: 'news' },
        { label: '무료 웹 도구', href: '/tools/', icon: 'tools' },
        { label: '스토어 (크몽 · Gumroad)', href: '/store/', icon: 'store' },
        { label: '실시간 상담 열기', action: 'chat', icon: 'chat' },
        { label: '앱 설치', action: 'install', icon: 'install' },
        { label: '오늘의 운세 · 엔터', href: '/entertainment/#fortune', icon: 'spark' },
        { label: '브리핑', href: '/briefings/', icon: 'brief' },
        { label: '공식 회사소개서', href: '/', icon: 'doc' },
        { label: '회사소개서 PDF', href: '/normiv_company_profile_ko.pdf', icon: 'pdf', download: true },
        { label: '영문 허브 (EN)', href: '/en/', icon: 'globe' },
        { label: '문의하기', href: 'mailto:globalbriefdaily1@gmail.com', icon: 'mail' },
        { label: '관리자', href: '/admin/', icon: 'lock' }
      ],
      install: '앱 설치',
      installed: '설치됨',
      installHint: '브라우저 메뉴의 ‘홈 화면에 추가’를 선택하세요',
      installTitle: '노르미브 앱 설치 안내',
      installLead: '홈 화면에 추가하면 앱처럼 바로 열려요. 아래 방법을 따라 해 주세요.',
      installNow: '지금 설치하기',
      installDone: '이미 노르미브 앱이 설치되어 실행 중이에요.',
      installNote: '카카오톡 같은 인앱 브라우저에서는 설치가 안 될 수 있어요. Chrome·Safari에서 열어 주세요.',
      installOs: ['Android Chrome', 'iPhone Safari', 'PC Chrome · Edge'],
      installSteps: [
        '오른쪽 위 ⋮ 메뉴 → ‘앱 설치’ 또는 ‘홈 화면에 추가’를 누르세요.',
        '하단 공유(↑) 버튼 → ‘홈 화면에 추가’를 누르세요.',
        '주소창 오른쪽의 설치 아이콘을 누르거나 메뉴 → ‘앱 설치’를 선택하세요.'
      ],
      close: '닫기',
      foot: 'NORMIV · 노르미브 — 일상을 돕는 실용 도구'
    },
    en: {
      tabbar: 'App menu',
      tabs: [
        { key: 'home', label: 'Home', href: '/app/', icon: 'home' },
        { key: 'news', label: 'News', href: '/news/', icon: 'news' },
        { key: 'tools', label: 'Tools', href: '/tools/', icon: 'tools' },
        { key: 'store', label: 'Store', href: '/store/', icon: 'store' },
        { key: 'more', label: 'More', icon: 'more' }
      ],
      sheetTitle: 'Menu',
      sheetClose: 'Close menu',
      sheetItems: [
        { label: 'App Home', href: '/app/', icon: 'home' },
        { label: 'Normiv News', href: '/news/', icon: 'news' },
        { label: 'Free Web Tools', href: '/tools/', icon: 'tools' },
        { label: 'Store (Kmong · Gumroad)', href: '/store/', icon: 'store' },
        { label: 'Open live chat', action: 'chat', icon: 'chat' },
        { label: 'Install app', action: 'install', icon: 'install' },
        { label: 'Fortune · Entertainment', href: '/entertainment/#fortune', icon: 'spark' },
        { label: 'Briefings', href: '/briefings/', icon: 'brief' },
        { label: 'Official Company Profile', href: '/', icon: 'doc' },
        { label: 'Company Profile PDF (EN)', href: '/normiv_company_profile_en.pdf', icon: 'pdf', download: true },
        { label: 'Korean Hub (KO)', href: '/', icon: 'globe' },
        { label: 'Contact', href: 'mailto:globalbriefdaily1@gmail.com', icon: 'mail' },
        { label: 'Admin', href: '/admin/', icon: 'lock' }
      ],
      install: 'Install app',
      installed: 'Installed',
      installHint: 'Use “Add to Home screen” in your browser menu',
      installTitle: 'Install the Normiv app',
      installLead: 'Add it to your home screen to open it just like an app. Follow the steps below.',
      installNow: 'Install now',
      installDone: 'The Normiv app is already installed and running.',
      installNote: 'In-app browsers (e.g. KakaoTalk) may not allow installation. Open this page in Chrome or Safari.',
      installOs: ['Android Chrome', 'iPhone Safari', 'PC Chrome · Edge'],
      installSteps: [
        'Tap the ⋮ menu at the top right → “Install app” or “Add to Home screen”.',
        'Tap the Share (↑) button → “Add to Home Screen”.',
        'Click the install icon at the right of the address bar, or Menu → “Install app”.'
      ],
      close: 'Close',
      foot: 'NORMIV — practical tools for everyday life'
    }
  };
  function pvT(key, fallback) {
    try { if (window.normivI18n && window.normivI18n.t) { var v = window.normivI18n.t(key, null); if (v != null && v !== '') return v; } } catch (e) {}
    return fallback;
  }
  function pvEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; });
  }
  var bannerMode = 'install';
  function buildT() {
    var code = 'ko';
    try {
      if (window.normivI18n && window.normivI18n.getLang) code = window.normivI18n.getLang();
      else if (/^en/i.test(document.documentElement.lang || '')) code = 'en';
    } catch (e) {}
    if (code === 'en') { LANG = 'en'; return TXT.en; }
    if (code === 'ko') { LANG = 'ko'; return TXT.ko; }
    var has = false;
    try { has = !!(window.normivI18n && window.normivI18n.hasLocale && window.normivI18n.hasLocale(code)); } catch (e) {}
    if (!has) { LANG = 'ko'; return TXT.ko; }
    LANG = code;
    var b = TXT.ko;
    return {
      tabbar: pvT('pwa.tabbar', b.tabbar),
      tabs: [
        { key: 'home', label: pvT('pwa.tab.home', b.tabs[0].label), href: '/app/', icon: 'home' },
        { key: 'news', label: pvT('pwa.tab.news', b.tabs[1].label), href: '/news/', icon: 'news' },
        { key: 'tools', label: pvT('pwa.tab.tools', b.tabs[2].label), href: '/tools/', icon: 'tools' },
        { key: 'store', label: pvT('pwa.tab.store', b.tabs[3].label), href: '/store/', icon: 'store' },
        { key: 'more', label: pvT('pwa.tab.more', b.tabs[4].label), icon: 'more' }
      ],
      sheetTitle: pvT('pwa.sheet.title', b.sheetTitle),
      sheetClose: pvT('pwa.sheet.close', b.sheetClose),
      sheetItems: [
        { label: pvT('pwa.sheet.home', b.sheetItems[0].label), href: '/app/', icon: 'home' },
        { label: pvT('pwa.sheet.news', b.sheetItems[1].label), href: '/news/', icon: 'news' },
        { label: pvT('pwa.sheet.tools', b.sheetItems[2].label), href: '/tools/', icon: 'tools' },
        { label: pvT('pwa.sheet.store', b.sheetItems[3].label), href: '/store/', icon: 'store' },
        { label: pvT('pwa.sheet.chat', b.sheetItems[4].label), action: 'chat', icon: 'chat' },
        { label: pvT('pwa.sheet.install', b.sheetItems[5].label), action: 'install', icon: 'install' },
        { label: pvT('pwa.sheet.fortune', b.sheetItems[6].label), href: '/entertainment/#fortune', icon: 'spark' },
        { label: pvT('pwa.sheet.brief', b.sheetItems[7].label), href: '/briefings/', icon: 'brief' },
        { label: pvT('pwa.sheet.profile', b.sheetItems[8].label), href: '/', icon: 'doc' },
        { label: pvT('pwa.sheet.pdf', b.sheetItems[9].label), href: '/normiv_company_profile_ko.pdf', icon: 'pdf', download: true },
        { label: pvT('pwa.sheet.en', b.sheetItems[10].label), href: '/en/', icon: 'globe' },
        { label: pvT('pwa.sheet.contact', b.sheetItems[11].label), href: 'mailto:globalbriefdaily1@gmail.com', icon: 'mail' },
        { label: pvT('app.drawer.admin', b.sheetItems[12].label), href: '/admin/', icon: 'lock' }
      ],
      install: pvT('pwa.install', b.install),
      installed: pvT('pwa.installed', b.installed),
      installHint: pvT('pwa.installHint', b.installHint),
      installTitle: pvT('pwa.installTitle', b.installTitle),
      installLead: pvT('pwa.installLead', b.installLead),
      installNow: pvT('pwa.installNow', b.installNow),
      installDone: pvT('pwa.installDone', b.installDone),
      installNote: pvT('pwa.installNote', b.installNote),
      installOs: b.installOs,
      installSteps: [
        pvT('pwa.installStep.1', b.installSteps[0]),
        pvT('pwa.installStep.2', b.installSteps[1]),
        pvT('pwa.installStep.3', b.installSteps[2])
      ],
      close: pvT('pwa.close', b.close),
      foot: pvT('pwa.foot', b.foot)
    };
  }
  var T = buildT();

  function refreshPwaI18n() {
    try {
      var old = document.querySelector('.nv-tabbar');
      if (old && old.parentNode) old.parentNode.removeChild(old);
      injectTabbar();
      if (sheet) {
        if (sheet.classList.contains('is-open')) closeSheet();
        if (sheetOv && sheetOv.parentNode) sheetOv.parentNode.removeChild(sheetOv);
        if (sheet.parentNode) sheet.parentNode.removeChild(sheet);
        sheet = null; sheetOv = null;
      }
      syncInstallLabels();
      if (installModal && installModal.classList.contains('is-open')) renderInstallModal();
      if (banner && banner.parentNode) {
        var bm = bannerMode;
        banner.parentNode.removeChild(banner);
        banner = null;
        showBanner(bm);
      }
      var ta = document.querySelector('.nv-tabbar');
      if (ta) ta.setAttribute('aria-label', T.tabbar);
    } catch (e) {}
  }
  document.addEventListener('normiv:langchange', function () { T = buildT(); refreshPwaI18n(); });

  /* ---------- CSS (tab bar + sheet + banner) ---------- */
  function injectStyle() {
    if (document.getElementById('nv-pwa-style')) return;
    var css = '' +
      /* v33 install banner (offset above the tab bar on phones) */
      '.nv-pwa-banner{position:fixed;left:50%;bottom:calc(12px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);' +
      'width:min(560px,calc(100vw - 24px));box-sizing:border-box;display:flex;align-items:center;gap:10px;' +
      'padding:10px 12px 10px 14px;background:#FFFFFF;border:1px solid #E6E1D6;border-radius:14px;' +
      'box-shadow:0 8px 24px rgba(6,63,61,.16);z-index:9400;font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif;' +
      'color:#1B1F24;line-height:1.35;animation:nvPwaIn .28s ease-out}' +
      '@keyframes nvPwaIn{from{opacity:0;transform:translate(-50%,10px)}to{opacity:1;transform:translate(-50%,0)}}' +
      '.nv-pwa-banner[hidden]{display:none}' +
      '.nv-pwa-ico{flex:0 0 auto;width:34px;height:34px;border-radius:8px;display:block}' +
      '.nv-pwa-txt{flex:1 1 auto;min-width:0;font-size:13px;font-weight:600;letter-spacing:-.01em}' +
      '.nv-pwa-txt small{display:block;margin-top:1px;font-size:11.5px;font-weight:400;color:#5B6470}' +
      '.nv-pwa-act{flex:0 0 auto;border:0;border-radius:999px;padding:8px 13px;font-size:12.5px;font-weight:700;' +
      'font-family:inherit;background:#00645E;color:#fff;cursor:pointer;white-space:nowrap}' +
      '.nv-pwa-act:active{background:#004A46}' +
      '.nv-pwa-x{flex:0 0 auto;border:0;background:transparent;color:#5B6470;font-size:18px;line-height:1;' +
      'width:28px;height:28px;border-radius:999px;cursor:pointer;padding:0}' +
      '.nv-pwa-x:active{background:#EEF0F2}' +
      '@media (max-width:380px){.nv-pwa-banner{gap:8px;padding:9px 10px 9px 12px}.nv-pwa-txt{font-size:12.5px}}' +
      /* bottom tab bar — hidden by default (desktop web preserved) */
      '.nv-tabbar{display:none;position:fixed;left:0;right:0;bottom:0;z-index:9000;box-sizing:border-box;' +
      'background:rgba(255,255,255,.97);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);' +
      'border-top:1px solid #E6E1D6;box-shadow:0 -6px 20px rgba(6,63,61,.08);' +
      'padding:5px 4px calc(5px + env(safe-area-inset-bottom,0px));' +
      'font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic","Segoe UI",Roboto,system-ui,sans-serif}' +
      '.nv-tabbar-item{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;' +
      'border:0;background:transparent;padding:4px 2px;min-height:46px;color:#6B747E;text-decoration:none;' +
      'font:inherit;font-size:11px;font-weight:500;line-height:1.15;letter-spacing:-.01em;cursor:pointer;' +
      '-webkit-tap-highlight-color:transparent;text-align:center;white-space:nowrap}' +
      '.nv-tabbar-item svg{display:block;width:23px;height:23px;flex:none}' +
      '.nv-tabbar-item:active{color:#004A46}' +
      '.nv-tabbar-item.is-active{color:#00645E;font-weight:700}' +
      '.nv-tabbar-item.is-active svg{stroke-width:2.1}' +
      '@media (max-width:768px){.nv-tabbar{display:flex}}' +
      '@media (display-mode:standalone){.nv-tabbar{display:flex}}' +
      /* give page content room above the tab bar */
      '@media (max-width:768px){html.nv-has-tabbar body{padding-bottom:calc(62px + env(safe-area-inset-bottom,0px)) !important}' +
      'html.nv-has-tabbar.nv-app-shell body{padding-bottom:0 !important}' +
      'html.nv-has-tabbar .mobile-quicknav-bar{display:none !important}' +
      'html.nv-has-tabbar .news-bar{display:none !important}' +
      'html.nv-has-tabbar .nv-pwa-banner{bottom:calc(74px + env(safe-area-inset-bottom,0px))}}' +
      '@media (display-mode:standalone){html.nv-has-tabbar body{padding-bottom:calc(62px + env(safe-area-inset-bottom,0px)) !important}' +
      'html.nv-has-tabbar.nv-app-shell body{padding-bottom:0 !important}' +
      'html.nv-has-tabbar .mobile-quicknav-bar{display:none !important}' +
      'html.nv-has-tabbar .news-bar{display:none !important}' +
      'html.nv-has-tabbar .nv-pwa-banner{bottom:calc(74px + env(safe-area-inset-bottom,0px))}}' +
      /* bottom sheet */
      '.nv-sheet-ov{position:fixed;inset:0;background:rgba(8,26,25,.48);z-index:9500;opacity:0;pointer-events:none;transition:opacity .22s ease}' +
      '.nv-sheet-ov.is-open{opacity:1;pointer-events:auto}' +
      '.nv-sheet{position:fixed;left:0;right:0;bottom:0;z-index:9600;box-sizing:border-box;background:#FFFFFF;' +
      'border-radius:22px 22px 0 0;max-height:84vh;max-height:84dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;' +
      'padding:8px 16px calc(14px + env(safe-area-inset-bottom,0px));transform:translateY(105%);visibility:hidden;' +
      'transition:transform .26s cubic-bezier(.22,.61,.36,1),visibility 0s linear .26s;' +
      'box-shadow:0 -12px 40px rgba(6,63,61,.24);color:#1B1F24;' +
      'font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic","Segoe UI",Roboto,system-ui,sans-serif}' +
      '.nv-sheet.is-open{transform:translateY(0);visibility:visible;transition:transform .26s cubic-bezier(.22,.61,.36,1),visibility 0s}' +
      '.nv-sheet-grip{width:40px;height:4px;border-radius:999px;background:#D8D3C7;margin:4px auto 8px}' +
      '.nv-sheet-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:2px 2px 10px}' +
      '.nv-sheet-title{margin:0;font-size:16px;font-weight:700;letter-spacing:-.01em;color:#063F3D}' +
      '.nv-sheet-x{flex:none;width:36px;height:36px;border:0;border-radius:999px;background:#F1EFE9;color:#3E4750;' +
      'font-size:20px;line-height:1;cursor:pointer;font-family:inherit;padding:0}' +
      '.nv-sheet-x:active{background:#E4E0D5}' +
      '.nv-sheet-list{display:flex;flex-direction:column}' +
      '.nv-sheet-item{display:flex;align-items:center;gap:12px;min-height:50px;padding:10px 4px;border-top:1px solid #EFECE4;' +
      'color:#1B1F24;text-decoration:none;font:inherit;font-size:14.5px;font-weight:500;background:transparent;border-left:0;border-right:0;border-bottom:0;text-align:left;cursor:pointer;box-sizing:border-box;width:100%}' +
      '.nv-sheet-item:active{background:#F7F5EF}' +
      '.nv-sheet-ico{flex:none;width:34px;height:34px;border-radius:10px;background:#E3EFED;color:#00645E;display:flex;align-items:center;justify-content:center}' +
      '.nv-sheet-ico svg{width:19px;height:19px}' +
      '.nv-sheet-lb{flex:1 1 auto;min-width:0;line-height:1.3;word-break:keep-all}' +
      '.nv-sheet-chev{flex:none;color:#B3B9BF;font-size:18px;line-height:1}' +
      '.nv-sheet-install{margin-top:10px;display:flex;align-items:center;justify-content:center;gap:8px;width:100%;' +
      'border:0;border-radius:12px;padding:13px 14px;background:#00645E;color:#fff;font:inherit;font-size:14px;font-weight:700;cursor:pointer}' +
      '.nv-sheet-install[hidden],.nv-sheet-hint[hidden]{display:none}' +
      '.nv-sheet-install:active{background:#004A46}' +
      '.nv-sheet-install svg{width:19px;height:19px}' +
      '.nv-sheet-hint{margin:10px 2px 0;font-size:12px;line-height:1.5;color:#6B747E;text-align:center}' +
      '.nv-sheet-foot{margin:12px 0 0;padding-top:10px;border-top:1px solid #EFECE4;font-size:11px;letter-spacing:.08em;color:#9AA1A9;text-align:center}' +
      'html.nv-sheet-open,html.nv-sheet-open body{overflow:hidden}' +
      /* v35 install guide modal */
      '.nv-install-ov{position:fixed;inset:0;z-index:9940;background:rgba(8,26,25,.56);opacity:0;pointer-events:none;transition:opacity .2s ease}' +
      '.nv-install-ov.is-open{opacity:1;pointer-events:auto}' +
      '.nv-install-modal{position:fixed;left:50%;top:50%;z-index:9950;box-sizing:border-box;width:min(430px,calc(100vw - 28px));' +
      'max-height:86vh;max-height:86dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;background:#FFFFFF;border-radius:20px;padding:20px 18px 16px;' +
      'box-shadow:0 24px 60px rgba(6,63,61,.32);color:#1B1F24;font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic","Segoe UI",Roboto,system-ui,sans-serif;' +
      'opacity:0;pointer-events:none;transform:translate(-50%,-46%) scale(.98);transition:opacity .2s ease,transform .2s ease}' +
      '.nv-install-modal.is-open{opacity:1;pointer-events:auto;transform:translate(-50%,-50%) scale(1)}' +
      '.nv-im-head{display:flex;align-items:flex-start;gap:12px}' +
      '.nv-im-badge{flex:none;width:42px;height:42px;border-radius:13px;background:#E3EFED;color:#00645E;display:flex;align-items:center;justify-content:center}' +
      '.nv-im-badge svg{width:23px;height:23px}' +
      '.nv-im-title{margin:2px 0 4px;font-size:17px;font-weight:800;letter-spacing:-.02em;color:#063F3D;line-height:1.3}' +
      '.nv-im-lead{margin:0;font-size:12.5px;line-height:1.55;color:#5B6470;word-break:keep-all}' +
      '.nv-im-x{margin-left:auto;flex:none;width:34px;height:34px;border:0;border-radius:999px;background:#F1EFE9;color:#3E4750;font-size:20px;line-height:1;cursor:pointer;font-family:inherit;padding:0}' +
      '.nv-im-now{margin:16px 0 4px;display:flex;align-items:center;justify-content:center;gap:8px;width:100%;border:0;border-radius:13px;padding:14px;background:#00645E;color:#fff;font-family:inherit;font-size:14.5px;font-weight:800;cursor:pointer}' +
      '.nv-im-now:active{background:#004A46}' +
      '.nv-im-now svg{width:20px;height:20px}' +
      '.nv-im-steps{margin:14px 0 0;display:flex;flex-direction:column;gap:8px}' +
      '.nv-im-step{border:1px solid #E6E1D6;border-radius:14px;padding:11px 12px;background:#FBFAF6}' +
      '.nv-im-step.is-cur{border-color:#00645E;background:#E9F3F1}' +
      '.nv-im-os{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800;color:#063F3D;letter-spacing:.01em}' +
      '.nv-im-cur-tag{margin-left:auto;padding:2px 7px;border-radius:999px;background:#00645E;color:#fff;font-size:10px;font-weight:700;letter-spacing:.02em}' +
      '.nv-im-step p{margin:4px 0 0;font-size:12.5px;line-height:1.55;color:#3E4750;word-break:keep-all}' +
      '.nv-im-note{margin:12px 0 0;font-size:11.5px;line-height:1.5;color:#6B747E;word-break:keep-all}' +
      '.nv-im-done{margin:16px 0 4px;padding:14px;border-radius:14px;background:#E9F3F1;color:#00645E;font-size:13.5px;font-weight:700;line-height:1.5;text-align:center;word-break:keep-all}' +
      '.nv-im-close{margin-top:14px;width:100%;border:0;border-radius:13px;padding:12px;background:#F1EFE9;color:#3E4750;font-family:inherit;font-size:13.5px;font-weight:700;cursor:pointer}' +
      '.nv-im-close:active{background:#E4E0D5}' +
      '.is-installed .nv-install-ico{display:none}' +
      'html.nv-install-open,html.nv-install-open body{overflow:hidden}' +
      /* v42 stats pill + pickle invite banner */
      '.nv-stats-wrap{display:flex;justify-content:center;padding:6px 16px 0}' +
      '.nv-stats{margin:0;display:inline-flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 8px;padding:6px 14px;border:1px solid #E6E1D6;border-radius:999px;background:#FFFFFF;font-size:11.5px;font-weight:600;color:#5B6470;line-height:1.4;white-space:nowrap}' +
      '.nv-stats b{color:#00645E;font-weight:800;font-variant-numeric:tabular-nums}' +
      '.nv-stats-dot{color:#C9C3B4;font-weight:400}' +
      '.pickle-bn{margin:26px auto 0;max-width:760px;padding:0 16px}' +
      '.pickle-bn-in{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;padding:16px 18px;border:1px solid #E6E1D6;border-left:3px solid #B3996D;border-radius:14px;background:#FFFFFF}' +
      '.pickle-bn-tx{flex:1 1 240px;min-width:0}' +
      '.pickle-bn-eb{margin:0 0 2px;font-size:10.5px;font-weight:700;letter-spacing:.12em;color:#806A3F}' +
      '.pickle-bn-t{margin:0 0 2px;font-size:14.5px;font-weight:800;letter-spacing:-.01em;color:#063F3D;line-height:1.4}' +
      '.pickle-bn-d{margin:0;font-size:12px;line-height:1.5;color:#5B6470;word-break:keep-all}' +
      '.pickle-bn-btn{flex:none;display:inline-block;text-decoration:none;background:#00645E;color:#fff;font-size:12.5px;font-weight:700;padding:10px 15px;border-radius:999px;line-height:1.1}' +
      '.pickle-bn-btn:active{background:#004A46}' +
      '.pickle-bn-note{margin:6px 2px 0;font-size:10.5px;line-height:1.45;color:#8A929B}' +
      '@media (max-width:520px){.nv-stats{font-size:10.5px;padding:5px 11px;gap:2px 6px}.pickle-bn-btn{width:100%;text-align:center}}';
    var st = document.createElement('style');
    st.id = 'nv-pwa-style';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ---------- install banner (v33) ---------- */
  function removeBanner() {
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    banner = null;
  }

  function showBanner(mode) {
    if (banner || isStandalone() || isHidden()) return;
    bannerMode = mode;
    injectStyle();
    banner = document.createElement('div');
    banner.className = 'nv-pwa-banner';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', pvT('pwa.banner.regionAria', LANG === 'en' ? 'Add to home screen' : '홈 화면에 추가 안내'));

    var ico = document.createElement('img');
    ico.className = 'nv-pwa-ico';
    ico.src = '/icons/icon-192.png';
    ico.alt = '';
    ico.width = 34;
    ico.height = 34;

    var txt = document.createElement('div');
    txt.className = 'nv-pwa-txt';
    if (mode === 'ios') {
      txt.innerHTML = pvEsc(pvT('pwa.banner.addTitle', LANG === 'en' ? 'Add Normiv to your home screen' : '홈 화면에 추가하면 앱처럼 열려요')) +
        '<small>' + pvEsc(pvT('pwa.banner.iosStep', LANG === 'en' ? 'Tap Share → “Add to Home Screen”' : '하단 공유 버튼 → ‘홈 화면에 추가’를 누르세요')) + '</small>';
    } else {
      txt.innerHTML = pvEsc(pvT('pwa.banner.installTitle', LANG === 'en' ? 'Add Normiv to your home screen' : '노르미브를 앱처럼 홈 화면에 추가')) +
        '<small>' + pvEsc(pvT('pwa.banner.installSub', LANG === 'en' ? 'One tap installs it as an app' : '한 번 눌러 설치하면 다음부터 앱처럼 열려요')) + '</small>';
    }

    var act = document.createElement('button');
    act.type = 'button';
    act.className = 'nv-pwa-act';
    if (mode === 'ios') {
      act.textContent = pvT('pwa.banner.ok', LANG === 'en' ? 'OK' : '확인');
      act.setAttribute('aria-label', pvT('pwa.banner.okAria', LANG === 'en' ? 'Close notice' : '안내 닫기'));
      act.addEventListener('click', function () {
        hideFor7Days();
        removeBanner();
      });
    } else {
      act.textContent = pvT('pwa.banner.add', LANG === 'en' ? 'Add' : '추가');
      act.setAttribute('aria-label', pvT('pwa.banner.addAria', LANG === 'en' ? 'Add to home screen' : '홈 화면에 추가'));
      act.addEventListener('click', function () {
        if (!deferredPrompt) return;
        var ev = deferredPrompt;
        deferredPrompt = null;
        try { ev.prompt(); } catch (e) {}
        hideFor7Days();
        removeBanner();
      });
    }

    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'nv-pwa-x';
    x.textContent = '×';
    x.setAttribute('aria-label', pvT('pwa.banner.hide7', LANG === 'en' ? 'Hide for 7 days' : '7일간 보지 않기'));
    x.addEventListener('click', function () {
      hideFor7Days();
      removeBanner();
    });

    banner.appendChild(ico);
    banner.appendChild(txt);
    banner.appendChild(act);
    banner.appendChild(x);
    document.body.appendChild(banner);
  }

  /* ---------- bottom tab bar + bottom sheet ---------- */
  function activeKey(pathname) {
    var p = pathname || '/';
    if (p === '/app' || p.indexOf('/app/') === 0) return 'home';
    if (p.indexOf('/news') === 0) return 'news';
    if (p.indexOf('/tools') === 0) return 'tools';
    if (p.indexOf('/store') === 0) return 'store';
    return '';
  }

  var sheet = null, sheetOv = null, sheetOpener = null;

  function buildSheet() {
    if (sheet) return;
    sheetOv = document.createElement('div');
    sheetOv.className = 'nv-sheet-ov';
    sheetOv.id = 'nvSheetOv';
    sheetOv.setAttribute('aria-hidden', 'true');
    sheetOv.addEventListener('click', closeSheet);

    sheet = document.createElement('div');
    sheet.className = 'nv-sheet';
    sheet.id = 'nvSheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'nvSheetTitle');
    sheet.setAttribute('aria-hidden', 'true');

    var html = '<div class="nv-sheet-grip" aria-hidden="true"></div>' +
      '<div class="nv-sheet-head"><h2 class="nv-sheet-title" id="nvSheetTitle">' + T.sheetTitle + '</h2>' +
      '<button type="button" class="nv-sheet-x" id="nvSheetClose" aria-label="' + T.sheetClose + '">×</button></div>' +
      '<div class="nv-sheet-list">';
    T.sheetItems.forEach(function (it) {
      if (it.action === 'chat') {
        html += '<button type="button" class="nv-sheet-item" data-nv-chat>' +
          '<span class="nv-sheet-ico">' + IC.chat + '</span>' +
          '<span class="nv-sheet-lb">' + it.label + '</span>' +
          '<span class="nv-sheet-chev" aria-hidden="true">›</span></button>';
        return;
      }
      if (it.action === 'install') {
        html += '<button type="button" class="nv-sheet-item" data-nv-install>' +
          '<span class="nv-sheet-ico">' + IC.install + '</span>' +
          '<span class="nv-sheet-lb"><span class="nv-install-tx">' + it.label + '</span></span>' +
          '<span class="nv-sheet-chev" aria-hidden="true">›</span></button>';
        return;
      }
      var attrs = ' href="' + it.href + '"';
      if (it.href.indexOf('http') === 0) attrs += ' target="_blank" rel="noopener"';
      if (it.download) attrs += ' download';
      html += '<a class="nv-sheet-item"' + attrs + '>' +
        '<span class="nv-sheet-ico">' + IC[it.icon] + '</span>' +
        '<span class="nv-sheet-lb">' + it.label + '</span>' +
        '<span class="nv-sheet-chev" aria-hidden="true">›</span></a>';
    });
    html += '</div>' +
      '<p class="nv-sheet-foot">' + T.foot + '</p>';
    sheet.innerHTML = html;
    document.body.appendChild(sheetOv);
    document.body.appendChild(sheet);

    sheet.querySelector('#nvSheetClose').addEventListener('click', closeSheet);
    var chatItem = sheet.querySelector('[data-nv-chat]');
    if (chatItem) {
      chatItem.addEventListener('click', function () {
        closeSheet();
        openChat();
      });
    }
    syncInstallLabels();
  }

  function openSheet(opener) {
    buildSheet();
    sheetOpener = opener || document.activeElement;
    sheetOv.classList.add('is-open');
    sheet.classList.add('is-open');
    sheet.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('nv-sheet-open');
    hideChat();
    try { sheet.querySelector('#nvSheetClose').focus({ preventScroll: true }); } catch (e) {}
  }

  function closeSheet() {
    if (!sheet) return;
    sheet.classList.remove('is-open');
    sheetOv.classList.remove('is-open');
    sheet.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('nv-sheet-open');
    showChat();
    if (sheetOpener && sheetOpener.focus) {
      try { sheetOpener.focus({ preventScroll: true }); } catch (e) {}
    }
    sheetOpener = null;
  }

  function injectTabbar() {
    if (document.querySelector('.nv-tabbar')) return;
    injectStyle();
    var htmlCl = document.documentElement.classList;
    htmlCl.add('nv-has-tabbar');
    if (document.body && document.body.classList.contains('nv-app-shell')) htmlCl.add('nv-app-shell');

    var cur = activeKey(window.location.pathname);
    var nav = document.createElement('nav');
    nav.className = 'nv-tabbar';
    nav.setAttribute('aria-label', T.tabbar);
    var frag = '';
    T.tabs.forEach(function (tb) {
      var active = cur && tb.key === cur;
      var cls = 'nv-tabbar-item' + (active ? ' is-active' : '');
      if (tb.key === 'more') {
        frag += '<button type="button" class="' + cls + '" data-nv-tab="more">' + IC[tb.icon] +
          '<span class="nv-tabbar-lb">' + tb.label + '</span></button>';
      } else {
        frag += '<a class="' + cls + '" href="' + tb.href + '"' + (active ? ' aria-current="page"' : '') + '>' +
          IC[tb.icon] + '<span class="nv-tabbar-lb">' + tb.label + '</span></a>';
      }
    });
    nav.innerHTML = frag;
    document.body.appendChild(nav);
    var more = nav.querySelector('[data-nv-tab="more"]');
    if (more) {
      more.setAttribute('aria-haspopup', 'dialog');
      more.setAttribute('aria-expanded', 'false');
      more.addEventListener('click', function () {
        if (sheet && sheet.classList.contains('is-open')) { closeSheet(); return; }
        openSheet(more);
        more.setAttribute('aria-expanded', 'true');
      });
    }
    // keep aria-expanded in sync
    var obs = function () {
      if (more) more.setAttribute('aria-expanded', sheet && sheet.classList.contains('is-open') ? 'true' : 'false');
    };
    document.addEventListener('click', function () { window.setTimeout(obs, 0); }, true);
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    showBanner('install');
    syncInstallLabels();
    if (installModal && installModal.classList.contains('is-open')) renderInstallModal();
  });

  window.addEventListener('appinstalled', function () {
    hideFor7Days();
    removeBanner();
    deferredPrompt = null;
    syncInstallLabels();
    if (installModal && installModal.classList.contains('is-open')) renderInstallModal();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && installModal && installModal.classList.contains('is-open')) { closeInstallGuide(); return; }
    if (e.key === 'Escape' && sheet && sheet.classList.contains('is-open')) closeSheet();
  });

  function init() {
    injectTabbar();
    if (!NO_AUTO_CHAT) loadChat();
    syncInstallLabels();
    statsVisitOnce();
    statsLoad();
    if (isStandalone() || isHidden()) return;
    var ua = window.navigator.userAgent || '';
    var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var isSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    if (isSafari && !deferredPrompt) {
      window.setTimeout(function () { showBanner('ios'); }, 1600);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
