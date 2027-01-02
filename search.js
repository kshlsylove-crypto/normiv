/* 노르미브 (Normiv) v39 — 포털형 통합검색 · 실시간 날씨 · 메일·포털 독 · AI 자동응답 도우미 · 외부 포털 검색
   0원 · 정적 search-index.json + 클라이언트 JS만으로 동작 (유료 API·서버·키 없음)
   0-v39) 검색 버튼/엔터(submit) → 버튼 클릭 없이 ✨ 노르미브 AI 도우미 자동 호출:
      · 내부 결과 0건(일반 질문) → 패널 전체가 AI 답변 카드 (로딩: ✨ 노르미브 AI 도우미가 답변을 찾고 있어요...)
        + 하단 네이버·구글·유튜브 검색 + 실시간 상담 연결
      · 내부 결과 있음 → 결과 상단에 AI 자동 요약 카드(인라인) + 결과 목록 유지
      · 타이핑 중에는 내부 96건 즉시 필터만(중복 호출 방지 · 같은 질문·같은 화면은 재요청 안 함)
      · body.lang에 현재 언어(ko/en/ja/zh)를 함께 전송(i18n 훅 → localStorage → <html lang>)
   0) v37 — ✨ 노르미브 AI 도우미(0원 베타): 검색 패널의 「AI 도우미에게 물어보기」 버튼 →
      Cloudflare Worker(Workers Free·Workers AI 무료 한도) POST /ask 호출 → 답변 카드
      (AI 생성 안내 1줄 + 관련 노르미브 도구·뉴스 링크 + 실시간 상담 열기 + 외부 검색 버튼)
      - 질문 200자 제한 · 대화 히스토리 없음(단일 질문) · 한도 소진/오류 시 대체 안내 + 상담·검색 버튼
      - v37 — 결과 하단 항상: 네이버 · 구글 · 유튜브 원탭 검색 버튼
      - v37 — 모바일 인기 검색어·독 가로 스크롤이 패널 오른쪽 밖으로 삐져나오던 문제 수정(음수 마진 제거)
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
      /* v43 — AI 답변 화면은 고정 높이 스크롤 상자를 없애고 카드 끝까지 페이지 스크롤로 자연스럽게 열람(하단 잘림 0) */
      '.nvp-panel-in[data-nvp-ai-view]{max-height:none;overflow-y:visible;padding:12px 12px 18px}' +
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
      /* v37 — AI 도우미 바 · 답변 카드 */
      '.nvp-ai-bar{display:flex;align-items:center;gap:8px;margin:0 0 10px;padding:7px 8px 7px 8px;border-radius:14px;background:linear-gradient(135deg,#0B4A46 0%,#00645E 100%);box-sizing:border-box;max-width:100%}' +
      '.nvp-ai-open{flex:1 1 auto;min-width:0;display:flex;align-items:center;justify-content:center;gap:5px;border:0;border-radius:10px;background:#fff;color:#004A46;font-family:inherit;font-size:12.5px;font-weight:800;letter-spacing:-.01em;padding:10px 8px;cursor:pointer;line-height:1.25;word-break:keep-all;-webkit-tap-highlight-color:transparent}' +
      '.nvp-ai-open:active{background:#E3EFED}' +
      '.nvp-ai-beta{flex:none;font-size:10px;font-weight:800;color:#063F3D;background:#FFE9A8;border-radius:999px;padding:3px 7px;line-height:1.4;white-space:nowrap}' +
      '.nvp-ai-note{margin:0 2px 9px;font-size:11px;line-height:1.45;color:#566B6A;word-break:keep-all}' +
      '.nvp-ai-card{border:1px solid #CFE3DF;border-radius:16px;background:#F6FBFA;padding:14px 13px 13px;box-sizing:border-box;max-width:100%}' +
      '.nvp-ai-head{display:flex;align-items:center;gap:6px;margin-bottom:8px;flex-wrap:wrap}' +
      '.nvp-ai-name{font-size:12.5px;font-weight:800;color:#063F3D;letter-spacing:-.01em}' +
      '.nvp-ai-model{font-size:10.5px;color:#6B7F7E;word-break:break-all}' +
      '.nvp-ai-q{margin:0 0 8px;font-size:12.5px;font-weight:700;line-height:1.45;color:#0B4A46;word-break:keep-all}' +
      '.nvp-ai-q b{color:#00645E;margin-right:4px}' +
      '.nvp-ai-ans{margin:0;padding:13px 14px;border-radius:12px;background:#fff;border:1px solid #E0EBE8;font-size:13.5px;line-height:1.72;color:#1B1F24;white-space:pre-wrap;word-break:keep-all;overflow-wrap:anywhere;overflow:visible}' +
      '.nvp-ai-load{display:flex;align-items:center;gap:8px;padding:12px 11px;border-radius:12px;background:#fff;border:1px solid #E0EBE8;font-size:12.5px;font-weight:600;color:#0B4A46;line-height:1.4}' +
      '.nvp-ai-spin{flex:none;width:16px;height:16px;border-radius:50%;border:2px solid #CFE3DF;border-top-color:#00645E;animation:nvp-spin .8s linear infinite}' +
      '@keyframes nvp-spin{to{transform:rotate(360deg)}}' +
      '.nvp-ai-meta{margin:7px 2px 0;font-size:10.5px;line-height:1.45;color:#6B7F7E;word-break:keep-all}' +
      '.nvp-ai-rel{margin-top:10px}' +
      '.nvp-ai-rel-t{margin:0 2px 5px;font-size:11px;font-weight:800;color:#00645E;letter-spacing:.02em}' +
      '.nvp-ai-rel-list{display:flex;flex-direction:column;gap:5px}' +
      '.nvp-ai-rel-item{display:block;padding:8px 10px;border-radius:10px;background:#fff;border:1px solid #E0EBE8;text-decoration:none;color:#1B1F24;-webkit-tap-highlight-color:transparent}' +
      '.nvp-ai-rel-item:active{background:#EAF4F2}' +
      '.nvp-ai-rel-cat{display:inline-block;font-size:10px;font-weight:800;padding:1px 6px;border-radius:5px;margin-right:5px;vertical-align:1px}' +
      '.nvp-ai-rel-ti{font-size:12.5px;font-weight:700;line-height:1.4;color:#14181D;word-break:keep-all}' +
      '.nvp-ai-rel-go{display:block;margin-top:2px;font-size:11px;font-weight:700;color:#00645E}' +
      '.nvp-ai-acts{display:flex;gap:6px;margin-top:10px}' +
      '.nvp-ai-act{flex:1 1 0;min-width:0;border:0;border-radius:11px;padding:11px 8px;font-family:inherit;font-size:12px;font-weight:800;line-height:1.25;cursor:pointer;word-break:keep-all;-webkit-tap-highlight-color:transparent}' +
      '.nvp-ai-act--chat{background:#00645E;color:#fff}' +
      '.nvp-ai-act--chat:active{background:#004A46}' +
      '.nvp-ai-act--back{background:#E7F1EF;color:#00645E}' +
      '.nvp-ai-act--back:active{background:#D6E8E5}' +
      /* v39 — 결과 상단 인라인 AI 요약 카드 · 0건 일반 질문 AI 안내 */
      '.nvp-ai-sum{margin:0 0 10px}' +
      '.nvp-zero-ai{padding:12px 6px 6px}' +
      '.nvp-zero-ask{display:inline-flex;flex:none;margin-top:12px;padding:11px 14px;font-size:12.5px}' +
      /* v37 — 외부 포털 원탭 검색 (네이버·구글·유튜브) */
      '.nvp-ext{margin-top:10px;padding-top:9px;border-top:1px solid #E7EEEC}' +
      '.nvp-ext-lb{display:block;margin:0 2px 6px;font-size:11px;font-weight:800;color:#566B6A;letter-spacing:.02em}' +
      '.nvp-ext-row{display:flex;flex-wrap:wrap;gap:6px}' +
      '.nvp-extbtn{flex:1 1 auto;display:inline-flex;align-items:center;justify-content:center;gap:3px;padding:9px 10px;border-radius:10px;border:1px solid #D6E4E1;background:#fff;text-decoration:none;font-size:12px;font-weight:800;letter-spacing:-.01em;line-height:1.2;white-space:nowrap;-webkit-tap-highlight-color:transparent}' +
      '.nvp-extbtn:active{background:#EAF4F2}' +
      '.nvp-ext-naver{color:#03A857;border-color:#BFE6CE}' +
      '.nvp-ext-google{color:#1A73E8;border-color:#C7DCF7}' +
      '.nvp-ext-youtube{color:#D93025;border-color:#F3C9C5}' +
      /* v37 — /app/ 빠른 링크의 AI 도우미 버튼 */
      '.qlink-ai{border:1px solid #A9D2CC;background:#EAF4F2;color:#00645E;font-family:inherit;font-weight:800;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
      '.qlink-ai:active{background:#D6E8E5}' +
      /* compact search on sub pages (injected) */
      '.nvp-compact{max-width:720px;margin:0 auto;padding:12px 14px 0;box-sizing:border-box}' +
      '.nvp-compact-wrap{position:relative}' +
      '.nvp-form--compact{padding:3px 5px 3px 12px;border-width:1.4px;box-shadow:0 8px 18px -14px rgba(6,63,61,.45)}' +
      '.nvp-form--compact .nvp-ico{width:16px;height:16px}' +
      '.nvp-form--compact .nvp-input{height:36px;font-size:14px}' +
      '.nvp-form--compact .nvp-submit{height:34px;padding:0 14px;font-size:12.5px}' +
      /* v44 — 문서 첨부 요약·번역 (TXT·MD·CSV 로컬 읽기 → AI 도우미 · 원문 서버 저장 0) */
      '.nvp-docbar{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;margin:9px 0 0;max-width:100%;box-sizing:border-box}' +
      '.nvp-docbtn{flex:none;display:inline-flex;align-items:center;gap:4px;border:1px solid #C9DBD8;background:#fff;border-radius:999px;padding:7px 12px;font-family:inherit;font-size:12px;font-weight:800;line-height:1.15;color:#0B4A46;cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}' +
      '.nvp-docbtn:hover,.nvp-docbtn:focus-visible{background:#E3EFED}' +
      '.nvp-docbtn:active{background:#D6E8E5}' +
      '.nvp-docnote{font-size:10.5px;line-height:1.4;color:#5B6B6A;word-break:keep-all}' +
      '.nvp-docinfo{flex:1 1 100%;display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:8px 9px;border-radius:12px;background:#F4FAF8;border:1px solid #CFE3DF;box-sizing:border-box}' +
      '.nvp-docinfo[hidden]{display:none}' +
      '.nvp-docname{flex:1 1 100%;min-width:0;font-size:11.5px;font-weight:800;color:#063F3D;word-break:break-all}' +
      '.nvp-doctask{flex:none;border:0;border-radius:999px;background:#00645E;color:#fff;font-family:inherit;font-size:11.5px;font-weight:800;padding:8px 11px;line-height:1.15;cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}' +
      '.nvp-doctask:active{background:#004A46}' +
      '.nvp-docclear{flex:none;border:1px solid #C9DBD8;border-radius:999px;background:#fff;color:#3E5E5A;font-family:inherit;font-size:11.5px;font-weight:700;padding:7px 10px;line-height:1.15;cursor:pointer}' +
      '.nvp-docmsg{flex:1 1 100%;margin:0;font-size:11.5px;line-height:1.5;color:#7A4A12;background:#FBF3DF;border:1px solid #EBD9A8;border-radius:10px;padding:8px 10px;word-break:keep-all}' +
      '.nvp-docmsg--load{color:#0B4A46;background:#E7F3F1;border-color:#CFE3DF}' +
      '.nvp-aidoc{margin:0 0 8px;font-size:11px;font-weight:700;color:#0B4A46;background:#E7F3F1;border-radius:8px;padding:6px 9px;word-break:break-all}' +
      /* mobile */
      '@media (max-width:640px){' +
      '.nv-portal{padding:12px 0 12px}' +
      '.nv-portal .nvp-inner{padding:0 14px}' +
      '.nvp-wx{margin:0 0 8px;gap:5px 6px}' +
      '.nvp-wx-sub{font-size:11px}' +
      '.nvp-input{font-size:15px;height:40px}' +
      '.nvp-submit{height:38px;padding:0 15px;font-size:12.5px}' +
      '.nvp-chips{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding:0 0 2px;margin:9px 0 0;max-width:100%;box-sizing:border-box}' +
      '.nvp-chips::-webkit-scrollbar{display:none}' +
      '.nvp-value{flex-direction:column;gap:5px;margin-top:10px}' +
      '.nvp-value li{flex:none;display:flex;align-items:baseline;gap:7px;padding:6px 10px 6px 20px}' +
      '.nvp-value li::before{top:12px}' +
      '.nvp-value strong{flex:none;font-size:11.5px}' +
      '.nvp-value span{margin-top:0;font-size:11px}' +
      '.nvp-dock{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;margin:9px 0 0;padding:0 0 2px;max-width:100%;box-sizing:border-box}' +
      '.nvp-dock::-webkit-scrollbar{display:none}' +
      '.nvp-dock a{font-size:11.5px;padding:4px 9px 4px 4px}' +
      '.nvp-panel-in{max-height:min(66vh,520px,var(--nvp-max,520px));padding:10px 10px 8px}' +
      '.nvp-panel-in[data-nvp-ai-view]{max-height:none;padding-bottom:calc(88px + env(safe-area-inset-bottom, 0px))}' +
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

  function L(key, fb, vars) {
    try { if (window.normivI18n && window.normivI18n.t) { var v = window.normivI18n.t(key, null, vars); if (v != null && v !== '') return v; } } catch (e) {}
    var out = fb == null ? '' : String(fb);
    /* v39 — i18n 미로드 시에도 기본 문구의 {q}·{n} 치환 */
    if (vars) {
      for (var k in vars) {
        if (Object.prototype.hasOwnProperty.call(vars, k)) out = out.split('{' + k + '}').join(String(vars[k]));
      }
    }
    return out;
  }
  var CAT_LABEL = { news: '뉴스', tools: '도구', store: '스토어', ent: '엔터' };
  var CATS = ['all', 'news', 'tools', 'store', 'ent'];
  var CAT_TXT = { all: '전체', news: '뉴스', tools: '도구', store: '스토어', ent: '엔터' };
  function catLabel(c) { return L('cat.' + c, CAT_TXT[c] || c); }
  function catTxt(c) { return L('cat.' + c, CAT_TXT[c] || c); }
  function goLabel(it) {
    if (it.kind === 'tool') return it.cta || L('search.go.tool', '바로 열기 →');
    if (it.kind === 'store') return L('search.go.store', '스토어에서 보기 →');
    if (it.kind === 'ent') return L('search.go.ent', '바로 보기 →');
    return L('search.go.news', '해설 보기 →');
  }
  function aiFallback() { return L('ai.fallback', AI_FALLBACK_MSG); }
  function aiErr() { return L('ai.err', AI_ERR_MSG); }

  /* ======================================================================
     2. 검색 인덱스
     ====================================================================== */
  var idx = { data: null, loading: null, error: false };
  var S = { q: '', cat: 'all', open: false, wrap: null, form: null, input: null, panel: null, all: [], submitted: false };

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
    var go = goLabel(it);
    var sub = it.kind === 'news' || it.kind === 'qa' ? (it.sub || '') : (it.sub || '');
    var attrs = ' href="' + esc(it.url) + '"';
    if (it.ext) attrs += ' target="_blank" rel="noopener"';
    return '<a class="nvp-item"' + attrs + ' data-nvp-hit>' +
      '<span class="nvp-item-top"><span class="nvp-cat nvp-cat--' + cat + '">' + esc(catLabel(cat)) + '</span>' + badge + price + '</span>' +
      '<span class="nvp-title">' + hl(it.title, q) + '</span>' +
      (it.desc ? '<span class="nvp-desc">' + esc(it.desc) + '</span>' : '') +
      '<span class="nvp-go">' + esc(go) + (sub ? ' <span class="nvp-go-sub">· ' + esc(sub) + '</span>' : '') + '</span>' +
      '</a>';
  }

  function askHTML(solid) {
    return '<div class="nvp-foot">' +
      '<button type="button" class="nvp-ask' + (solid ? '' : ' nvp-ask--ghost') + '" data-nvp-ask>' + esc(L('search.ask', '찾는 내용이 없나요? 실시간 상담으로 물어보기 →')) + '</button>' +
      '</div>';
  }

  /* ======================================================================
     4-B. v37 — 노르미브 AI 도우미 (0원 베타 · Cloudflare Workers AI)
          + 외부 포털 원탭 검색 (네이버 · 구글 · 유튜브)
     ====================================================================== */
  var AI_ENDPOINT = 'https://normiv-ai-helper.globalbriefdaily1.workers.dev/ask';
  var AI_MAX_Q = 200;
  var AI_FALLBACK_MSG = '오늘 무료 AI 도우미 한도가 모두 찼어요. 아래 실시간 상담 또는 네이버·구글 검색을 이용해 주세요.';
  var AI_ERR_MSG = 'AI 도우미에 연결하지 못했어요. 잠시 후 다시 시도하거나 실시간 상담을 이용해 주세요.';
  var AI_STOP = { '어디': 1, '있어요': 1, '있나요': 1, '뭐예요': 1, '뭐에요': 1, '무엇': 1, '이거': 1, '그거': 1, '어떻게': 1, '얼마예요': 1, '얼마': 1, '알려줘': 1, '궁금해요': 1, '뭔가요': 1, '뭔지': 1, '하나요': 1, '되나요': 1, '인가요': 1, '있을까요': 1, '뭘': 1, '좀': 1, '해줘': 1, '알고': 1, '싶어요': 1 };
  var AI = { state: 'idle', q: '', answer: '', model: '', error: '', seq: 0, mode: 'full', auto: false, docKey: '', doc: '' };

  function resetAI() {
    AI.seq++;
    AI.state = 'idle'; AI.q = ''; AI.answer = ''; AI.model = ''; AI.error = ''; AI.mode = 'full'; AI.auto = false; AI.docKey = ''; AI.doc = '';
  }

  /* v39 — 현재 선택 언어(ko/en/ja/zh): i18n 훅 → localStorage → <html lang> 순서로 읽어 body.lang에 실어 보낸다 */
  function aiLang() {
    try {
      if (window.normivI18n && window.normivI18n.getLang) {
        var g = String(window.normivI18n.getLang() || '').toLowerCase();
        if (g === 'ko' || g === 'en' || g === 'ja' || g === 'zh') return g;
      }
    } catch (e) {}
    try {
      var s = String(window.localStorage.getItem('normiv_lang') || '').toLowerCase();
      if (s === 'ko' || s === 'en' || s === 'ja' || s === 'zh') return s;
    } catch (e) {}
    var h = String(document.documentElement.lang || '').toLowerCase().slice(0, 2);
    return (h === 'ko' || h === 'en' || h === 'ja' || h === 'zh') ? h : 'ko';
  }

  /* 다른 곳에서 더 찾아보기 — 네이버 · 구글 · 유튜브 원탭 (항상 결과 하단) */
  function extSearchHTML(q) {
    var qq = encodeURIComponent(String(q || '').trim());
    if (!qq) return '';
    return '<div class="nvp-ext" data-nvp-ext>' +
      '<span class="nvp-ext-lb">' + esc(L('search.ext.label', '다른 곳에서 더 찾아보기')) + '</span>' +
      '<div class="nvp-ext-row">' +
      '<a class="nvp-extbtn nvp-ext-naver" data-nvp-ext-naver href="https://search.naver.com/search.naver?query=' + qq + '" target="_blank" rel="noopener">' + esc(L('search.ext.naver', '네이버에서 검색 →')) + '</a>' +
      '<a class="nvp-extbtn nvp-ext-google" data-nvp-ext-google href="https://www.google.com/search?q=' + qq + '" target="_blank" rel="noopener">' + esc(L('search.ext.google', '구글에서 검색 →')) + '</a>' +
      '<a class="nvp-extbtn nvp-ext-youtube" data-nvp-ext-youtube href="https://www.youtube.com/results?search_query=' + qq + '" target="_blank" rel="noopener">' + esc(L('search.ext.youtube', '유튜브에서 검색 →')) + '</a>' +
      '</div></div>';
  }

  function aiBarHTML() {
    return '<div class="nvp-ai-bar" data-nvp-ai-bar>' +
      '<button type="button" class="nvp-ai-open" data-nvp-ai>' + esc(L('ai.sumBtn', '✨ AI로 바로 요약·추가 답변 보기')) + '</button>' +
      '<span class="nvp-ai-beta">' + esc(L('ai.beta', '0원 베타')) + '</span>' +
      '</div>';
  }

  /* v39 — 내부 결과가 있을 때 결과 상단에 붙는 AI 요약 카드 (검색 버튼/엔터로 자동 호출) */
  function aiSumHTML() {
    var h = '';
    h += '<div class="nvp-ai-card nvp-ai-sum" data-nvp-ai-sum>';
    h += '<div class="nvp-ai-head"><span class="nvp-ai-name">' + esc(L('ai.name', '✨ 노르미브 AI 도우미')) + '</span><span class="nvp-ai-beta">' + esc(L('ai.beta', '0원 베타')) + '</span>' +
      '<span class="nvp-ai-model">' + (AI.model ? esc(AI.model) : esc(L('ai.generated', 'AI 생성 안내'))) + '</span></div>';
    h += '<p class="nvp-ai-q"><b>Q.</b>' + esc(AI.q) + '</p>';
    if (AI.doc) h += '<p class="nvp-aidoc">' + esc(AI.doc) + '</p>';
    if (AI.state === 'loading') {
      h += '<div class="nvp-ai-load"><span class="nvp-ai-spin" aria-hidden="true"></span>' + esc(AI.docKey ? L('doc.thinking', '✨ 노르미브 AI 도우미가 정리하고 있어요...') : L('ai.loading', '노르미브 정보로 답을 만들고 있어요…')) + '</div>';
    } else if (AI.state === 'answer') {
      h += '<div class="nvp-ai-ans" data-nvp-ai-answer>' + esc(AI.answer) + '</div>';
      h += '<p class="nvp-ai-meta">' + esc(L('ai.meta', 'AI가 생성한 안내예요. 중요한 수치·계약 조건은 공식 기관이나 실시간 상담에서 꼭 확인하세요.')) + '</p>';
    } else {
      h += '<div class="nvp-ai-ans" data-nvp-ai-msg>' + esc(AI.error || aiFallback()) + '</div>';
    }
    h += '<div class="nvp-ai-acts">' +
      '<button type="button" class="nvp-ai-act nvp-ai-act--chat" data-nvp-ask>' + esc(L('ai.chat', '실시간 상담 열기 →')) + '</button>' +
      '<button type="button" class="nvp-ai-act nvp-ai-act--back" data-nvp-aiback>' + esc(L('ai.collapse', 'AI 요약 접기')) + '</button>' +
      '</div>';
    h += '</div>';
    return h;
  }

  function aiIdleHintHTML() {
    return '<div class="nvp-ai-bar" data-nvp-ai-bar>' +
      '<button type="button" class="nvp-ai-open" data-nvp-ai-focus>' + esc(L('ai.askBtn', '✨ 노르미브 AI 도우미에게 물어보기')) + '</button>' +
      '<span class="nvp-ai-beta">' + esc(L('ai.beta', '0원 베타')) + '</span>' +
      '</div>' +
      '<p class="nvp-ai-note">' + esc(L('ai.idleNote', '검색창에 궁금한 점을 입력하면 AI가 노르미브 정보로 답해 드려요. (예: 주휴수당 계산기 어디 있어요?)')) + '</p>';
  }

  /* AI 답변과 관련된 노르미브 도구·뉴스·스토어 링크 (질문 문장에서 핵심 낱개만 뽑아 약하게 매칭) */
  function relatedFor(q) {
    if (!idx.data) return [];
    var out = search(q);
    if (!out.length) {
      var toks = String(q || '').replace(/[?!.,…~"'“”‘’()·\[\]]/g, ' ').split(/\s+/).filter(function (t) {
        return t && t.length >= 2 && !AI_STOP[t] && norm(t).length >= 2;
      });
      var seen = {}, acc = [];
      toks.forEach(function (t) {
        search(t).slice(0, 6).forEach(function (it) {
          if (seen[it.url] == null) { seen[it.url] = acc.length; acc.push({ it: it, n: 1 }); }
          else acc[seen[it.url]].n++;
        });
      });
      acc.sort(function (a, b) { return b.n - a.n; });
      out = acc.map(function (x) { return x.it; });
    }
    return out.slice(0, 3);
  }

  function aiCardHTML() {
    var q = AI.q, h = '';
    h += '<div class="nvp-ai-card" data-nvp-ai-card>';
    h += '<div class="nvp-ai-head"><span class="nvp-ai-name">' + esc(L('ai.name', '✨ 노르미브 AI 도우미')) + '</span><span class="nvp-ai-beta">' + esc(L('ai.beta', '0원 베타')) + '</span>' +
      '<span class="nvp-ai-model">' + (AI.model ? esc(AI.model) : esc(L('ai.generated', 'AI 생성 안내'))) + '</span></div>';
    h += '<p class="nvp-ai-q"><b>Q.</b>' + esc(q) + '</p>';
    if (AI.doc) h += '<p class="nvp-aidoc">' + esc(AI.doc) + '</p>';
    if (AI.state === 'loading') {
      h += '<div class="nvp-ai-load"><span class="nvp-ai-spin" aria-hidden="true"></span>' + esc(AI.docKey ? L('doc.thinking', '✨ 노르미브 AI 도우미가 정리하고 있어요...') : L('ai.autoLoading', '✨ 노르미브 AI 도우미가 답변을 찾고 있어요...')) + '</div>';
    } else if (AI.state === 'answer') {
      h += '<div class="nvp-ai-ans" data-nvp-ai-answer>' + esc(AI.answer) + '</div>';
      h += '<p class="nvp-ai-meta">' + esc(L('ai.meta', 'AI가 생성한 안내예요. 중요한 수치·계약 조건은 공식 기관이나 실시간 상담에서 꼭 확인하세요.')) + '</p>';
    } else {
      h += '<div class="nvp-ai-ans" data-nvp-ai-msg>' + esc(AI.error || aiFallback()) + '</div>';
    }
    var rel = AI.docKey ? [] : relatedFor(q);
    if (rel.length) {
      h += '<div class="nvp-ai-rel"><p class="nvp-ai-rel-t">' + esc(L('ai.related', '관련 노르미브')) + '</p><div class="nvp-ai-rel-list">';
      rel.forEach(function (it) {
        var cat = CAT_LABEL[it.cat] ? it.cat : 'news';
        var go = goLabel(it);
        var attrs = ' href="' + esc(it.url) + '"' + (it.ext ? ' target="_blank" rel="noopener"' : '');
        h += '<a class="nvp-ai-rel-item" data-nvp-ai-rel' + attrs + '>' +
          '<span class="nvp-ai-rel-cat nvp-cat--' + cat + '">' + esc(catLabel(cat)) + '</span>' +
          '<span class="nvp-ai-rel-ti">' + esc(it.title) + '</span>' +
          '<span class="nvp-ai-rel-go">' + esc(go) + '</span></a>';
      });
      h += '</div></div>';
    }
    h += '<div class="nvp-ai-acts">' +
      '<button type="button" class="nvp-ai-act nvp-ai-act--chat" data-nvp-ask>' + esc(L('ai.chat', '실시간 상담 열기 →')) + '</button>' +
      '<button type="button" class="nvp-ai-act nvp-ai-act--back" data-nvp-aiback>' + esc(L('ai.back', '← 검색 결과로 돌아가기')) + '</button>' +
      '</div>';
    h += extSearchHTML(q);
    h += '</div>';
    return h;
  }

  /* v39 — mode: 'full'(패널 전체 = AI 답변 카드) | 'inline'(결과 상단 = AI 요약 카드). 생략하면 내부 결과 유무로 자동 선택.
     - 같은 질문·같은 화면으로 이미 요청 중이거나 답변이 있으면 다시 부르지 않는다(중복 호출 방지). */
  function askAI(q, mode, isAuto, doc) {
    q = String(q || '').replace(/\s+/g, ' ').trim();
    if (!q) { try { S.input.focus(); } catch (e) {} return; }
    var docKey = '', docPayload = null;
    if (doc && doc.text) {
      docKey = String(doc.task || 'summary') + '|' + String(doc.name || '') + '|' + String(doc.text).length;
      docPayload = { doc: { name: String(doc.name || 'document'), text: String(doc.text) }, task: String(doc.task || 'summary') };
    }
    var hits = idx.data ? search(q) : [];
    if (docPayload) mode = 'full';
    if (mode !== 'full' && mode !== 'inline') mode = hits.length ? 'inline' : 'full';
    if (AI.state !== 'idle' && AI.q === q && AI.mode === mode && AI.docKey === docKey && (AI.state === 'loading' || AI.state === 'answer')) {
      if (S.open) render(); else openPanel();
      return;
    }
    AI.seq++;
    var mySeq = AI.seq;
    AI.q = q; AI.answer = ''; AI.model = ''; AI.error = ''; AI.mode = mode; AI.auto = !!isAuto; AI.docKey = docKey;
    AI.doc = docPayload ? (L('doc.chip', '📎 {name} · {n}자', { name: docPayload.doc.name, n: (doc.chars || docPayload.doc.text.length) }) + ' · ' + docTaskLabel(docPayload.task)) : '';
    if (q.length > AI_MAX_Q) {
      AI.state = 'error';
      AI.error = L('ai.tooLong', '질문은 200자 이하로 입력해 주세요. (현재 {n}자) 짧게 줄여 다시 물어보거나, 아래 실시간 상담·검색 버튼을 이용해 주세요.', { n: q.length });
      if (S.open) render(); else openPanel();
      return;
    }
    AI.state = 'loading';
    if (S.open) render(); else openPanel();
    var done = false;
    var timer = window.setTimeout(function () {
      if (done) return;
      done = true;
      if (mySeq !== AI.seq) return;
      AI.state = 'error'; AI.error = aiErr(); render();
    }, docPayload ? 45000 : 22000);
    fetch(AI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: docPayload
        ? JSON.stringify({ question: q, lang: aiLang(), doc: docPayload.doc, task: docPayload.task })
        : JSON.stringify({ question: q, lang: aiLang() })
    }).then(function (r) {
      return r.json().then(function (j) { return { status: r.status, j: j }; }, function () { return { status: r.status, j: null }; });
    }).then(function (res) {
      if (done) return;
      done = true; window.clearTimeout(timer);
      if (mySeq !== AI.seq) return;
      var j = res.j || {};
      if (j.ok && j.fallback) {
        AI.state = 'error'; AI.error = j.message || aiFallback();
      } else if (j.ok && j.answer) {
        AI.state = 'answer'; AI.answer = String(j.answer); AI.model = j.model || '';
      } else {
        AI.state = 'error'; AI.error = j.message || aiErr();
      }
      render();
    }).catch(function () {
      if (done) return;
      done = true; window.clearTimeout(timer);
      if (mySeq !== AI.seq) return;
      AI.state = 'error'; AI.error = aiErr(); render();
    });
  }


  /* ======================================================================
     4-C. v46 — 검색 AI 창 문서 첨부 (요약 / 핵심 3줄 / 영어 번역)
          · 브라우저 로컬 파싱(/assets/doc-parser.js · 로컬 벤더 번들)으로 확장:
            TXT·MD·CSV 유지 + DOCX(워드) · HWPX(한글) · XLSX(엑셀) · PDF(텍스트형) · HWP(구형 5.0 시도)
          · 최대 10MB · 추출은 브라우저에서만(앞 6,000자 상한) → AI에는 앞 3,000자 자동 절단 전달
          · 파일 원문은 서버에 저장하지 않는다 — 추출한 텍스트만 normiv-ai-helper에 전달
          · 암호화·스캔 PDF·구형 HWP 실패는 깨진 문자 대신 정직한 안내(docCodeMessage)
     ====================================================================== */
  var DOC_MAX = 3000;
  var DOC = { name: '', text: '', chars: 0, truncated: false, msg: '', loading: false, note: '', seq: 0 };

  /* NORMIV_DOC_CORE_START — 순수 함수(quickjs 테스트 대상) */
  var DOC_EXT_TEXT = { txt: 1, md: 1, csv: 1 };
  var DOC_EXT_BIN = { docx: 1, hwpx: 1, xlsx: 1, pdf: 1, hwp: 1 };
  var DOC_EXT_OK = { txt: 1, md: 1, csv: 1, docx: 1, hwpx: 1, xlsx: 1, pdf: 1, hwp: 1 };
  var DOC_MAX_CHARS = 3000;
  var DOC_MAX_FILE = 10 * 1024 * 1024;
  function docExt(name) {
    var m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }
  function docAcceptable(name, mime) {
    var ext = docExt(name);
    if (DOC_EXT_OK[ext]) return true;
    return /^text\/(plain|markdown|csv|x-markdown)/i.test(String(mime || ''));
  }
  function docIsBinary(ext) { return !!DOC_EXT_BIN[ext]; }
  function normalizeDocText(raw) {
    return String(raw == null ? '' : raw).replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
      .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function truncateDoc(raw, max) {
    var lim = max || DOC_MAX_CHARS;
    var t = normalizeDocText(raw);
    var cut = t.length > lim;
    return { text: cut ? t.slice(0, lim) : t, chars: cut ? lim : t.length, truncated: cut };
  }
  /* NORMIV_DOC_CORE_END */
  function docTaskLabel(task) {
    if (task === 'key3') return L('doc.task.key3', '핵심 3줄');
    if (task === 'translate') return L('doc.task.translate', '영어 번역');
    return L('doc.task.summary', '요약');
  }
  function docCodeMessage(code) {
    var c = String(code || '');
    if (c === 'unsupported') return L('doc.unsupported', '지원하지 않는 파일 형식이에요. DOCX·HWPX·XLSX·PDF·HWP·TXT·MD·CSV 파일을 올려 주세요.');
    if (c === 'too_big') return L('doc.tooBig', '파일이 너무 커요. 10MB 이하 파일만 올릴 수 있어요.');
    if (c === 'encrypted') return L('doc.encrypted', '암호나 배포용 설정으로 잠긴 문서는 읽을 수 없어요. 잠금을 해제한 파일로 올려 주세요.');
    if (c === 'scan_pdf') return L('doc.scanPdf', '스캔 이미지 PDF는 글자 인식(OCR)이 필요해 현재 텍스트가 담긴 PDF만 바로 정리할 수 있어요.');
    if (c === 'hwp_legacy') return L('doc.hwpLegacy', '구형 .hwp 파일은 한글에서 .hwpx 또는 .pdf로 저장해 올려 주시면 바로 정리해 드려요.');
    if (c === 'empty') return L('doc.empty', '파일에 읽을 수 있는 텍스트가 없어요.');
    return L('doc.parseErr', '문서를 읽지 못했어요. 다른 파일로 시도하거나 텍스트를 복사해 붙여 넣어 주세요.');
  }
  function docNote(meta) {
    if (!meta) return '';
    var parts = [];
    if (meta.pages && meta.pagesRead && meta.pagesRead < meta.pages) parts.push(L('doc.pageCut', 'PDF 앞 10페이지까지만 읽음'));
    if (meta.sheets && meta.sheetsRead && meta.sheetsRead < meta.sheets) parts.push(L('doc.sheetCut', '엑셀 앞 3개 시트까지만 읽음'));
    else if (meta.rowsCut) parts.push(L('doc.rowCut', '시트당 앞 200행까지만 읽음'));
    return parts.join(' · ');
  }
  function resetDoc() {
    DOC.seq++;
    DOC.name = ''; DOC.text = ''; DOC.chars = 0; DOC.truncated = false; DOC.msg = ''; DOC.loading = false; DOC.note = '';
    renderDocBar();
  }
  function renderDocBar() {
    var bars = $$('[data-nvp-docbar]');
    for (var i = 0; i < bars.length; i++) {
      var bar = bars[i];
      var btn = bar.querySelector('[data-nvp-doc-pick]');
      if (btn) btn.textContent = '📎 ' + L('doc.btn', '문서 요약·번역');
      var nt = bar.querySelector('.nvp-docnote');
      if (nt) nt.textContent = L('doc.privacy', '파일 원문은 서버에 저장하지 않아요 (DOCX·HWPX·XLSX·PDF·TXT·MD·CSV 지원)');
      var info = bar.querySelector('[data-nvp-docinfo]');
      if (!info) continue;
      var h = '';
      if (DOC.loading) h += '<p class="nvp-docmsg nvp-docmsg--load">' + esc(DOC.msg || L('doc.loading', '📄 문서 내용을 브라우저에서 읽고 있어요...')) + '</p>';
      else if (DOC.msg) h += '<p class="nvp-docmsg">' + esc(DOC.msg) + '</p>';
      if (DOC.text) {
        var meta = L('doc.loaded', '{name} · {n}자', { name: DOC.name, n: DOC.chars });
        if (DOC.truncated) meta += ' · ' + L('doc.truncated', '3,000자 초과 — 앞부분 기준으로 정리해요');
        if (DOC.note) meta += ' · ' + DOC.note;
        h += '<span class="nvp-docname">📎 ' + esc(meta) + '</span>' +
          '<button type="button" class="nvp-doctask" data-nvp-doc-task="summary">' + esc(L('doc.task.summary', '요약')) + '</button>' +
          '<button type="button" class="nvp-doctask" data-nvp-doc-task="key3">' + esc(L('doc.task.key3', '핵심 3줄')) + '</button>' +
          '<button type="button" class="nvp-doctask" data-nvp-doc-task="translate">' + esc(L('doc.task.translate', '영어 번역')) + '</button>' +
          '<button type="button" class="nvp-docclear" data-nvp-doc-clear>' + esc(L('doc.clear', '빼기')) + '</button>';
      }
      info.innerHTML = h;
      info.hidden = !h;
    }
  }
  var docParserPromise = null;
  function ensureDocParser() {
    if (window.NormivDocParser) return Promise.resolve(window.NormivDocParser);
    if (docParserPromise) return docParserPromise;
    docParserPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = '/assets/doc-parser.js';
      s.async = true;
      s.onload = function () {
        if (window.NormivDocParser) resolve(window.NormivDocParser);
        else { docParserPromise = null; reject(new Error('doc_parser')); }
      };
      s.onerror = function () { docParserPromise = null; reject(new Error('doc_parser_load')); };
      document.head.appendChild(s);
    });
    return docParserPromise;
  }
  function applyDocResult(res) {
    DOC.loading = false;
    if (!res || !res.ok) {
      DOC.msg = docCodeMessage(res && res.code);
      renderDocBar();
      openPanel();
      render();
      return;
    }
    var tr = truncateDoc(res.text, DOC_MAX);
    if (!tr.text) {
      DOC.msg = docCodeMessage('empty');
      renderDocBar();
      openPanel();
      render();
      return;
    }
    DOC.truncated = tr.truncated;
    DOC.text = tr.text;
    DOC.chars = tr.chars;
    DOC.note = docNote(res.meta);
    DOC.msg = '';
    renderDocBar();
    openPanel();
    render();
  }
  function handleDocFile(file) {
    if (!file) return;
    var name = file.name || 'document';
    var ext = docExt(name);
    DOC.seq++;
    DOC.msg = ''; DOC.text = ''; DOC.chars = 0; DOC.truncated = false; DOC.note = ''; DOC.loading = false; DOC.name = name;
    /* v46 — 새 문서를 올리면 직전 문서의 AI 답변 카드가 남지 않게 초기화(요청 중이던 직전 문서 응답도 무시) */
    if (AI.docKey) resetAI();
    if (!docAcceptable(name, file.type)) {
      DOC.msg = docCodeMessage('unsupported');
      renderDocBar();
      openPanel();
      render();
      return;
    }
    if (file.size > DOC_MAX_FILE) {
      DOC.msg = docCodeMessage('too_big');
      renderDocBar();
      openPanel();
      render();
      return;
    }
    var mySeq = DOC.seq;
    if (!docIsBinary(ext)) {
      var reader = new FileReader();
      reader.onload = function () {
        if (mySeq !== DOC.seq) return;
        applyDocResult({ ok: true, text: String(reader.result || ''), meta: {} });
      };
      reader.onerror = function () {
        if (mySeq !== DOC.seq) return;
        applyDocResult({ ok: false, code: 'parse_error' });
      };
      reader.readAsText(file);
      return;
    }
    DOC.loading = true;
    DOC.msg = L('doc.loading', '📄 문서 내용을 브라우저에서 읽고 있어요...');
    renderDocBar();
    openPanel();
    render();
    ensureDocParser().then(function (parser) {
      return parser.parseFile(file);
    }).then(function (res) {
      if (mySeq !== DOC.seq) return;
      applyDocResult(res);
    }, function () {
      if (mySeq !== DOC.seq) return;
      applyDocResult({ ok: false, code: 'parse_error' });
    });
  }
  function askDocAI(task) {
    if (!DOC.text) return;
    var name = DOC.name || 'document';
    var q;
    if (task === 'key3') q = L('doc.q.key3', '첨부한 문서 「{name}」의 핵심을 3줄로 정리해 주세요.', { name: name });
    else if (task === 'translate') q = L('doc.q.translate', '첨부한 문서 「{name}」을 자연스러운 영어로 번역해 주세요.', { name: name });
    else q = L('doc.q.summary', '첨부한 문서 「{name}」을 요약해 주세요.', { name: name });
    if (q.length > AI_MAX_Q) q = q.slice(0, AI_MAX_Q);
    askAI(q, 'full', true, { name: name, text: DOC.text, chars: DOC.chars, task: task || 'summary' });
  }
  function ensureDocBar(wrap) {
    if (!wrap || wrap.querySelector('[data-nvp-docbar]')) return;
    var bar = document.createElement('div');
    bar.className = 'nvp-docbar';
    bar.setAttribute('data-nvp-docbar', '');
    bar.innerHTML = '<button type="button" class="nvp-docbtn" data-nvp-doc-pick>📎 ' + esc(L('doc.btn', '문서 요약·번역')) + '</button>' +
      '<span class="nvp-docnote">' + esc(L('doc.privacy', '파일 원문은 서버에 저장하지 않아요 (DOCX·HWPX·XLSX·PDF·TXT·MD·CSV 지원)')) + '</span>' +
      '<input type="file" data-nvp-docfile accept=".txt,.md,.csv,.pdf,.docx,.hwp,.hwpx,.xlsx,text/plain,text/markdown,text/csv,application/pdf" hidden aria-label="' + esc(L('doc.aria', '문서 파일 선택')) + '">' +
      '<div class="nvp-docinfo" data-nvp-docinfo hidden></div>';
    var form = wrap.querySelector('[data-nvp-form]');
    if (form && form.parentNode === wrap) wrap.insertBefore(bar, form.nextSibling);
    else wrap.appendChild(bar);
    var pick = bar.querySelector('[data-nvp-doc-pick]');
    var input = bar.querySelector('[data-nvp-docfile]');
    if (pick && input) pick.addEventListener('click', function () { try { input.click(); } catch (e) {} });
    if (input) input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      handleDocFile(f);
      try { input.value = ''; } catch (e) {}
    });
    bar.addEventListener('click', function (e) {
      var t1 = e.target && e.target.closest ? e.target.closest('[data-nvp-doc-task]') : null;
      if (t1) { askDocAI(t1.getAttribute('data-nvp-doc-task')); return; }
      var t2 = e.target && e.target.closest ? e.target.closest('[data-nvp-doc-clear]') : null;
      if (t2) { resetDoc(); return; }
    });
  }

  function focusPortal() {
    var box = document.querySelector('.nv-portal');
    if (box && box.scrollIntoView) { try { box.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { box.scrollIntoView(); } }
    else if (S.form && S.form.scrollIntoView) { try { S.form.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { S.form.scrollIntoView(); } }
    if (S.input) {
      try { S.input.focus({ preventScroll: true }); } catch (e) { S.input.focus(); }
      if (!S.open) openPanel();
    }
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
    /* v37 — AI 도우미 답변 화면 (패널 전체를 답변 카드로)
       v39 — mode 'full'(일반 질문 0건 자동응답 등)만 패널 전체. 'inline'(내부 결과 있음)은 결과 화면 상단에 aiSumHTML() */
    if (AI.state !== 'idle' && AI.mode !== 'inline') {
      S.panel.innerHTML = '<div class="nvp-panel-in" data-nvp-ai-view>' + aiCardHTML() + '</div>';
      fitPanel();
      return;
    }
    var q = S.q, html = '';
    if (!q.trim()) {
      var d = idx.data;
      html += '<div class="nvp-panel-in">';
      html += '<div class="nvp-ph"><span class="nvp-ph-t">' + esc(L('search.pop.title', '인기 검색어')) + '</span><span class="nvp-ph-c">' + esc(L('search.pop.hint', '누르면 바로 검색')) + '</span></div>';
      if (d && d.popular) {
        html += '<div class="nvp-pop">' + d.popular.map(function (p, i) {
          return '<button type="button" class="nvp-popbtn" data-nvp-q="' + esc(p.q) + '">' + esc(L('search.popular.' + i, p.label)) + '</button>';
        }).join('') + '</div>';
      }
      html += aiIdleHintHTML();
      var rec = getRecent();
      if (rec.length) {
        html += '<div class="nvp-ph" style="padding-top:8px"><span class="nvp-ph-t">' + esc(L('search.recent', '최근 검색어')) + '</span><span class="nvp-ph-c"><button type="button" class="nvp-wx-retry" data-nvp-clear-recent style="font-size:11px">' + esc(L('search.clear', '지우기')) + '</button></span></div>';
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
        html += '<div class="nvp-empty"><p class="nvp-empty-t">' + esc(L('search.err.title', '검색 데이터를 불러오지 못했어요')) + '</p>' +
          '<p class="nvp-empty-d">' + esc(L('search.err.desc', '잠시 후 다시 시도하거나, 실시간 상담으로 물어보세요.')) + '</p></div>' + askHTML(true);
      } else {
        html += '<div class="nvp-empty"><p class="nvp-empty-t">' + esc(L('search.loading', '검색 준비 중…')) + '</p></div>';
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
    if (!all.length) {
      /* v39 — 일반 질문(내부 0건): 0건 빈 벽 대신 AI 자동응답 안내. 검색 버튼/엔터 → 패널 전체가 AI 답변 카드 */
      html += '<div class="nvp-ph"><span class="nvp-ph-t">' + esc(L('ai.zeroHead', '✨ 노르미브 AI 도우미가 답해 드려요')) + '</span>' +
        '<span class="nvp-ph-c">' + esc(L('ai.beta', '0원 베타')) + '</span></div>';
      if (AI.state !== 'idle' && AI.mode === 'inline') {
        html += aiSumHTML();
      } else {
        html += '<div class="nvp-empty nvp-zero-ai" data-nvp-zero-ai>' +
          '<p class="nvp-empty-t">' + esc(L('ai.zeroTitle', '‘{q}’ 관련 노르미브 자료가 없어요', { q: q.trim() })) + '</p>' +
          '<p class="nvp-empty-d">' + esc(L('ai.zeroDesc', '검색 버튼을 누르거나 엔터를 치면 ✨ 노르미브 AI 도우미가 바로 답해 드려요.')) + '</p>' +
          '<button type="button" class="nvp-ai-open nvp-zero-ask" data-nvp-ai>' + esc(L('ai.askBtn', '✨ 노르미브 AI 도우미에게 물어보기')) + '</button>' +
          '</div>';
      }
      html += extSearchHTML(q);
      html += askHTML(true);
    } else {
      html += '<div class="nvp-ph"><span class="nvp-ph-t">' + esc(L('search.results', '‘{q}’ 검색 결과 {n}건', { q: q.trim(), n: all.length })) + '</span>' +
        '<span class="nvp-ph-c">' + esc(L('search.sort', '관련도 순')) + '</span></div>';
      html += '<div class="nvp-tabs" role="tablist" aria-label="' + esc(L('search.tabsAria', '결과 분류')) + '">';
      CATS.forEach(function (c) {
        html += '<button type="button" role="tab" aria-selected="' + (cat === c ? 'true' : 'false') + '" class="nvp-tab' + (cat === c ? ' is-on' : '') + '" data-nvp-cat="' + c + '">' +
          esc(catTxt(c)) + '<b>' + counts[c] + '</b></button>';
      });
      html += '</div>';

      /* v39 — 결과 상단: 검색 버튼/엔터로 자동 호출된 AI 요약 카드(인라인) 또는 「AI로 바로 요약·추가 답변 보기」 버튼 */
      if (AI.state !== 'idle' && AI.mode === 'inline') html += aiSumHTML();
      else html += aiBarHTML();

      if (!list.length) {
        html += '<div class="nvp-empty"><p class="nvp-empty-t">' + esc(L('search.emptyCat', '이 분류에는 결과가 없어요')) + '</p>' +
          '<p class="nvp-empty-d">' + esc(L('search.emptyCat.desc', '다른 분류를 누르거나 실시간 상담으로 물어보세요.')) + '</p></div>';
        html += extSearchHTML(q);
        html += askHTML(false);
      } else {
        html += '<div class="nvp-list" role="list">' + list.slice(0, MAX).map(function (it) {
          return '<div role="listitem">' + itemHTML(it, q) + '</div>';
        }).join('') + '</div>';
        if (list.length > MAX) {
          html += '<p class="nvp-more">' + esc(L('search.more', '상위 {n}건 표시 · 검색어를 더 구체적으로 입력해 보세요', { n: MAX })) + '</p>';
        }
        html += extSearchHTML(q);
        html += askHTML(false);
      }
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
    if (AI.state !== 'idle') resetAI();
    chatShow();
  }
  function setQuery(q, focusInput) {
    if (q !== S.q && AI.state !== 'idle') resetAI();
    S.submitted = false;
    S.q = q;
    if (S.input) { S.input.value = q; if (focusInput) { try { S.input.focus({ preventScroll: true }); } catch (e) {} } }
    S.cat = 'all';
    if (!S.open) openPanel(); else render();
  }

  /* v39 — 검색 버튼/엔터(submit): 내부 96건 결과와 상관없이 AI 도우미를 자동 호출한다.
     · 내부 결과 0건(일반 질문) → 패널 전체가 AI 답변 카드 (로딩: ✨ 노르미브 AI 도우미가 답변을 찾고 있어요... → 답변 카드 + 외부검색 + 실시간 상담)
     · 내부 결과 있음 → 결과 목록 유지 + 상단에 AI 자동 요약 카드(인라인)
     · 같은 질문을 다시 누르면 askAI의 중복 호출 방지로 재요청하지 않는다. */
  function submitSearch() {
    var q = String(S.q || '').replace(/\s+/g, ' ').trim();
    if (!q) { try { S.input.focus(); } catch (e) {} return; }
    addRecent(q);
    /* v43 — 익명 통계: 검색어 집계 (개인정보 패턴은 pwa.js에서 로컬 1차 차단 후 전송) */
    try { if (window.NormivStats && window.NormivStats.search) window.NormivStats.search(q); } catch (e) {}
    if (!idx.data) {
      if (idx.error) { askAI(q, 'full', true); return; }
      loadIndex().then(function () { submitSearch(); });
      return;
    }
    S.submitted = true;
    S.cat = 'all';
    S.all = search(q);
    askAI(q, S.all.length ? 'inline' : 'full', true);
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
    ensureDocBar(wrap);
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
      if (S.input.value !== S.q) { S.cat = 'all'; S.submitted = false; }
      if (S.input.value !== S.q && AI.state !== 'idle') resetAI();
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
    /* v39 — 엔터/검색 버튼: 최상위 결과로 이동하지 않고 AI 도우미를 자동 호출해 답변 카드를 바로 띄운다 */
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = input.value.replace(/\s+/g, ' ').trim();
      if (!q) { try { input.focus(); } catch (er) {} return; }
      S.q = input.value;
      openPanel();
      submitSearch();
    });
    panel.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-nvp-cat],[data-nvp-ask],[data-nvp-q],[data-nvp-clear-recent],[data-nvp-hit],[data-nvp-ai],[data-nvp-aiback],[data-nvp-ai-focus]') : null;
      if (!t) return;
      if (t.hasAttribute('data-nvp-ai')) {
        /* 내부 결과 있으면 인라인 요약, 0건이면 패널 전체 AI 답변 카드(askAI가 자동 선택) */
        addRecent(S.q);
        askAI(S.q);
        return;
      }
      if (t.hasAttribute('data-nvp-aiback')) {
        resetAI();
        render();
        return;
      }
      if (t.hasAttribute('data-nvp-ai-focus')) {
        try { S.input.focus({ preventScroll: true }); } catch (er) {}
        return;
      }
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
      var ai = e.target && e.target.closest ? e.target.closest('[data-nvp-ai-open]') : null;
      if (ai) {
        window.setTimeout(focusPortal, 60);
        return;
      }
      var dop = e.target && e.target.closest ? e.target.closest('[data-nvp-doc-open]') : null;
      if (dop) {
        var db = document.querySelector('[data-nvp-docbar] [data-nvp-doc-pick]');
        if (db) { openPanel(); try { db.click(); } catch (er) {} }
        return;
      }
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
      '<input class="nvp-input" data-nvp-input type="search" name="q" placeholder="' + esc(L('search.compact.placeholder', '노르미브 통합검색 — 주휴수당, 고용보험, 엑셀 템플릿')) + '" aria-label="' + esc(L('portal.aria', '노르미브 통합 검색')) + '" enterkeyhint="search">' +
      '<button class="nvp-submit" type="submit">' + esc(L('search.submit', '검색')) + '</button>' +
      '</form>' +
      '<div class="nvp-panel" data-nvp-panel role="region" aria-label="' + esc(L('search.resultsAria', '검색 결과')) + '" hidden></div>';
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
  /* WMO weather_code → [한국어 상태, 아이콘] (i18n: wx.cond.*) */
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
  var WMO_KEY = {
    0: 'clear', 1: 'mostlyClear', 2: 'partlyCloudy', 3: 'overcast',
    45: 'fog', 48: 'fog',
    51: 'drizzle', 53: 'drizzle', 55: 'drizzle',
    56: 'freezingDrizzle', 57: 'freezingDrizzle',
    61: 'rain', 63: 'rain', 65: 'rain', 66: 'freezingRain', 67: 'freezingRain',
    71: 'snow', 73: 'snow', 75: 'snow', 77: 'snowGrains',
    80: 'showers', 81: 'showers', 82: 'heavyShowers',
    85: 'snowShowers', 86: 'snowShowers',
    95: 'thunder', 96: 'thunderHail', 99: 'thunderHail'
  };
  var WX_ERR = '날씨 정보를 불러오지 못했어요 (새로고침)';
  var wxBox = null, wxCity = null, wxSeq = 0;
  var wxLast = { mode: 'idle', data: null, msg: '', key: '' };

  function wxNum(v) { return (typeof v === 'number' && isFinite(v)) ? (Math.round(v * 10) / 10) : null; }
  function fmtT(v) { var n = wxNum(v); return n == null ? null : n.toFixed(1) + '℃'; }
  function wxCityLabel(c) {
    if (!c) return '';
    if (c.id === 'here') return L('wx.here', '내 위치');
    return L('wx.city.' + c.id, c.name);
  }
  function wxErrorText(msg, key) {
    if (key) return L(key, msg || WX_ERR);
    return msg || L('wx.err', WX_ERR);
  }
  function wxSelHTML() {
    return '<select class="nvp-wx-sel" data-nvp-wx-sel aria-label="' + esc(L('wx.selAria', '날씨 도시 선택')) + '">' +
      (wxCity && wxCity.id === 'here' ? '<option value="here" selected>' + esc(L('wx.here', '내 위치')) + '</option>' : '') +
      WX_CITIES.map(function (c) {
        return '<option value="' + c.id + '"' + (wxCity && wxCity.id === c.id ? ' selected' : '') + '>' + esc(L('wx.city.' + c.id, c.name)) + '</option>';
      }).join('') + '</select>' +
      '<button type="button" class="nvp-wx-btn" data-nvp-wx-here>' + esc(L('wx.here', '내 위치')) + '</button>';
  }
  function wxRender(data) {
    var cur = data && data.current ? data.current : null;
    var day = data && data.daily ? data.daily : null;
    var t = cur ? wxNum(cur.temperature_2m) : null;
    if (t == null) { wxError(); return; }
    wxLast = { mode: 'data', data: data, msg: '', key: '' };
    var code = typeof cur.weather_code === 'number' ? cur.weather_code : -1;
    var st = WMO[code] || ['날씨', '🌡️'];
    var cond = WMO_KEY[code] ? L('wx.cond.' + WMO_KEY[code], st[0]) : L('wx.defaultCond', st[0]);
    var tmax = day && day.temperature_2m_max ? fmtT(day.temperature_2m_max[0]) : null;
    var tmin = day && day.temperature_2m_min ? fmtT(day.temperature_2m_min[0]) : null;
    var pop = day && day.precipitation_probability_max ? day.precipitation_probability_max[0] : null;
    var hhmm = '';
    if (cur.time && /T(\d{2}:\d{2})/.test(cur.time)) hhmm = cur.time.match(/T(\d{2}:\d{2})/)[1];
    var sub = [];
    if (tmin) sub.push(L('wx.low', '최저') + ' ' + tmin);
    if (tmax) sub.push(L('wx.high', '최고') + ' ' + tmax);
    sub.push(L('wx.pop', '강수확률') + ' ' + (pop == null ? '—' : (Math.round(pop) + '%')));
    wxBox.innerHTML =
      '<div class="nvp-wx-row">' +
      '<span class="nvp-wx-ico" aria-hidden="true">' + st[1] + '</span>' +
      '<strong class="nvp-wx-city">' + esc(wxCityLabel(wxCity)) + '</strong>' +
      '<span class="nvp-wx-temp">' + fmtT(t) + '</span>' +
      '<span class="nvp-wx-cond">' + esc(cond) + '</span>' +
      '<span class="nvp-wx-sub">' + esc(sub.join(' · ')) + '</span>' +
      (hhmm ? '<span class="nvp-wx-time">' + esc(L('wx.asOf', '{t} 기준', { t: hhmm })) + '</span>' : '') +
      '</div>' + wxSelHTML();
    wxBox.setAttribute('data-wx-ok', '1');
  }
  function wxError(msg, key) {
    if (!wxBox) return;
    wxLast = { mode: 'error', data: null, msg: msg || '', key: key || '' };
    wxBox.setAttribute('data-wx-ok', '0');
    wxBox.innerHTML = '<button type="button" class="nvp-wx-err nvp-wx-retry" data-nvp-wx-retry>' + esc(wxErrorText(msg, key)) + '</button>' + wxSelHTML();
  }
  function wxLoading(here) {
    if (!wxBox) return;
    wxLast = { mode: 'loading', data: null, msg: here ? 'here' : '', key: '' };
    wxBox.innerHTML = '<span class="nvp-wx-load">' + esc(here ? L('wx.hereLoading', '내 위치 확인 중…') : L('wx.loading', '날씨 불러오는 중…')) + '</span>' + wxSelHTML();
  }
  function wxRerender() {
    if (!wxBox) return;
    if (wxLast.mode === 'data' && wxLast.data) wxRender(wxLast.data);
    else if (wxLast.mode === 'error') wxError(wxLast.msg, wxLast.key);
    else if (wxLast.mode === 'loading') wxLoading(wxLast.msg === 'here');
  }
  window.__nvWxRerender = wxRerender;
  function wxLoad(city) {
    if (!wxBox || !city) return;
    wxCity = city;
    var seq = ++wxSeq;
    wxLoading(false);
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
        if (!navigator.geolocation) { wxError('이 브라우저에서는 위치를 확인할 수 없어요 — 도시를 선택해 주세요', 'wx.errNoGeo'); return; }
        var ticket = ++wxSeq;
        wxLoading(true);
        navigator.geolocation.getCurrentPosition(function (pos) {
          if (ticket !== wxSeq) return;
          wxLoad({ id: 'here', name: '내 위치', lat: Math.round(pos.coords.latitude * 10000) / 10000, lon: Math.round(pos.coords.longitude * 10000) / 10000 });
        }, function () {
          if (ticket !== wxSeq) return;
          wxError('위치를 확인할 수 없어요 — 도시를 선택해 주세요', 'wx.errGeoFail');
        }, { timeout: 8000, maximumAge: 600000 });
      }
    });
  }
  /* ======================================================================
     8. 시작
     ====================================================================== */
  function init() {
    injectStyle();
    window.NormivAI = { focus: focusPortal, ask: askAI };
    var forms = $$('[data-nvp-form]');
    forms.forEach(function (f) { bindPortal(f); });
    $$('[data-nvp-compact]').forEach(function (m) { buildCompact(m); });
    bindGlobal();
    loadIndex().then(function () { if (S.open) render(); });
    wxInit();
    document.addEventListener('normiv:langchange', function () { renderDocBar(); if (S.open) render(); if (window.__nvWxRerender) window.__nvWxRerender(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
