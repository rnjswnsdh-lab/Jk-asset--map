/* =============================================================================
   딜브릿지 (DealBridge) — 오피스 임대료·공실·Exit Cap 기준 (rent_2026q3.js · 잣대 v2)
   -----------------------------------------------------------------------------
   2026-12-23 대표님 지시(#41270 · #41307): work/rent_research_20261223/ 조사 결과를
   score.js 우선순위 표에 반영.
   · rsquare — RSquare「2026 Q3 오피스 마켓리포트」(2026-11-12) 권역×5규모 명목임대료·
     NOC·공실률 36행(원문 표 그대로). nominal_rent = 원/평·월(임대면적 평, 명목),
     noc = 원/전용평·월, vacancy_pct = %.
     규모(RSquare 정의, props.area 평 기준): 초대형 ≥20,000 · 대형 10,000~19,999 ·
     중대형 5,000~9,999 · 중형 3,000~4,999 · 소형 <3,000.
     원문: https://research.rsquare.co.kr/research/reports/rsquare-2026q3 (T3)
   · bbdCapProxy — BBD 는 딜브릿지 리서치 원본 공란(옛 2023 3Q 3.5% 고정)을 폐기하고
     젠스타메이트 2026 Q3 서울 Cap 4.2% 를 'BBD 대용치(젠스타 서울 2026 Q3)'로 적용.
   · dbritz — DBRITZ R-LEASE 2026.07 개별 참고값(원/평·월, 임대료+관리비 합계 '고정비'
     범위). 공식 리포트가 아닌 참고 가공값 → 등급 C · 표시·비교용, 순위 산식 미반영.
   · genstarBuildings — 젠스타메이트 2026 Q3 APPENDIX 03「주요빌딩 임대안내」 12개 동
     전수(기준층 명목 호가, 보증금 10개월분, 원/평·월). 12개 동 모두 딜브릿지 오피스
     물건과 일치하는 자산이 없습니다 — 자동 매칭 금지.
       ※ 센트럴플레이스(중구 서소문로 50) ≠ 딜브릿지 센터플레이스(중구 다동 155).
   · genstarManaged — 젠스타메이트 2026 Q3 APPENDIX 02 빌딩관리 현황 20개 동 중
     딜브릿지 오피스 물건과 일치하는 7건(개별 임대료 비공개 — 리서치·임대차팀 문의).
   · BSKit 고가 이상치(루첸타워 44만·KT&G 대치 27만·역삼하이츠 4.2만 등)는 이 파일에
     넣지 않습니다 — 순위 산식에 절대 반영하지 않음.
   · 권역 정의(젠스타메이트 기준): CBD(종로·중구·용산 동자동) · GBD(강남·서초) ·
     YBD(여의도동) · BBD(분당·판교) · Others(그 외 서울). 서울 외 '수도권'은 별도 표기.
   ========================================================================== */
window.NAI_RENT_2026Q3 = {
  meta: {
    asOf: '2026 Q3',
    built: '2026-12-23',
    sizeDef: '초대형 ≥20,000평 · 대형 10,000~19,999평 · 중대형 5,000~9,999평 · 중형 3,000~4,999평 · 소형 <3,000평 (RSquare 정의, props.area 평 기준)',
    regionDef: 'CBD(종로·중구·용산 동자동) · GBD(강남·서초) · YBD(여의도동) · BBD(분당·판교) · Others(그 외 서울) — 젠스타메이트 정의',
    sources: {
      rsquare: 'RSquare 2026 Q3 오피스 마켓리포트 — 권역×5규모 명목임대료(원/평·월, 임대면적 평)·NOC(전용면적 평)·공실률 · 945개 동 · T3',
      genstar: '젠스타메이트 2026 Q3 Korea Office Market Report — 서울 Cap 4.2%(BBD 대용치) · APPENDIX 03 주요빌딩 임대안내 12개 동 · APPENDIX 02 관리빌딩 20개 동',
      dbritz: 'DBRITZ R-LEASE 2026.07 — 개별 빌딩 평당 월 고정비(임대료+관리비 합계) 범위 · 참고 C등급 · 순위 산식 미반영'
    }
  },
  sizeClasses: [
    { name: '초대형', min: 20000, max: null },
    { name: '대형', min: 10000, max: 19999.999 },
    { name: '중대형', min: 5000, max: 9999.999 },
    { name: '중형', min: 3000, max: 4999.999 },
    { name: '소형', min: 0, max: 2999.999 }
  ],
  bbdCapProxy: { value: 4.2, label: 'BBD 대용치(젠스타 서울 2026 Q3)' },
  rsquare: {
    "서울 전체": {
      "전체": { rent: 104000, noc: 278000, vac: 5.7 },
      "초대형": { rent: 133000, noc: 350000, vac: 5.2 },
      "대형": { rent: 106000, noc: 291000, vac: 3.2 },
      "중대형": { rent: 87000, noc: 237000, vac: 5.2 },
      "중형": { rent: 79000, noc: 205000, vac: 5.2 },
      "소형": { rent: 68000, noc: 161000, vac: 7.9 }
    },
    "CBD": {
      "전체": { rent: 123000, noc: 308000, vac: 5.2 },
      "초대형": { rent: 154000, noc: 379000, vac: 8.4 },
      "대형": { rent: 129000, noc: 329000, vac: 3.2 },
      "중대형": { rent: 90000, noc: 229000, vac: 2.2 },
      "중형": { rent: 78000, noc: 199000, vac: 3.6 },
      "소형": { rent: 60000, noc: 141000, vac: 5.8 }
    },
    "GBD": {
      "전체": { rent: 116000, noc: 306000, vac: 4.1 },
      "초대형": { rent: 160000, noc: 419000, vac: 0.6 },
      "대형": { rent: 123000, noc: 342000, vac: 1.4 },
      "중대형": { rent: 110000, noc: 293000, vac: 7.3 },
      "중형": { rent: 89000, noc: 229000, vac: 6 },
      "소형": { rent: 81000, noc: 188000, vac: 7.3 }
    },
    "YBD": {
      "전체": { rent: 102000, noc: 289000, vac: 2.3 },
      "초대형": { rent: 127000, noc: 346000, vac: 3.1 },
      "대형": { rent: 88000, noc: 279000, vac: 0.6 },
      "중대형": { rent: 67000, noc: 192000, vac: 1.9 },
      "중형": { rent: 58000, noc: 165000, vac: 0.9 },
      "소형": { rent: 42000, noc: 121000, vac: 4.5 }
    },
    "Others": {
      "전체": { rent: 72000, noc: 208000, vac: 10 },
      "초대형": { rent: 90000, noc: 258000, vac: 18 },
      "대형": { rent: 66000, noc: 200000, vac: 6 },
      "중대형": { rent: 67000, noc: 200000, vac: 6.1 },
      "중형": { rent: 62000, noc: 166000, vac: 7.2 },
      "소형": { rent: 52000, noc: 129000, vac: 11.4 }
    },
    "BBD": {
      "전체": { rent: 90000, noc: 253000, vac: 3.9 },
      "초대형": { rent: 109000, noc: 305000, vac: 0.4 },
      "대형": { rent: 83000, noc: 233000, vac: 2.1 },
      "중대형": { rent: 70000, noc: 201000, vac: 10.1 },
      "중형": { rent: 72000, noc: 209000, vac: 10.7 },
      "소형": { rent: 57000, noc: 156000, vac: 9.2 }
    }
  },
  /* 참고 C등급 — 임대료+관리비 합계(고정비) 범위. 표시·비교용, 순위 산식 미반영 */
  dbritz: {
    'off-015': { name: '신한L타워', range: '18~21만원', note: '관리비 비중 약 24% · 보증금 약 8개월분 · 2016년 준공 · 을지로3가역 5~6분', url: 'https://building.dbritz.kr/registry/서울특별시-중구-을지로2가-205' },
    'off-003': { name: '센트로폴리스 A동', range: '22~26만원', note: '전용률 약 56% · 기준층 전용 약 500평 · 종각역 1~2분', url: 'https://building.dbritz.kr/lease' },
    'off-014': { name: '타워50', range: '15~17만원', note: '전용률 약 58% · 기준층 전용 약 400평 · 관리비 비중 약 26% · 보증금 약 7개월분 · 임대자료 2026년', url: 'https://building.dbritz.kr/registry/서울특별시-서대문구-충정로3가-222' }
  },
  /* 2026 Q3 기관별 오피스 임대료 · 공실 · Cap 비교 — 연구 표 01 전수 40행
     주의: 소스마다 표본·기준이 다릅니다(프라임/A급 vs 전 빌딩 평균 · 명목 vs 실질/Net Effective · 고정비). 섞어 곱하지 말 것.
     순위 산식 기본값은 rsquare(권역×5규모 명목) + bbdCapProxy 뿐입니다. */
  sourceCompare: [
    { "source": "딜브릿지 리서치 Market Data (딜브릿지 market_dash_2026q3.js)", "asof": "2026Q2", "basis": "전체빌딩 평균·신축제외(임대면적 평)", "region": "서울 전체", rentNominal: 103380, mgmt: 41440, noc: null, effective: null, vac: 6.9, cap: 4.2, yoy: null, note: "구 잣대 v1 입력값 · BBD Cap은 2023 3Q(3.5%) 이후 원본 공란", url: "" },
    { "source": "딜브릿지 리서치 Market Data (딜브릿지 market_dash_2026q3.js)", "asof": "2026Q2", "basis": "전체빌딩 평균·신축제외(임대면적 평)", "region": "CBD", rentNominal: 118110, mgmt: 46700, noc: null, effective: null, vac: 6.8, cap: 4.2, yoy: null, note: "구 잣대 v1 입력값 · BBD Cap은 2023 3Q(3.5%) 이후 원본 공란", url: "" },
    { "source": "딜브릿지 리서치 Market Data (딜브릿지 market_dash_2026q3.js)", "asof": "2026Q2", "basis": "전체빌딩 평균·신축제외(임대면적 평)", "region": "GBD", rentNominal: 118660, mgmt: 42110, noc: null, effective: null, vac: 3.5, cap: 4.1, yoy: null, note: "구 잣대 v1 입력값 · BBD Cap은 2023 3Q(3.5%) 이후 원본 공란", url: "" },
    { "source": "딜브릿지 리서치 Market Data (딜브릿지 market_dash_2026q3.js)", "asof": "2026Q2", "basis": "전체빌딩 평균·신축제외(임대면적 평)", "region": "YBD", rentNominal: 99490, mgmt: 41650, noc: null, effective: null, vac: 2.8, cap: 4.2, yoy: null, note: "구 잣대 v1 입력값 · BBD Cap은 2023 3Q(3.5%) 이후 원본 공란", url: "" },
    { "source": "딜브릿지 리서치 Market Data (딜브릿지 market_dash_2026q3.js)", "asof": "2026Q2", "basis": "전체빌딩 평균·신축제외(임대면적 평)", "region": "Others", rentNominal: 72030, mgmt: 34840, noc: null, effective: null, vac: 13.3, cap: 4.4, yoy: null, note: "구 잣대 v1 입력값 · BBD Cap은 2023 3Q(3.5%) 이후 원본 공란", url: "" },
    { "source": "딜브릿지 리서치 Market Data (딜브릿지 market_dash_2026q3.js)", "asof": "2026Q2", "basis": "전체빌딩 평균·신축제외(임대면적 평)", "region": "BBD", rentNominal: 89700, mgmt: 33000, noc: null, effective: null, vac: 3.7, cap: 3.5, yoy: null, note: "구 잣대 v1 입력값 · BBD Cap은 2023 3Q(3.5%) 이후 원본 공란", url: "" },
    { "source": "Genstarmate 2026 Q3 Korea Office Market Report", "asof": "2026Q3", "basis": "전체빌딩 평균·신축제외(임대면적 평)", "region": "서울 전체", rentNominal: 103785, mgmt: 41512, noc: null, effective: null, vac: 6.7, cap: 4.2, yoy: 4.9, note: "공실률 신축제외 5.3%", url: "https://www.genstarmate.com/insights/research/214" },
    { "source": "Genstarmate 2026 Q3 Korea Office Market Report", "asof": "2026Q3", "basis": "전체빌딩 평균·신축제외(임대면적 평)", "region": "CBD", rentNominal: 118178, mgmt: 46702, noc: null, effective: null, vac: 6.3, cap: 4.2, yoy: 4.3, note: "공실률 신축제외 4.0%", url: "https://www.genstarmate.com/insights/research/214" },
    { "source": "Genstarmate 2026 Q3 Korea Office Market Report", "asof": "2026Q3", "basis": "전체빌딩 평균·신축제외(임대면적 평)", "region": "GBD", rentNominal: 119037, mgmt: 42166, noc: null, effective: null, vac: 3.4, cap: 4.1, yoy: 5, note: "공실률 신축제외 2.9%", url: "https://www.genstarmate.com/insights/research/214" },
    { "source": "Genstarmate 2026 Q3 Korea Office Market Report", "asof": "2026Q3", "basis": "전체빌딩 평균·신축제외(임대면적 평)", "region": "YBD", rentNominal: 100269, mgmt: 41741, noc: null, effective: null, vac: 3, cap: null, yoy: 3.7, note: "공실률 신축제외 3.0% · YBD Cap 전분기값(당분기 거래 없음)", url: "https://www.genstarmate.com/insights/research/214" },
    { "source": "Genstarmate 2026 Q3 Korea Office Market Report", "asof": "2026Q3", "basis": "전체빌딩 평균·신축제외(임대면적 평)", "region": "Others", rentNominal: 72844, mgmt: 35032, noc: null, effective: null, vac: 12.9, cap: 4.4, yoy: 7.8, note: "공실률 신축제외 10.9%", url: "https://www.genstarmate.com/insights/research/214" },
    { "source": "Genstarmate 2026 Q3 Korea Office Market Report", "asof": "2026Q3", "basis": "전체빌딩 평균·신축제외(임대면적 평)", "region": "BBD", rentNominal: 90925, mgmt: 33275, noc: null, effective: null, vac: 3.6, cap: null, yoy: 7, note: "공실률 신축제외 3.6%", url: "https://www.genstarmate.com/insights/research/214" },
    { "source": "Genstarmate 2027 중장기 전망(2026.3Q 기준)", "asof": "2026Q3", "basis": "전체빌딩·신축포함·임대면적가중", "region": "서울 전체", rentNominal: 104644, mgmt: 41643, noc: null, effective: null, vac: null, cap: null, yoy: 4.9, note: "표준화임대료(보증금 10개월분 기준 월임대료); Outlook 표에는 BBD 없음", url: "https://www.genstarmate.com/insights/research/217" },
    { "source": "Genstarmate 2027 중장기 전망(2026.3Q 기준)", "asof": "2026Q3", "basis": "전체빌딩·신축포함·임대면적가중", "region": "CBD", rentNominal: 120279, mgmt: 47117, noc: null, effective: null, vac: null, cap: null, yoy: null, note: "표준화임대료(보증금 10개월분 기준 월임대료); Outlook 표에는 BBD 없음", url: "https://www.genstarmate.com/insights/research/217" },
    { "source": "Genstarmate 2027 중장기 전망(2026.3Q 기준)", "asof": "2026Q3", "basis": "전체빌딩·신축포함·임대면적가중", "region": "GBD", rentNominal: 119180, mgmt: 42143, noc: null, effective: null, vac: null, cap: null, yoy: null, note: "표준화임대료(보증금 10개월분 기준 월임대료); Outlook 표에는 BBD 없음", url: "https://www.genstarmate.com/insights/research/217" },
    { "source": "Genstarmate 2027 중장기 전망(2026.3Q 기준)", "asof": "2026Q3", "basis": "전체빌딩·신축포함·임대면적가중", "region": "YBD", rentNominal: 100269, mgmt: 41741, noc: null, effective: null, vac: null, cap: null, yoy: null, note: "표준화임대료(보증금 10개월분 기준 월임대료); Outlook 표에는 BBD 없음", url: "https://www.genstarmate.com/insights/research/217" },
    { "source": "Genstarmate 2027 중장기 전망(2026.3Q 기준)", "asof": "2026Q3", "basis": "전체빌딩·신축포함·임대면적가중", "region": "Others", rentNominal: 73904, mgmt: 35111, noc: null, effective: null, vac: null, cap: null, yoy: null, note: "표준화임대료(보증금 10개월분 기준 월임대료); Outlook 표에는 BBD 없음", url: "https://www.genstarmate.com/insights/research/217" },
    { "source": "Savills Korea 서울 프라임 오피스 Q3/2026", "asof": "2026Q3", "basis": "프라임(3권역 3만㎡+, 108개 표본) 명목 Face Rent", "region": "서울 전체", rentNominal: 136400, mgmt: 50000, noc: null, effective: null, vac: 4.6, cap: null, yoy: 5.5, note: "Cap: 명목 4%대 후반, 실질 4%대 초중형(수치 미공개) · 전분기 공실률 CBD 6.0/GBD 1.7/YBD 4.2/전체 4.2", url: "https://www.savills.co.kr/research_articles/166316/239399-0" },
    { "source": "Savills Korea 서울 프라임 오피스 Q3/2026", "asof": "2026Q3", "basis": "프라임(3권역 3만㎡+, 108개 표본) 명목 Face Rent", "region": "CBD", rentNominal: 143800, mgmt: 52800, noc: null, effective: null, vac: 7.3, cap: null, yoy: 6.4, note: "Cap: 명목 4%대 후반, 실질 4%대 초중형(수치 미공개) · 전분기 공실률 CBD 6.0/GBD 1.7/YBD 4.2/전체 4.2", url: "https://www.savills.co.kr/research_articles/166316/239399-0" },
    { "source": "Savills Korea 서울 프라임 오피스 Q3/2026", "asof": "2026Q3", "basis": "프라임(3권역 3만㎡+, 108개 표본) 명목 Face Rent", "region": "GBD", rentNominal: 138300, mgmt: 47200, noc: null, effective: null, vac: 1.8, cap: null, yoy: 4.8, note: "Cap: 명목 4%대 후반, 실질 4%대 초중형(수치 미공개) · 전분기 공실률 CBD 6.0/GBD 1.7/YBD 4.2/전체 4.2", url: "https://www.savills.co.kr/research_articles/166316/239399-0" },
    { "source": "Savills Korea 서울 프라임 오피스 Q3/2026", "asof": "2026Q3", "basis": "프라임(3권역 3만㎡+, 108개 표본) 명목 Face Rent", "region": "YBD", rentNominal: 117100, mgmt: 48500, noc: null, effective: null, vac: 3.6, cap: null, yoy: 4.6, note: "Cap: 명목 4%대 후반, 실질 4%대 초중형(수치 미공개) · 전분기 공실률 CBD 6.0/GBD 1.7/YBD 4.2/전체 4.2", url: "https://www.savills.co.kr/research_articles/166316/239399-0" },
    { "source": "CBRE Seoul Figures Q3 2026", "asof": "2026Q3", "basis": "A급 오피스(3대 권역, 33,000㎡+) 명목", "region": "서울 전체", rentNominal: 137755, mgmt: null, noc: null, effective: 129726, vac: 3.1, cap: null, yoy: 4.3, note: "명목 41,671원/㎡·월 · 실질 39,242원/㎡·월(무상임대 반영) · A급 수익률 4.3%", url: "https://www.cbrekorea.com/insights/figures/seoul-figures-q3-2026-국문-" },
    { "source": "CBRE Seoul Figures Q3 2026", "asof": "2026Q3", "basis": "A급 오피스 명목/실질(권역)", "region": "CBD", rentNominal: null, mgmt: null, noc: null, effective: 129927, vac: 5.1, cap: null, yoy: 6.7, note: "권역별 명목임대료 원문 미표기(서울 명목 41,671원/㎡만 표기) · 실질임대료만 권역별 제공", url: "https://www.cbrekorea.com/insights/figures/seoul-figures-q3-2026-국문-" },
    { "source": "CBRE Seoul Figures Q3 2026", "asof": "2026Q3", "basis": "A급 오피스 명목/실질(권역)", "region": "GBD", rentNominal: null, mgmt: null, noc: null, effective: 147924, vac: 1, cap: null, yoy: 4.6, note: "권역별 명목임대료 원문 미표기(서울 명목 41,671원/㎡만 표기) · 실질임대료만 권역별 제공", url: "https://www.cbrekorea.com/insights/figures/seoul-figures-q3-2026-국문-" },
    { "source": "CBRE Seoul Figures Q3 2026", "asof": "2026Q3", "basis": "A급 오피스 명목/실질(권역)", "region": "YBD", rentNominal: null, mgmt: null, noc: null, effective: 111901, vac: 1.7, cap: null, yoy: 1.4, note: "권역별 명목임대료 원문 미표기(서울 명목 41,671원/㎡만 표기) · 실질임대료만 권역별 제공", url: "https://www.cbrekorea.com/insights/figures/seoul-figures-q3-2026-국문-" },
    { "source": "Cushman & Wakefield Seoul Office Q3 2026", "asof": "2026Q3", "basis": "Grade A Asking Rent", "region": "서울 전체", rentNominal: 134208, mgmt: null, noc: null, effective: null, vac: 5, cap: null, yoy: 4.3, note: "원문 40,598원/㎡·월 · QoQ 임대료 +0.5% · 서울 Grade A 공실률 5.0%", url: "https://www.cushmanwakefield.com/ko-kr/south-korea/insights/seoul-marketbeat/office-marketbeat-report" },
    { "source": "Cushman & Wakefield Seoul Office Q3 2026", "asof": "2026Q3", "basis": "Grade A Asking Rent", "region": "CBD", rentNominal: 135478, mgmt: null, noc: null, effective: null, vac: 7.2, cap: null, yoy: null, note: "원문 40,982원/㎡·월 · QoQ 임대료 +0.5% · 서울 Grade A 공실률 5.0%", url: "https://www.cushmanwakefield.com/ko-kr/south-korea/insights/seoul-marketbeat/office-marketbeat-report" },
    { "source": "Cushman & Wakefield Seoul Office Q3 2026", "asof": "2026Q3", "basis": "Grade A Asking Rent", "region": "GBD", rentNominal: 141104, mgmt: null, noc: null, effective: null, vac: 3, cap: null, yoy: null, note: "원문 42,684원/㎡·월 · QoQ 임대료 +0.5% · 서울 Grade A 공실률 5.0%", url: "https://www.cushmanwakefield.com/ko-kr/south-korea/insights/seoul-marketbeat/office-marketbeat-report" },
    { "source": "Cushman & Wakefield Seoul Office Q3 2026", "asof": "2026Q3", "basis": "Grade A Asking Rent", "region": "YBD", rentNominal: 113058, mgmt: null, noc: null, effective: null, vac: 3.6, cap: null, yoy: null, note: "원문 34,200원/㎡·월 · QoQ 임대료 +0.5% · 서울 Grade A 공실률 5.0%", url: "https://www.cushmanwakefield.com/ko-kr/south-korea/insights/seoul-marketbeat/office-marketbeat-report" },
    { "source": "JLL Seoul Office Market Dynamics Q3 2026", "asof": "2026Q3", "basis": "Grade A Net Effective Rent", "region": "서울 전체", rentNominal: null, mgmt: null, noc: null, effective: 157898, vac: 5.8, cap: null, yoy: 7.6, note: "QoQ +3.3% · YTD 순흡수 12,000평 · YTD 준공 52,400평", url: "https://www.jll.com/en-us/insights/market-dynamics/seoul-office" },
    { "source": "JLL Seoul Office Market Dynamics Q3 2026", "asof": "2026Q3", "basis": "Grade A Net Effective Rent (CBD)", "region": "CBD", rentNominal: null, mgmt: null, noc: null, effective: 164039, vac: null, cap: null, yoy: 7.3, note: "Fundamentals 박스 CBD 기준 실질임대료 164,039원/평·월", url: "https://www.jll.com/en-us/insights/market-dynamics/seoul-office" },
    { "source": "JLL(보도 인용: 한국경제 2026-11-11)", "asof": "2026Q3", "basis": "Grade A Net Effective Rent", "region": "GBD", rentNominal: null, mgmt: null, noc: null, effective: 175747, vac: null, cap: null, yoy: 12.2, note: "JLL 보도자료를 언론이 인용한 값(영문 PDF엔 서울 전체·CBD만 표기) · 도심 164,000/-", url: "https://www.hankyung.com/article/202611119943i" },
    { "source": "JLL(보도 인용: 한국경제 2026-11-11)", "asof": "2026Q3", "basis": "Grade A Net Effective Rent", "region": "YBD", rentNominal: null, mgmt: null, noc: null, effective: 128614, vac: null, cap: null, yoy: 1.9, note: "JLL 보도자료를 언론이 인용한 값(영문 PDF엔 서울 전체·CBD만 표기) · 도심 164,000/-", url: "https://www.hankyung.com/article/202611119943i" },
    { "source": "RSquare 2026 Q3 오피스 마켓리포트", "asof": "2026Q3", "basis": "전체빌딩 평균(명목임대료=임대면적 평, NOC=전용면적 평)", "region": "서울 전체", rentNominal: 104000, mgmt: null, noc: 278000, effective: null, vac: 5.7, cap: null, yoy: 4.9, note: "NOC = {(보증금/12×이율)+임대료+관리비}÷전용률 · 서울 Cap 4.49%", url: "https://research.rsquare.co.kr/research/reports/rsquare-2026q3" },
    { "source": "RSquare 2026 Q3 오피스 마켓리포트", "asof": "2026Q3", "basis": "전체빌딩 평균(명목임대료=임대면적 평, NOC=전용면적 평)", "region": "CBD", rentNominal: 123000, mgmt: null, noc: 308000, effective: null, vac: 5.2, cap: null, yoy: 6.6, note: "NOC = {(보증금/12×이율)+임대료+관리비}÷전용률 · 서울 Cap 4.49%", url: "https://research.rsquare.co.kr/research/reports/rsquare-2026q3" },
    { "source": "RSquare 2026 Q3 오피스 마켓리포트", "asof": "2026Q3", "basis": "전체빌딩 평균(명목임대료=임대면적 평, NOC=전용면적 평)", "region": "GBD", rentNominal: 116000, mgmt: null, noc: 306000, effective: null, vac: 4.1, cap: null, yoy: 3.9, note: "NOC = {(보증금/12×이율)+임대료+관리비}÷전용률 · 서울 Cap 4.49%", url: "https://research.rsquare.co.kr/research/reports/rsquare-2026q3" },
    { "source": "RSquare 2026 Q3 오피스 마켓리포트", "asof": "2026Q3", "basis": "전체빌딩 평균(명목임대료=임대면적 평, NOC=전용면적 평)", "region": "YBD", rentNominal: 102000, mgmt: null, noc: 289000, effective: null, vac: 2.3, cap: null, yoy: null, note: "NOC = {(보증금/12×이율)+임대료+관리비}÷전용률 · 서울 Cap 4.49%", url: "https://research.rsquare.co.kr/research/reports/rsquare-2026q3" },
    { "source": "RSquare 2026 Q3 오피스 마켓리포트", "asof": "2026Q3", "basis": "전체빌딩 평균(명목임대료=임대면적 평, NOC=전용면적 평)", "region": "Others", rentNominal: 72000, mgmt: null, noc: 208000, effective: null, vac: 10, cap: null, yoy: null, note: "NOC = {(보증금/12×이율)+임대료+관리비}÷전용률 · 서울 Cap 4.49%", url: "https://research.rsquare.co.kr/research/reports/rsquare-2026q3" },
    { "source": "RSquare 2026 Q3 오피스 마켓리포트", "asof": "2026Q3", "basis": "전체빌딩 평균(명목임대료=임대면적 평, NOC=전용면적 평)", "region": "BBD", rentNominal: 90000, mgmt: null, noc: 253000, effective: null, vac: 3.9, cap: null, yoy: null, note: "NOC = {(보증금/12×이율)+임대료+관리비}÷전용률 · 서울 Cap 4.49%", url: "https://research.rsquare.co.kr/research/reports/rsquare-2026q3" },
    { "source": "Colliers 서울 오피스 분기별 시장 보고서 2026 Q3", "asof": "2026Q3", "basis": "서울 오피스 전체 공실률", "region": "서울 전체", rentNominal: null, mgmt: null, noc: null, effective: null, vac: 4.1, cap: null, yoy: null, note: "공개 웹 요약: 전분기 대비 -0.7%p. 상세 수치는 자료 다운로드(리드 수집) 필요", url: "https://www.colliers.com/ko-kr/research/2026-q3-seoul-office-market" },
  ],
  /* DBRITZ R-LEASE 2026.07 권역 중앙값(참고 C등급 · 임대료+관리비 합계 고정비, 임대면적 평 · 가운데 50% 범위) — 순위 산식 미반영 */
  dbritzRegion: {
    'CBD': { median: 130000, p25: 99000, p75: 185000 },
    'GBD': { median: 130000, p25: 100000, p75: 165000 },
    'YBD': { median: 110000, p25: 78000, p75: 145000 },
    '신흥': { median: 100000, p25: 75000, p75: 140000 },
    '그 외': { median: 78000, p25: 60000, p75: 110000 }
  },
  /* 젠스타메이트 2026 Q3 APPENDIX 03 「주요빌딩 임대안내」 — 12개 동 전수
     기준층 명목 호가(원/평·월, 임대면적 평) · 월관리비 · 보증금(10개월분) · 출처: 젠스타메이트 2026 Q3 APPENDIX 03
     12개 동 모두 딜브릿지 오피스 물건과 일치하는 자산 없음 — 자동 매칭 금지(센트럴플레이스 ≠ 딜브릿지 센터플레이스). */
  genstarBuildings: [
    { 'name': "센트럴플레이스(Central Place)", 'addr': "서울시 중구 서소문로 50", 'gfaM2': 34066, 'effRatioPct': 49.37, 'built': "2010", 'floors': "17F/B6", 'rentWonPy': 96000, 'mgmtWonPy': 44000, 'depositWonPy': 960000, 'unit': "원/평·월 (기준층, 명목)", 'note': "7F 109.51/313.62평, 26.12/즉시 입주 · 보증금 10개월분", 'src': '젠스타메이트 2026 Q3 APPENDIX 03', 'matchId': null, 'matchNote': "딜브릿지 센터플레이스(중구 다동 155)와 다른 건물 — 매칭 금지" },
    { 'name': "광화문 G타워", 'addr': "서울시 종로구 삼봉로 71", 'gfaM2': 34747, 'effRatioPct': 55.19, 'built': "2015", 'floors': "18F/B5", 'rentWonPy': 133000, 'mgmtWonPy': 49000, 'depositWonPy': 1330000, 'unit': "원/평·월 (기준층, 명목)", 'note': "5F/4F 협의, 5F 90.96평 즉시", 'src': '젠스타메이트 2026 Q3 APPENDIX 03', 'matchId': null },
    { 'name': "HSBC빌딩", 'addr': "서울특별시 중구 칠패로 37", 'gfaM2': 37708, 'effRatioPct': 48.23, 'built': "1992", 'floors': "20F/B6", 'rentWonPy': 100000, 'mgmtWonPy': 45000, 'depositWonPy': 1000000, 'unit': "원/평·월 (기준층, 명목)", 'note': "15F/11F 즉시, 14F/12F 26.12", 'src': '젠스타메이트 2026 Q3 APPENDIX 03', 'matchId': null },
    { 'name': "케이스퀘어 마곡 Tower2(C)", 'addr': "서울특별시 강서구 마곡중앙로 105-7", 'gfaM2': 37127, 'effRatioPct': 50.39, 'built': "2024", 'floors': "12F/B7", 'rentWonPy': 99000, 'mgmtWonPy': 45000, 'depositWonPy': 990000, 'unit': "원/평·월 (기준층, 명목)", 'note': "12F 889.65평 즉시, 4~11F @1,004.97평", 'src': '젠스타메이트 2026 Q3 APPENDIX 03', 'matchId': null },
    { 'name': "케이스퀘어 마곡 Tower3(A)", 'addr': "서울특별시 강서구 마곡중앙로 105-7", 'gfaM2': 37246, 'effRatioPct': 50.39, 'built': "2024", 'floors': "12F/B7", 'rentWonPy': 99000, 'mgmtWonPy': 45000, 'depositWonPy': 990000, 'unit': "원/평·월 (기준층, 명목)", 'note': "12F 851.95평 즉시, 7~11F @1,003.94평", 'src': '젠스타메이트 2026 Q3 APPENDIX 03', 'matchId': null },
    { 'name': "과천 스마트케이 A동", 'addr': "경기도 과천시 과천대로7길 20", 'gfaM2': 134397, 'effRatioPct': 52.92, 'built': "2022", 'floors': "15F/B4", 'rentWonPy': 60000, 'mgmtWonPy': 15000, 'depositWonPy': 600000, 'unit': "원/평·월 (기준층, 명목)", 'note': "13F 1,493평 즉시 · 지식기반업종", 'src': '젠스타메이트 2026 Q3 APPENDIX 03', 'matchId': null },
    { 'name': "대륭서초타워", 'addr': "서울시 서초구 강남대로 327", 'gfaM2': 27641, 'effRatioPct': 54.55, 'built': "1994", 'floors': "20F/B7", 'rentWonPy': 110000, 'mgmtWonPy': 40000, 'depositWonPy': 1100000, 'unit': "원/평·월 (기준층, 명목)", 'note': "6F 220.29평 즉시", 'src': '젠스타메이트 2026 Q3 APPENDIX 03', 'matchId': null },
    { 'name': "씨드큐브 창동", 'addr': "서울특별시 도봉구 마들로13길 61", 'gfaM2': 143533, 'effRatioPct': 45.35, 'built': "2023", 'floors': "49F/B7", 'rentWonPy': 58000, 'mgmtWonPy': 15000, 'depositWonPy': 580000, 'unit': "원/평·월 (호실별 상이, 명목)", 'note': "14F 58,000원/평 외 15F 55,971·12F 57,010·8F 54,918 · 관리비 실비", 'src': '젠스타메이트 2026 Q3 APPENDIX 03', 'matchId': null },
    { 'name': "베이스 성수", 'addr': "서울특별시 성동구 뚝섬로17가길 49", 'gfaM2': 16727, 'effRatioPct': 51.06, 'built': "2026", 'floors': "9F/B5", 'rentWonPy': 145000, 'mgmtWonPy': 36000, 'depositWonPy': 1450000, 'unit': "원/평·월 (기준층, 명목)", 'note': "7~8F @547.65평 즉시, 2~4F @547.65평", 'src': '젠스타메이트 2026 Q3 APPENDIX 03', 'matchId': null },
    { 'name': "SIMPAC(심팩빌딩)", 'addr': "서울시 영등포구 국제금융로 52", 'gfaM2': 22748, 'effRatioPct': 54.25, 'built': "1987", 'floors': "16F/B4", 'rentWonPy': 113000, 'mgmtWonPy': 50000, 'depositWonPy': 1130000, 'unit': "원/평·월 (기준층, 명목)", 'note': "11F 206평 / 4F 411.4평 / 3F 206평 즉시 (2026-05호 기준층 95,000원도 병기)", 'src': '젠스타메이트 2026 Q3 APPENDIX 03', 'matchId': null },
    { 'name': "파크리버스퀘어", 'addr': "성남시 분당구 돌마로 173", 'gfaM2': 17240, 'effRatioPct': 48.8, 'built': "2021.10", 'floors': "21F/B4", 'rentWonPy': 62000, 'mgmtWonPy': 28000, 'depositWonPy': 620000, 'unit': "원/평·월 (기준층, 명목)", 'note': "11~13F @260.77평 즉시, 3~7F @260.77평", 'src': '젠스타메이트 2026 Q3 APPENDIX 03', 'matchId': null },
    { 'name': "도담빌딩", 'addr': "경기도 성남시 분당구 황새울로 246", 'gfaM2': 35820, 'effRatioPct': 51.74, 'built': "1997(2015 리모델링)", 'floors': "14F/B4", 'rentWonPy': 88600, 'mgmtWonPy': 38000, 'depositWonPy': 886000, 'unit': "원/평·월 (호실별, 명목)", 'note': "8F 88,600/38,000 · 6F 88,600/39,100 · 4F 86,000/38,000 · 2F 88,600/39,100", 'src': '젠스타메이트 2026 Q3 APPENDIX 03', 'matchId': null }
  ],
  /* 젠스타메이트 2026 Q3 APPENDIX 02 빌딩관리 현황(20개 동) 중 딜브릿지 오피스 물건 일치 7건(사물건 id 그대로) — 관리빌딩 · 개별 임대료 비공개 */
  genstarManaged: {
    'off-015': { name: '신한L타워', where: '을지로2가', gfaM2: 30833 },
    'off-010': { name: '그레이츠 숭례', where: '남대문로5가', gfaM2: 42322 },
    'off-024': { name: '린스퀘어', where: '도곡동', gfaM2: 41439 },
    'off-022': { name: '더피나클강남', where: '역삼동', gfaM2: 44443 },
    'off-057': { name: '스테이트타워 남산', where: '회현동', gfaM2: 66799 },
    'off-032': { name: 'SK증권빌딩', where: '여의도동', gfaM2: 47362 },
    'off-fnd-011': { name: '퍼시픽타워', where: '서소문동', gfaM2: 59500 }
  }
};