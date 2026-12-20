/* =========================================================================
   딜브릿지 — auction_analyzer.js  (경·공매 전용 권리분석기 · 2026-12-20)
   -------------------------------------------------------------------------
   경·공매 모드 `⚖️ 권리분석기` — 상업용 화면을 이름만 바꿔 쓰던 구성을 버리고
   경매 실무 순서로 새로 구성한 전용 모듈입니다.

   구성 (물건 상세 › ⚖️ 권리분석 탭 / 권리분석기 페이지)
     ① 🛡 입찰 안전성 판정      — 말소기준권리 → 인수/소멸 권리 → 인수금액 → 위험 등급
     ② 💰 비용·수익 계산        — 입찰가 → 취득원가 → 매도가/임대수익 → 순수익·수익률 · 시나리오 3개
     ③ 📈 낙찰 후 매도가 사례    — 국토부 실거래(OAAB_RTMS) 동일물건·동일 법정동
     ④ 🏠 임대 수익             — 전월세 실거래 → 전세가율·예상 수익률
     ⑤ 📋 물건 개요 · ⑥ ⚖️ 권리관계(갑구·을구·말소기준·인수/소멸)
     ⑦ 👥 임차인·점유·대항력 (+ HUG 우선매수권·전세보증금 반환보증 안내)
     ⑧ 💵 예상 배당 · ⑨ ⚠️ 특수물건 리스크
     ⑩ 📑 경매 자료실 — 매각물건명세서·현황조사서·감정평가서·등기부등본·건축물대장
                          (원문 링크 · 붙여넣기 텍스트 · PDF 메모 · AI 요약을 한 세트로 로컬 저장)
     ⑪ 🤝 대출·금융(경락잔금대출) · ⑫ 🧠 AI 권리분석 요약
   추가: 💰 내 실투자금으로 뭘 할 수 있나 — 역산 매칭(권리분석기 페이지·검색 조건·AI매칭 공용)

   데이터 원칙
     · 새 데이터를 만들지 않고 기존 자산만 사용합니다:
         - assets 시트 공개 필드, 대법원 경매정보 수집분(auction_detail_index.js, 2026-11-29)
         - auction_bid_dates.js(기일), OAAB_RTMS(국토부 실거래), auction_housing_stats 금리·전환율
         - 붙여넣기(매각물건명세서·현황조사서) · 수동 입력
     · 모든 수치에 등급을 붙입니다: [공표] 수집·신고값 · [실거래] 국토부 신고 · [계산] 산술 · [추정] 가정 · 미확인
     · 미확인 항목은 사유를 함께 적습니다(공개 응답 미포함 / 수집본 없음 / 등기부 미수집 / 시트 컬럼 없음).
     · 계산식은 auction_rights.js 의 실투자금 계산기(NAI_RIGHTS.compute)를 그대로 씁니다 — 계산기 하나.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var DISCLAIM = '초기 투자 검토용 개략 권리분석입니다. 최종 입찰 전 등기부등본·매각물건명세서·법원 기록 원문과 대조하세요.';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[,\s]/g, '')); return isFinite(n) ? n : null; }
  function n0(v) { var n = num(v); return n === null ? 0 : n; }
  function eokTxt(won) {
    if (won === null || won === undefined || !isFinite(won)) return '-';
    if (Math.abs(won) < 0.1e8) return Math.round(won / 1e4).toLocaleString('ko-KR') + '만원';
    var e = won / 1e8;
    return (Math.round(e * 100) / 100).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '억원';
  }
  function manTxt(won) {
    if (won === null || won === undefined || !isFinite(won)) return '-';
    return Math.round(won / 1e4).toLocaleString('ko-KR') + '만원';
  }
  function pctTxt(v, d) {
    if (v === null || v === undefined || !isFinite(v)) return '-';
    var p = Math.pow(10, d === undefined ? 1 : d);
    return (Math.round(v * p) / p) + '%';
  }
  function toast(msg, err) { if (window.naiToast) { try { window.naiToast(msg, err); return; } catch (e) { /* noop */ } } }

  /* ── 등급 배지 ── */
  var G = {
    pub: '<em class="an-g g-pub" title="수집된 공고·공부 값">공표</em>',
    real: '<em class="an-g g-real" title="국토교통부 실거래 신고(확정)">실거래</em>',
    calc: '<em class="an-g g-calc" title="확정 값을 산술 계산">계산</em>',
    est: '<em class="an-g g-est" title="가정·법정 기준으로 계산한 참고값">추정</em>',
    na: '<em class="an-g g-na" title="확보된 데이터 없음">미확인</em>'
  };
  function na(reason) { return G.na + (reason ? ' <i class="an-why">사유: ' + esc(reason) + '</i>' : ''); }
  function src(txt) { return '<span class="an-src">출처: ' + esc(txt) + '</span>'; }

  var FIELDS = ['court', 'dept', 'caseNo', 'itemNo', 'usage', 'jimok', 'area', 'appr', 'minBid',
    'rate', 'fails', 'saleDate', 'saleTime', 'place', 'note', 'multi', 'share', 'extra', 'history', 'rights'];

  /* ── 데이터 읽기 ── */
  function recOf(a) {
    var D = window.NAI_AUC_DETAIL;
    if (!a || !D || !D.items) return null;
    var v = D.items[a.id];
    if (!v) return null;
    var o = { raw: v };
    for (var i = 0; i < FIELDS.length; i++) o[FIELDS[i]] = v[i];
    o.rights = v[19] || null;
    o.extra = v[17] || null;
    o.history = v[18] || null;
    return o;
  }
  function infoOf(a) {
    if (window.naiMap && window.naiMap.auctionInfo) { try { return window.naiMap.auctionInfo(a); } catch (e) { /* noop */ } }
    return null;
  }
  function sectorOf(a) {
    if (window.naiMap && window.naiMap.auctionSector) { try { return window.naiMap.auctionSector(a); } catch (e) { /* noop */ } }
    return (a && a.sector) || '';
  }
  function sectorLabel(k) {
    if (window.naiMap && window.naiMap.auctionSectorLabel) { try { return window.naiMap.auctionSectorLabel(k); } catch (e) { /* noop */ } }
    return k || '';
  }
  function isAuction(a) {
    if (!a) return false;
    if (window.naiMap && window.naiMap.isAuction) { try { return !!window.naiMap.isAuction(a); } catch (e) { /* noop */ } }
    return /^auc-/i.test(String(a.id || '')) || a.status_group === '경·공매';
  }

  /** 권리 요약 — 회원 응답의 a.rights(§RIGHTS) 우선, 없으면 수집 인덱스 rights */
  function rightsData(a) {
    var r = (a && a.rights) || (recOf(a) && recOf(a).rights) || null;
    if (!r) return { has: false, tenant_cnt: null, deposit_sum: null, senior_deposit_sum: null, inherit_risk: '', special_terms: '', hug_priority: '', malso_date: '', tenants: [], rights_source: '', myeongse_available: null, rightsFrom: '' };
    return {
      has: true,
      tenant_cnt: (r.tenant_cnt === '' || r.tenant_cnt === undefined || r.tenant_cnt === null) ? null : Number(r.tenant_cnt),
      deposit_sum: r.deposit_sum ? Number(r.deposit_sum) : null,
      senior_deposit_sum: (r.senior_deposit_sum === undefined || r.senior_deposit_sum === null) ? null : Number(r.senior_deposit_sum),
      inherit_risk: String(r.inherit_risk || ''),
      special_terms: String(r.special_terms || ''),
      hug_priority: String(r.hug_priority || ''),
      malso_date: String(r.malso_date || ''),
      tenants: Array.isArray(r.tenants) ? r.tenants : [],
      rights_source: String(r.rights_source || ''),
      myeongse_available: (r.myeongse_available === undefined) ? null : !!r.myeongse_available,
      rightsFrom: (a && a.rights) ? '회원 응답 §RIGHTS' : '수집 인덱스(2026-11-29)'
    };
  }

  /* ════════════════════════════════════════════════════════════════════
     1. 🛡 입찰 안전성 판정
     ════════════════════════════════════════════════════════════════════ */
  var DANGER_RE = /유치권|법정지상권|지상권|가처분|전세사기|위반건축물|분묘기지권|우선매수/;

  function safetyOf(a) {
    var r = rightsData(a);
    var terms = r.special_terms ? r.special_terms.split(/[,/·]/).map(function (s) { return s.trim(); }).filter(Boolean) : [];
    var all = r.special_terms + ' ' + r.inherit_risk;
    var senior = r.senior_deposit_sum || 0;
    var rows = [];

    rows.push({
      k: '말소기준권리', v: '미확인', cls: 'na',
      why: '등기 최선순위 설정일이 수집분에 없음(등기부 미수집)',
      src: '등기부등본 · 인터넷등기소'
    });
    rows.push({
      k: '등기 갑구(소유권)', v: '미확인', cls: 'na',
      why: '등기부 미수집', src: '등기부등본 · 인터넷등기소'
    });
    rows.push({
      k: '등기 을구(근저당·가압류)', v: /가처분/.test(all) ? '가처분 기재 — 위험' : '미확인',
      cls: /가처분/.test(all) ? 'danger' : 'na',
      why: /가처분/.test(all) ? '수집 요약에 가처분 표기' : '등기부 미수집',
      src: '등기부등본 · 매각물건명세서'
    });
    if (senior > 0) {
      rows.push({ k: '선순위 임차인 대항력', v: '인수 가능 — 보증금 ' + manTxt(senior), cls: 'danger',
        why: '수집된 선순위 보증금 합계 ' + manTxt(senior), src: r.rightsFrom });
    } else if (/선순위임차/.test(r.special_terms)) {
      rows.push({ k: '선순위 임차인 대항력', v: '주의 — 선순위 임차 표기', cls: 'warn',
        why: '매각물건명세서 특수조건에 선순위임차 기재 · 전입일·확정일자·말소기준권리 대조 필요', src: r.rightsFrom });
    } else if (r.has) {
      rows.push({ k: '선순위 임차인 대항력', v: '수집 요약상 특이 없음', cls: 'ok',
        why: '선순위 보증금 0 · 대항력 요건은 전입일·확정일자·말소기준권리로 최종 판단', src: r.rightsFrom });
    } else {
      rows.push({ k: '선순위 임차인 대항력', v: '미확인', cls: 'na', why: '권리 요약 미수집(공개 응답 미포함)', src: '매각물건명세서' });
    }

    rows.push({
      k: '유치권', v: /유치권/.test(all) ? '인수 가능성 — 위험' : (r.has ? '명세서상 기재 없음' : '미확인'),
      cls: /유치권/.test(all) ? 'danger' : (r.has ? 'ok' : 'na'),
      why: /유치권/.test(all) ? '명세서·현황조사서에 유치권 신고 기재' : (r.has ? '수집 요약에 유치권 기재 없음' : '권리 요약 미수집'),
      src: r.rightsFrom || '매각물건명세서'
    });
    var sexists = /법정지상권|분묘기지권|지상권/.test(all);
    rows.push({
      k: '법정지상권·지상권·분묘기지권', v: sexists ? '기재 — 위험' : (r.has ? '기재 없음' : '미확인'),
      cls: sexists ? 'danger' : (r.has ? 'ok' : 'na'),
      why: sexists ? '수집 요약에 ' + (all.match(/법정지상권|분묘기지권|지상권/) || [''])[0] + ' 기재' : (r.has ? '수집 요약 기재 없음' : '권리 요약 미수집'),
      src: r.rightsFrom || '매각물건명세서'
    });
    rows.push({
      k: 'HUG 우선매수권', v: (r.hug_priority && r.hug_priority !== '미확인') ? r.hug_priority : '미확인',
      cls: (r.hug_priority && r.hug_priority !== '미확인') ? 'warn' : 'na',
      why: (r.hug_priority && r.hug_priority !== '미확인') ? '매각물건명세서 기재' : '수집 요약에 미기재 → HUG 조회 필요',
      src: r.rightsFrom || '매각물건명세서'
    });

    var inheritAmt = senior > 0 ? senior : ((r.has && !DANGER_RE.test(all)) ? 0 : null);
    var gradeKey, gradeLabel, headline;
    if (!r.has) {
      gradeKey = 'na'; gradeLabel = '판정 불가';
      headline = '권리 요약 미수집 — 공개 응답에 §RIGHTS 가 없고, 수집 인덱스에도 이 물건의 권리 요약이 없습니다. 등기부등본·매각물건명세서 원문으로 확인해야 판정할 수 있습니다.';
    } else if (DANGER_RE.test(all) || senior > 0) {
      gradeKey = 'danger'; gradeLabel = '위험';
      headline = '인수 위험 또는 권리 부담이 기재되어 있습니다 — ' +
        (DANGER_RE.test(all) ? '[' + (all.match(DANGER_RE) || [''])[0] + '] ' : '') +
        (senior > 0 ? '선순위 보증금 ' + manTxt(senior) + ' ' : '') + '명세서 원문 대조 전에는 입찰을 권하지 않습니다.';
    } else if (terms.length || /임차인/.test(r.inherit_risk) || /미확보/.test(r.inherit_risk) || !/특이 인수 위험 미검출/.test(r.inherit_risk)) {
      gradeKey = 'warn'; gradeLabel = '주의';
      headline = '치명적 인수 위험은 수집 요약에서 보이지 않지만, ' +
        (terms.length ? '특수조건(' + terms.slice(0, 4).join(', ') + ') ' : '') +
        (/미확보/.test(r.inherit_risk) ? '매각물건명세서 미확보 ' : '') +
        '등으로 원문 대조가 필요합니다.';
    } else {
      gradeKey = 'safe'; gradeLabel = '안전';
      headline = '수집된 매각물건명세서·현황조사서 요약 기준 특이 인수 위험·특수조건이 없습니다. 다만 말소기준권리·등기부는 미수집이므로 등기부등본 원문 확인이 필요합니다.';
    }

    return {
      has: r.has, gradeKey: gradeKey, gradeLabel: gradeLabel, headline: headline,
      inheritAmt: inheritAmt, senior: senior, terms: terms, rows: rows, rights: r
    };
  }

  /* ════════════════════════════════════════════════════════════════════
     2. 📈 실거래 · 🏠 임대 시세 (OAAB_RTMS)
     ════════════════════════════════════════════════════════════════════ */
  function dealCat(d) {
    if (d && d.dealCategory) return d.dealCategory;
    return (d && /전월세/.test(String(d.type || ''))) ? 'rent' : 'sale';
  }
  function dong3(addr) {
    var t = String(addr || '').replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim().split(' ');
    return t.length >= 3 ? (t[0] + ' ' + t[1] + ' ' + t[2]) : '';
  }
  function rtmsTypeOf(a) {
    var s = sectorOf(a);
    if (s === 'apt') return '아파트';
    if (s === 'officetel') return '오피스텔';
    if (s === 'multi') return '연립다세대';
    if (s === 'house') return '단독다가구';
    if (s === 'industrial') return '공장창고';
    if (s === 'land') return '토지';
    return '상업업무용';
  }
  var DONG_IDX = null;
  function rtms() { return window.OAAB_RTMS || null; }
  function dongIndex() {
    if (DONG_IDX) return DONG_IDX;
    var R = rtms(); var idx = {};
    if (!R) { DONG_IDX = idx; return idx; }
    function push(k, d, kind) {
      if (!k) return;
      var o = idx[k] || (idx[k] = { sale: [], rent: [] });
      (kind === 'sale' ? o.sale : o.rent).push(d);
    }
    try {
      (R.deals({}) || []).forEach(function (d) {
        var k = dong3(d.addr || d.sgg || '');
        if (k) push(k, d, dealCat(d));
      });
    } catch (e1) { /* noop */ }
    try {
      (R.unmatched({}) || []).forEach(function (u) {
        var k = String(u.sgg || '').trim();
        if (k.split(' ').length >= 3) push(k, u, dealCat(u));
      });
    } catch (e2) { /* noop */ }
    DONG_IDX = idx;
    return idx;
  }
  function normRent(d) {
    /* deals: deposit(억)·monthlyRent(만원) / unmatched: depositMan(만원)·monthlyRent(만원) */
    var dep = (d.deposit !== undefined && d.deposit !== null) ? Number(d.deposit)
      : (d.depositMan !== undefined && d.depositMan !== null ? Number(d.depositMan) / 10000 : null);
    return {
      date: d.date || '', py: Number(d.py) || (d.area ? Math.round(Number(d.area) / 3.3058 * 10) / 10 : null),
      deposit: isFinite(dep) ? dep : null, monthlyRent: Number(d.monthlyRent) || 0,
      rentType: d.rentType || ((Number(d.monthlyRent) || 0) > 0 ? '월세' : '전세'),
      type: d.type || '', addr: d.addr || d.sgg || ''
    };
  }
  function normSale(d) {
    var price = (d.price !== undefined && d.price !== null) ? Number(d.price)
      : (d.amt !== undefined && d.amt !== null ? Number(d.amt) : null);
    var ppp = (d.ppp !== undefined && d.ppp !== null && isFinite(Number(d.ppp))) ? Number(d.ppp) : null;
    if (!ppp && price && d.area) ppp = Math.round(price * 10000 / (Number(d.area) / 3.3058));
    if (!ppp && price && d.py) ppp = Math.round(price * 10000 / Number(d.py));
    return { date: d.date || '', price: price, ppp: ppp, py: Number(d.py) || null, type: d.type || '', addr: d.addr || d.sgg || '', dealType: d.dealType || '', use: d.use || '' };
  }
  function med(arr) {
    var a = arr.filter(function (x) { return x !== null && x !== undefined && isFinite(x); }).sort(function (x, y) { return x - y; });
    if (!a.length) return null;
    var m = Math.floor(a.length / 2);
    return (a.length % 2) ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  /** 물건 면적(평) — 수집 인덱스의 면적 문자열에서 읽습니다. */
  function areaPyOf(a) {
    var rec = recOf(a);
    var s = String((rec && rec.area) || a.scale_info || '');
    var m = s.match(/([\d,.]+)\s*㎡/);
    if (m) { var v = Number(m[1].replace(/,/g, '')); if (v > 0) return Math.round(v / 3.3058 * 10) / 10; }
    var m2 = s.match(/([\d,.]+)\s*평/);
    if (m2) { var v2 = Number(m2[1].replace(/,/g, '')); if (v2 > 0) return v2; }
    return null;
  }
  /** 동일 법정동 실거래 평당가 중앙값 × 이 물건 면적 → 매도가(억). 면적을 모르면 가격 중앙값. */
  function estSaleFromMarket(a, m) {
    if (!m || !m.sale) return null;
    var py = areaPyOf(a);
    if (m.sale.medPpp && py) return Math.round(m.sale.medPpp * py) / 10000;
    return m.sale.medPrice || null;
  }
  var MKT_CACHE = {};
  function marketOf(a) {
    if (MKT_CACHE[a.id]) return MKT_CACHE[a.id];
    var R = rtms();
    if (!R) { return { noLib: true }; }
    var myType = rtmsTypeOf(a);
    var own = []; try { own = R.byAsset(a.id) || []; } catch (e) { own = []; }
    var dk = dong3(a.address);
    var di = dongIndex()[dk] || { sale: [], rent: [] };
    var ownSale = own.filter(function (d) { return dealCat(d) === 'sale'; });
    var ownRent = own.filter(function (d) { return dealCat(d) === 'rent'; });
    var dongSale = (di.sale || []).filter(function (d) { return d.assetId !== a.id; });
    var dongRent = (di.rent || []).filter(function (d) { return d.assetId !== a.id; });

    /* 매도 사례: 동일물건(최우선) → 동일 법정동 같은 용도 → 그 밖 참고 */
    var allSale = [];
    ownSale.forEach(function (d) { var x = normSale(d); x.scope = '동일물건'; x.match = (x.type === myType) ? '용도 일치' : '용도 다름'; allSale.push(x); });
    dongSale.forEach(function (d) {
      var x = normSale(d); x.scope = '동일 법정동'; x.match = (x.type === myType) ? '용도 일치' : '같은 동·용도 다름'; allSale.push(x);
    });
    allSale.sort(function (x, y) { return String(y.date).localeCompare(String(x.date)); });
    var exactSale = allSale.filter(function (x) { return x.match === '용도 일치' && x.price; });
    /* 매도가 추정은 같은 용도 실거래만 사용 — 다른 용도(토지·아파트·상업 등) 거래 평당가가 섞여 수익률이 터무니없이 커지던 문제 수정 (2026-12-20) */
    var poolSale = exactSale;
    var saleStat = poolSale.length ? {
      n: poolSale.length,
      medPrice: med(poolSale.map(function (x) { return x.price; })),
      medPpp: med(poolSale.map(function (x) { return x.ppp; })),
      from: poolSale[poolSale.length - 1].date, to: poolSale[0].date,
      exact: exactSale.length
    } : null;

    /* 임대 사례 */
    var allRent = [];
    ownRent.forEach(function (d) { var x = normRent(d); x.scope = '동일물건'; allRent.push(x); });
    dongRent.forEach(function (d) { var x = normRent(d); x.scope = '동일 법정동'; allRent.push(x); });
    allRent.sort(function (x, y) { return String(y.date).localeCompare(String(x.date)); });
    var jeonse = allRent.filter(function (x) { return x.rentType === '전세' && x.deposit; });
    var wolse = allRent.filter(function (x) { return x.rentType === '월세' && x.monthlyRent; });
    var rentStat = (jeonse.length || wolse.length) ? {
      n: allRent.length,
      jeonseN: jeonse.length, jeonseMed: med(jeonse.map(function (x) { return x.deposit; })),
      wolseN: wolse.length, wolseDepMed: med(wolse.map(function (x) { return x.deposit; })),
      wolseMed: med(wolse.map(function (x) { return x.monthlyRent; })),
      from: allRent[allRent.length - 1].date, to: allRent[0].date
    } : null;

    var out = { noLib: false, myType: myType, dk: dk, sale: saleStat, rent: rentStat, sales: allSale.slice(0, 8), rents: allRent.slice(0, 8), ownSale: ownSale.length, ownRent: ownRent.length };
    MKT_CACHE[a.id] = out;
    return out;
  }
  function marketClear() { MKT_CACHE = {}; }

  /* ════════════════════════════════════════════════════════════════════
     3. 💰 비용·수익 계산 (NAI_RIGHTS.compute 단일 계산식)
     ════════════════════════════════════════════════════════════════════ */
  var RENT_CONV = 0.068;   /* 한국부동산원 전월세전환율 주택종합 6.8% (2026-09, auction_housing_stats.json) */
  var REG = {
    asOf: '2026-12-20',
    /* 규제·세율은 변경 가능 값 — 한 곳에서 고친다. 공식 출처·기준일을 확인하지 못한 값은 null(미확인). */
    ltvNote: 'LTV·DSR 규제(서울·수도권 규제지역 / 비규제 지방 / 투기과열지구)는 정부·금융위 발표와 은행 공시에 따라 달라집니다. 이 화면은 입력한 LTV·금리를 그대로 계산에 씁니다 — 기본값은 참고값이며 최신 공시 확인 후 조정하세요.',
    tax: { commercial: 4.6, resi1: 1.1, resi2adj: 8.4, resi3adj: 12.4, resi2non: 1.1, resi3non: 8.4, corpResi: 12.4 },
    /* 지역 기본 참고값 — '공식 확인 필요' 표시용. 숫자를 넣지 않고 사용자 입력을 기본으로 둔다. */
    defaultLtv: { seoul: 0, metro: 0, local: 0 }
  };

  function isResiSector(sec) { return sec === 'apt' || sec === 'multi' || sec === 'house'; }
  function defaultTaxRate(sec) { return isResiSector(sec) ? REG.tax.resi1 : REG.tax.commercial; }

  function defaultCalc(a) {
    var ai = infoOf(a) || {};
    var appr = ai.appraisal !== null && ai.appraisal !== undefined ? Math.round(ai.appraisal * 1e8) : 0;
    var minBid = ai.minBid !== null && ai.minBid !== undefined ? Math.round(ai.minBid * 1e8) : 0;
    var sec = sectorOf(a);
    var m = (function () { try { return marketOf(a); } catch (e) { return {}; } })();
    var estSaleEok = estSaleFromMarket(a, m);
    var salePrice = estSaleEok ? Math.round(estSaleEok * 1e8) : appr;
    var rentMonthly = 0;
    if (m.rent) {
      if (m.rent.wolseMed) rentMonthly = Math.round(m.rent.wolseMed * 1e4 + (m.rent.wolseDepMed || 0) * 1e8 * RENT_CONV / 12); /* 월세(만원→원) + 보증금(억→원) 전환 — 2026-12-20 단위 혼합 수정 */
      else if (m.rent.jeonseMed) rentMonthly = Math.round(m.rent.jeonseMed * 1e8 * RENT_CONV / 12);
    }
    var r = rightsData(a);
    return {
      bidEok: Math.round((minBid / 1e8) * 100) / 100,
      taxRate: defaultTaxRate(sec),
      evictionMan: 0, repairMan: 0, miscMan: 0, holdMonths: 12,
      ltv: 0, ltvBase: 'bid', rate: 4.5,
      saleEok: Math.round((salePrice / 1e8) * 100) / 100,
      rentMan: Math.round(rentMonthly / 1e4),
      vacancy: 5,
      seniorWon: (r.senior_deposit_sum || 0)
    };
  }

  function runCalc(a, c) {
    var R = window.NAI_RIGHTS;
    if (!R || !R.compute) return null;
    var bidWon = Math.round(n0(c.bidEok) * 1e8);
    var over = {
      mode: 'manual', bidManual: bidWon,
      taxRate: n0(c.taxRate), senior: n0(c.seniorWon),
      eviction: Math.round(n0(c.evictionMan) * 1e4), repair: Math.round(n0(c.repairMan) * 1e4),
      misc: Math.round(n0(c.miscMan) * 1e4),
      ltv: n0(c.ltv), ltvBase: c.ltvBase || 'bid', rate: n0(c.rate),
      rent: Math.round(n0(c.rentMan) * 1e4), vacancy: n0(c.vacancy)
    };
    var r = R.compute(a, over);
    if (!r) return null;
    var holdCost = Math.round(r.monthlyInt * n0(c.holdMonths));
    var totalCost = r.acquire + holdCost;
    var salePrice = Math.round(n0(c.saleEok) * 1e8);
    var saleProfit = salePrice - totalCost;
    var saleReturn = r.equity > 0 ? (saleProfit / r.equity * 100) : null;
    var netRent = r.netRent || 0;
    var rentNet = netRent - r.annualInt;
    var rentYieldEq = r.equity > 0 ? (rentNet / r.equity * 100) : null;
    var rentYieldCost = totalCost > 0 ? (netRent / totalCost * 100) : null;
    var payback = rentNet > 0 ? (r.equity / rentNet) : null;
    return {
      r: r, bid: r.bid, tax: r.tax, loan: r.loan, acquire: r.acquire, equity: r.equity,
      monthlyInt: r.monthlyInt, annualInt: r.annualInt, holdCost: holdCost, totalCost: totalCost,
      salePrice: salePrice, saleProfit: saleProfit, saleReturn: saleReturn,
      netRent: netRent, rentNet: rentNet, rentYieldEq: rentYieldEq, rentYieldCost: rentYieldCost, payback: payback,
      discount: r.discount
    };
  }

  /** 시나리오 3개 — 낙찰가 가정만 바꿔 같은 계산식으로 비교 */
  function scenariosOf(a, c) {
    var ai = infoOf(a) || {};
    var appr = (ai.appraisal || 0) * 1e8;
    var minBid = (ai.minBid || 0) * 1e8;
    var base = { bidEok: Math.round(n0(c.bidEok) * 100) / 100 };
    var list = [
      { key: 'min', name: '최저가 낙찰', bidEok: Math.round((minBid / 1e8) * 100) / 100, note: '최저입찰가 그대로' },
      { key: 'r80', name: '감정가 80%', bidEok: Math.round((appr * 0.8 / 1e8) * 100) / 100, note: '감정가 × 80%' },
      { key: 'r100', name: '감정가 100%', bidEok: Math.round(appr / 1e8 * 100) / 100, note: '감정가 그대로' }
    ];
    return list.map(function (s) {
      var cc = {}; for (var k in c) cc[k] = c[k]; cc.bidEok = s.bidEok || base.bidEok;
      var out = runCalc(a, cc);
      return { key: s.key, name: s.name, note: s.note, bidEok: cc.bidEok, out: out };
    });
  }

  /* ════════════════════════════════════════════════════════════════════
     4. 💰 내 실투자금 역산 매칭 (검색 조건 · 매칭 화면 공용)
     ════════════════════════════════════════════════════════════════════ */
  function equityOpts(o) {
    o = o || {};
    return {
      taxRate: (o.taxRate === undefined || o.taxRate === null) ? null : n0(o.taxRate),
      evictionMan: n0(o.evictionMan), repairMan: n0(o.repairMan), miscMan: n0(o.miscMan),
      ltv: n0(o.ltv), ltvBase: o.ltvBase || 'bid', rate: (o.rate === undefined || o.rate === null) ? 4.5 : n0(o.rate),
      holdMonths: n0(o.holdMonths) || 12
    };
  }
  /** 최저입찰가로 입찰할 때 필요한 자기자본(원) — NAI_RIGHTS.compute 그대로 */
  function needEquityAtMin(a, o) {
    o = equityOpts(o);
    var ai = infoOf(a); if (!ai || ai.minBid === null) return null;
    var sec = sectorOf(a);
    var c = {
      bidEok: ai.minBid, taxRate: o.taxRate === null ? defaultTaxRate(sec) : o.taxRate,
      seniorWon: rightsData(a).senior_deposit_sum || 0,
      evictionMan: o.evictionMan, repairMan: o.repairMan, miscMan: o.miscMan,
      holdMonths: 0, ltv: o.ltv, ltvBase: o.ltvBase, rate: o.rate, saleEok: 0, rentMan: 0, vacancy: 0
    };
    var out = runCalc(a, c);
    if (!out) return null;
    /* 취득원가 기준 필요 자기자본(이자 제외 — 입찰 시점 필요자금) */
    return out.r.equity;
  }
  /** 자기자본으로 가능한 최대 입찰가(원) — NAI_RIGHTS.compute 를 이분법으로 역산(같은 식) */
  function maxBidFor(a, equityWon, o) {
    o = equityOpts(o);
    var ai = infoOf(a); if (!ai) return null;
    var sec = sectorOf(a);
    var appr = (ai.appraisal || 0) * 1e8;
    var base = {
      taxRate: o.taxRate === null ? defaultTaxRate(sec) : o.taxRate,
      seniorWon: rightsData(a).senior_deposit_sum || 0,
      evictionMan: o.evictionMan, repairMan: o.repairMan, miscMan: o.miscMan,
      ltv: o.ltv, ltvBase: o.ltvBase, rate: o.rate
    };
    function eqAt(bidWon) {
      var cc = { bidEok: bidWon / 1e8, taxRate: base.taxRate, seniorWon: base.seniorWon, evictionMan: base.evictionMan,
        repairMan: base.repairMan, miscMan: base.miscMan, holdMonths: 0, ltv: base.ltv, ltvBase: base.ltvBase, rate: base.rate,
        saleEok: 0, rentMan: 0, vacancy: 0 };
      var out = runCalc(a, cc);
      return out ? out.r.equity : 0;
    }
    var capBid = Math.max(appr * 1.5, (ai.minBid || 0) * 1e8 * 2, 1e8);
    if (eqAt(0) > equityWon) return { maxBid: 0, affordable: false, needMinEquity: needEquityAtMin(a, o) };
    var lo = 0, hi = capBid;
    for (var i = 0; i < 44; i++) {
      var mid = (lo + hi) / 2;
      if (eqAt(mid) <= equityWon) lo = mid; else hi = mid;
    }
    var maxBid = Math.floor(lo / 1e4) * 1e4;
    var minBidWon = ai.minBid !== null ? Math.round(ai.minBid * 1e8) : null;
    var needMin = needEquityAtMin(a, o);
    return {
      maxBid: maxBid, affordable: minBidWon !== null ? maxBid >= minBidWon : false,
      needMinEquity: needMin, minBidWon: minBidWon,
      headroomPct: (minBidWon && minBidWon > 0) ? ((maxBid - minBidWon) / minBidWon * 100) : null,
      maxRatio: appr > 0 ? Math.round((maxBid / appr) * 1000) / 10 : null
    };
  }

  /** 경·공매 모드 소액·중소형 물건 전체를 자기자본 기준으로 매칭 */
  function matchByEquity(opt) {
    opt = opt || {};
    var st = window.naiMap && window.naiMap.state; if (!st || !st.assets) return { items: [], total: 0 };
    var equityWon = Math.round(n0(opt.equityEok !== undefined ? opt.equityEok : opt.equity) * 1e8);
    var region = opt.region || 'ALL', sector = opt.sector || 'ALL';
    var risk = opt.risk || 'ANY';
    var wantSrc = opt.src || 'all';  /* all | small */
    var rows = [];
    st.assets.forEach(function (a) {
      if (!isAuction(a)) return;
      if (wantSrc === 'small' && window.naiMap.isSmallAuction && !window.naiMap.isSmallAuction(a)) return;
      if (region !== 'ALL' && a.region !== region) return;
      if (sector !== 'ALL' && sectorOf(a) !== sector) return;
      var ai = infoOf(a); if (!ai || !(ai.minBid > 0)) return;
      var r = rightsData(a);
      var sf = safetyOf(a);
      if (risk === 'low' && sf.gradeKey !== 'safe') return;          /* 위험 성향 낮음 — 수집 요약 '안전'만 */
      if (risk === 'mid' && (sf.gradeKey === 'danger')) return;      /* 중간 — 위험 제외 */
      var mb = maxBidFor(a, equityWon, opt);
      if (!mb || !mb.affordable) return;
      var m = null; try { m = marketOf(a); } catch (e) { m = null; }
      var saleMed = estSaleFromMarket(a, m);
      /* 매도 수익률은 동일 법정동 실거래가 있을 때만 계산합니다 — 감정가를 매도가로 쓰면 과장되므로 추정하지 않습니다 */
      var estSale = saleMed;
      var c = {
        bidEok: mb.maxBid / 1e8, taxRate: (opt.taxRate === undefined || opt.taxRate === null) ? defaultTaxRate(sectorOf(a)) : n0(opt.taxRate),
        seniorWon: r.senior_deposit_sum || 0, evictionMan: n0(opt.evictionMan), repairMan: n0(opt.repairMan), miscMan: n0(opt.miscMan),
        holdMonths: n0(opt.holdMonths) || 12, ltv: n0(opt.ltv), ltvBase: opt.ltvBase || 'bid', rate: (opt.rate === undefined ? 4.5 : n0(opt.rate)),
        saleEok: estSale !== null ? estSale : 0, rentMan: 0, vacancy: n0(opt.vacancy) || 5
      };
      var out = runCalc(a, c);
      var capRent = null;
      if (m && m.rent) {
        if (m.rent.wolseMed) capRent = Math.round((m.rent.wolseMed * 1e4 + (m.rent.wolseDepMed || 0) * 1e8 * RENT_CONV / 12) / 1e4); /* 월세 단위 혼합 수정 (2026-12-20) */
        else if (m.rent.jeonseMed) capRent = Math.round(m.rent.jeonseMed * 1e8 * RENT_CONV / 12 / 1e4);
      }
      if (capRent) { c.rentMan = capRent; out = runCalc(a, c); }
      var saleReturn = (estSale !== null && out) ? out.saleReturn : null;
      var rentYield = (capRent && out) ? out.rentYieldEq : null;
      rows.push({
        a: a, ai: ai, sf: sf, mb: mb, out: out, m: m,
        saleReturn: saleReturn, rentYield: rentYield,
        headroom: mb.headroomPct, dday: ai.dday, fails: ai.failsN,
        estSaleSrc: saleMed !== null ? '실거래' : ''
      });
    });
    var summary = null;
    if (rows.length) {
      var minE = Math.min.apply(null, rows.map(function (x) { return x.ai.minBid; }).filter(function (v) { return v > 0; }));
      var maxE = Math.max.apply(null, rows.map(function (x) { return x.ai.minBid; }).filter(function (v) { return v > 0; }));
      var secs = {}, regs = {};
      rows.forEach(function (x) { var s = sectorLabel(sectorOf(x.a)); secs[s] = (secs[s] || 0) + 1; var g = x.a.region || ''; regs[g] = (regs[g] || 0) + 1; });
      var topSec = Object.keys(secs).sort(function (p, q) { return secs[q] - secs[p]; }).slice(0, 2).join('·');
      var topReg = Object.keys(regs).sort(function (p, q) { return regs[q] - regs[p]; }).slice(0, 2).join('·');
      summary = '실투자금 ' + n0(opt.equityEok).toLocaleString('ko-KR') + '억원으로는 입찰 가능 ' + rows.length + '건 — ' +
        (topReg ? topReg + ' ' : '') + '중 ' + (topSec || '전 용도') + ' 물건이 많고, 최저입찰가 구간은 ' +
        eokTxt(minE * 1e8) + ' ~ ' + eokTxt(maxE * 1e8) + '입니다.';
    } else {
      summary = '실투자금 ' + (n0(opt.equityEok).toLocaleString('ko-KR')) + '억원으로 최저입찰가 기준 입찰 가능한 물건이 없습니다 — 금액을 늘리거나 경락잔금대출(LTV) 설정을 조정해 보세요.';
    }
    return { equityWon: equityWon, items: rows, total: rows.length, summary: summary };
  }

  /* ════════════════════════════════════════════════════════════════════
     5. 렌더링 — 물건 상세 › ⚖️ 권리분석 탭
     ════════════════════════════════════════════════════════════════════ */
  var UI = { assetId: '', calc: null, aiText: '', aiResult: '', aiBusy: false, tabEquity: 3 };

  function assetsBase() {
    var st = window.naiMap && window.naiMap.state;
    return (st && st.base && st.base.length) ? st.base : ((st && st.assets) || []);
  }
  function findAsset(id) {
    var st = window.naiMap && window.naiMap.state;
    if (st && st.index && st.index[id]) return st.index[id];
    var b = assetsBase();
    for (var i = 0; i < b.length; i++) if (b[i].id === id) return b[i];
    return null;
  }

  /* ── 문서 저장소(로컬) — 링크·붙여넣기·AI 요약 한 세트 ── */
  function docKey(id) { return (CFG.STORAGE_PREFIX || 'nai-map') + ':auc-doc:' + id; }
  function loadDocs(id) {
    try { var j = JSON.parse(localStorage.getItem(docKey(id)) || '{}'); return j && typeof j === 'object' ? j : {}; } catch (e) { return {}; }
  }
  function saveDocs(id, d) {
    try { localStorage.setItem(docKey(id), JSON.stringify(d)); return true; } catch (e) { return false; }
  }

  function safetyHTML(a, S) {
    var r = S.rights;
    var h = '<section class="an-card an-safety an-grade-' + S.gradeKey + '" data-an-sec="safety">';
    h += '<div class="an-ch"><span class="an-ci">🛡</span><h4>입찰 안전성 판정</h4>' +
      '<span class="an-grade an-grade-' + S.gradeKey + '">' + esc(S.gradeLabel) + '</span>' +
      '<span class="an-cs">말소기준권리 → 인수/소멸 권리 → 인수금액 → 위험 등급</span></div>';
    h += '<p class="an-lead">' + esc(S.headline) + '</p>';
    h += '<div class="an-kpis">' +
      '<div class="an-kpi"><span>인수 금액 추정</span><b>' + (S.inheritAmt !== null ? eokTxt(S.inheritAmt) : '미확인') + '</b><i>' + (S.inheritAmt === 0 ? '수집 요약상 인수 권리 없음' : (S.inheritAmt !== null ? '선순위 보증금 합계' : '권리 요약 없음')) + '</i></div>' +
      '<div class="an-kpi"><span>말소기준권리</span><b>미확인</b><i>사유: 등기부 미수집</i></div>' +
      '<div class="an-kpi"><span>선순위 보증금</span><b>' + (r.has ? (r.senior_deposit_sum !== null ? manTxt(r.senior_deposit_sum) : '미확인') : '미확인') + '</b><i>' + (r.has ? G.pub : '권리 요약 없음') + '</i></div>' +
      '<div class="an-kpi"><span>매각물건명세서</span><b>' + (r.myeongse_available === null ? '미확인' : (r.myeongse_available ? '확보' : '미확보')) + '</b><i>' + (r.has ? G.pub : G.na) + '</i></div>' +
      '</div>';
    h += '<div class="an-tb-wrap"><table class="an-tb an-tb-safety"><thead><tr><th>권리 항목</th><th>판정</th><th>근거</th><th>확인 출처</th></tr></thead><tbody>';
    S.rows.forEach(function (x) {
      h += '<tr class="an-v-' + x.cls + '"><th>' + esc(x.k) + '</th><td><span class="an-v">' + esc(x.v) + '</span></td><td class="an-basis">' + esc(x.why) + '</td><td class="an-srcc">' + esc(x.src) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<p class="an-note">근거 출처: ' + (r.has ? esc(r.rights_source || '현황조사서·매각물건명세서 수집분') + ' (' + esc(r.rightsFrom) + ')' : '권리 요약 미수집(공개 응답 미포함·수집 인덱스 없음)') + '. ' +
      '말소기준권리·등기 갑구·을구는 수집분에 없어 <b>미확인</b>입니다 — 등기부등본(인터넷등기소)과 매각물건명세서 원문으로 최종 확인하세요. ' + G.na + ' 표시는 “없음”이 아니라 “확인하지 못함”입니다.</p>';
    h += '</section>';
    return h;
  }

  function calcOutHTML(a, c) {
    var out = runCalc(a, c);
    if (!out) return '<div class="an-empty">계산기를 불러오지 못했습니다.</div>';
    var sc = scenariosOf(a, c);
    var h = '';
    h += '<div class="an-flow" aria-label="계산 흐름">' +
      '<span>① 입찰가 <b>' + eokTxt(out.bid) + '</b></span><i>→</i>' +
      '<span>② 취득원가 <b>' + eokTxt(out.totalCost) + '</b></span><i>→</i>' +
      '<span>③ 매도가 <b>' + eokTxt(out.salePrice) + '</b> / 연 임대 <b>' + eokTxt(out.netRent) + '</b></span><i>→</i>' +
      '<span class="ac">④ 순수익 <b>' + (out.saleProfit >= 0 ? '+' : '') + eokTxt(out.saleProfit) + '</b> · 수익률 <b>' + pctTxt(out.saleReturn, 1) + '</b></span></div>';
    h += '<div class="an-kpis an-kpis-calc">' +
      '<div class="an-kpi primary"><span>필요 자기자본 (실투자금)</span><b>' + eokTxt(out.equity) + '</b><i>취득원가 − 경락잔금대출</i></div>' +
      '<div class="an-kpi"><span>총 취득원가</span><b>' + eokTxt(out.totalCost) + '</b><i>낙찰가+취득세+명도·수선·부대+보유이자</i></div>' +
      '<div class="an-kpi"><span>매도 순수익 · 수익률</span><b>' + (out.saleProfit >= 0 ? '+' : '') + eokTxt(out.saleProfit) + ' · ' + pctTxt(out.saleReturn, 1) + '</b><i>자기자본 대비 · ' + G.est + '</i></div>' +
      '<div class="an-kpi"><span>임대 연 순수익 · 수익률</span><b>' + (out.netRent ? eokTxt(out.rentNet) + ' · ' + pctTxt(out.rentYieldEq, 1) : '-') + '</b><i>' + (out.rentNet ? '자기자본 대비 · ' + G.est : '월 임대료 미입력') + '</i></div>' +
      '<div class="an-kpi"><span>회수기간</span><b>' + (out.payback !== null ? (Math.round(out.payback * 10) / 10) + '년' : '-') + '</b><i>임대 순수익 기준</i></div>' +
      '<div class="an-kpi"><span>경락잔금대출 · 월 이자</span><b>' + eokTxt(out.loan) + ' · ' + manTxt(out.monthlyInt) + '</b><i>LTV ' + n0(c.ltv) + '% · 연 ' + n0(c.rate) + '%</i></div>' +
      '</div>';

    h += '<div class="an-tb-wrap"><table class="an-tb"><tbody>' +
      '<tr><th>낙찰가</th><td>' + eokTxt(out.bid) + ' <i>(' + pctTxt(out.discount, 1) + ' 감정가 대비 할인)</i></td><th>취득세</th><td>' + manTxt(out.tax) + ' <i>세율 ' + n0(c.taxRate) + '%</i></td></tr>' +
      '<tr><th>명도비</th><td>' + manTxt(n0(c.evictionMan) * 1e4) + '</td><th>수선비</th><td>' + manTxt(n0(c.repairMan) * 1e4) + '</td></tr>' +
      '<tr><th>등기·법무 등 부대비용</th><td>' + manTxt(n0(c.miscMan) * 1e4) + '</td><th>선순위 보증금 인수</th><td>' + manTxt(n0(c.seniorWon)) + '</td></tr>' +
      '<tr><th>보유기간 이자 (' + n0(c.holdMonths) + '개월)</th><td>' + manTxt(out.holdCost) + '</td><th>경락잔금대출</th><td>' + manTxt(out.loan) + '</td></tr>' +
      '<tr class="sum"><th>총 취득원가</th><td>' + eokTxt(out.totalCost) + '</td><th>필요 자기자본</th><td><b>' + eokTxt(out.equity) + '</b></td></tr>' +
      '</tbody></table></div>';
    h += '<div class="an-sc-wrap"><div class="an-sc-h">시나리오 비교 <span>낙찰가 가정만 바꿔 같은 계산식으로 비교 · 버튼을 누르면 위 입력에 반영</span></div>' +
      '<div class="an-tb-wrap"><table class="an-tb an-tb-sc"><thead><tr><th>시나리오</th><th>낙찰가</th><th>필요 자기자본</th><th>월 이자</th><th>매도 수익률</th><th>임대 수익률</th></tr></thead><tbody>';
    sc.forEach(function (s) {
      var o = s.out || {};
      h += '<tr><td><button type="button" class="an-sc-btn" data-an-sc="' + s.key + '">' + esc(s.name) + '</button> <i>' + esc(s.note) + '</i></td>' +
        '<td>' + eokTxt(o.bid) + '</td><td>' + eokTxt(o.equity) + '</td><td>' + manTxt(o.monthlyInt) + '</td>' +
        '<td>' + pctTxt(o.saleReturn, 1) + '</td><td>' + pctTxt(o.rentYieldEq, 1) + '</td></tr>';
    });
    h += '</tbody></table></div></div>';
    h += '<p class="an-note">계산식: auction_rights.js 실투자금 계산기(NAI_RIGHTS.compute)와 동일한 함수입니다. 취득세율은 지방세법 참고값(상업용 4.6% = 취득세 4% + 지방교육세 0.4% + 농특세 0.2%, 주거 1주택 1.1%). 실제 고지액은 주택 수·조정대상지역·법인 여부로 달라집니다. 매도가 기본값은 최근 실거래 중앙값, 없으면 감정가입니다. ' + G.est + ' 가정값은 변경하세요.</p>';
    return h;
  }

  function marketHTML(a) {
    var m = marketOf(a);
    var h = '<section class="an-card an-sec" data-an-sec="market">';
    h += '<div class="an-ch"><span class="an-ci">📈</span><h4>낙찰 후 매도가 사례</h4><span class="an-cs">국토부 실거래 신고(OAAB_RTMS) · 기준일 ' + esc((window.OAAB_RTMS && window.OAAB_RTMS.summary && window.OAAB_RTMS.summary().asOf) || '2026-12-20') + '</span></div>';
    if (m.noLib) { h += '<div class="an-empty">국토부 실거래 데이터를 불러오지 못했습니다 — ' + G.na + '</div>'; }
    else {
      if (m.sale) {
        h += '<div class="an-kpis">' +
          '<div class="an-kpi"><span>실거래 사례</span><b>' + m.sale.n + '건</b><i>' + esc(m.sale.from + ' ~ ' + m.sale.to) + '</i></div>' +
          '<div class="an-kpi"><span>거래가 중앙값</span><b>' + (m.sale.medPrice ? eokTxt(m.sale.medPrice * 1e8) : '-') + '</b><i>' + G.real + ' · ' + esc(m.myType) + ' 용도 일치 ' + (m.sale.exact || 0) + '건</i></div>' +
          '<div class="an-kpi"><span>평당가 중앙값</span><b>' + (m.sale.medPpp ? Math.round(m.sale.medPpp).toLocaleString('ko-KR') + '만원/평' : '-') + '</b><i>' + G.calc + '</i></div>' +
          '<div class="an-kpi"><span>기준 물건 유형</span><b>' + esc(m.myType) + '</b><i>동일 법정동 ' + esc(m.dk || '-') + '</i></div>' +
          '</div>';
        if (m.sale.medPrice) {
          var appr = (infoOf(a) || {}).appraisal;
          if (appr) {
            var pctOf = (appr / m.sale.medPrice) * 100;
            h += '<div class="an-note an-note-em">감정가 ÷ 실거래 중앙값 = <b>' + pctOf.toFixed(1) + '%</b> — ' + (pctOf <= 100 ? '실거래 시세 대비 감정가가 낮거나 비슷합니다.' : '감정가가 실거래 중앙값보다 ' + (pctOf - 100).toFixed(1) + '% 높습니다.') + ' ' + G.calc + ' <i>(용도·면적·층이 다를 수 있어 참고)</i></div>';
          }
        }
        h += '<div class="an-tb-wrap"><table class="an-tb an-tb-deals"><thead><tr><th>계약일</th><th>구분</th><th>유형</th><th>거래가</th><th>평당가</th><th>용도 일치도</th><th>등급</th></tr></thead><tbody>';
        m.sales.forEach(function (x) {
          h += '<tr><td>' + esc(x.date) + '</td><td>' + esc(x.scope || '') + '</td><td>' + esc(x.type || '-') + '</td>' +
            '<td>' + (x.price ? eokTxt(x.price * 1e8) : '-') + '</td><td>' + (x.ppp ? Math.round(x.ppp).toLocaleString('ko-KR') + '만원/평' : '-') + '</td>' +
            '<td>' + esc(x.match || '-') + '</td><td>' + G.real + '</td></tr>';
        });
        if (!m.sales.length) h += '<tr><td colspan="7">실거래 사례가 수집분에 없습니다 — ' + G.na + '</td></tr>';
        h += '</tbody></table></div>';
        h += '<p class="an-note">동일 법정동(' + esc(m.dk || '-') + ') 기준 참고 사례입니다. 지번·층·면적·용도가 다른 거래가 섞일 수 있어 <b>평당가 참고 지표</b>로 해석하세요. 인근 사례가 없으면 ' + G.na + '입니다.</p>';
      } else {
        h += '<div class="an-empty">동일 법정동·같은 용도(' + esc(m.myType || '-') + ') 실거래(매매) 사례가 수집분에 없어 매도가를 추정하지 않습니다 — ' + G.na + ' <i class="an-why">사유: 수집 RTMS 신고분에 같은 용도 매칭 없음 · 다른 용도 거래는 수익률 계산에 쓰지 않습니다</i></div>';
        /* 같은 법정동의 다른 용도 거래는 참고 표로만 보여 줍니다 */
        if (m.sales && m.sales.length) {
          h += '<div class="an-tb-wrap"><table class="an-tb an-tb-deals"><thead><tr><th>계약일</th><th>구분</th><th>유형</th><th>거래가</th><th>평당가</th><th>용도 일치도</th><th>등급</th></tr></thead><tbody>';
          m.sales.forEach(function (x) {
            h += '<tr><td>' + esc(x.date) + '</td><td>' + esc(x.scope || '') + '</td><td>' + esc(x.type || '-') + '</td>' +
              '<td>' + (x.price ? eokTxt(x.price * 1e8) : '-') + '</td><td>' + (x.ppp ? Math.round(x.ppp).toLocaleString('ko-KR') + '만원/평' : '-') + '</td>' +
              '<td>' + esc(x.match || '-') + '</td><td>' + G.real + '</td></tr>';
          });
          h += '</tbody></table></div><p class="an-note">위 표는 같은 법정동의 다른 용도 거래(참고)입니다 — 매도가·수익률 계산에는 쓰지 않습니다.</p>';
        }
      }
    }
    h += '</section>';

    /* 임대 수익 */
    h += '<section class="an-card an-sec" data-an-sec="rent"><div class="an-ch"><span class="an-ci">🏠</span><h4>임대 수익 — 주변 전월세 시세</h4><span class="an-cs">전월세 실거래 신고 · 전환율 기준</span></div>';
    if (m.noLib) { h += '<div class="an-empty">' + G.na + '</div>'; }
    else if (m.rent) {
      var rs = m.rent;
      h += '<div class="an-kpis">' +
        '<div class="an-kpi"><span>전월세 사례</span><b>' + rs.n + '건</b><i>전세 ' + rs.jeonseN + ' · 월세 ' + rs.wolseN + '</i></div>' +
        '<div class="an-kpi"><span>전세 보증금 중앙값</span><b>' + (rs.jeonseMed ? eokTxt(rs.jeonseMed * 1e8) : '-') + '</b><i>' + (rs.jeonseMed ? G.real : G.na) + '</i></div>' +
        '<div class="an-kpi"><span>월세 중앙값</span><b>' + (rs.wolseMed ? rs.wolseMed.toLocaleString('ko-KR') + '만원' : '-') + '</b><i>' + (rs.wolseMed ? '보증금 ' + eokTxt((rs.wolseDepMed || 0) * 1e8) + ' · ' + G.real : G.na) + '</i></div>' +
        '<div class="an-kpi"><span>전월세전환율</span><b>' + (RENT_CONV * 100).toFixed(1) + '%</b><i>한국부동산원 주택종합 2026-09 · ' + G.pub + '</i></div>' +
        '</div>';
      var ai = infoOf(a) || {};
      if (rs.jeonseMed && ai.appraisal) {
        var jr = rs.jeonseMed / ai.appraisal * 100;
        h += '<div class="an-note an-note-em">전세가율(전세 중앙값 ÷ 감정가) = <b>' + jr.toFixed(1) + '%</b> ' + G.calc + ' — 전세 보증금으로 임대 시 <b>임대수익률</b>은 전환율 기준으로 계산됩니다.</div>';
      }
      h += '<div class="an-tb-wrap"><table class="an-tb an-tb-deals"><thead><tr><th>계약일</th><th>구분</th><th>유형</th><th>보증금</th><th>월세</th><th>전월세 구분</th><th>등급</th></tr></thead><tbody>';
      m.rents.forEach(function (x) {
        h += '<tr><td>' + esc(x.date) + '</td><td>' + esc(x.scope || '') + '</td><td>' + esc(x.type || '-') + '</td><td>' + (x.deposit ? eokTxt(x.deposit * 1e8) : '-') + '</td>' +
          '<td>' + (x.monthlyRent ? x.monthlyRent.toLocaleString('ko-KR') + '만원' : '-') + '</td><td>' + esc(x.rentType || '-') + '</td><td>' + G.real + '</td></tr>';
      });
      if (!m.rents.length) h += '<tr><td colspan="7">전월세 사례 없음 — ' + G.na + '</td></tr>';
      h += '</tbody></table></div>';
      h += '<p class="an-note">전월세 실거래는 계약 조건·옵션·시점에 따라 달라 참고용입니다. 예상 임대수익률·회수기간은 위 💰 비용·수익 계산의 월 임대료 입력에 반영됩니다(기본값: 전월세 사례 중앙값 + 전환율). ' + G.est + ' 표시는 모두 추정입니다.</p>';
    } else {
      h += '<div class="an-empty">동일 법정동 전월세 사례가 수집분에 없습니다 — ' + G.na + ' <i class="an-why">사유: 수집 RTMS 신고분에 해당 지역 전월세 매칭 없음</i></div>';
    }
    h += '</section>';
    return h;
  }

  function overviewHTML(a) {
    var ai = infoOf(a) || {};
    var rec = recOf(a) || {};
    var r = rightsData(a);
    var ex = rec.extra || {};
    var h = '<section class="an-card an-sec" data-an-sec="overview"><div class="an-ch"><span class="an-ci">📋</span><h4>물건 개요</h4><span class="an-cs">사건번호·법원·계·용도·면적·감정평가·최저가·최저가율·유찰·매각기일</span></div>';
    h += '<div class="an-tb-wrap"><table class="an-tb an-tb-kv"><tbody>';
    function row(k, v) { h += '<tr><th>' + esc(k) + '</th><td>' + v + '</td></tr>'; }
    row('사건번호 · 법원', (rec.caseNo || ai.caseNo) ? esc([rec.caseNo || ai.caseNo, rec.court || ai.court, rec.dept].filter(Boolean).join(' · ')) + ' ' + G.pub + (rec.itemNo || ai.itemNo ? ' <i>물건 ' + esc(rec.itemNo || ai.itemNo) + '</i>' : '') : na('수집 인덱스·기일 인덱스에 사건번호 없음'));
    row('물건 용도 · 지목', (rec.usage || ai.usage) ? esc(rec.usage || ai.usage) + (rec.jimok ? ' <i>· ' + esc(rec.jimok) + '</i>' : '') + ' ' + G.pub : na('수집 인덱스 없음'));
    row('면적', rec.area ? esc(rec.area) + ' ' + G.pub : (a.scale_info ? esc(a.scale_info) + ' ' + G.pub : na('수집 인덱스 없음')));
    row('감정가 · 최저입찰가', (ai.appraisal !== null ? eokTxt(ai.appraisal * 1e8) + ' ' + G.pub : na('공고값 없음')) + ' / ' + (ai.minBid !== null ? eokTxt(ai.minBid * 1e8) + ' ' + G.pub : na('공고값 없음')));
    row('최저가율 · 유찰 횟수', (ai.ratio !== null ? ai.ratio + '% ' + G.calc : na('감정가·최저가 없음')) + ' · ' + (ai.failsN !== null ? esc(ai.fails) + ' ' + G.pub : na('상태값 없음')));
    var dl = (a.sub_type === '공매') ? '입찰일' : '매각기일';
    row(dl + ' · D-day', ai.bidD ? esc(ai.bidDate) + ' <b class="an-dd">' + (ai.dday < 0 ? '기일 경과 D+' + Math.abs(ai.dday) : (ai.dday === 0 ? 'D-DAY' : 'D-' + ai.dday)) + '</b> ' + G.pub + ' <i>' + esc(ai.bidSrc === 'index' ? '법원경매정보 2026-12-08 수집' : (ai.bidSrc === 'facts' ? '공고 수집값' : '시트 값')) + '</i>' : (ai.bidDate ? esc(ai.bidDate) + ' ' + G.pub : na('기일 인덱스에 없음 · auction_bid_dates.js')));
    row('입찰보증금(참고)', ai.deposit !== null ? '≈ ' + eokTxt(ai.deposit * 1e8) + ' ' + G.est + ' <i>민사집행규칙 제63조(최저가 1/10) 기준, 법원이 달리 정할 수 있음</i>' : na('최저가 없음'));
    if (ex.deposit) row('매수신청보증금(공고)', eokTxt(ex.deposit * 1e8) + ' ' + G.pub + ' <i>' + esc(ex.bidMethod || '') + '</i>');
    if (rec.place) row('매각장소', esc(rec.place) + ' ' + G.pub);
    if (rec.note) row('물건 비고(발췌)', esc(rec.note) + ' ' + G.pub + (String(rec.note).length >= 90 ? ' <i>(원문 확인)</i>' : ''));
    if (rec.multi || rec.share) row('매각 방식', (rec.multi ? '일괄매각 ' : '') + (rec.share ? '지분매각' : '') + ' ' + G.pub);
    if (ai.institution || ai.url) row('진행기관 · 공매 원문', (ai.institution ? esc(ai.institution) + ' ' + G.pub : '') + (ai.url ? ' <a href="' + esc(ai.url) + '" target="_blank" rel="noopener noreferrer">온비드 공고 ↗</a>' : ''));
    h += '</tbody></table></div>';
    h += '<p class="an-note">출처: ' + (rec.raw ? '대법원 법원경매정보 물건상세검색 수집분(2026-11-29) · ' : '') + '기일 인덱스(2026-12-08) · 온비드 공고 수집분. 기일 변경·유찰이 있을 수 있어 입찰 전 원문을 확인하세요.</p>';
    h += '</section>';
    return h;
  }

  function registryHTML(a) {
    /* 등기 권리(갑구·을구) — 데이터가 없으면 미확인으로, 확인 경로를 안내 */
    var h = '<section class="an-card an-sec" data-an-sec="registry"><div class="an-ch"><span class="an-ci">⚖️</span><h4>등기 권리 (갑구 · 을구) · 말소기준권리</h4><span class="an-cs">등기부등본은 자동 수집하지 않습니다 — 인터넷등기소 원문 확인</span></div>';
    h += '<div class="an-tb-wrap"><table class="an-tb"><thead><tr><th>구분</th><th>내용</th><th>확인 방법</th></tr></thead><tbody>' +
      '<tr class="an-v-na"><th>갑구(소유권)</th><td>미확인 <i class="an-why">사유: 등기부 미수집</i></td><td class="an-srcc">인터넷등기소(iros.go.kr) 열람</td></tr>' +
      '<tr class="an-v-na"><th>을구(근저당·가압류·가처분)</th><td>미확인 <i class="an-why">사유: 등기부 미수집</i></td><td class="an-srcc">인터넷등기소(iros.go.kr) 열람</td></tr>' +
      '<tr class="an-v-na"><th>말소기준권리(최선순위 설정)</th><td>미확인 <i class="an-why">사유: 등기부 미수집</i></td><td class="an-srcc">등기부등본의 가장 빠른 등기 설정일</td></tr>' +
      '<tr><th>소멸 권리</th><td>말소기준권리보다 후순위 근저당·압류 등은 낙찰로 소멸 — 말소기준권리 확인 후 판정</td><td class="an-srcc">등기부등본 · 매각물건명세서</td></tr>' +
      '<tr><th>인수 권리</th><td>' + (rightsData(a).has ? '위 🛡 입찰 안전성 판정 표 참고(' + G.pub + ' 의존)' : '미확인 <i class="an-why">사유: 권리 요약 미수집</i>') + '</td><td class="an-srcc">매각물건명세서 · 현황조사서</td></tr>' +
      '</tbody></table></div>';
    h += '<div class="an-links"><a class="an-btn" href="https://www.iros.go.kr" target="_blank" rel="noopener noreferrer">📜 인터넷등기소 열람 ↗</a>' +
      '<a class="an-btn" href="https://www.courtauction.go.kr/pgj/index.on" target="_blank" rel="noopener noreferrer">🏛️ 법원경매정보 사건 조회 ↗</a>' +
      '<button type="button" class="an-btn" data-an-copyaddr="' + esc(a.address || a.name || '') + '">📋 주소 복사</button></div>';
    h += '<p class="an-note">등기부등본은 인터넷등기소에서 유료 열람(또는 등기사항전부증명서 발급)해야 하며 자동 수집이 불가합니다. 위 ⚖️ 권리관계의 말소기준권리·등기 갑구·을구는 확인 경로만 안내합니다.</p>';
    h += '</section>';
    return h;
  }

  function tenantHTML(a) {
    var r = rightsData(a);
    var h = '<section class="an-card an-sec" data-an-sec="tenant"><div class="an-ch"><span class="an-ci">👥</span><h4>임차인 · 점유 · 대항력</h4><span class="an-cs">현황조사서·매각물건명세서 수집분 · 실명은 원천 마스킹</span></div>';
    if (!r.has) {
      h += '<div class="an-empty">권리 요약 미수집 — 임차인·보증금·전입일·대항력 모두 ' + G.na + ' <i class="an-why">사유: 공개 응답 미포함·수집 인덱스 없음 → 매각물건명세서 원문 확인</i></div>';
    } else {
      h += '<div class="an-kpis">' +
        '<div class="an-kpi"><span>임차인 수</span><b>' + (r.tenant_cnt !== null ? r.tenant_cnt + '명' : '미확인') + '</b><i>' + G.pub + '</i></div>' +
        '<div class="an-kpi"><span>임차보증금 합계</span><b>' + (r.deposit_sum ? manTxt(r.deposit_sum) : '미확인') + '</b><i>' + G.pub + '</i></div>' +
        '<div class="an-kpi"><span>선순위 인수 보증금</span><b>' + (r.senior_deposit_sum !== null ? manTxt(r.senior_deposit_sum) : '미확인') + '</b><i>' + G.pub + '</i></div>' +
        '<div class="an-kpi"><span>대항력 판단</span><b>미확인</b><i>전입일·확정일자·말소기준권리 대조 필요</i></div>' +
        '</div>';
      if (r.tenants.length) {
        h += '<div class="an-tb-wrap"><table class="an-tb an-tb-tenant"><thead><tr><th>#</th><th>당사자</th><th>호·부분</th><th>용도</th><th>보증금</th><th>월세</th><th>전입일</th><th>확정일자</th><th>기간</th></tr></thead><tbody>';
        r.tenants.slice(0, 20).forEach(function (t, i) {
          h += '<tr><td>' + esc(t.no || (i + 1)) + '</td><td>' + esc(t.party || '-') + '</td><td>' + esc(t.part || '-') + '</td><td>' + esc(t.usage || '-') + '</td>' +
            '<td>' + (Number(t.deposit) > 0 ? manTxt(Number(t.deposit)) : '-') + '</td><td>' + (Number(t.rent) > 0 ? manTxt(Number(t.rent)) : '-') + '</td>' +
            '<td>' + esc(t.move_in || '-') + '</td><td>' + esc(t.fixed_date || '-') + '</td><td>' + esc(t.term || '-') + '</td></tr>';
        });
        h += '</tbody></table></div>';
        if (r.tenants.length > 20) h += '<div class="an-more">상위 20명 표시 · 외 ' + (r.tenants.length - 20) + '명</div>';
        h += '<p class="an-note">임차인 실명은 수집 원문에서 이미 마스킹되었습니다. <b>대항력</b> = 인도(점유) + 전입신고를 마친 임차인이 말소기준권리보다 앞선 시점에 대항력을 갖춘 경우 인수될 수 있습니다. 전입일·확정일자·말소기준권리 설정일을 등기부등본과 대조하세요.</p>';
      } else {
        h += '<div class="an-note">상세 임차 내역 표가 수집 인덱스에 없습니다(집계만 수집) — 현황조사서 원문을 붙여넣으면 AI 권리분석에 반영됩니다.</div>';
      }
      if (r.special_terms) h += '<div class="an-chips"><span class="an-chips-h">특수조건</span>' + r.special_terms.split(/[,/·]/).map(function (t) { t = t.trim(); return t ? '<span class="an-chip">' + esc(t) + '</span>' : ''; }).join('') + '</div>';
    }
    /* HUG */
    h += '<div class="an-hug"><div class="an-hug-h">🏦 HUG(주택도시보증공사) 전세보증금 반환보증 · 우선매수권</div>' +
      '<div class="an-tb-wrap"><table class="an-tb"><tbody>' +
      '<tr><th>HUG 우선매수권</th><td>' + ((r.hug_priority && r.hug_priority !== '미확인') ? esc(r.hug_priority) + ' ' + G.pub : '미확인 <i class="an-why">사유: 수집 요약 미기재(685/694건 미확인)</i>') + '</td></tr>' +
      '<tr><th>전세보증금 반환보증 가입 여부</th><td>미확인 <i class="an-why">사유: 물건 단위 공개 조회 경로 없음 — 임차인 동의 후 HUG safefind 조회 또는 보증기관 확인 필요</i></td></tr>' +
      '<tr><th>보증 이행 시 영향</th><td>HUG가 임차인에게 보증금을 대위변제하면 <b>구상권(채권)</b>을 취득해 배당에 참가할 수 있고, 우선매수권이 기재된 물건은 HUG가 먼저 매수할 권리가 있어 낙찰자가 무산될 수 있습니다. 가입 여부·우선매수권은 매각물건명세서·현황조사서·HUG 조회로 확인하세요.</td></tr>' +
      '<tr><th>임차인 대항력 판단 포인트</th><td>① 전입신고일(=대항력) ② 확정일자 ③ 주택임대차보호법상 보증금·기간 ④ 말소기준권리 설정일보다 앞서는지 — 매각물건명세서·현황조사서 원문 대조</td></tr>' +
      '</tbody></table></div>' +
      '<div class="an-links"><a class="an-btn" href="https://www.hug.go.kr" target="_blank" rel="noopener noreferrer">HUG 홈페이지 ↗</a></div>' +
      '<p class="an-note">HUG 전세보증금 반환보증 가입 여부·우선매수권은 물건 단위 공개 조회가 없어 <b>미확인</b>으로 둡니다. 추정하지 않습니다.</p></div>';
    h += '</section>';
    return h;
  }

  function dividendHTML(a) {
    var rec = recOf(a) || {};
    var ex = rec.extra || {};
    var r = rightsData(a);
    var h = '<section class="an-card an-sec" data-an-sec="dividend"><div class="an-ch"><span class="an-ci">💵</span><h4>예상 배당</h4><span class="an-cs">배당요구종기 · 청구금액 · 배당순위</span></div>';
    h += '<div class="an-tb-wrap"><table class="an-tb"><tbody>' +
      '<tr><th>사건접수 · 경매개시일</th><td>' + (ex.recv ? esc(ex.recv) + ' ' + G.pub : na('수집 상세 없음')) + ' / ' + (ex.start ? esc(ex.start) + ' ' + G.pub : na('수집 상세 없음')) + '</td></tr>' +
      '<tr><th>배당요구종기</th><td>' + (ex.div ? esc(ex.div) + ' ' + G.pub : na('수집 상세 없음')) + '</td></tr>' +
      '<tr><th>청구금액</th><td>' + (ex.claim !== undefined && ex.claim !== null ? eokTxt(ex.claim * 1e8) + ' ' + G.pub + ' <i>(채권최고액 아님 · 신청 채권액)</i>' : na('수집 상세 없음')) + '</td></tr>' +
      '<tr><th>배당순위 · 예상 배당액</th><td>미확인 <i class="an-why">사유: 배당계산에 필요한 등기 권리(갑구·을구)·배당요구 내역 미수집</i></td></tr>' +
      '<tr><th>수집 요약상 임차보증금</th><td>' + (r.has ? (r.deposit_sum ? manTxt(r.deposit_sum) + ' ' + G.pub : '기재 없음 ' + G.pub) : '미확인') + '</td></tr>' +
      '</tbody></table></div>';
    h += '<p class="an-note">실제 배당표는 법원 배당계산에 따릅니다. 배당순위(당해세 → 우선변제 임차인 → 근저당권자 → 일반 채권자)는 말소기준권리·등기부·임차인 대항력이 있어야 계산할 수 있습니다. ' + G.na + ' 항목은 추정하지 않습니다.</p>';
    h += '</section>';
    return h;
  }

  function riskHTML(a) {
    var S = safetyOf(a);
    var r = S.rights;
    var h = '<section class="an-card an-sec" data-an-sec="risk"><div class="an-ch"><span class="an-ci">⚠️</span><h4>특수물건 리스크</h4><span class="an-cs">유치권 · 법정지상권 · 선순위 가처분 · 농지취득자격 등</span></div>';
    if (!r.has) {
      h += '<div class="an-empty">권리 요약 미수집 — 특수물건 리스크 ' + G.na + ' <i class="an-why">사유: 공개 응답 미포함·수집 인덱스 없음</i></div>';
    } else {
      h += '<p class="an-lead">' + esc(r.inherit_risk || '인수 위험 메모 없음') + ' ' + G.pub + '</p>';
      var terms = r.special_terms ? r.special_terms.split(/[,/·]/).map(function (s) { return s.trim(); }).filter(Boolean) : [];
      if (terms.length) {
        h += '<div class="an-chips">' + terms.map(function (t) {
          var danger = /유치권|지상권|가처분|분묘기지권|전세사기|위반건축물/.test(t);
          var warn = /대지권미등기|선순위임차|제시외건물|위반|매각제외/.test(t);
          return '<span class="an-chip' + (danger ? ' danger' : (warn ? ' warn' : '')) + '">' + esc(t) + '</span>';
        }).join('') + '</div>';
      } else {
        h += '<div class="an-note">특수조건 기재 없음 ' + G.pub + '</div>';
      }
      /* 체크리스트 */
      h += '<div class="an-tb-wrap"><table class="an-tb"><thead><tr><th>체크 항목</th><th>수집 요약 판정</th></tr></thead><tbody>' +
        '<tr><th>유치권</th><td>' + (/유치권/.test(r.special_terms + ' ' + r.inherit_risk) ? '<span class="an-v danger">기재 — 원문 대조 필수</span>' : '기재 없음 ' + G.pub) + '</td></tr>' +
        '<tr><th>법정지상권·지상권·분묘기지권</th><td>' + (/법정지상권|지상권|분묘기지권/.test(r.special_terms + ' ' + r.inherit_risk) ? '<span class="an-v danger">기재 — 원문 대조</span>' : '기재 없음 ' + G.pub) + '</td></tr>' +
        '<tr><th>선순위 임차인·가처분</th><td>' + (/선순위임차|가처분/.test(r.special_terms + ' ' + r.inherit_risk) ? '<span class="an-v warn">기재 — 대항력·가처분 확인</span>' : '기재 없음 ' + G.pub) + '</td></tr>' +
        '<tr><th>농지취득자격증명(농지·임야)</th><td>' + (/(전|답|과수원|농지|임야)/.test(String((recOf(a) || {}).jimok || '') + ' ' + String((recOf(a) || {}).usage || '')) ? '대상 가능 — 농지취득자격증명 필요 여부 확인 ' + G.est : (/(대|전|답|임야|잡종지|공장용지|지목)/.test(String((recOf(a) || {}).jimok || '')) ? '토지 물건 — 지목 기준 확인 필요' : '해당 없음(건물) ' + G.pub)) + '</td></tr>' +
        '<tr><th>위반건축물·대지권미등기</th><td>' + (/위반건축물|대지권미등기/.test(r.special_terms + ' ' + r.inherit_risk) ? '<span class="an-v warn">기재 — 시정명령·대지권 확인</span>' : '기재 없음 ' + G.pub) + '</td></tr>' +
        '</tbody></table></div>';
    }
    h += '</section>';
    return h;
  }

  function docsHTML(a) {
    var rec = recOf(a) || {};
    var r = rightsData(a);
    var D = loadDocs(a.id);
    var isCourt = (a.sub_type !== '공매');
    var h = '<section class="an-card an-sec" data-an-sec="docs"><div class="an-ch"><span class="an-ci">📑</span><h4>경매 제공 자료 · 자료실</h4><span class="an-cs">원문 링크 · 붙여넣기 텍스트 · AI 요약을 한 세트로 이 브라우저에 저장</span></div>';
    h += '<div class="an-tb-wrap"><table class="an-tb an-tb-docs"><thead><tr><th>자료</th><th>수집 상태</th><th>제공 형태 · 확인 경로</th></tr></thead><tbody>' +
      '<tr><th>물건상세(물건기본정보·기일내역)</th><td>' + ((rec.raw) ? '수집 ' + G.pub : '미수집 ' + G.na) + '</td><td>법원경매정보 물건상세검색(HTML) · 자동 수집됨(2026-11-29) · <a href="https://www.courtauction.go.kr/pgj/index.on" target="_blank" rel="noopener noreferrer">원문 조회 ↗</a></td></tr>' +
      '<tr><th>현황조사서(임대차관계 조사서)</th><td>' + (r.has ? (r.rights_source.indexOf('현황조사') >= 0 ? '수집 ' + G.pub : '요약 반영 ' + G.pub) : '미수집 ' + G.na) + '</td><td>법원경매정보 사건 상세 내 문서(뷰어) · 수동 열람 후 텍스트 붙여넣기</td></tr>' +
      '<tr><th>매각물건명세서</th><td>' + (r.myeongse_available === null ? '미확인 ' + G.na : (r.myeongse_available ? '확보 ' + G.pub : '미확보 ' + G.na)) + '</td><td>법원경매정보 문서 뷰어(StreamDocs) · 열람기간 전 미제공될 수 있음 · PDF 저장 후 링크/파일명 메모</td></tr>' +
      '<tr><th>감정평가서</th><td>미수집 ' + G.na + '</td><td>법원경매정보 물건상세 내 감정평가서(PDF) · 수동 열람</td></tr>' +
      '<tr><th>등기부등본</th><td>미수집 ' + G.na + '</td><td>인터넷등기소 유료 열람(로그인·결제 필요) · 자동 수집 불가</td></tr>' +
      '<tr><th>건축물대장</th><td>미수집 ' + G.na + '</td><td>정부24·세움터 열람(무료) 또는 공공데이터 API</td></tr>' +
      '</tbody></table></div>';
    h += '<div class="an-doc-form">' +
      '<label class="an-doc-f"><span>① 원문 링크 · PDF 파일 메모</span><input type="text" id="anDocLink" placeholder="예) 매각물건명세서 PDF 파일명 · 링크 URL" value="' + esc(D.link || '') + '"></label>' +
      '<label class="an-doc-f"><span>② 매각물건명세서 · 현황조사서 붙여넣기 (임차인 실명·주민번호는 자동 마스킹)</span>' +
      '<textarea id="anDocText" rows="5" placeholder="법원경매정보 상세 → 매각물건명세서/현황조사서 내용을 그대로 붙여넣으세요.">' + esc(D.text || '') + '</textarea></label>' +
      '<div class="an-doc-acts"><button type="button" class="an-btn primary" id="anDocSave">💾 자료 저장(이 브라우저)</button>' +
      '<button type="button" class="an-btn" id="anDocClear">지우기</button>' +
      '<span class="an-doc-meta" id="anDocMeta">' + (D.savedAt ? '저장됨: ' + esc(D.savedAt) : '저장된 자료 없음') + '</span></div>' +
      '<div class="an-note">붙여넣은 원문은 서버로 저장하지 않고 이 브라우저(localStorage)에만 둡니다. AI 분석은 마스킹한 프롬프트를 서버로 보내 요약합니다.</div></div>';
    h += '</section>';
    return h;
  }

  function aiHTML(a) {
    var h = '<section class="an-card an-sec" data-an-sec="ai"><div class="an-ch"><span class="an-ci">🧠</span><h4>AI 권리분석 요약</h4><span class="an-cs">붙여넣은 명세서 원문 + 수집 요약 → 말소기준권리·대항력·인수위험·특수물건</span></div>';
    h += '<div class="an-ai-actions">' +
      '<button type="button" class="an-btn primary" id="anAiRun">🧠 AI 권리분석 요약</button>' +
      '<button type="button" class="an-btn" id="anAiCopy">📋 프롬프트 복사</button>' +
      '<button type="button" class="an-btn" id="anAiGemini">Gemini ↗</button>' +
      '<button type="button" class="an-btn" id="anAiClaude">Claude ↗</button>' +
      '<span class="an-ai-status" id="anAiStatus"></span></div>';
    h += '<div class="an-ai-out' + (UI.aiResult && UI.assetId === a.id ? '' : ' hidden') + '" id="anAiOut">' + (UI.aiResult && UI.assetId === a.id ? mdToHtml(UI.aiResult) : '') + '</div>';
    h += '<p class="an-note">서버 AI(AiProxy.gs ai_analyze)에 키가 없거나 오프라인이면 프롬프트 복사 폴백으로 전환합니다. 결과는 참고용이며 최종 판단은 원문 대조로 하세요.</p>';
    h += '</section>';
    return h;
  }

  function loanHTML(a) {
    var h = '<section class="an-card an-sec" data-an-sec="loan"><div class="an-ch"><span class="an-ci">🤝</span><h4>대출 · 금융 — 경락잔금대출</h4><span class="an-cs">경락잔금대출 · LTV·금리 입력은 위 계산에 연결</span></div>';
    h += '<div class="an-tb-wrap"><table class="an-tb"><tbody>' +
      '<tr><th>경락잔금대출</th><td>낙찰 후 잔금일(매각결정·대금지급기한)까지 대출 심사·실행이 필요합니다. 위 💰 비용·수익 계산의 <b>LTV·금리</b> 입력이 그대로 반영됩니다.</td></tr>' +
      '<tr><th>필요 자기자본</th><td>위 계산의 “필요 자기자본(실투자금)” — LTV를 높이면 자기자본이 줄고 월 이자가 늘어납니다.</td></tr>' +
      '<tr><th>대출 규제·한도</th><td>' + REG.ltvNote + '</td></tr>' +
      '<tr><th>금리 기준</th><td>기본 금리 입력값 4.5%는 참고값입니다 — ' + G.est + ' 시중은행 경락잔금대출 금리는 신용·담보·LTV에 따라 달라집니다. 실제 견적은 금융 파트너에게 확인하세요.</td></tr>' +
      '</tbody></table></div>' +
      '<div class="an-links"><button type="button" class="an-btn primary" data-an-act="loan-ask">💬 대출·금융 파트너에게 문의</button>' +
      '<button type="button" class="an-btn" data-an-act="loan-fin">💰 금융·자금 화면 보기</button></div>' +
      '<p class="an-note">경락잔금대출 문의는 금융 파트너로 연결합니다. 경·공매 물건의 대출은 경락잔금대출 위주로 검토합니다.</p></section>';
    return h;
  }

  function analyzerHTML(a) {
    UI.assetId = a.id;
    if (!UI.calc || UI.calc.assetId !== a.id) {
      var c = defaultCalc(a); c.assetId = a.id; UI.calc = c;
      UI.aiText = ''; UI.aiResult = ''; UI.aiBusy = false;
    }
    var c = UI.calc;
    var sc = safetyOf(a);
    var ai = infoOf(a) || {};
    var h = '<div class="an-wrap" data-an-asset="' + esc(a.id) + '">';
    h += '<div class="an-topline"><span class="an-tag">경·공매 전용 권리분석기</span>' +
      '<span class="an-legend">등급: <em class="an-g g-pub">공표</em> 수집 공고·공부값 · <em class="an-g g-real">실거래</em> 국토부 신고 · <em class="an-g g-calc">계산</em> 산술 · <em class="an-g g-est">추정</em> 가정 · <em class="an-g g-na">미확인</em> 사유 표시</span></div>';
    h += safetyHTML(a, sc);
    /* 💰 비용·수익 계산 */
    h += '<section class="an-card an-calc" data-an-sec="calc"><div class="an-ch"><span class="an-ci">💰</span><h4>비용·수익 계산</h4><span class="an-cs">낙찰가 → 취득원가 → 매도가/임대수익 → 순수익·수익률 (실투자금 계산기와 같은 식)</span></div>';
    h += '<div class="an-inputs">' +
      '<label class="an-f"><span>낙찰가 가정(억원)</span><input type="number" step="0.01" min="0" data-an-in="bidEok" value="' + c.bidEok + '"></label>' +
      '<label class="an-f"><span>취득세율(%)</span><input type="number" step="0.1" min="0" max="30" data-an-in="taxRate" value="' + c.taxRate + '"></label>' +
      '<label class="an-f"><span>명도비(만원)</span><input type="number" step="10" min="0" data-an-in="evictionMan" value="' + c.evictionMan + '"></label>' +
      '<label class="an-f"><span>수선비(만원)</span><input type="number" step="10" min="0" data-an-in="repairMan" value="' + c.repairMan + '"></label>' +
      '<label class="an-f"><span>등기·법무 등(만원)</span><input type="number" step="10" min="0" data-an-in="miscMan" value="' + c.miscMan + '"></label>' +
      '<label class="an-f"><span>보유기간(개월)</span><input type="number" step="1" min="0" data-an-in="holdMonths" value="' + c.holdMonths + '"></label>' +
      '<label class="an-f"><span>경락잔금대출 LTV(%)</span><input type="number" step="1" min="0" max="100" data-an-in="ltv" value="' + c.ltv + '"></label>' +
      '<label class="an-f"><span>대출 기준</span><select data-an-in="ltvBase"><option value="bid"' + (c.ltvBase === 'bid' ? ' selected' : '') + '>낙찰가</option><option value="appr"' + (c.ltvBase === 'appr' ? ' selected' : '') + '>감정가</option></select></label>' +
      '<label class="an-f"><span>금리(연 %)</span><input type="number" step="0.1" min="0" max="30" data-an-in="rate" value="' + c.rate + '"></label>' +
      '<label class="an-f"><span>매도가 가정(억원)</span><input type="number" step="0.1" min="0" data-an-in="saleEok" value="' + c.saleEok + '"></label>' +
      '<label class="an-f"><span>월 임대료(만원)</span><input type="number" step="1" min="0" data-an-in="rentMan" value="' + c.rentMan + '"></label>' +
      '<label class="an-f"><span>공실·운영비 차감(%)</span><input type="number" step="1" min="0" max="50" data-an-in="vacancy" value="' + c.vacancy + '"></label>' +
      '</div>';
    h += '<div id="anCalcOut">' + calcOutHTML(a, c) + '</div></section>';
    h += marketHTML(a);
    h += overviewHTML(a);
    h += registryHTML(a);
    h += tenantHTML(a);
    h += dividendHTML(a);
    h += riskHTML(a);
    h += docsHTML(a);
    h += aiHTML(a);
    h += loanHTML(a);
    h += '<p class="an-disc">' + esc(DISCLAIM) + '</p>';
    h += '</div>';
    return h;
  }

  /* ── AI ── */
  function buildPrompt(a) {
    var ai = infoOf(a) || {};
    var r = rightsData(a);
    var sc = safetyOf(a);
    var D = loadDocs(a.id);
    var text = (D.text || UI.aiText || '');
    var masked = window.NAI_RIGHTS && window.NAI_RIGHTS.maskPersonal ? window.NAI_RIGHTS.maskPersonal(text, { names: r.tenants.map(function (t) { return t.name || ''; }).filter(Boolean) }) : { text: text };
    var lines = [];
    lines.push('[물건]');
    lines.push('- 명칭: ' + String(a.name || ''));
    lines.push('- 소재지: ' + String(a.address || ''));
    lines.push('- 용도/구분: ' + [sectorLabel(sectorOf(a)), ai.usage, (recOf(a) || {}).jimok].filter(Boolean).join(' / '));
    lines.push('- 법원·사건번호: ' + [(recOf(a) || {}).court || ai.court, (recOf(a) || {}).caseNo || ai.caseNo].filter(Boolean).join(' '));
    lines.push('- 감정가: ' + (ai.appraisal !== null ? eokTxt(ai.appraisal * 1e8) : '미확인') + ' / 최저입찰가: ' + (ai.minBid !== null ? eokTxt(ai.minBid * 1e8) : '미확인') + ' / 최저가율: ' + (ai.ratio !== null ? ai.ratio + '%' : '미확인'));
    lines.push('- 유찰: ' + (ai.fails || '미확인') + ' / 매각기일: ' + (ai.bidDate || '미확인'));
    lines.push('- 물건 비고: ' + ((recOf(a) || {}).note || '-'));
    lines.push('');
    lines.push('[수집 권리 요약]');
    lines.push('- 임차인 수: ' + (r.tenant_cnt !== null ? r.tenant_cnt : '미확인') + ' / 보증금 합계: ' + (r.deposit_sum ? manTxt(r.deposit_sum) : '미확인') + ' / 선순위 보증금: ' + (r.senior_deposit_sum !== null ? manTxt(r.senior_deposit_sum) : '미확인'));
    lines.push('- 인수 위험 메모: ' + (r.inherit_risk || '미확인'));
    lines.push('- 특수조건: ' + (r.special_terms || '없음'));
    lines.push('- HUG 우선매수권: ' + (r.hug_priority || '미확인'));
    lines.push('- 입찰 안전성 판정(참고): ' + sc.gradeLabel + ' — ' + sc.headline);
    lines.push('');
    lines.push('[매각물건명세서·현황조사서 붙여넣기 — 개인정보 마스킹 완료]');
    lines.push(masked.text ? masked.text.slice(0, 6000) : '(붙여넣은 내용 없음 — 위 정보만으로 개략 분석)');
    lines.push('');
    lines.push('[요청] 위 물건의 입찰 전 권리분석을 다음 순서로 정리해 주세요: 1) 결론(3줄 이내) 2) 말소기준권리 3) 등기 갑구·을구 4) 인수/소멸 권리와 인수금액 5) 임차인·점유·대항력 6) 예상 배당 7) 특수물건 리스크 8) 입찰 전 확인 체크리스트. 근거가 없는 내용은 "확인 필요"로 표시하고 표를 사용하세요.');
    return lines.join('\n');
  }
  function aiSystemPrompt() {
    return '당신은 대한민국 법원경매 실무를 아는 경매 투자 검토 보조입니다. 제공된 물건 정보와 매각물건명세서·현황조사서 발췌만 근거로 삼고, 근거가 없는 내용은 "확인 필요"로 표시하세요. 임차인 실명은 이미 마스킹되어 있으니 추측해서 만들지 마세요. 출력은 한국어 마크다운 표 중심으로 하세요. 마지막 줄에 "초기 투자 검토용 개략 분석이며 등기부등본·법원 기록 원본 대조 필요"를 넣으세요.';
  }
  function mdToHtml(src) {
    /* 간단 마크다운(표·제목·목록) — auction_rights.js 와 같은 규칙 */
    var t = String(src || '').replace(/\r\n/g, '\n');
    var out = [], lines = t.split('\n'), i = 0;
    function inline(s) { return esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>'); }
    while (i < lines.length) {
      var ln = lines[i];
      if (/^\s*\|/.test(ln) && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] || '')) {
        var head = ln.split('|').map(function (x) { return x.trim(); }).filter(function (x, idx, arr) { return !(x === '' && (idx === 0 || idx === arr.length - 1)); });
        i += 2; var body = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) {
          var cells = lines[i].split('|').map(function (x) { return x.trim(); });
          if (cells[0] === '') cells.shift(); if (cells[cells.length - 1] === '') cells.pop();
          body.push(cells); i++;
        }
        out.push('<table class="an-md-tb"><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          body.map(function (r2) { return '<tr>' + head.map(function (_, ci) { return '<td>' + inline(r2[ci] || '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>');
        continue;
      }
      var h = ln.match(/^(#{1,4})\s+(.*)$/);
      if (h) { out.push('<h5 class="an-md-h">' + inline(h[2]) + '</h5>'); i++; continue; }
      if (/^\s*[-*]\s+/.test(ln)) {
        var items = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push('<li>' + inline(lines[i].replace(/^\s*[-*]\s+/, '')) + '</li>'); i++; }
        out.push('<ul class="an-md-ul">' + items.join('') + '</ul>'); continue;
      }
      if (!ln.trim()) { i++; continue; }
      out.push('<p>' + inline(ln) + '</p>'); i++;
    }
    return out.join('');
  }
  function token() { try { return localStorage.getItem((CFG.STORAGE_PREFIX || 'nai-map') + ':token:v1') || ''; } catch (e) { return ''; } }
  function askServer(prompt) {
    var url = String(CFG.SYNC_URL || '').trim();
    if (!url) return Promise.resolve({ ok: false, code: 'no_server', message: 'SYNC_URL 없음' });
    var t = token();
    if (!t) return Promise.resolve({ ok: false, code: 'no_token', message: '접속 세션 없음(회원 로그인 필요)' });
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'ai_analyze', token: t, prompt: prompt, provider: 'auto', mode: 'rights', system: aiSystemPrompt(), scope: 'rights', asset_id: UI.assetId || '' })
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) { j = j || { ok: false, code: 'bad_response', message: '빈 응답' }; if (!j.ok && !j.code && j.error) j.code = String(j.error); return j; })
      .catch(function (e) { return { ok: false, code: 'network', message: '서버에 닿지 못했습니다 — ' + (e && e.message ? e.message : 'network') }; });
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return legacyCopy(t); });
    return Promise.resolve(legacyCopy(t));
  }
  function legacyCopy(t) {
    try { var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.left = '-9999px'; document.body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; }
  }

  /* ── 상세 인덱스 지연 로드 (약 4MB · auction_detail_index.js, 2026-12-20) ──
     페이지 첫 로드를 막지 않도록 경·공매 모드에서 필요할 때만(권리분석·상세·권리분석기 탭·홈 지표) 불러옵니다. */
  var IDX_STATE = 'none', IDX_CBS = [];
  function ensureIndex(cb) {
    if (cb) { try { cb(); } catch (e0) { /* noop */ } }
    if (window.NAI_AUC_DETAIL) { IDX_STATE = 'ready'; return; }
    if (IDX_STATE === 'loading') return;
    if (typeof document === 'undefined' || !document.head) return;
    IDX_STATE = 'loading';
    var s = document.createElement('script');
    s.src = 'auction_detail_index.js?v=20261220b'; s.async = true; s.id = 'aucDetailIdxScript';
    s.onload = function () {
      IDX_STATE = 'ready';
      try { marketClear(); } catch (e1) { /* noop */ }
      try { if (window.naiMap && window.naiMap.clearAucMemo) window.naiMap.clearAucMemo(); } catch (e2) { /* noop */ }
      var host = document.querySelector('#detailPanel #aucAnalyzerHost');
      if (host) { host.removeAttribute('data-filled'); try { tryMount(); } catch (e3) { /* noop */ } }
      var tabHost = document.querySelector('#aucRightsTab');
      if (tabHost && tabHost.querySelector('.an-tab-hero')) { try { paintTab(tabHost); } catch (e4) { /* noop */ } }
      if (window.NAI_AUC_MKT && window.NAI_AUC_MKT.paintHome) { try { window.NAI_AUC_MKT.paintHome(document.querySelector('#shAucHomeDb')); } catch (e5) { /* noop */ } }
      var cbs = IDX_CBS.slice(); IDX_CBS = [];
      cbs.forEach(function (f) { try { f(); } catch (e6) { /* noop */ } });
    };
    s.onerror = function () { IDX_STATE = 'none'; IDX_CBS = []; };
    document.head.appendChild(s);
  }

  /* ── 마운트 & 이벤트 ── */
  function tryMount() {
    ensureIndex();
    var panel = $('#detailPanel');
    if (!panel || panel.classList.contains('hidden')) return;
    var host = $('#aucAnalyzerHost', panel);
    if (!host) return;
    var st = window.naiMap && window.naiMap.state;
    if (!st || !st.selectedId || !st.index) return;
    var a = st.index[st.selectedId];
    if (!a || !isAuction(a)) return;
    if (host.getAttribute('data-filled') === a.id) return;
    host.setAttribute('data-filled', a.id);
    host.innerHTML = analyzerHTML(a);
    bindHost(host, a);
  }

  function bindHost(host, a) {
    if (host.__anBound === a.id) return;
    host.__anBound = a.id;
    host.addEventListener('input', function (e) {
      var el = e.target.closest ? e.target.closest('[data-an-in]') : null;
      if (!el || !UI.calc) return;
      var k = el.getAttribute('data-an-in');
      UI.calc[k] = (k === 'ltvBase') ? el.value : num(el.value);
      var out = $('#anCalcOut', host);
      if (out) out.innerHTML = calcOutHTML(a, UI.calc);
    });
    host.addEventListener('change', function (e) {
      var el = e.target.closest ? e.target.closest('[data-an-in]') : null;
      if (el && el.tagName === 'SELECT' && UI.calc) { UI.calc[el.getAttribute('data-an-in')] = el.value; var out = $('#anCalcOut', host); if (out) out.innerHTML = calcOutHTML(a, UI.calc); }
    });
    host.addEventListener('click', function (e) {
      var scBtn = e.target.closest ? e.target.closest('[data-an-sc]') : null;
      if (scBtn && UI.calc) {
        var key = scBtn.getAttribute('data-an-sc');
        var ai = infoOf(a) || {};
        var appr = (ai.appraisal || 0), minBid = (ai.minBid || 0);
        var nb = key === 'min' ? minBid : (key === 'r80' ? appr * 0.8 : appr);
        UI.calc.bidEok = Math.round(nb * 100) / 100;
        var bi = host.querySelector('[data-an-in="bidEok"]'); if (bi) bi.value = UI.calc.bidEok;
        var out = $('#anCalcOut', host); if (out) out.innerHTML = calcOutHTML(a, UI.calc);
        return;
      }
      var cp = e.target.closest ? e.target.closest('[data-an-copyaddr]') : null;
      if (cp) { copyText(cp.getAttribute('data-an-copyaddr')); toast('주소를 복사했습니다.'); return; }
      if (e.target.closest && e.target.closest('#anDocSave')) {
        var d = loadDocs(a.id);
        d.link = ($('#anDocLink', host) || {}).value || '';
        d.text = ($('#anDocText', host) || {}).value || '';
        d.savedAt = new Date().toLocaleString('ko-KR');
        saveDocs(a.id, d);
        var meta = $('#anDocMeta', host); if (meta) meta.textContent = '저장됨: ' + d.savedAt;
        toast('자료를 이 브라우저에 저장했습니다.');
        return;
      }
      if (e.target.closest && e.target.closest('#anDocClear')) {
        saveDocs(a.id, {});
        var l = $('#anDocLink', host); if (l) l.value = '';
        var tx = $('#anDocText', host); if (tx) tx.value = '';
        var m2 = $('#anDocMeta', host); if (m2) m2.textContent = '저장된 자료 없음';
        toast('저장한 자료를 지웠습니다.');
        return;
      }
      if (e.target.closest && e.target.closest('#anAiRun')) {
        if (UI.aiBusy) return;
        var src = ($('#anDocText', host) || {}).value || '';
        UI.aiText = src;
        var stEl = $('#anAiStatus', host), outEl = $('#anAiOut', host), btn = $('#anAiRun', host);
        var prompt = buildPrompt(a);
        UI.aiBusy = true; if (btn) btn.disabled = true; if (stEl) { stEl.textContent = '분석 중…'; stEl.className = 'an-ai-status'; }
        askServer(prompt).then(function (j) {
          UI.aiBusy = false; if (btn) btn.disabled = false;
          if (j && j.ok && j.text) {
            UI.aiResult = j.text;
            if (outEl) { outEl.classList.remove('hidden'); outEl.innerHTML = mdToHtml(j.text); }
            if (stEl) stEl.textContent = (j.provider ? j.provider + ' · ' : '') + '분석 완료';
            var dd = loadDocs(a.id); dd.ai = j.text.slice(0, 20000); dd.aiAt = new Date().toLocaleString('ko-KR'); saveDocs(a.id, dd);
            return;
          }
          var reason = (j && (j.message || j.code)) || '알 수 없는 오류';
          if (stEl) { stEl.textContent = '서버 AI 사용 불가(' + reason + ') — 프롬프트 복사 폴백'; stEl.className = 'an-ai-status err'; }
          copyText(prompt).then(function (ok) { toast(ok ? 'AI 프롬프트를 복사했습니다. Gemini·Claude 창에 붙여넣으세요.' : '복사 실패 — [프롬프트 복사]를 눌러 주세요.', !ok); });
          if (outEl) { outEl.classList.remove('hidden'); outEl.innerHTML = '<p><b>서버 AI 연결 안 됨</b> — ' + esc(reason) + '. [프롬프트 복사] 후 외부 AI 창에 붙여넣어 이어서 진행하세요.</p>'; }
        });
        return;
      }
      if (e.target.closest && e.target.closest('#anAiCopy')) {
        var cp2 = $('#anAiCopy', host), src2 = ($('#anDocText', host) || {}).value || '';
        UI.aiText = src2;
        copyText(buildPrompt(a)).then(function (ok) { var s2 = $('#anAiStatus', host); if (s2) s2.textContent = ok ? '프롬프트 복사됨' : '복사 실패'; });
        return;
      }
      if (e.target.closest && (e.target.closest('#anAiGemini') || e.target.closest('#anAiClaude'))) {
        var isG = !!e.target.closest('#anAiGemini');
        var src3 = ($('#anDocText', host) || {}).value || ''; UI.aiText = src3;
        copyText(buildPrompt(a));
        window.open(isG ? 'https://gemini.google.com/app' : 'https://claude.ai/new', '_blank', 'noopener');
        return;
      }
      var lk = e.target.closest ? e.target.closest('[data-an-act]') : null;
      if (lk) {
        var act = lk.getAttribute('data-an-act');
        if (act === 'loan-fin') { if (window.naiShowView) window.naiShowView('finance'); return; }
        if (act === 'loan-ask') {
          /* 대출·금융 파트너 문의 — 기존 파트너 매칭 마법사(대출·금융)를 이 물건으로 엽니다 */
          if (window.NAI_PARTNERS && window.NAI_PARTNERS.open) { try { window.NAI_PARTNERS.open(a.id, 'loan'); toast('대출·금융 파트너 문의를 준비합니다.'); return; } catch (e2) { /* noop */ } }
          if (window.naiShowView) window.naiShowView('finance');
          return;
        }
      }
    });
  }

  /* ── ⚖️ 권리분석기 페이지 (auc-rights 탭) ── */
  function tabHTML() {
    var eq = UI.tabEquity;
    var h = '<div class="an-tab-wrap">';
    h += '<div class="an-tab-hero"><h2>⚖️ 경·공매 권리분석기</h2>' +
      '<p>물건을 고르면 <b>🛡 입찰 안전성 판정</b> → <b>⚖️ 등기·말소기준권리·인수/소멸 권리</b> → <b>👥 임차인·대항력</b> → <b>💵 예상 배당</b> → <b>💰 비용·수익 계산</b> → <b>📈 매도가 사례·🏠 임대 수익</b> → <b>📑 경매 자료실</b> → <b>🧠 AI 요약</b> 순서로 정리한 경·공매 전용 화면입니다.</p>' +
      '<p class="an-tab-legend">숫자마다 등급을 붙입니다 — <em class="an-g g-pub">공표</em> <em class="an-g g-real">실거래</em> <em class="an-g g-calc">계산</em> <em class="an-g g-est">추정</em> <em class="an-g g-na">미확인</em>(사유 표시). 데이터가 없으면 추정하지 않습니다.</p></div>';
    h += '<section class="an-card an-cap"><div class="an-ch"><span class="an-ci">💰</span><h4>내 실투자금으로 뭘 할 수 있나</h4><span class="an-cs">실투자금으로 입찰 가능한 물건을 역산 — 검색 조건·AI매칭과 같은 계산·같은 결과</span></div>';
    h += '<div class="an-cap-form">' +
      '<label class="an-f"><span>실투자금(자기자본, 억원)</span><input type="number" id="anTabEquity" min="0" step="0.5" value="' + eq + '"></label>' +
      '<label class="an-f"><span>취득세율(%)</span><input type="number" id="anTabTax" step="0.1" min="0" max="30" placeholder="자동"></label>' +
      '<label class="an-f"><span>경락잔금대출 LTV(%)</span><input type="number" id="anTabLtv" step="1" min="0" max="100" value="0"></label>' +
      '<label class="an-f"><span>금리(연 %)</span><input type="number" id="anTabRate" step="0.1" min="0" max="30" value="4.5"></label>' +
      '<label class="an-f"><span>명도비(만원)</span><input type="number" id="anTabEvict" step="10" min="0" value="0"></label>' +
      '<button type="button" class="an-btn primary" id="anTabRun">역산 조회</button></div>';
    h += '<div id="anTabSummary" class="an-note an-note-em"></div>';
    h += '<div id="anTabResult" class="an-cap-res"></div>';
    h += '<p class="an-note">계산식: 낙찰가 + 취득세 + 명도·수선·부대비용 + 선순위 보증금 − 경락잔금대출 ≤ 실투자금 → 최대 입찰가 역산 (auction_rights.js 실투자금 계산기와 같은 함수). 금액을 바꾸면 바로 다시 계산합니다. ' +
      '<b>비회원도 금액을 직접 넣어 볼 수 있고, 저장·알림·상세 리포트는 회원 기능입니다.</b></p></section>';
    h += '<div id="anTabPicker"></div>';
    h += '<p class="an-disc">' + esc(DISCLAIM) + '</p></div>';
    return h;
  }

  function paintTab(host) {
    if (!host) return;
    ensureIndex();
    host.innerHTML = tabHTML();
    var eqEl = $('#anTabEquity', host);
    function run() {
      var o = {
        equityEok: n0(eqEl.value), taxRate: $('#anTabTax', host).value === '' ? null : n0($('#anTabTax', host).value),
        ltv: n0($('#anTabLtv', host).value), rate: n0($('#anTabRate', host).value) || 4.5,
        evictionMan: n0($('#anTabEvict', host).value), src: 'small'
      };
      UI.tabEquity = o.equityEok;
      var res = matchByEquity(o);
      var sm = $('#anTabSummary', host); if (sm) sm.innerHTML = esc(res.summary) + ' <em class="an-g g-est">추정</em>';
      var box = $('#anTabResult', host);
      if (!box) return;
      if (!res.items.length) { box.innerHTML = '<div class="an-empty">조건에 맞는 물건이 없습니다 — 금액을 늘리거나 LTV를 조정해 보세요.</div>'; return; }
      var sortKey = 'return';
      function paint() {
        var rows = res.items.slice();
        if (sortKey === 'return') rows.sort(function (x, y) { return (y.saleReturn === null ? -Infinity : y.saleReturn) - (x.saleReturn === null ? -Infinity : x.saleReturn); });
        else if (sortKey === 'headroom') rows.sort(function (x, y) { return (y.headroom === null ? -Infinity : y.headroom) - (x.headroom === null ? -Infinity : x.headroom); });
        else if (sortKey === 'dday') rows.sort(function (x, y) { var a1 = x.dday === null ? 99999 : (x.dday >= 0 ? x.dday : 5000 - x.dday), b1 = y.dday === null ? 99999 : (y.dday >= 0 ? y.dday : 5000 - y.dday); return a1 - b1; });
        else if (sortKey === 'fails') rows.sort(function (x, y) { return (y.fails === null ? -1 : y.fails) - (x.fails === null ? -1 : x.fails); });
        var hh = '<div class="an-cap-bar"><span>총 <b>' + rows.length + '</b>건</span>' +
          '<label>정렬 <select id="anCapSort">' +
          '<option value="return"' + (sortKey === 'return' ? ' selected' : '') + '>예상 수익률 높은순</option>' +
          '<option value="headroom"' + (sortKey === 'headroom' ? ' selected' : '') + '>입찰 여유율 높은순</option>' +
          '<option value="dday"' + (sortKey === 'dday' ? ' selected' : '') + '>기일 임박순</option>' +
          '<option value="fails"' + (sortKey === 'fails' ? ' selected' : '') + '>유찰 많은순</option></select></label></div>';
        hh += '<div class="an-cap-list">';
        rows.slice(0, 60).forEach(function (x) {
          var a = x.a; var ai = x.ai;
          var sg = x.sf.gradeKey, sgl = { safe: '안전', warn: '주의', danger: '위험', na: '판정 불가' }[sg] || sg;
          hh += '<button type="button" class="an-cap-row" data-an-open="' + esc(a.id) + '">' +
            '<span class="an-cap-main"><b>' + esc(a.name) + '</b><span class="an-cap-sub">' + esc([sectorLabel(sectorOf(a)), a.region, ai.fails, (ai.bidDate || '')].filter(Boolean).join(' · ')) + '</span></span>' +
            '<span class="an-cap-num"><span>최대 입찰가 <b>' + (x.mb.maxBid ? eokTxt(x.mb.maxBid) : '-') + '</b></span><span>최저가율 <b>' + (ai.ratio !== null ? ai.ratio + '%' : '-') + '</b></span>' +
            '<span>필요 자기자본 <b>' + (x.out ? eokTxt(x.out.equity) : '-') + '</b></span><span>월 이자 <b>' + (x.out ? manTxt(x.out.monthlyInt) : '-') + '</b></span>' +
            '<span>매도 수익률 <b>' + (x.saleReturn !== null ? pctTxt(x.saleReturn, 1) : '-') + '</b></span><span>여유율 <b>' + (x.headroom !== null ? pctTxt(x.headroom, 1) : '-') + '</b></span>' +
            '<span class="an-sg an-sg-' + sg + '">' + sgl + '</span></span></button>';
        });
        hh += '</div>';
        if (rows.length > 60) hh += '<div class="an-more">상위 60건 표시 · 외 ' + (rows.length - 60) + '건</div>';
        box.innerHTML = hh;
        var sel = $('#anCapSort', box);
        if (sel) sel.addEventListener('change', function () { sortKey = sel.value; paint(); });
      }
      paint();
    }
    var btn = $('#anTabRun', host); if (btn) btn.addEventListener('click', run);
    if (eqEl) { eqEl.addEventListener('change', run); eqEl.addEventListener('keydown', function (e) { if (e.key === 'Enter') run(); }); }
    run();
    /* 전체 물건에서 고르기 — 최근 등록 40건 */
    var pick = $('#anTabPicker', host);
    if (pick) {
      var auc = assetsBase().filter(function (a) { return isAuction(a) && (!window.naiMap.isSmallAuction || window.naiMap.isSmallAuction(a)); });
      auc.sort(function (x, y) { return String(y.updated_at || '').localeCompare(String(x.updated_at || '')); });
      var ph = '<section class="an-card an-sec"><div class="an-ch"><span class="an-ci">🔎</span><h4>전체 물건에서 고르기</h4><span class="an-cs">최근 갱신 ' + Math.min(40, auc.length) + '건 · 누르면 물건 상세 › ⚖️ 권리분석 탭으로 열립니다</span></div><div class="sh-list">';
      auc.slice(0, 40).forEach(function (a) {
        var ai = infoOf(a) || {};
        var r = rightsData(a);
        ph += '<button type="button" class="sh-row an-pick-row" data-an-open="' + esc(a.id) + '">' +
          '<span class="shr-main"><b>' + esc(a.name) + '</b><span class="shr-sub">' + esc([sectorLabel(sectorOf(a)), a.region, ai.fails].filter(Boolean).join(' · ')) + '</span></span>' +
          '<span class="shr-x">' + esc((ai.appraisal !== null ? '감정 ' + ai.appraisal + '억 · ' : '') + '최저 ' + (ai.minBid !== null ? ai.minBid + '억' : '-') + (ai.ratio !== null ? ' (' + ai.ratio + '%)' : '') + (r.has ? ' · 권리요약 있음' : ' · 권리 미수집')) + '</span></button>';
      });
      ph += '</div></section>';
      pick.innerHTML = ph;
    }
  }

  /** auc-rights 페이지에서 물건 열기 — 지도 상세 › ⚖️ 권리분석 탭 */
  function openAssetRights(id) {
    var a = findAsset(id);
    if (!a) { toast('물건을 찾을 수 없습니다.', true); return; }
    var st = window.naiMap && window.naiMap.state;
    if (st && st.filters) st.filters.aucTab = 'rights';
    if (window.naiMap && window.naiMap.select) { try { window.naiMap.select(id, { pan: true }); } catch (e) { /* noop */ } }
    if (window.naiShowView) { try { window.naiShowView('map'); } catch (e2) { /* noop */ } }
    setTimeout(function () {
      if (window.naiMap && window.naiMap.select && st && st.selectedId !== id) { try { window.naiMap.select(id, { pan: true }); } catch (e3) { /* noop */ } }
      var tb = document.querySelector('.auc-tab[data-auc-tab="rights"]');
      if (tb) tb.click();
      tryMount();
    }, 80);
  }

  /* 상세 상단 3축 요약 카드 (물건 상세 첫 화면) */
  function summaryCardsHTML(a) {
    if (!isAuction(a)) return '';
    var sc = safetyOf(a);
    var m = null; try { m = marketOf(a); } catch (e) { m = null; }
    var r = rightsData(a);
    var ai = infoOf(a) || {};
    var saleTxt, saleSub;
    if (m && m.sale) { saleTxt = eokTxt(m.sale.medPrice * 1e8); saleSub = '실거래 ' + m.sale.n + '건 중앙값 · ' + G.real; }
    else { saleTxt = '미공표'; saleSub = '동일 법정동 매매 사례 없음 · ' + G.na; }
    var rentTxt, rentSub;
    if (m && m.rent) {
      if (m.rent.wolseMed) { rentTxt = m.rent.wolseMed.toLocaleString('ko-KR') + '만원'; rentSub = '월세 중앙값 · 보증금 ' + eokTxt((m.rent.wolseDepMed || 0) * 1e8) + ' · ' + G.real; }
      else if (m.rent.jeonseMed) { rentTxt = eokTxt(m.rent.jeonseMed * 1e8); rentSub = '전세 보증금 중앙값 · ' + G.real; }
      else { rentTxt = '미공표'; rentSub = '전월세 사례 없음 · ' + G.na; }
    } else { rentTxt = '미공표'; rentSub = '동일 법정동 전월세 사례 없음 · ' + G.na; }
    var gradeMap = { safe: '🟢 안전', warn: '🟡 주의', danger: '🔴 위험', na: '⚪ 판정 불가' };
    var h = '<div class="an-sumcards" aria-label="입찰 판단 3축 요약">' +
      '<button type="button" class="an-sumcard" data-an-open-tab="market"><span class="an-sc-k">📈 낙찰 후 매도가</span><b>' + esc(saleTxt) + '</b><i>' + saleSub + '</i></button>' +
      '<button type="button" class="an-sumcard" data-an-open-tab="rent"><span class="an-sc-k">🏠 임대 수익</span><b>' + esc(rentTxt) + '</b><i>' + rentSub + '</i></button>' +
      '<button type="button" class="an-sumcard an-sg-' + sc.gradeKey + '" data-an-open-tab="safety"><span class="an-sc-k">🛡 권리 안전성</span><b>' + (gradeMap[sc.gradeKey] || '판정 불가') + '</b><i>' + esc(r.has ? '인수금액 ' + (sc.inheritAmt !== null ? eokTxt(sc.inheritAmt) : '미확인') : '권리 요약 미수집 · 공개 응답 미포함') + '</i></button>' +
      '<button type="button" class="an-sumcard go" data-an-open-tab="safety"><span class="an-sc-k">⚖️ 권리분석기</span><b>자세히 보기 →</b><i>' + (ai.ratio !== null ? '최저가율 ' + ai.ratio + '% · ' + (ai.fails || '') : '') + '</i></button>' +
      '</div>';
    return h;
  }

  /* 전역 클릭 처리 — 요약 카드·목록에서 물건 열기·탭 이동 */
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-an-open]') : null;
    if (t) { openAssetRights(t.getAttribute('data-an-open')); return; }
    var ot = e.target.closest ? e.target.closest('[data-an-open-tab]') : null;
    if (ot) {
      var tb = document.querySelector('.auc-tab[data-auc-tab="rights"]');
      if (tb) { tb.click(); }
      setTimeout(function () { var sec = document.querySelector('[data-an-sec="' + ot.getAttribute('data-an-open-tab') + '"]'); if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 120);
      return;
    }
  });

  /* ── 주기적 마운트(상세 다시 그려질 때) ── */
  function start() {
    try { if (window.OAAB_RTMS && window.OAAB_RTMS.ready) Promise.resolve(window.OAAB_RTMS.ready()).then(marketClear).catch(function () { /* noop */ }); } catch (e) { /* noop */ }
    var obs = new MutationObserver(function () { if (start._t) return; start._t = setTimeout(function () { start._t = 0; tryMount(); }, 80); });
    obs.observe(document.body, { childList: true, subtree: true });
    setInterval(tryMount, 1200);
  }

  window.NAI_AUC_AN = {
    recOf: recOf, rightsData: rightsData, safetyOf: safetyOf, marketOf: marketOf,
    defaultCalc: defaultCalc, runCalc: runCalc, scenariosOf: scenariosOf,
    needEquityAtMin: needEquityAtMin, maxBidFor: maxBidFor, matchByEquity: matchByEquity,
    summaryCardsHTML: summaryCardsHTML, tryMount: tryMount, paintTab: paintTab, tabHTML: tabHTML,
    openAssetRights: openAssetRights, buildPrompt: buildPrompt, REG: REG, RENT_CONV: RENT_CONV,
    marketClear: marketClear, ensureIndex: ensureIndex
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
