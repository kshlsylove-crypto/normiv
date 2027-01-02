/*!
 * Normiv i18n — 노르미브 0원 다국어 전환 엔진 (KO · EN · JA · ZH)
 * ------------------------------------------------------------------
 * - 외부 유료 번역 API 0원 · 외부 라이브러리 0 · 정적 locales/{ko,en,ja,zh}.json 만 사용
 * - 전환 대상: [data-i18n] textContent · [data-i18n-html] innerHTML
 *              [data-i18n-placeholder] placeholder · [data-i18n-aria] aria-label
 *              [data-i18n-title] title
 * - 저장: localStorage('normiv_lang') · URL 쿼리 ?lang=ko|en|ja|zh 지원
 * - 공개 훅: window.normivI18n.getLang() · .setLang(code) · .t(key, fallback, vars)
 *            .apply() · .SUPPORTED_LANGS · 확장 시 SUPPORTED_LANGS 배열에 항목만 추가
 * - 전환 완료/변경 시 document 에 'normiv:langchange' CustomEvent 발생
 *   (search.js · pwa.js 가 이 이벤트로 동적 문구를 다시 렌더한다)
 */
(function () {
  'use strict';

  /* 확장 지점: 언어를 더하려면 이 배열에 { code, short, label, htmlLang } 한 줄만 추가하고
     locales/{code}.json 을 같은 키 구조로 두면 된다. 예: zh-TW, vi, es */
  var SUPPORTED_LANGS = [
    { code: 'ko', short: 'KO', label: '한국어', english: 'Korean', htmlLang: 'ko' },
    { code: 'en', short: 'EN', label: 'English', english: 'English', htmlLang: 'en' },
    { code: 'ja', short: 'JA', label: '日本語', english: 'Japanese', htmlLang: 'ja' },
    { code: 'zh', short: 'ZH', label: '简体中文', english: 'Chinese (Simplified)', htmlLang: 'zh' }
  ];
  var DEFAULT_LANG = 'ko';
  var STORAGE_KEY = 'normiv_lang';
  var LOCALE_BASE = '/locales';
  var EVENT_NAME = 'normiv:langchange';

  var docEl = document.documentElement;
  var dicts = {};          // code -> { key: value }
  var loading = {};        // code -> Promise
  var currentLang = DEFAULT_LANG;
  var pageDefault = DEFAULT_LANG;
  var readyResolve = null;
  var readyPromise = new Promise(function (resolve) { readyResolve = resolve; });

  function normalizeCode(code) {
    if (!code) return '';
    var c = String(code).toLowerCase().replace(/_/g, '-');
    if (c === 'zh' || c.indexOf('zh-') === 0) return 'zh';
    if (c === 'ja' || c.indexOf('ja-') === 0) return 'ja';
    if (c === 'en' || c.indexOf('en-') === 0) return 'en';
    if (c === 'ko' || c.indexOf('ko-') === 0) return 'ko';
    return '';
  }
  function isSupported(code) {
    for (var i = 0; i < SUPPORTED_LANGS.length; i++) if (SUPPORTED_LANGS[i].code === code) return true;
    return false;
  }
  function langMeta(code) {
    for (var i = 0; i < SUPPORTED_LANGS.length; i++) if (SUPPORTED_LANGS[i].code === code) return SUPPORTED_LANGS[i];
    return SUPPORTED_LANGS[0];
  }
  function getQueryLang() {
    try {
      var m = /[?&]lang=([^&#]+)/i.exec(window.location.search || '');
      return m ? normalizeCode(decodeURIComponent(m[1])) : '';
    } catch (e) { return ''; }
  }
  function getStoredLang() {
    try { return normalizeCode(window.localStorage.getItem(STORAGE_KEY)); } catch (e) { return ''; }
  }
  function storeLang(code) {
    try { window.localStorage.setItem(STORAGE_KEY, code); } catch (e) {}
  }
  function updateUrl(code) {
    try {
      if (!window.history || !window.history.replaceState || !window.URL) return;
      var url = new window.URL(window.location.href);
      url.searchParams.set('lang', code);
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch (e) {}
  }
  function hasKey(d, key) {
    return !!d && Object.prototype.hasOwnProperty.call(d, key) && typeof d[key] === 'string';
  }

  /* ---------- 번역 조회 ---------- */
  function t(key, fallback, vars) {
    var d = dicts[currentLang] || dicts[DEFAULT_LANG];
    var v = hasKey(d, key) ? d[key] : null;
    if (v == null && fallback != null) v = fallback;
    if (v == null) return '';
    v = String(v);
    if (vars) {
      v = v.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? String(vars[k]) : m; });
    }
    return v;
  }

  /* ---------- locale JSON 로드(캐시) ---------- */
  function loadDict(code) {
    if (dicts[code]) return Promise.resolve(dicts[code]);
    if (loading[code]) return loading[code];
    loading[code] = fetch(LOCALE_BASE + '/' + code + '.json', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        dicts[code] = (d && typeof d === 'object') ? d : {};
        delete loading[code];
        return dicts[code];
      })
      .catch(function () {
        delete loading[code];
        return null;
      });
    return loading[code];
  }

  /* ---------- DOM 반영 ---------- */
  function apply(root) {
    root = root || document;
    var d = dicts[currentLang] || null;
    var i, els, el, k;

    els = root.querySelectorAll('[data-i18n]');
    for (i = 0; i < els.length; i++) {
      el = els[i]; k = el.getAttribute('data-i18n');
      if (hasKey(d, k)) el.textContent = d[k];
    }
    els = root.querySelectorAll('[data-i18n-html]');
    for (i = 0; i < els.length; i++) {
      el = els[i]; k = el.getAttribute('data-i18n-html');
      if (hasKey(d, k)) el.innerHTML = d[k];
    }
    els = root.querySelectorAll('[data-i18n-placeholder]');
    for (i = 0; i < els.length; i++) {
      el = els[i]; k = el.getAttribute('data-i18n-placeholder');
      if (hasKey(d, k)) el.setAttribute('placeholder', d[k]);
    }
    els = root.querySelectorAll('[data-i18n-aria]');
    for (i = 0; i < els.length; i++) {
      el = els[i]; k = el.getAttribute('data-i18n-aria');
      if (hasKey(d, k)) el.setAttribute('aria-label', d[k]);
    }
    els = root.querySelectorAll('[data-i18n-title]');
    for (i = 0; i < els.length; i++) {
      el = els[i]; k = el.getAttribute('data-i18n-title');
      if (hasKey(d, k)) el.setAttribute('title', d[k]);
    }

    var meta = langMeta(currentLang);
    docEl.setAttribute('lang', meta.htmlLang || meta.code);
    docEl.setAttribute('data-nv-lang', currentLang);
  }

  /* ---------- 언어 선택기 UI ---------- */
  function closeAllMenus(except) {
    var menus = document.querySelectorAll('.nv-lang-menu');
    for (var i = 0; i < menus.length; i++) {
      if (menus[i] === except) continue;
      menus[i].hidden = true;
      var btn = menus[i].parentNode && menus[i].parentNode.querySelector ? menus[i].parentNode.querySelector('.nv-lang-btn') : null;
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }
  }

  function buildDropdown(root) {
    root.innerHTML = '';
    if (root.classList) root.classList.add('nv-lang');

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nv-lang-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span class="nv-lang-globe" aria-hidden="true">🌐</span><span class="nv-lang-code"></span><span class="nv-lang-caret" aria-hidden="true">▾</span>';

    var menu = document.createElement('ul');
    menu.className = 'nv-lang-menu';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;

    SUPPORTED_LANGS.forEach(function (L) {
      var li = document.createElement('li');
      li.setAttribute('role', 'presentation');
      var opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'nv-lang-opt';
      opt.setAttribute('role', 'option');
      opt.setAttribute('data-lang', L.code);
      opt.setAttribute('lang', L.htmlLang || L.code);
      var native_ = document.createElement('span');
      native_.className = 'nv-lang-native';
      native_.textContent = L.label;
      var code_ = document.createElement('span');
      code_.className = 'nv-lang-code';
      code_.textContent = L.short;
      opt.appendChild(native_);
      opt.appendChild(code_);
      opt.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        menu.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
        setLang(L.code, { persist: true, url: true });
      });
      li.appendChild(opt);
      menu.appendChild(li);
    });

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var willOpen = !!menu.hidden;
      closeAllMenus();
      menu.hidden = !willOpen;
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });
    menu.addEventListener('click', function (e) { e.stopPropagation(); });

    root.appendChild(btn);
    root.appendChild(menu);
  }

  function buildDrawer(root) {
    root.innerHTML = '';
    if (root.classList) root.classList.add('nv-lang-drawer');
    var dt = document.createElement('div');
    dt.className = 'nv-lang-dt';
    var g = document.createElement('span');
    g.setAttribute('aria-hidden', 'true');
    g.textContent = '🌐';
    var tx = document.createElement('span');
    tx.className = 'nv-lang-dt-t';
    dt.appendChild(g);
    dt.appendChild(tx);
    root.appendChild(dt);
    SUPPORTED_LANGS.forEach(function (L) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'nv-lang-pill';
      b.setAttribute('data-lang', L.code);
      b.setAttribute('lang', L.htmlLang || L.code);
      b.textContent = L.short + ' · ' + L.label;
      b.addEventListener('click', function () {
        setLang(L.code, { persist: true, url: true });
      });
      root.appendChild(b);
    });
  }

  function buildLangUI() {
    var roots = document.querySelectorAll('[data-nv-lang]');
    for (var i = 0; i < roots.length; i++) {
      var variant = roots[i].getAttribute('data-nv-lang') || 'header';
      if (variant === 'drawer') buildDrawer(roots[i]);
      else buildDropdown(roots[i]);
    }
  }

  function syncLangUI() {
    var meta = langMeta(currentLang);
    var label = t('lang.select', '언어 선택');
    var codes = document.querySelectorAll('.nv-lang-btn .nv-lang-code');
    for (var i = 0; i < codes.length; i++) codes[i].textContent = meta.short;
    var btns = document.querySelectorAll('.nv-lang-btn');
    for (var j = 0; j < btns.length; j++) btns[j].setAttribute('aria-label', label);
    var opts = document.querySelectorAll('.nv-lang-opt');
    for (var k = 0; k < opts.length; k++) {
      var on = opts[k].getAttribute('data-lang') === currentLang;
      opts[k].setAttribute('aria-selected', on ? 'true' : 'false');
      if (opts[k].classList) { if (on) opts[k].classList.add('is-on'); else opts[k].classList.remove('is-on'); }
    }
    var pills = document.querySelectorAll('.nv-lang-pill');
    for (var p = 0; p < pills.length; p++) {
      var pon = pills[p].getAttribute('data-lang') === currentLang;
      pills[p].setAttribute('aria-pressed', pon ? 'true' : 'false');
      if (pills[p].classList) { if (pon) pills[p].classList.add('is-on'); else pills[p].classList.remove('is-on'); }
    }
    var dts = document.querySelectorAll('.nv-lang-dt-t');
    for (var q = 0; q < dts.length; q++) dts[q].textContent = label;
  }

  function emitChange() {
    try {
      var detail = { lang: currentLang, dict: dicts[currentLang] || null };
      var ev;
      if (typeof window.CustomEvent === 'function') {
        ev = new window.CustomEvent(EVENT_NAME, { detail: detail });
      } else {
        ev = document.createEvent('CustomEvent');
        ev.initCustomEvent(EVENT_NAME, false, false, detail);
      }
      document.dispatchEvent(ev);
    } catch (e) {}
  }

  /* ---------- 언어 전환 ---------- */
  function setLang(code, opts) {
    opts = opts || {};
    code = normalizeCode(code);
    if (!isSupported(code)) return Promise.resolve(currentLang);
    currentLang = code;
    if (opts.persist !== false) storeLang(code);
    if (opts.url) updateUrl(code);
    return loadDict(code).then(function (d) {
      if (!d && code !== DEFAULT_LANG) {
        /* 해당 언어 파일을 못 불러오면 기본 언어로 되돌린다 */
        currentLang = DEFAULT_LANG;
        return loadDict(DEFAULT_LANG).then(function () {
          apply(); syncLangUI(); emitChange();
          return currentLang;
        });
      }
      return loadDict(DEFAULT_LANG).then(function () {
        apply(); syncLangUI(); emitChange();
        return currentLang;
      });
    });
  }

  /* ---------- 초기화 ---------- */
  function init() {
    pageDefault = normalizeCode(docEl.getAttribute('lang')) || DEFAULT_LANG;
    if (!isSupported(pageDefault)) pageDefault = DEFAULT_LANG;

    var fromQuery = getQueryLang();
    if (fromQuery) storeLang(fromQuery);
    var initial = fromQuery || getStoredLang() || pageDefault;
    if (!isSupported(initial)) initial = DEFAULT_LANG;
    currentLang = initial;

    buildLangUI();
    syncLangUI();

    document.addEventListener('click', function (e) {
      var tgt = e.target;
      if (tgt && tgt.closest && tgt.closest('.nv-lang')) return;
      closeAllMenus();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAllMenus();
    });

    loadDict(DEFAULT_LANG).then(function (koDict) {
      if (currentLang === DEFAULT_LANG) return koDict;
      return loadDict(currentLang).then(function (d) {
        if (!d) currentLang = DEFAULT_LANG;
        return d || koDict;
      });
    }).then(function () {
      apply();
      syncLangUI();
      emitChange();
      if (readyResolve) { readyResolve(currentLang); readyResolve = null; }
    });
  }

  window.normivI18n = {
    SUPPORTED_LANGS: SUPPORTED_LANGS,
    DEFAULT_LANG: DEFAULT_LANG,
    STORAGE_KEY: STORAGE_KEY,
    EVENT_NAME: EVENT_NAME,
    getLang: function () { return currentLang; },
    getPageDefaultLang: function () { return pageDefault; },
    setLang: function (code, opts) {
      if (!opts) opts = { persist: true, url: true };
      return setLang(code, opts);
    },
    t: t,
    apply: apply,
    hasLocale: function (code) { var c = normalizeCode(code) || code; return !!dicts[c]; },
    ready: readyPromise
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
