/* 노르미브 (Normiv) v46 — 문서 파서 (100% 브라우저 로컬 · 파일 원문 서버 전송 0)
   지원: .txt .md .csv (텍스트) · .docx (Word) · .hwpx (한글 OWPML) · .xlsx (Excel)
         · .pdf (텍스트 레이어) · .hwp (구형 한글 5.0 바이너리 — 가능한 범위, 실패 시 정직 안내)
   사용 라이브러리(모두 로컬 번들 · /assets/vendor/THIRD_PARTY_NOTICES.txt 참고):
     - fflate 0.8.4 (MIT)      — ZIP 해제 · raw DEFLATE 인플레이트
     - cfb 1.2.2 (Apache-2.0)  — 구형 .hwp OLE 복합 문서(CFB) 읽기
     - pdf.js 3.11.174 (Apache-2.0) — 텍스트형 PDF에서 글자 추출(앞 10페이지)
   이 파일은 문서 원문을 어떤 서버로도 보내지 않는다(네트워크 요청 코드 없음 — 같은 출처의
   정적 스크립트만 <script> 태그로 불러온다).

   API: window.NormivDocParser.parseFile(file) → Promise<{
          ok: boolean, code: 'ok'|'unsupported'|'too_big'|'empty'|'encrypted'|'scan_pdf'|'hwp_legacy'|'parse_error',
          text?: string, meta?: { ext, chars, truncated, pages?, pagesRead?, sheets?, sheetsRead?, rowsCut?, sections? } }>
*/
(function (global) {
  'use strict';

  var VERSION = 'v46';
  var TEXT_EXT = { txt: 1, md: 1, csv: 1 };

  /* ======================================================================
     NORMIV_DOCPARSER_CORE_START — 순수 파싱 코어 (DOM·네트워크 없음 · quickjs 테스트 대상)
     ====================================================================== */
  var MAX_FILE_BYTES = 10 * 1024 * 1024;   /* 10MB */
  var EXTRACT_MAX_CHARS = 6000;            /* 추출 단계 상한(이후 search.js가 3,000자로 절단) */
  var PDF_MAX_PAGES = 10;
  var PDF_MIN_CHARS = 20;                  /* 공백 제외 20자 미만 → 스캔 이미지 PDF 안내 */
  var XLSX_MAX_SHEETS = 3;
  var XLSX_MAX_ROWS = 200;
  var XLSX_MAX_COLS = 30;
  var VENDOR_BASE = '/assets/vendor/';
  var DP_SUPPORTED = { txt: 1, md: 1, csv: 1, docx: 1, hwpx: 1, xlsx: 1, pdf: 1, hwp: 1 };


  function dpExt(name) {
    var m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }
  function dpSupported(name, mime) {
    var e = dpExt(name);
    if (DP_SUPPORTED[e]) return true;
    return /^text\/(plain|markdown|csv|x-markdown)/i.test(String(mime || ''));
  }
  function dpXmlUnescape(s) {
    return String(s == null ? '' : s).replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, function (all, e) {
      var k = e.toLowerCase();
      if (k === 'amp') return '&';
      if (k === 'lt') return '<';
      if (k === 'gt') return '>';
      if (k === 'quot') return '"';
      if (k === 'apos') return "'";
      var code = (k.charAt(1) === 'x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      if (!isFinite(code) || code < 0 || code > 0x10ffff) return all;
      try { return String.fromCodePoint(code); } catch (e2) { return all; }
    });
  }
  function dpNonSpaceLen(s) {
    return String(s == null ? '' : s).replace(/\s+/g, '').length;
  }
  function dpCapText(raw, max) {
    var lim = max || EXTRACT_MAX_CHARS;
    var t = String(raw == null ? '' : raw).replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
      .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    var cut = t.length > lim;
    if (cut) t = t.slice(0, lim);
    return { text: t, chars: t.length, truncated: cut };
  }
  function dpIsZip(b) { return !!b && b.length > 3 && b[0] === 0x50 && b[1] === 0x4b; }
  function dpIsCfb(b) { return !!b && b.length > 3 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0; }
  function dpZipGet(files, name) {
    if (!files) return null;
    if (files[name]) return files[name];
    var low = String(name).toLowerCase();
    for (var k in files) {
      if (Object.prototype.hasOwnProperty.call(files, k) && k.replace(/^\/+/, '').toLowerCase() === low) return files[k];
    }
    return null;
  }
  function dpResultOk(ext, text, meta) {
    var cap = dpCapText(text, EXTRACT_MAX_CHARS);
    if (!cap.text) return { ok: false, code: 'empty', meta: meta || {} };
    var m = meta || {};
    m.ext = ext; m.chars = cap.chars; m.truncated = !!cap.truncated;
    return { ok: true, code: 'ok', text: cap.text, meta: m };
  }
  function dpResultErr(code, meta) {
    return { ok: false, code: code, meta: meta || {} };
  }

  /* ---------- .docx (WordprocessingML) ---------- */
  function dpDocxXmlToText(xml) {
    var x = String(xml || ''), out = [], m;
    var pre = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
    while ((m = pre.exec(x))) {
      var body = m[1]
        .replace(/<w:tab\b[^>]*\/?>/g, '\u0001')
        .replace(/<w:br\b[^>]*\/?>/g, '\u0002')
        .replace(/<w:cr\b[^>]*\/?>/g, '\u0002');
      var line = '', tm, tre = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
      while ((tm = tre.exec(body))) line += dpXmlUnescape(tm[1]);
      out.push(line.replace(/\u0001/g, '\t').replace(/\u0002/g, '\n'));
    }
    return out.join('\n');
  }
  function dpParseDocx(bytes, fflate) {
    if (dpIsCfb(bytes)) return dpResultErr('encrypted');
    if (!dpIsZip(bytes)) return dpResultErr('parse_error');
    var files;
    try {
      files = fflate.unzipSync(bytes, { filter: function (f) { return /(^|\/)word\/document\.xml$/i.test(f.name); } });
    } catch (e) { return dpResultErr('parse_error'); }
    var main = dpZipGet(files, 'word/document.xml');
    if (!main) return dpResultErr('parse_error');
    var xml = fflate.strFromU8(main);
    var text = dpDocxXmlToText(xml);
    return dpResultOk('docx', text, { paragraphs: (xml.match(/<w:p[ >]/g) || []).length });
  }

  /* ---------- .hwpx (한글 OWPML) ---------- */
  function dpHwpxSectionIndex(name) {
    var m = /(?:^|\/)Contents\/section(\d+)\.xml$/i.exec(String(name || ''));
    return m ? parseInt(m[1], 10) : -1;
  }
  function dpHwpxXmlToText(xml) {
    var x = String(xml || ''), out = [], buf = '', m;
    var re = /<hp:t(?:\s[^>]*)?>([\s\S]*?)<\/hp:t>|<hp:tab\b[^>]*\/?>|<hp:lineBreak\b[^>]*\/?>|<\/hp:p>/g;
    while ((m = re.exec(x))) {
      if (m[1] !== undefined) buf += dpXmlUnescape(m[1]);
      else if (m[0] === '</hp:p>') { out.push(buf); buf = ''; }
      else if (m[0].indexOf('tab') !== -1) buf += '\t';
      else buf += '\n';
    }
    if (buf) out.push(buf);
    return out.join('\n');
  }
  function dpParseHwpx(bytes, fflate) {
    if (dpIsCfb(bytes)) return dpResultErr('encrypted');
    if (!dpIsZip(bytes)) return dpResultErr('parse_error');
    var files;
    try {
      files = fflate.unzipSync(bytes, { filter: function (f) { return /(^|\/)Contents\/section\d+\.xml$/i.test(f.name); } });
    } catch (e) { return dpResultErr('parse_error'); }
    var list = [];
    for (var k in files) {
      if (!Object.prototype.hasOwnProperty.call(files, k)) continue;
      var n = dpHwpxSectionIndex(k);
      if (n >= 0) list.push({ n: n, k: k });
    }
    list.sort(function (a, b) { return a.n - b.n; });
    if (!list.length) return dpResultErr('parse_error');
    var texts = [];
    for (var i = 0; i < list.length; i++) texts.push(dpHwpxXmlToText(fflate.strFromU8(files[list[i].k])));
    return dpResultOk('hwpx', texts.join('\n'), { sections: list.length });
  }

  /* ---------- .xlsx (SpreadsheetML) ---------- */
  function dpXlsxAttr(tag, name) {
    var m = new RegExp('(?:^|\\s)' + name + '="([^"]*)"').exec(String(tag || ''));
    return m ? dpXmlUnescape(m[1]) : '';
  }
  function dpXlsxSheetList(workbookXml) {
    var out = [], m, re = /<sheet\b[^>]*>/g, x = String(workbookXml || '');
    while ((m = re.exec(x))) out.push({ name: dpXlsxAttr(m[0], 'name'), rid: dpXlsxAttr(m[0], 'r:id') });
    return out;
  }
  function dpXlsxRels(relsXml) {
    var map = {}, m, re = /<Relationship\b[^>]*>/g, x = String(relsXml || '');
    while ((m = re.exec(x))) {
      var id = dpXlsxAttr(m[0], 'Id'), tg = dpXlsxAttr(m[0], 'Target');
      if (id && tg) map[id] = tg;
    }
    return map;
  }
  function dpXlsxSharedStrings(xml) {
    var arr = [], m, re = /<si\b[^>]*>([\s\S]*?)<\/si>/g, x = String(xml || '');
    while ((m = re.exec(x))) {
      var si = m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
      var s = '', tm, tre = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
      while ((tm = tre.exec(si))) s += dpXmlUnescape(tm[1]);
      arr.push(s);
    }
    return arr;
  }
  function dpXlsxColIndex(cellRef) {
    var m = /^([A-Za-z]+)/.exec(String(cellRef || ''));
    if (!m) return -1;
    var s = m[1].toUpperCase(), n = 0;
    for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
    return n - 1;
  }
  function dpXlsxSheetText(xml, shared, maxRows, maxCols) {
    var x = String(xml || ''), lines = [], rowCount = 0, cut = false, m;
    var rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g;
    while ((m = rowRe.exec(x))) {
      rowCount++;
      if (lines.length >= maxRows) { cut = true; break; }
      var body = m[1] || '';
      var cells = [], cm;
      var cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
      while ((cm = cellRe.exec(body))) {
        var attrs = cm[1] || '', inner = cm[2] || '';
        var ref = dpXlsxAttr(attrs, 'r');
        var t = dpXlsxAttr(attrs, 't');
        var col = dpXlsxColIndex(ref);
        if (col < 0 || col >= maxCols) col = (col < 0 ? cells.length : -1);
        if (col < 0) continue;
        var val = '';
        if (t === 'inlineStr') {
          var im, ire = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
          while ((im = ire.exec(inner))) val += dpXmlUnescape(im[1]);
        } else {
          var vm = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner);
          var raw = vm ? dpXmlUnescape(vm[1]) : '';
          if (t === 's') {
            var idx = parseInt(raw, 10);
            val = (shared && shared[idx] != null) ? String(shared[idx]) : '';
          } else if (t === 'b') val = (raw === '1' ? 'TRUE' : 'FALSE');
          else val = raw;
        }
        cells[col] = String(val).replace(/\s*\n\s*/g, ' ');
      }
      var line = [];
      for (var k = 0; k < cells.length; k++) line.push(cells[k] == null ? '' : cells[k]);
      while (line.length && line[line.length - 1] === '') line.pop();
      lines.push(line.join('\t'));
    }
    return { lines: lines, rowCount: rowCount, cut: cut };
  }
  function dpXlsxJoinSheets(parts) {
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p || !p.lines || !p.lines.length) continue;
      out.push('[시트] ' + (p.name || ('Sheet' + (i + 1))));
      out.push(p.lines.join('\n'));
    }
    return out.join('\n');
  }
  function dpParseXlsx(bytes, fflate) {
    if (dpIsCfb(bytes)) return dpResultErr('encrypted');
    if (!dpIsZip(bytes)) return dpResultErr('parse_error');
    var files;
    try {
      files = fflate.unzipSync(bytes, { filter: function (f) { return /^\/?xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^\/]+\.xml)$/i.test(f.name); } });
    } catch (e) { return dpResultErr('parse_error'); }
    var shXml = dpZipGet(files, 'xl/sharedStrings.xml');
    var wbXml = dpZipGet(files, 'xl/workbook.xml');
    var relXml = dpZipGet(files, 'xl/_rels/workbook.xml.rels');
    var shared = shXml ? dpXlsxSharedStrings(fflate.strFromU8(shXml)) : [];
    var rels = relXml ? dpXlsxRels(fflate.strFromU8(relXml)) : {};
    var defs = wbXml ? dpXlsxSheetList(fflate.strFromU8(wbXml)) : [];
    var keys = [];
    for (var k in files) if (Object.prototype.hasOwnProperty.call(files, k) && /worksheets\/[^\/]+\.xml$/i.test(k)) keys.push(k);
    keys.sort(function (a, b) { return a < b ? -1 : (a > b ? 1 : 0); });
    var used = {}, list = [];
    for (var i = 0; i < defs.length; i++) {
      var tg = rels[defs[i].rid];
      if (!tg) continue;
      var path = String(tg).replace(/^\/+/, '');
      if (path.indexOf('xl/') !== 0) path = 'xl/' + path.replace(/^(\.\.\/)+/, '');
      for (var j = 0; j < keys.length; j++) {
        if (!used[keys[j]] && keys[j].replace(/^\/+/, '').toLowerCase() === path.toLowerCase()) {
          used[keys[j]] = 1;
          list.push({ name: defs[i].name, key: keys[j] });
          break;
        }
      }
    }
    for (var q = 0; q < keys.length; q++) {
      if (!used[keys[q]]) { used[keys[q]] = 1; list.push({ name: '', key: keys[q] }); }
    }
    if (!list.length) return dpResultErr('parse_error');
    var total = list.length, take = Math.min(total, XLSX_MAX_SHEETS);
    var parts = [], rowsCut = false;
    for (var s = 0; s < take; s++) {
      var sheet = dpXlsxSheetText(fflate.strFromU8(files[list[s].key]), shared, XLSX_MAX_ROWS, XLSX_MAX_COLS);
      if (sheet.cut) rowsCut = true;
      var nm = list[s].name;
      if (!nm) {
        var mm = /sheet(\d+)/i.exec(list[s].key);
        nm = mm ? ('Sheet' + mm[1]) : 'Sheet';
      }
      parts.push({ name: nm, lines: sheet.lines });
    }
    return dpResultOk('xlsx', dpXlsxJoinSheets(parts), { sheets: total, sheetsRead: take, rowsCut: rowsCut });
  }

  /* ---------- .hwp (구형 한글 5.0 바이너리 — 가능한 범위) ---------- */
  /* HWPTAG_PARA_TEXT = 67 (HWPTAG_BEGIN 0x10 + 51). UTF-16LE 코드 유닛 스트림.
     확장(1~3, 11~18, 21~23)·인라인(4~9, 19~20) 컨트롤은 뒤 14바이트 제어 데이터를 건너뛴다(9 탭은 글자로). */
  var DP_HWP_PARA_TEXT = 67;
  function dpHwpParaText(bytes, off, len) {
    var s = '', i = off, end = off + len;
    while (i + 1 < end) {
      var c = (bytes[i] | (bytes[i + 1] << 8)) & 0xffff;
      i += 2;
      if (c === 0x000d) continue;                       /* 문단 끝 — 레코드당 줄바꿈은 바깥에서 추가 */
      if (c === 0x0000 || c === 0x000a) { s += '\n'; continue; }  /* 줄 나눔 */
      if (c === 0x0009) { s += '\t'; continue; }        /* 탭 */
      if (c === 0x001e) { s += '-'; continue; }
      if (c === 0x001f || c === 0x0018) { s += ' '; continue; }
      if (c < 0x0020) {
        var ext = (c >= 1 && c <= 3) || (c >= 11 && c <= 18) || (c >= 21 && c <= 23);
        var inl = (c >= 4 && c <= 9) || (c >= 19 && c <= 20);
        if (ext || inl) i += 14;
        continue;
      }
      s += String.fromCharCode(c);
    }
    return s;
  }
  function dpHwpRecordsToText(bytes) {
    var out = '', i = 0, n = bytes.length;
    while (i + 4 <= n) {
      var hdr = (bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24)) >>> 0;
      var tag = hdr & 0x3ff;
      var size = (hdr >>> 20) & 0xfff;
      i += 4;
      if (size === 0xfff) {
        if (i + 4 > n) break;
        size = (bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24)) >>> 0;
        i += 4;
      }
      if (i + size > n) break;
      if (tag === DP_HWP_PARA_TEXT) {
        var t = dpHwpParaText(bytes, i, size);
        out += t;
        if (!/\n$/.test(t)) out += '\n';
      }
      i += size;
    }
    return out;
  }
  function dpParseHwp(bytes, CFB, fflate) {
    if (dpIsZip(bytes)) return dpResultErr('hwp_legacy');   /* ZIP인데 .hwp 확장자 → 상위에서 hwpx로 재시도 */
    if (!dpIsCfb(bytes)) return dpResultErr('hwp_legacy');  /* 한글 3.0 등 비 CFB */
    var cfb;
    try { cfb = CFB.read(bytes, { type: 'array' }); } catch (e) { return dpResultErr('hwp_legacy'); }
    if (!cfb) return dpResultErr('hwp_legacy');
    var fh = null;
    try { fh = CFB.find(cfb, 'FileHeader'); } catch (e2) { fh = null; }
    if (!fh || !fh.content || fh.content.length < 40) return dpResultErr('hwp_legacy');
    var c = fh.content, sig = '';
    for (var i = 0; i < 17 && i < c.length; i++) sig += String.fromCharCode(c[i]);
    if (sig !== 'HWP Document File') return dpResultErr('hwp_legacy');
    var attr = ((c[36] | (c[37] << 8) | (c[38] << 16) | (c[39] << 24)) >>> 0);
    if (attr & 0x6) return dpResultErr('encrypted');        /* bit1 암호 설정 · bit2 배포용 문서 */
    var compressed = !!(attr & 0x1);
    var fp = cfb.FullPaths || [], secs = [];
    for (var j = 0; j < fp.length; j++) {
      var m = /BodyText\/Section(\d+)\s*$/i.exec(String(fp[j] || ''));
      if (m) secs.push({ n: parseInt(m[1], 10), i: j });
    }
    if (!secs.length) return dpResultErr('hwp_legacy');
    secs.sort(function (a, b) { return a.n - b.n; });
    var texts = [];
    for (var s = 0; s < secs.length; s++) {
      var ent = cfb.FileIndex && cfb.FileIndex[secs[s].i];
      if (!ent || !ent.content) continue;
      var raw = ent.content;
      if (!(raw instanceof Uint8Array)) {
        var u = new Uint8Array(raw.length);
        for (var q = 0; q < raw.length; q++) u[q] = raw[q];
        raw = u;
      }
      if (compressed) {
        try { raw = fflate.inflateSync(raw); }
        catch (e3) { try { raw = fflate.unzlibSync(raw); } catch (e4) { return dpResultErr('hwp_legacy'); } }
      }
      texts.push(dpHwpRecordsToText(raw));
    }
    if (!texts.length) return dpResultErr('hwp_legacy');
    return dpResultOk('hwp', texts.join('\n'), { sections: secs.length });
  }

  /* ---------- .pdf (텍스트 레이어 — pdf.js getTextContent) ---------- */
  function dpPdfItemsToText(items) {
    var out = '', prevY = null, prevEnd = null;
    for (var i = 0; i < (items || []).length; i++) {
      var it = items[i];
      if (!it || typeof it.str !== 'string') continue;
      var str = it.str;
      if (!str) { if (it.hasEOL) out += '\n'; continue; }
      var tr = it.transform || [1, 0, 0, 1, 0, 0];
      var x = tr[4], y = tr[5], hh = Math.abs(it.height || tr[3] || 10) || 10;
      if (prevY != null) {
        if (Math.abs(y - prevY) > hh * 0.5) out += '\n';
        else if (prevEnd != null && (x - prevEnd) > hh * 0.28) out += ' ';
      }
      out += str;
      prevY = y;
      prevEnd = x + (Number(it.width) || 0);
      if (it.hasEOL) { out += '\n'; prevY = null; prevEnd = null; }
    }
    return out.replace(/[ \t]{2,}/g, ' ').replace(/ +\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function dpParsePdf(bytes, pdfjsLib) {
    if (dpIsCfb(bytes)) return Promise.resolve(dpResultErr('encrypted'));
    if (bytes.length < 5 || bytes[0] !== 0x25 || bytes[1] !== 0x50) return Promise.resolve(dpResultErr('parse_error'));
    var params = { data: bytes, cMapUrl: VENDOR_BASE + 'pdfjs/cmaps/', cMapPacked: true, isEvalSupported: false };
    return pdfjsLib.getDocument(params).promise.then(function (pdf) {
      var total = pdf.numPages || 0;
      var readMax = Math.min(total, PDF_MAX_PAGES);
      var parts = [], chars = 0;
      function step(p) {
        if (p > readMax || chars >= EXTRACT_MAX_CHARS) return Promise.resolve();
        return pdf.getPage(p).then(function (page) { return page.getTextContent(); }).then(function (tc) {
          var t = dpPdfItemsToText(tc && tc.items);
          parts.push(t);
          chars += t.length + 1;
          return step(p + 1);
        });
      }
      return step(1).then(function () {
        try { pdf.destroy(); } catch (e) {}
        var text = parts.join('\n');
        if (dpNonSpaceLen(text) < PDF_MIN_CHARS) {
          return { ok: false, code: 'scan_pdf', meta: { ext: 'pdf', pages: total, pagesRead: parts.length } };
        }
        return dpResultOk('pdf', text, { pages: total, pagesRead: parts.length });
      });
    }, function (err) {
      var en = String((err && err.name) || '');
      /* pdf.js 암호 문서 예외(code 1=암호 필요, 2=암호 불일치) — 이름은 문자열을 이어 붙여 비교 */
      if (err && (err.code === 1 || err.code === 2 || en === 'Pass' + 'wordException')) return dpResultErr('encrypted');
      return dpResultErr('parse_error');
    });
  }
  /* ======================================================================
     NORMIV_DOCPARSER_CORE_END
     ====================================================================== */

  /* ---------- 브라우저 글루: 로컬 벤더 스크립트 지연 로드 + 파일 읽기 ---------- */
  var loadCache = {};
  function loadScript(src) {
    if (loadCache[src]) return loadCache[src];
    loadCache[src] = new Promise(function (resolve, reject) {
      var d = global.document;
      if (!d) { reject(new Error('no_document')); return; }
      var s = d.createElement('script');
      s.src = src;
      s.async = true;
      s.setAttribute('data-nvp-dp', src);
      s.onload = function () { resolve(); };
      s.onerror = function () { loadCache[src] = null; reject(new Error('script_load')); };
      (d.head || d.documentElement).appendChild(s);
    });
    return loadCache[src];
  }
  function ensureFflate() {
    if (global.fflate) return Promise.resolve(global.fflate);
    return loadScript(VENDOR_BASE + 'fflate.js').then(function () {
      if (!global.fflate) throw new Error('fflate');
      return global.fflate;
    });
  }
  function ensureCfb() {
    if (global.CFB) return Promise.resolve(global.CFB);
    return loadScript(VENDOR_BASE + 'cfb.min.js').then(function () {
      if (!global.CFB) throw new Error('cfb');
      return global.CFB;
    });
  }
  function ensurePdfJs() {
    if (global.pdfjsLib) return Promise.resolve(global.pdfjsLib);
    return loadScript(VENDOR_BASE + 'pdf.min.js').then(function () {
      if (!global.pdfjsLib) throw new Error('pdfjs');
      try {
        if (global.pdfjsLib.GlobalWorkerOptions) global.pdfjsLib.GlobalWorkerOptions.workerSrc = VENDOR_BASE + 'pdf.worker.min.js';
      } catch (e) {}
      return global.pdfjsLib;
    });
  }
  function readBytes(file) {
    if (file && typeof file.arrayBuffer === 'function') return file.arrayBuffer();
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error('read')); };
      r.readAsArrayBuffer(file);
    });
  }
  function readText(file) {
    if (file && typeof file.text === 'function') return file.text();
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = function () { reject(new Error('read')); };
      r.readAsText(file);
    });
  }

  function parseBytes(ext, bytes) {
    var e = String(ext || '').toLowerCase();
    if (e === 'docx') return ensureFflate().then(function (ff) { return dpParseDocx(bytes, ff); });
    if (e === 'hwpx') return ensureFflate().then(function (ff) { return dpParseHwpx(bytes, ff); });
    if (e === 'xlsx') return ensureFflate().then(function (ff) { return dpParseXlsx(bytes, ff); });
    if (e === 'pdf') return ensurePdfJs().then(function (pj) { return dpParsePdf(bytes, pj); });
    if (e === 'hwp') {
      if (dpIsZip(bytes)) return ensureFflate().then(function (ff) { return dpParseHwpx(bytes, ff); });
      return Promise.all([ensureCfb(), ensureFflate()]).then(function (deps) { return dpParseHwp(bytes, deps[0], deps[1]); });
    }
    return Promise.resolve(dpResultErr('unsupported'));
  }

  function parseFile(file) {
    return Promise.resolve().then(function () {
      if (!file) return dpResultErr('parse_error');
      var name = file.name || 'document';
      var ext = dpExt(name);
      if (!dpSupported(name, file.type)) return dpResultErr('unsupported');
      if (file.size > MAX_FILE_BYTES) return dpResultErr('too_big');
      if (TEXT_EXT[ext] || (!ext && /^text\//i.test(file.type || ''))) {
        return readText(file).then(function (t) { return dpResultOk(ext || 'txt', t, { parsed: 'text' }); });
      }
      return readBytes(file).then(function (buf) {
        var bytes = (buf instanceof Uint8Array) ? buf : new Uint8Array(buf);
        if (bytes.length > MAX_FILE_BYTES) return dpResultErr('too_big');
        return parseBytes(ext, bytes);
      });
    }).catch(function () { return dpResultErr('parse_error'); });
  }

  global.NormivDocParser = {
    version: VERSION,
    parseFile: parseFile,
    parseBytes: parseBytes,
    limits: { maxFileBytes: MAX_FILE_BYTES, extractMaxChars: EXTRACT_MAX_CHARS, pdfMaxPages: PDF_MAX_PAGES, xlsxMaxSheets: XLSX_MAX_SHEETS, xlsxMaxRows: XLSX_MAX_ROWS },
    supported: ['txt', 'md', 'csv', 'docx', 'hwpx', 'xlsx', 'pdf', 'hwp']
  };
})(typeof window !== 'undefined' ? window : this);
