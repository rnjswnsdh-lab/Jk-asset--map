/* =============================================================================
   딜브릿지 (DealBridge) — 매입가 기준 수익성 · 밸류애드 가능성 · 순위 (score.js)
   -----------------------------------------------------------------------------
   2026-12-23 대표 지시: "딜브릿지도 반영해줘" → JK 캐피탈마켓 cm-score.js 잣대 v2
   (커밋 f9d0daf) 를 딜브릿지 물건 데이터에 맞춰 그대로 이식.
   2027-01-02 — 캐피탈마켓 2027-01-01 변경분(v3) 이식: 렌트롤·OPEX 실적(종로플레이스·HJ중공업
   서울사옥·트윈시티 남산·소노타워·뉴한일빌딩)·계산 입력을 화면 시장 지표 권역 평균으로 통일
   (RSquare 권역×규모 값 계산 제외)·주주 수익률(종류주·보통주). id 는 딜브릿지 시트 기준으로 재매핑.

   · 잣대 v3 — 모든 물건에 같은 함수(scoreOf)를 적용. 순위는 하드코딩이 아니라 계산 결과.
   · 구성(100점): 수익성 40 · 밸류애드 25 · 만기·매각 진행도 20 · 자본구조 신뢰도 15.
       수익성  = 매입 원본가(없으면 기준가)로 매수했을 때 레버리지 IRR을 요구수익률
                 (VA_PROFILE — 코어 앤 코어플러스 10.0 / 밸류애드 12.0 / 오퍼튜닉 18.0)과 비교
       밸류애드 = 허용 용적률(NAI_FAR) − 현황 용적률(NAI_FAR bld)
       진행도  = 상태(우협·RFP·매각 추진·출현 예상…) + 만기 시점
       자본구조 = 자본구조 신뢰도 등급(A/B/C — facts에 있을 때만)
   · 수익률 계산은 사이트 밸류에이션 엔진(NAI_VAL_CORE.calc)을 그대로 호출합니다.
   · 값이 없는 물건은 추정하지 않고 사유(매입가 미공개·면적 미기재·호텔 등)를 그대로 보입니다.
   · v2 개편 (cm-score.js f9d0daf 2026-12-23):
       ① 소유주 컬럼 (owner → ownerRaw → 미확인)
       ② 매입가 조정 시뮬레이션 — 전체 −10/−5/기준/+5/+10% · 슬라이더(−20~+20) · 행별 −/+ 10억 ·
          직접 입력(억) · 조정됨 배지 · 초기화 → Entry Cap·Levered IRR·역산 매수가 갭·수익성 점수·판정 즉시 재계산
       ③ 표 머리 thead 틀고정 (scorewrap max-height:70vh 세로 스크롤)
       ④ (v3) 오피스 임대료·공실·Exit Cap = 화면 시장 지표(딜브릿지 리서치 시장 집계 권역 평균)로 통일
          — RSquare 권역×5규모 값은 계산에 쓰지 않습니다 · Exit Cap BBD = 젠스타 서울 4.2% 대용치
       ⑤ 섹터 분리 탭(오피스 기본 / 물류 / 호텔) — 호텔이 오피스 순위에 섞이지 않음
       ⑥ 권역 표준화(주소 기준 · 서대문→Others · 서울 외 수도권·지방은 별도 표기·순위 제외)
       ⑦ 임대면적 환산 토글 (기본 70% / 100% 연면적)
       ⑧ 행별 산정 근거 · 젠스타 관리빌딩 7건 배지 · DBRITZ 3건 참고 배지(임대료+관리비 합계, 산식 미반영)
          · 오매칭 방지(센트럴플레이스 ≠ 딜브릿지 센터플레이스)
       ⑨ 하단 <details> 2종 — 젠스타메이트 2026 Q3 주요 빌딩 임대료 12개 동 · 2026 Q3 기관별 비교표 40행 + DBRITZ
   · 시장 지표: OAAB_MKT_DASH (딜브릿지 리서치 2026 2Q · 2026 3Q Cap · Rsquare 25.4Q 물류) — 딜브릿지 시장데이터 원본.
     (v3) 오피스 임대료·공실·Cap 계산 입력은 OAAB_MKT_DASH 최신 분기 권역 평균을 그대로 씁니다.
     렌트롤 실적(종로플레이스·HJ중공업 서울사옥·트윈시티 남산·소노타워·뉴한일빌딩·INNO88·김포 고촌 KMTC)이 있는 물건은 실적값 우선.
   · 용적률 조사본: far_data.js (window.NAI_FAR, 2026-12-23 토지이음·조례·건축물대장 조회).
   · 권한 경계: 딜브릿지는 화면 단위 가드(VIEW_SCOPE.score = 'valuation', app.js)를 그대로 씁니다.
     v1(6798c76·bc57757)처럼 이 화면을 열 수 있는 사용자에게 순위·시뮬레이션·산정 근거를 모두 보여 줍니다.
   공개 API: window.NAI_SCORE
   ========================================================================== */
(function () {
  'use strict';

  var VER = 'v3';   /* 2027-01-02 — 계산 입력을 화면 시장 지표(딜브릿지 리서치 시장 집계 권역 평균)와 같은 값으로 통일 · 렌트롤 실적 우선 · BBD Cap 대용치 */

  /* 순위 섹터 — 오피스·물류·호텔을 같은 점수식에 섞어 줄 세우지 않습니다. */
  var SECTORS = ['오피스', '물류', '호텔'];
  var RANK_SECTOR = '오피스';
  var SEOUL_REGIONS = ['CBD', 'GBD', 'YBD', 'BBD', 'Others'];

  /* 딜브릿지 권한 경계는 app.js 의 VIEW_SCOPE(score: 'valuation') 가 맡습니다.
     CM 의 관리자/팀 분리 가드는 CM 세션(localStorage)에 묶인 것이라 딜브릿지에 새로 만들지 않습니다. */
  function isAdminMode() { return true; }

  /* ─────────────── 가정 상수 (화면 표시용 문자열 포함) — CM 잣대 v2와 동일 ─────────────── */
  var ASSUME = {
    /* 2026-12-23 산식 정상화 — 관리비 별도 수령 가정: 순 OPEX(= OPEX − 관리비 수익) = 유효임대수입 × 비율.
       오피스 5% · 물류 10% (실측 보정: 종로플레이스 2025 OPEX 38.68억 vs 관리비수익 70.47억 · 한화리츠 −3.0% · 신한알파리츠 −1.9% · SK리츠 +4.3% · ESR켄달스퀘어 2기 6.2%/12.0%). */
    opexRatio: { office: 0.05, logistics: 0.10 },   /* 이전: 0.25 일괄 차감(관리비 수입 0) → 이중 할인 */
    rentGrowthPct: 2.0,       /* 임대료·운영비 상승 2.0%/년 */
    holdYears: 5,             /* 보유 5년 — 2026-12-24 지시(3년은 지금 시장에서 너무 짧음) */
    exitCostPct: 0.5,         /* 매각 부대비용 0.5% */
    acqCostPct: { office: 6.4, logistics: 4.6 },   /* 취득세·부대비 — 사이트 밸류에이션 관행 */
    ltvDefault: 60,
    /* 2026-12-24 지시 — 금리 가정 5.7% · LTV 60% 일괄 가정으로 통일.
       자본구조 기록의 금리·LTV 는 승계하지 않습니다(인수 당시 금리는 지금 차환 금리를 대표하지 못함).
       종전: 오피스 4.6% · 물류 5.0%, LTV는 기록값 우선. */
    rateDefault: { office: 5.7, logistics: 5.7 },
    weights: { profit: 40, va: 25, progress: 20, cap: 15 }
  };
  var ASSUME_TXT = '오피스·물류 가정 상수(' + VER + '): 임대면적 100% · 관리비 별도 수령 가정(순 OPEX 오피스 5%·물류 10%) · 임대료 상승 2%/년 · 보유 5년 · ' +
    '취득 부대비 6.4%(오피스)/4.6%(물류) · 매각 부대비 0.5% · ' +
    '오피스 임대료·공실·Exit Cap = 화면 시장 지표(딜브릿지 리서치 시장 집계 권역 평균 · 임대료·공실 2026 2Q / Cap 2026 3Q)을 그대로 입력으로 사용(BBD Cap 은 젠스타 서울 4.2% 대용치) · ' +
    '물류 임대료·공실·Cap = 딜브릿지 리서치 2026 2Q · Rsquare 물류 25.4Q · 2026 3Q Cap · ' +
    '임대면적 = 물건 연면적(area, 평) × 100%(계약면적≈연면적 — 70% 환산은 참고 토글) · ' +
    'LTV·금리 = LTV 60% · 금리 5.7% 일괄 가정(전 물건 · 자본구조 기록 승계 안 함) · ' +
    'NOI = 임대면적 × 명목임대료 × (1−공실) × (1−순 OPEX) · 렌트롤·실적 자료가 확인된 물건은 렌트롤 Effective 임대료(임대면적 기준)·현행 공실로 대체, 그 외는 시장 임대료 가정(실적 미확인)';

  /* 요구수익률 — valuation.js 의 VA_PROFILE 을 그대로 읽습니다(운영 기준, 2026-12-23 대표 확정 · 2026-12-28 코어 앤 코어플러스 10.0%·CoC 6.0% 갱신). */
  function reqProfiles() {
    var P = window.NAI_VAL_CORE && window.NAI_VAL_CORE.VA_PROFILE;
    if (P && P['코어 앤 코어플러스'] && P['밸류애드'] && P['오퍼튜닉']) {
      return { core: Number(P['코어 앤 코어플러스'].irr), va: Number(P['밸류애드'].irr), opp: Number(P['오퍼튜닉'].irr), src: 'VA_PROFILE' };
    }
    return { core: 10.0, va: 12.0, opp: 18.0, src: '상수' };
  }

  /* ─────────────── 확인된 매입 원본가 (CM 잣대 v1과 같은 사실값) ─────────────── */
  var KNOWN_BUY = {
    'off-063': { v: 1157, basis: '매입가(2024.3Q)', note: '우협 제시 1,460억' },
    'off-rst-025': { v: 2023, basis: '실거래 매입가(2024.06)', note: '거론가 2,400억' },
    'deal-shilla-cheonan': { v: 760, basis: '매입가(2019.07)', note: '장부가 723억 · 시장 예상 800~900억' },
    'hotel-op-007': { v: 540, basis: '매입가(2023)', note: '매입 Cap Rate 약 7%' },
    /* 2027-01-02 — 캐마 off-rst-026(트윈시티남산) → 딜브릿지 off-rst-002 재매핑(far_data ID 재매핑과 같은 기준 · cm_sync.py FAR_ID_REMAP).
       신한알파남산리츠 취득 2,386억(2020-08-26) — 유형자산취득결정 공시(rcpNo 20200818800454) · 평당 2,100만원 ·
       총투입 2,541억(감정 2,684억 대비 −11%) · 2020 이지스 IM 제시 2,357억과 구분. exit.js BUY_REC off-rst-002 와 같은 값. */
    'off-rst-002': { v: 2386, basis: '매입가(취득 공시)', note: '신한알파남산리츠 취득 · 평당 2,100만원 · 총투입 2,541억(감정 2,684억 대비 −11%) · 2020 이지스 IM 제시 2,357억과 구분' }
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
  function pctp(h) { if (h == null || !isFinite(h)) return '—'; var a = Math.abs(h); return (h > 0 ? '+' : '') + (a < 1 ? n2(h) : n1(h)) + '%p'; }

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

  /* ─────────────── 오피스 권역 표준화 (젠스타 정의 · 주소 기준) ───────────────
     CBD(종로·중구·용산 동자동) · GBD(강남·서초) · YBD(여의도동) · BBD(분당·판교) · Others(그 외 서울).
     서울 외는 ‘수도권’(경기·인천) 또는 지역명으로 별도 표기하고 순위 산정에서 제외합니다 (서울 권역 평균 기준 없음). */
  function officeRegion(p) {
    var w = String((p && p.where) || '');
    var r = String((p && p.region) || '');
    if (/성남|분당|판교/.test(w)) return 'BBD';
    if (/강남구|서초구/.test(w)) return 'GBD';
    if (/종로구|중구/.test(w)) return 'CBD';
    if (/용산구/.test(w)) return /동자동/.test(w) ? 'CBD' : 'Others';
    if (/영등포구/.test(w)) return /여의도동/.test(w) ? 'YBD' : 'Others';
    if (/서울/.test(w)) return 'Others';
    if (r === 'CBD' || r === 'GBD' || r === 'YBD' || r === 'BBD') return r;
    if (/^(기타|서울$|서울\s|기타 권역)/.test(r)) return 'Others';
    if (/경기|인천/.test(r) || /경기|인천/.test(w)) return '수도권';
    return (r && r !== '서울') ? r : '서울 외';
  }
  function isSeoulRegion(reg) { return SEOUL_REGIONS.indexOf(reg) >= 0; }
  function sizeClassOf(area) {
    var a = Number(area) || 0;
    if (a >= 20000) return '초대형';
    if (a >= 10000) return '대형';
    if (a >= 5000) return '중대형';
    if (a >= 3000) return '중형';
    return '소형';
  }
  function manwon(v) {
    v = Number(v);
    if (!isFinite(v)) return '—';
    var m = v / 10000;
    var r = v < 100000 ? Math.round(m * 100) / 100 : Math.round(m * 10) / 10;
    return String(r).replace(/\.0+$/, '') + '만';
  }
  function rentRef() { return window.NAI_RENT_2026Q3 || window.JKCM_RENT_2026Q3 || null; }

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
      owner: String(a.owner_amc || a.owner || '').trim(), ownerRaw: String(a.owner_raw || a.ownerRaw || '').trim()
    };
    a._scprop = o;
    return o;
  }
  function propsAll() {
    var out = [];
    assetsAll().forEach(function (a) { var p = propOf(a); if (p) out.push(p); });
    return out;
  }
  function propById(id) {
    var arr = propsAll();
    for (var i = 0; i < arr.length; i++) if (String(arr[i].id) === String(id)) return arr[i];
    return null;
  }

  /* ─────────────── 시장 지표 (OAAB_MKT_DASH + NAI_RENT_2026Q3) ─────────────── */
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
  /* 시계열 최신값 + 기준 분기 라벨 — 화면 시장 지표(OAAB_MKT_DASH)와 같은 원본을 읽습니다. (v3 · 2027-01-02) */
  function latestInfo(sec, key, label) {
    var ser = seriesOf(sec, key);
    if (!ser) return null;
    var keys = ser.keys || ser.labels || [], idx = -1;
    for (var i = 0; i < keys.length; i++) if (keys[i] === label) idx = i;
    if (idx < 0) return null;
    var vals = (ser.values || [])[idx] || [];
    for (var j = vals.length - 1; j >= 0; j--) {
      if (vals[j] !== null && vals[j] !== undefined && isFinite(vals[j])) {
        return { v: Number(vals[j]), at: (ser.labels || [])[j] || '', asOf: ser.asOf || '', src: ser.src || '', unit: ser.unit || '' };
      }
    }
    return null;
  }
  /* Exit Cap — 화면 시장 지표의 Cap rate 와 같은 값. BBD 는 카드·계산 모두 기존 결정대로
     젠스타 서울 4.2% 대용치를 씁니다(시계열 BBD 값은 2024 1Q 3.5% 에서 멈춰 있음). */
  function officeCapInfo(reg) {
    var R = rentRef();
    if (reg === 'BBD' && R && R.bbdCapProxy && isFinite(Number(R.bbdCapProxy.value))) {
      var cap = Number(R.bbdCapProxy.value);
      return { cap: cap, at: '2026 3Q', asOf: '젠스타 서울 2026 3Q', basis: 'Exit Cap ' + n1(cap) + '% · BBD 대용치(젠스타 서울 2026 Q3)', src: '젠스타메이트 서울 2026 Q3 Cap ' + n1(cap) + '% (BBD 대용치)' };
    }
    var l = latestInfo('office', 'cap', reg);
    if (!l) return { cap: null, basis: '', src: '' };
    return { cap: l.v, at: l.at, asOf: l.asOf, basis: 'Exit Cap ' + n1(l.v) + '% · ' + reg + ' ' + l.at, src: '딜브릿지 리서치 시장 집계 Cap · ' + reg + ' ' + l.at };
  }

  /* 2026-12-24 지시 — 렌트롤·실적 임대료가 확인되는 물건은 시세 가정 대신
     임대면적 기준 실적(Effective) 임대료·현행 공실로 NOI·역산 매각가를 계산합니다.
       rentWon : 렌트롤 Effective Rent(월) ÷ 임대면적(평) — 원/평·월
       areaPy  : 렌트롤 연면적(임대면적 총계, 평) — props.area 대신 사용
       vacPct  : 현행 공실(확인된 현행 공실 ÷ 연면적). 렌트롤 스냅숏 공실률은 쓰지 않습니다.
     · off-061 INNO88 — 렌트롤 2026-05-27 스냅숏: 임대면적 5,857.27평 × Effective 102,975원/평·월
       (월 603,145,664원, 연 72.4억). 현행 공실은 4층 1개 층(임대 1,305평, 빌딩로그인 2026-12-01)만
       반영하고, 5월 이후 추가 임대면적(샤넬코리아 등)은 같은 실적 임대료를 가정합니다.
     · log-049 김포 고촌 KMTC(하나대체86호) — 2026-12-25 지시("렌트롤 기준으로 반영해야지")로
       하나대체86호 2026년 9월 월간보고서 3.2 Rent roll 실측치를 그대로 넣습니다.
       명목 47,000원/평·월 × 4,234.5평(13,998.35㎡) · KMTC로지스틱스㈜ 전층 통임차(임대율 100%,
       2026-08-01~2031-07-31) · RF 연 2개월(0.5개월×4회) · 매년 8/1 1.58% 인상 · 보증금 35.97억.
       물류는 여기에 월간보고서 P/L 연환산(기타수입 3.18억 · OPEX 4.25억 · CapEx 0.5억)을 함께
       반영해 1년차 NOI 18.8억(19.90 + 3.18 − 4.25)을 씁니다 — 시장 물류 평균(상온 3.45만·공실 19.3%
       ·순 OPEX 10%) 대신 실측 렌트롤. Exit Cap 은 물류 공통 기준(수도권 3Q26) 그대로입니다.
         rentWon(rfMonths 등과 함께 쓰면 명목) · effRentWon : RF 반영 실효(임대면적 기준)
       rfMonths · growthPct · opex · opexGrowthPct · otherIncome · capexAnnual · depositEok — buildInp 에 적용 */
  var RENTROLL = {
    'off-061': {
      asOf: '2026-05-27', src: '케펠자산운용 INNO88 렌트롤 260527',
      areaPy: 12029.72, leasedPy: 5857.27, rentWon: 102975,
      faceWon: 127772, effGfaWon: 50138, monthlyFace: 748393710, monthlyEff: 603145664,
      vacPy: 1305, vacPct: 10.85,
      vacNote: '4층 1개 층(임대 1,305평) 즉시 입주 가능 · 빌딩로그인 2026-12-01',
      note: '임대료 = 렌트롤 Effective 102,975원/평·월(2026-05-27 스냅숏, 임대면적 5,857.27평 기준 연 72.4억) · 면적 = 렌트롤 연면적 12,029.72평 × (1−현행 공실 10.85%) · 5월 이후 추가 임대면적은 같은 실적 임대료를 가정(5월 스냅숏 공실 51.3% 미적용)'
    },
    'log-049': {
      kind: 'logistics',
      asOf: '2026-09-30', src: '하나대체86호 2026년 9월 월간보고서 3.2 Rent roll',
      areaPy: 4234.5, leasedPy: 4234.5, rentWon: 47000, effRentWon: 39167,
      vacPct: 0, rfMonths: 2.0, growthPct: 1.58,
      opex: 4.25, opexGrowthPct: 2.0, otherIncome: 3.18, capexAnnual: 0.5, depositEok: 36,
      vacNote: 'KMTC로지스틱스㈜(구 고려해운항공) 전층 통임차(2026-08-01~2031-07-31, 5년 재계약) · 공실 0%',
      note: '실측 렌트롤(2026-09 월간보고서 3.2): 명목 47,000원/평·월(월 199,020,640원·연 23.88억) · RF 연 2개월(0.5개월×4회) 반영 실질 연 19.90억 · 매년 8/1 1.58% 인상 · 보증금 3,597,277,675원(35.97억) · 관리비 실비 정산 · P/L 연환산 기타수입 3.18억·OPEX 4.25억·CapEx 0.5억 → 1년차 NOI 18.8억'
    },
    /* 2027-01-02 이식(캐마 02d5807 · 2027-01-01 지시) — 종로플레이스(off-008) 렌트롤 등록. 자료실 원문(첨부 3 Rent roll 2026-10-31 계약 체결 기준 ·
       첨부 4 OPEX 2025 · 첨부 5 WALE · 첨부 6 추가관리비·주차 2025)의 실적값을 그대로 씁니다.
       실효(Effective) 76,864.16원/평·월(명목 99,787.52원 · RF 안분) · 임대율 100%(9개사 22계약) ·
       관리비 42,448.50원/평·월(연 70.5억) · 추가관리비·주차 6.0억 · OPEX 38.68억 · CAPEX 0.63억 · 보증금 126.1억. */
    'off-008': {
      asOf: '2026-10-31',
      src: '종로플레이스 첨부 3 Rent roll(2026-10-31 계약 체결 기준) · 첨부 4 OPEX(2025) · 첨부 6 추가관리비·주차(2025)',
      grade: '확정(렌트롤 2026-10-31 계약 체결 기준)',
      areaPy: 13835, leasedPy: 13835, rentWon: 76864, vacPct: 0,
      opex: 38.68, otherIncome: 76.47, capexAnnual: 0.63, depositEok: 126.1,
      rentBasisShort: '실효(Effective) · 임대면적 기준',
      rentBasis: '렌트롤 실적 Effective 76,864원/평·월(명목 99,788원 · RF 안분 차감 · 13,835평 × 12 = 연 127.6억) · 2026-10-31 계약 체결 기준 · 첨부 3 Rent roll',
      vacBasis: '공실 0% — 임대율 100%(2026-10-31 계약 체결 기준 · 9개사 22계약 · 현황은 8F 101.60평 공실로 99.27%)',
      vacNote: '임대율 100% — 2026-10-31 계약 체결 기준(9개사 22계약 · 현황 99.27%, 8F 101.60평 공실 1건)',
      note: '명목 99,787.52원/평·월(연 165.7억) · 실효 76,864.16원/평·월(연 127.6억 · RF 안분) · 관리비 42,448.50원/평·월(연 70.5억) · 추가관리비·주차 6.0억(2025 실적) · OPEX 38.68억(2025 실적) · CAPEX 0.63억(2025) · 보증금 126.1억 · WALE 4.01년 · 대상그룹 64.42%(2031-12-31) · 현대건설 12.93%(2027-10-31)'
    },
    /* 2027-01-02 이식(캐마 02d5807) — HJ중공업 서울사옥(off-rst-040) 실적 임대료 등록. 공시 재무(Npay 26/02 반기 매출 64.0억·
       영업이익 51.8억)를 연환산한 값입니다 — 연 임대료 약 128억원 ÷ 9,616평 ÷ 12 = 110,929원/평·월 · OPEX 24.4억
       (매출 128 − 영업이익 103.6) · 공실 0%(HJ중공업 건설부문 본사가 건물 전체 사용 · 세일앤리스백). */
    'off-rst-040': {
      asOf: '2026-12-31',
      src: 'Npay 비상장 공시 재무(26/02 반기 매출 64.0억 · 영업이익 51.8억) 연환산',
      grade: '산출(공시 연환산)',
      areaPy: 9616, leasedPy: 9616, rentWon: 110929, vacPct: 0,
      opex: 24.4,
      rentBasisShort: '공시 매출 연환산(명목) · 임대면적 기준',
      rentBasis: '실적 연환산 110,929원/평·월(연 임대료 약 128억원 = 26/02 반기 매출 64.0억 × 2 ÷ 9,616평 ÷ 12) · Npay 공시 재무',
      vacBasis: '공실 0% — HJ중공업 건설부문 본사가 건물 전체 사용(세일앤리스백)',
      vacNote: '공실 0% — HJ중공업 건설부문 본사가 건물 전체 사용(세일앤리스백)',
      note: '실적 연환산(공시 재무 · 등급 산출) — 연 임대료 약 128억원(26/02 반기 매출 64.0억 × 2) · 영업이익 약 103.6억원(51.8억 × 2) → OPEX 24.4억 · 평당 약 11.1만원/월 · 매입가 2,260억 대비 임대료 수익률 5.7% · 영업이익 기준 4.6%'
    },
    /* 2027-01-02 이식(캐마 ee61fbd) — 트윈시티남산 등록. 캐마 off-rst-026(트윈시티남산) → 딜브릿지 off-rst-002 로 재매핑(far_data ID 재매핑과 같은 기준).
       딜브릿지의 off-rst-026 은 다른 물건(SK-C 타워)이라 그 id 로는 등록하지 않았습니다.
       원문은 트윈시티남산 IM(이지스자산운용 2020-03-13) p.9~10 Rent Roll(2020-03-31 기준)·p.22 주요가정 — 2020 이지스 인수 시점의 과거 자료입니다.
       최신(2026) 수치는 신한알파리츠 사업보고서 2026.09(임대율 99.0%)·반기보고서 2026.06(감정가)·
       IR 2026-10-14(2026 1Q~3Q 임대료 +19.0%·E.NOC +23.8%)에서 확인해 note 에 구분해 적습니다.
       · 임대면적 11,360.42평(오피스 9,860.72 · 리테일 1,343.78 · 기타 155.92) · 전용 5,648.96평
       · 2020-03-31 계약 임대료: 오피스 84,598원/평·월 · 리테일 44,810 · 기타 11,661 → 가중평균 78,891원/평·월(연 107.5억)
         관리비는 임차인 부담 별도 수령(오피스 38,879원/평·월 · 리테일 22,609)
       · OPEX 27.4억/년 = 20,108원/평·월(연면적 11,360평 기준) — PM/FM 7,500 · 수도광열 6,000 · 제세공과금 4,696 ·
         수선유지비/보험료 1,250 · 교통유발 563 · 예비 100(합 20,109). 관리비 별도 수령 가정의 순 OPEX(오피스 5%)와 달리
         건물 전체가 부담하는 총 OPEX(IM 명목임대 115.3억 대비 23.8% · 렌트롤 임대료 합계 107.5억 대비 25.5%)이므로
         opex 에 실측값을 그대로 넣습니다(순 OPEX 5% 가정으로 바꾸지 않음).
       · 부수수익 5.27억/년 = 관리비회입 15.17백만원 + 주차 20.25 + 기타 8.50 (월 합계 43.92백만원)
       · 공실은 최신 공시(2026-09 임대율 99.0%) 1.0% — 2020 IM 가정은 3.9%(임대율 96%) */
    'off-rst-002': {
      asOf: '2020-03-31 (렌트롤) · 2026-09-30 (임대율)',
      src: '트윈시티남산 IM(이지스자산운용 2020-03-13) p.9~10 Rent Roll·p.22 운영비용 가정 · 신한알파리츠 사업보고서 2026.09(임대율 99.0%)·반기보고서 2026.06(감정가)·IR 2026-10-14(임대차 갱신)',
      grade: '실측(2020-03-31 이지스 IM 렌트롤·운영비용) — 과거 자료, 최신 임대율·갱신은 공시·IR',
      areaPy: 11360.42, leasedPy: 11247, rentWon: 78891, vacPct: 1.0,
      opex: 27.4, opexGrowthPct: 2.0, otherIncome: 5.27,
      rentBasisShort: '2020-03-31 계약 임대료(가중평균) · 임대면적 기준 — 과거 실측',
      rentBasis: '2020-03-31 Rent Roll 계약 임대료 가중평균 78,891원/평·월(오피스 84,598·리테일 44,810·기타 11,661 → 연 107.5억) · 2026 1Q~3Q 갱신 9,122평·31건 임대료 +19.0%·E.NOC +23.8%(IR 2026-10-14)로 현 시세는 이보다 높음(미반영) · OPEX는 실측 총 OPEX 27.4억/년(20,108원/평·월) — 관리비 별도 수령 순 OPEX 5% 가정과 기준이 다름',
      vacBasis: '공실 1.0% — 신한알파리츠 사업보고서 2026.09 임대율 99.0%(2026-03·06 100.0%) · 2020 IM 가정 공실률 3.9%',
      vacNote: '2026-09 임대율 99.0%(공시) · 2020 IM 공실률 3.9% 가정',
      note: '실측 총 OPEX 27.4억/년 = 20,108원/평·월(PM/FM 7,500·수도광열 6,000·제세공과금 4,696·수선·보험 1,250·교통유발 563·예비 100) — 관리비 별도 수령 순 OPEX 5% 가정과 기준이 다름 · 부수수익 5.27억(관리비회입·주차·기타) · 렌트프리·TI·CAPEX 미반영(IM TI는 전용평당 150만원·임대기간 3년 반영, 2020년 7.87억·2021년 52.13억 별도) · 2020 이지스 인수 IM(과거) — 최신 공시(2026): 취득 2,386억(2020-08-26)·감정가 3,178억(2025-03-17 삼창)·임대율 99.0%(2026-09)·대출 1,650억 4.0%(만기 2028-08-28)·매입 Cap 3.9%(IR)·매각 검토(RFP 2027-01 예정, 구두 근거 C)'
    },
    /* 2027-01-02 이식(캐마 ee61fbd) — 소노타워(off-rst-034 · 서울 송파구 문정동 641-3 · 연면적 34,140㎡) 렌트롤 등록.
       원문: [KPMG] 렌트롤 「임차현황」(2023-09-05 · 1쪽) — 2023-09-05 스냅숏이며 최신 임대 현황은 미확인입니다.
       · 임대면적 34,114.54㎡(10,319.65평) · 전용 17,266.69㎡(5,223.17평) · 전용률 50.6%
       · 계약기준 평단가: 보증금 625,151원/평 · 임대료 58,896원/평·월 · 관리비 21,638원/평·월 · NOC 160,967원/전용평·월
       · 공실 B1 463.18㎡(140.11평) 1건 → 임대면적 대비 1.36%
       · 관리비 21,638원/평·월은 임차인 부담 회입분이고 건물주 OPEX 분해는 원문에 없습니다 → opex 미입력(전역 오피스 순 OPEX 5% 가정 유지) */
    'off-rst-034': {
      asOf: '2023-09-05',
      src: '[KPMG] 렌트롤 「임차현황」 2023-09-05 스냅숏(소노타워 · 1쪽) · 같은 날 [KPMG] 소노타워_TM_ver0.1(2023-09-04)',
      grade: '실측(렌트롤 2023-09-05 스냅숏 — 최신 임대 현황 미확인)',
      areaPy: 10319.65, leasedPy: 10179.54, rentWon: 58896, vacPct: 1.36,
      rentBasisShort: '계약기준 임대료(2023-09-05 스냅숏) · 임대면적 기준',
      rentBasis: '계약기준 평단가 58,896원/평·월(2023-09-05 렌트롤 · 임대면적 10,319.65평 × 12 = 연 72.9억) · 보증금 625,151원/평 · 관리비 21,638원/평·월(임차인 부담) · NOC 160,967원/전용평',
      vacBasis: '공실 1.36% — B1 463.18㎡(140.11평) 1건(2023-09-05 스냅숏 · 현행 공실 미확인)',
      vacNote: 'B1 463.18㎡(140.11평) 공실 1건 · 2023-09-05 스냅숏',
      note: '임대면적 34,114.54㎡(10,319.65평)·전용 5,223.17평 · 공실 B1 1건(1.36%) · 2023-09 기준 9·14·15층은 앵커 임차인이 2025년 말까지 사용하는 조건으로 협의 필요(이후 재계약 미확인) · 관리비 21,638원/평·월은 임차인 부담 회입분으로 건물주 OPEX 아님 → 순 OPEX 오피스 5% 가정 유지 · 최근 거래 2025-11-14 2,500억(리서치 거래사례 261030)'
    },
    /* 2027-01-02 이식(캐마 ee61fbd) — 뉴한일빌딩(서울 마포구 백범로 130 · 염리동 156-1, 155-25) 렌트롤 등록.
       딜브릿지 물건 id 는 mtg-1019-yeomri-newhanil(염리동 뉴한일빌딩) — 캐마 임시 id off-newhanil 은 아래 별칭으로 같은 값을 연결합니다.
       원문: 뉴한일빌딩 IM(2026-07) p.12 Stacking Plan·p.22 Rent Roll(2026-06-30 기준·매도인 제공자료)·p.8 Highlights·p.10 Property Overview.
       · 연면적 4,809.71㎡(1,454.94평) · 임대면적 4,313.11㎡(1,304.72평 · 연면적의 89.7%) · 지상 6층·지하 2층(1985-04-11 준공)
       · 보증금 합계 820,000,000원(8.2억) · 월임대료 합계 77,240,000원(평당 59,201원·연 9.27억) · 11개사 11개 호실 · 공실 0%
       · WALE 약 1.0년(면적가중·2026-03-31) · 임대면적의 약 94%가 2027년 내 만기(2026년 806㎡·2027년 3,275㎡·2028년 231㎡)
       · IM에 건물 OPEX·관리비 자료가 없습니다 → opex 미입력(전역 오피스 순 OPEX 5% 가정 유지) */
    'mtg-1019-yeomri-newhanil': {
      asOf: '2026-06-30',
      src: '뉴한일빌딩 IM(2026-07) p.12 Stacking Plan·p.22 Rent Roll(2026-06-30 기준 · 매도인 제공자료) · p.8·p.10',
      grade: '실측(IM 렌트롤 2026-06-30 기준) — OPEX·관리비 원문 없음',
      areaPy: 1304.72, leasedPy: 1304.72, rentWon: 59201, vacPct: 0,
      rentBasisShort: '계약 임대료(2026-06-30 Rent Roll) · 임대면적 기준',
      rentBasis: '렌트롤 실적 59,201원/평·월(월 77,240,000원 ÷ 1,304.72평 = 연 9.27억 · 보증금 8.2억) · 2026-06-30 기준 · 11개사 11개 호실',
      vacBasis: '공실 0% — 2026-06-30 Rent Roll 전 호실 임대(IM p.8 공실률 0% · 2026.3 기준)',
      vacNote: '공실 0% — 11개사 11개 호실(2026-06-30 기준)',
      note: 'WALE 약 1.0년(면적가중·2026-03-31) · 임대면적의 약 94%가 2027년 내 만기(2026년 806㎡·2027년 3,275㎡·2028년 231㎡) · 보증금 8.2억 · 호가 450억원(VAT 별도 · 연면적 평당 약 3,093만원 · 대지 평당 약 1.12억원) · 용적률 255.59%(법정 상한 약 307% → 연면적 약 960㎡ 증축 여력) · IM에 OPEX·관리비 없음 → 순 OPEX 오피스 5% 가정 유지 · 매입가·매수 조건 미확인'
    }
  };
  /* 캐마 임시 id 별칭 — 딜브릿지 물건 id 로 재매핑한 값과 같은 객체를 가리킵니다.
     (딜브릿지에는 off-rst-026 이 따로 있어(SK-C 타워) 캐마 off-rst-026 의 별칭은 두지 않습니다 — off-rst-002 로만 등록) */
  RENTROLL['off-newhanil'] = RENTROLL['mtg-1019-yeomri-newhanil'];
  function rentrollOf(p) { return (p && RENTROLL[p.id]) ? RENTROLL[p.id] : null; }

  /* ─────────────── 시장 지표 (잣대 v3)
     · 오피스 임대료·공실·Exit Cap: 화면 시장 지표(OAAB_MKT_DASH 딜브릿지 리서치 시장 집계)의 최신 분기 권역 평균
       (임대료·공실 2026 2Q · Cap 2026 3Q)을 그대로 입력으로 씁니다. RSquare 권역×규모 값은 계산에 쓰지 않습니다(표시 = 계산).
     · Exit Cap: BBD 는 시계열 값(2024 1Q 3.5%)을 폐기하고 젠스타 서울 4.2%를 ‘BBD 대용치’로 적용.
     · 서울 외(수도권·지방) 오피스는 서울 권역 평균 기준이 없어 blocked 로 돌려 순위에서 제외합니다.
     · 물류는 v1 과 같습니다 (딜브릿지 시장 대시보드 · 물류 상온 26.2Q · 2026 3Q Cap). */
  function marketOf(p, opts) {
    if (!p) return null;
    opts = opts || {};
    if (p.sec === '오피스') {
      var reg = officeRegion(p);
      if (!isSeoulRegion(reg)) {
        if (opts.allowNonSeoul === false) return null;
        return { blocked: true, regionLabel: reg, reason: '서울 권역 외(' + reg + ') — 시장 지표(서울 권역 평균) 없음' };
      }
      /* 렌트롤 실적이 있는 물건은 언제나 실적값 — 시장 가정으로 떨어지지 않습니다. */
      var rro = rentrollOf(p);
      if (rro) {
        var rcp = officeCapInfo(reg);
        return {
          actual: true, areaPy: rro.areaPy, leasedPy: rro.leasedPy, asOf: rro.asOf, rr: rro,
          rentWon: rro.rentWon, faceWon: rro.faceWon, effGfaWon: rro.effGfaWon,
          rentSrc: rro.src, rentBasisShort: rro.rentBasisShort || '실효(Effective) · 임대면적 기준',
          rentGrade: rro.grade || '',
          monthlyFace: rro.monthlyFace, monthlyEff: rro.monthlyEff,
          vacPct: rro.vacPct, capPct: rcp.cap,
          regionLabel: reg, sizeClass: sizeClassOf(rro.areaPy),
          rentBasis: rro.rentBasis || ('렌트롤 실적 Effective ' + comma(rro.rentWon) + '원/평·월(임대면적 기준 · ' + rro.asOf + ' 스냅숏 · ' + rro.src + ') · 임대 5,857.27평 연 72.4억, 현행 공실 외 추가 임대면적은 동일 실적 임대료 가정'),
          vacBasis: rro.vacBasis || ('현행 공실 ' + n2(rro.vacPct) + '% (' + rro.vacNote + ') — 렌트롤 ' + rro.asOf + ' 스냅숏 공실 미적용'),
          capBasis: rcp.basis, capSrc: rcp.src,
          src: (rro.src || '') + (rro.rentBasisShort ? '' : ' Effective Rent') + (rro.src ? ' · ' : '') + rcp.src,
          rrNote: rro.note
        };
      }
      /* 시장 임대료 — 화면 시장 지표(딜브릿지 리서치 시장 집계)에 표시되는 권역 평균을 그대로 입력으로 씁니다. (v3 · 2027-01-02)
         화면에 표시되지 않는 RSquare 권역×규모 값은 계산에 쓰지 않습니다(표시 = 계산). */
      var rentL = latestInfo('office', 'rent', reg), vacL = latestInfo('office', 'vac', reg), capI = officeCapInfo(reg);
      if (!rentL || !vacL || capI.cap == null) return null;
      var rentWon = Math.round(rentL.v * 1000);
      return {
        rentWon: rentWon, vacPct: vacL.v, capPct: capI.cap, regionLabel: reg, sizeClass: '',
        rentBasis: '시장 지표 권역 평균(실적 미확인) · ' + reg + ' ' + comma(rentWon) + '원/평·월 · 딜브릿지 리서치 시장 집계 ' + rentL.at,
        vacBasis: '공실 ' + n1(vacL.v) + '% · 딜브릿지 리서치 시장 집계 ' + vacL.at,
        capBasis: capI.basis, capSrc: capI.src,
        src: '화면 시장 지표와 같은 값 — 딜브릿지 리서치 시장 집계 · ' + reg + ' 임대료·공실 ' + rentL.at + ' · ' + capI.src
      };
    }
    if (p.sec === '물류') {
      var lr = latestOf('logistics', 'rent', '상온'), lv = latestOf('logistics', 'vac', '상온');
      var capKey = opts.capKey || '수도권';
      var lc = latestOf('logistics', 'cap', capKey) || latestOf('logistics', 'cap', '수도권');
      var lro = rentrollOf(p);
      if (lro && lro.kind === 'logistics') {
        if (lc == null) return null;
        return {
          actual: true, areaPy: lro.areaPy, leasedPy: lro.leasedPy, asOf: lro.asOf, rr: lro,
          rentWon: lro.rentWon, effRentWon: lro.effRentWon,
          rentSrc: lro.src, rentBasisShort: '명목 · RF 연 ' + lro.rfMonths + '개월 반영 실효',
          vacPct: lro.vacPct, capPct: lc, regionLabel: '상온 · 수도권', sizeClass: '',
          rentBasis: '실측 렌트롤(2026-09 월간보고서 3.2): 명목 ' + comma(lro.rentWon) + '원/평·월 · RF 연 ' + lro.rfMonths + '개월 · 인상 ' + lro.growthPct + '%/년 · 임대율 100%',
          vacBasis: lro.vacNote,
          capBasis: 'Exit Cap ' + n1(lc) + '% · 물류 수도권 26.3Q', capSrc: '2026 3Q 물류 수도권 Cap',
          src: lro.src + ' · 2026 3Q 물류 수도권 Cap',
          rrNote: lro.note
        };
      }
      if (lr == null || lv == null || lc == null) return null;
      return { rentWon: lr * 10000, vacPct: lv, capPct: lc, regionLabel: '상온 · ' + capKey, sizeClass: '',
        rentBasis: '시장 대시보드 · 물류 상온 26.2Q ' + manwon(lr * 10000), vacBasis: '공실 ' + n1(lv) + '%',
        capBasis: 'Exit Cap ' + n1(lc) + '% · 물류 ' + capKey + ' 26.3Q', capSrc: '2026 3Q 물류 ' + capKey + ' Cap',
        src: '딜브릿지 시장 대시보드(딜브릿지 리서치 2026 2Q·Rsquare 25.4Q) 임대료·공실 · 2026 3Q Cap · 물류 상온/' + capKey };
    }
    return null;
  }

  /* ─────────────── 용적률 (NAI_FAR — far_data.js) ─────────────── */
  function farOf(p) {
    var FAR = window.NAI_FAR || window.JKCM_FAR || {};
    var f = (FAR.items || {})[p.id];
    var un = (FAR.unresolved || {})[p.id];
    if (!f) return { ok: false, reason: un ? un.note : '용적률 조사본 없음', cur: null, allowed: null, headroom: null, note: '' };
    var b = f.bld || {};
    var cur = (b.far != null && isFinite(b.far)) ? Number(b.far)
      : ((b.siteM2 > 0 && b.gfaM2 > 0) ? Math.round(b.gfaM2 / b.siteM2 * 1000) / 10 : null);
    var allowed = (p.sec === '호텔' && f.hotelFar > 0) ? Number(f.hotelFar)
      : ((f.officeFar > 0) ? Number(f.officeFar) : null);
    var head = (cur != null && allowed != null) ? Math.round((allowed - cur) * 100) / 100 : null;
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

  /* ─────────────── 매입가 조정 시뮬레이션 · 임대면적 환산 (잣대 v2) ───────────────
     SIM.bulkPct : 전체 일괄 조정률(%) −20 ~ +20 (기준 0)
     SIM.per[id] : 행별 개별 매입가(억, 절대값). 있으면 일괄 조정보다 우선합니다.
     SIM.resort  : 조정가 기준 순위 재정렬 여부(체크 시에만 순위가 바뀝니다).
     SIM.areaPct : 임대면적 환산 비율 — 기본 70%, 토글 100%(연면적 그대로).
     매입가만 바꿔 NAI_VAL_CORE.calc 를 다시 호출합니다 — Entry Cap · Levered IRR ·
     수익성 점수 · 판정 · 역산 매수가 대비 갭이 즉시 다시 계산됩니다.
     역산 매수가(핵심 요구수익률)는 매입가와 무관한 값이라 기준 계산 결과를 그대로 씁니다. */
  var SIM = { bulkPct: 0, per: {}, resort: false, areaPct: 100 };
  var SIMCACHE = {};
  /* 임대면적 환산 — 연면적(area) × areaPct%. 기본 100%(연면적 그대로 — 계약면적≈연면적),
     70% 환산은 전용면적 오적용 시 참고용 토글(2026-12-23 정상화: 70% 기본은 이중 할인이었음). */
  function areaPctNow() { return Number(SIM.areaPct) === 70 ? 70 : 100; }
  function leasableArea(p) { return (Number(p.area) || 0) * areaPctNow() / 100; }
  function areaTxtOf(mk) {
    return (mk && mk.areaPy != null)
      ? ('면적 렌트롤 연면적 ' + comma(Math.round(mk.areaPy)) + '평 기준(임대면적 기준 실적 임대료)')
      : (areaPctNow() === 100 ? '면적 100%(연면적)' : '면적 70% 환산(참고)');
  }
  function hasSim() { return Number(SIM.bulkPct) !== 0 || Object.keys(SIM.per).length > 0; }
  function pctLabel(v) {
    v = Number(v) || 0;
    if (v === 0) return '기준';
    return (v > 0 ? '+' : '−') + Math.abs(v) + '%';
  }
  function adjTxt(v) {
    var r = Math.round(v * 10) / 10;
    if (Math.abs(r) < 0.05) return '0%';
    return (r > 0 ? '+' : '') + (Math.abs(r - Math.round(r)) < 0.05 ? String(Math.round(r)) : r.toFixed(1)) + '%';
  }
  function effPriceV(p) {
    var b = priceOf(p._raw || p);
    if (!b) return null;
    if (SIM.per[p.id] != null && isFinite(Number(SIM.per[p.id]))) return Number(SIM.per[p.id]);
    if (Number(SIM.bulkPct) !== 0) return Math.max(1, Math.round(b.v * (1 + Number(SIM.bulkPct) / 100)));
    return b.v;
  }
  function viewCalc(sm) {
    if (!sm) return null;
    if (!sm.adjusted) return sm.c;
    var vc = {};
    for (var k in sm.c) vc[k] = sm.c[k];
    vc.entryCap = sm.entryCap;
    vc.levIrr = sm.levIrr;
    vc.solve7 = sm.c.solve7;
    vc.price = { v: sm.px, basis: sm.c.price.basis, note: sm.c.price.note, kind: sm.c.price.kind };
    return vc;
  }
  function simOf(p) {
    var c = calcOf(p);
    if (!c) return null;
    var bs = c.score || scoreOf(p);
    var basePx = c.price ? c.price.v : null;
    var px = basePx == null ? null : effPriceV(p);
    var adjusted = basePx != null && px != null && Math.abs(px - basePx) > 1e-6;
    if (!adjusted) {
      return { c: c, s: bs, px: basePx, basePx: basePx, adjusted: false, adjPct: 0, entryCap: c.entryCap, levIrr: c.levIrr };
    }
    var key = p.id + '|' + px + '|' + areaPctNow();
    if (SIMCACHE[key]) return SIMCACHE[key];
    var entryCap = c.entryCap, levIrr = c.levIrr;
    if (c.hotel) {
      /* 호텔 — entry cap 지표만. EBITDA 가 매입가에 비례하므로 기준 entry cap 을 가격 비율로 환산 */
      if (c.entryCap != null && isFinite(c.entryCap) && basePx > 0) entryCap = c.entryCap * basePx / px;
    } else if (c.mk && c.ltv != null && c.rate != null) {
      var r = coreCalc(buildInp(p, px, c.mk, c.ltv, c.rate));
      if (r) { entryCap = r.entryCap * 100; levIrr = r.levIrr * 100; }
    }
    var s = null;
    if (bs) {
      var prof = null;
      if (levIrr != null && isFinite(levIrr)) prof = bandScore(levIrr);
      else if (entryCap != null && isFinite(entryCap)) prof = bandScore(entryCap);
      if (prof != null) {
        var W = ASSUME.weights;
        var total = W.profit / 100 * prof + W.va / 100 * bs.va + W.progress / 100 * bs.progress + W.cap / 100 * bs.cap;
        s = { total: Math.round(total * 10) / 10, profit: Math.round(prof * 10) / 10, va: bs.va, progress: bs.progress, cap: bs.cap };
      }
    }
    var res = { c: c, s: s, px: px, basePx: basePx, adjusted: true, adjPct: (px - basePx) / basePx * 100,
      entryCap: entryCap, levIrr: levIrr };
    SIMCACHE[key] = res;
    return res;
  }

  /* ─────────────── 밸류에이션 엔진 호출 (NAI_VAL_CORE.calc) ─────────────── */
  function buildInp(p, px, mk, ltv, rate, areaPy) {
    var sec = p.sec === '물류' ? 'logistics' : 'office';
    var acq = sec === 'logistics' ? ASSUME.acqCostPct.logistics : ASSUME.acqCostPct.office;
    var area = (mk && mk.areaPy != null) ? Number(mk.areaPy) : ((areaPy != null) ? Number(areaPy) : leasableArea(p));   /* 렌트롤 실적 물건은 렌트롤 연면적, 그 외 임대면적 환산 토글(기본 100% 연면적) · 유찰 레이더는 areaPy 직접 전달 */
    var eff = area * mk.rentWon * 12 / 1e8;
    var income1 = eff * (1 - mk.vacPct / 100);
    var opexRatio = sec === 'logistics' ? ASSUME.opexRatio.logistics : ASSUME.opexRatio.office;
    var opex = income1 * opexRatio;   /* 관리비 별도 수령 가정 — 순 OPEX만 차감(오피스 5%·물류 10%) */
    var inp = {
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
    /* 2026-12-25 — 렌트롤 실측 항목(렌트프리·인상률·기타수입·OPEX·CapEx·보증금)이 있는 물건은
       시장 일괄 가정(렌트프리 0 · 성장 2% · 순 OPEX 비율 · 기타수입 0) 대신 그 실측값을 씁니다.
       off-061 INNO88 처럼 이 항목이 없는 렌트롤은 종전 그대로입니다. */
    var rr = (mk && mk.rr) ? mk.rr : null;
    if (rr) {
      if (rr.rfMonths != null) inp.rf_months = Number(rr.rfMonths);
      if (rr.growthPct != null) inp.rent_growth_pct = Number(rr.growthPct);
      if (rr.opex != null) inp.opex = Number(rr.opex);
      if (rr.opexGrowthPct != null) inp.opex_growth_pct = Number(rr.opexGrowthPct);
      if (rr.otherIncome != null) inp.other_income = Number(rr.otherIncome);
      if (rr.capexAnnual != null) inp.capex_annual = Number(rr.capexAnnual);
      if (rr.depositEok != null) inp.deposit_eok = Number(rr.depositEok);
    }
    return inp;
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
    /* valuation.js 의 irr() 은 상한 500%를 넘으면 NaN 을 돌려줍니다 — NaN 은 '목표 초과'로 다룹니다. */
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
      else if (!mk) res.reason = '시장 지표 없음';
      else if (mk.blocked) res.reason = mk.reason;
      else if (!window.NAI_VAL_CORE || !window.NAI_VAL_CORE.calc) res.reason = '밸류에이션 엔진 미로드';
      else {
        var secKey = p.sec === '물류' ? 'logistics' : 'office';
        /* 2026-12-24 지시 — 금리 5.7% · LTV 60% 일괄 가정. res.cap(자본구조 기록)은 정보로만 남깁니다. */
        var ltv = ASSUME.ltvDefault;
        var rate = ASSUME.rateDefault[secKey];
        res.ltv = ltv; res.rate = rate;
        res.ltvAssumed = true;
        res.rateAssumed = true;
        res.finRecord = res.cap;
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
    else if (c.entryCap != null && isFinite(c.entryCap)) prof = bandScore(c.entryCap);   /* 호텔: entry cap 지표 기준 */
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
  function ranked(props) {
    var arr = [];
    (props || propsAll()).forEach(function (p) {
      var bs = scoreOf(p);
      if (!bs) return;
      var sm = simOf(p);
      arr.push({ p: p, c: calcOf(p), s: (sm && sm.s) ? sm.s : bs, base: bs, sim: sm });
    });
    /* SIM.resort 가 켜져 있을 때만 조정가 기준으로 순위를 다시 매깁니다.
       꺼져 있으면 기준 매입가 순위를 유지하고, 행 안의 점수·수익성만 조정가로 다시 계산합니다. */
    function tb(x) {
      if (SIM.resort && x.sim) {
        if (x.sim.levIrr != null && isFinite(x.sim.levIrr)) return x.sim.levIrr;
        if (x.sim.entryCap != null && isFinite(x.sim.entryCap)) return x.sim.entryCap;
        return -999;
      }
      if (x.c.levIrr != null && isFinite(x.c.levIrr)) return x.c.levIrr;
      return x.c.entryCap != null ? x.c.entryCap : -999;
    }
    arr.sort(function (a, b) {
      var at = SIM.resort ? a.s.total : a.base.total;
      var bt = SIM.resort ? b.s.total : b.base.total;
      if (bt !== at) return bt - at;
      var ai = tb(a), bi = tb(b);
      if (bi !== ai) return bi - ai;
      return String(a.p.name).localeCompare(String(b.p.name));
    });
    return arr;
  }
  var GRANK = null, GRANK_N = 0;
  function ownerProps(owner) {
    owner = String(owner || '').trim();
    if (!owner) return [];
    return propsAll().filter(function (p) { return String(p.owner || '').indexOf(owner) === 0; });
  }

  /* ─────────────── 소유주 표기 (잣대 v2) — owner → 없으면 미확인 ─────────────── */
  function ownerNameOf(p) {
    var o = String((p && (p.owner || p.ownerRaw)) || '').trim();
    return (o && o !== '미확인') ? o : '미확인';
  }

  /* ─────────────── 판단 한 줄 ─────────────── */
  function headroomTxt(f) {
    if (f.headroom == null) {
      if (f.cur != null && f.allowed != null) return '';
      if (f.cur != null && f.allowed == null) return '허용 용적률 미확인';
      if (f.cur == null && f.allowed != null) return '현황 용적률 미확인';
      return f.reason || '용적률 미확인';
    }
    var h = f.headroom;
    if (h >= 100) return '밸류애드 여지 +' + comma(h) + '%p';
    if (h >= 0) return '잔여 ' + pctp(h);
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
  function verdictOf(c, full) {
    if (full === undefined) full = true;
    var parts = [];
    if (c.prog.done) parts.push('매각 완료');
    if (c.hotel) {
      if (c.entryCap != null) parts.push('entry cap ' + n1(c.entryCap) + '%' + (full ? (c.entryCap >= c.req.core ? '(코어 ' + c.req.core + '% 이상)' : '(코어 ' + c.req.core + '% 미달)') : ''));
      parts.push(c.reason || '계산 제외 — 호텔');
      var ht = headroomTxt(c.far);
      if (full && ht && !/미확인|미조회/.test(ht)) parts.push(ht);
      return parts.join(' · ');
    }
    if (c.levIrr == null || !isFinite(c.levIrr)) {
      if (c.reason) parts.push(c.reason);
      if (c.solve7 != null && isFinite(c.solve7)) parts.push((full ? '역산(' + c.req.core + '%) ' : '역산 ') + comma(c.solve7) + '억');
      return parts.join(' · ');
    }
    parts.push(bandOf(c) + '(' + sgn(c.levIrr, 1) + ')');
    if (c.solve7 != null && isFinite(c.solve7) && c.price && c.price.v > 0) {
      var gap = (c.price.v - c.solve7) / c.solve7 * 100;
      parts.push((full ? '역산(' + c.req.core + '%) 대비 ' : '역산 대비 ') + (gap > 0 ? '+' + gap.toFixed(0) + '% 비쌈' : gap.toFixed(0) + '% 여유'));
    }
    if (full) parts.push(headroomTxt(c.far));
    return parts.join(' · ');
  }

  /* ─────────────── HTML — 공통 셀 ─────────────── */
  function priceCell(p, sm, adm) {
    var c = sm ? sm.c : calcOf(p);
    if (!c.price) return '<td class="num scoreprice">미공개<span class="scoremut">' + esc(c.reason || '') + '</span></td>';
    var px = (sm && sm.px != null) ? sm.px : c.price.v;
    var base = (sm && sm.basePx != null) ? sm.basePx : c.price.v;
    var sub = [c.price.basis, c.price.note].filter(Boolean).join(' · ');
    var h = '<td class="num scoreprice"><b>' + comma(px) + '억</b><span class="scoremut">' + esc(sub) + '</span>';
    if (sm && sm.adjusted) {
      h += '<span class="simadj"><span class="simadj-badge">조정됨</span>' +
        '<span class="scoremut simadj-line">기준 ' + comma(base) + '억 → ' + comma(px) + '억 (' + adjTxt(sm.adjPct) + ')</span></span>';
    }
    if (adm) {
      h += '<span class="simrow">' +
        '<button type="button" class="simstep" data-sim-act="dec" data-sim-id="' + esc(p.id) + '" title="10억 내리기" aria-label="매입가 10억 내리기">−</button>' +
        '<input type="number" class="simnum" data-sim-num="1" data-sim-id="' + esc(p.id) + '" value="' + Math.round(px) + '" min="1" step="10" inputmode="numeric" aria-label="매입가(억)">' +
        '<span class="simunit">억</span>' +
        '<button type="button" class="simstep" data-sim-act="inc" data-sim-id="' + esc(p.id) + '" title="10억 올리기" aria-label="매입가 10억 올리기">+</button>' +
        (sm && sm.adjusted ? '<button type="button" class="simrowreset" data-sim-act="reset" data-sim-id="' + esc(p.id) + '">초기화</button>' : '') +
        '</span>';
    }
    return h + '</td>';
  }
  /* Entry Cap — 행별 산정 근거(출처·권역×규모·공실·Cap·면적환산)를 작은 회색 글씨로 붙입니다. */
  function entryCell(c, adm, p) {
    if (c.entryCap == null || !isFinite(c.entryCap)) return '<td class="num">—<span class="scoremut">' + esc(c.reason || '') + '</span></td>';
    var h = '<td class="num' + (adm ? ' scoreent' : '') + '">' + n2(c.entryCap) + '%';
    if (c.hotel) {
      h += '<span class="scoremut">호텔 지표</span>';
      if (adm) {
        var hs = (p && HOTEL_ENTRY[p.id]) ? HOTEL_ENTRY[p.id].src : '';
        if (hs) h += '<span class="scoremut scorebasis">' + esc(hs) + '</span>';
      }
      return h + '</td>';
    }
    if (adm && c.mk && c.mk.rentBasis) {
      h += '<span class="scoremut scorebasis">' + esc(c.mk.rentBasis) + '</span>' +
        '<span class="scoremut scorebasis">' + esc(c.mk.vacBasis + ' · ' + c.mk.capBasis) + '</span>' +
        '<span class="scoremut scorebasis">' + esc(areaTxtOf(c.mk)) + '</span>';
      if (p && p.sec === '오피스') {
        var R = rentRef();
        var dbr = R && R.dbritz && R.dbritz[p.id];
        if (dbr) {
          var tip = 'DBRITZ R-LEASE 2026.07 · 임대면적 평당 월 고정비(임대료+관리비 합계) ' + dbr.range + ' · ' + dbr.note + ' · 참고 C등급 · 순위 산식 미반영';
          h += '<span class="dbrtag" title="' + esc(tip) + '">DBRITZ 참고 ' + esc(dbr.range) + ' <em>임대료+관리비</em></span>';
        }
        var gmg = R && R.genstarManaged && R.genstarManaged[p.id];
        if (gmg) {
          h += '<span class="gmgd" title="젠스타메이트 2026 Q3 APPENDIX 02 빌딩관리 현황 — 개별 임대료 비공개(리서치·임대차팀 문의)">젠스타 관리빌딩 · 임대료 비공개</span>';
        }
      }
    }
    return h + '</td>';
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
      var why = (f.cur == null && f.allowed != null) ? '현황 미확인' : (f.cur != null && f.allowed == null) ? '허용 미확인' : '조사본 없음';
      if (f.cur == null && f.allowed != null) why = '현황 미확인 · 허용 ' + comma(f.allowed) + '%';
      return '<td>—<span class="scoremut">' + esc(why) + '</span></td>';
    }
    var cls = f.headroom >= 100 ? 'scoregood' : (f.headroom < 0 ? 'scorebad' : '');
    return '<td><span class="' + cls + '">' + pctp(f.headroom) + '</span>' +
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
  function nameCell(p, c) {
    var nm = (p && p.id)
      ? '<button type="button" class="lnk sc-open" data-sc-open="' + esc(p.id) + '">' + esc(p.name) + '</button>'
      : esc(p.name);
    return '<td><span class="scorename">' + nm + '</span><span class="scoremut">' + esc(p.sec || '') + '</span></td>';
  }
  function ownerCell(p) {
    var o = ownerNameOf(p);
    return '<td class="scoreowner">' + (o === '미확인' ? '<span class="scoremut">미확인</span>' : esc(o)) + '</td>';
  }
  /* 권역·규모 — 오피스는 젠스타 정의 표준 권역(주소 기준)과 규모 구분(면적).
     기존 region 라벨을 보정한 건(예: 서대문 타워50 CBD→Others)은 ‘보정’을 붙입니다. */
  function regionCell(p) {
    if (p.sec === '오피스') {
      var reg = officeRegion(p);
      var sz = sizeClassOf(p.area);
      var orig = String(p.region || '');
      var fixed = orig && orig !== reg && /^(CBD|GBD|YBD|BBD)$/.test(orig);
      return '<td class="scoreregion"><b>' + esc(reg) + '</b><span class="scoremut"' +
        (fixed ? ' title="기존 라벨 ' + esc(orig) + ' → 주소 기준 ' + esc(reg) + '"' : '') + '>' + esc(sz) + (fixed ? ' · 보정' : '') + '</span></td>';
    }
    return '<td class="scoreregion"><b>' + esc(p.region || '—') + '</b><span class="scoremut">' + esc(p.sec || '') + '</span></td>';
  }
  function tableHead(adm, withOwner) {
    var ow = withOwner ? '<th>소유주</th>' : '';
    if (adm === false) {
      return '<thead><tr><th>순위</th><th>물건</th>' + ow + '<th>권역 · 규모</th><th class="num">매입가(원본)</th><th class="num">Entry Cap</th>' +
        '<th class="num">Lev. IRR</th><th class="num">역산 매수가</th>' +
        '<th>만기 · 상태</th><th>판단</th></tr></thead>';
    }
    return '<thead><tr><th>순위</th><th>물건</th>' + ow + '<th>권역 · 규모</th><th class="num">매입가</th><th class="num">Entry Cap</th>' +
      '<th class="num">Lev. IRR</th><th class="num">역산 매수가 @' + n1(reqProfiles().core) + '%</th>' +
      '<th>잔여 용적률</th><th>만기 · 상태</th><th>판단</th></tr></thead>';
  }
  function rowHTML(p, rank, adm, withOwner) {
    if (adm === undefined) adm = isAdminMode();
    var sm = simOf(p);
    var c = sm ? viewCalc(sm) : calcOf(p);
    var s = sm ? sm.s : null;
    var rk = rank != null ? rank : '—';
    var sc = adm
      ? (s ? '<span class="scoremut">' + n1(s.total) + '점</span><span class="scoremut simprof">수익성 ' + n1(s.profit) + '</span>' : '<span class="scoremut">미산정</span>')
      : '';
    return '<tr class="scorerow' + (sm && sm.adjusted ? ' simon' : '') + '" data-asset-row="' + esc(p.id) + '">' +
      '<td class="num"><b>' + rk + '</b>' + sc + '</td>' +
      nameCell(p, c) + (withOwner ? ownerCell(p) : '') + regionCell(p) + priceCell(p, sm, adm) + entryCell(c, adm, p) + irrCell(c) + solveCell(c) +
      (adm ? farCell(c) : '') + statusCell(c) +
      '<td class="scoreverdict">' + esc(verdictOf(c, adm)) + '</td></tr>';
  }

  /* ─────────────── 주주 수익률 — 보통주 · 종류주(우선주) (2027-01-02 이식 · 캐마 02d5807) ───────────────
     HJ중공업 서울사옥(off-rst-040) — 실적 배당과 취득 당시 제시 배당을 구분해 보여 주고,
     실적 임대료·기록 자본구조로 계산한 배당가능액은 '참고 계산(확정 수익률 아님)'으로만 병기합니다. */
  var EQUITY_RET = {
    'off-rst-040': {
      pref: {
        name: '종류주(우선주)',
        amt: '844억원 (529억 + 2024-03 유상증자 315억 · 1,688,000주 × 50,000원)',
        real: '연 7.20% — 주당 연 3,600원(2026-02 반기 1,785원 + 2026-08 반기 1,815원) ÷ 발행가 50,000원 · 배당총액 연 약 60.8억원(2026-08 반기 30.63억원)',
        offer: '연 7.2% (취득 당시 2024-01 사모 발행 제시)'
      },
      common: {
        name: '보통주',
        amt: '400,000주 · 150억원',
        real: '2026-02 반기 주당 91원(0.18%) — 확인된 배당 1회 · 연환산 0.36%',
        offer: '연 0.68% · 매각차익 포함 에퀴티 IRR 9.58% (2024-01 제시)'
      },
      ref: '실적 임대료 연 128억원(Npay 26/02 반기 매출 64.0억 × 2)과 공시 영업이익 103.6억원(51.8억 × 2), 기록 자본구조(선순위 1,469억원 연 5.0% → 이자 73.5억원 · 종류주 844억원 · 보통주 150억원)로 보면 배당가능액 30.1억원 = 종류주 원금의 3.6%, 보통주 몫 0원. 실제 종류주 배당(연 60.8억원·7.2%)보다 재원이 30.7억원 적어 배당 재원(감가상각 전 현금흐름·유보 등) 확인이 필요합니다.',
      src: '케이원제24호용산 감사보고서(제6기 2026-08-31 · DART 2026-11-23): 종류주 주당 1,785원(2026-02)·1,815원(2026-08), 보통주 91원(2026-02), 배당총액 30.63억원 · 취득 당시 제시(2024-01 사모 발행): 종류주 7.2% · 보통주 0.68% · 매각차익 포함 에퀴티 IRR 9.58% · Npay 26/02 반기 매출 64.0억·영업이익 51.8억'
    }
  };
  function equityRetHTML(p) {
    var e = (p && EQUITY_RET[p.id]) || null;
    if (!e) return '';
    function half(sv) { var a = String(sv || '').split(' — '); return { main: a[0], sub: a.slice(1).join(' — ') }; }
    function row(o) {
      var r = half(o.real);
      return '<tr><th>' + esc(o.name) + '</th><td class="num"><b>' + esc(r.main) + '</b>' + (r.sub ? '<span class="scoremut">' + esc(r.sub) + '</span>' : '') + '</td><td>' + esc(o.offer) + '</td><td>' + esc(o.amt) + '</td></tr>';
    }
    return '<div class="dsec2 eqret" id="eqret-' + esc(p.id) + '" style="margin:8px 0 2px">' +
      '<h4 style="margin:0 0 6px;font-size:13px;font-weight:700">주주 수익률 — 종류주(우선주) · 보통주 <span class="sub2" style="font-weight:400">실적 배당 · 취득 당시 제시 구분</span></h4>' +
      '<div class="scorewrap"><table class="anat"><thead><tr><th>주주</th><th class="num">수익률 — 실적</th><th>수익률 — 제시</th><th>원금 · 주식수</th></tr></thead><tbody>' +
      row(e.pref) + row(e.common) +
      '</tbody></table></div>' +
      '<p class="kv-note">참고 계산(확정 수익률 아님) — ' + esc(e.ref) + '</p>' +
      '<p class="kv-note srcq">출처 — ' + esc(e.src) + '</p></div>';
  }
  /* ─────────────── ① 물건 상세 — 카드 ─────────────── */
  function assetCardHTML(a) {
    var p = (a && a._raw) ? a : propOf(a);
    if (!p) return '';
    var adm = isAdminMode();
    var baseC = calcOf(p);
    if (!baseC) return '';
    /* 매입가 조정 시뮬레이션이 이 물건에 걸려 있으면 조정가 기준으로 표시합니다. */
    var sm = simOf(p) || { c: baseC, s: scoreOf(p), adjusted: false, px: null, basePx: null, adjPct: 0 };
    var c = viewCalc(sm), s = sm.s;
    /* 순위는 같은 섹터(오피스/물류/호텔) 안에서만 — 섹터를 섞어 줄 세우지 않습니다. */
    var secArr = ranked(propsAll().filter(function (x) { return x.sec === p.sec; }));
    var gRank = '—';
    for (var gi = 0; gi < secArr.length; gi++) if (secArr[gi].p.id === p.id) { gRank = (gi + 1) + '위 / ' + secArr.length + '건'; break; }
    var oArr = ranked(ownerProps(p.owner).filter(function (x) { return x.sec === p.sec; }));
    var oRank = '—';
    for (var i = 0; i < oArr.length; i++) if (oArr[i].p.id === p.id) { oRank = (i + 1) + '위 / ' + oArr.length + '건'; break; }
    var h = '<section class="detail-section scorecard" id="scorecard-' + esc(p.id) + '">' +
      '<h3>📊 매입가 기준 수익성 · 밸류애드 가능성 <span class="sub2">' + (adm ? '잣대 ' + esc(VER) + ' · ' : '') + esc(p.sec || '') + ' ' + gRank + ' · ' + esc(ownerNameOf(p)) + ' 내 ' + oRank + '</span></h3>';
    if (!s) {
      h += '<p class="sc-note">' + esc(/^계산 제외/.test(c.reason || '') ? c.reason : ('산정 제외 — ' + (c.reason || '자료 부족'))) + '</p>';
      if (c.solve7 != null && isFinite(c.solve7)) h += '<p class="sc-note">' + (adm ? '역산 매수가(' + n1(c.req.core) + '%): ' : '역산 매수가: ') + comma(c.solve7) + '억</p>';
      if (adm) h += '<p class="sc-note">' + esc(ASSUME_TXT) + '</p>';
      h += '</section>';
      return h;
    }
    var band = bandOf(c);
    var farMain = c.far.headroom != null ? pctp(c.far.headroom) : '미확인';
    var farSub = c.far.cur != null && c.far.allowed != null ? (n1(c.far.cur) + ' / ' + comma(c.far.allowed) + '%') : (c.far.reason || '');
    var gapTxt = (c.price && c.solve7 != null && isFinite(c.solve7)) ? '매입가 ' + ((c.price.v - c.solve7) / c.solve7 * 100 > 0 ? '+' : '') + ((c.price.v - c.solve7) / c.solve7 * 100).toFixed(0) + '%' : '';
    h += '<div class="scorekpis">' +
      '<div><span>기준가' + (sm.adjusted ? ' (조정됨)' : '') + '</span><b>' + (c.price ? comma(c.price.v) + '억' : '미공개') + '</b><i>' +
        esc(c.price ? (sm.adjusted ? ('기준 ' + comma(sm.basePx) + '억 → ' + comma(sm.px) + '억 (' + adjTxt(sm.adjPct) + ')') : c.price.basis) : '') + '</i>' +
        ((adm && sm.adjusted) ? ' <button type="button" class="simrowreset" data-sim-act="reset" data-sim-id="' + esc(p.id) + '">초기화</button>' : '') + '</div>' +
      '<div><span>Entry Cap</span><b>' + (c.entryCap != null && isFinite(c.entryCap) ? n2(c.entryCap) + '%' : '—') + '</b><i>' + (adm ? (c.hotel ? '호텔 지표' : 'NOI ÷ 기준가') : '') + '</i></div>' +
      '<div><span>Levered IRR</span><b class="' + (c.levIrr != null && c.levIrr >= c.req.va ? 'scoregood' : (c.levIrr != null && c.levIrr < 0 ? 'scorebad' : '')) + '">' +
        (c.levIrr != null && isFinite(c.levIrr) ? sgn(c.levIrr, 1) : (c.hotel ? '제외 — 호텔' : '—')) + '</b><i>' + (adm ? (c.hotel ? '' : '보유 ' + ASSUME.holdYears + '년 · LTV ' + n1(c.ltv) + '% · 금리 ' + n2(c.rate) + '%') : '') + '</i></div>' +
      '<div><span>요구수익률 판정</span><b>' + esc(band) + '</b><i>' + (adm ? n1(c.req.core) + ' / ' + n1(c.req.va) + ' / ' + n1(c.req.opp) + '%' : '') + '</i></div>' +
      '<div><span>역산 매수가' + (adm ? ' @' + n1(c.req.core) + '%' : '') + '</span><b>' + (c.solve7 != null && isFinite(c.solve7) ? comma(c.solve7) + '억' : '—') + '</b><i>' + gapTxt + '</i></div>' +
      (adm ? '<div><span>잔여 용적률</span><b class="' + (c.far.headroom != null && c.far.headroom >= 100 ? 'scoregood' : (c.far.headroom != null && c.far.headroom < 0 ? 'scorebad' : '')) + '">' + esc(farMain) + '</b><i>' + esc(farSub) + '</i></div>' : '') +
      '</div>';
    h += equityRetHTML(p);
    h += '<p class="sc-note">판단 — ' + esc(verdictOf(c, adm)) +
      (adm ? (' · 점수 ' + n1(s.total) + '점 (수익성 ' + n1(s.profit) + ' · 밸류애드 ' + n1(s.va) + ' · 진행도 ' + n1(s.progress) + ' · 자본구조 ' + s.cap + ')' +
        (c.ltvAssumed || c.rateAssumed ? ' · LTV ' + n1(c.ltv) + '% · 금리 ' + n2(c.rate) + '% 일괄 가정(전 물건 · 자본구조 기록 승계 안 함)' : '')) : '') + '</p>';
    if (adm) {
      if (c.hotel && c.entrySrc) h += '<p class="sc-note">산정 근거 — 호텔 entry cap 지표 · ' + esc(c.entrySrc) + '</p>';
      else if (c.mk && c.mk.rentBasis) {
        var dbro = (p.sec === '오피스' && rentRef() && rentRef().dbritz) ? rentRef().dbritz[p.id] : null;
        h += '<p class="sc-note">산정 근거 — ' + esc(c.mk.rentBasis + ' · ' + c.mk.vacBasis + ' · ' + c.mk.capBasis + ' · ' + areaTxtOf(c.mk)) +
          (dbro ? ' · DBRITZ 참고(임대료+관리비 합계, C등급·산식 미반영): ' + esc(dbro.range + ' · ' + dbro.note) : '') + '</p>';
      }
    }
    if (adm) h += '<p class="sc-note">' + esc(ASSUME_TXT) + '</p>';
    h += '</section>';
    return h;
  }

  /* ─────────────── ② 물건 목록 — 전체 순위 (섹터 탭: 오피스 · 물류 · 호텔) ─────────────── */
  function sectorTabsHTML(props) {
    var all = props || propsAll();
    var cnt = { '오피스': 0, '물류': 0, '호텔': 0 };
    all.forEach(function (p) { if (cnt[p.sec] != null) cnt[p.sec]++; });
    return '<div class="sectabs" role="tablist" aria-label="순위 섹터">' +
      SECTORS.map(function (s) {
        return '<button type="button" class="sectab' + (RANK_SECTOR === s ? ' on' : '') + '" role="tab" aria-selected="' + (RANK_SECTOR === s ? 'true' : 'false') + '" data-rank-sector="' + esc(s) + '">' + esc(s) + ' <span class="n">' + cnt[s] + '</span></button>';
      }).join('') +
      '</div>';
  }

  /* ─────────────── 젠스타메이트 2026 Q3 APPENDIX 03 주요빌딩 임대료 참고 ───────────────
     12개 동 전수(기준층 명목 호가). 딜브릿지 오피스 물건 매칭 0건 — 자동 매칭 금지.
     센트럴플레이스(중구 서소문로 50)는 딜브릿지 센터플레이스(중구 다동 155)와 다른 건물입니다. */
  function genstarRefHTML() {
    var R = rentRef();
    if (!R || !R.genstarBuildings || !R.genstarBuildings.length) return '';
    var gb = R.genstarBuildings;
    var h = '<details class="genstarref"><summary>🏢 젠스타메이트 2026 Q3 주요 빌딩 임대료 참고 — ' + gb.length + '개 동 (기준층 명목 호가 · 딜브릿지 물건 매칭 없음)</summary>' +
      '<div class="scorewrap"><table class="anat scoret genstart">' +
      '<thead><tr><th>빌딩</th><th>소재지</th><th class="num">연면적(㎡)</th><th class="num">전용률</th><th class="num">준공</th><th>층수</th>' +
      '<th class="num">기준층 월임대료(원/평)</th><th class="num">월관리비(원/평)</th><th class="num">보증금(원/평)</th><th>비고</th></tr></thead><tbody>';
    gb.forEach(function (x) {
      h += '<tr><td><b>' + esc(x.name) + '</b>' + (x.matchNote ? '<span class="scoremut simnote">' + esc(x.matchNote) + '</span>' : '') + '</td>' +
        '<td>' + esc(x.addr) + '</td>' +
        '<td class="num">' + comma(x.gfaM2) + '</td>' +
        '<td class="num">' + n1(x.effRatioPct) + '%</td>' +
        '<td class="num">' + esc(x.built) + '</td>' +
        '<td>' + esc(x.floors) + '</td>' +
        '<td class="num">' + comma(x.rentWonPy) + '</td>' +
        '<td class="num">' + comma(x.mgmtWonPy) + '</td>' +
        '<td class="num">' + comma(x.depositWonPy) + '</td>' +
        '<td class="scoreverdict">' + esc(x.note || '') + '</td></tr>';
    });
    h += '</tbody></table></div>' +
      '<p class="sc-note">출처: 젠스타메이트 2026 Q3 Korea Office Market Report APPENDIX 03 「주요빌딩 임대안내」 — 보증금 10개월분 · 기준층 명목 호가(원/평·월, 임대면적 기준). ' +
      '12개 동 모두 딜브릿지 오피스 물건과 일치하는 자산이 없습니다. <b>센트럴플레이스(중구 서소문로 50)는 딜브릿지 센터플레이스(중구 다동 155)와 다른 건물입니다 — 매칭 금지.</b> ' +
      '참고: 젠스타메이트 관리빌딩(APPENDIX 02) 20개 동 중 딜브릿지 오피스 물건 7건(신한L타워·그레이츠 숭례·린스퀘어·더피나클 강남·스테이트타워 남산·SK증권빌딩·퍼시픽타워)은 개별 임대료 비공개 — 순위표 해당 행에 「젠스타 관리빌딩 · 임대료 비공개」로 표시했습니다.</p></details>';
    return h;
  }

  /* ─────────────── 2026 Q3 기관별 오피스 임대료 · 공실 · Cap 비교 ───────────────
     연구 표 01 40행 전수 + DBRITZ 개별 3건·권역 중앙값. 소스마다 표본·기준이 다르므로
     표 상단에 반드시 주석을 달고, 순위 산식에는 화면 시장 지표 권역 평균(딜브릿지 리서치 시장 집계)+BBD Cap 대용치만 씁니다. */
  function sourceCompareHTML() {
    var R = rentRef();
    if (!R || !R.sourceCompare || !R.sourceCompare.length) return '';
    var rows = R.sourceCompare;
    function cell(v) { return (v == null || !isFinite(v)) ? '—' : comma(v); }
    var h = '<details class="srcxref"><summary>📊 2026 Q3 기관별 오피스 임대료 · 공실 · Cap 비교 (RSquare · 젠스타 · 세빌스 · CBRE · C&W · JLL · DBRITZ)</summary>' +
      '<p class="sc-note"><b>표본·기준이 서로 다릅니다 — 섞어 곱하지 마세요.</b> 순위 산식 기본값은 화면 시장 지표의 권역 평균(딜브릿지 리서치 시장 집계 · 임대료·공실 2026 2Q / Cap 2026 3Q)이고, BBD Exit Cap 은 젠스타 서울 4.2% 대용치입니다. ' +
      '세빌스 프라임·CBRE A급·C&W Grade A·JLL Grade A 는 프라임/A급 표본만(전체 빌딩 평균보다 높음), CBRE 실질은 무상임대 반영·JLL Net Effective 는 인센티브 반영값이며 C&W 는 Asking Rent, JLL 은 Net Effective Rent 입니다. ' +
      'DBRITZ 는 임대료+관리비 합계 고정비(범위값)로 순수 임대료가 아니며 참고 C등급·순위 산식 미반영입니다. 원문 ㎡당 금액은 ×3.305785 로 평 환산했습니다.</p>' +
      '<div class="scorewrap"><table class="anat scoret xsrt"><thead><tr>' +
      '<th>출처</th><th>기준</th><th>권역</th><th class="num">명목임대료<br>원/평·월</th><th class="num">관리비</th><th class="num">NOC<br>원/전용평</th><th class="num">실질임대료</th><th class="num">공실률</th><th class="num">Cap</th><th class="num">YoY</th><th>표본 · 비고</th></tr></thead><tbody>';
    rows.forEach(function (x) {
      h += '<tr><td><b>' + esc(x.source) + '</b><span class="scoremut">' + esc(x.basis || '') + '</span></td>' +
        '<td>' + esc(x.asof || '') + '</td>' +
        '<td>' + esc(x.region || '') + '</td>' +
        '<td class="num">' + cell(x.rentNominal) + '</td>' +
        '<td class="num">' + cell(x.mgmt) + '</td>' +
        '<td class="num">' + cell(x.noc) + '</td>' +
        '<td class="num">' + cell(x.effective) + '</td>' +
        '<td class="num">' + (x.vac == null ? '—' : n1(x.vac) + '%') + '</td>' +
        '<td class="num">' + (x.cap == null ? '—' : n1(x.cap) + '%') + '</td>' +
        '<td class="num">' + (x.yoy == null ? '—' : sgn(x.yoy, 1)) + '</td>' +
        '<td class="scoreverdict">' + esc(x.note || '') + '</td></tr>';
    });
    h += '</tbody></table></div>';
    var dbr = R.dbritz || {};
    var dbrKeys = Object.keys(dbr);
    if (dbrKeys.length || R.dbritzRegion) {
      h += '<h5 class="xrefh">DBRITZ R-LEASE 2026.07 — 개별 자산 ' + dbrKeys.length + '건 · 권역 중앙값 (임대료+관리비 합계 고정비 · 참고 C등급 · 순위 산식 미반영)</h5>';
      if (dbrKeys.length) {
        h += '<div class="scorewrap"><table class="anat scoret xsrt"><thead><tr><th>자산</th><th>물건 ID</th><th class="num">평당 월 고정비(임대료+관리비)</th><th>비고</th></tr></thead><tbody>';
        dbrKeys.forEach(function (id) {
          var x = dbr[id];
          h += '<tr><td><b>' + esc(x.name) + '</b></td><td>' + esc(id) + '</td><td class="num">' + esc(x.range) + '</td><td class="scoreverdict">' + esc(x.note) + '</td></tr>';
        });
        h += '</tbody></table></div>';
      }
      if (R.dbritzRegion) {
        var seg = [];
        ['CBD', 'GBD', 'YBD', '신흥', '그 외'].forEach(function (k) {
          var v = R.dbritzRegion[k]; if (!v) return;
          seg.push(k + ' ' + manwon(v.median) + '(' + manwon(v.p25) + '~' + manwon(v.p75) + ')');
        });
        h += '<p class="sc-note">DBRITZ 권역 중앙값(가운데 50% 범위) — ' + esc(seg.join(' · ')) + '</p>';
      }
    }
    h += '<p class="sc-note">출처: 2026-12-23 오피스 임대료·공실·Cap 조사 표 01(40행) · RSquare 2026 Q3 / 젠스타메이트 2026 Q3·2027 전망 / 세빌스 Q3 2026 / CBRE Seoul Figures Q3 2026 / Cushman & Wakefield Q3 2026 / JLL Q3 2026 / DBRITZ R-LEASE 2026.07.</p></details>';
    return h;
  }

  var HTML_CACHE = {};
  function rankBlockHTML(props) {
    var adm = isAdminMode();
    var pop = props || propsAll();
    var ck = 'rank:' + RANK_SECTOR + ':' + pop.length + '|' + (adm ? 'a' : 't');
    if (HTML_CACHE[ck]) return HTML_CACHE[ck];
    var secPop = pop.filter(function (p) { return p.sec === RANK_SECTOR; });
    var arr = ranked(secPop);
    var total = secPop.length;
    function rows(list) { return list.map(function (r, i) { return rowHTML(r.p, i + 1, adm, true); }).join(''); }
    var blocked = secPop.filter(function (p) { var c = calcOf(p); return c && c.mk && c.mk.blocked; });
    var h = '<div class="block scorerank" id="scoreRankAll">' +
      '<h2>📊 매입가 기준 수익성 · 밸류애드 순위 — ' + esc(RANK_SECTOR) + ' <span>산정 ' + arr.length + '건 / 전체 ' + total + '건' + (adm ? ' · 잣대 ' + esc(VER) : '') + '</span></h2>' +
      sectorTabsHTML(pop) +
      (adm ? simCtlHTML() : '') +
      (arr.length
        ? '<div class="scorewrap"><table class="anat scoret">' + tableHead(adm, true) + '<tbody>' + rows(arr.slice(0, 10)) + '</tbody></table></div>' +
          '<details class="scoreall"><summary>전체 ' + arr.length + '건 펼치기</summary><div class="scorewrap"><table class="anat scoret">' + tableHead(adm, true) + '<tbody>' + rows(arr) + '</tbody></table></div></details>'
        : '<p class="sc-note">' + esc(RANK_SECTOR) + ' 섹터에 산정 가능한 물건이 없습니다.</p>') +
      (blocked.length
        ? '<p class="sc-note">산정 제외 — 서울 권역 외(수도권·지방' + (adm ? ', 시장 지표(서울 권역 평균) 기준 없음' : '') + '): ' +
          blocked.map(function (p) { var pr = calcOf(p).price; return esc(p.name) + (pr ? '(' + comma(pr.v) + '억)' : ''); }).join(' · ') + '</p>'
        : '') +
      (adm ? genstarRefHTML() : '') +
      (adm ? sourceCompareHTML() : '') +
      (adm
        ? '<p class="sc-note">점수 = 수익성 ' + ASSUME.weights.profit + ' + 밸류애드 ' + ASSUME.weights.va + ' + 만기·매각 진행도 ' + ASSUME.weights.progress + ' + 자본구조 신뢰도 ' + ASSUME.weights.cap + '. ' + esc(ASSUME_TXT) + ' · 오피스 권역은 젠스타 정의(주소 기준)로 분류(예: 서대문 타워50 CBD→Others 보정), 시장 지표는 화면 「시장분석·사례」 대시보드와 같은 값(딜브릿지 리서치 시장 집계 권역 평균)을 씁니다, 수도권·지방은 별도 표기(순위 제외) · 판단은 가정에 기반한 참고치입니다.</p>'
        : '<p class="sc-note">매입 원본가 기준으로 매수했을 때의 수익률이며 판단은 참고치입니다.</p>') +
      '</div>';
    HTML_CACHE[ck] = h;
    return h;
  }

  /* ─────────────── 매입가 조정 컨트롤 · 이벤트 ───────────────
     컨트롤은 렌더 시점의 adm 으로만 만들어집니다(비adm 화면에는 없음).
     이벤트를 직접 걸지 않고 document 에 Delegation — 화면이 다시 그려져도 작동합니다. */
  function simInfoText() {
    var n = Object.keys(SIM.per).length;
    if (!Number(SIM.bulkPct) && !n) return '조정 없음 — 기준 매입가';
    var parts = [];
    if (Number(SIM.bulkPct)) parts.push('전체 일괄 ' + pctLabel(SIM.bulkPct));
    if (n) parts.push('개별 조정 ' + n + '건');
    return parts.join(' · ');
  }
  function simCtlHTML() {
    var bp = Number(SIM.bulkPct) || 0;
    var ap = areaPctNow();
    var btns = [-10, -5, 0, 5, 10].map(function (v) {
      return '<button type="button" class="simq' + (bp === v ? ' on' : '') + '" data-sim-bulk="' + v + '">' + pctLabel(v) + '</button>';
    }).join('');
    var abtns = [70, 100].map(function (v) {
      return '<button type="button" class="simq' + (ap === v ? ' on' : '') + '" data-area-pct="' + v + '">' + (v === 70 ? '70% 환산' : '100% 연면적') + '</button>';
    }).join('');
    return '<div class="scoresim" role="group" aria-label="매입가 조정 시뮬레이션">' +
      '<div class="scoresim-row">' +
        '<span class="simtitle">매입가 조정</span>' +
        '<span class="simqbtns">' + btns + '</span>' +
        '<input type="range" class="simrange" min="-20" max="20" step="1" value="' + bp + '" data-sim-range="1" aria-label="전체 매입가 일괄 조정(%)">' +
        '<output class="simout">' + pctLabel(bp) + '</output>' +
        '<label class="simresort"><input type="checkbox" data-sim-resort="1"' + (SIM.resort ? ' checked' : '') + '> 조정가로 순위 재정렬</label>' +
        '<button type="button" class="simresetall" data-sim-reset="all"' + (hasSim() ? '' : ' disabled') + '>초기화</button>' +
      '</div>' +
      '<div class="scoresim-row simarea-row">' +
        '<span class="simtitle">임대면적 환산</span>' +
        '<span class="simqbtns" role="group" aria-label="임대면적 환산">' + abtns + '</span>' +
        '<span class="simarea-note">물건 연면적(area, 평) × 70% = 임대면적 환산 가정(기본) · 100%는 연면적 그대로 · 시장 지표 임대료는 평당·월 기준 · 70% 환산은 전용면적 오적용 참고용 — 토글하면 전체 순위·점수가 바로 재계산됩니다</span>' +
      '</div>' +
      '<div class="scoresim-note"><span class="siminfo">' + esc(simInfoText()) + '</span> · 행의 −/+ (10억 단위) 또는 숫자 입력으로 개별 매입가를 바꾸면 Entry Cap·IRR·역산 갭·점수·판정이 즉시 다시 계산됩니다. 일괄 조정을 바꾸면 개별 조정은 지워집니다.</div>' +
    '</div>';
  }
  function syncSimCtl(scope) {
    var ctl = scope.querySelector('.scoresim');
    if (!ctl) return;
    var range = ctl.querySelector('[data-sim-range]');
    if (range) range.value = String(Number(SIM.bulkPct) || 0);
    var out = ctl.querySelector('.simout');
    if (out) out.textContent = pctLabel(SIM.bulkPct);
    Array.prototype.forEach.call(ctl.querySelectorAll('[data-sim-bulk]'), function (b) {
      b.className = 'simq' + (Number(b.getAttribute('data-sim-bulk')) === Number(SIM.bulkPct) ? ' on' : '');
    });
    var chk = ctl.querySelector('[data-sim-resort]');
    if (chk) chk.checked = !!SIM.resort;
    var rst = ctl.querySelector('[data-sim-reset="all"]');
    if (rst) rst.disabled = !hasSim();
    Array.prototype.forEach.call(ctl.querySelectorAll('[data-area-pct]'), function (b) {
      b.className = 'simq' + (Number(b.getAttribute('data-area-pct')) === areaPctNow() ? ' on' : '');
    });
    var info = ctl.querySelector('.siminfo');
    if (info) info.textContent = simInfoText();
  }
  function clearCalcCaches() { MEMO = {}; SOLVE = {}; GRANK = null; SIMCACHE = {}; HTML_CACHE = {}; }

  /* 블록 내부를 통째로 다시 그립니다(섹터 탭 전환처럼 제목·탭·안내까지 바뀌는 경우).
     안쪽 details 펼침과 .scorewrap 스크롤 위치는 보존합니다. */
  function swapChildren(el, freshHtml) {
    if (!freshHtml) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = freshHtml;
    var newEl = tmp.firstElementChild;
    if (!newEl) return;
    var oldOpen = el.querySelectorAll('details.scoreall');
    var newOpen = newEl.querySelectorAll('details.scoreall');
    for (var i = 0; i < newOpen.length && i < oldOpen.length; i++) if (oldOpen[i].open) newOpen[i].open = true;
    var oldWraps = el.querySelectorAll('.scorewrap');
    var sc = [];
    for (var j = 0; j < oldWraps.length; j++) sc.push([oldWraps[j].scrollTop, oldWraps[j].scrollLeft]);
    el.innerHTML = '';
    while (newEl.firstChild) el.appendChild(newEl.firstChild);
    var nowWraps = el.querySelectorAll('.scorewrap');
    for (var k = 0; k < nowWraps.length && k < sc.length; k++) { nowWraps[k].scrollTop = sc[k][0]; nowWraps[k].scrollLeft = sc[k][1]; }
  }
  function rerenderRankBlockFull() {
    var el = document.getElementById('scoreRankAll');
    if (!el) return;
    HTML_CACHE = {};
    swapChildren(el, rankBlockHTML(propsAll()));
  }
  /* 표 본문(tbody)만 다시 계산해 끼워 넣습니다. 슬라이더·체크박스 노드는 건드리지 않아
     드래그 중에도 튀지 않고, <details> 펼침·표 스크롤 위치도 그대로 유지됩니다. */
  function refreshRankBlock(el) {
    var adm = isAdminMode();
    if (!adm) return;
    var secPop = propsAll().filter(function (p) { return p.sec === RANK_SECTOR; });
    var arr = ranked(secPop);
    var bodies = el.querySelectorAll('.scorewrap table.scoret tbody');
    if (bodies.length >= 1) {
      bodies[0].innerHTML = arr.slice(0, 10).map(function (r, i) { return rowHTML(r.p, i + 1, adm, true); }).join('');
    }
    if (bodies.length >= 2) {
      bodies[1].innerHTML = arr.map(function (r, i) { return rowHTML(r.p, i + 1, adm, true); }).join('');
    }
    syncSimCtl(el);
  }
  function refreshScoreBlocks() {
    GRANK = null;
    HTML_CACHE = {};
    var el = document.getElementById('scoreRankAll');
    if (el) refreshRankBlock(el);
    var cards = document.querySelectorAll('.scorecard[id^="scorecard-"]');
    Array.prototype.forEach.call(cards, function (cd) {
      var id = String(cd.id || '').replace(/^scorecard-/, '');
      var p = propById(id);
      if (!p) return;
      var freshC = assetCardHTML(p);
      if (!freshC) return;
      var tmp = document.createElement('div');
      tmp.innerHTML = freshC;
      var nc = tmp.firstElementChild;
      if (nc) cd.innerHTML = nc.innerHTML;
    });
  }
  function setPerPx(p, px) {
    var b = priceOf(p._raw || p);
    if (!b) return;
    px = Math.round(Number(px));
    if (!isFinite(px) || px < 1) px = 1;
    if (Math.abs(px - b.v) < 0.5 && !Number(SIM.bulkPct)) delete SIM.per[p.id];
    else SIM.per[p.id] = px;
  }
  function setRankSector(nsec) {
    if (SECTORS.indexOf(nsec) < 0) return;
    if (RANK_SECTOR === nsec) return;
    RANK_SECTOR = nsec;
    GRANK = null;
    HTML_CACHE = {};
    rerenderRankBlockFull();
    refreshScoreBlocks();
  }
  function onSimClick(e) {
    if (!e || !e.target || !e.target.closest) return;
    var tab = e.target.closest('[data-rank-sector]');
    if (tab) {
      e.preventDefault();
      setRankSector(tab.getAttribute('data-rank-sector') || '오피스');
      return;
    }
    var t = e.target.closest('[data-sim-act],[data-sim-bulk],[data-sim-reset],[data-area-pct]');
    if (!t) return;
    if (!isAdminMode()) return;
    e.preventDefault();
    var id = t.getAttribute('data-sim-id');
    var act = t.getAttribute('data-sim-act');
    var bulk = t.getAttribute('data-sim-bulk');
    var rst = t.getAttribute('data-sim-reset');
    var apv = t.getAttribute('data-area-pct');
    if (apv != null) {
      var np = Number(apv) === 100 ? 100 : 70;
      if (areaPctNow() !== np) {
        SIM.areaPct = np;
        clearCalcCaches();
        refreshScoreBlocks();
      }
      return;
    }
    if (bulk != null) {
      SIM.bulkPct = Number(bulk) || 0;
      SIM.per = {};
      SIMCACHE = {};
      refreshScoreBlocks();
      return;
    }
    if (rst === 'all') {
      SIM.bulkPct = 0; SIM.per = {}; SIM.resort = false; SIMCACHE = {};
      refreshScoreBlocks();
      return;
    }
    if (act && id) {
      var p = propById(id);
      if (!p) return;
      var b = priceOf(p._raw || p);
      if (!b) return;
      var cur = effPriceV(p);
      if (act === 'dec') { setPerPx(p, cur - 10); refreshScoreBlocks(); }
      else if (act === 'inc') { setPerPx(p, cur + 10); refreshScoreBlocks(); }
      else if (act === 'reset') {
        if (Number(SIM.bulkPct)) SIM.per[p.id] = b.v; else delete SIM.per[p.id];
        refreshScoreBlocks();
      }
    }
  }
  function onSimInput(e) {
    var t = e && e.target;
    if (!t || !t.hasAttribute) return;
    if (!t.hasAttribute('data-sim-range')) return;
    if (!isAdminMode()) return;
    var v = Math.max(-20, Math.min(20, Math.round(Number(t.value) || 0)));
    if (Number(SIM.bulkPct) === v) return;
    SIM.bulkPct = v;
    SIM.per = {};
    SIMCACHE = {};
    refreshScoreBlocks();
  }
  function onSimChange(e) {
    var t = e && e.target;
    if (!t || !t.hasAttribute) return;
    if (!isAdminMode()) return;
    if (t.hasAttribute('data-sim-resort')) {
      SIM.resort = !!t.checked;
      refreshScoreBlocks();
      return;
    }
    if (t.hasAttribute('data-sim-num')) {
      var id = t.getAttribute('data-sim-id');
      var p = propById(id);
      if (!p) return;
      setPerPx(p, t.value);
      refreshScoreBlocks();
    }
  }
  /* 순위표에서 물건 이름을 누르면 상세를 엽니다 (v1 그대로) */
  function onOpenClick(e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-sc-open]') : null;
    if (!b) return;
    e.preventDefault();
    var id = b.getAttribute('data-sc-open');
    if (window.naiMap && typeof window.naiMap.select === 'function') { try { window.naiMap.select(id); } catch (x) { /* noop */ } }
    else if (window.naiMap && window.naiMap.state) { window.naiMap.state.selectedId = id; try { window.naiMap.repaintDetail(); } catch (x2) { /* noop */ } }
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', onSimClick);
    document.addEventListener('click', onOpenClick);
    document.addEventListener('input', onSimInput);
    document.addEventListener('change', onSimChange);
  }

  /* ─────────────── 공개 API ─────────────── */
  window.NAI_SCORE = {
    VER: VER,
    ASSUME: ASSUME,
    isAdmin: isAdminMode,
    req: reqProfiles,
    assetsAll: assetsAll,
    propsAll: propsAll,
    propOf: propOf,
    calc: calcOf,
    score: scoreOf,
    sim: simOf,
    effPrice: effPriceV,
    region: officeRegion,
    sizeClass: sizeClassOf,
    areaPct: areaPctNow,
    sector: function () { return RANK_SECTOR; },
    setSector: setRankSector,
    ranked: ranked,
    ownerProps: ownerProps,
    solve: solveOf,
    verdict: verdictOf,
    marketOf: marketOf,
    officeCap: officeCapInfo,
    mkLatest: latestInfo,
    mkRegion: officeRegion,
    farOf: farOf,
    buildInp: buildInp,
    solvePrice: solvePrice,
    coreCalc: coreCalc,
    irrOfInp: irrOfInp,
    bandScore: bandScore,
    vaScore: vaScore,
    bandOf: bandOf,
    n1: n1, n2: n2, comma: comma, sgn: sgn, esc: esc, pctp: pctp,
    assetCardHTML: assetCardHTML,
    rankBlockHTML: rankBlockHTML,
    _clear: function () { MEMO = {}; SOLVE = {}; GRANK = null; HTML_CACHE = {}; SIMCACHE = {}; assetsAll().forEach(function (a) { delete a._scprop; }); }
  };
})();
