/* 노르미브 (Normiv) v36 — 포털형 통합검색 · 실시간 날씨 · 메일·포털 바로가기 독
   0원 · 정적 search-index.json + 클라이언트 JS만으로 동작 (유료 API·서버·키 없음)
   1) 통합검색: 허브(/) · 앱 홈(/app/) 대형 검색창, /tools/ · /news/ · /store/ 컴팩트 검색창
      - 한글 초성(ㅈㅎㅅㄷ) · 부분일치 · 띄어쓰기 무시 · 생활·실무 동의어 확장
      - 카테고리 필터(전체·뉴스·도구·스토어·엔터) + 일치 개수
      - 결과 카드: 뉴스 Q&A 스니펫 · 도구 '바로 열기 →' · 스토어 상품
      - 하단/0건: 「찾는 내용이 없나요? 실시간 상담으로 물어보기 →」 → window.NormivChat.open()
      - Esc 닫기 · 바깥 클릭 닫기 · 열려 있는 동안 Tawk.to 버블 숨김(NormivChat.hide/show)
   2) 실시간 날씨 미니 위젯: Open-Meteo 무료 API(키 없음) — 기본 서울, 광주·부산·대구·대전·인천·제주 전환
      - 현재 기온 · 날씨 상태(WMO 코드 → 한국어) · 오늘 최저/최고 · 강수확률 · 기준 시각
      - '내 위치' 버튼을 누를 때만 Geolocation 사용(강제 요청 없음)
      - 실패 시 가짜 숫자 없이 '날씨 정보를 불러오지 못했어요 (새로고침)' 만 표시
   3) 메일·자주 쓰는 포털 원탭 독은 정적 HTML(새 탭 target=_blank rel=noopener) — 가짜 메일함 UI 없음
   외부 라이브러리 0 · 자체 CSS 주입(nv-portal-style) */
(function () {
  'use strict';

  var INDEX_URL = '/search-index.json';
  var RECENT_KEY = 'normiv_recent_q';
  var WX_KEY = 'normiv_wx_city';

  /* ======================================================================
     0. 스타일 주입 (nv-portal-style)
     ====================================================================== */
  function injectStyle() {
    if (document.getElementById('nv-portal-style')) return;
    var css = '' +
      /* portal section */
      '.nv-portal{position:relative;background:linear-gradient(180deg,#EDF5F3 0%,#F6FAF9 58%,#FAF9F5 100%);border-bottom:1px solid #DCE7E4;padding:16px 0 14px;' +
      'font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic","Segoe UI",Roboto,system-ui,sans-serif;color:#1B1F24}' +
      '.nv-portal .nvp-inner{max-width:820px;margin:0 auto;padding:0 16px;box-sizing:border-box}' +
      /* weather */
      '.nvp-wx{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;min-height:30px;margin:0 0 9px;font-size:12.5px;color:#063F3D}' +
      '.nvp-wx-load,.nvp-wx-err{font-size:12px;color:#5B6B6A}' +
      '.nvp-wx-row{display:inline-flex;align-items:center;flex-wrap:wrap;gap:4px 8px;min-width:0}' +
      '.nvp-wx-ico{font-size:19px;line-height:1;flex:none}' +
      '.nvp-wx-city{font-size:13px;font-weight:800;letter-spacing:-.01em}' +
      '.nvp-wx-temp{font-size:17px;font-weight:800;letter-spacing:-.02em;line-height:1}' +
      '.nvp-wx-cond{font-size:12.5px;font-weight:700}' +
      '.nvp-wx-sub{font-size:11.5px;font-weight:500;color:#4A6160}' +
      '.nvp-wx-time{font-size:11px;color:#6B7F7E}' +
      '.nvp-wx-sel{height:28px;border:1px solid #C9DBD8;border-radius:999px;background:#fff;color:#0B4A46;font-family:inherit;font-size:11.5px;font-weight:700;padding:0 6px 0 9px;cursor:pointer}' +
      '.nvp-wx-btn{height:28px;border:1px solid #C9DBD8;border-radius:999px;background:#fff;color:#00645E;font-family:inherit;font-size:11.5px;font-weight:700;padding:0 10px;cursor:pointer}' +
      '.nvp-wx-btn:active{background:#E3EFED}' +
      '.nvp-wx-retry{border:0;background:transparent;color:#00645E;font-family:inherit;font-size:12px;font-weight:700;text-decoration:underline;cursor:pointer;padding:4px 2px}' +
      /* search form */
      '.nvp-wrap{position:relative}' +
      '.nvp-form{display:flex;align-items:center;gap:8px;margin:0;background:#fff;border:1.6px solid #0B6B64;border-radius:999px;padding:5px 6px 5px 15px;' +
      'box-shadow:0 12px 28px -16px rgba(6,63,61,.5);box-sizing:border-box;transition:box-shadow .15s ease,border-color .15s ease}' +
      '.nvp-form:focus-within{border-color:#004A46;box-shadow:0 16px 34px -14px rgba(6,63,61,.55)}' +
      '.nvp-ico{flex:none;width:19px;height:19px;display:block;color:#00645E}' +
      '.nvp-input{flex:1 1 auto;min-width:0;width:100%;height:42px;border:0;outline:0;background:transparent;padding:0;margin:0;font-family:inherit;font-size:15px;font-weight:500;color:#12302E;letter-spacing:-.01em;-webkit-appearance:none;appearance:none}' +
      '.nvp-input::placeholder{color:#849693;font-weight:400}' +
      '.nvp-input::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none}' +
      '.nvp-input::-webkit-search-decoration{-webkit-appearance:none}' +
      '.nvp-submit{flex:none;height:40px;border:0;border-radius:999px;background:#00645E;color:#fff;font-family:inherit;font-size:13px;font-weight:800;letter-spacing:-.01em;padding:0 18px;cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}' +
      '.nvp-submit:hover{background:#004A46}' +
      '.nvp-submit:active{background:#004A46}' +
      /* popular chips row (static HTML) */
      '.nvp-chips{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:10px 0 0}' +
      '.nvp-chips-lb{font-size:11px;font-weight:800;color:#00645E;letter-spacing:.04em;margin-right:1px;white-space:nowrap}' +
      '.nvp-chip{flex:none;border:1px solid #C9DBD8;background:#fff;border-radius:999px;padding:6px 11px;font-family:inherit;font-size:12px;font-weight:600;line-height:1.15;color:#0B4A46;cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}' +
      '.nvp-chip:hover,.nvp-chip:focus-visible{background:#E3EFED}' +
      '.nvp-chip:active{background:#D6E8E5}' +
      /* value strip : why normiv */
      '.nvp-value{display:flex;gap:8px;margin:12px 0 0;padding:0;list-style:none}' +
      '.nvp-value li{position:relative;flex:1 1 0;min-width:0;padding:8px 10px 8px 21px;border-radius:12px;background:#fff;border:1px solid #D6E4E1;box-sizing:border-box}' +
      '.nvp-value li::before{content:"";position:absolute;left:10px;top:13px;width:6px;height:6px;border-radius:50%;background:#00645E}' +
      '.nvp-value strong{display:block;font-size:12px;font-weight:800;letter-spacing:-.01em;line-height:1.3;color:#063F3D;white-space:nowrap}' +
      '.nvp-value span{display:block;margin-top:1px;font-size:11px;font-weight:400;line-height:1.4;color:#566B6A;word-break:keep-all}' +
      /* dock : mail & portal shortcuts */
      '.nvp-dock{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:10px 0 0}' +
      '.nvp-dock-lb{font-size:11px;font-weight:800;color:#566B6A;letter-spacing:.04em;margin-right:1px;white-space:nowrap}' +
      '.nvp-dock a{display:inline-flex;align-items:center;gap:5px;padding:5px 10px 5px 5px;border-radius:999px;background:#fff;border:1px solid #D6E4E1;text-decoration:none;color:#12302E;font-size:12px;font-weight:600;line-height:1;white-space:nowrap;-webkit-tap-highlight-color:transparent}' +
      '.nvp-dock a:hover,.nvp-dock a:focus-visible{background:#E3EFED}' +
      '.nvp-dock-ico{flex:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;font-size:10px;font-weight:800;color:#fff;letter-spacing:0;line-height:1}' +
      '.nvp-d-gmail{background:#D93025}.nvp-d-naver{background:#03A857}.nvp-d-daum{background:#2E6FD9}.nvp-d-gov{background:#00645E}.nvp-d-ht{background:#243B6B}' +
      /* results panel */
      '.nvp-panel{position:absolute;left:0;right:0;top:calc(100% + 8px);z-index:9700;background:#fff;border:1px solid #D6E4E1;border-radius:18px;box-shadow:0 26px 54px -20px rgba(6,63,61,.45);overflow:hidden;text-align:left}' +
      '.nvp-panel[hidden]{display:none}' +
      '.nvp-panel-in{max-height:min(62vh,500px,var(--nvp-max,500px));overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px 12px 10px;box-sizing:border-box}' +
      '.nvp-ph{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding:0 4px 8px}' +
      '.nvp-ph-t{font-size:12.5px;font-weight:800;color:#063F3D;letter-spacing:-.01em}' +
      '.nvp-ph-c{font-size:11px;color:#6B7F7E;white-space:nowrap}' +
      '.nvp-tabs{display:flex;gap:6px;overflow-x:auto;padding:0 2px 10px;scrollbar-width:none}' +
      '.nvp-tabs::-webkit-scrollbar{display:none}' +
      '.nvp-tab{flex:none;border:1px solid #D6E4E1;background:#fff;color:#3E4F4E;border-radius:999px;padding:6px 11px;font-family:inherit;font-size:12px;font-weight:700;line-height:1.15;cursor:pointer;white-space:nowrap}' +
      '.nvp-tab b{font-weight:800;margin-left:3px;opacity:.75}' +
      '.nvp-tab.is-on{background:#00645E;border-color:#00645E;color:#fff}' +
      '.nvp-pop{display:flex;flex-wrap:wrap;gap:6px;padding:0 2px 6px}' +
      '.nvp-popbtn{flex:none;border:1px solid #C9DBD8;background:#F7FBFA;border-radius:999px;padding:8px 13px;font-family:inherit;font-size:12.5px;font-weight:700;color:#0B4A46;cursor:pointer}' +
      '.nvp-popbtn:hover{background:#E3EFED}' +
      '.nvp-list{display:flex;flex-direction:column;gap:6px}' +
      '.nvp-item{display:block;padding:11px 12px;border-radius:14px;border:1px solid #E3EDEB;background:#FBFCFC;text-decoration:none;color:#1B1F24;outline:none}' +
      '.nvp-item:hover,.nvp-item:focus-visible{background:#F0F7F5;border-color:#BFD8D4}' +
      '.nvp-item-top{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:4px}' +
      '.nvp-cat{flex:none;font-size:10.5px;font-weight:800;letter-spacing:.03em;padding:2px 7px;border-radius:6px;line-height:1.4}' +
      '.nvp-cat--news{background:#E8EFF8;color:#2F5B8E}.nvp-cat--tools{background:#E3EFED;color:#00645E}.nvp-cat--store{background:#FBF1DD;color:#8A6A2A}.nvp-cat--ent{background:#F1E9F6;color:#6A3E8B}' +
      '.nvp-badge{font-size:10.5px;font-weight:700;color:#00645E;background:#E7F3F1;border-radius:999px;padding:2px 8px;line-height:1.5;white-space:nowrap}' +
      '.nvp-price{margin-left:auto;font-size:12px;font-weight:800;color:#063F3D;white-space:nowrap}' +
      '.nvp-title{display:block;font-size:14px;font-weight:700;line-height:1.42;letter-spacing:-.01em;color:#14181D;word-break:keep-all}' +
      '.nvp-title mark{background:#FFEFB3;color:inherit;border-radius:3px;padding:0 1px}' +
      '.nvp-desc{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:3px;font-size:12px;line-height:1.5;color:#56626E;word-break:keep-all}' +
      '.nvp-go{display:inline-block;margin-top:6px;font-size:12px;font-weight:800;color:#00645E}' +
      '.nvp-go-sub{font-weight:500;color:#74827E}' +
      '.nvp-more{margin:8px 4px 0;font-size:11px;color:#74827E}' +
      '.nvp-empty{padding:16px 8px 8px;text-align:center}' +
      '.nvp-empty-t{margin:0;font-size:14px;font-weight:800;color:#063F3D;word-break:keep-all}' +
      '.nvp-empty-d{margin:5px 0 0;font-size:12px;line-height:1.5;color:#56626E;word-break:keep-all}' +
      '.nvp-foot{margin-top:8px;padding:10px 2px 2px;border-top:1px solid #E7EEEC}' +
      '.nvp-ask{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;border:0;border-radius:12px;padding:12px 10px;background:#00645E;color:#fff;font-family:inherit;font-size:12.5px;font-weight:800;letter-spacing:-.01em;cursor:pointer;line-height:1.3;word-break:keep-all}' +
      '.nvp-ask:active{background:#004A46}' +
      '.nvp-ask--ghost{background:#EAF4F2;color:#00645E}' +
      '.nvp-ask--ghost:active{background:#DAEBE8}' +
      /* compact search on sub pages (injected) */
      '.nvp-compact{max-width:720px;margin:0 auto;padding:12px 14px 0;box-sizing:border-box}' +
      '.nvp-compact-wrap{position:relative}' +
      '.nvp-form--compact{padding:3px 5px 3px 12px;border-width:1.4px;box-shadow:0 8px 18px -14px rgba(6,63,61,.45)}' +
      '.nvp-form--compact .nvp-ico{width:16px;height:16px}' +
      '.nvp-form--compact .nvp-input{height:36px;font-size:14px}' +
      '.nvp-form--compact .nvp-submit{height:34px;padding:0 14px;font-size:12.5px}' +
      /* mobile */
      '@media (max-width:640px){' +
      '.nv-portal{padding:12px 0 12px}' +
      '.nv-portal .nvp-inner{padding:0 14px}' +
      '.nvp-wx{margin:0 0 8px;gap:5px 6px}' +
      '.nvp-wx-sub{font-size:11px}' +
      '.nvp-input{font-size:15px;height:40px}' +
      '.nvp-submit{height:38px;padding:0 15px;font-size:12.5px}' +
      '.nvp-chips{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding-bottom:2px;margin:9px -14px 0;padding-left:14px;padding-right:14px}' +
      '.nvp-chips::-webkit-scrollbar{display:none}' +
      '.nvp-value{flex-direction:column;gap:5px;margin-top:10px}' +
      '.nvp-value li{flex:none;display:flex;align-items:baseline;gap:7px;padding:6px 10px 6px 20px}' +
      '.nvp-value li::before{top:12px}' +
      '.nvp-value strong{flex:none;font-size:11.5px}' +
      '.nvp-value span{margin-top:0;font-size:11px}' +
      '.nvp-dock{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;margin:9px -14px 0;padding:0 14px 2px}' +
      '.nvp-dock::-webkit-scrollbar{display:none}' +
      '.nvp-dock a{font-size:11.5px;padding:4px 9px 4px 4px}' +
      '.nvp-panel-in{max-height:min(66vh,520px,var(--nvp-max,520px));padding:10px 10px 8px}' +
      '.nvp-title{font-size:13.5px}' +
      '}' +
      '@media (max-width:360px){.nvp-submit{padding:0 12px}}';
    var st = document.createElement('style');
    st.id = 'nv-portal-style';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ======================================================================
     1. 공통 유틸
     ====================================================================== */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[\s\u00a0]+/g, '')
      .replace(/[‘’'"“”·.,!?()\[\]{}<>~_/\\|:;+\-—…]+/g, '');
  }
  function chosung(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) out += CHO.charAt(Math.floor((c - 0xAC00) / 588));
      else if (c >= 0x3131 && c <= 0x314E) out += String.fromCharCode(c);
      else if (c >= 33 && c <= 126) out += s.charAt(i).toLowerCase();
    }
    return out;
  }
  function readStore(key) {
    try { var v = window.localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function writeStore(key, val) {
    try { window.localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  var CAT_LABEL = { news: '뉴스', tools: '도구', store: '스토어', ent: '엔터' };
  var CATS = ['all', 'news', 'tools', 'store', 'ent'];
  var CAT_TXT = { all: '전체', news: '뉴스', tools: '도구', store: '스토어', ent: '엔터' };

  /* ======================================================================
     2. 검색 인덱스
     ====================================================================== */
  var idx = { data: null, loading: null, error: false };
  var S = { q: '', cat: 'all', open: false, wrap: null, form: null, input: null, panel: null, all: [] };

  function loadIndex() {
    if (idx.data) return Promise.resolve(idx.data);
    if (idx.loading) return idx.loading;
    idx.error = false;
    idx.loading = fetch(INDEX_URL, { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        d.items.forEach(function (it) {
          it._t = norm(it.title);
          it._k = norm((it.kw || []).join(' '));
          it._d = norm(it.desc || '');
          it._s = norm(it.sub || '');
          it._all = it._t + ' ' + it._k + ' ' + it._d + ' ' + it._s + ' ' + norm(it.source || '') + ' ' + norm(it.price || '');
          it._cho = chosung(it.title + ' ' + (it.kw || []).join(' '));
        });
        d._syn = Object.keys(d.synonyms || {}).map(function (k) {
          var v = d.synonyms[k];
          return [norm(k), (Array.isArray(v) ? v : [v]).map(norm)];
        });
        idx.data = d;
        return d;
      })
      .catch(function () { idx.error = true; idx.loading = null; return null; });
    return idx.loading;
  }

  function synFor(nt) {
    var out = [], d = idx.data;
    if (!d || !d._syn) return out;
    for (var i = 0; i < d._syn.length; i++) {
      var k = d._syn[i][0];
      if (!k) continue;
      if (k === nt || (nt.length >= 2 && k.indexOf(nt) >= 0) || (k.length >= 2 && nt.indexOf(k) >= 0)) {
        out = out.concat(d._syn[i][1]);
      }
    }
    return out;
  }

  function search(q) {
    var d = idx.data;
    if (!d) return [];
    var raw = String(q || '').trim();
    if (!raw) return [];
    var nq = norm(raw);
    if (!nq) return [];
    var toks = raw.split(/\s+/).filter(function (t) { return norm(t); });
    var choOnly = /^[ㄱ-ㅎ]+$/.test(nq);
    var out = [];
    for (var i = 0; i < d.items.length; i++) {
      var it = d.items[i], score = 0;
      if (choOnly) {
        if (it._cho.indexOf(nq) < 0) continue;
        score += 30 + (it._cho.indexOf(nq) === 0 ? 10 : 0);
      } else {
        var ok = true;
        for (var t = 0; t < toks.length; t++) {
          var nt = norm(toks[t]);
          var alts = [nt].concat(synFor(nt));
          var best = 0;
          for (var a = 0; a < alts.length; a++) {
            var alt = alts[a];
            if (!alt) continue;
            var w = 0;
            if (it._t.indexOf(alt) >= 0) w = 18;
            else if (it._k.indexOf(alt) >= 0) w = 8;
            else if (it._d.indexOf(alt) >= 0) w = 5;
            else if (it._all.indexOf(alt) >= 0) w = 3;
            if (a === 0 && w) w += 4;
            if (w && it._t.indexOf(alt) === 0) w += 5;
            if (w > best) best = w;
          }
          if (!best) { ok = false; break; }
          score += best;
        }
        if (!ok) continue;
        if (nq.length >= 2 && it._t.indexOf(nq) >= 0) score += 20;
        else if (nq.length >= 2 && it._all.indexOf(nq) >= 0) score += 8;
      }
      /* 계산기·도구를 살짝 위로(바로 쓸 수 있는 결과 우선) */
      if (it.kind === 'tool') score += 6;
      else if (it.kind === 'qa') score += 1;
      else if (it.kind === 'store') score += 1;
      out.push({ it: it, s: score });
    }
    out.sort(function (a, b) { return b.s - a.s; });
    return out.map(function (x) { return x.it; });
  }

  /* ======================================================================
     3. 최근 검색어
     ====================================================================== */
  function getRecent() {
    var v = readStore(RECENT_KEY);
    return Array.isArray(v) ? v.slice(0, 5) : [];
  }
  function addRecent(q) {
    q = String(q || '').trim();
    if (!q || q.length > 40) return;
    var list = getRecent().filter(function (x) { return x !== q; });
    list.unshift(q);
    writeStore(RECENT_KEY, list.slice(0, 5));
  }

  /* ======================================================================
     4. 결과 렌더
     ====================================================================== */
  function hl(text, q) {
    var out = esc(text || '');
    var toks = String(q || '').trim().split(/\s+/).filter(Boolean);
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!t) continue;
      try {
        out = out.replace(new RegExp(t, 'gi'), function (m) { return '<mark>' + m + '</mark>'; });
      } catch (e) {}
    }
    return out;
  }

  function itemHTML(it, q) {
    var cat = CAT_LABEL[it.cat] ? it.cat : 'news';
    var badge = it.badge ? '<span class="nvp-badge">' + esc(it.badge) + '</span>' : '';
    var price = it.price ? '<span class="nvp-price">' + esc(it.price) + '</span>' : '';
    var go = it.kind === 'tool' ? (it.cta || '바로 열기 →')
      : it.kind === 'store' ? '스토어에서 보기 →'
      : it.kind === 'ent' ? '바로 보기 →' : '해설 보기 →';
    var sub = it.kind === 'news' || it.kind === 'qa' ? (it.sub || '') : (it.sub || '');
    var attrs = ' href="' + esc(it.url) + '"';
    if (it.ext) attrs += ' target="_blank" rel="noopener"';
    return '<a class="nvp-item"' + attrs + ' data-nvp-hit>' +
      '<span class="nvp-item-top"><span class="nvp-cat nvp-cat--' + cat + '">' + CAT_LABEL[cat] + '</span>' + badge + price + '</span>' +
      '<span class="nvp-title">' + hl(it.title, q) + '</span>' +
      (it.desc ? '<span class="nvp-desc">' + esc(it.desc) + '</span>' : '') +
      '<span class="nvp-go">' + esc(go) + (sub ? ' <span class="nvp-go-sub">· ' + esc(sub) + '</span>' : '') + '</span>' +
      '</a>';
  }

  function askHTML(solid) {
    return '<div class="nvp-foot">' +
      '<button type="button" class="nvp-ask' + (solid ? '' : ' nvp-ask--ghost') + '" data-nvp-ask>찾는 내용이 없나요? 실시간 상담으로 물어보기 →</button>' +
      '</div>';
  }

  /* 모바일: 패널이 화면·하단 5탭 바를 넘지 않도록 남은 높이를 --nvp-max 로 전달 */
  function fitPanel() {
    if (!S.panel || S.panel.hidden) return;
    var top = S.panel.getBoundingClientRect().top;
    var vh = window.innerHeight || document.documentElement.clientHeight || 800;
    var limit = vh;
    var tb = document.querySelector('.nv-tabbar');
    if (tb) {
      var r = tb.getBoundingClientRect();
      if (r.height > 0 && r.top > top) limit = Math.min(limit, r.top);
    }
    var avail = Math.max(160, Math.floor(limit - top - (limit === vh ? 10 : 6)));
    S.panel.style.setProperty('--nvp-max', avail + 'px');
  }

  function render() {
    if (!S.panel) return;
    var q = S.q, html = '';
    if (!q.trim()) {
      var d = idx.data;
      html += '<div class="nvp-panel-in">';
      html += '<div class="nvp-ph"><span class="nvp-ph-t">인기 검색어</span><span class="nvp-ph-c">누르면 바로 검색</span></div>';
      if (d && d.popular) {
        html += '<div class="nvp-pop">' + d.popular.map(function (p) {
          return '<button type="button" class="nvp-popbtn" data-nvp-q="' + esc(p.q) + '">' + esc(p.label) + '</button>';
        }).join('') + '</div>';
      }
      var rec = getRecent();
      if (rec.length) {
        html += '<div class="nvp-ph" style="padding-top:8px"><span class="nvp-ph-t">최근 검색어</span><span class="nvp-ph-c"><button type="button" class="nvp-wx-retry" data-nvp-clear-recent style="font-size:11px">지우기</button></span></div>';
        html += '<div class="nvp-pop">' + rec.map(function (r) {
          return '<button type="button" class="nvp-popbtn" data-nvp-q="' + esc(r) + '">' + esc(r) + '</button>';
        }).join('') + '</div>';
      }
      html += askHTML(false);
      html += '</div>';
      S.panel.innerHTML = html;
      fitPanel();
      return;
    }
    if (!idx.data) {
      html += '<div class="nvp-panel-in">';
      if (idx.error) {
        html += '<div class="nvp-empty"><p class="nvp-empty-t">검색 데이터를 불러오지 못했어요</p>' +
          '<p class="nvp-empty-d">잠시 후 다시 시도하거나, 실시간 상담으로 물어보세요.</p></div>' + askHTML(true);
      } else {
        html += '<div class="nvp-empty"><p class="nvp-empty-t">검색 준비 중…</p></div>';
      }
      html += '</div>';
      S.panel.innerHTML = html;
      fitPanel();
      return;
    }
    var all = search(q);
    S.all = all;
    var counts = { all: all.length, news: 0, tools: 0, store: 0, ent: 0 };
    all.forEach(function (it) { if (counts[it.cat] != null) counts[it.cat]++; });
    var cat = S.cat;
    var list = cat === 'all' ? all : all.filter(function (it) { return it.cat === cat; });
    var MAX = cat === 'all' ? 8 : 14;

    html += '<div class="nvp-panel-in">';
    html += '<div class="nvp-ph"><span class="nvp-ph-t">‘' + esc(q.trim()) + '’ 검색 결과 ' + all.length + '건</span>' +
      '<span class="nvp-ph-c">' + (all.length ? '관련도 순' : '') + '</span></div>';
    html += '<div class="nvp-tabs" role="tablist" aria-label="결과 분류">';
    CATS.forEach(function (c) {
      html += '<button type="button" role="tab" aria-selected="' + (cat === c ? 'true' : 'false') + '" class="nvp-tab' + (cat === c ? ' is-on' : '') + '" data-nvp-cat="' + c + '">' +
        CAT_TXT[c] + '<b>' + counts[c] + '</b></button>';
    });
    html += '</div>';

    if (!all.length) {
      html += '<div class="nvp-empty"><p class="nvp-empty-t">‘' + esc(q.trim()) + '’에 대한 검색 결과가 없어요</p>' +
        '<p class="nvp-empty-d">찾는 내용이 없나요? 실시간 상담으로 직접 물어보세요.</p></div>';
      html += askHTML(true);
    } else if (!list.length) {
      html += '<div class="nvp-empty"><p class="nvp-empty-t">이 분류에는 결과가 없어요</p>' +
        '<p class="nvp-empty-d">다른 분류를 누르거나 실시간 상담으로 물어보세요.</p></div>';
      html += askHTML(false);
    } else {
      html += '<div class="nvp-list" role="list">' + list.slice(0, MAX).map(function (it) {
        return '<div role="listitem">' + itemHTML(it, q) + '</div>';
      }).join('') + '</div>';
      if (list.length > MAX) {
        html += '<p class="nvp-more">상위 ' + MAX + '건 표시 · 검색어를 더 구체적으로 입력해 보세요</p>';
      }
      html += askHTML(false);
    }
    html += '</div>';
    S.panel.innerHTML = html;
    fitPanel();
  }

  /* ======================================================================
     5. 패널 열기/닫기 · 이벤트
     ====================================================================== */
  function chatHide() { if (window.NormivChat && window.NormivChat.hide) { try { window.NormivChat.hide(); } catch (e) {} } }
  function chatShow() { if (window.NormivChat && window.NormivChat.show) { try { window.NormivChat.show(); } catch (e) {} } }
  function chatOpen() {
    if (window.NormivChat && window.NormivChat.open) { try { window.NormivChat.open(); return; } catch (e) {} }
    var a = document.querySelector('[data-nv-chat]');
    if (a) a.click();
  }

  function openPanel() {
    if (!S.panel || S.open) return;
    S.open = true;
    S.panel.hidden = false;
    if (S.input) S.input.setAttribute('aria-expanded', 'true');
    chatHide();
    render();
  }
  function closePanel() {
    if (!S.open) return;
    S.open = false;
    if (S.panel) S.panel.hidden = true;
    if (S.input) S.input.setAttribute('aria-expanded', 'false');
    chatShow();
  }
  function setQuery(q, focusInput) {
    S.q = q;
    if (S.input) { S.input.value = q; if (focusInput) { try { S.input.focus({ preventScroll: true }); } catch (e) {} } }
    S.cat = 'all';
    if (!S.open) openPanel(); else render();
  }

  function bindPortal(form) {
    var wrap = form.parentNode;
    while (wrap && !(wrap.hasAttribute && wrap.hasAttribute('data-nvp-wrap'))) wrap = wrap.parentNode;
    if (!wrap) return;
    var panel = wrap.querySelector('[data-nvp-panel]');
    var input = form.querySelector('[data-nvp-input]');
    if (!panel || !input) return;
    if (!panel.id) panel.id = 'nvpPanel';
    S.wrap = wrap; S.form = form; S.input = input; S.panel = panel;
    input.setAttribute('aria-controls', panel.id);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('spellcheck', 'false');

    input.addEventListener('focus', function () {
      if (!idx.data) loadIndex().then(function () { if (S.open) render(); });
      if (!S.open) { S.q = input.value; if (!S.q.trim()) S.cat = 'all'; openPanel(); }
    });
    input.addEventListener('input', function () {
      if (S.input.value !== S.q) S.cat = 'all';
      S.q = input.value;
      if (!idx.data) loadIndex().then(function () { if (S.open) render(); });
      if (!S.open) openPanel(); else render();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closePanel(); try { input.blur(); } catch (er) {} }
      if (e.key === 'ArrowDown') {
        var first = S.panel.querySelector('[data-nvp-hit]');
        if (first) { e.preventDefault(); first.focus(); }
      }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = input.value.trim();
      if (!q) { try { input.focus(); } catch (er) {} return; }
      S.q = input.value;
      openPanel();
      render();
      if (S.all.length) {
        addRecent(q);
        var top = S.all[0];
        if (top.ext) window.open(top.url, '_blank', 'noopener');
        else window.location.href = top.url;
      }
    });
    panel.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-nvp-cat],[data-nvp-ask],[data-nvp-q],[data-nvp-clear-recent],[data-nvp-hit]') : null;
      if (!t) return;
      if (t.hasAttribute('data-nvp-cat')) {
        S.cat = t.getAttribute('data-nvp-cat');
        render();
        return;
      }
      if (t.hasAttribute('data-nvp-ask')) {
        addRecent(S.q);
        closePanel();
        chatOpen();
        return;
      }
      if (t.hasAttribute('data-nvp-q')) {
        setQuery(t.getAttribute('data-nvp-q'), true);
        return;
      }
      if (t.hasAttribute('data-nvp-clear-recent')) {
        writeStore(RECENT_KEY, []);
        render();
        return;
      }
      if (t.hasAttribute('data-nvp-hit')) {
        addRecent(S.q);
      }
    });
    panel.addEventListener('keydown', function (e) {
      var t = e.target;
      if (!t || !t.matches || !t.matches('[data-nvp-hit]')) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        var hits = $$('[data-nvp-hit]', panel);
        var i = hits.indexOf(t);
        var n = e.key === 'ArrowDown' ? i + 1 : i - 1;
        if (hits[n]) hits[n].focus();
        else if (e.key === 'ArrowUp') { try { S.input.focus(); } catch (er) {} }
      }
      if (e.key === 'Escape') { e.preventDefault(); closePanel(); try { S.input.focus(); } catch (er) {} }
    });
  }

  function bindGlobal() {
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-nvp-q]') : null;
      if (t && !t.closest('[data-nvp-panel]')) {
        setQuery(t.getAttribute('data-nvp-q'), false);
        return;
      }
      if (S.open && S.wrap && !S.wrap.contains(e.target)) closePanel();
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && S.open) closePanel();
    });
    window.addEventListener('resize', function () { if (S.open) { fitPanel(); chatHide(); } });
  }

  /* ======================================================================
     6. 컴팩트 검색 (하위 페이지: /tools/ · /news/ · /store/)
     ====================================================================== */
  function buildCompact(mount) {
    var d = document.createElement('div');
    d.className = 'nvp-compact-wrap';
    d.setAttribute('data-nvp-wrap', '');
    d.innerHTML =
      '<form class="nvp-form nvp-form--compact" data-nvp-form role="search" action="/news/" method="get" autocomplete="off">' +
      '<svg class="nvp-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4.7 4.7"/></svg>' +
      '<input class="nvp-input" data-nvp-input type="search" name="q" placeholder="노르미브 통합검색 — 주휴수당, 고용보험, 엑셀 템플릿" aria-label="노르미브 통합 검색" enterkeyhint="search">' +
      '<button class="nvp-submit" type="submit">검색</button>' +
      '</form>' +
      '<div class="nvp-panel" data-nvp-panel role="region" aria-label="검색 결과" hidden></div>';
    mount.appendChild(d);
    bindPortal(d.querySelector('[data-nvp-form]'));
  }

  /* ======================================================================
     7. 실시간 날씨 (Open-Meteo · 키 없음 · 0원)
     ====================================================================== */
  var WX_CITIES = [
    { id: 'seoul', name: '서울', lat: 37.5665, lon: 126.9780 },
    { id: 'gwangju', name: '광주', lat: 35.1595, lon: 126.8526 },
    { id: 'busan', name: '부산', lat: 35.1796, lon: 129.0756 },
    { id: 'daegu', name: '대구', lat: 35.8714, lon: 128.6014 },
    { id: 'daejeon', name: '대전', lat: 36.3510, lon: 127.3850 },
    { id: 'incheon', name: '인천', lat: 37.4563, lon: 126.7052 },
    { id: 'jeju', name: '제주', lat: 33.4996, lon: 126.5312 }
  ];
  /* WMO weather_code → [한국어 상태, 아이콘] */
  var WMO = {
    0: ['맑음', '☀️'], 1: ['대체로 맑음', '🌤️'], 2: ['구름 조금', '⛅'], 3: ['흐림', '☁️'],
    45: ['안개', '🌫️'], 48: ['안개', '🌫️'],
    51: ['이슬비', '🌦️'], 53: ['이슬비', '🌦️'], 55: ['이슬비', '🌦️'],
    56: ['어는 이슬비', '🌧️'], 57: ['어는 이슬비', '🌧️'],
    61: ['비', '🌧️'], 63: ['비', '🌧️'], 65: ['비', '🌧️'], 66: ['어는 비', '🌧️'], 67: ['어는 비', '🌧️'],
    71: ['눈', '❄️'], 73: ['눈', '❄️'], 75: ['눈', '❄️'], 77: ['눈 알갱이', '🌨️'],
    80: ['소나기', '🌦️'], 81: ['소나기', '🌦️'], 82: ['강한 소나기', '⛅'],
    85: ['눈 소나기', '🌨️'], 86: ['눈 소나기', '🌨️'],
    95: ['뇌우', '⛈️'], 96: ['뇌우·우박', '⛈️'], 99: ['뇌우·우박', '⛈️']
  };
  var WX_ERR = '날씨 정보를 불러오지 못했어요 (새로고침)';
  var wxBox = null, wxCity = null, wxSeq = 0;

  function wxNum(v) { return (typeof v === 'number' && isFinite(v)) ? (Math.round(v * 10) / 10) : null; }
  function fmtT(v) { var n = wxNum(v); return n == null ? null : n.toFixed(1) + '℃'; }
  function wxSelHTML() {
    return '<select class="nvp-wx-sel" data-nvp-wx-sel aria-label="날씨 도시 선택">' +
      (wxCity && wxCity.id === 'here' ? '<option value="here" selected>내 위치</option>' : '') +
      WX_CITIES.map(function (c) {
        return '<option value="' + c.id + '"' + (wxCity && wxCity.id === c.id ? ' selected' : '') + '>' + c.name + '</option>';
      }).join('') + '</select>' +
      '<button type="button" class="nvp-wx-btn" data-nvp-wx-here>내 위치</button>';
  }
  function wxRender(data) {
    var cur = data && data.current ? data.current : null;
    var day = data && data.daily ? data.daily : null;
    var t = cur ? wxNum(cur.temperature_2m) : null;
    if (t == null) { wxError(); return; }
    var code = typeof cur.weather_code === 'number' ? cur.weather_code : -1;
    var st = WMO[code] || ['날씨', '🌡️'];
    var tmax = day && day.temperature_2m_max ? fmtT(day.temperature_2m_max[0]) : null;
    var tmin = day && day.temperature_2m_min ? fmtT(day.temperature_2m_min[0]) : null;
    var pop = day && day.precipitation_probability_max ? day.precipitation_probability_max[0] : null;
    var hhmm = '';
    if (cur.time && /T(\d{2}:\d{2})/.test(cur.time)) hhmm = cur.time.match(/T(\d{2}:\d{2})/)[1];
    var sub = [];
    if (tmin) sub.push('최저 ' + tmin);
    if (tmax) sub.push('최고 ' + tmax);
    sub.push('강수확률 ' + (pop == null ? '—' : (Math.round(pop) + '%')));
    wxBox.innerHTML =
      '<div class="nvp-wx-row">' +
      '<span class="nvp-wx-ico" aria-hidden="true">' + st[1] + '</span>' +
      '<strong class="nvp-wx-city">' + esc(wxCity.name) + '</strong>' +
      '<span class="nvp-wx-temp">' + fmtT(t) + '</span>' +
      '<span class="nvp-wx-cond">' + esc(st[0]) + '</span>' +
      '<span class="nvp-wx-sub">' + esc(sub.join(' · ')) + '</span>' +
      (hhmm ? '<span class="nvp-wx-time">' + hhmm + ' 기준</span>' : '') +
      '</div>' + wxSelHTML();
    wxBox.setAttribute('data-wx-ok', '1');
  }
  function wxError(msg) {
    if (!wxBox) return;
    wxBox.setAttribute('data-wx-ok', '0');
    wxBox.innerHTML = '<button type="button" class="nvp-wx-err nvp-wx-retry" data-nvp-wx-retry>' + esc(msg || WX_ERR) + '</button>' + wxSelHTML();
  }
  function wxLoading() {
    if (!wxBox) return;
    wxBox.innerHTML = '<span class="nvp-wx-load">날씨 불러오는 중…</span>' + wxSelHTML();
  }
  function wxLoad(city) {
    if (!wxBox || !city) return;
    wxCity = city;
    var seq = ++wxSeq;
    wxLoading();
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + city.lat + '&longitude=' + city.lon +
      '&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
      '&timezone=Asia%2FSeoul&forecast_days=1';
    var timed = new Promise(function (res, rej) {
      var to = window.setTimeout(function () { rej(new Error('timeout')); }, 9000);
      fetch(url, { mode: 'cors', credentials: 'omit' })
        .then(function (r) { window.clearTimeout(to); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(res, function (e) { window.clearTimeout(to); rej(e); });
    });
    timed.then(function (data) {
      if (seq !== wxSeq) return;
      wxRender(data);
    }).catch(function () {
      if (seq !== wxSeq) return;
      wxError();
    });
  }
  function wxInit() {
    wxBox = $('[data-nvp-weather]');
    if (!wxBox) return;
    var saved = readStore(WX_KEY);
    wxCity = null;
    for (var i = 0; i < WX_CITIES.length; i++) if (WX_CITIES[i].id === saved) wxCity = WX_CITIES[i];
    if (!wxCity) wxCity = WX_CITIES[0];
    wxLoad(wxCity);
    wxBox.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !t.matches || !t.matches('[data-nvp-wx-sel]')) return;
      for (var j = 0; j < WX_CITIES.length; j++) {
        if (WX_CITIES[j].id === t.value) {
          writeStore(WX_KEY, WX_CITIES[j].id);
          wxLoad(WX_CITIES[j]);
          return;
        }
      }
    });
    wxBox.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-nvp-wx-retry],[data-nvp-wx-here]') : null;
      if (!t) return;
      if (t.hasAttribute('data-nvp-wx-retry')) { wxLoad(wxCity); return; }
      if (t.hasAttribute('data-nvp-wx-here')) {
        if (!navigator.geolocation) { wxError('이 브라우저에서는 위치를 확인할 수 없어요 — 도시를 선택해 주세요'); return; }
        var ticket = ++wxSeq;
        wxBox.innerHTML = '<span class="nvp-wx-load">내 위치 확인 중…</span>' + wxSelHTML();
        navigator.geolocation.getCurrentPosition(function (pos) {
          if (ticket !== wxSeq) return;
          wxLoad({ id: 'here', name: '내 위치', lat: Math.round(pos.coords.latitude * 10000) / 10000, lon: Math.round(pos.coords.longitude * 10000) / 10000 });
        }, function () {
          if (ticket !== wxSeq) return;
          wxError('위치를 확인할 수 없어요 — 도시를 선택해 주세요');
        }, { timeout: 8000, maximumAge: 600000 });
      }
    });
  }

  /* ======================================================================
     8. 시작
     ====================================================================== */
  function init() {
    injectStyle();
    var forms = $$('[data-nvp-form]');
    forms.forEach(function (f) { bindPortal(f); });
    $$('[data-nvp-compact]').forEach(function (m) { buildCompact(m); });
    bindGlobal();
    loadIndex().then(function () { if (S.open) render(); });
    wxInit();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
