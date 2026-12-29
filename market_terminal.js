/* =========================================================================
   딜브릿지 — market_terminal.js  (2026-12-29)
   -------------------------------------------------------------------------
   ① 상단 마켓 티커 바 (#dbTicker)  — header 아래 28px 한 줄 마퀴
   ② 홈 시장 히트맵 (#hcHeat)      — 권역 × 지표 (Finviz식 타일)

   데이터 원칙 — 저장소에 이미 있는 공개 데이터 파일만 읽어 씁니다(새 수치를 만들지 않음):
     · window.NAI_RENT_2026Q3.rsquare       RSquare 2026 Q3 오피스 마켓리포트 (945개 동) — 권역 공실·임대료·NOC
     · window.OAAB_MKT_DASH.sectors         딜브릿지 리서치 시장 집계 — 권역 Cap Rate(2026 3Q)
     · window.OAAB_MARKET_REPORT_2026Q3     2026 3Q 통합 마켓 리포트 — 물류·리테일·호텔 지표, 오피스 거래금액, 거시
     · window.NAI_REITS_QUOTES              상장리츠(K-REITS) 주가 (2026-12-18 종가)
     · window.NAI_ADVISOR_DATA              자문사 딜 현황 (asOf 2026-12-29)
     · window.OAAB_MKT_DASH …comps          공개 거래사례
   · 값이 없는 칸은 '—'(미확인)로 두고, 모든 칸에 출처·기준일·등급·표본을 함께 표시합니다.
   · 실시간 지표가 아니므로 '실시간'이라 쓰지 않고 기준일(2026 Q3 등)을 그대로 적습니다.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var STORE_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':ticker:collapsed:v1';

  /* ───────────────────────────── 공통 도구 ───────────────────────────── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
  function fmtInt(v) { return Math.round(Number(v)).toLocaleString('en-US'); }
  function fmt1(v) { return (Math.round(Number(v) * 10) / 10).toFixed(1); }
  function parseNum(s) {
    if (typeof s === 'number') return isFinite(s) ? s : null;
    var m = String(s == null ? '' : s).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : null;
  }
  function fmtEok(v) {
    v = Number(v);
    if (!isFinite(v) || v <= 0) return '';
    if (v >= 10000) {
      var jo = Math.floor(v / 10000), nm = Math.round(v - jo * 10000);
      return fmtInt(jo) + '조' + (nm ? ' ' + fmtInt(nm) + '억' : '');
    }
    return fmtInt(v) + '억';
  }
  function debounce(fn, ms) {
    var t = null;
    return function () {
      if (t) clearTimeout(t);
      t = setTimeout(function () { t = null; fn(); }, ms || 300);
    };
  }

  /* ─────────────── 데이터 접근자 (모두 기존 공개 데이터 파일에서 읽음) ─────────────── */
  function rep() { return window.OAAB_MARKET_REPORT_2026Q3 || null; }
  function repDetail(sectorKey) {
    var R = rep();
    if (!R || !R.sectors_detail) return null;
    var list = R.sectors_detail;
    for (var i = 0; i < list.length; i++) if (list[i].key === sectorKey) return list[i];
    return null;
  }
  function repMetric(sectorKey, labelPart) {
    var R = rep();
    if (!R || !R.sectors_home_metrics) return null;
    var s = null, i;
    for (i = 0; i < R.sectors_home_metrics.length; i++) if (R.sectors_home_metrics[i].key === sectorKey) s = R.sectors_home_metrics[i];
    if (!s) return null;
    var ms = s.metrics || [];
    for (i = 0; i < ms.length; i++) if (String(ms[i].label || '').indexOf(labelPart) >= 0) return ms[i];
    return null;
  }
  function repKpi(sectorKey, labelPart) {
    var sd = repDetail(sectorKey);
    if (!sd) return null;
    var ks = sd.kpis || [];
    for (var i = 0; i < ks.length; i++) if (String(ks[i].label || '').indexOf(labelPart) >= 0) return ks[i];
    return null;
  }
  function repTable(sectorKey, titlePart) {
    var sd = repDetail(sectorKey);
    if (!sd) return null;
    var ts = sd.tables || [];
    for (var i = 0; i < ts.length; i++) if (String(ts[i].title || '').indexOf(titlePart) >= 0) return ts[i];
    return null;
  }
  function repRowByLabel(rows, labelPart) {
    rows = rows || [];
    for (var i = 0; i < rows.length; i++) if (String(rows[i].label || '').indexOf(labelPart) >= 0) return rows[i];
    return null;
  }
  function dashSeries(sectorKey, seriesKey) {
    var D = window.OAAB_MKT_DASH;
    if (!D || !D.sectors || !D.sectors[sectorKey]) return null;
    var list = D.sectors[sectorKey].series || [];
    for (var i = 0; i < list.length; i++) if (list[i].key === seriesKey) return list[i];
    return null;
  }
  /* 시리즈의 최신 라벨 값 + 직전 값 — 최신 라벨이 공란이면 '미확인'(null)으로 둡니다 */
  function seriesLatest(s, key) {
    if (!s) return null;
    var ki = (s.keys || []).indexOf(key);
    if (ki < 0) return null;
    var vals = (s.values || [])[ki] || [];
    var labels = s.labels || [];
    var n = labels.length;
    var out = { v: null, label: labels[n - 1] || '', prevV: null, prevLabel: labels[n - 2] || '' };
    if (n < 1) return out;
    out.v = (vals[n - 1] === undefined) ? null : vals[n - 1];
    if (n >= 2) out.prevV = (vals[n - 2] === undefined) ? null : vals[n - 2];
    if (out.prevV == null) {
      for (var i = n - 3; i >= 0; i--) {
        if (vals[i] != null && isFinite(vals[i])) { out.prevV = vals[i]; out.prevLabel = labels[i] || ''; break; }
      }
    }
    return out;
  }

  /* =========================================================================
     ② 홈 — 시장 히트맵 (권역 × 지표)
     ========================================================================= */
  var HM = { metric: 'vac', sel: '', hover: '', groups: [], map: {}, ready: false };

  var METRICS = [
    { id: 'vac',  label: '공실률',   unitShort: '%',     hint: '낮음(민트그린) → 높음(소프트 코럴) — 공실이 많을수록 붉게' },
    { id: 'rent', label: '임대료',   unitShort: '원/평', hint: '낮음(샌드) → 높음(그린) — 임대료가 높을수록 초록' },
    { id: 'cap',  label: 'Cap Rate', unitShort: '%',     hint: '낮음(틸) → 높음(앰버) — 중립 스케일(수익률 높을수록 따뜻하게)' },
    { id: 'vol',  label: '거래금액', unitShort: '억원',   hint: '낮음(슬레이트) → 높음(그린) — 거래금액이 클수록 초록' }
  ];
  /* 밝은 카드용 파스텔 히트맵 팔레트 (low → mid → high) — 타일 글자는 짙은 네이비(#0b2a4a 계열), 대비 ≥ 4.5:1 */
  var PAL = {
    vac:  ['#a9dcc0', '#f4d98c', '#f0a69d'],
    rent: ['#e6dbc8', '#cfe4b0', '#a3d8b4'],
    cap:  ['#b0d9e3', '#f6dc97', '#f0b283'],
    vol:  ['#d3dfec', '#c2e1cf', '#98d1ac']
  };
  var OFFICE_REGIONS = [
    { key: 'CBD',    label: 'CBD', sub: '' },
    { key: 'GBD',    label: 'GBD', sub: '' },
    { key: 'YBD',    label: 'YBD', sub: '' },
    { key: 'BBD',    label: 'BBD', sub: '' },
    { key: 'Others', label: '기타', sub: 'Others' }
  ];

  function metricDef(id) {
    for (var i = 0; i < METRICS.length; i++) if (METRICS[i].id === id) return METRICS[i];
    return METRICS[0];
  }
  function hex2rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mixHex(a, b, f) {
    var A = hex2rgb(a), B = hex2rgb(b), out = '#';
    for (var i = 0; i < 3; i++) {
      var s = Math.round(A[i] + (B[i] - A[i]) * f).toString(16);
      out += s.length < 2 ? '0' + s : s;
    }
    return out;
  }
  function heatColor(metric, t) {
    var pal = PAL[metric] || PAL.cap;
    t = Math.max(0, Math.min(1, isFinite(t) ? t : 0.5));
    var n = pal.length - 1;
    var seg = Math.min(n - 1, Math.floor(t * n));
    var f = t * n - seg;
    return mixHex(pal[seg], pal[seg + 1], f);
  }
  function diffPp(cur, prev) {
    if (cur == null || prev == null) return '';
    var d = cur - prev;
    if (Math.abs(d) < 0.0001) return '0.00%p';
    return (d > 0 ? '+' : '−') + Math.abs(d).toFixed(2) + '%p';
  }

  /* ── 그룹 1: 오피스 (CBD·GBD·YBD·BBD·기타) ─────────────────────────────── */
  function buildOfficeGroup() {
    var rsq = (window.NAI_RENT_2026Q3 && window.NAI_RENT_2026Q3.rsquare) || null;
    var R = rep() || {};
    var capS = dashSeries('office', 'cap');
    var dealReg = {};
    ((R.deals && R.deals.regions) || []).forEach(function (x) { dealReg[x.region] = x; });

    var g = { id: 'office', icon: '🏢', name: '오피스', tiles: [] };
    OFFICE_REGIONS.forEach(function (rg) {
      var rq = (rsq && rsq[rg.key] && rsq[rg.key]['전체']) ? rsq[rg.key]['전체'] : null;
      var dr = dealReg[rg.key] || null;
      var cap = seriesLatest(capS, rg.key);
      var t = {
        key: 'office:' + rg.key, gid: 'office', name: rg.label, sub: rg.sub,
        weight: (dr && dr.eok > 0) ? dr.eok : 1, dealCount: dr ? dr.count : null, cells: {}
      };
      t.cells.vac = {
        v: rq ? num(rq.vac) : null,
        unit: '%', badge: '945동',
        asof: '2026-09-30', asofLabel: '2026 3Q',
        src: 'RSquare 2026 Q3 오피스 마켓리포트 (945개 동)',
        grade: '확정(원문 표)',
        sample: '945개 동 · 전체 오피스(5개 규모 합산)',
        note: '권역 정의 — CBD(종로·중구·용산 동자동) · GBD(강남·서초) · YBD(여의도동) · BBD(분당·판교) · Others(그 외 서울).'
      };
      t.cells.rent = {
        v: rq ? num(rq.rent) : null,
        unit: '원/평·월', badge: '945동',
        asof: '2026-09-30', asofLabel: '2026 3Q',
        src: 'RSquare 2026 Q3 오피스 마켓리포트 (945개 동)',
        grade: '확정(원문 표)',
        sample: '945개 동 · 권역 전체(5개 규모 합산) · 명목임대료(임대면적 평, 렌트프리 제외)',
        note: '같은 표의 NOC(전용면적 평) — ' + (rq && rq.noc != null ? fmtInt(rq.noc) + '원/평·월' : '—') + '. 명목임대료와 NOC는 기준 면적이 달라 직접 비교하지 않습니다(전용률 배율).'
      };
      t.cells.cap = {
        v: cap ? num(cap.v) : null,
        unit: '%', badge: '딜브릿지',
        qoq: cap && cap.prevV != null ? diffPp(cap.v, cap.prevV) : '',
        qoqLabel: cap && cap.prevLabel ? cap.prevLabel : '',
        asof: capS ? (capS.asOf || '2026-09-30') : '2026-09-30',
        asofLabel: cap && cap.label ? cap.label.replace('2026 ', '2026 ') : '2026 3Q',
        src: capS ? capS.src : '딜브릿지 리서치 시장 집계',
        grade: capS ? capS.grade : '',
        sample: '권역별 분기 Cap Rate (딜브릿지 리서치 시장 집계)',
        note: cap && cap.v != null ? '' : '원본 공란 — BBD 권역 Cap Rate는 2023 3Q 이후 미기재(미확인). 참고: 젠스타메이트 2026 Q3 서울 Cap 4.2%를 BBD 대용치로 쓰는 값이 「잣대 v2」에 있으나 공식 권역 수치는 아닙니다.'
      };
      t.cells.vol = dr ? {
        v: num(dr.eok),
        unit: '억원', badge: dr.count + '건',
        asof: '2026-10-31', asofLabel: '2026 누적(10월)',
        src: '딜브릿지 리서치 · 2026 3Q 통합 마켓 리포트 거래 집계',
        grade: '확정',
        sample: '클로징·계약 ' + dr.count + '건 · 오피스 2026년 35건 12.59조',
        note: '2026년 오피스 클로징·계약 기준(1~3Q 33건 12.09조 + 4Q 10월 2건 5,020억). 타일 크기도 이 값(2026 거래금액)에 비례합니다.'
      } : {
        v: null, unit: '억원', note: '이 권역의 2026 거래금액은 거래 집계에 없습니다(미확인).'
      };
      g.tiles.push(t);
    });
    return g;
  }

  /* ── 그룹 2: 물류센터 (동남·남부·중앙·서부·서북) — RSQUARE 2026 1H ─────────── */
  function buildLogisticsGroup() {
    var tb = repTable('logistics', '권역별 상온·저온');
    if (!tb || !tb.rows || !tb.rows.length) return null;
    var capM = repMetric('logistics', 'Cap Rate');
    var volK = repKpi('logistics', '거래금액');
    var g = { id: 'logistics', icon: '🚚', name: '물류센터', tiles: [] };
    tb.rows.forEach(function (r) {
      var nm = String(r[0] || '');
      var mt = nm.match(/^([^(]+?)\s*(?:\(([^)]+)\))?$/);
      var label = mt ? mt[1].trim() : nm;
      var sub = mt && mt[2] ? mt[2].trim() : '';
      var vac = parseNum(r[1]), rent = parseNum(r[2]), coldVac = parseNum(r[3]), coldRent = parseNum(r[4]);
      var qoq = String(r[5] == null ? '' : r[5]);
      var coldTxt = '저온 공실률 ' + (coldVac != null ? fmt1(coldVac) + '%' : '—') +
        ' · 저온 명목임대료 ' + (coldRent != null ? fmtInt(coldRent) + '원/평·월' : '—') + '.';
      var t = { key: 'logistics:' + label, gid: 'logistics', name: label, sub: sub, weight: 1, cells: {} };
      t.cells.vac = {
        v: vac, unit: '%', badge: '상온',
        qoq: (qoq && qoq !== '—') ? qoq.replace('−', '−') : '',
        qoqLabel: '상온 공실 QoQ',
        asof: tb.as_of || '2026-06-30', asofLabel: '2026 1H',
        src: 'RSQUARE 2026 1H 물류센터 마켓리포트 — ' + (tb.title || '권역별 상온·저온 공실률과 명목임대료'),
        grade: '확정(원문 표)',
        sample: '상온 시설(SMA) · ' + label + (sub ? ' (' + sub + ')' : ''),
        note: coldTxt + ' ' + (tb.note || '')
      };
      t.cells.rent = {
        v: rent, unit: '원/평·월', badge: '상온',
        asof: tb.as_of || '2026-06-30', asofLabel: '2026 1H',
        src: 'RSQUARE 2026 1H 물류센터 마켓리포트 — ' + (tb.title || '권역별 상온·저온 공실률과 명목임대료'),
        grade: '확정(원문 표)',
        sample: '상온 명목임대료 · 렌트프리 제외 · ' + label + (sub ? ' (' + sub + ')' : ''),
        note: '저온 명목임대료 ' + (coldRent != null ? fmtInt(coldRent) + '원/평·월' : '—') + '. ' + (tb.note || '')
      };
      t.cells.cap = {
        v: null, unit: '%',
        note: '권역별 Cap Rate 공표 없음 — ' + (capM ? ('수도권 전체 ' + capM.value + (capM.unit || '') + ' (' + capM.src + ', ' + capM.as_of + ')') : '공표 자료 없음')
      };
      t.cells.vol = {
        v: null, unit: '억원',
        note: '권역별 거래금액 공표 없음 — ' + (volK ? ('3Q 물류 거래 ' + volK.value + (volK.unit || '') + ' (' + volK.source + ', ' + volK.as_of + ')') : '공표 자료 없음')
      };
      g.tiles.push(t);
    });
    return g;
  }

  /* ── 그룹 3: 리테일 서울 6대 가두상권 — 쿠시먼·CBRE 2026 3Q ─────────────── */
  function buildRetailGroup() {
    var tb = repTable('retail', '서울 6대 가두상권');
    if (!tb || !tb.rows || !tb.rows.length) return null;
    var rentTb = repTable('retail', '상권별 임대가격지수');
    var rentEx = '';
    if (rentTb && rentTb.rows && rentTb.rows.length) {
      rentEx = ' — ' + rentTb.rows.slice(0, 3).map(function (x) { return x[0] + ' ' + x[1]; }).join(' · ');
    }
    var capK = repKpi('retail', 'Cap Rate');
    var volM = repMetric('retail', '3Q 거래금액');
    var g = { id: 'retail', icon: '🛍️', name: '리테일 (서울 6대 가두상권)', tiles: [] };
    tb.rows.forEach(function (r) {
      var label = String(r[0] || '').trim();
      if (!label || label.indexOf('평균') >= 0) return;
      var vac = parseNum(r[1]);
      var qoq = String(r[2] == null ? '' : r[2]);
      var memo = String(r[3] == null ? '' : r[3]);
      var t = { key: 'retail:' + label, gid: 'retail', name: label, sub: '', weight: 1, cells: {} };
      t.cells.vac = {
        v: vac, unit: '%', badge: '쿠시먼',
        qoq: (qoq && qoq !== '—' && /%p/.test(qoq)) ? qoq : '',
        asof: tb.as_of || '2026-09-30', asofLabel: '2026 3Q',
        src: tb.source || '쿠시먼앤드웨이크필드 코리아 3Q 서울 리테일 · CBRE 서울 Figures 3Q',
        grade: '확정 + 교차검증(쿠시먼·부동산원)',
        sample: '서울 6대 가두상권 · ' + label,
        note: (memo ? memo + '. ' : '') + (qoq && !/%p/.test(qoq) && qoq !== '—' ? ('전분기 대비: ' + qoq + '. ') : '') + (tb.note || '')
      };
      t.cells.rent = {
        v: null, unit: '원/평·월',
        note: '상권별 명목임대료 공표 없음 — 한국부동산원 2026 3Q 상권별 임대가격지수(QoQ)만 일부 공표' + rentEx
      };
      t.cells.cap = {
        v: null, unit: '%',
        note: '상권별 Cap Rate 공표 없음 — ' + (capK && capK.basis ? capK.basis : 'CBRE 절대값 비공개')
      };
      t.cells.vol = {
        v: null, unit: '억원',
        note: '상권별 거래금액 공표 없음 — ' + (volM ? ('3Q 리테일 거래 ' + volM.value + (volM.unit || '') + ' (' + volM.delta + ', ' + volM.src + ')') : '리테일 거래 집계만 공표')
      };
      g.tiles.push(t);
    });
    return g.tiles.length ? g : null;
  }

  function ensureHeat() {
    if (HM.ready) return true;
    HM.groups = [];
    var og = buildOfficeGroup(); if (og && og.tiles.length) HM.groups.push(og);
    var lg = buildLogisticsGroup(); if (lg && lg.tiles.length) HM.groups.push(lg);
    var rg = buildRetailGroup(); if (rg && rg.tiles.length) HM.groups.push(rg);
    HM.map = {};
    HM.groups.forEach(function (g) { g.tiles.forEach(function (t) { HM.map[t.key] = t; }); });
    HM.ready = HM.groups.length > 0;
    return HM.ready;
  }

  function fmtCellVal(metric, v) {
    if (v == null) return '—';
    if (metric === 'vac' || metric === 'cap') return fmt1(v);
    return fmtInt(v);
  }
  function metricUnit(metric) { return metricDef(metric).unitShort; }
  function heatScale() {
    var m = HM.metric, mn = Infinity, mx = -Infinity;
    HM.groups.forEach(function (g) {
      g.tiles.forEach(function (t) {
        var c = t.cells[m];
        if (c && c.v != null) { if (c.v < mn) mn = c.v; if (c.v > mx) mx = c.v; }
      });
    });
    if (!isFinite(mn)) return null;
    return { mn: mn, mx: mx };
  }
  function tileTitle(t) {
    if (t.gid === 'office') return '오피스 ' + (t.sub ? t.name + '(' + t.sub + ')' : t.name);
    if (t.gid === 'logistics') return '물류 ' + t.name + (t.sub ? ' (' + t.sub + ')' : '');
    return '리테일 ' + t.name;
  }
  function groupHasData(g, m) {
    for (var i = 0; i < g.tiles.length; i++) {
      var c = g.tiles[i].cells[m];
      if (c && c.v != null) return true;
    }
    return false;
  }
  function groupMeta(g, m) {
    if (!groupHasData(g, m)) {
      var d = metricDef(m);
      return g.id === 'office' ? ('5권역 · ' + d.label + ' 공표 없음') :
        (g.id === 'logistics' ? ('5권역 · 권역별 ' + d.label + ' 공표 없음') : ('6대 상권 · 상권별 ' + d.label + ' 공표 없음'));
    }
    if (g.id === 'office') {
      var base = m === 'cap' ? '2026 3Q · 딜브릿지 리서치 시장 집계'
        : (m === 'vol' ? '2026 누적(10월 포함) · 딜브릿지 리서치 거래 집계'
          : '2026 3Q · RSquare 945개 동(전체 오피스)');
      return '5권역 · ' + base + ' · 타일 크기 = 2026 거래금액 비례';
    }
    if (g.id === 'logistics') {
      return '5권역 · ' + (m === 'rent' ? '상온 명목임대료 2026 1H · RSQUARE' : '상온 공실률 2026 1H · RSQUARE') +
        ' · 타일 크기 동일(권역별 거래금액 미공표)';
    }
    return '6대 상권 · 2026 3Q 공실률 · 쿠시먼·CBRE · 타일 크기 동일(상권별 거래금액 미공표)';
  }

  function boardInner(scale) {
    var m = HM.metric;
    var h = '';
    HM.groups.forEach(function (g) {
      var hasD = groupHasData(g, m);
      h += '<div class="ht-group" data-ht-group="' + esc(g.id) + '">';
      h += '<div class="ht-ghead"><span class="ht-gname">' + g.icon + ' ' + esc(g.name) + '</span>' +
        '<span class="ht-gmeta">' + esc(groupMeta(g, m)) + '</span></div>';
      if (!hasD) {
        var firstCell = null;
        for (var i = 0; i < g.tiles.length; i++) { var cc = g.tiles[i].cells[m]; if (cc && cc.note) { firstCell = cc; break; } }
        h += '<div class="ht-none">' + esc(firstCell ? firstCell.note : '권역별 수치가 공표돼 있지 않습니다.') + '</div>';
      } else {
        var totW = 0;
        g.tiles.forEach(function (t) { totW += (t.weight || 1); });
        h += '<div class="ht-row">';
        g.tiles.forEach(function (t) {
          var c = t.cells[m];
          var v = c ? c.v : null;
          var share = totW ? ((t.weight || 1) / totW) : (1 / g.tiles.length);
          var cls = 'ht-tile' + (v == null ? ' is-nd' : '') + (share < 0.11 ? ' ht-sm' : '') + (HM.sel === t.key ? ' is-sel' : '');
          var bg = '';
          if (v != null && scale) {
            var span = scale.mx - scale.mn;
            var tt = span > 0 ? (v - scale.mn) / span : 0.5;
            bg = heatColor(m, tt);
          }
          var meta = c ? [c.asofLabel, c.badge].filter(Boolean).join(' · ') : '';
          var ttl = tileTitle(t) + ' · ' + metricDef(m).label + ' ' +
            (v != null ? fmtCellVal(m, v) + metricUnit(m) : '미확인') +
            (c && c.src ? ' — ' + c.src : '') + (c && c.asof ? ' (' + c.asof + ')' : '');
          h += '<button type="button" class="' + cls + '" data-hm-tile="' + esc(t.key) + '"' +
            ' style="--ht-w:' + (t.weight || 1) + (bg ? ';--ht-bg:' + bg : '') + '"' +
            ' title="' + esc(ttl) + '">' +
            '<span class="ht-r">' + esc(t.name) + '</span>' +
            '<span class="ht-v">' + (v != null ? esc(fmtCellVal(m, v)) + '<small>' + esc((c && c.unit) || metricUnit(m)) + '</small>' : '—') + '</span>' +
            '<span class="ht-m">' + esc(meta || (v == null ? '미확인' : '')) + '</span>' +
            '</button>';
        });
        h += '</div>';
      }
      h += '</div>';
    });
    return h;
  }

  function legendInner(scale) {
    if (!scale) return '';
    var def = metricDef(HM.metric);
    var lo = fmtCellVal(HM.metric, scale.mn), hi = fmtCellVal(HM.metric, scale.mx);
    return '<span class="ht-lg-t">색 = ' + esc(def.label) + ' 값 상대 위치</span>' +
      '<span class="ht-lg-grad" style="background:linear-gradient(90deg,' + PAL[HM.metric].join(',') + ')"></span>' +
      '<span class="ht-lg-n">' + esc(lo) + ' ~ ' + esc(hi) + ' ' + esc(def.unitShort) + '</span>' +
      '<span class="ht-lg-hint">' + esc(def.hint) + '</span>' +
      '<span class="ht-lg-note">타일 크기 = 2026 오피스 거래금액 비례(물류·리테일은 동일 크기) · 값이 없는 권역은 “—” · 모든 수치는 공개 자료의 확정값이며 추정값을 넣지 않습니다.</span>';
  }

  function detailHTML(key) {
    if (!key || !HM.map[key]) {
      return '<span class="htd-empty">타일 위에 마우스를 올리거나 눌러 주세요 — 출처 · 기준일 · 표본 · 등급을 여기에 표시합니다.</span>';
    }
    var t = HM.map[key], def = metricDef(HM.metric), c = t.cells[HM.metric];
    var head = '<div class="htd-h"><b>' + esc(tileTitle(t)) + ' · ' + esc(def.label) + '</b>';
    if (!c || c.v == null) {
      return head + '<span class="htd-v is-nd">— 미확인</span></div>' +
        (c && c.note ? '<div class="htd-note">' + esc(c.note) + '</div>' : '') +
        '<div class="htd-rows"><span><em>기준일</em>' + esc((c && c.asof) || '—') + '</span></div>';
    }
    var h = head + '<span class="htd-v">' + esc(fmtCellVal(HM.metric, c.v)) + ' ' + esc(c.unit || metricUnit(HM.metric)) + '</span>';
    if (c.qoq) h += '<span class="htd-q">' + esc(c.qoqLabel || '전분기 대비') + ' ' + esc(c.qoq) + '</span>';
    h += '</div>';
    h += '<div class="htd-rows">' +
      '<span><em>출처</em>' + esc(c.src || '—') + '</span>' +
      '<span><em>기준일</em>' + esc(c.asof || '—') + (c.asofLabel ? ' (' + esc(c.asofLabel) + ')' : '') + '</span>' +
      '<span><em>등급</em>' + esc(c.grade || '—') + '</span>' +
      (c.sample ? '<span><em>표본</em>' + esc(c.sample) + '</span>' : '') +
      '</div>';
    if (c.note) h += '<div class="htd-note">' + esc(c.note) + '</div>';
    return h;
  }

  function paintDetail(key) {
    var el = document.getElementById('hmDetail');
    if (!el) return;
    el.innerHTML = detailHTML(key);
  }
  function syncSelClass() {
    var host = document.getElementById('hcHeat');
    if (!host) return;
    var tiles = host.querySelectorAll('[data-hm-tile]');
    for (var i = 0; i < tiles.length; i++) {
      tiles[i].classList.toggle('is-sel', tiles[i].getAttribute('data-hm-tile') === HM.sel);
    }
  }
  function refreshHeat() {
    var box = document.getElementById('hmBoard');
    if (!box) return;
    var scale = heatScale();
    box.innerHTML = boardInner(scale);
    var lg = document.getElementById('hmLegend');
    if (lg) lg.innerHTML = legendInner(scale);
    var btns = document.querySelectorAll('#hcHeat [data-hm-metric]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-hm-metric') === HM.metric;
      btns[i].classList.toggle('is-on', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    paintDetail(HM.hover || HM.sel || '');
  }
  function setMetric(m) {
    if (!m || m === HM.metric) return;
    HM.metric = m;
    HM.hover = '';
    refreshHeat();
  }

  function heatHTML() {
    if (!ensureHeat()) return '';
    var scale = heatScale();
    var tabs = METRICS.map(function (d) {
      var on = d.id === HM.metric;
      return '<button type="button" class="ht-mbtn' + (on ? ' is-on' : '') + '" data-hm-metric="' + d.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(d.label) + '</button>';
    }).join('');
    return '<section class="home-card hc-heat" id="hcHeat" aria-label="시장 히트맵 — 권역 × 지표">' +
      '<div class="hc-head ht-head">' +
        '<h2>🌡️ 시장 히트맵 <span class="hc-tag">권역 × 지표</span></h2>' +
        '<span class="hc-hint">타일을 누르면 출처·기준일·표본·등급을 보여 줍니다 · 공개 자료의 확정값만 · 추정값 없음</span>' +
        '<div class="ht-mbtns" role="group" aria-label="히트맵 지표 전환">' + tabs + '</div>' +
      '</div>' +
      '<div class="ht-board" id="hmBoard">' + boardInner(scale) + '</div>' +
      '<div class="ht-lg" id="hmLegend">' + legendInner(scale) + '</div>' +
      '<div class="ht-detail" id="hmDetail" aria-live="polite">' + detailHTML(HM.sel) + '</div>' +
      '</section>';
  }

  function afterRender() {
    bindHeat();
    /* 렌더 직후 고정 선택 타일이 있으면 상세를 다시 채웁니다 */
    if (HM.sel) paintDetail(HM.sel);
  }

  function bindHeat() {
    if (document._hmBound) return;
    document._hmBound = 1;
    document.addEventListener('click', function (e) {
      if (!e.target || !e.target.closest) return;
      var mb = e.target.closest('#hcHeat [data-hm-metric]');
      if (mb) { e.preventDefault(); setMetric(mb.getAttribute('data-hm-metric')); return; }
      var tl = e.target.closest('#hcHeat [data-hm-tile]');
      if (tl) {
        var key = tl.getAttribute('data-hm-tile');
        HM.sel = (HM.sel === key) ? '' : key;
        syncSelClass();
        paintDetail(HM.hover || HM.sel || '');
      }
    });
    document.addEventListener('mouseover', function (e) {
      if (!e.target || !e.target.closest) return;
      var tl = e.target.closest('#hcHeat [data-hm-tile]');
      if (!tl) return;
      var key = tl.getAttribute('data-hm-tile');
      if (HM.hover === key) return;
      HM.hover = key;
      paintDetail(key);
    });
    document.addEventListener('mouseout', function (e) {
      if (!e.target || !e.target.closest) return;
      var tl = e.target.closest('#hcHeat [data-hm-tile]');
      if (!tl) return;
      if (e.relatedTarget && tl.contains(e.relatedTarget)) return;
      HM.hover = '';
      paintDetail(HM.sel || '');
    });
    document.addEventListener('focusin', function (e) {
      if (!e.target || !e.target.closest) return;
      var tl = e.target.closest('#hcHeat [data-hm-tile]');
      if (tl) paintDetail(tl.getAttribute('data-hm-tile'));
    });
  }

  /* =========================================================================
     ① 상단 마켓 티커 바 (#dbTicker)
     ========================================================================= */
  var TK = { items: [], collapsed: false, bound: false };

  function buildTickerItems() {
    var out = [];
    var R = rep();
    var rsq = (window.NAI_RENT_2026Q3 && window.NAI_RENT_2026Q3.rsquare) || null;
    var seoul = (rsq && rsq['서울 전체'] && rsq['서울 전체']['전체']) ? rsq['서울 전체']['전체'] : null;

    /* 1) 오피스 공실·임대료 (서울 전체) — RSquare 2026 Q3 */
    if (seoul) {
      out.push({
        icon: '📊', k: '오피스 공실(서울)', v: fmt1(seoul.vac) + '%', as: 'RSquare 2026 Q3',
        title: '서울 오피스 공실률 ' + fmt1(seoul.vac) + '% — RSquare 2026 Q3 오피스 마켓리포트(945개 동, 전체 오피스). 누르면 홈 히트맵 공실률로 이동',
        act: { t: 'heat', m: 'vac' }
      });
      out.push({
        icon: '📊', k: '오피스 임대료(서울)', v: fmtInt(seoul.rent) + '원/평', as: 'RSquare 2026 Q3',
        title: '서울 오피스 명목임대료 ' + fmtInt(seoul.rent) + '원/평·월 — RSquare 2026 Q3 (945개 동, 임대면적 평, 렌트프리 제외). 누르면 홈 히트맵 임대료로 이동',
        act: { t: 'heat', m: 'rent' }
      });
    }

    /* 2) 오피스 Cap Rate (서울 전체) — 딜브릿지 리서치 2026 3Q */
    var capS = dashSeries('office', 'cap');
    var sc = capS ? seriesLatest(capS, '서울 전체') : null;
    if (sc && sc.v != null) {
      var dcap = sc.prevV != null ? (sc.v - sc.prevV) : null;
      out.push({
        icon: '📈', k: '오피스 Cap(서울)', v: fmt1(sc.v) + '%',
        d: dcap == null ? '' : ((dcap > 0 ? '▲ ' : dcap < 0 ? '▼ ' : '') + Math.abs(dcap).toFixed(2) + '%p'),
        dir: dcap > 0 ? 'up' : (dcap < 0 ? 'dn' : ''),
        as: '딜브릿지 2026 3Q',
        title: '서울 오피스 Cap Rate ' + fmt1(sc.v) + '% (' + (sc.label || '') + ') — ' + (capS.src || '') + '. 직전 분기 ' + (sc.prevV != null ? fmt1(sc.prevV) + '%' : '—') + '. 누르면 홈 히트맵 Cap Rate로 이동',
        act: { t: 'heat', m: 'cap' }
      });
    }

    /* 3) 국고채 5년 · Cap 스프레드 — 2026 3Q 통합 리포트 거시 표 */
    if (R && R.macro && R.macro.rows) {
      var g5 = repRowByLabel(R.macro.rows, '국고채 5년');
      var sp = repRowByLabel(R.macro.rows, '스프레드');
      if (g5 && g5.q3 && g5.q3 !== '—') {
        out.push({
          icon: '🏦', k: '국고5년', v: g5.q3 + '%',
          d: sp && sp.q3 && sp.q3 !== '—' ? 'Cap−국고5년 ' + sp.q3 + '%p' : '',
          as: '2026 3Q',
          title: '국고채 5년 ' + g5.q3 + '% · Cap−국고5년 스프레드 ' + (sp ? sp.q3 : '—') + '%p — 2026 3Q 통합 마켓 리포트 거시 표(딜브릿지 리서치). 누르면 리포트',
          act: { t: 'report', s: 'office' }
        });
      }
    }

    /* 4) 3Q 통합 리포트의 섹터 지표 (물류·호텔·오피스 거래·리테일) */
    var m = repMetric('logistics', '수도권 공실률');
    if (m) out.push({
      icon: '🚚', k: '물류 공실(수도권)', v: m.value + m.unit, d: m.delta, as: m.src + ' 2026 3Q',
      title: '물류센터 수도권 공실률 ' + m.value + m.unit + ' — ' + m.src + ' (' + m.as_of + ') · ' + m.delta + '. 누르면 홈 히트맵 공실률로 이동',
      act: { t: 'heat', m: 'vac' }
    });
    m = repMetric('logistics', 'Cap Rate');
    if (m) out.push({
      icon: '🚚', k: '물류 Cap', v: m.value + m.unit, d: m.delta, as: m.src + ' 2026 3Q',
      title: '물류센터 Cap Rate ' + m.value + m.unit + ' — ' + m.src + ' (' + m.as_of + ') · ' + m.delta + '. 누르면 3Q 리포트 물류 섹션',
      act: { t: 'report', s: 'logistics' }
    });
    var occ = repMetric('hotel', '서울 OCC');
    var adr = repMetric('hotel', '서울 ADR');
    if (occ) out.push({
      icon: '🏨', k: '호텔 OCC(서울)', v: occ.value + occ.unit, d: adr ? 'ADR ' + adr.value + adr.unit : '', as: '2025 CoStar·CBRE',
      title: '서울 호텔 OCC ' + occ.value + occ.unit + ' · ADR ' + (adr ? adr.value + adr.unit : '—') + ' — CoStar·CBRE 2025 (' + occ.as_of + '). 누르면 3Q 리포트 호텔 섹션',
      act: { t: 'report', s: 'hotel' }
    });
    m = repMetric('office', '2026 거래금액');
    if (m) out.push({
      icon: '🏢', k: '오피스 거래 2026', v: m.value + (m.unit || ''), d: m.delta, as: '2026-10-31',
      title: '2026년 서울 오피스 거래 ' + m.value + m.unit + ' — ' + m.delta + ' · ' + m.src + ' (' + m.as_of + '). 누르면 홈 히트맵 거래금액으로 이동',
      act: { t: 'heat', m: 'vol' }
    });
    m = repMetric('retail', '6대 상권 공실률');
    if (m) out.push({
      icon: '🛍️', k: '리테일 6대상권 공실', v: m.value + m.unit, d: m.delta, as: '쿠시먼 2026 3Q',
      title: '서울 6대 가두상권 공실률 ' + m.value + m.unit + ' — ' + m.src + ' (' + m.as_of + ') · ' + m.delta + '. 누르면 홈 히트맵 공실률로 이동',
      act: { t: 'heat', m: 'vac' }
    });

    /* 5) 상장리츠(K-REITS) — 2026-12-18 장마감 */
    var RQ = window.NAI_REITS_QUOTES;
    if (RQ && RQ.list && RQ.list.length) {
      var rl = RQ.list.slice().sort(function (a, b) { return (b.marketCapEok || 0) - (a.marketCapEok || 0); });
      rl.slice(0, 5).forEach(function (q) {
        var cp = Number(q.changePct) || 0;
        out.push({
          icon: '🏷️', k: q.name, v: fmtInt(q.price),
          d: cp === 0 ? '0.00%' : (cp > 0 ? '▲' : '▼') + Math.abs(cp).toFixed(2) + '%',
          dir: cp > 0 ? 'up' : (cp < 0 ? 'dn' : ''),
          as: '12-18 종가',
          title: q.name + ' ' + fmtInt(q.price) + '원 ' + (cp >= 0 ? '+' : '') + cp.toFixed(2) + '% — 네이버 금융 시세(K-REITS) 2026-12-18 장마감 · 시가총액 ' + fmtInt(q.marketCapEok) + '억원 · 배당수익률 ' + q.divYieldPct + '%. 누르면 리츠 주가 현황',
          act: { t: 'reit', code: q.code }
        });
      });
    }

    /* 6) 최근 자문사 딜 — advisordata.js (asOf 2026-12-29) */
    var AD = window.NAI_ADVISOR_DATA;
    if (AD && AD.deals && AD.deals.length) {
      var stageShort = {}, advBy = {}, dealById = {};
      (AD.stageDefs || []).forEach(function (s) { stageShort[s.id] = s.short || s.label; });
      (AD.advisors || []).forEach(function (a) { advBy[a.id] = a; });
      AD.deals.forEach(function (d) { dealById[d.id] = d; });
      var picks = [
        ['ktwin', '케이트윈타워'], ['state-tower', '스테이트타워 남산'], ['glad-yeouido', '여의도 글래드'],
        ['concordian-gwanghwamun', '광화문 콘코디언'], ['renesq', '르네스퀘어']
      ];
      picks.forEach(function (p) {
        var d = dealById[p[0]];
        if (!d) return;
        var advTxt = (d.advisors || []).map(function (id) { return advBy[id] ? (advBy[id].short || advBy[id].name) : id; }).join('·');
        var stTxt = stageShort[d.stage] || d.stage || '';
        out.push({
          icon: '🧾', k: p[1], v: fmtEok(d.val) || '—',
          d: stTxt + (advTxt ? ' · ' + advTxt : ''),
          as: d.asOf ? String(d.asOf).slice(5) : '',
          title: '자문사 딜 · ' + (d.name || p[1]) + ' — ' + stTxt + (d.price ? ' · ' + d.price : '') + (d.asOf ? ' (' + d.asOf + ' 기준)' : '') + '. 누르면 자문사 딜 현황으로 이동',
          act: { t: 'deal', id: d.id }
        });
      });
    }

    /* 7) 최신 거래 요약 — 공개 거래사례(마이티빌딩, 2026-12-10 매각 완료) */
    var comps = window.OAAB_MKT_DASH && window.OAAB_MKT_DASH.sectors && window.OAAB_MKT_DASH.sectors.retail && window.OAAB_MKT_DASH.sectors.retail.comps;
    if (comps && comps.length) {
      var mt = null;
      for (var i = 0; i < comps.length; i++) if (String(comps[i].name || '').indexOf('마이티빌딩') >= 0) { mt = comps[i]; break; }
      if (mt) out.push({
        icon: '🤝', k: '마이티빌딩(명동)', v: fmtEok(mt.price), d: '매각 완료 · 2026-12-10', as: 'SPI·세빌스',
        title: mt.name + ' — ' + fmtEok(mt.price) + ' · ' + (mt.status || '') + ' · ' + (mt.date || '') + ' · ' + (mt.src || '') + '. 누르면 3Q 리포트 리테일 섹션',
        act: { t: 'report', s: 'retail' }
      });
    }

    return out;
  }

  function tickerSeqHTML(items, noTab) {
    return items.map(function (it, i) {
      return '<button type="button" class="tk-item" data-tk="' + i + '"' + (noTab ? ' tabindex="-1"' : '') +
        ' title="' + esc(it.title || '') + '">' +
        '<span class="tk-i" aria-hidden="true">' + (it.icon || '·') + '</span>' +
        '<span class="tk-k">' + esc(it.k) + '</span>' +
        '<b class="tk-v">' + esc(it.v) + '</b>' +
        (it.d ? '<span class="tk-d' + (it.dir ? ' tk-' + it.dir : '') + '">' + esc(it.d) + '</span>' : '') +
        (it.as ? '<span class="tk-as">' + esc(it.as) + '</span>' : '') +
        '</button>';
    }).join('');
  }

  function setMarquee() {
    var track = document.getElementById('dbTickerTrack');
    if (!track) return;
    var seq = track.querySelector('.tk-seq');
    if (!seq) return;
    var w = seq.getBoundingClientRect().width || 0;
    if (w < 60) return;   /* 접힘 상태 등 — 측정 불가 */
    var dur = Math.max(26, Math.round(w / 52));
    track.style.animationDuration = dur + 's';
  }

  function applyTicker() {
    document.body.classList.toggle('tk-on', !!TK.items.length);
    document.body.classList.toggle('tk-collapsed', !!TK.collapsed);
    var btn = document.getElementById('dbTickerToggle');
    if (btn) {
      btn.setAttribute('aria-expanded', String(!TK.collapsed));
      btn.textContent = TK.collapsed ? '▸ 시장 시세 펼치기' : '접기 ▴';
      btn.title = TK.collapsed ? '시장 티커 바 펼치기' : '시장 티커 바 접기 (접힘 상태는 이 기기에 저장됩니다)';
    }
  }

  function toast(msg) {
    if (window.naiToast) { try { window.naiToast(msg, true); return; } catch (e) { /* noop */ } }
  }

  function goHeat(m) {
    var hv = document.getElementById('homeView');
    if (hv && hv.classList.contains('hidden') && window.naiShowView) { try { window.naiShowView('home'); } catch (e) { /* noop */ } }
    if (m && m !== HM.metric) { HM.metric = m; HM.hover = ''; }
    var el = document.getElementById('hcHeat');
    if (!el) return;
    refreshHeat();
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e2) { try { el.scrollIntoView(); } catch (e3) { /* noop */ } }
  }

  function tickerAct(act) {
    if (!act) return;
    if (act.t === 'heat') { goHeat(act.m); return; }
    if (act.t === 'report') { if (window.NAI_REPORT && window.NAI_REPORT.open) { try { window.NAI_REPORT.open(act.s); } catch (e) { /* noop */ } } return; }
    if (act.t === 'reit') { if (window.NAI_PC20Y && window.NAI_PC20Y.openReitsTab) { try { window.NAI_PC20Y.openReitsTab(act.code); } catch (e) { /* noop */ } } return; }
    if (act.t === 'deal') {
      var can = true;
      try { if (window.naiMap && window.naiMap.canView) can = window.naiMap.canView('advise'); } catch (e) { can = true; }
      if (!can) { toast('자문사 딜 현황은 사용 제한 화면입니다 — 회원 접속 후 열립니다.'); return; }
      if (window.naiShowView) { try { window.naiShowView('advise'); } catch (e2) { /* noop */ } }
      setTimeout(function () {
        if (window.NAI_ADVISE && window.NAI_ADVISE.focus) { try { window.NAI_ADVISE.focus(act.id); } catch (e3) { /* noop */ } }
      }, 200);
      return;
    }
    if (act.t === 'view') { if (window.naiShowView) { try { window.naiShowView(act.v); } catch (e4) { /* noop */ } } }
  }

  function bindTicker() {
    var el = document.getElementById('dbTicker');
    if (!el || TK.bound) return;
    TK.bound = true;
    el.addEventListener('click', function (e) {
      if (!e.target || !e.target.closest) return;
      var tg = e.target.closest('#dbTickerToggle');
      if (tg) {
        TK.collapsed = !TK.collapsed;
        try { localStorage.setItem(STORE_KEY, TK.collapsed ? '1' : '0'); } catch (e2) { /* noop */ }
        applyTicker();
        setMarquee();
        return;
      }
      var it = e.target.closest('.tk-item');
      if (!it) return;
      var item = TK.items[Number(it.getAttribute('data-tk'))];
      if (item) tickerAct(item.act);
    });
  }

  function initTicker() {
    if (!document.getElementById('dbTicker')) return;
    var items = buildTickerItems();
    if (!items.length) return;
    TK.items = items;
    var track = document.getElementById('dbTickerTrack');
    if (track) {
      track.innerHTML = '<div class="tk-seq">' + tickerSeqHTML(items, false) + '</div>' +
        '<div class="tk-seq" aria-hidden="true">' + tickerSeqHTML(items, true) + '</div>';
    }
    var collapsed = false;
    try { collapsed = localStorage.getItem(STORE_KEY) === '1'; } catch (e) { /* noop */ }
    TK.collapsed = collapsed;
    applyTicker();
    setMarquee();
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      try { document.fonts.ready.then(function () { setMarquee(); }); } catch (e2) { /* noop */ }
    }
    window.addEventListener('resize', debounce(setMarquee, 350));
    bindTicker();
  }

  /* ───────────────────────────── 부팅 ───────────────────────────── */
  function init() {
    bindHeat();
    initTicker();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.MarketTerminal = {
    heatHTML: heatHTML,
    afterRender: afterRender,
    setMetric: setMetric,
    state: function () { return { metric: HM.metric, sel: HM.sel, tickerItems: TK.items.length, collapsed: TK.collapsed }; }
  };
})();
