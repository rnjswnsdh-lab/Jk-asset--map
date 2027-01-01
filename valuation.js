/* =========================================================================
   딜브릿지 상업용 부동산 통합 지도 — valuation.js
   📊 밸류에이션 · 수익성 시뮬레이터 (2026-11-22 신설)

   - 물건별 렌트롤·OPEX·CAPEX 자료를 바탕으로 매입~매각 현금흐름을 재계산
   - 이니셜 캡 ↔ 매입가 연동, 구간별 조달금리, 엑시트 캡
   - 2D 민감도: ① 이니셜 캡 × 엑시트 캡  ② 조달금리 × 엑시트 캡
   - 프리셋: 종로플레이스(오피스·엣지DC), 김포고촌 KMTC, 수서 B1-3BL, 이천 덕평(롯데 PFV),
     트윈시티 남산(2020 렌트롤·공시 2026), 소노타워(2023-09-05 렌트롤), 뉴한일빌딩(2026-07 IM 렌트롤)
     — 수익형(렌트롤) 모드 / 케이카 오산동탄 — 공동주택 개발형(RLV) 모드
   - 물건 상세의 [📊 수익성 시뮬레이션]이 해당 물건의 프리셋으로 연결됩니다.
   - 공동주택 개발형(mode: 'dev_res'): 용적률·기부채납·분양가·공사비 → 분양수입·사업비 →
     감당 가능 지가(RLV)를 역산. 2종/3종 비교, 분양가×기부채납·용적률×공사비 2D 민감도.
   - 관리자 코드는 시나리오를 비공개 시트(valuations)에 저장·불러오기
     읽기 전용 코드는 저장 불가, 슬라이더·민감도 테스트는 자유
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var SYNC_URL = CFG.SYNC_URL || '';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ────────────────────────────── 표시 유틸 ────────────────────────────── */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function n0(v) { return (v === null || v === undefined || !isFinite(v)) ? '-' : Math.round(v).toLocaleString('ko-KR'); }
  function n1(v) { return (v === null || v === undefined || !isFinite(v)) ? '-' : (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function pct1(v) { return (v === null || v === undefined || !isFinite(v)) ? '-' : (Math.round(v * 10) / 10).toFixed(1) + '%'; }
  function pct2(v) { return (v === null || v === undefined || !isFinite(v)) ? '-' : (Math.round(v * 100) / 100).toFixed(2) + '%'; }
  function num(v, d) { var n = Number(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : (d === undefined ? 0 : d); }
  function irrPct(v) { return (v === null || !isFinite(v)) ? '-' : pct2(v * 100); }
  function nEok(v) { return (v === null || v === undefined || !isFinite(v)) ? '-' : (Math.abs(v - Math.round(v)) < 0.05 ? n0(v) : n1(v)); }

  /* ═══════════════ 🖥 DC 전환 사업수지 — 단일 계산 모듈 (2026-12-18) ═══════════════
     준오님 지시: "평당 매입가를 부지별로 했을 때 사업성이 어떻게 나오는지" 돌려본다.
     참조 구현 mini-apps/dc-feasibility/index.html 의 calc / irrOf 를 그대로 옮겼다.
     단위: 면적 평 · 평당가/건설비/임대료 만원 · 결과 억원 / % .
     valuation.js(DC 전환 블록) · devcase.js(개발 사업수지 DC 유형) 가 같이 쓴다. */
  var DCF = (function () {
    var D = { land: 6779, landp: 249, mw: 20, ppmw: 290, bld: 1100, fee: 8,
              rent: 34, vac: 5, opex: 20, cap: 6, yrs: 2, tgt: 15 };
    var P = {
      ys20: { name: '양산 20MW', land: 6779, landp: 249, mw: 20, ppmw: 290 },
      ys30: { name: '양산 30MW', land: 6779, landp: 249, mw: 30, ppmw: 290 },
      ys10: { name: '양산 10MW', land: 6779, landp: 249, mw: 10, ppmw: 290 }
    };
    function npv(r, f) {
      var s = 0;
      for (var i = 0; i < f.length; i++) s += f[i] / Math.pow(1 + r, i);
      return s;
    }
    function irrOf(f) {
      var lo = -0.95, hi = 3;
      if (npv(lo, f) * npv(hi, f) > 0) return NaN;
      for (var i = 0; i < 200; i++) {
        var m = (lo + hi) / 2, v = npv(m, f);
        if (v > 0) lo = m; else hi = m;
      }
      return (lo + hi) / 2 * 100;
    }
    function calc(p) {
      p = p || {};
      var areaPy = num(p.mw) * num(p.ppmw);
      var land = num(p.land) * num(p.landp) / 1e4;
      var bld = areaPy * num(p.bld) / 1e4;
      var fee = bld * num(p.fee) / 100;
      var total = land + bld + fee;
      var gross = areaPy * num(p.rent) * 12 / 1e4;
      var egi = gross * (1 - num(p.vac) / 100);
      var noi = egi * (1 - num(p.opex) / 100);
      var value = num(p.cap) > 0 ? noi / (num(p.cap) / 100) : 0;
      var profit = value - total;
      var margin = total > 0 ? profit / total * 100 : 0;
      var yrs = num(p.yrs);
      var flows = [-land - fee * 0.3];
      for (var y = 1; y <= Math.max(1, yrs); y++) {
        var share = y < yrs ? 0.55 : 0.45;
        var cf = -bld * share;
        if (y === yrs) cf += value;
        flows.push(cf - (y === 1 ? fee * 0.5 : fee * 0.2));
      }
      var irr = irrOf(flows);
      var maxLand = value / (1 + num(p.tgt) / 100) - bld - fee;
      var maxPerPy = num(p.land) > 0 ? maxLand * 1e4 / num(p.land) : NaN;
      return { areaPy: areaPy, land: land, bld: bld, fee: fee, total: total, gross: gross, egi: egi, noi: noi,
               value: value, profit: profit, margin: margin, irr: irr, maxLand: maxLand, maxPerPy: maxPerPy,
               costPerMw: num(p.mw) > 0 ? total / num(p.mw) : NaN,
               rentPerMw: num(p.mw) > 0 ? gross / num(p.mw) : NaN, flows: flows };
    }
    return { DEFAULTS: D, PRESETS: P, calc: calc, irrOf: irrOf, npv: npv };
  })();
  if (!window.NAI_DCFEAS) window.NAI_DCFEAS = DCF;

  function toast(msg, isErr) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    el.style.background = isErr ? '#b3262c' : '';
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.add('hidden'); el.style.background = ''; }, 2800);
  }

  /* ═════════════════════════════ 프리셋 ═════════════════════════════════ */
  /* tags: 'doc' = 원문·공식자료에서 확인, 'assume' = 시장 가정치 */
  var PRESETS = [
    {
      id: 'jp-office',
      name: '종로플레이스 (오피스 기본)',
      short: '종플 오피스',
      asset_ids: ['off-008'],
      sector: 'office',
      src: '실제 체결 렌트롤(2026.10.31)·OPEX/CAPEX 원문(첨부 3·4·6) 기준 · 6대 시나리오 ② 에셋딜 단일 3,500억·10년 구조',
      memo: '내부 검토안(2026-11-20) ② 에셋딜 단일: 매입 3,500억·Going-in 4.58%·CoC 3.14%·IRR 10.13%',
      verify: '같은 입력에서 검토안 IRR 10.13%는 엑시트 캡 4.25%에서 재현됩니다(계산 10.16%). 검토안 표의 4.50%를 그대로 넣으면 9.07%로 내려갑니다.',
      notes: [
        '명목 임대료 99,788원/평·월 × 13,835평 × 12개월 = 연 165.7억 [원문: 첨부3 Rent roll 합계행]',
        '렌트프리 연 2.76개월(대상 3개월/년·기타 2.0~2.9개월 가중) → 실효 연 127.6억 [원문]',
        '관리비(CAM) 42,448원/평·월 연 70.5억 + 추가관리비·주차 6.0억 = 기타수입 76.5억 [원문: 첨부6 2025 실적]',
        'OPEX 38.7억(2025 영업비용 합계, 감가상각 제외) [원문: 첨부4]',
        '공실률 2.5%·임대료 상승 2.5%/년은 시장 가정 [가정]',
        '조달: 선순위 61% 5.2→4.6→4.0%, 중순위 6% 6.7→6.1→5.5% [원문: 6대 시나리오 조달구조]',
        '엑시트 캡 기본 4.25%는 검토안 IRR 재현용 — 검토안 표기 4.50% [가정·재현용]',
        'CoC 차이 [가정·해석]: 검토안 3.14%는 AMC·자산관리 등 연간 기타비용을 반영한 값으로 보이며, 렌트롤·OPEX 원문에는 없는 항목이라 기타비용 0으로 두었습니다(필요 시 입력).',
        '취득 부대비용 6.4%(에셋딜 취득세·법무·중개) [원문: 시나리오 후속과제 #4]'
      ],
      inp: {
        name: '종로플레이스', sector: 'office', area_py: 13835, hold_years: 10,
        anchor: 'price', price_eok: 3500, entry_cap: 0, acq_cost_pct: 6.4, exit_cost_pct: 0.5, exit_cap_pct: 4.25,
        rent_mode: 'annual', rent_annual: 165.7, rent_per_py_month: 99788, rf_months: 2.76,
        other_income: 76.5, vacancy_pct: 2.5, rent_growth_pct: 2.5,
        opex: 38.7, opex_growth_pct: 2.5, other_cost: 0,
        capex_initial: 0, capex_annual: 2.0, exit_capex: 0,
        add_noi: 0, add_noi_start: 2,
        ltv_senior: 61.1, ltv_mezz: 6.0, deposit_eok: 0,
        s_rate1: 5.2, s_rate2: 4.6, s_rate3: 4.0,
        m_rate1: 6.7, m_rate2: 6.1, m_rate3: 5.5,
        target_irr: 10
      }
    },
    {
      id: 'jp-dc',
      name: '종로플레이스 (9·10F 엣지DC 3,800억)',
      short: '종플 엣지DC',
      asset_ids: ['dc-151'],
      sector: 'datacenter',
      src: '6대 시나리오 ⑥ 9·10층 부분 엣지DC(매입 3,800억·총투자 4,600억·순증 NOI 57.5억) · 렌트롤·OPEX는 오피스와 동일',
      memo: '내부 검토안(2026-11-20) ⑥: CapEx 800억(60% PF 480억 @5.5%)·부채 3,103억·에쿼티 1,497억·CoC 1.63%·IRR 14.40%',
      verify: '같은 입력에서 검토안 IRR 14.40%는 엑시트 캡 4.10%에서 재현됩니다. 검토안 표의 4.50%를 그대로 넣으면 9.78%로 내려갑니다(표기와 수치가 맞지 않는 지점).',
      notes: [
        '매입 3,800억(평당 2,747만) + CapEx 800억 = 총투자 4,600억. 쉐어딜로 기존 대출 2,623억 승계 [원문: 6대 시나리오 ⑥]',
        '부채 3,103억 = 승계 2,623억(4.4%) + CapEx PF 480억(5.5%) → LTV 67.5% [원문]',
        '순증 NOI +57.5억: IT 3.2MW × 도심 엣지 상면료 28만원/kW·월 × 가동률 87% − 기존 9·10F 오피스 임대수입·DC 운영비, 2028년(2년차)부터 [원문]',
        '엑시트 캡 기본 4.10%는 검토안 IRR 14.40% 재현용 — 표기 4.50%를 넣으면 9.78% [가정·재현용]',
        '5년 보유·갱신비용 120억 매각가 차감 [원문: 6대 시나리오]',
        '선결 조건: 방송통신시설 용도변경 심의, 한전 예비전력 인입(2N 불가) [원문: Q&A 2026-11-20]'
      ],
      inp: {
        name: '종로플레이스 (9·10F 엣지DC)', sector: 'datacenter', area_py: 13835, hold_years: 5,
        anchor: 'price', price_eok: 3800, entry_cap: 0, acq_cost_pct: 0, exit_cost_pct: 0.5, exit_cap_pct: 4.10,
        rent_mode: 'annual', rent_annual: 165.7, rent_per_py_month: 99788, rf_months: 2.76,
        other_income: 76.5, vacancy_pct: 2.5, rent_growth_pct: 2.5,
        opex: 38.7, opex_growth_pct: 2.5, other_cost: 0,
        capex_initial: 800, capex_annual: 1.0, exit_capex: 120,
        add_noi: 57.5, add_noi_start: 2,
        ltv_senior: 57.02, ltv_mezz: 10.43, deposit_eok: 0,
        s_rate1: 4.4, s_rate2: 4.4, s_rate3: 4.4,
        m_rate1: 5.5, m_rate2: 5.5, m_rate3: 5.5,
        target_irr: 14
      }
    },
    {
      id: 'gimpo-kmtc',
      name: '김포고촌 KMTC 물류센터',
      short: '김포고촌',
      asset_ids: ['log-049'],
      sector: 'logistics',
      src: '하나대체86호 2026년 9월 월간보고서(렌트롤 시트 3.2·P/L 시트 4) + 매각주관사 제안서(2026-10-30) 정량 가정',
      memo: '제안서 FI 기준: 매입 365억(평당 862만)·LTV 60%·All-in 5.6~5.7%·Exit 5.5%·IRR 10.09%·배당 4.35%. 목표 매각가 400억(평당 945만)',
      verify: '검토안 IRR 10.09%는 엑시트 캡 4.50%에서 재현됩니다(계산 10.26%). 제안서에 적힌 Exit 5.50%를 넣으면 IRR이 2.24%로 떨어집니다 — 365억 매입·5.5% 엑시트 조합은 성립하지 않습니다.',
      notes: [
        '연면적 13,998.35㎡ = 4,234.5평, 지하1~지상6층, 2016-07 준공, 임대율 100% [원문: 월간보고서 1.0·3.2]',
        'KMTC로지스틱스(구 고려해운항공) 전층 통임차, 2016-08~2031-07, 매년 8월 1.58% 인상, 연 RF 2개월(0.5개월×4회) [원문: 3.2 Rent roll]',
        '명목 임대료 47,000원/평·월 × 4,234.5평 = 월 1.99억 / 연 23.9억, 보증금 35.97억 [원문: 3.2]',
        '관리비는 실비 정산(통임차) → 기타수입 3.18억·OPEX 4.25억은 2026년 P/L 연환산 [원문: 4.2 P/L 16기 누적 9개월]',
        '매입 365억은 제안서 FI 기준 매각가 상한(목표 매각가 400억·SI 사용가치 391~413억) [원문: 제안서 31~32p]',
        '취득 부대비용 7.7%(28억)·승계 보증금 36억 = 제안서 조달표 [원문]',
        '엑시트 캡 기본 4.50%(인근 3Q25 4%대 거래·김포고촌 4.54% 사례) — 제안서 표기 5.50%와 다름 [가정]',
        'Going-in Cap 5.16%: 제안서 5.5%는 관리비 정산 마진을 0으로 보고 잔여비용만 차감한 NOI 20.1억 기준. 원문 P/L 기준 NOI는 18.8억 [원문·P/L]'
      ],
      inp: {
        name: '김포고촌 KMTC 물류센터', sector: 'logistics', area_py: 4234.5, hold_years: 5,
        anchor: 'price', price_eok: 365, entry_cap: 0, acq_cost_pct: 7.7, exit_cost_pct: 0.5, exit_cap_pct: 4.5,
        rent_mode: 'pyeong', rent_annual: 23.9, rent_per_py_month: 47000, rf_months: 2.0,
        other_income: 3.18, vacancy_pct: 0, rent_growth_pct: 1.58,
        opex: 4.25, opex_growth_pct: 2.0, other_cost: 0,
        capex_initial: 0, capex_annual: 0.5, exit_capex: 0,
        add_noi: 0, add_noi_start: 2,
        ltv_senior: 46.6, ltv_mezz: 0, deposit_eok: 36,
        s_rate1: 5.7, s_rate2: 5.3, s_rate3: 5.3,
        m_rate1: 0, m_rate2: 0, m_rate3: 0,
        target_irr: 10
      }
    },
    /* ── 2026-11-23 추가: 케이카 오산동탄(공동주택 개발형) · 수서 B1-3BL · 롯데 덕평 ── */
    {
      id: 'kia-osan',
      name: '케이카 오산동탄 (공동주택 개발형 · RLV)',
      short: '케이카 개발형',
      asset_ids: ['land-kia-osan'],
      sector: 'residential',
      mode: 'dev_res',
      src: '하나트러스트제7호 제8기 감사보고서(2026-06-30)·매각자문사 선정 RFP(2026-11-20) + 오산시 도시계획 조례 §51(2종 220%·3종 280%) + 오산 은계동·세교2지구 실거래',
      memo: '2026-11-23 개발형 수지 검토: 기부채납 17%·공사비 680만 기준 — 2종 220% 분양가 1,450/1,550/1,650만 → RLV 81/182/283억 · 3종 280% 1,550/1,650/1,750만 → 232/360/488억. 장부원가 463.7억 회수는 3종에서 분양가 평당 1,731만 원(84㎡ 공급 33평 ≈ 5.7억) 필요',
      verify: '이 화면의 RLV는 2026-11-23 검토식(순대지 = 사업지 × (1−기부채납), 지상 연면적 = 순대지 × 용적률, 지하 포함 연면적 = 지상 × 1.45, 세대수 = 지상 ÷ 33평, 사업비 = 지하 포함 연면적 × 공사비 + 매출 × 간접·금융·판매비 18% + 매출 × 시행마진 10%)을 그대로 구현했습니다. 기본값(3종 280%·기부채납 17%·공사비 680만·분양가 1,650만)에서 RLV 360억·평당 469만 원으로 검토치와 일치하고, 2종 220%·1,450만에서 81억·1,650만에서 283억이 재현됩니다.',
      notes: [
        '사업지: 오산시 은계동 7-30 외 9필지(현충로 95) 대지 25,352㎡ = 7,669평, 자연녹지·시가화예정 주거용지 [원문: RFP·감사보고서]',
        '인접 3,578평 포함 37,181㎡(11,247평) 도시개발구역 지정 제안서 제출 상태 — 통합 개발 시 사업지 면적을 전환해 보세요 [원문: RFP]',
        '용적률: 제2종 일반주거 220% / 제3종 일반주거 280% — 오산시 도시계획 조례 §51 상한 [원문]',
        '기부채납 17%는 도로·공원·녹지 등 기반시설 무상귀속 가정. 자연녹지→3종 상향 시 공공기여가 20~25%로 커질 수 있어 민감도 표에서 함께 보세요 [가정]',
        '지하 포함 연면적 계수 1.45(세대당 1.3~1.5대 주차), 세대당 공급 33평(84㎡)은 산출 가정 [가정]',
        '간접비·금융비·판매비 18%, 시행사 마진 10% (분양수입 대비) [가정]',
        '직접공사비 680만 원/평(지하 포함 연면적 기준) [가정]',
        '분양가 1,650만 원/평 ≈ 84㎡ 5.4억 원. 은계동 구축 평당 1,120만·세교2지구 신축 1,450만대 실거래 참고 [원문: 실거래]',
        '오산대역·오산역 도보 약 40분 비역세권 — 분양가 상단(1,850만 이상)은 신축 실거래 상회 구간 [원문: 카카오맵]'
      ],
      ref: {
        title: '참고 — 현재 리츠 보유·임대 조건 (하나트러스트제7호 제8기)',
        rows: [
          ['연 임대수익', '23.52억 (반기 11.76억 × 2)'],
          ['관리수익 · 시설관리비', '2.56억 / 2.56억 상계 → Y1 NOI 23.5억'],
          ['장부 취득원가', '463.7억 (토지 377.9 + 건물 85.9)'],
          ['차입금', '228억 (우리은행 180억 4.36% · 농협 48억 4.10%)'],
          ['임차보증금', '43.5억'],
          ['임차인 · 만기', '케이지모빌리티플랫폼 단일 · 2027-06-30 (2+1년 연장 확약)'],
          ['Going-in Cap', '5.07% (NOI 23.52억 ÷ 463.7억) · Exit 5.25% 기준 IRR 6.0%'],
          ['건물', '연면적 8,796.5평 · 1999~2017년 준공 모빌리티 시설']
        ]
      },
      inp: {
        mode: 'dev_res', name: '케이카 오산동탄 (공동주택 개발형)', sector: 'residential',
        asset_id: 'land-kia-osan', hold_years: 0, target_irr: 0,
        area_py: 7669, far_pct: 280, donation_pct: 17,
        sale_price_py: 1650, dev_cost_py: 680, soft_cost_pct: 18, profit_pct: 10,
        gfa_factor: 1.45, unit_py: 33, book_eok: 463.7
      }
    },
    {
      id: 'suseo-b13',
      name: '수서역세권 B1-3BL (선매각 2,850억·안정화)',
      short: '수서 3BL',
      asset_ids: ['off-suseo-b13'],
      sector: 'office',
      src: '수서 B1-3·4BL 자산소개자료(2026-11-12) + 개발원가·적정매각가 추정(2026-11-16) 안정화 임대수지',
      memo: '적정 매각가 2,850억(범위 2,750~2,950억) · 개발원가 2,384억(평당 2,050만) · 안정화 NOI 134.96억 · 업무 임대료 108,000원/평·월',
      verify: '안정화 임대료 108,000원/평·월·공실 5%·렌트프리 0.55개월을 넣으면 Y1 NOI 134억(원문 모델 134.96억)이 재현됩니다. 매수자 기준 Going-in Cap 4.70%·엑시트 캡 4.50%에서 자산 단독 IRR 6.9%·레버리지 9.4%로 목표 12%에 미달 — 매도자(WAD) 이익은 매각가 2,850억 대 원가 2,384억의 466억에서 나오는 구조입니다.',
      notes: [
        '연면적 12,439.21평 · 업무 임대면적 10,965.8평 · 근생 1,473.41평 [원문: 자산소개자료]',
        '업무 108,000원/평·월 = GBD 프라임 138,300원을 전용률(48.5%÷58%)로 조정 후 수서 할인 −7% [가정: 세빌스 3Q26]',
        '근생 150,000원/평·월·공실 5%·렌트프리 4%(0.55개월) → PGI 168.6억·EGI 153.8억 [원문 모델 04_임대수지]',
        '건물주 OPEX 18.84억(3BL 배분분) → NOI 134.96억 [원문 모델]',
        '개발원가 2,384억 = 공사비 1,068.3억(KCC 실계약) + 금융비 386.3억 + 토지·간접비 929억 [원문·추정]',
        '매입가 2,850억은 Cap 4.5~5.0%(2,700~3,000억)와 목표 IRR 12~15%(2,560~3,000억)의 교집합 중앙값 [가정]',
        '조달 LTV 60%·금리 5.2→4.8→4.6%는 2026년 오피스 담보대출 수준 가정 [가정]',
        '엑시트 캡 4.50%·임대료 상승 2.5%/년 [가정]'
      ],
      inp: {
        name: '수서역세권 B1-3BL 오피스', sector: 'office', area_py: 12439.2, hold_years: 5,
        anchor: 'price', price_eok: 2850, entry_cap: 0, acq_cost_pct: 4.6, exit_cost_pct: 0.5, exit_cap_pct: 4.5,
        rent_mode: 'annual', rent_annual: 168.638, rent_per_py_month: 0, rf_months: 0.55,
        other_income: 0, vacancy_pct: 5, rent_growth_pct: 2.5,
        opex: 18.84, opex_growth_pct: 2.5, other_cost: 0,
        capex_initial: 0, capex_annual: 0.5, exit_capex: 0,
        add_noi: 0, add_noi_start: 2,
        ltv_senior: 60, ltv_mezz: 0, deposit_eok: 0,
        s_rate1: 5.2, s_rate2: 4.8, s_rate3: 4.6,
        m_rate1: 0, m_rate2: 0, m_rate3: 0,
        target_irr: 12
      }
    },
    {
      id: 'lotte-deokpyeong',
      name: '이천 덕평 물류센터 (기존 임대 유지·시장가 기준)',
      short: '롯데 덕평',
      asset_ids: ['log-fnd-032'],
      sector: 'logistics',
      src: '롯데건설 자료(2026-11-19)·자산개요(2026-11-02) + 맥스개발 수지분석(2026-11-20) 기존 임대 유지 시나리오',
      memo: '기존 A·B·C동 17,712평 · 롯데글로벌로지스 책임임차 2.7만원/평(2030-06 만기) · NOI 48.8억 / Cap 6.0~6.5% 가치 751~813억 vs 대출 1,570억',
      verify: '연 임대수입 57.4억의 85%를 NOI로 보면 48.8억, Cap 6.0% 가치 813억이 재현됩니다. 현재 대출 1,570억이 담보가치를 700~800억 웃돌아(LTV 177~209%) 에쿼티가 이미 잠식된 구조 — DC 전환·수전 프리미엄이나 필지 분할매각 없이는 리파이(B/L 2027-02)가 성립하지 않습니다.',
      notes: [
        '기존 연면적 17,711.78평(A 6,931.53 / B 10,730.49 / C 49.76) · 2006~2009년 준공 [원문: 자산개요]',
        '책임임차 2025-07 개시·5년·평당 2.7만원(연면적 기준) → 연 임대수입 57.4억 [원문: 롯데 메일 본문]',
        'NOI 48.8억은 임대수입의 85%(관리비 별도 정산·공실 0·단일 임차) 가정 [가정]',
        '매입가 813억은 Cap 6.0% 시장가치 — 인수원가 1,300억·현 투입원가 1,620억과 구분해 보세요 [추정]',
        '엑시트 캡 6.0%(2006년 준공·지하 48%·관련사 임차), 임대료 상승 1.0%/년 [가정]',
        '보유 4년은 책임임차 만기 2030-06에 맞춘 가정 [가정]',
        'DC 20MW 전환·물류 단독 맥스개발 수지는 별도 — 필요 임대료 7.5~10.3만원/평(YoC 5.5~6.5%)로 시세의 2~3배 [원문: 맥스개발 수지분석]'
      ],
      inp: {
        name: '이천 덕평 물류센터 (기존 임대)', sector: 'logistics', area_py: 17711.78, hold_years: 4,
        anchor: 'price', price_eok: 813, entry_cap: 0, acq_cost_pct: 4.6, exit_cost_pct: 0.5, exit_cap_pct: 6.0,
        rent_mode: 'annual', rent_annual: 57.4, rent_per_py_month: 0, rf_months: 0,
        other_income: 0, vacancy_pct: 0, rent_growth_pct: 1.0,
        opex: 8.6, opex_growth_pct: 2.0, other_cost: 0,
        capex_initial: 0, capex_annual: 0.5, exit_capex: 0,
        add_noi: 0, add_noi_start: 2,
        ltv_senior: 60, ltv_mezz: 0, deposit_eok: 0,
        s_rate1: 6.0, s_rate2: 6.0, s_rate3: 6.0,
        m_rate1: 0, m_rate2: 0, m_rate3: 0,
        target_irr: 6
      }
    },
    /* ── 2027-01-01 추가: 추출 렌트롤·OPEX 반영 물건 3건 — 트윈시티 남산 · 소노타워 · 뉴한일빌딩 ──
       OPEX 기본값(오피스 12%)은 그대로 두고, 원문에 OPEX가 있는 건은 실측값을 직접 넣습니다. */
    {
      id: 'twincity-namsan',
      name: '트윈시티 남산 (오피스동 · 2020 렌트롤 · 공시 2026)',
      short: '트윈시티남산',
      asset_ids: ['off-rst-002'],
      sector: 'office',
      src: '트윈시티남산 IM(이지스자산운용 2020-03-13) p.9~10 Rent Roll(2020-03-31 기준)·p.22 운영비용 가정 · 신한알파리츠 사업보고서 2026.09(임대율)·반기보고서 2026.06(감정가)·IR 2026-10-14(임대차 갱신)',
      memo: '2020-08-26 신한알파남산리츠 취득 2,386억(평당 2,100만원·총투입 2,541억) · 2026-09 임대율 99.0% · 감정가 3,178억(2025-03-17 삼창) · 매입 Cap 3.9%(IR) · 2027-01 매각자문 RFP 예정(2026-12-23 구두·근거 C)',
      verify: '이 입력에서 Y1 NOI 84.3억 · Going-in Cap 3.53% · Levered IRR −6.2%가 계산됩니다. 2020 렌트롤 실측 임대료(가중평균 78,891원/평·월) 기준이며, 2026 1Q~3Q 갱신 임대료 +19.0%를 임대료에 반영하면(93,880원/평·월) Going-in Cap 4.38% · Levered IRR 6.6%로 올라갑니다.',
      notes: [
        '임대면적 11,360.42평(오피스 9,860.72 · 리테일 1,343.78 · 기타 155.92) · 전용 5,648.96평 [원문: 2020-03-31 Rent Roll]',
        '2020-03-31 계약 임대료: 오피스 84,598원/평·월 · 리테일 44,810 · 기타 11,661 → 가중평균 78,891원/평·월(연 107.5억) [원문: Rent Roll 합계행]',
        '관리비(임차인 부담 별도 수령): 오피스 38,879원/평·월 · 리테일 22,609 [원문: Rent Roll]',
        '주요 임차인: CJ올리브네트웍스(약 8,091평 · 2021-11-30 만기) · 한국머스크(800.24평 · 2020-11-30) 등 — 2026년 공시 임차인은 CJ올리브네트웍스·패스트파이브 등 [원문: 2020 IM · 사업보고서 2026.09]',
        'OPEX 27.4억/년 = 20,108원/평·월(연면적 11,360평 기준) — PM/FM 7,500 · 수도광열 6,000 · 제세공과금 4,696 · 수선·보험 1,250 · 교통유발 563 · 예비 100(합 20,109). 건물 전체가 부담하는 총 OPEX이며 관리비 별도 수령 순 OPEX(오피스 5% 가정)와 기준이 다릅니다 — IM 명목임대 115.3억 대비 23.8% · 렌트롤 임대료 합계 107.5억 대비 25.5% [원문: 2020 IM p.22]',
        '부수수익 5.27억/년 = 관리비회입 15.17백만 + 주차 20.25 + 기타 8.50(월) [원문: 2020 IM p.22]',
        '공실률 1.0% = 2026-09 사업보고서 임대율 99.0%(2026-03·06 100.0%) — 2020 IM 가정은 3.9%(임대율 96%) [원문: 공시]',
        '2026 1Q~3Q 임대 9,122평·31건(신규 11·재계약 20) 임대료 +19.0% · 관리비 +2.0% · E.NOC +23.8% — 위 2020 렌트롤 임대료에는 미반영 [원문: IR 2026-10-14]',
        '최신 공시: 감정가 3,178억(2025-03-17 삼창 · 평당 2,798만원) · 대출 1,650억 4.0% 만기 2028-08-28 · 2026 상반기 자산 2,488.9억·부채 1,746.4억·영업수익 39.28억 [원문: 반기·사업보고서 2026]',
        '매각: NH 매각 검토 예정 자산(2026-06) · 18기 주총소집공고 보유부동산 매각 검토·추진(2026-11-23) · 2027-01 매각자문사 RFP 예정(2026-12-23 구두·근거 C) [원문: 보도·공시]',
        '취득 2,386억(2020-08-26 · 평당 2,100만원 · 총투입 2,541억 · 감정 2,684억 대비 −11%) — 2020 IM 제시 2,357억과 구분 [원문: 취득 공시·보도]',
        'RF 0개월(계약 임대료 기준) · CAPEX 미반영 — IM TI는 전용평당 150만원·임대기간 3년 반영(2020년 7.87억 · 2021년 52.13억 별도) [원문]',
        'Exit Cap 4.20% = CBD 2026 3Q 시장 집계 · 임대료 상승 2.0%/년 · 보유 5년 · LTV 60% · 금리 5.2→4.8→4.5% · 취득 부대비용 6.4% [가정]'
      ],
      inp: {
        name: '트윈시티 남산 (오피스동)', sector: 'office', area_py: 11360.42, hold_years: 5,
        anchor: 'price', price_eok: 2386, entry_cap: 0, acq_cost_pct: 6.4, exit_cost_pct: 0.5, exit_cap_pct: 4.2,
        rent_mode: 'pyeong', rent_annual: 107.55, rent_per_py_month: 78891, rf_months: 0,
        other_income: 5.27, vacancy_pct: 1.0, rent_growth_pct: 2.0,
        opex: 27.4, opex_growth_pct: 2.0, other_cost: 0,
        capex_initial: 0, capex_annual: 0, exit_capex: 0,
        add_noi: 0, add_noi_start: 2,
        ltv_senior: 60, ltv_mezz: 0, deposit_eok: 0,
        s_rate1: 5.2, s_rate2: 4.8, s_rate3: 4.5,
        m_rate1: 0, m_rate2: 0, m_rate3: 0,
        target_irr: 10
      }
    },
    {
      id: 'sono-tower',
      name: '소노타워 (문정 · 2023-09-05 렌트롤)',
      short: '소노타워',
      asset_ids: ['off-rst-034'],
      sector: 'office',
      src: '[KPMG] 렌트롤 「임차현황」 2023-09-05 스냅숏(1쪽) · [KPMG] 소노타워_TM_ver0.1(2023-09-04) · 딜브릿지 리서치 거래사례 261030(2025-11-14 거래 2,500억)',
      memo: '임대면적 10,319.65평(34,114.54㎡) · 전용 5,223.17평 · 평균 임대료 58,896원/평·월 · 관리비 21,638원/평·월(임차인 부담) · 공실 B1 140.11평(1.36%) · 2025-11-14 거래 2,500억(평당 2,421만원·연면적 10,327.5평)',
      verify: '이 입력에서 Y1 NOI 63.2억 · Going-in Cap 2.53%가 계산되고, Exit Cap 4.10%로는 매각가치가 매입가 2,500억을 밑돌아 Levered IRR −41.6%로 나옵니다. 2023 렌트롤 임대료(앵커 임차인 53,000원/평·월)를 그대로 쓴 결과로, 2025년 말 조건 만료 후 임대료 현실화 없이는 매입가를 정당화하기 어렵다는 뜻입니다.',
      notes: [
        '임대면적 34,114.54㎡(10,319.65평) · 전용 17,266.69㎡(5,223.17평) · 전용률 50.6% [원문: 2023-09-05 렌트롤]',
        '계약기준 평단가: 보증금 625,151원/평 · 임대료 58,896원/평·월 · 관리비 21,638원/평·월 · NOC 160,967원/전용평·월 [원문]',
        '공실: B1 463.18㎡(140.11평) 1건 → 임대면적 대비 1.36%(2023-09-05 스냅숏 · 현행 공실 미확인) [원문]',
        '앵커 임차인(9·14·15층) 임대료 53,000원/평·월 · 저층부 12~12.9만원 — 2023-09 원문 각주: 9·14·15층은 앵커 임차인이 2025년 말까지 사용하는 조건으로 협의 필요(이후 재계약 미확인) [원문]',
        '관리비 21,638원/평·월은 임차인 부담 회입분이고 건물주 OPEX 분해는 원문에 없음 → OPEX는 전역 오피스 기본 12%(관리비 상계 후 자기부담) 적용: 명목임대 72.9억 × 12% = 8.75억 [가정]',
        '매입가 2,500억 = 2025-11-14 거래사례(평당 2,421만원 · 연면적 10,327.5평 기준 · 딜브릿지 리서치 거래사례 261030) [원문: 거래사례]',
        'Exit Cap 4.10% = GBD 2026 3Q 시장 집계 · 임대료 상승 2.0%/년 · 보유 5년 · LTV 60% · 금리 5.2→4.8→4.5% · CAPEX 연 0.5억 [가정]',
        '렌트프리 미반영(계약기준 평단가) [가정]'
      ],
      inp: {
        name: '소노타워', sector: 'office', area_py: 10319.65, hold_years: 5,
        anchor: 'price', price_eok: 2500, entry_cap: 0, acq_cost_pct: 6.4, exit_cost_pct: 0.5, exit_cap_pct: 4.1,
        rent_mode: 'pyeong', rent_annual: 72.93, rent_per_py_month: 58896, rf_months: 0,
        other_income: 0, vacancy_pct: 1.36, rent_growth_pct: 2.0,
        opex: 8.75, opex_growth_pct: 2.0, other_cost: 0,
        capex_initial: 0, capex_annual: 0.5, exit_capex: 0,
        add_noi: 0, add_noi_start: 2,
        ltv_senior: 60, ltv_mezz: 0, deposit_eok: 0,
        s_rate1: 5.2, s_rate2: 4.8, s_rate3: 4.5,
        m_rate1: 0, m_rate2: 0, m_rate3: 0,
        target_irr: 10
      }
    },
    {
      id: 'new-hanil',
      name: '뉴한일빌딩 (마포 공덕 · 2026-07 IM 렌트롤)',
      short: '뉴한일빌딩',
      asset_ids: ['mtg-1019-yeomri-newhanil'],
      sector: 'office',
      src: '뉴한일빌딩 IM(2026-07) p.8 Highlights·p.10 Property Overview·p.12 Stacking Plan·p.22 Rent Roll(2026-06-30 기준 · 매도인 제공자료)',
      memo: '임대면적 1,304.72평(4,313.11㎡) · 월임대료 77,240,000원(평당 59,201원·연 9.27억) · 보증금 8.2억 · 공실 0%(11개사 11개 호실) · WALE 약 1.0년(2026-03-31)·94%가 2027년 내 만기 · 호가 450억(평당 3,093만원)',
      verify: '이 입력에서 Y1 NOI 8.2억 · 호가 450억 대비 Going-in Cap 1.81%로, 호가 그대로는 Exit Cap 4.20% 기준 수익이 나오지 않습니다(Unlevered IRR −12.6%). 임대면적의 94%가 2027년 내 만기이고 현 임대료 59,201원/평·월이 권역 시세보다 낮아, 임대료 현실화·리모델링·증축(법정 상한 +51%p) 여지가 가치의 핵심입니다.',
      notes: [
        '소재지 서울 마포구 백범로 130(염리동 156-1, 155-25) · 대지 1,327㎡(401.42평) · 연면적 4,809.71㎡(1,454.94평) · 지상 6층·지하 2층 · 1985-04-11 사용승인(41년) · 주차 22대 [원문: IM p.10]',
        '용도지역 준주거·제3종일반주거 · 용적률 255.59%(법정 상한 약 307% → +51%p · 연면적 약 960㎡ 증축 여력) [원문: IM p.7·10]',
        '임대면적 4,313.11㎡(1,304.72평 · 연면적의 89.7%) · 보증금 합계 820,000,000원(8.2억) · 월임대료 합계 77,240,000원(평당 59,201원 · 연 9.27억) · 11개사 11개 호실 [원문: IM p.22 Rent Roll · 2026-06-30 기준]',
        '임대차 만기: 2026년 806㎡ · 2027년 3,275㎡ · 2028년 231㎡ → 임대면적의 약 94%가 2027년 내 만기 · WALE 약 1.0년(면적가중 · 2026-03-31) [원문: IM p.13]',
        '공실 0% — 2026-06-30 Rent Roll 전 호실 임대 · 앵커 임차인은 2004년 입주(약 22년 장기임차) [원문: IM p.8]',
        '매도인 제공 IM에 건물 OPEX·관리비 자료 없음 → OPEX는 전역 오피스 기본 12%(관리비 상계 후 자기부담) 적용: 명목임대 9.27억 × 12% = 1.11억 [가정]',
        '가격은 호가(Asking Price) 450억원(VAT 별도) — 연면적 평당 약 3,093만원 · 대지 평당 약 1.12억원 · 매입가 아님 [원문: IM p.10]',
        '임대료 현실화 전제: 임대면적의 94%가 2027년 내 만기 · 현 평당 59,201원은 공덕·마포 권역 시장 임대료보다 낮아 리모델링·임대료 현실화·증축 여지가 가치의 핵심 [가정·해석]',
        'Exit Cap 4.20% = CBD 2026 3Q 시장 집계(마포·공덕 권역) · 임대료 상승 2.0%/년 · 보유 5년 · LTV 60% · 금리 5.2→4.8→4.5% · CAPEX 연 0.5억 [가정]',
        '딜브릿지 물건 DB 에는 mtg-1019-yeomri-newhanil(염리동 뉴한일빌딩)로 등재 — 물건 상세의 [📊 수익성 시뮬레이션] 에서 이 프리셋이 열립니다 [참고]'
      ],
      inp: {
        name: '뉴한일빌딩', sector: 'office', area_py: 1304.72, hold_years: 5,
        anchor: 'price', price_eok: 450, entry_cap: 0, acq_cost_pct: 6.4, exit_cost_pct: 0.5, exit_cap_pct: 4.2,
        rent_mode: 'pyeong', rent_annual: 9.27, rent_per_py_month: 59201, rf_months: 0,
        other_income: 0, vacancy_pct: 0, rent_growth_pct: 2.0,
        opex: 1.11, opex_growth_pct: 2.0, other_cost: 0,
        capex_initial: 0, capex_annual: 0.5, exit_capex: 0,
        add_noi: 0, add_noi_start: 2,
        ltv_senior: 60, ltv_mezz: 0, deposit_eok: 0,
        s_rate1: 5.2, s_rate2: 4.8, s_rate3: 4.5,
        m_rate1: 0, m_rate2: 0, m_rate3: 0,
        target_irr: 10
      }
    }
  ];

  function presetById(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return null;
  }

  /* ═════════════════════════════ 엔진 ═══════════════════════════════════ */
  function rateAt(inp, kind, y) {
    var k1 = kind === 's' ? 's_rate1' : 'm_rate1';
    var k2 = kind === 's' ? 's_rate2' : 'm_rate2';
    var k3 = kind === 's' ? 's_rate3' : 'm_rate3';
    var r = (y <= 2) ? num(inp[k1]) : (y <= 5 ? num(inp[k2]) : num(inp[k3]));
    return r / 100;
  }

  function derive(inp) {
    var area = num(inp.area_py);
    var rentAnnual = (inp.rent_mode === 'pyeong')
      ? area * num(inp.rent_per_py_month) * 12 / 1e8
      : num(inp.rent_annual);
    var rf = num(inp.rf_months) / 12;
    if (rf > 1) rf = 1;
    var eff = rentAnnual * (1 - rf);
    var other = num(inp.other_income);
    var vac = num(inp.vacancy_pct) / 100;
    var income1 = (eff + other) * (1 - vac);
    var opex1 = num(inp.opex);
    return { area: area, rentAnnual: rentAnnual, eff: eff, other: other, income1: income1, opex1: opex1, noi1: income1 - opex1 };
  }

  function irr(cfs) {
    var hasPos = false, hasNeg = false;
    for (var i = 0; i < cfs.length; i++) { if (cfs[i] > 0) hasPos = true; if (cfs[i] < 0) hasNeg = true; }
    if (!hasPos || !hasNeg) return NaN;
    var lo = -0.9999, hi = 5;
    var npv = function (r) {
      var s = 0;
      for (var t = 0; t < cfs.length; t++) s += cfs[t] / Math.pow(1 + r, t);
      return s;
    };
    if (npv(lo) * npv(hi) > 0) return NaN;
    for (var k = 0; k < 300; k++) {
      var mid = (lo + hi) / 2;
      if (npv(mid) > 0) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /** 핵심 계산: inp → 연도별 현금흐름 + KPI */
  function calc(inp) {
    var d = derive(inp);
    var noi1 = d.noi1;

    var price = num(inp.price_eok);
    var capIn = num(inp.entry_cap) / 100;
    if (inp.anchor === 'cap' && capIn > 0) price = noi1 / capIn;
    if (!(price > 0)) price = 0;
    var entryCap = price > 0 ? noi1 / price : NaN;

    var acq = price * num(inp.acq_cost_pct) / 100;
    var capex0 = num(inp.capex_initial);
    var total = price + acq + capex0;

    var senior = total * num(inp.ltv_senior) / 100;
    var mezz = total * num(inp.ltv_mezz) / 100;
    var deposit = num(inp.deposit_eok);
    var equity = total - senior - mezz - deposit;

    var N = Math.max(1, Math.min(20, Math.round(num(inp.hold_years, 5))));
    var g = num(inp.rent_growth_pct) / 100;
    var go = num(inp.opex_growth_pct) / 100;
    var vac = num(inp.vacancy_pct) / 100;
    var addNoi = num(inp.add_noi);
    var addStart = Math.max(1, Math.round(num(inp.add_noi_start, 2)));
    var capexY = num(inp.capex_annual);
    var exitCapex = num(inp.exit_capex);
    var otherCost = num(inp.other_cost);
    var exitCap = num(inp.exit_cap_pct) / 100;
    var exitCost = num(inp.exit_cost_pct) / 100;

    var rows = [];
    var unlev = [-total], lev = [-equity];
    var cum = 0, cocSum = 0, dscrMin = Infinity, lastNoi = noi1;

    for (var y = 1; y <= N; y++) {
      var rentY = d.eff * Math.pow(1 + g, y - 1);
      var otherY = d.other * Math.pow(1 + g, y - 1);
      var incomeY = (rentY + otherY) * (1 - vac);
      var opexY = d.opex1 * Math.pow(1 + go, y - 1);
      var addY = (y >= addStart) ? addNoi : 0;
      var noiY = incomeY - opexY + addY;

      var iS = rateAt(inp, 's', y), iM = rateAt(inp, 'm', y);
      var interest = senior * iS + mezz * iM;
      /* 2026-11-28 수정: 엑시트 갱신비용은 매각대금에서 한 번만 차감(이전 이중차감) */
      var capex = capexY;
      var ncf = noiY - interest - capex - otherCost;

      cum += ncf;
      cocSum += equity > 0 ? ncf / equity : 0;
      var dscr = interest > 0 ? (noiY - capex - otherCost) / interest : NaN;
      if (isFinite(dscr)) dscrMin = Math.min(dscrMin, dscr);
      lastNoi = noiY;

      rows.push({
        y: y, rent: rentY, other: otherY, income: incomeY, opex: opexY, add: addY, noi: noiY,
        rateS: iS * 100, rateM: iM * 100, interest: interest, capex: capex, other_cost: otherCost,
        ncf: ncf, cum: cum, dscr: dscr, coc: equity > 0 ? ncf / equity : NaN
      });

      unlev.push(noiY - capex - otherCost);
      lev.push(ncf);
    }

    var exitNoi = lastNoi * (1 + g);
    var exitValue = exitCap > 0 ? exitNoi / exitCap : NaN;
    var netSale = exitValue * (1 - exitCost) - exitCapex;
    var debtEnd = senior + mezz;

    unlev[N] += netSale;
    lev[N] += netSale - debtEnd - deposit;

    var uIrr = irr(unlev), lIrr = irr(lev);
    var sumLev = 0;
    for (var i = 1; i < lev.length; i++) sumLev += lev[i];
    var em = equity > 0 ? sumLev / equity : NaN;
    var avgCoc = equity > 0 ? cocSum / N : NaN;

    return {
      d: d, price: price, entryCap: entryCap, acq: acq, capex0: capex0, total: total,
      senior: senior, mezz: mezz, deposit: deposit, equity: equity,
      ltv: total > 0 ? (senior + mezz) / total * 100 : 0,
      noi1: noi1, rows: rows, N: N,
      exitNoi: exitNoi, exitValue: exitValue, netSale: netSale, debtEnd: debtEnd,
      unlevIrr: uIrr, levIrr: lIrr, em: em, avgCoc: avgCoc, dscrMin: dscrMin,
      pricePerPy: price > 0 && d.area > 0 ? price * 1e8 / d.area : 0,
      exitPerPy: isFinite(netSale) && d.area > 0 ? netSale * 1e8 / d.area : 0
    };
  }

  /* ═══════════════ 밸류애드(Value-add) 레이어 — 2026-11-24 ═══════════════
     사용자가 직접 조절하는 5개 파라미터를 기본 입력(inp)에 적용한 사본을 만들어
     As-Is 와 같은 엔진(calc)으로 다시 계산합니다. 별도 근사식이 아니라 동일 엔진이므로
     NOI·매각가·IRR·CoC 가 같은 기준으로 비교됩니다. */
  function vaInput(inp) {
    var o = clone(inp);
    var up = num(VA.uplift) / 100;
    if (up) {
      if (o.rent_mode === 'pyeong') o.rent_per_py_month = num(o.rent_per_py_month) * (1 + up);
      else o.rent_annual = num(o.rent_annual) * (1 + up);
    }
    if (num(VA.vacancy)) o.vacancy_pct = Math.max(0, num(o.vacancy_pct) - num(VA.vacancy));
    if (num(VA.capex)) o.capex_initial = num(o.capex_initial) + num(VA.capex);
    if (num(VA.exitCap)) o.exit_cap_pct = Math.max(0.5, num(o.exit_cap_pct) + num(VA.exitCap));
    if (num(VA.growth)) o.rent_growth_pct = num(o.rent_growth_pct) + num(VA.growth);
    return o;
  }
  function vaActive() { return !!(num(VA.uplift) || num(VA.vacancy) || num(VA.capex) || num(VA.exitCap) || num(VA.growth)); }

  function vaDelta(a, b, fmt, invert) {
    if (a === null || a === undefined || b === null || b === undefined || !isFinite(a) || !isFinite(b)) return '<span class="va-d">-</span>';
    var d = b - a;
    if (Math.abs(d) < 1e-9) return '<span class="va-d">±0</span>';
    var good = invert ? d < 0 : d > 0;
    return '<span class="va-d ' + (good ? 'up' : 'down') + '">' + (d > 0 ? '▲ ' : '▼ ') + fmt(Math.abs(d)) + '</span>';
  }

  function vaField(label, key, val, min, max, step, unit, hint) {
    return '<div class="va-f"><div class="va-fhead"><span>' + esc(label) + '</span>' +
      '<b><input type="number" data-va="' + key + '" value="' + esc(val) + '" step="' + step + '" min="' + min + '" max="' + max + '">' + unit + '</b></div>' +
      '<input type="range" data-va-range="' + key + '" value="' + esc(val) + '" min="' + min + '" max="' + max + '" step="' + step + '">' +
      '<em>' + esc(hint) + '</em></div>';
  }

  /* ═══════════════ 역산 매수가 (목표 수익률 기준) — 2026-12-09 ═══════════════
     가격을 넣어 IRR을 보는 대신, 목표 IRR을 넣어 '최대 지불 가능 가격'을 되돌려 풀니다.
     가격이 오르면 에쿼티가 커져 IRR이 단조 감소하므로 이분법으로 찾습니다. */
  /* 2026-12-23 — CM(운영 기준)과 같은 3프로필로 통일: 코어 앤 코어플러스 7.0 · 밸류애드 12.0 · 오퍼튜닉 18.0.
     (종전 코어 5.5 / 코어플러스 8.0 / 밸류애드 12.0 / 오퍼튜닉 17.0 → 대표 확정 3프로필)
     2026-12-28 — 코어 앤 코어플러스 IRR 7.0%→10.0% · CoC 5.5%→6.0% 상향 (캐피탈마켓 최신 기준 동기화) */
  var VA_PROFILE = {
    '코어 앤 코어플러스': { irr: 10.0, coc: 6.0, desc: '운영 기준 — Core/Core+ 레버드 IRR 10.0% · CoC 6.0% (2026-12-28)' },
    '밸류애드': { irr: 12.0, coc: 7.5, desc: '운영 기준 12% — FI 밸류애드 블라인드 Net IRR 11.0%(페블스톤·퍼시픽) 상회' },
    '오퍼튜닉': { irr: 18.0, coc: 10.0, desc: '운영 기준 18% 이상 — 개발 블라인드(군인공제회·코람코·이지스) 목표IRR 미기재' }
  };
  function irrOf(inp) {
    var r = calc(inp);
    if (isFinite(r.levIrr)) return r.levIrr * 100;
    if (isFinite(r.unlevIrr)) return r.unlevIrr * 100;
    return NaN;
  }
  /** 목표 IRR(%)을 만족하는 최대 매입가(억) — 없으면 NaN */
  function solvePrice(inp, targetPct) {
    var lo = 1, hi = Math.max(500, num(inp.price_eok) * 4 || 2000), guard = 0;
    var f = function (px) { var c = clone(inp); c.price_eok = px; c.anchor = 'price'; return irrOf(c); };
    var fLo = f(lo), fHi = f(hi);
    if (!isFinite(fLo) || !isFinite(fHi)) return NaN;
    if (fLo < targetPct) return NaN;          // 싸게 사도 목표 미달
    while (fHi > targetPct && guard++ < 40) { hi *= 2; fHi = f(hi); }
    for (var i = 0; i < 120; i++) {
      var mid = (lo + hi) / 2;
      if (f(mid) > targetPct) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /* 외부·게스트 화면에는 As-Is 수익률만 — 밸류애드·역산 매수가는 관리자에게만 (2026-12-09) */
  function vaAllowed() {
    return (S.role || '') === 'admin';
  }
  function vaLockedHTML() {
    return '<section class="val-block"><h3>🏗️ 밸류애드 · 🔁 역산 매수가</h3>' +
      '<p class="va-strat-note">이 물건을 다른 용도로 전환했을 때의 수익률 비교와, 목표 수익률에 맞춘 최대 지불 가능 가격은 <b>전문사 화면</b>에서 열립니다. ' +
      '현재 용도 기준 수익률은 위 지표를 그대로 보시면 됩니다.</p></section>';
  }

  function vaReverseHTML(r) {
    var target = num(VA.targetIrr) || VA_PROFILE['밸류애드'].irr;
    var asIs = solvePrice(S.inp, target);
    var convInp = vaInput(S.inp);
    var convPx = vaActive() ? solvePrice(convInp, target) : NaN;
    var area = num(S.inp && S.inp.area_py);
    var perPy = function (px) { return (isFinite(px) && area > 0) ? n0(px * 1e8 / area) + '만원/평' : '-'; };
    return '<section class="val-block va-rev" id="valRev"><div class="val-block-head"><h3>🔁 역산 매수가 — 목표 수익률 기준</h3>' +
      '<span class="va-tag on">목표 IRR ' + n1(target) + '%</span></div>' +
      '<div class="va-strat">' +
      Object.keys(VA_PROFILE).map(function (k) {
        return '<button type="button" class="va-strat-btn' + (Math.abs(target - VA_PROFILE[k].irr) < 1e-6 ? ' on' : '') + '" data-va-prof="' + esc(k) + '" title="' + esc(VA_PROFILE[k].desc) + '">' + esc(k) + '</button>';
      }).join('') + '</div>' +
      '<p class="va-strat-note">투자 성향별 요구 수익률 — 코어 앤 코어플러스 ' + n1(VA_PROFILE['코어 앤 코어플러스'].irr) + ' · 밸류애드 ' + n1(VA_PROFILE['밸류애드'].irr) + ' · 오퍼튜닉 ' + n1(VA_PROFILE['오퍼튜닉'].irr) + '% (운영 기준)에 맞는 <b>최대 지불 가능 가격</b>입니다.</p>' +
      '<div class="va-grid">' + vaField('목표 Levered IRR', 'targetIrr', target, 3, 30, 0.5, '%', '이 수익률을 맞추는 매입가를 역산합니다') + '</div>' +
      '<div class="va-summary">' +
      '<div class="va-sum"><span>현재 용도 기준</span><b>' + (isFinite(asIs) ? n0(asIs) + '억' : '해당 없음') + '</b><em>' + perPy(asIs) + '</em></div>' +
      '<div class="va-sum"><span>전환 후 기준' + (VA.strategy ? ' · ' + esc(VA.strategy) : '') + '</span><b class="good">' + (isFinite(convPx) ? n0(convPx) + '억' : '-') + '</b><em>' + perPy(convPx) + '</em></div>' +
      '<div class="va-sum"><span>전환 매리트</span><b>' + (isFinite(convPx) && isFinite(asIs) ? ((convPx - asIs) > 0 ? '+' : '') + n0(convPx - asIs) + '억' : '-') + '</b><em>지불 가능 가격 차이</em></div>' +
      '</div></section>';
  }

  /** 섹터를 바꿀 때 엔진 교체 (2026-12-15)
     호텔·DC 는 valsec 엔진, 오피스·물류·리테일은 수익형 엔진을 쓰므로
     섹터 select 를 바꾸면 엔진도 같이 갈아끼운다. 바뀔 게 없으면 false. */
  function switchSector(sec) {
    var prev = S.inp || {};
    var cur = engineOf(prev);
    var target = (window.NAI_VALSEC && window.NAI_VALSEC.has(sec)) ? sec : 'income';
    var curKey = (window.NAI_VALSEC && window.NAI_VALSEC.has(cur)) ? cur : 'income';
    if (target === curKey) return false;

    var a = prev.asset_id ? assetById(prev.asset_id) : null;
    if (!a && S.assetRef) a = S.assetRef;      /* 시트 인덱스가 없어도 주소·권역 추정이 유지되게 */
    var areaPy = num(prev.area_py);
    var price = num(prev.price_eok);
    var name = prev.name || (a && a.name) || '물건';
    var fin = {
      hold_years: num(prev.hold_years, 5), ltv_senior: num(prev.ltv_senior, 60), ltv_mezz: num(prev.ltv_mezz, 0),
      s_rate1: num(prev.s_rate1, 5.2), s_rate2: num(prev.s_rate2, 4.8), s_rate3: num(prev.s_rate3, 4.5),
      m_rate1: num(prev.m_rate1, 6.7), m_rate2: num(prev.m_rate2, 6.2), m_rate3: num(prev.m_rate3, 5.8),
      acq_cost_pct: num(prev.acq_cost_pct, 6.4), target_irr: num(prev.target_irr, 10)
    };
    S.presetId = '';
    S.estNote = null;

    if (sec === 'hotel' && window.NAI_VALSEC) {
      /* 호텔은 개략설계로 객실 수를 잡는 컨버전 기준으로 열어준다 */
      VH = null;
      var hv = window.NAI_VALSEC.conversionDefaults(areaPy, price, { name: name, asset_id: prev.asset_id });
      if (!(price > 0)) { hv.price_eok = 0; hv.b_ins = 0; hv.b_tax = 0; }
      hv.name = name; hv.asset_id = prev.asset_id || '';
      hv.area_py = areaPy;                       /* 섹터를 되돌려도 면적이 살아남게 */
      /* 조달·보유·취득 가정은 오피스 As-Is 와 맞춘다 */
      hv.hold_years = fin.hold_years; hv.ltv_senior = fin.ltv_senior; hv.ltv_mezz = fin.ltv_mezz;
      hv.s_rate1 = fin.s_rate1; hv.s_rate2 = fin.s_rate2; hv.s_rate3 = fin.s_rate3;
      hv.m_rate1 = fin.m_rate1; hv.m_rate2 = fin.m_rate2; hv.m_rate3 = fin.m_rate3;
      hv.acq_cost_pct = fin.acq_cost_pct; hv.target_irr = fin.target_irr;
      S.inp = hv;
      toast('🏨 호텔 엔진으로 바꿨습니다 — 개략설계 기준 객실 ' + hv.rooms + '실 · 컨버전 CAPEX ' + n1(hv.capex_eok) + '억을 넣었습니다.');
      return true;
    }
    if (target !== 'income' && window.NAI_VALSEC) {
      var d = window.NAI_VALSEC.defaults(target, a) || {};
      d.area_py = areaPy; d.b_py = areaPy;
      if (d.price_eok !== undefined) d.price_eok = price;
      d.capex_eok = 0;
      d.name = name; d.asset_id = prev.asset_id || '';
      for (var fk in fin) if (Object.prototype.hasOwnProperty.call(fin, fk) && d[fk] !== undefined) d[fk] = fin[fk];
      S.inp = d;
      if (window.NAI_VALSEC.engine(target)) toast('🎯 ' + window.NAI_VALSEC.engine(target).name + ' 엔진으로 바꿨습니다.');
      return true;
    }

    /* valsec → 수익형(오피스·물류·리테일) */
    var est = (sec === 'office' && areaPy > 0) ? marketOfficeEstimate(a || { name: name }, areaPy) : null;
    var base = {
      name: name, sector: sec, area_py: areaPy || 0, anchor: 'price', price_eok: price || 0, entry_cap: 0,
      acq_cost_pct: sec === 'logistics' ? 4.6 : 6.4, exit_cost_pct: 0.5,
      exit_cap_pct: est ? est.cap : (sec === 'office' ? 4.5 : 5.5),
      rent_mode: 'pyeong', rent_annual: 0,
      rent_per_py_month: est ? est.rent : (sec === 'office' ? 95000 : 45000),
      rf_months: est ? 1.0 : 2.0, other_income: 0,
      vacancy_pct: est ? est.vac : 3, rent_growth_pct: 2.0,
      opex: est ? est.opex : 0, opex_growth_pct: 2.0, other_cost: 0,
      capex_initial: 0, capex_annual: 0, exit_capex: 0, add_noi: 0, add_noi_start: 2,
      deposit_eok: 0, asset_id: prev.asset_id || ''
    };
    for (var fk2 in fin) if (Object.prototype.hasOwnProperty.call(fin, fk2)) base[fk2] = fin[fk2];
    S.inp = base;
    if (est) {
      var noi0 = derive(S.inp).noi1;
      if (price > 0 && noi0 > 0) S.inp.exit_cap_pct = Math.round(noi0 / price * 10000) / 100;
      S.estNote = {
        region: est.region, rent: est.rent, vac: est.vac, mgmt: est.mgmt, cap: est.cap,
        opex: est.opex, opexPct: est.opexPct, nomRent: est.nomRent, asOf: est.asOf, src: est.src,
        areaPy: areaPy, areaSqm: Math.round(areaPy * PY_PER_SQM), price: price, exitCap: S.inp.exit_cap_pct
      };
    }
    toast('📊 수익형(오피스) 엔진으로 바꿨습니다 — 추정 NOC·Exit Cap 초기값을 다시 채웠습니다.');
    return true;
  }

  /* ═════════════🏨 오피스→호텔 컨버전 — 개략설계 + 호텔 밸류에이션 (2026-12-15) ═════════════
     사용자 지시: "호텔로 컨버전할 경우 개략설계를 통해서 진행하고 호텔 밸류에이션(ADR, OCC 추정,
     운영 원가 추정, GOP 마진 추정)을 통해서 COC IRR 반영하고 민감도 검토"
     · 개략설계: 연면적(㎡) × 객실부 비율 ÷ 객실 1실 소요 연면적 → 추정 객실 수(Keys)
     · 공사비: 연면적 × 평당 전환 단가 + FF&E(실당) → 컨버전 CAPEX
     · 밸류에이션: valsec.js HOTEL 엔진 그대로(ADR·OCC·GOP 마진·건물비·FF&E → NOI → IRR/CoC)
     총투자비 = 매입가 + 취득부대비용 + 컨버전 CAPEX(공사비+FF&E) — 엔진의 cf()가 같은 식으로 씁니다. */
  var VH = null;
  var VH_METRIC = 'coc';   // coc(항상 계산됨) | irr(차입) | uirr(무차입) — 에쿼티가 날아가면 차입 IRR 은 정의되지 않음

  function vhRoomsBy(v) {
    var area = num(S.inp && S.inp.area_py);
    var gross = num(v.roomEff) > 0 ? num(v.roomM2) / (num(v.roomEff) / 100) : num(v.roomM2);
    return (area > 0 && gross > 0) ? Math.max(1, Math.round(area * PY_PER_SQM * num(v.blockPct) / 100 / gross)) : 0;
  }

  function vhEnsure() {
    var area = num(S.inp && S.inp.area_py), price = num(S.inp && S.inp.price_eok);
    if (!VH) {
      var b = (window.NAI_VALSEC && window.NAI_VALSEC.conversionDefaults)
        ? window.NAI_VALSEC.conversionDefaults(area, price, { name: S.inp.name, asset_id: S.inp.asset_id })
        : null;
      var mkH = window.NAI_VALSEC && window.NAI_VALSEC.mktHotel ? window.NAI_VALSEC.mktHotel() : { adr: 200000, occ: 78.6 };
      VH = {
        grade: 'g4', roomM2: b ? b.roomM2 : 35, blockPct: b ? b.blockPct : 66, roomEff: b ? b.roomEff : 70,
        capexPerPy: b ? b.capexPerPy : 800, ffePerKey: b ? b.ffePerKey : 2500, includeFfe: 1,
        adr: b ? b.adr : mkH.adr, occ: b ? b.occ : mkH.occ, fb_pct: b ? b.fb_pct : 10, other_rev: b ? b.other_rev : 5,
        gop_pct: b ? b.gop_pct : 32, ffe_pct: b ? b.ffe_pct : 3,
        bldg_per_py: b ? (num(b.b_pm) + num(b.b_fm) + num(b.b_repair)) : 4150,
        tax_ins: b ? Math.round((num(b.b_ins) + num(b.b_tax)) * 10) / 10 : 8,
        exit_cap_pct: b ? b.exit_cap_pct : 5.5, hold_years: num(S.inp.hold_years, 5), ltv_senior: num(S.inp.ltv_senior, 60),
        noiGrowth: 2.5, rate: 0,
        rooms: 0, roomsAuto: 1, area: area, price: price
      };
      VH.rooms = vhRoomsBy(VH);
      return VH;
    }
    VH.area = area; VH.price = price;
    if (VH.roomsAuto) VH.rooms = vhRoomsBy(VH);
    return VH;
  }

  /** 호텔 컨버전 입력(엔진 입력값) — 매입가 + 부대비용 + 컨버전 CAPEX 가 총투자비가 된다 */
  function vhInp() {
    var v = vhEnsure();
    var area = num(S.inp.area_py), price = num(S.inp.price_eok);
    var convCapex = Math.round(area * num(v.capexPerPy) / 1e4 * 10) / 10;
    var ffeCapex = v.includeFfe ? Math.round(num(v.rooms) * num(v.ffePerKey) / 1e4 * 10) / 10 : 0;
    return {
      engine: 'hotel', mode: 'hotel', name: (S.inp.name || '물건') + ' · 호텔 컨버전',
      rooms: num(v.rooms), occ: num(v.occ), adr: num(v.adr), fb_pct: num(v.fb_pct), other_rev: num(v.other_rev),
      gop_pct: num(v.gop_pct), ffe_pct: num(v.ffe_pct),
      c_staff: 72, c_house: 142, c_util: 201, c_cons: 75, c_comm: 12, c_repair: 141, c_etc: 35,
      c_ota: 5.4, c_mgmt: 1.0, c_fb: 6.2,
      b_py: area, b_pm: 0, b_fm: num(v.bldg_per_py), b_repair: 0, b_ins: 0, b_tax: num(v.tax_ins),
      price_eok: price, capex_eok: Math.round((convCapex + ffeCapex) * 10) / 10,
      convCapex: convCapex, ffeCapex: ffeCapex,
      acq_cost_pct: num(S.inp.acq_cost_pct, 6.4), exit_cost_pct: 0.5, exit_cap_pct: num(v.exit_cap_pct),
      noi_growth_pct: num(v.noiGrowth, 2.5), hold_years: num(v.hold_years, 5),
      ltv_senior: num(v.ltv_senior, 60), ltv_mezz: 0,
      s_rate1: num(v.rate) > 0 ? num(v.rate) : num(S.inp.s_rate1, 5.2),
      s_rate2: num(v.rate) > 0 ? num(v.rate) : num(S.inp.s_rate2, 4.8),
      s_rate3: num(v.rate) > 0 ? num(v.rate) : num(S.inp.s_rate3, 4.5),
      m_rate1: num(S.inp.m_rate1, 6.7), m_rate2: num(S.inp.m_rate2, 6.2), m_rate3: num(S.inp.m_rate3, 5.8),
      target_irr: num(S.inp.target_irr, 10)
    };
  }

  function vhResult(inp) {
    if (!window.NAI_VALSEC || !window.NAI_VALSEC.calc) return null;
    return window.NAI_VALSEC.calc('hotel', inp || vhInp());
  }

  /** 목표 IRR 을 맞추는 최대 매입가(억) — 호텔 컨버전 기준 */
  function vhSolvePrice(targetPct) {
    var base = vhInp();
    if (!(num(base.price_eok) > 0) || !(num(base.capex_eok) > 0)) return NaN;
    var f = function (px) {
      var t = clone(base); t.price_eok = px;
      var rr = window.NAI_VALSEC.calc('hotel', t);
      return isFinite(rr.levIrr) ? rr.levIrr * 100 : NaN;
    };
    var lo = 1, hi = Math.max(500, num(base.price_eok) * 2), guard = 0;
    var fLo = f(lo), fHi = f(hi);
    if (!isFinite(fLo) || !isFinite(fHi)) return NaN;
    if (fLo < targetPct) return NaN;
    while (fHi > targetPct && guard++ < 40) { hi *= 1.5; fHi = f(hi); if (!isFinite(fHi)) return NaN; }
    for (var i = 0; i < 100; i++) { var mid = (lo + hi) / 2; if (f(mid) > targetPct) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }

  function vhField(label, key, val, min, max, step, unit, hint) {
    return '<div class="va-f"><div class="va-fhead"><span>' + esc(label) + '</span>' +
      '<b><input type="number" data-vh="' + key + '" value="' + esc(val) + '" step="' + step + '" min="' + min + '" max="' + max + '">' + unit + '</b></div>' +
      (hint ? '<em>' + esc(hint) + '</em>' : '') + '</div>';
  }

  function vhMetricVal(rr, m) {
    if (m === 'irr') return { v: rr.levIrr, txt: irrPct(rr.levIrr) };
    if (m === 'uirr') return { v: rr.unlevIrr, txt: irrPct(rr.unlevIrr) };
    if (m === 'em') return { v: rr.em, txt: isFinite(rr.em) ? rr.em.toFixed(2) + 'x' : '-' };
    return { v: rr.avgCoc, txt: pct2(rr.avgCoc * 100) };
  }

  function vhTable(rowVals, colVals, rowLabel, colLabel, rowFmt, colFmt, cellFn, baseRow, baseCol) {
    var target = num(S.inp.target_irr, 10) / 100;
    var head = '<tr><th class="mt-corner">' + esc(rowLabel) + ' ↓ / ' + esc(colLabel) + ' →</th>';
    colVals.forEach(function (c) { head += '<th class="' + (Math.abs(c - baseCol) < 1e-9 ? 'is-base' : '') + '">' + colFmt(c) + '</th>'; });
    head += '</tr>';
    var body = '';
    rowVals.forEach(function (rv) {
      body += '<tr><th class="mt-row' + (Math.abs(rv - baseRow) < 1e-9 ? ' is-base' : '') + '">' + rowFmt(rv) + '</th>';
      colVals.forEach(function (cv) {
        var o = cellFn(rv, cv);
        var cls = [];
        if (Math.abs(rv - baseRow) < 1e-9 && Math.abs(cv - baseCol) < 1e-9) cls.push('is-base');
        if (isFinite(o.v)) {
          if (VH_METRIC === 'irr' && o.v >= target) cls.push(o.v >= target + 0.03 ? 'good-2' : 'good');
          if (VH_METRIC === 'uirr' && o.v >= target) cls.push(o.v >= target + 0.03 ? 'good-2' : 'good');
          if (VH_METRIC === 'coc' && o.v >= target) cls.push('good');   // 둘 다 소수(비율) 기준
          if (VH_METRIC === 'coc' && o.v < 0) cls.push('bad-cl');
        }
        body += '<td class="' + esc(cls.join(' ')) + '">' + o.txt + '</td>';
      });
      body += '</tr>';
    });
    return '<table class="mt"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
  }

  function vhSensADR() {
    var base = vhInp();
    var bAdr = num(base.adr), bOcc = num(base.occ);
    var adrD = [-20000, -10000, 0, 10000, 20000], occD = [-10, -5, 0, 5, 10];
    var rows = adrD.map(function (d) { return Math.max(10000, bAdr + d); });
    var cols = occD.map(function (d) { return Math.max(20, bOcc + d); });
    return vhTable(rows, cols, 'ADR(원)', 'OCC(%)', function (v) { return n0(v); }, function (v) { return n1(v) + '%'; },
      function (adr, occ) {
        var t = clone(base); t.adr = adr; t.occ = occ;
        return vhMetricVal(window.NAI_VALSEC.calc('hotel', t), VH_METRIC);
      }, bAdr, bOcc);
  }

  function vhSensCapex() {
    var base = vhInp();
    var bPrice = num(base.price_eok), bPerPy = num(VH.capexPerPy);
    var ffe = num(base.ffeCapex) || 0;
    var priceD = [-0.10, -0.05, 0, 0.05, 0.10], capexD = [-0.20, -0.10, 0, 0.10, 0.20];
    var rows = priceD.map(function (d) { return Math.round(bPrice * (1 + d)); });
    var cols = capexD.map(function (d) { return Math.round(bPerPy * (1 + d)); });
    return vhTable(rows, cols, '매입가(억)', '평당 공사비(만원)', function (v) { return n0(v); }, function (v) { return n0(v); },
      function (px, perPy) {
        var t = clone(base);
        t.price_eok = px;
        t.capex_eok = Math.round((num(S.inp.area_py) * perPy / 1e4 + ffe) * 10) / 10;
        return vhMetricVal(window.NAI_VALSEC.calc('hotel', t), VH_METRIC);
      }, bPrice, bPerPy);
  }

  function vhHTML(asIs) {
    var v = vhEnsure();
    var inp = vhInp();
    var r = vhResult(inp);
    if (!r) return '';
    var area = num(S.inp.area_py), sqm = Math.round(area * PY_PER_SQM);
    var blockSqm = Math.round(sqm * num(v.blockPct) / 100);
    var roomGross = num(v.roomEff) > 0 ? num(v.roomM2) / (num(v.roomEff) / 100) : num(v.roomM2);
    var convCapex = num(inp.convCapex), ffeCapex = num(inp.ffeCapex), totalCapex = num(inp.capex_eok);
    var acq = num(inp.price_eok) * num(inp.acq_cost_pct) / 100;
    var totalInv = num(inp.price_eok) + acq + totalCapex;
    var target = num(S.inp.target_irr, 10);
    var maxPrice = vhSolvePrice(target);
    var perPyConv = area > 0 ? Math.round(convCapex * 1e4 / area) : 0;

    var grades = (window.NAI_VALSEC && window.NAI_VALSEC.CONV_GRADE) || {};
    var gBtns = Object.keys(grades).map(function (k) {
      return '<button type="button" class="va-strat-btn' + (v.grade === k ? ' on' : '') + '" data-vhg="' + k + '">' + esc(grades[k].n) + '</button>';
    }).join('');

    var cmp = [
      ['Y1 NOI (억/년)', n1(asIs.noi1), n1(r.noi)],
      ['GOP (억/년)', '-', n1(r.gop) + ' <em>(' + pct1(r.gopPct) + ')</em>'],
      ['연 수입 (억)', n1(asIs.d.income1) + ' <em>(임대)</em>', n1(r.rev) + ' <em>(매출)</em>'],
      ['총투자비 (억)', n0(asIs.total), n0(r.total)],
      ['에쿼티 (억)', n0(asIs.equity), n0(r.equity)],
      ['Y1 CoC', pct2(isFinite(asIs.rows[0] && asIs.rows[0].coc) ? asIs.rows[0].coc * 100 : NaN), pct2(isFinite(r.rows[0] && r.rows[0].coc) ? r.rows[0].coc * 100 : NaN)],
      ['평균 CoC', pct2(asIs.avgCoc * 100), pct2(r.avgCoc * 100)],
      ['Levered IRR', irrPct(asIs.levIrr), irrPct(r.levIrr)],
      ['Unlevered IRR', irrPct(asIs.unlevIrr), irrPct(r.unlevIrr)],
      ['Equity Multiple', isFinite(asIs.em) ? asIs.em.toFixed(2) + 'x' : '-', isFinite(r.em) ? r.em.toFixed(2) + 'x' : '-'],
      ['Exit 가치 (억)', n0(asIs.exitValue), n1(r.exitValue)],
      ['Exit Cap (%)', pct2(num(S.inp.exit_cap_pct)), pct2(num(v.exit_cap_pct))]
    ];

    var mBtn = function (m, lb) {
      return '<button type="button" data-vhm="' + m + '" class="' + (VH_METRIC === m ? 'on' : '') + '">' + lb + '</button>';
    };
    var mBtns = function () {
      return '<span class="seg-mini" data-vhm-wrap>' + mBtn('coc', '평균 CoC') + mBtn('irr', 'Levered IRR') + mBtn('uirr', 'Unlevered IRR') + '</span>';
    };

    return '<section class="val-block va-vh" id="valVH"><div class="val-block-head"><h3>🏨 오피스→호텔 컨버전 — 개략설계 · 호텔 밸류에이션</h3>' +
      '<span class="va-tag on">호텔 엔진</span><span class="va-tag">개략 가정</span></div>' +

      '<div class="va-vh-sec"><h4>① 개략설계 — 객실 수(Keys)</h4><div class="va-strat">' + gBtns +
      '<button type="button" class="va-strat-btn" data-vhadr="1" title="캐피탈마켓 4성급 ADR 모델(2026-12-24): 객실 1실당 연면적 17.6평 · ADR 220,000원 · OCC 85% · 객실 매출 비중 77% · GOP 35% − 건물주 부담 5% → NOI 30% · 성장 3%/년 · CapEx 650만원/평(FF&E 포함) · Exit Cap 5.0% · LTV 60% · 금리 5.7% · 보유 5년">📌 4성 ADR 모델 가정 불러오기 (캐피탈마켓 기준)</button></div>' +
      '<div class="va-grid">' +
      vhField('객실 전용면적(㎡)', 'roomM2', v.roomM2, 18, 60, 1, '㎡', '성급별 3성 26~30 · 4성 33~38 · 5성 42~50㎡') +
      vhField('객실부 비율(%)', 'blockPct', v.blockPct, 45, 85, 1, '%', '연면적 중 객실·복도·코어 면적 비중') +
      vhField('객실부 내 전용률(%)', 'roomEff', v.roomEff, 55, 85, 1, '%', '객실부 안에서 객실 전용 면적 비율') +
      vhField('추정 객실 수(실)', 'rooms', v.rooms, 1, 2000, 1, '실', '직접 수정하면 그 값으로 계산합니다') +
      '</div>' +
      '<p class="mt-hint">연면적 ' + n1(area) + '평(' + n0(sqm) + '㎡) × 객실부 ' + n1(v.blockPct) + '% = ' + n0(blockSqm) + '㎡ · 1실당 소요 연면적 ' + n1(roomGross) + '㎡ → <b>' + n0(v.rooms) + '실</b>. 성급·전용면적·비율을 바꾸면 객실 수가 다시 산출됩니다(mass_study 개략설계와 같은 기준).</p></div>' +

      '<div class="va-vh-sec"><h4>② 컨버전 공사비(CAPEX) — 평당 단가 → 총액</h4><div class="va-grid">' +
      vhField('평당 전환 공사비(만원/평)', 'capexPerPy', v.capexPerPy, 100, 3000, 10, '만원/평', '숙박시설 도급 801만원/평 기준(경량 400~500)') +
      vhField('공사비 합계(억)', 'convCapexShow', convCapex, 0, 5000, 1, '억', '연면적 ' + n1(area) + '평 × ' + n0(num(v.capexPerPy)) + '만원/평') +
      vhField('FF&E(만원/실)', 'ffePerKey', v.ffePerKey, 0, 8000, 100, '만원/실', '4성 업스케일 초기 FF&E·OS&E 2,500만원/실 기준') +
      vhField('FF&E 합계(억)', 'ffeCapexShow', ffeCapex, 0, 3000, 1, '억', '객실 ' + n0(v.rooms) + '실 × ' + n0(num(v.ffePerKey)) + '만원') +
      '<div class="va-f"><div class="va-fhead"><span>FF&E 포함</span><b><select data-vh="includeFfe"><option value="1"' + (v.includeFfe ? ' selected' : '') + '>포함</option><option value="0"' + (!v.includeFfe ? ' selected' : '') + '>제외</option></select></b></div><em>제외하면 공사비만 CAPEX에 넣습니다</em></div>' +
      '</div>' +
      '<div class="va-summary">' +
      '<div class="va-sum"><span>컨버전 CAPEX 합계</span><b>' + n1(totalCapex) + '억</b><em>공사비 ' + n1(convCapex) + ' + FF&E ' + n1(ffeCapex) + ' · 평당 ' + n0(perPyConv) + '만원</em></div>' +
      '<div class="va-sum"><span>매입가 + 부대비용</span><b>' + n0(num(inp.price_eok) + acq) + '억</b><em>매입 ' + n0(num(inp.price_eok)) + ' + 취득 ' + n0(acq) + '(' + n1(num(inp.acq_cost_pct)) + '%)</em></div>' +
      '<div class="va-sum"><span>총투자비</span><b>' + n0(totalInv) + '억</b><em>매입 + 부대비용 + 컨버전 CAPEX</em></div>' +
      '<div class="va-sum"><span>실당 투자비</span><b>' + (num(v.rooms) > 0 ? n1(totalInv / num(v.rooms)) + '억/실' : '-') + '</b><em>총투자비 ÷ ' + n0(v.rooms) + '실</em></div>' +
      '</div></div>' +

      '<div class="va-vh-sec"><h4>③ 호텔 운영 가정 — ADR · OCC · 운영원가 · GOP 마진</h4><div class="va-grid">' +
      vhField('ADR(원/실)', 'adr', v.adr, 50000, 600000, 1000, '원', '서울 2025 248,000(CoStar) · 2024 200,703(협회) → CBD 4성 230,000 [가정]') +
      vhField('OCC(%)', 'occ', v.occ, 30, 95, 0.5, '%', '서울 2025 76.0 · 2024 78.6 · 4성 78.5 → 77.0 [가정]') +
      vhField('식음 수익(객실매출 대비 %)', 'fb_pct', v.fb_pct, 0, 40, 0.5, '%', '도심 4성 10~15%') +
      vhField('근생·주차·기타(억/년)', 'other_rev', v.other_rev, 0, 100, 0.5, '억', '객실 수에 따라 자동 제안') +
      vhField('GOP 마진(%)', 'gop_pct', v.gop_pct, 0, 60, 0.5, '%', '0 이면 실당 원가 상세로 계산') +
      vhField('FF&E 적립(매출 대비 %)', 'ffe_pct', v.ffe_pct, 0, 8, 0.1, '%', '연간 FF&E 적립') +
      vhField('건물 운영비(원/평·월)', 'bldg_per_py', v.bldg_per_py, 0, 20000, 50, '원', 'PM+FM+수선 합계') +
      vhField('보험·제세(억/년)', 'tax_ins', v.tax_ins, 0, 200, 0.5, '억', '매입가의 0.3% 수준으로 제안') +
      vhField('Exit Cap(%)', 'exit_cap_pct', v.exit_cap_pct, 3, 12, 0.05, '%', '서울 호텔 Cap 4.7~5.5%(2026 중간 5.1) → 5.3 [가정]') +
      vhField('보유기간(년)', 'hold_years', v.hold_years, 3, 10, 1, '년', '') +
      vhField('선순위 LTV(%)', 'ltv_senior', v.ltv_senior, 0, 80, 0.5, '%', '조달 금리는 As-Is 입력을 그대로 씁니다') +
      vhField('NOI 상승률(%/년)', 'noiGrowth', num(v.noiGrowth, 2.5), 0, 10, 0.1, '%', '4성 ADR 모델 3.0 [가정]') +
      vhField('조달 금리(전 기간, %)', 'rate', num(v.rate, 0), 0, 15, 0.05, '%', '0 이면 As-Is 대출 금리 구간을 그대로 · 4성 ADR 모델 5.7') +
      '</div>' +
      '<p class="mt-hint">호텔 밸류에이션은 valsec.js HOTEL 엔진과 <b>같은 식</b>입니다: 객실매출(' + n0(v.rooms) + '실×365×OCC×ADR) + 식음 + 기타 = 매출 → 운영비(GOP 마진) = GOP → 건물비·FF&E 차감 = NOI. Y1 NOI <b>' + n1(r.noi) + '억</b>(매출의 ' + pct1(r.noiMargin) + '), GOP <b>' + n1(r.gop) + '억</b>(' + pct1(r.gopPct) + '). ' +
      '참고: Exit 가치 ' + n1(r.exitValue) + '억 ÷ ' + n0(v.rooms) + '실 = <b>' + (num(v.rooms) > 0 ? n1(r.exitValue / num(v.rooms)) : '-') + '억/실</b> (서울 운영 호텔 거래 중앙값 5.0억/실 · CBRE 2024~26 41건).</p></div>' +

      '<div class="val-table-wrap"><table class="vt va-table"><thead><tr><th>지표</th><th>오피스 As-Is</th><th>호텔 컨버전</th></tr></thead><tbody>' +
      cmp.map(function (x) { return '<tr><th>' + esc(x[0]) + '</th><td>' + x[1] + '</td><td class="b">' + x[2] + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '<div class="va-summary">' +
      '<div class="va-sum"><span>호텔 전환 IRR</span><b class="' + ((isFinite(r.levIrr) ? r.levIrr * 100 : -99) >= target ? 'good' : 'bad') + '">' + (isFinite(r.levIrr) ? irrPct(r.levIrr) : '회수불가') + '</b><em>목표 ' + n1(target) + '% · 오피스 ' + irrPct(asIs.levIrr) + '</em></div>' +
      '<div class="va-sum"><span>호텔 가치 − 총투자비</span><b class="' + ((r.exitValue - totalInv) > 0 ? 'good' : 'bad') + '">' + (isFinite(r.exitValue) ? ((r.exitValue - totalInv) > 0 ? '+' : '') + n1(r.exitValue - totalInv) + '억' : '-') + '</b><em>Exit ' + n1(r.exitValue) + '억 − 총투자 ' + n0(totalInv) + '억</em></div>' +
      '<div class="va-sum"><span>목표 IRR 기준 최대 매입가</span><b>' + (isFinite(maxPrice) ? n0(maxPrice) + '억' : '해당 없음') + '</b><em>' + (isFinite(maxPrice) ? '호텔 전환 기준' : '어떤 매입가에서도 목표 IRR 미달') + ' · 현재 ' + n0(num(inp.price_eok)) + '억</em></div>' +
      '</div>' +

      '<div class="val-block-head" style="margin-top:14px"><h3>민감도 ① ADR × OCC</h3>' + mBtns() + '</div>' +
      '<div class="val-table-wrap">' + vhSensADR() + '</div>' +
      '<p class="mt-hint">행 = ADR(기준 ±2만원) · 열 = OCC(기준 ±10%p) · 셀 = 선택한 지표. 차입 IRR 이 정의되지 않을 때(에쿼티 미회수)는 Unlevered IRR 이나 평균 CoC 로 보세요.</p>' +

      '<div class="val-block-head" style="margin-top:14px"><h3>민감도 ② 매입가 × 컨버전 공사비</h3>' + mBtns() + '</div>' +
      '<div class="val-table-wrap">' + vhSensCapex() + '</div>' +
      '<p class="mt-hint">행 = 매입가(기준 ±5%, ±10%) · 열 = 평당 전환 공사비(기준 ±10%, ±20%). FF&E 는 기준값 고정.</p>' +

      '<p class="va-note">공사비·FF&E 는 초기 투자비·에쿼티에 그대로 더해져 LTV·IRR·CoC 의 분모가 됩니다. 개략설계·ADR/OCC·GOP 마진은 가정값이므로 실제 브랜드·운영사 제안, 공사비 건적, 시장 조사로 보정해 주세요.</p>' +
      '</section>';
  }

  function bindVH() {
    var host = $('#valView');
    if (!host || !$('#valVH')) return;
    $$('[data-vh]', host).forEach(function (el) {
      if (el._vhBound) return;
      el._vhBound = 1;
      el.addEventListener('change', function () {
        var k = el.getAttribute('data-vh');
        if (k === 'convCapexShow') {
          /* 공사비 합계를 직접 고치면 평당 단가로 되돌려 반영한다 */
          VH.capexPerPy = Math.round(num(el.value) * 1e4 / Math.max(1, num(S.inp.area_py)));
        } else if (k === 'ffeCapexShow') {
          VH.ffePerKey = num(VH.rooms) > 0 ? Math.round(num(el.value) * 1e4 / num(VH.rooms) / 100) * 100 : 0;
        } else if (k === 'includeFfe') {
          VH.includeFfe = String(el.value) === '0' ? 0 : 1;
        } else if (k === 'rooms') {
          VH.rooms = Math.max(1, Math.round(num(el.value)));
          VH.roomsAuto = 0;
        } else if (k === 'roomM2' || k === 'blockPct' || k === 'roomEff') {
          VH[k] = num(el.value);
          VH.roomsAuto = 1;
        } else {
          VH[k] = num(el.value);
        }
        recalcOnly();
      });
    });
    $$('[data-vhg]', host).forEach(function (el) {
      if (el._vhBound) return;
      el._vhBound = 1;
      el.addEventListener('click', function () {
        var g = el.getAttribute('data-vhg');
        var set = (window.NAI_VALSEC && window.NAI_VALSEC.CONV_GRADE) ? window.NAI_VALSEC.CONV_GRADE[g] : null;
        if (!set) return;
        VH.grade = g; VH.roomM2 = set.roomM2; VH.blockPct = set.blockPct; VH.roomEff = set.roomEff;
        VH.ffePerKey = set.ffePerKey; VH.roomsAuto = 1;
        recalcOnly();
      });
    });
    $$('[data-vhadr]', host).forEach(function (el) {
      if (el._vhBound) return;
      el._vhBound = 1;
      el.addEventListener('click', function () {
        /* 4성급 ADR 모델 — 캐피탈마켓 cm-exit.js HOTEL_M(2026-12-24)과 같은 가정.
           객실 1실당 연면적 17.6평(트윈시티 남산 포포인츠 4성급 실측 342실 · 19,899㎡) · ADR 220,000원 ·
           OCC 85% · 객실 매출 비중 77%(식음+기타 = 객실매출의 29.87%) · GOP 35% − 건물주 부담 5%(FF&E 적립) = NOI 30% ·
           성장 3%/년 · CapEx 650만원/평(FF&E 포함) · Exit Cap 5.0% · LTV 60% · 금리 5.7% · 보유 5년 */
        var area = num(S.inp && S.inp.area_py);
        VH.rooms = area > 0 ? Math.max(1, Math.round(area / 17.6)) : VH.rooms;
        VH.roomsAuto = 0; VH.area = area;
        VH.adr = 220000; VH.occ = 85; VH.fb_pct = 29.87; VH.other_rev = 0;
        VH.gop_pct = 35; VH.ffe_pct = 5; VH.bldg_per_py = 0; VH.tax_ins = 0;
        VH.exit_cap_pct = 5.0; VH.capexPerPy = 650; VH.ffePerKey = 0; VH.includeFfe = 0;
        VH.hold_years = 5; VH.ltv_senior = 60; VH.noiGrowth = 3.0; VH.rate = 5.7;
        recalcOnly();
      });
    });
    $$('[data-vhm]', host).forEach(function (el) {
      if (el._vhBound) return;
      el._vhBound = 1;
      el.addEventListener('click', function () {
        VH_METRIC = el.getAttribute('data-vhm') || 'irr';
        recalcOnly();
      });
    });
  }

  /* ═════════════🖥 DC 전환 — 개략설계 · 사업수지 (2026-12-18) ═════════════
     밸류애드 전환 전략의 '오피스→데이터센터' · '물류→데이터센터' 를 고르면(또는
     DC 후보지 상세의 [🖥 DC 전환 사업수지] 로 바로 열면) 이 블록이 열린다.
     호텔 컨버전 블록(va-vh)과 같은 화면 흐름·같은 css 를 쓰고, 계산은 NAI_DCFEAS 하나로 모은다. */
  var VD = null;
  function isDcStrategy() {
    return VA.strategy === '오피스→데이터센터' || VA.strategy === '물류→데이터센터';
  }
  function vdEnsure() {
    if (VD) return VD;
    var D = window.NAI_DCFEAS.DEFAULTS, d = {};
    for (var k in D) if (Object.prototype.hasOwnProperty.call(D, k)) d[k] = D[k];
    var a = (S.inp && S.inp.asset_id) ? assetById(S.inp.asset_id) : null;
    if (!a && S.assetRef) a = S.assetRef;
    if (a) {
      var ar = 0;
      try { ar = (window.NAI_MASS && window.NAI_MASS.areaPy) ? window.NAI_MASS.areaPy(a) : 0; } catch (e) { ar = 0; }
      if (ar > 50) d.land = Math.round(ar * 10) / 10;
      var pi = String(a.price_info || '');
      var m = pi.match(/평당\s*([\d,]+(?:\.\d+)?)\s*만원/);
      if (m) d.landp = num(String(m[1]).replace(/,/g, ''));
    }
    d.name = (S.inp && S.inp.name) || 'DC 전환 검토';
    VD = d;
    return VD;
  }
  function vdField(label, key, val, min, max, step, unit, hint) {
    return '<div class="va-f"><div class="va-fhead"><span>' + esc(label) + '</span>' +
      '<b><input type="number" data-vd="' + key + '" value="' + esc(val) + '" step="' + step + '" min="' + min + '" max="' + max + '">' + unit + '</b></div>' +
      (hint ? '<em>' + esc(hint) + '</em>' : '') + '</div>';
  }
  function vdSensRows(p) {
    var mult = [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3];
    return mult.map(function (m) {
      var p2 = clone(p);
      p2.landp = num(p.landp) * (1 + m);
      var x = window.NAI_DCFEAS.calc(p2);
      var cur = (m === 0) ? ' class="is-base"' : '';
      return '<tr' + cur + '><td>' + n0(p2.landp) + '만' + (m === 0 ? ' (현재)' : '') + '</td>' +
        '<td>' + nEok(x.land) + '</td><td>' + nEok(x.total) + '</td>' +
        '<td class="' + (x.profit >= 0 ? 'pos' : 'neg') + '">' + nEok(x.profit) + '</td>' +
        '<td class="' + (x.margin >= 0 ? 'pos' : 'neg') + '">' + pct1(x.margin) + '</td>' +
        '<td class="' + (isFinite(x.irr) ? (x.irr >= 0 ? 'pos' : 'neg') : '') + '">' + (isFinite(x.irr) ? pct1(x.irr) : '-') + '</td></tr>';
    }).join('');
  }
  function vdHTML() {
    if (!window.NAI_DCFEAS || !window.NAI_DCFEAS.calc) return '';
    var v = vdEnsure();
    var r = window.NAI_DCFEAS.calc(v);
    var pr = window.NAI_DCFEAS.PRESETS || {};
    var pbtns = Object.keys(pr).map(function (k) {
      return '<button type="button" class="va-strat-btn" data-vdpre="' + k + '">' + esc(pr[k].name) + '</button>';
    }).join('');
    return '<section class="val-block va-vh" id="valVD"><div class="val-block-head"><h3>🖥 DC 전환 — 개략설계 · 사업수지</h3>' +
      '<span class="va-tag on">DC 전환</span><span class="va-tag">개략 가정</span></div>' +

      '<div class="va-vh-sec"><h4>① 부지 · 매입 조건 — 평당 매입가가 핵심 변수</h4><div class="va-strat">' + pbtns + '</div>' +
      '<div class="va-grid">' +
      vdField('대지면적(평)', 'land', v.land, 100, 200000, 10, '평', '부지별로 바꿔 반복 사용') +
      vdField('평당 매입가(만원/평)', 'landp', v.landp, 0, 5000, 1, '만원/평', num(v.landp) > 0 ? '부지별 핵심 변수' : '미입력 — 근거 있는 매입가를 직접 입력 (공시지가는 매입가 아님)') +
      vdField('개발 규모(MW, IT)', 'mw', v.mw, 1, 300, 1, 'MW', '전력 인입·수전 한도 안에서') +
      vdField('1MW당 연면적(평/MW)', 'ppmw', v.ppmw, 50, 600, 10, '평/MW', '기본 290평/MW') +
      '</div>' +
      '<p class="mt-hint">연면적 <b>' + n0(r.areaPy) + '평</b> = ' + n0(v.mw) + 'MW × ' + n0(v.ppmw) + '평/MW · 토지비 <b>' + nEok(r.land) + '억</b> = ' + n0(v.land) + '평 × ' + n0(v.landp) + '만원/평</p></div>' +

      '<div class="va-vh-sec"><h4>② 사업비 · 수입 가정</h4><div class="va-grid">' +
      vdField('평당 건설비(만원/평)', 'bld', v.bld, 100, 5000, 50, '만원/평', '셸+MEP · 기본 1,100만원/평') +
      vdField('인입·인허가·부대비(%)', 'fee', v.fee, 0, 50, 1, '%', '건설비 대비 · 기본 8%') +
      vdField('평당 월 임대료(만원)', 'rent', v.rent, 1, 200, 1, '만원/평·월', '상면 기준 · 기본 34만원') +
      vdField('공실률(%)', 'vac', v.vac, 0, 50, 1, '%', '기본 5%') +
      vdField('운영비(임대수입 대비 %)', 'opex', v.opex, 0, 60, 1, '%', '기본 20%') +
      vdField('Cap(%)', 'cap', v.cap, 1, 20, 0.25, '%', '환원수익률 · 기본 6.0%') +
      vdField('공사기간(년)', 'yrs', v.yrs, 1, 10, 1, '년', '연 단위 단일 트랜치 · 기본 2년') +
      vdField('목표 마진(%)', 'tgt', v.tgt, 0, 60, 5, '%', '허용지가 역산 · 기본 15%') +
      '</div></div>' +

      '<div class="va-summary">' +
      '<div class="va-sum"><span>총사업비</span><b>' + nEok(r.total) + '억</b><em>토지 ' + nEok(r.land) + ' + 건설 ' + nEok(r.bld) + ' + 부대 ' + nEok(r.fee) + '</em></div>' +
      '<div class="va-sum"><span>준공가치</span><b>' + nEok(r.value) + '억</b><em>NOI ' + nEok(r.noi) + '억 ÷ Cap ' + n1(v.cap) + '%</em></div>' +
      '<div class="va-sum"><span>개발이익</span><b class="' + (r.profit >= 0 ? 'good' : 'bad') + '">' + nEok(r.profit) + '억</b><em>준공가치 − 총사업비</em></div>' +
      '<div class="va-sum"><span>마진</span><b class="' + (r.margin >= 0 ? 'good' : 'bad') + '">' + pct1(r.margin) + '</b><em>개발이익 ÷ 총사업비</em></div>' +
      '<div class="va-sum"><span>사업 IRR</span><b class="' + (isFinite(r.irr) ? (r.irr >= 0 ? 'good' : 'bad') : 'bad') + '">' + (isFinite(r.irr) ? pct1(r.irr) : '-') + '</b><em>연 단위 · 단일 트랜치</em></div>' +
      '<div class="va-sum"><span>연 임대수입</span><b>' + nEok(r.gross) + '억</b><em>공실 후 ' + nEok(r.egi) + '억</em></div>' +
      '<div class="va-sum"><span>허용지가</span><b>' + nEok(r.maxLand) + '억</b><em>목표 마진 ' + n1(v.tgt) + '% 기준</em></div>' +
      '<div class="va-sum"><span>허용 평당가</span><b>' + (isFinite(r.maxPerPy) ? n0(r.maxPerPy) + '만원/평' : '-') + '</b><em>' + (num(v.landp) > 0 ? '현재 ' + n0(v.landp) + '만원/평' : '현재 매입가 미입력') + '</em></div>' +
      '</div>' +
      '<p class="mt-hint">연면적 ' + n0(r.areaPy) + '평 · 토지비 ' + nEok(r.land) + '억 · 건설비 ' + nEok(r.bld) + '억 · 부대비 ' + nEok(r.fee) + '억 · MW당 사업비 ' + n1(r.costPerMw) + '억 · MW당 연 임대 ' + n1(r.rentPerMw) + '억</p>' +

      '<div class="val-block-head" style="margin-top:14px"><h3>평당 매입가 민감도 (−30% ~ +30%, 7단)</h3></div>' +
      '<div class="val-table-wrap dcf-scroll"><table class="vt va-table dcf-sens"><thead><tr><th>평당 매입가</th><th>토지비</th><th>총사업비</th><th>개발이익</th><th>마진</th><th>사업 IRR</th></tr></thead><tbody>' +
      vdSensRows(v) + '</tbody></table></div>' +
      '<p class="va-note">DC 전환 사업수지 — 연 단위·단일 트랜치·세금·금융비용을 제외한 간이 모델입니다. 건설비·임대료·Cap 은 시장 가정치이므로 실제 견적·임대 조건으로 보정하세요.</p>' +
      '</section>';
  }

  function bindVD() {
    var host = $('#valView');
    if (!host || !$('#valVD')) return;
    $$('[data-vd]', host).forEach(function (el) {
      if (el._vdBound) return;
      el._vdBound = 1;
      el.addEventListener('change', function () {
        if (!VD) return;
        VD[el.getAttribute('data-vd')] = num(el.value);
        recalcOnly();
      });
    });
    $$('[data-vdpre]', host).forEach(function (el) {
      if (el._vdBound) return;
      el._vdBound = 1;
      el.addEventListener('click', function () {
        if (!VD) return;
        var p = window.NAI_DCFEAS.PRESETS[el.getAttribute('data-vdpre')];
        if (!p) return;
        VD.land = p.land; VD.landp = p.landp; VD.mw = p.mw; VD.ppmw = p.ppmw;
        recalcOnly();
      });
    });
  }

  /* DC 후보지 레코드 등에서 'DC 전환 사업수지' 로 바로 열기 (하단 window.NAI_VAL.openDcFeas) */
  function dcIncomeInp(name, assetId, priceEok) {
    return normalizeInp({
      mode: 'income', name: name || 'DC 전환 검토', sector: 'datacenter',
      area_py: 0, hold_years: 5, anchor: 'price', price_eok: num(priceEok),
      entry_cap: 0, acq_cost_pct: 6.4, exit_cost_pct: 0.5, exit_cap_pct: 6,
      rent_mode: 'pyeong', rent_annual: 0, rent_per_py_month: 0, rf_months: 0, other_income: 0,
      vacancy_pct: 5, rent_growth_pct: 0, opex: 0, opex_growth_pct: 0, other_cost: 0,
      capex_initial: 0, capex_annual: 0, exit_capex: 0, add_noi: 0, add_noi_start: 2,
      ltv_senior: 60, ltv_mezz: 0, deposit_eok: 0,
      s_rate1: 5.2, s_rate2: 4.8, s_rate3: 4.5, m_rate1: 6.7, m_rate2: 6.2, m_rate3: 5.8,
      target_irr: 10, asset_id: assetId || ''
    });
  }
  function openDcFeas(payload) {
    payload = payload || {};
    loadPrefs();
    var a = payload.asset || null;
    if (a) S.assetRef = { id: a.id, name: a.name, address: a.address, region: a.region, scale_info: a.scale_info, price_info: a.price_info, sector: a.sector };
    S.presetId = '';
    VA.strategy = '오피스→데이터센터';
    VA.uplift = 150; VA.vacancy = 0; VA.exitCap = 0.5; VA.growth = 1.5; VA.capex = 0;
    S.inp = dcIncomeInp(a ? a.name : 'DC 전환 검토', a ? a.id : '', num(payload.price_eok, 0));
    if (payload.area_py) S.inp.area_py = num(payload.area_py);
    VD = null;
    var v = vdEnsure();
    if (payload.dc) {
      for (var k in payload.dc) {
        if (Object.prototype.hasOwnProperty.call(payload.dc, k) && payload.dc[k] !== null && payload.dc[k] !== undefined) v[k] = payload.dc[k];
      }
    }
    if (a && a.id && assetById(a.id)) pushRecent(a, 'income');   /* 시트 인덱스에 있는 물건만 최근 검토에 누적 */
    showView();
    renderAll();
    setTimeout(function () {
      var el = document.getElementById('valVD');
      if (el && el.scrollIntoView) { try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* noop */ } }
    }, 140);
    toast('🖥 DC 전환 사업수지로 열었습니다 — 평당 매입가·MW를 바꾸면 사업성이 바로 다시 계산됩니다.');
  }

  function vaSectionHTML(r) {
    var base = vaInput(S.inp);
    var vr = calc(base);
    var isHotel = (VA.strategy === '오피스→호텔');
    var isDC = isDcStrategy();
    var rows = [
      ['Y1 NOI (억/년)', n1(r.noi1), n1(vr.noi1), vaDelta(r.noi1, vr.noi1, function (v) { return n1(v); })],
      ['연 임대수입 (억)', n1(r.d.eff), n1(vr.d.eff), vaDelta(r.d.eff, vr.d.eff, function (v) { return n1(v); })],
      ['공실률 (%)', pct1(num(S.inp.vacancy_pct)), pct1(num(base.vacancy_pct)), vaDelta(num(S.inp.vacancy_pct), num(base.vacancy_pct), function (v) { return pct1(v); }, true)],
      ['총투자비 (억)', n0(r.total), n0(vr.total), vaDelta(r.total, vr.total, function (v) { return n0(v) + '억'; }, true)],
      ['에쿼티 (억)', n0(r.equity), n0(vr.equity), vaDelta(r.equity, vr.equity, function (v) { return n0(v) + '억'; }, true)],
      ['Exit Cap (%)', pct2(num(S.inp.exit_cap_pct)), pct2(num(base.exit_cap_pct)), vaDelta(num(S.inp.exit_cap_pct), num(base.exit_cap_pct), function (v) { return v.toFixed(2) + '%p'; }, true)],
      ['Exit 매각가 (억)', n0(r.exitValue), n0(vr.exitValue), vaDelta(r.exitValue, vr.exitValue, function (v) { return n0(v) + '억'; })],
      ['Levered IRR', irrPct(r.levIrr), irrPct(vr.levIrr), vaDelta(r.levIrr * 100, vr.levIrr * 100, function (v) { return pct2(v) + 'p'; })],
      ['Unlevered IRR', irrPct(r.unlevIrr), irrPct(vr.unlevIrr), vaDelta(r.unlevIrr * 100, vr.unlevIrr * 100, function (v) { return pct2(v) + 'p'; })],
      ['Equity Multiple', isFinite(r.em) ? r.em.toFixed(2) + 'x' : '-', isFinite(vr.em) ? vr.em.toFixed(2) + 'x' : '-', vaDelta(r.em, vr.em, function (v) { return v.toFixed(2) + 'x'; })],
      ['평균 CoC', pct2(r.avgCoc * 100), pct2(vr.avgCoc * 100), vaDelta(r.avgCoc * 100, vr.avgCoc * 100, function (v) { return pct2(v) + 'p'; })]
    ];
    var capex = num(VA.capex);
    var capGain = (isFinite(r.exitValue) && isFinite(vr.exitValue)) ? (vr.exitValue - r.exitValue) : NaN;
    var mult = (capex > 0 && isFinite(capGain)) ? (capGain / capex) : NaN;

    var head = '<section class="val-block va-block" id="valVA"><div class="val-block-head"><h3>🏗️ 밸류애드(Value-add) 시뮬레이터</h3>' +
      '<span class="va-tag' + (vaActive() ? ' on' : '') + '">' + (vaActive() ? '적용 중' : 'As-Is 기준') + '</span>' +
      '<button type="button" class="mini-btn" id="vaReset">초기화</button></div>' +
      '<div class="va-strat-grp">' +
      [['office', '오피스 계열'], ['logistics', '물류센터 계열']].map(function (g) {
        return '<button type="button" class="va-grp-btn' + (vaCurGroup() === g[0] ? ' on' : '') + '" data-va-grp="' + g[0] + '">' + g[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="va-strat">' +
      Object.keys(VA_STRAT).filter(function (k) { return vaGroupOf(k) === vaCurGroup(); }).map(function (k) {
        return '<button type="button" class="va-strat-btn' + (VA.strategy === k ? ' on' : '') + '" data-va-strat="' + esc(k) + '">' + esc(k) + '</button>';
      }).join('') + '</div>' +
      '<p class="va-strat-note">' + (VA.strategy && VA_STRAT[VA.strategy]
        ? '<b>' + esc(VA.strategy) + '</b> — ' + esc(VA_STRAT[VA.strategy].desc) + (isHotel ? '' : ' · 공사비는 연면적 × 단가로 계산했고 아래에서 수정할 수 있습니다.')
        : '전략을 고르면 공사비·임대조건·Exit Cap 기본값이 채워집니다(개략 가정).') + '</p>';

    /* 호텔 전환은 오피스 임대료 uplift 근사 대신 🏨 호텔 컨버전 블록에서 계산한다 (2026-12-15) */
    if (isHotel) {
      return head + '<div class="va-hotel-link">🏨 <b>호텔 컨버전</b>은 개략설계(객실 수·공사비)와 호텔 밸류에이션(ADR · OCC · 운영원가 · GOP 마진)으로 계산합니다 — 바로 아래 <b>호텔 컨버전 블록</b>에서 입력하고 결과를 보세요. ' +
        '오피스 임대료에 uplift 를 얹는 근사치는 호텔 수익 구조와 맞지 않아 이 전략에서는 쓰지 않습니다.</div></section>';
    }

    /* DC 전환은 오피스/물류 임대료 uplift 근사 대신 🖥 DC 전환 사업수지 블록에서 계산한다 (2026-12-18) */
    if (isDC) {
      return head + '<div class="va-hotel-link">🖥 <b>DC 전환</b>은 평당 매입가·MW·건설비·임대료로 계산하는 사업수지입니다 — 바로 아래 <b>DC 전환 블록</b>에서 입력하고 결과를 보세요. ' +
        '오피스/물류 임대료에 uplift 를 얹는 근사치는 DC 수익 구조와 맞지 않아 이 전략에서는 쓰지 않습니다.</div></section>';
    }

    return head +
      '<div class="va-presets">' +
      [['경량 CAPEX', { uplift: 3, vacancy: 2, capex: 20, exitCap: 0, growth: 0 }],
       ['표준 리포지셔닝', { uplift: 8, vacancy: 3, capex: 80, exitCap: -0.25, growth: 0.5 }],
       ['적극 리모델링', { uplift: 15, vacancy: 5, capex: 200, exitCap: -0.5, growth: 1 }]]
        .map(function (p) { return '<button type="button" class="va-preset" data-va-preset="' + esc(p[0]) + '">' + esc(p[0]) + '</button>'; }).join('') +
      '</div>' +
      '<div class="va-grid">' +
      vaField('임대료 상향률', 'uplift', VA.uplift, 0, 30, 0.5, '%', '임대 롤오버·리뉴얼로 명목 임대료를 올리는 폭') +
      vaField('공실 해소', 'vacancy', VA.vacancy, 0, 15, 0.5, '%p', '공실률을 낮추어 임대수입을 회수하는 폭') +
      vaField('리모델링 CAPEX', 'capex', VA.capex, 0, 2000, 5, '억원', '초기 투자비에 더해지는 공사·설비 투자(총액)') +
      vaField('평당 공사비', 'capexPerPy', Math.round(num(VA.capex) * 1e4 / Math.max(1, num(S.inp.area_py))), 0, 3000, 10, '만원/평', '연면적에 곱해 CAPEX(=억원)가 됩니다') +
      vaField('Exit Cap 변동', 'exitCap', VA.exitCap, -1.5, 1.5, 0.05, '%p', '매각 시점 캡레이트 (음수 = 자산가치 상승)') +
      vaField('임대료 상승률 가속', 'growth', VA.growth, 0, 3, 0.1, '%p', '연 임대료 상승률에 더하는 폭') +
      '</div>' +
      '<div class="va-summary">' +
      '<div class="va-sum"><span>자산가치 증가</span><b>' + (isFinite(capGain) ? (capGain > 0 ? '+' : '') + n1(capGain) + '억' : '-') + '</b><em>Exit 매각가 기준</em></div>' +
      '<div class="va-sum"><span>투입 CAPEX</span><b>' + (capex ? n1(capex) + '억' : '-') + '</b><em>연면적 ' + n0(num(S.inp.area_py)) + '평 × ' + n0(num(VA.capex) * 1e4 / Math.max(1, num(S.inp.area_py))) + '만원/평</em></div>' +
      '<div class="va-sum"><span>가치/CAPEX 배수</span><b>' + (isFinite(mult) ? mult.toFixed(2) + 'x' : '-') + '</b><em>1.0x 이상이면 가치 창출</em></div>' +
      '<div class="va-sum"><span>IRR 변화</span><b class="' + (vr.levIrr >= r.levIrr ? 'good' : 'bad') + '">' +
      (isFinite(vr.levIrr) && isFinite(r.levIrr) ? ((vr.levIrr - r.levIrr) * 100 > 0 ? '+' : '') + ((vr.levIrr - r.levIrr) * 100).toFixed(2) + '%p' : '-') + '</b><em>Levered IRR</em></div>' +
      '</div>' +
      '<div class="val-table-wrap"><table class="vt va-table"><thead><tr><th>지표</th><th>As-Is</th><th>Value-Add</th><th>변화</th></tr></thead><tbody>' +
      rows.map(function (x) {
        return '<tr><th>' + esc(x[0]) + '</th><td>' + x[1] + '</td><td class="b">' + x[2] + '</td><td>' + x[3] + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="va-note">밸류애드 값은 기본 입력 위에 얹혀 <b>같은 엔진</b>으로 다시 계산됩니다(별도 근사 없음). ' +
      'CAPEX 는 초기 투자비·에쿼티에 더해지고, Exit Cap 하락은 매각가를 올립니다. 실제 집행 전 공사비·임대차 조건을 확인하세요.</p>' +
      '</section>';
  }

  /* ═══════════════════ 공동주택 개발형(RLV) 엔진 ═══════════════════════ */
  /* 2026-11-23 오산 케이카 개발형 수지 검토식 그대로 구현:
     순대지 = 사업지 × (1−기부채납)
     지상 연면적 = 순대지 × 용적률, 지하 포함 연면적 = 지상 × 1.45
     분양수입 = 지상 연면적 × 분양가
     사업비 = 지하 포함 연면적 × 직접공사비 + 분양수입 × (간접·금융·판매비 + 시행마진)
     RLV(감당 지가) = 분양수입 − 사업비                                            */
  function isDev(inp) { return !!inp && inp.mode === 'dev_res'; }

  /* 섹터 엔진 선택 — 호텔·골프장·리조트·데이터센터는 valsec.js, 나머지는 기존 엔진 */
  function engineOf(inp) {
    if (!inp) return 'income';
    if (inp.mode === 'dev_res') return 'dev_res';
    if (inp.engine) return inp.engine;
    return 'income';
  }
  function isSector(inp) {
    var e = engineOf(inp);
    return !!(window.NAI_VALSEC && window.NAI_VALSEC.has(e));
  }
  /** 물건 → 엔진 코드 (섹터·구분 키워드 기반) */
  function engineForAsset(a) {
    if (!a) return 'income';
    if (a.sector === 'golf') return 'golf';
    var txt = String(a.sub_type || '') + ' ' + String(a.name || '') + ' ' + String(a.scale_info || '');
    if (/골프/.test(txt)) return 'golf';
    if (/리조트|콘도/.test(txt)) return 'resort';
    if (a.sector === 'hotel') return 'hotel';
    if (a.sector === 'datacenter') return 'datacenter';
    if (a.sector === 'land') return 'dev_res';
    if (a.sector === 'living' && /(개발|신축|예정|재개발)/.test(txt)) return 'dev_res';
    return 'income';
  }

  var DEV_DEFAULTS = {
    area_py: 7669, far_pct: 280, donation_pct: 17, sale_price_py: 1650,
    dev_cost_py: 680, soft_cost_pct: 18, profit_pct: 10,
    /* book_eok: 기준 토지가액이 물건마다 달라 기본값을 두지 않는다(0 = 미입력).
       케이카 오산 프리셋(463.7억)은 프리셋 inp 에 직접 들어 있다. */
    gfa_factor: 1.45, unit_py: 33, book_eok: 0
  };

  /** 저장 시나리오 등 외부 payload 호환: mode 판별 + 개발형 기본값 보정 */
  function normalizeInp(o) {
    var p = clone(o || {});
    if (!p.mode) {
      p.mode = (p.far_pct !== undefined || p.donation_pct !== undefined || p.sale_price_py !== undefined)
        ? 'dev_res' : 'income';
    }
    if (p.mode === 'dev_res') {
      for (var k in DEV_DEFAULTS) {
        if (Object.prototype.hasOwnProperty.call(DEV_DEFAULTS, k) && (p[k] === undefined || p[k] === null || p[k] === '')) p[k] = DEV_DEFAULTS[k];
      }
    }
    return p;
  }

  function devCalc(inp) {
    var area = num(inp.area_py, DEV_DEFAULTS.area_py);
    var far = num(inp.far_pct, DEV_DEFAULTS.far_pct);
    var don = num(inp.donation_pct, DEV_DEFAULTS.donation_pct);
    var sp = num(inp.sale_price_py, DEV_DEFAULTS.sale_price_py);
    var cpp = num(inp.dev_cost_py, DEV_DEFAULTS.dev_cost_py);
    var soft = num(inp.soft_cost_pct, DEV_DEFAULTS.soft_cost_pct);
    var profit = num(inp.profit_pct, DEV_DEFAULTS.profit_pct);
    var gf = num(inp.gfa_factor, DEV_DEFAULTS.gfa_factor);
    var up = num(inp.unit_py, DEV_DEFAULTS.unit_py);
    var book = num(inp.book_eok, 0);
    var hasBook = book > 0;   /* 기준 토지가액 미입력(가격 미상)이면 장부 비교는 계산하지 않는다 */

    var netPy = area * (1 - don / 100);
    var abovePy = netPy * far / 100;
    var gfaPy = abovePy * gf;
    var units = up > 0 ? abovePy / up : NaN;
    var revenue = abovePy * sp / 1e4;
    var constCost = gfaPy * cpp / 1e4;
    var softCost = revenue * soft / 100;
    var devProfit = revenue * profit / 100;
    var rlv = revenue - constCost - softCost - devProfit;
    var fRate = (soft + profit) / 100;
    var needPrice = (hasBook && abovePy > 0 && fRate < 1) ? (book + constCost) * 1e4 / (abovePy * (1 - fRate)) : NaN;

    return {
      area: area, areaSqm: area * 3.305785, netPy: netPy, abovePy: abovePy, gfaPy: gfaPy, units: units,
      far: far, don: don, sp: sp, cpp: cpp, soft: soft, profit: profit, gf: gf, up: up,
      revenue: revenue, constCost: constCost, softCost: softCost, devProfit: devProfit,
      totalCost: constCost + softCost + devProfit,
      rlv: rlv, rlvPerPy: area > 0 ? rlv * 1e4 / area : NaN,
      needPrice: needPrice, book: book, hasBook: hasBook,
      bookPerPy: (hasBook && area > 0) ? book * 1e4 / area : NaN,
      gap: hasBook ? rlv - book : NaN,
      gapPct: hasBook ? (rlv - book) / book * 100 : NaN,
      recoverPct: hasBook ? rlv / book * 100 : NaN,
      costRatio: revenue > 0 ? (constCost + softCost + devProfit) / revenue * 100 : NaN
    };
  }

  /** 입력값 일부만 바꾼 개발형 계산 (2종/3종 비교·민감도용) */
  function devAt(over) {
    var t = {};
    for (var k in S.inp) if (Object.prototype.hasOwnProperty.call(S.inp, k)) t[k] = S.inp[k];
    for (var k2 in over) if (Object.prototype.hasOwnProperty.call(over, k2)) t[k2] = over[k2];
    return devCalc(t);
  }

  /* ═════════════════════════════ 상태 ══════════════════════════════════ */
  var VA = { uplift: 0, vacancy: 0, capex: 0, exitCap: 0, growth: 0, strategy: '', targetIrr: 12 };

  /* ─── 밸류애드 전략(2026-12-09): 증축·리모델링·컨버전 ───
     컨버전은 기존 오피스를 다른 용도로 바꾸는 사업입니다. 아래 값은 개략 기본 가정이며
     화면에서 그대로 수정할 수 있습니다. 확정 수치는 실사·공사비 견적·임대차 조건으로 대체하세요.
       uplift  : 전환 후 평당 NOI 변화율(%)
       capex   : 전환 공사비 단가(만원/평) — 연면적에 곱해 억원으로 환산
       exitCap : 전환 후 매각 캡레이트 변동(%p)
       vacancy : 안정화 후 공실률 변화(%p, +는 공실 감소) */
  /* 자산군별로 묶어 둡니다 — 오피스 계열과 물류센터 계열의 전환 사업은 공사비·임대 구조가 다릅니다.
     단가 출처: ① 오피스 인테리어 70~150만원/평(시공 사례) ② 업무시설 도급 1,030만원/평(2024+ 계약 중앙값)
     ③ 숭박시설 801만원/평 ④ 아파트 713만원/평 ⑤ 물류센터 상온 450~600·저온 700~1,000만원/평(Newmark 1H26)
     모두 신축 도급 기준이므로 전환 공사비는 그보다 낮게 보았습니다. 화면에서 수정 가능한 개략치입니다. */
  var VA_STRAT = {
    '리모델링': { group: 'office', uplift: 8, vacancy: 3, capPerPy: 120, exitCap: -0.25, growth: 0.5, desc: '기존 용도 유지 · 마감·설비·공용부 개선 (오피스 인테리어 70~150만원/평)' },
    '오피스→오피스(등급↑)': { group: 'office', uplift: 18, vacancy: 4, capPerPy: 180, exitCap: -0.5, growth: 1, desc: '같은 오피스지만 등급·용도 프리미엄을 올리는 재포지셔닝 (임대료 상향·캡레이트 압축)' },
    '증축': { group: 'office', uplift: 12, vacancy: 1, capPerPy: 700, exitCap: -0.2, growth: 0.3, desc: '용적률·높이 상향으로 연면적 증대 (업무시설 도급 1,030만원/평의 70% 수준)' },
    '오피스→호텔': { group: 'office', uplift: 45, vacancy: 0, capPerPy: 500, exitCap: 0.8, growth: 2, desc: '객실 전환 · 숙박시설 도급 801만원/평의 60% 수준, 캡레이트는 호텔 기준 — 실제 검토는 아래 🏨 호텔 컨버전 블록(개략설계·ADR/OCC·GOP)에서 계산합니다' },
    '오피스→임대주택': { group: 'office', uplift: -20, vacancy: 2, capPerPy: 350, exitCap: -0.3, growth: 1, desc: '주거 전환 · 아파트 도급 713만원/평의 50% 수준' },
    '오피스→데이터센터': { group: 'office', uplift: 150, vacancy: 0, capPerPy: 600, exitCap: 0.5, growth: 1.5, desc: '전력·냉각 설비 전환 · 장기 임대, 높은 공사비' },
    '상온→저온': { group: 'logistics', uplift: 45, vacancy: -8, capPerPy: 350, exitCap: 1.0, growth: 2, desc: '냉동·냉장 설비 전환 · 명목 임대 3.5만→6.0만원/평이지만 저온 공실 37% 감수 (추가 공사비 250~400만원/평)' },
    '저온→상온': { group: 'logistics', uplift: -40, vacancy: 15, capPerPy: 120, exitCap: -0.5, growth: 0.5, desc: '설비 철거·단열 보완 · 임대료는 낮아지지만 공실 37%→15% 해소, 냉동 전력비 감소' },
    '물류→데이터센터': { group: 'logistics', uplift: 150, vacancy: 0, capPerPy: 650, exitCap: 0.5, growth: 1.5, desc: '높은 전력 인입·층고 활용 · 용도변경 필요 (아미냉장 최상층 DC 전환 사례)' }
  };
  function vaGroups() { return ['office', 'logistics']; }
  function vaGroupOf(name) { return (VA_STRAT[name] || {}).group || 'office'; }
  /* 선택된 전략의 그룹을 따르고, 없으면 물건 섹터를 따릅니다 */
  function vaCurGroup() {
    if (VA.strategy && VA_STRAT[VA.strategy]) return VA_STRAT[VA.strategy].group;
    var sec = String((S.inp && S.inp.sector) || '');
    return sec === 'logistics' ? 'logistics' : 'office';
  }
  function vaApplyStrategy(name) {
    var st = VA_STRAT[name];
    if (!st) return false;
    var area = num(S.inp && S.inp.area_py);
    VA.uplift = st.uplift; VA.vacancy = st.vacancy; VA.exitCap = st.exitCap; VA.growth = st.growth;
    VA.capex = area > 0 ? Math.round(area * st.capPerPy / 1e4) : 0;
    VA.strategy = name;
    return true;
  }
  var S = {
    inp: null,
    presetId: 'jp-office',
    metric1: 'irr',       // irr | em | exit | coc
    metric2: 'irr',       // irr | coc | em
    metric3: 'irr',       // irr | coc | em — 매입가 × NOC 민감도
    step: 0.25,           // %p
    cells: 2,             // ±n
    estNote: null,        // openForAsset 이 채운 '추정 NOC' 근거 (2026-12-15)
    assetRef: null,       // 마지막으로 연 물건의 주소·권역 (섹터 전환 시 권역 유지용)
    saved: [],            // 시트 저장 시나리오
    savedLoaded: false,
    role: 'readonly',
    booted: false,
    favs: [],             // ⭐ 즐겨찾기 (localStorage)
    recent: []            // 🔥 최근 검토 물건 (localStorage)
  };

  /* ── 즐겨찾기 · 최근 검토 (2026-11-24) ──────────────────────────────
     즐겨찾기 = 물건 또는 섹터 계산기. 최근 검토 = 계산기를 연 물건 (최대 8건). */
  var FAV_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':val-favs:v1';
  var RECENT_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':val-recent:v1';
  function loadList(key) {
    try { var v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function saveList(key, list) { try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) { /* noop */ } }
  function loadPrefs() { S.favs = loadList(FAV_KEY); S.recent = loadList(RECENT_KEY); }
  function pushRecent(a, eng) {
    if (!a || !a.id) return;
    S.recent = (S.recent || []).filter(function (x) { return x.id !== a.id; });
    S.recent.unshift({ id: a.id, name: a.name || a.id, engine: eng || '', at: Date.now() });
    S.recent = S.recent.slice(0, 8);
    saveList(RECENT_KEY, S.recent);
  }
  function favKeyOf(o) { return (o.kind || 'asset') + ':' + (o.id || o.engine); }
  function isFav(o) {
    var k = favKeyOf(o);
    return (S.favs || []).some(function (x) { return favKeyOf(x) === k; });
  }
  function toggleFav(o) {
    var k = favKeyOf(o);
    var had = isFav(o);
    S.favs = (S.favs || []).filter(function (x) { return favKeyOf(x) !== k; });
    if (!had) S.favs.unshift(o);
    S.favs = S.favs.slice(0, 20);
    saveList(FAV_KEY, S.favs);
  }

  function clone(o) {
    var out = {};
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) out[k] = o[k];
    return out;
  }

  /* ═════════════════════════════ 렌더 ══════════════════════════════════ */
  var FIELDS = [
    { g: '기초 자산', items: [
      { k: 'name', l: '물건명', t: 'text', w: 2 },
      { k: 'sector', l: '섹터', t: 'select', w: 1, opts: [['office', '오피스'], ['kic', '🏭 지식산업센터'], ['logistics', '물류센터'], ['datacenter', '데이터센터'], ['hotel', '호텔'], ['retail', '리테일'], ['senior', '👴 시니어 하우징']] },
      { k: 'area_py', l: '연면적(평)', t: 'num', step: 1, w: 1 },
      { k: 'hold_years', l: '보유기간(년)', t: 'num', step: 1, min: 3, max: 10, w: 1 }
    ] },
    { g: '매입·매각', items: [
      { k: 'price_eok', l: '매입가(억원)', t: 'num', step: 1, link: 'price', w: 1 },
      { k: 'entry_cap', l: '이니셜 캡레이트(%)', t: 'num', step: 0.01, link: 'cap', w: 1 },
      { k: 'acq_cost_pct', l: '매입 부대비용(%)', t: 'num', step: 0.1, w: 1 },
      { k: 'exit_cost_pct', l: '매각 부대비용(%)', t: 'num', step: 0.1, w: 1 },
      { k: 'exit_cap_pct', l: '엑시트 캡레이트(%)', t: 'num', step: 0.05, w: 1 }
    ] },
    { g: '임대수입', items: [
      { k: 'rent_mode', l: '임대료 입력 방식', t: 'select', w: 2, opts: [['annual', '연 임대수입(억원) 직접'], ['pyeong', '평당 월 임대료(원)']] },
      { k: 'rent_annual', l: '연 임대수입(억원)', t: 'num', step: 0.1, w: 1, when: 'annual' },
      { k: 'rent_per_py_month', l: '평당 월 임대료(원)', t: 'num', step: 100, w: 1, when: 'pyeong' },
      { k: 'rf_months', l: '렌트프리(연 개월)', t: 'num', step: 0.1, w: 1 },
      { k: 'other_income', l: '관리비·주차·기타(억/년)', t: 'num', step: 0.1, w: 1 },
      { k: 'vacancy_pct', l: '공실률(%)', t: 'num', step: 0.1, w: 1 },
      { k: 'rent_growth_pct', l: '임대료 상승률(%/년)', t: 'num', step: 0.1, w: 1 }
    ] },
    { g: 'OPEX·CAPEX', items: [
      { k: 'opex', l: 'OPEX(억원/년)', t: 'num', step: 0.1, w: 1 },
      { k: 'opex_growth_pct', l: 'OPEX 상승률(%/년)', t: 'num', step: 0.1, w: 1 },
      { k: 'other_cost', l: '기타비용(AMC·자산관리 등, 억/년)', t: 'num', step: 0.1, w: 1 },
      { k: 'capex_initial', l: '초기 CAPEX(억원)', t: 'num', step: 1, w: 1 },
      { k: 'capex_annual', l: '연간 CAPEX(억원)', t: 'num', step: 0.1, w: 1 },
      { k: 'exit_capex', l: '엑시트 갱신비용(억원)', t: 'num', step: 1, w: 1 },
      { k: 'add_noi', l: '밸류애드 추가 NOI(억/년)', t: 'num', step: 0.5, w: 1 },
      { k: 'add_noi_start', l: '추가 NOI 시작 연차', t: 'num', step: 1, min: 1, max: 10, w: 1 }
    ] },
    { g: '자본구조 · 구간별 금리', items: [
      { k: 'ltv_senior', l: '선순위 LTV(%)', t: 'num', step: 0.1, w: 1 },
      { k: 'ltv_mezz', l: '중순위·메자닌 LTV(%)', t: 'num', step: 0.1, w: 1 },
      { k: 'deposit_eok', l: '승계 임차보증금(억원)', t: 'num', step: 1, w: 1 },
      { k: 's_rate1', l: '선순위 1~2년차(%)', t: 'num', step: 0.05, w: 1 },
      { k: 's_rate2', l: '선순위 3~5년차(%)', t: 'num', step: 0.05, w: 1 },
      { k: 's_rate3', l: '선순위 6년차 이후(%)', t: 'num', step: 0.05, w: 1 },
      { k: 'm_rate1', l: '중순위 1~2년차(%)', t: 'num', step: 0.05, w: 1 },
      { k: 'm_rate2', l: '중순위 3~5년차(%)', t: 'num', step: 0.05, w: 1 },
      { k: 'm_rate3', l: '중순위 6년차 이후(%)', t: 'num', step: 0.05, w: 1 }
    ] },
    { g: '목표', items: [
      { k: 'target_irr', l: '목표 IRR(%) — 민감도 색상 기준', t: 'num', step: 0.5, w: 2 }
    ] }
  ];

  function fieldHTML(f, v) {
    if (f.when && S.inp.rent_mode !== f.when) return '';
    var id = 'v-' + f.k;
    var label = '<label for="' + id + '">' + esc(f.l) + '</label>';
    var inp;
    if (f.t === 'select') {
      inp = '<select id="' + id + '" data-k="' + f.k + '">' + f.opts.map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (String(S.inp[f.k]) === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
      }).join('') + '</select>';
    } else if (f.t === 'text') {
      inp = '<input id="' + id + '" data-k="' + f.k + '" type="text" value="' + esc(v) + '">';
    } else {
      inp = '<input id="' + id + '" data-k="' + f.k + '" type="number" inputmode="decimal" value="' + esc(v) + '"' +
        (f.step ? ' step="' + f.step + '"' : '') + (f.min !== undefined ? ' min="' + f.min + '"' : '') + (f.max !== undefined ? ' max="' + f.max + '"' : '') + '>';
    }
    return '<div class="vf' + (f.w === 2 ? ' wide' : '') + '">' + label + inp + '</div>';
  }

  function inputsHTML(r) {
    var out = '';
    FIELDS.forEach(function (grp) {
      out += '<section class="vg"><h4>' + esc(grp.g) + '</h4><div class="vg-grid">';
      grp.items.forEach(function (f) {
        var v = S.inp[f.k];
        if (f.k === 'entry_cap') v = (Math.round(num(r.entryCap) * 10000) / 100).toFixed(2);
        if (f.k === 'price_eok' && S.inp.anchor === 'cap') v = Math.round(num(r.price) * 10) / 10;
        out += fieldHTML(f, v);
      });
      out += '</div></section>';
    });
    return out;
  }

  function presetHTML() {
    return PRESETS.map(function (p) {
      return '<button type="button" class="vp-btn' + (S.presetId === p.id ? ' is-on' : '') + '" data-preset="' + p.id + '">' + esc(p.short || p.name) + '</button>';
    }).join('');
  }

  /** 추정 NOC 기준 안내 (2026-12-15) — openForAsset 이 채운 시장값의 근거를 화면에 남긴다 */
  function estNoteHTML() {
    var e = S.estNote;
    if (!e) return '';
    return '<p class="val-est-note">📐 <b>추정 NOC 기준으로 열었습니다</b> — ' + esc(e.region) + ' 권역 시장 임대료 ' + n0(e.rent) + '원/평·월' +
      (e.asOf ? '(' + esc(e.asOf) + ')' : '') + ' · 공실률 ' + pct1(e.vac) + '로 채웠습니다. ' +
      '연면적 ' + n1(e.areaPy) + '평' + (e.areaSqm ? ' (' + n0(e.areaSqm) + '㎡ 환산)' : '') +
      ' · 명목 임대수입 ' + n1(e.nomRent) + '억/년 · 자기부담 OPEX ' + n1(e.opex) + '억(' + n1(e.opexPct) + '%)' +
      ' → Initial Cap <b>' + pct2(e.exitCap) + '</b> = <b>Exit Cap 초기값</b> · 매입가 ' + n0(e.price) + '억원. ' +
      '왼쪽 입력에서 바로 고칠 수 있습니다. <em>출처: ' + esc(e.src) + '</em></p>';
  }

  function kpiHTML(r) {
    var cur = presetById(S.presetId);
    var target = num(S.inp.target_irr);
    var irrOk = isFinite(r.levIrr) && r.levIrr * 100 >= target;
    function card(label, value, sub, cls) {
      return '<div class="vk' + (cls ? ' ' + cls : '') + '"><span class="vk-l">' + esc(label) + '</span>' +
        '<span class="vk-v">' + value + '</span>' + (sub ? '<span class="vk-s">' + sub + '</span>' : '') + '</div>';
    }
    return [
      card('매입가', n0(r.price) + '억', '평당 ' + n0(r.pricePerPy / 1e4) + '만원'),
      card('총투자비', n0(r.total) + '억', '부대비용 ' + n0(r.acq) + '억 · CAPEX ' + n0(r.capex0) + '억'),
      card('에쿼티', n0(r.equity) + '억', '부채 ' + n0(r.senior + r.mezz) + '억 · LTV ' + pct1(r.ltv)),
      card('Y1 NOI', n1(r.noi1) + '억', 'Going-in Cap ' + pct2(r.entryCap * 100)),
      card('Levered IRR', irrPct(r.levIrr), '목표 ' + n1(target) + '% ' + (irrOk ? '▲ 초과' : '▽ 미달'), irrOk ? 'good' : 'bad'),
      card('Unlevered IRR', irrPct(r.unlevIrr), '자산 단독'),
      card('Equity Multiple', isFinite(r.em) ? r.em.toFixed(2) + 'x' : '-', '총회수/에쿼티'),
      card('평균 CoC', pct2(r.avgCoc * 100), '연 NCF/에쿼티 평균'),
      card('Exit 매각가', n0(r.exitValue) + '억', 'Exit Cap ' + pct2(num(S.inp.exit_cap_pct))),
      card('최저 DSCR', isFinite(r.dscrMin) ? r.dscrMin.toFixed(2) + 'x' : '-', '이자 대비 NOI')
    ].join('');
  }

  function cashflowHTML(r) {
    var h = '<table class="vt"><thead><tr>' +
      '<th>연차</th><th>임대수입</th><th>관리·기타</th><th>OPEX</th><th>NOI</th>' +
      '<th>이자</th><th>CAPEX·기타</th><th>NCF</th><th>누적</th><th>CoC</th><th>DSCR</th></tr></thead><tbody>';
    r.rows.forEach(function (x) {
      var last = x.y === r.N;
      h += '<tr' + (last ? ' class="last"' : '') + '>' +
        '<td>' + x.y + '년차' + (last ? ' · 매각' : '') + '</td>' +
        '<td>' + n1(x.rent) + '</td>' +
        '<td>' + n1(x.other) + '</td>' +
        '<td>' + n1(x.opex) + '</td>' +
        '<td class="b">' + n1(x.noi) + '</td>' +
        '<td>' + n1(x.interest) + '</td>' +
        '<td>' + n1(x.capex + x.other_cost) + '</td>' +
        '<td class="' + (x.ncf < 0 ? 'neg' : '') + '">' + n1(x.ncf) + '</td>' +
        '<td>' + n1(x.cum) + '</td>' +
        '<td>' + pct1(x.coc * 100) + '</td>' +
        '<td>' + (isFinite(x.dscr) ? x.dscr.toFixed(2) : '-') + '</td>' +
        '</tr>';
    });
    h += '</tbody><tfoot><tr><td colspan="4">Exit — 매각가(Net) ' + n0(r.netSale) + '억 · 부채상환 ' + n0(r.debtEnd) + '억' +
      (r.deposit ? ' · 보증금 ' + n0(r.deposit) + '억' : '') + '</td>' +
      '<td colspan="7">에쿼티 회수 ' + n0(r.netSale - r.debtEnd - r.deposit) + '억</td></tr></tfoot></table>';
    return h;
  }

  /* 민감도 매트릭스 ------------------------------------------------------ */
  function cellValue(inp, metric) {
    var r = calc(inp);
    if (metric === 'irr') return { v: r.levIrr, txt: irrPct(r.levIrr) };
    if (metric === 'coc') return { v: r.avgCoc, txt: pct2(r.avgCoc * 100) };
    if (metric === 'em') return { v: r.em, txt: isFinite(r.em) ? r.em.toFixed(2) + 'x' : '-' };
    if (metric === 'exit') return { v: r.netSale, txt: n0(r.netSale) + '억' };
    return { v: NaN, txt: '-' };
  }

  function matrix1(r) {
    var base = r.entryCap * 100;
    var baseExit = num(S.inp.exit_cap_pct);
    var step = num(S.step), n = S.cells;
    var rows = [], cols = [];
    for (var i = -n; i <= n; i++) { rows.push(base + i * step); cols.push(baseExit + i * step); }
    return renderMatrix(rows, cols, '이니셜 캡', '엑시트 캡', function (rc, cc) {
      var t = clone(S.inp);
      t.anchor = 'cap'; t.entry_cap = rc; t.exit_cap_pct = cc;
      return cellValue(t, S.metric1);
    }, base, baseExit, S.metric1);
  }

  function matrix2(r) {
    var baseRate = num(S.inp.s_rate1);
    var baseExit = num(S.inp.exit_cap_pct);
    var step = num(S.step), n = S.cells;
    var rows = [], cols = [];
    for (var i = -n; i <= n; i++) { rows.push(i * step); cols.push(baseExit + i * step); }
    return renderMatrix(rows, cols, '조달금리', '엑시트 캡', function (dR, cc) {
      var t = clone(S.inp);
      t.exit_cap_pct = cc;
      ['s_rate1', 's_rate2', 's_rate3', 'm_rate1', 'm_rate2', 'm_rate3'].forEach(function (k) {
        t[k] = num(S.inp[k]) + dR;
      });
      return cellValue(t, S.metric2);
    }, 0, baseExit, S.metric2, baseRate);
  }

  /* ③ 매입가 × 평당 임대료(NOC) 민감도 — 2026-12-15 사용자 지시
     매입가와 임대료(추정 NOC의 축)를 동시에 움직여 IRR·CoC·EM 을 본다.
     Exit Cap 은 기준 케이스 값(Initial Cap)으로 고정해, '가격을 더 치르거나 임대를 더 받았을 때'
     수익률이 어떻게 달라지는지만 본다. */
  function matrix3(r) {
    var basePrice = num(S.inp.price_eok) || num(r.price);
    var baseRent = num(S.inp.rent_per_py_month);
    if (!(basePrice > 0) || !(baseRent > 0)) {
      return '<p class="mt-hint">매입가와 평당 월 임대료(NOC 기준)를 입력하면 매입가 × NOC 민감도가 계산됩니다.</p>';
    }
    var n = S.cells;
    var pStep = Math.max(5, Math.round(basePrice * 0.05 / 5) * 5);
    var rStep = Math.max(1000, Math.round(baseRent * 0.05 / 100) * 100);
    var rows = [], cols = [];
    for (var i = -n; i <= n; i++) { rows.push(basePrice + i * pStep); cols.push(baseRent + i * rStep); }
    return renderMatrixNum(rows, cols, '매입가(억)', '평당 월 임대료(원)', function (px, rt) {
      var t = clone(S.inp);
      t.anchor = 'price'; t.price_eok = px; t.rent_mode = 'pyeong'; t.rent_per_py_month = rt;
      return cellValue(t, S.metric3);
    }, basePrice, baseRent, S.metric3);
  }

  function renderMatrixNum(rowVals, colVals, rowLabel, colLabel, cellFn, baseRow, baseCol, metric) {
    var target = num(S.inp.target_irr) / 100;
    var head = '<tr><th class="mt-corner">' + esc(rowLabel) + ' ↓ / ' + esc(colLabel) + ' →</th>';
    colVals.forEach(function (c) { head += '<th class="' + (Math.abs(c - baseCol) < 1e-9 ? 'is-base' : '') + '">' + n0(c) + '</th>'; });
    head += '</tr>';
    var body = '';
    rowVals.forEach(function (rv) {
      body += '<tr><th class="mt-row' + (Math.abs(rv - baseRow) < 1e-9 ? ' is-base' : '') + '">' + n0(rv) + '</th>';
      colVals.forEach(function (cv) {
        var o = cellFn(rv, cv);
        var cls = [];
        if (Math.abs(rv - baseRow) < 1e-9 && Math.abs(cv - baseCol) < 1e-9) cls.push('is-base');
        if (isFinite(o.v)) {
          if (metric === 'irr' && o.v >= target) cls.push(o.v >= target + 0.03 ? 'good-2' : 'good');
          if (metric === 'coc' && o.v >= target) cls.push('good');   // CoC·목표 모두 소수(비율) 비교
        }
        body += '<td class="' + esc(cls.join(' ')) + '">' + o.txt + '</td>';
      });
      body += '</tr>';
    });
    return '<table class="mt"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
  }

  function renderMatrix(rowVals, colVals, rowLabel, colLabel, cellFn, baseRow, baseCol, metric, baseRate) {
    var target = num(S.inp.target_irr) / 100;
    var head = '<tr><th class="mt-corner">' + esc(rowLabel) + ' ↓ / ' + esc(colLabel) + ' →</th>';
    colVals.forEach(function (c) { head += '<th class="' + (Math.abs(c - baseCol) < 1e-9 ? 'is-base' : '') + '">' + c.toFixed(2) + '%</th>'; });
    head += '</tr>';
    var body = '';
    rowVals.forEach(function (rv) {
      var label = (rowLabel === '조달금리') ? (rv >= 0 ? '+' : '') + rv.toFixed(2) + '%p' : rv.toFixed(2) + '%';
      body += '<tr><th class="mt-row' + (Math.abs(rv - baseRow) < 1e-9 ? ' is-base' : '') + '">' + label + '</th>';
      colVals.forEach(function (cv) {
        var o = cellFn(rv, cv);
        var cls = [];
        if (Math.abs(rv - baseRow) < 1e-9 && Math.abs(cv - baseCol) < 1e-9) cls.push('is-base');
        if (isFinite(o.v)) {
          if (metric === 'irr' && o.v >= target) cls.push(o.v >= target + 0.03 ? 'good-2' : 'good');
          if (metric === 'coc' && o.v >= target) cls.push('good');   // CoC·목표 모두 소수(비율) 비교
        }
        body += '<td class="' + esc(cls.join(' ')) + '">' + o.txt + '</td>';
      });
      body += '</tr>';
    });
    return '<table class="mt"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
  }

  function notesHTML() {
    var p = presetById(S.presetId);
    if (!p) return '<div class="val-note-empty">프리셋을 선택하면 데이터 출처가 표시됩니다.</div>';
    var h = '<div class="vs-src"><strong>데이터 출처</strong><p>' + esc(p.src) + '</p></div>';
    if (p.memo) h += '<div class="vs-memo"><strong>내부 검토안 참고치</strong><p>' + esc(p.memo) + '</p></div>';
    if (p.verify) h += '<div class="vs-verify"><strong>검증 노트</strong><p>' + esc(p.verify) + '</p></div>';
    h += '<ul class="vs-list">';
    p.notes.forEach(function (n) {
      var cls = /\[가정/.test(n) ? 'assume' : 'doc';
      h += '<li class="' + cls + '"><span class="vs-badge">' + (cls === 'doc' ? '원문' : '가정') + '</span>' + esc(n) + '</li>';
    });
    h += '</ul>';
    h += '<p class="vs-foot">※ 본 시뮬레이터는 연 단위·단일 트랜치로 단순화한 자체 계산입니다. 내부 검토안(6대 시나리오·김포 제안서)은 분기 단위·멀티트랜치·워터폴을 반영해 수치가 다를 수 있습니다(±1%p 내외). 실제 의사결정 전 원문 대조 필요.</p>';
    return h;
  }

  function savedHTML() {
    if (!S.saved.length) {
      return '<span class="sv-empty">저장된 시나리오 없음</span>';
    }
    var h = '<select id="valSavedSel"><option value="">저장 시나리오 선택…</option>';
    S.saved.forEach(function (s) {
      h += '<option value="' + esc(s.id) + '">' + esc(s.name || s.id) + '</option>';
    });
    h += '</select>';
    return h;
  }

  /* ══════════ 공동주택 개발형(RLV) 화면 ══════════════════════════════ */
  var DEV_SITE = { single: 7669, merged: 11247 };

  function devRange(k, label, min, max, step) {
    var v = num(S.inp[k], DEV_DEFAULTS[k]);
    return '<div class="vf wide dev-f"><label for="v-' + k + '">' + esc(label) + '</label>' +
      '<div class="dev-range">' +
      '<input type="range" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '">' +
      '<input id="v-' + k + '" type="number" inputmode="decimal" data-k="' + k + '" step="' + step + '" value="' + v + '">' +
      '</div></div>';
  }

  function devNumber(k, label, min, max, step, zeroBlank) {
    var v = num(S.inp[k], DEV_DEFAULTS[k]);
    var shown = (zeroBlank && !(v > 0)) ? '' : v;
    return '<div class="vf wide dev-f"><label for="v-' + k + '">' + esc(label) + '</label>' +
      '<input id="v-' + k + '" type="number" inputmode="decimal" data-k="' + k + '"' +
      (step ? ' step="' + step + '"' : '') + (min !== null ? ' min="' + min + '"' : '') +
      (max !== null ? ' max="' + max + '"' : '') + (zeroBlank ? ' placeholder="미입력"' : '') +
      ' value="' + shown + '"></div>';
  }

  function devInputsHTML(d) {
    var h = '';
    h += '<section class="vg"><h4>사업지</h4>';
    h += '<div class="dev-toggle" data-dev-area>' +
      '<button type="button" data-area="' + DEV_SITE.single + '" class="' + (Math.abs(d.area - DEV_SITE.single) < 1 ? 'on' : '') + '">본건 단독 7,669평</button>' +
      '<button type="button" data-area="' + DEV_SITE.merged + '" class="' + (Math.abs(d.area - DEV_SITE.merged) < 1 ? 'on' : '') + '">인접지 통합 11,247평</button>' +
      '</div>';
    h += '<div class="vg-grid">' + devNumber('area_py', '사업지 면적(평)', 1000, 30000, 1) + '</div>';
    h += '<p class="dev-note">' + n0(d.areaSqm) + '㎡ · 기부채납 차감 후 실효 대지 ' + n0(d.netPy) + '평</p>';
    h += '</section>';

    h += '<section class="vg"><h4>용도지역 · 용적률</h4>';
    h += '<div class="dev-toggle" data-dev-far>' +
      '<button type="button" data-far="220" class="' + (Math.abs(d.far - 220) <= Math.abs(d.far - 280) ? 'on' : '') + '">제2종 220%</button>' +
      '<button type="button" data-far="280" class="' + (Math.abs(d.far - 280) < Math.abs(d.far - 220) ? 'on' : '') + '">제3종 280%</button>' +
      '</div>';
    h += '<div class="vg-grid">' + devRange('far_pct', '상한 용적률(%)', 150, 350, 1) + '</div>';
    h += '<p class="dev-note">지상 연면적 ' + n0(d.abovePy) + '평 · 세대수 ' + n0(d.units) + '세대</p>';
    h += '</section>';

    h += '<section class="vg"><h4>기부채납 · 분양가</h4><div class="vg-grid">';
    h += devRange('donation_pct', '기부채납률(%)', 0, 30, 0.5);
    h += devRange('sale_price_py', '평균 분양가(만 원/평)', 1300, 2100, 10);
    h += '</div><p class="dev-note">84㎡ 공급 33평 환산 ' + n1(d.sp * d.up / 1e4) + '억 원/세대</p></section>';

    h += '<section class="vg"><h4>공사비 · 개발 제비용</h4><div class="vg-grid">';
    h += devRange('dev_cost_py', '직접공사비(만 원/평)', 500, 900, 5);
    h += devRange('soft_cost_pct', '간접·금융·판매비(%)', 0, 30, 0.5);
    h += devRange('profit_pct', '시행사 마진(%)', 0, 20, 0.5);
    h += '</div><p class="dev-note">공사비는 지하 포함 연면적 ' + n0(d.gfaPy) + '평 기준 · 제비용·마진은 분양수입 대비</p></section>';

    h += '<section class="vg"><h4>산출 가정 · 비교 기준</h4><div class="vg-grid">';
    h += devNumber('gfa_factor', '지하 포함 계수(× 지상)', 1.1, 2.0, 0.05);
    h += devNumber('unit_py', '세대당 공급면적(평)', 20, 50, 1);
    h += devNumber('book_eok', '기준 토지가액(장부원가, 억)', null, null, 0.1, true);
    h += '</div><p class="dev-note" id="devBookNote">' + devBookNote() + '</p></section>';
    return h;
  }

  /** 기준 토지가액 안내 — 케이카 오산 프리셋에서만 463.7억의 원구성을 밝힌다 */
  function devBookNote() {
    var book = num(S.inp && S.inp.book_eok, 0);
    if (S.presetId === 'kia-osan' && book > 0) return '장부원가 463.7억은 리츠 취득원가(토지 377.9 + 건물 85.9)입니다.';
    if (book > 0) return '기준 토지가액 ' + nEok(book) + '억을 기준으로 장부원가 대비 갭·회수율을 계산합니다.';
    return '기준 토지가액을 입력하면 갭·회수율이 계산됩니다(미입력 시 RLV만 산출).';
  }

  function devKpiHTML(d) {
    var hasBook = !!d.hasBook;
    var ok = hasBook && d.rlv >= d.book;
    var priceOk = hasBook && isFinite(d.needPrice) && d.sp >= d.needPrice;
    var NA = '—';
    var NOSUB = '기준 토지가액 미입력';
    function card(label, value, sub, cls) {
      return '<div class="vk' + (cls ? ' ' + cls : '') + '"><span class="vk-l">' + esc(label) + '</span>' +
        '<span class="vk-v">' + value + '</span>' + (sub ? '<span class="vk-s">' + sub + '</span>' : '') + '</div>';
    }
    function signed(v, unit, dec) {
      if (!isFinite(v)) return '-';
      var a = dec ? n1(Math.abs(v)) : n0(Math.abs(v));
      return (v >= 0 ? '+' : '−') + a + unit;
    }
    return [
      card('예상 세대수', n0(d.units) + '세대', '84㎡ 공급 ' + n1(d.up) + '평 기준'),
      card('총 분양수입', n0(d.revenue) + '억', '분양가 ' + n0(d.sp) + '만/평'),
      card('총 건축·사업비', n0(d.totalCost) + '억', '토지 제외 · 매출의 ' + n1(d.costRatio) + '%'),
      card('감당 가능 지가 RLV', n0(d.rlv) + '억', '토지 평당 ' + n0(d.rlvPerPy) + '만원', hasBook ? (ok ? 'good' : 'bad') : ''),
      hasBook
        ? card('장부원가 대비 갭', signed(d.gap, '억'), '장부 ' + nEok(d.book) + '억 대비 ' + signed(d.gapPct, '%', true), ok ? 'good' : 'bad')
        : card('장부원가 대비 갭', NA, NOSUB),
      hasBook
        ? card('원가 회수 필요 분양가', isFinite(d.needPrice) ? n0(d.needPrice) + '만/평' : NA, '현재 ' + signed(d.sp - d.needPrice, '만', false) + ' · 84㎡ ' + n1(d.needPrice * d.up / 1e4) + '억', priceOk ? 'good' : 'bad')
        : card('원가 회수 필요 분양가', NA, NOSUB),
      card('용적률 · 기부채납', n0(d.far) + '% / ' + n1(d.don) + '%', '지상 연면적 ' + n0(d.abovePy) + '평'),
      card('지하 포함 연면적', n0(d.gfaPy) + '평', '계수 ' + (Math.round(d.gf * 100) / 100) + ' × 지상'),
      card('사업지 면적', n0(d.area) + '평', n0(d.areaSqm) + '㎡ · 실효 ' + n0(d.netPy) + '평'),
      card('장부원가 회수율', hasBook ? n1(d.recoverPct) + '%' : NA, hasBook ? 'RLV ÷ ' + nEok(d.book) + '억' : NOSUB, hasBook ? (ok ? 'good' : 'bad') : '')
    ].join('');
  }

  function devCalcHTML(d) {
    var h = '<table class="dev-t"><tbody>';
    var hasBook = !!d.hasBook;
    function row(label, num, memo, cls, tone) {
      var tdCls = 'num' + (tone ? ' ' + tone : '');
      h += '<tr' + (cls ? ' class="' + cls + '"' : '') + '><th>' + esc(label) + '</th>' +
        '<td class="' + tdCls + '">' + num + '</td>' +
        '<td class="memo">' + esc(memo) + '</td></tr>';
    }
    row('총 분양수입', '+' + n0(d.revenue) + '억', '지상 ' + n0(d.abovePy) + '평 × ' + n0(d.sp) + '만 원/평');
    row('직접공사비', '−' + n0(d.constCost) + '억', '지하 포함 ' + n0(d.gfaPy) + '평 × ' + n0(d.cpp) + '만 원/평');
    row('간접비·금융비·판매비 ' + n1(d.soft) + '%', '−' + n0(d.softCost) + '억', '분양수입 대비');
    row('시행사 마진 ' + n1(d.profit) + '%', '−' + n0(d.devProfit) + '억', '분양수입 대비');
    row('감당 가능 지가 RLV', n0(d.rlv) + '억', hasBook
      ? '토지 평당 ' + n0(d.rlvPerPy) + '만원 (장부 평당 ' + n0(d.bookPerPy) + '만원)'
      : '토지 평당 ' + n0(d.rlvPerPy) + '만원 · 기준 토지가액 미입력', 'sum', hasBook ? (d.rlv >= d.book ? 'pos' : 'neg') : '');
    row('장부 취득원가', hasBook ? nEok(d.book) + '억' : '—', hasBook
      ? (S.presetId === 'kia-osan' ? '토지 377.9 + 건물 85.9' : '입력한 기준 토지가액')
      : '기준 토지가액 미입력');
    row('차액 (RLV − 장부)', hasBook ? (d.gap >= 0 ? '+' : '−') + n0(Math.abs(d.gap)) + '억' : '—', hasBook
      ? (d.gap >= 0 ? '원가 회수 가능' : '원가 회수까지 ' + n0(Math.abs(d.gap)) + '억 부족')
      : '기준 토지가액 미입력', hasBook ? 'sum' : '');
    h += '</tbody></table>';
    return h;
  }

  function devCompareHTML(d) {
    function card(label, x) {
      var hasBook = !!x.hasBook;
      var ok = hasBook && x.rlv >= x.book;
      var on = Math.abs(x.far - d.far) < 0.5;
      return '<div class="dev-cmp-card' + (on ? ' is-on' : '') + '">' +
        '<div class="dcc-head"><h5>' + esc(label) + '</h5>' +
        '<span class="dcc-tag' + (ok ? ' ok' : '') + '">' + (hasBook ? (ok ? '원가 회수' : '원가 미달') : '원가 기준 미입력') + '</span></div><dl>' +
        '<dt>예상 세대수</dt><dd>' + n0(x.units) + '세대</dd>' +
        '<dt>총 분양수입</dt><dd>' + n0(x.revenue) + '억</dd>' +
        '<dt>감당 지가 RLV</dt><dd class="b">' + n0(x.rlv) + '억</dd>' +
        '<dt>토지 평당</dt><dd>' + n0(x.rlvPerPy) + '만원</dd>' +
        '<dt>장부 대비 갭</dt><dd class="' + (hasBook ? (x.gap >= 0 ? 'pos' : 'neg') : '') + '">' +
          (hasBook ? (x.gap >= 0 ? '+' : '−') + n0(Math.abs(x.gap)) + '억' : '—') + '</dd>' +
        '<dt>필요 분양가</dt><dd>' + (isFinite(x.needPrice) ? n0(x.needPrice) + '만/평' : '—') + '</dd>' +
        '</dl></div>';
    }
    return '<div class="dev-cmp">' + card('제2종 일반주거 220%', devAt({ far_pct: 220 })) +
      card('제3종 일반주거 280%', devAt({ far_pct: 280 })) + '</div>' +
      '<p class="mt-hint">현재 사업지 면적·기부채납·분양가·공사비는 그대로 두고 용적률만 2종/3종으로 바꾼 값입니다. 자연녹지에서 3종 직행 시 기부채납이 20% 이상으로 커질 수 있습니다.</p>';
  }

  function nearestIdx(v, arr) {
    var best = 0, gap = Infinity;
    for (var i = 0; i < arr.length; i++) { var g = Math.abs(arr[i] - v); if (g < gap) { gap = g; best = i; } }
    return best;
  }

  function devMatrixHTML(rowLabel, colLabel, rowVals, colVals, rowFmt, colFmt, cellFn, baseRow, baseCol, book) {
    var cmp = isFinite(book) && book > 0;   /* 기준 토지가액 미입력이면 색상 비교를 끈다 */
    var head = '<tr><th class="mt-corner">' + esc(rowLabel) + ' ↓ / ' + esc(colLabel) + ' →</th>';
    colVals.forEach(function (c) {
      head += '<th class="' + (Math.abs(c - baseCol) < 1e-9 ? 'is-base' : '') + '">' + colFmt(c) + '</th>';
    });
    head += '</tr>';
    var body = '';
    rowVals.forEach(function (rv) {
      body += '<tr><th class="mt-row' + (Math.abs(rv - baseRow) < 1e-9 ? ' is-base' : '') + '">' + rowFmt(rv) + '</th>';
      colVals.forEach(function (cv) {
        var v = cellFn(rv, cv);
        var cls = [];
        if (Math.abs(rv - baseRow) < 1e-9 && Math.abs(cv - baseCol) < 1e-9) cls.push('is-base');
        if (cmp && isFinite(v)) {
          if (v >= book * 1.2) cls.push('good-2');
          else if (v >= book) cls.push('good');
          else if (v >= book * 0.9) cls.push('warn');
        }
        body += '<td class="' + esc(cls.join(' ')) + '">' + (isFinite(v) ? n0(v) : '-') + '</td>';
      });
      body += '</tr>';
    });
    return '<table class="mt"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
  }

  function devMatrix1(d) {
    var rowsV = [], colsV = [15, 17, 19, 21, 23, 25];
    for (var p = 1450; p <= 1850; p += 50) rowsV.push(p);
    var baseRow = rowsV[nearestIdx(d.sp, rowsV)];
    var baseCol = colsV[nearestIdx(d.don, colsV)];
    return devMatrixHTML('분양가(만원/평)', '기부채납률', rowsV, colsV,
      function (v) { return n0(v) + '만'; },
      function (v) { return n1(v) + '%'; },
      function (sp, don) { return devAt({ sale_price_py: sp, donation_pct: don }).rlv; },
      baseRow, baseCol, d.book);
  }

  function devMatrix2(d) {
    var rowsV = [], colsV = [];
    for (var f = 200; f <= 280; f += 10) rowsV.push(f);
    for (var c = 630; c <= 730; c += 20) colsV.push(c);
    var baseRow = rowsV[nearestIdx(d.far, rowsV)];
    var baseCol = colsV[nearestIdx(d.cpp, colsV)];
    return devMatrixHTML('용적률(%)', '직접공사비(만원/평)', rowsV, colsV,
      function (v) { return n1(v) + '%'; },
      function (v) { return n0(v) + '만'; },
      function (far, cpp) { return devAt({ far_pct: far, dev_cost_py: cpp }).rlv; },
      baseRow, baseCol, d.book);
  }

  function devNotesHTML() {
    var p = presetById(S.presetId);
    var h = '';
    if (!p) {
      /* 프리셋 없음 = 사용자 입력·매스 전달 — 케이카 오산 원문·장부원가(463.7억)를 빌려오지 않는다 */
      h += '<div class="vs-src"><strong>데이터 출처</strong><p>' +
        '사용자 입력(개략 가설계 전달 또는 직접 입력) 기준입니다. 사업지 면적·용적률·기부채납률·분양가·공사비는 실제 자료로 보정하세요.' +
        '</p></div>';
    } else {
      if (p.src) h += '<div class="vs-src"><strong>데이터 출처</strong><p>' + esc(p.src) + '</p></div>';
      if (p.memo) h += '<div class="vs-memo"><strong>2026-11-23 내부 검토치 (대조용)</strong><p>' + esc(p.memo) + '</p></div>';
      if (p.verify) h += '<div class="vs-verify"><strong>검증 노트</strong><p>' + esc(p.verify) + '</p></div>';
      if (p.notes) {
        h += '<ul class="vs-list">';
        p.notes.forEach(function (n) {
          var cls = /\[가정/.test(n) ? 'assume' : 'doc';
          h += '<li class="' + cls + '"><span class="vs-badge">' + (cls === 'doc' ? '원문' : '가정') + '</span>' + esc(n) + '</li>';
        });
        h += '</ul>';
      }
      if (p.ref) {
        h += '<div class="dev-ref"><strong>' + esc(p.ref.title) + '</strong><table class="dev-t sm"><tbody>';
        p.ref.rows.forEach(function (r) {
          h += '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>';
        });
        h += '</tbody></table></div>';
      }
    }
    h += '<p class="vs-foot">※ RLV는 분양수입에서 공사비·제비용·시행마진을 뺀 잔여지가로, 토지 취득세·등기비·PF 수수료 세부, 공사비 에스컬레이션, 분양 리스크(미분양)는 반영하지 않은 단순 모델입니다. 실제 입찰가 판단 전 설계·시공사 견적과 분양 검증 필요.</p>';
    return h;
  }

  /** ① 민감도 범례·설명 — 장부원가 입력 여부에 따라 다시 그린다(입력 중 갱신용) */
  function devMatrix1Legend(d) {
    return '억원 · ' + (d.hasBook ? '초록 ≥ 장부 ' + nEok(d.book) + '억' : '장부 비교 미입력 · 색상 없음');
  }
  function devMatrix1Hint(d) {
    return '행 = 평당 분양가(1,450~1,850만), 열 = 기부채납률(15·17·19·21·23·25%). ' +
      (d.hasBook
        ? '민녹색 = 장부원가 이상, 진녹색 = 장부원가 120% 이상, 주황 = 장부원가 90~100%.'
        : '기준 토지가액을 입력하면 장부원가 대비 색상(민녹색·주황)이 표시됩니다.');
  }

  function devBody() {
    var d = devCalc(S.inp);
    var h = '';
    h += '<div class="val-main">';
    h += '<aside class="val-inputs" id="valInputs">' + devInputsHTML(d) + '</aside>';
    h += '<main class="val-out">';
    h += valBarHTML();
    h += '<div class="val-kpis" id="valKpis">' + devKpiHTML(d) + '</div>';
    h += '<section class="val-block"><h3>RLV 산출 내역 <span>(단위: 억원)</span></h3><div id="valCalc">' + devCalcHTML(d) + '</div></section>';
    h += '<section class="val-block"><h3>제2종(220%) vs 제3종(280%) <span>(현재 조건 기준)</span></h3><div id="valCmp">' + devCompareHTML(d) + '</div></section>';
    h += '<section class="val-block"><div class="val-block-head"><h3>① 분양가 × 기부채납률 → RLV</h3>' +
      '<span class="seg-mini" data-dev-note id="devMLegend">' + devMatrix1Legend(d) + '</span></div>' +
      '<div id="valM1">' + devMatrix1(d) + '</div>' +
      '<p class="mt-hint" id="devM1Hint">' + devMatrix1Hint(d) + '</p></section>';
    h += '<section class="val-block"><h3>② 용적률 × 직접공사비 → RLV <span>(억원)</span></h3>' +
      '<div id="valM2">' + devMatrix2(d) + '</div>' +
      '<p class="mt-hint">행 = 상한 용적률(200~280%), 열 = 직접공사비(630~730만 원/평, 지하 포함 연면적 기준).</p></section>';
    h += '<section class="val-block"><h3>가정·출처</h3><div id="valNotes">' + devNotesHTML() + '</div></section>';
    h += '</main></div>';
    return h;
  }

  function valBarHTML() {
    var admin = S.role === 'admin';
    var h = '';
    h += '<div class="val-bar">';
    h += '<span class="val-badge" id="valCalcTag">기준: ' + esc(presetById(S.presetId) ? presetById(S.presetId).name : '사용자 입력') + '</span>';
    h += '<span class="val-save">' +
      (admin ? '<input id="valSaveName" type="text" placeholder="' + (isDev(S.inp) ? '시나리오 이름 (예: 3종 280%·분양 1,650만)' : '시나리오 이름 (예: 종플 3,600억·Exit 5.0%)') + '">' +
        '<button type="button" class="btn-s" id="valSaveBtn">💾 시트에 저장</button>' : '<span class="ro-note">읽기 전용 — 저장 불가(계산·민감도는 자유)</span>') +
      '<span class="sv-load">' + savedHTML() + '</span>' +
      '<button type="button" class="btn-s ghost" id="valLoadBtn">불러오기</button>' +
      (admin ? '<button type="button" class="btn-s ghost" id="valDelBtn">삭제</button>' : '') +
      '</span>';
    h += '</div>';
    return h;
  }

  /** 수익형(임대) 화면 본문 — 기존 동작 그대로 */
  function incBody(r) {
    /* 🖥 DC 전환 모드 — 임대형 KPI·현금흐름·이니셜캡 민감도는 DC 모델과 무관하므로 DC 전환 블록만 그린다 (2026-12-18) */
    var dcMode = isDcStrategy();
    var html = '';
    html += '<div class="val-main' + (dcMode ? ' dc-only' : '') + '">';
    /* 좌: 입력 — DC 전환 모드는 DC 블록 안에서 입력한다 */
    if (!dcMode) html += '<aside class="val-inputs" id="valInputs">' + inputsHTML(r) + '</aside>';
    /* 우: 결과 */
    html += '<main class="val-out">';
    html += valBarHTML();
    html += estNoteHTML();
    if (!dcMode) {
      html += '<div class="val-kpis" id="valKpis">' + kpiHTML(r) + '</div>';
      html += '<section class="val-block"><h3>연도별 현금흐름 <span>(단위: 억원)</span></h3><div class="val-table-wrap" id="valCF">' + cashflowHTML(r) + '</div></section>';
    }
    if (vaAllowed()) {
      html += vaSectionHTML(r);
      /* 호텔 전환은 오피스 uplift 근사 대신 호텔 엔진 블록을 쓴다 — 역산 매수가도 호텔 기준으로 낸다 (2026-12-15) */
      if (VA.strategy === '오피스→호텔' && window.NAI_VALSEC && window.NAI_VALSEC.calc) html += vhHTML(r);
      /* DC 전환은 오피스 uplift 근사 대신 DC 전환 사업수지 블록에서 계산한다 (2026-12-18) */
      else if (isDcStrategy()) html += vdHTML(r);
      else html += vaReverseHTML(r);
    }
    else html += vaLockedHTML();

    if (dcMode) {
      html += '<section class="val-block"><h3>가정·출처</h3><div id="valNotes">' + notesHTML() + '</div></section>';
      html += '</main></div>';
      return html;
    }

    html += '<section class="val-block"><div class="val-block-head"><h3>① 이니셜 캡 × 엑시트 캡</h3>' +
      '<span class="seg-mini" data-metric1>' +
      ['irr', 'em', 'exit'].map(function (m) {
        var lb = m === 'irr' ? 'Levered IRR' : m === 'em' ? 'EM' : '매각가';
        return '<button type="button" data-m="' + m + '" class="' + (S.metric1 === m ? 'on' : '') + '">' + lb + '</button>';
      }).join('') + '</span></div><div id="valM1">' + matrix1(r) + '</div></section>';

    html += '<section class="val-block"><div class="val-block-head"><h3>② 조달금리 × 엑시트 캡</h3>' +
      '<span class="seg-mini" data-metric2>' +
      ['irr', 'coc', 'em'].map(function (m) {
        var lb = m === 'irr' ? 'Levered IRR' : m === 'coc' ? '평균 CoC' : 'EM';
        return '<button type="button" data-m="' + m + '" class="' + (S.metric2 === m ? 'on' : '') + '">' + lb + '</button>';
      }).join('') + '</span></div><div id="valM2">' + matrix2(r) + '</div>' +
      '<p class="mt-hint">조달금리는 선·중순위 전 구간에 동일 %p를 적용합니다. 초록 셀 = 목표 IRR 이상.</p></section>';

    html += '<section class="val-block"><div class="val-block-head"><h3>③ 매입가 × 평당 임대료(NOC)</h3>' +
      '<span class="seg-mini" data-metric3>' +
      ['irr', 'coc', 'em'].map(function (m) {
        var lb = m === 'irr' ? 'Levered IRR' : m === 'coc' ? '평균 CoC' : 'EM';
        return '<button type="button" data-m="' + m + '" class="' + (S.metric3 === m ? 'on' : '') + '">' + lb + '</button>';
      }).join('') + '</span></div><div id="valM3">' + matrix3(r) + '</div>' +
      '<p class="mt-hint">행 = 매입가(기준 ±5%/칸) · 열 = 평당 월 임대료(기준 ±5%/칸). 임대료를 바꾸면 Y1 NOI·Exit 매각가가 함께 움직이고, Exit Cap 은 기준 케이스 값(Initial Cap)으로 고정됩니다. 초록 셀 = 목표 IRR 이상.</p></section>';

    html += '<section class="val-block"><div class="val-block-head"><h3>민감도 설정</h3>' +
      '<span class="seg-mini" data-step>' + [0.25, 0.5].map(function (s) {
        return '<button type="button" data-s="' + s + '" class="' + (num(S.step) === s ? 'on' : '') + '">±' + s.toFixed(2) + '%p</button>';
      }).join('') + '</span>' +
      '<span class="seg-mini" data-cells>' + [1, 2, 3].map(function (c) {
        return '<button type="button" data-c="' + c + '" class="' + (S.cells === c ? 'on' : '') + '">±' + c + '칸</button>';
      }).join('') + '</span></div></section>';

    html += '<section class="val-block"><h3>가정·출처</h3><div id="valNotes">' + notesHTML() + '</div></section>';
    html += '</main></div>';
    return html;
  }

  function agoText(ts) {
    if (!ts) return '';
    var d = Math.max(0, Date.now() - ts);
    var m = Math.round(d / 60000);
    if (m < 1) return '방금';
    if (m < 60) return m + '분 전';
    var h = Math.round(m / 60);
    if (h < 24) return h + '시간 전';
    return Math.round(h / 24) + '일 전';
  }
  function assetById(id) {
    var st = window.naiMap && window.naiMap.state;
    return (st && st.index && st.index[id]) ? st.index[id] : null;
  }
  function favChipsHTML() {
    var list = S.favs || [];
    var chips = list.map(function (o) {
      var lb = o.kind === 'preset' ? ('프리셋 · ' + (o.name || o.id)) : ('⭐ ' + (o.name || o.id));
      return '<button type="button" class="vf-chip" data-fav-open="' + esc(o.id) + '" data-fav-kind="' + esc(o.kind || 'asset') + '">' + esc(lb) + '<span class="vf-x" data-fav-del="' + esc(o.id) + '" data-fav-kinddel="' + esc(o.kind || 'asset') + '">×</span></button>';
    }).join('');
    if (!chips) chips = '<span class="vf-empty">계산기 왼쪽의 ⭐ 즐겨찾기 버튼으로 물건을 고정해 두세요.</span>';
    return chips;
  }
  function recentChipsHTML() {
    var list = S.recent || [];
    if (!list.length) return '<span class="vf-empty">지도·목록에서 물건을 클릭하면 여기에 쌓입니다.</span>';
    return list.map(function (o) {
      return '<button type="button" class="vf-chip recent" data-recent-open="' + esc(o.id) + '">' + esc(o.name || o.id) +
        '<span class="vf-time">' + esc(agoText(o.at)) + '</span></button>';
    }).join('');
  }
  function launcherHTML() {
    if (!window.NAI_VALSEC) return '';
    var keys = ['hotel', 'logistics', 'office', 'datacenter', 'golf', 'resort', 'dev_res', 'retail'];
    var label = { hotel: '🏨 호텔', logistics: '🚚 물류', office: '🏢 오피스', datacenter: '🖥 DC', golf: '⛳ 골프장', resort: '🏖 리조트', dev_res: '🏗 공동주택(RLV)', retail: '🛍 리테일' };
    return '<div class="val-launch"><span class="vl-t">섹터 계산기</span><div class="vl-chips">' +
      keys.map(function (k) { return '<button type="button" class="vl-chip' + (engineOf(S.inp) === k ? ' on' : '') + '" data-launch="' + k + '">' + label[k] + '</button>'; }).join('') +
      '<button type="button" class="vl-chip' + (isDcStrategy() ? ' on' : '') + '" data-launch="dcfeas" title="평당 매입가·MW로 DC 전환 사업수지(마진·IRR·민감도)를 계산합니다">🖥 DC 전환 수지</button>' +
      '</div><details class="val-presets-fold"><summary>물건별 렌트롤·검토 프리셋 ' + PRESETS.length + '종</summary><div class="val-presets">' + presetHTML() + '</div></details></div>';
  }

  function topHTML() {
    var dev = isDev(S.inp);
    var eng = engineOf(S.inp);
    var sec = (window.NAI_VALSEC && window.NAI_VALSEC.engine) ? window.NAI_VALSEC.engine(eng) : null;
    var title = dev ? '🏗️ 공동주택 개발형 수지 · RLV' : (sec ? (sec.label + ' ' + sec.name) : '📊 물건별 밸류에이션 · 민감도');
    var sub = dev
      ? '사업지·용적률·기부채납·분양가·공사비 → 분양수입·사업비 → 감당 가능 지가(RLV). 장부원가 대비 갭과 원가 회수 필요 분양가를 실시간 계산합니다.'
      : (sec ? sec.desc : '렌트롤·OPEX·CAPEX → 연도별 현금흐름 → IRR·EM·CoC. 이니셜 캡·엑시트 캡·구간별 금리를 바꿔 즉시 재계산합니다.');
    var curAsset = S.inp && S.inp.asset_id ? assetById(S.inp.asset_id) : null;
    var favOn = curAsset ? isFav({ kind: 'asset', id: curAsset.id }) : false;
    return '<div class="val-top"><div class="val-title"><h2>' + title + '</h2><p>' + sub + '</p>' +
      '<p class="val-assume-note">※ 아래 숫자는 <b>가정값 기반 시뮬레이션</b>입니다. 입력값(임대료·공실률·금리·캡레이트 등)을 바꾸면 결과가 즉시 바뀌며, [가정] 표기 값은 시장 가정치입니다. 특정 물건의 실제 임대료·NOI 실값과 다를 수 있습니다.</p>' +
      (curAsset ? '<p class="val-cur">🗂 선택 물건: <b>' + esc(curAsset.name) + '</b>' +
        '<button type="button" class="mini-btn" data-fav-toggle="' + esc(curAsset.id) + '">' + (favOn ? '⭐ 즐겨찾기 해제' : '⭐ 즐겨찾기') + '</button>' +
        '<button type="button" class="mini-btn" data-goto-map="' + esc(curAsset.id) + '">지도에서 보기</button></p>' : '') +
      '</div>' +
      '<div class="val-favbar">' +
      '<div class="vf-block"><span class="vf-t">⭐ 즐겨찾기</span><div class="vf-chips">' + favChipsHTML() + '</div></div>' +
      '<div class="vf-block"><span class="vf-t">🔥 최근 검토</span><div class="vf-chips">' + recentChipsHTML() + '</div></div>' +
      '</div>' + launcherHTML() + '</div>';
  }

  function renderAll() {
    var host = $('#valView');
    if (!host) return;
    var eng = engineOf(S.inp);
    var bodyHtml;
    if (isDev(S.inp)) bodyHtml = devBody();
    else if (window.NAI_VALSEC && window.NAI_VALSEC.has(eng)) bodyHtml = window.NAI_VALSEC.body(eng, S.inp);
    else bodyHtml = incBody(calc(S.inp));
    var html = '<div class="val-shell">' + topHTML() + bodyHtml + '</div>';
    host.innerHTML = html;
    bindAll();
  }

  /** 값 변경 시 결과부만 다시 그림 (입력 포커스 유지) */
  function recalcOnly() {
    if (isDev(S.inp)) { recalcDevOnly(); return; }
    if (isSector(S.inp)) {
      try { window.NAI_VALSEC.refresh(engineOf(S.inp), S.inp, $('#valView')); } catch (e) { /* noop */ }
      var tg = $('#valCalcTag');
      if (tg) tg.textContent = '기준: ' + (S.inp.name || '사용자 입력');
      return;
    }
    var r = calc(S.inp);
    var k = $('#valKpis'); if (k) k.innerHTML = kpiHTML(r);
    var cf = $('#valCF'); if (cf) cf.innerHTML = cashflowHTML(r);
    var va = $('#valVA');
    if (va) { var tmp = document.createElement('div'); tmp.innerHTML = vaSectionHTML(r); va.parentNode.replaceChild(tmp.firstChild, va); bindVA(); }
    var rv = $('#valRev');
    if (rv) { var t2 = document.createElement('div'); t2.innerHTML = vaReverseHTML(r); rv.parentNode.replaceChild(t2.firstChild, rv); bindVA(); }
    var vh = $('#valVH');
    if (vh && VA.strategy === '오피스→호텔' && window.NAI_VALSEC && window.NAI_VALSEC.calc) {
      var t3 = document.createElement('div'); t3.innerHTML = vhHTML(r);
      if (t3.firstChild) { vh.parentNode.replaceChild(t3.firstChild, vh); bindVH(); }
    }
    var vd = $('#valVD');
    if (vd && isDcStrategy()) {
      /* 입력칸 blur·change 가 재진입해도 안전하게 — 노드 자체는 유지하고 안쪽만 다시 그린다 */
      if (vd._busy) return;
      vd._busy = 1;
      try {
        var t4 = document.createElement('div'); t4.innerHTML = vdHTML(r);
        if (t4.firstChild) { vd.innerHTML = t4.firstChild.innerHTML; bindVD(); }
      } finally { vd._busy = 0; }
    }
    var m1 = $('#valM1'); if (m1) m1.innerHTML = matrix1(r);
    var m2 = $('#valM2'); if (m2) m2.innerHTML = matrix2(r);
    var m3 = $('#valM3'); if (m3) m3.innerHTML = matrix3(r);
    var tag = $('#valCalcTag');
    if (tag) {
      var p = presetById(S.presetId);
      tag.textContent = '기준: ' + (p ? p.name : '사용자 입력');
      tag.classList.toggle('modified', !!p && !sameInp(p.inp, S.inp));
    }
    syncLinkedFields();
  }

  /** 개발형: 결과부 + 토글 상태만 갱신 */
  function recalcDevOnly() {
    var d = devCalc(S.inp);
    var k = $('#valKpis'); if (k) k.innerHTML = devKpiHTML(d);
    var c = $('#valCalc'); if (c) c.innerHTML = devCalcHTML(d);
    var cmp = $('#valCmp'); if (cmp) cmp.innerHTML = devCompareHTML(d);
    var m1 = $('#valM1'); if (m1) m1.innerHTML = devMatrix1(d);
    var m2 = $('#valM2'); if (m2) m2.innerHTML = devMatrix2(d);
    var note = $('#devBookNote'); if (note) note.textContent = devBookNote();
    var lg = $('#devMLegend'); if (lg) lg.textContent = devMatrix1Legend(d);
    var mh = $('#devM1Hint'); if (mh) mh.textContent = devMatrix1Hint(d);
    var tag = $('#valCalcTag');
    if (tag) {
      var p = presetById(S.presetId);
      tag.textContent = '기준: ' + (p ? p.name : '사용자 입력');
      tag.classList.toggle('modified', !!p && !sameInp(p.inp, S.inp));
    }
    $$('[data-dev-area] button').forEach(function (b) {
      b.classList.toggle('on', Math.abs(d.area - num(b.getAttribute('data-area'))) < 1);
    });
    $$('[data-dev-far] button').forEach(function (b) {
      var v = num(b.getAttribute('data-far'));
      var other = v === 220 ? 280 : 220;
      b.classList.toggle('on', Math.abs(d.far - v) < Math.abs(d.far - other));
    });
  }

  function sameInp(a, b) {
    var skip = { target_irr: 1, name: 1, anchor: 1, asset_id: 1 };
    for (var k in a) if (Object.prototype.hasOwnProperty.call(a, k) && !skip[k] && String(a[k]) !== String(b[k])) return false;
    return true;
  }

  /** 매입가 ↔ 이니셜 캡 연동 필드 표시 갱신 */
  function syncLinkedFields() {
    var r = calc(S.inp);
    var pc = $('#v-price_eok'), cc = $('#v-entry_cap');
    if (S.inp.anchor === 'cap') {
      S.inp.price_eok = Math.round(r.price * 10) / 10;
      if (pc && document.activeElement !== pc) pc.value = S.inp.price_eok;
    } else {
      S.inp.entry_cap = Math.round(r.entryCap * 10000) / 100;
      if (cc && document.activeElement !== cc) cc.value = S.inp.entry_cap.toFixed(2);
    }
  }

  /* ═════════════════════════════ 이벤트 ════════════════════════════════ */
  /** 수익형 입력 바인딩 (기존 동작 그대로) */
  function bindIncomeInputs() {
    var inputs = $('#valInputs');
    if (!inputs) return;
    inputs.addEventListener('input', function (e) {
      var el = e.target;
      var k = el.getAttribute('data-k');
      if (!k) return;
      if (k === 'rent_mode') {
        S.inp.rent_mode = el.value;
        renderAll();
        return;
      }
      if (k === 'sector') {
        var secSel = el.value;
        S.inp.sector = secSel;
        /* 호텔·DC 로 바꾸면 섹터 엔진으로 갈아끼운다 (2026-12-15) */
        if (switchSector(secSel)) { renderAll(); return; }
      }
      else if (el.type === 'text') S.inp[k] = el.value;
      else S.inp[k] = el.value === '' ? '' : num(el.value);
      if (k === 'price_eok') S.inp.anchor = 'price';
      if (k === 'entry_cap') S.inp.anchor = 'cap';
      recalcOnly();
    });
    inputs.addEventListener('change', function (e) {
      var k = e.target.getAttribute('data-k');
      if (k === 'rent_mode') { S.inp.rent_mode = e.target.value; renderAll(); }
      if (k === 'hold_years') { recalcOnly(); }
    });
  }

  /** 개발형 입력 바인딩 — 슬라이더·숫자 입력을 짝지어 동기화 */
  function bindDevInputs() {
    var inputs = $('#valInputs');
    if (!inputs) return;
    inputs.addEventListener('input', function (e) {
      var el = e.target;
      var k = el.getAttribute('data-k');
      if (!k) return;
      if (el.value === '') return;                       // 입력 중 빈칸은 무시
      S.inp[k] = num(el.value);
      $$('[data-k="' + k + '"]', inputs).forEach(function (x) {
        if (x !== el && x.value !== el.value) x.value = el.value;
      });
      recalcDevOnly();
    });
    $$('[data-dev-area] button', inputs).forEach(function (b) {
      b.addEventListener('click', function () {
        S.inp.area_py = num(b.getAttribute('data-area'));
        renderAll();
      });
    });
    $$('[data-dev-far] button', inputs).forEach(function (b) {
      b.addEventListener('click', function () {
        S.inp.far_pct = num(b.getAttribute('data-far'));
        renderAll();
      });
    });
  }

  /** 밸류애드 슬라이더·숫자·프리셋 바인딩 */
  function bindVA() {
    var host = $('#valView');
    if (!host || !$('#valVA')) return;
    $$('[data-va]', host).forEach(function (el) {
      if (el._vaBound) return;
      el._vaBound = 1;
      el.addEventListener('change', function () {
        var k = el.getAttribute('data-va');
        if (k === 'capexPerPy') {
          /* 평당 공사비 → 총 CAPEX(억) = 연면적 × 단가 (2026-12-15: 공사비 가정을 단가로도 받는다) */
          VA.capex = Math.round(num(el.value) * num(S.inp.area_py) / 1e4 * 10) / 10;
        } else {
          VA[k] = num(el.value);
        }
        var rg = $('[data-va-range="' + k + '"]', host);
        if (rg) rg.value = (k === 'capexPerPy') ? (Math.round(VA.capex * 1e4 / Math.max(1, num(S.inp.area_py))) || 0) : VA[k];
        recalcOnly();
      });
    });
    $$('[data-va-range]', host).forEach(function (el) {
      if (el._vaBound) return;
      el._vaBound = 1;
      el.addEventListener('input', function () {
        var k = el.getAttribute('data-va-range');
        if (k === 'capexPerPy') {
          VA.capex = Math.round(num(el.value) * num(S.inp.area_py) / 1e4 * 10) / 10;
          var nm0 = $('[data-va="' + k + '"]', host);
          if (nm0) nm0.value = num(el.value);
          recalcOnly();
          return;
        }
        VA[k] = num(el.value);
        var nm = $('[data-va="' + k + '"]', host);
        if (nm) nm.value = VA[k];
        recalcOnly();
      });
    });
    $$('[data-va-preset]', host).forEach(function (el) {
      if (el._vaBound) return;
      el._vaBound = 1;
      el.addEventListener('click', function () {
        var name = el.getAttribute('data-va-preset');
        var sets = {
          '경량 CAPEX': { uplift: 3, vacancy: 2, capex: 20, exitCap: 0, growth: 0 },
          '표준 리포지셔닝': { uplift: 8, vacancy: 3, capex: 80, exitCap: -0.25, growth: 0.5 },
          '적극 리모델링': { uplift: 15, vacancy: 5, capex: 200, exitCap: -0.5, growth: 1 }
        };
        var st = sets[name];
        if (!st) return;
        for (var k in st) if (Object.prototype.hasOwnProperty.call(st, k)) VA[k] = st[k];
        renderAll();
        toast('밸류애드 프리셋 「' + name + '」을 적용했습니다.');
      });
    });
    $$('[data-va-grp]', host).forEach(function (el) {
      if (el._vaBound) return;
      el._vaBound = 1;
      el.addEventListener('click', function () {
        var g = el.getAttribute('data-va-grp');
        var first = Object.keys(VA_STRAT).filter(function (k) { return VA_STRAT[k].group === g; })[0];
        if (first) { vaApplyStrategy(first); renderAll(); }
      });
    });
    $$('[data-va-prof]', host).forEach(function (el) {
      if (el._vaBound) return;
      el._vaBound = 1;
      el.addEventListener('click', function () {
        var k = el.getAttribute('data-va-prof');
        if (!VA_PROFILE[k]) return;
        VA.targetIrr = VA_PROFILE[k].irr;
        renderAll();
        toast('목표 IRR ' + VA_PROFILE[k].irr + '%（' + k + '） 기준으로 역산했습니다.');
      });
    });
    $$('[data-va-strat]', host).forEach(function (el) {
      if (el._vaBound) return;
      el._vaBound = 1;
      el.addEventListener('click', function () {
        var nm = el.getAttribute('data-va-strat');
        if (!vaApplyStrategy(nm)) return;
        renderAll();
        toast('밸류애드 전략 「' + nm + '」 기본값을 적용했습니다.');
      });
    });
    var rst = $('#vaReset', host);
    if (rst && !rst._vaBound) {
      rst._vaBound = 1;
      rst.addEventListener('click', function () {
        VA.uplift = 0; VA.vacancy = 0; VA.capex = 0; VA.exitCap = 0; VA.growth = 0; VA.strategy = '';
        renderAll();
      });
    }
  }

  function bindAll() {
    var host = $('#valView');
    if (!host) return;

    $$('.vp-btn', host).forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-preset');
        var p = presetById(id);
        if (!p) return;
        S.presetId = id;
        S.inp = normalizeInp(clone(p.inp));
        S.inp.anchor = 'price';
        renderAll();
        toast(p.name + ' 프리셋을 불러왔습니다.');
      });
    });

    bindVA();
    if (VA.strategy === '오피스→호텔') bindVH();
    if (isDcStrategy()) bindVD();
    if (isDev(S.inp)) bindDevInputs();
    else if (isSector(S.inp)) {
      if (window.NAI_VALSEC) window.NAI_VALSEC.bind(host, function () { return S.inp; }, function () { recalcOnly(); });
    } else bindIncomeInputs();

    /* ── 섹터 계산기 띄우기 / 즐겨찾기 / 최근 검토 ── */
    $$('[data-launch]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-launch');
        loadPrefs();
        if (k === 'dcfeas') {
          if (isDev(S.inp) || isSector(S.inp)) S.inp = dcIncomeInp(S.inp.name || 'DC 전환 검토', S.inp.asset_id || '', 0);
          VA.strategy = '오피스→데이터센터';
          VA.uplift = 150; VA.vacancy = 0; VA.exitCap = 0.5; VA.growth = 1.5; VA.capex = 0;
          VD = null;
          renderAll();
          toast('🖥 DC 전환 사업수지 블록을 열었습니다 — 평당 매입가·MW를 바꾸면 바로 다시 계산됩니다.');
          return;
        }
        if (k === 'dev_res') {
          S.presetId = '';
          S.inp = normalizeInp({ mode: 'dev_res', name: '공동주택 개발 검토' });
          toast('🏗 공동주택 개발형(RLV) 계산기를 열었습니다.');
        } else if (window.NAI_VALSEC && window.NAI_VALSEC.has(k)) {
          S.presetId = '';
          S.inp = window.NAI_VALSEC.defaults(k, null);
          toast(window.NAI_VALSEC.engine(k).name + ' 계산기를 열었습니다.');
        } else {
          var secKey = (k === 'logistics' || k === 'office' || k === 'retail') ? k : 'office';
          S.presetId = '';
          S.inp = normalizeInp({
            mode: 'income', name: secKey === 'logistics' ? '물류센터' : (secKey === 'retail' ? '리테일' : '오피스'),
            sector: secKey, area_py: 10000, hold_years: 5, anchor: 'price', price_eok: 1000, entry_cap: 0,
            acq_cost_pct: secKey === 'logistics' ? 4.6 : 6.4, exit_cost_pct: 0.5,
            exit_cap_pct: secKey === 'office' ? 4.5 : 5.5, rent_mode: 'pyeong', rent_annual: 0,
            rent_per_py_month: secKey === 'office' ? 95000 : 35000, rf_months: 2, other_income: 0,
            vacancy_pct: 3, rent_growth_pct: 2, opex: 0, opex_growth_pct: 2, other_cost: 0,
            capex_initial: 0, capex_annual: 0, exit_capex: 0, add_noi: 0, add_noi_start: 2,
            ltv_senior: 60, ltv_mezz: 0, deposit_eok: 0, s_rate1: 5.2, s_rate2: 4.8, s_rate3: 4.5,
            m_rate1: 6.7, m_rate2: 6.2, m_rate3: 5.8, target_irr: 10
          });
        }
        renderAll();
      });
    });
    $$('[data-fav-toggle]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-fav-toggle');
        var a = assetById(id);
        if (!a) return;
        toggleFav({ kind: 'asset', id: a.id, name: a.name });
        renderAll();
        toast(isFav({ kind: 'asset', id: a.id }) ? '⭐ 즐겨찾기에 담았습니다.' : '즐겨찾기에서 뺐습니다.');
      });
    });
    var favBtn = $('#valFavBtn', host);
    if (favBtn) favBtn.addEventListener('click', function () {
      var id = S.inp && S.inp.asset_id;
      var a = id ? assetById(id) : null;
      if (!a && !S.inp.engine) { toast('물건을 먼저 고르세요.', true); return; }
      var o = a ? { kind: 'asset', id: a.id, name: a.name } : { kind: 'engine', id: S.inp.engine, name: (window.NAI_VALSEC ? window.NAI_VALSEC.engine(S.inp.engine).name : S.inp.engine) };
      toggleFav(o);
      renderAll();
    });
    $$('[data-fav-open]', host).forEach(function (b) {
      b.addEventListener('click', function (ev) {
        if (ev.target.closest('[data-fav-del]')) return;
        var id = b.getAttribute('data-fav-open');
        var kind = b.getAttribute('data-fav-kind') || 'asset';
        loadPrefs();
        if (kind === 'preset') {
          var p = presetById(id);
          if (p) { S.presetId = p.id; S.inp = normalizeInp(clone(p.inp)); renderAll(); }
          return;
        }
        var a = assetById(id);
        if (a) { openForAsset(a); return; }
        if (kind === 'engine' && window.NAI_VALSEC && window.NAI_VALSEC.has(id)) {
          S.presetId = ''; S.inp = window.NAI_VALSEC.defaults(id, null); renderAll();
        }
      });
    });
    $$('[data-fav-del]', host).forEach(function (x) {
      x.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var id = x.getAttribute('data-fav-del');
        var kind = x.getAttribute('data-fav-kinddel') || 'asset';
        toggleFav({ kind: kind, id: id });
        renderAll();
      });
    });
    $$('[data-recent-open]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        var a = assetById(b.getAttribute('data-recent-open'));
        if (a) openForAsset(a); else toast('해당 물건을 찾을 수 없습니다.', true);
      });
    });
    $$('[data-goto-map]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-goto-map');
        if (window.naiShowView) window.naiShowView('map');
        if (window.naiMap && window.naiMap.select) window.naiMap.select(id);
      });
    });

    $$('[data-metric1] button', host).forEach(function (b) {
      b.addEventListener('click', function () {
        S.metric1 = b.getAttribute('data-m');
        $$('[data-metric1] button', host).forEach(function (x) { x.classList.toggle('on', x === b); });
        var r = calc(S.inp); $('#valM1').innerHTML = matrix1(r);
      });
    });
    $$('[data-metric2] button', host).forEach(function (b) {
      b.addEventListener('click', function () {
        S.metric2 = b.getAttribute('data-m');
        $$('[data-metric2] button', host).forEach(function (x) { x.classList.toggle('on', x === b); });
        var r = calc(S.inp); $('#valM2').innerHTML = matrix2(r);
      });
    });
    $$('[data-metric3] button', host).forEach(function (b) {
      b.addEventListener('click', function () {
        S.metric3 = b.getAttribute('data-m');
        $$('[data-metric3] button', host).forEach(function (x) { x.classList.toggle('on', x === b); });
        var r3 = calc(S.inp); $('#valM3').innerHTML = matrix3(r3);
      });
    });
    $$('[data-step] button', host).forEach(function (b) {
      b.addEventListener('click', function () {
        S.step = num(b.getAttribute('data-s'), 0.25);
        $$('[data-step] button', host).forEach(function (x) { x.classList.toggle('on', x === b); });
        var r = calc(S.inp); $('#valM1').innerHTML = matrix1(r); $('#valM2').innerHTML = matrix2(r);
      });
    });
    $$('[data-cells] button', host).forEach(function (b) {
      b.addEventListener('click', function () {
        S.cells = Math.round(num(b.getAttribute('data-c'), 2));
        $$('[data-cells] button', host).forEach(function (x) { x.classList.toggle('on', x === b); });
        var r = calc(S.inp); $('#valM1').innerHTML = matrix1(r); $('#valM2').innerHTML = matrix2(r);
        var m3 = $('#valM3'); if (m3) m3.innerHTML = matrix3(r);
      });
    });

    var saveBtn = $('#valSaveBtn');
    if (saveBtn) saveBtn.addEventListener('click', saveScenario);
    var loadBtn = $('#valLoadBtn');
    if (loadBtn) loadBtn.addEventListener('click', loadScenario);
    var delBtn = $('#valDelBtn');
    if (delBtn) delBtn.addEventListener('click', deleteScenario);
  }

  /* ═════════════════════════ 구글 시트 저장/불러오기 ═══════════════════ */
  function token() {
    try { return localStorage.getItem((CFG.STORAGE_PREFIX || 'nai-map') + ':token:v1') || ''; } catch (e) { return ''; }
  }
  function apiGet(qs) {
    if (!SYNC_URL) return Promise.reject(new Error('no_sync'));
    return fetch(SYNC_URL + (SYNC_URL.indexOf('?') < 0 ? '?' : '&') + qs + '&token=' + encodeURIComponent(token()), { cache: 'no-store' })
      .then(function (r) { return r.json(); });
  }
  function apiPost(body) {
    if (!SYNC_URL) return Promise.reject(new Error('no_sync'));
    body.token = token();
    return fetch(SYNC_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body)
    }).then(function (r) { return r.json(); });
  }

  function loadSaved(force) {
    if (S.savedLoaded && !force) return Promise.resolve();
    return apiGet('type=valuations').then(function (j) {
      if (j && j.ok && Array.isArray(j.valuations)) {
        S.saved = j.valuations.map(function (v) {
          var payload = {};
          try { payload = JSON.parse(v.payload || '{}'); } catch (e) { payload = {}; }
          return { id: v.id, name: v.name || v.id, payload: payload, updated_at: v.updated_at, note: v.note };
        });
        S.savedLoaded = true;
      }
    }).catch(function () { /* 조용히 무시 — 시트 미배포 상태에서도 계산은 동작 */ });
  }

  function saveScenario() {
    if (S.role !== 'admin') { toast('저장은 관리자만 가능합니다.', true); return; }
    var host = $('#valView');
    var nameEl = $('#valSaveName');
    var name = (nameEl && nameEl.value.trim()) || (S.inp.name + ' ' + new Date().toISOString().slice(5, 10));
    var payload = clone(S.inp);
    if (isDev(S.inp)) {
      var dv = devCalc(S.inp);
      payload._metric = {
        rlv: Math.round(dv.rlv), rlvPerPy: Math.round(dv.rlvPerPy), units: Math.round(dv.units),
        revenue: Math.round(dv.revenue), needPrice: Math.round(dv.needPrice), gap: Math.round(dv.gap),
        far: dv.far, donation: dv.don, salePrice: dv.sp, book: dv.book
      };
    } else {
      var r = calc(S.inp);
      payload._metric = {
        irr: Math.round(r.levIrr * 10000) / 100, coc: Math.round(r.avgCoc * 10000) / 100,
        em: Math.round(r.em * 100) / 100, price: Math.round(r.price * 10) / 10,
        entryCap: Math.round(r.entryCap * 10000) / 100, exitValue: Math.round(r.exitValue)
      };
    }
    var rec = {
      id: 'val-' + Date.now().toString(36),
      name: name,
      asset_id: S.inp.asset_id || '',
      sector: S.inp.sector || '',
      area_py: String(num(S.inp.area_py)),
      payload: JSON.stringify(payload),
      updated_at: new Date().toISOString().slice(0, 10),
      note: name
    };
    apiPost({ action: 'upsert', type: 'valuations', valuations: [rec] }).then(function (j) {
      if (j && j.ok) {
        S.saved.push({ id: rec.id, name: rec.name, payload: payload, updated_at: rec.updated_at });
        var wrap = host.querySelector ? host.querySelector('.sv-load') : null;
        if (wrap) wrap.innerHTML = savedHTML();
        toast(name + ' — 시트에 저장했습니다.');
      } else {
        toast('저장 실패: ' + (j && j.error ? j.error : '알 수 없는 오류'), true);
      }
    }).catch(function () { toast('저장 실패(네트워크)', true); });
  }

  function loadScenario() {
    var sel = $('#valSavedSel');
    var id = sel && sel.value;
    if (!id) { toast('불러올 시나리오를 선택하세요.', true); return; }
    var hit = null;
    for (var i = 0; i < S.saved.length; i++) if (S.saved[i].id === id) hit = S.saved[i];
    if (!hit) return;
    S.inp = normalizeInp(clone(hit.payload));
    S.inp.anchor = 'price';
    S.presetId = '';
    renderAll();
    toast(hit.name + ' — 불러왔습니다.');
  }

  function deleteScenario() {
    if (S.role !== 'admin') { toast('삭제는 관리자만 가능합니다.', true); return; }
    var sel = $('#valSavedSel');
    var id = sel && sel.value;
    if (!id) { toast('삭제할 시나리오를 선택하세요.', true); return; }
    if (!window.confirm('선택한 시나리오를 비공개 시트(valuations)에서 삭제할까요?')) return;
    apiPost({ action: 'delete', type: 'valuations', id: id }).then(function (j) {
      if (j && j.ok) {
        S.saved = S.saved.filter(function (s) { return s.id !== id; });
        var wrap = sel.closest('.sv-load');
        if (wrap) wrap.innerHTML = savedHTML();
        toast('삭제했습니다.');
      } else toast('삭제 실패: ' + (j && j.error ? j.error : '알 수 없는 오류'), true);
    }).catch(function () { toast('삭제 실패(네트워크)', true); });
  }

  /* ═════════════════════════════ 외부 인터페이스 ═══════════════════════ */
  function readRole() {
    var st = window.naiMap && window.naiMap.state;
    S.role = (st && st.role) ? st.role : 'readonly';
  }

  function showView() {
    if (window.naiShowView) window.naiShowView('valuation');
  }

  /** 경·공매 물건인지·최저입찰가(억) — 시트 facts 기반 */
  function aucMinBid(a) {
    var auc = false;
    var minBid = 0;
    var facts = (a && a.facts) || [];
    for (var i = 0; i < facts.length; i++) {
      var lb = String(facts[i].label || '');
      if (lb === '경매구분') auc = true;
      if (lb.indexOf('최저입찰가') === 0) {
        auc = true;
        var m = String(facts[i].value || '').match(/([\d,]+(?:\.\d+)?)\s*억/);
        if (m) minBid = num(String(m[1]).replace(/,/g, ''));
      }
    }
    if (!auc && a && (/^auc-/i.test(String(a.id || '')) || a.status_group === '경·공매')) auc = true;
    return { auction: auc, minBid: minBid };
  }

  /* ═══════════ 물건 값 읽기 — 면적·매입가 (2026-12-15 보강) ═══════════
     리츠 공시(K-REITS)·경공매 물건은 규모가 '연면적 32,718㎡'처럼 ㎡로만 들어옵니다.
     '평'이 없으면 ㎡를 평으로 환산해 area_py 를 채웁니다(1평 = 3.305785㎡).
     값은 ① scale_info ② facts['연면적'] ③ 공시 원문(§DISC) 순으로 찾습니다. */
  var PY_PER_SQM = 3.305785;

  /** 물건 facts → {라벨: 값} 맵 (§DISC 공시 원문의 kv 도 펼쳐 넣는다) */
  function assetFactsMap(a) {
    var m = {};
    ((a && a.facts) || []).forEach(function (f) {
      if (!f || !f.label) return;
      var lb = String(f.label);
      if (!m[lb]) m[lb] = String(f.value == null ? '' : f.value);
      if (lb === '§DISC') {
        try {
          var d = JSON.parse(String(f.value || ''));
          (d && d.kv ? d.kv : []).forEach(function (kv) {
            if (kv && kv[0] && !m[String(kv[0])]) m[String(kv[0])] = String(kv[1] == null ? '' : kv[1]);
          });
        } catch (e) { /* 공시 원문이 JSON 이 아니면 무시 */ }
      }
    });
    return m;
  }

  /** ㎡ → 평 (소수 1자리) */
  function sqmToPy(sqm) { return Math.round(num(sqm) / PY_PER_SQM * 10) / 10; }

  /** 문자열에서 면적(평) — '평' 우선, 없으면 ㎡·m²·제곱미터를 평으로 환산 */
  function areaPyFromText(s) {
    var t = String(s == null ? '' : s);
    var m = t.match(/([\d,]+(?:\.\d+)?)\s*평/);
    if (m) { var py = num(String(m[1]).replace(/,/g, '')); if (py > 0) return py; }
    m = t.match(/([\d,]+(?:\.\d+)?)\s*(?:㎡|m2|m²|제곱미터)/i);
    if (m) { var sq = num(String(m[1]).replace(/,/g, '')); if (sq > 0) return sqmToPy(sq); }
    return 0;
  }

  /** 물건의 연면적(평) — '평'이 없으면 ㎡ 환산 */
  function assetAreaPy(a) {
    if (!a) return 0;
    var v = areaPyFromText(a.scale_info);
    if (v > 0) return v;
    var fm = assetFactsMap(a);
    v = areaPyFromText(fm['연면적'] || fm['건물연면적'] || fm['전용면적'] || '');
    if (v > 0) return v;
    v = areaPyFromText(fm['규모'] || '');
    return v > 0 ? v : 0;
  }

  /** '2,513억' · '1조 2,700억' · '900억' → 억원 숫자 */
  function eokAmount(s) {
    var t = String(s == null ? '' : s).replace(/\s/g, '');
    var jo = t.match(/([\d,]+(?:\.\d+)?)조/);
    var eok = t.match(/([\d,]+(?:\.\d+)?)억/);
    var v = 0;
    if (jo) v += num(String(jo[1]).replace(/,/g, '')) * 10000;
    if (eok) v += num(String(eok[1]).replace(/,/g, ''));
    return v;
  }

  /* 가격 라벨 — 이 라벨에 직접 붙은 금액만 매입가로 인정한다.
     ('공사비 약 147억' · '총사업비 1조1,000억' 같은 다른 항목을 매입가로 오인하지 않도록) */
  var PRICE_LABEL_RE = /(?:매입가|매입\s*금액|매입원가|매입|매각가|희망\s*매각가|매각\s*희망가|매각|분양가|제안가|매수\s*제안가|인수가|우선협상\s*가|가격)\s*[:：]?\s*(?:약\s*)?((?:[\d,]+(?:\.\d+)?\s*조\s*)?(?:[\d,]+(?:\.\d+)?\s*억)?)/;
  var PRICE_FACT_KEYS = ['매입가', '매입금액', '총매입가', '총투자비', '매각가', '희망매각가', '분양가', '제안가', '가격'];

  /** 물건의 매입가(억) — ① price_info 라벨 금액 ② facts ③ 라벨 없는 금액(5조 미만) */
  function assetPriceEok(a) {
    if (!a) return 0;
    var s = String(a.price_info || '');
    var m = s.match(PRICE_LABEL_RE);
    if (m && m[1]) {
      var v = eokAmount(m[1]);
      if (v > 0) return v;
    }
    var fm = assetFactsMap(a);
    for (var i = 0; i < PRICE_FACT_KEYS.length; i++) {
      var k = PRICE_FACT_KEYS[i];
      if (!fm[k]) continue;
      var fv = eokAmount(fm[k]);
      if (fv > 0) return fv;
    }
    /* ③ 라벨이 없어도 금액으로 시작하는 문장('9 0억원', '1조2,700억원(선매매 약정)')은 매입가로 본다.
       5조 이상은 프로젝트 총사업비(예: DC 120조원)로 보고 매입가로 쓰지 않는다. */
    var lead = s.replace(/^\s+/, '').match(/^(?:약\s*)?(?:[\d,]+(?:\.\d+)?\s*조\s*)?(?:[\d,]+(?:\.\d+)?\s*억)/);
    if (lead) {
      var lv = eokAmount(lead[0]);
      if (lv > 0 && lv < 50000) return lv;
    }
    if (/매입|매각|인수/.test(s)) {
      /* 키워드 바로 뒤(숫자 10자 이내)에 붙은 금액만 — '매입가 미공개 / 총사업비 1조1,000억' 을 잡지 않도록 */
      var near = s.match(/(?:매입가?|매각가?|인수가?)[^0-9]{0,10}(?:약\s*)?((?:[\d,]+(?:\.\d+)?\s*조\s*)?[\d,]+(?:\.\d+)?\s*억)/);
      if (near) {
        var bv = eokAmount(near[1]);
        if (bv > 0 && bv < 50000) return bv;
      }
    }
    return 0;
  }

  /* ── 권역 시장값 (딜브릿지 리서치 Market Data 261029 → market_dash_2026q3.js) ──
     openForAsset 이 물건을 열 때 '추정 NOC'의 근거로 쓰는 값입니다.
     평당 임대료·관리비는 천원/평·월 → 원/평·월로 환산해 씁니다. */
  var MKT_OFFICE_FALLBACK = {
    CBD: { rent: 118110, vac: 6.8, cap: 4.2, mgmt: 46700 },
    GBD: { rent: 118660, vac: 3.5, cap: 4.1, mgmt: 42110 },
    YBD: { rent: 99490, vac: 2.8, cap: 4.2, mgmt: 41650 },
    BBD: { rent: 89700, vac: 3.7, cap: 4.2, mgmt: 33000 },
    Others: { rent: 72030, vac: 13.3, cap: 4.4, mgmt: 34840 },
    '서울 전체': { rent: 103380, vac: 6.9, cap: 4.2, mgmt: 41440 }
  };
  function mktOfficeByRegion() {
    var d = window.OAAB_MKT_DASH && window.OAAB_MKT_DASH.sectors ? window.OAAB_MKT_DASH.sectors.office : null;
    var out = {}, asOf = '';
    Object.keys(MKT_OFFICE_FALLBACK).forEach(function (k) { out[k] = { rent: MKT_OFFICE_FALLBACK[k].rent, vac: MKT_OFFICE_FALLBACK[k].vac, cap: MKT_OFFICE_FALLBACK[k].cap, mgmt: MKT_OFFICE_FALLBACK[k].mgmt }; });
    if (!d || !d.series) return { byRegion: out, asOf: asOf, src: '권역 시장값(기본 표)' };
    d.series.forEach(function (sr) {
      if (!sr.keys || !sr.values) return;
      sr.keys.forEach(function (rg, i) {
        var arr = sr.values[i] || [], v = null;
        for (var j = arr.length - 1; j >= 0; j--) {
          if (arr[j] !== null && arr[j] !== undefined && isFinite(arr[j])) { v = arr[j]; break; }
        }
        if (v === null || !out[rg]) return;
        if (sr.key === 'rent') out[rg].rent = Math.round(v * 1000);
        else if (sr.key === 'mgmt') out[rg].mgmt = Math.round(v * 1000);
        else if (sr.key === 'vac') out[rg].vac = v;
        else if (sr.key === 'cap') out[rg].cap = v;
        if (!asOf && sr.asOf) asOf = String(sr.asOf).slice(0, 7);
      });
    });
    return { byRegion: out, asOf: asOf, src: '딜브릿지 리서치 Market Data 261029 (market_dash_2026q3.js)' };
  }
  /** 물건 → 오피스 권역 (CBD·GBD·YBD·BBD·Others) */
  function officeRegionOf(a) {
    var txt = String((a && a.region) || '') + ' ' + String((a && a.address) || '') + ' ' + String((a && a.name) || '');
    var m = txt.match(/\b(CBD|GBD|YBD|BBD)\b/i);
    if (m) return m[1].toUpperCase();
    if (/중구|종로구|다동|을지로|명동|광화문|시청/.test(txt)) return 'CBD';
    if (/강남구|서초구|역삼|삼성동|테헤란|선릉/.test(txt)) return 'GBD';
    if (/영등포구|여의도|마포구/.test(txt)) return 'YBD';
    if (/분당|판교|성남|정자동/.test(txt)) return 'BBD';
    return 'Others';
  }
  /** 오피스 추정 NOC — 권역 시장 임대료·공실률 + 자기부담 OPEX율 */
  var OFFICE_OPEX_PCT = 12;   // 관리비 상계 후 자기부담 PM·FM·수선·보험·제세 (% of 명목임대료) [가정]
  function marketOfficeEstimate(a, areaPy) {
    var mk = mktOfficeByRegion();
    var rg = officeRegionOf(a);
    var v = mk.byRegion[rg] || mk.byRegion['서울 전체'];
    var rent = v.rent;
    var nomRent = areaPy * rent * 12 / 1e8;             // 명목 임대수입(억/년)
    var opex = Math.round(nomRent * OFFICE_OPEX_PCT / 100 * 10) / 10;
    return {
      region: rg, rent: rent, vac: v.vac, cap: v.cap, mgmt: v.mgmt,
      opex: opex, opexPct: OFFICE_OPEX_PCT, asOf: mk.asOf, src: mk.src,
      nomRent: Math.round(nomRent * 10) / 10
    };
  }
  /** 호텔 시장값 (서울 OCC·ADR — 호텔업 운영현황) */
  function mktHotel() {
    var d = window.OAAB_MKT_DASH && window.OAAB_MKT_DASH.sectors ? window.OAAB_MKT_DASH.sectors.hotel : null;
    var o = { occ: 78.6, adr: 200000, asOf: '2024', src: '호텔업 운영현황(한국호텔업협회) 2024' };
    if (!d || !d.series) return o;
    d.series.forEach(function (sr) {
      var arr = (sr.values && sr.values[0]) || [], v = null;
      for (var j = arr.length - 1; j >= 0; j--) { if (arr[j] !== null && arr[j] !== undefined && isFinite(arr[j])) { v = arr[j]; break; } }
      if (v === null) return;
      if (sr.key === 'occ') o.occ = Math.round(v * 10) / 10;
      if (sr.key === 'adr') o.adr = Math.round(v / 1000) * 1000;
      if (sr.labels) o.asOf = sr.labels[sr.labels.length - 1] || o.asOf;
    });
    return o;
  }

  function openForAsset(a) {
    if (!a) return;
    var au = aucMinBid(a);
    var eng = engineForAsset(a);
    S.assetRef = { id: a.id, name: a.name, address: a.address, region: a.region, scale_info: a.scale_info, price_info: a.price_info, sector: a.sector };
    loadPrefs();
    S.estNote = null;          // 물건을 열 때마다 추정 안내는 새로 판단 (프리셋·섹터 엔진은 원문·엔진 기준)
    VH = null; VH_METRIC = 'coc';   // 호텔 컨버전 입력도 물건 단위로 초기화 (2026-12-15)
    VD = null;                       // DC 전환 사업수지 입력도 물건 단위로 초기화 (2026-12-18)

    /* 섹터 엔진 (호텔·골프·리조트·DC) */
    if (window.NAI_VALSEC && window.NAI_VALSEC.has(eng)) {
      S.presetId = '';
      S.inp = window.NAI_VALSEC.defaults(eng, a);
      S.inp.asset_id = a.id;
      S.inp.name = a.name || S.inp.name;
      var pr = assetPriceEok(a);
      if (au.minBid) pr = au.minBid;
      if (pr > 0) S.inp.price_eok = pr;
      pushRecent(a, eng);
      showView();
      renderAll();
      toast('🎯 ' + (window.NAI_VALSEC.engine(eng).name) + '으로 열었습니다. 시장 가정치는 자료에 맞게 보정하세요.');
      return;
    }

    /* 공동주택 개발형(RLV) — 토지·개발부지 */
    if (eng === 'dev_res') {
      /* 이 물건에 원문 수지 프리셋(케이카 오산)이 있으면 그 기준을 그대로 쓴다 */
      var dp = null;
      for (var di = 0; di < PRESETS.length; di++) {
        if (PRESETS[di].mode === 'dev_res' && PRESETS[di].asset_ids && PRESETS[di].asset_ids.indexOf(a.id) >= 0) { dp = PRESETS[di]; break; }
      }
      S.presetId = dp ? dp.id : '';
      var base = dp ? clone(dp.inp) : clone(DEV_DEFAULTS);
      base.mode = 'dev_res';
      base.name = a.name || base.name || '개발부지';
      base.asset_id = a.id;
      if (!dp) {
        var ar = assetAreaPy(a);
        if (ar) base.area_py = Math.round(ar);
        /* 가격 미상 물건에 케이카 오산 장부원가(463.7억)가 붙지 않도록 0 = 미입력으로 둔다 */
        var pe = assetPriceEok(a);
        base.book_eok = pe > 0 ? pe : 0;
      }
      S.inp = normalizeInp(base);
      pushRecent(a, 'dev_res');
      showView();
      renderAll();
      toast('🏗 공동주택 개발형(RLV)으로 열었습니다 — 사업지 면적·용적률·분양가를 확인하세요.');
      return;
    }

    var p = null;
    for (var i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].asset_ids && PRESETS[i].asset_ids.indexOf(a.id) >= 0) { p = PRESETS[i]; break; }
    }
    if (p) {
      S.presetId = p.id;
      S.inp = normalizeInp(clone(p.inp));
      S.inp.asset_id = a.id;
      S.inp.name = a.name || S.inp.name;
    } else {
      /* 면적: '평' 우선, 없으면 ㎡ → 평 환산 (리츠 공시 '연면적 32,718㎡' 등) */
      var area = assetAreaPy(a);
      var areaSqm = 0;
      var am = String(a.scale_info || '').match(/([\d,]+(?:\.\d+)?)\s*(?:㎡|m2|m²|제곱미터)/i);
      if (am) areaSqm = num(String(am[1]).replace(/,/g, ''));
      else if (area > 0) areaSqm = Math.round(area * PY_PER_SQM);
      /* 매입가: price_info 라벨 금액 · facts · 경공매 최저입찰가 */
      var price = assetPriceEok(a);
      if (au.minBid) price = au.minBid;   // 경·공매는 최저입찰가를 매입가로 자동 세팅
      var sec = (a.sector === 'office' || a.sector === 'logistics' || a.sector === 'datacenter' || a.sector === 'hotel') ? a.sector : 'office';
      var est = (sec === 'office' && area > 0) ? marketOfficeEstimate(a, area) : null;
      S.presetId = '';
      S.inp = {
        /* 면적·매입가를 임의 기본값(10,000평·1,000억)으로 채우지 않습니다 (2026-12-10).
           물건에서 못 읽으면 0(미입력)으로 두고, 화면에서 직접 넣게 합니다. */
        name: a.name || '물건', sector: sec, area_py: area || 0, hold_years: 5,
        anchor: 'price', price_eok: price || 0, entry_cap: 0, acq_cost_pct: sec === 'logistics' ? 4.6 : 6.4,
        exit_cost_pct: 0.5,
        exit_cap_pct: est ? est.cap : (sec === 'office' ? 4.5 : 5.5),
        rent_mode: 'pyeong', rent_annual: 0,
        rent_per_py_month: est ? est.rent : (sec === 'office' ? 95000 : 45000),
        rf_months: est ? 1.0 : 2.0,
        other_income: 0,
        vacancy_pct: est ? est.vac : 3,
        rent_growth_pct: 2.0,
        opex: est ? est.opex : 0,
        opex_growth_pct: 2.0, other_cost: 0,
        capex_initial: 0, capex_annual: 0, exit_capex: 0,
        add_noi: 0, add_noi_start: 2,
        ltv_senior: 60, ltv_mezz: 0, deposit_eok: 0,
        s_rate1: 5.2, s_rate2: 4.8, s_rate3: 4.5,
        m_rate1: 6.7, m_rate2: 6.2, m_rate3: 5.8,
        target_irr: 10, asset_id: a.id
      };
      /* E.CAP 초기 가정 = Initial Cap(Going-in Cap) — 2026-12-15 사용자 지시.
         매입가와 추정 Y1 NOI 가 모두 있으면 그 비율을 엑시트 캡 초기값으로 넣는다.
         (매입가 미상이면 권역 시장 Cap 을 그대로 둔다 — 사용자가 화면에서 수정 가능) */
      if (est && price > 0) {
        var noi0 = derive(S.inp).noi1;
        if (noi0 > 0) S.inp.exit_cap_pct = Math.round(noi0 / price * 10000) / 100;
      }
      S.estNote = est ? {
        region: est.region, rent: est.rent, vac: est.vac, mgmt: est.mgmt, cap: est.cap,
        opex: est.opex, opexPct: est.opexPct, nomRent: est.nomRent, asOf: est.asOf, src: est.src,
        areaPy: area, areaSqm: areaSqm, price: price, exitCap: S.inp.exit_cap_pct
      } : null;
      if (au.auction) {
        toast('경·공매 물건 — 최저입찰가 ' + (au.minBid ? au.minBid.toLocaleString('ko-KR') + '억원' : '미확인') + '을 매입가로 넣었습니다. 임대료·OPEX는 평당 시장 가정치이니 실제 자료로 보정하세요.');
      } else if (est) {
        toast('📐 ' + est.region + ' 시장 임대료 기준 추정 NOC로 채웠습니다 — 연면적 ' + n1(area) + '평 · 매입가 ' + n0(price) + '억 · Initial Cap ' + pct2(S.inp.exit_cap_pct) + '%(Exit Cap 초기값).');
      } else {
        toast('이 물건은 아직 원문 수지 프리셋이 없습니다. 임대료·OPEX를 평당 시장 가정치로 채웠으니 실제 자료로 보정하세요.');
      }
    }
    S.inp.asset_id = a.id;
    pushRecent(a, 'income');
    showView();
    renderAll();
  }

  function show() {
    readRole();
    loadPrefs();
    if (!S.inp) {
      var p = presetById(S.presetId) || PRESETS[0];
      S.presetId = p.id;
      S.inp = normalizeInp(clone(p.inp));
      S.inp.anchor = 'price';
    }
    renderAll();
    loadSaved().then(function () {
      var wrap = $('#valSavedSel');
      if (!wrap && S.saved.length) {
        var host = $('.val-save');
        var sv = host && host.querySelector('.sv-load');
        if (sv) sv.innerHTML = savedHTML();
      }
    });
  }

  function boot() {
    if (!$('#valView')) return;
    S.booted = true;
    var p = presetById(S.presetId) || PRESETS[0];
    S.inp = normalizeInp(clone(p.inp));
    S.inp.anchor = 'price';
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('[data-act="simulate"]')) { /* app.js가 처리 */ }
    });
  }

  /* 노드 테스트용 코어 노출 */
  window.NAI_VAL_CORE = { calc: calc, derive: derive, irr: irr, PRESETS: PRESETS, devCalc: devCalc, isDev: isDev,
    VA_PROFILE: VA_PROFILE, VA_STRAT: VA_STRAT, officeRegionOf: officeRegionOf, aucMinBid: aucMinBid, assetFactsMap: assetFactsMap,
    /* DC 전환 사업수지 검증용 (2026-12-18) */
    dcfeas: function (p) { return window.NAI_DCFEAS.calc(p || window.NAI_DCFEAS.DEFAULTS); },
    /* 호텔 컨버전(밸류애드) 입력·결과 검증용 (2026-12-15) */
    vaHotel: function () {
      VA.strategy = '오피스→호텔';
      var inp = vhInp();
      return { inp: inp, r: vhResult(inp), maxPrice: vhSolvePrice(num(S.inp.target_irr, 10)), vh: VH, asIs: calc(S.inp) };
    },
    matrix3: function () { return matrix3(calc(S.inp)); },
    marketOffice: marketOfficeEstimate, areaPyOf: assetAreaPy, priceOf: assetPriceEok,
    switchSector: switchSector,
    /* 화면 HTML 생성 검증용(값이 undefined/NaN 으로 새는지 확인) */
    html: function () {
      var r = calc(S.inp);
      return { est: estNoteHTML(), va: vaSectionHTML(r), vh: vhHTML(r), rev: vaReverseHTML(r), m3: matrix3(r) };
    } };
  window.NAI_VAL = {
    show: show,
    openForAsset: openForAsset,
    openDcFeas: openDcFeas,
    /* 개략설계 등 바깥 화면에서 섹터 계산기로 바로 열기 (2026-12-09) */
    launch: function (k) {
      k = String(k || '');
      loadPrefs();
      S.presetId = '';
      if (k === 'dev_res') {
        S.inp = normalizeInp({ mode: 'dev_res', name: '공동주택 개발 검토' });
      } else if (k === 'land') {
        S.inp = normalizeInp({ mode: 'dev_res', name: '토지 개발 검토' });
      } else if (window.NAI_VALSEC && window.NAI_VALSEC.has(k)) {
        S.inp = window.NAI_VALSEC.defaults(k, null);
      } else {
        return false;
      }
      renderAll();
      return true;
    },
    loadSaved: function () { return loadSaved(true); },
    state: S
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
