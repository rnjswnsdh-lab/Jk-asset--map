/* =========================================================================
   딜브릿지 — 🏭 산단 입주기업 · SI 매수자 연동 (2026-12-19)
   -------------------------------------------------------------------------
   · 데이터
     - dc_power_data.js (window.NAI_DC_POWER.complexes[].tenants_summary) — 산단별 입주업체 수·잉여 추정 합·상장/대기업 수·대표 후보
     - dc_tenants/spXX.js (window.NAI_DC_TENANTS[단지ID]) — 클릭 시 지연 로드하는 입주기업 목록
     - dc_tenants/index.js (window.NAI_DC_TENANT_INDEX) — 투자자 Pool 상호 ↔ 입주기업 대조용 색인(지연 로드)
   · 연동
     ① dc.js ⚡ 산단·공장 여유전력 탭 — 산단 상세의 입주기업 목록(검색·정렬·필터)과
        여유전력 회수 후보 / SI 매수 후보 / 기존 등록 SI 배지, 같은 산단·인근 물건(assets) 목록
     ② app.js 물건 상세 — 공장·물류·산단 부지 물건의 인근 산단 입주기업(SI 매수·여유전력 협업 후보) 섹션
     ③ match.js AI 매매 매칭 — 매칭 결과 반경 내 산단 입주기업 SI 후보 블록
     ④ investors.js 투자자 Pool 상세 — 같은 상호가 입주한 산단 입주기업 표시
   · 원칙: 개별 계약전력은 공개자료상 확인 불가(전 행 미확인), 잉여는 면적×업종 원단위 추정,
           후보 분류는 공개자료 기준이며 확정이 아닙니다. 공개 저장소 — 연락처·개인정보 없음.
   ========================================================================= */
(function () {
  'use strict';

  var VER = '20261219a';
  /* dc_tenants/spXX.js rows 배열 인덱스 (dc_power_data.js 의 tenants_summary 와 동일 스키마) */
  var C = {
    rank: 0, group: 1, name: 2, addr: 3, jibun: 4, ind: 5, code: 6, corp: 7, aff: 8,
    emp: 9, area: 10, mfg: 11, bld: 12, unit: 13, mwh: 14, spare: 15, grade: 16, contract: 17, note: 18
  };
  var HARVEST_TOP = 50;    /* 여유전력 회수 후보 — 추정 잉여 상위 50곳(>0) */
  var SI_AREA_TOP = 30;    /* SI 매수 후보 — 용지면적 상위 30곳 */
  var SI_EMP_MIN = 100;    /* SI 매수 후보 — 종업원 100명 이상 */
  var PAGE = 30, PAGE_MORE = 100;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function fmt(v, d) {
    if (v == null || v === '' || !isFinite(v)) return '';
    return Number(v).toLocaleString('ko-KR', { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: 0 });
  }
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v == null ? '' : v).replace(/,/g, '').trim();
    if (!s || /미확인|미공시/.test(s)) return null;
    var n = Number(s);
    return isFinite(n) ? n : null;
  }

  /* 🔒 산단 입주기업 데이터는 DC 스크리닝(내부 전용)과 같은 사용 제한 범위입니다 */
  function canSee() {
    try { return !!(window.naiMap && window.naiMap.canSeeInternalOps && window.naiMap.canSeeInternalOps()); }
    catch (e) { return false; }
  }

  function power() {
    var P = window.NAI_DC_POWER || {};
    return Array.isArray(P.complexes) ? P.complexes : [];
  }
  function cById(id) {
    var list = power();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function sum(c) { return (c && c.tenants_summary) || { n: 0 }; }
  function shortName(c) {
    if (!c) return '';
    var s = String(c.name || '').replace(/\s*\(.*$/, '').trim();
    s = s.replace(/\s*국가산업단지.*$/, '').replace(/\s*일반산업단지.*$/, '').trim();
    return s || String(c.name || '');
  }
  function sectorLabel(k) {
    var SECT = (window.NAI_MAP_CONFIG && window.NAI_MAP_CONFIG.SECTORS) || {};
    return (SECT[k] && SECT[k].label) || k || '';
  }

  /* ─────────────── 지연 로드 ─────────────── */
  var loading = {};
  function ensure(id) {
    var store = window.NAI_DC_TENANTS = window.NAI_DC_TENANTS || {};
    if (store[id]) return Promise.resolve(store[id]);
    var c = cById(id), s = sum(c);
    if (!c || !s.file) return Promise.resolve(null);
    if (loading[id]) return loading[id];
    loading[id] = new Promise(function (resolve) {
      var sc = document.createElement('script');
      sc.src = s.file + '?v=' + VER;
      sc.async = true;
      sc.onload = function () { resolve((window.NAI_DC_TENANTS || {})[id] || null); };
      sc.onerror = function () { loading[id] = null; resolve(null); };
      document.head.appendChild(sc);
    });
    return loading[id];
  }
  var idxPromise = null;
  function ensureIndex() {
    if (window.NAI_DC_TENANT_INDEX) return Promise.resolve(window.NAI_DC_TENANT_INDEX);
    if (idxPromise) return idxPromise;
    idxPromise = new Promise(function (resolve) {
      var sc = document.createElement('script');
      sc.src = 'dc_tenants/index.js?v=' + VER;
      sc.async = true;
      sc.onload = function () { resolve(window.NAI_DC_TENANT_INDEX || null); };
      sc.onerror = function () { idxPromise = null; resolve(null); };
      document.head.appendChild(sc);
    });
    return idxPromise;
  }

  /* ─────────────── 기존 등록 SI (투자자 Pool) 상호 대조 ───────────────
     투자자 Pool(investors 시트)은 비공개 시트라 저장소에 이름을 넣지 않습니다.
     이 브라우저에 이미 로드·캐시된 Pool 행(window.NAI_POOL_ROWS 또는 localStorage 캐시)과
     상호가 일치하는 입주기업에만 '기존 등록 SI' 배지를 붙입니다. */
  function poolRows() {
    if (window.NAI_POOL_ROWS && window.NAI_POOL_ROWS.length) return window.NAI_POOL_ROWS;
    try {
      var pre = (window.NAI_MAP_CONFIG && window.NAI_MAP_CONFIG.STORAGE_PREFIX) || 'nai-map';
      var raw = localStorage.getItem(pre + ':pool:cache:v4');
      if (raw) { var o = JSON.parse(raw); if (o && Array.isArray(o.rows)) return o.rows; }
    } catch (e) { /* noop */ }
    return [];
  }
  var MARK_RE = /\(주\)|\(유\)|\(사\)|㈜|주식회사|유한회사|유한책임회사|합자회사|합명회사/g;
  var ALIASES = [['에이치디', 'hd'], ['에스케이', 'sk'], ['엘지', 'lg'], ['지에스', 'gs'], ['씨제이', 'cj'], ['에이치에스', 'hs'], ['엘에스', 'ls'], ['에쓰오일', 'soil'], ['무림피앤피', '무림pp']];
  function baseKey(s) {
    return String(s || '').replace(MARK_RE, '').replace(/[\s.,·&\/()\[\]\-'"~]/g, '').toLowerCase();
  }
  function keysOf(s) {
    var b = baseKey(s);
    var nb = b.replace(/(제?\d+공장|기존공장|공장|본점|지점|지사)$/, '');
    var out = {};
    [b, nb].forEach(function (x) {
      if (!x) return;
      out[x] = 1;
      ALIASES.forEach(function (p) {
        if (x.indexOf(p[0]) === 0) out[p[1] + x.slice(p[0].length)] = 1;
      });
    });
    return Object.keys(out);
  }
  var _pm = null, _pmStamp = '';
  function poolStamp() {
    var rows = poolRows();
    return rows.length + '|' + ((window.NAI_POOL_ROWS && window.NAI_POOL_ROWS.length) || 0);
  }
  function poolMap() {
    var rows = poolRows();
    var stamp = poolStamp();
    if (_pm && _pmStamp === stamp) return _pm;
    var m = {};
    rows.forEach(function (r) {
      if (!r || !r.company) return;
      keysOf(r.company).forEach(function (k) { if (k && !m[k]) m[k] = r; });
    });
    _pm = m; _pmStamp = stamp; return m;
  }
  function poolHit(name) {
    var m = poolMap();
    var ks = keysOf(name);
    for (var i = 0; i < ks.length; i++) if (m[ks[i]]) return m[ks[i]];
    return null;
  }

  /* ─────────────── 거리·반경 ─────────────── */
  function distKm(la1, lo1, la2, lo2) {
    var R = 6371, toR = Math.PI / 180;
    var dLa = (la2 - la1) * toR, dLo = (lo2 - lo1) * toR;
    var a = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(la1 * toR) * Math.cos(la2 * toR) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  /* 산단 반경 = 지정면적 원등가 반지름 + 1.5km 완충 (대표점 기준 근사) */
  function radiusKm(c) {
    var a = num(c && c.total_area) || 0;   /* 천㎡ */
    return Math.sqrt((a / 1000) / Math.PI) + 1.5;
  }
  function nearComplexes(lat, lng, mult) {
    var out = [];
    power().forEach(function (c) {
      var la = num(c.lat), lo = num(c.lng);
      if (la == null || lo == null) return;
      var d = distKm(lat, lng, la, lo), r = radiusKm(c) * (mult || 1);
      if (d <= r) out.push({ c: c, km: d, r: r });
    });
    out.sort(function (a, b) { return a.km - b.km; });
    return out;
  }
  function assetNearComplexes(a) {
    var la = num(a && a.lat), lo = num(a && a.lng);
    if (la == null || lo == null || !la || !lo) return [];
    return nearComplexes(la, lo);
  }
  function isIndustrialAsset(a) {
    var sec = String((a && a.sector) || '');
    if (sec === 'land' || sec === 'logistics' || sec === 'datacenter') return true;
    return /산단|산업단지|공단|공장|지식산업|물류/.test(String((a && a.name) || '') + ' ' + String((a && a.address) || ''));
  }

  /* ─────────────── 입주기업 통계·후보 분류 ─────────────── */
  var statsCache = {};
  function stats(id, data) {
    var pstamp = poolStamp();
    if (statsCache[id] && statsCache[id].src === data && statsCache[id].poolStamp === pstamp) return statsCache[id];
    var rows = (data && data.rows) || [];
    var pm = poolMap(), poolOn = Object.keys(pm).length > 0;
    var bySpare = [], byArea = [], withArea = 0, spareSum = 0, listed = 0, big = 0, emp100 = 0;
    rows.forEach(function (r, i) {
      var sp = num(r[C.spare]);
      if (sp != null && sp > 0) { bySpare.push(i); spareSum += sp; }
      var ar = num(r[C.area]);
      if (ar != null && ar > 0) { withArea++; byArea.push(i); }
      var corp = String(r[C.corp] || '');
      if (corp.indexOf('상장') >= 0) listed++;
      if (corp.indexOf('대기업') >= 0) big++;
      var em = num(r[C.emp]);
      if (em != null && em >= SI_EMP_MIN) emp100++;
    });
    bySpare.sort(function (a, b) { return (num(rows[b][C.spare]) || 0) - (num(rows[a][C.spare]) || 0); });
    byArea.sort(function (a, b) { return (num(rows[b][C.area]) || 0) - (num(rows[a][C.area]) || 0); });
    var harvest = {}, i;
    for (i = 0; i < Math.min(HARVEST_TOP, bySpare.length); i++) harvest[bySpare[i]] = 1;
    var areaTop = {};
    for (i = 0; i < Math.min(SI_AREA_TOP, byArea.length); i++) areaTop[byArea[i]] = 1;
    var si = {}, siN = 0, reg = {}, regN = 0;
    rows.forEach(function (r, i) {
      var corp = String(r[C.corp] || '');
      var em = num(r[C.emp]) || 0;
      if (corp.indexOf('대기업') >= 0 || corp.indexOf('상장') >= 0 || em >= SI_EMP_MIN || areaTop[i]) { si[i] = 1; siN++; }
      if (poolOn && poolHit(r[C.name])) { reg[i] = 1; regN++; }
    });
    var st = {
      src: data, rows: rows, n: rows.length,
      harvest: harvest, harvestN: bySpare.length ? Math.min(HARVEST_TOP, bySpare.length) : 0,
      si: si, siN: siN, reg: reg, regN: regN, poolOn: poolOn,
      withArea: withArea, spareSum: spareSum, listed: listed, big: big, emp100: emp100, poolStamp: pstamp
    };
    statsCache[id] = st;
    return st;
  }

  /* ─────────────── 입주기업 탐색기 (산단 상세) ─────────────── */
  var ex = {};
  function exState(id) {
    if (!ex[id]) ex[id] = { q: '', f: 'all', sort: 'spare', limit: PAGE };
    return ex[id];
  }
  function badgeCorp(corp) {
    corp = String(corp || '');
    if (corp.indexOf('대기업') >= 0) return '<span class="dcs-badge ind-corp" title="공개 확인된 대기업 계열 또는 상장법인">' + esc(corp) + '</span>';
    if (corp.indexOf('상장') >= 0) return '<span class="dcs-badge ind-listed" title="KRX·DART 상장법인 목록(2026-12-14) 상호 일치">상장</span>';
    return '';
  }
  function rowHtml(r, st, i) {
    var b = '';
    if (st.harvest[i]) b += '<span class="dcs-badge ind-harv" title="추정 잉여 상위 ' + HARVEST_TOP + '곳 — 면적×업종 원단위 추정(확정 아님). 공장주 동의·계약전력 변경 전제">⚡ 여유전력 회수 후보</span>';
    if (st.si[i]) b += '<span class="dcs-badge ind-si" title="대기업·상장 또는 종업원 ' + SI_EMP_MIN + '명 이상 또는 용지면적 상위 ' + SI_AREA_TOP + '곳 — 인접 공장 확장 매수·여유전력 협업 후보(공개자료 기준 분류, 확정 아님)">🤝 SI 매수 후보</span>';
    if (st.reg[i]) {
      var hit = poolHit(r[C.name]);
      b += '<span class="dcs-badge ind-reg" title="투자자 Pool(investors)에 등록된 회사와 상호 일치' + (hit && hit.company ? ' — ' + esc(hit.company) : '') + '">🔗 기존 등록 SI</span>';
    }
    var emp = num(r[C.emp]), area = num(r[C.area]), mfg = num(r[C.mfg]), spare = num(r[C.spare]);
    var meta = [];
    meta.push('<span class="ind-ind">' + esc(r[C.ind] || '업종 미기재') + '</span>');
    if (emp != null && emp > 0) meta.push('종업원 <b>' + fmt(emp) + '</b>명');
    if (area != null && area > 0) meta.push('용지 <b>' + fmt(area, 1) + '</b>㎡');
    if (mfg != null && mfg > 0) meta.push('제조 ' + fmt(mfg, 1) + '㎡');
    if (spare != null && spare > 0) meta.push('<b class="ind-sp">잉여 추정 ' + fmt(spare, 2) + 'MW</b> <span class="dcs-badge warn">추정</span>');
    else meta.push('<span class="dcs-dim">잉여 추정 미확인</span>');
    meta.push('<span class="dcs-dim">계약전력 미확인</span>');
    var line3 = [];
    if (r[C.addr]) line3.push(esc(r[C.addr]));
    if (r[C.jibun]) line3.push('지번 ' + esc(r[C.jibun]));
    if (r[C.aff]) line3.push(esc(r[C.aff]));
    if (r[C.note]) line3.push(esc(r[C.note]));
    return '<div class="dcs-ind-row">' +
      '<div class="dcs-ind-r1"><span class="dcs-ind-rank">' + esc(r[C.rank]) + '</span>' +
        '<b class="dcs-ind-name">' + esc(r[C.name]) + '</b>' + badgeCorp(r[C.corp]) + b + '</div>' +
      '<div class="dcs-ind-r2">' + meta.join(' · ') + '</div>' +
      '<div class="dcs-ind-r3 dcs-dim">' + line3.join(' · ') + '</div>' +
    '</div>';
  }
  function renderExplorer(sec, c, data) {
    var id = c.id, st = stats(id, data), state = exState(id);
    var s = sum(c);
    var html = '<h4>🏭 입주기업 ' + fmt(st.n) + '곳 — SI 매수 후보 · 여유전력 회수 후보</h4>' +
      '<div class="dcs-ind-note">자료: KICOX 팩토리온 전국 입주업체현황(2026-11월말) · 면적: KICOX 팩토리온 입지관리(2021-07-31) 상호 매칭값(확인) · 상장: KRX·DART 상장법인 목록(2026-12-14) 상호 일치 · <b>개별 계약전력은 전 행 미확인</b>, 잉여는 추정입니다. ' +
        '잉여 추정 합 <b>' + fmt(st.spareSum, 1) + 'MW</b>는 면적이 확인된 <b>' + fmt(st.withArea) + '곳</b> 기준(면적 미확인 공란은 0이 아님) — 산단 전체 ② 추정(' + (c.l2 == null ? '미확인' : fmt(c.l2, 1) + 'MW') + ')과는 다릅니다.' +
        (s.n && Number(s.n) !== st.n ? ' <span class="dcs-dim">(표 02시트 입주업체 ' + fmt(c.firms) + '곳은 KICOX 2026Q2 통계 · 여기는 팩토리온 2026-11 단지명 기준)</span>' : '') +
      '</div>' +
      '<div class="dcs-ind-kpis">' +
        '<span class="ind-kpi"><b>' + fmt(st.n) + '</b> 입주기업</span>' +
        '<span class="ind-kpi ind-kpi-harv"><b>' + fmt(st.harvestN) + '</b> ⚡ 여유전력 회수 후보</span>' +
        '<span class="ind-kpi ind-kpi-si"><b>' + fmt(st.siN) + '</b> 🤝 SI 매수 후보</span>' +
        '<span class="ind-kpi"><b>' + fmt(st.listed) + '</b> 상장 · <b>' + fmt(st.big) + '</b> 대기업</span>' +
        '<span class="ind-kpi"><b>' + fmt(st.emp100) + '</b> 종업원 ' + SI_EMP_MIN + '+</span>' +
        (st.poolOn ? '<span class="ind-kpi ind-kpi-reg"><b>' + fmt(st.regN) + '</b> 🔗 기존 등록 SI</span>'
                   : '<span class="ind-kpi dcs-dim" title="투자자 Pool(investors 시트) 데이터가 이 브라우저에 로드된 세션에서만 표시됩니다">🔗 기존 등록 SI 대조 — Pool 로드 시 자동</span>') +
      '</div>' +
      '<div class="dcs-ind-tools">' +
        '<button type="button" class="dcs-chip' + (state.f === 'all' ? ' is-on' : '') + '" data-ind-filter="all">전체<span class="dcs-n">' + fmt(st.n) + '</span></button>' +
        '<button type="button" class="dcs-chip' + (state.f === 'harvest' ? ' is-on' : '') + '" data-ind-filter="harvest" title="추정 잉여 상위 ' + HARVEST_TOP + '곳 — 여유전력 회수 후보">⚡ 회수 후보<span class="dcs-n">' + fmt(st.harvestN) + '</span></button>' +
        '<button type="button" class="dcs-chip' + (state.f === 'si' ? ' is-on' : '') + '" data-ind-filter="si" title="대기업·상장·종업원 ' + SI_EMP_MIN + '+·면적 상위 — 인접 공장 확장 매수 후보">🤝 SI 매수 후보<span class="dcs-n">' + fmt(st.siN) + '</span></button>' +
        (st.poolOn ? '<button type="button" class="dcs-chip' + (state.f === 'reg' ? ' is-on' : '') + '" data-ind-filter="reg" title="투자자 Pool 등록 회사와 상호 일치">🔗 기존 등록 SI<span class="dcs-n">' + fmt(st.regN) + '</span></button>' : '') +
      '</div>' +
      '<div class="dcs-ind-tools2">' +
        '<span class="dcs-search"><span class="dcs-sico">⌕</span><input type="search" autocomplete="off" data-ind-q placeholder="회사명 · 주소 · 업종 · 계열 · 상장 정보 검색" value="' + esc(state.q) + '"></span>' +
        '<select class="dcs-select" data-ind-sort aria-label="정렬">' +
          '<option value="spare"' + (state.sort === 'spare' ? ' selected' : '') + '>잉여 추정 큰 순</option>' +
          '<option value="emp"' + (state.sort === 'emp' ? ' selected' : '') + '>종업원 많은 순</option>' +
          '<option value="area"' + (state.sort === 'area' ? ' selected' : '') + '>용지면적 큰 순</option>' +
          '<option value="rank"' + (state.sort === 'rank' ? ' selected' : '') + '>순위순</option>' +
          '<option value="name"' + (state.sort === 'name' ? ' selected' : '') + '>회사명 가나다순</option>' +
        '</select>' +
        '<span class="dcs-count" data-ind-count></span>' +
      '</div>' +
      '<div class="dcs-ind-list" data-ind-list></div>' +
      '<div class="dcs-ind-more" data-ind-morewrap></div>' +
      nearAssetsHtml(c);
    sec.innerHTML = html;
    renderList(sec, c, data);
    if (pendingScroll === id) {
      pendingScroll = '';
      try { sec.scrollIntoView({ block: 'start' }); } catch (e) { /* noop */ }
    }
  }
  function renderList(sec, c, data) {
    var id = c.id, st = stats(id, data), state = exState(id), rows = st.rows;
    var idxs = [], i;
    for (i = 0; i < rows.length; i++) {
      if (state.f === 'harvest' && !st.harvest[i]) continue;
      if (state.f === 'si' && !st.si[i]) continue;
      if (state.f === 'reg' && !st.reg[i]) continue;
      idxs.push(i);
    }
    var q = (state.q || '').toLowerCase();
    if (q) {
      idxs = idxs.filter(function (i) {
        var r = rows[i];
        return [r[C.name], r[C.addr], r[C.jibun], r[C.ind], r[C.aff], r[C.corp], r[C.group], r[C.code]].join(' ').toLowerCase().indexOf(q) >= 0;
      });
    }
    var sort = state.sort;
    idxs.sort(function (a, b) {
      var ra = rows[a], rb = rows[b];
      if (sort === 'name') return String(ra[C.name]).localeCompare(String(rb[C.name]), 'ko') || (num(ra[C.rank]) - num(rb[C.rank]));
      if (sort === 'emp') return (num(rb[C.emp]) || -1) - (num(ra[C.emp]) || -1) || (num(ra[C.rank]) - num(rb[C.rank]));
      if (sort === 'area') return (num(rb[C.area]) || -1) - (num(ra[C.area]) || -1) || (num(ra[C.rank]) - num(rb[C.rank]));
      if (sort === 'rank') return (num(ra[C.rank]) || 0) - (num(rb[C.rank]) || 0);
      return (num(rb[C.spare]) || -1) - (num(ra[C.spare]) || -1) || (num(ra[C.rank]) - num(rb[C.rank]));
    });
    var total = idxs.length, showN = Math.min(state.limit, total), show = idxs.slice(0, showN);
    var list = sec.querySelector('[data-ind-list]');
    if (list) list.innerHTML = show.length ? show.map(function (i) { return rowHtml(rows[i], st, i); }).join('') : '<div class="dcs-empty">조건에 맞는 입주업체가 없습니다.</div>';
    var more = sec.querySelector('[data-ind-morewrap]');
    if (more) {
      more.innerHTML = total > showN
        ? '<button type="button" class="dcs-btn sm" data-ind-more>더 보기 (+' + Math.min(PAGE_MORE, total - showN) + ') — ' + fmt(showN) + ' / ' + fmt(total) + '</button>'
        : (total > 0 ? '<span class="dcs-dim">' + fmt(total) + '곳 모두 표시</span>' : '');
    }
    var cnt = sec.querySelector('[data-ind-count]');
    if (cnt) cnt.innerHTML = '결과 <b>' + fmt(total) + '</b> / ' + fmt(st.n) + '곳';
  }
  /* 같은 산단·인근 물건(assets) — 물류·토지·DC·공장 관련만 */
  function nearAssetsHtml(c) {
    var st = window.naiMap && window.naiMap.state;
    var assets = (st && st.assets) || [];
    if (!assets.length) return '';
    var la = num(c.lat), lo = num(c.lng);
    if (la == null || lo == null) return '';
    var r = radiusKm(c), list = [];
    assets.forEach(function (a) {
      if (!isIndustrialAsset(a)) return;
      var ala = num(a.lat), alo = num(a.lng);
      if (ala == null || alo == null || !ala || !alo) return;
      var d = distKm(la, lo, ala, alo);
      if (d <= r) list.push({ a: a, km: d });
    });
    list.sort(function (x, y) { return x.km - y.km; });
    if (!list.length) return '';
    var dup = {}, uniq = [];
    list.forEach(function (x) { if (!dup[x.a.id]) { dup[x.a.id] = 1; uniq.push(x); } });
    var html = '<div class="dcs-ind-assets"><h5>🏢 같은 산단·인근 물건 ' + fmt(uniq.length) + '건 <span class="dcs-dim">— 산단 대표점 반경 약 ' + r.toFixed(1) + 'km · 물류·토지·DC·공장 관련</span></h5>' +
      uniq.slice(0, 8).map(function (x) {
        return '<button type="button" class="dcs-ind-asset" data-ind-asset="' + esc(x.a.id) + '" title="지도 탭에서 이 물건의 상세를 엽니다">' +
          '<b>' + esc(x.a.name) + '</b> <span class="dcs-dim">' + esc(sectorLabel(x.a.sector) || x.a.sector || '') + ' · ' + x.km.toFixed(1) + 'km</span></button>';
      }).join('') + (uniq.length > 8 ? '<div class="dcs-dim" style="font-size:10.6px">외 ' + fmt(uniq.length - 8) + '건 — 물건 목록·지도에서 확인</div>' : '') +
      '</div>';
    return html;
  }

  var pendingScroll = '';
  function mount(el, c) {
    if (!el || !c || !canSee()) return;
    var id = c.id;
    var body = el.querySelector('.dcs-dbody') || el;
    var old = document.getElementById('indTenants-' + id);
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var sec = document.createElement('section');
    sec.className = 'dcs-sec dcs-ind';
    sec.id = 'indTenants-' + id;
    sec.setAttribute('data-ind-root', id);
    var s = sum(c);
    if (!s.n) {
      sec.innerHTML = '<h4>🏭 입주기업</h4><div class="dcs-ind-empty">입주 0(개발 전) — KICOX 팩토리온 2026-11 기준 등록 입주업체가 없습니다. <span class="dcs-dim">' + esc(s.note || '') + '</span></div>';
      body.appendChild(sec);
      return;
    }
    sec.innerHTML = '<h4>🏭 입주기업 ' + fmt(s.n) + '곳 — SI 매수 후보 · 여유전력 회수 후보</h4>' +
      '<div class="dcs-ind-loading">입주기업 목록을 불러오는 중… <span class="dcs-dim">' + esc(s.file || '') + '</span></div>';
    body.appendChild(sec);
    ensure(id).then(function (data) {
      if (!data) { sec.innerHTML = '<h4>🏭 입주기업</h4><div class="dcs-ind-empty">입주기업 목록 파일을 불러오지 못했습니다.</div>'; return; }
      renderExplorer(sec, c, data);
    });
  }

  /* ─────────────── 물건 상세 — 인근 산단 입주기업 ─────────────── */
  function topLine(s) {
    var top = Array.isArray(s.top) ? s.top : [];
    if (!top.length) return '';
    return '<div class="ind-near-top"><span class="ind-top-lb">후보 예</span>' + top.slice(0, 6).map(function (t) {
      var corp = String(t[1] || '');
      var ic = corp.indexOf('대기업') >= 0 ? '🏢 ' : (corp.indexOf('상장') >= 0 ? '📈 ' : '');
      var bits = [];
      if (t[2]) bits.push(fmt(t[2]) + '명');
      if (t[3]) bits.push('잉여 ' + fmt(t[3], 2) + 'MW');
      return '<span class="ind-top-i" title="' + esc(corp) + '">' + ic + esc(t[0]) + (bits.length ? ' <span class="dcs-dim">' + bits.join(' · ') + '</span>' : '') + '</span>';
    }).join('') + '</div>';
  }
  function assetSection(a) {
    if (!canSee() || !a) return '';
    if (!isIndustrialAsset(a)) return '';
    var near = assetNearComplexes(a);
    if (!near.length) return '';
    var html = '<section class="detail-section ind-near" data-ind-near>' +
      '<h4>🏭 인근 산단 입주기업 — 확장 매수 · 여유전력 협업 후보</h4>';
    near.slice(0, 2).forEach(function (n) {
      var c = n.c, s = sum(c);
      html += '<div class="ind-near-box">' +
        '<div class="ind-near-head"><b>' + esc(c.name) + '</b> <span class="ind-near-km">약 ' + n.km.toFixed(1) + 'km <span class="dcs-dim">(산단 대표점 기준)</span></span></div>';
      if (!s.n) {
        html += '<div class="ind-near-kpi dcs-dim">입주 0(개발 전) — KICOX 팩토리온 2026-11 입주업체 없음</div></div>';
        return;
      }
      html += '<div class="ind-near-kpi">입주기업 <b>' + fmt(s.n) + '</b>곳 · 추정 잉여 합 <b>' + fmt(s.spare_sum, 1) + ' MW</b> <span class="dcs-dim">(면적 확인 ' + fmt(s.with_area) + '곳 기준)</span> · 상장 <b>' + fmt(s.listed_n) + '</b> · 대기업 <b>' + fmt(s.big_n) + '</b> · 종업원 100+ <b>' + fmt(s.emp100_n) + '</b></div>' +
        topLine(s) +
        '<div class="ind-near-actions"><button type="button" class="mini-btn" data-ind-open="' + esc(c.id) + '">입주기업 ' + fmt(s.n) + '곳 · SI 매수 후보 보기 →</button></div>' +
      '</div>';
    });
    html += '<p class="ind-note">같은 산단 또는 산단 반경 내 입주기업을 <b>잠재 SI 매수자(인접 공장 확장 매수) · 여유전력 회수 후보</b>로 자동 추천합니다. 분류는 공개자료(상장·대기업 여부, 종업원 수, 용지면적, 추정 잉여) 기준이며 확정이 아닙니다. 개별 계약전력은 미확인입니다.</p>' +
      '</section>';
    return html;
  }

  /* ─────────────── AI 매물 매칭 — 인근 산단 입주기업 블록 ─────────────── */
  function matchBlock(results) {
    if (!canSee()) return '';
    var list = results || [];
    if (!list.length) return '';
    var hit = {}, order = [];
    list.slice(0, 25).forEach(function (o) {
      var a = o && o.a ? o.a : o;
      if (!a) return;
      var near = assetNearComplexes(a);
      if (!near.length) return;
      var c = near[0].c;
      if (!hit[c.id]) { hit[c.id] = { c: c, km: near[0].km, n: 0 }; order.push(c.id); }
      hit[c.id].n++;
    });
    if (!order.length) return '';
    order.sort(function (x, y) { return hit[y].n - hit[x].n; });
    var html = '<div class="mt-ind-block"><div class="mt-ind-head">🏭 인근 산단 입주기업 — 잠재 SI 매수자 · 여유전력 협업 후보 <span class="dcs-dim">매칭 결과 상위 ' + Math.min(25, list.length) + '건의 산단 반경 내</span></div>';
    order.slice(0, 3).forEach(function (id) {
      var h = hit[id], c = h.c, s = sum(c);
      html += '<div class="mt-ind-row"><div class="mt-ind-main">' +
        '<div><b>' + esc(c.name) + '</b> <span class="dcs-dim">· 매칭 물건 ' + h.n + '건 인근</span></div>' +
        (s.n ? '<div class="ind-near-kpi">입주기업 <b>' + fmt(s.n) + '</b>곳 · 추정 잉여 합 <b>' + fmt(s.spare_sum, 1) + 'MW</b> · 상장 <b>' + fmt(s.listed_n) + '</b> · 대기업 <b>' + fmt(s.big_n) + '</b> · 종업원 100+ <b>' + fmt(s.emp100_n) + '</b></div>' + topLine(s)
            : '<div class="ind-near-kpi dcs-dim">입주 0(개발 전)</div>') +
        '</div><button type="button" class="mini-btn" data-ind-open="' + esc(c.id) + '">입주기업 · SI 후보 보기 →</button></div>';
    });
    html += '</div>';
    return html;
  }

  /* ─────────────── 투자자 Pool 상세 — 같은 상호의 산단 입주기업 ─────────────── */
  function investorSection(company) {
    if (!company) return '';
    var key = 'i' + Math.random().toString(36).slice(2, 9);
    setTimeout(function () { fillInvestor(company, key); }, 0);
    return '<div class="dc-sec ind-inv" data-ind-inv="' + esc(key) + '"><h4>🏭 산업단지 입주기업</h4><div class="ind-inv-body dcs-dim">10개 산단 입주기업 목록과 상호 대조 중…</div></div>';
  }
  function fillInvestor(company, key) {
    ensureIndex().then(function (idx) {
      var el = null;
      $$('[data-ind-inv]').forEach(function (x) { if (x.getAttribute('data-ind-inv') === key) el = x; });
      if (!el) return;
      var body = el.querySelector('.ind-inv-body');
      if (!idx || !idx.items) { if (body) body.innerHTML = '<span class="dcs-dim">입주기업 색인을 불러오지 못했습니다.</span>'; return; }
      var seen = {}, hit = [];
      keysOf(company).forEach(function (k) {
        var it = idx.items[k];
        if (!it) return;
        var nm = it[0], arr = it[1] || [];
        arr.forEach(function (e) {
          var ck = e[0] + '|' + nm;
          if (seen[ck]) return; seen[ck] = 1;
          hit.push({ cid: e[0], name: nm, spare: e[1], area: e[2], emp: e[3], cr: e[4] });
        });
      });
      if (!hit.length) { if (body) body.innerHTML = '<span class="dcs-dim">10개 산단 입주기업(' + fmt(idx.n || 11136) + '개 상호)에서 같은 상호가 확인되지 않았습니다.</span>'; return; }
      if (body) body.innerHTML = hit.map(function (h) {
        var c = cById(h.cid);
        var bits = [];
        if (h.spare) bits.push('잉여 추정 <b>' + fmt(h.spare, 2) + 'MW</b>');
        if (h.area) bits.push('용지 ' + fmt(h.area) + '㎡');
        if (h.emp) bits.push('종업원 ' + fmt(h.emp) + '명');
        return '<div class="ind-inv-row"><b>' + esc(shortName(c) || h.cid) + '</b> <span class="dcs-dim">산단 입주</span> · ' + esc(h.name) +
          (bits.length ? ' · ' + bits.join(' · ') : '') +
          (h.cr >= 3 ? ' <span class="dcs-badge ind-corp">대기업·상장</span>' : (h.cr === 2 ? ' <span class="dcs-badge ind-listed">상장</span>' : (h.cr === 1 ? ' <span class="dcs-badge ind-corp">대기업 계열</span>' : ''))) +
          ' <button type="button" class="mini-btn" data-ind-open="' + esc(h.cid) + '">입주기업 보기 →</button></div>';
      }).join('');
    });
  }

  /* ─────────────── 화면 이동 ─────────────── */
  function openPowerTenants(cid) {
    if (!cid) return;
    pendingScroll = cid;
    var pm = document.getElementById('poolModal');
    if (pm) pm.classList.add('hidden');   /* 투자자 Pool 상세 모달에서 넘어올 때 모달 닫기 */
    if (window.naiShowView) { try { window.naiShowView('dc'); } catch (e) { /* noop */ } }
    setTimeout(function () {
      var api = window.NAI_DC;
      if (api && typeof api.openPowerTenants === 'function') api.openPowerTenants(cid);
    }, 160);
  }
  function openAsset(id) {
    if (!id) return;
    if (window.naiShowView) { try { window.naiShowView('map'); } catch (e) { /* noop */ } }
    setTimeout(function () {
      if (window.naiMap && typeof window.naiMap.select === 'function') window.naiMap.select(id);
    }, 130);
  }

  /* ─────────────── 위임 이벤트 ─────────────── */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var op = t.closest('[data-ind-open]');
    if (op) { e.preventDefault(); openPowerTenants(op.getAttribute('data-ind-open')); return; }
    var as = t.closest('[data-ind-asset]');
    if (as) { e.preventDefault(); openAsset(as.getAttribute('data-ind-asset')); return; }
    var root = t.closest('[data-ind-root]');
    if (!root) return;
    var id = root.getAttribute('data-ind-root');
    var fl = t.closest('[data-ind-filter]');
    if (fl) {
      var st = exState(id);
      st.f = fl.getAttribute('data-ind-filter'); st.limit = PAGE;
      $$('[data-ind-filter]', root).forEach(function (b) { b.classList.toggle('is-on', b === fl); });
      var data = (window.NAI_DC_TENANTS || {})[id];
      if (data) renderList(root, cById(id), data);
      return;
    }
    if (t.closest('[data-ind-more]')) {
      var st2 = exState(id); st2.limit += PAGE_MORE;
      var d2 = (window.NAI_DC_TENANTS || {})[id];
      if (d2) renderList(root, cById(id), d2);
      return;
    }
  });
  var qTimer = null;
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.matches || !t.matches('[data-ind-q]')) return;
    var root = t.closest('[data-ind-root]');
    if (!root) return;
    var id = root.getAttribute('data-ind-root'), st = exState(id);
    st.q = String(t.value || '').trim(); st.limit = PAGE;
    clearTimeout(qTimer);
    qTimer = setTimeout(function () {
      var data = (window.NAI_DC_TENANTS || {})[id];
      if (data) renderList(root, cById(id), data);
    }, 120);
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.matches || !t.matches('[data-ind-sort]')) return;
    var root = t.closest('[data-ind-root]');
    if (!root) return;
    var id = root.getAttribute('data-ind-root'), st = exState(id);
    st.sort = t.value; st.limit = PAGE;
    var data = (window.NAI_DC_TENANTS || {})[id];
    if (data) renderList(root, cById(id), data);
  });

  window.NAI_IND_TENANTS = {
    mount: mount,
    assetSection: assetSection,
    matchBlock: matchBlock,
    investorSection: investorSection,
    ensure: ensure,
    ensureIndex: ensureIndex,
    nearComplexes: nearComplexes,
    openPowerTenants: openPowerTenants,
    _internal: { stats: stats, poolMap: poolMap, keysOf: keysOf, distKm: distKm, radiusKm: radiusKm }
  };
})();
