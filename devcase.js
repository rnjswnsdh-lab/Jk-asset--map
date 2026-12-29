/* =============================================================================
   딜브릿지 (DealBridge) — devcase.js   (2026-12-10)
   개발 사업수지 (IRR · 역산 매입가 · 가격 민감도) — 개략설계와 한 고리로 연결
   -----------------------------------------------------------------------------
   고친 문제 (준오님 지적, 2026-12-10)
     ① 물건 → 개략설계에서 넘어온 대지면적·용도지역·개발유형이 사업수지로 이어지지 않던 것
     ② 사업수지에 공사비가 아예 없어 IRR이 40%대 비현실 값이 나오던 것
     ③ 매입가가 '미확인'으로만 뜨고 입력칸이 없던 것 / 오피스에서 1,000억이 하드코딩되던 것
     ④ 투자자 목표 수익률로 '최대 지불 가능 토지가'를 역산해 주지 않던 것

   계산 구조 (모두 '억원' 기준, 연 단위 현금흐름)
     대지면적(평) → 용적률·기부채납 → 지상·지하 연면적
     총사업비 = 토지 매입가 + 취득 부대비용 + 공사비(단가×연면적) + 설계·감리·인허가 + 예비비
     수입     = 유형별 (임대: 평당 임대료×임대면적×공실 / 호텔: 객실×OCC×ADR / 분양: 분양가×면적)
     NOI      = 수입 − 운영비(호텔은 실당 운영비·PM/FM 원문 구조)
     IRR      = 사업 IRR(무차입) / 레버리지 IRR(단순 원금만기 모델)
     역산 매입가 = 사업 IRR 이 목표 수익률이 되는 토지가 (이분법)
     민감도   = 매입가 ±20% 구간별 IRR·순이익

   가정치 원칙
     · 값마다 등급(확정/실측/추정(근거)/미확인)과 출처·기준시점을 붙입니다.
     · 시장값은 준오님이 올려 둔 자료에서 그대로 끌어옵니다 —
         임대료·공실·Cap  : OAAB 마켓 대시보드(딜브릿지 리서치 Market Data 261029, Rsquare 물류 DB 25.4Q)
         호텔 OCC·ADR     : 호텔업 운영현황 2015~2024(서울)
         공사비 단가      : valuation.js 밸류애드 전략 주석의 도급 단가(업무·숙박·아파트·물류 Newmark 1H26)
         호텔 운영비 구조 : valsec.js 호텔 엔진 원문(와이즈파크 컨버전 모델 2026-03)
         목표 수익률      : valuation.js VA_PROFILE (코어 앤 코어플러스 10.0 · 밸류애드 12.0 · 오퍼튜닉 18.0 — 2026-12-28 운영 기준)
     · 출처가 없으면 0(미입력)으로 두고 IRR을 내지 않습니다 — 근거 없는 숫자를 만들지 않습니다.
     · 등기·소유자·지분·권리관계는 계산 입력이 아닙니다(참고 표시만, 미확인이어도 산출은 그대로).
   공개 API: window.NAI_DEVCASE.open({asset, inp}) · .close() · .calc(x) · .state
   ========================================================================== */
(function () {
  'use strict';

  var PY = 3.305785;
  var STORE_KEY = ((window.NAI_MAP_CONFIG || {}).STORAGE_PREFIX || 'nai-map') + ':devcase:v1';

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function txt(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function num(v, d) { var n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : (d || 0); }
  function n0(v) { return isFinite(v) ? Math.round(v).toLocaleString('ko-KR') : '—'; }
  function n1(v) { return isFinite(v) ? (Math.round(v * 10) / 10).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) : '—'; }
  function n2(v) { return isFinite(v) ? (Math.round(v * 100) / 100).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : '—'; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function toast(msg, isErr) {
    if (window.naiToast) { try { window.naiToast(msg, isErr); return; } catch (e) { /* noop */ } }
    var el = $('#toast'); if (!el) return;
    el.textContent = msg; el.className = 'toast' + (isErr ? ' err' : '');
    setTimeout(function () { el.classList.add('hidden'); }, 3200);
  }

  /* ─────────────── 1. 준오님 자료에서 시장값 읽기 ───────────────
     OAAB 마켓 대시보드에 실린 원본 계열을 그대로 씁니다(값을 새로 만들지 않습니다). */
  function md(sec, key, keyName) {
    var D = window.OAAB_MKT_DASH;
    if (!D || !D.sectors || !D.sectors[sec]) return null;
    var arr = D.sectors[sec].series || [], ser = null;
    for (var i = 0; i < arr.length; i++) if (arr[i].key === key) ser = arr[i];
    if (!ser) return null;
    var names = ser.keys || ser.labels || [];
    var idx = 0;
    if (keyName) { var j = names.indexOf(keyName); if (j >= 0) idx = j; }
    var vals = (ser.values || [])[idx] || [];
    var last = null, lastLabel = '';
    for (var v = vals.length - 1; v >= 0; v--) {
      if (vals[v] !== null && vals[v] !== undefined && isFinite(vals[v])) { last = vals[v]; lastLabel = names[v] || ''; break; }
    }
    if (last === null) return null;
    return {
      v: last, at: lastLabel, asOf: ser.asOf || '', grade: ser.grade || '확정(원본)',
      unit: ser.unit || '', src: ser.src || '', label: ser.label || key, keyName: keyName || names[idx] || ''
    };
  }
  function mktAsOf(sec, key) {
    var D = window.OAAB_MKT_DASH;
    if (!D || !D.sectors || !D.sectors[sec]) return '';
    var arr = D.sectors[sec].series || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].key === key) return arr[i].asOf || '';
    return '';
  }
  function mktSrc(sec, key) {
    var D = window.OAAB_MKT_DASH;
    if (!D || !D.sectors || !D.sectors[sec]) return '';
    var arr = D.sectors[sec].series || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].key === key) return arr[i].src || '';
    return '';
  }

  /* 권역 키 — 물건 주소·권역 문자열을 마켓 대시보드 키로 옮깁니다 */
  function regionKey(asset) {
    var s = String((asset && (asset.region || '')) + ' ' + (asset && asset.address || ''));
    if (/강남|서초|GBD/.test(s)) return 'GBD';
    if (/여의도|영등포|YBD/.test(s)) return 'YBD';
    if (/중구|종로|CBD/.test(s)) return 'CBD';
    if (/판교|분당|BBD/.test(s)) return 'BBD';
    return '서울 전체';
  }

  /* ─────────────── 2. 유형 정의 ───────────────
     공사비 단가 출처: valuation.js VA_STRAT 주석(① 업무시설 도급 1,030만원/평 2024+ 계약 중앙값
     ② 숙박시설 801만원/평 ③ 아파트 713만원/평 ④ 물류 상온 450~600·저온 700~1,000 Newmark 1H26).
     DC·리테일은 출처가 없어 0(미입력)으로 두고, 단가를 넣기 전에는 IRR을 내지 않습니다. */
  var TYPES = {
    hotel: {
      n: '호텔', icon: '🏨', rev: 'hotel', build: 801,
      buildSrc: '숙박시설 도급 801만원/평 — valuation.js 밸류애드 전략 주석', buildGrade: '추정(근거)'
    },
    office: {
      n: '오피스', icon: '🏢', rev: 'rent', build: 1030,
      buildSrc: '업무시설 도급 1,030만원/평(2024+ 계약 중앙값) — valuation.js 밸류애드 전략 주석', buildGrade: '추정(근거)'
    },
    logistics: {
      n: '물류센터', icon: '🚚', rev: 'rent', build: 525,
      buildSrc: '물류센터 상온 450~600만원/평 중앙값 — Newmark 1H26(valuation.js 주석)', buildGrade: '추정(근거)'
    },
    dc: {
      n: '데이터센터', icon: '🖥️', rev: 'rent', build: 0,
      buildSrc: '출처 없음 — 시공사 견적·실적 단가를 직접 입력하세요', buildGrade: '미확인'
    },
    retail: {
      n: '리테일', icon: '🛍️', rev: 'rent', build: 0,
      buildSrc: '출처 없음 — 시공사 견적·실적 단가를 직접 입력하세요', buildGrade: '미확인'
    },
    mixed: {
      n: '주거복합', icon: '🏙️', rev: 'sale', build: 713,
      buildSrc: '아파트 도급 713만원/평 — valuation.js 밸류애드 전략 주석', buildGrade: '추정(근거)'
    }
  };
  var TYPE_ORDER = ['hotel', 'office', 'logistics', 'dc', 'retail', 'mixed'];
  /* 평당 공사비 출처·등급 — 도면(DXF) 파이프라인 견적이 들어오면(_buildFromDxf) 그 출처를 우선 표시 (2026-12-29) */
  function buildInfo(x, T) {
    T = T || TYPES[(x && x.use)] || TYPES.office;
    if (x && x._buildFromDxf && x._buildSrc) return { src: x._buildSrc, grade: x._buildGrade || '추정(근거)' };
    return { src: T.buildSrc, grade: T.buildGrade };
  }

  /* ═══════════════ 🖥 DC 전환 사업수지 (2026-12-18) ═══════════════
     개략 가설계 → 데이터센터 → [📊 사업수지] 로 들어오거나, DC 후보지 상세의
     [🖥 DC 전환 사업수지] 로 열면 이 모델을 쓴다. 계산은 valuation.js 의 NAI_DCFEAS
     (참조 구현 mini-apps/dc-feasibility 의 calc/irrOf 그대로) 하나로 모은다.
     핵심 변수는 평당 매입가. 면적·MW·건설비·임대료를 바꿔 부지별로 반복 사용한다. */
  function dcEngine() { return window.NAI_DCFEAS || null; }
  function dcDefaults(asset, siteM2) {
    var E = dcEngine();
    var D = (E && E.DEFAULTS) || { land: 6779, landp: 249, mw: 20, ppmw: 290, bld: 1100, fee: 8, rent: 34, vac: 5, opex: 20, cap: 6, yrs: 2, tgt: 15 };
    var d = {};
    for (var k in D) if (Object.prototype.hasOwnProperty.call(D, k)) d[k] = D[k];
    var sitePy = num(siteM2) / PY;
    if (sitePy > 50) d.land = Math.round(sitePy * 10) / 10;
    /* 평당 매입가 — 물건·레코드의 '평당 N만원' 또는 가격(억) ÷ 대지평 */
    var s = String((asset && (asset.price_info || '')) || '') + ' ' + String((asset && asset.notes) || '');
    var m = s.match(/평당\s*([\d,]+(?:\.\d+)?)\s*만원/);
    if (m) d.landp = num(String(m[1]).replace(/,/g, ''));
    else {
      var la = landFromAsset(asset);
      if (la.v > 0 && sitePy > 0) d.landp = Math.round(la.v * 1e4 / sitePy * 10) / 10;
    }
    var wm = String((asset && ((asset.name || '') + ' ' + (asset.scale_info || '') + ' ' + (asset.notes || ''))) || '').match(/(\d+(?:\.\d+)?)\s*MW/i);
    if (wm) d.mw = Math.max(1, Math.round(num(wm[1])));
    return d;
  }
  function dcField(label, key, val, unit, step) {
    return '<div class="dc-f"><label for="dcf_' + key + '">' + esc(label) + '</label><div class="dc-fw">' +
      '<input id="dcf_' + key + '" data-dcf="' + key + '" type="number" step="' + step + '" value="' + esc(val) + '">' +
      '<span class="dc-u">' + esc(unit) + '</span></div></div>';
  }
  function dcAreaLine(v) {
    var E = dcEngine();
    if (!E) return '';
    var r = E.calc(v);
    return '연면적 <b>' + n0(r.areaPy) + '평</b> (' + n0(v.mw) + 'MW × ' + n0(v.ppmw) + '평/MW) · 토지비 <b>' + n1(r.land) + '억</b> (' + n0(v.land) + '평 × ' + n0(v.landp) + '만원/평)';
  }
  function dcInputsHtml() {
    var x = S.x;
    var v = x.dc || (x.dc = dcDefaults(S.asset, x.siteM2));
    var E = dcEngine();
    var pr = (E && E.PRESETS) || {};
    var h = '';
    h += '<section class="dc-grp"><h4>DC 전환 조건 <span class="dc-grp-s">평당 매입가가 핵심 변수</span></h4>';
    h += '<p class="dc-ctx2">대지면적·평당 매입가·개발 규모(MW)를 바꾸면 사업성이 바로 다시 계산됩니다. 부지별로 바꿔 반복 사용하세요. 수치는 가정치 기준 추정입니다.</p>';
    h += '<div class="dc-chips">' + Object.keys(pr).map(function (k) {
      return '<button type="button" class="dc-chip sm" data-dcpreset="' + k + '">' + esc(pr[k].name) + '</button>';
    }).join('') + '</div>';
    h += '<div class="dc-grid2">' + dcField('대지면적', 'land', v.land, '평', 10) + dcField('평당 매입가', 'landp', v.landp, '만원/평', 1) + '</div>';
    h += '<div class="dc-grid2">' + dcField('개발 규모(MW, IT)', 'mw', v.mw, 'MW', 1) + dcField('1MW당 연면적', 'ppmw', v.ppmw, '평/MW', 10) + '</div>';
    h += '<div class="dc-ro" id="dcAreaLine">' + dcAreaLine(v) + '</div></section>';
    h += '<section class="dc-grp"><h4>사업비 · 수입 가정</h4>';
    h += '<div class="dc-grid2">' + dcField('평당 건설비', 'bld', v.bld, '만원/평', 50) + dcField('인입·인허가·부대비', 'fee', v.fee, '%', 1) + '</div>';
    h += '<div class="dc-grid2">' + dcField('평당 월 임대료', 'rent', v.rent, '만원/평·월', 1) + dcField('공실률', 'vac', v.vac, '%', 1) + '</div>';
    h += '<div class="dc-grid2">' + dcField('운영비(임대수입 대비)', 'opex', v.opex, '%', 1) + dcField('Cap', 'cap', v.cap, '%', 0.25) + '</div>';
    h += '<div class="dc-grid2">' + dcField('공사기간', 'yrs', v.yrs, '년', 1) + dcField('목표 마진', 'tgt', v.tgt, '%', 5) + '</div>';
    h += '</section>';
    return h;
  }
  function dcAssumptions(v, r) {
    var rows = [];
    function push(k, val, src, asOf, grade) { rows.push({ k: k, v: val, src: src, asOf: asOf || '', grade: grade || '미확인' }); }
    push('대지면적', n0(v.land) + '평', S.asset ? '물건·후보지 레코드' : '직접 입력', '2026-12-18', S.asset ? '확정(시트)' : '미확인');
    push('평당 매입가', n0(v.landp) + '만원/평', '직접 입력 — 부지별 핵심 변수(매도 희망가·실거래로 보정)', '2026-12-18', '추정(근거)');
    push('개발 규모', n1(v.mw) + 'MW(IT) × ' + n0(v.ppmw) + '평/MW = ' + n0(r.areaPy) + '평', '1MW당 연면적 기본 290평/MW', '2026-12-18', '추정(근거)');
    push('평당 건설비', n0(v.bld) + '만원/평', '셸+MEP 가정 — 시공사 견적 필요', '2026-12-18', '추정(근거)');
    push('인입·인허가·부대비', n1(v.fee) + '% (건설비 대비)', '가정 — 전력 인입·인허가 실비로 보정', '2026-12-18', '추정(근거)');
    push('평당 월 임대료', n1(v.rent) + '만원/평·월', '상면 기준 가정 — 앵커 임차 조건으로 보정', '2026-12-18', '추정(근거)');
    push('공실률', n1(v.vac) + '%', '가정', '2026-12-18', '추정(근거)');
    push('운영비', n1(v.opex) + '% (임대수입 대비)', '가정', '2026-12-18', '추정(근거)');
    push('Cap', n1(v.cap) + '%', '환원수익률 가정', '2026-12-18', '추정(근거)');
    push('공사기간', n1(v.yrs) + '년', '연 단위 단일 트랜치', '2026-12-18', '추정(근거)');
    push('목표 마진', n1(v.tgt) + '%', '허용지가 역산 기준', '2026-12-18', '추정(근거)');
    return rows;
  }

  /* 목표 수익률 — valuation.js VA_PROFILE 과 같은 기준(2026-12-28 3프로필 통일: 10.0 · 12.0 · 18.0 — 코어 앤 코어플러스 10.0%·CoC 6.0% 갱신) */
  var PROFILES = [
    { k: '코어 앤 코어플러스', irr: 10.0, desc: '운영 기준 — Core/Core+ 레버드 IRR 10.0% · CoC 6.0% (2026-12-28)' },
    { k: '밸류애드', irr: 12.0, desc: '운영 기준 12% — 리모델링·컨버전·개발' },
    { k: '오퍼튜닉', irr: 18.0, desc: '운영 기준 18% — 개발·용도변경·재구조화' }
  ];

  /* 호텔 운영비 구조 — valsec.js 호텔 엔진 원문(와이즈파크 컨버전 모델 2026-03) */
  var HOTEL_OPEX = {
    perRoom: { staff: 72, house: 142, util: 201, cons: 75, comm: 12, repair: 141, etc: 35 }, // 만원/실·년
    ota: 5.4, mgmt: 1.0, fbCost: 6.2,   // 객실매출 대비 %
    b_pm: 350, b_fm: 2800, b_repair: 1000, // 원/평·월
    b_ins: 0.16, b_tax: 2.0            // 억/년
  };

  /* ─────────────── 3. 상태 ─────────────── */
  var S = {
    open: false, asset: null, d: null, x: null, out: null,
    err: '', autoLand: true, tab: 'sum'
  };

  function canUse() {
    var nm = window.naiMap;
    if (nm && typeof nm.canView === 'function') { try { return !!nm.canView('valuation'); } catch (e) { return false; } }
    if (nm && typeof nm.role === 'function') {
      try { var r = nm.role(); return !(r === 'external' || r === 'guest'); } catch (e2) { return false; }
    }
    return false;
  }

  function loadSaved() {
    try { var o = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); return o && o.x ? o : null; } catch (e) { return null; }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ x: S.x, autoLand: S.autoLand })); } catch (e) { /* noop */ }
  }

  /* ─────────────── 4. 기본 입력 ───────────────
     물건·개략설계에서 온 값은 그대로, 시장값은 준오님 자료에서, 나머지는 0(미입력). */
  /* 개략설계를 거치지 않고 물건 상세에서 바로 열 때 — 물건의 대지면적·용도지역·개발유형을 그대로 씁니다 */
  function massInpFromAsset(asset) {
    if (!window.NAI_MASS || !asset) return {};
    var ar = NAI_MASS.areaPy ? NAI_MASS.areaPy(asset) : 0;
    var z = NAI_MASS.guessZone ? NAI_MASS.guessZone(asset) : '';
    var u = NAI_MASS.guessUse ? NAI_MASS.guessUse(asset) : '';
    var o = { use: u || 'office' };
    if (ar > 50) o.siteM2 = ar * PY;
    if (z) {
      o.zone = z;
      /* 용도지역의 법정 상한을 그대로 (개략설계와 같은 규칙) */
      var zs = (NAI_MASS.zones || []);
      for (var i = 0; i < zs.length; i++) {
        if (zs[i].k === z) { o.bcr = zs[i].bcr; o.far = zs[i].far; }
      }
    }
    /* 지구단위계획·조례 허용(NAI_FAR, 2026-12-24) — 법정 상한 대신 허용 용적률·건폐율을 씁니다 (2026-12-28) */
    var fd = (window.NAI_FAR && window.NAI_FAR.items && window.NAI_FAR.items[asset.id]) || null;
    if (fd) {
      if (Number(fd.bcr) > 0) o.bcr = Number(fd.bcr);
      if (o.use === 'hotel' && Number(fd.hotelFar) > 0) o.far = Number(fd.hotelFar);
      else if (Number(fd.officeFar) > 0) o.far = Number(fd.officeFar);
      if (fd.bld && Number(fd.bld.siteM2) > 0 && !(o.siteM2 > 0)) o.siteM2 = Number(fd.bld.siteM2);
      o._farSrc = [fd.officeBasis || '', fd.gosiNo ? ('고시 ' + fd.gosiNo) : '', fd.gosiStatus || ''].filter(Boolean).join(' · ');
      o._districts = (fd.districts || []).join(' · ');
    }
    return o;
  }

  function baseInput(asset, massInp, massCalc) {
    if (!massInp && asset) massInp = massInpFromAsset(asset);
    var d = massCalc || (window.NAI_MASS ? window.NAI_MASS.calc(massInp || {}) : null);
    var use = (massInp && massInp.use) || 'office';
    var T = TYPES[use] || TYPES.office;
    var EFF = { office: 65, hotel: 62, logistics: 92, dc: 85, retail: 78, mixed: 68 };
    var rk = regionKey(asset);
    var temp = '상온';
    var out = {
      assetId: (asset && asset.id) || '',
      use: use, temp: temp, hotelGrade: (massInp && massInp.hotelGrade) || '4',
      siteM2: (d && d.siteM2) || 0, zone: (massInp && massInp.zone) || 'gen_com',
      far: (d && d.far) || 600, bcr: (d && d.bcr) || 60, basement: (d && d.basement) || 3,
      donation: (d && d.donation) || 0, gfaFactor: 1,
      land: 0, acqPct: 4.6,
      buildCost: T.build, designPct: 6, reservePct: 5,
      finRate: 5.2, devYears: 2, ltv: 60, salePct: 4.9, leaseCostPct: 2,
      rentPerPy: 0, vacPct: 0, opexPct: 0,
      occ: 0, adr: 0, fbPct: 2.3, otherRev: 0,
      salePricePy: 0, effPct: (d && num(d.eff) > 0) ? num(d.eff) : (EFF[use] || 65),
      capPct: 0, holdYears: 5, growthPct: 2, stabMonths: 12, opexAdj: 1,
      target: 12
    };
    /* 개략설계에서 고친 입력(전용률·층고·타워 비율·판·객실 기준·물류 기준)을 그대로 이어받습니다 (2026-12-28).
       siteM2·far·bcr·basement·donation·use·zone·hotelGrade 는 이 화면 값이 우선하므로 넘기지 않습니다. */
    if (massInp) {
      var PASS = ['fh', 'tr', 'roomM2', 'roomBlockPct', 'plateMode', 'plateW', 'plateD', 'plateM2', 'corePct', 'corePos', 'facadeM',
        'clearH', 'floorLoad', 'rampSlope', 'rampW', 'dockPitch', 'apronD', 'dockPerDay', 'm2PerTruck', 'avgUnitM2', 'parkRegime'];
      var mi = {};
      for (var pi = 0; pi < PASS.length; pi++) {
        var pk = PASS[pi];
        if (massInp[pk] != null && massInp[pk] !== '') mi[pk] = massInp[pk];
      }
      out._mi = mi;
      if (massInp._farSrc) out._farSrc = massInp._farSrc;
      if (massInp._districts) out._districts = massInp._districts;
      if (num(massInp._hLimit) > 0) out._hLimit = num(massInp._hLimit);
    }

    /* 유형별 시장값 (자료에 있는 것만) */
    if (use === 'office') {
      var r = md('office', 'rent', rk), v = md('office', 'vac', rk), c = md('office', 'cap', rk);
      if (r) out.rentPerPy = Math.round(r.v * 1000);
      if (v) out.vacPct = v.v;
      if (c) out.capPct = c.v;
      out.opexPct = 15;   /* 출처 없음 — 미확인 표기(직접 확인) */
    } else if (use === 'logistics') {
      var lr = md('logistics', 'rent', temp), lv = md('logistics', 'vac', temp), lc = md('logistics', 'cap', '수도권');
      if (lr) out.rentPerPy = Math.round(lr.v * 10000);
      if (lv) out.vacPct = lv.v;
      if (lc) out.capPct = lc.v;
      out.opexPct = 8;
    } else if (use === 'dc' || use === 'retail') {
      out.opexPct = 12;   /* 출처 없음 — 미확인 표기 */
      if (use === 'dc') out.dc = dcDefaults(asset, out.siteM2);
    } else if (use === 'hotel') {
      var o = md('hotel', 'occ'), a = md('hotel', 'adr');
      if (o) out.occ = o.v;
      if (a) out.adr = a.v;
      /* 호텔 Cap 은 시장 통계에 없어, 원문 모델(와이즈파크 컨버전 2026-03 · 매각 Cap 7.64%)을 기본값으로 씁니다 */
      out.capPct = 7.6;
      out.opexAdj = 1;
    }
    return out;
  }

  /* 물건 facts·price_info 에서 매입가 후보 (내부 전용 값 — 공개 역할에는 내려오지 않음) */
  function factOf(a, label) {
    var f = (a && a.facts) || [];
    for (var i = 0; i < f.length; i++) if (String(f[i].label || '') === label) return String(f[i].value || '');
    return '';
  }
  function landFromAsset(a) {
    if (!a) return { v: 0, src: '' };
    var s = String(a.price_info || '');
    var m = s.match(/([\d,]+(?:\.\d+)?)\s*억/);
    if (m && !/비공개|미확인|미공개/.test(s)) return { v: num(m[1].replace(/,/g, '')), src: '물건 가격정보(price_info)', grade: '확정(시트)' };
    var f = factOf(a, '개발 가정 매각가');
    var fm = String(f).match(/([\d,]+(?:\.\d+)?)\s*억/);
    if (fm) return { v: num(fm[1].replace(/,/g, '')), src: '시트 facts · 개발 가정 매각가(가정치)', grade: '추정(근거)' };
    var f2 = factOf(a, '매각가') || factOf(a, '희망매각가') || factOf(a, '최저입찰가');
    var f2m = String(f2).match(/([\d,]+(?:\.\d+)?)\s*억/);
    if (f2m) return { v: num(f2m[1].replace(/,/g, '')), src: '시트 facts · ' + f2m[0], grade: '확정(시트)' };
    return { v: 0, src: '' };
  }

  /* ─────────────── 5. 매스 계산 (개략설계와 같은 엔진) ─────────────── */
  function massOf(x) {
    if (!(num(x.siteM2) > 0)) {
      /* 면적 미확인 — 억지 추정값으로 채우지 않고 '연면적 없음'으로 둡니다 */
      return { siteM2: 0, aboveGfa: 0, totalGfa: 0, far: num(x.far), bcr: num(x.bcr),
        zone: { n: '용도지역 미확인', far: num(x.far), bcr: num(x.bcr) }, rooms: 0, aboveFloors: 0,
        basement: num(x.basement), eff: num(x.effPct) };
    }
    if (!window.NAI_MASS || !window.NAI_MASS.calc) return null;
    var o = {
      siteM2: x.siteM2, zone: x.zone, use: x.use, far: x.far, bcr: x.bcr,
      basement: x.basement, donation: x.donation, hotelGrade: x.hotelGrade,
      eff: x.effPct, clearH: 10, floorLoad: 2.0
    };
    /* 개략설계 값을 이어받습니다 — 단, 이 화면에서 바꾼 대지·용적률·건폐율·용도·효율이 우선 (2026-12-28) */
    var mi = x._mi || {};
    for (var k in mi) if (Object.prototype.hasOwnProperty.call(mi, k) && mi[k] != null && mi[k] !== '') o[k] = mi[k];
    o.siteM2 = x.siteM2; o.zone = x.zone; o.use = x.use; o.far = x.far; o.bcr = x.bcr;
    o.basement = x.basement; o.donation = x.donation; o.hotelGrade = x.hotelGrade; o.eff = x.effPct;
    if (num(x._hLimit) > 0) o._hLimit = num(x._hLimit);
    if (x._farSrc) o._farSrc = x._farSrc;
    if (x._districts) o._districts = x._districts;
    return window.NAI_MASS.calc(o);
  }

  /* ─────────────── 6. 수지 엔진 ─────────────── */
  function irrOf(cf) {
    var hasP = false, hasN = false;
    for (var i = 0; i < cf.length; i++) { if (cf[i] > 0) hasP = true; if (cf[i] < 0) hasN = true; }
    if (!hasP || !hasN) return NaN;
    function npv(r) { var s = 0; for (var t = 0; t < cf.length; t++) s += cf[t] / Math.pow(1 + r, t); return s; }
    var lo = -0.95, hi = 3;
    if (npv(lo) * npv(hi) > 0) {
      hi = 10;
      if (npv(lo) * npv(hi) > 0) return NaN;
    }
    for (var k = 0; k < 200; k++) {
      var mid = (lo + hi) / 2, v = npv(mid);
      if (Math.abs(v) < 1e-7) return mid * 100;
      if (npv(lo) * v <= 0) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2 * 100;
  }
  function npvOf(cf, ratePct) {
    var s = 0, r = ratePct / 100;
    for (var t = 0; t < cf.length; t++) s += cf[t] / Math.pow(1 + r, t);
    return s;
  }

  /* 호텔 NOI — valsec.js 호텔 엔진과 같은 식 */
  function hotelNoi(x, d) {
    var rooms = num(d && d.rooms, 0);
    var rev = 0, roomRev = 0, fbRev = 0, otherRev = num(x.otherRev, 0);
    if (!(rooms > 0) || !(x.adr > 0) || !(x.occ > 0)) return null;
    roomRev = rooms * 365 * (x.occ / 100) * x.adr / 1e8;
    fbRev = roomRev * num(x.fbPct, 0) / 100;
    rev = roomRev + fbRev + otherRev;
    var perRoom = HOTEL_OPEX.perRoom.staff + HOTEL_OPEX.perRoom.house + HOTEL_OPEX.perRoom.util +
      HOTEL_OPEX.perRoom.cons + HOTEL_OPEX.perRoom.comm + HOTEL_OPEX.perRoom.repair + HOTEL_OPEX.perRoom.etc;
    var fixed = rooms * perRoom / 1e4;
    var ota = roomRev * HOTEL_OPEX.ota / 100, mgmt = roomRev * HOTEL_OPEX.mgmt / 100, fbCost = fbRev * HOTEL_OPEX.fbCost / 100;
    var gfaPy = (d.totalGfa || 0) / PY;
    var pm = gfaPy * HOTEL_OPEX.b_pm * 12 / 1e8, fm = gfaPy * HOTEL_OPEX.b_fm * 12 / 1e8;
    var rep = gfaPy * HOTEL_OPEX.b_repair * 12 / 1e8;
    var bldg = pm + fm + rep + HOTEL_OPEX.b_ins + HOTEL_OPEX.b_tax;
    var adj = num(x.opexAdj, 1) || 1;
    var opex = (fixed + ota + mgmt + fbCost + bldg) * adj;
    return {
      rev: rev, roomRev: roomRev, fbRev: fbRev, otherRev: otherRev, opex: opex, noi: rev - opex,
      fixed: fixed, ota: ota + mgmt + fbCost, bldg: bldg, rooms: rooms
    };
  }

  /** 토지가(land) 하나에 대한 사업 수지 */
  function model(x, d, land) {
    var sitePy = (d.siteM2 || 0) / PY;
    var abovePy = (d.aboveGfa || 0) / PY;
    var gfaPy = (d.totalGfa || 0) / PY;
    var T = TYPES[x.use] || TYPES.office;

    /* ── 사업비 */
    var acq = land * num(x.acqPct) / 100;
    var build = gfaPy * num(x.buildCost) / 1e4;
    var design = build * num(x.designPct) / 100;
    var reserve = build * num(x.reservePct) / 100;
    var cost = land + acq + build + design + reserve;

    /* ── 수입·NOI */
    var rev1 = 0, noi1 = 0, revRows = [], noiNote = '';
    var emp = null;
    if (T.rev === 'hotel') {
      emp = hotelNoi(x, d);
      if (emp) {
        rev1 = emp.rev; noi1 = emp.noi;
        revRows = [
          ['객실 매출 (' + n0(emp.rooms) + '실 × OCC ' + n1(x.occ) + '% × ADR ' + n0(x.adr) + '원)', emp.roomRev],
          ['식음 수익', emp.fbRev],
          ['근생·주차·기타', emp.otherRev],
          ['호텔 운영비 — 실당 고정', -emp.fixed],
          ['　· OTA·위탁수수료·식음원가', -emp.ota],
          ['건물 PM·FM·수선·보험·제세', -emp.bldg]
        ];
      } else noiNote = '객실 수·OCC·ADR 이 있어야 호텔 수입을 계산합니다.';
    } else if (T.rev === 'rent') {
      var leasable = abovePy * num(x.effPct) / 100;
      if (x.rentPerPy > 0) {
        var gross = leasable * x.rentPerPy * 12 / 1e8;
        var egi = gross * (1 - num(x.vacPct) / 100);
        var opex = egi * num(x.opexPct) / 100;
        rev1 = egi; noi1 = egi - opex;
        revRows = [
          ['임대면적 ' + n0(leasable) + '평 × 평당 ' + n0(x.rentPerPy) + '원/월 × 12', gross],
          ['공실 ' + n1(x.vacPct) + '% 차감', -(gross - egi)],
          ['운영비 ' + n1(x.opexPct) + '% (관리·유지·보험·제세)', -opex]
        ];
      } else noiNote = '평당 임대료가 있어야 임대수입을 계산합니다.';
    } else {
      var saleArea = abovePy;
      if (x.salePricePy > 0) {
        rev1 = saleArea * x.salePricePy / 1e4; noi1 = rev1;
        revRows = [['분양면적 ' + n0(saleArea) + '평 × 평당 ' + n0(x.salePricePy) + '만원', rev1]];
      } else noiNote = '평당 분양가(매각가)가 있어야 분양수입을 계산합니다.';
    }
    var saleCost = T.rev === 'sale' ? rev1 * num(x.salePct) / 100 : rev1 * num(x.leaseCostPct) / 100;

    /* ── 게이트: 공사비·수입이 없으면 IRR을 내지 않는다 */
    var gates = [];
    if (!(num(x.buildCost) > 0)) gates.push('공사비 단가(만원/평) 미입력 — 수지 산출 불가');
    if (!(rev1 > 0)) gates.push(noiNote || '수입 가정 미입력 — 수지 산출 불가');
    if (!(sitePy > 0)) gates.push('대지면적 미확인 — 물건을 선택하거나 대지면적을 입력하세요');
    else if (!(abovePy > 0)) gates.push('연면적 미확인 — 용적률을 확인하세요');
    var ok = gates.length === 0;

    /* ── 현금흐름 (연 단위, 억원) */
    var Td = Math.max(1, Math.round(num(x.devYears, 2)));
    var H = Math.max(1, Math.round(num(x.holdYears, 5)));
    var g = num(x.growthPct, 2) / 100;
    var cf = [];
    var exitVal = 0, netSale = 0, exitNote = '';
    var opYears = [];
    if (ok) {
      cf[0] = -(land + acq);
      for (var y = 1; y <= Td; y++) cf[y] = -(build + design + reserve) / Td;
      var stab = clamp(num(x.stabMonths, 12), 0, 36) / 12;
      if (T.rev === 'sale') {
        /* 분양형 — 준공 후 2년에 분양수입 50%씩, 판매비도 같은 비율로 */
        cf[Td + 1] = rev1 * 0.5 - saleCost * 0.5;
        cf[Td + 2] = rev1 * 0.5 - saleCost * 0.5;
        for (var hh = 1; hh <= H; hh++) if (hh > 2) cf[Td + hh] = 0;
        opYears.push(rev1);
        exitNote = '분양형 — 분양수입을 준공 후 2년에 나눠 반영(매각 캡 없음)';
      } else {
        for (var h = 1; h <= H; h++) {
          var noiY = noi1 * Math.pow(1 + g, h - 1);
          if (h === 1 && stab > 0) noiY *= Math.max(0, 1 - stab * 0.5);
          opYears.push(noiY);
          cf[Td + h] = noiY;
        }
        exitVal = x.capPct > 0 ? opYears[H - 1] * (1 + g) / (x.capPct / 100) : NaN;
        netSale = isFinite(exitVal) ? exitVal * 0.995 : 0;
        cf[Td + H] = (cf[Td + H] || 0) + netSale;
        exitNote = x.capPct > 0 ? ('Exit Cap ' + n1(x.capPct) + '% · 매각비용 0.5%') : 'Exit Cap 미입력 — 매각가 없이 운영기간만 반영';
      }
      cf = cf.slice(0, Td + H + 1);
    }

    var irr = ok ? irrOf(cf) : NaN;
    var npv = ok ? npvOf(cf, num(x.target, 12)) : NaN;
    var sumCf = 0; for (var q = 0; q < cf.length; q++) sumCf += cf[q];

    /* ── 레버리지 (단순 원금 만기일시상환 · 개발기 이자 자본화) */
    var debt = cost * num(x.ltv) / 100, equity = cost - debt;
    var eqIrr = NaN, eqCf = [], devInterest = 0;
    if (ok && equity > 0) {
      devInterest = debt * (num(x.finRate) / 100) * Td;
      eqCf[0] = -equity;
      for (var k2 = 1; k2 <= Td; k2++) eqCf[k2] = 0;
      for (var h2 = 1; h2 <= H; h2++) {
        var noiE = opYears[h2 - 1] || 0;
        eqCf[Td + h2] = noiE - debt * (num(x.finRate) / 100);
      }
      if (T.rev === 'sale') {
        eqCf[Td + 1] = (eqCf[Td + 1] || 0) + rev1 * 0.5 - saleCost * 0.5;
        eqCf[Td + 2] = (eqCf[Td + 2] || 0) + rev1 * 0.5 - saleCost * 0.5;
      } else {
        eqCf[Td + H] = (eqCf[Td + H] || 0) + netSale - debt - devInterest;
      }
      eqIrr = irrOf(eqCf);
    }

    return {
      land: land, acq: acq, build: build, design: design, reserve: reserve, cost: cost,
      sitePy: sitePy, abovePy: abovePy, gfaPy: gfaPy,
      rev1: rev1, noi1: noi1, revRows: revRows, saleCost: saleCost,
      cf: cf, irr: irr, eqIrr: eqIrr, npv: npv, netGain: sumCf,
      exitVal: exitVal, netSale: netSale, exitNote: exitNote, opYears: opYears,
      tH: Td + H, Td: Td, H: H,
      debt: debt, equity: equity, devInterest: devInterest,
      gates: gates, ok: ok,
      landPerPy: sitePy > 0 ? land * 1e4 / sitePy : NaN,
      costPerPy: gfaPy > 0 ? cost * 1e4 / gfaPy : NaN,
      profit: ok ? sumCf : NaN,
      margin: (ok && cost > 0) ? (sumCf / cost) * 100 : NaN,
      gopMargin: (ok && rev1 > 0 && T.rev === 'hotel') ? (noi1 / rev1) * 100 : NaN
    };
  }

  /** 목표 IRR 을 만족하는 최대 토지가 (억원) — 이분법 */
  function solveLand(x, d, target) {
    var lo = 0, hi = Math.max(200, (model(x, d, 0).rev1 || 100) * 30);
    var f = function (L) { return model(x, d, L).irr; };
    var fHi = f(hi);
    if (!isFinite(fHi)) return { v: NaN, why: '수입 가정 미입력' };
    if (fHi > target) return { v: hi, why: '상한까지 목표를 넘음(가정 확인 필요)' };
    var fLo = f(lo);
    if (!isFinite(fLo)) return { v: NaN, why: '공사비·수입 가정 미입력' };
    if (fLo < target) return { v: NaN, why: '공사비 대비 수입이 목표 수익률에 못 미침 — 이 조건에서는 지불 가능 매입가가 없습니다' };
    for (var i = 0; i < 120; i++) {
      var mid = (lo + hi) / 2;
      if (f(mid) >= target) lo = mid; else hi = mid;
    }
    return { v: (lo + hi) / 2, why: '' };
  }

  /* ─────────────── 7. 가정치 표 ─────────────── */
  function assumptions(x, d) {
    var T = TYPES[x.use] || TYPES.office;
    var rk = regionKey(S.asset);
    var rows = [];
    function push(k, v, src, asOf, grade) { rows.push({ k: k, v: v, src: src || '', asOf: asOf || '', grade: grade || '미확인' }); }

    push('대지면적', n2((d.siteM2 || 0) / PY) + '평 (' + n0(d.siteM2) + '㎡)',
      S.asset ? '물건 시트 scale_info·facts' : '직접 입력', S.asset ? (S.asset.updated_at || '') : '', S.asset ? '확정(시트)' : '미확인');
    push('용도지역 / 용적률', (d.zone ? d.zone.n : '—') + ' / ' + n0(d.far) + '%',
      '국토계획법 시행령 §84·§85 법정 상한(조례·지구단위계획으로 더 낮을 수 있음)', '2026', '확정(법령)');
    if (d._dxfArea) push('연면적(DXF 도면 기준)', n0(d.totalGfa / PY) + '평 (' + n0(d.totalGfa) + '㎡)',
      '도면(DXF) 기준층 면적 × 층수 — 지상층 기준(지하 미반영)', '산출', '실측(DXF)');
    else push('연면적(지하 포함)', n0(d.totalGfa / PY) + '평 (' + n0(d.totalGfa) + '㎡)',
      '대지 × 용적률 × 지하계수 ' + n1(x.gfaFactor || 1) + ' — 개략설계 산출', '산출', '실측(산출)');
    if (T.rev === 'hotel') {
      push('객실 수', n0(d.rooms) + '실', '개략설계 객실 모듈(성급 ' + (d.hotel && d.hotel.grade ? d.hotel.grade.n : x.hotelGrade + '성') + ')', '산출', '추정(근거)');
      var o = md('hotel', 'occ'), a = md('hotel', 'adr');
      push('OCC', n1(x.occ) + '%', o ? (o.src || 'OAAB 마켓 대시보드') + ' · ' + o.keyName : '직접 입력', o ? o.asOf : '', o ? o.grade : '미확인');
      push('ADR', n0(x.adr) + '원', a ? (a.src || 'OAAB 마켓 대시보드') + ' · ' + a.keyName : '직접 입력', a ? a.asOf : '', a ? a.grade : '미확인');
      push('호텔 운영비', '실당 678만원/년 + OTA 5.4% + 위탁 1.0% + PM 350·FM 2,800·수선 1,000원/평·월',
        '와이즈파크 컨버전 모델(2026-03) 원문 — valsec.js 호텔 엔진', '2026-03', '확정(원문)');
    } else if (T.rev === 'rent') {
      var rr = x.use === 'office' ? md('office', 'rent', rk) : (x.use === 'logistics' ? md('logistics', 'rent', x.temp) : null);
      push('평당 월 임대료', n0(x.rentPerPy) + '원',
        rr ? (rr.src || 'OAAB 마켓 대시보드') + ' · ' + rr.keyName : '출처 없음 — 직접 입력', rr ? rr.asOf : '', rr ? rr.grade : '미확인');
      var vv = x.use === 'office' ? md('office', 'vac', rk) : (x.use === 'logistics' ? md('logistics', 'vac', x.temp) : null);
      push('공실률', n1(x.vacPct) + '%', vv ? (vv.src || 'OAAB 마켓 대시보드') + ' · ' + vv.keyName : '출처 없음 — 직접 입력', vv ? vv.asOf : '', vv ? vv.grade : '미확인');
      push('운영비율', n1(x.opexPct) + '%', '출처 없음 — 관리·유지·보험·제세 실사 필요(화면에서 직접 조정)', '', '미확인');
    } else {
      push('평당 분양가', n0(x.salePricePy) + '만원', '출처 없음 — 분양가 검증 필요(직접 입력)', '', x.salePricePy > 0 ? '직접입력' : '미확인');
      push('판매비', n1(x.salePct) + '%', '콘도·리조트 수지 모델(2013) 판매비 4.9%(광고 1 + 분양대행 3 + 신탁 0.9)', '2013', '확정(원문)');
    }
    var cc = x.use === 'office' ? md('office', 'cap', rk) : (x.use === 'logistics' ? md('logistics', 'cap', '수도권') : null);
    if (x.use === 'hotel') {
      push('Exit Cap', n1(x.capPct) + '%', '와이즈파크 컨버전 모델(2026-03) 매각 Cap 7.64% — valsec.js 호텔 엔진 원문', '2026-03', '추정(근거)');
    } else {
      push('Exit Cap', n1(x.capPct) + '%', cc ? (cc.src || 'OAAB 마켓 대시보드') + ' · ' + cc.keyName : '출처 없음 — 직접 입력', cc ? cc.asOf : '', cc ? cc.grade : '미확인');
    }
    var bInfo = buildInfo(x, T);
    push('평당 공사비', n0(x.buildCost) + '만원', bInfo.src, x._buildFromDxf ? '도면(DXF)' : '2024~2026', bInfo.grade);
    push('취득 부대비용', n1(x.acqPct) + '%', '취득세 4.0% + 지방교육세 0.4%(지방세법 §11) + 등기·법무 0.2%(가정)', '2026', '확정(법령)·일부 가정');
    push('설계·감리·인허가', n1(x.designPct) + '% (공사비 대비)', '출처 없음 — 통상 5~8% 범위(직접 확인)', '', '미확인');
    push('예비비', n1(x.reservePct) + '% (공사비 대비)', '출처 없음 — 통상 3~10% 범위(직접 확인)', '', '미확인');
    push('금리 / 개발기간 / LTV', n1(x.finRate) + '% · ' + n1(x.devYears) + '년 · ' + n0(x.ltv) + '%',
      '출처 없음 — 조달 조건 입력 필요(레버리지 IRR 에만 반영)', '', '미확인');
    push('목표 수익률', n1(x.target) + '%', 'valuation.js VA_PROFILE(코어 앤 코어플러스 10.0 · 밸류애드 12.0 · 오퍼튜닉 18.0)', '2026-12-28', '확정(운영 기준)');
    return rows;
  }

  /* ─────────────── 8. 화면 ─────────────── */
  function overlay() {
    var el = $('#devCaseRoot');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'devCaseRoot';
    el.className = 'dc-overlay hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'dcTitle');
    el.innerHTML = [
      '<div class="dc-shell">',
      '  <div class="dc-head">',
      '    <div class="dc-head-t"><span class="dc-ic">📊</span><h3 id="dcTitle">개발 사업수지 · IRR · 역산 매입가</h3>',
      '      <span class="dc-ctx" id="dcCtx"></span></div>',
      '    <div class="dc-head-r"><span class="dc-tag">개략설계 연동</span>',
      '      <button type="button" class="dc-x" id="dcClose" aria-label="닫기">×</button></div>',
      '  </div>',
      '  <div class="dc-body">',
      '    <aside class="dc-in" id="dcIn"></aside>',
      '    <main class="dc-out" id="dcOut"></main>',
      '  </div>',
      '  <div class="dc-foot"><span>📊 초기 사업성 검토용 수지 — 인허가·실시설계·견적 확정 전 가정 계산입니다.</span>',
      '    <span class="dc-foot-r">가정치 등급: 확정 · 실측 · 추정(근거) · 미확인</span></div>',
      '</div>'
    ].join('\n');
    document.body.appendChild(el);
    el.addEventListener('click', function (e) { if (e.target === el) close(); });
    $('#dcClose', el).addEventListener('click', close);
    document.addEventListener('keydown', function (e) {
      if (S.open && e.key === 'Escape') close();
    });
    return el;
  }

  function open(payload) {
    if (!canUse()) { toast('사업수지는 사용 제한 권한에서 열립니다.', true); return; }
    payload = payload || {};
    var asset = payload.asset || null;
    var massInp = payload.inp || null;
    var massCalc = payload.calc || null;

    if (!asset && !massInp) {
      toast('물건을 먼저 선택하세요.', true);
      return;
    }
    S.asset = asset;
    var base = baseInput(asset, massInp, massCalc);
    var saved = loadSaved();
    if (saved && saved.x && asset && saved.x.assetId === asset.id && massInp
        && Math.abs(num(saved.x.siteM2) - base.siteM2) < 1) {
      base = saved.x;   /* 같은 물건의 이전 입력은 이어서 */
      S.autoLand = saved.autoLand !== false;
    }
    S.x = base;
    /* 🏗 도면(DXF) 파이프라인에서 온 공사비 — 자재 프리셋 기준 총 공사비를 평당 단가로 받아 덮어쓴다 (2026-12-29) */
    if (payload.cost && num(payload.cost.perPy) > 0) {
      S.x.buildCost = Math.round(num(payload.cost.perPy) * 10) / 10;
      S.x._buildSrc = String(payload.cost.src || '도면(DXF) 자재 프리셋 견적 — 일반 현장 범위 가정값');
      S.x._buildGrade = String(payload.cost.grade || '추정(근거)');
      S.x._buildFromDxf = 1;
    }
    if (S.x.use === 'dc' && !S.x.dc) S.x.dc = dcDefaults(asset, S.x.siteM2);
    if (payload.dc) {
      var dc0 = S.x.dc || dcDefaults(asset, S.x.siteM2);
      for (var dk in payload.dc) {
        if (Object.prototype.hasOwnProperty.call(payload.dc, dk) && payload.dc[dk] !== null && payload.dc[dk] !== undefined) dc0[dk] = payload.dc[dk];
      }
      S.x.dc = dc0;
    }
    S.d = massOf(base) || massCalc || { siteM2: base.siteM2, aboveGfa: 0, totalGfa: 0, zone: { n: '', far: base.far }, rooms: 0, eff: base.effPct, siteW: 0, siteD: 0 };
    /* 🏗 도면(DXF) 연면적 — 기준층 면적 × 층수(지상층 기준). 용적률·건폐율도 DXF 값으로 맞춰
       이후 입력을 바꿔도 같은 기준으로 다시 계산되게 한다 (2026-12-29) */
    if (payload.area && num(payload.area.totalGfa) > 0) {
      var ar = payload.area;
      S.d = Object.assign({}, S.d, {
        buildM2: num(ar.footprintM2) || S.d.buildM2,
        aboveGfa: num(ar.aboveGfa) || S.d.aboveGfa,
        totalGfa: num(ar.totalGfa) || S.d.totalGfa,
        aboveFloors: num(ar.floors) || S.d.aboveFloors,
        heightM: num(ar.heightM) || S.d.heightM,
        far: num(ar.far) || S.d.far,
        bcr: num(ar.bcr) || S.d.bcr,
        _dxfArea: 1
      });
      if (num(ar.far) > 0) S.x.far = num(ar.far);
      if (num(ar.bcr) > 0) S.x.bcr = num(ar.bcr);
    }

    /* 매입가 기본값 — ① 물건 시트에 값이 있으면 그 값을 제시 ② 없으면 역산값 */
    var la = landFromAsset(asset);
    if (S.autoLand) {
      var sv = solveLand(S.x, S.d, S.x.target);
      if (isFinite(sv.v)) S.x.land = Math.round(sv.v);
      else if (la.v > 0) S.x.land = la.v;
    }
    S.out = model(S.x, S.d, S.x.land);

    var el = overlay();
    var ctx = asset
      ? (txt(asset.name) + ' · 대지 ' + n2(S.d.siteM2 / PY) + '평 (' + n0(S.d.siteM2) + '㎡) · ' + (S.d.zone ? S.d.zone.n : ''))
      : '물건 미선택 — 직접 입력';
    $('#dcCtx', el).textContent = ctx;
    el.classList.remove('hidden');
    document.body.classList.add('dc-body-lock');
    S.open = true;
    renderInputs();
    renderOut();
  }

  function close() {
    var el = $('#devCaseRoot');
    if (el) el.classList.add('hidden');
    document.body.classList.remove('dc-body-lock');
    S.open = false;
    save();
  }

  /* ── 입력 패널 ── */
  function field(label, key, val, opt) {
    opt = opt || {};
    return '<div class="dc-f"><label for="dc_' + key + '">' + esc(label) +
      (opt.src ? '<span class="dc-src" title="' + esc(opt.src) + '">ⓘ</span>' : '') +
      (opt.grade ? '<span class="dc-g ' + gradeCls(opt.grade) + '">' + esc(shortGrade(opt.grade)) + '</span>' : '') +
      '</label><div class="dc-fw">' +
      '<input id="dc_' + key + '" data-dcx="' + key + '" type="number" step="' + (opt.step || 'any') + '" value="' +
      esc(val === null || val === undefined || val === '' ? '' : val) + '"' + (opt.zero ? '' : '') + '>' +
      (opt.unit ? '<span class="dc-u">' + esc(opt.unit) + '</span>' : '') + '</div></div>';
  }
  function gradeCls(g) {
    if (/확정/.test(g)) return 'ok';
    if (/실측|산출/.test(g)) return 'mes';
    if (/추정/.test(g)) return 'est';
    return 'unk';
  }
  function shortGrade(g) {
    if (/확정/.test(g)) return '확정';
    if (/실측|산출/.test(g)) return '실측';
    if (/추정/.test(g)) return '추정';
    return '미확인';
  }

  function renderInputs() {
    var x = S.x, d = S.d, T = TYPES[x.use] || TYPES.office;
    var h = '';
    h += '<section class="dc-grp"><h4>사업 개요</h4>';
    h += '<p class="dc-ctx2" id="dcCtx2">' + esc(ctxLine()) + '</p>';
    h += '<div class="dc-chips">';
    TYPE_ORDER.forEach(function (k) {
      h += '<button type="button" class="dc-chip' + (k === x.use ? ' on' : '') + '" data-dcuse="' + k + '">' +
        TYPES[k].icon + ' ' + esc(TYPES[k].n) + '</button>';
    });
    h += '</div>';
    if (x.use === 'logistics') {
      h += '<div class="dc-chips"><button type="button" class="dc-chip sm' + (x.temp !== '저온' ? ' on' : '') + '" data-dctemp="상온">상온</button>' +
        '<button type="button" class="dc-chip sm' + (x.temp === '저온' ? ' on' : '') + '" data-dctemp="저온">저온</button></div>';
    }
    if (x.use === 'hotel') {
      h += '<div class="dc-chips">';
      ['3', '4', '5'].forEach(function (g) {
        h += '<button type="button" class="dc-chip sm' + (x.hotelGrade === g ? ' on' : '') + '" data-dcgrade="' + g + '">' + g + '성</button>';
      });
      h += '</div>';
    }
    /* 🖥 DC 전환 — 평당 매입가·MW 기반 사업수지 전용 입력 (2026-12-18) */
    if (x.use === 'dc') {
      h += '</section>' + dcInputsHtml();
      $('#dcIn').innerHTML = h;
      bindInputs();
      return;
    }
    h += '<div class="dc-grid3">' + field('용적률', 'far', x.far, { unit: '%', step: 10, grade: '확정' }) +
      field('건폐율', 'bcr', x.bcr, { unit: '%', step: 1, grade: '확정' }) +
      field('기부채납', 'donation', x.donation, { unit: '%', step: 1, grade: '추정' }) + '</div>';
    h += field('대지면적', 'sitePy', n2(d.siteM2 / PY), { unit: '평', step: 0.1, grade: S.asset ? '확정' : '미확인', src: '물건 시트 scale_info·facts — 고치면 이 값이 기준입니다' });
    h += '<div class="dc-ro" id="dcGfa">' + gfaLine() + '</div>';
    h += '</section>';

    h += '<section class="dc-grp"><h4>토지 매입가</h4>';
    var la = landFromAsset(S.asset);
    h += field('매입가 (토지)', 'land', Math.round(x.land), { unit: '억원', grade: S.autoLand ? '추정(역산)' : '직접입력', src: S.autoLand ? '목표 수익률을 만족하는 역산값' : '' });
    h += '<div class="dc-row2"><span id="dcLandPerPy" class="dc-mini">평당 ' + n0(x.siteM2 > 0 ? x.land * 1e4 / (x.siteM2 / PY) : NaN) + '만원</span>' +
      '<button type="button" class="dc-mini-btn" id="dcSolve">역산값 적용</button></div>';
    if (la.v > 0) {
      h += '<button type="button" class="dc-mini-btn wide" data-dcland="' + la.v + '">물건 시트 값 적용 · ' + n0(la.v) + '억 (' + esc(la.src) + ')</button>';
    }
    h += '</section>';

    h += '<section class="dc-grp"><h4>공사비 <span class="dc-grp-s">수지 필수</span></h4>';
    var bInfo2 = buildInfo(x, T);
    h += field('평당 공사비', 'buildCost', x.buildCost, { unit: '만원/평', step: 10, grade: bInfo2.grade, src: bInfo2.src });
    h += '<div class="dc-ro" id="dcBuild">' + buildLine() + '</div>';
    h += '<div class="dc-grid2">' + field('설계·감리·인허가', 'designPct', x.designPct, { unit: '%', step: 0.5 }) +
      field('예비비', 'reservePct', x.reservePct, { unit: '%', step: 0.5 }) + '</div>';
    h += '</section>';

    h += '<section class="dc-grp"><h4>취득·조달</h4><div class="dc-grid2">' +
      field('취득 부대비용', 'acqPct', x.acqPct, { unit: '%', step: 0.1, grade: '확정' }) +
      field('금리', 'finRate', x.finRate, { unit: '%', step: 0.1 }) + '</div>' +
      '<div class="dc-grid2">' + field('개발기간', 'devYears', x.devYears, { unit: '년', step: 0.5 }) +
      field('LTV (레버리지)', 'ltv', x.ltv, { unit: '%', step: 1 }) + '</div>' +
      (T.rev === 'sale' ? field('판매비', 'salePct', x.salePct, { unit: '%', step: 0.1 }) : field('임대·운영 개시비', 'leaseCostPct', x.leaseCostPct, { unit: '%', step: 0.5 })) +
      '</section>';

    h += '<section class="dc-grp"><h4>수입 가정</h4>';
    if (x.use === 'hotel') {
      h += '<div class="dc-grid2">' + field('객실 수', 'roomsRO', d.rooms || '', { unit: '실' }) +
        field('OCC', 'occ', x.occ, { unit: '%', step: 0.1, grade: md('hotel', 'occ') ? '확정' : '미확인', src: md('hotel', 'occ') ? md('hotel', 'occ').src : '' }) + '</div>';
      h += field('ADR', 'adr', x.adr, { unit: '원', step: 1000, grade: md('hotel', 'adr') ? '확정' : '미확인', src: md('hotel', 'adr') ? md('hotel', 'adr').src : '' });
      h += '<div class="dc-grid2">' + field('식음 (객실매출 대비)', 'fbPct', x.fbPct, { unit: '%', step: 0.1 }) +
        field('운영비 보정', 'opexAdj', x.opexAdj, { unit: '배', step: 0.1, grade: '추정', src: '원문 실당 운영비는 81실 모델을 213실로 나눈 값 — 실운영은 더 클 수 있어 보정 배수를 둡니다' }) + '</div>';
    } else if (T.rev === 'rent') {
      h += field('평당 월 임대료', 'rentPerPy', x.rentPerPy, { unit: '원/평·월', step: 1000, grade: x.use === 'office' || x.use === 'logistics' ? '확정' : '미확인', src: x.use === 'office' ? mktSrc('office', 'rent') : (x.use === 'logistics' ? mktSrc('logistics', 'rent') : '') });
      h += '<div class="dc-grid2">' + field('공실률', 'vacPct', x.vacPct, { unit: '%', step: 0.1, grade: x.use === 'office' || x.use === 'logistics' ? '확정' : '미확인' }) +
        field('운영비율', 'opexPct', x.opexPct, { unit: '%', step: 0.5, grade: '미확인', src: '관리·유지·보험·제세 — 실사 필요' }) + '</div>';
      h += '<div class="dc-grid2">' + field('임대면적 전용률', 'effPct', x.effPct, { unit: '%', step: 1, grade: '추정' }) + '</div>';
    } else {
      h += field('평당 분양가', 'salePricePy', x.salePricePy, { unit: '만원/평', step: 10, grade: x.salePricePy > 0 ? '직접입력' : '미확인' });
      h += '<div class="dc-grid2">' + field('전용률(분양 기준)', 'effPct', x.effPct, { unit: '%', step: 1, grade: '추정' }) + '</div>';
    }
    h += '<div class="dc-grid2">' + field('Exit Cap', 'capPct', x.capPct, { unit: '%', step: 0.05, grade: (x.use === 'office' || x.use === 'logistics') ? '확정' : '미확인' }) +
      field('보유기간', 'holdYears', x.holdYears, { unit: '년', step: 1 }) + '</div>';
    h += '<div class="dc-grid2">' + field('NOI 상승률', 'growthPct', x.growthPct, { unit: '%/년', step: 0.1 }) +
      field('안정화 기간', 'stabMonths', x.stabMonths, { unit: '개월', step: 1 }) + '</div>';
    h += '</section>';

    h += '<section class="dc-grp dc-target"><h4>목표 수익률 <span class="dc-grp-s">투자 성향</span></h4><div class="dc-chips">';
    PROFILES.forEach(function (p) {
      h += '<button type="button" class="dc-chip' + (Math.abs(x.target - p.irr) < 1e-6 ? ' on' : '') + '" data-dctarget="' + p.irr + '" title="' + esc(p.desc) + '">' + esc(p.k) + ' ' + p.irr + '%</button>';
    });
    h += '</div>' + field('목표 IRR (직접)', 'target', x.target, { unit: '%', step: 0.5, grade: '확정', src: 'valuation.js VA_PROFILE' }) + '</section>';

    h += '<div class="dc-in-acts"><button type="button" class="dc-btn ghost" id="dcReset">입력 초기화</button>' +
      '<button type="button" class="dc-btn ghost" id="dcToMass">🧱 개략설계로</button></div>';
    $('#dcIn').innerHTML = h;
    bindInputs();
  }

  function ctxLine() {
    var x = S.x, d = S.d;
    var a = S.asset;
    var nm = a ? txt(a.name) : '물건 미선택';
    return nm + ' · 대지 ' + n2(d.siteM2 / PY) + '평(' + n0(d.siteM2) + '㎡) · ' + (d.zone ? d.zone.n : '용도지역 미확인') +
      ' · ' + (TYPES[x.use] || {}).n + (x.use === 'logistics' ? ' ' + x.temp : '') +
      ' · 연면적 ' + n0(d.totalGfa / PY) + '평';
  }
  function gfaLine() {
    var d = S.d;
    return '지상 연면적 <b>' + n0(d.aboveGfa / PY) + '평</b> (' + n0(d.aboveGfa) + '㎡) · 용적률 ' + n0(d.far) + '% · 건폐율 ' + n0(d.bcr) + '%' +
      '<br>지하 포함 <b>' + n0(d.totalGfa / PY) + '평</b> · 지상 ' + (d.aboveFloors || 0) + '층 / 지하 ' + (d.basement || 0) + '층' +
      (d.rooms ? ' · 객실 ' + n0(d.rooms) + '실' : '');
  }
  function buildLine() {
    var d = S.d, x = S.x;
    var gfaPy = (d.totalGfa || 0) / PY;
    var b = gfaPy * num(x.buildCost) / 1e4;
    return '총공사비 <b>' + n0(b) + '억원</b> (' + n0(gfaPy) + '평 × ' + n0(x.buildCost) + '만원)';
  }

  function bindInputs() {
    $$('#dcIn [data-dcx]').forEach(function (el) {
      el.addEventListener('input', function () {
        var k = el.getAttribute('data-dcx');
        if (k === 'roomsRO') return;
        var v = num(el.value, 0);
        if (k === 'land') { S.x.land = v; S.autoLand = false; }
        else if (k === 'sitePy') { S.x.siteM2 = v * PY; }
        else if (k === 'target') { S.x.target = v; if (S.autoLand) { refreshAutoLand(); } }
        else S.x[k] = v;
        if (k === 'siteM2' || k === 'sitePy' || k === 'far' || k === 'bcr' || k === 'basement' || k === 'donation') S.d = massOf(S.x) || S.d;
        S.out = model(S.x, S.d, S.x.land);
        var lp = $('#dcLandPerPy'); if (lp) lp.textContent = n0(S.x.siteM2 / PY > 0 ? S.x.land * 1e4 / (S.x.siteM2 / PY) : NaN) + '만원/평';
        var bl = $('#dcBuild'); if (bl) bl.innerHTML = buildLine();
        var gl = $('#dcGfa'); if (gl) gl.innerHTML = gfaLine();
        var g2 = $('#dcCtx2'); if (g2) g2.textContent = ctxLine();
        renderOut();
      });
    });
    $$('#dcIn [data-dcuse]').forEach(function (b) {
      b.addEventListener('click', function () { applyUse(b.getAttribute('data-dcuse')); });
    });
    $$('#dcIn [data-dctemp]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.x.temp = b.getAttribute('data-dctemp');
        if (S.x.use === 'logistics') {
          S.x.buildCost = S.x.temp === '저온' ? 850 : 525;
          var lr = md('logistics', 'rent', S.x.temp), lv = md('logistics', 'vac', S.x.temp);
          if (lr) S.x.rentPerPy = Math.round(lr.v * 10000);
          if (lv) S.x.vacPct = lv.v;
        }
        S.autoLand = true; refreshAutoLand(); renderInputs(); renderOut();
      });
    });
    $$('#dcIn [data-dcgrade]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.x.hotelGrade = b.getAttribute('data-dcgrade');
        S.d = massOf(S.x) || S.d; S.autoLand = true; refreshAutoLand();
        renderInputs(); renderOut();
      });
    });
    $$('#dcIn [data-dctarget]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.x.target = num(b.getAttribute('data-dctarget'));
        S.autoLand = true; refreshAutoLand(); renderInputs(); renderOut();
      });
    });
    $$('#dcIn [data-dcland]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.x.land = num(b.getAttribute('data-dcland')); S.autoLand = false;
        S.out = model(S.x, S.d, S.x.land); renderInputs(); renderOut();
        toast('물건 시트의 가격을 매입가로 넣었습니다 — 이 값이 기준입니다.');
      });
    });
    var sv = $('#dcSolve');
    if (sv) sv.addEventListener('click', function () {
      S.autoLand = true; refreshAutoLand(); renderInputs(); renderOut();
      toast('목표 IRR ' + n1(S.x.target) + '%를 만족하는 역산 매수가를 넣었습니다.');
    });
    var rs = $('#dcReset');
    if (rs) rs.addEventListener('click', function () {
      S.x = baseInput(S.asset, { use: S.x.use, zone: S.x.zone, hotelGrade: S.x.hotelGrade }, null);
      S.d = massOf(S.x) || S.d; S.autoLand = true; refreshAutoLand();
      renderInputs(); renderOut();
    });
    var tm = $('#dcToMass');
    if (tm) tm.addEventListener('click', function () {
      close();
      if (window.NAI_MASS && NAI_MASS.openForAsset) NAI_MASS.openForAsset(S.asset);
    });
    /* 🖥 DC 전환 사업수지 입력 (2026-12-18) */
    $$('#dcIn [data-dcf]').forEach(function (el) {
      el.addEventListener('input', function () {
        if (!S.x.dc) S.x.dc = dcDefaults(S.asset, S.x.siteM2);
        S.x.dc[el.getAttribute('data-dcf')] = num(el.value, 0);
        var al = $('#dcAreaLine'); if (al) al.innerHTML = dcAreaLine(S.x.dc);
        renderDcOut();
      });
    });
    $$('#dcIn [data-dcpreset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var E = dcEngine();
        var p = (E && E.PRESETS) ? E.PRESETS[b.getAttribute('data-dcpreset')] : null;
        if (!p) return;
        if (!S.x.dc) S.x.dc = dcDefaults(S.asset, S.x.siteM2);
        S.x.dc.land = p.land; S.x.dc.landp = p.landp; S.x.dc.mw = p.mw; S.x.dc.ppmw = p.ppmw;
        renderInputs(); renderDcOut();
      });
    });
  }

  function applyUse(k) {
    S.x.use = k;
    var T = TYPES[k] || TYPES.office;
    S.x.buildCost = T.build;
    delete S.x._buildSrc; delete S.x._buildGrade; delete S.x._buildFromDxf;
    S.x.otherRev = 0; S.x.fbPct = 2.3;
    S.x.effPct = ({ office: 65, hotel: 62, logistics: 92, dc: 85, retail: 78, mixed: 68 })[k] || 65;
    if (k === 'office') {
      var r = md('office', 'rent', regionKey(S.asset)), v = md('office', 'vac', regionKey(S.asset)), c = md('office', 'cap', regionKey(S.asset));
      S.x.rentPerPy = r ? Math.round(r.v * 1000) : 0;
      S.x.vacPct = v ? v.v : 0; S.x.capPct = c ? c.v : 0; S.x.opexPct = 15;
    } else if (k === 'logistics') {
      var lr = md('logistics', 'rent', S.x.temp), lv = md('logistics', 'vac', S.x.temp), lc = md('logistics', 'cap', '수도권');
      S.x.rentPerPy = lr ? Math.round(lr.v * 10000) : 0;
      S.x.vacPct = lv ? lv.v : 0; S.x.capPct = lc ? lc.v : 0; S.x.opexPct = 8;
    } else if (k === 'hotel') {
      var o = md('hotel', 'occ'), a = md('hotel', 'adr');
      S.x.occ = o ? o.v : 0; S.x.adr = a ? a.v : 0; S.x.capPct = 7.6;   /* 원문 매각 Cap 7.64% */
    } else if (k === 'dc' || k === 'retail') {
      S.x.rentPerPy = 0; S.x.vacPct = 0; S.x.capPct = 0; S.x.opexPct = 12;
      if (k === 'dc') S.x.dc = dcDefaults(S.asset, S.x.siteM2);
    } else if (k === 'mixed') {
      S.x.salePricePy = 0;
    }
    S.d = massOf(S.x) || S.d;
    S.autoLand = true; refreshAutoLand();
    renderInputs(); renderOut();
  }

  function refreshAutoLand() {
    if (!S.autoLand) return;
    var sv = solveLand(S.x, S.d, num(S.x.target, 12));
    if (isFinite(sv.v)) S.x.land = Math.round(sv.v);
    else {
      /* 목표를 맞추는 매입가가 없으면 — 물건 시트 값이 있으면 그 값을, 없으면 그대로 둡니다 */
      var la = landFromAsset(S.asset);
      if (la.v > 0) S.x.land = la.v;
    }
    S.out = model(S.x, S.d, S.x.land);
  }

  /* ── 결과 패널 ── */
  function pct(v, cls) { return '<b class="' + (cls || '') + '">' + (isFinite(v) ? n1(v) + '%' : '—') + '</b>'; }

  function renderDcOut() {
    var x = S.x, E = dcEngine();
    if (!E) { $('#dcOut').innerHTML = '<div class="dc-gate">DC 사업수지 모듈을 불러오지 못했습니다.</div>'; return; }
    var v = x.dc || (x.dc = dcDefaults(S.asset, x.siteM2));
    var r = E.calc(v);
    var h = '';
    h += '<div class="dc-kpis">';
    h += kpi('총사업비', n1(r.total) + '억', '토지 ' + n1(r.land) + ' + 건설 ' + n1(r.bld) + ' + 부대 ' + n1(r.fee), '');
    h += kpi('준공가치', n1(r.value) + '억', 'NOI ' + n1(r.noi) + ' ÷ Cap ' + n1(v.cap) + '%', '');
    h += kpi('개발이익', n1(r.profit) + '억', '준공가치 − 총사업비', r.profit >= 0 ? 'good' : 'bad');
    h += kpi('마진', n1(r.margin) + '%', '목표 ' + n1(v.tgt) + '%', r.margin >= 0 ? 'good' : 'bad');
    h += kpi('사업 IRR', isFinite(r.irr) ? n1(r.irr) + '%' : '—', '연 단위 · 단일 트랜치', isFinite(r.irr) ? (r.irr >= 0 ? 'good' : 'bad') : '');
    h += kpi('NOI (연)', n1(r.noi) + '억', '연 임대수입 ' + n1(r.gross) + '억', '');
    h += kpi('허용지가', isFinite(r.maxLand) ? n0(r.maxLand) + '억' : '—', '목표 마진 ' + n1(v.tgt) + '% 기준', 'strong');
    h += kpi('허용 평당가', isFinite(r.maxPerPy) ? n0(r.maxPerPy) + '만원/평' : '—', '현재 ' + n0(v.landp) + '만원/평', 'strong');
    h += '</div>';
    h += '<p class="dc-note">연면적 ' + n0(r.areaPy) + '평 · MW당 사업비 ' + n1(r.costPerMw) + '억 · MW당 연 임대 ' + n1(r.rentPerMw) + '억 · 공실 후 임대수입(EGI) ' + n1(r.egi) + '억</p>';

    h += '<section class="dc-block"><h3>① 사업비 구성 <span>(억원)</span></h3><div class="dc-scroll"><table class="dc-t"><thead><tr><th>항목</th><th>금액</th><th>산식</th></tr></thead><tbody>';
    h += '<tr><th>토지비</th><td class="b">' + n1(r.land) + '</td><td class="dc-src2">' + n0(v.land) + '평 × ' + n0(v.landp) + '만원/평</td></tr>';
    h += '<tr><th>건설비</th><td class="b">' + n1(r.bld) + '</td><td class="dc-src2">' + n0(r.areaPy) + '평(' + n0(v.mw) + 'MW × ' + n0(v.ppmw) + '평/MW) × ' + n0(v.bld) + '만원/평</td></tr>';
    h += '<tr><th>인입·인허가·부대비</th><td class="b">' + n1(r.fee) + '</td><td class="dc-src2">건설비 × ' + n1(v.fee) + '%</td></tr>';
    h += '<tr class="sum"><th>총사업비</th><td class="b">' + n1(r.total) + '</td><td class="dc-src2">토지 + 건설 + 부대</td></tr>';
    h += '</tbody></table></div></section>';

    h += '<section class="dc-block"><h3>② 연 임대수입 · NOI · 준공가치 <span>(억원/년)</span></h3><div class="dc-scroll"><table class="dc-t"><thead><tr><th>항목</th><th>금액</th><th>산식</th></tr></thead><tbody>';
    h += '<tr><th>연 임대수입(총)</th><td class="b">' + n1(r.gross) + '</td><td class="dc-src2">' + n0(r.areaPy) + '평 × ' + n1(v.rent) + '만원/평·월 × 12</td></tr>';
    h += '<tr><th>공실 ' + n1(v.vac) + '% 차감</th><td>-' + n1(r.gross - r.egi) + '</td><td class="dc-src2">유효임대수입 ' + n1(r.egi) + '억</td></tr>';
    h += '<tr><th>운영비 ' + n1(v.opex) + '%</th><td>-' + n1(r.egi - r.noi) + '</td><td class="dc-src2">유효임대수입 × ' + n1(v.opex) + '%</td></tr>';
    h += '<tr class="sum"><th>NOI</th><td class="b">' + n1(r.noi) + '</td><td class="dc-src2">EGI × (1 − ' + n1(v.opex) + '%)</td></tr>';
    h += '<tr class="sum"><th>준공가치</th><td class="b">' + n1(r.value) + '</td><td class="dc-src2">NOI ÷ Cap ' + n1(v.cap) + '%</td></tr>';
    h += '<tr class="sum"><th>개발이익</th><td class="b ' + (r.profit >= 0 ? 'pos' : 'neg') + '">' + n1(r.profit) + '</td><td class="dc-src2">준공가치 − 총사업비 · 마진 ' + n1(r.margin) + '%</td></tr>';
    h += '</tbody></table></div></section>';

    h += '<section class="dc-block"><h3>③ 평당 매입가 민감도 <span>(−30% ~ +30%, 7단)</span></h3><div class="dc-scroll"><table class="dc-t sens"><thead><tr><th>평당 매입가</th><th>토지비</th><th>총사업비</th><th>개발이익</th><th>마진</th><th>사업 IRR</th></tr></thead><tbody>';
    [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3].forEach(function (m) {
      var p2 = {};
      for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) p2[k] = v[k];
      p2.landp = num(v.landp) * (1 + m);
      var s = E.calc(p2);
      h += '<tr class="' + (m === 0 ? 'me' : '') + '"><th>' + n0(p2.landp) + '만' + (m === 0 ? ' (현재)' : '') + '</th>' +
        '<td>' + n1(s.land) + '</td><td>' + n1(s.total) + '</td>' +
        '<td class="' + (s.profit >= 0 ? 'pos' : 'neg') + '">' + n1(s.profit) + '</td>' +
        '<td class="' + (s.margin >= 0 ? 'pos' : 'neg') + '">' + n1(s.margin) + '%</td>' +
        '<td class="' + (isFinite(s.irr) ? (s.irr >= 0 ? 'pos' : 'neg') : '') + '">' + (isFinite(s.irr) ? n1(s.irr) + '%' : '—') + '</td></tr>';
    });
    h += '</tbody></table></div><p class="dc-note">행 = 평당 매입가 기준 ±30%(7단) · 토지비·총사업비·개발이익·마진·사업 IRR. 현재 입력 행을 강조했습니다.</p></section>';

    h += '<section class="dc-block"><h3>④ 가정치 · 출처 · 등급</h3><div class="dc-scroll"><table class="dc-t ass"><thead><tr><th>항목</th><th>값</th><th>출처</th><th>기준시점</th><th>등급</th></tr></thead><tbody>';
    dcAssumptions(v, r).forEach(function (row) {
      h += '<tr><th>' + esc(row.k) + '</th><td class="b">' + esc(row.v) + '</td><td class="dc-src2">' + esc(row.src) + '</td><td>' + esc(row.asOf) + '</td><td><span class="dc-g ' + gradeCls(row.grade) + '">' + esc(shortGrade(row.grade)) + '</span></td></tr>';
    });
    h += '</tbody></table></div>' +
      '<p class="dc-note">DC 전환 사업수지는 평당 매입가·MW·건설비·임대료 가정으로 계산하는 간이 모델입니다(연 단위·단일 트랜치·세금·금융비용 제외). 확정 = 시트·원문 / 실측 = 산출 / 추정 = 근거 있는 가정 / 미확인 = 출처 없음(직접 확인 필요).</p></section>';
    $('#dcOut').innerHTML = h;
  }

  function renderOut() {
    var o = S.out, x = S.x, d = S.d, T = TYPES[x.use] || TYPES.office;
    if (x.use === 'dc') { renderDcOut(); return; }
    var h = '';
    /* 경고 */
    if (!o.ok) {
      h += '<div class="dc-gate">⛔ <b>' + esc(o.gates[0] || '수지 산출 불가') + '</b><br><span>' +
        esc(o.gates.slice(1).join(' · ')) + '</span></div>';
    } else {
      if (isFinite(o.gopMargin) && o.gopMargin > 55) {
        h += '<div class="dc-warn">⚠️ 호텔 NOI 마진이 <b>' + n1(o.gopMargin) + '%</b>로 높습니다 — 원문(와이즈파크 모델)의 실당 운영비가 81실 모델을 213실로 나눈 값이라 과소합니다. 아래 <b>운영비 보정</b> 배수를 올려 실제 운영 수준으로 맞춰 보세요.</div>';
      }
      var unk = assumptions(x, d).filter(function (r) { return /미확인/.test(r.grade); }).length;
      if (unk) h += '<div class="dc-warn">⚠️ 가정치 ' + unk + '건이 <b>미확인</b>입니다 — 아래 가정치 표에서 출처·등급을 확인하고, 확인된 값으로 바꿔 주세요. 공사비·수입 가정이 들어간 IRR만 표시합니다.</div>';
    }
    /* KPI */
    var sv = solveLand(x, d, num(x.target, 12));
    h += '<div class="dc-kpis">';
    h += kpi('총사업비', o.ok ? n0(o.cost) + '억' : '—', '토지 ' + n0(o.land) + ' + 공사비 ' + n0(o.build) + ' + 부대', '');
    h += kpi('사업 IRR', o.ok ? pct(o.irr) : '—', '무차입 · 공사비 포함', o.ok ? (o.irr >= x.target ? 'good' : 'bad') : '');
    h += kpi('레버리지 IRR', o.ok ? pct(o.eqIrr) : '—', 'LTV ' + n0(x.ltv) + '% · 원금만기', '');
    h += kpi('역산 최대 매입가', isFinite(sv.v) ? n0(sv.v) + '억' : '계산 불가',
      isFinite(sv.v) ? ('평당 ' + n0(sv.v * 1e4 / Math.max(1, o.sitePy)) + '만원 · 목표 ' + n1(x.target) + '%')
        : (/못 미침/.test(sv.why || '') ? '목표 수익률을 만족하는 매입가 없음' : (sv.why || '')), 'strong');
    h += kpi('순이익(누적)', o.ok ? n0(o.profit) + '억' : '—', isFinite(o.margin) ? '총사업비 대비 ' + n1(o.margin) + '%' : '', o.profit > 0 ? 'good' : 'bad');
    h += kpi('NPV @' + n1(x.target) + '%', o.ok ? n0(o.npv) + '억' : '—', '목표 수익률 할인', o.npv > 0 ? 'good' : 'bad');
    h += '</div>';

    /* 사업비 구성 */
    h += '<section class="dc-block"><h3>① 사업비 구성 <span>(억원)</span></h3><table class="dc-t"><thead><tr><th>항목</th><th>금액</th><th>평당</th><th>비중</th><th>출처·등급</th></tr></thead><tbody>';
    var rowsCost = [
      ['토지 매입가', o.land, S.autoLand ? '역산값(목표 ' + n1(x.target) + '%)' : '입력/물건 시트', S.autoLand ? '추정(역산)' : '직접입력'],
      ['취득 부대비용 ' + n1(x.acqPct) + '%', o.acq, '취득세·등기', '확정(법령)·일부 가정'],
      ['공사비 ' + n0(x.buildCost) + '만원/평 × ' + n0(o.gfaPy) + '평', o.build, buildInfo(x, T).src.slice(0, 28), buildInfo(x, T).grade],
      ['설계·감리·인허가 ' + n1(x.designPct) + '%', o.design, '공사비 대비', '미확인'],
      ['예비비 ' + n1(x.reservePct) + '%', o.reserve, '공사비 대비', '미확인']
    ];
    rowsCost.forEach(function (r, ri) {
      var perPy = ri < 2 ? (o.sitePy > 0 ? r[1] * 1e4 / o.sitePy : NaN) : (o.gfaPy > 0 ? r[1] * 1e4 / o.gfaPy : NaN);
      h += '<tr><th>' + esc(r[0]) + '</th><td class="b">' + n0(r[1]) + '</td><td>' + n0(perPy) + '</td><td>' +
        n1(o.cost > 0 ? r[1] / o.cost * 100 : NaN) + '%</td><td class="dc-src2">' + esc(r[2]) + ' <span class="dc-g ' + gradeCls(r[3]) + '">' + esc(shortGrade(r[3])) + '</span></td></tr>';
    });
    h += '<tr class="sum"><th>총사업비</th><td class="b">' + n0(o.cost) + '</td><td>' + n0(o.costPerPy) + '</td><td>100%</td><td class="dc-src2">공사비 포함 · 금융비 제외</td></tr>';
    if (o.ok) {
      h += '<tr><th>레버리지 금융비(참고)</th><td>' + n1(o.devInterest) + '</td><td>—</td><td>—</td><td class="dc-src2">개발기 이자 ' + n1(x.devYears) + '년 · 금리 ' + n1(x.finRate) + '% <span class="dc-g unk">미확인</span></td></tr>';
      h += '<tr><th>자기자본 / 대출</th><td>' + n0(o.equity) + ' / ' + n0(o.debt) + '</td><td>—</td><td>—</td><td class="dc-src2">LTV ' + n0(x.ltv) + '%</td></tr>';
    }
    h += '</tbody></table></section>';

    /* 수입·NOI */
    h += '<section class="dc-block"><h3>② 수입 · ' + (T.rev === 'sale' ? '분양' : 'NOI') + ' <span>(억원/년)</span></h3><table class="dc-t">';
    if (o.revRows.length) {
      o.revRows.forEach(function (r) {
        h += '<tr><th>' + esc(r[0]) + '</th><td class="b">' + n0(r[1]) + '</td></tr>';
      });
      if (T.rev !== 'sale') h += '<tr class="sum"><th>NOI</th><td class="b">' + n0(o.noi1) + '</td></tr>';
      h += '<tr><th>GOI Cap (NOI ÷ 총사업비)</th><td class="b">' + (o.cost > 0 ? n1(o.noi1 / o.cost * 100) : '—') + '%</td></tr>';
      if (T.rev !== 'sale') {
        h += '<tr><th>Exit Cap ' + n1(x.capPct) + '%</th><td class="b">' + (isFinite(o.exitVal) ? n0(o.exitVal) + '억' : '—') + '</td></tr>';
        h += '<tr><th>보유 ' + n0(o.H) + '년 · 매각 ' + esc(o.exitNote) + '</th><td class="b">' + (isFinite(o.netSale) ? n0(o.netSale) + '억' : '—') + '</td></tr>';
      }
    } else {
      h += '<tr><td class="dc-empty">' + esc(T.rev === 'hotel' ? '객실 수·OCC·ADR 을 입력하면 호텔 수입이 계산됩니다.' : (T.rev === 'sale' ? '평당 분양가를 입력하면 분양수입이 계산됩니다.' : '평당 임대료·운영비율을 입력하면 임대수입이 계산됩니다.')) + '</td></tr>';
    }
    h += '</table></section>';

    /* 현금흐름 */
    if (o.ok && o.cf.length) {
      h += '<section class="dc-block"><h3>③ 연도별 현금흐름 <span>(억원)</span></h3><div class="dc-scroll"><table class="dc-t lite"><thead><tr><th>연차</th><th>현금흐름</th><th>누적</th><th>구분</th></tr></thead><tbody>';
      var cum = 0;
      o.cf.forEach(function (v, i) {
        cum += v;
        var stage = i === 0 ? '토지' : (i <= o.Td ? '공사' : (i === o.tH ? '준공·매각' : '운영'));
        h += '<tr><td>' + i + '년차</td><td class="b ' + (v < 0 ? 'neg' : 'pos') + '">' + (v > 0 ? '+' : '') + n1(v) + '</td><td>' +
          (cum > 0 ? '+' : '') + n1(cum) + '</td><td>' + stage + '</td></tr>';
      });
      h += '</tbody></table></div></section>';
    }

    /* 민감도 */
    if (o.ok && isFinite(o.irr)) {
      h += '<section class="dc-block"><h3>④ 매입가 조정 → IRR 변화 <span>(가격을 바꿔보면 수익률이 이렇게 바뀝니다)</span></h3>' +
        '<div class="dc-scroll"><table class="dc-t sens"><thead><tr><th>매입가</th><th>평당</th><th>총사업비</th><th>사업 IRR</th><th>레버리지 IRR</th><th>순이익</th><th>목표 대비</th></tr></thead><tbody>';
      var base = o.land;
      [-30, -20, -10, 0, 10, 20, 30].forEach(function (p) {
        var L = Math.max(0, base * (1 + p / 100));
        var m = model(x, d, L);
        var okv = m.ok && isFinite(m.irr);
        var dlt = okv ? m.irr - x.target : NaN;
        h += '<tr class="' + (p === 0 ? 'me' : '') + '"><th>' + (p > 0 ? '+' : '') + p + '% · ' + n0(L) + '억</th><td>' + n0(L * 1e4 / Math.max(1, o.sitePy)) + '</td><td>' +
          n0(m.cost) + '</td><td class="b ' + (okv ? (m.irr >= x.target ? 'pos' : 'neg') : '') + '">' + (okv ? n1(m.irr) + '%' : '—') + '</td><td>' +
          (isFinite(m.eqIrr) ? n1(m.eqIrr) + '%' : '—') + '</td><td>' + n0(m.profit) + '</td><td>' +
          (isFinite(dlt) ? (dlt > 0 ? '+' : '') + n1(dlt) + '%p' : '—') + '</td></tr>';
      });
      h += '</tbody></table></div>' +
        '<p class="dc-note">목표 ' + n1(x.target) + '%를 넘는 매입가 구간이 지불 가능한 상한입니다. 역산 최대 매입가 ' + (isFinite(sv.v) ? n0(sv.v) + '억' : '계산 불가') + '.</p></section>';
    }

    /* 가정치 표 */
    h += '<section class="dc-block"><h3>⑤ 가정치 · 출처 · 등급</h3><div class="dc-scroll"><table class="dc-t ass"><thead><tr><th>항목</th><th>값</th><th>출처</th><th>기준시점</th><th>등급</th></tr></thead><tbody>';
    assumptions(x, d).forEach(function (r) {
      h += '<tr><th>' + esc(r.k) + '</th><td class="b">' + esc(r.v) + '</td><td class="dc-src2">' + esc(r.src) + '</td><td>' + esc(r.asOf) + '</td><td><span class="dc-g ' + gradeCls(r.grade) + '">' + esc(shortGrade(r.grade)) + '</span></td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<p class="dc-note">확정 = 등기·계약·법령·원본 데이터 / 실측 = 도면·산출 / 추정 = 근거 있는 가정 / 미확인 = 출처 없음(직접 확인 필요). ' +
      '등기상 소유자·지분·권리관계는 이 계산의 입력이 아닙니다(참고 정보).</p></section>';

    $('#dcOut').innerHTML = h;
  }

  function kpi(label, value, sub, cls) {
    return '<div class="dc-kpi' + (cls ? ' ' + cls : '') + '"><span class="dc-kpi-l">' + esc(label) + '</span>' +
      '<span class="dc-kpi-v">' + value + '</span><span class="dc-kpi-s">' + esc(sub) + '</span></div>';
  }

  /* ─────────────── 9. 물건 상세 진입 버튼 ─────────────── */
  function injectButtons() {
    if (!canUse()) return;
    var acts = $('.detail-actions');
    if (acts && !$('[data-devcase]', acts)) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'action-btn devsim';
      b.setAttribute('data-devcase', '1');
      b.innerHTML = '📊 개발 수지';
      b.title = '신축·개발 사업수지 — 대지면적·용도·개발유형을 그대로 받아 공사비 포함 사업수지·IRR·역산 매입가를 계산합니다 (기존 자산 임대수익·밸류애드는 📊 밸류에이션)';
      /* 📊 밸류에이션 버튼(app.js) 앞에 넣어 🧱 개략 가설계 · 📊 개발 수지 · 📊 밸류에이션 순으로 나란히 둡니다 (2026-12-15) */
      var anchor = $('[data-act="simulate"]', acts) || $('.da-more', acts);
      if (anchor) acts.insertBefore(b, anchor); else acts.appendChild(b);
    }
  }
  function currentAsset() {
    try {
      var st = window.naiMap && window.naiMap.state;
      if (!st || !st.selectedId || !st.index) return null;
      return st.index[st.selectedId] || null;
    } catch (e) { return null; }
  }
  function mount() {
    injectButtons();
    if (S.mounts) return;
    S.mounts = true;
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () {
        if (S._mt) return;
        S._mt = setTimeout(function () { S._mt = null; injectButtons(); }, 200);
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest || !t.closest('[data-devcase]')) return;
      e.preventDefault();
      var a = currentAsset();
      if (!a) { toast('물건을 먼저 선택하세요.', true); return; }
      open({ asset: a });
    });
  }

  window.NAI_DEVCASE = {
    open: open, close: close, state: S, model: model, solveLand: solveLand,
    calc: function (x) { var d = massOf(x); return model(x, d, num(x.land)); },
    types: TYPES, profiles: PROFILES, assumptions: assumptions,
    canUse: canUse, mount: mount, render: function () { renderInputs(); renderOut(); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
