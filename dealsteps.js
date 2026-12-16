/* =========================================================================
   딜브릿지 — dealsteps.js  (🧭 딜 단계별 이슈·주요 포인트 · 2026-12-16)
   -------------------------------------------------------------------------
   딜 1건 = 소싱 → 접촉 → 티저·IM → 실사 → LOI → 우협 → 클로징.
   단계마다 "이 단계에서 걸릴 수 있는 것 / 확인할 것 / 근거·시점"을 남기고,
   투자자 판정 근거(investors_evidence.js)의 이력·여력과 비교해
   "이 후보를 붙이려면 어느 단계에서 무엇을 확인해야 하는지"를 보여 줍니다.

   · 공개 저장소 파일입니다 — 담당자 실명·연락처를 넣지 않습니다.
   · 값은 확인된 것만. 확인 안 된 단계는 비워 두거나 '미확인'으로 적습니다.
   · 출처: 2026-12-14 젠스타메이트 킥오프 자료·통화(사내) · 매도측 자료·인터뷰
     (2026-12-04) · advisordata.js · 공시·보도.
   ========================================================================= */
(function () {
  'use strict';

  var STAGES = [
    { k: 'src',    label: '소싱',      short: '소싱' },
    { k: 'contact',label: '접촉',      short: '접촉' },
    { k: 'teaser', label: '티저·IM',   short: '티저' },
    { k: 'dd',     label: '실사',      short: '실사' },
    { k: 'loi',    label: 'LOI',       short: 'LOI' },
    { k: 'ex',     label: '우협',      short: '우협' },
    { k: 'close',  label: '클로징',    short: '클로징' }
  ];
  var STAGE_MAP = {};
  STAGES.forEach(function (s) { STAGE_MAP[s.k] = s; });

  var DATA = {
    asof: '2026-12-16',
    deals: {
      'jongno-place': {
        asset_id: 'off-008',
        asof: '2026-12-14',
        src: '2026-12-14 젠스타메이트 킥오프 · 매도측 자료·인터뷰(2026-12-04)',
        steps: [
          { s: 'src', t: '매각 시점은 대출·펀드 만기가 결정',
            d: '담보대출 2,060억이 2028-09-08, 펀드가 2032-09-06 만기 — 리파이낸싱 전에 매각을 끝내려는 일정입니다. 대출 조건(고정 4.3~4.4%)이 바뀌면 매도측 목표가도 흔들립니다.',
            chk: '대출 승계·조기상환 조건, 리파이낸싱 대안', src: '매도측 자료·인터뷰 2026-12-04', a: '2026-12-04', g: '확인' },
          { s: 'contact', t: '삼성화재 내부 인사로 속도 조절 요청',
            d: '2022년 셰어딜 참여 주체인 삼성화재가 담당자 변경으로 진행 속도를 늦춰 달라고 요청했습니다. 일정 영향은 아직 미확정 — 새 담당자 접촉은 매도측이 챙기는 사안으로 두고 있습니다.',
            chk: '일정 영향, 셰어딜 참여 주체의 재참여 여부', src: '2026-12-14 킥오프 통화(사내)', a: '2026-12-14', g: '확인' },
          { s: 'teaser', t: '업무분장·매각방식 표기가 아직 어긋남',
            d: '12/14 착수 → 1/4 본마케팅 9주. 업무분장표의 Teaser 2건·IM 4건이 젠스타메이트 단독 표기(NAI 공란)이고, 일정표는 입찰 매각, 요청자료는 지분거래 마케팅 목적으로 적혀 있습니다.',
            chk: 'NAI 몫 표기 확정, 입찰/지분거래 병행 여부', src: '12-14 KOM v5 · 요청자료(사내)', a: '2026-12-14', g: '확인' },
          { s: 'dd', t: '임대차는 안정, 엣지DC 전환 수치는 가정',
            d: '대상그룹이 마곡 이전을 철회하고 임대차를 5년 연장(2031-12)해 공실 0%입니다. 엣지DC 전환 시나리오 IRR은 Exit Cap 4.10%에서 14.40%, 4.50%에서 9.78%로 벌어져 가정 노출이 큽니다.',
            chk: '임대차 승계·재계약 조건, 전환 가정의 기준 명시', src: '매도측 Q&A · 사업계획(사내)', a: '2026-12-14', g: '확인' },
          { s: 'loi', t: '3/10 마감 — 응찰 모수가 아직 미확정',
            d: '2차 130건과 미정 증권사 24건을 1차 티저에 포함할지가 정해지지 않아 우협 후보군 크기가 달라집니다. 우협 포기 이력이 있는 후보는 이 단계에서 가격·자금조달 확약을 받아야 합니다.',
            chk: '2차·증권사 배분 확정, 확약(LOC) 수취 여부', src: '12-14 KOM 일정표(사내)', a: '2026-12-14', g: '확인' },
          { s: 'ex', t: '최고가 우협 후 포기 사례를 전제로',
            d: '3/16~17 인터뷰 → 3/20 우협 선정. 2023년 대신자산신탁이 더프라임타워·골든타워에서 최고가로 우협에 오르고도 포기한 전례가 있어, 조건부 확약·자금조달 증빙을 받는 절차가 필요합니다.',
            chk: '자금조달 확약·이사회 결의 확인', src: '공시·보도(2026-12-16 확인) · 12-14 일정표', a: '2026-12-16', g: '확인' },
          { s: 'close', t: '6/21 클로징 — 보수 분배는 미명기',
            d: '매각자문 보수는 기본 0.13% + 3,850억 초과분 3% 구조이고 NAI 50% 가정으로만 계산돼 있습니다. 분배율·기준금액이 문서에 아직 없습니다.',
            chk: '보수 분배율·기준금액 명기', src: '캐피탈랜드 제안서(사내)', a: '2026-12-14', g: '확인' }
        ]
      },
      'kb-yeongdeungpo': {
        asset_id: 'off-083',
        asof: '2026-12-10',
        src: 'advisordata.js(2026-12-10) · 보도',
        steps: [
          { s: 'src', t: '2024년 인수 후 2년 만의 매각',
            d: '2024년 831억원에 인수한 물건을 2027년 상반기 종결 목표로 매각 추진합니다. 매각가는 아직 공개되지 않았습니다.',
            chk: '목표가·매입가 대비 손익', src: '보도(2026-12-10)', a: '2026-12-10', g: '확인' },
          { s: 'contact', t: '자문사 선정 완료',
            d: '11/5 자문사 RFP → 12월 초 콜리어스코리아·딜로이트안진 컨소시엄 선정, 12/10 매각 착수 공표.',
            chk: '', src: '보도(2026-12-10)', a: '2026-12-10', g: '확인' },
          { s: 'dd', t: '임차인이 사실상 한 곳',
            d: 'SSG닷컴 81%·W컨셉코리아 19%로 임대율 100%지만 WALE이 3.38년으로 짧고, SSG닷컴이 수년째 대규모 영업손실입니다. 임차인 신용이 가격·금융 조건을 좌우합니다.',
            chk: '임차인 재무·재계약 의사, WALE 3.38년 이후 공실 위험', src: '보도(2026-12-10)', a: '2026-12-10', g: '확인' },
          { s: 'loi', t: '입찰 전 — 후보·가격 미정',
            d: '아직 본입찰 전이라 응찰 후보와 가격대가 확인되지 않았습니다.',
            chk: '응찰 모수, 매수자 자금 성격', src: '', a: '2026-12-10', g: '미확인' },
          { s: 'close', t: '2027 상반기 종결 목표',
            d: '우협 이후 임대차 승계·임차인 동의 확인이 필요합니다.',
            chk: '임대차 승계 동의', src: '보도(2026-12-10)', a: '2026-12-10', g: '확인' }
        ]
      }
    }
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  /* 사내 판단값(이슈·보수·인사) — 사내 역할에게만 그립니다 */
  function canSee() {
    try {
      var r = (window.naiMap && window.naiMap.role) ? window.naiMap.role() : '';
      return r === 'admin' || r === 'internal' || r === 'logi';
    } catch (e) { return false; }
  }

  function byDealId(dealId) { return DATA.deals[String(dealId || '')] || null; }
  function byAssetId(assetId) {
    if (!assetId) return null;
    var ids = Object.keys(DATA.deals);
    for (var i = 0; i < ids.length; i++) {
      if (DATA.deals[ids[i]].asset_id === assetId) return { id: ids[i], deal: DATA.deals[ids[i]] };
    }
    return null;
  }
  function stepAt(deal, k) {
    var list = (deal && deal.steps) || [];
    for (var i = 0; i < list.length; i++) if (list[i].s === k) return list[i];
    return null;
  }
  /** 미확인이 아닌 단계 수 / 확인 필요(이슈 있는) 단계 수 */
  function counts(deal) {
    var list = (deal && deal.steps) || [], gaps = 0, open = 0;
    list.forEach(function (x) { if (x.g === '미확인') gaps++; if (x.chk) open++; });
    return { steps: list.length, gaps: gaps, open: open };
  }

  /* ── 투자자 근거와 연결 — 이 후보가 어느 단계에서 걸리는가 ───────────── */
  function investorFlags(dealId, invId) {
    var out = [];
    var E = window.NAI_INV_EVIDENCE;
    if (!E || !E.get) return out;
    var r = E.get(invId);
    if (!r) return out;
    var deal = byDealId(dealId);
    (r.track || []).forEach(function (x) {
      if (String(x.result).indexOf('포기') >= 0) {
        var st = stepAt(deal, 'loi') || {};
        out.push({ s: 'loi', t: st.t || 'LOI', why: x.y + ' ' + x.asset + ' ' + x.result, src: x.src });
      }
    });
    if (r.cap && !r.cap.fund) out.push({ s: 'loi', t: '자금조달 확인', why: '여력·펀드 잔여 미확인', src: '—' });
    if (r.contact && r.contact.level === '장기') out.push({ s: 'contact', t: '접촉', why: '연락 ' + Math.round((r.contact.months || 0) / 12 * 10) / 10 + '년 경과', src: '리멤버 명함' });
    return out;
  }

  /* ── 화면 ① 자문사 딜 카드 — 한 줄 요약(클릭 이동을 막지 않게 비상호작용) ── */
  function cardLine(dealId) {
    var deal = byDealId(dealId);
    if (!deal || !canSee()) return '';
    var c = counts(deal);
    var dots = STAGES.map(function (s) {
      var st = stepAt(deal, s.k);
      var cls = !st ? 'na' : (st.g === '미확인' ? 'gap' : 'on');
      return '<i class="dst-dot ' + cls + '" title="' + esc(s.label + (st ? ' · ' + st.t : ' · 미기록')) + '"></i>';
    }).join('');
    return '<div class="dst-line" title="딜 단계별 이슈 — 물건 내용 보기에서 전체를 봅니다">' +
      '<span class="dst-dots">' + dots + '</span>' +
      '<span class="dst-txt">단계 점검 <b>' + c.open + '</b>' + (c.gaps ? ' · 미확인 ' + c.gaps : '') + '</span></div>';
  }

  /* ── 화면 ② 물건 상세 섹션 ───────────────────────────────────────────── */
  function sectionHtml(a) {
    if (!canSee()) return '';
    var hit = byAssetId(a && a.id);
    if (!hit) return '';
    var deal = hit.deal, c = counts(deal);
    var h = '<section class="detail-section dst-sec"><h4>🧭 딜 단계별 점검 <span class="dst-n">' + c.open + '개</span>' +
      '<span class="dst-asof">' + esc(deal.asof) + ' 기준</span></h4>';
    h += '<p class="dst-hint">단계마다 <b>걸릴 수 있는 것</b>과 <b>확인할 것</b>을 남겼습니다. 매칭은 이 단계 요건과 투자자 이력·여력을 함께 봅니다.</p>';
    h += '<table class="dst-table"><thead><tr><th>단계</th><th>이슈</th><th>확인할 것</th><th>근거·시점</th></tr></thead><tbody>';
    deal.steps.forEach(function (x) {
      var st = STAGE_MAP[x.s] || { label: x.s };
      h += '<tr class="dst-g-' + esc(x.g) + '">' +
        '<td class="dst-stage">' + esc(st.label) + '</td>' +
        '<td class="dst-issue"><b>' + esc(x.t) + '</b><span>' + esc(x.d) + '</span></td>' +
        '<td class="dst-chk">' + esc(x.chk || '—') + '</td>' +
        '<td class="dst-src">' + esc(x.src || '') + (x.a ? '<em>' + esc(x.a) + '</em>' : '') +
          (x.g === '미확인' ? '<i class="dst-badge">미확인</i>' : '') + '</td>' +
        '</tr>';
    });
    h += '</tbody></table>';
    /* 이 딜에서 이력·여력 때문에 걸리는 투자자 (값이 있을 때만) */
    var E = window.NAI_INV_EVIDENCE;
    if (E && E.tierOf && E.canSee && E.canSee()) {
      var rows = [];
      var ids = (E.deals[hit.id] && E.deals[hit.id].tiers) ? Object.keys(E.deals[hit.id].tiers) : [];
      var noCap1 = 0;
      var seen = {};
      ids.forEach(function (id) {
        var t = E.tierOf(hit.id, id);
        if (!t || t.t === '제외') return;
        var r = E.get(id) || {};
        if (t.t === '1차' && !(r.cap && r.cap.fund)) noCap1++;
        var flags = [];
        (r.track || []).forEach(function (x) {
          if (String(x.result).indexOf('포기') >= 0) flags.push({ s: 'LOI·우협', why: x.y + ' ' + x.asset + ' ' + x.result });
        });
        if (r.contact && r.contact.level === '장기') {
          var yrs = (r.contact.months || 0) / 12;
          var bucket = yrs >= 5 ? '5년 이상' : (yrs >= 3 ? '3~5년' : '2~3년');
          flags.push({ s: '접촉', why: '명함 최신 ' + bucket + ' 경과' });
        }
        flags.forEach(function (f) {
          var key = t.t + '|' + f.s + '|' + f.why;
          if (seen[key]) { seen[key].n++; return; }
          seen[key] = { tier: t.t, stage: f.s, why: f.why, n: 1 };
          rows.push(seen[key]);
        });
      });
      if (rows.length || noCap1) {
        rows.sort(function (x, y) {
          var ax = x.stage === '접촉' ? 1 : 0, ay = y.stage === '접촉' ? 1 : 0;
          return (ax - ay) || ((x.tier === '1차' ? 0 : 1) - (y.tier === '1차' ? 0 : 1)) || y.n - x.n;
        });
        h += '<div class="dst-inv"><b>이 단계에서 걸리는 후보</b>' +
          (noCap1 ? '<span class="dst-txt"> · 1차 후보 ' + noCap1 + '곳은 여력 미확인 — LOI 단계에서 자금조달 확약을 받아야 합니다</span>' : '') +
          '<table class="dst-table small"><thead><tr><th>판정</th><th>단계</th><th>걸리는 이유</th><th>곳수</th></tr></thead><tbody>';
        rows.slice(0, 6).forEach(function (r) {
          h += '<tr><td class="dst-tier t-' + (r.tier === '1차' ? '1' : '2') + '">' + esc(r.tier) + '</td>' +
            '<td>' + esc(r.stage) + '</td><td>' + esc(r.why) + '</td><td>' + r.n + '</td></tr>';
        });
        h += '</tbody></table></div>';
      }
    }
    h += '<div class="dst-foot">출처: ' + esc(deal.src || '') + '</div></section>';
    return h;
  }

  window.NAI_DEALSTEPS = {
    v: '20261216a',
    asof: DATA.asof,
    stages: STAGES,
    data: DATA,
    byDealId: byDealId,
    byAssetId: byAssetId,
    counts: counts,
    investorFlags: investorFlags,
    cardLine: cardLine,
    canSee: canSee,
    section: sectionHtml,
    /** match.js 가 읽는 비교 키 — 딜 요구조건(단계별 확인 항목)을 그대로 넘깁니다 */
    keys: function (dealId) {
      var deal = byDealId(dealId);
      if (!deal) return null;
      return {
        deal: dealId,
        asof: deal.asof,
        steps: deal.steps.map(function (x) { return { s: x.s, t: x.t, chk: x.chk, g: x.g }; })
      };
    }
  };
})();
