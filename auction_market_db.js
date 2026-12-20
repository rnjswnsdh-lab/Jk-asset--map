/* =========================================================================
   딜브릿지 — auction_market_db.js  (경·공매 DB 자체 계산 지표 · 거래량 · 가격 결정요인, 2026-12-20)
   -------------------------------------------------------------------------
   기존 데이터만 씁니다(새 수집 없음):
     · assets 공개 필드 + auction_detail_index.js(2026-11-29 수집분) → 유찰·최저가율·권리 리스크 분포·평당 시세
     · data/rtms_deals_2026.json (OAAB_RTMS) → 월별·유형별 거래량·거래금액·평당가 변동 [계산]
   공표 시계열이 아직 없는 항목(금리·주택가격지수·입찰 경쟁률·평당 낙찰가 등)은
   미공표 / 미확인으로 두고 필요한 출처와 수집 주기를 함께 적습니다. 추정으로 채우지 않습니다.
   ========================================================================= */
(function () {
  'use strict';
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  var G = {
    pub: '<em class="an-g g-pub">공표</em>', real: '<em class="an-g g-real">실거래</em>',
    calc: '<em class="an-g g-calc">계산</em>', est: '<em class="an-g g-est">추정</em>', na: '<em class="an-g g-na">미공표</em>'
  };
  function nfmt(n) { return (n === null || n === undefined || !isFinite(n)) ? '-' : Math.round(n).toLocaleString('ko-KR'); }
  function pct(n, d) { return (isFinite(n) ? (Math.round(n * Math.pow(10, d === undefined ? 1 : d)) / Math.pow(10, d === undefined ? 1 : d)) : '-') + '%'; }
  function med(a) { a = (a || []).slice().sort(function (x, y) { return x - y; }); if (!a.length) return null; var m = Math.floor(a.length / 2); return (a.length % 2) ? a[m] : (a[m - 1] + a[m]) / 2; }

  function aucAssets() {
    var st = window.naiMap && window.naiMap.state; var b = (st && (st.base || st.assets)) || [];
    return b.filter(function (a) { return window.naiMap && window.naiMap.isAuction && window.naiMap.isAuction(a); });
  }
  function recOf(a) { var D = window.NAI_AUC_DETAIL; if (!D || !D.items) return null; var v = D.items[a.id]; if (!v) return null; return v; }

  /* DB 자체 계산 요약 */
  var CACHE = null;
  function compute() {
    if (CACHE) return CACHE;
    var auc = aucAssets();
    var out = { n: auc.length, newN: 0, fails1: 0, fails2_5: 0, fails6: 0, failsN: 0, avgFails: null, failSum: 0,
      r30: 0, r30_50: 0, r50_70: 0, r70: 0, ratioN: 0, sectors: {}, regions: {},
      rightsN: 0, terms: {}, areaPppN: 0, medApprPpp: null, medMinPpp: null };
    var farr = [], apprPpp = [], minPpp = [];
    auc.forEach(function (a) {
      var ai = window.naiMap.auctionInfo ? window.naiMap.auctionInfo(a) : null;
      if (!ai) return;
      if (ai.failsN === null) out.failsN++;
      else { farr.push(ai.failsN); out.failSum += ai.failsN; if (ai.failsN === 0) out.newN++; else if (ai.failsN === 1) out.fails1++; else if (ai.failsN <= 5) out.fails2_5++; else out.fails6++; }
      if (ai.ratio !== null) { out.ratioN++; if (ai.ratio < 30) out.r30++; else if (ai.ratio < 50) out.r30_50++; else if (ai.ratio < 70) out.r50_70++; else out.r70++; }
      var sk = window.naiMap.auctionSector ? window.naiMap.auctionSector(a) : (a.sector || '');
      out.sectors[sk] = (out.sectors[sk] || 0) + 1;
      var rk = a.region || '미상'; out.regions[rk] = (out.regions[rk] || 0) + 1;
      var rec = recOf(a);
      if (rec) {
        var r = rec[19];
        if (r) {
          out.rightsN++;
          String(r.special_terms || '').split(/[,/·]/).forEach(function (t) { t = t.trim(); if (t) out.terms[t] = (out.terms[t] || 0) + 1; });
          if (/유치권/.test(r.inherit_risk || '')) out.terms['유치권(인수위험 메모)'] = (out.terms['유치권(인수위험 메모)'] || 0) + 1;
        }
        var ar = String(rec[6] || '');
        var m = ar.match(/([\d,.]+)\s*㎡/) || ar.match(/([\d,.]+)\s*평/);
        if (m) {
          var py = /㎡/.test(ar) ? Number(m[1].replace(/,/g, '')) / 3.3058 : Number(m[1].replace(/,/g, ''));
          if (py > 0 && rec[7]) { apprPpp.push(rec[7] * 10000 / py); out.areaPppN++; }
          if (py > 0 && rec[8]) { minPpp.push(rec[8] * 10000 / py); }
        }
      }
    });
    out.avgFails = farr.length ? out.failSum / farr.length : null;
    out.medApprPpp = med(apprPpp); out.medMinPpp = med(minPpp);
    CACHE = out;
    return out;
  }
  function clearCache() { CACHE = null; }

  /* RTMS 거래량·금액·평당가 변동 (2026-06~12 수집분) */
  function rtmsStats() {
    var R = window.OAAB_RTMS; if (!R || !R.deals) return null;
    var deals = R.deals({}) || [];
    if (!deals.length) return null;
    var byMonth = {}, byType = {}, pppBy = {};
    deals.forEach(function (d) {
      var cat = d.dealCategory || (/전월세/.test(String(d.type || '')) ? 'rent' : 'sale');
      var mo = String(d.date || '').slice(0, 7); if (!mo) return;
      var t = d.type || '기타';
      byMonth[mo] = byMonth[mo] || { sale: 0, rent: 0, amt: 0 };
      if (cat === 'sale') { byMonth[mo].sale++; var amt = Number(d.price); if (isFinite(amt)) byMonth[mo].amt += amt; } else byMonth[mo].rent++;
      byType[t] = byType[t] || { sale: 0, rent: 0 };
      byType[t][cat === 'sale' ? 'sale' : 'rent']++;
      if (cat === 'sale' && d.ppp && isFinite(Number(d.ppp))) {
        var k = mo + '|' + t; (pppBy[k] = pppBy[k] || []).push(Number(d.ppp));
      }
    });
    var months = Object.keys(byMonth).sort();
    var types = Object.keys(byType).sort(function (a, b) { return (byType[b].sale + byType[b].rent) - (byType[a].sale + byType[a].rent); });
    return { deals: deals, byMonth: byMonth, byType: byType, months: months, types: types, pppBy: pppBy, approx: (R.approx ? (R.approx({}) || []).length : 0), unmatched: (R.unmatched ? (R.unmatched({}) || []).length : 0) };
  }

  function dbMetricsHTML() {
    var c = compute();
    if (!c.n) return '<div class="an-empty">경·공매 DB를 불러오지 못했습니다.</div>';
    var h = '<section class="rp-sec"><h3>🧮 딜브릿지 경·공매 DB 자체 계산 지표 <span>공개 응답 + auction_detail_index.js(2026-11-29 수집분)</span></h3>';
    h += '<p class="rp-lead">모든 수치는 <b>계산</b>입니다 — 공표 통계가 아니라 우리 DB를 직접 집계했습니다. 표본 수를 함께 적었습니다.</p>';
    h += '<div class="rp-kpis">' +
      '<div class="rp-k"><span>경·공매 DB</span><b>' + nfmt(c.n) + '<small>건</small></b><i>공개 응답 기준</i></div>' +
      '<div class="rp-k"><span>신건 비중</span><b>' + pct(c.n ? c.newN / c.n * 100 : null) + '</b><i>신건 ' + nfmt(c.newN) + '건</i></div>' +
      '<div class="rp-k"><span>평균 유찰 횟수</span><b>' + (c.avgFails !== null ? (Math.round(c.avgFails * 10) / 10) : '-') + '<small>회</small></b><i>확인 ' + nfmt(c.newN + c.fails1 + c.fails2_5 + c.fails6) + '건</i></div>' +
      '<div class="rp-k"><span>감정가 평당(중앙값)</span><b>' + (c.medApprPpp ? nfmt(c.medApprPpp) : '-') + '<small>만원/평</small></b><i>면적 확인 ' + nfmt(c.areaPppN) + '건</i></div>' +
      '</div>';
    /* 유찰·최저가율 분포 */
    h += '<div class="rp-table-wrap"><table class="rp-table"><thead><tr><th>구분</th><th>구간</th><th>건수</th><th>비중</th></tr></thead><tbody>' +
      '<tr><th rowspan="4">유찰 횟수</th><td>신건 (0회)</td><td class="num">' + nfmt(c.newN) + '</td><td class="num">' + pct(c.n ? c.newN / c.n * 100 : null) + '</td></tr>' +
      '<tr><td>1회</td><td class="num">' + nfmt(c.fails1) + '</td><td class="num">' + pct(c.n ? c.fails1 / c.n * 100 : null) + '</td></tr>' +
      '<tr><td>2~5회</td><td class="num">' + nfmt(c.fails2_5) + '</td><td class="num">' + pct(c.n ? c.fails2_5 / c.n * 100 : null) + '</td></tr>' +
      '<tr><td>6회 이상</td><td class="num">' + nfmt(c.fails6) + '</td><td class="num">' + pct(c.n ? c.fails6 / c.n * 100 : null) + '</td></tr>' +
      '<tr><th rowspan="4">최저가율</th><td>~30%</td><td class="num">' + nfmt(c.r30) + '</td><td class="num">' + pct(c.ratioN ? c.r30 / c.ratioN * 100 : null) + '</td></tr>' +
      '<tr><td>30~50%</td><td class="num">' + nfmt(c.r30_50) + '</td><td class="num">' + pct(c.ratioN ? c.r30_50 / c.ratioN * 100 : null) + '</td></tr>' +
      '<tr><td>50~70%</td><td class="num">' + nfmt(c.r50_70) + '</td><td class="num">' + pct(c.ratioN ? c.r50_70 / c.ratioN * 100 : null) + '</td></tr>' +
      '<tr><td>70% 이상</td><td class="num">' + nfmt(c.r70) + '</td><td class="num">' + pct(c.ratioN ? c.r70 / c.ratioN * 100 : null) + '</td></tr>' +
      '</tbody></table></div>';
    h += '<p class="rp-hint">*Source : 딜브릿지 경·공매 DB(온비드 공고·대법원 경매정보 수집분) · 감정가·최저가 확인 ' + nfmt(c.ratioN) + '건 기준. 유찰 횟수 미확인 ' + nfmt(c.failsN) + '건은 분포에서 제외했습니다. [계산]</p>';
    /* 권리 리스크 분포 */
    var terms = Object.keys(c.terms).sort(function (x, y) { return c.terms[y] - c.terms[x]; });
    h += '<h4>⚖️ 권리 리스크 분포 <span>권리 요약 수집물건 ' + nfmt(c.rightsN) + '건 기준(전체의 ' + pct(c.n ? c.rightsN / c.n * 100 : null) + ') · 출처: 현황조사서·매각물건명세서 수집분(2026-11-29)</span></h4>';
    if (terms.length) {
      h += '<div class="rp-table-wrap"><table class="rp-table"><thead><tr><th>특수조건·리스크 표기</th><th>건수</th><th>권리 요약 수집물건 중 비중</th></tr></thead><tbody>' +
        terms.map(function (t) { return '<tr><th>' + esc(t) + '</th><td class="num">' + nfmt(c.terms[t]) + '</td><td class="num">' + pct(c.rightsN ? c.terms[t] / c.rightsN * 100 : null) + '</td></tr>'; }).join('') +
        '</tbody></table></div>';
    } else h += '<p class="rp-hint">권리 요약 수집분 없음 — 미공표.</p>';
    h += '<p class="rp-hint">유치권·선순위임차·대지권미등기 등은 <b>매각물건명세서·현황조사서 수집분에 표기된 건</b>의 단순 집계입니다. 권리 요약은 전체의 일부(694건)만 수집되어 표본 편중이 있습니다.</p></section>';
    return h;
  }

  function rtmsHTML() {
    var s = rtmsStats();
    if (!s) return '<div class="an-empty">국토부 실거래 데이터(OAAB_RTMS)를 불러오지 못했습니다 — 미공표</div>';
    var h = '<section class="rp-sec"><h3>📊 국토부 실거래 거래량 · 거래금액 <span>data/rtms_deals_2026.json(신고분, ' + esc(s.months[0] || '') + '~' + esc(s.months[s.months.length - 1] || '') + ') · 확정(신고) 거래</span></h3>';
    h += '<p class="rp-lead">실거래 신고 건수·거래금액을 월별·유형별로 집계했습니다 [계산]. 매칭된 ' + nfmt(s.deals.length) + '건(지번 일치) 기준이며, 지번 마스킹으로 미매칭된 ' + nfmt(s.unmatched) + '건과 추정 매칭 ' + nfmt(s.approx) + '건은 합산하지 않았습니다.</p>';
    h += '<div class="rp-table-wrap"><table class="rp-table"><thead><tr><th>월</th><th>매매 건수</th><th>매매 거래금액(억원)</th><th>전월세 건수</th></tr></thead><tbody>';
    s.months.forEach(function (m) {
      var x = s.byMonth[m];
      h += '<tr><th>' + esc(m) + '</th><td class="num">' + nfmt(x.sale) + '</td><td class="num">' + nfmt(x.amt) + '</td><td class="num">' + nfmt(x.rent) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<h4>유형별 거래량</h4><div class="rp-table-wrap"><table class="rp-table"><thead><tr><th>유형</th><th>매매</th><th>전월세</th><th>합계</th></tr></thead><tbody>';
    s.types.forEach(function (t) { var x = s.byType[t]; h += '<tr><th>' + esc(t) + '</th><td class="num">' + nfmt(x.sale) + '</td><td class="num">' + nfmt(x.rent) + '</td><td class="num">' + nfmt(x.sale + x.rent) + '</td></tr>'; });
    h += '</tbody></table></div>';
    /* 평당가 변동 (유형별, 첫 월 vs 마지막 월) — 표본 5건 이상만 */
    var pppRows = [];
    s.types.forEach(function (t) {
      var ms = s.months.filter(function (m) { return s.pppBy[m + '|' + t] && s.pppBy[m + '|' + t].length >= 3; });
      if (ms.length >= 2) {
        var a = med(s.pppBy[ms[0] + '|' + t]), b = med(s.pppBy[ms[ms.length - 1] + '|' + t]);
        if (a && b) pppRows.push({ t: t, m1: ms[0], v1: a, m2: ms[ms.length - 1], v2: b, chg: (b / a - 1) * 100, n1: s.pppBy[ms[0] + '|' + t].length, n2: s.pppBy[ms[ms.length - 1] + '|' + t].length });
      }
    });
    h += '<h4>평당가 변동 <span>실거래 매매 평당가 중앙값(만원/평) · 각 월 3건 이상 유형만</span></h4>';
    if (pppRows.length) {
      h += '<div class="rp-table-wrap"><table class="rp-table"><thead><tr><th>유형</th><th>기준 월</th><th>기준 평당가</th><th>비교 월</th><th>비교 평당가</th><th>변동률</th></tr></thead><tbody>' +
        pppRows.map(function (x) { return '<tr><th>' + esc(x.t) + '</th><td>' + esc(x.m1) + ' (n=' + x.n1 + ')</td><td class="num">' + nfmt(x.v1) + '</td><td>' + esc(x.m2) + ' (n=' + x.n2 + ')</td><td class="num">' + nfmt(x.v2) + '</td><td class="num"><b>' + (x.chg >= 0 ? '+' : '') + (Math.round(x.chg * 10) / 10) + '%</b></td></tr>'; }).join('') + '</tbody></table></div>';
    } else h += '<p class="rp-hint">월별 표본이 3건 미만인 유형뿐이라 평당가 변동률은 <b>표본 부족</b>으로 두었습니다.</p>';
    h += '<p class="rp-hint">*Source : 국토교통부 실거래가 공개시스템 신고분(OAAB_RTMS, 기준일 ' + esc((window.OAAB_RTMS.summary && window.OAAB_RTMS.summary().asOf) || '2026-12-20') + '). 수집 기간이 약 7개월(2026-06~12)이라 분기 추세·10년 시계열은 아직 <b>표본 부족</b>입니다. [계산]</p></section>';
    return h;
  }

  function driversHTML() {
    var s = rtmsStats();
    var h = '<section class="rp-sec"><h3>🧭 가격 결정요인 <span>금리 · 공급 · 거래량 · 주택가격지수 · 인구 — 현재 확인 가능한 범위</span></h3>';
    h += '<p class="rp-lead">이 항목들은 공개 시계열(금리·주택가격지수·인구·공급)과의 결합이 필요합니다. 지금은 <b>우리 DB·실거래에서 계산되는 것</b>만 값으로 적고, 나머지는 <b>미공표</b>·<b>표본 부족</b>으로 둡니다. 상관은 인과가 아닙니다.</p>';
    h += '<div class="rp-table-wrap"><table class="rp-table"><thead><tr><th>축</th><th>지금 보여 줄 수 있는 것</th><th>상태</th><th>필요 출처·주기</th></tr></thead><tbody>' +
      '<tr><th>금리</th><td>계산기 입력값(연 4.5% 추정)으로 월 이자·필요 자기자본 민감도 계산 가능<br><span class="rp-hint">시나리오: 대출 5억원 기준 0.5%p 변동 → 연 이자 ±250만원</span></td><td>' + G.na + ' (기준금리·국고채 3·5·10년·회사채 AA−·경락잔금대출 금리 시계열 미연동)</td><td>한국은행 ECOS · 금융투자협회 · 은행 고시 · 월 1회</td></tr>' +
      '<tr><th>주택가격지수</th><td>시세 대비 낙찰가 비교는 감정가÷실거래 중앙값으로 권리분석기에서 제공</td><td>' + G.na + ' (한국부동산원 매매·전세지수, KB 아파트 매매·전세지수 10년 시계열 미연동)</td><td>한국부동산원 R-ONE · KB부동산 · 월 1회</td></tr>' +
      '<tr><th>거래량</th><td>위 “국토부 실거래 거래량” 표 — 월별·유형별 [계산]</td><td>' + G.calc + ' (2026-06~12, 7개월 · 표본 부족)</td><td>국토부 RTMS · 매일 자동(rtms_sync)</td></tr>' +
      '<tr><th>공급</th><td>권역·용도별 입주예정·인허가·준공 물량</td><td>' + G.na + ' (수집 없음)</td><td>국토부 건축인허가·착공·입주예정, 지자체 고시 · 분기</td></tr>' +
      '<tr><th>인구</th><td>시군구 주민등록 인구·세대수·순이동·고령화율</td><td>' + G.na + ' (수집 없음)</td><td>행정안전부 주민등록 인구통계 · 월 1회</td></tr>' +
      '<tr><th>교통·학군·개발 호재</th><td>물건 상세의 “주변 개발·공급” 카드</td><td>' + G.na + ' (공개 자료 수집 계획 필요 — 별도 승인 후)</td><td>지자체 고시·보도(교통), 교육청·사교육비 조사(학군), 정비구역 고시(개발)</td></tr>' +
      '</tbody></table></div>';

    /* 금리 시나리오 표 — 계산 가능한 부분만 */
    h += '<h4>금리 시나리오별 수익성 (예시: 대출 5억원 · 금리 4.5%)</h4><div class="rp-table-wrap"><table class="rp-table"><thead><tr><th>시나리오</th><th>적용 금리</th><th>연 이자(5억원)</th><th>월 이자</th><th>5년 이자 합계</th></tr></thead><tbody>';
    [['동결', 4.5], ['+0.5%p', 5.0], ['−0.5%p', 4.0]].forEach(function (x) {
      var annual = 500000000 * x[1] / 100;
      h += '<tr><th>' + esc(x[0]) + '</th><td class="num">' + x[1].toFixed(1) + '%</td><td class="num">' + nfmt(annual / 1e4) + '만원</td><td class="num">' + nfmt(annual / 12 / 1e4) + '만원</td><td class="num">' + nfmt(annual * 5 / 1e4) + '만원</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<p class="rp-hint">금리 수준은 <b>가정</b>[추정]입니다 — 실제 기준금리·시장금리는 미연동(미공표). 위 표는 계산식 예시이며 실제 대출 조건은 은행 심사에 따릅니다. *Source : 딜브릿지 계산 · 한국은행·금융위·은행 공시 확인 필요.</p>';

    h += '<h4>낙찰 후 매도 전략 연결 (관측 기반 서술 · 확률 수치 없음)</h4><ul class="rp-li rp-li-sm">' +
      '<li><b>금리 상승 국면</b> — 월 이자 부담이 늘고 필요 자기자본 완충이 필요합니다. 단기 매도보다 임대 전환·보유기간 단축 검토.</li>' +
      '<li><b>금리 동결 국면</b> — 계산기 기본 가정(4.5%)이 유지됩니다. 입찰 여유율을 보고 최저가 근처 입찰을 검토.</li>' +
      '<li><b>금리 하락 국면</b> — 대출 여력이 늘어 경쟁이 붙을 수 있어 최대 입찰가 역산으로 상한을 먼저 정하는 것이 안전합니다.</li></ul>';
    h += '<p class="rp-hint">시계열 결합(피어슨 상관·시차상관)은 금리·가격지수·인구·공급 시계열이 연동된 뒤에 계산합니다 — 현재는 수집 기간 7개월로 <b>표본 부족</b>입니다.</p></section>';
    return h;
  }

  function homeHTML() {
    var c = compute();
    if (!c.n) return '';
    var terms = Object.keys(c.terms).sort(function (x, y) { return c.terms[y] - c.terms[x]; }).slice(0, 6);
    var h = '<h3 class="sh-h3">🧮 DB 자체 지표 · 거래량 <span class="sh-h3s">우리 DB 계산 · 기준 2026-11-29 수집분 · 실거래 2026-06~12</span></h3>';
    h += '<div class="auc-cnt-grid"><div class="auc-cnt-card"><div class="auc-cnt-h"><h3>📉 유찰 · 최저가율 · 권리 리스크 분포</h3><span>경·공매 ' + nfmt(c.n) + '건 · 계산</span></div>' +
      '<div class="amd-chips">' +
      '<span class="amd-chip">신건 <b>' + pct(c.n ? c.newN / c.n * 100 : null) + '</b></span>' +
      '<span class="amd-chip">유찰 1회 <b>' + pct(c.n ? c.fails1 / c.n * 100 : null) + '</b></span>' +
      '<span class="amd-chip">2~5회 <b>' + pct(c.n ? c.fails2_5 / c.n * 100 : null) + '</b></span>' +
      '<span class="amd-chip">6회↑ <b>' + pct(c.n ? c.fails6 / c.n * 100 : null) + '</b></span>' +
      '<span class="amd-chip ac">최저가율 50% 이하 <b>' + pct(c.ratioN ? (c.r30 + c.r30_50) / c.ratioN * 100 : null) + '</b></span>' +
      '<span class="amd-chip">평균 유찰 <b>' + (c.avgFails !== null ? Math.round(c.avgFails * 10) / 10 + '회' : '-') + '</b></span>' +
      '</div>' +
      '<div class="amd-chips">' + (terms.length ? terms.map(function (t) { return '<span class="amd-chip warn">' + esc(t) + ' <b>' + nfmt(c.terms[t]) + '건</b></span>'; }).join('') : '<span class="amd-chip">권리 요약 수집분 없음</span>') + '</div>' +
      '<p class="sh-sub2 auc-cnt-note">권리 리스크는 권리 요약 수집물건 ' + nfmt(c.rightsN) + '건(전체의 ' + pct(c.n ? c.rightsN / c.n * 100 : null) + ') 기준입니다. 분기 리포트의 “🧮 DB·거래량”, “🧭 가격 결정요인” 탭에서 거래량·금리 시나리오까지 봅니다.</p>' +
      '</div></div>';
    /* 금리·공급 등 미연동 항목 안내 */
    h += '<div class="sh-note">📌 <b>아직 미공표</b>: 기준금리·국고채·회사채·경락잔금대출 금리 시계열, 한국부동산원·KB 주택가격지수 시계열, 공급(입주예정·인허가)·인구·교통·학군·개발 호재 — 공개 출처 연동 후 제공합니다. 추정 수치로 채우지 않습니다.</div>';
    return h;
  }

  function paintHome(host) {
    if (!host) return;
    try { host.innerHTML = homeHTML(); } catch (e) { host.innerHTML = ''; }
  }

  window.NAI_AUC_MKT = { compute: compute, clearCache: clearCache, dbMetricsHTML: dbMetricsHTML, rtmsHTML: rtmsHTML,
    driversHTML: driversHTML, homeHTML: homeHTML, paintHome: paintHome, rtmsStats: rtmsStats };
})();
