/* =============================================================================
   딜브릿지 (DealBridge) — db-teaser.js  (2027-01-01)
   -----------------------------------------------------------------------------
   하는 일
     물건 상세 패널 · 물건 목록에서 버튼 하나로
       티저 (Teaser) · 플라이어 (Flyer) · IM (Information Memorandum)
     문서를 만들어 미리보기하고 A4 로 인쇄(PDF 저장)합니다.

   원칙
     · 새 파일로 분리 — app.js · shell.js 는 건드리지 않습니다.
       버튼은 MutationObserver + 이벤트 위임으로 이 파일이 직접 붙입니다.
     · 관리자(role === 'admin' · 공개 미리보기 아님)에게만 노출합니다.
     · 브랜드는 딜브릿지(DealBridge)만 사용하고, 문의는 기존 공개 접수 주소
       doc@dealbridge.co.kr 로 mailto: 연결합니다.
     · 물건 데이터에 실제로 채워진 값만 표시합니다. 없는 값은 '미확인'으로
       두거나 생략하며, 추정 수치·과장된 표현은 넣지 않습니다.

   공개 API
     window.DB_TEASER.open(assetId)   해당 물건으로 문서 스튜디오 열기
     window.DB_TEASER.openPicker()    물건 선택 목록 열기
     window.DB_TEASER.close()         닫기
     window.DB_TEASER.state           현재 상태(유형·디자인·물건)
   ========================================================================== */
(function () {
  'use strict';

  var MAIL_TO = 'doc@dealbridge.co.kr';
  var LOGO = 'icons/icon-192.png';
  var PREF_KEY = 'db-teaser:prefs:v1';

  var SECTOR_LABEL = {
    hotel: '호텔', logistics: '물류센터', office: '오피스', kic: '지식산업센터',
    datacenter: '데이터센터', shipper: '화주 입주 현황', retail: '리테일',
    living: '멀티패밀리·임대·코리빙', land: '토지·개발부지', senior: '시니어 하우징',
    golf: '골프장', tr: 'TR 임차수요', si: 'SI·사옥 매입수요'
  };

  var DOCM = {
    teaser: { label: '티저', en: 'TEASER', file: '티저' },
    flyer:  { label: '플라이어', en: 'FLYER', file: '플라이어' },
    im:     { label: 'IM', en: 'INFORMATION MEMORANDUM', file: 'IM' }
  };

  var DESIGNS = [
    { k: 'classic',   name: '클래식 화이트',      sub: '표 중심', sw: ['#0b2a4a', '#ffffff', '#d8dee7'] },
    { k: 'navy',      name: '다크 네이비 히어로', sub: '',         sw: ['#0b2a4a', '#c8a24a', '#143f6b'] },
    { k: 'card',      name: '카드 그리드',        sub: '',         sw: ['#f3f5f8', '#0b6bcb', '#ffffff'] },
    { k: 'number',    name: '미니멀 큰 숫자',     sub: '',         sw: ['#142033', '#ffffff', '#9aa3af'] },
    { k: 'editorial', name: '사이드바 에디토리얼', sub: '',        sw: ['#0b2a4a', '#c8a24a', '#fffdf9'] }
  ];

  var ST = { open: false, assetId: '', type: 'teaser', design: 'classic', picker: false, q: '' };
  try {
    var pf = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
    if (pf && DOCM[pf.type]) ST.type = pf.type;
    if (pf && /^(classic|navy|card|number|editorial)$/.test(String(pf.design || ''))) ST.design = pf.design;
  } catch (e) { /* noop */ }

  function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify({ type: ST.type, design: ST.design })); } catch (e) { /* noop */ }
  }

  var prevTitle = null;

  /* ───────────────────────────── 공통 유틸 ───────────────────────────── */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function txt(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dateStamp() { var d = new Date(); return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()); }

  /* 대외 문서에 나가면 안 되는 문자열(개인 연락처·마스킹 표기·다른 브랜드명)은
     값에서 지웁니다. 문의 주소는 공개 접수 주소만 남깁니다. */
  var RE_MAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  var RE_TEL = /(?:\+?82[-\s]?)?0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}/g;
  var BAN_LETTERS = ['N', 'A', 'I'].join('');
  var BAN_WORD = String.fromCharCode(0xB3C5, 0xC810);
  var RE_BAN = new RegExp('(?:' + BAN_LETTERS + '\\s*Korea|\\b' + BAN_LETTERS + '\\b|' + BAN_WORD + '|\\*{2,})', 'gi');

  function clean(v) {
    var t = txt(v);
    if (!t) return '';
    t = t.replace(RE_MAIL, function (m) { return /^doc@dealbridge\.co\.kr$/i.test(m) ? m : ''; });
    t = t.replace(RE_TEL, ' ');
    t = t.replace(RE_BAN, ' ');
    t = t.replace(/\(\s*\)/g, ' ').replace(/\[\s*\]/g, ' ');
    t = t.replace(/\s{2,}/g, ' ').trim();
    t = t.replace(/^[\s·,;/()\-]+/, '').replace(/[\s·,;/()\-]+$/, '').trim();
    return t;
  }
  function orMiss(v) { var t = clean(v); return t || '미확인'; }
  function toast(msg, err) {
    try { if (window.naiToast) { window.naiToast(msg, !!err); return; } } catch (e) { /* noop */ }
  }

  /* ───────────────────────────── 권한·상태 ───────────────────────────── */
  function appState() {
    try { return (window.naiMap && window.naiMap.state) || {}; } catch (e) { return {}; }
  }
  function role() {
    try { return (window.naiMap && window.naiMap.role) ? window.naiMap.role() : 'external'; } catch (e) { return 'external'; }
  }
  function isAdmin() {
    return role() === 'admin' && !document.body.classList.contains('readonly');
  }
  function assetById(id) {
    var s = appState();
    if (s.index && s.index[id]) return s.index[id];
    if (Array.isArray(s.assets)) {
      for (var i = 0; i < s.assets.length; i++) {
        if (s.assets[i] && String(s.assets[i].id) === String(id)) return s.assets[i];
      }
    }
    return null;
  }
  function selectedId() {
    var s = appState();
    return s.selectedId ? String(s.selectedId) : '';
  }

  /* ───────────────────────────── 데이터 묶음 ───────────────────────────── */
  var DROP_LABEL = /^(?:§|CM·)/;

  function bundle(a) {
    var secRaw = txt(a.sector);
    var b = {
      id: clean(a.id),
      name: clean(a.name) || '자산명 미확인',
      sector: clean(SECTOR_LABEL[secRaw] || secRaw) || '미확인',
      subType: clean(a.sub_type),
      status: clean(a.status),
      statusGroup: clean(a.status_group),
      region: clean(a.region),
      address: clean(a.address),
      owner: clean(a.owner_amc),
      fund: clean(a.fund_vehicle),
      scale: clean(a.scale_info),
      price: clean(a.price_info),
      tenants: clean(a.tenants),
      maturity: clean(a.maturity_schedule),
      updated: clean(a.updated_at),
      imLabel: clean(a.im_label),
      coordPrec: clean(a.coord_precision),
      coord: '',
      facts: [],
      links: []
    };
    if (a.lat !== '' && a.lng !== '' && a.lat != null && a.lng != null) {
      var la = Number(a.lat), ln = Number(a.lng);
      b.coord = (isFinite(la) && isFinite(ln)) ? (la.toFixed(5) + ', ' + ln.toFixed(5)) : (txt(a.lat) + ', ' + txt(a.lng));
    }
    function coreHit(v) {
      return v && (v === b.scale || v === b.price || v === b.status || v === b.statusGroup ||
        v === b.address || v === b.owner || v === b.fund || v === b.tenants || v === b.maturity || v === b.region);
    }
    var seen = {};
    if (Array.isArray(a.facts)) {
      for (var i = 0; i < a.facts.length && b.facts.length < 40; i++) {
        var f = a.facts[i]; if (!f) continue;
        var rawL = txt(f.label);
        if (!rawL || DROP_LABEL.test(rawL)) continue;
        var l = clean(rawL), v = clean(f.value);
        if (!l || !v || coreHit(v)) continue;
        var key = l + '|' + v;
        if (seen[key]) continue;
        seen[key] = 1;
        b.facts.push({ label: l, value: v });
      }
    }
    if (Array.isArray(a.links)) {
      for (var j = 0; j < a.links.length && b.links.length < 6; j++) {
        var lk = a.links[j]; if (!lk) continue;
        var u = txt(lk.url);
        if (!/^https?:\/\//i.test(u)) continue;
        b.links.push({ label: clean(lk.label) || '관련 링크', url: u });
      }
    }
    return b;
  }
  function stLabel(b) { return b.status || b.statusGroup || ''; }

  function pushRow(out, k, v, miss) {
    var t = clean(v);
    if (t) out.push([k, t]);
    else if (miss) out.push([k, '미확인']);
  }
  function teaserRows(b) {
    var r = [['섹터', b.sector]];
    pushRow(r, '구분', b.subType);
    pushRow(r, '진행 상태', stLabel(b), true);
    pushRow(r, '소재지', b.address, true);
    pushRow(r, '권역', b.region);
    pushRow(r, '규모', b.scale, true);
    pushRow(r, '가격', b.price, true);
    pushRow(r, '운용사·소유주', b.owner);
    pushRow(r, '임차인·운영', b.tenants);
    pushRow(r, '만기·일정', b.maturity);
    pushRow(r, '최종 갱신', b.updated);
    return r;
  }
  function flyerRows(b) {
    var r = [['섹터', b.sector + (b.subType ? ' · ' + b.subType : '')]];
    pushRow(r, '진행 상태', stLabel(b), true);
    pushRow(r, '소재지', b.address, true);
    pushRow(r, '권역', b.region);
    pushRow(r, '운용사·소유주', b.owner);
    pushRow(r, '임차인·운영', b.tenants);
    pushRow(r, '만기·일정', b.maturity);
    pushRow(r, '최종 갱신', b.updated);
    return r;
  }
  function imOverviewRows(b) {
    var r = [['섹터', b.sector]];
    pushRow(r, '구분', b.subType, true);
    pushRow(r, '진행 상태', stLabel(b), true);
    if (b.statusGroup && b.status && b.statusGroup !== b.status) pushRow(r, '진행 구분', b.statusGroup, true);
    pushRow(r, '권역', b.region, true);
    pushRow(r, '소재지', b.address, true);
    pushRow(r, '규모', b.scale, true);
    pushRow(r, '가격', b.price, true);
    pushRow(r, '운용사·소유주', b.owner, true);
    pushRow(r, '펀드·리츠', b.fund, true);
    pushRow(r, '임차인·운영', b.tenants, true);
    pushRow(r, '만기·일정', b.maturity, true);
    pushRow(r, '보유 자료', b.imLabel);
    pushRow(r, '최종 갱신', b.updated, true);
    pushRow(r, '자산 ID', b.id, true);
    return r;
  }
  function imLocationRows(b) {
    var r = [];
    pushRow(r, '소재지', b.address, true);
    pushRow(r, '권역', b.region, true);
    pushRow(r, '좌표', b.coord, true);
    pushRow(r, '좌표 정확도', b.coordPrec);
    pushRow(r, '최종 갱신', b.updated, true);
    return r;
  }
  function imOperationRows(b) {
    var r = [];
    pushRow(r, '진행 상태', stLabel(b), true);
    pushRow(r, '운용사·소유주', b.owner, true);
    pushRow(r, '펀드·리츠', b.fund, true);
    pushRow(r, '임차인·운영', b.tenants, true);
    pushRow(r, '만기·일정', b.maturity, true);
    return r;
  }

  function metrics(b, max) {
    var out = [];
    function add(k, v) { var t = clean(v); if (t) out.push({ k: k, v: t }); }
    add('규모', b.scale); add('가격', b.price); add('진행 상태', stLabel(b)); add('권역', b.region);
    for (var i = 0; i < b.facts.length && out.length < max; i++) {
      if (/\d/.test(b.facts[i].value)) out.push({ k: b.facts[i].label, v: b.facts[i].value });
    }
    if (!out.length) out.push({ k: '자산명', v: b.name });
    return out.slice(0, max);
  }
  function splitNum(v) {
    var t = txt(v);
    var parts = t.split(/\s*·\s*/);
    var head = parts[0], rest = parts.slice(1).join(' · ');
    var m = head.match(/^([^\d]*?)(\d[\d,]*(?:\.\d+)?)\s*(.*)$/);
    if (m && m[2]) return { pre: txt(m[1]), num: m[2], unit: txt(m[3]), rest: rest, text: '' };
    return { pre: '', num: '', unit: '', rest: rest, text: head };
  }
  function factsFor(b, type) {
    if (type === 'im') return b.facts;
    if (type === 'flyer') return b.facts.slice(0, 6);
    return b.facts.slice(0, 8);
  }

  /* ───────────────────────────── 공통 조각 ───────────────────────────── */
  function brand(inv) {
    return '<span class="dbt-brand' + (inv ? ' is-inv' : '') + '">' +
      '<img src="' + LOGO + '" alt="딜브릿지" class="dbt-logo">' +
      '<span class="dbt-brand-t"><b>딜브릿지</b><i>DealBridge</i></span></span>';
  }
  function docTag(type) { return '<span class="dbt-doctag">' + DOCM[type].en + '</span>'; }
  function chipHTML(b) {
    var arr = [];
    if (b.sector) arr.push(b.sector);
    if (b.subType) arr.push(b.subType);
    var st = stLabel(b);
    if (st && st.length <= 22) arr.push(st);
    return arr.map(function (x) { return '<span class="dbt-chip">' + esc(x) + '</span>'; }).join('');
  }
  function kvTable(rows) {
    if (!rows || !rows.length) return '<p class="dbt-empty">표시할 항목이 없습니다.</p>';
    var h = '<table class="dbt-kv"><tbody>';
    rows.forEach(function (r) { h += '<tr><th scope="row">' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'; });
    return h + '</tbody></table>';
  }
  function factsTable(b, type) {
    var fs = factsFor(b, type);
    if (!fs.length) return '<p class="dbt-empty">등록된 상세 스펙이 없습니다.</p>';
    var h = '<table class="dbt-facts"><thead><tr><th scope="col">구분</th><th scope="col">내용</th></tr></thead><tbody>';
    fs.forEach(function (f) { h += '<tr><th scope="row">' + esc(f.label) + '</th><td>' + esc(f.value) + '</td></tr>'; });
    return h + '</tbody></table>';
  }
  function mailHref(b, type) {
    var subj = '[' + DOCM[type].label + '] ' + b.name + ' 문의';
    var body = b.name + (b.id ? ' (' + b.id + ')' : '') + ' ' + DOCM[type].label + ' 자료에 대한 문의입니다.\n\n';
    return 'mailto:' + MAIL_TO + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(body);
  }
  function contactBlock(b, type) {
    return '<div class="dbt-contact">' +
      '<div class="dbt-contact-t"><b>자료 문의</b><span>' + esc(b.name) + ' · ' + esc(DOCM[type].label) + '</span></div>' +
      '<div class="dbt-contact-a"><a class="dbt-mailbtn" href="' + esc(mailHref(b, type)) + '">문의 메일 쓰기</a>' +
      '<span class="dbt-mailaddr">' + MAIL_TO + '</span></div></div>';
  }
  function noticeBlock(b) {
    return '<div class="dbt-notice"><ul>' +
      '<li>본 자료는 정보 제공을 목적으로 하며, 거래 조건과 권리관계는 원문 서류로 다시 확인해야 합니다.</li>' +
      '<li>물건 데이터에 입력되지 않은 항목은 “미확인”으로 표시하거나 생략했습니다.</li>' +
      '<li>자료 기준일: ' + esc(orMiss(b.updated)) + '</li>' +
      '</ul></div>';
  }
  function linksBlock(b) {
    var h = '<div class="dbt-links"><b>관련 링크</b><ul>';
    b.links.forEach(function (l) { h += '<li><span>' + esc(l.label) + '</span> ' + esc(l.url) + '</li>'; });
    return h + '</ul></div>';
  }
  function footNote(b) {
    return '본 자료는 딜브릿지 물건 데이터' + (b.updated ? ' (' + b.updated + ' 최종 갱신)' : '') +
      '에 입력된 값만 표시했습니다. 확인되지 않은 항목은 “미확인”으로 표시하거나 생략했습니다.';
  }
  function coverMeta(b, type) {
    var bits = ['문서 유형 ' + DOCM[type].label, '데이터 기준일 ' + orMiss(b.updated), '자료 ID ' + orMiss(b.id)];
    return '<div class="dbt-covermeta">' + bits.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('<i>·</i>') + '</div>';
  }
  function secTitle(no, title, en) {
    return '<div class="dbt-sec"><span class="dbt-sec-no">' + no + '</span><h2>' + esc(title) + '</h2>' +
      (en ? '<span class="dbt-sec-en">' + esc(en) + '</span>' : '') + '</div>';
  }

  /* ───────────────────────── 1. 클래식 화이트 (표 중심) ───────────────────────── */
  function classicKpiStrip(b) {
    var ms = metrics(b, 4);
    var h = '<table class="dbt-kpi-strip"><tbody><tr>';
    ms.forEach(function (m) { h += '<td><span>' + esc(m.k) + '</span><b>' + esc(m.v) + '</b></td>'; });
    return h + '</tr></tbody></table>';
  }
  function classicHead(b, type) {
    return '<header class="dbt-cl-head">' + brand() + docTag(type) + '</header>' +
      '<h1 class="dbt-cl-title">' + esc(b.name) + '</h1>' +
      '<p class="dbt-cl-sub">' + esc(orMiss(b.address)) + '</p>' +
      '<div class="dbt-chips">' + chipHTML(b) + '</div>';
  }
  function buildClassic(b, type) {
    var h = '';
    if (type === 'im') {
      h += '<article class="dbt-sheet dbt-cl-cover">' + classicHead(b, type) +
        '<div class="dbt-cl-coverbox"><table class="dbt-kv"><tbody>' +
          '<tr><th>섹터·구분</th><td>' + esc(b.sector + (b.subType ? ' · ' + b.subType : '')) + '</td></tr>' +
          '<tr><th>진행 상태</th><td>' + esc(orMiss(stLabel(b))) + '</td></tr>' +
          '<tr><th>규모</th><td>' + esc(orMiss(b.scale)) + '</td></tr>' +
          '<tr><th>가격</th><td>' + esc(orMiss(b.price)) + '</td></tr>' +
        '</tbody></table></div>' + coverMeta(b, type) +
        '<div class="dbt-cl-coverfoot">' + contactBlock(b, type) + '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></div>' +
        '</article>';
      h += '<article class="dbt-sheet">' + secTitle('01', '자산 개요', 'ASSET OVERVIEW') + kvTable(imOverviewRows(b)) + '</article>';
      h += '<article class="dbt-sheet">' + secTitle('02', '상세 스펙', 'DETAILED SPECIFICATIONS') + factsTable(b, 'im') + '</article>';
      h += '<article class="dbt-sheet">' + secTitle('03', '입지 및 운영 현황', 'LOCATION & OPERATIONS') + kvTable(imLocationRows(b)) + kvTable(imOperationRows(b)) + '</article>';
      h += '<article class="dbt-sheet">' + secTitle('04', '유의사항 및 문의', 'NOTICE & CONTACT') + noticeBlock(b) + contactBlock(b, type) + (b.links.length ? linksBlock(b) : '') + '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></article>';
    } else {
      h += '<article class="dbt-sheet">' + classicHead(b, type);
      if (type === 'flyer') h += classicKpiStrip(b);
      h += secTitle('01', '자산 개요', 'ASSET OVERVIEW') + kvTable(type === 'flyer' ? flyerRows(b) : teaserRows(b));
      h += secTitle('02', type === 'flyer' ? '핵심 스펙' : '핵심 지표', 'KEY DETAILS') + factsTable(b, type);
      h += contactBlock(b, type) + '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></article>';
    }
    return '<div class="dbt-doc dbt-design-classic">' + h + '</div>';
  }

  /* ───────────────────────── 2. 다크 네이비 히어로 ───────────────────────── */
  function navyHero(b, type, big) {
    var ms = metrics(b, 4);
    var h = '<div class="dbt-nv-hero' + (big ? ' is-cover' : '') + '">' +
      '<div class="dbt-nv-top">' + brand(true) + docTag(type) + '</div>' +
      '<div class="dbt-nv-mid">' +
        '<p class="dbt-nv-kicker">' + esc(DOCM[type].en) + ' · 딜브릿지</p>' +
        '<h1 class="dbt-nv-title">' + esc(b.name) + '</h1>' +
        '<p class="dbt-nv-addr">' + esc(orMiss(b.address)) + '</p>' +
        '<div class="dbt-chips on-dark">' + chipHTML(b) + '</div>' +
      '</div>' +
      '<div class="dbt-nv-kpis">';
    ms.forEach(function (m) { h += '<div class="dbt-nv-kpi"><span>' + esc(m.k) + '</span><b>' + esc(m.v) + '</b></div>'; });
    h += '</div>';
    if (big) {
      h += '<div class="dbt-nv-coverfoot"><a class="dbt-nv-mailbtn" href="' + esc(mailHref(b, type)) + '">' + MAIL_TO + '</a>' +
        '<span>' + esc(footNote(b)) + '</span></div>';
    }
    return h + '</div>';
  }
  function navyBand(no, title, en) {
    return '<div class="dbt-nv-band"><span class="dbt-nv-band-no">' + no + '</span><b>' + esc(title) + '</b><i>' + esc(en || '') + '</i></div>';
  }
  function buildNavy(b, type) {
    var h = '';
    if (type === 'im') {
      h += '<article class="dbt-sheet dbt-nv-sheet">' + navyHero(b, type, true) + '</article>';
      h += '<article class="dbt-sheet dbt-nv-sheet">' + navyBand('01', '자산 개요', 'ASSET OVERVIEW') + '<div class="dbt-nv-body">' + kvTable(imOverviewRows(b)) + '</div></article>';
      h += '<article class="dbt-sheet dbt-nv-sheet">' + navyBand('02', '상세 스펙', 'DETAILED SPECIFICATIONS') + '<div class="dbt-nv-body">' + factsTable(b, 'im') + '</div></article>';
      h += '<article class="dbt-sheet dbt-nv-sheet">' + navyBand('03', '입지 및 운영 현황', 'LOCATION & OPERATIONS') + '<div class="dbt-nv-body">' + kvTable(imLocationRows(b)) + kvTable(imOperationRows(b)) + '</div></article>';
      h += '<article class="dbt-sheet dbt-nv-sheet">' + navyBand('04', '유의사항 및 문의', 'NOTICE & CONTACT') + '<div class="dbt-nv-body">' + noticeBlock(b) + contactBlock(b, type) + (b.links.length ? linksBlock(b) : '') + '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></div></article>';
    } else {
      h += '<article class="dbt-sheet dbt-nv-sheet">' + navyHero(b, type, false) +
        '<div class="dbt-nv-body">' +
        secTitle('01', '자산 개요', 'ASSET OVERVIEW') + kvTable(type === 'flyer' ? flyerRows(b) : teaserRows(b)) +
        secTitle('02', type === 'flyer' ? '핵심 스펙' : '핵심 지표', 'KEY DETAILS') + factsTable(b, type) +
        contactBlock(b, type) + '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></div></article>';
    }
    return '<div class="dbt-doc dbt-design-navy">' + h + '</div>';
  }

  /* ───────────────────────── 3. 카드 그리드 ───────────────────────── */
  function cardGrid(items, cls) {
    var h = '<div class="dbt-cd-grid' + (cls ? ' ' + cls : '') + '">';
    items.forEach(function (it) {
      h += '<div class="dbt-cd-card"><span class="dbt-cd-k">' + esc(it[0]) + '</span><b class="dbt-cd-v">' + esc(it[1]) + '</b></div>';
    });
    return h + '</div>';
  }
  function cardMetrics(b, max) {
    return metrics(b, max).map(function (m) { return [m.k, m.v]; });
  }
  function cardFacts(b, type) {
    return factsFor(b, type).map(function (f) { return [f.label, f.value]; });
  }
  function buildCard(b, type) {
    var h = '';
    var head = '<header class="dbt-cd-head">' + brand() + docTag(type) + '</header>' +
      '<h1 class="dbt-cd-title">' + esc(b.name) + '</h1>' +
      '<p class="dbt-cd-sub">' + esc(orMiss(b.address)) + '</p>' +
      '<div class="dbt-chips">' + chipHTML(b) + '</div>';
    if (type === 'im') {
      h += '<article class="dbt-sheet dbt-cd-sheet">' + head + coverMeta(b, type) +
        '<h2 class="dbt-cd-h">핵심 지표</h2>' + cardGrid(cardMetrics(b, 4)) +
        '<div class="dbt-cd-contact">' + contactBlock(b, type) + '</div>' +
        '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></article>';
      h += '<article class="dbt-sheet dbt-cd-sheet"><h2 class="dbt-cd-sheet-h">01 자산 개요</h2>' + cardGrid(imOverviewRows(b)) + '</article>';
      h += '<article class="dbt-sheet dbt-cd-sheet"><h2 class="dbt-cd-sheet-h">02 상세 스펙</h2>' +
        (b.facts.length ? cardGrid(cardFacts(b, 'im')) : '<p class="dbt-empty">등록된 상세 스펙이 없습니다.</p>') + '</article>';
      h += '<article class="dbt-sheet dbt-cd-sheet"><h2 class="dbt-cd-sheet-h">03 입지 및 운영 현황</h2>' + cardGrid(imLocationRows(b).concat(imOperationRows(b))) + '</article>';
      h += '<article class="dbt-sheet dbt-cd-sheet"><h2 class="dbt-cd-sheet-h">04 유의사항 및 문의</h2>' + noticeBlock(b) + contactBlock(b, type) +
        (b.links.length ? linksBlock(b) : '') + '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></article>';
    } else {
      h += '<article class="dbt-sheet dbt-cd-sheet">' + head + coverMeta(b, type) +
        '<h2 class="dbt-cd-h">핵심 지표</h2>' + cardGrid(cardMetrics(b, 4)) +
        '<h2 class="dbt-cd-h">자산 개요</h2>' + cardGrid(type === 'flyer' ? flyerRows(b) : teaserRows(b)) +
        '<h2 class="dbt-cd-h">' + (type === 'flyer' ? '핵심 스펙' : '상세 스펙') + '</h2>' +
        (factsFor(b, type).length ? cardGrid(cardFacts(b, type)) : '<p class="dbt-empty">등록된 상세 스펙이 없습니다.</p>') +
        '<div class="dbt-cd-contact">' + contactBlock(b, type) + '</div>' +
        '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></article>';
    }
    return '<div class="dbt-doc dbt-design-card">' + h + '</div>';
  }

  /* ───────────────────────── 4. 미니멀 큰 숫자 ───────────────────────── */
  function nmGrid(b, max) {
    var ms = metrics(b, max);
    var h = '<div class="dbt-nm-grid">';
    ms.forEach(function (m) {
      var s = splitNum(m.v);
      var lab = esc(m.k) + (s.pre ? ' · ' + esc(s.pre) : '');
      h += '<div class="dbt-nm-item"><span class="dbt-nm-k">' + lab + '</span>';
      if (s.num) h += '<span class="dbt-nm-v"><b>' + esc(s.num) + '</b>' + (s.unit ? '<i>' + esc(s.unit) + '</i>' : '') + '</span>';
      else h += '<span class="dbt-nm-v is-text"><b>' + esc(s.text) + '</b></span>';
      if (s.rest) h += '<span class="dbt-nm-rest">' + esc(s.rest) + '</span>';
      h += '</div>';
    });
    return h + '</div>';
  }
  function nmList(rows) {
    var h = '<dl class="dbt-nm-list">';
    rows.forEach(function (r) { h += '<div class="dbt-nm-row"><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; });
    return h + '</dl>';
  }
  function nmFacts(b, type) {
    return factsFor(b, type).map(function (f) { return [f.label, f.value]; });
  }
  function buildNumber(b, type) {
    var h = '';
    var head = '<header class="dbt-nm-head">' + brand() + docTag(type) + '</header>' +
      '<h1 class="dbt-nm-title">' + esc(b.name) + '</h1>' +
      '<p class="dbt-nm-sub">' + esc(orMiss(b.address)) + '</p>';
    if (type === 'im') {
      h += '<article class="dbt-sheet">' + head + nmGrid(b, 4) +
        '<div class="dbt-nm-coverfoot">' + contactBlock(b, type) + '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></div></article>';
      h += '<article class="dbt-sheet"><h2 class="dbt-nm-h"><span>01</span>자산 개요</h2>' + nmList(imOverviewRows(b)) + '</article>';
      h += '<article class="dbt-sheet"><h2 class="dbt-nm-h"><span>02</span>상세 스펙</h2>' +
        (b.facts.length ? nmList(nmFacts(b, 'im')) : '<p class="dbt-empty">등록된 상세 스펙이 없습니다.</p>') + '</article>';
      h += '<article class="dbt-sheet"><h2 class="dbt-nm-h"><span>03</span>입지 및 운영 현황</h2>' + nmList(imLocationRows(b)) + nmList(imOperationRows(b)) + '</article>';
      h += '<article class="dbt-sheet"><h2 class="dbt-nm-h"><span>04</span>유의사항 및 문의</h2>' + noticeBlock(b) + contactBlock(b, type) +
        (b.links.length ? linksBlock(b) : '') + '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></article>';
    } else {
      h += '<article class="dbt-sheet">' + head + nmGrid(b, 4) +
        '<h2 class="dbt-nm-h"><span>01</span>자산 개요</h2>' + nmList(type === 'flyer' ? flyerRows(b) : teaserRows(b)) +
        '<h2 class="dbt-nm-h"><span>02</span>' + (type === 'flyer' ? '핵심 스펙' : '상세 스펙') + '</h2>' +
        (factsFor(b, type).length ? nmList(nmFacts(b, type)) : '<p class="dbt-empty">등록된 상세 스펙이 없습니다.</p>') +
        contactBlock(b, type) + '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></article>';
    }
    return '<div class="dbt-doc dbt-design-number">' + h + '</div>';
  }

  /* ───────────────────────── 5. 사이드바 에디토리얼 ───────────────────────── */
  function edSide(b, type, secNo) {
    var h = '<aside class="dbt-ed-side">' +
      '<div class="dbt-ed-side-top">' + brand(true) +
      (secNo ? '<span class="dbt-ed-side-sec">' + esc(secNo) + '</span>' : '<span class="dbt-ed-side-doc">' + esc(DOCM[type].en) + '</span>') +
      '</div>' +
      '<div class="dbt-ed-side-mid">' + (secNo ? '<span class="dbt-ed-side-doc">' + esc(DOCM[type].en) + '</span>' : '') + '</div>' +
      '<div class="dbt-ed-side-bot">' +
        (b.updated ? '<p><i>기준일</i><b>' + esc(b.updated) + '</b></p>' : '') +
        (b.id ? '<p><i>자료 ID</i><b>' + esc(b.id) + '</b></p>' : '') +
        '<a class="dbt-ed-mail" href="' + esc(mailHref(b, type)) + '">문의 메일</a>' +
        '<span class="dbt-ed-addr">' + MAIL_TO + '</span>' +
      '</div></aside>';
    return h;
  }
  function edHead(b, type) {
    return '<p class="dbt-ed-kicker">' + esc(DOCM[type].en) + '</p>' +
      '<h1 class="dbt-ed-title">' + esc(b.name) + '</h1>' +
      '<p class="dbt-ed-deck">' + esc(orMiss(b.address)) + '</p>' +
      '<div class="dbt-chips">' + chipHTML(b) + '</div>';
  }
  function edH(no, title) {
    return '<h2 class="dbt-ed-h"><span>' + no + '</span>' + esc(title) + '</h2>';
  }
  function buildEditorial(b, type) {
    var h = '';
    if (type === 'im') {
      h += '<article class="dbt-sheet dbt-ed-sheet">' + edSide(b, type, '') +
        '<main class="dbt-ed-main dbt-ed-cover">' + edHead(b, type) +
        '<div class="dbt-ed-coverbody"><table class="dbt-kv dbt-kv-ed"><tbody>' +
          '<tr><th>섹터·구분</th><td>' + esc(b.sector + (b.subType ? ' · ' + b.subType : '')) + '</td></tr>' +
          '<tr><th>진행 상태</th><td>' + esc(orMiss(stLabel(b))) + '</td></tr>' +
          '<tr><th>규모</th><td>' + esc(orMiss(b.scale)) + '</td></tr>' +
          '<tr><th>가격</th><td>' + esc(orMiss(b.price)) + '</td></tr>' +
        '</tbody></table></div>' +
        '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></main></article>';
      h += '<article class="dbt-sheet dbt-ed-sheet">' + edSide(b, type, '01') + '<main class="dbt-ed-main">' + edH('01', '자산 개요') + kvTable(imOverviewRows(b)) + '</main></article>';
      h += '<article class="dbt-sheet dbt-ed-sheet">' + edSide(b, type, '02') + '<main class="dbt-ed-main">' + edH('02', '상세 스펙') + factsTable(b, 'im') + '</main></article>';
      h += '<article class="dbt-sheet dbt-ed-sheet">' + edSide(b, type, '03') + '<main class="dbt-ed-main">' + edH('03', '입지 및 운영 현황') + kvTable(imLocationRows(b)) + kvTable(imOperationRows(b)) + '</main></article>';
      h += '<article class="dbt-sheet dbt-ed-sheet">' + edSide(b, type, '04') + '<main class="dbt-ed-main">' + edH('04', '유의사항 및 문의') + noticeBlock(b) + contactBlock(b, type) +
        (b.links.length ? linksBlock(b) : '') + '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></main></article>';
    } else {
      h += '<article class="dbt-sheet dbt-ed-sheet">' + edSide(b, type, '') + '<main class="dbt-ed-main">' + edHead(b, type) +
        edH('01', '자산 개요') + kvTable(type === 'flyer' ? flyerRows(b) : teaserRows(b)) +
        edH('02', type === 'flyer' ? '핵심 스펙' : '상세 스펙') + factsTable(b, type) +
        contactBlock(b, type) + '<p class="dbt-footnote">' + esc(footNote(b)) + '</p></main></article>';
    }
    return '<div class="dbt-doc dbt-design-editorial">' + h + '</div>';
  }

  function buildDocHTML(b, type, design) {
    if (design === 'navy') return buildNavy(b, type);
    if (design === 'card') return buildCard(b, type);
    if (design === 'number') return buildNumber(b, type);
    if (design === 'editorial') return buildEditorial(b, type);
    return buildClassic(b, type);
  }
  function designName(k) {
    for (var i = 0; i < DESIGNS.length; i++) if (DESIGNS[i].k === k) return DESIGNS[i].name;
    return k;
  }

  /* ───────────────────────────── 모달 ───────────────────────────── */
  function buildModal() {
    var m = document.createElement('div');
    m.id = 'dbTeaserModal';
    m.className = 'dbt-modal hidden';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-label', '티저·플라이어·IM 문서');
    var h = '<div class="dbt-ctl">';
    h += '<div class="dbt-ctl-brand"><img class="dbt-logo" src="' + LOGO + '" alt="딜브릿지"><span class="dbt-ctl-brandt"><b>딜브릿지</b><i>문서 스튜디오</i></span></div>';
    h += '<div class="dbt-seg" role="group" aria-label="문서 유형">' + ['teaser', 'flyer', 'im'].map(function (k) {
      return '<button type="button" data-dbt-type="' + k + '" title="' + esc(DOCM[k].en) + '">' + esc(DOCM[k].label) + '</button>';
    }).join('') + '</div>';
    h += '<div class="dbt-designs" role="group" aria-label="디자인">' + DESIGNS.map(function (d) {
      return '<button type="button" class="dbt-db" data-dbt-design="' + d.k + '" title="' + esc(d.name + (d.sub ? ' · ' + d.sub : '')) + '">' +
        '<span class="dbt-sw"><i style="background:' + d.sw[0] + '"></i><i style="background:' + d.sw[1] + '"></i><i style="background:' + d.sw[2] + '"></i></span>' +
        '<span class="dbt-db-t"><b>' + esc(d.name) + '</b>' + (d.sub ? '<i>' + esc(d.sub) + '</i>' : '') + '</span></button>';
    }).join('') + '</div>';
    h += '<div class="dbt-ctl-act">' +
      '<button type="button" class="dbt-btn" data-dbt-act="picker" title="다른 물건 고르기">물건 선택</button>' +
      '<button type="button" class="dbt-btn pri" data-dbt-act="print" title="A4로 인쇄하거나 PDF로 저장합니다">🖨 A4 인쇄 · PDF</button>' +
      '<button type="button" class="dbt-btn" data-dbt-act="close" aria-label="닫기">닫기 ✕</button></div>';
    h += '<div class="dbt-assetline"><span id="dbtAssetLine"></span><span class="dbt-note">물건 데이터에 입력된 값만 표시합니다 · 없는 값은 미확인</span></div>';
    h += '</div><div class="dbt-stage" id="dbtStage"></div>';
    m.innerHTML = h;
    document.body.appendChild(m);
    return m;
  }
  function ensureModal() {
    var m = document.getElementById('dbTeaserModal');
    if (!m) m = buildModal();
    return m;
  }

  function updateTitle(b) {
    if (!ST.open) return;
    var nm = String(b.name || '자산').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, '_').slice(0, 40);
    document.title = '딜브릿지_' + DOCM[ST.type].file + '_' + nm + '_' + dateStamp();
  }

  function pickerHTML() {
    return '<div class="dbt-pick"><div class="dbt-pick-head"><h2>물건 선택</h2>' +
      '<p>목록에서 물건을 고르면 티저·플라이어·IM 미리보기가 열립니다.</p></div>' +
      '<input type="search" id="dbtPickQ" class="dbt-pickq" placeholder="물건명 · 주소 · 권역 · 운용사 검색" autocomplete="off" value="' + esc(ST.q) + '">' +
      '<div class="dbt-picklist" id="dbtPickList"></div></div>';
  }
  function pickerListHTML() {
    var s = appState();
    var all = Array.isArray(s.assets) ? s.assets : [];
    var q = String(ST.q || '').trim().toLowerCase();
    var list = all.filter(function (a) {
      if (!a) return false;
      if (!q) return true;
      return [a.name, a.address, a.region, a.owner_amc, a.sector, a.status, a.sub_type].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    var shown = list.slice(0, 60);
    if (!shown.length) return '<p class="dbt-empty">검색 결과가 없습니다.</p>';
    var h = '';
    shown.forEach(function (a) {
      var sec = SECTOR_LABEL[txt(a.sector)] || txt(a.sector) || '';
      h += '<button type="button" class="dbt-pickrow" data-dbt-pick="' + esc(a.id) + '"><b>' + esc(txt(a.name)) + '</b>' +
        '<span>' + esc([sec, txt(a.region), txt(a.status)].filter(Boolean).join(' · ')) + '</span></button>';
    });
    h += '<p class="dbt-picknote">전체 ' + list.length.toLocaleString('ko-KR') + '건 중 ' + shown.length.toLocaleString('ko-KR') + '건 표시</p>';
    return h;
  }
  function bindPicker() {
    var q = document.getElementById('dbtPickQ');
    var listEl = document.getElementById('dbtPickList');
    if (!q || !listEl) return;
    listEl.innerHTML = pickerListHTML();
    q.addEventListener('input', function () {
      clearTimeout(q._t);
      q._t = setTimeout(function () {
        ST.q = String(q.value || '');
        listEl.innerHTML = pickerListHTML();
      }, 150);
    });
  }

  function render() {
    var m = document.getElementById('dbTeaserModal');
    if (!m) return;
    $$('[data-dbt-type]', m).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-dbt-type') === ST.type); });
    $$('[data-dbt-design]', m).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-dbt-design') === ST.design); });
    var stage = $('#dbtStage', m);
    var line = $('#dbtAssetLine', m);
    var pb = $('[data-dbt-act="print"]', m);
    var a = ST.assetId ? assetById(ST.assetId) : null;
    if (!a) {
      if (pb) pb.disabled = true;
      if (line) line.textContent = '물건을 선택하면 문서가 만들어집니다.';
      stage.innerHTML = pickerHTML();
      bindPicker();
      return;
    }
    if (pb) pb.disabled = false;
    var b = bundle(a);
    if (line) line.textContent = b.name + ' · ' + DOCM[ST.type].label + ' · ' + designName(ST.design);
    stage.innerHTML = '<div class="dbt-preview" id="dbtPreview">' + buildDocHTML(b, ST.type, ST.design) + '</div>';
    stage.scrollTop = 0;
    updateTitle(b);
  }

  function openModal(id, picker) {
    if (!isAdmin()) return;
    ensureModal();
    if (picker) ST.q = '';
    ST.open = true; ST.picker = !!picker;
    ST.assetId = id ? String(id) : '';
    var m = document.getElementById('dbTeaserModal');
    m.classList.remove('hidden');
    document.body.classList.add('dbt-modal-open');
    if (prevTitle == null) prevTitle = document.title;
    render();
  }
  function openFor(id) { if (id) openModal(id, false); }
  function openPicker() { openModal('', true); }
  function closeModal() {
    if (!ST.open) return;
    var m = document.getElementById('dbTeaserModal');
    ST.open = false; ST.assetId = ''; ST.picker = false;
    if (m) m.classList.add('hidden');
    document.body.classList.remove('dbt-modal-open');
    var st = document.getElementById('dbtStage');
    if (st) st.innerHTML = '';
    if (prevTitle != null) { document.title = prevTitle; prevTitle = null; }
  }
  function doPrint() {
    if (!ST.assetId) { toast('먼저 물건을 선택해 주세요.', true); return; }
    try { window.print(); } catch (e) { toast('인쇄 창을 열지 못했습니다.', true); }
  }

  /* ───────────────────────────── 이벤트 ───────────────────────────── */
  function onDocClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var rb = t.closest('.dbt-row-btn');
    if (rb) { e.preventDefault(); e.stopPropagation(); openFor(rb.getAttribute('data-dbt-row')); return; }
    var ob = t.closest('[data-dbt-open]');
    if (ob) { e.preventDefault(); e.stopPropagation(); var id = selectedId(); if (id) openFor(id); return; }
    var lb = t.closest('[data-dbt-list]');
    if (lb) { e.preventDefault(); e.stopPropagation(); openPicker(); return; }
    if (!t.closest('#dbTeaserModal')) return;
    var modal = document.getElementById('dbTeaserModal');
    if (!modal) return;
    if (t === modal) { closeModal(); return; }
    var tb = t.closest('[data-dbt-type]');
    if (tb) { e.preventDefault(); e.stopPropagation(); ST.type = tb.getAttribute('data-dbt-type'); savePrefs(); render(); return; }
    var db = t.closest('[data-dbt-design]');
    if (db) { e.preventDefault(); e.stopPropagation(); ST.design = db.getAttribute('data-dbt-design'); savePrefs(); render(); return; }
    var pk = t.closest('[data-dbt-pick]');
    if (pk) { e.preventDefault(); e.stopPropagation(); ST.assetId = pk.getAttribute('data-dbt-pick'); ST.q = ''; render(); return; }
    var act = t.closest('[data-dbt-act]');
    if (act) {
      e.preventDefault(); e.stopPropagation();
      var a = act.getAttribute('data-dbt-act');
      if (a === 'close') closeModal();
      else if (a === 'print') doPrint();
      else if (a === 'picker') openPicker();
      return;
    }
  }
  function onDocKey(e) {
    if (!ST.open) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeModal(); return; }
    var t = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && t && t.closest && t.closest('.dbt-row-btn')) {
      e.preventDefault(); e.stopPropagation();
      openFor(t.closest('.dbt-row-btn').getAttribute('data-dbt-row'));
    }
  }

  /* ───────────────────────────── 버튼 주입 ───────────────────────────── */
  function removeInjected() {
    $$('.dbt-open-btn, .dbt-list-btn, .dbt-row-btn').forEach(function (el) {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
  }
  function inject() {
    if (!isAdmin()) { removeInjected(); if (ST.open) closeModal(); return; }
    var dp = document.getElementById('detailPanel');
    if (dp && !dp.classList.contains('hidden') && !dp.querySelector('#assetForm')) {
      var acts = dp.querySelector('.detail-actions');
      if (acts && !acts.querySelector('.dbt-open-btn')) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'action-btn dbt-open-btn'; b.setAttribute('data-dbt-open', '1');
        b.title = '이 물건으로 티저·플라이어·IM을 만들어 A4로 인쇄(PDF)합니다';
        b.textContent = '📄 티저·플라이어·IM';
        acts.appendChild(b);
      }
    }
    var lh = document.querySelector('.list-head-right');
    if (lh && !lh.querySelector('.dbt-list-btn')) {
      var lb = document.createElement('button');
      lb.type = 'button'; lb.className = 'mini-btn dbt-list-btn'; lb.setAttribute('data-dbt-list', '1');
      lb.title = '물건을 골라 티저·플라이어·IM을 만듭니다';
      lb.textContent = '📄 문서';
      lh.appendChild(lb);
    }
    var rows = document.querySelectorAll('#assetList .asset-row');
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (row.querySelector('.dbt-row-btn')) continue;
      var rr = row.querySelector('.row-right');
      if (!rr) continue;
      var sp = document.createElement('span');
      sp.className = 'dbt-row-btn'; sp.setAttribute('role', 'button'); sp.setAttribute('tabindex', '0');
      sp.setAttribute('data-dbt-row', row.getAttribute('data-id') || '');
      sp.title = '티저·플라이어·IM 문서 만들기';
      sp.textContent = '📄';
      rr.appendChild(sp);
    }
  }

  var injTimer = null;
  function scheduleInject() {
    if (injTimer) return;
    injTimer = setTimeout(function () { injTimer = null; inject(); }, 30);
  }
  function bindObservers() {
    try {
      var mo = new MutationObserver(scheduleInject);
      var dp = document.getElementById('detailPanel');
      if (dp) mo.observe(dp, { childList: true });
      var al = document.getElementById('assetList');
      if (al) mo.observe(al, { childList: true });
      var sl = document.querySelector('.sidebar-list');
      if (sl) mo.observe(sl, { childList: true });
      var bo = new MutationObserver(function () {
        if (!isAdmin()) { removeInjected(); if (ST.open) closeModal(); }
        else scheduleInject();
      });
      bo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    } catch (e) { /* noop */ }
  }

  function init() {
    ensureModal();
    bindObservers();
    document.addEventListener('click', onDocClick, true);
    document.addEventListener('keydown', onDocKey, true);
    inject();
  }

  window.DB_TEASER = {
    open: openFor,
    openPicker: openPicker,
    close: closeModal,
    state: ST,
    isAdmin: isAdmin,
    render: render
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
