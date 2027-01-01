/* 노르미브 (Normiv) PWA — 서비스 워커 등록 + 「앱처럼 홈 화면에 추가」 안내 배너 (v33)
   - 방해되지 않는 하단 슬림 배너(팝업 아님) · 닫으면 7일간 숨김(localStorage)
   - 이미 앱(standalone)으로 실행 중이면 표시하지 않음
   - Android/Chrome: beforeinstallprompt 이벤트 기반 설치 버튼
   - iOS Safari: "공유 → 홈 화면에 추가" 한 줄 안내 */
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

  function injectStyle() {
    if (document.getElementById('nv-pwa-style')) return;
    var css = '' +
      '.nv-pwa-banner{position:fixed;left:50%;bottom:calc(12px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);' +
      'width:min(560px,calc(100vw - 24px));box-sizing:border-box;display:flex;align-items:center;gap:10px;' +
      'padding:10px 12px 10px 14px;background:#FFFFFF;border:1px solid #E6E1D6;border-radius:14px;' +
      'box-shadow:0 8px 24px rgba(6,63,61,.16);z-index:2147483000;font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif;' +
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
      '@media (max-width:380px){.nv-pwa-banner{gap:8px;padding:9px 10px 9px 12px}.nv-pwa-txt{font-size:12.5px}}';
    var st = document.createElement('style');
    st.id = 'nv-pwa-style';
    st.textContent = css;
    document.head.appendChild(st);
  }

  function removeBanner() {
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    banner = null;
  }

  function showBanner(mode) {
    if (banner || isStandalone() || isHidden()) return;
    injectStyle();
    banner = document.createElement('div');
    banner.className = 'nv-pwa-banner';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', '홈 화면에 추가 안내');

    var ico = document.createElement('img');
    ico.className = 'nv-pwa-ico';
    ico.src = '/icons/icon-192.png';
    ico.alt = '';
    ico.width = 34;
    ico.height = 34;

    var txt = document.createElement('div');
    txt.className = 'nv-pwa-txt';
    if (mode === 'ios') {
      txt.innerHTML = '홈 화면에 추가하면 앱처럼 열려요<small>하단 공유 버튼 → ‘홈 화면에 추가’를 누르세요</small>';
    } else {
      txt.innerHTML = '노르미브를 앱처럼 홈 화면에 추가<small>한 번 눌러 설치하면 다음부터 앱처럼 열려요</small>';
    }

    var act = document.createElement('button');
    act.type = 'button';
    act.className = 'nv-pwa-act';
    if (mode === 'ios') {
      act.textContent = '확인';
      act.setAttribute('aria-label', '안내 닫기');
      act.addEventListener('click', function () {
        hideFor7Days();
        removeBanner();
      });
    } else {
      act.textContent = '추가';
      act.setAttribute('aria-label', '홈 화면에 추가');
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
    x.setAttribute('aria-label', '7일간 보지 않기');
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

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    showBanner('install');
  });

  window.addEventListener('appinstalled', function () {
    hideFor7Days();
    removeBanner();
  });

  window.addEventListener('load', function () {
    if (isStandalone() || isHidden()) return;
    var ua = window.navigator.userAgent || '';
    var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var isSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    if (isSafari && !deferredPrompt) {
      window.setTimeout(function () { showBanner('ios'); }, 1600);
    }
  });
})();
