/* =============================================================================
   딜브릿지 (DealBridge) — 🎯 유찰 레이더 (auc_radar.js)
   -----------------------------------------------------------------------------
   2026-12-23 대표 지시(추가):
     "경공매 물건이 유찰되면 다음 회차 가격 기준으로 밸류에이션을 자동으로 돌려,
      사업성이 확보되는 물건을 레이더처럼 별도로 잡아 추천식으로 보여 줘."

   · 별도 화면 — 경·공매 탭의 「🎯 유찰 레이더」(다른 경공매 목록은 그대로 유지).
   · 회차별 최저가 하락 규칙(근거를 화면에 그대로 표시):
       - 법원경매 : 민사집행법 제90조② — 매각기일에 입찰자가 없으면 최저매각가격을
                    그 금액의 20%씩 낮춰 다시 매각 (1회 유찰 → 80%, 2회 → 64% …)
       - 공매     : 국세징수법 제87조② — 재공매 때마다 최초 공매예정가격의 10%씩,
                    최초의 50%까지 감액 (지방세·캠코 공매 같은 10% 관행 — 공고별 확인 필요)
   · 「다음 회차(유찰 시) 예상 최저가」로 밸류에이션 엔진(NAI_VAL_CORE.calc)을 자동으로 돌립니다.
     요구수익률은 CM·딜브릿지 밸류에이션과 같은 3프로필(코어 앤 코어플러스 10 · 밸류애드 12 · 오퍼튜닉 18%).
   · 평가 대상: 수익환원 지표가 있는 오피스(서울)·물류(창고) 경·공매. 나머지는 추정하지 않고
     '평가 제외 — 사유'로 전수 표에 그대로 남깁니다.
   · 자동 계산입니다 — 하드코딩 추천 목록이 아니라 매번 같은 함수(evalAll)를 돌립니다.
     물건·회차·기일이 갱신되면(경공매 일일 수집 파이프라인) 화면을 열 때마다 다시 계산됩니다.
   공개 API: window.NAI_AUC_RADAR = { html, evalAll, evalOne, RULES }
   ========================================================================== */
(function () {
  'use strict';

  var RULES = {
    court: {
      key: 'court', label: '법원경매', pct: 20, floor: 0,
      law: '민사집행법 제90조② — 매각기일에 입찰자가 없으면 최저매각가격을 그 금액의 20%씩 낮춰 다시 매각'
    },
    public: {
      key: 'public', label: '공매', pct: 10, floor: 0.5,
      law: '국세징수법 제87조② — 재공매 때마다 최초 공매예정가격의 10%씩, 최초의 50%까지 감액(지방세·캠코 공매 같은 10% 관행 — 공고별 확인 필요)'
    }
  };
  var PAGE = 120;

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function n1(v) { return (v == null || !isFinite(v)) ? '—' : (Math.round(v * 10) / 10).toFixed(1); }
  function n2(v) { return (v == null || !isFinite(v)) ? '—' : (Math.round(v * 100) / 100).toFixed(2); }
  function comma(n) { var s = String(Math.round(n)); return s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function eok(v) { return (v == null || !isFinite(v)) ? '—' : comma(v) + '억'; }
  function sgn(v, d) { if (v == null || !isFinite(v)) return '—'; return (v > 0 ? '+' : '') + (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d) + '%'; }
  function num(v) { var x = Number(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(x) ? x : 0; }

  function nm() { return window.naiMap || {}; }
  function assetsAll() {
    var st = nm().state;
    return (st && st.assets) || [];
  }
  function aucInfo(a) {
    try { return (nm().auctionInfo ? nm().auctionInfo(a) : null); } catch (e) { return null; }
  }
  function isAuc(a) {
    try { return nm().isAuction ? nm().isAuction(a) : /^auc-/i.test(String(a && a.id || '')); } catch (e) { return false; }
  }
  function sectorKeyOf(a) {
    try { return nm().auctionSectorOf ? nm().auctionSectorOf(a) : ''; } catch (e) { return ''; }
  }
  function sectorLabelOf(k) {
    try { return nm().auctionSectorLabel ? nm().auctionSectorLabel(k) : k; } catch (e) { return k; }
  }

  function ruleOf(a, ai) {
    var t = String((ai && ai.kind) || '') + ' ' + String((a && a.sub_type) || '');
    return /법원|경매/.test(t) ? RULES.court : RULES.public;
  }

  /* 회차 — 유찰 횟수(failsN) 기반: 신건(0회 유찰) = 1회차. 미확인이면 null. */
  function roundOf(ai) {
    if (!ai || ai.failsN === null || ai.failsN === undefined) return null;
    return Number(ai.failsN) + 1;
  }

  function factsOf(a) {
    if (window.NAI_VAL_CORE && window.NAI_VAL_CORE.assetFactsMap) { try { return window.NAI_VAL_CORE.assetFactsMap(a) || {}; } catch (e) { /* noop */ } }
    var m = {};
    ((a && a.facts) || []).forEach(function (f) { if (f && f.label && !m[f.label]) m[f.label] = String(f.value == null ? '' : f.value); });
    return m;
  }

  /* 연면적(평) — 공고·수집 값에서 읽히는 것만. 추정하지 않음. */
  function areaOf(a, ai) {
    var f = factsOf(a);
    var keys = ['연면적', '전용면적', '건물면적', '면적'];
    for (var i = 0; i < keys.length; i++) {
      var s = String(f[keys[i]] || '');
      var mm = s.match(/([\d,]+(?:\.\d+)?)\s*(평|㎡)/);
      if (mm) { var v = num(mm[1].replace(/,/g, '')); return { py: Math.round((mm[2] === '㎡' ? v / 3.305785 : v) * 10) / 10, src: '수집 facts ' + keys[i] + '(' + s + ')', grade: '확정(수집)' }; }
    }
    var sc = String((a && a.scale_info) || '');
    var m2 = sc.match(/(?:연면적|건물|전용면적)\s*([\d,]+(?:\.\d+)?)\s*(평|㎡)/) || sc.match(/([\d,]+(?:\.\d+)?)\s*㎡/);
    if (m2) {
      var x = num(m2[1].replace(/,/g, ''));
      var isM2 = (m2[2] ? m2[2] === '㎡' : true);
      return { py: Math.round((isM2 ? x / 3.305785 : x) * 10) / 10, src: '물건 규모(공고 수집 · ' + sc.slice(0, 40) + ')', grade: '확정(공고)' };
    }
    if (ai && ai.area) {
      var m3 = String(ai.area).match(/([\d,]+(?:\.\d+)?)\s*㎡/);
      if (m3) return { py: Math.round(num(m3[1].replace(/,/g, '')) / 3.305785 * 10) / 10, src: '법원경매정보 물건상세 면적(' + String(ai.area).slice(0, 30) + ')', grade: '확정(공고)' };
    }
    return { py: 0, src: '', grade: '미확인' };
  }

  function isSeoul(a) { return /서울/.test(String((a && a.region) || '') + ' ' + String((a && a.address) || '')); }
  function capKeyOf(a) { return /서울|경기|인천/.test(String((a && a.region) || '') + ' ' + String((a && a.address) || '')) ? '수도권' : '전국'; }

  /* ─────────────── 한 건 평가 ─────────────── */
  var MEMO = {};
  function evalOne(a) {
    if (!a || !a.id) return null;
    if (MEMO[a.id]) return MEMO[a.id];
    var S = window.NAI_SCORE;
    var ai = aucInfo(a);
    var sk = sectorKeyOf(a);
    var out = { id: a.id, name: a.name || a.id, region: a.region || '', address: a.address || '', ai: ai, sk: sk, skLabel: sectorLabelOf(sk),
      rule: ruleOf(a, ai), round: roundOf(ai), minBid: ai ? ai.minBid : null, appraisal: ai ? ai.appraisal : null, ratio: ai ? ai.ratio : null,
      kind: ai ? ai.kind : '', status: a.status || '', bidDate: ai ? ai.bidDate : '', dday: ai ? ai.dday : null, tier: 'na', reason: '', scored: false };
    if (!ai || ai.minBid === null || ai.minBid === undefined) { out.reason = '최저입찰가 미확인'; MEMO[a.id] = out; return out; }
    out.curPrice = Number(ai.minBid);
    var rl = out.rule;
    out.nextPrice = Math.round(out.curPrice * (1 - rl.pct / 100) * 100) / 100;
    if (rl.floor > 0 && ai.appraisal && ai.appraisal > 0) {
      /* 최초 공매예정가격의 50% 아래로는 내려가지 않음(국세징수법 §87②) — 감정가를 최초 공매예정가격의 기준으로 보아 하한만 겁니다.
         이미 하한 아래(수의계약 가능 등)면 더 내리지 않고 현재 최저가를 둡니다. */
      var floorPx = Math.round(Number(ai.appraisal) * rl.floor * 100) / 100;
      if (out.nextPrice < floorPx) { out.nextPrice = Math.min(out.curPrice, floorPx); out.floorHit = true; }
    }
    /* 평가 대상: 오피스(서울)·물류(창고) — 수익환원 시장 지표가 있는 섹터만 */
    var sec = (sk === 'office') ? '오피스' : ((sk === 'industrial' || sk === 'logistics') ? '물류' : '');
    if (!sec) { out.reason = '평가 제외 — ' + out.skLabel + ' (수익환원 시장 지표 없음)'; MEMO[a.id] = out; return out; }
    if (!S) { out.reason = '평가 모듈 미로드'; MEMO[a.id] = out; return out; }
    if (sec === '오피스' && !isSeoul(a)) { out.reason = '평가 제외 — 서울 외 오피스 (권역 시장 지표 없음)'; MEMO[a.id] = out; return out; }
    var ar = areaOf(a, ai);
    if (!(ar.py > 0)) { out.reason = '평가 제외 — 연면적 미확인'; MEMO[a.id] = out; return out; }
    out.areaPy = ar.py; out.areaSrc = ar.src; out.areaGrade = ar.grade;
    /* 잣대 v2(2026-12-23) — 오피스 임대료는 RSquare 2026 Q3 권역×5규모라 규모(연면적 평)를 넘깁니다. 면적(areaPy)은 buildInp 에 그대로 넘겨 기존 계산(연면적 기준)을 유지합니다. */
    var mkProp = { id: a.id, name: a.name, sec: sec, region: a.region, where: a.address, name2: a.name, area: ar.py };
    var mk = S.marketOf(mkProp, { allowNonSeoul: false, capKey: capKeyOf(a) });
    if (!mk) { out.reason = '평가 제외 — 시장 지표 없음'; MEMO[a.id] = out; return out; }
    out.mk = mk;
    var req = S.req();
    out.req = req;
    var ltv = 60, rate = sec === '물류' ? 5.0 : 4.6;
    out.ltv = ltv; out.rate = rate;
    function at(px) {
      var inp = S.buildInp(mkProp, px, mk, ltv, rate, ar.py);
      var r = S.coreCalc(inp);
      if (!r) return null;
      var out2 = { entryCap: r.entryCap * 100, levIrr: r.levIrr * 100, noi1: r.noi1 };
      out2.solve7 = S.solvePrice(mkProp, mk, ltv, rate, req.core, px, ar.py);
      out2.band = out2.levIrr >= req.opp ? '오퍼튜닉 충족' : (out2.levIrr >= req.va ? '밸류애드 충족' : (out2.levIrr >= req.core ? '코어 앤 코어플러스 충족' : '코어 미달'));
      return out2;
    }
    out.cur = at(out.curPrice);
    out.nxt = at(out.nextPrice);
    if (!out.nxt) { out.reason = '평가 오류 — 밸류에이션 계산 실패'; MEMO[a.id] = out; return out; }
    /* 밸류애드 가능성 — 용적률 조사본(NAI_FAR)에 있을 때만 (없으면 미조회, 추정 금지) */
    var FD = (window.NAI_FAR && window.NAI_FAR.items && window.NAI_FAR.items[a.id]) || null;
    var curFar = null, allowFar = null;
    if (FD) {
      var b = FD.bld || {};
      curFar = (b.far != null && isFinite(b.far)) ? Number(b.far) : ((b.siteM2 > 0 && b.gfaM2 > 0) ? Math.round(b.gfaM2 / b.siteM2 * 1000) / 10 : null);
      allowFar = FD.officeFar > 0 ? Number(FD.officeFar) : (FD.ordFar > 0 ? Number(FD.ordFar) : null);
    }
    out.farCur = curFar; out.farAllow = allowFar;
    out.headroom = (curFar != null && allowFar != null) ? Math.round((allowFar - curFar) * 10) / 10 : null;
    /* 점수(추천 순위) — 수익성(다음 회차 IRR 밴드) 70 + 밸류애드 여지 30 */
    var prof = S.bandScore(out.nxt.levIrr) || 0;
    var va = S.vaScore(out.headroom) || 0;
    out.profitScore = Math.round(prof * 10) / 10;
    out.vaScore = Math.round(va * 10) / 10;
    out.score = Math.round((prof * 0.7 + va * 0.3) * 10) / 10;
    out.scored = true;
    /* 등급: 다음 회차 기준 요구수익률 성립 여부 / 현재 회차와 비교한 '임박' */
    var cIrr = out.cur ? out.cur.levIrr : null;
    if (out.nxt.levIrr >= req.opp) out.tier = 'opp';
    else if (out.nxt.levIrr >= req.va) out.tier = 'va';
    else if (out.nxt.levIrr >= req.core) out.tier = cIrr != null && cIrr >= req.core ? 'core' : 'core-near';
    else out.tier = 'none';
    out.reason = out.tier === 'none' ? '다음 회차 기준 코어(' + n1(req.core) + '%) 미달' : '';
    MEMO[a.id] = out;
    return out;
  }

  function evalAll() {
    var arr = [];
    assetsAll().forEach(function (a) { if (isAuc(a)) { var r = evalOne(a); if (r) arr.push(r); } });
    return arr;
  }

  var TIER = {
    'opp': { label: '오퍼튜닉 충족', cls: 'opp' },
    'va': { label: '밸류애드 충족', cls: 'va' },
    'core': { label: '코어 충족', cls: 'core' },
    'core-near': { label: '유찰 시 코어 진입(임박)', cls: 'near' },
    'none': { label: '코어 미달', cls: 'none' },
    'na': { label: '평가 제외', cls: 'na' }
  };
  function tierOf(o) { return TIER[o.tier] || TIER.na; }

    function whyLine(o) {
    var rl = o.rule;
    if (o.scored) {
      if (o.tier === 'none') {
        var lv = (o.nxt && isFinite(o.nxt.levIrr)) ? ('레버리지 IRR ' + sgn(o.nxt.levIrr, 1)) : '레버리지 IRR 음수(음의 수익)';
        return '다음 회차 예상 ' + eok(o.nextPrice) + '에서도 ' + lv + ' — 코어 ' + n1(o.req.core) + '% 미달';
      }
      var extra = o.tier === 'core-near' ? ' (현재 회차 ' + sgn(o.cur.levIrr, 1) + ' → 유찰 시 코어 진입)' : '';
      var basis = o.floorHit ? '감액 하한 도달(최초가의 50%) — 현재 최저가 ' : '유찰 시 ' + (o.round ? (o.round + 1) + '회차' : '다음 회차') + ' 예상 최저가 ';
      return basis + eok(o.nextPrice) + ' 기준 레버리지 IRR ' + sgn(o.nxt.levIrr, 1) +
        ' — ' + o.nxt.band + ' (코어 ' + n1(o.req.core) + '% 대비 ' + (o.nxt.levIrr - o.req.core >= 0 ? '+' : '') + n1(o.nxt.levIrr - o.req.core) + '%p)' + extra +
        (o.headroom >= 0 ? ' · 잔여 용적률 +' + n1(o.headroom) + '%p' : '');
    }
    return o.reason || '평가 제외';
  }

  /* ─────────────── 카드 (지금 추천) ─────────────── */
  function cardHTML(o, rank) {
    var t = tierOf(o);
    var h = '<article class="radar-card t-' + t.cls + '" data-rid="' + esc(o.id) + '">';
    h += '<div class="rc-top"><span class="rc-rank">' + rank + '</span>' +
      '<button type="button" class="rc-name" data-auc-open="' + esc(o.id) + '" title="물건 상세·권리분석 열기">' + esc(o.name) + '</button>' +
      '<span class="rc-tier t-' + t.cls + '">' + esc(t.label) + '</span></div>';
    h += '<div class="rc-sub">' + esc([o.skLabel, o.region, (o.ai && o.ai.usage) || '', o.kind].filter(Boolean).join(' · ')) + '</div>';
    h += '<div class="rc-price"><span class="rc-now">현재 ' + (o.round ? o.round + '회차' : '회차 미확인') + (o.ai && o.ai.failsN !== null ? (o.ai.failsN === 0 ? ' (신건)' : ' · 유찰 ' + o.ai.failsN + '회') : '') +
      ' <b>' + eok(o.curPrice) + '</b></span><span class="rc-arrow">→</span>' +
      '<span class="rc-next">다음 회차' + (o.round ? ' ' + (o.round + 1) + '회차' : '(유찰 시)') + ' <b>' + eok(o.nextPrice) + '</b> <i>' + (o.floorHit ? '감액 하한(최초가 50%)' : '-' + o.rule.pct + '%') + '</i></span></div>';
    h += '<div class="rc-kpis">' +
      '<div><span>Entry Cap (다음 회차)</span><b>' + n2(o.nxt.entryCap) + '%</b><i>NOI ÷ 다음 회차 최저가</i></div>' +
      '<div><span>Lev. IRR (다음 회차)</span><b class="' + (o.nxt.levIrr >= o.req.va ? 'good' : (o.nxt.levIrr >= o.req.core ? 'ok' : 'bad')) + '">' + sgn(o.nxt.levIrr, 1) + '</b><i>현재 회차 ' + sgn(o.cur.levIrr, 1) + '</i></div>' +
      '<div><span>요구수익률 대비 여유</span><b>' + (o.nxt.levIrr - o.req.core >= 0 ? '+' : '') + n1(o.nxt.levIrr - o.req.core) + '%p</b><i>코어 ' + n1(o.req.core) + '% 대비</i></div>' +
      '<div><span>역산 매수가 @' + n1(o.req.core) + '%</span><b>' + (o.nxt.solve7 != null && isFinite(o.nxt.solve7) ? eok(o.nxt.solve7) : '—') + '</b><i>' + (o.nxt.solve7 != null && isFinite(o.nxt.solve7) ? (o.nextPrice <= o.nxt.solve7 ? '다음 회차 최저가 이하 — 여유 ' + comma(o.nxt.solve7 - o.nextPrice) + '억' : '다음 회차 최저가 초과') : '역산 불가 — 이 조건에서 코어 수익률 없음') + '</i></div>' +
      '<div><span>밸류애드 여지(용적률)</span><b>' + (o.headroom != null ? ((o.headroom > 0 ? '+' : '') + n1(o.headroom) + '%p') : '용적률 미조회') + '</b><i>' + (o.headroom != null ? (n1(o.farCur) + ' / ' + n1(o.farAllow) + '%') : '조사본 없음 — 추정 안 함') + '</i></div>' +
      '</div>';
    h += '<p class="rc-why">💡 ' + esc(whyLine(o)) + '</p>';
    h += '<p class="rc-src">등급·출처: 최저입찰가·감정가 = ' + esc(o.kind || '공고') + ' 공고 수집(확정) · 유찰 감액 = ' + esc(o.rule.law) +
      ' · 임대료·공실·Cap = ' + esc(o.mk.src) + ' · 연면적 ' + n1(o.areaPy) + '평(' + esc(o.areaGrade) + ' — ' + esc(o.areaSrc) + ')' +
      ' · LTV ' + o.ltv + '% · 금리 ' + n2(o.rate) + '% (가정) · 점수 ' + n1(o.score) + '</p>';
    h += '</article>';
    return h;
  }

  function rowHTML(o, idx) {
    var t = tierOf(o);
    if (!o.scored) {
      return '<tr class="radar-row na"><td class="num">' + idx + '</td><td><b>' + esc(o.name) + '</b><span class="scoremut">' + esc(o.skLabel + ' · ' + (o.region || '')) + '</span></td>' +
        '<td>' + (o.round ? o.round + '회차' : '—') + '<span class="scoremut">' + esc(o.status || '') + '</span></td>' +
        '<td class="num">' + eok(o.curPrice) + '<span class="scoremut">→ ' + eok(o.nextPrice) + '</span></td>' +
        '<td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">—</td>' +
        '<td><span class="rc-tier t-na">' + esc(t.label) + '</span></td><td class="rc-reason">' + esc(o.reason || '') + '</td></tr>';
    }
    return '<tr class="radar-row"><td class="num">' + idx + '</td>' +
      '<td><button type="button" class="lnk" data-auc-open="' + esc(o.id) + '">' + esc(o.name) + '</button><span class="scoremut">' + esc(o.skLabel + ' · ' + (o.region || '')) + '</span></td>' +
      '<td>' + (o.round ? o.round + '회차' : '—') + '<span class="scoremut">' + esc(o.status || '') + '</span></td>' +
      '<td class="num"><b>' + eok(o.curPrice) + '</b><span class="scoremut">→ ' + eok(o.nextPrice) + ' (' + (o.floorHit ? '하한' : o.rule.pct + '%') + ')</span></td>' +
      '<td class="num">' + n2(o.nxt.entryCap) + '%</td>' +
      '<td class="num">' + sgn(o.cur.levIrr, 1) + ' → <b>' + sgn(o.nxt.levIrr, 1) + '</b></td>' +
      '<td class="num">' + eok(o.nxt.solve7) + '</td>' +
      '<td class="num">' + (o.headroom != null ? ((o.headroom > 0 ? '+' : '') + n1(o.headroom) + '%p') : '미조회') + '</td>' +
      '<td><span class="rc-tier t-' + t.cls + '">' + esc(t.label) + '</span></td>' +
      '<td class="rc-reason">' + esc(o.reason || whyLine(o)) + '</td></tr>';
  }

  var SHOW_ALL = false;
  var RADAR_PAGE = PAGE;

  function html() {
    var arr = evalAll();
    var RQ = (window.NAI_SCORE && window.NAI_SCORE.req) ? window.NAI_SCORE.req() : { core: 10, va: 12, opp: 18 };
    var scored = arr.filter(function (o) { return o.scored; });
    var recs = scored.filter(function (o) { return o.tier !== 'none'; });
    recs.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (b.nxt.levIrr !== a.nxt.levIrr) return b.nxt.levIrr - a.nxt.levIrr;
      return b.nxt.levIrr - a.nxt.levIrr;
    });
    var cnt = { opp: 0, va: 0, core: 0, near: 0, none: 0, na: 0 };
    arr.forEach(function (o) { cnt[o.tier] = (cnt[o.tier] || 0) + 1; });

    var h = '<div class="radar-head">' +
      '<h1>🎯 유찰 레이더 <span>유찰 시 다음 회차 최저가 기준 자동 밸류에이션 — 요구수익률 코어 앤 코어플러스 ' + n1(RQ.core) + '% · 밸류애드 ' + n1(RQ.va) + '% · 오퍼튜닉 ' + n1(RQ.opp) + '%</span></h1>' +
      '<p class="radar-fresh">기준 — 경·공매 물건 수집 ' + esc((window.NAI_AUC_DETAIL && window.NAI_AUC_DETAIL.asof) || '미상') + ' · 기일 인덱스 ' + esc((window.NAI_AUC_BID_DATES && window.NAI_AUC_BID_DATES.asof) || '미상') + ' · 계산 ' + esc(new Date().toISOString().slice(0, 16).replace('T', ' ')) + ' (화면을 열 때마다 다시 계산 — 별도 저장·하드코딩 없음)</p>' +
      '<p class="radar-lede">경·공매 전수 ' + comma(arr.length) + '건 가운데 수익환원 지표로 평가한 <b>' + comma(scored.length) + '건</b>에서 사업성 확보 <b>' + comma(recs.length) + '건</b>을 잡았습니다. ' +
      '추천은 매번 같은 함수로 계산한 결과입니다(고정 목록 아님) — 물건·회차·기일이 갱신되면 다시 계산됩니다.</p>' +
      '<div class="radar-sum">' +
      '<span class="rs opp">오퍼튜닉 ' + comma(cnt.opp) + '</span>' +
      '<span class="rs va">밸류애드 ' + comma(cnt.va) + '</span>' +
      '<span class="rs core">코어 ' + comma(cnt.core) + '</span>' +
      '<span class="rs near">유찰 시 코어 진입 ' + comma(cnt.near) + '</span>' +
      '<span class="rs none">코어 미달 ' + comma(cnt.none) + '</span>' +
      '<span class="rs na">평가 제외 ' + comma(cnt.na) + '</span>' +
      '</div></div>';

    h += '<section class="radar-sec"><h2>🔥 지금 추천 <span>점수 순 · 점수 = 수익성(다음 회차 IRR 밴드) 70 + 밸류애드 여지(잔여 용적률) 30</span></h2>';
    if (!recs.length) {
      h += '<div class="sh-note">지금은 다음 회차 기준으로 코어(' + n1(RQ.core) + '%) 이상이 되는 물건이 없습니다. 아래 전수 평가에서 임박·미달 물건을 확인하세요.</div>';
    } else {
      h += '<div class="radar-cards">' + recs.slice(0, 30).map(function (o, i) { return cardHTML(o, i + 1); }).join('') + '</div>';
    }
    h += '</section>';

    /* 전수 평가 표 */
    var allSorted = arr.slice().sort(function (a, b) {
      var order = { opp: 0, va: 1, core: 2, 'core-near': 3, none: 4, na: 5 };
      if (order[a.tier] !== order[b.tier]) return order[a.tier] - order[b.tier];
      if (a.scored && b.scored && b.score !== a.score) return b.score - a.score;
      return String(a.id).localeCompare(String(b.id));
    });
    h += '<section class="radar-sec"><h2>📋 전수 평가 <span>' + comma(arr.length) + '건 — 평가 제외도 사유와 함께 그대로 둡니다</span></h2>';
    h += '<div class="scorewrap"><table class="anat scoret radart"><thead><tr><th class="num">#</th><th>물건</th><th>회차 · 상태</th>' +
      '<th class="num">현재 → 다음 회차 최저가</th><th class="num">Entry Cap</th><th class="num">Lev. IRR(현재→다음)</th>' +
      '<th class="num">역산 매수가 @' + n1(RQ.core) + '%</th><th class="num">잔여 용적률</th><th>판정</th><th>사유</th></tr></thead><tbody>';
    h += allSorted.slice(0, RADAR_PAGE).map(function (o, i) { return rowHTML(o, i + 1); }).join('');
    h += '</tbody></table></div>';
    if (allSorted.length > RADAR_PAGE) {
      h += '<p class="radar-more"><button type="button" class="sh-btn" data-radar-more="1">더 보기 +' + Math.min(300, allSorted.length - RADAR_PAGE).toLocaleString('ko-KR') + '건 (남은 ' + comma(allSorted.length - RADAR_PAGE) + '건)</button></p>';
    }
    h += '</section>';

    h += '<section class="radar-sec radar-rules"><h2>📐 계산 방법 · 근거</h2><ul>' +
      '<li><b>유찰 감액</b> — ' + esc(RULES.court.label) + ': ' + esc(RULES.court.law) + ' · ' + esc(RULES.public.label) + ': ' + esc(RULES.public.law) + '</li>' +
      '<li><b>다음 회차 예상 최저가</b> = 현재 최저입찰가 × (1 − 감액률) — 경매 20%, 공매 10%(최초 공매예정가격의 50% 하한을 감정가 기준으로 적용).</li>' +
      '<li><b>밸류에이션</b> — 딜브릿지 밸류에이션 엔진(NAI_VAL_CORE.calc)을 다음 회차 최저가에 매입·보유 3년·매각 가정으로 돌린 레버리지 IRR. 가정 상수는 CM 잣대 v1과 같습니다: 운영비 25% · 임대료 상승 2%/년 · 보취득 부대비 6.4%(오피스)/4.6%(물류) · 매각 부대비 0.5% · Exit Cap = 권역 시장 Cap · LTV 60% · 금리 오피스 4.6%/물류 5.0%(가정).</li>' +
      '<li><b>요구수익률</b> — ' + esc('코어 앤 코어플러스 ' + n1(RQ.core) + '% · 밸류애드 ' + n1(RQ.va) + '% · 오퍼튜닉 ' + n1(RQ.opp) + '% (운영 기준)') + '. 역산 매수가 = 코어 요구수익률을 맞추는 최대 지불 가능 가격.</li>' +
      '<li><b>평가 대상</b> — 서울 오피스(업무시설)·물류(창고) 경·공매 가운데 연면적이 공고에서 확인되는 건. 그 밖의 용도(토지·주택·상가·숙박 등)는 수익환원 지표가 없어 추정하지 않고 「평가 제외 — 사유」로 전수 표에 남깁니다.</li>' +
      '<li><b>밸류애드 여지</b> — 용적률 조사본(토지이음 2026-12-23, NAI_FAR)에 있는 건만 잔여 %p를 반영하고 없으면 「용적률 미조회」로 둡니다.</li>' +
      '<li><b>갱신</b> — 경·공매 일일 수집 파이프라인(법원경매정보 기일 인덱스·온비드 공고·국토부 실거래)이 회차·기일·최저가를 갱신하면 이 화면은 열 때마다 같은 함수로 다시 계산합니다. 별도 저장·하드코딩 없음.</li>' +
      '</ul></section>';
    return h;
  }

  /* 더 보기 — 화면 다시 그리지 않고 표 행만 덧붙임 */
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-radar-more]') : null;
      if (!b) return;
      e.preventDefault();
      var host = document.querySelector('.radar-sec table.radart tbody');
      if (!host) return;
      var arr = evalAll().slice().sort(function (a, b2) {
        var order = { opp: 0, va: 1, core: 2, 'core-near': 3, none: 4, na: 5 };
        if (order[a.tier] !== order[b2.tier]) return order[a.tier] - order[b2.tier];
        if (a.scored && b2.scored && b2.score !== a.score) return b2.score - a.score;
        return String(a.id).localeCompare(String(b2.id));
      });
      var shown = host.children.length;
      var more = arr.slice(shown, shown + 300).map(function (o, i) { return rowHTML(o, shown + i + 1); }).join('');
      host.insertAdjacentHTML('beforeend', more);
      var left = arr.length - (shown + 300);
      if (left <= 0) { b.parentNode.removeChild(b); }
      else { b.textContent = '더 보기 +' + Math.min(300, left).toLocaleString('ko-KR') + '건 (남은 ' + comma(left) + '건)'; }
    });
  }

  window.NAI_AUC_RADAR = { html: html, evalAll: evalAll, evalOne: evalOne, RULES: RULES, _clear: function () { MEMO = {}; } };
})();
