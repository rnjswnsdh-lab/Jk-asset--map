/* =========================================================================
   딜브릿지 — 20년 Cap Rate 지수 · 종목 차트 (시범)  price_chart_20y.js
   · 2006~2026 서울 오피스(CBD·GBD·YBD)·물류·호텔 Cap Rate / 평당가 시장 지수
   · 공개 확인된 개별 자산 거래 이력(공시·실거래·언론 보도) 주식차트형 뷰
   · 2D 지도 가격 배지 / 3D 시범 핀 가격 배지 / 상세 패널·3D 카드 진입
   ※ 공개 자료만 수록 — 비공개 매각희망가·내부 코멘트·연락처·소유자 실명 없음
   ※ 투자 판단의 책임은 본인에게 있습니다 (참고용).
   ========================================================================= */
(function () {
  'use strict';

  var VERSION = '20261219b';
  var CFG = window.NAI_MAP_CONFIG || {};
  var STORE_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':pc20y-badges:v1';
  var NOW_YEAR = 2026.97;            /* 기준일 2026-12-19 */
  var BADGE_MAX_LEVEL = 10;          /* 카카오 지도 레벨 10 이하(줌인)에서 배지 표시 */
  var DISCLAIMER = '공개 공시·실거래·보도 기준 참고용이며 투자 판단의 책임은 본인에게 있습니다.';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ── 20년 시장 지수 (출처 명시) ─────────────────────────────────────────── */
  var MKT = {
    office: {
      label: "서울 오피스",
      capLabels: ["2011 1Q", "2011 2Q", "2011 3Q", "2011 4Q", "2012 1Q", "2012 2Q", "2012 3Q", "2012 4Q", "2013 1Q", "2013 2Q", "2013 3Q", "2013 4Q", "2014 1Q", "2014 2Q", "2014 3Q", "2014 4Q", "2015 1Q", "2015 2Q", "2015 3Q", "2015 4Q", "2016 1Q", "2016 2Q", "2016 3Q", "2016 4Q", "2017 1Q", "2017 2Q", "2017 3Q", "2017 4Q", "2018 1Q", "2018 2Q", "2018 3Q", "2018 4Q", "2019 1Q", "2019 2Q", "2019 3Q", "2019 4Q", "2020 1Q", "2020 2Q", "2020 3Q", "2020 4Q", "2021 1Q", "2021 2Q", "2021 3Q", "2021 4Q", "2022 1Q", "2022 2Q", "2022 3Q", "2022 4Q", "2023 1Q", "2023 2Q", "2023 3Q", "2023 4Q", "2024 1Q", "2024 2Q", "2024 3Q", "2024 4Q", "2025 1Q", "2025 2Q", "2025 3Q", "2025 4Q", "2026 1Q", "2026 2Q", "2026 3Q"],
      capZones: {
        "CBD": [6.03,5.63,5.85,6.1,6.1,5.84,5.82,5.86,6.19,5.88,5.32,5.63,5.53,5.03,5.08,5.38,5.51,5.37,4.97,4.73,4.8,5.18,5.09,4.95,4.98,4.86,4.66,4.62,4.93,4.97,4.97,5.21,5.4,5.16,4.68,4.57,4.61,4.58,4.46,3.97,3.99,4.33,3.94,3.64,3.62,3.5,3.74,4.14,4.25,4.08,4.2,4.7,4.7,4.5,4.2,4.5,4.5,4.2,4.2,3.9,4,4.1,4.2],
        "GBD": [5.8,5.63,5.56,5.72,5.42,5.33,5.66,5.64,5.49,5.15,4.83,5.29,4.99,4.2,4.41,4.62,4.71,4.66,4.35,4.14,4.3,4.63,4.59,4.47,4.45,4.63,5.16,5,4.44,4.27,4.47,4.88,4.84,4.61,4.49,4.42,4.15,3.94,3.74,3.56,3.92,3.69,3.62,3.68,3.55,3.26,2.86,3.01,3.2,3.2,4.85,4.9,4.7,4,3.9,3.8,4,4.1,3.8,3.8,4.1,4.1,4.1],
        "YBD": [6.28,5.85,5.65,5.68,5.28,4.9,4.99,5.08,4.75,4.39,4.42,4.45,4.48,4.51,4.54,4.63,4.69,4.66,4.63,4.59,4.18,4.31,4.97,5.25,5.1,4.51,3.92,3.71,3.88,4.04,4.32,4.72,4.95,5,4.86,4.53,4.25,4.03,3.85,3.67,3.61,3.66,3.62,3.49,3.35,3.22,3.09,3.56,4.1,4.1,4.1,4.1,4.1,4.1,4.1,4.1,4.1,4,3.9,4.1,4.2,4.2,4.2],
        "Others": [6.9,6.58,6.15,6.06,6.39,6.42,6.5,6.64,6.27,5.37,5.5,6.06,6.04,5.97,5.87,5.84,5.87,5.91,5.94,5.64,5.22,5.05,5.04,5.68,6.25,6.2,5.69,5.34,5.69,5.48,5.82,5.71,5.12,5.69,4.9,4.01,4.23,4.15,4.5,4.92,4.88,4.75,4.69,4.71,4.23,4.12,4.5,4.54,4.19,3.95,3.7,3.5,4.5,5.6,4.5,4.2,4.4,4.2,4.4,4.2,3.8,4.2,4.4],
        "BBD": [6.89,6.44,5.99,5.54,5.43,5.66,5.89,6.12,6.86,7.93,7.81,7.1,6.81,6.52,6.22,6.9,7.34,6.56,6.22,6.32,6.42,6.52,6.63,6.73,6.19,6.2,7.39,7.57,6.74,5.78,5.61,5.54,5.44,6.14,6.03,5.1,4.88,5.13,5.16,4.55,4.37,4.26,3.57,3.43,3.07,3.13,3.5,3.5,3.5,4.2,null,null,3.5,null,null,null,null,null,null,null,null,null,null],
        "서울 전체": [6.11,5.69,5.79,5.96,5.54,5.38,5.88,5.89,5.74,5.35,5.42,5.79,5.8,5.5,5.34,5.31,5.41,5.31,4.74,4.57,4.65,4.89,4.94,5.03,4.99,4.85,5.05,5.08,5.15,4.93,4.63,4.81,4.8,4.74,4.65,4.47,4.46,4.26,4.16,3.94,4.08,4.25,4.01,4.05,3.87,3.46,3.53,3.88,3.96,3.9,4.2,4.3,4.3,4.2,3.9,4.3,4.3,4.1,4.1,4,4,4.1,4.2],
      },
      refAnnual: [
        { label: "2007", v: 6.0, src: "Savills 서울 오피스 브리핑 Q4 2009 — 서울 프라임 연간 Cap Rate" },
        { label: "2008", v: 5.7, src: "Savills 서울 오피스 브리핑 Q4 2009 — 서울 프라임 연간 Cap Rate" },
        { label: "2009", v: 6.5, src: "Savills 서울 오피스 브리핑 Q4 2009 — 서울 프라임 연간 Cap Rate" },
        { label: "2010", v: 5.5, src: "Savills 서울 오피스 브리핑 Q4 2009 — 2010년 전망치(당시 2011년 실적 5.7%)" }
      ],
      refBands: [
        { label: "2006 1Q", lo: 7.0, hi: 7.5, src: "Colliers Asia Pacific Office Market Overview 2006 Q2 — 서울 프라임 오피스 투자수익률 7.0~7.5%" }
      ],
      source: "CM DA1 Market Data 261029 · 1.거시경제 (딜브릿지 OAAB_MKT_DASH 경유)",
      asOf: "2026-09-30",
      note: "권역별 분기 Cap Rate(CBD·GBD·YBD)는 2011 1Q~2026 3Q. 2007~2010년은 세빌스 서울 프라임 연간(권역 구분 없음·참고), 2006 1Q는 Colliers 서울 오피스 투자수익률 범위(참고). BBD는 2023 3Q 이후 원본 공란."
    },
    logistics: {
      label: "물류센터",
      capLabels: ["2005Q2", "2005Q3", "2005Q4", "2006Q1", "2006Q2", "2006Q3", "2006Q4", "2007Q1", "2007Q2", "2007Q3", "2007Q4", "2008Q1", "2008Q2", "2008Q3", "2008Q4", "2009Q1", "2009Q2", "2009Q3", "2009Q4", "2010Q1", "2010Q2", "2010Q3", "2010Q4", "2011Q1", "2011Q2", "2011Q3", "2011Q4", "2012Q1", "2012Q2", "2012Q3", "2012Q4", "2013Q1", "2013Q2", "2013Q3", "2013Q4", "2014Q1", "2014Q2", "2014Q3", "2014Q4", "2015Q1", "2015Q2", "2015Q3", "2015Q4", "2016Q1", "2016Q2", "2016Q3", "2016Q4", "2017Q1", "2017Q2", "2017Q3", "2017Q4", "2018Q1", "2018Q2", "2018Q3", "2018Q4", "2019Q1", "2019Q2", "2019Q3", "2019Q4", "2020Q1", "2020Q2", "2020Q3", "2020Q4", "2021Q1", "2021Q2", "2021Q3", "2021Q4", "2022Q1", "2022Q2", "2022Q3", "2022Q4", "2023Q1", "2023Q2", "2023Q3", "2023Q4", "2024Q1", "2024Q2", "2024Q3", "2024Q4", "2025Q1", "2025Q2", "2025Q3", "2025Q4"],
      capZones: {
        "수도권": [8.86,8.7,8.57,8.44,8.33,8.21,8.14,8.07,7.87,7.67,7.65,7.52,7.56,7.61,7.65,7.84,8.03,8.23,8.34,8.46,8.57,8.68,8.71,8.73,8.75,8.61,8.48,8.5,8.53,8.19,7.83,7.75,7.68,7.72,7.75,7.92,7.93,7.93,7.9,7.85,7.65,7.45,7.41,7.37,7.2,7.21,7.16,7.14,7.14,6.98,6.59,6.34,6.2,6.12,6.18,6.24,6.18,5.98,5.83,5.81,5.88,5.35,5.01,4.94,4.66,4.6,4.47,4.76,4.83,4.71,4.82,5.11,5.22,5.43,5.37,5.38,5.52,5.44,5.31,5.3,5.57,5.43,5.28],
        "전국": [8.84,8.69,8.57,8.45,8.34,8.23,8.18,8.12,7.95,7.78,7.77,7.69,7.71,7.72,7.74,7.9,8.05,8.22,8.31,8.41,8.51,8.6,8.61,8.62,8.62,8.37,8.11,7.92,7.72,7.72,7.59,7.59,7.58,7.65,7.69,7.84,7.85,7.86,7.82,7.73,7.5,7.4,7.39,7.38,7.25,7.3,7.21,7.17,7.13,6.97,6.61,6.37,6.3,6.17,6.2,6.2,6.08,5.89,5.79,5.78,5.81,5.35,5.09,5.02,4.66,4.56,4.5,4.79,4.85,4.79,4.86,5.14,5.24,5.41,5.37,5.38,5.49,5.4,5.24,5.27,5.54,5.49,5.33],
      },
      source: "Rsquare 물류 DB 25.4Q · 매매통계 (딜브릿지 OAAB_MKT_DASH 경유)",
      asOf: "2025-12-31",
      note: "2005 2Q~2025 4Q 분기 Cap Rate. 2026년 이후 공표치 미확보."
    },
    hotel: {
      label: "서울 호텔",
      capPoints: [
        { label: "2001", t: 2001.5, v: 13.5, src: "Lobin — 서울 숙박업 implied cap rate 평균 (2001~2021)" },
        { label: "2021", t: 2021.5, v: 5.3, src: "Lobin — 서울 숙박업 implied cap rate (호텔 4.8%)" },
        { label: "2023-03", t: 2023.2, v: 6.8, src: "CBRE Korea 호텔 리포트 2026-11 — 서울 호텔 캡레이트 중간값" },
        { label: "2024", t: 2024.5, v: 6.9, src: "CBRE Korea 호텔 리포트 2026-11 — 서울 호텔 캡레이트 중간값" },
        { label: "2025", t: 2025.5, v: 5.3, src: "CBRE Korea 호텔 리포트 2026-11 — 서울 호텔 캡레이트 중간값" },
        { label: "2026", t: 2026.2, v: 5.1, src: "CBRE Korea 호텔 리포트 2026-11 — 서울 호텔 캡레이트 중간값(지표 범위 4.7~5.5%)" }
      ],
      source: "CBRE Korea 「객실은 그대로, 가치는 새롭게」 2026-11 · Lobin(2001·2021)",
      asOf: "2026-11",
      note: "서울 호텔 캡레이트 중간값. 2022~2023년 공표치 미확보 구간은 선으로 잇지 않았습니다. 2023-03 6.8% → 2026 5.1% (−168bp)."
    },
    /* 평당가·객실당 참고 지표 — 기준(표본)이 서로 다르므로 계열별로 분리 표기 */
    priceRefs: {
      officePrime: {
        title: "서울 프라임 오피스 연간 매매가 (세빌스)",
        unit: "만원/평",
        base: "2004 = 100",
        points: [
          { label: "2004", v: 975, src: "매일경제 2009-02-07 (세빌스 연평균 매매가)" },
          { label: "2007", v: 1430, src: "매일경제 2009-02-07 (세빌스 연평균 매매가)" },
          { label: "2008", v: 1600, src: "Savills 서울 오피스 브리핑 Q4 2009 — 2008 연간(1~3분기 평균 1,700 → 4분기 1,300)" },
          { label: "2009", v: 1450, src: "Savills 서울 오피스 브리핑 Q4 2009 — 2009 연간" },
          { label: "2010", lo: 1700, hi: 1800, src: "Savills 서울 오피스 브리핑 Q4 2009 — 2010년 전망 범위(확정치 아님)" }
        ],
        note: "2008년 1~3분기 평균 1,700만원 → 4분기 1,300만원(매일경제 2009-02-07). 2010년은 전망 범위로 확정치가 아닙니다."
      },
      officeAvg: {
        title: "서울·분당 오피스 평균 거래 평당가 (알스퀘어)",
        unit: "만원/평",
        base: "2021 = 100",
        points: [
          { label: "2021", v: 2158, src: "RSQUARE 2026 Q1 오피스 마켓리포트" },
          { label: "2022", v: 2641, src: "RSQUARE 2026 Q1 오피스 마켓리포트" },
          { label: "2023", v: 2741, src: "RSQUARE 2026 Q1 오피스 마켓리포트" },
          { label: "2024", v: 2910, src: "RSQUARE 2026 Q1 오피스 마켓리포트" },
          { label: "2025", v: 3126, src: "RSQUARE 2026 Q1 오피스 마켓리포트 (역대 최고)" },
          { label: "2026 1Q", v: 3060, src: "RSQUARE 2026 Q1 오피스 마켓리포트 (전 분기 대비 +2.6%)" }
        ],
        note: "서울·분당 권역 오피스 평균 거래 평당가(알스퀘어 집계). 2021년 이후 5년 새 약 +40%."
      },
      logistics: {
        title: "물류센터 평당가 참고 (수도권 공개 거래·리포트)",
        unit: "만원/평",
        points: [
          { label: "2017", v: 810, note: "홈플러스 안성 물류센터 1,574억·연면적 19,436평 (물류신문 2018-08-17)" },
          { label: "2023", v: 507, note: "청라 로지스틱스 센터 — 브룩필드 6,590억 (연면적 13만평)" },
          { label: "2025", v: 792, note: "청라 로지스틱스 센터 — KKR·크리에이트자산운용 1조300억 (평당 791만)" },
          { label: "2026", v: 586, note: "아레나스 양지 물류센터 — 코람코자산신탁 6,200억 (평당 582~586만)" }
        ],
        note: "단건 거래 기준 참고치로 시장 평균 지수가 아닙니다. 신영에셋 2026-09: 수도권 A급 상온 실거래 평당 500~1,000만원(동남권 550~650·서부·서북부 700~800), 신규 개발원가 800~1,000만원."
      },
      hotel: {
        title: "서울 호텔 평당가·객실당 매매가",
        unit: "만원/평 · 억원/실",
        points: [
          { label: "2024", v: 2494, note: "서울 호텔 3.3㎡당 거래가격 최고치 (젠스타메이트 2024년)" },
          { label: "2025", lo: 2800, hi: 3000, note: "서울 관광호텔 평당 매매가 (알스퀘어 2025 호텔 시장 리포트)" }
        ],
        perRoom: [
          { label: "2022", v: 3.7, note: "젠스타메이트 — 서울 호텔 객실당 거래가격" },
          { label: "2023", v: 2.6, note: "젠스타메이트 — 서울 호텔 객실당 거래가격" },
          { label: "2024", v: 4.0, note: "젠스타메이트 — 서울 호텔 객실당 거래가격" },
          { label: "2025", v: 4.0, note: "젠스타메이트 — 서울 호텔 객실당 거래가격" }
        ],
        note: "객실당 거래가격(서울, 억원/실): 젠스타메이트(2022~2025). CBRE 2026-11: 운영 목적 거래 객실당 중앙값 2022~23 약 2.5억 → 2024~26 약 5.0억."
      }
    }
  };

  /* ── 개별 자산 공개 거래 이력 (공시·실거래·언론 확정 보도만) ─────────────────
     · tx[].date  : YYYY | YYYY-MM | YYYY-MM-DD
     · tx[].priceEok : 억원   · tx[].perPy : 만원/평(연면적 기준)
     · approx:true → 보도된 "약/안팎" 금액
     · assetIds : 딜브릿지 공개 자산 DB의 id (지도 배지·상세 패널 연결) */
  var ASSETS = [
    {"key":"k-twin","name":"더케이트윈타워","aliases":["케이트윈타워","K-Twin Tower","케이트윈"],"sector":"office","zone":"CBD","assetIds":["off-fnd-010"],"gfaPy":25380,"gfaNote":"연면적 8만3,899㎡(2만5,380평)","tx":[{"date":"2014","priceEok":5000,"perPy":1970,"src":"이데일리 2018-02-08 — KKR·림어드바이저스 매입(평당 약 2,000만원)"},{"date":"2018-02","priceEok":7132,"perPy":2810,"src":"한국경제 2026-10-23 — 삼성SRA자산운용 매입(국민연금 코어 펀드)"},{"date":"2026-10-30","priceEok":10500,"perPy":4137,"src":"한국경제 2026-10-23·헤럴드경제 2026-11-26 — 이지스자산운용 인수(10-30 종결)"}]},
    {"key":"seoul-square","name":"서울스퀘어","aliases":["서울스퀘어(구 대우빌딩)"],"sector":"office","zone":"CBD","assetIds":["off-fnd-031"],"gfaPy":40174,"gfaNote":"연면적 13만2,806㎡(4만174평)·지하2~지상23층","tx":[{"date":"2007-07","priceEok":9600,"perPy":2390,"src":"이데일리 2011-01-21·워커스 2019-10-30 — 모건스탠리 매입(9,600억)"},{"date":"2011-01","priceEok":8000,"perPy":1991,"src":"이데일리 2011-01-21·워커스 2019-10-30 — 알파인베스트먼트(8,000억·보도 기준)","approx":true},{"date":"2019-03","priceEok":9882,"perPy":2460,"src":"워커스 2019-10-30 — NH투자증권 인수(9,882억)"},{"date":"2026-02","priceEok":12855,"perPy":3200,"src":"연합뉴스 2026-03-04·세빌스 2026 Q1 — 한국투자리얼에셋운용 인수(1조2,855억)"}]},
    {"key":"state-tower-namsan","name":"스테이트타워 남산","aliases":["스테이트남산","State Tower Namsan"],"sector":"office","zone":"CBD","assetIds":["off-057"],"gfaPy":20204,"gfaNote":"연면적 66,799.1㎡(2만204평)·지하6~지상24층","tx":[{"date":"2012-06","priceEok":4000,"perPy":1980,"src":"파이낸셜뉴스 2026-11-11·매일경제 2026-10-21 — 신한BNP파리바자산운용 선매입(약 4,000억)","approx":true},{"date":"2015-01","priceEok":5030,"perPy":2490,"src":"서울경제 2019-04-25 — 아부다비투자청(ADIA) 인수(5,030억·평당 2,500만)"},{"date":"2019-04","priceEok":5886,"perPy":2913,"src":"서울경제 2019-04-25·연합뉴스 2026-10-07 — 미래에셋자산운용 인수(5,886억)"}]},
    {"key":"taegwang-tower","name":"태광타워","aliases":["태광타워(역삼동)"],"sector":"office","zone":"GBD","assetIds":["off-rst-018","nai-lm-025"],"gfaPy":5262,"gfaNote":"연면적 17,396㎡(5,262평)·지하8~지상15층","tx":[{"date":"2025-04","priceEok":1750,"perPy":3326,"src":"아시아경제·딜사이트 인용 빌딩로그인 — 하나오피스역삼리츠 인수(1,750억·평당 3,326만)"},{"date":"2026-11-20","priceEok":2050,"perPy":3896,"approx":true,"src":"파이낸셜뉴스 2026-11-17 — 미래에셋자산운용 펀드(2,000억원대·매입가 대비 약 +300억, 11-20 종결)"}]},
    {"key":"city-center-tower","name":"씨티센터타워","aliases":["씨티센터타워(옛 쌍용양회빌딩)"],"sector":"office","zone":"CBD","assetIds":["off-fnd-015"],"gfaPy":11063,"gfaNote":"매매대상 3만6,573㎡(1만1,063평)","tx":[{"date":"2007","priceEok":1000,"perPy":904,"src":"서울파이낸스 인용 빌딩로그인 — 쌍용양회 매각(1,000억·보도 기준)"},{"date":"2015-03","priceEok":2060,"perPy":1862,"src":"더벨 2018-05-30·빌딩로그인 — 이지스자산운용 인수(2,060억·당시 보도 평당 1,800만)"},{"date":"2018-05","priceEok":2377,"perPy":2149,"src":"한국경제 2026-08-28·더벨 2018-05-30 — 하나대체투자자산운용 인수(2,377억)"},{"date":"2026-07-30","priceEok":2927,"perPy":2645,"src":"한국경제 2026-08-28·세빌스코리아 — 페트라빌자산운용 인수(2,927억·평당 2,645만)"}]},
    {"key":"pacific-tower","name":"퍼시픽타워","aliases":["퍼시픽타워(옛 명지빌딩·올리브타워)"],"sector":"office","zone":"CBD","assetIds":["off-fnd-011"],"gfaPy":17999,"gfaNote":"연면적 59,500.43㎡(1만7,998평)·지하7~지상23층","tx":[{"date":"2007","priceEok":2600,"perPy":1445,"src":"빌딩로그인 2026-12-02 — 마이다스에셋자산운용 인수(약 2,600억)"},{"date":"2014-12","priceEok":3500,"perPy":1945,"src":"빌딩로그인·서울경제 — 도이치자산운용·알파인베스트먼트 인수(약 3,500억·평당 약 1,920만)","approx":true},{"date":"2018","priceEok":4300,"perPy":2389,"src":"딜사이트 인용 빌딩로그인 — 페블스톤자산운용 인수(약 4,300억)","approx":true},{"date":"2025-07-28","priceEok":5740,"perPy":3189,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"},{"date":"2026-11-30","priceEok":6975,"perPy":3875,"src":"뉴스탑코리아 2026-11-30 — 신한은행 인수(6,975억·평당 3,875만)"}]},
    {"key":"we-work-building","name":"위워크빌딩","aliases":["삼성동 위워크빌딩"],"sector":"office","zone":"GBD","assetIds":["off-fnd-075"],"gfaPy":6088,"gfaNote":"연면적 2만126㎡(6,088평)·지하6~지상19층","tx":[{"date":"2017","priceEok":1250,"perPy":2053,"src":"파이낸셜뉴스 2025-04-04 — 다올자산운용(옛 KTB자산운용) 인수(약 1,250억)","approx":true},{"date":"2020","priceEok":1680,"perPy":2760,"src":"파이낸셜뉴스 2025-04-04 — 하나대체투자자산운용 인수(약 1,680억)","approx":true},{"date":"2025-08","priceEok":2160,"perPy":3550,"src":"딜북뉴스 2025-08-29 — 아시아프라퍼티·어반자산운용 인수(2,160억·평당 3,550만)"}]},
    {"key":"rosedale","name":"로즈데일빌딩","aliases":["수서 로즈데일빌딩"],"sector":"office","zone":"ALL","assetIds":["off-fnd-104"],"gfaPy":16777,"gfaNote":"매각대상 오피스·상업시설 55,463㎡(1만6,777평)","tx":[{"date":"2019-05","priceEok":1880,"perPy":1121,"src":"더벨 2019-05-01·연합뉴스 2026-12-09 — 인트러스투자운용 인수(1,880억)"},{"date":"2026-11-25","priceEok":2700,"perPy":1609,"src":"연합뉴스 2026-12-09·한국경제 2026-12-09 — 스틱얼터너티브자산운용 인수(약 2,700억·평당 1,609만)"}]},
    {"key":"arenas-yangji","name":"아레나스 양지 물류센터","aliases":["양지 물류센터","양지복합물류센터"],"sector":"logistics","zone":"수도권","assetIds":["log-023"],"gfaPy":105791,"gfaNote":"연면적 34만9,722㎡(10만5,791평)·지하2~지상10층","tx":[{"date":"2017-05","priceEok":4100,"perPy":387,"src":"매일경제 2017-05-23 — 이지스자산운용 선매입(약 4,100억, CJ대한통운 15년 장기 임차)"},{"date":"2026-11-25","priceEok":6200,"perPy":586,"src":"디지털데일리·이데일리 2026-11-26 — 코람코자산신탁 인수(6,200억·평당 582~586만, 11-25 종결)"}]},
    {"key":"cheongna-logistics","name":"청라 로지스틱스 센터","aliases":["청라물류센터","청라 로지스틱스 물류센터"],"sector":"logistics","zone":"수도권","assetIds":["log-086","log-084"],"gfaPy":130000,"gfaNote":"연면적 약 43만㎡(13만평)·지하1~지상10층","tx":[{"date":"2023-02","priceEok":6590,"perPy":507,"src":"마켓인사이트 2025-12-30·더벨 — 브룩필드자산운용 인수(6,590억, 준공 후 소유권이전)"},{"date":"2025-12-30","priceEok":10300,"perPy":792,"src":"이투데이·서울경제 2025-12-30 — KKR·크리에이트자산운용 인수(1조300억·평당 791만)"}]},
    {"key":"tmark-grand-myeongdong","name":"티마크그랜드호텔 명동","aliases":["티마크그랜드호텔 명동"],"sector":"hotel","zone":"서울","assetIds":["hotel-op-014"],"gfaPy":null,"gfaNote":"4성 호텔(명동)","tx":[{"date":"2016","priceEok":1980,"src":"Savills Korea 1H2024 호텔 리포트 — 하나대체투자자산운용 인수(1,980억)"},{"date":"2024","priceEok":2282,"src":"Savills Korea 1H2024 호텔 리포트 — 그라비티AMC·엔젤고든 인수(2,282억)"}]},
    {"key":"voco-myeongdong","name":"VOCO 서울 명동","aliases":["보코 서울 명동"],"sector":"hotel","zone":"서울","assetIds":["hotel-op-016"],"gfaPy":null,"gfaNote":"576실","tx":[{"date":"2023-11","priceEok":2282,"src":"한국경제 2026-11-20 — 2023-11 인수(2,282억)"},{"date":"2026-06","priceEok":3686,"src":"한국경제 2026-11-20 — 2026-06 매각(3,686억·객실당 약 6.4억)"}]},
    {"key":"fine-avenue-a","name":"파인에비뉴 A동","aliases":["파인에비뉴"],"sector":"office","zone":"CBD","assetIds":["off-fnd-105"],"gfaPy":19897,"gfaNote":"연면적 6만5,774㎡(약 1만9,897평)","tx":[{"date":"2026-09","priceEok":8000,"perPy":4021,"src":"파이낸셜뉴스 2026-11-11·RSQUARE 2026 Q3 — MDM자산운용 인수(약 8,000억·평당 약 4,020만)"}]},
    {"key":"signature-tower","name":"시그니처타워","aliases":["시그니처타워(종로)"],"sector":"office","zone":"CBD","assetIds":["off-fnd-005"],"gfaPy":30251,"gfaNote":"평당 3,420만원 기준 환산(약 3.0만평)","tx":[{"date":"2025","priceEok":10346,"perPy":3420,"src":"뉴시스 2026-07-13 — 2025년 매각 1조346억원·추산 평당 약 3,420만원"}],"divYieldPct":5.53,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — KB스타리츠 연환산배당률","divAsOf":"2026-07-31"},
    {"key":"metro-tower","name":"메트로타워","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-fnd-088"],"gfaPy":12445,"gfaNote":"평당 3,339만원 기준 환산(약 1만2,445평)","tx":[{"date":"2024-03","priceEok":4155,"perPy":3339,"src":"Savills 서울 프라임 오피스 2024 Q1 — 이지스자산운용 인수(4,155억·평당 3,339만)"}]},
    {"key":"majestar-1","name":"마제스타시티 타워1","aliases":["마제스타시티타워원"],"sector":"office","zone":"ALL","assetIds":["off-rst-019"],"gfaPy":14090,"gfaNote":"연면적 46,581㎡(1만4,090평)","tx":[{"date":"2023-12","priceEok":5200,"perPy":3690,"src":"Savills 서울 프라임 오피스 2023 Q4 — 코람코자산신탁·NH투자증권 인수(5,200억·평당 3,690만)"}]},
    {"key":"samsung-sds-tower","name":"삼성SDS 잠실타워","aliases":["삼성SDS타워"],"sector":"office","zone":"ALL","assetIds":["off-048"],"gfaPy":30110,"gfaNote":"매각면적 3만110평","tx":[{"date":"2023-12","priceEok":8500,"perPy":2823,"src":"Savills 서울 프라임 오피스 2023 Q4 — KB자산운용 인수(8,500억·평당 2,823만)"}]},
    {"key":"musinsa-e1","name":"무신사 캠퍼스 E1","aliases":["무신사캠퍼스 E1"],"sector":"office","zone":"ALL","assetIds":["off-056"],"gfaPy":3186,"gfaNote":"매각면적 3,186평","tx":[{"date":"2023-12","priceEok":1115,"perPy":3500,"src":"Savills 서울 프라임 오피스 2023 Q4 — 매각 후 재임대(1,115억·평당 3,500만)"}]},
    {"key":"etibus-tower","name":"에티버스 타워","aliases":["에티버스타워"],"sector":"office","zone":"CBD","assetIds":["off-rst-051"],"gfaPy":13757,"gfaNote":"연면적 45,477㎡(1만3,757평)","tx":[{"date":"2026-03","priceEok":2647,"perPy":1924,"src":"RSQUARE 2026 Q1 오피스 마켓리포트 — 코람코자산신탁 인수(2,647억·보도 평당 2,271만; 연면적 13,757평 기준 환산 1,924만)"}]},
    {"key":"ksquare-gangnam2","name":"케이스퀘어 강남Ⅱ","aliases":["케이스퀘어강남2","K스퀘어 강남2"],"sector":"office","zone":"GBD","assetIds":["off-fnd-024"],"gfaPy":6638,"gfaNote":"연면적 6,638평","tx":[{"date":"2026-03","priceEok":3550,"perPy":5348,"src":"RSQUARE 2026 Q1 오피스 마켓리포트 — 한웰(다이소) 인수(3,550억·평당 5,348만·GBD 역대 2위)"}]},
    {"key":"semicolon-mullae","name":"세미콜론 문래","aliases":["세미콜론문래"],"sector":"office","zone":"ALL","assetIds":["off-fnd-063"],"gfaPy":29990.1,"gfaNote":"","tx":[{"date":"2026-08","priceEok":6148,"src":"Savills 서울 프라임 오피스 2026 Q3 — KB자산운용 인수(6,148억·Share Deal)"}]},
    {"key":"icheon-deokpyeong","name":"이천 덕평 물류센터","aliases":["이천 덕평 물류센터 (롯데 덕평물류밸류애드PFV)"],"sector":"logistics","zone":"수도권","assetIds":["log-fnd-032"],"gfaPy":17712,"gfaNote":"기존 연면적 17,712평(A·B·C동)","tx":[{"date":"2022-02","priceEok":1300,"perPy":734,"src":"딜브릿지 공개 DB·공개 보도 — 2022-02 인수 1,300억원"}]},
    {"key":"logiport-osan","name":"로지포트 오산 물류센터","aliases":["로지포트 오산","로지포트 오산 (퍼시픽)"],"sector":"logistics","zone":"수도권","assetIds":["log-060","log-090"],"gfaPy":12078,"gfaNote":"연면적 39,927㎡(1만2,078평)","tx":[{"date":"2024-02","priceEok":1250,"perPy":1035,"src":"딜브릿지 공개 DB — 퍼시픽 1,250억원 인수(2024-02)"}]},
    {"key":"arenas-yeongjong","name":"아레나스 영종 항공물류센터","aliases":["아레나스 영종"],"sector":"logistics","zone":"수도권","assetIds":["log-068"],"gfaPy":56297,"gfaNote":"연면적 5만6,297평","tx":[{"date":"2026-03","priceEok":4320,"perPy":767,"src":"한국경제 2026-09-22 — 2026 1분기 4,320억·평당 767만(신영에셋 보고서 인용)"}]},
    {"key":"logispoint-hobeop","name":"로지스포인트 호법A","aliases":["로지스포인트 호법","로지스포인트 호법A (마스턴에서 인수)"],"sector":"logistics","zone":"수도권","assetIds":["log-091"],"gfaPy":15015,"gfaNote":"연면적 1만5,015평","tx":[{"date":"2026-03","priceEok":790,"perPy":526,"src":"한국경제 2026-09-22 — 2026 1분기 790억·평당 523만(스타우드캐피털 투자)"}]},
    {"key":"mighty-myeongdong","name":"명동 마이티빌딩","aliases":["명동 마이티빌딩 (호텔·리테일)"],"sector":"hotel","zone":"서울","assetIds":["hotel-mighty-myeongdong"],"gfaPy":1326.3,"gfaNote":"연면적 4,384.45㎡(1,326.3평)·지하2~지상9층","tx":[{"date":"2026-12-10","priceEok":700,"perPy":5278,"src":"딜브릿지 공개 DB — 실거래 신고 700억원(계약 2026-11-23·2026-12-10 완료); 대지 평당 4억6,663만"}]},
    {"key":"maison-glad-jeju","name":"메종글래드 제주","aliases":["메종글래드 제주 (매수 파라다이스 출자 펀드)"],"sector":"hotel","zone":"제주","assetIds":["hotel-op-118"],"gfaPy":null,"gfaNote":"510실","tx":[{"date":"2026-12-03","priceEok":2200,"src":"딜브릿지 공개 DB — 2026-12-03 공시 2,200억원(토지·건물, 잔금 2026-12-18)"}]},
    {"key":"shilla-stay-gwanghwamun","name":"신라스테이 광화문(광화문 G타워)","aliases":["신라스테이 광화문"],"sector":"hotel","zone":"서울","assetIds":["hotel-op-003"],"gfaPy":null,"gfaNote":"338실 · 3성","tx":[{"date":"2024-02","priceEok":1460,"approx":true,"src":"Savills Korea 1H2024 호텔 리포트 — 신한리츠운용, 광화문 G타워 2,890억 중 호텔 부분 약 1,460억(면적비 추정)"}],"divYieldPct":5.72,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한서부티엔디리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"off-035","name":"BNK금융타워(구. 삼성생명 여의도빌딩)","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-035"],"gfaPy":12209.2,"gfaNote":"매각면적 11,994평","tx":[{"date":"2019-12-20","priceEok":2715,"perPy":2224,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-054","name":"오렌지센터","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-fnd-054"],"gfaPy":10337.2,"gfaNote":"","tx":[{"date":"2020-01-15","priceEok":2520,"perPy":2438,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"},{"date":"2026-05-20","priceEok":3500,"perPy":3386,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}],"divYieldPct":6.98,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 한화리츠 연환산배당률","divAsOf":"2026-04-30"},
    {"key":"off-004","name":"그랜드센트럴","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-004"],"gfaPy":37925.3,"gfaNote":"매각면적 37,925평","tx":[{"date":"2020-07-17","priceEok":9393.3,"perPy":2477,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-015","name":"신한L타워","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-015"],"gfaPy":9327.1,"gfaNote":"매각면적 9,327평","tx":[{"date":"2020-09-11","priceEok":2798.1,"perPy":3000,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-fnd-076","name":"KB금융타워","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-fnd-076"],"gfaPy":12233.1,"gfaNote":"","tx":[{"date":"2020-10-15","priceEok":2666,"perPy":2179,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-011","name":"하나증권빌딩","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-rst-011"],"gfaPy":21122.5,"gfaNote":"연면적 69,826㎡","tx":[{"date":"2020-11-06","priceEok":4858,"perPy":2300,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"},{"date":"2026-06-09","priceEok":8112,"perPy":3840,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-034","name":"오투타워(구. HP빌딩)","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-034"],"gfaPy":13569.9,"gfaNote":"매각면적 13,260평","tx":[{"date":"2021-04-02","priceEok":3360,"perPy":2476,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-012","name":"삼일빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-012"],"gfaPy":10590.7,"gfaNote":"매각면적 10,649평","tx":[{"date":"2021-05-31","priceEok":4420,"perPy":3500,"src":"파이낸셜뉴스 2021-05-31·이데일리 2021-07-23 — NH아문디자산운용 인수(4,420억)"}]},
    {"key":"off-023","name":"강남P타워(SPC1945)","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-023"],"gfaPy":13360.7,"gfaNote":"매각면적 13,338평","tx":[{"date":"2022-01-18","priceEok":4252,"perPy":3187,"src":"딜사이트 2022-02-15 — 코람코지속성장오피스리츠 인수(약 4,245억)"}]},
    {"key":"off-066","name":"에이프로스퀘어","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-066"],"gfaPy":8234.2,"gfaNote":"매각면적 8,234평","tx":[{"date":"2022-05-18","priceEok":3080,"perPy":3741,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-026","name":"에이플러스에셋타워(DF타워)","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-026"],"gfaPy":9049.6,"gfaNote":"매각면적 9,050평","tx":[{"date":"2022-06-03","priceEok":4300,"perPy":4752,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-016","name":"웨스트게이트타워","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-016"],"gfaPy":9113.3,"gfaNote":"매각면적 9,113평","tx":[{"date":"2022-06-08","priceEok":2280,"perPy":2502,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-018","name":"순화타워","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-018"],"gfaPy":6586.2,"gfaNote":"매각면적 6,586평","tx":[{"date":"2022-06-21","priceEok":1860,"perPy":2824,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-059","name":"서울시티타워","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-059"],"gfaPy":18096,"gfaNote":"매각면적 18,153평","tx":[{"date":"2022-07-18","priceEok":4901.4,"perPy":2709,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-057","name":"종로타워","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-057"],"gfaPy":18331.7,"gfaNote":"연면적 60,601㎡","tx":[{"date":"2022-10-19","priceEok":6215,"perPy":3390,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}],"divYieldPct":5.93,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — SK리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"off-006","name":"콘코디언 빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-006"],"gfaPy":18360.4,"gfaNote":"매각면적 18,360평","tx":[{"date":"2023-04-13","priceEok":6291.8,"perPy":3427,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-066","name":"동화빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-fnd-066"],"gfaPy":5742.4,"gfaNote":"","tx":[{"date":"2023-04-13","priceEok":1310.6,"perPy":2282,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-021","name":"오토웨이타워","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-021"],"gfaPy":14435.7,"gfaNote":"매각면적 14,311평","tx":[{"date":"2023-04-23","priceEok":1906,"perPy":4122,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-058","name":"남산소월타워(구. SK남산그린빌","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-058"],"gfaPy":17416.3,"gfaNote":"매각면적 17,747평","tx":[{"date":"2023-04-30","priceEok":4790,"perPy":2750,"src":"서울경제 2025-03-25·매일경제 2025-03-25 — KKR 인수(약 4,790억)"}]},
    {"key":"off-019","name":"씨티뱅크센터","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-019"],"gfaPy":5974.6,"gfaNote":"매각면적 5,975평","tx":[{"date":"2023-10-23","priceEok":1673,"perPy":2800,"src":"쿠시먼앤드웨이크필드 2023 Q3·파이낸셜투데이 2024-01-31 — KB스타리츠 편입(1,673억)"}],"divYieldPct":5.53,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — KB스타리츠 연환산배당률","divAsOf":"2026-07-31"},
    {"key":"off-rst-023","name":"HSBC빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-023"],"gfaPy":11406.7,"gfaNote":"연면적 24,812㎡","tx":[{"date":"2023-11-30","priceEok":1810,"perPy":1587,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-fnd-074","name":"아이콘역삼","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-fnd-074"],"gfaPy":5922.8,"gfaNote":"","tx":[{"date":"2024-03-29","priceEok":2043.4,"perPy":3450,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-037","name":"위워크타워","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-fnd-037"],"gfaPy":4559.8,"gfaNote":"","tx":[{"date":"2024-05-10","priceEok":1470,"perPy":3224,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-041","name":"보령빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-041"],"gfaPy":9256.7,"gfaNote":"연면적 30,601㎡","tx":[{"date":"2024-06-26","priceEok":1315,"perPy":1421,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-063","name":"다동 패스트파이브타워","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-063"],"gfaPy":4567.3,"gfaNote":"매각면적 4,572평","tx":[{"date":"2024-07-18","priceEok":1192.6,"perPy":2611,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-007","name":"센터플레이스","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-007"],"gfaPy":12868.9,"gfaNote":"연면적 32,718㎡","tx":[{"date":"2024-10-15","priceEok":2513,"perPy":1953,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-096","name":"NH농협캐피탈빌딩","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-fnd-096"],"gfaPy":6261.9,"gfaNote":"","tx":[{"date":"2024-11-15","priceEok":1405,"perPy":2244,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-043","name":"코레이트타워","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-rst-043"],"gfaPy":10582.6,"gfaNote":"연면적 34,984㎡","tx":[{"date":"2024-12-10","priceEok":4459,"perPy":4214,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-101","name":"센터포인트강남","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-fnd-101"],"gfaPy":8181.4,"gfaNote":"","tx":[{"date":"2024-12-13","priceEok":3519,"perPy":4301,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-081","name":"삼성중공업 판교 R&D센터","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-rst-081"],"gfaPy":17381.8,"gfaNote":"연면적 57,685㎡","tx":[{"date":"2024-12-16","priceEok":4000,"perPy":2301,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}],"divYieldPct":7.2,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 이지스밸류플러스리츠 연환산배당률","divAsOf":"2026-08-31"},
    {"key":"off-fnd-019","name":"강남파이낸스플라자","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-fnd-019"],"gfaPy":7314.3,"gfaNote":"","tx":[{"date":"2024-12-27","priceEok":2760,"perPy":3773,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-099","name":"방배빌딩","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-fnd-099"],"gfaPy":5628.2,"gfaNote":"","tx":[{"date":"2025-01-10","priceEok":750,"perPy":1333,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-083","name":"크리스탈스퀘어","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-fnd-083"],"gfaPy":5573,"gfaNote":"","tx":[{"date":"2025-02-14","priceEok":2068,"perPy":3711,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-059","name":"363강남타워","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-fnd-059"],"gfaPy":3452.6,"gfaNote":"연면적 3,452.57평 · 지상16층 / 지하5층","tx":[{"date":"2025-02-20","priceEok":1486,"perPy":4304,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-055","name":"남산스퀘어","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-fnd-055"],"gfaPy":22764,"gfaNote":"","tx":[{"date":"2025-02-26","priceEok":5805,"perPy":2550,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-092","name":"정안빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-fnd-092"],"gfaPy":4745.5,"gfaNote":"","tx":[{"date":"2025-03-21","priceEok":1315.7,"perPy":2773,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-042","name":"크레센도빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-042"],"gfaPy":16538.4,"gfaNote":"연면적 54,672㎡","tx":[{"date":"2025-04-15","priceEok":5566.9,"perPy":3366,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-004","name":"수송스퀘어","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-fnd-004"],"gfaPy":15219.7,"gfaNote":"","tx":[{"date":"2025-04-22","priceEok":5225.5,"perPy":3433,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-037","name":"하이트진로 서초사옥","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-rst-037"],"gfaPy":11215.6,"gfaNote":"연면적 27,421㎡","tx":[{"date":"2025-05-14","priceEok":2400,"perPy":2140,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}],"divYieldPct":7.1,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — NH올원리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"off-rst-053","name":"삼원타워","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-rst-053"],"gfaPy":12512.9,"gfaNote":"연면적 18,954㎡","tx":[{"date":"2025-05-27","priceEok":2006,"perPy":3484,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-013","name":"KDB생명타워","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-fnd-013"],"gfaPy":24936.4,"gfaNote":"","tx":[{"date":"2025-05-30","priceEok":6744,"perPy":2704,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-032","name":"BNK디지털타워","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-rst-032"],"gfaPy":11277.9,"gfaNote":"연면적 37,182㎡","tx":[{"date":"2025-06-25","priceEok":4578,"perPy":4059,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-fnd-072","name":"CJ제일제당센터","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-fnd-072"],"gfaPy":24316.6,"gfaNote":"","tx":[{"date":"2025-06-27","priceEok":6580,"perPy":2706,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-078","name":"판교테크원타워","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-rst-078"],"gfaPy":59664.1,"gfaNote":"연면적 197,237㎡","tx":[{"date":"2025-09-11","priceEok":19820.4,"perPy":3322,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}],"divYieldPct":34.94,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — NH프라임리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"off-080","name":"을지파이낸스센터","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-080"],"gfaPy":20416.3,"gfaNote":"연면적 67,508㎡(2만420평) · 지하8~지상24층 · 2029년 준공 예정","tx":[{"date":"2026-12-08","priceEok":8439,"perPy":4130,"src":"두산 이사회 2026-11-26·블로터 2026-11-29 — 두산 매수(8,439억·평당 4,130만원)"}]},
    {"key":"off-fnd-006","name":"씨티플라자","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-fnd-006"],"gfaPy":4495.6,"gfaNote":"","tx":[{"date":"2025-10-15","priceEok":1350,"perPy":3003,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-061","name":"흥국생명빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-061"],"gfaPy":21796.4,"gfaNote":"연면적 72,054㎡","tx":[{"date":"2025-10-17","priceEok":7193,"perPy":3300,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-056","name":"알파빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-fnd-056"],"gfaPy":4089.5,"gfaNote":"","tx":[{"date":"2025-10-30","priceEok":1175,"perPy":2873,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-048","name":"삼성동빌딩","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-rst-048"],"gfaPy":9279.4,"gfaNote":"연면적 30,676㎡","tx":[{"date":"2025-11-04","priceEok":3507,"perPy":3779,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-034","name":"소노타워","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-rst-034"],"gfaPy":10327.5,"gfaNote":"연면적 34,140㎡","tx":[{"date":"2025-11-14","priceEok":2500,"perPy":2421,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-071","name":"분당두산타워","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-rst-071"],"gfaPy":38886.5,"gfaNote":"연면적 128,551㎡","tx":[{"date":"2025-12-15","priceEok":7900,"perPy":2032,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-079","name":"여의도파이낸스타워","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-fnd-079"],"gfaPy":13210,"gfaNote":"","tx":[{"date":"2025-12-17","priceEok":3567,"perPy":2700,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}],"divYieldPct":5.53,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — KB스타리츠 연환산배당률","divAsOf":"2026-07-31"},
    {"key":"off-rst-049","name":"유진마포빌딩","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-rst-049"],"gfaPy":6850.7,"gfaNote":"연면적 22,647㎡","tx":[{"date":"2026-01-07","priceEok":1330,"perPy":1941,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"deal-1130-baseseongsu","name":"베이스성수 2~4층 (거래완료)","aliases":[],"sector":"office","zone":"ALL","assetIds":["deal-1130-baseseongsu"],"gfaPy":5059.8,"gfaNote":"1,643평","tx":[{"date":"2026-02-13","priceEok":1610,"perPy":3182,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-fnd-033","name":"을지트윈타워 서관","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-fnd-033"],"gfaPy":26149.8,"gfaNote":"","tx":[{"date":"2026-04-22","priceEok":6570,"perPy":2512,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-045","name":"한누리 빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-045"],"gfaPy":3934.9,"gfaNote":"연면적 13,008㎡","tx":[{"date":"2026-06-12","priceEok":1080,"perPy":2745,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"off-rst-036","name":"에이원타워 당산","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-rst-036"],"gfaPy":8467.6,"gfaNote":"연면적 27,992㎡","tx":[{"date":"2026-07-31","priceEok":1630,"perPy":1925,"src":"CM DA1 거래사례 261030 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}],"divYieldPct":6.05,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 삼성FN리츠 연환산배당률","divAsOf":"2026-07-31"},
    {"key":"log-024","name":"인천 항동 드림물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-024"],"gfaPy":40326.2,"gfaNote":"연면적 40,326평","tx":[{"date":"2025-01-07","priceEok":2300,"perPy":570,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"rs-cum-073","name":"메가와이즈 청라","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["rs-cum-073"],"gfaPy":43213,"gfaNote":"연면적 43,213평(142,853㎡) · 대지 7,907평 · 지상10/지하1","tx":[{"date":"2025-02-11","priceEok":2250,"perPy":521,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"log-fnd-101","name":"삼성로지스 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-fnd-101"],"gfaPy":10350.3,"gfaNote":"연면적 약 10,350.3평","tx":[{"date":"2025-03-10","priceEok":538,"perPy":520,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"uflow-RG202510245098","name":"이천 회억리 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["uflow-RG202510245098"],"gfaPy":13530.8,"gfaNote":"연면적 44,730.47㎡(13,531평) · 임대가용 12,319.8평","tx":[{"date":"2025-01-23","priceEok":800,"perPy":591,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"uflow-RG202506264982","name":"시흥 시화 MTV 2BL 복합물류센터(그린웨이브)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["uflow-RG202506264982"],"gfaPy":71277.1,"gfaNote":"연면적 235,626.84㎡(71,277.1평) · 임대가용 51,268.4평","tx":[{"date":"2025-03-06","priceEok":4750,"perPy":666,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"rs-cum-016","name":"애월읍 장전리 772-1 창고","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["rs-cum-016"],"gfaPy":4942.2,"gfaNote":"연면적 1,499평(4,957㎡) · 대지 2,993평 · 지상2/지하1","tx":[{"date":"2025-06-19","priceEok":485,"perPy":981,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"uflow-RG202506204977","name":"천안 율금리 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["uflow-RG202506204977"],"gfaPy":18910.2,"gfaNote":"연면적 62,513.2㎡(18,910.2평) · 임대가용 19,497.5평","tx":[{"date":"2025-08-21","priceEok":1030,"perPy":545,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"uflow-RG202601225167","name":"광주 연산동 TIL물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["uflow-RG202601225167"],"gfaPy":27804.3,"gfaNote":"연면적 91,915.13㎡(27,804.3평) · 임대가용 81,498.2평","tx":[{"date":"2025-09-19","priceEok":920,"perPy":331,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"rs-cum-072","name":"로지스포인트 대구 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["rs-cum-072"],"gfaPy":22712.4,"gfaNote":"연면적 22,712평(75,082㎡) · 대지 5,332평 · 지상5/지하2","tx":[{"date":"2025-08-29","priceEok":1790,"perPy":788,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"deal-1116-jincheon","name":"진천 삼덕리 물류센터 (거래완료)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["deal-1116-jincheon"],"gfaPy":15192.7,"gfaNote":"2,903평","tx":[{"date":"2025-09-26","priceEok":525.1,"perPy":346,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"rs-cum-062","name":"로지스포인트 서운 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["rs-cum-062"],"gfaPy":16432.7,"gfaNote":"연면적 16,433평(54,323㎡) · 대지 7,739평 · 지상3/지하2","tx":[{"date":"2025-09-25","priceEok":1000,"perPy":609,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"rs-cum-093","name":"여주 점봉동 621 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["rs-cum-093"],"gfaPy":36949.3,"gfaNote":"연면적 36,949평(122,147㎡) · 대지 15,170평 · 지상4/지하3","tx":[{"date":"2025-11-17","priceEok":2200,"perPy":595,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"log-072","name":"안성 성은리 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-072"],"gfaPy":null,"gfaNote":"연면적 35,019평","tx":[{"date":"2026-1H","priceEok":2150,"src":"Rsquare 물류 DB 25.4Q 매매사례·보도 확정(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"log-042","name":"로지스포인트 신해리","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-042"],"gfaPy":null,"gfaNote":"연면적 15,997평(52,882㎡)","tx":[{"date":"2026-07","priceEok":1190,"perPy":744,"src":"딜사이트 2026-07-06·서울경제 2026-08-27 — 1,190억 인수"}]},
    {"key":"rs-cum-056","name":"화도 저온물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["rs-cum-056"],"gfaPy":null,"gfaNote":"연면적 12,194평(40,311㎡) · 대지 4,757평 · 지상4/지하2","tx":[{"date":"2026-1H","priceEok":1050,"src":"Rsquare 물류 DB 25.4Q 매매사례 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"hotel-op-024","name":"하얏트 리젠시 인천 파라다이스시티(구 그랜드 하얏트 인천 웨스트타워)","aliases":[],"sector":"hotel","zone":"기타","assetIds":["hotel-op-024"],"gfaPy":null,"gfaNote":"501실 · 5성","tx":[{"date":"2026-1Q","priceEok":2100,"src":"더벨 리그테이블 2026-03-31 / 딜사이트 2026-04-10 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"hotel-op-005","name":"신라스테이 서대문","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-005"],"gfaPy":null,"gfaNote":"319실 · 3성","tx":[{"date":"2026-1Q","priceEok":1460,"src":"딜사이트 리그테이블 2026-04-10 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"hotel-op-013","name":"호텔 U5(→머큐어 앰배서더 동대문)","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-013"],"gfaPy":null,"gfaNote":"297실 · 2성","tx":[{"date":"2026-1H","priceEok":1450,"src":"더벨 리그테이블 2026-08-24 — 거래종결(딜브릿지 시장분석 대시보드 공개)"}]},
    {"key":"ret-fnd-056","name":"이마트 천호점-구분소유","aliases":[],"sector":"retail","zone":"서울","assetIds":["ret-fnd-056"],"gfaPy":null,"gfaNote":"","tx":[{"date":"2026-08","priceEok":1666,"src":"테넌트뉴스(알스퀘어 RA 실거래 집계) 2026-10-14 — 거래종결"}]},
    {"key":"off-082","name":"여의도 JB금융그룹 사옥 (매수 KT에스테이트)","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-082"],"gfaPy":null,"gfaNote":"대지 1,398㎡(약 423평) · 연면적 1만1,508㎡(약 3,481평) · 지하4~지상14층 · 현 용적률 511.23%(여의도 금융특정개발진흥지구 최대 1,200% 이상 가능)","tx":[{"date":"2026-12-04","priceEok":1510,"perPy":4330,"src":"마켓인사이트 2026-12-04·SPI 2026-12-04 — KT에스테이트 인수(클로징)"}]},
    {"key":"log-fnd-115","name":"롯데 덕평 물류센터 (매수 코람코자산신탁)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-fnd-115"],"gfaPy":null,"gfaNote":"지하3층~지상4층 · 연면적 12만9,390㎡(3만9,140평) · 2016년 준공","tx":[{"date":"2026-12-04","priceEok":2622,"perPy":670,"src":"연합뉴스 2026-12-05·SPI 2026-12-04 — 코람코자산신탁 인수(클로징)"}]},
    {"key":"log-20261208-wonchang","name":"그레이트 원창 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-20261208-wonchang"],"gfaPy":null,"gfaNote":"대지 27,351㎡(8,274평) · 연면적 111,959㎡(3만3,868평) · 지하1~지상10층 · 2023-11-02 준공 · 100% 저온","tx":[{"date":"2026-11-11","priceEok":1580,"perPy":466,"src":"파이낸셜뉴스 2026-12-07·이데일리 2026-12-07 — 큐브인더스트리얼자산운용 인수(소유권 이전)"}]},
    {"key":"deal-1019-vblex","name":"브이블렉스빌딩 (거래완료)","aliases":[],"sector":"office","zone":"GBD","assetIds":["deal-1019-vblex"],"gfaPy":null,"gfaNote":"건물 8,119평 / 토지 512평","tx":[{"date":"2026-10-07","priceEok":4230,"perPy":5210,"src":"매일경제 2026-08-10·NAI 주간계약현황 2026-10-19 — 비즈코 인수(거래완료)"}]},
    {"key":"off-083","name":"KB영등포타워 (SSG닷컴 본사)","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-083"],"gfaPy":null,"gfaNote":"연면적 1만3,786㎡(약 4,170평) / 지하5~지상8층 / 2024-09-05 사용승인","tx":[{"date":"2024-06-30","priceEok":831,"perPy":2000,"src":"파이낸셜뉴스 2026-12-04 — 2024년 KB자산운용 인수(831억원)"}]},
    {"key":"off-rst-079","name":"그레이츠 판교","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-rst-079"],"gfaPy":null,"gfaNote":"연면적 99,416㎡","tx":[{"date":"2018-04","priceEok":5182,"src":"신한알파리츠 사업보고서(DART)·대신증권 Corp Day 2026.03 — 그레이츠 판교 취득"}],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-020","name":"그레이츠 청계(구. 대일빌딩)","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-020"],"gfaPy":null,"gfaNote":"매각면적 2,688평","tx":[{"date":"2020-03","priceEok":680,"src":"신한알파리츠 사업보고서(DART)·대신증권 Corp Day 2026.03 — 그레이츠 청계 취득"}],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-rst-002","name":"트윈시티 남산","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-rst-002"],"gfaPy":null,"gfaNote":"연면적 91,299㎡","tx":[{"date":"2020-08","priceEok":2386,"src":"신한알파리츠 사업보고서(DART)·대신증권 Corp Day 2026.03 — 트윈시티 남산 취득"}],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-rst-003","name":"삼성화재 역삼빌딩","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-rst-003"],"gfaPy":null,"gfaNote":"연면적 17,447㎡","tx":[{"date":"2021-03","priceEok":1584,"src":"신한알파리츠 사업보고서(DART)·대신증권 Corp Day 2026.03 — 삼성화재 역삼빌딩 취득"}],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-010","name":"그레이츠 숭례(구. 와이즈타워)","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-010"],"gfaPy":null,"gfaNote":"매각면적 12,802평","tx":[{"date":"2021-09","priceEok":3330,"src":"신한알파리츠 사업보고서(DART)·대신증권 Corp Day 2026.03 — 그레이츠 숭례 취득"}],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"hotel-op-001","name":"콘래드 서울","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-001"],"gfaPy":null,"gfaNote":"434실 · 5성","tx":[{"date":"","priceEok":4150,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"hotel-op-007","name":"나인트리 호텔 동대문","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-007"],"gfaPy":null,"gfaNote":"219실 · 3성","tx":[{"date":"","priceEok":540,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"hotel-op-008","name":"그랜드 머큐어 앰배서더 서울 용산","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-008"],"gfaPy":null,"gfaNote":"202실 · 5성","tx":[{"date":"","priceEok":1808,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.72,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한서부티엔디리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"hotel-op-010","name":"포포인츠 바이 쉐라톤 서울 구로","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-010"],"gfaPy":null,"gfaNote":"201실 · 4성","tx":[{"date":"","priceEok":859,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"hotel-op-011","name":"L7 강남타워(L7 호텔 강남)","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-011"],"gfaPy":null,"gfaNote":"333실 · 4성","tx":[{"date":"","priceEok":3300,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"hotel-op-012","name":"L7 홍대(롯데호텔 L7 홍대)","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-012"],"gfaPy":null,"gfaNote":"340실 · 4성","tx":[{"date":"","priceEok":2650,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"hotel-op-015","name":"머큐어 앰배서더 서울 홍대","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-015"],"gfaPy":null,"gfaNote":"270실 · 4성","tx":[{"date":"","priceEok":2620,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"hotel-op-017","name":"유니언호텔(선유도)","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-017"],"gfaPy":null,"gfaNote":"146실(공유오피스 95실 → 146실 용도전환) · 힐튼 소프트브랜드","tx":[{"date":"","priceEok":530,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"hotel-op-019","name":"이비스 앰배서더 서울 명동","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-019"],"gfaPy":null,"gfaNote":"279실 · 3성","tx":[{"date":"","priceEok":4085,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"hotel-op-022","name":"맹그로브 신설(호텔업)","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-022"],"gfaPy":null,"gfaNote":"311실 · 2성","tx":[{"date":"","priceEok":723,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"hotel-op-023","name":"맹그로브 동대문(호텔업)","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-023"],"gfaPy":null,"gfaNote":"177실 · 2성","tx":[{"date":"","priceEok":391,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"hotel-op-065","name":"파라스파라 서울(구 그랜드힐튼)","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-065"],"gfaPy":null,"gfaNote":"5성","tx":[{"date":"","priceEok":4200,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-001","name":"고양 물류센터(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-001"],"gfaPy":null,"gfaNote":"연면적 60,402평","tx":[{"date":"","priceEok":4780,"perPy":791,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-002","name":"부천 저온물류센터(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-002"],"gfaPy":null,"gfaNote":"연면적 17,625평","tx":[{"date":"","priceEok":1970,"perPy":1118,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-003","name":"안성 물류센터 1(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-003"],"gfaPy":null,"gfaNote":"연면적 28,818평","tx":[{"date":"","priceEok":1600,"perPy":555,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-004","name":"안성 물류센터 2(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-004"],"gfaPy":null,"gfaNote":"연면적 46,885평","tx":[{"date":"","priceEok":3245,"perPy":692,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-005","name":"용인 물류센터 1(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-005"],"gfaPy":null,"gfaNote":"연면적 21,183평","tx":[{"date":"","priceEok":1290,"perPy":609,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-006","name":"이천 물류센터 2(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-006"],"gfaPy":null,"gfaNote":"연면적 10,093평","tx":[{"date":"","priceEok":490,"perPy":485,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-007","name":"이천 물류센터 3(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-007"],"gfaPy":null,"gfaNote":"연면적 5,572평","tx":[{"date":"","priceEok":285,"perPy":511,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-008","name":"이천 물류센터 5(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-008"],"gfaPy":null,"gfaNote":"연면적 25,575평","tx":[{"date":"","priceEok":1983,"perPy":775,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-009","name":"평택 물류센터(REF)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-009"],"gfaPy":null,"gfaNote":"연면적 13,071평","tx":[{"date":"","priceEok":845,"perPy":646,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-010","name":"김해 물류센터 1(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-010"],"gfaPy":null,"gfaNote":"연면적 7,785평","tx":[{"date":"","priceEok":460,"perPy":591,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-011","name":"안성 물류센터 3(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-011"],"gfaPy":null,"gfaNote":"연면적 19,262평","tx":[{"date":"","priceEok":1270,"perPy":659,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-012","name":"안성 물류센터 4(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-012"],"gfaPy":null,"gfaNote":"연면적 8,180평","tx":[{"date":"","priceEok":590,"perPy":721,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-013","name":"김해 물류센터 2(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-013"],"gfaPy":null,"gfaNote":"연면적 12,082평","tx":[{"date":"","priceEok":712,"perPy":589,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-014","name":"용인 물류센터 2(REF)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-014"],"gfaPy":null,"gfaNote":"연면적 13,061평","tx":[{"date":"","priceEok":770,"perPy":590,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-015","name":"용인 물류센터 3(BRIC)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-015"],"gfaPy":null,"gfaNote":"연면적 13,021평","tx":[{"date":"","priceEok":939,"perPy":721,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-016","name":"이천 물류센터 6(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-016"],"gfaPy":null,"gfaNote":"연면적 18,814평","tx":[{"date":"","priceEok":1143,"perPy":608,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-017","name":"이천 물류센터 7(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-017"],"gfaPy":null,"gfaNote":"연면적 13,928평","tx":[{"date":"","priceEok":1271,"perPy":913,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-018","name":"이천 물류센터 8(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-018"],"gfaPy":null,"gfaNote":"연면적 13,129평","tx":[{"date":"","priceEok":764,"perPy":582,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-019","name":"천안 물류센터 1(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-019"],"gfaPy":null,"gfaNote":"연면적 16,596평","tx":[{"date":"","priceEok":860,"perPy":518,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-020","name":"이천 물류센터 9(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-020"],"gfaPy":null,"gfaNote":"연면적 13,560평","tx":[{"date":"","priceEok":813,"perPy":600,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-021","name":"이천 물류센터 10(LP)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-021"],"gfaPy":null,"gfaNote":"연면적 11,950평","tx":[{"date":"","priceEok":721,"perPy":603,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":5.56,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — ESR켄달스퀘어리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-022","name":"안양물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-022"],"gfaPy":null,"gfaNote":"연면적 28,881평","tx":[{"date":"","priceEok":2700,"perPy":935,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":6.46,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 코람코라이프인프라리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"log-025","name":"티제이(TJ)물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-025"],"gfaPy":null,"gfaNote":"연면적 26,690평","tx":[{"date":"","priceEok":3500,"perPy":1311,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-033","name":"롯데마트몰 김포물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-033"],"gfaPy":null,"gfaNote":"연면적 9,338평","tx":[{"date":"","priceEok":955,"perPy":1023,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"log-035","name":"분당 야탑 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-035"],"gfaPy":null,"gfaNote":"연면적 21,175평","tx":[{"date":"","priceEok":2226,"perPy":1051,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-036","name":"경산 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-036"],"gfaPy":null,"gfaNote":"연면적 29,848평","tx":[{"date":"","priceEok":1559,"perPy":522,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-040","name":"안성 개정리 쿠팡 저온물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-040"],"gfaPy":null,"gfaNote":"연면적 7,640평","tx":[{"date":"","priceEok":720,"perPy":942,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-045","name":"서안성물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-045"],"gfaPy":null,"gfaNote":"연면적 16,758평","tx":[{"date":"","priceEok":601,"perPy":359,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-046","name":"안산 그레이박스 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-046"],"gfaPy":null,"gfaNote":"연면적 33,311평","tx":[{"date":"","priceEok":3300,"perPy":991,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-047","name":"로지스포인트 평택 (컬리 평택물류센터)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-047"],"gfaPy":null,"gfaNote":"연면적 60,428평","tx":[{"date":"","priceEok":5789,"perPy":958,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-048","name":"대상 용인물류센터(대상YDC)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-048"],"gfaPy":null,"gfaNote":"연면적 14,999평","tx":[{"date":"","priceEok":1176,"perPy":784,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-052","name":"평택 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-052"],"gfaPy":null,"gfaNote":"연면적 57,475평","tx":[{"date":"","priceEok":3430,"perPy":597,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-058","name":"브릭 서이천 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-058"],"gfaPy":null,"gfaNote":"연면적 10,195평","tx":[{"date":"","priceEok":1100,"perPy":1079,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-059","name":"천안 물류센터 (케이리츠에서 인수)","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-059"],"gfaPy":null,"gfaNote":"연면적 16,810평","tx":[{"date":"","priceEok":900,"perPy":535,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-062","name":"휠라물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-062"],"gfaPy":null,"gfaNote":"연면적 15,009평","tx":[{"date":"","priceEok":971,"perPy":647,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-063","name":"BLK 평택 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-063"],"gfaPy":null,"gfaNote":"연면적 37,225평","tx":[{"date":"","priceEok":1977,"perPy":531,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-064","name":"로지스허브 인천","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-064"],"gfaPy":null,"gfaNote":"연면적 38,115평","tx":[{"date":"","priceEok":3100,"perPy":813,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-065","name":"로지스허브 여주 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-065"],"gfaPy":null,"gfaNote":"연면적 48,000평","tx":[{"date":"","priceEok":2840,"perPy":592,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-066","name":"김포 성광로지스틱스 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-066"],"gfaPy":null,"gfaNote":"연면적 8,050평","tx":[{"date":"","priceEok":640,"perPy":795,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-074","name":"천안 바이오피아 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-074"],"gfaPy":null,"gfaNote":"연면적 14,632평","tx":[{"date":"","priceEok":970,"perPy":663,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-075","name":"이천 죽당리 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-075"],"gfaPy":null,"gfaNote":"연면적 14,840평","tx":[{"date":"","priceEok":1090,"perPy":735,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-076","name":"곤지암 JWL 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-076"],"gfaPy":null,"gfaNote":"연면적 21,175평","tx":[{"date":"","priceEok":1050,"perPy":496,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"log-077","name":"이천 이니셜 물류창고","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-077"],"gfaPy":null,"gfaNote":"연면적 14,835평","tx":[{"date":"","priceEok":685,"perPy":462,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"off-001","name":"그랑서울","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-001"],"gfaPy":null,"gfaNote":"매각면적 52,300평","tx":[{"date":"2014","priceEok":12369,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-002","name":"센터원","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-002"],"gfaPy":null,"gfaNote":"매각면적 50,835평","tx":[{"date":"2010","priceEok":5500,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-003","name":"센트로폴리스","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-003"],"gfaPy":null,"gfaNote":"매각면적 42,796평","tx":[{"date":"2018-10","priceEok":11221,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-005","name":"파인에비뉴 B동","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-005"],"gfaPy":null,"gfaNote":"매각면적 19,427평","tx":[{"date":"2021-01","priceEok":6200,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-007","name":"타워8","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-007"],"gfaPy":null,"gfaNote":"매각면적 15,625평","tx":[{"date":"2023-07","priceEok":5490,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-008","name":"종로플레이스","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-008"],"gfaPy":null,"gfaNote":"매각면적 13,835평","tx":[{"date":"2022-04","priceEok":3321,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-009","name":"에이스타워(KG타워)","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-009"],"gfaPy":null,"gfaNote":"매각면적 13,144평","tx":[{"date":"2018-04","priceEok":1998,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-011","name":"용산 더프라임타워","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-011"],"gfaPy":null,"gfaNote":"매각면적 11,801평","tx":[{"date":"2023-07","priceEok":2384,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-013","name":"노스게이트 빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-013"],"gfaPy":null,"gfaNote":"매각면적 10,380평","tx":[{"date":"2016-10","priceEok":1770,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-014","name":"타워50(구. 골든브릿지빌딩)","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-014"],"gfaPy":null,"gfaNote":"매각면적 9,648평","tx":[{"date":"2021","priceEok":579,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-017","name":"iM금융센터","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-017"],"gfaPy":null,"gfaNote":"매각면적 7,585평","tx":[{"date":"2018-04","priceEok":2054,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-022","name":"더피나클 강남(구. 포바강남타워","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-022"],"gfaPy":null,"gfaNote":"매각면적 13,718평","tx":[{"date":"2020-10","priceEok":4520,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-024","name":"린스퀘어(구. SEI타워)","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-024"],"gfaPy":null,"gfaNote":"매각면적 12,535평","tx":[{"date":"2020-04","priceEok":2713,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-025","name":"카이트타워","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-025"],"gfaPy":null,"gfaNote":"매각면적 10,424평","tx":[{"date":"2012","priceEok":2109,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-027","name":"오퍼스459(구. 백암빌딩)","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-027"],"gfaPy":null,"gfaNote":"매각면적 8,183평","tx":[{"date":"2020","priceEok":3400,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-028","name":"위워크타워 역삼","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-028"],"gfaPy":null,"gfaNote":"매각면적 5,942평","tx":[{"date":"2020-10","priceEok":1723,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-029","name":"강남KG타워","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-029"],"gfaPy":null,"gfaNote":"매각면적 3,861평","tx":[{"date":"2023-07","priceEok":1236,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}],"divYieldPct":5.67,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 미래에셋맵스리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"off-030","name":"바른빌딩","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-030"],"gfaPy":null,"gfaNote":"매각면적 3,433평","tx":[{"date":"2021-07","priceEok":1310,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-031","name":"원센티널(구. 신한금융투자타워)","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-031"],"gfaPy":null,"gfaNote":"매각면적 21,226평","tx":[{"date":"2022-07","priceEok":6395,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-032","name":"SK증권빌딩","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-032"],"gfaPy":null,"gfaNote":"매각면적 14,335평","tx":[{"date":"2018-04","priceEok":2951,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-033","name":"NH투자증권빌딩","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-033"],"gfaPy":null,"gfaNote":"매각면적 13,763평","tx":[{"date":"2019-10","priceEok":2549,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-037","name":"카카오 판교아지트","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-037"],"gfaPy":null,"gfaNote":"매각면적 49,226평","tx":[{"date":"2020-10","priceEok":4800,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-038","name":"알파리움타워 1·2동","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-038"],"gfaPy":null,"gfaNote":"매각면적 33,957평","tx":[{"date":"2022-01","priceEok":10206,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-039","name":"알파돔타워","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-039"],"gfaPy":null,"gfaNote":"매각면적 26,590평","tx":[{"date":"2023-04","priceEok":7284,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-040","name":"분당퍼스트타워","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-040"],"gfaPy":null,"gfaNote":"매각면적 17,824평","tx":[{"date":"2021-10","priceEok":4410,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-041","name":"분당 M타워","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-041"],"gfaPy":null,"gfaNote":"매각면적 13,953평","tx":[{"date":"2022-04","priceEok":2700,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-042","name":"판교 미래에셋센터","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-042"],"gfaPy":null,"gfaNote":"매각면적 12,560평","tx":[{"date":"","priceEok":1071,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"off-043","name":"다산타워","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-043"],"gfaPy":null,"gfaNote":"매각면적 7,083평","tx":[{"date":"2022-01","priceEok":1560,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-044","name":"구미동 오피스","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-044"],"gfaPy":null,"gfaNote":"매각면적 6,584평","tx":[{"date":"","priceEok":500,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"off-045","name":"미래에셋플레이스","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-045"],"gfaPy":null,"gfaNote":"매각면적 5,753평","tx":[{"date":"","priceEok":631,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"off-046","name":"판교 이노밸리 A동","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-046"],"gfaPy":null,"gfaNote":"매각면적 4,264평","tx":[{"date":"2021-07","priceEok":843,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-047","name":"아크로 서울포레스트 디타워","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-047"],"gfaPy":null,"gfaNote":"매각면적 33,331평","tx":[{"date":"2020-10","priceEok":6000,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-049","name":"이레빌딩","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-049"],"gfaPy":null,"gfaNote":"매각면적 17,042평","tx":[{"date":"2022-07","priceEok":3075,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-050","name":"상암 S-City","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-050"],"gfaPy":null,"gfaNote":"매각면적 14,106평","tx":[{"date":"2019-07","priceEok":1670,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-051","name":"서울숲 GC스퀘어(구. 서울숲 엔터식스","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-051"],"gfaPy":null,"gfaNote":"매각면적 10,909평","tx":[{"date":"2023-10","priceEok":1160,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-052","name":"재화스퀘어빌딩","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-052"],"gfaPy":null,"gfaNote":"매각면적 10,203평","tx":[{"date":"2016-04","priceEok":1189,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-053","name":"마포 T타운(구. 태영빌딩)","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-053"],"gfaPy":null,"gfaNote":"매각면적 10,006평","tx":[{"date":"2019-07","priceEok":1491,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-054","name":"상암 한솔빌딩","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-054"],"gfaPy":null,"gfaNote":"매각면적 6,879평","tx":[{"date":"2023-04","priceEok":800,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-060","name":"태평로빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-060"],"gfaPy":null,"gfaNote":"매각면적 12,101평","tx":[{"date":"2020-01","priceEok":3025,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}],"divYieldPct":7.2,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 이지스밸류플러스리츠 연환산배당률","divAsOf":"2026-08-31"},
    {"key":"off-065","name":"두산건설 논현사옥(지분 80%)","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-065"],"gfaPy":null,"gfaNote":"매각면적 12,062평","tx":[{"date":"2021-01","priceEok":2362,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-067","name":"역삼 멀티캠퍼스","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-067"],"gfaPy":null,"gfaNote":"매각면적 6,435평","tx":[{"date":"2022-04","priceEok":2582,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-068","name":"토스뱅크타워(구. 더피나클 역삼","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-068"],"gfaPy":null,"gfaNote":"매각면적 5,050평","tx":[{"date":"2021-04","priceEok":1670,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-069","name":"티맥스수내타워(구. BS타워)","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-069"],"gfaPy":null,"gfaNote":"매각면적 5,015평","tx":[{"date":"2020-10","priceEok":687,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-070","name":"탑빌딩","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-070"],"gfaPy":null,"gfaNote":"매각면적 3,685평","tx":[{"date":"2021-10","priceEok":579,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-071","name":"N타워가든","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-071"],"gfaPy":null,"gfaNote":"매각면적 3,465평","tx":[{"date":"2022-01","priceEok":567,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-072","name":"후너스빌딩","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-072"],"gfaPy":null,"gfaNote":"매각면적 2,999평","tx":[{"date":"2021-07","priceEok":550,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-073","name":"센터포인트 웨스트(3~40F)","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-073"],"gfaPy":null,"gfaNote":"매각면적 92,545평","tx":[{"date":"2021-07","priceEok":3830,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-074","name":"이스트센트럴타워","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-074"],"gfaPy":null,"gfaNote":"매각면적 30,378평","tx":[{"date":"2021-07","priceEok":5316,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-075","name":"타임스퀘어 오피스동","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-075"],"gfaPy":null,"gfaNote":"매각면적 11,800평","tx":[{"date":"2019-10","priceEok":2550,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-076","name":"TCC동양타워","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-076"],"gfaPy":null,"gfaNote":"매각면적 8,803평","tx":[{"date":"2021-07","priceEok":1370,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-077","name":"마곡 KG스퀘어(구. 메이플레이스","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-077"],"gfaPy":null,"gfaNote":"매각면적 7,455평","tx":[{"date":"2021-10","priceEok":1400,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-078","name":"강동세종빌딩","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-078"],"gfaPy":null,"gfaNote":"매각면적 6,482평","tx":[{"date":"2020-04","priceEok":720,"src":"딜브릿지 공개 물건 DB(예상매물대장 2026-10) — 매입가"}]},
    {"key":"off-081","name":"한화손해보험 서소문 사옥","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-081"],"gfaPy":null,"gfaNote":"연면적 약 8,830㎡","tx":[{"date":"","priceEok":815,"src":"딜브릿지 공개 물건 DB — 매입가(취득 시점 미상)"}]},
    {"key":"rtms-001","name":"한남동 50-1 (업무)","aliases":[],"sector":"office","zone":"ALL","assetIds":["rtms-001"],"gfaPy":null,"gfaNote":"연면적 9,602.12㎡ (2,905평) · 2015년 준공","tx":[{"date":"2024-03","priceEok":965,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-002","name":"전농동 620-47 (숙박)","aliases":[],"sector":"hotel","zone":"서울","assetIds":["rtms-002"],"gfaPy":null,"gfaNote":"연면적 13,764.58㎡ (4,164평)","tx":[{"date":"2026-09","priceEok":741,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-003","name":"인사동 280 (업무)","aliases":[],"sector":"office","zone":"CBD","assetIds":["rtms-003"],"gfaPy":null,"gfaNote":"연면적 2,580.45㎡ (781평) · 2026년 준공","tx":[{"date":"2026-06","priceEok":539.3,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-004","name":"구로동 832 (업무)","aliases":[],"sector":"office","zone":"ALL","assetIds":["rtms-004"],"gfaPy":null,"gfaNote":"연면적 3,744.68㎡ (1,133평) · 2020년 준공","tx":[{"date":"2026-06","priceEok":353.2,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-005","name":"서교동 354-19 (기타)","aliases":[],"sector":"retail","zone":"서울","assetIds":["rtms-005"],"gfaPy":null,"gfaNote":"연면적 1,176㎡ (356평) · 1984년 준공","tx":[{"date":"2026-10","priceEok":310,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-006","name":"서교동 371-14 (기타)","aliases":[],"sector":"retail","zone":"서울","assetIds":["rtms-006"],"gfaPy":null,"gfaNote":"연면적 1,853.90㎡ (561평) · 1981년 준공","tx":[{"date":"2025-04","priceEok":292.2,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-007","name":"을지로4가 323 (업무)","aliases":[],"sector":"office","zone":"CBD","assetIds":["rtms-007"],"gfaPy":null,"gfaNote":"연면적 2,006.87㎡ (607평) · 2019년 준공","tx":[{"date":"2026-04","priceEok":282.4,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-008","name":"을지로6가 18-21 (기타)","aliases":[],"sector":"retail","zone":"서울","assetIds":["rtms-008"],"gfaPy":null,"gfaNote":"연면적 5,764.36㎡ (1,744평) · 2008년 준공","tx":[{"date":"2026-05","priceEok":280.7,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 중개거래"}]},
    {"key":"rtms-009","name":"마곡동 767 (업무)","aliases":[],"sector":"office","zone":"ALL","assetIds":["rtms-009"],"gfaPy":null,"gfaNote":"연면적 2,038㎡ (616평) · 2024년 준공","tx":[{"date":"2025-07","priceEok":251.5,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-010","name":"서소문동 75-95 (업무)","aliases":[],"sector":"office","zone":"CBD","assetIds":["rtms-010"],"gfaPy":null,"gfaNote":"연면적 1,978.81㎡ (599평) · 1985년 준공","tx":[{"date":"2026-01","priceEok":250,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 중개거래"}]},
    {"key":"rtms-011","name":"삼성동 144-17 (업무)","aliases":[],"sector":"office","zone":"GBD","assetIds":["rtms-011"],"gfaPy":null,"gfaNote":"연면적 744.33㎡ (225평) · 1995년 준공","tx":[{"date":"2024-07","priceEok":237.1,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-012","name":"문정동 634 (기타)","aliases":[],"sector":"retail","zone":"서울","assetIds":["rtms-012"],"gfaPy":null,"gfaNote":"연면적 5,335.76㎡ (1,614평) · 2008년 준공","tx":[{"date":"2025-07","priceEok":235.1,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-013","name":"서초동 1321-6 (업무)","aliases":[],"sector":"office","zone":"GBD","assetIds":["rtms-013"],"gfaPy":null,"gfaNote":"연면적 1,253.20㎡ (379평) · 1996년 준공","tx":[{"date":"2025-06","priceEok":190,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-014","name":"상대원동 5471 (기타)","aliases":[],"sector":"land","zone":"경기","assetIds":["rtms-014"],"gfaPy":null,"gfaNote":"연면적 2,868.31㎡ (868평) · 2024년 준공","tx":[{"date":"2024-12","priceEok":185.8,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-015","name":"상동 539-1 (기타)","aliases":[],"sector":"retail","zone":"경기","assetIds":["rtms-015"],"gfaPy":null,"gfaNote":"연면적 4,280.20㎡ (1,295평) · 2007년 준공","tx":[{"date":"2025-12","priceEok":175.8,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-016","name":"삼성동 147-17 (업무)","aliases":[],"sector":"office","zone":"GBD","assetIds":["rtms-016"],"gfaPy":null,"gfaNote":"연면적 660.58㎡ (200평) · 2007년 준공","tx":[{"date":"2026-07","priceEok":168.9,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 중개거래"}]},
    {"key":"rtms-017","name":"수내동 11-4 (업무)","aliases":[],"sector":"office","zone":"ALL","assetIds":["rtms-017"],"gfaPy":null,"gfaNote":"연면적 1,223.65㎡ (370평) · 2006년 준공","tx":[{"date":"2026-01","priceEok":167.2,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-018","name":"서초동 1685-3 (업무)","aliases":[],"sector":"office","zone":"GBD","assetIds":["rtms-018"],"gfaPy":null,"gfaNote":"연면적 411.51㎡ (124평) · 2004년 준공","tx":[{"date":"2025-03","priceEok":160,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-019","name":"논현동 152-5 (판매)","aliases":[],"sector":"retail","zone":"서울","assetIds":["rtms-019"],"gfaPy":null,"gfaNote":"연면적 1,093.69㎡ (331평) · 2003년 준공","tx":[{"date":"2026-03","priceEok":147.2,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 중개거래"}]},
    {"key":"rtms-020","name":"삼성동 147-10 (업무)","aliases":[],"sector":"office","zone":"GBD","assetIds":["rtms-020"],"gfaPy":null,"gfaNote":"연면적 668.16㎡ (202평) · 2007년 준공","tx":[{"date":"2026-07","priceEok":145.2,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 중개거래"}]},
    {"key":"rtms-021","name":"삼평동 680 (업무)","aliases":[],"sector":"office","zone":"ALL","assetIds":["rtms-021"],"gfaPy":null,"gfaNote":"연면적 1,013.71㎡ (307평) · 2011년 준공","tx":[{"date":"2026-04","priceEok":142,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 중개거래"}]},
    {"key":"rtms-022","name":"삼평동 631 (업무)","aliases":[],"sector":"office","zone":"ALL","assetIds":["rtms-022"],"gfaPy":null,"gfaNote":"연면적 996.32㎡ (301평) · 2011년 준공","tx":[{"date":"2026-09","priceEok":140,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-023","name":"태평로2가 120 (업무)","aliases":[],"sector":"office","zone":"CBD","assetIds":["rtms-023"],"gfaPy":null,"gfaNote":"연면적 1,683.26㎡ (509평) · 1989년 준공","tx":[{"date":"2024-02","priceEok":137.3,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-024","name":"역삼동 662-9 (업무)","aliases":[],"sector":"office","zone":"GBD","assetIds":["rtms-024"],"gfaPy":null,"gfaNote":"연면적 663.27㎡ (201평) · 2008년 준공","tx":[{"date":"2026-02","priceEok":128.7,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-025","name":"삼평동 622 (업무)","aliases":[],"sector":"office","zone":"ALL","assetIds":["rtms-025"],"gfaPy":null,"gfaNote":"연면적 845.82㎡ (256평) · 2011년 준공","tx":[{"date":"2024-03","priceEok":122.1,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-026","name":"삼평동 694-1 (교육연구)","aliases":[],"sector":"land","zone":"경기","assetIds":["rtms-026"],"gfaPy":null,"gfaNote":"연면적 1,046.62㎡ (317평) · 2011년 준공","tx":[{"date":"2024-08","priceEok":118,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 중개거래"}]},
    {"key":"rtms-027","name":"서교동 490 (기타)","aliases":[],"sector":"retail","zone":"서울","assetIds":["rtms-027"],"gfaPy":null,"gfaNote":"연면적 2,217.93㎡ (671평) · 2012년 준공","tx":[{"date":"2026-05","priceEok":114.6,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-028","name":"충무로1가 24-1 (판매)","aliases":[],"sector":"retail","zone":"서울","assetIds":["rtms-028"],"gfaPy":null,"gfaNote":"연면적 1,266.09㎡ (383평) · 2000년 준공","tx":[{"date":"2024-08","priceEok":114.3,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-032","name":"대치동 940-8 (교육연구)","aliases":[],"sector":"land","zone":"서울","assetIds":["rtms-032"],"gfaPy":null,"gfaNote":"연면적 429.29㎡ (130평) · 2021년 준공","tx":[{"date":"2025-07","priceEok":101.8,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 직거래"}]},
    {"key":"rtms-031","name":"삼평동 670 (업무)","aliases":[],"sector":"office","zone":"ALL","assetIds":["rtms-031"],"gfaPy":null,"gfaNote":"연면적 766.25㎡ (232평) · 2012년 준공","tx":[{"date":"2026-04","priceEok":103.9,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 중개거래"}]},
    {"key":"rtms-030","name":"서초동 1337-20 (업무)","aliases":[],"sector":"office","zone":"GBD","assetIds":["rtms-030"],"gfaPy":null,"gfaNote":"연면적 692.53㎡ (209평) · 1994년 준공","tx":[{"date":"2026-04","priceEok":107,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 중개거래"}]},
    {"key":"rtms-029","name":"역삼동 701-7 (업무)","aliases":[],"sector":"office","zone":"GBD","assetIds":["rtms-029"],"gfaPy":null,"gfaNote":"연면적 685.15㎡ (207평) · 2002년 준공","tx":[{"date":"2026-08","priceEok":110,"src":"국토교통부 상업업무용 부동산 실거래가(RTMS) — 중개거래"}]},
    {"key":"off-rst-024","name":"그레이츠 청계 (舊 대일빌딩)","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-024"],"gfaPy":null,"gfaNote":"연면적 8,889㎡","tx":[],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-rst-005","name":"신한엘타워","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-005"],"gfaPy":null,"gfaNote":"연면적 30,833㎡","tx":[],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-rst-006","name":"그레이츠숭례","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-006"],"gfaPy":null,"gfaNote":"연면적 42,322㎡","tx":[],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-rst-004","name":"캠브리지 강남빌딩","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-rst-004"],"gfaPy":null,"gfaNote":"연면적 2,985㎡","tx":[],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-rst-001","name":"아스테리움용산","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-rst-001"],"gfaPy":null,"gfaNote":"연면적 89,465㎡","tx":[],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-rst-025","name":"GS서초타워","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-rst-025"],"gfaPy":null,"gfaNote":"연면적 29,785㎡","tx":[],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-rst-033","name":"씨티스퀘어","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-033"],"gfaPy":null,"gfaNote":"연면적 38,251㎡","tx":[],"divYieldPct":6.61,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한알파리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-rst-020","name":"에프엔타워 대치","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-rst-020"],"gfaPy":null,"gfaNote":"연면적 45,192㎡","tx":[],"divYieldPct":6.05,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 삼성FN리츠 연환산배당률","divAsOf":"2026-07-31"},
    {"key":"off-rst-021","name":"에프엔타워 순화","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-021"],"gfaPy":null,"gfaNote":"연면적 27,612㎡","tx":[],"divYieldPct":6.05,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 삼성FN리츠 연환산배당률","divAsOf":"2026-07-31"},
    {"key":"off-rst-073","name":"에프엔타워 판교","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-rst-073"],"gfaPy":null,"gfaNote":"연면적 17,321㎡","tx":[],"divYieldPct":6.05,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 삼성FN리츠 연환산배당률","divAsOf":"2026-07-31"},
    {"key":"off-rst-022","name":"에프엔타워 잠실","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-rst-022"],"gfaPy":null,"gfaNote":"연면적 24,531㎡","tx":[],"divYieldPct":6.05,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 삼성FN리츠 연환산배당률","divAsOf":"2026-07-31"},
    {"key":"off-rst-026","name":"SK-C 타워","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-026"],"gfaPy":null,"gfaNote":"연면적 21,641㎡","tx":[],"divYieldPct":5.93,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — SK리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"off-rst-027","name":"서린빌딩","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-027"],"gfaPy":null,"gfaNote":"연면적 83,828㎡","tx":[],"divYieldPct":5.93,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — SK리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"off-rst-074","name":"SK U-타워","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-rst-074"],"gfaPy":null,"gfaNote":"연면적 86,804㎡","tx":[],"divYieldPct":5.93,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — SK리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"off-rst-075","name":"SK-P 타워","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-rst-075"],"gfaPy":null,"gfaNote":"연면적 49,679㎡","tx":[],"divYieldPct":5.93,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — SK리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-007","name":"롯데백화점 강남점","aliases":[],"sector":"retail","zone":"서울","assetIds":["ret-rst-007","ret-fnd-034"],"gfaPy":null,"gfaNote":"연면적 67,517㎡","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-029","name":"롯데백화점 구리점","aliases":[],"sector":"retail","zone":"경기","assetIds":["ret-rst-029","ret-fnd-035"],"gfaPy":null,"gfaNote":"연면적 79,271㎡","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-014","name":"롯데백화점 광주점","aliases":[],"sector":"retail","zone":"전남광주","assetIds":["ret-rst-014"],"gfaPy":null,"gfaNote":"연면적 92,997㎡","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-038","name":"롯데백화점 창원점","aliases":[],"sector":"retail","zone":"경남","assetIds":["ret-rst-038"],"gfaPy":null,"gfaNote":"연면적 140,977㎡","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-028","name":"롯데마트 의왕점","aliases":[],"sector":"retail","zone":"경기","assetIds":["ret-rst-028","ret-fnd-036"],"gfaPy":null,"gfaNote":"연면적 36,879㎡","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-037","name":"롯데마트 장유점","aliases":[],"sector":"retail","zone":"경남","assetIds":["ret-rst-037"],"gfaPy":null,"gfaNote":"연면적 38,838㎡","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-fnd-006","name":"롯데프리미엄아울렛 이천점 키즈&패션관","aliases":[],"sector":"retail","zone":"경기","assetIds":["ret-fnd-006"],"gfaPy":null,"gfaNote":"","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-fnd-039","name":"단천리 868 롯데프리미엄아울렛 이천점 백자동·청자동","aliases":[],"sector":"retail","zone":"경기","assetIds":["ret-fnd-039"],"gfaPy":null,"gfaNote":"","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-030","name":"롯데백화점 안산점","aliases":[],"sector":"retail","zone":"경기","assetIds":["ret-rst-030"],"gfaPy":null,"gfaNote":"연면적 54,887㎡","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-031","name":"롯데백화점 중동점","aliases":[],"sector":"retail","zone":"경기","assetIds":["ret-rst-031","ret-fnd-038"],"gfaPy":null,"gfaNote":"연면적 93,419㎡","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-040","name":"롯데마트 춘천점","aliases":[],"sector":"retail","zone":"강원","assetIds":["ret-rst-040"],"gfaPy":null,"gfaNote":"연면적 40,570㎡","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-017","name":"롯데마트 계양점","aliases":[],"sector":"retail","zone":"인천","assetIds":["ret-rst-017"],"gfaPy":null,"gfaNote":"연면적 58,119㎡","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-006","name":"L7 HOTELS 강남타워","aliases":[],"sector":"retail","zone":"서울","assetIds":["ret-rst-006"],"gfaPy":null,"gfaNote":"연면적 33,584㎡","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-008","name":"롯데호텔 L7 홍대","aliases":[],"sector":"retail","zone":"서울","assetIds":["ret-rst-008"],"gfaPy":null,"gfaNote":"연면적 27,852㎡","tx":[],"divYieldPct":6.12,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 롯데리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-015","name":"스퀘어원 인천","aliases":[],"sector":"retail","zone":"인천","assetIds":["ret-rst-015"],"gfaPy":null,"gfaNote":"연면적 169,074㎡","tx":[],"divYieldPct":5.72,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한서부티엔디리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"hotel-op-004","name":"신라스테이 마포","aliases":[],"sector":"hotel","zone":"서울","assetIds":["hotel-op-004"],"gfaPy":null,"gfaNote":"382실 · 4성","tx":[],"divYieldPct":5.72,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 신한서부티엔디리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"off-fnd-089","name":"트윈트리타워","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-fnd-089"],"gfaPy":null,"gfaNote":"","tx":[],"divYieldPct":7.2,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 이지스밸류플러스리츠 연환산배당률","divAsOf":"2026-08-31"},
    {"key":"log-037","name":"이천 YM 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-037"],"gfaPy":null,"gfaNote":"연면적 8,684평","tx":[],"divYieldPct":7.2,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 이지스밸류플러스리츠 연환산배당률","divAsOf":"2026-08-31"},
    {"key":"off-rst-028","name":"대신343","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-028"],"gfaPy":null,"gfaNote":"연면적 53,369㎡","tx":[],"divYieldPct":5.93,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 대신밸류리츠 연환산배당률","divAsOf":"2026-08-31"},
    {"key":"ret-rst-020","name":"뉴코아야탑점","aliases":[],"sector":"retail","zone":"경기","assetIds":["ret-rst-020"],"gfaPy":null,"gfaNote":"연면적 77,031㎡","tx":[],"divYieldPct":21.25,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 이리츠코크렙 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-021","name":"뉴코아일산점","aliases":[],"sector":"retail","zone":"경기","assetIds":["ret-rst-021"],"gfaPy":null,"gfaNote":"연면적 60,148㎡","tx":[],"divYieldPct":21.25,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 이리츠코크렙 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-022","name":"뉴코아평촌점","aliases":[],"sector":"retail","zone":"경기","assetIds":["ret-rst-022"],"gfaPy":null,"gfaNote":"연면적 70,155㎡","tx":[],"divYieldPct":21.25,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 이리츠코크렙 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-023","name":"2001아울렛 분당점","aliases":[],"sector":"retail","zone":"경기","assetIds":["ret-rst-023"],"gfaPy":null,"gfaNote":"연면적 46,036㎡","tx":[],"divYieldPct":21.25,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 이리츠코크렙 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"ret-rst-004","name":"2001아울렛 중계점","aliases":[],"sector":"retail","zone":"서울","assetIds":["ret-rst-004"],"gfaPy":null,"gfaNote":"연면적 29,017㎡","tx":[],"divYieldPct":21.25,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 이리츠코크렙 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"off-rst-030","name":"세미콜론명동","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-030"],"gfaPy":null,"gfaNote":"연면적 12,128㎡","tx":[],"divYieldPct":5.67,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 디앤디플랫폼리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-rst-031","name":"세미콜론수송","aliases":[],"sector":"office","zone":"CBD","assetIds":["off-rst-031"],"gfaPy":null,"gfaNote":"연면적 50,362㎡","tx":[],"divYieldPct":5.67,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 디앤디플랫폼리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"off-rst-064","name":"에이원타워 금남로","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-rst-064"],"gfaPy":null,"gfaNote":"연면적 14,957㎡","tx":[],"divYieldPct":7.1,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — NH올원리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"off-rst-063","name":"에이원타워 광주역","aliases":[],"sector":"office","zone":"ALL","assetIds":["off-rst-063"],"gfaPy":null,"gfaNote":"연면적 8,992㎡","tx":[],"divYieldPct":7.1,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — NH올원리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"log-rst-028","name":"도지물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-rst-028"],"gfaPy":null,"gfaNote":"연면적 45,876㎡","tx":[],"divYieldPct":7.1,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — NH올원리츠 연환산배당률","divAsOf":"2026-06-30"},
    {"key":"off-rst-059","name":"여의도 사옥","aliases":[],"sector":"office","zone":"YBD","assetIds":["off-rst-059"],"gfaPy":null,"gfaNote":"연면적 59,641㎡","tx":[],"divYieldPct":6.98,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 한화리츠 연환산배당률","divAsOf":"2026-04-30"},
    {"key":"log-rst-003","name":"항동 스마트 물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-rst-003"],"gfaPy":null,"gfaNote":"연면적 88,235㎡","tx":[],"divYieldPct":2.25,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 마스턴프리미어리츠 연환산배당률","divAsOf":"2026-03-31"},
    {"key":"log-026","name":"남청라 스마트물류센터","aliases":[],"sector":"logistics","zone":"수도권","assetIds":["log-026"],"gfaPy":null,"gfaNote":"","tx":[],"divYieldPct":6.46,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — 코람코라이프인프라리츠 연환산배당률","divAsOf":"2026-05-31"},
    {"key":"off-rst-047","name":"하나금융그룹 강남사옥","aliases":[],"sector":"office","zone":"GBD","assetIds":["off-rst-047"],"gfaPy":null,"gfaNote":"연면적 24,530㎡","tx":[],"divYieldPct":34.94,"divSource":"국토교통부 리츠정보시스템(K-REITS) 상장리츠현황 — NH프라임리츠 연환산배당률","divAsOf":"2026-05-31"}
  ];

  var AS_OF = "2026-12-19";
  var META = { version: "20261219b", title: "딜브릿지 20년 Cap Rate 지수 · 종목 차트", built: AS_OF };


  /* ───────────────────────────── 1. 유틸 ───────────────────────────── */
  function normName(s) { return String(s || '').replace(/\s+/g, '').replace(/[()·.\-]/g, '').toLowerCase(); }

  function parseDate(s) {
    s = String(s || '').trim();
    var m = /^(\d{4})\s*([1-4])\s*Q$/i.exec(s);
    if (m) return { t: +m[1] + (+m[2] - 1) / 4, label: m[1] + ' ' + m[2] + 'Q' };
    m = /^(\d{4})Q([1-4])$/i.exec(s);
    if (m) return { t: +m[1] + (+m[2] - 1) / 4, label: m[1] + ' ' + m[2] + 'Q' };
    m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (m) return { t: +m[1] + (+m[2] - 1) / 12 + (+m[3] - 1) / 365, label: s };
    m = /^(\d{4})-(\d{1,2})$/.exec(s);
    if (m) return { t: +m[1] + (+m[2] - 1) / 12 + 0.5 / 12, label: s };
    m = /^(\d{4})$/.exec(s);
    if (m) return { t: +m[1] + 0.5, label: s };
    return { t: 0, label: s };
  }

  function fmtEok(v) {
    v = Number(v) || 0;
    if (v >= 10000) {
      var jo = Math.floor(v / 10000), rem = Math.round(v - jo * 10000);
      return jo + '조' + (rem ? ' ' + rem.toLocaleString('ko-KR') + '억' : '');
    }
    return Math.round(v).toLocaleString('ko-KR') + '억';
  }
  function fmtEokShort(v) {
    v = Number(v) || 0;
    if (v >= 10000) {
      var jo = Math.floor(v / 10000), rem = Math.round(v - jo * 10000);
      return jo + '조' + (rem ? ' ' + rem.toLocaleString('ko-KR') + '억' : '');
    }
    return Math.round(v).toLocaleString('ko-KR') + '억';
  }
  function fmtPerPy(v) { return Math.round(Number(v)).toLocaleString('ko-KR') + '만원'; }
  function fmtPct(v, d) { return (v >= 0 ? '+' : '') + Number(v).toFixed(d == null ? 1 : d) + '%'; }
  function fmtDelta(v) { return (v >= 0 ? '▲ +' : '▼ ') + Math.abs(Number(v)).toFixed(1) + '%'; }
  function dirOf(v) { return v == null ? 'flat' : (v > 0.0001 ? 'up' : (v < -0.0001 ? 'down' : 'flat')); }

  function splitSegments(pts, maxGap) {
    var out = [], cur = [];
    for (var i = 0; i < pts.length; i++) {
      if (cur.length && (pts[i].t - cur[cur.length - 1].t) > (maxGap || 0.6) + 1e-6) { out.push(cur); cur = []; }
      cur.push(pts[i]);
    }
    if (cur.length) out.push(cur);
    return out;
  }

  function niceTicks(lo, hi, n) {
    var span = hi - lo;
    if (!(span > 0)) { span = Math.max(Math.abs(hi), 1) * 0.2; hi = lo + span; }
    var step0 = span / (n || 4);
    var mag = Math.pow(10, Math.floor(Math.log(step0) / Math.LN10));
    var norm = step0 / mag;
    var step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
    var out = [];
    var start = Math.ceil((lo - step * 1e-9) / step) * step;
    for (var v = start; v <= hi + step * 1e-6; v += step) out.push(Math.round(v * 1000) / 1000);
    if (!out.length) out.push(lo, hi);
    return out;
  }

  /* ───────────────────────────── 2. 인덱스 ───────────────────────────── */
  var byAssetId = {}, byName = {};

  ASSETS.forEach(function (rec) {
    rec.tx.forEach(function (t) {
      var d = parseDate(t.date);
      t._t = d.t; t._label = d.label;
      if (t.perPy == null && rec.gfaPy && t.priceEok) t.perPy = Math.round(t.priceEok * 10000 / rec.gfaPy);
    });
    rec.tx.sort(function (a, b) { return (a._t || 9999) - (b._t || 9999); });
    (rec.assetIds || []).forEach(function (id) { byAssetId[id] = rec; });
    byName[normName(rec.name)] = rec;
    (rec.aliases || []).forEach(function (n) { byName[normName(n)] = rec; });
  });

  function recordForAsset(a) {
    if (!a) return null;
    if (a.id && byAssetId[a.id]) return byAssetId[a.id];
    var n = normName(a.name);
    if (n && byName[n]) return byName[n];
    return null;
  }
  function recordByKey(k) {
    for (var i = 0; i < ASSETS.length; i++) if (ASSETS[i].key === k) return ASSETS[i];
    return null;
  }

  var SECTOR_KO = { office: '오피스', kic: '지식산업센터', logistics: '물류센터', hotel: '호텔', retail: '리테일', datacenter: '데이터센터', land: '토지', living: '주거' };
  function sectorKo(k) { return SECTOR_KO[k] || k || ''; }

  /* ───────────────────────────── 3. 시장 지수 ───────────────────────────── */
  function officeZoneSeries(z) {
    var out = [];
    var key = z === 'ALL' ? '서울 전체' : z;
    MKT.office.capLabels.forEach(function (lb, i) {
      var v = MKT.office.capZones[key] ? MKT.office.capZones[key][i] : null;
      if (v == null) return;
      var d = parseDate(lb);
      out.push({ t: d.t, label: d.label, v: v });
    });
    return out;
  }

  function capSeriesFor(rec) {
    if (!rec) return null;
    if (rec.sector === 'office') {
      var z = rec.zone;
      if (z !== 'CBD' && z !== 'GBD' && z !== 'YBD') z = 'ALL';
      var refPts = (MKT.office.refAnnual || []).map(function (p) {
        var d = parseDate(p.label);
        return { t: d.t, label: p.label, v: p.v, src: p.src };
      });
      var bands = (MKT.office.refBands || []).map(function (b) {
        var d = parseDate(b.label);
        return { t: d.t, label: b.label, lo: b.lo, hi: b.hi, src: b.src };
      });
      return {
        id: 'office-' + z,
        zoneKey: z,
        label: (z === 'ALL' ? '서울 전체' : z) + ' 오피스',
        short: (z === 'ALL' ? '서울 전체' : z),
        points: officeZoneSeries(z),
        ref: refPts, bands: bands, gap: 0.6,
        source: MKT.office.source, asOf: MKT.office.asOf, note: MKT.office.note
      };
    }
    if (rec.sector === 'logistics') {
      var pts = [];
      MKT.logistics.capLabels.forEach(function (lb, i) {
        var v = MKT.logistics.capZones['수도권'][i];
        if (v == null) return;
        var d = parseDate(lb);
        pts.push({ t: d.t, label: d.label, v: v });
      });
      return {
        id: 'logistics-capital', zoneKey: '수도권', label: '수도권 물류센터', short: '수도권 물류',
        points: pts, ref: [], bands: [], gap: 0.6, source: MKT.logistics.source, asOf: MKT.logistics.asOf, note: MKT.logistics.note
      };
    }
    if (rec.sector === 'hotel') {
      var pts2 = MKT.hotel.capPoints.map(function (p) { return { t: p.t, label: p.label, v: p.v, src: p.src }; });
      return {
        id: 'hotel-seoul', zoneKey: '서울', label: '서울 호텔', short: '서울 호텔',
        points: pts2, ref: [], bands: [], gap: 1.5, source: MKT.hotel.source, asOf: MKT.hotel.asOf, note: MKT.hotel.note
      };
    }
    return null;
  }

  function capAt(series, t) {
    if (!series || !series.points || !series.points.length) return null;
    var pts = series.points;
    if (t < pts[0].t - 1e-6) return { v: pts[0].v, label: pts[0].label, t: pts[0].t, before: true };
    var last = pts[0];
    for (var i = 0; i < pts.length; i++) { if (pts[i].t <= t + 1e-6) last = pts[i]; else break; }
    return { v: last.v, label: last.label, t: last.t, before: false };
  }

  function summarize(rec) {
    if (rec._summary) return rec._summary;
    var tx = rec.tx || [];
    var last = tx.length ? tx[tx.length - 1] : null;
    var prev = tx.length > 1 ? tx[tx.length - 2] : null;
    var first = tx.length ? tx[0] : null;
    var out = { last: last, prev: prev, first: first, n: tx.length, chg: null, chgPp: null, cum: null, years: 0, cagr: null };
    if (last) {
      var both = !!(prev && last._t > 0.001 && prev._t > 0.001);
      out.chg = both ? (last.priceEok / prev.priceEok - 1) * 100 : null;
      out.chgPp = (both && last.perPy && prev.perPy) ? (last.perPy / prev.perPy - 1) * 100 : null;
      var span = !!(first && last._t > 0.001 && first._t > 0.001 && tx.length > 1);
      out.cum = span ? (last.priceEok / first.priceEok - 1) * 100 : null;
      out.years = span ? (last._t - first._t) : 0;
      out.cagr = (span && out.years > 0.4 && first.priceEok > 0)
        ? (Math.pow(last.priceEok / first.priceEok, 1 / out.years) - 1) * 100 : null;
    }
    var cs = capSeriesFor(rec);
    out.cap = cs;
    if (cs && cs.points.length) {
      var latest = cs.points[cs.points.length - 1];
      out.capNow = latest;
      if (first && first._t > 0.001) {
        var base = capAt(cs, first._t);
        if (base) { out.capBase = base; out.capChangeBp = Math.round((latest.v - base.v) * 100); }
      }
    }
    rec._summary = out;
    return out;
  }

  function divOf(rec) {
    if (!rec || rec.divYieldPct == null || isNaN(Number(rec.divYieldPct))) return null;
    return Number(rec.divYieldPct);
  }
  function divTextOf(rec) {
    var d = divOf(rec);
    return d == null ? '' : '배당 ' + d.toFixed(1) + '%';
  }

  /* ── 상장리츠 주가 (reits_quotes.js · 기준일 2026-12-18) ─────────────────── */
  function reitQuoteList() {
    var Q = window.NAI_REITS_QUOTES;
    return (Q && Q.list && Q.list.length) ? Q.list : [];
  }
  function reitMeta() {
    var Q = window.NAI_REITS_QUOTES;
    return (Q && Q.meta) ? Q.meta : {};
  }
  function reitNameOfRecord(rec) {
    if (!rec || !rec.divSource) return '';
    var m = /—\s*(.+?)\s*연환산배당률/.exec(String(rec.divSource));
    return m ? m[1].trim() : '';
  }
  function reitQuoteByName(name) {
    if (!name) return null;
    var l = reitQuoteList();
    for (var i = 0; i < l.length; i++) { if (l[i].name === name) return l[i]; }
    return null;
  }
  function reitQuoteByCode(code) {
    if (!code) return null;
    var l = reitQuoteList();
    for (var i = 0; i < l.length; i++) { if (String(l[i].code) === String(code)) return l[i]; }
    return null;
  }
  function reitQuoteForRecord(rec) {
    return reitQuoteByName(reitNameOfRecord(rec));
  }
  function fmtWonN(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }
  function quoteDir(q) { return dirOf(q ? Number(q.changePct) : null); }
  function quoteChangeText(q) {
    if (!q) return '';
    var p = Number(q.changePct) || 0;
    if (Math.abs(p) < 0.0001) return '0.00%';
    return (p > 0 ? '▲' : '▼') + Math.abs(p).toFixed(2) + '%';
  }
  function quoteChangeWon(q) {
    if (!q) return '';
    var c = Number(q.change) || 0;
    return (c > 0 ? '+' : '') + c.toLocaleString('ko-KR') + '원';
  }
  /* 리츠별 딜브릿지 연결 자산 — divSource 의 리츠명으로 연결 (94건·17개 리츠) */
  var _reitHold = null;
  function reitHoldMap() {
    if (_reitHold) return _reitHold;
    _reitHold = {};
    ASSETS.forEach(function (rec) {
      var n = reitNameOfRecord(rec);
      if (!n) return;
      var h = _reitHold[n] || (_reitHold[n] = { name: n, records: [], ids: [] });
      h.records.push(rec);
      (rec.assetIds || []).forEach(function (id) { if (h.ids.indexOf(id) < 0) h.ids.push(id); });
    });
    return _reitHold;
  }
  function reitHoldings(name) { return reitHoldMap()[name] || null; }
  function reitHoldingCount(name) { var h = reitHoldings(name); return h ? h.records.length : 0; }

  function priceTextOf(rec, s) {
    if (!s || !s.last) return '';
    return fmtEokShort(s.last.priceEok) + (s.chg == null ? '' : ' · ' + (s.chg >= 0 ? '▲' : '▼') + Math.abs(s.chg).toFixed(0) + '%');
  }

  function badgeFor(rec) {
    var s = summarize(rec);
    var pt = priceTextOf(rec, s);
    var dt = divTextOf(rec);
    var parts = [];
    if (pt) parts.push(pt);
    if (dt) parts.push(dt);
    if (!parts.length) return null;
    return { text: parts.join(' · '), priceText: pt, divText: dt, dir: dirOf(s.chg), rec: rec, summary: s, div: divOf(rec) };
  }
  function badgeForAssetObject(a) {
    var rec = recordForAsset(a);
    return rec ? badgeFor(rec) : null;
  }

  /* ───────────────────────────── 4. 2D 지도 가격 배지 ───────────────────────────── */
  var S = { map: null, layer: null, on: null, raf: 0, lastShown: 0 };

  function loadBadgePref() {
    try { var v = localStorage.getItem(STORE_KEY); return v === null ? true : v === '1'; } catch (e) { return true; }
  }
  function saveBadgePref(v) { try { localStorage.setItem(STORE_KEY, v ? '1' : '0'); } catch (e) { /* noop */ } }

  function ensureLayer() {
    var area = document.querySelector('.map-area');
    if (!area) return null;
    var el = document.getElementById('pc20yBadgeLayer');
    if (!el) {
      el = document.createElement('div');
      el.id = 'pc20yBadgeLayer';
      el.className = 'pc20y-badge-layer';
      el.setAttribute('aria-label', '공개 거래가 배지 (시범)');
      area.appendChild(el);
    }
    S.layer = el;
    return el;
  }

  function attachMap(map) {
    if (!map) return;
    if (S.map === map) { schedule(); return; }
    S.map = map;
    try {
      if (window.kakao && window.kakao.maps && window.kakao.maps.event) {
        ['idle', 'center_changed', 'zoom_changed', 'bounds_changed'].forEach(function (ev) {
          window.kakao.maps.event.addListener(map, ev, schedule);
        });
      }
    } catch (e) { /* noop */ }
    ensureLayer();
    schedule();
  }

  function schedule() {
    if (S.raf) return;
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 40); };
    S.raf = raf(function () { S.raf = 0; paintBadges(); });
  }

  function paintBadges() {
    var el = ensureLayer();
    if (!el) return;
    var nm = window.naiMap;
    var st = nm && nm.state;
    var show = S.on !== false && S.map && st && st.mapReady && st.map === S.map;
    if (show) {
      var mapEl = document.getElementById('map');
      if (!mapEl || mapEl.classList.contains('hidden') || mapEl.clientWidth < 10 || mapEl.clientHeight < 10) show = false;
      if (document.querySelector('.p3-root:not(.hidden)')) show = false;
      if (document.querySelector('#roadview:not(.hidden)')) show = false;
    }
    if (!show) { el.style.display = 'none'; el.innerHTML = ''; S.lastShown = 0; updateToggleButton(); return; }
    var level = 99;
    try { level = S.map.getLevel(); } catch (e) { show = false; }
    if (!show || level > BADGE_MAX_LEVEL) {
      el.style.display = 'none'; el.innerHTML = ''; S.lastShown = 0; updateToggleButton(); return;
    }
    el.style.display = 'block';

    var list = st.filtered || [];
    var byKey = {};
    list.forEach(function (a) {
      var rec = recordForAsset(a);
      if (!rec) return;
      var prev = byKey[rec.key];
      if (!prev || a.id === st.selectedId) byKey[rec.key] = { rec: rec, assetId: a.id, asset: a };
    });
    var proj = null;
    try { proj = S.map.getProjection(); } catch (e) { return; }
    if (!proj) return;
    var w = el.clientWidth, h = el.clientHeight;
    var items = [];
    Object.keys(byKey).forEach(function (k) {
      var it = byKey[k], a = it.asset;
      var lat = Number(a.lat), lng = Number(a.lng);
      if (!isFinite(lat) || !isFinite(lng) || !lat || !lng) return;
      var pt = null;
      try { pt = proj.containerPointFromCoords(new window.kakao.maps.LatLng(lat, lng)); } catch (e) { return; }
      if (!pt || pt.x < -70 || pt.x > w + 70 || pt.y < -20 || pt.y > h + 40) return;
      var b = badgeFor(it.rec);
      if (!b) return;
      var sel = a.id === st.selectedId;
      var sm = b.summary || {};
      /* 우선순위: 선택 > 상승률(변동률) > 배당수익률 > 거래건수 (겹침 시 이 순서로 표시) */
      var pri = (sel ? 100000 : 0)
        + (sm.chg != null ? 20000 + Math.min(Math.abs(sm.chg), 200) * 10 : 0)
        + (b.div != null ? 10000 + b.div * 10 : 0)
        + (it.rec.tx ? it.rec.tx.length : 0) * 100
        + (b.dir === 'flat' ? 0 : 50);
      items.push({
        x: pt.x, y: pt.y, text: b.text, priceText: b.priceText, divText: b.divText, dir: b.dir, div: b.div,
        rec: it.rec, assetId: it.assetId, sel: sel, pri: pri
      });
    });
    items.sort(function (p, q) { return q.pri - p.pri; });

    var html = '';
    items.forEach(function (it, i) {
      var inner = esc(it.priceText || '') + (it.divText ? '<span class="pc20y-bdiv">' + esc(it.divText) + '</span>' : '');
      var tip = it.rec.name + ' — ' + (it.priceText ? '최근 공개 거래 ' + it.priceText : '공개 거래 이력 없음') +
        (it.divText ? ' · ' + it.divText : '') + ' · 눌러서 20년 차트 보기';
      html += '<button type="button" class="pc20y-badge ' + it.dir + (it.sel ? ' sel' : '') + (it.div != null ? ' has-div' : '') + (it.priceText ? '' : ' div-only') +
        '" data-pc20y-open="' + esc(it.assetId) + '" data-pc20y-idx="' + i + '"' +
        ' title="' + esc(tip) + '"' +
        ' style="left:' + it.x.toFixed(1) + 'px;top:' + it.y.toFixed(1) + 'px">' + inner + '</button>';
    });
    el.innerHTML = html;

    var layerRect = el.getBoundingClientRect();
    var blockers = [];
    ['.map-tools', '#legend', '.map-notice', '.preview-banner'].forEach(function (sel) {
      var n = document.querySelector(sel);
      if (!n || n.classList.contains('hidden')) return;
      var r = n.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      blockers.push({ x: r.left - layerRect.left - 4, y: r.top - layerRect.top - 4, w: r.width + 8, h: r.height + 8 });
    });

    var nodes = el.children, placed = [], shown = 0;
    for (var j = 0; j < nodes.length; j++) {
      var nd = nodes[j], it2 = items[j];
      var bw = nd.offsetWidth, bh = nd.offsetHeight;
      var bx = it2.x - bw / 2, by = it2.y - bh - 12;
      var hit = false, p;
      for (p = 0; p < placed.length; p++) {
        var r = placed[p];
        if (!(bx + bw + 4 <= r.x || bx >= r.x + r.w + 4 || by + bh + 2 <= r.y || by >= r.y + r.h + 2)) { hit = true; break; }
      }
      if (!hit) {
        for (p = 0; p < blockers.length; p++) {
          var bk = blockers[p];
          if (!(bx + bw <= bk.x || bx >= bk.x + bk.w || by + bh <= bk.y || by >= bk.y + bk.h)) { hit = true; break; }
        }
      }
      if (hit) { nd.style.display = 'none'; continue; }
      placed.push({ x: bx, y: by, w: bw, h: bh });
      shown++;
    }
    S.lastShown = shown;
    el.setAttribute('data-total', String(items.length));
    updateToggleButton();
  }

  function updateToggleButton() {
    var btn = document.getElementById('btnPriceBadge');
    if (!btn) return;
    var on = S.on !== false;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = '💰 가격 배지' + (on && S.lastShown ? ' ' + S.lastShown : '');
    btn.title = '공개 확인 거래가가 있는 물건에 가격 배지 표시 (시범) — 표시 ' + S.lastShown + '건 (ON/OFF)';
  }

  function setBadgeOn(v) {
    S.on = !!v;
    saveBadgePref(S.on);
    paintBadges();
    if (window.naiToast) window.naiToast(S.on ? '💰 가격 배지 ON — 공개 거래가가 있는 물건에 표시합니다.' : '💰 가격 배지 OFF', false);
  }

  /* ───────────────────────────── 5. 모달 (종목 차트 · 시장 지수) ───────────────────────────── */
  var CW = 760, CH = 320, CM = { l: 56, r: 58, t: 26, b: 34 };
  var PW = CW - CM.l - CM.r, PH = CH - CM.t - CM.b;

  var M = {
    root: null, open: false, tab: 'asset', rec: null, assetId: null, contextTitle: '',
    period: 20, metric: 'eok', mktActive: null,
    reitSort: null, reitFocus: ''
  };

  function ensureModal() {
    if (M.root) return M.root;
    var d = document.createElement('div');
    d.id = 'pc20yModal';
    d.className = 'pc20y-modal hidden';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.setAttribute('aria-label', '딜브릿지 20년 Cap Rate 지수 · 종목 차트');
    d.innerHTML =
      '<div class="pc20y-backdrop" data-pc20y-close></div>' +
      '<div class="pc20y-dialog" role="document">' +
        '<header class="pc20y-head">' +
          '<div class="pc20y-headmain">' +
            '<div class="pc20y-kicker">📈 딜브릿지 20년 Cap Rate 지수 · 종목 차트 <span class="pc20y-pill">시범</span></div>' +
            '<h3 class="pc20y-title" id="pc20yTitle"></h3>' +
            '<div class="pc20y-sub" id="pc20ySub"></div>' +
          '</div>' +
          '<div class="pc20y-tabs" role="tablist" aria-label="보기 전환">' +
            '<button type="button" role="tab" data-pc20y-tab="asset" id="pc20yTabAsset">종목 차트</button>' +
            '<button type="button" role="tab" data-pc20y-tab="market" id="pc20yTabMarket">시장 지수 20년</button>' +
            '<button type="button" role="tab" data-pc20y-tab="reits" id="pc20yTabReits">📊 상장리츠 주가</button>' +
          '</div>' +
          '<button type="button" class="pc20y-close" data-pc20y-close aria-label="닫기">×</button>' +
        '</header>' +
        '<div class="pc20y-body" id="pc20yBody"></div>' +
      '</div>';
    document.body.appendChild(d);
    d.addEventListener('click', onModalClick);
    M.root = d;
    return d;
  }

  function onModalClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-pc20y-close]')) { closeModal(); return; }
    var tab = t.closest('[data-pc20y-tab]');
    if (tab) { switchTab(tab.getAttribute('data-pc20y-tab')); return; }
    var per = t.closest('[data-pc20y-period]');
    if (per) { M.period = Number(per.getAttribute('data-pc20y-period')) || 20; renderModal(); return; }
    var met = t.closest('[data-pc20y-metric]');
    if (met) { M.metric = met.getAttribute('data-pc20y-metric') === 'perpy' ? 'perpy' : 'eok'; renderModal(); return; }
    var mkt = t.closest('[data-pc20y-mkt]');
    if (mkt) {
      var id = mkt.getAttribute('data-pc20y-mkt');
      if (M.mktActive) M.mktActive[id] = !M.mktActive[id];
      renderModal();
      return;
    }
    /* 📊 상장리츠 주가 — 열 제목 정렬 */
    var srt = t.closest('[data-reit-sort]');
    if (srt) {
      var key = srt.getAttribute('data-reit-sort');
      var st0 = M.reitSort || (M.reitSort = { key: 'marketCapEok', dir: -1 });
      if (st0.key === key) st0.dir = -st0.dir;
      else { st0.key = key; st0.dir = (key === 'name' || key === 'sector') ? 1 : -1; }
      renderModal();
      return;
    }
    /* 📊 상장리츠 주가 — 리츠 행/보유자산 클릭 → 지도 필터로 이동 (네이버 링크는 그대로 새 창) */
    if (t.closest('a.pc20y-rnaver')) return;
    var go = t.closest('[data-pc20y-reit-go]');
    if (go) { e.preventDefault(); goReitAssets(go.getAttribute('data-pc20y-reit-go')); return; }
  }

  function switchTab(tab) {
    if (tab === 'asset' && !M.rec) {
      if (window.naiToast) window.naiToast('공개 거래 이력이 있는 물건을 선택하면 종목 차트가 열립니다.', true);
      return;
    }
    M.tab = tab === 'market' ? 'market' : (tab === 'reits' ? 'reits' : 'asset');
    renderModal();
  }

  /* 📊 상장리츠 주가 현황 탭 열기 — code 를 주면 해당 리츠 행 강조 */
  function openReitsTab(code) {
    M.tab = 'reits';
    M.reitFocus = code ? String(code) : '';
    if (!M.reitSort) M.reitSort = { key: 'marketCapEok', dir: -1 };
    ensureModal();
    M.open = true;
    M.root.classList.remove('hidden');
    document.body.classList.add('pc20y-modal-open');
    renderModal();
  }

  /* 리츠 행 클릭 → 그 리츠가 보유한 딜브릿지 지도 자산만 남기고 지도로 이동 */
  function goReitAssets(code) {
    var q = reitQuoteByCode(code);
    if (!q) return;
    var h = reitHoldings(q.name);
    var ids = h ? h.ids.slice() : [];
    var st = window.naiMap && window.naiMap.state;
    if (st && st.assets && st.assets.length) {
      var exist = {};
      st.assets.forEach(function (a) { exist[a.id] = 1; });
      ids = ids.filter(function (id) { return !!exist[id]; });
    }
    if (!ids.length) {
      if (window.naiToast) window.naiToast(q.name + '은(는) 딜브릿지 공개 자산 DB에 연결된 자산이 없습니다.', true);
      return;
    }
    closeModal();
    if (window.naiShowView) { try { window.naiShowView('map'); } catch (e1) { /* noop */ } }
    setTimeout(function () {
      if (window.naiMap && window.naiMap.focusIds) {
        try { window.naiMap.focusIds(ids, q.name + ' 보유자산'); } catch (e2) { /* noop */ }
      }
    }, 140);
    if (window.naiToast) window.naiToast(q.name + ' 보유자산 ' + ids.length + '건만 표시합니다. [필터 초기화]로 해제합니다.', false);
  }

  function openRecord(rec, tab, assetId) {
    M.rec = rec;
    M.assetId = assetId || (rec.assetIds && rec.assetIds[0]) || null;
    M.tab = tab === 'market' ? 'market' : 'asset';
    M.period = 20; M.metric = 'eok';
    M.contextTitle = ''; M.reitFocus = '';
    ensureModal();
    M.open = true;
    M.root.classList.remove('hidden');
    document.body.classList.add('pc20y-modal-open');
    renderModal();
  }

  function openByAssetId(id, key) {
    var st = window.naiMap && window.naiMap.state;
    var a = null;
    if (st) {
      if (st.index && st.index[id]) a = st.index[id];
      if (!a && st.assets) for (var i = 0; i < st.assets.length; i++) if (st.assets[i].id === id) { a = st.assets[i]; break; }
    }
    var rec = (a && recordForAsset(a)) || (id && byAssetId[id]) || (key && recordByKey(key)) || null;
    if (rec) { openRecord(rec, 'asset', id || (rec.assetIds && rec.assetIds[0]) || null); return; }
    openMarket(a || null);
  }
  function openByKey(key) {
    var rec = recordByKey(key);
    if (rec) openRecord(rec, 'asset', (rec.assetIds && rec.assetIds[0]) || null);
  }
  function openMarket(asset) {
    M.rec = null; M.assetId = asset ? asset.id : null;
    M.tab = 'market'; M.contextTitle = asset ? String(asset.name || '') : ''; M.reitFocus = '';
    ensureModal();
    M.open = true;
    M.root.classList.remove('hidden');
    document.body.classList.add('pc20y-modal-open');
    renderModal();
  }
  function closeModal() {
    if (!M.root) return;
    M.open = false;
    M.root.classList.add('hidden');
    document.body.classList.remove('pc20y-modal-open');
  }

  function renderModal() {
    if (!M.root) return;
    var tA = M.root.querySelector('#pc20yTabAsset'), tM = M.root.querySelector('#pc20yTabMarket'), tR = M.root.querySelector('#pc20yTabReits');
    if (tA) {
      tA.classList.toggle('on', M.tab === 'asset');
      tA.setAttribute('aria-selected', String(M.tab === 'asset'));
      tA.disabled = !M.rec;
      tA.title = M.rec ? '이 물건의 공개 거래 이력 + 권역 Cap Rate 차트' : '거래 이력이 있는 물건을 선택하면 열립니다';
    }
    if (tM) {
      tM.classList.toggle('on', M.tab === 'market');
      tM.setAttribute('aria-selected', String(M.tab === 'market'));
    }
    if (tR) {
      tR.classList.toggle('on', M.tab === 'reits');
      tR.setAttribute('aria-selected', String(M.tab === 'reits'));
    }
    if (M.tab === 'asset' && M.rec) renderAssetTab();
    else if (M.tab === 'reits') renderReitsTab();
    else renderMarketTab();
    M.root.querySelector('.pc20y-body').scrollTop = 0;
  }

  /* ── 차트 공통 헬퍼 ── */
  function svgOpen() {
    return '<svg class="pc20y-svg" viewBox="0 0 ' + CW + ' ' + CH + '" role="img" aria-label="20년 Cap Rate · 거래가 차트" preserveAspectRatio="xMidYMid meet">';
  }
  function svgClose() { return '</svg>'; }

  function xTicks(x0, x1) {
    var span = x1 - x0;
    var step = span > 15 ? 2 : 1;
    var out = [];
    for (var y = Math.ceil(x0 - 1e-6); y <= x1 + 1e-6; y += step) out.push(y);
    return out;
  }

  function axisNumber(v, metric) {
    if (metric === 'perpy') return Math.round(v).toLocaleString('ko-KR');
    return v >= 10000 ? (Math.round(v / 1000) / 10) + '조' : Math.round(v).toLocaleString('ko-KR');
  }

  /* ── 5-A. 종목 차트 ── */
  function buildAssetView(rec, s, period, metric) {
    var x1 = 2027.0;
    var x0 = period >= 20 ? 2006.0 : (NOW_YEAR - period);
    var tx = rec.tx.filter(function (p) { return p._t >= x0 - 0.02 && p._t <= x1; });
    var allPerPy = tx.length > 0 && tx.every(function (p) { return p.perPy != null; });
    var usePerPy = metric === 'perpy' && allPerPy;

    var cs = s.cap || null;
    var cap = cs ? cs.points.filter(function (p) { return p.t >= x0 - 0.02 && p.t <= x1 && p.v != null; }) : [];
    var ref = cs && cs.ref ? cs.ref.filter(function (p) { return p.t >= x0 - 0.02 && p.t <= x1; }) : [];
    var bands = cs && cs.bands ? cs.bands.filter(function (b) { return b.t >= x0 - 0.02 && b.t <= x1; }) : [];

    var sx = function (t) { return CM.l + (t - x0) / (x1 - x0) * PW; };

    var lvals = tx.map(function (p) { return usePerPy ? p.perPy : p.priceEok; });
    var lmin, lmax, lticks;
    if (!lvals.length) {
      lmin = 0; lmax = 1; lticks = [0, 0.5, 1];
    } else {
      lmin = Math.min.apply(null, lvals); lmax = Math.max.apply(null, lvals);
      if (lmax - lmin < 1e-9) { var pad = Math.max(lmax * 0.12, 1); lmin -= pad; lmax += pad; }
      else { var pd = (lmax - lmin) * 0.16; lmin -= pd; lmax += pd; }
      if (lmin < 0) lmin = 0;
      lticks = niceTicks(lmin, lmax, 4);
      lmin = Math.min(lmin, lticks[0]); lmax = Math.max(lmax, lticks[lticks.length - 1]);
    }
    var syL = function (v) { return CM.t + (1 - (v - lmin) / (lmax - lmin)) * PH; };

    var rvals = cap.map(function (p) { return p.v; }).concat(ref.map(function (p) { return p.v; }));
    bands.forEach(function (b) { rvals.push(b.lo, b.hi); });
    var rmin, rmax, rticks, hasR = rvals.length > 0;
    if (!hasR) { rmin = 0; rmax = 1; rticks = []; }
    else {
      rmin = Math.min.apply(null, rvals); rmax = Math.max.apply(null, rvals);
      if (rmax - rmin < 0.2) { rmin -= 0.3; rmax += 0.3; } else { var rp = (rmax - rmin) * 0.12; rmin -= rp; rmax += rp; }
      rticks = niceTicks(rmin, rmax, 4);
      rmin = Math.min(rmin, rticks[0]); rmax = Math.max(rmax, rticks[rticks.length - 1]);
    }
    var syR = function (v) { return CM.t + (1 - (v - rmin) / (rmax - rmin)) * PH; };

    var svg = svgOpen();
    /* 그리드 */
    var i;
    for (i = 0; i < lticks.length; i++) {
      var ly = syL(lticks[i]);
      svg += '<line class="pc20y-grid" x1="' + CM.l + '" x2="' + (CM.l + PW) + '" y1="' + ly.toFixed(1) + '" y2="' + ly.toFixed(1) + '"/>';
      svg += '<text class="pc20y-axis pc20y-axis-l" x="' + (CM.l - 8) + '" y="' + (ly + 3.5).toFixed(1) + '" text-anchor="end">' + esc(axisNumber(lticks[i], usePerPy ? 'perpy' : 'eok')) + '</text>';
    }
    if (hasR) {
      for (i = 0; i < rticks.length; i++) {
        var ry = syR(rticks[i]);
        svg += '<text class="pc20y-axis pc20y-axis-r" x="' + (CM.l + PW + 8) + '" y="' + (ry + 3.5).toFixed(1) + '" text-anchor="start">' + rticks[i].toFixed(1) + '%</text>';
      }
    }
    var xt = xTicks(x0, x1);
    for (i = 0; i < xt.length; i++) {
      var xx = sx(xt[i]);
      svg += '<line class="pc20y-gridv" x1="' + xx.toFixed(1) + '" x2="' + xx.toFixed(1) + '" y1="' + CM.t + '" y2="' + (CM.t + PH) + '"/>';
      svg += '<text class="pc20y-axis pc20y-xlab" x="' + xx.toFixed(1) + '" y="' + (CH - 12) + '" text-anchor="middle">' + xt[i] + '</text>';
    }
    /* 참고 밴드 (2006 1Q Colliers 7.0~7.5%) */
    bands.forEach(function (b) {
      var yTop = syR(b.hi), yBot = syR(b.lo);
      svg += '<rect class="pc20y-band" x="' + (sx(b.t) - 5).toFixed(1) + '" y="' + yTop.toFixed(1) + '" width="10" height="' + Math.max(2, yBot - yTop).toFixed(1) + '" rx="2"><title>' + esc(b.label + ' 서울 프라임 투자수익률 ' + b.lo + '~' + b.hi + '% · ' + b.src) + '</title></rect>';
    });
    /* 축 제목 */
    svg += '<text class="pc20y-axtitle" x="' + CM.l + '" y="14">좌축 ' + (usePerPy ? '평당가(만원/평)' : '거래가(억원)') + '</text>';
    if (hasR) svg += '<text class="pc20y-axtitle pc20y-axtitle-r" x="' + (CM.l + PW) + '" y="14" text-anchor="end">우축 ' + esc(cs ? cs.short : '') + ' Cap Rate(%)</text>';

    /* 참고 연간(세빌스) — 점선 + 빈 원 */
    var refPts = ref.map(function (p) { return { t: p.t, px: sx(p.t), py: syR(p.v), p: p }; });
    if (refPts.length > 1) {
      svg += '<path class="pc20y-ref-line" d="' + refPts.map(function (q, k) { return (k ? 'L' : 'M') + q.px.toFixed(1) + ' ' + q.py.toFixed(1); }).join(' ') + '"/>';
    }
    refPts.forEach(function (q) {
      svg += '<circle class="pc20y-ref-dot" cx="' + q.px.toFixed(1) + '" cy="' + q.py.toFixed(1) + '" r="3.6"/>';
    });

    /* Cap Rate 선 */
    var cPts = cap.map(function (p) { return { t: p.t, px: sx(p.t), py: syR(p.v), p: p }; });
    if (cPts.length > 1) {
      splitSegments(cPts, (cs && cs.gap) || 0.6).forEach(function (seg) {
        if (seg.length > 1) svg += '<path class="pc20y-cap-line" d="' + seg.map(function (q, k) { return (k ? 'L' : 'M') + q.px.toFixed(1) + ' ' + q.py.toFixed(1); }).join(' ') + '"/>';
      });
    }
    cPts.forEach(function (q) {
      svg += '<circle class="pc20y-cap-dot" cx="' + q.px.toFixed(1) + '" cy="' + q.py.toFixed(1) + '" r="2.4"/>';
    });

    /* 종목 거래가 선 + 포인트 */
    var aPts = tx.map(function (p) {
      var v = usePerPy ? p.perPy : p.priceEok;
      var cn = cs ? capAt(cs, p._t) : null;
      return { t: p._t, px: sx(p._t), py: syL(v), p: p, v: v, capNear: cn };
    });
    if (aPts.length > 1) {
      svg += '<path class="pc20y-asset-line" d="' + aPts.map(function (q, k) { return (k ? 'L' : 'M') + q.px.toFixed(1) + ' ' + q.py.toFixed(1); }).join(' ') + '"/>';
    }
    aPts.forEach(function (q, k) {
      svg += '<circle class="pc20y-asset-dot' + (q.p.approx ? ' approx' : '') + '" data-k="' + k + '" cx="' + q.px.toFixed(1) + '" cy="' + q.py.toFixed(1) + '" r="5"/>';
      if (aPts.length <= 4) {
        var lbl = usePerPy ? Math.round(q.v).toLocaleString('ko-KR') : Math.round(q.v).toLocaleString('ko-KR');
        svg += '<text class="pc20y-ptlab" x="' + q.px.toFixed(1) + '" y="' + (q.py - 10).toFixed(1) + '" text-anchor="middle">' + esc(lbl) + '</text>';
      }
    });
    if (!aPts.length) {
      svg += '<text class="pc20y-noasset" x="' + (CM.l + PW / 2) + '" y="' + (CM.t + PH / 2) + '" text-anchor="middle">선택한 기간에 공개 거래 이력이 없습니다 — 20년(전체) 탭에서 확인하세요</text>';
    }
    /* 가이드·강조점 */
    svg += '<line class="pc20y-guide" x1="0" x2="0" y1="' + CM.t + '" y2="' + (CM.t + PH) + '" style="display:none"/>';
    svg += '<circle class="pc20y-dot" r="6.5" cx="0" cy="0" style="display:none"/>';
    svg += svgClose();

    return {
      svg: svg, aPts: aPts, cPts: cPts, refPts: refPts, usePerPy: usePerPy, cs: cs,
      x0: x0, x1: x1
    };
  }

  function tipAssetHtml(pt, view) {
    var p = pt.p;
    var h = '<div class="pc20y-tip-date">' + esc(p._label) + (p.approx ? ' <span class="pc20y-approx">약</span>' : '') + '</div>';
    h += '<div class="pc20y-tip-row"><span>거래가</span><b>' + esc(fmtEok(p.priceEok)) + '</b></div>';
    if (p.perPy != null) h += '<div class="pc20y-tip-row"><span>평당</span><b>' + esc(fmtPerPy(p.perPy)) + '</b></div>';
    if (pt.capNear) {
      h += '<div class="pc20y-tip-row"><span>' + esc(view.cs.short) + ' Cap</span><b>' + pt.capNear.v.toFixed(2) + '% <small>' + esc(pt.capNear.label) + (pt.capNear.before ? ' 기준' : '') + '</small></b></div>';
    }
    h += '<div class="pc20y-tip-src">출처: ' + esc(p.src) + '</div>';
    return h;
  }

  function bindChartTip(box, view, kind) {
    var svg = box.querySelector('svg.pc20y-svg');
    var tip = box.querySelector('.pc20y-tip');
    if (!svg || !tip) return;
    var guide = svg.querySelector('.pc20y-guide');
    var dot = svg.querySelector('.pc20y-dot');
    var pinned = null;

    function toSvgX(clientX) {
      var r = svg.getBoundingClientRect();
      return (clientX - r.left) / r.width * CW;
    }
    function nearest(list, x, maxD) {
      var best = null, bd = maxD;
      for (var i = 0; i < list.length; i++) {
        var d = Math.abs(list[i].px - x);
        if (d <= bd) { bd = d; best = list[i]; }
      }
      return best;
    }
    function place(px, py) {
      var br = box.getBoundingClientRect(), sr = svg.getBoundingClientRect();
      var x = sr.left - br.left + px / CW * sr.width;
      var y = sr.top - br.top + py / CH * sr.height;
      tip.style.left = Math.round(x) + 'px';
      tip.style.top = Math.round(y) + 'px';
      tip.classList.toggle('flip', x > (box.clientWidth - 190));
      tip.classList.toggle('below', y < 128);
    }
    function show(pt) {
      if (!pt) { hide(); return; }
      if (kind === 'market') {
        tip.innerHTML = marketTipHtml(pt);
      } else if (pt.type === 'asset') {
        tip.innerHTML = tipAssetHtml(pt, view);
      } else if (pt.type === 'cap') {
        tip.innerHTML = '<div class="pc20y-tip-date">' + esc(pt.p.label) + '</div>' +
          '<div class="pc20y-tip-row"><span>' + esc(view.cs.short) + ' Cap Rate</span><b>' + pt.p.v.toFixed(2) + '%</b></div>' +
          '<div class="pc20y-tip-src">출처: ' + esc(view.cs.source) + '</div>';
      } else {
        tip.innerHTML = '<div class="pc20y-tip-date">' + esc(pt.p.label) + ' <span class="pc20y-approx">참고·서울 프라임 연간</span></div>' +
          '<div class="pc20y-tip-row"><span>세빌스 서울 프라임</span><b>' + pt.p.v.toFixed(1) + '%</b></div>' +
          '<div class="pc20y-tip-src">출처: ' + esc(pt.p.src) + '</div>';
      }
      tip.classList.remove('hidden');
      place(pt.px, pt.py);
      if (guide) { guide.setAttribute('x1', pt.px.toFixed(1)); guide.setAttribute('x2', pt.px.toFixed(1)); guide.style.display = ''; }
      if (dot) { dot.setAttribute('cx', pt.px.toFixed(1)); dot.setAttribute('cy', pt.py.toFixed(1)); dot.style.display = ''; }
    }
    function hide() {
      tip.classList.add('hidden');
      if (guide) guide.style.display = 'none';
      if (dot) dot.style.display = 'none';
    }
    function findHit(clientX) {
      var x = toSvgX(clientX);
      if (kind === 'market') return nearest(view.hitPts || [], x, 28);
      if (view.aPts && view.aPts.length) {
        var a = nearest(view.aPts.map(function (q) { return { px: q.px, py: q.py, type: 'asset', p: q.p, capNear: q.capNear }; }), x, 36);
        if (a) return a;
      }
      if (view.cPts && view.cPts.length) {
        var c = nearest(view.cPts.map(function (q) { return { px: q.px, py: q.py, type: 'cap', p: q.p }; }), x, 12);
        if (c) return c;
      }
      if (view.refPts && view.refPts.length) {
        var rf = nearest(view.refPts.map(function (q) { return { px: q.px, py: q.py, type: 'ref', p: q.p }; }), x, 12);
        if (rf) return rf;
      }
      return null;
    }

    svg.addEventListener('pointermove', function (e) {
      if (pinned) return;
      show(findHit(e.clientX));
    });
    svg.addEventListener('pointerleave', function () { if (!pinned) hide(); });
    svg.addEventListener('click', function (e) {
      var hit = findHit(e.clientX);
      if (!hit) { pinned = null; hide(); return; }
      if (pinned && pinned.px === hit.px) { pinned = null; hide(); return; }
      pinned = hit; show(hit);
    });
  }

  function txTable(rec, s) {
    var rows = rec.tx.map(function (p, i) {
      var prev = rec.tx[i - 1];
      var chg = (prev && prev._t > 0.001 && p._t > 0.001) ? (p.priceEok / prev.priceEok - 1) * 100 : null;
      var chgH = chg == null ? '<span class="pc20y-dim">—</span>'
        : '<span class="' + dirOf(chg) + '">' + esc(fmtDelta(chg)) + '</span>';
      return '<tr' + (i === rec.tx.length - 1 ? ' class="last"' : '') + '>' +
        '<td class="dt">' + esc(p._label || '기준일 미상') + (p.approx ? ' <span class="pc20y-approx">약</span>' : '') + '</td>' +
        '<td class="num">' + esc(fmtEok(p.priceEok)) + '</td>' +
        '<td class="num">' + (p.perPy != null ? esc(fmtPerPy(p.perPy)) : '—') + '</td>' +
        '<td class="num">' + chgH + '</td>' +
        '<td class="src">' + esc(p.src) + '</td></tr>';
    }).join('');
    return '<div class="pc20y-txtable"><table><thead><tr><th>기준일</th><th>거래가</th><th>평당</th><th>직전 대비</th><th>출처</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function renderAssetTab() {
    var rec = M.rec;
    var s = summarize(rec);
    var title = M.root.querySelector('#pc20yTitle');
    var sub = M.root.querySelector('#pc20ySub');
    var zoneTxt = rec.zone === 'ALL' ? '서울 전체 기준' : (rec.zone + (rec.sector === 'office' ? '' : ''));
    if (title) title.textContent = rec.name;
    if (sub) {
      sub.innerHTML = esc(sectorKo(rec.sector) + ' · ' + zoneTxt + ' · ' + (rec.tx.length ? '공개 거래 ' + rec.tx.length + '건' : '공개 거래 이력 없음')) +
        (rec.gfaNote ? ' · ' + esc(rec.gfaNote) : '');
    }
    var last = s.last, prev = s.prev;
    var chgDir = dirOf(s.chg);
    var chgTxt = s.chg == null ? '<span class="pc20y-dim">' + (last ? '공개 이력 1건' : '공개 이력 없음') + '</span>'
      : '<span class="pc20y-num ' + chgDir + '">' + esc(fmtDelta(s.chg)) + '</span>';
    var chgSub = s.chg != null ? ((prev._label || '기준일 미상') + ' → ' + (last._label || '기준일 미상') + (s.chgPp != null && Math.abs(s.chgPp - s.chg) > 0.2 ? ' · 평당 ' + fmtDelta(s.chgPp) : ''))
      : (last ? '직전 공개 거래 없음' : '공개 거래 이력 없음');

    var capNow = s.capNow;
    var capTitle = capNow ? (s.cap ? s.cap.short : '') + ' Cap Rate' : '권역 Cap Rate';
    var capVal = capNow ? capNow.v.toFixed(2) + '%' : '—';
    var capSub = capNow ? (capNow.label + ' 기준' + (s.capChangeBp != null ? ' · ' + (s.capChangeBp <= 0 ? '▼ ' : '▲ +') + Math.abs(s.capChangeBp) + 'bp (' + s.capBase.label + ' ' + s.capBase.v.toFixed(2) + '%' + (s.capBase.before ? '·시계열 시작' : '') + ')' : '')) : '시장 지수 미확보';

    var cumTxt = s.cum == null ? '—' : (s.cum >= 0 ? '+' : '') + s.cum.toFixed(1) + '%';
    var cumSub = s.cum == null ? (last ? '이력 1건' : '공개 이력 없음') : ('CAGR ' + (s.cagr == null ? '—' : fmtPct(s.cagr, 1)) + ' · ' + s.years.toFixed(1) + '년');

    var divY = divOf(rec);
    var hasDiv = divY != null;
    var rq = reitQuoteForRecord(rec);      /* 상장리츠 주가 (reits_quotes.js · 기준일 2026-12-18) */
    var hasQuote = !!rq;
    var hasPerPy = rec.tx.some(function (p) { return p.perPy != null; });
    if (M.metric === 'perpy' && (!prev && rec.tx.length === 1 && !hasPerPy)) M.metric = 'eok';
    if (M.metric === 'perpy' && !rec.tx.every(function (p) { return p.perPy != null; })) M.metric = 'eok';

    var view = buildAssetView(rec, s, M.period, M.metric);

    var sumN = 4 + (hasDiv ? 1 : 0) + (hasQuote ? 1 : 0);
    var html = '';
    html += '<div class="pc20y-summary' + (sumN === 6 ? ' six' : (sumN === 5 ? ' five' : '')) + '">';
    html += '<div class="pc20y-card hero"><span class="pc20y-lab">최근 공개 거래가' + (last && last.approx ? ' <span class="pc20y-approx">약</span>' : '') + '</span>' +
      '<strong class="pc20y-num">' + (last ? esc(fmtEok(last.priceEok)) : '—') + '</strong>' +
      '<span class="pc20y-sub2">' + (last ? ((last.perPy != null ? '평당 ' + esc(fmtPerPy(last.perPy)) + ' · ' : '') + esc(last._label || '기준일 미상') + ' 기준') : '공개 거래 이력 없음') + '</span></div>';
    html += '<div class="pc20y-card"><span class="pc20y-lab">직전 거래 대비</span>' + chgTxt + '<span class="pc20y-sub2">' + esc(chgSub) + '</span></div>';
    html += '<div class="pc20y-card"><span class="pc20y-lab">누적 상승률</span><strong class="pc20y-num">' + esc(cumTxt) + '</strong><span class="pc20y-sub2">' + esc(cumSub) + '</span></div>';
    html += '<div class="pc20y-card"><span class="pc20y-lab">' + esc(capTitle) + '</span><strong class="pc20y-num cap">' + esc(capVal) + '</strong><span class="pc20y-sub2">' + esc(capSub) + '</span></div>';
    if (hasQuote) {
      var qd = quoteDir(rq);
      html += '<div class="pc20y-card quote"><span class="pc20y-lab">주가 <span class="pc20y-tag">상장리츠</span></span>' +
        '<strong class="pc20y-num quote" title="전일대비 ' + esc(quoteChangeWon(rq) + ' (' + quoteChangeText(rq) + ')') + ' · 정규장 종가 ' + esc(fmtWonN(rq.regularClose)) + ' (' + esc((Number(rq.regularChange) > 0 ? '+' : '') + Number(rq.regularChange).toLocaleString('ko-KR') + '원, ' + (Number(rq.regularChangePct) > 0 ? '+' : '') + Number(rq.regularChangePct).toFixed(2) + '%') + ')">' +
          esc(fmtWonN(rq.price)) + ' <span class="pc20y-qchg ' + qd + '">' + esc(quoteChangeText(rq)) + '</span></strong>' +
        '<span class="pc20y-sub2"><b>' + esc(rq.name) + '</b> · ' + esc(rq.code) + ' · 기준 ' + esc(reitMeta().asOf || AS_OF) +
          ' · <a class="pc20y-qlink" href="' + esc(rq.naverUrl) + '" target="_blank" rel="noopener" title="네이버 금융에서 ' + esc(rq.name) + ' 보기">네이버 금융 ↗</a>' +
          ' · <button type="button" class="pc20y-qlink pc20y-qbtn" data-pc20y-reit="' + esc(rq.code) + '" title="상장리츠 주가 현황 표로 이동">주가 현황</button></span></div>';
    }
    if (hasDiv) {
      html += '<div class="pc20y-card div"><span class="pc20y-lab">배당수익률 <span class="pc20y-tag">상장리츠</span></span>' +
        '<strong class="pc20y-num div">' + divY.toFixed(2) + '%</strong>' +
        '<span class="pc20y-sub2">' + esc(rec.divSource || '') + (rec.divAsOf ? ' · 기준 ' + esc(rec.divAsOf) : '') + '</span></div>';
    }
    html += '</div>';

    html += '<div class="pc20y-toolbar">';
    html += '<div class="pc20y-seg" role="group" aria-label="기간 선택">' +
      [5, 10, 20].map(function (n) {
        return '<button type="button" data-pc20y-period="' + n + '" class="' + (M.period === n ? 'on' : '') + '">' + (n === 20 ? '20년(전체)' : n + '년') + '</button>';
      }).join('') + '</div>';
    html += '<div class="pc20y-seg" role="group" aria-label="좌축 기준 선택">' +
      '<button type="button" data-pc20y-metric="eok" class="' + (M.metric === 'eok' ? 'on' : '') + '">거래가(억원)</button>' +
      '<button type="button" data-pc20y-metric="perpy" class="' + (M.metric === 'perpy' ? 'on' : '') + '"' + (hasPerPy ? '' : ' disabled title="평당 면적 자료가 없는 물건입니다"') + '>평당가(만원)</button>' +
      '</div>';
    html += '<div class="pc20y-legend"><span class="lg asset"><i></i>' + (view.usePerPy ? '종목 평당가' : '종목 거래가') + ' (좌축)</span>' +
      '<span class="lg cap"><i></i>' + esc(s.cap ? s.cap.short : '') + ' Cap Rate (우축)</span>' +
      (s.cap && s.cap.ref && s.cap.ref.length ? '<span class="lg ref"><i></i>서울 프라임 연간(세빌스·참고)</span>' : '') +
      '</div>';
    html += '</div>';

    html += '<div class="pc20y-chartwrap"><div class="pc20y-svgbox">' + view.svg + '<div class="pc20y-tip hidden" role="tooltip"></div></div></div>';

    html += '<p class="pc20y-chartnote">' + (s.cap && s.cap.note ? esc(s.cap.note) + ' ' : '') +
      '호버·탭: 날짜·금액·평당가·당시 권역 Cap Rate·출처. 거래가에 마우스를 올리면 세부 툴팁이 표시됩니다.</p>';

    if (rec.tx.length) {
      html += '<div class="pc20y-txblock"><h4>공개 거래 이력 <span>' + rec.tx.length + '건</span></h4>' + txTable(rec, s) + '</div>';
    } else {
      html += '<div class="pc20y-txblock"><h4>공개 거래 이력 <span>0건</span></h4>' +
        '<div class="pc20y-prnote">공개 확인된 취득·매각 거래 이력이 없습니다. 상장리츠 배당수익률과 권역 Cap Rate만 제공합니다.</div></div>';
    }

    html += '<div class="pc20y-srcline">';
    html += '<div><b>시장 지수 출처</b> ' + esc(s.cap ? s.cap.source : '—') + ' (기준일 ' + esc(s.cap ? s.cap.asOf : '—') + ')</div>';
    html += '<div><b>거래 이력 출처</b> 각 행의 출처 참고 — 공개 공시·실거래·언론 보도. <b>기준일</b> ' + esc(AS_OF) + '</div>';
    html += '<div class="pc20y-disc">⚠️ ' + esc(DISCLAIMER) + ' 개별 거래의 면적·권리관계·Cap Rate는 공개 자료 기준의 참고치입니다.</div>';
    html += '</div>';

    var body = M.root.querySelector('#pc20yBody');
    body.innerHTML = html;
    bindChartTip(body.querySelector('.pc20y-svgbox'), view, 'asset');
  }

  /* ── 5-B. 시장 지수 20년 ── */
  function marketSeriesList() {
    var out = [];
    var cols = { CBD: '#1d4ed8', GBD: '#dc2626', YBD: '#059669', ALL: '#64748b' };
    ['CBD', 'GBD', 'YBD', 'ALL'].forEach(function (z) {
      out.push({
        id: 'OFF_' + z,
        label: z === 'ALL' ? '오피스 서울 전체' : '오피스 ' + z,
        color: cols[z],
        points: officeZoneSeries(z),
        gap: 0.6,
        on: z !== 'ALL'
      });
    });
    out.push({
      id: 'OFF_REF', label: '오피스 프라임 연간(세빌스·참고)', color: '#94a3b8', dashed: true,
      points: (MKT.office.refAnnual || []).map(function (p) { var d = parseDate(p.label); return { t: d.t, label: p.label, v: p.v }; }),
      gap: 1.2,
      on: false
    });
    var lgp = [];
    MKT.logistics.capLabels.forEach(function (lb, i) {
      var v = MKT.logistics.capZones['수도권'][i];
      if (v == null) return;
      var d = parseDate(lb);
      lgp.push({ t: d.t, label: d.label, v: v });
    });
    out.push({ id: 'LOG', label: '물류 수도권', color: '#7c3aed', points: lgp, gap: 0.6, on: true });
    out.push({
      id: 'HOTEL', label: '호텔 서울', color: '#db2777', gap: 1.5,
      points: MKT.hotel.capPoints.map(function (p) { return { t: p.t, label: p.label, v: p.v }; }), on: true
    });
    return out;
  }

  function ensureMktActive() {
    if (M.mktActive) return M.mktActive;
    M.mktActive = {};
    marketSeriesList().forEach(function (s) { M.mktActive[s.id] = !!s.on; });
    return M.mktActive;
  }

  function buildMarketView() {
    var active = ensureMktActive();
    var list = marketSeriesList().map(function (s) {
      var on = !!active[s.id];
      return { id: s.id, label: s.label, color: s.color, dashed: s.dashed, gap: s.gap, on: on, points: s.points };
    });
    var x0 = 2005.0, x1 = 2027.0;
    var vals = [];
    list.forEach(function (s) {
      if (!s.on) return;
      s.points.forEach(function (p) { if (p.t >= x0 && p.t <= x1 && p.v != null) vals.push(p.v); });
    });
    var ymin = 0, ymax = 1, yticks = [0, 0.5, 1];
    if (vals.length) {
      ymin = Math.min.apply(null, vals); ymax = Math.max.apply(null, vals);
      if (ymax - ymin < 1) { ymin -= 0.5; ymax += 0.5; } else { var p = (ymax - ymin) * 0.12; ymin -= p; ymax += p; }
      ymin = Math.max(0, Math.floor(ymin));
      ymax = Math.ceil(ymax);
      yticks = niceTicks(ymin, ymax, 4);
      ymin = Math.min(ymin, yticks[0]); ymax = Math.max(ymax, yticks[yticks.length - 1]);
    }
    var sx = function (t) { return CM.l + (t - x0) / (x1 - x0) * PW; };
    var sy = function (v) { return CM.t + (1 - (v - ymin) / (ymax - ymin)) * PH; };

    var svg = svgOpen();
    var i;
    for (i = 0; i < yticks.length; i++) {
      var yy = sy(yticks[i]);
      svg += '<line class="pc20y-grid" x1="' + CM.l + '" x2="' + (CM.l + PW) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '"/>';
      svg += '<text class="pc20y-axis pc20y-axis-l" x="' + (CM.l - 8) + '" y="' + (yy + 3.5).toFixed(1) + '" text-anchor="end">' + yticks[i].toFixed(1) + '%</text>';
    }
    var xt = xTicks(x0, x1);
    for (i = 0; i < xt.length; i++) {
      var xx = sx(xt[i]);
      svg += '<line class="pc20y-gridv" x1="' + xx.toFixed(1) + '" x2="' + xx.toFixed(1) + '" y1="' + CM.t + '" y2="' + (CM.t + PH) + '"/>';
      svg += '<text class="pc20y-axis pc20y-xlab" x="' + xx.toFixed(1) + '" y="' + (CH - 12) + '" text-anchor="middle">' + xt[i] + '</text>';
    }
    var hitPts = [];
    list.forEach(function (s) {
      if (!s.on) return;
      var pts = s.points.filter(function (p) { return p.t >= x0 && p.t <= x1 && p.v != null; });
      var pp = pts.map(function (p) { return { t: p.t, px: sx(p.t), py: sy(p.v), p: p }; });
      if (pp.length > 1) {
        splitSegments(pp, s.gap || 0.6).forEach(function (seg) {
          if (seg.length > 1) svg += '<path class="pc20y-mline' + (s.dashed ? ' dashed' : '') + '" stroke="' + s.color + '" d="' + seg.map(function (q, k) { return (k ? 'L' : 'M') + q.px.toFixed(1) + ' ' + q.py.toFixed(1); }).join(' ') + '"/>';
        });
      }
      pp.forEach(function (q) {
        svg += '<circle class="pc20y-mdot" cx="' + q.px.toFixed(1) + '" cy="' + q.py.toFixed(1) + '" r="' + (s.dashed ? 3 : 2.6) + '" fill="' + (s.dashed ? '#fff' : s.color) + '" stroke="' + s.color + '"/>';
        hitPts.push({ px: q.px, py: q.py, p: q.p, color: s.color, label: s.label });
      });
    });
    svg += '<text class="pc20y-axtitle" x="' + CM.l + '" y="14">Cap Rate (%) — 서울 오피스 3대 권역 · 물류 · 호텔</text>';
    svg += '<line class="pc20y-guide" x1="0" x2="0" y1="' + CM.t + '" y2="' + (CM.t + PH) + '" style="display:none"/>';
    svg += '<circle class="pc20y-dot" r="6" cx="0" cy="0" style="display:none"/>';
    svg += svgClose();

    return { svg: svg, hitPts: hitPts, list: list };
  }

  function marketTipHtml(pt) {
    return '<div class="pc20y-tip-date">' + esc(pt.p.label) + '</div>' +
      '<div class="pc20y-tip-row"><span>' + esc(pt.label) + '</span><b>' + pt.p.v.toFixed(2) + '%</b></div>' +
      '<div class="pc20y-tip-src">출처: ' + esc(pt.label.indexOf('호텔') >= 0 ? MKT.hotel.source : (pt.label.indexOf('물류') >= 0 ? MKT.logistics.source : MKT.office.source)) + '</div>';
  }

  function priceRefTable(series, baseFirst) {
    var base = baseFirst ? (series.points[0].v || null) : null;
    if (!base) { series.points.some(function (p) { if (p.v != null) { base = p.v; return true; } return false; }); }
    var rows = series.points.map(function (p) {
      var val = p.v != null ? Math.round(p.v).toLocaleString('ko-KR') + '만' : (p.lo != null ? p.lo.toLocaleString('ko-KR') + '~' + p.hi.toLocaleString('ko-KR') + '만' : '—');
      var idx = (p.v != null && base) ? (p.v / base * 100).toFixed(0) : '—';
      return '<tr><td>' + esc(p.label) + '</td><td class="num">' + esc(val) + '</td><td class="num">' + (idx === '—' ? '—' : idx) + '</td><td class="src">' + esc(p.src || p.note || '') + '</td></tr>';
    }).join('');
    return '<div class="pc20y-prcard"><h5>' + esc(series.title) + ' <small>' + esc(series.unit) + ' · 지수 ' + esc(series.base || '첫 관측=100') + '</small></h5>' +
      '<table class="pc20y-prtable"><thead><tr><th>연도</th><th>값</th><th>지수</th><th>출처·메모</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      (series.note ? '<p class="pc20y-prnote">' + esc(series.note) + '</p>' : '') + '</div>';
  }

  function renderMarketTab() {
    var title = M.root.querySelector('#pc20yTitle');
    var sub = M.root.querySelector('#pc20ySub');
    if (title) title.textContent = '20년 Cap Rate 지수 — 서울 오피스 · 물류 · 호텔';
    if (sub) sub.innerHTML = '2006~2026 · 서울 오피스 3대 권역(CBD·GBD·YBD) · 물류(수도권) · 호텔(서울)' + (M.contextTitle ? ' · <b>' + esc(M.contextTitle) + '</b> 물건과 함께 보기' : '');

    var view = buildMarketView();

    var html = '';
    html += '<div class="pc20y-mktlegend" role="group" aria-label="지수 계열 선택">';
    view.list.forEach(function (s) {
      html += '<button type="button" class="pc20y-mchip' + (s.on ? ' on' : '') + '" data-pc20y-mkt="' + esc(s.id) + '" style="--c:' + s.color + '"><i></i>' + esc(s.label) + '</button>';
    });
    html += '</div>';

    html += '<div class="pc20y-chartwrap"><div class="pc20y-svgbox">' + view.svg + '<div class="pc20y-tip hidden" role="tooltip"></div></div></div>';
    html += '<p class="pc20y-chartnote">계열을 눌러 표시를 켜고 끌 수 있습니다. ' + esc(MKT.office.note) + ' ' + esc(MKT.logistics.note) + ' ' + esc(MKT.hotel.note) + '</p>';

    /* 최신 지표 카드 */
    var oc = officeZoneSeries('CBD'), og = officeZoneSeries('GBD'), oy = officeZoneSeries('YBD'), oa = officeZoneSeries('ALL');
    function lastOf(arr) { return arr[arr.length - 1]; }
    function firstOf(arr) { return arr[0]; }
    function bp(arr) { return Math.round((lastOf(arr).v - firstOf(arr).v) * 100); }
    var lgp = [], lgc = [];
    MKT.logistics.capLabels.forEach(function (lb, i) {
      var d = parseDate(lb);
      if (MKT.logistics.capZones['수도권'][i] != null) lgp.push({ t: d.t, label: d.label, v: MKT.logistics.capZones['수도권'][i] });
      if (MKT.logistics.capZones['전국'][i] != null) lgc.push({ t: d.t, label: d.label, v: MKT.logistics.capZones['전국'][i] });
    });
    var ht = MKT.hotel.capPoints;

    html += '<div class="pc20y-mktgrid">';
    html += '<div class="pc20y-mcard"><h5>서울 오피스 Cap Rate <small>2026 3Q</small></h5>' +
      '<table class="pc20y-mtable"><tbody>' +
      [['CBD', oc], ['GBD', og], ['YBD', oy], ['서울 전체', oa]].map(function (r) {
        return '<tr><td>' + r[0] + '</td><td class="num"><b>' + lastOf(r[1]).v.toFixed(2) + '%</b></td><td class="num sm">' + firstOf(r[1]).label + ' 대비 ' + (bp(r[1]) <= 0 ? '▼ ' : '▲ +') + Math.abs(bp(r[1])) + 'bp</td></tr>';
      }).join('') + '</tbody></table><p class="pc20y-prnote">' + esc(MKT.office.source) + ' · 기준일 ' + esc(MKT.office.asOf) + '</p></div>';

    html += '<div class="pc20y-mcard"><h5>물류센터 Cap Rate <small>2025 4Q</small></h5>' +
      '<table class="pc20y-mtable"><tbody>' +
      '<tr><td>수도권</td><td class="num"><b>' + lastOf(lgp).v.toFixed(2) + '%</b></td><td class="num sm">' + firstOf(lgp).label + ' 대비 ' + (Math.round((lastOf(lgp).v - firstOf(lgp).v) * 100) <= 0 ? '▼ ' : '▲ +') + Math.abs(Math.round((lastOf(lgp).v - firstOf(lgp).v) * 100)) + 'bp</td></tr>' +
      '<tr><td>전국</td><td class="num"><b>' + lastOf(lgc).v.toFixed(2) + '%</b></td><td class="num sm">' + firstOf(lgc).label + ' 대비 ' + (Math.round((lastOf(lgc).v - firstOf(lgc).v) * 100) <= 0 ? '▼ ' : '▲ +') + Math.abs(Math.round((lastOf(lgc).v - firstOf(lgc).v) * 100)) + 'bp</td></tr>' +
      '</tbody></table><p class="pc20y-prnote">' + esc(MKT.logistics.source) + ' · 기준일 ' + esc(MKT.logistics.asOf) + '</p></div>';

    var hLast = ht[ht.length - 1], hPrev = ht[2];
    html += '<div class="pc20y-mcard"><h5>서울 호텔 Cap Rate <small>2026</small></h5>' +
      '<table class="pc20y-mtable"><tbody>' +
      '<tr><td>2026 중간값</td><td class="num"><b>' + hLast.v.toFixed(1) + '%</b></td><td class="num sm">2023-03 ' + hPrev.v.toFixed(1) + '% 대비 ▼ ' + Math.round((hPrev.v - hLast.v) * 100) + 'bp</td></tr>' +
      '<tr><td>2024 → 2025</td><td class="num"><b>' + ht[3].v.toFixed(1) + '% → ' + ht[4].v.toFixed(1) + '%</b></td><td class="num sm">1년 새 ▼ ' + Math.round((ht[3].v - ht[4].v) * 100) + 'bp</td></tr>' +
      '</tbody></table><p class="pc20y-prnote">' + esc(MKT.hotel.source) + ' · 기준일 ' + esc(MKT.hotel.asOf) + '</p></div>';
    html += '</div>';

    /* 평당가 지수 */
    html += '<div class="pc20y-sec-h"><h4>평당가 · 객실당 지수 <span>공개 자료 · 기준(표본)이 달라 계열별로 분리</span></h4></div>';
    html += '<div class="pc20y-prgrid">';
    html += priceRefTable(MKT.priceRefs.officePrime, true);
    html += priceRefTable(MKT.priceRefs.officeAvg, true);
    html += priceRefTable(MKT.priceRefs.logistics, true);
    html += priceRefTable({
      title: MKT.priceRefs.hotel.title, unit: MKT.priceRefs.hotel.unit, base: '첫 관측=100',
      points: MKT.priceRefs.hotel.points.map(function (p) { return { label: p.label, v: p.v, lo: p.lo, hi: p.hi, note: p.note }; }),
      note: MKT.priceRefs.hotel.note
    }, true);
    html += '</div>';

    /* 객실당 표 */
    html += '<div class="pc20y-prcard"><h5>서울 호텔 객실당 거래가격 <small>억원/실</small></h5><table class="pc20y-prtable"><thead><tr><th>연도</th><th>객실당</th><th>지수</th><th>메모</th></tr></thead><tbody>' +
      MKT.priceRefs.hotel.perRoom.map(function (p) {
        return '<tr><td>' + esc(p.label) + '</td><td class="num">' + p.v.toFixed(1) + '억</td><td class="num">' + (p.v / MKT.priceRefs.hotel.perRoom[0].v * 100).toFixed(0) + '</td><td class="src">' + esc(p.note) + '</td></tr>';
      }).join('') + '</tbody></table></div>';

    html += '<div class="pc20y-srcline">' +
      '<div><b>기준일</b> ' + esc(AS_OF) + ' · 지수·평당가·Cap Rate는 기관별 표본·기준(전용/임대/연면적)이 달라 서로 직접 비교하지 않습니다.</div>' +
      '<div class="pc20y-disc">⚠️ ' + esc(DISCLAIMER) + '</div></div>';

    var body = M.root.querySelector('#pc20yBody');
    body.innerHTML = html;
    bindChartTip(body.querySelector('.pc20y-svgbox'), view, 'market');
  }

  /* ── 5-C. 📊 상장리츠 주가 현황 (reits_quotes.js · 기준일 2026-12-18) ── */
  function reitSortValue(r, key) {
    var q = r.q;
    if (key === 'name') return q.name;
    if (key === 'sector') return q.sector || '';
    if (key === 'holdings') return r.hold;
    if (key === 'divYieldPct') return (q.divYieldPct == null ? -1 : Number(q.divYieldPct));
    return Number(q[key]) || 0;
  }

  function renderReitsTab() {
    var title = M.root.querySelector('#pc20yTitle');
    var sub = M.root.querySelector('#pc20ySub');
    var meta = reitMeta();
    var list = reitQuoteList();
    var body = M.root.querySelector('#pc20yBody');
    if (title) title.textContent = '📊 상장리츠(K-REITS) 주가 현황';
    if (sub) sub.innerHTML = '기준일 ' + esc(meta.asOf || AS_OF) + ' 장마감 · 상장리츠 ' + list.length + '종목 · 주가·등락률·시가총액·52주·거래량: 네이버 금융 / 배당수익률: K-REITS 연환산배당률';

    if (!list.length) {
      body.innerHTML = '<p class="pc20y-prnote">상장리츠 주가 데이터(reits_quotes.js)를 불러오지 못했습니다.</p>';
      return;
    }

    var totalMcap = 0, divSum = 0, divN = 0, up = 0, down = 0, flat = 0, holdTotal = 0, holdReits = 0;
    list.forEach(function (q) {
      totalMcap += Number(q.marketCapEok) || 0;
      if (q.divYieldPct != null) { divSum += Number(q.divYieldPct); divN++; }
      var d = quoteDir(q);
      if (d === 'up') up++; else if (d === 'down') down++; else flat++;
      var hc = reitHoldingCount(q.name);
      holdTotal += hc; if (hc > 0) holdReits++;
    });

    var sort = M.reitSort || (M.reitSort = { key: 'marketCapEok', dir: -1 });
    var rows = list.map(function (q) { return { q: q, hold: reitHoldingCount(q.name) }; });
    rows.sort(function (a, b) {
      var va = reitSortValue(a, sort.key), vb = reitSortValue(b, sort.key);
      if (typeof va === 'string' || typeof vb === 'string') {
        return sort.dir * String(va).localeCompare(String(vb), 'ko');
      }
      if (va === vb) return String(a.q.name).localeCompare(String(b.q.name), 'ko');
      return sort.dir * (va - vb);
    });

    function th(key, label, cls) {
      var on = sort.key === key;
      var ind = on ? (sort.dir > 0 ? '▲' : '▼') : '';
      return '<th class="' + (cls || '') + (on ? ' on' : '') + '" data-reit-sort="' + key + '" tabindex="0" role="button" aria-label="' + esc(label) + ' 기준 정렬" title="누르면 ' + esc(label) + ' 기준으로 정렬">' + label + (ind ? ' <i class="pc20y-sortind">' + ind + '</i>' : '') + '</th>';
    }

    var html = '';
    html += '<div class="pc20y-rsum">';
    html += '<div class="pc20y-rcard"><span>상장 리츠</span><strong>' + list.length + '<small>종목</small></strong><em>K-REITS 상장리츠현황</em></div>';
    html += '<div class="pc20y-rcard"><span>합산 시가총액</span><strong>' + esc(fmtEok(totalMcap)) + '<small>원</small></strong><em>네이버 금융 시세 기준</em></div>';
    html += '<div class="pc20y-rcard"><span>평균 배당수익률</span><strong>' + (divN ? (divSum / divN).toFixed(2) : '—') + '<small>%</small></strong><em>K-REITS 연환산 · 단순평균(' + divN + '종목)</em></div>';
    html += '<div class="pc20y-rcard"><span>전일 대비</span><strong class="up">▲' + up + ' <span class="down">▼' + down + '</span></strong><em>보합 ' + flat + '종목</em></div>';
    html += '<div class="pc20y-rcard"><span>딜브릿지 연결 자산</span><strong>' + holdTotal + '<small>건</small></strong><em>' + holdReits + '개 리츠 보유 자산</em></div>';
    html += '</div>';

    html += '<p class="pc20y-rguide">열 제목을 누르면 정렬이 바뀝니다. <b>리츠 행을 누르면</b> 그 리츠가 보유한 딜브릿지 지도 자산만 남기고 지도로 이동합니다. <span class="pc20y-rnaver">네이버↗</span>는 네이버 금융 종목 페이지를 엽니다.</p>';

    html += '<div class="pc20y-rtablewrap"><table class="pc20y-rtable"><thead><tr>' +
      th('name', '리츠명', 'l') + th('sector', '섹터', 'l') +
      th('price', '주가(원)', 'num') + th('changePct', '전일대비', 'num') +
      th('marketCapEok', '시가총액(억원)', 'num') + th('high52', '52주 최고 / 최저(원)', 'num') +
      th('volume', '거래량(주)', 'num') + th('divYieldPct', '배당수익률', 'num') +
      th('holdings', '딜브릿지 자산', 'num') +
      '</tr></thead><tbody>';

    rows.forEach(function (r) {
      var q = r.q, d = quoteDir(q);
      var focus = (M.reitFocus && String(q.code) === String(M.reitFocus));
      var hasHold = r.hold > 0;
      html += '<tr class="pc20y-rrow' + (focus ? ' focus' : '') + '" data-pc20y-reit-go="' + esc(q.code) + '" title="' + esc(q.name + (hasHold ? ' 보유 딜브릿지 자산 ' + r.hold + '건 보기' : ' — 딜브릿지 연결 자산 없음')) + '">' +
        '<td class="l rname"><button type="button" class="pc20y-rnamebtn">' + esc(q.name) + '</button>' +
          '<span class="pc20y-rcode">' + esc(q.code) + '</span>' +
          '<a class="pc20y-rnaver" href="' + esc(q.naverUrl) + '" target="_blank" rel="noopener" title="네이버 금융에서 ' + esc(q.name) + ' 보기">네이버↗</a></td>' +
        '<td class="l rsec">' + esc(q.sector || '—') + '</td>' +
        '<td class="num"><b>' + Number(q.price).toLocaleString('ko-KR') + '</b></td>' +
        '<td class="num ' + d + '"><b>' + esc((Number(q.change) > 0 ? '+' : '') + Number(q.change).toLocaleString('ko-KR')) + '</b><br><span class="pc20y-qchg ' + d + '">' + esc(quoteChangeText(q)) + '</span></td>' +
        '<td class="num">' + Math.round(Number(q.marketCapEok) || 0).toLocaleString('ko-KR') + '</td>' +
        '<td class="num r52"><b>' + Number(q.high52).toLocaleString('ko-KR') + '</b><br><small>' + Number(q.low52).toLocaleString('ko-KR') + '</small></td>' +
        '<td class="num">' + Number(q.volume || 0).toLocaleString('ko-KR') + '</td>' +
        '<td class="num rdiv"><b>' + (q.divYieldPct == null ? '—' : Number(q.divYieldPct).toFixed(2) + '%') + '</b><br><small>' + esc(q.divAsOf || '') + '</small></td>' +
        '<td class="num">' + (hasHold ? '<span class="pc20y-rhold">' + r.hold + '건</span>' : '<span class="pc20y-dim">—</span>') + '</td>' +
        '</tr>';
    });
    html += '</tbody></table></div>';

    html += '<div class="pc20y-srcline">' +
      '<div><b>주가 기준일</b> ' + esc(meta.asOf || AS_OF) + ' 장마감(애프터마켓 마감) · <b>출처</b> ' + esc(meta.sourceQuote || '') + '</div>' +
      '<div><b>배당수익률</b> ' + esc(meta.sourceDiv || '') + ' · 종목별 결산영역일(배당 칸 아래 날짜) 기준</div>' +
      '<div><b>전일대비</b> ' + esc(meta.note || '') + '</div>' +
      '<div class="pc20y-disc">⚠️ ' + esc(DISCLAIMER) + ' 주가는 조회 시점의 공개 시세이며 투자 판단은 본인 책임입니다.</div></div>';

    body.innerHTML = html;
  }

  /* ───────────────────────────── 6. 상세 패널 · 3D 카드 섹션 ───────────────────────────── */
  function inferZone(a) {
    if (!a) return 'ALL';
    if (a.sector === 'logistics') return '수도권';
    if (a.sector === 'hotel') return '서울';
    if (a.sector !== 'office') return null;
    var s = String(a.region || '') + ' ' + String(a.address || '');
    if (/여의도|영등포/.test(s)) return 'YBD';
    if (/종로구|중구/.test(s)) return 'CBD';
    if (/강남구|서초구|송파구|강동구/.test(s)) return 'GBD';
    return 'ALL';
  }

  function zoneCapSummaryFor(a) {
    var z = inferZone(a);
    if (!z) return null;
    if (a && a.sector === 'office') {
      var zz = (z === 'CBD' || z === 'GBD' || z === 'YBD') ? z : 'ALL';
      var arr = officeZoneSeries(zz);
      return { label: (zz === 'ALL' ? '서울 전체' : zz) + ' 오피스', last: arr[arr.length - 1], first: arr[0], source: MKT.office.source, asOf: MKT.office.asOf };
    }
    if (a && a.sector === 'logistics') {
      var lp = [], i;
      for (i = 0; i < MKT.logistics.capLabels.length; i++) {
        var v = MKT.logistics.capZones['수도권'][i];
        if (v != null) lp.push({ label: parseDate(MKT.logistics.capLabels[i]).label, v: v });
      }
      return { label: '수도권 물류', last: lp[lp.length - 1], first: lp[0], source: MKT.logistics.source, asOf: MKT.logistics.asOf };
    }
    if (a && a.sector === 'hotel') {
      var hp = MKT.hotel.capPoints;
      return { label: '서울 호텔', last: hp[hp.length - 1], first: hp[0], source: MKT.hotel.source, asOf: MKT.hotel.asOf };
    }
    return null;
  }

  function divChipHtml(rec) {
    var d = divOf(rec);
    if (d == null) return '';
    return '<span class="pc20y-div" title="' + esc((rec.divSource || '') + (rec.divAsOf ? ' · 기준 ' + rec.divAsOf : '')) + '">💵 배당 ' + d.toFixed(1) + '%</span>';
  }

  /* 📈 상장리츠 주가 칩 — 상세 섹션·3D 카드 요약용 (배당 칩 옆에 나란히) */
  function quoteChipHtml(rec, withName) {
    var q = reitQuoteForRecord(rec);
    if (!q) return '';
    var qd = quoteDir(q);
    var title = q.name + ' 주가 ' + fmtWonN(q.price) + ' (' + quoteChangeText(q) + ', ' + quoteChangeWon(q) + ') · 기준 ' + (reitMeta().asOf || AS_OF) + ' · 네이버 금융';
    return '<span class="pc20y-quote" title="' + esc(title) + '">📈 ' + (withName ? esc(q.name) + ' ' : '') + esc(fmtWonN(q.price)) + ' <span class="pc20y-qchg ' + qd + '">' + esc(quoteChangeText(q)) + '</span></span>';
  }

  function section(a) {
    if (!a) return '';
    var rec = recordForAsset(a);
    if (rec) {
      var s = summarize(rec);
      var last = s.last;
      var divH = divChipHtml(rec);
      var qH = quoteChipHtml(rec, true);
      if (last) {
        var d = dirOf(s.chg);
        var delta = s.chg == null ? '<span class="pc20y-delta flat">이력 1건</span>'
          : '<span class="pc20y-delta ' + d + '">' + esc(fmtDelta(s.chg)) + '</span>';
        var capTxt = s.capNow ? (esc(s.cap.short) + ' Cap <b>' + s.capNow.v.toFixed(2) + '%</b> <small>' + esc(s.capNow.label) + '</small>') : '';
        return '<section class="detail-section pc20y-sec" data-pc20y-sec="' + esc(a.id) + '">' +
          '<h4>📈 20년 거래·Cap Rate 차트 <span class="pc20y-tag">공개 데이터 · 시범</span></h4>' +
          '<div class="pc20y-mini">' +
            '<div class="pc20y-mini-row">' +
              '<button type="button" class="pc20y-mini-main" data-pc20y-open="' + esc(a.id) + '" title="20년 거래·Cap Rate 차트 열기">' +
                '<span class="pc20y-mini-price">' + esc(fmtEok(last.priceEok)) + (last.approx ? ' <small>약</small>' : '') + '</span>' +
                delta +
                '<span class="pc20y-mini-sub">' + (last.perPy != null ? '평당 ' + esc(fmtPerPy(last.perPy)) + ' · ' : '') + esc(last._label || '기준일 미상') + ' 기준</span>' +
              '</button>' +
            '</div>' +
            '<div class="pc20y-mini-row2">' + (qH ? qH + ' · ' : '') + (divH ? divH + ' · ' : '') + capTxt + (s.capChangeBp != null ? ' · ' + esc(s.capBase.label) + ' 대비 <b>' + (s.capChangeBp <= 0 ? '▼ ' : '▲ +') + Math.abs(s.capChangeBp) + 'bp</b>' : '') + '</div>' +
            '<button type="button" class="pc20y-open-btn" data-pc20y-open="' + esc(a.id) + '">📈 20년 거래·Cap Rate 차트 열기</button>' +
          '</div>' +
          '</section>';
      }
      /* 상장리츠 배당수익률만 있는 물건 (공개 거래 이력 없음) */
      var zs0 = zoneCapSummaryFor(a);
      var cap0 = zs0 ? (esc(zs0.label) + ' Cap <b>' + zs0.last.v.toFixed(2) + '%</b> <small>' + esc(zs0.last.label) + '</small>') : '';
      return '<section class="detail-section pc20y-sec" data-pc20y-sec="' + esc(a.id) + '">' +
        '<h4>📈 20년 거래·Cap Rate 차트 <span class="pc20y-tag">공개 데이터 · 시범</span></h4>' +
        '<div class="pc20y-mini">' +
          '<div class="pc20y-mini-row2">' + (qH ? qH + ' · ' : '') + (divH ? divH + ' · ' : '') + '공개 거래 이력 없음' + (cap0 ? ' · ' + cap0 : '') + '</div>' +
          (divH ? '<div class="pc20y-mini-row2"><small>' + esc(rec.divSource || '') + (rec.divAsOf ? ' · 기준 ' + esc(rec.divAsOf) : '') + '</small></div>' : '') +
          '<button type="button" class="pc20y-open-btn" data-pc20y-open="' + esc(a.id) + '">📈 20년 거래·Cap Rate 차트 열기</button>' +
        '</div>' +
        '</section>';
    }
    var zs = zoneCapSummaryFor(a);
    if (!zs) return '';
    var bp = Math.round((zs.last.v - zs.first.v) * 100);
    return '<section class="detail-section pc20y-sec" data-pc20y-sec="' + esc(a.id) + '">' +
      '<h4>📈 20년 Cap Rate 지수 <span class="pc20y-tag">공개 데이터 · 시범</span></h4>' +
      '<div class="pc20y-mini">' +
        '<div class="pc20y-mini-row2">이 물건은 공개 확인된 거래 이력이 없습니다. <b>' + esc(zs.label) + ' Cap <b>' + zs.last.v.toFixed(2) + '%</b> <small>' + esc(zs.last.label) + '</small></b> (' + esc(zs.first.label) + ' 대비 ' + (bp <= 0 ? '▼ ' : '▲ +') + Math.abs(bp) + 'bp)</div>' +
        '<button type="button" class="pc20y-open-btn" data-pc20y-open="' + esc(a.id) + '">📈 20년 시장 지수 열기</button>' +
      '</div>' +
      '</section>';
  }

  function pilotSection(a) {
    var rec = recordForAsset(a);
    if (rec) {
      var s = summarize(rec);
      var last = s.last;
      var divH = divChipHtml(rec);
      var qH = quoteChipHtml(rec, true);
      if (last) {
        var d = dirOf(s.chg);
        var delta = s.chg == null ? '<span class="pc20y-delta flat">이력 1건</span>'
          : '<span class="pc20y-delta ' + d + '">' + esc(fmtDelta(s.chg)) + '</span>';
        return '<section class="p3-sec pc20y-p3sec">' +
          '<h4>📈 20년 거래 · Cap Rate 차트 <span class="p3-badge">공개 데이터</span></h4>' +
          '<div class="pc20y-mini pc20y-p3mini">' +
            '<div class="pc20y-mini-row">' +
              '<span class="pc20y-mini-price">' + esc(fmtEok(last.priceEok)) + '</span>' + delta +
              '<span class="pc20y-mini-sub">' + (last.perPy != null ? '평당 ' + esc(fmtPerPy(last.perPy)) + ' · ' : '') + esc(last._label || '기준일 미상') + ' 기준</span>' +
            '</div>' +
            '<div class="pc20y-mini-row2">' + (qH ? qH + ' · ' : '') + (divH ? divH + ' · ' : '') + (s.capNow ? esc(s.cap.short) + ' Cap <b>' + s.capNow.v.toFixed(2) + '%</b> <small>' + esc(s.capNow.label) + '</small>' : '') + '</div>' +
          '</div>' +
          '<button type="button" class="p3-join pc20y-p3btn" data-act="pc20y">📈 20년 거래·Cap Rate 차트 열기</button>' +
          '</section>';
      }
      var zs0 = zoneCapSummaryFor(a);
      var cap0 = zs0 ? (esc(zs0.label) + ' Cap ' + zs0.last.v.toFixed(2) + '% <small>' + esc(zs0.last.label) + '</small>') : '';
      return '<section class="p3-sec pc20y-p3sec">' +
        '<h4>📈 20년 거래 · Cap Rate 차트 <span class="p3-badge">공개 데이터</span></h4>' +
        '<div class="pc20y-mini pc20y-p3mini">' +
          '<div class="pc20y-mini-row2">' + (qH ? qH + ' · ' : '') + (divH ? divH + ' · ' : '') + '공개 거래 이력 없음' + (cap0 ? ' · ' + cap0 : '') + '</div>' +
        '</div>' +
        '<button type="button" class="p3-join pc20y-p3btn" data-act="pc20y">📈 20년 거래·Cap Rate 차트 열기</button>' +
        '</section>';
    }
    var zs = zoneCapSummaryFor(a);
    if (!zs) return '';
    return '<section class="p3-sec pc20y-p3sec">' +
      '<h4>📈 20년 Cap Rate 지수 <span class="p3-badge">공개 데이터</span></h4>' +
      '<div class="pc20y-mini pc20y-p3mini"><div class="pc20y-mini-row2">공개 거래 이력 없음 · <b>' + esc(zs.label) + ' Cap ' + zs.last.v.toFixed(2) + '%</b> <small>' + esc(zs.last.label) + '</small></div></div>' +
      '<button type="button" class="p3-join pc20y-p3btn" data-act="pc20y">📈 20년 시장 지수 열기</button>' +
      '</section>';
  }

  /* ───────────────────────────── 6-B. 2D 목록·상세 패널용 칩 ───────────────────────────── */
  /* 물건 객체 → 최근 공개 거래가 · 등락률 · 배당수익률 칩 데이터 (권한과 무관한 공개 데이터만) */
  function chipDataForAsset(a) {
    var rec = recordForAsset(a);
    if (!rec) return null;
    var s = summarize(rec);
    var out = { rec: rec, key: rec.key };
    if (s.last) {
      out.priceText = fmtEokShort(s.last.priceEok);
      out.priceLabel = fmtEok(s.last.priceEok);
      out.date = s.last._label || '';
      out.priceTitle = '최근 공개 거래가 ' + fmtEok(s.last.priceEok) + (s.last.perPy != null ? ' (평당 ' + fmtPerPy(s.last.perPy) + ')' : '') + ' · ' + (s.last._label || '기준일 미상') + ' · ' + (s.last.src || '');
      out.chg = s.chg;
      out.chgText = s.chg == null ? '' : ((s.chg >= 0 ? '▲ +' : '▼ ') + Math.abs(s.chg).toFixed(1) + '%');
      out.dir = dirOf(s.chg);
    }
    var dv = divOf(rec);
    if (dv != null) {
      out.div = dv;
      out.divText = '배당 ' + dv.toFixed(1) + '%';
      out.divTitle = (rec.divSource || '상장리츠 연환산배당률') + (rec.divAsOf ? ' · 기준 ' + rec.divAsOf : '');
    }
    /* 📈 상장리츠 주가 (reits_quotes.js · 기준일 2026-12-18) */
    var rq = reitQuoteForRecord(rec);
    if (rq) {
      out.reit = rq;
      out.reitName = rq.name;
      out.reitCode = rq.code;
      out.quoteText = fmtWonN(rq.price);
      out.quotePctText = quoteChangeText(rq);
      out.quoteDir = quoteDir(rq);
      out.quoteTitle = rq.name + ' 주가 ' + fmtWonN(rq.price) + ' (' + quoteChangeText(rq) + ', ' + quoteChangeWon(rq) + ') · 기준 ' + (reitMeta().asOf || AS_OF) + ' · 네이버 금융';
    }
    if (!out.priceText && !out.divText) return null;
    return out;
  }

  function chipsForAsset(a, clickable, opts) {
    var d = chipDataForAsset(a);
    if (!d) return '';
    var id = a && a.id ? a.id : (d.rec.assetIds && d.rec.assetIds[0]);
    var tag = clickable ? 'button' : 'span';
    var attrs = clickable ? ' type="button" data-pc20y-open="' + esc(id) + '"' : '';
    /* 주가 칩: 2D 상세 패널(clickable)과 3D 카드(opts.quote)에만 — 2D 목록은 과밀 방지를 위해 기존 칩 유지 */
    var showQuote = !!(d.reit && (clickable || (opts && opts.quote)));
    var h = '<span class="pc20y-chips" data-pc20y-chips="' + esc(d.key) + '">';
    if (d.priceText) {
      h += '<' + tag + attrs + ' class="pc20y-chip price" title="' + esc(d.priceTitle + ' — 눌러서 20년 차트 보기') + '">💰 ' + esc(d.priceText) + '</' + tag + '>';
      if (d.chgText) h += '<' + tag + attrs + ' class="pc20y-chip chg ' + d.dir + '" title="직전 공개 거래 대비 ' + esc(d.chgText) + ' — 눌러서 20년 차트 보기">' + esc(d.chgText) + '</' + tag + '>';
    }
    if (d.divText) h += '<' + tag + attrs + ' class="pc20y-chip div" title="' + esc(d.divTitle) + (clickable ? ' — 눌러서 20년 차트 보기' : '') + '">💵 ' + esc(d.divText) + '</' + tag + '>';
    if (showQuote) {
      var qAttrs = clickable ? ' type="button" data-pc20y-reit="' + esc(d.reitCode) + '"' : '';
      h += '<' + tag + qAttrs + ' class="pc20y-chip quote ' + d.quoteDir + '" title="' + esc(d.quoteTitle) + (clickable ? ' — 눌러서 상장리츠 주가 현황 보기' : '') + '">📈 ' + (clickable ? '<b class="pc20y-reitnm">' + esc(d.reitName) + '</b> ' : '') + esc(d.quoteText) + ' <span class="pc20y-qchg ' + d.quoteDir + '">' + esc(d.quotePctText) + '</span></' + tag + '>';
    }
    h += '</span>';
    return h;
  }

  /* ───────────────────────────── 7. 초기화 ───────────────────────────── */
  function init() {
    S.on = loadBadgePref();
    var btn = document.getElementById('btnPriceBadge');
    if (btn) {
      btn.addEventListener('click', function () { setBadgeOn(!(S.on !== false)); });
    }
    var idx = document.getElementById('btnPriceIndex');
    if (idx) idx.addEventListener('click', function () { openMarket(null); });
    var rqBtn = document.getElementById('btnReitQuotes');
    if (rqBtn) rqBtn.addEventListener('click', function () { openReitsTab(''); });

    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var b = t.closest('[data-pc20y-open]');
      if (b) {
        if (M.root && M.root.contains(b)) return;
        e.preventDefault();
        openByAssetId(b.getAttribute('data-pc20y-open'));
        return;
      }
      /* 📈 상장리츠 주가 칩 · 주가 카드의 '주가 현황' 버튼 → 상장리츠 주가 탭 */
      var rq = t.closest('[data-pc20y-reit]');
      if (rq) {
        e.preventDefault();
        var rcode = rq.getAttribute('data-pc20y-reit');
        if (M.open && M.tab === 'reits') { M.reitFocus = rcode; renderModal(); }
        else openReitsTab(rcode);
        return;
      }
      var k = t.closest('[data-pc20y-key]');
      if (k) { e.preventDefault(); openByKey(k.getAttribute('data-pc20y-key')); }
    });

    document.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest && e.target.closest('[data-reit-sort]')) {
        e.preventDefault();
        e.target.closest('[data-reit-sort]').click();
        return;
      }
      if (e.key === 'Escape' && M.open) {
        if (e.stopPropagation) e.stopPropagation();
        closeModal();
      }
    }, true);

    updateToggleButton();
    try { if (window.naiMap && window.naiMap.state && window.naiMap.state.mapReady) attachMap(window.naiMap.state.map); } catch (e0) { /* noop */ }
  }

  window.NAI_PC20Y = {
    version: VERSION,
    data: { meta: META, market: MKT, assets: ASSETS },
    section: section,
    pilotSection: pilotSection,
    badgeForAssetObject: badgeForAssetObject,
    badgeFor: badgeFor,
    recordForAsset: recordForAsset,
    divOf: divOf,
    reitQuoteForRecord: reitQuoteForRecord,
    reitQuoteByName: reitQuoteByName,
    reitQuoteByCode: reitQuoteByCode,
    reitHoldingCount: reitHoldingCount,
    reitHoldings: reitHoldings,
    chipDataForAsset: chipDataForAsset,
    chipsForAsset: chipsForAsset,
    openByAssetId: openByAssetId,
    openByKey: openByKey,
    openMarket: function () { openMarket(null); },
    openReitsTab: openReitsTab,
    goReitAssets: goReitAssets,
    close: closeModal,
    isOpen: function () { return !!M.open; },
    attachMap: attachMap,
    refresh: schedule,
    setBadgeOn: setBadgeOn,
    badgeState: function () { return { on: S.on !== false, shown: S.lastShown }; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
