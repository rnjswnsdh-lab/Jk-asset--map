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
    pub: '<em class="an-g g-pub" title="수집된 공공 공고·공부 원문 값">확정</em>',
    real: '<em class="an-g g-real" title="국토교통부 실거래 신고(확정)">실거래</em>',
    calc: '<em class="an-g g-calc" title="확인된 값을 산술 계산">실측</em>',
    est: '<em class="an-g g-est" title="가정·법정 기준으로 계산한 참고값">추정</em>',
    na: '<em class="an-g g-na" title="확보된 데이터 없음 — 값을 만들지 않습니다">미수집</em>'
  };
  function na(reason) { return G.na + (reason ? ' <i class="an-why">사유: ' + esc(reason) + '</i>' : ''); }
  function src(txt) { return '<span class="an-src">출처: ' + esc(txt) + '</span>'; }

  var FIELDS = ['court', 'dept', 'caseNo', 'itemNo', 'usage', 'jimok', 'area', 'appr', 'minBid',
    'rate', 'fails', 'saleDate', 'saleTime', 'place', 'note', 'multi', 'share', 'extra', 'history', 'rights', 'docs'];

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
    o.docs = v[20] || null;
    return o;
  }
  /** 공적자료 수집 상태 — 인덱스(2026-11-29 수집 + 2026-12-21 이후 증분)의 docs 를 읽습니다. */
  function docsOf(a) {
    var rec = recOf(a) || {};
    var d = (a && a.docs) || rec.docs || null;
    return (d && typeof d === 'object') ? d : null;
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

    /* 🧮 0~100 안전 점수 + 4단계 등급 (80~100 안전 / 60~79 주의 / 40~59 경고 / 0~39 위험)
       §RIGHTS 권리 요약이 없는 물건(등기·명세서 미수집)은 점수를 지어내지 않고 '미확인'으로 둡니다.
       감점 요인은 점수와 함께 그대로 나열합니다(scoreOf 함수). */
    var scoreInfo = scoreOf(a, r, senior, terms);
    var gradeKey = scoreInfo.gradeKey, gradeLabel = scoreInfo.gradeLabel, headline;
    var termTxt = terms.length ? '특수조건(' + terms.slice(0, 4).join(', ') + ') ' : '';
    if (!r.has) {
      headline = '권리 요약 미수집 — 공개 응답에 §RIGHTS 가 없고, 수집 인덱스에도 이 물건의 권리 요약이 없습니다. 등기부등본·매각물건명세서 원문으로 확인해야 판정할 수 있습니다. 안전 점수는 미수집(등기·명세서)으로 두며 임의 점수를 주지 않습니다.';
    } else if (gradeKey === 'danger') {
      headline = '위험 — 점수 ' + scoreInfo.score + '점. 인수 위험 또는 권리 부담이 기재되어 있습니다 — ' +
        (DANGER_RE.test(all) ? '[' + (all.match(DANGER_RE) || [''])[0] + '] ' : '') +
        (senior > 0 ? '선순위 보증금 ' + manTxt(senior) + ' ' : '') + '명세서 원문 대조 전에는 입찰을 권하지 않습니다.';
    } else if (gradeKey === 'caution') {
      headline = '경고 — 점수 ' + scoreInfo.score + '점. ' + termTxt +
        (senior > 0 ? '선순위 보증금 ' + manTxt(senior) + ' ' : '') +
        '인수 위험·권리 부담이 확인됩니다 — 명세서·등기부 원문 대조 전에는 입찰을 권하지 않습니다.';
    } else if (gradeKey === 'warn') {
      headline = '주의 — 점수 ' + scoreInfo.score + '점. 치명적 인수 위험은 수집 요약에서 보이지 않지만, ' +
        termTxt + (/미확보/.test(r.inherit_risk) ? '매각물건명세서 미확보 ' : '') +
        '등으로 원문 대조가 필요합니다.';
    } else {
      headline = '안전 — 점수 ' + scoreInfo.score + '점. 수집된 매각물건명세서·현황조사서 요약 기준 ' +
        (terms.length ? termTxt + '은 있으나 치명적 인수 위험은 확인되지 않았습니다. ' : '특이 인수 위험·특수조건이 없습니다. ') +
        '다만 말소기준권리·등기부는 미수집이므로 등기부등본 원문 확인이 필요합니다.';
    }

    return {
      has: r.has, gradeKey: gradeKey, gradeLabel: gradeLabel, headline: headline,
      inheritAmt: inheritAmt, senior: senior, terms: terms, rows: rows, rights: r, scoreInfo: scoreInfo
    };
  }

  /* ════════════════════════════════════════════════════════════════════
     1-b. 🧮 0~100 안전 점수 · 시세 비교 · 투자 역산(권고 입찰가 / 최대선)
     ════════════════════════════════════════════════════════════════════
     점수는 수집된 권리 요약(§RIGHTS: 현황조사서·매각물건명세서)에서 확인되는 감점 요인만 더해 계산합니다.
     말소기준권리·등기부(갑구·을구)는 수집분에 없어 점수에 반영하지 못합니다(미확인으로 별도 표시).
     감점표(공개):
       유치권 60 · 법정지상권·지상권·분묘기지권 45 · 선순위 가처분·가등기 40
       선순위 임차인 대항력(보증금 인수) 35 (+ 감정가의 10%↑ +10, 20%↑ +10)
       HUG 우선매수권 15 · 전세사기피해 15 · 선순위임차 표기(보증금 미상) 20
       위반건축물 10 · 대지권미등기 8 · 제시외건물 6 · 매각물건명세서 미확보 5
       인수 위험 메시지 기재 8(유치권 등 위험 항목과 겹치면 +5) · 시세 초과(최저입찰가 > 같은 용도 실거래) 15
     일괄매각·매각제외 같은 중립 특수조건은 감점하지 않습니다. */
  var SCORE_BANDS = [
    { min: 80, key: 'safe', label: '안전' },
    { min: 60, key: 'warn', label: '주의' },
    { min: 40, key: 'caution', label: '경고' },
    { min: 0, key: 'danger', label: '위험' }
  ];
  function scoreBandOf(score) {
    for (var i = 0; i < SCORE_BANDS.length; i++) if (score >= SCORE_BANDS[i].min) return SCORE_BANDS[i];
    return SCORE_BANDS[SCORE_BANDS.length - 1];
  }
  var SCORE_TERM_RE = /유치권|법정지상권|지상권|분묘기지권|가처분|가등기|전세사기피해|위반건축물|제시외건물|대지권미등기|선순위임차/;
  function scoreOf(a, r, senior, terms) {
    if (!r || !r.has) {
      return {
        score: null, gradeKey: 'na', gradeLabel: '미수집', unknown: true, deductions: [], neutral: [], totalDeduct: 0,
        note: '등기·명세서 미수집(§RIGHTS 없음) — 0~100 점수를 산출하지 않습니다. 임의 점수를 주지 않습니다.'
      };
    }
    var ded = [], neutral = [];
    function add(label, pts, note) { ded.push({ label: label, pts: pts, note: note || '' }); }
    var all = String(r.special_terms || '') + ' ' + String(r.inherit_risk || '');
    var appr = (infoOf(a) || {}).appraisal || 0;
    if (/유치권/.test(all)) add('유치권 기재', 60, '매각물건명세서·현황조사서에 유치권 신고 — 인수 여부 원문 확인');
    if (/법정지상권|지상권|분묘기지권/.test(all)) add('법정지상권·지상권·분묘기지권', 45, '수집 요약에 ' + ((all.match(/법정지상권|분묘기지권|지상권/) || [''])[0]) + ' 기재');
    if (/가처분|가등기/.test(all)) add('선순위 가처분·가등기', 40, '수집 요약에 가처분·가등기 기재');
    if (/전세사기피해/.test(all)) add('전세사기피해 관련 우선매수권', 15, '전세사기피해자 우선매수권·매입 진행 여부 확인');
    if (/위반건축물/.test(all)) add('위반건축물', 10, '시정명령·이행강제금 확인');
    if (/제시외건물/.test(all)) add('제시외건물', 6, '제시외 건물 철거·소유권 확인');
    if (/대지권미등기/.test(all)) add('대지권미등기', 8, '대지권 미등기 — 대지권 등기 여부 확인');
    if (senior > 0) {
      var ratio = appr ? ((senior / 1e8) / appr) : 0;
      var extra = ratio >= 0.2 ? 20 : (ratio >= 0.1 ? 10 : 0);
      add('선순위 임차인 대항력 — 보증금 인수', 35 + extra,
        '추정 인수 보증금 ' + manTxt(senior) + (appr ? ' (감정가의 ' + (Math.round(ratio * 1000) / 10) + '%)' : ''));
    } else if (/선순위임차/.test(all)) {
      add('선순위 임차 표기 (보증금 미상)', 20, '전입일·확정일자·말소기준권리 대조 필요');
    }
    var hug = String(r.hug_priority || '');
    if (hug && !/미확인|없음/.test(hug) && /있음|우선매수|행사/.test(hug)) add('HUG 우선매수권', 15, hug);
    var ir = String(r.inherit_risk || '');
    if (/유치권|지상권|가처분|가등기|전세사기|위반건축물|분묘기지권/.test(ir)) add('인수 위험 메시지 기재', 5, ir.slice(0, 60));
    else if (ir && !/특이 인수 위험 미검출/.test(ir)) add('인수 위험 메시지 기재', 8, ir.slice(0, 60));
    if (r.myeongse_available === false) add('매각물건명세서 미확보', 5, '명세서 미확보 — 열람 후 재확인 필요');
    /* 시세 초과 — 같은 용도 실거래 근거가 있을 때만 감점 (근거가 없으면 감점하지 않음) */
    var mr = null; try { mr = marketRefOf(a); } catch (e) { mr = null; }
    if (mr && mr.has && mr.excess) add('시세 초과 — 최저입찰가 > 추정 시세', 15,
      '최저입찰가 ' + eokTxt(mr.minBid * 1e8) + ' > ' + mr.basis + ' ' + eokTxt(mr.est * 1e8) + ' (' + mr.excessPct + '% 높음)');
    (terms || []).forEach(function (t) { if (!SCORE_TERM_RE.test(t)) neutral.push(t); });
    var total = ded.reduce(function (n, d) { return n + d.pts; }, 0);
    var score = Math.max(0, 100 - total);
    var band = scoreBandOf(score);
    return {
      score: score, gradeKey: band.key, gradeLabel: band.label, unknown: false, deductions: ded, neutral: neutral, totalDeduct: total,
      note: '수집된 권리 요약(현황조사서·매각물건명세서) 기준 — 말소기준권리·등기부(갑구·을구)는 미수집이라 점수에 반영되지 않았습니다.'
    };
  }
  /** 시세 비교 — 같은 용도 실거래(OAAB_RTMS)만 사용. 근거가 없으면 has:false (다른 용도 섞지 않음) */
  function marketRefOf(a) {
    var m = null; try { m = marketOf(a); } catch (e) { m = null; }
    if (!m || m.noLib || !m.sale) return { has: false, m: m };
    var est = estSaleFromMarket(a, m);
    if (est === null || est === undefined || !isFinite(est) || est <= 0) return { has: false, m: m };
    var ai = infoOf(a) || {};
    var appr = ai.appraisal, minBid = ai.minBid;
    var py = areaPyOf(a);
    var basis = (m.sale.medPpp && py) ? '평당가 중앙값 × ' + py.toLocaleString('ko-KR') + '평' : '실거래 중앙값';
    var excess = !!(minBid && minBid > est);
    return {
      has: true, m: m, est: est, appr: appr, minBid: minBid, basis: basis,
      apprPct: (appr && est) ? Math.round(appr / est * 1000) / 10 : null,
      minPct: (minBid && est) ? Math.round(minBid / est * 1000) / 10 : null,
      excess: excess,
      excessPct: excess ? Math.round((minBid / est - 1) * 1000) / 10 : null,
      medPpp: m.sale.medPpp, n: m.sale.n, from: m.sale.from, to: m.sale.to, myType: m.myType, dk: m.dk
    };
  }
  /* 목표 자기자본 수익률 — 권고 입찰가 최대선 계산 가정 (기본 20%) */
  var TARGET_RETURN_PCT = 20;
  /** 투자 관점 — 취득세·명도/수리비 등 부대비용 역산 기반 권고 입찰가 범위 / 최대선 + 목표 수익률 기준 손익 */
  function investPlan(a, c0) {
    var ai = infoOf(a) || {};
    var base = c0 || defaultCalc(a);
    var c = {}; for (var k in base) c[k] = base[k];
    var mr = marketRefOf(a);
    var est = mr.has ? mr.est : null;
    var minBid = ai.minBid;
    var taxRate = n0(c.taxRate);
    var extrasMan = n0(c.evictionMan) + n0(c.repairMan) + n0(c.miscMan);
    var targetPct = (c.targetPct !== undefined && c.targetPct !== null && isFinite(Number(c.targetPct))) ? Number(c.targetPct) : TARGET_RETURN_PCT;
    var out = {
      targetPct: targetPct, holdMonths: n0(c.holdMonths), market: mr, minBid: minBid, estSale: est, taxRate: taxRate, extrasMan: extrasMan,
      maxBid: null, min: null, atMax: null, unreachable: false, belowMin: false
    };
    if (minBid === null || minBid === undefined) return out;
    /* 사용자가 계산기에서 매도가를 직접 바꿨으면 그 값을, 아니면 같은 용도 실거래 추정 시세를 씁니다 */
    var saleEok = (base._saleEdited && n0(base.saleEok) > 0) ? n0(base.saleEok) : est;
    out.estSale = saleEok;
    out.saleSrc = (base._saleEdited && n0(base.saleEok) > 0) ? '계산기 입력 매도가' : '같은 용도 실거래';
    var cMin = {}; for (k in c) cMin[k] = c[k];
    cMin.bidEok = minBid; cMin.saleEok = saleEok !== null ? saleEok : 0;
    out.min = runCalc(a, cMin);
    if (saleEok === null) return out;   /* 시세 근거 부족 → 최대선·수익률 미산출 */
    function retAt(bidEok) {
      var cc = {}; for (k in c) cc[k] = c[k];
      cc.bidEok = bidEok; cc.saleEok = saleEok;
      var o = runCalc(a, cc);
      return o ? o.saleReturn : null;
    }
    var r0 = retAt(0.01);
    if (r0 === null || r0 < targetPct) { out.unreachable = true; return out; }
    var lo = 0.01, hi = Math.max(minBid * 2, saleEok * 1.2, 0.01);
    var guard = 0;
    while (guard++ < 12 && hi < saleEok * 4) { var rh = retAt(hi); if (rh !== null && rh < targetPct) break; hi *= 1.5; }
    for (var i = 0; i < 36; i++) {
      var mid = (lo + hi) / 2;
      var rr = retAt(mid);
      if (rr === null) { hi = mid; continue; }
      if (rr >= targetPct) lo = mid; else hi = mid;
    }
    out.maxBid = Math.floor(lo * 100) / 100;
    var ccM = {}; for (k in c) ccM[k] = c[k]; ccM.bidEok = out.maxBid; ccM.saleEok = saleEok;
    out.atMax = runCalc(a, ccM);
    out.belowMin = out.maxBid < minBid;
    return out;
  }

  /* ════════════════════════════════════════════════════════════════════
     1-c. 📖 경매 용어 인라인 해설 (물건 맥락 연동)
     ════════════════════════════════════════════════════════════════════
     사전 정의만 보여 주지 않고 '이 물건에서 이 항목이 어떤 상태인지'를 함께 보여 줍니다. */
  var TERMS = {
    malso: { name: '말소기준권리', def: '등기부에서 가장 먼저 설정된 권리(주로 근저당·가압류). 경매 낙찰로 말소되는 권리의 기준선입니다 — 이보다 늦은 등기·임차인은 소멸하고, 이보다 앞선 대항력 임차인 보증금은 인수될 수 있습니다.' },
    daehan: { name: '대항력', def: '임차인이 인도(점유)와 전입신고를 마쳐 임대차를 제3자에게 주장할 수 있는 힘. 말소기준권리보다 앞서 확정일자를 갖추면 보증금이 낙찰자에게 인수될 수 있습니다.' },
    baedang: { name: '배당요구종기', def: '임차인·채권자가 배당요구를 해야 하는 마감일. 이 안에 배당요구를 하지 않은 임차인은 배당에서 제외되며, 대항력이 있으면 낙찰자가 보증금을 인수할 수 있습니다.' },
    insu: { name: '인수권리', def: '낙찰로 소멸하지 않고 낙찰자가 그대로 떠안는 권리·부담(예: 선순위 임차인 보증금, 유치권, 법정지상권).' },
    myeongdo: { name: '명도', def: '점유자를 비우게 하는 절차. 임차인·유치권자가 있으면 협의 명도비나 소송 기간이 추가됩니다.' },
    yuchi: { name: '유치권', def: '공사대금 등 채권을 이유로 점유 중인 자가 목적물을 인도받을 때까지 돌려주지 않겠다고 주장하는 권리. 경매로 소멸하지 않아 인수 위험이 큽니다.' },
    beopjeong: { name: '법정지상권', def: '토지와 건물이 다른 소유자에게 속할 때 건물 소유자가 토지를 사용할 수 있는 권리. 경매로 소멸하지 않아 인수될 수 있습니다.' },
    hug: { name: 'HUG 우선매수권', def: '주택도시보증공사가 전세보증금을 대위변제한 뒤 임차인에게서 우선매수권을 넘겨받아 매각에서 먼저 살 수 있는 권리. 기재된 물건은 낙찰이 무산될 수 있습니다.' },
    choejeo: { name: '최저가율', def: '최저입찰가 ÷ 감정가. 유찰될수록 낮아지며 감정가 대비 현재 입찰 출발선을 보여 줍니다(실측·계산).' },
    yuchal: { name: '유찰', def: '입찰자가 없어 매각이 성립하지 않은 횟수. 유찰되면 법원이 최저매각가격을 낮춰(관행 20~30%) 새 기일을 정합니다.' },
    jeonse: { name: '전세가율', def: '전세 보증금 ÷ 물건 가격(감정가). 높을수록 임대 수익·역전세 위험을 함께 봐야 합니다.' },
    daejigwon: { name: '대지권미등기', def: '집합건물 대지권이 아직 등기되지 않은 상태. 대지권 등기 여부·면적을 등기부등본과 건축물대장으로 확인해야 합니다.' },
    sise: { name: '시세 초과', def: '최저입찰가가 같은 용도 실거래(국토부 신고) 추정 시세보다 높은 상태. 경쟁 없이 최저가로 낙찰받아도 시세보다 비쌀 수 있습니다.' }
  };
  function termChip(key, assetId) {
    var T = TERMS[key]; if (!T) return '';
    return '<span class="an-term" role="button" tabindex="0" data-an-term="' + esc(key) + '" data-an-asset="' + esc(assetId || '') + '" title="' + esc(T.name) + ' — 눌러서 이 물건 기준 해설 보기">' + esc(T.name) + '<i class="an-term-q" aria-hidden="true">?</i></span>';
  }
  function termKeyOfRow(k) {
    var s = String(k || '');
    if (s.indexOf('말소기준') >= 0) return 'malso';
    if (s.indexOf('대항력') >= 0) return 'daehan';
    if (s.indexOf('유치권') >= 0) return 'yuchi';
    if (s.indexOf('법정지상권') >= 0) return 'beopjeong';
    if (s.indexOf('HUG') >= 0) return 'hug';
    if (s.indexOf('배당요구') >= 0) return 'baedang';
    if (s.indexOf('대지권') >= 0) return 'daejigwon';
    return '';
  }
  function termInfo(key, a) {
    var T = TERMS[key]; if (!T) return null;
    var r = rightsData(a), ai = infoOf(a) || {}, rec = recOf(a) || {}, ex = rec.extra || {};
    var all = String(r.special_terms || '') + ' ' + String(r.inherit_risk || '');
    var senior = r.senior_deposit_sum || 0;
    var ctx = '';
    switch (key) {
      case 'malso':
        ctx = r.malso_date ? esc(r.malso_date) + ' (수집분)' : '미확인 — 등기부등본 미수집(인터넷등기소 원문 확인 필요)'; break;
      case 'daehan':
        ctx = !r.has ? '미확인 — 권리 요약(현황조사서·매각물건명세서) 미수집'
          : (senior > 0 ? '위험 — 선순위 인수 보증금 ' + manTxt(senior) + ' (추정 인수) · 대항력 요건은 전입일·확정일자·말소기준권리 대조 필요'
          : (/선순위임차/.test(all) ? '주의 — 선순위임차 표기 있음(보증금 미상) · 전입일·확정일자·말소기준권리 대조 필요'
          : (r.tenant_cnt !== null ? '임차인 ' + r.tenant_cnt + '명 · 선순위 인수 보증금 0(수집 요약) — 전입일·확정일자로 최종 판단' : '수집 요약상 선순위 임차 특이 없음(전입일·확정일자 대조 필요)'))); break;
      case 'baedang':
        ctx = ex.div ? esc(ex.div) + ' (수집 상세)' : '미확인 — 수집 상세 없음(법원경매정보 사건 화면에서 확인)'; break;
      case 'insu':
        ctx = !r.has ? '미확인 — 권리 요약 미수집'
          : (senior > 0 ? '인수 보증금 ' + manTxt(senior) + ' — 선순위 임차인 보증금'
          : (DANGER_RE.test(all) ? '인수 위험 기재: ' + esc(((all.match(DANGER_RE) || [''])[0])) : '수집 요약상 인수 권리 없음(미검출) — 특수조건: ' + esc(r.special_terms || '없음'))); break;
      case 'myeongdo':
        ctx = '점유 현황 미수집 — 현황조사서·매각물건명세서 원문 확인. 명도비는 아래 💰 계산기에 입력해 반영합니다.'; break;
      case 'yuchi':
        ctx = /유치권/.test(all) ? '기재 — 인수 가능성 있음(위험). 명세서·현황조사서 원문 대조 필수' : (r.has ? '기재 없음(수집 요약 기준)' : '미확인 — 권리 요약 미수집'); break;
      case 'beopjeong':
        ctx = /법정지상권|지상권|분묘기지권/.test(all) ? '기재 — ' + esc((all.match(/법정지상권|분묘기지권|지상권/) || [''])[0]) + ' 있음(인수 위험)' : (r.has ? '기재 없음(수집 요약 기준)' : '미확인 — 권리 요약 미수집'); break;
      case 'hug':
        ctx = (r.hug_priority && r.hug_priority !== '미확인') ? esc(r.hug_priority) + ' (수집 요약)' : '미확인 — 수집 요약 미기재(HUG 조회 필요)'; break;
      case 'choejeo':
        ctx = ai.ratio !== null ? ai.ratio + '% (실측) — 감정가 ' + (ai.appraisal !== null ? eokTxt(ai.appraisal * 1e8) : '-') + ' 대비 최저 ' + (ai.minBid !== null ? eokTxt(ai.minBid * 1e8) : '-') : '미확인 — 감정가·최저가 없음'; break;
      case 'yuchal':
        ctx = ai.failsN !== null ? (ai.failsN === 0 ? '신건 (유찰 0회)' : '유찰 ' + ai.failsN + '회') + ' (확정)' : '미확인'; break;
      case 'jeonse': {
        var mr = null; try { mr = marketOf(a); } catch (e) { mr = null; }
        if (mr && mr.rent && mr.rent.jeonseMed && ai.appraisal) {
          var jrPct = mr.rent.jeonseMed / ai.appraisal * 100;
          ctx = '전세 중앙값 ' + eokTxt(mr.rent.jeonseMed * 1e8) + ' ÷ 감정가 ' + eokTxt(ai.appraisal * 1e8) + ' = ' + jrPct.toFixed(1) + '% (같은 법정동 전월세 실거래 중앙값)' +
            (jrPct > 150 || jrPct < 10 ? ' — 면적·용도가 다른 표본이 섞여 지표가 왜곡될 수 있어 참고만 하세요' : '');
        }
        else ctx = '미확인 — 같은 법정동 전세 실거래 사례 없음'; break;
      }
      case 'daejigwon':
        ctx = /대지권미등기/.test(all) ? '기재 — 대지권 미등기(특수조건)' : (r.has ? '기재 없음(수집 요약 기준)' : '미확인 — 권리 요약 미수집'); break;
      case 'sise': {
        var mr2 = null; try { mr2 = marketRefOf(a); } catch (e2) { mr2 = null; }
        if (mr2 && mr2.has) ctx = mr2.excess ? '⚠ 시세 초과 — 최저입찰가 ' + eokTxt(mr2.minBid * 1e8) + ' 가 ' + mr2.basis + ' ' + eokTxt(mr2.est * 1e8) + ' 보다 ' + mr2.excessPct + '% 높음' : '해당 없음 — 최저입찰가가 같은 용도 실거래 추정 시세 이하(' + (mr2.minPct !== null ? mr2.minPct + '%' : '-') + ')';
        else ctx = '판단 불가 — 같은 용도 실거래(매매) 사례 없음'; break;
      }
    }
    return { name: T.name, def: T.def, ctx: ctx };
  }
  var TIP = { el: null, anchor: null };
  function closeTermPop() {
    if (TIP.el && TIP.el.parentNode) TIP.el.parentNode.removeChild(TIP.el);
    TIP.el = null; TIP.anchor = null;
  }
  function showTermPop(anchor, key, assetId) {
    closeTermPop();
    var a = findAsset(assetId); if (!a) return;
    var info = termInfo(key, a); if (!info) return;
    var el = document.createElement('div');
    el.className = 'an-termpop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', info.name + ' 해설');
    el.innerHTML = '<button type="button" class="an-termpop-x" aria-label="닫기">×</button>' +
      '<b>' + esc(info.name) + '</b><p>' + esc(info.def) + '</p>' +
      '<div class="an-termpop-ctx"><span>이 물건</span> ' + info.ctx + '</div>';
    document.body.appendChild(el);
    var rect = anchor.getBoundingClientRect();
    var w = el.offsetWidth, h = el.offsetHeight;
    var left = Math.min(window.innerWidth - w - 10, Math.max(10, rect.left - 8));
    var top = rect.bottom + 6;
    if (top + h > window.innerHeight - 10) top = Math.max(10, rect.top - h - 6);
    el.style.left = left + 'px'; el.style.top = top + 'px';
    TIP.el = el; TIP.anchor = anchor;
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
  /** 분위수(0~1) — 표본이 4건 미만이면 null (범위를 과장하지 않음) */
  function quantile(arr, p) {
    var a = arr.filter(function (x) { return x !== null && x !== undefined && isFinite(x); }).sort(function (x, y) { return x - y; });
    if (a.length < 4) return null;
    var pos = (a.length - 1) * p, lo = Math.floor(pos), hi = Math.ceil(pos);
    return a[lo] + (a[hi] - a[lo]) * (pos - lo);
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
      minPrice: Math.min.apply(null, poolSale.map(function (x) { return x.price; }).filter(function (v) { return v > 0; })),
      maxPrice: Math.max.apply(null, poolSale.map(function (x) { return x.price; }).filter(function (v) { return v > 0; })),
      p25Price: quantile(poolSale.map(function (x) { return x.price; }), 0.25),
      p75Price: quantile(poolSale.map(function (x) { return x.price; }), 0.75),
      medPpp: med(poolSale.map(function (x) { return x.ppp; })),
      minPpp: Math.min.apply(null, poolSale.map(function (x) { return x.ppp; }).filter(function (v) { return v > 0; })),
      maxPpp: Math.max.apply(null, poolSale.map(function (x) { return x.ppp; }).filter(function (v) { return v > 0; })),
      from: poolSale[poolSale.length - 1].date, to: poolSale[0].date,
      exact: exactSale.length,
      sameAsset: poolSale.filter(function (x) { return x.scope === '동일물건'; }).length,
      sameDong: poolSale.filter(function (x) { return x.scope !== '동일물건'; }).length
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
      jeonseMin: jeonse.length ? Math.min.apply(null, jeonse.map(function (x) { return x.deposit; })) : null,
      jeonseMax: jeonse.length ? Math.max.apply(null, jeonse.map(function (x) { return x.deposit; })) : null,
      wolseN: wolse.length, wolseDepMed: med(wolse.map(function (x) { return x.deposit; })),
      wolseMed: med(wolse.map(function (x) { return x.monthlyRent; })),
      wolseRentMin: wolse.length ? Math.min.apply(null, wolse.map(function (x) { return x.monthlyRent; })) : null,
      wolseRentMax: wolse.length ? Math.max.apply(null, wolse.map(function (x) { return x.monthlyRent; })) : null,
      from: allRent[allRent.length - 1].date, to: allRent[0].date,
      sameAsset: allRent.filter(function (x) { return x.scope === '동일물건'; }).length,
      sameDong: allRent.filter(function (x) { return x.scope !== '동일물건'; }).length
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
      targetPct: TARGET_RETURN_PCT,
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
      if (risk === 'mid' && (sf.gradeKey === 'danger' || sf.gradeKey === 'caution')) return;      /* 중간 — 위험·경고 제외 */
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

  /* ── 0~100 안전 점수 블록 (권리분석 상단) ── */
  function scoreBlockHTML(a, S) {
    var si = S.scoreInfo || scoreOf(a, S.rights, S.senior, S.terms);
    var h = '<div class="an-scorebox an-score-' + si.gradeKey + '" data-an-score="' + si.gradeKey + '">';
    if (si.score !== null) {
      h += '<div class="an-score-dial"><b>' + si.score + '</b><span>/100</span><i>안전 점수</i></div>' +
        '<div class="an-score-body">' +
          '<div class="an-score-top"><span class="an-grade an-grade-' + si.gradeKey + '">' + esc(si.gradeLabel) + '</span>' +
          '<span class="an-score-scale">80~100 안전 · 60~79 주의 · 40~59 경고 · 0~39 위험</span>' + G.calc + '</div>';
      if (si.deductions && si.deductions.length) {
        h += '<ul class="an-deduct">' + si.deductions.map(function (d) {
          return '<li><b>−' + d.pts + '</b> <span>' + esc(d.label) + '</span>' + (d.note ? ' <i>' + esc(d.note) + '</i>' : '') + '</li>';
        }).join('') + '</ul>';
      } else {
        h += '<p class="an-deduct-none">감점 요인 없음 — 수집된 권리 요약 기준</p>';
      }
      if (si.neutral && si.neutral.length) h += '<p class="an-deduct-neutral">중립 특수조건(감점 없음): ' + si.neutral.map(esc).join(', ') + '</p>';
      h += '<p class="an-score-note">' + esc(si.note) + '</p>';
      h += '</div>';
    } else {
      h += '<div class="an-score-dial na"><b>미수집</b><span>점수 미산출</span></div>' +
        '<div class="an-score-body">' +
          '<div class="an-score-top"><span class="an-grade an-grade-na">미수집(등기·명세서)</span>' +
          '<span class="an-score-scale">80~100 안전 · 60~79 주의 · 40~59 경고 · 0~39 위험</span> ' + G.na + '</div>' +
          '<p class="an-score-note">' + esc(si.note) + ' 권리 요약(§RIGHTS)이 확보된 물건만 0~100 점수를 산출합니다.</p>' +
        '</div>';
    }
    h += '</div>';
    return h;
  }

  /* ── 3축 교차 요약 패널 (권리 · 시세 · 투자) — 요이땅 3AI 교차 리포트 참고 ── */
  function crossPanelHTML(a, c0) {
    var c = c0 || (UI.calc && UI.calc.assetId === a.id ? UI.calc : defaultCalc(a));
    var S = safetyOf(a), r = S.rights, si = S.scoreInfo;
    var ai = infoOf(a) || {};
    var all = String(r.special_terms || '') + ' ' + String(r.inherit_risk || '');
    var mr = marketRefOf(a);
    var plan = investPlan(a, c);
    function T(k) { return termChip(k, a.id); }
    var h = '<div class="an-cross3">';

    /* ①  권리 관점 */
    var insuTxt = !r.has ? '미확인' : (S.inheritAmt !== null && S.inheritAmt > 0 ? '인수 보증금 ' + manTxt(S.inheritAmt) : (DANGER_RE.test(all) ? '인수 위험 기재' : '인수 권리 없음(미검출)'));
    var daeTxt = !r.has ? '미확인' : (S.senior > 0 ? '위험 · 선순위 보증금 ' + manTxt(S.senior) : (/선순위임차/.test(all) ? '주의 · 선순위임차 표기' : '특이 없음(수집 요약)'));
    h += '<section class="an-cross-col an-cross-rights an-sg-' + si.gradeKey + '" data-an-cross-col="rights">' +
      '<div class="an-cross-h"><span class="an-ci">⚖️</span><h4>권리 관점</h4>' +
      (si.score !== null
        ? '<span class="an-score-pill an-sg-' + si.gradeKey + '">' + si.score + '점 · ' + esc(si.gradeLabel) + '</span>'
        : '<span class="an-score-pill an-sg-na" title="등기·명세서 미수집 — 점수를 주지 않습니다">미수집(등기·명세서)</span>') +
      '</div>' +
      '<dl class="an-cross-dl">' +
        '<dt>' + T('malso') + '</dt><dd>' + (r.malso_date ? esc(r.malso_date) + ' ' + G.pub : '미수집 ' + G.na) + ' <i>' + (r.malso_date ? '매각물건명세서 수집분 · 등기부 원문 대조 필요' : '등기부·명세서 미수집') + '</i></dd>' +
        '<dt>' + T('insu') + '</dt><dd>' + esc(insuTxt) + '</dd>' +
        '<dt>' + T('daehan') + '</dt><dd>' + esc(daeTxt) + '</dd>' +
      '</dl>' +
      '<p class="an-cross-foot">' + (si.deductions && si.deductions.length
        ? '감점 ' + si.deductions.length + '건 — ' + esc(si.deductions.slice(0, 2).map(function (d) { return d.label; }).join(', ')) + (si.deductions.length > 2 ? ' 외' : '')
        : (r.has ? '감점 요인 없음(수집 요약 기준)' : '권리 요약 없음 — 등기부등본·매각물건명세서 확인 필요')) + '</p>' +
    '</section>';

    /* ②  시세 관점 — 같은 용도 실거래만 */
    h += '<section class="an-cross-col an-cross-market" data-an-cross-col="market">' +
      '<div class="an-cross-h"><span class="an-ci">📈</span><h4>시세 관점</h4>' +
      (mr.has && mr.excess ? '<span class="an-cross-warn" title="최저입찰가가 같은 용도 실거래 추정 시세를 웃돕니다">⚠ 시세 초과</span>' : '') +
      '</div>';
    if (mr.has) {
      h += '<dl class="an-cross-dl">' +
        '<dt>감정가 ÷ 실거래 시세</dt><dd><b>' + (mr.apprPct !== null ? mr.apprPct + '%' : '-') + '</b> <i>감정가 ' + (mr.appr !== null ? eokTxt(mr.appr * 1e8) : '-') + ' · 추정 시세 ' + eokTxt(mr.est * 1e8) + '</i></dd>' +
        '<dt>최저가 ÷ 실거래 시세</dt><dd><b>' + (mr.minPct !== null ? mr.minPct + '%' : '-') + '</b> <i>' + esc(mr.basis) + '</i></dd>' +
        '<dt>실거래 표본</dt><dd>' + esc(mr.n + '건 · 같은 용도(' + mr.myType + ')') + ' <i>' + esc((mr.from || '-') + ' ~ ' + (mr.to || '-')) + '</i> ' + G.real + '</dd>' +
        '</dl>' +
        (mr.excess
          ? '<p class="an-cross-alert">⚠ 시세 초과 — 최저입찰가 ' + eokTxt(mr.minBid * 1e8) + ' > 추정 시세 ' + eokTxt(mr.est * 1e8) + ' (' + mr.excessPct + '% 높음). ' + T('sise') + ' ' + G.calc + '</p>'
          : '<p class="an-cross-foot">감정가·최저가 모두 같은 용도 실거래 추정 시세 이하입니다. ' + G.calc + '</p>');
    } else {
      h += '<div class="an-empty">시세 근거 부족 — 같은 용도(' + esc(sectorLabel(sectorOf(a))) + ' · ' + esc(rtmsTypeOf(a)) + ') 매매 실거래 사례가 없어 괴리율을 산출하지 않습니다. ' + G.na + '</div>';
    }
    h += '</section>';

    /* ③  투자 관점 — 취득세·부대비용 역산 기반 권고 입찰가 범위 / 최대선 */
    h += '<section class="an-cross-col an-cross-invest" data-an-cross-col="invest">' +
      '<div class="an-cross-h"><span class="an-ci">💰</span><h4>투자 관점</h4>' +
      (plan.maxBid !== null && !plan.belowMin ? '<span class="an-score-pill an-sg-safe">권고 범위 확보</span>' : (estTag(plan))) +
      '</div>';
    if (plan.min) {
      var minOut = plan.min;
      h += '<dl class="an-cross-dl">' +
        '<dt>' + T('myeongdo') + ' · 취득세·부대비용</dt><dd>' + manTxt(plan.min.tax) + ' <i>취득세 ' + plan.taxRate + '%</i> + ' + manTxt(plan.extrasMan * 1e4) + ' <i>부대비용</i></dd>' +
        '<dt>최저가 낙찰 시 취득원가</dt><dd><b>' + eokTxt(minOut.totalCost) + '</b> <i>자기자본 ' + eokTxt(minOut.equity) + '</i></dd>';
      if (plan.estSale !== null) {
        h += '<dt>최저가 낙찰 시 매도 손익</dt><dd><b class="' + (minOut.saleProfit >= 0 ? 'an-good' : 'an-bad') + '">' + (minOut.saleProfit >= 0 ? '+' : '') + eokTxt(minOut.saleProfit) + ' · ' + pctTxt(minOut.saleReturn, 1) + '</b> <i>매도가 ' + eokTxt(plan.estSale * 1e8) + ' (' + esc(plan.saleSrc) + ')</i></dd>';
        if (plan.maxBid !== null && !plan.belowMin) {
          h += '<dt>권고 입찰가 범위 · 최대선</dt><dd><b class="an-good">' + eokTxt(plan.minBid * 1e8) + ' ~ ' + eokTxt(plan.maxBid * 1e8) + '</b> <i>최대선 ' + eokTxt(plan.maxBid * 1e8) + ' — 목표 자기자본 수익률 ' + plan.targetPct + '% 기준</i></dd>';
        } else if (plan.maxBid !== null) {
          h += '<dt>권고 입찰가 범위 · 최대선</dt><dd><b class="an-bad">권고 입찰 불가</b> <i>최대선 ' + eokTxt(plan.maxBid * 1e8) + ' < 최저입찰가 ' + eokTxt(plan.minBid * 1e8) + ' — 목표 수익률 ' + plan.targetPct + '% 미달</i></dd>';
        } else {
          h += '<dt>권고 입찰가 범위 · 최대선</dt><dd><b class="an-bad">미산출</b> <i>이 매도가 가정으로는 목표 수익률 ' + plan.targetPct + '% 확보 불가</i></dd>';
        }
      } else {
        h += '<dt>권고 입찰가 범위 · 최대선</dt><dd><b>시세 근거 부족</b> <i>같은 용도 실거래가 없어 최대선·손익을 미산출</i></dd>';
      }
      h += '</dl>' +
        '<p class="an-cross-foot">취득세율 ' + plan.taxRate + '% · 목표 자기자본 수익률 ' + plan.targetPct + '% 가정 · 부대비용은 계산기 입력값(명도·수리·기타)입니다. 아래 💰 계산기 입력을 바꾸면 이 요약도 다시 계산됩니다. ' + G.est + '</p>';
    } else {
      h += '<div class="an-empty">최저입찰가 미확인 — 투자 역산을 계산할 수 없습니다. ' + G.na + '</div>';
    }
    h += '</section></div>';
    return h;
  }
  /* estTag 는 crossPanelHTML 안에서 호출하기 전에 선언되도록 밖으로 꺼 둔 보조 함수 */
  function estTag(plan) {
    if (!plan || plan.estSale === null) return '<span class="an-score-pill an-sg-na">시세 근거 부족</span>';
    if (plan.maxBid === null) return '<span class="an-score-pill an-sg-danger">목표 수익률 미달</span>';
    if (plan.belowMin) return '<span class="an-score-pill an-sg-danger">최대선 < 최저가</span>';
    if (plan.maxBid !== null && !plan.belowMin) return '<span class="an-score-pill an-sg-safe">권고 범위 확보</span>';
    return '';
  }

  function safetyHTML(a, S) {
    var r = S.rights;
    var h = '<section class="an-card an-safety an-grade-' + S.gradeKey + '" data-an-sec="safety">';
    h += '<div class="an-ch"><span class="an-ci">🛡</span><h4>입찰 안전성 판정</h4>' +
      '<span class="an-grade an-grade-' + S.gradeKey + '">' + esc(S.gradeLabel) + '</span>' +
      '<span class="an-cs">말소기준권리 → 인수/소멸 권리 → 인수금액 → 안전 점수·등급</span></div>';
    h += scoreBlockHTML(a, S);
    h += '<p class="an-lead">' + esc(S.headline) + '</p>';
    h += '<div class="an-kpis">' +
      '<div class="an-kpi"><span>인수 금액 추정</span><b>' + (S.inheritAmt !== null ? eokTxt(S.inheritAmt) : '미확인') + '</b><i>' + (S.inheritAmt === 0 ? '수집 요약상 인수 권리 없음' : (S.inheritAmt !== null ? '선순위 보증금 합계' : '권리 요약 없음')) + '</i></div>' +
      '<div class="an-kpi"><span>' + termChip('malso', a.id) + '</span><b>미확인</b><i>사유: 등기부 미수집</i></div>' +
      '<div class="an-kpi"><span>선순위 보증금</span><b>' + (r.has ? (r.senior_deposit_sum !== null ? manTxt(r.senior_deposit_sum) : '미확인') : '미확인') + '</b><i>' + (r.has ? G.pub : '권리 요약 없음') + '</i></div>' +
      '<div class="an-kpi"><span>매각물건명세서</span><b>' + (r.myeongse_available === null ? '미확인' : (r.myeongse_available ? '확보' : '미확보')) + '</b><i>' + (r.has ? G.pub : G.na) + '</i></div>' +
      '</div>';
    h += '<div class="an-tb-wrap"><table class="an-tb an-tb-safety"><thead><tr><th>권리 항목</th><th>판정</th><th>근거</th><th>확인 출처</th></tr></thead><tbody>';
    S.rows.forEach(function (x) {
      var tk = termKeyOfRow(x.k);
      h += '<tr class="an-v-' + x.cls + '"><th>' + (tk ? termChip(tk, a.id) : esc(x.k)) + '</th><td><span class="an-v">' + esc(x.v) + '</span></td><td class="an-basis">' + esc(x.why) + '</td><td class="an-srcc">' + esc(x.src) + '</td></tr>';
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
    var asof = esc((window.OAAB_RTMS && window.OAAB_RTMS.summary && window.OAAB_RTMS.summary().asOf) || '2026-12-21');
    var h = '<section class="an-card an-sec" data-an-sec="market" id="anSecMarket">';
    h += '<div class="an-ch"><span class="an-ci">📈</span><h4>② 주변 시세 (실거래 기반)</h4><span class="an-cs">국토부 실거래 신고(OAAB_RTMS) · 기준일 ' + asof + ' · 동일 법정동(동 단위) · 같은 용도만 사용</span></div>';
    if (m.noLib) { h += '<div class="an-empty">국토부 실거래 데이터를 불러오지 못했습니다 — ' + G.na + '</div>'; }
    else {
      if (m.sale) {
        h += '<div class="an-range" aria-label="실거래 매매가 범위">' +
          '<div><span>거래가 범위 <small>최저~최고</small></span><b>' + eokTxt(m.sale.minPrice * 1e8) + ' ~ ' + eokTxt(m.sale.maxPrice * 1e8) + '</b></div>' +
          '<div><span>중앙값</span><b>' + eokTxt(m.sale.medPrice * 1e8) + '</b></div>' +
          '<div><span>사분위 범위 <small>25~75%</small></span><b>' + (m.sale.p25Price && m.sale.p75Price ? eokTxt(m.sale.p25Price * 1e8) + ' ~ ' + eokTxt(m.sale.p75Price * 1e8) : '표본 부족(4건 미만)') + '</b></div>' +
          '<div><span>평당가 범위</span><b>' + (m.sale.minPpp && m.sale.maxPpp ? Math.round(m.sale.minPpp).toLocaleString('ko-KR') + ' ~ ' + Math.round(m.sale.maxPpp).toLocaleString('ko-KR') + '만원/평' : '-') + '</b></div>' +
          '</div>' +
          '<div class="an-kpis">' +
          '<div class="an-kpi"><span>실거래 표본</span><b>' + m.sale.n + '건</b><i>' + esc(m.sale.from + ' ~ ' + m.sale.to) + ' · ' + esc(m.myType) + ' 용도 일치</i></div>' +
          '<div class="an-kpi"><span>거래가 중앙값</span><b>' + (m.sale.medPrice ? eokTxt(m.sale.medPrice * 1e8) : '-') + '</b><i>' + G.real + ' · ' + esc(m.myType) + ' 용도 일치 ' + (m.sale.exact || 0) + '건</i></div>' +
          '<div class="an-kpi"><span>평당가 중앙값</span><b>' + (m.sale.medPpp ? Math.round(m.sale.medPpp).toLocaleString('ko-KR') + '만원/평' : '-') + '</b><i>' + G.calc + '</i></div>' +
          '<div class="an-kpi"><span>표본 거리 · 구성</span><b>동일 법정동 ' + esc(m.dk || '-') + '</b><i>동일물건 ' + (m.sale.sameAsset || 0) + '건 · 같은 동 ' + (m.sale.sameDong || 0) + '건 (반경 km 미수집 · 동 단위)</i></div>' +
          '</div>';
        if (m.sale.medPrice) {
          var appr = (infoOf(a) || {}).appraisal;
          if (appr) {
            var pctOf = (appr / m.sale.medPrice) * 100;
            h += '<div class="an-note an-note-em">감정가 ÷ 실거래 중앙값 = <b>' + pctOf.toFixed(1) + '%</b> — ' + (pctOf <= 100 ? '실거래 시세 대비 감정가가 낮거나 비슷합니다.' : '감정가가 실거래 중앙값보다 ' + (pctOf - 100).toFixed(1) + '% 높습니다.') + ' ' + G.calc + ' <i>(용도·면적·층이 다를 수 있어 참고)</i> ' + termChip('sise', a.id) + '</div>';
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
    h += '<div class="an-sub-h">🏠 전월세 시세 · 임대료 → 자본환원율(수익률)</div>';
    h += '<section class="an-sec an-rentsec" data-an-sec="rent"><div class="an-ch"><span class="an-ci">🏠</span><h4>전월세 시세 — 전세·월세 기준</h4><span class="an-cs">전월세 실거래 신고 · 전환율 기준 · 동일 법정동</span></div>';
    if (m.noLib) { h += '<div class="an-empty">' + G.na + '</div>'; }
    else if (m.rent) {
      var rs = m.rent;
      h += '<div class="an-kpis">' +
        '<div class="an-kpi"><span>전월세 표본</span><b>' + rs.n + '건</b><i>전세 ' + rs.jeonseN + ' · 월세 ' + rs.wolseN + ' · ' + esc(rs.from + ' ~ ' + rs.to) + '</i></div>' +
        '<div class="an-kpi"><span>전세 보증금 범위 · 중앙값</span><b>' + (rs.jeonseMed ? eokTxt(rs.jeonseMed * 1e8) : '-') + '</b><i>' + (rs.jeonseMed ? (rs.jeonseMin ? eokTxt(rs.jeonseMin * 1e8) + ' ~ ' + eokTxt(rs.jeonseMax * 1e8) + ' · ' : '') + G.real : G.na + ' 표본 없음') + '</i></div>' +
        '<div class="an-kpi"><span>월세 범위 · 중앙값</span><b>' + (rs.wolseMed ? rs.wolseMed.toLocaleString('ko-KR') + '만원' : '-') + '</b><i>' + (rs.wolseMed ? (rs.wolseRentMin ? rs.wolseRentMin.toLocaleString('ko-KR') + '~' + rs.wolseRentMax.toLocaleString('ko-KR') + '만원 · ' : '') + '보증금 ' + eokTxt((rs.wolseDepMed || 0) * 1e8) + ' · ' + G.real : G.na + ' 표본 없음') + '</i></div>' +
        '<div class="an-kpi"><span>전월세전환율</span><b>' + (RENT_CONV * 100).toFixed(1) + '%</b><i>한국부동산원 주택종합 2026-09 · ' + G.pub + '</i></div>' +
        '</div>';
      /* 임대료 → 자본환원율 — 같은 동 매매 중앙값 대비 */
      var rentMonthlyW = 0;
      if (rs.wolseMed) rentMonthlyW = rs.wolseMed * 1e4 + (rs.wolseDepMed || 0) * 1e8 * RENT_CONV / 12;
      else if (rs.jeonseMed) rentMonthlyW = rs.jeonseMed * 1e8 * RENT_CONV / 12;
      if (rentMonthlyW && m.sale && m.sale.medPrice) {
        var capOnSale = (rentMonthlyW * 12 * (1 - 0.05)) / (m.sale.medPrice * 1e8) * 100;
        h += '<div class="an-note an-note-em">임대료 → 자본환원율(수익률): 월 환산 임대료 ' + manTxt(rentMonthlyW) + ' × 12 × (1−공실 5%) ÷ 실거래 중앙값 ' + eokTxt(m.sale.medPrice * 1e8) + ' = <b>' + pctTxt(capOnSale, 1) + '</b> ' + G.calc + ' <i>(전세 보증금은 전환율 ' + (RENT_CONV * 100).toFixed(1) + '%로 월세 환산 · 표본 ' + rs.n + '건)</i></div>';
      } else {
        h += '<div class="an-note">임대료 → 자본환원율: ' + (rentMonthlyW ? '같은 용도 매매 실거래 중앙값이 없어 산출하지 않습니다' : '전월세 표본이 없어 산출하지 않습니다') + ' ' + G.na + '</div>';
      }
      var ai = infoOf(a) || {};
      if (rs.jeonseMed && ai.appraisal) {
        var jr = rs.jeonseMed / ai.appraisal * 100;
        h += '<div class="an-note an-note-em">' + termChip('jeonse', a.id) + ' (전세 중앙값 ÷ 감정가) = <b>' + jr.toFixed(1) + '%</b> ' + G.calc + ' — 전세 보증금으로 임대 시 <b>임대수익률</b>은 전환율 기준으로 계산됩니다.</div>';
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
    h += '</section></section>';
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
    /* 🏗️ 3D 입체 보기 — 사전 생성 외관 캐시를 즉시 불러와 게임 톤 매스로 보여 줍니다 (2026-12-21) */
    h += '<div class="an-3dbar">' +
      '<button type="button" class="an-btn primary" data-an-act="open3d" data-an-3did="' + esc(a.id) + '">🏗️ 3D 입체 보기</button>' +
      '<span class="an-3dnote">건물 외관을 게임 톤 매스로 개략 재현 — 외관 재질·매스는 사전 생성 캐시에서 즉시 로드 · 지적도·도로 스냅은 개략</span></div>';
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
    var h = '<section class="an-card an-sec" data-an-sec="tenant"><div class="an-ch"><span class="an-ci">👥</span><h4>임차인 · 점유 · ' + termChip('daehan', a.id) + '</h4><span class="an-cs">현황조사서·매각물건명세서 수집분 · 실명은 원천 마스킹</span></div>';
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
      '<tr><th>' + termChip('baedang', a.id) + '</th><td>' + (ex.div ? esc(ex.div) + ' ' + G.pub : na('수집 상세 없음')) + '</td></tr>' +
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
        '<tr><th>' + termChip('yuchi', a.id) + '</th><td>' + (/유치권/.test(r.special_terms + ' ' + r.inherit_risk) ? '<span class="an-v danger">기재 — 원문 대조 필수</span>' : '기재 없음 ' + G.pub) + '</td></tr>' +
        '<tr><th>' + termChip('beopjeong', a.id) + ' · 분묘기지권</th><td>' + (/법정지상권|지상권|분묘기지권/.test(r.special_terms + ' ' + r.inherit_risk) ? '<span class="an-v danger">기재 — 원문 대조</span>' : '기재 없음 ' + G.pub) + '</td></tr>' +
        '<tr><th>선순위 임차인·가처분</th><td>' + (/선순위임차|가처분/.test(r.special_terms + ' ' + r.inherit_risk) ? '<span class="an-v warn">기재 — 대항력·가처분 확인</span>' : '기재 없음 ' + G.pub) + '</td></tr>' +
        '<tr><th>농지취득자격증명(농지·임야)</th><td>' + (/(전|답|과수원|농지|임야)/.test(String((recOf(a) || {}).jimok || '') + ' ' + String((recOf(a) || {}).usage || '')) ? '대상 가능 — 농지취득자격증명 필요 여부 확인 ' + G.est : (/(대|전|답|임야|잡종지|공장용지|지목)/.test(String((recOf(a) || {}).jimok || '')) ? '토지 물건 — 지목 기준 확인 필요' : '해당 없음(건물) ' + G.pub)) + '</td></tr>' +
        '<tr><th>' + termChip('daejigwon', a.id) + ' · 위반건축물</th><td>' + (/위반건축물|대지권미등기/.test(r.special_terms + ' ' + r.inherit_risk) ? '<span class="an-v warn">기재 — 시정명령·대지권 확인</span>' : '기재 없음 ' + G.pub) + '</td></tr>' +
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


  /* ════════════════════════════════════════════════════════════════════
     5-b. 2026-12-21 전면 재설계 — 5개 핵심 섹션 + 공적 자료
       ① 권리관계·말소기준권리  ② 주변 시세(실거래)  ③ 적정 매입가
       ④ 매도·출구 시나리오    ⑤ 권리·실무 이슈 체크리스트  ⑥ 공적 자료
     값은 만들지 않습니다. 없는 항목은 '미수집'과 사유·확인 경로를 함께 표시합니다.
     ════════════════════════════════════════════════════════════════════ */

  /** 수집 진행률 — 현재 화면 DB의 경·공매 물건 기준 (권리 요약 / 인덱스 상세 / 공적자료) */
  var PROG_CACHE = { sig: '', out: null };
  function docsProgress() {
    var base = assetsBase();
    var sig = String(base.length) + ':' + (base[0] ? base[0].updated_at : '');
    if (PROG_CACHE.sig === sig && PROG_CACHE.out) return PROG_CACHE.out;
    var total = 0, idx = 0, rights = 0, pdf = 0, curst = 0, landUse = 0, detail = 0;
    for (var i = 0; i < base.length; i++) {
      var a = base[i];
      if (!isAuction(a)) continue;
      total++;
      var rec = recOf(a);
      if (rec) idx++;
      var d = docsOf(a) || {};
      if (d.detail || rec) detail++;
      if (d.pdf) pdf++;
      if (d.curst) curst++;
      if (d.landUse) landUse++;
      if (rightsData(a).has) rights++;
    }
    var out = { total: total, index: idx, rights: rights, pdf: pdf, curst: curst, landUse: landUse, detail: detail,
      indexPct: total ? Math.round(idx / total * 1000) / 10 : 0, rightsPct: total ? Math.round(rights / total * 1000) / 10 : 0 };
    PROG_CACHE = { sig: sig, out: out };
    return out;
  }
  function progressStripHTML() {
    var pr = docsProgress();
    return '<div class="an-progress" aria-label="자료 수집 진행률">' +
      '<span>경·공매 <b>' + pr.total.toLocaleString('ko-KR') + '건</b></span>' +
      '<span>상세 인덱스 <b>' + pr.index.toLocaleString('ko-KR') + '</b>/' + pr.total.toLocaleString('ko-KR') + ' (' + pr.indexPct + '%)</span>' +
      '<span>권리 요약 <b>' + pr.rights.toLocaleString('ko-KR') + '</b> (' + pr.rightsPct + '%)</span>' +
      '<span>매각물건명세서 <b>' + pr.pdf.toLocaleString('ko-KR') + '</b></span>' +
      '<span>현황조사서 <b>' + pr.curst.toLocaleString('ko-KR') + '</b></span>' +
      '<span>용도지역 <b>' + pr.landUse.toLocaleString('ko-KR') + '</b></span>' +
      '<span class="na">건축물대장 <b>0</b> · API 키 승인 필요</span>' +
      '</div>';
  }

  /** 월 현금흐름 + 잔여 대출 상환까지 반영한 연환산 IRR(%) — 계산 불가하면 null */
  function irrAnnual(equity, monthlyCF, terminal, months) {
    if (!(equity > 0) || !(months > 0) || !isFinite(terminal)) return null;
    function npv(r) {
      var v = -equity, d = 1;
      for (var i = 1; i <= months; i++) { d *= (1 + r); v += monthlyCF / d; }
      return v + terminal / d;
    }
    var lo = -0.9999, hi = 2.0;
    var vlo = npv(lo), vhi = npv(hi);
    if (!isFinite(vlo) || !isFinite(vhi) || vlo * vhi > 0) return null;
    for (var k = 0; k < 80; k++) {
      var mid = (lo + hi) / 2;
      if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid;
    }
    var mr = (lo + hi) / 2;
    var out = (Math.pow(1 + mr, 12) - 1) * 100;
    return isFinite(out) ? Math.round(out * 10) / 10 : null;
  }

  /** ①~⑤ 한눈 요약 + 번호 이동 */
  function fiveSummaryHTML(a, c0) {
    var c = c0 || (UI.calc && UI.calc.assetId === a.id ? UI.calc : defaultCalc(a));
    var S = safetyOf(a), r = S.rights, si = S.scoreInfo;
    var ai = infoOf(a) || {};
    var mr = marketRefOf(a);
    var plan = investPlan(a, c);
    var ck = checklistItems(a);
    var needN = ck.filter(function (x) { return x.status === '확인 필요'; }).length;
    var missN = ck.filter(function (x) { return x.status === '미수집'; }).length;
    var okN = ck.filter(function (x) { return x.status === '해당없음'; }).length;
    var d = docsOf(a) || {};
    var malsoTxt = d.malsoDate ? d.malsoDate + (d.malsoKind ? ' ' + d.malsoKind : '') + ' ' + G.pub : '미수집 ' + G.na;
    var estSaleTxt = mr.has ? eokTxt(mr.est * 1e8) + ' <i>· 표본 ' + mr.n + '건</i>' : '시세 근거 부족';
    var fairTxt = (plan.estSale === null) ? '미산출' : (plan.maxBid !== null && !plan.belowMin ? eokTxt(plan.maxBid * 1e8) : (plan.maxBid !== null ? '권고 불가' : '미산출'));
    var exitTxt = '미산출';
    if (plan.min && plan.estSale !== null) exitTxt = (plan.min.saleProfit >= 0 ? '+' : '') + eokTxt(plan.min.saleProfit) + ' · ' + pctTxt(plan.min.saleReturn, 0);
    function tile(no, key, title, main, sub, cls) {
      return '<button type="button" class="an-five-tile' + (cls ? ' ' + cls : '') + '" data-an-go="' + key + '">' +
        '<span class="an-five-no">' + no + '</span><span class="an-five-k">' + title + '</span>' +
        '<b>' + main + '</b><i>' + sub + '</i></button>';
    }
    var h = '<div class="an-five" aria-label="권리분석 5개 핵심 요약">' +
      tile('①', 'rights', '권리·말소기준', si.score !== null ? si.gradeLabel + ' ' + si.score + '점' : '미수집', '말소기준 ' + malsoTxt + ' · 인수 ' + (S.inheritAmt !== null ? eokTxt(S.inheritAmt) : '미수집'), 'an-sg-' + si.gradeKey) +
      tile('②', 'market', '주변 시세(실거래)', mr.has ? estSaleTxt : '표본 부족', mr.has ? '감정가 대비 ' + (mr.apprPct !== null ? mr.apprPct + '%' : '-') + ' · 최저가 대비 ' + (mr.minPct !== null ? mr.minPct + '%' : '-') : '같은 용도 실거래 없음', '') +
      tile('③', 'fair', '적정 매입가(상한)', fairTxt, '목표 자기자본 ' + plan.targetPct + '% · 보유 ' + (plan.holdMonths || n0(c.holdMonths)) + '개월 가정', fairTxt !== '미산출' && fairTxt !== '권고 불가' ? 'an-sg-safe' : '') +
      tile('④', 'exit', '매도·출구(최저가 기준)', exitTxt, plan.estSale !== null ? '매도가 ' + eokTxt(plan.estSale * 1e8) + ' · ' + esc(plan.saleSrc || '') : '시세 근거 부족', '') +
      tile('⑤', 'checklist', '권리·실무 이슈', '확인 필요 ' + needN + ' · 미수집 ' + missN, '해당없음 ' + okN + ' · 항목별 판정 아래 표', needN ? 'an-sg-warn' : '') +
      '</div>';
    return h;
  }

  /** ① 권리관계 · 말소기준권리 */
  function rightsCoreHTML(a, S) {
    var r = S.rights;
    var rec = recOf(a) || {}, ex = rec.extra || {};
    var d = docsOf(a) || {};
    var all = String(r.special_terms || '') + ' ' + String(r.inherit_risk || '');
    var malsoTxt = d.malsoDate ? esc(d.malsoDate) + (d.malsoKind ? ' ' + esc(d.malsoKind) : '') + ' ' + G.pub : '미수집';
    var miss = [];
    miss.push('등기사항전부증명서 갑구(소유권 변동·경매개시결정)');
    miss.push('등기사항전부증명서 을구(근저당·가압류·가처분·전세권)');
    if (!d.malsoDate) miss.push('말소기준권리(등기 최선순위 설정일)');
    miss.push('배당순위·예상 배당액(배당표)');
    if (!ex.div && !d.div) miss.push('배당요구종기');
    var h = '<section class="an-card an-safety an-grade-' + S.gradeKey + '" data-an-sec="rights" id="anSecRights">';
    h += '<div class="an-ch"><span class="an-ci">⚖️</span><h4>① 권리관계 · 말소기준권리</h4>' +
      '<span class="an-grade an-grade-' + S.gradeKey + '">' + esc(S.gradeLabel) + '</span>' +
      '<span class="an-cs">등기 갑구·을구 → 말소기준 → 인수/소멸 → 인수금액 → 배당</span></div>';
    h += scoreBlockHTML(a, S);
    h += '<p class="an-lead">' + esc(S.headline) + '</p>';
    h += '<div class="an-kpis">' +
      '<div class="an-kpi"><span>인수 금액 추정</span><b>' + (S.inheritAmt !== null ? eokTxt(S.inheritAmt) : '미수집') + '</b><i>' + (S.inheritAmt === 0 ? '수집 요약상 인수 권리 없음' : (S.inheritAmt !== null ? '선순위 임차인 보증금 합계(배당 제외 몫)' : '권리 요약 없음')) + '</i></div>' +
      '<div class="an-kpi"><span>' + termChip('malso', a.id) + '</span><b>' + malsoTxt + '</b><i>' + (d.malsoDate ? '출처: 매각물건명세서(수집분) · ' + esc(d.malsoSource || '법원경매정보 PDF') : '사유: 등기부·명세서 최선순위 설정일 미수집') + '</i></div>' +
      '<div class="an-kpi"><span>선순위 보증금(인수)</span><b>' + (r.has ? (r.senior_deposit_sum !== null ? manTxt(r.senior_deposit_sum) : '미수집') : '미수집') + '</b><i>' + (r.has ? G.pub + ' 현황조사서·명세서' : '권리 요약 없음') + '</i></div>' +
      '<div class="an-kpi"><span>매각물건명세서</span><b>' + (r.myeongse_available === null ? '미수집' : (r.myeongse_available ? '확보' : '미확보')) + '</b><i>' + (r.has ? G.pub : G.na) + '</i></div>' +
      '</div>';
    h += '<div class="an-tb-wrap"><table class="an-tb an-tb-safety"><thead><tr><th>#</th><th>권리 항목</th><th>판정</th><th>근거 · 기준시점</th><th>출처</th></tr></thead><tbody>';
    S.rows.forEach(function (x, i) {
      var tk = termKeyOfRow(x.k);
      h += '<tr class="an-v-' + x.cls + '"><td>' + (i + 1) + '</td><th>' + (tk ? termChip(tk, a.id) : esc(x.k)) + '</th><td><span class="an-v">' + esc(x.v) + '</span></td><td class="an-basis">' + esc(x.why) + '</td><td class="an-srcc">' + esc(x.src) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    /* 갑구·을구 요약 — 등기부 원문이 없으면 미수집 */
    h += '<div class="an-sub-h">📜 등기 갑구 · 을구 요약 <span>등기부등본은 유료·로그인 자료라 자동 수집하지 않습니다</span></div>';
    h += '<div class="an-tb-wrap"><table class="an-tb"><thead><tr><th>구분</th><th>수집 결과</th><th>기준시점</th><th>출처 · 확인 경로</th></tr></thead><tbody>' +
      '<tr class="an-v-na"><td>갑구(소유권 · 경매개시결정)</td><td>미수집 ' + G.na + '</td><td>-</td><td class="an-srcc">인터넷등기소(iros.go.kr) 등기사항전부증명서</td></tr>' +
      '<tr class="an-v-na"><td>을구(근저당 · 가압류 · 전세권)</td><td>' + (/가처분|가등기/.test(all) ? '수집 요약에 가처분·가등기 기재 — 확인 필요' : '미수집 ' + G.na) + '</td><td>-</td><td class="an-srcc">인터넷등기소 · 매각물건명세서</td></tr>' +
      '<tr class="an-v-' + (d.malsoDate ? 'ok' : 'na') + '"><td>말소기준권리(최선순위 설정)</td><td>' + malsoTxt + (d.malsoDate ? ' — 이보다 후순위 등기는 낙찰로 소멸, 앞선 대항력 임차인 보증금은 인수 가능' : ' — 등기부 원문 확인 필요') + '</td><td>' + (d.malsoAsOf ? esc(d.malsoAsOf) + ' ' + G.pub : '-') + '</td><td class="an-srcc">' + (d.malsoDate ? '매각물건명세서(수집분)' : '등기부등본 · 매각물건명세서') + '</td></tr>' +
      '<tr><td>소멸 권리</td><td>' + (d.malsoDate ? '말소기준권리보다 후순위 근저당·압류 등 — 등기부 원문에서 건수 확인' : '말소기준권리 미수집 — 판정 보류') + '</td><td>-</td><td class="an-srcc">등기부등본 · 매각물건명세서</td></tr>' +
      '<tr><td>인수 권리</td><td>' + (r.has ? '위 판정 표 · 선순위 보증금 ' + (r.senior_deposit_sum !== null ? manTxt(r.senior_deposit_sum) : '미수집') + (DANGER_RE.test(all) ? ' · 특수조건: ' + esc(((all.match(DANGER_RE) || [''])[0])) : '') : '미수집 — 권리 요약 없음') + '</td><td>' + (r.has ? esc(d.rightsAsOf || '2026-11-29 수집') + ' ' + G.pub : '-') + '</td><td class="an-srcc">' + (r.has ? '현황조사서 · 매각물건명세서 수집분' : '매각물건명세서 · 현황조사서') + '</td></tr>' +
      '</tbody></table></div>';
    /* 배당 — 요구 여부·순위 */
    h += '<div class="an-sub-h">💵 배당 순위 · 배당요구 여부</div>';
    var divDate = (ex.div || d.div || '') ? esc(ex.div || d.div) : '미수집';
    var claimTxt = (ex.claim !== undefined && ex.claim !== null) ? eokTxt(ex.claim * 1e8) + ' ' + G.pub : (d.claim !== undefined && d.claim !== null ? eokTxt(d.claim * 1e8) + ' ' + G.pub : '미수집');
    h += '<div class="an-tb-wrap"><table class="an-tb"><tbody>' +
      '<tr><th>사건접수 · 경매개시일</th><td>' + ((ex.recv || d.recv) ? esc(ex.recv || d.recv) + ' ' + G.pub + ' / ' + ((ex.start || d.start) ? esc(ex.start || d.start) + ' ' + G.pub : '미수집') : '미수집 ' + G.na) + '</td></tr>' +
      '<tr><th>' + termChip('baedang', a.id) + '</th><td>' + divDate + (divDate !== '미수집' ? ' ' + G.pub : ' — 수집 상세 없음') + '</td></tr>' +
      '<tr><th>청구금액(신청 채권액)</th><td>' + claimTxt + '</td></tr>' +
      '<tr><th>임차인 보증금 중 배당에서 빠지는 몫</th><td>' + (r.has ? (r.senior_deposit_sum > 0 ? manTxt(r.senior_deposit_sum) + ' <i>선순위 인수 보증금 — 낙찰자 부담</i> ' + G.pub : '0원(수집 요약상 선순위 보증금 없음) ' + G.pub) : '미수집 ' + G.na) + '</td></tr>' +
      '<tr><th>배당 순위 요구 여부</th><td>' + (r.has ? '임차인별 배당요구 여부는 수집 인덱스에 없음 — 매각물건명세서 원문 확인 ' + G.na : '미수집 — 권리 요약 없음 ' + G.na) + '</td></tr>' +
      '</tbody></table></div>';
    h += '<div class="an-miss"><b>미수집 항목</b> ' + miss.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div>';
    h += '<div class="an-links"><a class="an-btn" href="https://www.iros.go.kr" target="_blank" rel="noopener noreferrer">📜 인터넷등기소 열람 ↗</a>' +
      '<a class="an-btn" href="https://www.courtauction.go.kr/pgj/index.on" target="_blank" rel="noopener noreferrer">🏛️ 법원경매정보 사건 조회 ↗</a>' +
      '<button type="button" class="an-btn" data-an-copyaddr="' + esc(a.address || a.name || '') + '">📋 주소 복사</button></div>';
    h += '<p class="an-note">' + G.na + '은 “없음”이 아니라 “확인하지 못함”입니다. 근거 출처: ' + (r.has ? esc(r.rights_source || '현황조사서·매각물건명세서 수집분') + ' (' + esc(r.rightsFrom) + ')' : '권리 요약 미수집(공개 응답 미포함·수집 인덱스 없음)') + '. 말소기준권리·등기 갑구·을구는 등기부등본 원문으로 최종 확인하세요.</p>';
    h += '</section>';
    return h;
  }

  /** ③ 적정 매입가 — 목표 수익률을 넘는 입찰 상한선 */
  function fairPriceHTML(a, c) {
    var plan = investPlan(a, c);
    var h = '<section class="an-card an-calc" data-an-sec="fair" id="anSecFair">';
    h += '<div class="an-ch"><span class="an-ci">🎯</span><h4>③ 적정 매입가 — 입찰 상한선</h4>' +
      (plan.estSale === null ? '<span class="an-score-pill an-sg-na">시세 근거 부족</span>' : (plan.maxBid !== null && !plan.belowMin ? '<span class="an-score-pill an-sg-safe">권고 범위 확보</span>' : '<span class="an-score-pill an-sg-danger">' + (plan.maxBid !== null ? '최대선 &lt; 최저가' : '목표 수익률 미달') + '</span>')) +
      '<span class="an-cs">낙찰가·취득세·명도비·보유기간 이자를 반영해 목표 자기자본 수익률을 넘는 가격의 상한</span></div>';
    h += '<div class="an-inputs an-inputs-fair">' +
      '<label class="an-f"><span>목표 자기자본 수익률(%)</span><input type="number" step="1" min="0" max="200" data-an-in="targetPct" value="' + (c.targetPct !== undefined ? c.targetPct : plan.targetPct) + '"></label>' +
      '<label class="an-f"><span>보유기간(개월)</span><input type="number" step="1" min="0" data-an-in="holdMonths" value="' + n0(c.holdMonths) + '"></label>' +
      '<label class="an-f"><span>취득세율(%)</span><input type="number" step="0.1" min="0" max="30" data-an-in="taxRate" value="' + n0(c.taxRate) + '"></label>' +
      '<label class="an-f"><span>명도비(만원)</span><input type="number" step="10" min="0" data-an-in="evictionMan" value="' + n0(c.evictionMan) + '"></label>' +
      '<label class="an-f"><span>매도가 가정(억원)</span><input type="number" step="0.1" min="0" data-an-in="saleEok" value="' + c.saleEok + '"></label>' +
      '<label class="an-f"><span>경락잔금대출 LTV(%)</span><input type="number" step="1" min="0" max="100" data-an-in="ltv" value="' + n0(c.ltv) + '"></label>' +
      '</div>';
    h += '<div id="anFairOut">' + fairOutHTML(a, c, plan) + '</div></section>';
    return h;
  }
  function fairOutHTML(a, c, plan0) {
    var plan = plan0 || investPlan(a, c);
    var h = '<div class="an-kpis">' +
      '<div class="an-kpi primary"><span>적정 매입가 상한선</span><b>' + (plan.maxBid !== null ? eokTxt(plan.maxBid * 1e8) : '미산출') + '</b><i>' + (plan.maxBid !== null ? '목표 자기자본 수익률 ' + plan.targetPct + '% 기준 · 이 가격 이하로 들어가면 목표 이상' : (plan.estSale === null ? '같은 용도 실거래 시세 없음' : '목표 수익률 확보 불가')) + '</i></div>' +
      '<div class="an-kpi"><span>최저입찰가</span><b>' + (plan.minBid !== null ? eokTxt(plan.minBid * 1e8) : '미확인') + '</b><i>' + (plan.min ? '최저가 낙찰 시 자기자본 ' + eokTxt(plan.min.equity) + ' · 취득원가 ' + eokTxt(plan.min.totalCost) : '최저입찰가 미확인') + '</i></div>' +
      '<div class="an-kpi"><span>권고 입찰 범위</span><b>' + (plan.maxBid !== null && plan.estSale !== null ? (plan.belowMin ? '권고 불가' : eokTxt(plan.minBid * 1e8) + ' ~ ' + eokTxt(plan.maxBid * 1e8)) : '미산출') + '</b><i>' + (plan.maxBid !== null && plan.belowMin ? '최저입찰가로도 목표 수익률 미달' : (plan.estSale === null ? '시세 근거 부족' : '최저입찰가 ~ 상한선')) + '</i></div>' +
      '<div class="an-kpi"><span>매도가 가정 · 출처</span><b>' + (plan.estSale !== null ? eokTxt(plan.estSale * 1e8) : '미산출') + '</b><i>' + (plan.estSale !== null ? esc(plan.saleSrc || '') + ' · ' + (plan.market && plan.market.has ? '표본 ' + plan.market.n + '건 (' + (plan.market.from || '-') + '~' + (plan.market.to || '-') + ')' : '') : '같은 용도 매매 실거래 없음') + '</i></div>' +
      '</div>';
    if (plan.estSale !== null) {
      var rows = [];
      [15, 20, 25].forEach(function (t) {
        var cc = {}; for (var k in c) cc[k] = c[k];
        cc.targetPct = t;
        var pp = investPlan(a, cc);
        rows.push({ label: '목표 수익률 ' + t + '%', val: pp.maxBid !== null ? (pp.belowMin ? '권고 불가 (상한 ' + eokTxt(pp.maxBid * 1e8) + ')' : eokTxt(pp.maxBid * 1e8)) : '미산출' });
      });
      [6, 12, 24].forEach(function (mo) {
        var cc2 = {}; for (var k2 in c) cc2[k2] = c[k2];
        cc2.holdMonths = mo;
        var pp2 = investPlan(a, cc2);
        rows.push({ label: '보유 ' + mo + '개월', val: pp2.maxBid !== null ? (pp2.belowMin ? '권고 불가 (상한 ' + eokTxt(pp2.maxBid * 1e8) + ')' : eokTxt(pp2.maxBid * 1e8)) : '미산출' });
      });
      h += '<div class="an-tb-wrap"><table class="an-tb an-tb-sens"><thead><tr><th>가정을 바꾸면 — 적정 매입가 상한</th><th>최대 입찰가</th><th>가정을 바꾸면 — 적정 매입가 상한</th><th>최대 입찰가</th></tr></thead><tbody>';
      h += '<tr><td>' + rows[0].label + '</td><td><b>' + rows[0].val + '</b></td><td>' + rows[3].label + '</td><td><b>' + rows[3].val + '</b></td></tr>' +
        '<tr><td>' + rows[1].label + '</td><td><b>' + rows[1].val + '</b></td><td>' + rows[4].label + '</td><td><b>' + rows[4].val + '</b></td></tr>' +
        '<tr><td>' + rows[2].label + '</td><td><b>' + rows[2].val + '</b></td><td>' + rows[5].label + '</td><td><b>' + rows[5].val + '</b></td></tr>' +
        '</tbody></table></div>';
    }
    h += '<p class="an-note">가정값: 목표 자기자본 수익률 ' + plan.targetPct + '% · 보유 ' + n0(c.holdMonths) + '개월 · 취득세율 ' + n0(c.taxRate) + '% · 명도비 ' + manTxt(n0(c.evictionMan) * 1e4) + ' · 수리·부대비용 ' + manTxt((n0(c.repairMan) + n0(c.miscMan)) * 1e4) + ' · 경락잔금대출 LTV ' + n0(c.ltv) + '%(' + (c.ltvBase === 'appr' ? '감정가' : '낙찰가') + ' 기준) 연 ' + n0(c.rate) + '%. ' +
      '매도가 기본값은 같은 용도 실거래 중앙값입니다. 위 입력을 바꾸면 상한선·요약이 바로 다시 계산됩니다. ' + G.est + '</p>';
    return h;
  }

  /** ④ 매도·출구 시나리오 */
  function exitScenarioHTML(a, c) {
    var plan = investPlan(a, c);
    var ai = infoOf(a) || {};
    var h = '<section class="an-card an-sec" data-an-sec="exit" id="anSecExit">';
    h += '<div class="an-ch"><span class="an-ci">📤</span><h4>④ 매도·출구 시나리오</h4><span class="an-cs">매도 예상가(같은 용도 실거래) · 보유기간별 차익·IRR · 임대 운용 시 현금흐름</span></div>';
    h += '<div id="anExitOut">' + exitOutHTML(a, c, plan) + '</div></section>';
    return h;
  }
  function exitOutHTML(a, c, plan0) {
    var plan = plan0 || investPlan(a, c);
    var out0 = runCalc(a, c);
    if (!out0) return '<div class="an-empty">계산기를 불러오지 못했습니다.</div>';
    if (plan.estSale === null) {
      return '<div class="an-empty">매도 예상가를 산출할 같은 용도 실거래 사례가 없어 보유기간별 차익·IRR을 계산하지 않습니다 — 시세 근거 부족 ' + G.na + '</div>';
    }
    var holds = [6, 12, 24];
    var curH = n0(c.holdMonths);
    if (holds.indexOf(curH) < 0) holds.push(curH);
    holds = holds.filter(function (v, i, arr) { return v > 0 && arr.indexOf(v) === i; }).sort(function (x, y) { return x - y; });
    var h = '<div class="an-tb-wrap"><table class="an-tb an-tb-exit"><thead><tr><th>보유기간</th><th>낙찰가</th><th>총 취득원가</th><th>매도 예상가</th><th>차익</th><th>자기자본 수익률</th><th>연환산 IRR</th><th>임대 병행 IRR</th></tr></thead><tbody>';
    holds.forEach(function (mo) {
      var cc = {}; for (var k in c) cc[k] = c[k];
      cc.holdMonths = mo;
      var out = runCalc(a, cc);
      if (!out) return;
      var monthlyRentNet = (out.netRent || 0) / 12;
      var cfRent = monthlyRentNet - out.monthlyInt;
      var cfSaleOnly = -out.monthlyInt;
      var terminal = out.salePrice - out.loan;
      var irrSale = irrAnnual(out.equity, cfSaleOnly, terminal, mo);
      var irrRent = irrAnnual(out.equity, cfRent, terminal, mo);
      h += '<tr' + (mo === curH ? ' class="sum"' : '') + '><td>' + mo + '개월' + (mo === curH ? ' <i>현재 가정</i>' : '') + '</td>' +
        '<td>' + eokTxt(out.bid) + '</td><td>' + eokTxt(out.totalCost) + '</td><td>' + eokTxt(out.salePrice) + '</td>' +
        '<td><b class="' + (out.saleProfit >= 0 ? 'an-good' : 'an-bad') + '">' + (out.saleProfit >= 0 ? '+' : '') + eokTxt(out.saleProfit) + '</b></td>' +
        '<td>' + pctTxt(out.saleReturn, 1) + '</td><td>' + (irrSale !== null ? pctTxt(irrSale, 1) : '-') + '</td>' +
        '<td>' + (cfRent > 0 && irrRent !== null ? pctTxt(irrRent, 1) : '-') + '</td></tr>';
    });
    h += '</tbody></table></div>';
    /* 임대 운용 현금흐름 */
    h += '<div class="an-sub-h">🏠 임대 운용 시 현금흐름 <span>' + G.est + ' 계산 · 임대료 입력은 아래 비용·수익 계산기와 공용</span></div>';
    var monthlyNet = (out0.netRent || 0) / 12;
    var monthlyCF = monthlyNet - out0.monthlyInt;
    h += '<div class="an-kpis">' +
      '<div class="an-kpi"><span>월 임대료 가정(공실 차감 후)</span><b>' + manTxt(monthlyNet) + '</b><i>입력 월세 ' + manTxt(n0(c.rentMan) * 1e4) + ' · 공실·운영비 ' + n0(c.vacancy) + '%</i></div>' +
      '<div class="an-kpi"><span>월 순현금흐름(이자 차감)</span><b>' + (monthlyCF >= 0 ? '+' : '') + manTxt(monthlyCF) + '</b><i>월 임대순수익 ' + manTxt(monthlyNet) + ' − 월 이자 ' + manTxt(out0.monthlyInt) + '</i></div>' +
      '<div class="an-kpi"><span>자본환원율(Cap Rate)</span><b>' + (out0.r.acquire > 0 && out0.netRent ? pctTxt(out0.netRent / out0.r.acquire * 100, 1) : '-') + '</b><i>연 임대순수익 ÷ 취득원가</i></div>' +
      '<div class="an-kpi"><span>자기자본 임대수익률 · 회수기간</span><b>' + (out0.rentYieldEq !== null ? pctTxt(out0.rentYieldEq, 1) : '-') + (out0.payback !== null ? ' · ' + (Math.round(out0.payback * 10) / 10) + '년' : '') + '</b><i>자기자본 대비(이자 차감)</i></div>' +
      '</div>';
    h += '<p class="an-note">차익 = 매도 예상가 − (낙찰가 + 취득세 + 명도·수리·부대비용 + 보유기간 이자). IRR은 매입 시점 자기자본 유출, 보유기간 월 이자·임대 순현금흐름, 만기 매도대금 − 대출 상환을 현금흐름으로 계산한 연환산 값입니다. 시세·임대료 변화, 조기 매도 비용, 세금은 반영하지 않았습니다. ' + G.est + '</p>';
    return h;
  }

  /** ⑤ 권리·실무 이슈 체크리스트 — 해당없음 / 확인 필요 / 미수집 중 하나로만 */
  function checklistItems(a) {
    var r = rightsData(a);
    var S = safetyOf(a);
    var rec = recOf(a) || {};
    var d = docsOf(a) || {};
    var all = String(r.special_terms || '') + ' ' + String(r.inherit_risk || '');
    var jimok = String(rec.jimok || '');
    var usage = String(rec.usage || (infoOf(a) || {}).usage || '');
    var land = String(d.landUse || '');
    var out = [];
    function add(label, status, basis, src) { out.push({ label: label, status: status, basis: basis || '', src: src || '' }); }
    if (!r.has) {
      ['유치권', '법정지상권·분묘기지권', '임차인 대항력', '우선변제권(최우선변제)', '배당 이의', '명도 난이도', 'HUG 우선매수권'].forEach(function (lb) {
        add(lb, '미수집', '권리 요약(현황조사서·매각물건명세서) 미수집 — 원문 확인 필요', '매각물건명세서·현황조사서');
      });
    } else {
      add('유치권', /유치권/.test(all) ? '확인 필요' : '해당없음', /유치권/.test(all) ? '수집 요약에 유치권 기재 — 인수 여부 원문 대조' : '수집 요약에 유치권 기재 없음', '현황조사서·매각물건명세서');
      add('법정지상권·분묘기지권', /법정지상권|지상권|분묘기지권/.test(all) ? '확인 필요' : '해당없음', /법정지상권|지상권|분묘기지권/.test(all) ? '수집 요약에 기재 — 성립 여부 원문 대조' : '수집 요약에 기재 없음', '매각물건명세서');
      var sen = r.senior_deposit_sum || 0;
      if (sen > 0) add('임차인 대항력', '확인 필요', '선순위 인수 보증금 ' + manTxt(sen) + ' — 전입일·확정일자·말소기준권리 대조 필요', '현황조사서·명세서');
      else if (/선순위임차/.test(all)) add('임차인 대항력', '확인 필요', '선순위임차 표기 있음(보증금 미상) — 전입일·확정일자 대조 필요', '매각물건명세서');
      else add('임차인 대항력', '해당없음', '수집 요약상 선순위 보증금 0' + (r.tenant_cnt !== null ? ' (임차인 ' + r.tenant_cnt + '명)' : '') + ' — 전입일·확정일자 원문 대조', '현황조사서·명세서');
      add('우선변제권(최우선변제)', (r.deposit_sum > 0 || (r.tenant_cnt || 0) > 0) ? '확인 필요' : '해당없음', (r.deposit_sum > 0 ? '임차보증금 합계 ' + manTxt(r.deposit_sum) + ' — 소액임차인 최우선변제 해당 여부 확인' : '수집 요약상 임차보증금 없음'), '현황조사서·명세서');
      add('배당 이의', '확인 필요', '배당순위·다른 채권자 내역은 배당표 원문 확인 필요 — 배당요구종기 ' + ((rec.extra || {}).div || d.div || '미수집'), '법원 배당표');
      add('명도 난이도', (r.tenant_cnt || 0) > 0 || /점유|명도/.test(all) ? '확인 필요' : '해당없음', (r.tenant_cnt || 0) > 0 ? '임차인 ' + r.tenant_cnt + '명 — 점유 형태·명도 협의/소송 여부 확인' : '수집 요약상 임차인 없음 — 점유자 현황 원문 확인', '현황조사서');
      add('HUG 우선매수권', (r.hug_priority && !/미확인|없음/.test(r.hug_priority) && /있음|우선매수|행사/.test(r.hug_priority)) ? '확인 필요' : '미수집', (r.hug_priority && r.hug_priority !== '미확인') ? '수집 요약: ' + r.hug_priority : '수집 요약 미기재 — HUG 조회 필요', '매각물건명세서·HUG');
    }
    add('위반건축물', /위반건축물/.test(all) ? '확인 필요' : '미수집', /위반건축물/.test(all) ? '수집 요약에 위반건축물 기재 — 시정명령·이행강제금 확인' : (d.building ? '건축물대장 위반건축물 ' + esc(d.building.violation || '미기재') : '건축물대장 미수집 — 위반건축물 등재 여부 확인 필요'), '건축물대장(세움터·정부24)');
    add('대지권미등기', /대지권미등기/.test(all) ? '확인 필요' : (r.has ? '해당없음' : '미수집'), /대지권미등기/.test(all) ? '특수조건에 대지권미등기 기재' : (r.has ? '수집 요약에 기재 없음' : '권리 요약 미수집'), '매각물건명세서·등기부');
    add('제시외건물', /제시외/.test(all) ? '확인 필요' : (r.has ? '해당없음' : '미수집'), /제시외/.test(all) ? '특수조건에 제시외건물 기재 — 철거·소유권 확인' : (r.has ? '수집 요약에 기재 없음' : '권리 요약 미수집'), '매각물건명세서');
    var saleMode = rec.multi || rec.share;
    add('지분·일괄매각', saleMode ? '확인 필요' : (rec.raw ? '해당없음' : '미수집'), saleMode ? ((rec.multi ? '일괄매각 ' : '') + (rec.share ? '지분매각' : '') + ' — 매각 범위·대금 배분 확인').trim() : (rec.raw ? '수집 상세상 지분·일괄매각 아님' : '수집 상세 없음'), '법원경매정보 물건상세');
    add('토지거래허가·국토계획 규제', '확인 필요', land ? '토지이용계획: ' + land.slice(0, 110) + ' — 토지거래허가구역·규제 원문 확인' : '용도지역·토지이용계획 미수집 — 토지이음 열람 필요', '토지이음 토지이용규제정보');
    if (/(전|답|과수원|임야|농지|목장)/.test(jimok + ' ' + usage)) add('농지취득자격증명', '확인 필요', '지목·용도에 농지·임야·전답이 포함 — 농지취득자격증명 필요 여부 확인', '정부24·농지원부');
    else add('농지취득자격증명', rec.raw || rec.jimok ? '해당없음' : '미수집', rec.raw || rec.jimok ? '지목(' + (jimok || '-') + ') 기준 건물·대지 — 농지 대상 아님' : '지목 미수집', '법원경매정보 물건상세');
    return out;
  }
  function checklistHTML(a) {
    var items = checklistItems(a);
    var nCk = items.filter(function (x) { return x.status === '확인 필요'; }).length;
    var nNa = items.filter(function (x) { return x.status === '미수집'; }).length;
    var nOk = items.filter(function (x) { return x.status === '해당없음'; }).length;
    function cls(s) { return s === '확인 필요' ? 'chk-warn' : (s === '해당없음' ? 'chk-ok' : 'chk-na'); }
    var h = '<section class="an-card an-sec" data-an-sec="checklist" id="anSecChecklist">';
    h += '<div class="an-ch"><span class="an-ci">✅</span><h4>⑤ 권리·실무 이슈 체크리스트</h4>' +
      '<span class="an-chip chk-warn">확인 필요 ' + nCk + '</span><span class="an-chip chk-ok">해당없음 ' + nOk + '</span><span class="an-chip chk-na">미수집 ' + nNa + '</span>' +
      '<span class="an-cs">추측으로 단정하지 않고 세 가지 상태로만 표시합니다</span></div>';
    h += '<div class="an-tb-wrap"><table class="an-tb an-tb-check"><thead><tr><th>#</th><th>이슈 항목</th><th>상태</th><th>근거</th><th>확인 출처</th></tr></thead><tbody>';
    items.forEach(function (x, i) {
      h += '<tr><td>' + (i + 1) + '</td><th>' + esc(x.label) + '</th><td><span class="an-chk ' + cls(x.status) + '">' + esc(x.status) + '</span></td><td>' + esc(x.basis) + '</td><td class="an-srcc">' + esc(x.src) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<p class="an-note"><b>미수집</b>은 해당 이슈가 없다는 뜻이 아니라 자료를 확보하지 못해 판정하지 못했다는 뜻입니다. 등기부등본·매각물건명세서·현황조사서·건축물대장 원문과 대조하세요.</p>';
    h += '</section>';
    return h;
  }

  /** ⑥ 공적 자료 — 건축물대장·토지대장·토지이용계획·공시지가·등기부·명세서 등 */
  function publicDocsHTML(a) {
    var r = rightsData(a);
    var rec = recOf(a) || {};
    var d = docsOf(a) || {};
    var aid = String(a.id || '');
    var isCourt = a.sub_type !== '공매';
    var bld = d.building && typeof d.building === 'object' ? d.building : null;
    var addrQ = encodeURIComponent(String(a.address || a.name || '').trim());
    var rows = [];
    function row(icon, name, value, statusCls, grade, linkUrl, linkLabel, path) {
      rows.push({ icon: icon, name: name, value: value, cls: statusCls, grade: grade, linkUrl: linkUrl, linkLabel: linkLabel || '공개 링크로 열람 ↗', path: path || '' });
    }
    var eais = 'https://cloud.eais.go.kr/';
    var gov24 = 'https://www.gov.kr/portal/main';
    var eum = 'https://www.eum.go.kr/web/am/amMain.do';
    var realty = 'https://www.realtyprice.kr/notice/';
    if (bld) {
      row('🏢', '건축물대장', '주용도 ' + esc(bld.mainUsage || '-') + ' · 연면적 ' + esc(bld.grossArea || '-') + ' · 층별 ' + esc(bld.floors || '-') + ' · 사용승인 ' + esc(bld.approvalDate || '-') + ' · 위반건축물 ' + esc(bld.violation || '-'), 'ok', G.pub, eais, '세움터에서 원문 열람 ↗', '국토교통부 건축물대장정보 API로 자동 적재된 값');
    } else {
      row('🏢', '건축물대장 (주용도·연면적·층별 용도·위반건축물)', '<b>미수집</b> ' + G.na + ' <i class="an-why">사유: 국토교통부 건축물대장정보 API 키 승인 필요(현재 미연결)</i>', 'na', '', eais, '세움터 건축물대장 열람 ↗', '정부24·세움터에서 주소로 무료 열람 → API 키 승인 시 자동 적재');
    }
    row('🗺️', '토지이용계획 · 용도지역', d.landUse ? esc(d.landUse) + ' ' + G.pub + ' <i>출처: 법원경매정보 물건상세(감정평가서 발췌 · ' + esc(d.asOf || '수집분') + ')</i>' : '<b>미수집</b> ' + G.na + ' <i class="an-why">사유: 토지이음 공부 미수집</i>', d.landUse ? 'ok' : 'na', d.landUse ? G.pub : '', eum, '토지이음 토지이용규제정보 열람 ↗', d.landUse ? '용도지역·규제는 토지이음 원문으로 최종 확인' : '토지이음에서 주소로 열람(무료)');
    row('📜', '토지대장 · 임야대장', '<b>미수집</b> ' + G.na + ' <i class="an-why">사유: 정부24 공부 열람 필요(자동 수집 경로 없음)</i>', 'na', '', gov24, '정부24 토지대장 열람 ↗', '정부24에서 주소로 열람 · 지목·면적은 법원경매 물건상세(' + esc(rec.jimok || '미수집') + ' · ' + esc(rec.area || '미수집') + ') 참고');
    row('💰', '개별공시지가', '<b>미수집</b> ' + G.na + ' <i class="an-why">사유: 공시지가 API 미연결</i>', 'na', '', realty, '부동산공시가격 알리미 ↗', '부동산공시가격 알리미에서 지번으로 조회(무료)');
    row('📐', '건축물현황도 · 배치도', '<b>미수집</b> ' + G.na + ' <i class="an-why">사유: 도면 원문은 세움터·정부24 발급/열람 필요</i>', 'na', '', eais, '세움터 건축물현황도 ↗', '세움터·정부24에서 건축물현황도·배치도 발급(무료·본인 확인)');
    row('⚖️', '등기부등본', '<b>미수집</b> ' + G.na + ' <i class="an-why">사유: 인터넷등기소 유료 열람(로그인·결제) — 자동 수집 불가</i>', 'na', '', 'https://www.iros.go.kr', '인터넷등기소 열람 ↗', '인터넷등기소에서 등기사항전부증명서 발급(건당 유료)');
    var myeong = r.myeongse_available === true || d.pdf;
    row('🧾', '매각물건명세서', myeong ? '확보 · 요약 반영 ' + G.pub + ' <i>' + (d.pdfFile ? esc(d.pdfFile) + ' · ' : '') + '법원경매정보 PDF 텍스트 수집</i>' : '<b>미수집</b> ' + G.na + ' <i class="an-why">사유: 매각기일 7일 전부터 열람 — 수집 전</i>', myeong ? 'ok' : 'na', myeong ? G.pub : '', 'https://www.courtauction.go.kr/pgj/index.on', '법원경매정보에서 원문 열람 ↗', myeong ? '말소기준·점유자·특수조건은 명세서 수집분 반영' : '매각기일 7일 전~당일 법원경매정보 사건 상세에서 열람');
    row('📋', '현황조사서', d.curst ? '확보 · 요약 반영 ' + G.pub : (r.has && /현황조사/.test(r.rights_source || '') ? '요약 반영 ' + G.pub : '<b>미수집</b> ' + G.na), (d.curst || r.has) ? 'ok' : 'na', (d.curst || r.has) ? G.pub : '', 'https://www.courtauction.go.kr/pgj/index.on', '법원경매정보에서 열람 ↗', (d.curst || r.has) ? '임차인 수·보증금·점유 현황 요약' : '매각기일 14일 전부터 열람 가능');
    row('📄', '감정평가서', rec.raw ? '요약 반영 ' + G.pub + ' <i>물건상세에 감정평가 요약(층별 면적·토지이용계획·임대관계) 포함</i>' : '<b>미수집</b> ' + G.na, rec.raw ? 'ok' : 'na', rec.raw ? G.pub : '', 'https://www.courtauction.go.kr/pgj/index.on', '법원경매정보에서 열람 ↗', '감정평가서 원문은 법원경매정보 사건 상세(매각기일 14일 전부터)');
    row('🏛️', '경매 물건상세 (기일·사건)', rec.raw ? '수집 ' + G.pub + ' <i>' + esc(rec.caseNo || '') + (rec.court ? ' · ' + esc(rec.court) : '') + '</i>' : '<b>미수집</b> ' + G.na, rec.raw ? 'ok' : 'na', rec.raw ? G.pub : '', 'https://www.courtauction.go.kr/pgj/index.on', '법원경매정보 사건 조회 ↗', '대법원 법원경매정보 물건상세검색 수집분');
    var h = '<section class="an-card an-sec" data-an-sec="docs-public" id="anSecDocs">';
    h += '<div class="an-ch"><span class="an-ci">📑</span><h4>⑥ 공적 자료 — 건축물대장 · 토지 · 등기 · 경매 문서</h4><span class="an-cs">공개 링크로 열람 · 유료·로그인 자료는 값 없이 미수집 표시</span></div>';
    h += '<div class="an-tb-wrap"><table class="an-tb an-tb-docpub"><thead><tr><th>#</th><th>자료</th><th>수집 결과 · 값</th><th>넣는 경로 · 한 줄 안내</th><th>열람</th></tr></thead><tbody>';
    rows.forEach(function (x, i) {
      h += '<tr class="' + (x.cls === 'ok' ? 'an-v-ok' : 'an-v-na') + '"><td>' + (i + 1) + '</td><th>' + x.icon + ' ' + esc(x.name) + '</th><td>' + x.value + '</td><td class="an-basis">' + esc(x.path) + '</td>' +
        '<td class="an-srcc"><a href="' + esc(x.linkUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(x.linkLabel) + '</a></td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<p class="an-note">건축물대장·토지대장·공시지가·등기부등본은 자동 수집 경로가 없거나 유료·로그인 자료라 <b>값을 만들지 않고 미수집</b>으로 둡니다. 위 공개 링크에서 주소로 바로 열람할 수 있고, 건축물대장은 국토교통부 건축물대장정보 API 키가 승인되면 자동 적재됩니다. ' +
      (isCourt ? '경매 문서 원문은 법원경매정보 사건 상세에서 확인하세요.' : '공매 문서 원문은 온비드 공고에서 확인하세요.') + ' ' + G.na + '</p>';
    h += '</section>';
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
    var h = '<div class="an-wrap" data-an-asset="' + esc(a.id) + '">';
    h += '<div class="an-topline"><span class="an-tag">경·공매 전용 권리분석</span>' +
      '<span class="an-legend">등급: <em class="an-g g-pub">확정</em> 수집 공공 원문 · <em class="an-g g-real">실거래</em> 국토부 신고 · <em class="an-g g-calc">실측</em> 산술 · <em class="an-g g-est">추정</em> 가정 · <em class="an-g g-na">미수집</em> 값 없음</span>' +
      '<span class="an-topacts">' +
        '<button type="button" class="an-btn" data-an-print="' + esc(a.id) + '" title="인쇄·PDF용 1~2장 요약 리포트">🖨️ 한 장 리포트 인쇄/PDF</button>' +
        '<button type="button" class="an-btn primary" data-an-ai="' + esc(a.id) + '" title="사건번호·감정가·최저가·권리요약·실거래를 AI 질문에 자동으로 넣어 바로 물어봅니다">🤖 이 물건 AI 질문</button>' +
      '</span></div>';
    h += progressStripHTML();
    /* ①~⑤ 핵심 요약 (스크롤 없이 첫 화면) — 누르면 해당 섹션으로 이동 */
    h += '<div id="anFive">' + fiveSummaryHTML(a, c) + '</div>';
    /* 기존 3축 교차 요약(권리·시세·투자) 유지 */
    h += '<div id="anCross">' + crossPanelHTML(a, c) + '</div>';
    /* ① 권리관계·말소기준권리 (기존 안전 점수·판정 표·등기·배당 통합) */
    h += rightsCoreHTML(a, sc);
    /* ② 주변 시세 (실거래 기반) */
    h += marketHTML(a);
    /* ③ 적정 매입가 — 입찰 상한선 */
    h += fairPriceHTML(a, c);
    /* ④ 매도·출구 시나리오 */
    h += exitScenarioHTML(a, c);
    /* ⑤ 권리·실무 이슈 체크리스트 */
    h += checklistHTML(a);
    /* ⑥ 공적 자료 — 건축물대장·토지·등기·경매 문서 */
    h += publicDocsHTML(a);
    /* ── 아래는 상세 자료 · 계산기 (기존 기능 유지) ── */
    h += '<div class="an-more-h">상세 자료 · 계산기</div>';
    /* 💰 비용·수익 계산 */
    h += '<section class="an-card an-calc" data-an-sec="calc"><div class="an-ch"><span class="an-ci">💰</span><h4>비용·수익 계산기</h4><span class="an-cs">낙찰가 → 취득원가 → 매도가/임대수익 → 순수익·수익률 (실투자금 계산기와 같은 식)</span></div>';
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
      '<label class="an-f"><span>목표 자기자본 수익률(%)</span><input type="number" step="1" min="0" max="200" data-an-in="targetPct" value="' + (c.targetPct !== undefined ? c.targetPct : TARGET_RETURN_PCT) + '"></label>' +
      '</div>';
    h += '<div id="anCalcOut">' + calcOutHTML(a, c) + '</div></section>';
    h += tenantHTML(a);
    h += riskHTML(a);
    h += overviewHTML(a);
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
    var si = sc.scoreInfo || {};
    lines.push('- 안전 점수(0~100): ' + (si.score !== null && si.score !== undefined ? si.score + '점 · ' + si.gradeLabel + (si.deductions && si.deductions.length ? ' · 감점: ' + si.deductions.map(function (d) { return d.label + ' -' + d.pts; }).join(', ') : '') : '미수집(등기·명세서 — 점수 미산출)'));
    var mr = null; try { mr = marketRefOf(a); } catch (eMr) { mr = null; }
    lines.push('[시세 — 같은 용도 실거래]');
    if (mr && mr.has) {
      lines.push('- 같은 용도(' + mr.myType + ') 매매 실거래 ' + mr.n + '건 (' + (mr.from || '-') + ' ~ ' + (mr.to || '-') + ') · 추정 시세 ' + eokTxt(mr.est * 1e8) + ' (' + mr.basis + ')' + (mr.medPpp ? ' · 평당가 중앙값 ' + Math.round(mr.medPpp).toLocaleString('ko-KR') + '만원/평' : ''));
      lines.push('- 감정가 ÷ 실거래 시세: ' + (mr.apprPct !== null ? mr.apprPct + '%' : '-') + ' / 최저가 ÷ 실거래 시세: ' + (mr.minPct !== null ? mr.minPct + '%' : '-') + (mr.excess ? ' / ⚠ 시세 초과 — 최저입찰가가 추정 시세보다 ' + mr.excessPct + '% 높음' : ''));
    } else {
      lines.push('- 시세 근거 부족 — 같은 용도 매매 실거래 사례가 없어 괴리율을 산출하지 않음');
    }
    var pl = investPlan(a, UI.calc && UI.calc.assetId === a.id ? UI.calc : defaultCalc(a));
    lines.push('[투자 역산 — 목표 자기자본 수익률 ' + pl.targetPct + '% 가정]');
    if (pl.min) {
      lines.push('- 최저입찰가 낙찰 시: 취득세 ' + manTxt(pl.min.tax) + ' (세율 ' + pl.taxRate + '%) + 부대비용 ' + manTxt(pl.extrasMan * 1e4) + ' → 총 취득원가 ' + eokTxt(pl.min.totalCost) + ' · 필요 자기자본 ' + eokTxt(pl.min.equity));
      if (pl.estSale !== null) {
        lines.push('- 최저입찰가 낙찰 시 매도 손익(매도가 ' + eokTxt(pl.estSale * 1e8) + ' 기준): ' + (pl.min.saleProfit >= 0 ? '+' : '') + eokTxt(pl.min.saleProfit) + ' · 자기자본 수익률 ' + pctTxt(pl.min.saleReturn, 1));
        lines.push('- 권고 입찰가/최대선: ' + (pl.maxBid !== null ? (pl.belowMin ? '권고 불가 — 최대선 ' + eokTxt(pl.maxBid * 1e8) + ' < 최저입찰가 ' + eokTxt(pl.minBid * 1e8) : eokTxt(pl.minBid * 1e8) + ' ~ ' + eokTxt(pl.maxBid * 1e8) + ' (최대선 ' + eokTxt(pl.maxBid * 1e8) + ')') : '미산출 — 이 매도가 가정으로 목표 수익률 확보 불가'));
      } else {
        lines.push('- 권고 입찰가/최대선: 시세 근거 부족으로 미산출');
      }
    }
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
    s.src = 'auction_detail_index.js?v=20261221c'; s.async = true; s.id = 'aucDetailIdxScript';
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
    function refreshCross() {
      var cr = $('#anCross', host);
      if (cr) { try { cr.innerHTML = crossPanelHTML(a, UI.calc); } catch (eCr) { /* noop */ } }
      var five = $('#anFive', host);
      if (five) { try { five.innerHTML = fiveSummaryHTML(a, UI.calc); } catch (eFive) { /* noop */ } }
      var fair = $('#anFairOut', host);
      if (fair) { try { fair.innerHTML = fairOutHTML(a, UI.calc); } catch (eFair) { /* noop */ } }
      var ex = $('#anExitOut', host);
      if (ex) { try { ex.innerHTML = exitOutHTML(a, UI.calc); } catch (eEx) { /* noop */ } }
    }
    function applyCalcInput(el, silent) {
      if (!el || !UI.calc) return;
      var k = el.getAttribute('data-an-in');
      UI.calc[k] = (k === 'ltvBase') ? el.value : num(el.value);
      if (k === 'saleEok') UI.calc._saleEdited = true;
      /* 같은 항목 입력칸이 여러 개(③ 적정 매입가·계산기)일 때 값 동기화 */
      try {
        $$('[data-an-in="' + k + '"]', host).forEach(function (x) {
          if (x === el || x.tagName === 'SELECT') return;
          if (String(x.value) !== String(el.value)) x.value = el.value;
        });
      } catch (eSync) { /* noop */ }
      var out = $('#anCalcOut', host);
      if (out) out.innerHTML = calcOutHTML(a, UI.calc);
      refreshCross();
    }
    host.addEventListener('input', function (e) {
      var el = e.target.closest ? e.target.closest('[data-an-in]') : null;
      if (!el || el.tagName === 'SELECT') return;
      applyCalcInput(el);
    });
    host.addEventListener('change', function (e) {
      var el = e.target.closest ? e.target.closest('[data-an-in]') : null;
      if (el) applyCalcInput(el);
    });
    host.addEventListener('click', function (e) {
      /* 🖨️ 한 장 리포트 인쇄/PDF  ·  🤖 이 물건 AI 질문 */
      var pbtn = e.target.closest ? e.target.closest('[data-an-print]') : null;
      if (pbtn) {
        e.preventDefault(); e.stopPropagation();
        var pid = pbtn.getAttribute('data-an-print') || a.id;
        printReport(findAsset(pid) || a);
        return;
      }
      var abtn = e.target.closest ? e.target.closest('[data-an-ai]') : null;
      if (abtn) {
        e.preventDefault(); e.stopPropagation();
        var aid2 = abtn.getAttribute('data-an-ai') || a.id;
        askAI(findAsset(aid2) || a);
        return;
      }
      var tmEl = e.target.closest ? e.target.closest('[data-an-term]') : null;
      if (tmEl) {
        e.preventDefault(); e.stopPropagation();
        var tk = tmEl.getAttribute('data-an-term'), tid = tmEl.getAttribute('data-an-asset') || a.id;
        if (TIP.anchor === tmEl && TIP.el) closeTermPop(); else showTermPop(tmEl, tk, tid);
        return;
      }
      if (TIP.el && !(e.target.closest && e.target.closest('.an-termpop'))) closeTermPop();
      var scBtn = e.target.closest ? e.target.closest('[data-an-sc]') : null;
      if (scBtn && UI.calc) {
        var key = scBtn.getAttribute('data-an-sc');
        var ai = infoOf(a) || {};
        var appr = (ai.appraisal || 0), minBid = (ai.minBid || 0);
        var nb = key === 'min' ? minBid : (key === 'r80' ? appr * 0.8 : appr);
        UI.calc.bidEok = Math.round(nb * 100) / 100;
        var bi = host.querySelector('[data-an-in="bidEok"]'); if (bi) bi.value = UI.calc.bidEok;
        var out = $('#anCalcOut', host); if (out) out.innerHTML = calcOutHTML(a, UI.calc);
        refreshCross();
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
        if (act === 'open3d') {
          e.preventDefault(); e.stopPropagation();
          var aid3 = lk.getAttribute('data-an-3did') || a.id;
          var a3 = (typeof findAsset === 'function' ? findAsset(aid3) : null) || a;
          if (window.NAI_AUCTION3D && typeof window.NAI_AUCTION3D.open === 'function') {
            try { window.NAI_AUCTION3D.open(a3); } catch (e3d) { toast('3D 매스를 띄우지 못했습니다: ' + String((e3d && e3d.message) || e3d), true); }
          } else { toast('3D 모듈을 찾지 못했습니다 — 새로고침 후 다시 시도해 주세요.', true); }
          return;
        }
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
    h += '<div class="an-tab-hero"><h2>⚖️ 경·공매 권리분석</h2>' +
      '<p>물건을 누르면 <b>① 권리관계·말소기준권리</b> → <b>② 주변 시세(실거래)</b> → <b>③ 적정 매입가</b> → <b>④ 매도·출구 시나리오</b> → <b>⑤ 권리·실무 이슈 체크리스트</b> → <b>⑥ 공적 자료(건축물대장·토지·등기)</b> 순서로 바로 열립니다.</p>' +
      '<p class="an-tab-legend">등급: <em class="an-g g-pub">확정</em> 수집 공공 원문 · <em class="an-g g-real">실거래</em> 국토부 신고 · <em class="an-g g-calc">실측</em> 산술 · <em class="an-g g-est">추정</em> 가정 · <em class="an-g g-na">미수집</em>(사유 표시). 데이터가 없으면 값을 만들지 않습니다.</p></div>';
    h += progressStripHTML();
    h += '<div id="anTabPicker"></div>';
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
          var si = (x.sf && x.sf.scoreInfo) || { score: null, gradeKey: 'na', gradeLabel: '미수집' };
          var sg = si.gradeKey, sgl = si.score !== null ? (si.gradeLabel + ' ' + si.score + '점') : '미확인';
          var cc = defaultCalc(a); cc.taxRate = o.taxRate === null ? defaultTaxRate(sectorOf(a)) : o.taxRate; cc.evictionMan = o.evictionMan; cc.holdMonths = 12;
          var plan = null; try { plan = investPlan(a, cc); } catch (ePl) { plan = null; }
          var recTxt = (plan && plan.maxBid !== null && !plan.belowMin) ? eokTxt(plan.minBid * 1e8) + '~' + eokTxt(plan.maxBid * 1e8)
            : ((plan && plan.estSale !== null && plan.belowMin) ? '권고 불가(최대선 ' + eokTxt(plan.maxBid * 1e8) + ')' : (plan && plan.estSale === null ? '시세 근거 부족' : '-'));
          hh += '<div class="an-cap-row" role="button" tabindex="0" data-an-open="' + esc(a.id) + '">' +
            '<span class="an-cap-main"><b>' + esc(a.name) + '</b><span class="an-cap-sub">' + esc([sectorLabel(sectorOf(a)), a.region, ai.fails, (ai.bidDate || '')].filter(Boolean).join(' · ')) + '</span></span>' +
            '<span class="an-cap-num"><span>최대 입찰가 <b>' + (x.mb.maxBid ? eokTxt(x.mb.maxBid) : '-') + '</b></span><span>최저가율 <b>' + (ai.ratio !== null ? ai.ratio + '%' : '-') + '</b></span>' +
            '<span>권고 입찰가 <b>' + esc(recTxt) + '</b></span>' +
            '<span>예상 실투자금 <b>' + (x.out ? eokTxt(x.out.equity) : '-') + '</b></span><span>월 이자 <b>' + (x.out ? manTxt(x.out.monthlyInt) : '-') + '</b></span>' +
            '<span>매도 수익률 <b>' + (x.saleReturn !== null ? pctTxt(x.saleReturn, 1) : '-') + '</b></span><span>여유율 <b>' + (x.headroom !== null ? pctTxt(x.headroom, 1) : '-') + '</b></span>' +
            '<span class="an-sg an-sg-' + sg + '" title="설치 수집 권리 요약 기준">' + esc(sgl) + '</span>' +
            '<span class="an-rowacts"><button type="button" class="an-mini" data-an-print="' + esc(a.id) + '" title="한 장 리포트 인쇄/PDF" aria-label="한 장 리포트">🖨</button>' +
            '<button type="button" class="an-mini" data-an-ai="' + esc(a.id) + '" title="이 물건 AI 질문" aria-label="이 물건 AI 질문">🤖</button></span></span></div>';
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
    /* 🖨️ 한 장 리포트 · 🤖 이 물건 AI 질문 — 행 안 버튼은 물건 열기보다 먼저 처리 (버블링 차단) */
    if (!host.__anTabBound) {
      host.__anTabBound = true;
      host.addEventListener('click', function (e) {
        var pb = e.target.closest ? e.target.closest('[data-an-print]') : null;
        if (pb) { e.preventDefault(); e.stopPropagation(); var pa = findAsset(pb.getAttribute('data-an-print')); if (pa) printReport(pa); return; }
        var ab = e.target.closest ? e.target.closest('[data-an-ai]') : null;
        if (ab) { e.preventDefault(); e.stopPropagation(); var aa = findAsset(ab.getAttribute('data-an-ai')); if (aa) askAI(aa); return; }
      });
      host.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var el = e.target.closest ? e.target.closest('.an-cap-row[data-an-open], .an-pick-row[data-an-open]') : null;
        if (!el || e.target.closest('button')) return;
        e.preventDefault(); openAssetRights(el.getAttribute('data-an-open'));
      });
    }
    run();
    /* 전체 물건에서 고르기 — 최근 등록 40건 */
    var pick = $('#anTabPicker', host);
    if (pick) {
      var auc = assetsBase().filter(function (a) { return isAuction(a) && (!window.naiMap.isSmallAuction || window.naiMap.isSmallAuction(a)); });
      auc.sort(function (x, y) { return String(y.updated_at || '').localeCompare(String(x.updated_at || '')); });
      var ph = '<section class="an-card an-sec"><div class="an-ch"><span class="an-ci">🔎</span><h4>🔎 권리분석할 물건 고르기</h4><span class="an-cs">최근 갱신 ' + Math.min(40, auc.length) + '건 · 누르면 물건 상세 › ⚖️ 권리분석(①~⑥)이 바로 열립니다 · 🖨 리포트 · 🤖 AI 질문</span></div><div class="sh-list">';
      auc.slice(0, 40).forEach(function (a) {
        var ai = infoOf(a) || {};
        var sf = null; try { sf = safetyOf(a); } catch (eSf) { sf = null; }
        var si = (sf && sf.scoreInfo) || { score: null, gradeKey: 'na', gradeLabel: '미확인' };
        var scol = si.score !== null ? '안전 ' + si.score + '점 · ' + si.gradeLabel : '미수집(등기·명세서)';
        var pl = null; try { pl = investPlan(a, defaultCalc(a)); } catch (ePl2) { pl = null; }
        var needW = null; try { needW = needEquityAtMin(a, {}); } catch (eNd) { needW = null; }
        var mr = null; try { mr = marketRefOf(a); } catch (eMr2) { mr = null; }
        var recTxt = (pl && pl.maxBid !== null && !pl.belowMin) ? '권고 ' + eokTxt(pl.minBid * 1e8) + '~' + eokTxt(pl.maxBid * 1e8) : ((pl && pl.estSale !== null && pl.belowMin) ? '권고 불가' : '시세 부족');
        ph += '<div class="sh-row an-pick-row" role="button" tabindex="0" data-an-open="' + esc(a.id) + '">' +
          '<span class="shr-main"><b>' + esc(a.name) + '</b><span class="shr-sub">' + esc([sectorLabel(sectorOf(a)), a.region, ai.fails].filter(Boolean).join(' · ')) + '</span>' +
            '<span class="shr-meta an-pick-chips">' +
              '<span class="ar-chip">최저 ' + (ai.minBid !== null ? eokTxt(ai.minBid * 1e8) : '-') + (ai.ratio !== null ? ' · ' + ai.ratio + '%' : '') + '</span>' +
              (ai.appraisal !== null ? '<span class="ar-chip">감정 ' + eokTxt(ai.appraisal * 1e8) + '</span>' : '') +
              (ai.failsN !== null ? '<span class="ar-chip">' + (ai.failsN === 0 ? '신건' : '유찰 ' + ai.failsN + '회') + '</span>' : '') +
              (needW !== null ? '<span class="ar-chip eq">예상 실투자금 ' + eokTxt(needW) + '</span>' : '') +
              '<span class="ar-chip">' + esc(recTxt) + '</span>' +
              (mr && mr.has ? '<span class="ar-chip">시세 표본 ' + mr.n + '건</span>' : '') +
              '<span class="an-sg an-sg-' + si.gradeKey + '">' + esc(scol) + '</span>' +
            '</span></span>' +
          '<span class="shr-x"><span class="aucs-go">권리분석 →</span>' +
            ' <button type="button" class="an-mini" data-an-print="' + esc(a.id) + '" title="한 장 리포트 인쇄/PDF">🖨</button>' +
            ' <button type="button" class="an-mini" data-an-ai="' + esc(a.id) + '" title="이 물건 AI 질문">🤖</button></span></div>';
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
    var gradeMap = { safe: '🟢 안전', warn: '🟡 주의', caution: '🟠 경고', danger: '🔴 위험', na: '⚪ 미수집(등기·명세서)' };
    var si = sc.scoreInfo || {};
    var scLabel = si.score !== null && si.score !== undefined ? (gradeMap[sc.gradeKey] || '') + ' ' + si.score + '점' : '미수집(등기·명세서)';
    var h = '<div class="an-sumcards" aria-label="입찰 판단 3축 요약">' +
      '<button type="button" class="an-sumcard" data-an-open-tab="market"><span class="an-sc-k">📈 낙찰 후 매도가</span><b>' + esc(saleTxt) + '</b><i>' + saleSub + '</i></button>' +
      '<button type="button" class="an-sumcard" data-an-open-tab="rent"><span class="an-sc-k">🏠 임대 수익</span><b>' + esc(rentTxt) + '</b><i>' + rentSub + '</i></button>' +
      '<button type="button" class="an-sumcard an-sg-' + sc.gradeKey + '" data-an-open-tab="safety"><span class="an-sc-k">🛡 권리 안전성</span><b>' + esc(scLabel) + '</b><i>' + esc(r.has ? '인수금액 ' + (sc.inheritAmt !== null ? eokTxt(sc.inheritAmt) : '미확인') : '권리 요약 미수집 · 공개 응답 미포함') + '</i></button>' +
      '<button type="button" class="an-sumcard go" data-an-open-tab="safety"><span class="an-sc-k">⚖️ 권리분석기</span><b>자세히 보기 →</b><i>' + (ai.ratio !== null ? '최저가율 ' + ai.ratio + '% · ' + (ai.fails || '') : '') + '</i></button>' +
      '</div>';
    return h;
  }

  /* 전역 클릭 처리 — 요약 카드·목록에서 물건 열기·탭 이동 · 용어 해설 팝오버 */
  document.addEventListener('click', function (e) {
    var tm = e.target.closest ? e.target.closest('[data-an-term]') : null;
    if (tm) {
      e.preventDefault();
      var tk = tm.getAttribute('data-an-term'), tid = tm.getAttribute('data-an-asset');
      if (TIP.anchor === tm && TIP.el) closeTermPop(); else showTermPop(tm, tk, tid);
      return;
    }
    if (TIP.el && !(e.target.closest && e.target.closest('.an-termpop'))) closeTermPop();
    if (e.target.closest && e.target.closest('.an-termpop-x')) { closeTermPop(); return; }
    var go = e.target.closest ? e.target.closest('[data-an-go]') : null;
    if (go) {
      e.preventDefault();
      var sid = go.getAttribute('data-an-go');
      var sec = document.querySelector('[data-an-sec="' + sid + '"]');
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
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
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeTermPop(); return; }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var tm = e.target.closest ? e.target.closest('[data-an-term]') : null;
    if (tm) { e.preventDefault(); showTermPop(tm, tm.getAttribute('data-an-term'), tm.getAttribute('data-an-asset')); return; }
    var el = e.target.closest ? e.target.closest('.an-cap-row[data-an-open], .an-pick-row[data-an-open]') : null;
    if (el && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); openAssetRights(el.getAttribute('data-an-open')); }
  });
  window.addEventListener('scroll', function () { if (TIP.el) closeTermPop(); }, true);
  window.addEventListener('resize', function () { if (TIP.el) closeTermPop(); });

  /* ── 주기적 마운트(상세 다시 그려질 때) ── */
  function start() {
    try { if (window.OAAB_RTMS && window.OAAB_RTMS.ready) Promise.resolve(window.OAAB_RTMS.ready()).then(marketClear).catch(function () { /* noop */ }); } catch (e) { /* noop */ }
    var obs = new MutationObserver(function () { if (start._t) return; start._t = setTimeout(function () { start._t = 0; tryMount(); }, 80); });
    obs.observe(document.body, { childList: true, subtree: true });
    setInterval(tryMount, 1200);
  }

  /* ════════════════════════════════════════════════════════════════════
     8. 🖨️ 한 장 리포트 (인쇄/PDF) · 🤖 이 물건 AI 질문
     ════════════════════════════════════════════════════════════════════ */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function reportHTML(a) {
    var ai = infoOf(a) || {};
    var S = safetyOf(a), si = S.scoreInfo, r = S.rights;
    var mr = marketRefOf(a);
    var rec = recOf(a) || {}, ex = rec.extra || {};
    var plan = investPlan(a, defaultCalc(a));
    var d = new Date();
    var stamp = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    var kind = ai.kind || a.sub_type || '공매';
    var isCourt = a.sub_type !== '공매';
    var ddTxt = ai.bidD ? (ai.dday < 0 ? '기일 경과 D+' + Math.abs(ai.dday) : (ai.dday === 0 ? 'D-DAY' : 'D-' + ai.dday)) : '미확인';
    var h = '<article class="an-rp" data-an-rp="' + esc(a.id) + '">';
    h += '<header class="an-rp-head"><div class="an-rp-kicker">🔨 경·공매 한 장 리포트 · 수집 공개값 기준 · 출력 ' + esc(stamp) + '</div>' +
      '<h1>' + esc(a.name) + '</h1>' +
      '<p class="an-rp-addr">' + esc(a.address || '') + '</p>' +
      '<p class="an-rp-meta">' + esc([kind, sectorLabel(sectorOf(a)), a.region].filter(Boolean).join(' · ')) +
        (ai.court || ai.caseNo ? ' · ' + esc([ai.court, ai.caseNo].filter(Boolean).join(' ')) + (ai.itemNo ? ' 물건 ' + esc(ai.itemNo) : '') : '') +
        ' · ' + esc(isCourt ? '매각기일' : '입찰일') + ' ' + esc(ai.bidDate || '미확인') + ' (' + esc(ddTxt) + ')</p></header>';
    /* 핵심 수치 */
    h += '<div class="an-rp-kpis">' +
      '<div><span>감정가</span><b>' + (ai.appraisal !== null ? eokTxt(ai.appraisal * 1e8) : '미확인') + '</b></div>' +
      '<div><span>최저입찰가</span><b>' + (ai.minBid !== null ? eokTxt(ai.minBid * 1e8) : '미확인') + '</b></div>' +
      '<div><span>최저가율</span><b>' + (ai.ratio !== null ? ai.ratio + '%' : '미확인') + '</b></div>' +
      '<div><span>유찰</span><b>' + esc(ai.failsN !== null ? (ai.failsN === 0 ? '신건(0회)' : ai.failsN + '회') : '미확인') + '</b></div>' +
      '<div><span>입찰보증금(참고·추정)</span><b>' + (ai.deposit !== null ? '≈ ' + eokTxt(ai.deposit * 1e8) : '미확인') + '</b></div>' +
      '<div><span>' + (isCourt ? '매각기일' : '입찰일') + '</span><b>' + esc(ai.bidDate || '미확인') + '</b></div>' +
      '</div>';
    /* 안전 점수 */
    h += '<section class="an-rp-sec an-rp-score an-score-' + si.gradeKey + '"><h2>🧮 안전 점수 · 등급</h2>';
    if (si.score !== null) {
      h += '<p class="an-rp-scoreline"><b>' + si.score + '점 / 100</b> · <b>' + esc(si.gradeLabel) + '</b> <small>(80~100 안전 · 60~79 주의 · 40~59 경고 · 0~39 위험)</small></p>';
      if (si.deductions.length) h += '<ul class="an-rp-list">' + si.deductions.map(function (x) { return '<li>−' + x.pts + ' ' + esc(x.label) + (x.note ? ' — ' + esc(x.note) : '') + '</li>'; }).join('') + '</ul>';
      else h += '<p>감점 요인 없음 — 수집된 권리 요약 기준</p>';
      if (si.neutral.length) h += '<p class="an-rp-small">중립 특수조건(감점 없음): ' + esc(si.neutral.join(', ')) + '</p>';
      h += '<p class="an-rp-small">' + esc(si.note) + '</p>';
    } else {
      h += '<p class="an-rp-scoreline"><b>미수집(등기·명세서)</b> — 0~100 점수 미산출</p><p class="an-rp-small">' + esc(si.note) + '</p>';
    }
    h += '</section>';
    /* 3축 교차 요약 */
    var all = String(r.special_terms || '') + ' ' + String(r.inherit_risk || '');
    var insuTxt = !r.has ? '미확인' : (S.inheritAmt !== null && S.inheritAmt > 0 ? '인수 보증금 ' + manTxt(S.inheritAmt) : (DANGER_RE.test(all) ? '인수 위험 기재' : '인수 권리 없음(미검출)'));
    var daeTxt = !r.has ? '미확인' : (S.senior > 0 ? '위험 · 선순위 보증금 ' + manTxt(S.senior) : (/선순위임차/.test(all) ? '주의 · 선순위임차 표기' : '특이 없음(수집 요약)'));
    h += '<section class="an-rp-sec"><h2>⚖️ 3축 교차 요약 — 권리 · 시세 · 투자</h2><table class="an-rp-tb"><tbody>' +
      '<tr><th>권리 관점</th><td>말소기준권리 ' + esc(r.malso_date || '미수집(등기부)') + ' · 인수 권리 ' + esc(insuTxt) + ' · 대항력 임차인 ' + esc(daeTxt) + '</td></tr>' +
      '<tr><th>시세 관점</th><td>' + (mr.has
        ? '같은 용도(' + esc(mr.myType) + ') 실거래 ' + mr.n + '건 기준 추정 시세 ' + eokTxt(mr.est * 1e8) + ' (' + esc(mr.basis) + ') · 감정가 ' + (mr.apprPct !== null ? mr.apprPct + '%' : '-') + ' · 최저가 ' + (mr.minPct !== null ? mr.minPct + '%' : '-') + (mr.excess ? ' · ⚠ 시세 초과(' + mr.excessPct + '% 높음)' : '')
        : '시세 근거 부족 — 같은 용도 매매 실거래 사례 없음(괴리율 미산출)') + '</td></tr>' +
      '<tr><th>투자 관점</th><td>' + (plan.min
        ? ('최저가 낙찰 시 취득원가 ' + eokTxt(plan.min.totalCost) + ' (취득세 ' + manTxt(plan.min.tax) + '·세율 ' + plan.taxRate + '%, 부대비용 ' + manTxt(plan.extrasMan * 1e4) + ', 자기자본 ' + eokTxt(plan.min.equity) + ')' +
          (plan.estSale !== null
            ? ' · 매도 손익 ' + (plan.min.saleProfit >= 0 ? '+' : '') + eokTxt(plan.min.saleProfit) + ' (' + pctTxt(plan.min.saleReturn, 1) + ', 매도가 ' + eokTxt(plan.estSale * 1e8) + ' 기준)' +
              ' · ' + (plan.maxBid !== null && !plan.belowMin ? '권고 입찰가 ' + eokTxt(plan.minBid * 1e8) + ' ~ ' + eokTxt(plan.maxBid * 1e8) + ' (최대선, 목표 자기자본 수익률 ' + plan.targetPct + '% 가정)' : (plan.maxBid !== null ? '권고 불가 — 최대선 ' + eokTxt(plan.maxBid * 1e8) + ' < 최저입찰가' : '최대선 미산출'))
            : ' · 시세 근거 부족으로 권고 입찰가·최대선 미산출'))
        : '최저입찰가 미확인 — 투자 역산 불가') + '</td></tr>' +
      '</tbody></table></section>';
    /* 권리 판정 표 */
    h += '<section class="an-rp-sec"><h2>🛡 권리 판정 항목</h2><table class="an-rp-tb"><thead><tr><th>항목</th><th>판정</th><th>근거</th></tr></thead><tbody>' +
      S.rows.map(function (x) { return '<tr class="an-v-' + x.cls + '"><th>' + esc(x.k) + '</th><td>' + esc(x.v) + '</td><td>' + esc(x.why) + '</td></tr>'; }).join('') +
      '</tbody></table></section>';
    /* 임차 · 특수조건 */
    h += '<section class="an-rp-sec"><h2>👥 임차 · 특수조건</h2>' + (r.has
      ? '<p>임차인 ' + (r.tenant_cnt !== null ? r.tenant_cnt + '명' : '미확인') + ' · 임차보증금 합계 ' + (r.deposit_sum ? manTxt(r.deposit_sum) : '미확인') + ' · 선순위 인수 보증금 ' + (r.senior_deposit_sum !== null ? manTxt(r.senior_deposit_sum) : '미확인') + ' · HUG 우선매수권 ' + esc((r.hug_priority && r.hug_priority !== '미확인') ? r.hug_priority : '미확인') + '</p>' +
        '<p>인수 위험: ' + esc(r.inherit_risk || '미확인') + ' · 특수조건: ' + esc(r.special_terms || '없음') + ' · 배수지급종기: ' + esc(ex.div || '미확인') + ' · 매각물건명세서 ' + (r.myeongse_available === null ? '미확인' : (r.myeongse_available ? '확보' : '미확보')) + '</p>'
      : '<p>권리 요약(현황조사서·매각물건명세서) 미수집 — 임차인·보증금·인수 위험 모두 미확인. 등기부등본·매각물건명세서 원문으로 확인해야 합니다.</p>') + '</section>';
    h += '<footer class="an-rp-foot">출처: 대법원 법원경매정보·온비드 공고 수집분, 국토교통부 실거래 신고분(OAAB_RTMS), 권리 요약(현황조사서·매각물건명세서 수집분). ' + esc(DISCLAIM) + ' 입찰보증금은 민사집행규칙 제63조(최저가 1/10) 기준 추정 참고값입니다. 매각기일·권리관계는 변경될 수 있으니 입찰 전 원문을 확인하세요.</footer>';
    h += '</article>';
    return h;
  }
  function preparePrint(a) {
    if (!a) return null;
    var host = document.getElementById('aucPrintHost');
    if (!host) { host = document.createElement('div'); host.id = 'aucPrintHost'; host.className = 'auc-print-host'; document.body.appendChild(host); }
    host.innerHTML = reportHTML(a);
    document.body.classList.add('an-print-body');
    return host;
  }
  function endPrint() {
    document.body.classList.remove('an-print-body');
    var host = document.getElementById('aucPrintHost');
    if (host && host.parentNode) host.parentNode.removeChild(host);
  }
  function printReport(a) {
    if (!a) { toast('인쇄할 물건이 없습니다.', true); return; }
    preparePrint(a);
    var done = function () { endPrint(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(function () {
      try { window.print(); } catch (e) { /* noop */ }
      setTimeout(done, 600);
    }, 60);
  }
  function askAI(a) {
    if (!a) { toast('질문할 물건이 없습니다.', true); return; }
    var prompt = buildPrompt(a);
    if (window.NAI_AI_INLINE && window.NAI_AI_INLINE.open) {
      try {
        window.NAI_AI_INLINE.open({ scope: 'detail', assetId: a.id, title: '🤖 ' + a.name + ' — 이 물건 AI 질문', prompt: prompt, autoRun: true });
        return;
      } catch (e) { /* noop */ }
    }
    copyText(prompt).then(function (ok) { toast(ok ? 'AI 질문 프롬프트를 복사했습니다. 인페이지 AI를 불러오지 못해 복사로 대신합니다.' : '복사 실패', !ok); });
  }

  window.NAI_AUC_AN = {
    recOf: recOf, rightsData: rightsData, safetyOf: safetyOf, safetyScore: function (a) { return safetyOf(a).scoreInfo; }, marketOf: marketOf,
    marketRefOf: marketRefOf, investPlan: investPlan, crossPanelHTML: crossPanelHTML, termInfo: termInfo, TERMS: TERMS,
    reportHTML: reportHTML, preparePrint: preparePrint, endPrint: endPrint, printReport: printReport, askAI: askAI,
    defaultCalc: defaultCalc, runCalc: runCalc, scenariosOf: scenariosOf,
    needEquityAtMin: needEquityAtMin, maxBidFor: maxBidFor, matchByEquity: matchByEquity,
    summaryCardsHTML: summaryCardsHTML, tryMount: tryMount, paintTab: paintTab, tabHTML: tabHTML,
    openAssetRights: openAssetRights, buildPrompt: buildPrompt, REG: REG, RENT_CONV: RENT_CONV,
    marketClear: marketClear, ensureIndex: ensureIndex, TARGET_RETURN_PCT: TARGET_RETURN_PCT
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
