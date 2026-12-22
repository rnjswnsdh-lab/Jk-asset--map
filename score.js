/* =============================================================================
   딜브릿지 (DealBridge) — 매입가 기준 수익성 · 밸류애드 가능성 · 순위 (score.js)
   -----------------------------------------------------------------------------
   2026-12-23 대표 지시: "딜브릿지랑 NBL에도 개략설계·밸류에이션 부분을 똑같이 반영해 줘."
   → JK 캐피탈마켓(cм-score.js, 잣대 v1)에서 확정한 장치를 딜브릿지 물건 데이터에 맞춰 이식.

   · 잣대 v1 — 모든 물건에 같은 함수(scoreOf)를 적용. 순위는 하드코딩이 아니라 계산 결과.
   · 구성(100점): 수익성 40 · 밸류애드 25 · 만기·매각 진행도 20 · 자본구조 신뢰도 15.
       수익성  = 매입 원본가(없으면 기준가)로 매수했을 때 레버리지 IRR을 요구수익률
                 (코어 앤 코어플러스 7.0 / 밸류애드 12.0 / 오퍼튜닉 18.0 — 사내 기준)과 비교
       밸류애드 = 허용 용적률(NAI_FAR) − 현황 용적률(NAI_FAR bld)
       진행도  = 상태(우협·RFP·매각 추진·출현 예상…) + 만기 시점
       자본구조 = 자본구조 신뢰도 등급(A/B/C — facts에 있을 때만)
   · 수익률 계산은 사이트 밸류에이션 엔진(NAI_VAL_CORE.calc)을 그대로 호출합니다.
   · 값이 없는 물건은 추정하지 않고 사유(매입가 미공개·면적 미기재·호텔 등)를 그대로 보입니다.
   · 시장 지표: OAAB_MKT_DASH (CM DA1 2026 2Q/3Q · Rsquare 25.4Q) — 딜브릿지 시장데이터 원본.
   · 용적률 조사본: far_data.js (window.NAI_FAR, 2026-12-23 토지이음·조례·건축물대장 조회).
   공개 API: window.NAI_SCORE
   ========================================================================== */
(function () {
  'use strict';

  var VER = 'v1';

  /* ─────────────── 가정 상수 (화면 표시용 문자열 포함) — CM 잣대 v1과 동일 ─────────────── */
  var ASSUME = {
    opexRatio: 0.25,          /* 관리비·운영비 = 유효임대수입의 25% (NOI = 75%) */
    rentGrowthPct: 2.0,       /* 임대료·운영비 상승 2.0%/년 */
    holdYears: 3,             /* 보유 3년 */
    exitCostPct: 0.5,         /* 매각 부대비용 0.5% */
    acqCostPct: { office: 6.4, logistics: 4.6 },   /* 취득세·부대비 — 사이트 밸류에이션 관행 */
    ltvDefault: 60,
    rateDefault: { office: 4.6, logistics: 5.0 },
    weights: { profit: 40, va: 25, progress: 20, cap: 15 }
  };
  var ASSUME_TXT = '오피스·물류 가정 상수(' + VER + '): 관리비·운영비 25% · 임대료 상승 2%/년 · 보유 3년 · ' +
    '취득 부대비 6.4%(오피스)/4.6%(물류) · 매각 부대비 0.5% · Exit Cap = 권역 시장 Cap(2026 3Q) · ' +
    '임대료·공실·Cap = 딜브릿지 시장 대시보드(CM DA1 2026 2Q · 2026 3Q · Rsquare 25.4Q) · ' +
    'LTV·금리 = 물건 기록(facts, 없으면 LTV 60% · 금리 오피스 4.6%/물류 5.0%) · ' +
    'NOI = 권역 평균임대료 × 연면적 × (1−공실) × 75%';

  /* 요구수익률 — valuation.js 의 VA_PROFILE 을 그대로 읽습니다(사내 기준, 2026-12-23 대표 확정). */
  function reqProfiles() {
    var P = window.NAI_VAL_CORE && window.NAI_VAL_CORE.VA_PROFILE;
    if (P && P['코어 앤 코어플러스'] && P['밸류애드'] && P['오퍼튜닉']) {
      return { core: Number(P['코어 앤 코어플러스'].irr), va: Number(P['밸류애드'].irr), opp: Number(P['오퍼튜닉'].irr), src: 'VA_PROFILE' };
    }
    return { core: 7.0, va: 12.0, opp: 18.0, src: '상수' };
  }

  /* ─────────────── 확인된 매입 원본가 (CM 잣대 v1과 같은 사실값) ─────────────── */
  var KNOWN_BUY = {
    'off-063': { v: 1157, basis: '매입가(2024.3Q)', note: '우협 제시 1,460억' },
    'off-rst-025': { v: 2023, basis: '실거래 매입가(2024.06)', note: '거론가 2,400억' },
    'deal-shilla-cheonan': { v: 760, basis: '매입가(2019.07)', note: '장부가 723억 · 시장 예상 800~900억' },
    'hotel-op-007': { v: 540, basis: '매입가(2023)', note: '매입 Cap Rate 약 7%' }
  };
  /* 매입가 미공개 → 공시 자산총계(장부가) 기준으로만 보여 줍니다(가정 아님, 공시 수치). */
  var FALLBACK_PRICE = {
    'log-rst-007': { v: 607, basis: '자산총계(장부가) 607억 · 매입가 미공개', note: '에쿼티 148 + 부채 459 (K-REITS 공시 2026-11-23)' }
  };
  /* 호텔 — 임대수익 모델 제외(사유 표시). 지표 entry cap 이 확인되는 건만 숫자. */
  var HOTEL_ENTRY = {
    'hotel-op-007': { entryCap: 7.0, src: '시트 facts 매입 Cap Rate 약 7%' },
    'deal-shilla-cheonan': { entryCap: 46 / 760 * 100, src: 'EBITDA 약 46억 ÷ 매입가 760억' }
  };
  var MAT_EXTRA = { 'deal-shilla-cheonan': '2027.09(대출)' };
  function matText(p) { return String((p && p.mat) || MAT_EXTRA[p && p.id] || ''); }

  /* ─────────────── 표시 유틸 ─────────────── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function comma(n) {
    var s = String(Math.round(n));
    var neg = s.charAt(0) === '-';
    if (neg) s = s.slice(1);
    s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }
  function eok(v) { return (v == null || !isFinite(v)) ? '—' : comma(v) + '억'; }
  function n1(v) { return (v == null || !isFinite(v)) ? '—' : (Math.round(v * 10) / 10).toFixed(1); }
  function n2(v) { return (v == null || !isFinite(v)) ? '—' : (Math.round(v * 100) / 100).toFixed(2); }
  function sgn(v, d) { if (v == null || !isFinite(v)) return '—'; return (v > 0 ? '+' : '') + (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d) + '%'; }
  function num(v) { var x = Number(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(x) ? x : 0; }

  /* ─────────────── 딜브릿지 물건 → 잣대 입력(prop 모양) ─────────────── */
  function assetsAll() {
    var st = window.naiMap && window.naiMap.state;
    return (st && st.assets) || [];
  }
  function isAucAsset(a) {
    return !!(a && (/^auc-/i.test(String(a.id || '')) || a.status_group === '경·공매' || String(a.sub_type || '') === '법원경매' || String(a.sub_type || '') === '공매'));
  }
  function secOf(a) {
    var s = a && a.sector;
    if (s === 'office') return '오피스';
    if (s === 'logistics') return '물류';
    if (s === 'hotel') return '호텔';
    return '';
  }
  function officeRegion(p) {
    var r = String((p && p.region) || '') + ' ' + String((p && p.where) || '') + ' ' + String((p && p.name) || '');
    if (/\b(CBD|GBD|YBD|BBD)\b/i.test(r)) return r.match(/\b(CBD|GBD|YBD|BBD)\b/i)[1].toUpperCase();
    if (/강남|서초|GBD|테헤란|역삼|선릉/.test(r)) return 'GBD';
    if (/여의도|영등포|YBD/.test(r)) return 'YBD';
    if (/중구|종로|CBD|을지로|명동|광화문|시청/.test(r)) return 'CBD';
    if (/판교|분당|성남|BBD/.test(r)) return 'BBD';
    return 'Others';
  }
  function isSeoul(p) {
    var r = String((p && p.region) || '') + ' ' + String((p && p.where) || '');
    return /서울/.test(r) || /\b(CBD|GBD|YBD|BBD)\b/i.test(r);
  }

  function factsOf(a) {
    if (window.NAI_VAL_CORE && window.NAI_VAL_CORE.assetFactsMap) {
      try { return window.NAI_VAL_CORE.assetFactsMap(a) || {}; } catch (e) { /* noop */ }
    }
    var m = {};
    ((a && a.facts) || []).forEach(function (f) { if (f && f.label && !m[f.label]) m[f.label] = String(f.value == null ? '' : f.value); });
    return m;
  }
  function areaOf(a) {
    var s = String((a && a.scale_info) || '') + ' ' + String((a && a.notes) || '');
    var fm = factsOf(a);
    var fk = ['연면적', '건물연면적', '전용면적', '면적'];
    for (var i = 0; i < fk.length; i++) {
      var fv = String(fm[fk[i]] || '');
      var mf = fv.match(/([\d,]+(?:\.\d+)?)\s*(평|㎡)/);
      if (mf) { var vv = num(mf[1].replace(/,/g, '')); var r0 = mf[2] === '㎡' ? vv / 3.305785 : vv; if (r0 > 0) return Math.round(r0 * 10) / 10; }
    }
    /* 연면적·매각면적·건물면적 우선 (대지면적을 연면적으로 쓰지 않습니다) */
    var m = s.match(/(?:연면적|매각\s*면적|건물\s*면적|건물|전용\s*면적)\s*([\d,\.]+)\s*(평|㎡)/);
    if (m) { var x = num(m[1].replace(/,/g, '')); return m[2] === '㎡' ? Math.round(x / 3.305785 * 10) / 10 : x; }
    /* 라벨 없는 면적 — 대지·부지·토지 표기는 건넜습니다 */
    var re = /([\d,\.]+)\s*(평|㎡)/g, mm;
    while ((mm = re.exec(s)) !== null) {
      var head = s.slice(Math.max(0, mm.index - 12), mm.index);
      if (/(대지|부지|토지|매입면적|필지|분양\s*가)/.test(head)) continue;
      var x2 = num(mm[1].replace(/,/g, ''));
      if (x2 > 0) return mm[2] === '㎡' ? Math.round(x2 / 3.305785 * 10) / 10 : x2;
    }
    return 0;
  }

  /* 매입·기준가 — ① 확인된 매입 원본 ② facts 매입가 ③ price_info 라벨 금액 ④ 장부가 */
  function priceOf(a) {
    var id = a && a.id;
    if (KNOWN_BUY[id]) { var k = KNOWN_BUY[id]; return { v: k.v, basis: k.basis, note: k.note || '', kind: 'buy' }; }
    if (FALLBACK_PRICE[id]) { var fb = FALLBACK_PRICE[id]; return { v: fb.v, basis: fb.basis, note: fb.note || '', kind: 'book' }; }
    var fm = factsOf(a);
    var keys = ['매입가', '매입가/추정가', '매입가격', '취득가', '매입금액'];
    for (var i = 0; i < keys.length; i++) {
      var fv = String(fm[keys[i]] || '');
      var mm = fv.match(/([\d,]+(?:\.\d+)?)\s*억/);
      if (mm) return { v: Number(mm[1].replace(/,/g, '')), basis: '매입가(facts)', note: '', kind: 'buy' };
    }
    var pi = String((a && a.price_info) || '');
    var v = window.NAI_VAL_CORE && window.NAI_VAL_CORE.priceOf ? (function () { try { return Number(window.NAI_VAL_CORE.priceOf(a)) || 0; } catch (e) { return 0; } })() : 0;
    if (!(v > 0)) return null;
    /* 금액 라벨로 매입/기준가를 구분 — 'PF 잔액 4,400억' 같은 다른 금액을 매입가로 잡지 않습니다 */
    var isBuy = /(?:매입가|매입\s*금액|매입원가|매입|취득가|인수가|거래가)\s*[:：]?\s*(?:약\s*)?(?:[\d,]+(?:\.\d+)?\s*조\s*)?[\d,]+(?:\.\d+)?\s*억/.test(pi);
    var isRef = !isBuy && /(?:매각가|희망\s*매각가|매각\s*희망가|매각|제안가|매수\s*제안가|분양가|가격)\s*[:：]?\s*(?:약\s*)?(?:[\d,]+(?:\.\d+)?\s*조\s*)?[\d,]+(?:\.\d+)?\s*억/.test(pi);
    return { v: v, basis: isBuy ? '매입가(물건 기록)' : (isRef ? '매각가·제안가(물건 기록)' : '기준가(물건 기록)'), note: '', kind: isBuy ? 'buy' : 'ref' };
  }

  function capInfoOf(p) {
    var a = p && p._raw;
    var fm = factsOf(a);
    var out = { ltv: null, rate: null, grade: '', txt: '', src: '' };
    var txts = [];
    Object.keys(fm).forEach(function (k) {
      var v = String(fm[k] || '');
      if (/LTV/i.test(k) || /LTV/i.test(v)) {
        var lm = v.match(/LTV[^0-9]{0,14}(\d+(?:\.\d+)?)(?:\s*[~∼]\s*(\d+(?:\.\d+)?))?\s*%/i) || (k.match(/LTV/i) ? v.match(/(\d+(?:\.\d+)?)(?:\s*[~∼]\s*(\d+(?:\.\d+)?))?\s*%/) : null);
        if (lm && out.ltv == null) out.ltv = lm[2] ? (Number(lm[1]) + Number(lm[2])) / 2 : Number(lm[1]);
        txts.push(k + ' ' + v);
      }
      if (/금리|이자율|조달/.test(k)) {
        var rm = v.match(/(\d+(?:\.\d+)?)(?:\s*[~∼]\s*(\d+(?:\.\d+)?))?\s*%/);
        if (rm && out.rate == null) out.rate = rm[2] ? (Number(rm[1]) + Number(rm[2])) / 2 : Number(rm[1]);
        txts.push(k + ' ' + v);
      }
      if (/자본구조|등급|신뢰도/.test(k) && /^[ABC]\b|^[ABC]\s*[-—–]/.test(v) && !out.grade) out.grade = v;
    });
    out.txt = txts.join(' · ');
    return out;
  }

  function propOf(a) {
    if (!a || !a.id) return null;
    if (a._scprop && a._scprop._v === VER) return a._scprop;
    var sec = secOf(a);
    if (!sec) return null;
    if (isAucAsset(a)) return null;
    var pr = priceOf(a);
    var o = {
      _v: VER, _raw: a, id: a.id, name: a.name || a.id, sec: sec,
      region: a.region || '', where: a.address || '', zone: '',
      area: areaOf(a), value: pr ? pr.v : null, basis: pr ? pr.basis : '',
      _pr: pr, status: a.status || '', mat: a.maturity_schedule || a.mat || '',
      owner: String(a.owner_amc || a.owner || '').trim()
    };
    a._scprop = o;
    return o;
  }

  /* ─────────────── 시장 지표 (OAAB_MKT_DASH) ─────────────── */
  function dash() { return window.OAAB_MKT_DASH || { sectors: {} }; }
  function seriesOf(sec, key) {
    var s = (dash().sectors || {})[sec] || {};
    var arr = s.series || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].key === key) return arr[i];
    return null;
  }
  function latestOf(sec, key, label) {
    var ser = seriesOf(sec, key);
    if (!ser) return null;
    var keys = ser.keys || ser.labels || [];
    var idx = -1;
    for (var i = 0; i < keys.length; i++) if (keys[i] === label) idx = i;
    if (idx < 0) return null;
    var vals = (ser.values || [])[idx] || [];
    for (var v = vals.length - 1; v >= 0; v--) {
      if (vals[v] !== null && vals[v] !== undefined && isFinite(vals[v])) return vals[v];
    }
    return null;
  }
  function marketOf(p, opts) {
    if (!p) return null;
    opts = opts || {};
    if (p.sec === '오피스') {
      if (!opts.allowNonSeoul && !isSeoul(p)) return null;
      var r = p.regionKey || officeRegion(p);
      var rent = latestOf('office', 'rent', r), vac = latestOf('office', 'vac', r), cap = latestOf('office', 'cap', r);
      if (rent == null || vac == null || cap == null) return null;
      return { rentWon: rent * 1000, vacPct: vac, capPct: cap, regionLabel: r,
        src: '딜브릿지 시장 대시보드 · CM DA1 2026 2Q 임대료·공실 · 2026 3Q Cap · ' + r };
    }
    if (p.sec === '물류') {
      var lr = latestOf('logistics', 'rent', '상온'), lv = latestOf('logistics', 'vac', '상온');
      var capKey = opts.capKey || '수도권';
      var lc = latestOf('logistics', 'cap', capKey) || latestOf('logistics', 'cap', '수도권');
      if (lr == null || lv == null || lc == null) return null;
      return { rentWon: lr * 10000, vacPct: lv, capPct: lc, regionLabel: '상온 · ' + capKey,
        src: '딜브릿지 시장 대시보드 · Rsquare 25.4Q 임대료·공실 · Cap · 물류 상온/' + capKey };
    }
    return null;
  }

  /* ─────────────── 용적률 (NAI_FAR — far_data.js) ─────────────── */
  function farOf(p) {
    var FAR = window.NAI_FAR || window.JKCM_FAR || {};
    var f = (FAR.items || {})[p.id];
    var un = (FAR.unresolved || {})[p.id];
    if (!f) return { ok: false, reason: un ? un.note : '용적률 미조회(조사본 없음)', cur: null, allowed: null, headroom: null, note: '' };
    var b = f.bld || {};
    var cur = (b.far != null && isFinite(b.far)) ? Number(b.far)
      : ((b.siteM2 > 0 && b.gfaM2 > 0) ? Math.round(b.gfaM2 / b.siteM2 * 1000) / 10 : null);
    var allowed = (p.sec === '호텔' && f.hotelFar > 0) ? Number(f.hotelFar)
      : ((f.officeFar > 0) ? Number(f.officeFar) : null);
    var head = (cur != null && allowed != null) ? Math.round((allowed - cur) * 10) / 10 : null;
    return {
      ok: true, cur: cur, allowed: allowed, headroom: head,
      zone: f.zone || '', grade: f.officeGrade || '', note: f.note || '',
      useLabel: f.useLabel || '', districtNote: f.districtNote || '', hotelFar: f.hotelFar || null
    };
  }

  /* ─────────────── 진행도 (상태 + 만기) ─────────────── */
  function statusInfo(p) {
    var txt = String(p.status || '') + ' ' + String((p._raw && p._raw.status_group) || '');
    if (/매각 완료|매각완료|종결|지분 인수 완료|거래완료/.test(txt)) return { cls: 'done', score: 0 };
    if (/우협|클로징|입찰|RFP|매매계약|경쟁입찰|우선협상|매각 주관/.test(txt)) return { cls: 'active', score: 95 };
    if (/티저|마케팅|매물화|매각 추진|매각 예정|인수 추진|원매자|잠재 매수자|수의계약|매각 검토|매각 착수|매각자문사 선정|보유자산 매각 방침|매각 방침|전환 진행/.test(txt)) return { cls: 'market', score: 75 };
    if (/출현 예상|만기 도래|만기 대응|만기연장|개발 전환|리파이낸싱|임대 재구성|매각 검토 중/.test(txt)) return { cls: 'upcoming', score: 60 };
    if (/중단|철회|무산|미종결|재추진|재개|재결정|연장|경과|응찰 없음/.test(txt)) return { cls: 'stalled', score: 35 };
    return { cls: '', score: String(txt).trim() ? 50 : 45 };
  }
  function matInfo(p) {
    var m = matText(p);
    if (!m.trim()) return { score: 40, label: '만기 미기재' };
    if (/경과/.test(m)) return { score: 100, label: m };
    var mm = m.match(/(20\d\d|(?:^|\D)(2\d)\.)/);
    var y = 0;
    if (mm) {
      if (mm[1].length === 4) y = Number(mm[1]);
      else y = 2000 + Number(mm[2] || mm[1].replace(/\D/g, ''));
    }
    if (!y) return { score: 40, label: m };
    var q = m.match(/([1-4])\s*Q/);
    var h = m.match(/([12])\s*H/);
    var qn = q ? Number(q[1]) : (h ? (h[1] === '1' ? 1 : 3) : 2);
    var pos = y * 4 + qn;
    var now = 2026 * 4 + 4;
    var d = pos - now;
    if (/이후/.test(m)) d += 2;
    var sc = d <= 0 ? 100 : (d <= 1 ? 95 : (d <= 2 ? 85 : (d <= 4 ? 70 : (d <= 6 ? 55 : (d <= 8 ? 40 : 25)))));
    return { score: sc, label: m };
  }
  function progressOf(p) {
    var st = statusInfo(p), mt = matInfo(p);
    var done = st.cls === 'done';
    return { done: done, statusScore: st.score, matScore: mt.score, score: done ? 0 : Math.round((st.score * 0.6 + mt.score * 0.4) * 10) / 10, statusCls: st.cls, matLabel: mt.label };
  }

  /* ─────────────── 밸류에이션 엔진 호출 (NAI_VAL_CORE.calc) ─────────────── */
  function buildInp(p, px, mk, ltv, rate, areaPy) {
    var sec = p.sec === '물류' ? 'logistics' : 'office';
    var acq = sec === 'logistics' ? ASSUME.acqCostPct.logistics : ASSUME.acqCostPct.office;
    var area = (areaPy != null) ? Number(areaPy) : (Number(p.area) || 0);
    var eff = area * mk.rentWon * 12 / 1e8;
    var income1 = eff * (1 - mk.vacPct / 100);
    var opex = income1 * ASSUME.opexRatio;
    return {
      name: p.name, sector: sec, area_py: area, hold_years: ASSUME.holdYears,
      anchor: 'price', price_eok: px, entry_cap: 0, acq_cost_pct: acq,
      exit_cost_pct: ASSUME.exitCostPct, exit_cap_pct: mk.capPct,
      rent_mode: 'pyeong', rent_annual: 0, rent_per_py_month: mk.rentWon, rf_months: 0,
      other_income: 0, vacancy_pct: mk.vacPct, rent_growth_pct: ASSUME.rentGrowthPct,
      opex: opex, opex_growth_pct: ASSUME.rentGrowthPct, other_cost: 0,
      capex_initial: 0, capex_annual: 0, exit_capex: 0, add_noi: 0, add_noi_start: 2,
      ltv_senior: ltv, ltv_mezz: 0, deposit_eok: 0,
      s_rate1: rate, s_rate2: rate, s_rate3: rate,
      m_rate1: 0, m_rate2: 0, m_rate3: 0,
      target_irr: 7, asset_id: p.id
    };
  }
  function coreCalc(inp) {
    var C = window.NAI_VAL_CORE;
    if (!C || !C.calc) return null;
    try { return C.calc(inp); } catch (e) { return null; }
  }
  function irrOfInp(inp) {
    var r = coreCalc(inp);
    if (!r) return NaN;
    if (isFinite(r.levIrr)) return r.levIrr * 100;
    if (isFinite(r.unlevIrr)) return r.unlevIrr * 100;
    return NaN;
  }
  function solvePrice(p, mk, ltv, rate, target, basePx, areaPy) {
    if (!window.NAI_VAL_CORE || !window.NAI_VAL_CORE.calc) return NaN;
    var f = function (x) { var inp = buildInp(p, x, mk, ltv, rate, areaPy); inp.price_eok = x; return irrOfInp(inp); };
    var bx = (basePx > 0) ? basePx : 1000;
    var vb = f(bx);
    var lo = bx, hi = bx, g, cur, v;
    if (isFinite(vb) && Math.abs(vb - target) < 1e-9) return bx;
    if (!isFinite(vb) || vb > target) {
      g = 0;
      while (g++ < 80) {
        hi = hi * 1.3;
        v = f(hi);
        if (isFinite(v) && v <= target) break;
        if (g >= 80) return NaN;
      }
      lo = bx;
    } else {
      g = 0; cur = bx;
      var found = false;
      while (g++ < 140) {
        cur = cur / 1.15;
        v = f(cur);
        if (!isFinite(v) || v > target) { lo = cur; found = true; break; }
        if (Math.abs(v - target) < 1e-9) return cur;
        if (cur < 0.5) break;
      }
      if (!found) return NaN;
      hi = bx;
    }
    for (var i = 0; i < 120; i++) {
      var mid = (lo + hi) / 2;
      var mv = f(mid);
      if (!isFinite(mv) || mv > target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /* ─────────────── 물건 1건 계산 결과 (캐시) ─────────────── */
  var MEMO = {};
  function calcOf(p) {
    if (!p || !p.id) return null;
    if (MEMO[p.id]) return MEMO[p.id];
    var res = { id: p.id, name: p.name, sec: p.sec, region: p.region, ref: p, req: reqProfiles() };
    res.price = p._pr || priceOf(p._raw || p);
    res.cap = capInfoOf(p);
    res.far = farOf(p);
    res.prog = progressOf(p);
    res.verdict = '';
    if (p.sec === '호텔') {
      res.hotel = true;
      var hc = HOTEL_ENTRY[p.id];
      if (hc) { res.entryCap = hc.entryCap; res.entrySrc = hc.src; res.reason = '계산 제외 — 호텔(entry cap 지표만)'; }
      else res.reason = '계산 제외 — 호텔';
    } else if (p.sec === '오피스' || p.sec === '물류') {
      var mk = marketOf(p);
      res.mk = mk;
      if (!res.price) res.reason = '매입가 미공개';
      else if (!(Number(p.area) > 0)) res.reason = '면적 미기재';
      else if (!mk) res.reason = (p.sec === '오피스' && !isSeoul(p)) ? '서울 외 오피스 — 권역 시장 지표 없음' : '시장 지표 없음';
      else if (!window.NAI_VAL_CORE || !window.NAI_VAL_CORE.calc) res.reason = '밸류에이션 엔진 미로드';
      else {
        var secKey = p.sec === '물류' ? 'logistics' : 'office';
        var ltv = res.cap.ltv != null ? res.cap.ltv : ASSUME.ltvDefault;
        var rate = res.cap.rate != null ? res.cap.rate : ASSUME.rateDefault[secKey];
        res.ltv = ltv; res.rate = rate;
        res.ltvAssumed = res.cap.ltv == null;
        res.rateAssumed = res.cap.rate == null;
        res.acqPct = secKey === 'logistics' ? ASSUME.acqCostPct.logistics : ASSUME.acqCostPct.office;
        var inp = buildInp(p, res.price.v, mk, ltv, rate);
        var r = coreCalc(inp);
        if (!r) res.reason = '계산 오류';
        else {
          res.entryCap = r.entryCap * 100;
          res.levIrr = r.levIrr * 100;
          res.noi1 = r.noi1;
          res.solve7 = solvePrice(p, mk, ltv, rate, res.req.core, res.price.v);
        }
      }
    } else {
      res.reason = '계산 제외 — ' + p.sec;
    }
    MEMO[p.id] = res;
    return res;
  }

  /* 역산 매수가 — 요구수익률별(지연 계산 + 캐시) */
  var SOLVE = {};
  function solveOf(p, targetKey) {
    var c = calcOf(p);
    if (!c || c.hotel || !c.mk) return NaN;
    var key = p.id + '|' + targetKey;
    if (SOLVE[key] !== undefined) return SOLVE[key];
    var target = c.req[targetKey];
    var v = solvePrice(p, c.mk, c.ltv, c.rate, target, c.price.v);
    SOLVE[key] = v;
    return v;
  }

  /* ─────────────── 점수 (0–100) ─────────────── */
  function bandScore(v) {
    if (v == null || !isFinite(v)) return null;
    if (v >= 18) return 100;
    if (v >= 12) return 70 + (v - 12) / 6 * 30;
    if (v >= 7) return 40 + (v - 7) / 5 * 30;
    if (v >= 0) return v / 7 * 40;
    return 0;
  }
  function vaScore(h) {
    if (h == null || !isFinite(h)) return 0;
    if (h >= 300) return 100;
    if (h >= 100) return 60 + (h - 100) / 200 * 40;
    if (h >= 0) return 20 + h / 100 * 40;
    return 0;
  }
  function gradeScore(p) {
    var g = capInfoOf(p).grade;
    if (/^A/.test(g)) return 100;
    if (/^B/.test(g)) return 70;
    if (/^C/.test(g)) return 40;
    return 30;
  }
  function scoreOf(p) {
    var c = calcOf(p);
    if (!c) return null;
    if (c.score) return c.score;
    var prof = null;
    if (c.levIrr != null && isFinite(c.levIrr)) prof = bandScore(c.levIrr);
    else if (c.entryCap != null && isFinite(c.entryCap)) prof = bandScore(c.entryCap);
    if (prof == null) { c.score = null; return null; }
    var va = vaScore(c.far.headroom);
    var prog = c.prog.done ? 0 : c.prog.score;
    var cap = gradeScore(p);
    var W = ASSUME.weights;
    var total = W.profit / 100 * prof + W.va / 100 * va + W.progress / 100 * prog + W.cap / 100 * cap;
    c.score = {
      total: Math.round(total * 10) / 10,
      profit: Math.round(prof * 10) / 10,
      va: Math.round(va * 10) / 10,
      progress: Math.round(prog * 10) / 10,
      cap: cap
    };
    return c.score;
  }

  /* ─────────────── 순위 ─────────────── */
  function propsAll() {
    var out = [];
    assetsAll().forEach(function (a) { var p = propOf(a); if (p) out.push(p); });
    return out;
  }
  function ranked(props) {
    var arr = [];
    (props || propsAll()).forEach(function (p) {
      var s = scoreOf(p);
      if (s) arr.push({ p: p, c: calcOf(p), s: s });
    });
    arr.sort(function (a, b) {
      if (b.s.total !== a.s.total) return b.s.total - a.s.total;
      var ai = (a.c.levIrr != null && isFinite(a.c.levIrr)) ? a.c.levIrr : (a.c.entryCap != null ? a.c.entryCap : -999);
      var bi = (b.c.levIrr != null && isFinite(b.c.levIrr)) ? b.c.levIrr : (b.c.entryCap != null ? b.c.entryCap : -999);
      if (bi !== ai) return bi - ai;
      return String(a.p.name).localeCompare(String(b.p.name));
    });
    return arr;
  }
  var GRANK = null, GRANK_N = 0;
  function globalRank() {
    if (!GRANK) {
      GRANK = {};
      var arr = ranked(propsAll());
      arr.forEach(function (r, i) { GRANK[r.p.id] = i + 1; });
      GRANK_N = arr.length;
    }
    return GRANK;
  }
  function ownerProps(owner) {
    owner = String(owner || '').trim();
    if (!owner) return [];
    return propsAll().filter(function (p) { return String(p.owner || '').indexOf(owner) === 0; });
  }

  /* ─────────────── 판단 한 줄 ─────────────── */
  function headroomTxt(f) {
    if (f.headroom == null) {
      if (f.cur != null && f.allowed != null) return '';
      if (f.cur != null && f.allowed == null) return '허용 용적률 미확인';
      if (f.cur == null && f.allowed != null) return '현황 용적률 미확인';
      return f.reason || '용적률 미조회';
    }
    var h = f.headroom;
    if (h >= 100) return '밸류애드 여지 +' + comma(h) + '%p';
    if (h >= 0) return '잔여 +' + n1(h) + '%p';
    return '용적률 초과(' + n1(h) + '%p)';
  }
  function bandOf(c) {
    if (c.levIrr != null && isFinite(c.levIrr)) {
      return c.levIrr >= c.req.opp ? '오퍼튜닉 충족'
        : (c.levIrr >= c.req.va ? '밸류애드 충족'
        : (c.levIrr >= c.req.core ? '코어 앤 코어플러스 충족' : '코어 미달'));
    }
    if (c.entryCap != null && isFinite(c.entryCap)) return c.entryCap >= c.req.core ? '코어 기준 이상(entry cap)' : '코어 미달(entry cap)';
    return '—';
  }
  function verdictOf(c) {
    var parts = [];
    if (c.prog.done) parts.push('매각 완료');
    if (c.hotel) {
      if (c.entryCap != null) parts.push('entry cap ' + n1(c.entryCap) + '%' + (c.entryCap >= c.req.core ? '(코어 ' + c.req.core + '% 이상)' : '(코어 ' + c.req.core + '% 미달)'));
      parts.push(c.reason || '계산 제외 — 호텔');
      var ht = headroomTxt(c.far);
      if (ht && !/미확인|미조회/.test(ht)) parts.push(ht);
      return parts.join(' · ');
    }
    if (c.levIrr == null || !isFinite(c.levIrr)) {
      if (c.reason) parts.push(c.reason);
      if (c.solve7 != null && isFinite(c.solve7)) parts.push('역산(' + c.req.core + '%) ' + comma(c.solve7) + '억');
      return parts.join(' · ');
    }
    parts.push(bandOf(c) + '(' + sgn(c.levIrr, 1) + ')');
    if (c.solve7 != null && isFinite(c.solve7) && c.price && c.price.v > 0) {
      var gap = (c.price.v - c.solve7) / c.solve7 * 100;
      parts.push('역산(' + c.req.core + '%) 대비 ' + (gap > 0 ? '+' + gap.toFixed(0) + '% 비쌈' : gap.toFixed(0) + '% 여유'));
    }
    parts.push(headroomTxt(c.far));
    return parts.join(' · ');
  }

  /* ─────────────── HTML — 공통 셀 ─────────────── */
  function priceCell(c) {
    if (!c.price) return '<td class="num">미공개<span class="scoremut">' + esc(c.reason || '') + '</span></td>';
    var sub = [c.price.basis, c.price.note].filter(Boolean).join(' · ');
    return '<td class="num"><b>' + comma(c.price.v) + '억</b><span class="scoremut">' + esc(sub) + '</span></td>';
  }
  function entryCell(c) {
    if (c.entryCap == null || !isFinite(c.entryCap)) return '<td class="num">—<span class="scoremut">' + esc(c.reason || '') + '</span></td>';
    return '<td class="num">' + n2(c.entryCap) + '%' + (c.hotel ? '<span class="scoremut">호텔 지표</span>' : '') + '</td>';
  }
  function irrCell(c) {
    if (c.levIrr == null || !isFinite(c.levIrr)) return '<td class="num">—<span class="scoremut">' + (c.hotel ? '계산 제외 — 호텔' : '') + '</span></td>';
    var cls = c.levIrr >= c.req.va ? 'scoregood' : (c.levIrr < 0 ? 'scorebad' : '');
    return '<td class="num"><span class="' + cls + '">' + sgn(c.levIrr, 1) + '</span></td>';
  }
  function solveCell(c) {
    var s = c.solve7;
    if (s == null || !isFinite(s)) return '<td class="num">—</td>';
    var sub = '';
    if (c.price && c.price.v > 0) {
      var gap = (c.price.v - s) / s * 100;
      sub = '<span class="scoremut">매입가 ' + (gap > 0 ? '+' : '') + gap.toFixed(0) + '%</span>';
    }
    return '<td class="num">' + comma(s) + '억' + sub + '</td>';
  }
  function farCell(c) {
    var f = c.far;
    if (f.headroom == null) {
      var why = (f.cur == null && f.allowed != null) ? ('현황 미확인 · 허용 ' + comma(f.allowed) + '%') : (f.cur != null && f.allowed == null) ? '허용 미확인' : (f.reason || '미조회');
      return '<td>—<span class="scoremut">' + esc(why) + '</span></td>';
    }
    var cls = f.headroom >= 100 ? 'scoregood' : (f.headroom < 0 ? 'scorebad' : '');
    return '<td><span class="' + cls + '">' + (f.headroom > 0 ? '+' : '') + n1(f.headroom) + '%p</span>' +
      '<span class="scoremut">' + n1(f.cur) + ' / ' + comma(f.allowed) + '%</span></td>';
  }
  function statusCell(c) {
    var p = c.ref;
    var mt = matText(p);
    var st = String(p.status || '').trim();
    if (c.prog.done) st = '매각 완료';
    if (!st) st = (mt ? '만기 ' + mt : '상태 미기재');
    return '<td>' + esc(mt || '—') + '<span class="scoremut">' + esc(st) + '</span></td>';
  }
  function nameCell(p) {
    var nm = (p && p._raw) ? '<button type="button" class="lnk sc-open" data-sc-open="' + esc(p.id) + '">' + esc(p.name) + '</button>' : esc(p.name);
    return '<td><span class="scorename">' + nm + '</span><span class="scoremut">' + esc((p.sec || '') + (p.region ? ' · ' + p.region : '')) + '</span></td>';
  }
  function tableHead() {
    return '<thead><tr><th>순위</th><th>물건</th><th class="num">매입가(원본)</th><th class="num">Entry Cap</th>' +
      '<th class="num">Lev. IRR</th><th class="num">역산 매수가 @' + n1(reqProfiles().core) + '%</th>' +
      '<th>잔여 용적률</th><th>만기 · 상태</th><th>판단</th></tr></thead>';
  }
  function rowHTML(p, rank) {
    var c = calcOf(p), s = scoreOf(p);
    var rk = rank != null ? rank : '—';
    var sc = s ? '<span class="scoremut">' + n1(s.total) + '점</span>' : '<span class="scoremut">미산정</span>';
    return '<tr class="scorerow">' +
      '<td class="num"><b>' + rk + '</b>' + sc + '</td>' +
      nameCell(p) + priceCell(c) + entryCell(c) + irrCell(c) + solveCell(c) + farCell(c) + statusCell(c) +
      '<td class="scoreverdict">' + esc(verdictOf(c)) + '</td></tr>';
  }

  /* ─────────────── ① 물건 상세 — 카드 ─────────────── */
  function assetCardHTML(a) {
    var p = propOf(a);
    if (!p) return '';
    var c = calcOf(p), s = scoreOf(p);
    if (!c) return '';
    var g = globalRank();
    var gRank = g[p.id] ? g[p.id] + '위 / ' + GRANK_N + '건' : '—';
    var oArr = ranked(ownerProps(p.owner));
    var oRank = '—';
    for (var i = 0; i < oArr.length; i++) if (oArr[i].p.id === p.id) { oRank = (i + 1) + '위 / ' + oArr.length + '건'; break; }
    var h = '<section class="detail-section scorecard" id="scorecard-' + esc(p.id) + '">' +
      '<h3>📊 매입가 기준 수익성 · 밸류애드 가능성 <span class="sub2">잣대 ' + esc(VER) + ' · 전체 ' + esc(gRank) + ' · ' + esc(p.owner || '운용사 미상') + ' 내 ' + esc(oRank) + '</span></h3>';
    if (!s) {
      h += '<p class="scoremut">' + esc(/^계산 제외/.test(c.reason || '') ? c.reason : ('산정 제외 — ' + (c.reason || '자료 부족'))) + '</p>';
      if (c.solve7 != null && isFinite(c.solve7)) h += '<p class="sc-note">역산 매수가(' + n1(c.req.core) + '%): ' + comma(c.solve7) + '억</p>';
      h += '<p class="sc-note">' + esc(ASSUME_TXT) + '</p></section>';
      return h;
    }
    var band = bandOf(c);
    var farMain = c.far.headroom != null ? ((c.far.headroom > 0 ? '+' : '') + n1(c.far.headroom) + '%p') : '미확인';
    var farSub = c.far.cur != null && c.far.allowed != null ? (n1(c.far.cur) + ' / ' + comma(c.far.allowed) + '%') : (c.far.reason || '');
    h += '<div class="scorekpis">' +
      '<div><span>기준가</span><b>' + (c.price ? comma(c.price.v) + '억' : '미공개') + '</b><i>' + esc(c.price ? c.price.basis : '') + '</i></div>' +
      '<div><span>Entry Cap</span><b>' + (c.entryCap != null && isFinite(c.entryCap) ? n2(c.entryCap) + '%' : '—') + '</b><i>' + (c.hotel ? '호텔 지표' : 'NOI ÷ 기준가') + '</i></div>' +
      '<div><span>Levered IRR</span><b class="' + (c.levIrr != null && c.levIrr >= c.req.va ? 'scoregood' : (c.levIrr != null && c.levIrr < 0 ? 'scorebad' : '')) + '">' +
        (c.levIrr != null && isFinite(c.levIrr) ? sgn(c.levIrr, 1) : (c.hotel ? '제외 — 호텔' : '—')) + '</b><i>' + (c.hotel ? '' : '보유 ' + ASSUME.holdYears + '년 · LTV ' + n1(c.ltv) + '% · 금리 ' + n2(c.rate) + '%') + '</i></div>' +
      '<div><span>요구수익률 판정</span><b>' + esc(band) + '</b><i>' + n1(c.req.core) + ' / ' + n1(c.req.va) + ' / ' + n1(c.req.opp) + '%</i></div>' +
      '<div><span>역산 매수가 @' + n1(c.req.core) + '%</span><b>' + (c.solve7 != null && isFinite(c.solve7) ? comma(c.solve7) + '억' : '—') + '</b><i>' + (c.price && c.solve7 != null && isFinite(c.solve7) ? '매입가 ' + ((c.price.v - c.solve7) / c.solve7 * 100 > 0 ? '+' : '') + ((c.price.v - c.solve7) / c.solve7 * 100).toFixed(0) + '%' : '') + '</i></div>' +
      '<div><span>잔여 용적률</span><b class="' + (c.far.headroom != null && c.far.headroom >= 100 ? 'scoregood' : (c.far.headroom != null && c.far.headroom < 0 ? 'scorebad' : '')) + '">' + esc(farMain) + '</b><i>' + esc(farSub) + '</i></div>' +
      '</div>';
    h += '<p class="sc-note">판단 — ' + esc(verdictOf(c)) + ' · 점수 ' + n1(s.total) + '점 (수익성 ' + n1(s.profit) + ' · 밸류애드 ' + n1(s.va) + ' · 진행도 ' + n1(s.progress) + ' · 자본구조 ' + s.cap + ')' +
      (c.ltvAssumed || c.rateAssumed ? ' · LTV·금리 일부 가정(' + (c.ltvAssumed ? 'LTV ' + n1(c.ltv) + '%' : '') + (c.rateAssumed ? (c.ltvAssumed ? ', ' : '') + '금리 ' + n2(c.rate) + '%' : '') + ')' : '') + '</p>';
    h += '<p class="sc-note">' + esc(ASSUME_TXT) + '</p></section>';
    return h;
  }

  /* ─────────────── ② 물건 목록 — 전체 순위 (별도 화면/섹션) ─────────────── */
  var HTML_CACHE = {};
  function rankBlockHTML(pop) {
    var list = pop ? pop.map(function (x) { return x._scprop ? x._scprop : propOf(x); }).filter(Boolean) : propsAll();
    var ck = 'rank:' + list.length + ':' + (list[0] ? list[0].id : '');
    if (HTML_CACHE[ck]) return HTML_CACHE[ck];
    var arr = ranked(list);
    if (!arr.length) return '<div class="sh-note">산정할 수 있는 물건이 없습니다 — 매입가·연면적·시장 지표가 있는 오피스·물류 물건이 대상입니다.</div>';
    var total = list.length;
    function rows(ls) { return ls.map(function (r, i) { return rowHTML(r.p, i + 1); }).join(''); }
    var h = '<div class="block scorerank" id="scoreRankAll">' +
      '<h2>📊 매입가 기준 수익성 · 밸류애드 순위 <span>산정 ' + arr.length + '건 / 전체 ' + total + '건 · 잣대 ' + esc(VER) + '</span></h2>' +
      '<div class="scorewrap"><table class="anat scoret">' + tableHead() + '<tbody>' + rows(arr.slice(0, 10)) + '</tbody></table></div>' +
      '<details class="scoreall"><summary>전체 ' + arr.length + '건 펼치기</summary><div class="scorewrap"><table class="anat scoret">' + tableHead() + '<tbody>' + rows(arr) + '</tbody></table></div></details>' +
      '<p class="sc-note">점수 = 수익성 ' + ASSUME.weights.profit + ' + 밸류애드 ' + ASSUME.weights.va + ' + 만기·매각 진행도 ' + ASSUME.weights.progress + ' + 자본구조 신뢰도 ' + ASSUME.weights.cap + '. ' + esc(ASSUME_TXT) + ' · 판단은 가정에 기반한 참고치입니다.</p></div>';
    HTML_CACHE[ck] = h;
    return h;
  }

  /* 순위표에서 물건 이름을 누르면 상세를 엽니다 */
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-sc-open]') : null;
      if (!b) return;
      e.preventDefault();
      var id = b.getAttribute('data-sc-open');
      if (window.naiMap && typeof window.naiMap.select === 'function') { try { window.naiMap.select(id); } catch (x) { /* noop */ } }
      else if (window.naiMap && window.naiMap.state) { window.naiMap.state.selectedId = id; try { window.naiMap.repaintDetail(); } catch (x2) { /* noop */ } }
    });
  }

  window.NAI_SCORE = {
    VER: VER,
    ASSUME: ASSUME,
    req: reqProfiles,
    propOf: propOf,
    assetsAll: assetsAll,
    calc: calcOf,
    score: scoreOf,
    ranked: ranked,
    ownerProps: ownerProps,
    solve: solveOf,
    verdict: verdictOf,
    marketOf: marketOf,
    farOf: farOf,
    buildInp: buildInp,
    solvePrice: solvePrice,
    coreCalc: coreCalc,
    irrOfInp: irrOfInp,
    bandScore: bandScore,
    vaScore: vaScore,
    bandOf: bandOf,
    n1: n1, n2: n2, comma: comma, sgn: sgn, esc: esc,
    assetCardHTML: assetCardHTML,
    rankBlockHTML: rankBlockHTML,
    _clear: function () { MEMO = {}; SOLVE = {}; GRANK = null; HTML_CACHE = {}; assetsAll().forEach(function (a) { delete a._scprop; }); }
  };
})();
