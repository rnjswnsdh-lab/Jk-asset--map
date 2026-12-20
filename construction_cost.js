/* =========================================================================
   딜브릿지 — construction_cost.js  (🏗️ 홈 '섹터별 공사비 · LH 표준건축비', 2026-12-20)
   -------------------------------------------------------------------------
   홈 #homeView 안에 들어가는 공개 자료 위젯입니다. (home.js 는 블록 삽입 한 줄만 건드립니다)

   ① 섹터별 최신 공사비 — 범CM(BAUM CM) 「건축물 유형별 공사비」 2026년 02월 기준
      · https://www.baumcm.co.kr/board/costs.php (2026-12-20 조회)
      · 13개 유형 / 단위 천원/평 (VAT 별도) / 인테리어·FF&E 제외 / 연면적 1만평 기준 / 간접비 포함
      · 공종: 건축 · 기계 · 전기/통신 · 소방 · 토목/조경
      · 원문 표기 그대로 옮깁니다 — '일반아파트 소방 250~240'(하한>상한)은 원문 값 그대로 두고 각주.
   ② 연도별 히스토리
      · 범CM 2024.02(2차 요약) → 2025.02(범CM 인포그래픽) → 2026.02(공식 페이지)
      · LH 공공건설임대주택 표준건축비 (국토부 고시) — 11~20층 · 50~60㎡
      · 분양가상한제 기본형건축비 (국토부 고시) — 16~25층 · 60~85㎡ 지상층
      · 과밀부담금 표준건축비 (수도권정비계획법, 연 1회 고시)
      · 확인되지 않은 연도·수치는 비워 두거나 '미확보'로 표시합니다.
   ③ 기준·전제·출처·면책
   -------------------------------------------------------------------------
   공개 고시·공개 웹 자료이므로 일반·회원·관리자 모두 열람합니다. (권한 분기 없음)
   ========================================================================= */
(function () {
  'use strict';

  var SCALE_MAX = 24000;        /* 막대 눈금 최대 (천원/평) — 최신 최대값 24,000 (공동주택 High End) */
  var PYEONG = 3.305785;        /* 1평 = 3.305785㎡ */
  var VER = '2026-12-20a';

  /* ── 공종 정의 (원문 순서: Total, 건축, 기계, 전기/통신, 소방, 토목/조경) ── */
  var PARTS = [
    { k: 'b', label: '건축',     color: '#0b2a4a' },
    { k: 'm', label: '기계',     color: '#2f6fa8' },
    { k: 'e', label: '전기/통신', color: '#5b9bd5' },
    { k: 'f', label: '소방',     color: '#d98b2b' },
    { k: 'c', label: '토목/조경', color: '#7fa650' }
  ];

  var SECTORS = [
    { key: 'office', label: '업무시설',     icon: '🏢' },
    { key: 'retail', label: '판매시설',     icon: '🛍️' },
    { key: 'logi',   label: '공장·물류시설', icon: '🚚' },
    { key: 'dc',     label: '정보통신시설', icon: '🖥️' },
    { key: 'resi',   label: '주거시설',     icon: '🏘️' },
    { key: 'hotel',  label: '호텔',         icon: '🏨' }
  ];

  /* ── 범CM 2026년 02월 기준 (공식 페이지 원문 그대로) ─────────────────────
     parts: [건축, 기계, 전기/통신, 소방, 토목/조경] (천원/평, 하한~상한) */
  var T2026 = [
    { id: 'office-p', sec: 'office', name: '업무시설 · 고급형', total: [8400, 9300],
      p: { b: [4610, 5180], m: [1380, 1460], e: [1230, 1340], f: [380, 420], c: [800, 900] } },
    { id: 'office-g', sec: 'office', name: '업무시설 · 일반형', total: [7600, 8300],
      p: { b: [4070, 4550], m: [1230, 1320], e: [1130, 1150], f: [370, 380], c: [800, 900] } },
    { id: 'retail-p', sec: 'retail', name: '판매시설 · 고급형', total: [7300, 8000],
      p: { b: [3850, 4160], m: [1310, 1450], e: [1230, 1320], f: [410, 470], c: [500, 600] } },
    { id: 'logi-amb', sec: 'logi', name: '물류창고 (상온)', total: [3800, 4200],
      p: { b: [2710, 2870], m: [140, 190], e: [240, 280], f: [370, 430], c: [340, 430] } },
    { id: 'logi-cold', sec: 'logi', name: '물류창고 (냉동/냉장)', total: [4800, 5400],
      p: { b: [2830, 3070], m: [840, 960], e: [360, 480], f: [430, 460], c: [340, 430] } },
    { id: 'logi-ks', sec: 'logi', name: '지식산업센터', total: [6800, 7400],
      p: { b: [4400, 4680], m: [1080, 1200], e: [600, 720], f: [360, 380], c: [360, 420] } },
    { id: 'dc', sec: 'dc', name: '데이터센터', total: [13300, 14700],
      p: { b: [3370, 3720], m: [2970, 3290], e: [6050, 6680], f: [540, 600], c: [370, 410] } },
    { id: 'res-he', sec: 'resi', name: '공동주택 (High End)', total: [20000, 24000],
      p: { b: [14240, 16800], m: [1220, 1660], e: [1710, 2050], f: [630, 820], c: [2200, 2670] } },
    { id: 'res-mix', sec: 'resi', name: '주상복합', total: [7900, 9000],
      p: { b: [4410, 4970], m: [1180, 1290], e: [1190, 1360], f: [370, 430], c: [750, 950] } },
    { id: 'res-apt', sec: 'resi', name: '일반아파트', total: [5500, 6000],
      p: { b: [3360, 3740], m: [800, 890], e: [640, 650], f: [250, 240], c: [450, 480] },
      flag: '원문 표기 그대로 — 소방 "250~240"(하한>상한, 원문 오기 가능)' },
    { id: 'res-otel', sec: 'resi', name: '오피스텔 · 공유주거시설', total: [7700, 8600],
      p: { b: [4400, 4870], m: [1330, 1390], e: [980, 1090], f: [370, 420], c: [620, 830] } },
    { id: 'hotel-5', sec: 'hotel', name: '호텔 · 5성급', total: [10700, 11800],
      p: { b: [6240, 6590], m: [1630, 1990], e: [1550, 1690], f: [510, 560], c: [770, 970] } },
    { id: 'hotel-biz', sec: 'hotel', name: '호텔 · 비즈니스호텔', total: [8370, 9380],
      p: { b: [4920, 5270], m: [1280, 1490], e: [1080, 1210], f: [380, 440], c: [710, 970] } }
  ];

  /* ── 범CM 2025년 02월 기준 (범CM 인포그래픽, 상가114 게시 2025-03-24) ──
     2026.02 와 유형 구성이 다릅니다: 판매시설 창고형 · 오피스텔(생활형숙박) · 일반아파트(판상형) ·
     주상복합(30층 미만) 이 있고, 공동주택(High End) 은 없습니다. */
  var T2025 = [
    { id: 'office-p', sec: 'office', name: '업무시설 · 고급형', total: [8400, 9300],
      p: { b: [4610, 5180], m: [1380, 1460], e: [1230, 1340], f: [380, 420], c: [800, 900] }, note: '인테리어 제외 · 연면적 1만평 기준' },
    { id: 'office-g', sec: 'office', name: '업무시설 · 일반형', total: [7600, 8300],
      p: { b: [4070, 4550], m: [1230, 1320], e: [1130, 1150], f: [370, 380], c: [800, 900] }, note: '인테리어 제외 · 연면적 1만평 기준' },
    { id: 'retail-p', sec: 'retail', name: '판매시설 · 고급형', total: [7300, 8000],
      p: { b: [3850, 4160], m: [1310, 1450], e: [1230, 1320], f: [410, 470], c: [500, 600] }, note: '인테리어 제외' },
    { id: 'retail-w', sec: 'retail', name: '판매시설 · 창고형', total: [4700, 5200],
      p: { b: [2980, 3230], m: [650, 700], e: [480, 520], f: [190, 250], c: [400, 500] }, note: '인테리어 제외' },
    { id: 'logi-amb', sec: 'logi', name: '물류창고 (상온)', total: [4200, 4600],
      p: { b: [2790, 2910], m: [390, 480], e: [380, 410], f: [190, 250], c: [450, 550] }, note: '연면적 3만평 기준' },
    { id: 'logi-cold', sec: 'logi', name: '물류창고 (냉동/냉장)', total: [5200, 5800],
      p: { b: [2930, 3150], m: [1100, 1280], e: [470, 510], f: [250, 310], c: [450, 550] }, note: '연면적 3만평 기준' },
    { id: 'logi-ks', sec: 'logi', name: '지식산업센터', total: [6400, 7300],
      p: { b: [3620, 3890], m: [1080, 1410], e: [890, 980], f: [310, 370], c: [500, 650] }, note: '연면적 3만평 기준' },
    { id: 'dc', sec: 'dc', name: '데이터센터', total: [13200, 14600],
      p: { b: [3270, 3620], m: [2970, 3290], e: [6050, 6680], f: [540, 600], c: [370, 410] }, note: '서버구역 제외' },
    { id: 'res-mix', sec: 'resi', name: '주상복합', total: [7900, 9000],
      p: { b: [4410, 4970], m: [1180, 1290], e: [1190, 1360], f: [370, 430], c: [750, 950] }, note: '30층 미만' },
    { id: 'res-otel', sec: 'resi', name: '오피스텔 · 생활형숙박시설', total: [8000, 9000],
      p: { b: [4500, 5010], m: [1400, 1460], e: [1040, 1160], f: [410, 470], c: [650, 900] }, note: '인테리어/FF&E 제외 · 연면적 1만평 기준' },
    { id: 'res-apt', sec: 'resi', name: '일반아파트 (판상형)', total: [5000, 5800],
      p: { b: [3080, 3450], m: [730, 770], e: [570, 610], f: [190, 280], c: [430, 660] } },
    { id: 'hotel-5', sec: 'hotel', name: '호텔 · 5성급', total: [10700, 11800],
      p: { b: [6240, 6590], m: [1630, 1990], e: [1550, 1690], f: [510, 560], c: [770, 970] }, note: '인테리어/FF&E 제외 · 연면적 1만평 기준' },
    { id: 'hotel-biz', sec: 'hotel', name: '호텔 · 비즈니스호텔', total: [8370, 9380],
      p: { b: [4920, 5270], m: [1280, 1490], e: [1080, 1210], f: [380, 440], c: [710, 970] }, note: '인테리어/FF&E 제외 · 연면적 1만평 기준' }
  ];

  /* ── 범CM 2024년 02월 기준 — 2차 요약(빌딩BOGO 네이버 블로그, 2024-04-09).
     "2024년 2월 기준 건축물 유형별 평당 공사비 (설계, 감리비 제외)" 7개 유형만 확인됨. */
  var T2024 = {
    office: [7600, 9700], retail: [4700, 8000], amb: [4200, 4600], cold: [5300, 5900],
    ks: [6500, 7400], hotel: [8200, 9200], dc: [12500, 18000]
  };

  /* ── 범CM 3개년 비교 행 (2024 → 2025 → 2026) ──
     2024 는 복합 구분(오피스·리테일)을 한 범위로만 제시 → 2025·2026 과 직접 비교 보류 */
  var COMPARE = [
    { key: 'office', label: '오피스 (업무시설)', r24: T2024.office,
      y25: [['고급형', [8400, 9300]], ['일반형', [7600, 8300]]],
      y26: [['고급형', [8400, 9300]], ['일반형', [7600, 8300]]], split: true },
    { key: 'retail', label: '리테일 (판매시설)', r24: T2024.retail,
      y25: [['고급형', [7300, 8000]], ['창고형', [4700, 5200]]],
      y26: [['고급형', [7300, 8000]]], split: true },
    { key: 'amb', label: '물류창고 (상온)', r24: T2024.amb, y25: [['', [4200, 4600]]], y26: [['', [3800, 4200]]] },
    { key: 'cold', label: '물류창고 (냉동/냉장)', r24: T2024.cold, y25: [['', [5200, 5800]]], y26: [['', [4800, 5400]]] },
    { key: 'ks', label: '지식산업센터', r24: T2024.ks, y25: [['', [6400, 7300]]], y26: [['', [6800, 7400]]] },
    { key: 'hotel', label: '비즈니스호텔', r24: T2024.hotel, y25: [['', [8370, 9380]]], y26: [['', [8370, 9380]]] },
    { key: 'dc', label: '데이터센터', r24: T2024.dc, y25: [['', [13200, 14600]]], y26: [['', [13300, 14700]]] }
  ];

  /* ── LH 공공건설임대주택 표준건축비 (국토교통부 고시) — 11~20층 · 50~60㎡ 칸 ──
     천원/㎡, VAT 포함. 고시 원문(제2016-339호 신·구조문 대비표 / 제2023-64호). */
  var LH_STD = [
    { from: [2008, 12], v: 970.9,  label: '2008.12.09 고시 제2008-707호 · +16.0%(평균)' },
    { from: [2016, 6],  v: 1019.4, label: '2016.06.08 고시 제2016-339호 · +5%' },
    { from: [2023, 2],  v: 1119.3, label: '2023.02.01 고시 제2023-64호 · +9.8% — 이후 2026.12 현재까지 동결' }
  ];

  /* LH 표준건축비 고시 연혁 (전체) — 금액이 원문·보도에서 확인되는 것만 수록 */
  var LH_HISTORY = [
    { d: '2000.08', g: '제2000-196호 (제정 2000.07.27)', ch: '최초 고시', amt: '층별·규모별 16종 — 금액 미확보' },
    { d: '2002.12.02', g: '건설교통부 고시 제2002-270호', ch: '+9.2%', amt: '직전 대비 일괄 9.2% 인상' },
    { d: '2004.09.20', g: '건설교통부 고시 제2004-232호', ch: '+25.3%', amt: '평당 평균 229만원 → 288만원' },
    { d: '2008.12.09', g: '국토해양부 고시 제2008-707호', ch: '+16.0% (평균)', amt: '㎡당 평균 84만원 → 97만원 · 11~20층 50~60㎡ 970.9천원/㎡' },
    { d: '2009.08.24', g: '국토해양부 고시 제2009-677호', ch: '연혁 등재(금액 변동 확인 안 됨)', amt: '2008.12~2016.06 동결(보도)' },
    { d: '2012.08.20', g: '국토해양부 고시 제2012-533호', ch: '연혁 등재(금액 변동 확인 안 됨)', amt: '' },
    { d: '2014.01.01', g: '국토교통부 고시 제2013-889호', ch: '연혁 등재(금액 변동 확인 안 됨)', amt: '' },
    { d: '2016.06.08', g: '국토교통부 고시 제2016-339호', ch: '+5%', amt: '11~20층 50~60㎡ 1,019.4천원/㎡ (337.0만원/평)' },
    { d: '2023.02.01', g: '국토교통부 고시 제2023-64호', ch: '+9.8%', amt: '11~20층 50~60㎡ 1,119.3천원/㎡ (370.0만원/평)' },
    { d: '2024~2026.12', g: '—', ch: '동결 (3년 이상)', amt: '2026.11.24 국토부 「표준건축비 개선방안 연구」 사전규격 공고' }
  ];

  /* ── 분양가상한제 기본형건축비 — 16~25층 · 전용 60~85㎡ 지상층, 천원/㎡, VAT 포함 ──
     연도별 표에는 그 해 마지막 고시값을 씁니다. (2020.03 개편 이전 고시표는 구조가 달라 미수록) */
  var BASE = [
    { t: [2020, 9],  v: 1678, kind: '정기' },
    { t: [2021, 9],  v: 1782, kind: '정기' },
    { t: [2022, 3],  v: 1829, kind: '정기' },
    { t: [2022, 7],  v: 1857, kind: '비정기' },
    { t: [2022, 9],  v: 1904, kind: '정기' },
    { t: [2023, 2],  v: 1925, kind: '비정기' },
    { t: [2023, 3],  v: 1943, kind: '정기' },
    { t: [2023, 9],  v: 1976, kind: '정기' },
    { t: [2024, 3],  v: 2038, kind: '정기' },
    { t: [2024, 9],  v: 2106, kind: '정기' },
    { t: [2025, 3],  v: 2140, kind: '정기' },
    { t: [2025, 9],  v: 2174, kind: '정기' },
    { t: [2026, 3],  v: 2220, kind: '정기' },
    { t: [2026, 7],  v: 2237, kind: '비정기' },
    { t: [2026, 9],  v: 2328, kind: '정기' }
  ];

  /* ── 과밀부담금 표준건축비 (수도권정비계획법 제14조, 연 1회 국토부 고시) — 원/㎡ ── */
  var OVER = [
    { y: 2011, v: 1627000 }, { y: 2012, v: 1630000 }, { y: 2013, v: 1664000 }, { y: 2014, v: 1693000 },
    { y: 2015, v: 1715000 }, { y: 2016, v: 1762000 }, { y: 2017, v: 1812000 }, { y: 2018, v: 1859000 },
    { y: 2019, v: 1923000 }, { y: 2020, v: 2000000 }, { y: 2021, v: 2048000 }, { y: 2022, v: 2130000 },
    { y: 2023, v: 2257000 }, { y: 2024, v: 2319000 }, { y: 2025, v: 2380000 }, { y: 2026, v: 2392000 }
  ];

  var SOURCES = [
    { tag: '범CM 2026.02', t: '범CM 「건축물 유형별 공사비」 2026년 02월 기준', u: 'https://www.baumcm.co.kr/board/costs.php' },
    { tag: '범CM 2025.02', t: '범CM 「2025년 02월 기준 건축물 유형별 공사비」 인포그래픽 (상가114 게시 2025-03-24, 작성자 범CM)', u: 'https://www.sangga114.co.kr/document/hot_issue_detail?documentSrl=27461' },
    { tag: '범CM 2024.02', t: '빌딩BOGO 블로그 「건축물 유형별 평당 공사비」 2024-04-09 (2024년 2월 기준·설계·감리비 제외, 2차 요약)', u: 'https://m.blog.naver.com/yeom6617/223410080519' },
    { tag: '표준건축비 고시', t: '공공건설임대주택 표준건축비 (국토교통부 고시 제2023-64호, 2023-02-01 전부개정)', u: 'https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000218618' },
    { tag: '표준건축비 2016', t: '공공건설임대주택 표준건축비 개정안 (국토교통부 고시 제2016-339호 · 신·구조문 대비표)', u: 'https://www.kira.or.kr/bbs/download.do?dFlag=1&fId=78459' },
    { tag: '표준건축비 2008', t: '매일경제 「공공건설 임대주택 표준건축비 현실화」 2008-12-08 (84만→97만원/㎡, 평균 16.0%)', u: 'https://www.mk.co.kr/news/mki/4519332' },
    { tag: '표준건축비 2004', t: '경향신문 「표준건축비 25.3% 인상」 2004-09-20 (평당 229→288만원)', u: 'https://www.khan.co.kr/article/200409202255231' },
    { tag: '표준건축비 동결', t: '헤럴드경제 「정부, 표준건축비 현실화·폐지 여부 검토」 2026-11-25', u: 'https://biz.heraldcorp.com/article/10948481' },
    { tag: '표준건축비 동결', t: '대한경제 「건설업계 공공임대 표준건축비 인상 한 목소리」 2026-02-20', u: 'https://www.dnews.co.kr/uhtml/view.jsp?idxno=202602191238575570241' },
    { tag: '기본형 2026.09', t: '연합뉴스 「분양가 산정 기준 건축비 4.07% 오른다…㎡당 232만8천원」 2026-09-14 (고시 제2026-488호)', u: 'https://www.yna.co.kr/view/AKR20260914062200003' },
    { tag: '기본형 2026.07', t: '연합뉴스 「분양가상한제 기본형건축비 0.77%↑…철근가격 상승분 반영」 2026-07-15', u: 'https://www.yna.co.kr/view/AKR20260714168600003' },
    { tag: '기본형 2026.03', t: '연합뉴스 「분양가상한제 기본형건축비 2.12% 상승…㎡당 222만원」 2026-02-27', u: 'https://www.yna.co.kr/view/AKR20260226155700003' },
    { tag: '기본형 2025.03', t: '연합뉴스 「분양가 더 오른다…기본형 건축비 1.6% 인상」 2025-02-28', u: 'https://www.yna.co.kr/view/AKR20250227143200003' },
    { tag: '기본형 2024.03', t: '국토교통부 공식블로그 「분양가상한제 기본형건축비 ㎡당 203만8천원」 2024-02-29 (2024.03 고시표)', u: 'https://m.blog.naver.com/mltmkr/223368750211' },
    { tag: '기본형 2022.09', t: 'EBN 「국토부 기본형건축비 상향 고시…㎡당 2.53%↑」 2022-09-14 (190만4천원)', u: 'https://www.ebn.co.kr/news/articleView.html?idxno=1546504' },
    { tag: '기본형 2021.09', t: '위클리한국주택경제 「분양가상한제 주요 개정내용」 2021-11-26 (2020.09 1,678 → 2021.09 1,782천원/㎡)', u: 'https://www.arunews.com/news/articleView.html?idxno=26705' },
    { tag: '과밀부담금 2026', t: '과밀부담금 부과를 위한 2026년도 표준건축비 (국토교통부 고시 제2026-25호, 2,392,000원/㎡)', u: 'https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000272302' },
    { tag: '과밀부담금 2025', t: '과밀부담금 부과를 위한 2025년도 표준건축비 (국토교통부 고시 제2024-787호, 2,380,000원/㎡)', u: 'https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000251386' },
    { tag: '과밀부담금 2022~26', t: '서울시 건축물 미술작품 심의위원회 운영 — 연도별 표준건축비 표 (2022~2026)', u: 'https://news.seoul.go.kr/culture/archives/529821' },
    { tag: '과밀부담금 2015', t: '서울시 「과밀부담금 부과를 위한 2015년도 표준건축비」 (국토교통부 고시 제2014-880호, 1,715,000원/㎡)', u: 'https://news.seoul.go.kr/citybuild/archives/42466' }
  ];

  /* ── helpers ── */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function num(v) { return Number(v).toLocaleString('en-US'); }
  function rng(a) { return num(a[0]) + '~' + num(a[1]); }
  function mid(a) { return (a[0] + a[1]) / 2; }
  function pct(v) { return (v / SCALE_MAX * 100).toFixed(3) + '%'; }
  /* 천원/평 → 만원/평 (값/10) */
  function mwPy(v) {
    var x = v / 10;
    return (Math.abs(x - Math.round(x)) < 0.05 ? Math.round(x).toLocaleString('en-US') : x.toLocaleString('en-US', { maximumFractionDigits: 1 }));
  }
  /* 천원/㎡ → 만원/평 (1평=3.305785㎡) */
  function pyFromM2(v) { return Math.round(v * PYEONG / 10 * 10) / 10; }
  /* 원/㎡ → 만원/평 */
  function pyFromWonM2(v) { return Math.round(v * PYEONG / 10000 * 10) / 10; }
  function f1(v) { return Number(v).toFixed(1); }
  function signed(v) { return (v > 0 ? '+' : '') + f1(v) + '%'; }
  function deltaTxt(a, b) {
    if (!a || !b) return '—';
    return signed((mid(b) - mid(a)) / mid(a) * 100);
  }
  function dCls(t) {
    if (t === '—') return 'cs-dflat';
    if (t.charAt(0) === '+') return 'cs-dup';
    if (t.charAt(0) === '-') return 'cs-ddn';
    return 'cs-dflat';
  }
  function secLabel(k) {
    for (var i = 0; i < SECTORS.length; i++) if (SECTORS[i].key === k) return SECTORS[i].label;
    return k;
  }
  function secIcon(k) {
    for (var i = 0; i < SECTORS.length; i++) if (SECTORS[i].key === k) return SECTORS[i].icon;
    return '';
  }

  /* ── 막대(공종 스택 + 범위 밴드) ── */
  function segsHTML(t) {
    var sum = 0, out = '';
    PARTS.forEach(function (pt) { sum += mid(t.p[pt.k]); });
    if (sum <= 0) return '';
    var tot = mid(t.total);
    var cur = 0;
    PARTS.forEach(function (pt) {
      var v = mid(t.p[pt.k]) / sum * tot;         /* 공종 중간값 합이 총액 중간값과 같도록 정규화 */
      var w = v / SCALE_MAX * 100;
      out += '<span class="cs-sg" style="left:' + cur.toFixed(3) + '%;width:' + w.toFixed(3) + '%;background:' + pt.color + '" title="' +
        pt.label + ' ' + rng(t.p[pt.k]) + '천원/평"></span>';
      cur += w;
    });
    return out;
  }
  function bandHTML(t) {
    var lo = Math.min(t.total[0], t.total[1]), hi = Math.max(t.total[0], t.total[1]);
    return '<i style="left:' + (lo / SCALE_MAX * 100).toFixed(3) + '%;width:' + ((hi - lo) / SCALE_MAX * 100).toFixed(3) + '%"></i>';
  }

  function detailHTML(t, yearTag) {
    var tot = mid(t.total), rows = '';
    PARTS.forEach(function (pt) {
      var a = t.p[pt.k], share = (mid(a) / tot * 100);
      rows += '<tr><td class="cs-pn"><span class="cs-sw" style="background:' + pt.color + '"></span>' + pt.label + '</td>' +
        '<td>' + rng(a) + '</td><td>' + mwPy(a[0]) + '~' + mwPy(a[1]) + '</td><td>' + f1(share) + '%</td></tr>';
    });
    var h = '<div class="cs-det">' +
      '<table class="cs-dt"><thead><tr><th>공종</th><th>천원/평</th><th>만원/평</th><th>비중</th></tr></thead><tbody>' + rows +
      '<tr class="cs-tot"><td>계 (Total)</td><td>' + rng(t.total) + '</td><td>' + mwPy(t.total[0]) + '~' + mwPy(t.total[1]) + '</td><td>100%</td></tr>' +
      '</tbody></table>' +
      '<p class="cs-dnote">기준: ' + esc(yearTag) + ' · 인테리어/FF&E 제외 · 연면적 1만평 기준 · 단위 천원/평 (VAT 별도) · 간접비 포함' +
      (t.note ? ' · ' + esc(t.note) : '') + '</p>' +
      (t.flag ? '<p class="cs-dflag">⚠ ' + esc(t.flag) + '</p>' : '') +
      '</div>';
    return h;
  }

  function rowHTML(t, yearTag, openId) {
    return '<div class="cs-row' + (openId === t.id ? ' on' : '') + '" data-cs-type="' + esc(t.id) + '" tabindex="0" role="button" aria-expanded="' + (openId === t.id ? 'true' : 'false') + '">' +
      '<div class="cs-rh"><span class="cs-nm"><em title="' + esc(secLabel(t.sec)) + '">' + secIcon(t.sec) + '</em>' + esc(t.name) + '</span>' +
      '<span class="cs-vl">' + rng(t.total) + ' <small>천원/평</small></span></div>' +
      '<div class="cs-bar" aria-hidden="true">' + segsHTML(t) + '</div>' +
      '<div class="cs-band" aria-hidden="true">' + bandHTML(t) + '</div>' +
      '<div class="cs-bl"><span>공종 구성(중간값)</span><span>' + mwPy(t.total[0]) + '~' + mwPy(t.total[1]) + '만원/평</span></div>' +
      detailHTML(t, yearTag) +
      '</div>';
  }

  /* ── ① 최신 탭 ── */
  function latestHTML() {
    var chips = '<button type="button" class="cs-chip' + (state.sec === 'ALL' ? ' on' : '') + '" data-cs-sec="ALL">전체 <b>' + T2026.length + '</b></button>';
    SECTORS.forEach(function (s) {
      var n = T2026.filter(function (t) { return t.sec === s.key; }).length;
      chips += '<button type="button" class="cs-chip' + (state.sec === s.key ? ' on' : '') + '" data-cs-sec="' + s.key + '">' + s.icon + ' ' + esc(s.label) + ' <b>' + n + '</b></button>';
    });

    var rows = '';
    T2026.forEach(function (t) {
      if (state.sec !== 'ALL' && t.sec !== state.sec) return;
      rows += rowHTML(t, '2026.02 범CM', state.open || '');
    });
    if (!rows) rows = '<p class="cs-empty">해당 섹터 자료가 없습니다.</p>';

    var legend = '<div class="cs-legend">' + PARTS.map(function (pt) {
      return '<span><i style="background:' + pt.color + '"></i>' + pt.label + '</span>';
    }).join('') + '<span class="cs-lg-etc"><i class="cs-lg-band"></i>총액 범위</span></div>';

    var scale = '<div class="cs-scale" aria-hidden="true"><span>0</span><span>6,000</span><span>12,000</span><span>18,000</span><span>24,000 천원/평</span></div>';

    var h = '';
    h += '<p class="cs-lead"><b>범CM(BAUM CM) 건축물 유형별 공사비 — 2026년 02월 기준</b> · 6개 섹터 13개 유형 · 단위 <b>천원/평</b>(VAT 별도) · 인테리어/FF&E 제외 · 연면적 1만평 기준 · 간접비 포함. 유형을 누르면 <b>공종별(건축·기계·전기/통신·소방·토목/조경) 내역</b>이 열립니다.</p>';
    h += '<div class="cs-chips" role="group" aria-label="섹터 선택">' + chips + '</div>';
    h += legend + scale;
    h += '<div class="cs-grid" id="csLatestGrid">' + rows + '</div>';
    h += '<p class="cs-src-line">출처: <a href="https://www.baumcm.co.kr/board/costs.php" target="_blank" rel="noopener">baumcm.co.kr/board/costs.php</a> (2026-12-20 조회) · 원문 표기 그대로 수록(일반아파트 소방 "250~240" 등) · 참고용 벤치마크이며 실제 공사비를 보장하지 않습니다.</p>';
    return h;
  }

  /* ── ② 히스토리 탭 : 범CM 3개년 비교 ── */
  function rangeCell(r, tag) {
    return rng(r) + '<span class="cs-cellsub">' + mwPy(r[0]) + '~' + mwPy(r[1]) + '만원/평</span>';
  }
  function compareTable() {
    var h = '<div class="cs-tw"><table class="cs-tbl cs-cmp"><thead><tr><th>유형</th><th>2024.02<br><small>범CM 요약</small></th><th>2025.02<br><small>범CM</small></th><th>2026.02<br><small>범CM 공식</small></th><th>24→25</th><th>25→26</th><th>24→26</th></tr></thead><tbody>';
    COMPARE.forEach(function (c) {
      var single25 = c.y25.length === 1, single26 = c.y26.length === 1;
      var r25 = single25 ? c.y25[0][1] : null, r26 = single26 ? c.y26[0][1] : null;
      var d1 = c.split ? '—' : deltaTxt(c.r24, r25);
      var d2 = c.split ? '—' : deltaTxt(r25, r26);
      var d3 = c.split ? '—' : deltaTxt(c.r24, r26);
      var c25 = c.y25.map(function (x) { return (x[0] ? '<em>' + esc(x[0]) + '</em> ' : '') + rng(x[1]); }).join('<br>');
      var c26 = c.y26.map(function (x) { return (x[0] ? '<em>' + esc(x[0]) + '</em> ' : '') + rng(x[1]); }).join('<br>');
      var sub25 = single25 ? mwPy(r25[0]) + '~' + mwPy(r25[1]) + '만원/평'
        : c.y25.map(function (x) { return (x[0] ? x[0] + ' ' : '') + mwPy(x[1][0]) + '~' + mwPy(x[1][1]); }).join(' · ') + '만원/평';
      var sub26 = single26 ? mwPy(r26[0]) + '~' + mwPy(r26[1]) + '만원/평'
        : c.y26.map(function (x) { return (x[0] ? x[0] + ' ' : '') + mwPy(x[1][0]) + '~' + mwPy(x[1][1]); }).join(' · ') + '만원/평';
      h += '<tr><td class="cs-tn">' + esc(c.label) + (c.split ? '<span class="cs-cellsub">구분 세분화 — 증감 비교 보류</span>' : '') + '</td>' +
        '<td>' + rangeCell(c.r24) + '</td>' +
        '<td>' + c25 + '<span class="cs-cellsub">' + sub25 + '</span></td>' +
        '<td>' + c26 + '<span class="cs-cellsub">' + sub26 + '</span></td>' +
        '<td class="' + dCls(d1) + '">' + d1 + '</td><td class="' + dCls(d2) + '">' + d2 + '</td><td class="' + dCls(d3) + '">' + d3 + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<p class="cs-dnote">단위 천원/평(VAT 별도) · 증감은 범위 중간값 기준 · 2024.02 는 2차 요약(7개 유형·설계·감리비 제외 표기)으로 2025.02·2026.02 와 기준이 완전히 같지 않습니다 · 2023년 이전 범CM 공사비는 공개 자료에서 확인되지 않아 미수록.</p>';
    return h;
  }

  function table2025() {
    var h = '<div class="cs-tw"><table class="cs-tbl"><thead><tr><th>유형</th><th>계</th><th>건축</th><th>기계</th><th>전기/통신</th><th>소방</th><th>토목/조경</th><th>비고</th></tr></thead><tbody>';
    T2025.forEach(function (t) {
      h += '<tr><td class="cs-tn">' + esc(t.name) + '</td><td><b>' + rng(t.total) + '</b></td>' +
        PARTS.map(function (pt) { return '<td>' + rng(t.p[pt.k]) + '</td>'; }).join('') +
        '<td class="cs-tnote">' + esc(t.note || '') + '</td></tr>';
    });
    h += '</tbody></table></div><p class="cs-dnote">2025년 02월 기준 · 단위 천원/평(VAT 별도) · 간접비 포함 · 인포그래픽 원문 그대로.</p>';
    return h;
  }

  /* ── ② 히스토리 탭 : 라인차트 (LH 표준 · 기본형 · 과밀부담금) ── */
  var CH = { w: 760, h: 320, pl: 46, pr: 14, pt: 22, pb: 30, ymax: 850 };
  function xYear(t) { return CH.pl + (t - 2008) / (2027 - 2008) * (CH.w - CH.pl - CH.pr); }
  function yVal(v) { return CH.pt + (1 - v / CH.ymax) * (CH.h - CH.pt - CH.pb); }
  function ymd(t) { return t[0] + (t[1] - 1) / 12; }

  function chartSVG() {
    var s = '';
    s += '<svg class="cs-svg" viewBox="0 0 ' + CH.w + ' ' + CH.h + '" role="img" aria-label="LH 표준건축비, 분양가상한제 기본형건축비, 과밀부담금 표준건축비 연도별 추이 (만원/평)">';
    /* y grid */
    for (var g = 0; g <= 800; g += 200) {
      var yy = yVal(g);
      s += '<line x1="' + CH.pl + '" y1="' + yy.toFixed(1) + '" x2="' + (CH.w - CH.pr) + '" y2="' + yy.toFixed(1) + '" stroke="#e5ebf2" stroke-width="1"/>';
      s += '<text x="' + (CH.pl - 6) + '" y="' + (yy + 3.5).toFixed(1) + '" text-anchor="end" font-size="10" fill="#6b7c91">' + g + '</text>';
    }
    /* x grid + labels */
    for (var yr = 2008; yr <= 2026; yr += 2) {
      var xv = xYear(yr);
      s += '<line x1="' + xv.toFixed(1) + '" y1="' + CH.pt + '" x2="' + xv.toFixed(1) + '" y2="' + (CH.h - CH.pb) + '" stroke="#f0f4f8" stroke-width="1"/>';
      s += '<text x="' + xv.toFixed(1) + '" y="' + (CH.h - CH.pb + 14) + '" text-anchor="middle" font-size="10" fill="#6b7c91">' + yr + '</text>';
    }
    s += '<text x="' + CH.pl + '" y="12" font-size="10" fill="#6b7c91">만원/평 (1평=3.3058㎡)</text>';

    /* 과밀부담금 표준건축비 (2011~2026) */
    var overPts = OVER.map(function (o) { return [xYear(o.y + 0.5), yVal(pyFromWonM2(o.v))]; });
    s += '<polyline fill="none" stroke="#c8a34a" stroke-width="2.2" stroke-linejoin="round" points="' +
      overPts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>';
    OVER.forEach(function (o, i) {
      s += '<circle cx="' + overPts[i][0].toFixed(1) + '" cy="' + overPts[i][1].toFixed(1) + '" r="' + (o.y === 2026 ? 3.6 : 2.4) + '" fill="#c8a34a"><title>' + o.y + '년 과밀부담금 표준건축비 ' + num(o.v) + '원/㎡ (' + pyFromWonM2(o.v) + '만원/평)</title></circle>';
    });

    /* 기본형건축비 (2020.09~2026.09) */
    var basePts = BASE.map(function (b) { return [xYear(ymd(b.t)), yVal(pyFromM2(b.v)), b]; });
    s += '<polyline fill="none" stroke="#0b6bcb" stroke-width="2.4" stroke-linejoin="round" points="' +
      basePts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>';
    basePts.forEach(function (p) {
      var b = p[2];
      s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (b.t[0] === 2026 && b.t[1] === 9 ? 3.8 : 2.4) + '" fill="#0b6bcb"><title>' + b.t[0] + '.' + (b.t[1] < 10 ? '0' : '') + b.t[1] + ' 기본형건축비 ' + num(b.v) + '천원/㎡ (' + pyFromM2(b.v) + '만원/평 · ' + b.kind + ')</title></circle>';
    });

    /* LH 표준건축비 (계단식: 2008.12 → 2016.06 → 2023.02 → 2026.12) */
    var std = LH_STD.map(function (x) { return [xYear(ymd(x.from)), yVal(pyFromM2(x.v)), x]; });
    var xe = xYear(2026.95);
    var path = 'M' + std[0][0].toFixed(1) + ',' + std[0][1].toFixed(1);
    for (var i = 1; i < std.length; i++) {
      path += ' H' + std[i][0].toFixed(1) + ' V' + std[i][1].toFixed(1);
    }
    path += ' H' + xe.toFixed(1);
    s += '<path d="' + path + '" fill="none" stroke="#0b2a4a" stroke-width="3" stroke-linejoin="round"/>';
    std.forEach(function (p) {
      s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.4" fill="#0b2a4a"><title>' + p[2].label + ' · ' + num(p[2].v) + '천원/㎡ (' + pyFromM2(p[2].v) + '만원/평)</title></circle>';
    });

    /* end labels */
    var lastOver = overPts[overPts.length - 1], lastBase = basePts[basePts.length - 1], lastStd = std[std.length - 1];
    s += '<text x="' + (lastOver[0] - 18).toFixed(1) + '" y="' + (lastOver[1] - 11).toFixed(1) + '" text-anchor="end" font-size="10.5" font-weight="800" fill="#a07d24" stroke="#fff" stroke-width="3" paint-order="stroke">과밀 ' + pyFromWonM2(2392000) + '</text>';
    s += '<text x="' + (lastBase[0] - 8).toFixed(1) + '" y="' + (lastBase[1] + 44).toFixed(1) + '" text-anchor="end" font-size="10.5" font-weight="800" fill="#0b6bcb" stroke="#fff" stroke-width="3" paint-order="stroke">기본형 ' + pyFromM2(2328) + '</text>';
    s += '<text x="' + (xe - 4).toFixed(1) + '" y="' + (lastStd[1] - 9).toFixed(1) + '" text-anchor="end" font-size="10.5" font-weight="800" fill="#0b2a4a" stroke="#fff" stroke-width="3" paint-order="stroke">LH 표준 ' + pyFromM2(1119.3) + '</text>';
    s += '</svg>';
    return s;
  }

  /* 연도별 통합 표 (2011~2026) */
  function yearTable() {
    var overBy = {}, lhBy = {}, baseBy = {};
    OVER.forEach(function (o) { overBy[o.y] = o.v; });
    LH_STD.forEach(function (s) { for (var y = s.from[0]; y <= 2026; y++) { if (y === s.from[0] || (y > s.from[0] && !lhBy[y])) { /* set below */ } } });
    /* LH: 해당 연도에 유효한 값 (변경 연도는 그 해 값) */
    function lhOf(y) {
      var cur = null;
      for (var i = 0; i < LH_STD.length; i++) { if (LH_STD[i].from[0] <= y) cur = LH_STD[i]; }
      return cur;
    }
    BASE.forEach(function (b) { baseBy[b.t[0]] = b; });   /* 해가 갈수록 뒤의 고시가 덮어씀 = 연도말 값 */

    var h = '<div class="cs-tw cs-tw-yr"><table class="cs-tbl cs-yr"><thead><tr>' +
      '<th>연도</th><th>과밀부담금 표준건축비<br><small>원/㎡ · 만원/평</small></th>' +
      '<th>LH 공공임대 표준건축비<br><small>11~20층·50~60㎡ · 천원/㎡</small></th>' +
      '<th>분양가상한제 기본형건축비<br><small>16~25층·60~85㎡ · 천원/㎡</small></th>' +
      '<th>표준 ÷ 기본형</th></tr></thead><tbody>';
    for (var y = 2011; y <= 2026; y++) {
      var ov = overBy[y], lh = lhOf(y), bs = baseBy[y];
      var lhP = lh ? pyFromM2(lh.v) : null, baseP = bs ? pyFromM2(bs.v) : null;
      var ratio = (lh && bs) ? f1(lhP / baseP * 100) + '%' : '—';
      var lhChg = lh && lh.from[0] === y ? ' <span class="cs-flag cs-up">변경</span>' : (y > 2016 ? ' <span class="cs-flag">동결</span>' : '');
      h += '<tr' + (y === 2026 ? ' class="cs-now"' : '') + '><td class="cs-tn"><b>' + y + '</b></td>' +
        '<td>' + (ov ? num(ov) + '<span class="cs-cellsub">' + pyFromWonM2(ov) + '만원/평</span>' : '—') + '</td>' +
        '<td>' + (lh ? num(lh.v) + '<span class="cs-cellsub">' + f1(lhP) + '만원/평' + lhChg + '</span>' : '—') + '</td>' +
        '<td>' + (bs ? num(bs.v) + '<span class="cs-cellsub">' + f1(baseP) + '만원/평 · ' + bs.t[0] + '.' + (bs.t[1] < 10 ? '0' : '') + bs.t[1] + ' ' + bs.kind + '</span>' : '<span class="cs-cellsub">— (고시표 구조 상이)</span>') + '</td>' +
        '<td>' + ratio + '</td></tr>';
    }
    h += '</tbody></table></div>';
    h += '<p class="cs-dnote">각 연도 말 기준 가장 최근 고시 · 표준÷기본형은 11~20층·50~60㎡ 표준건축비 ÷ 16~25층·60~85㎡ 기본형건축비로 <b>층·면적 칸이 서로 달라 단순 참고 비율</b>입니다 · 기본형건축비는 2020.03 고시표 개편(지상층 층수·면적별 표) 이전에는 같은 칸의 값이 없어 "—" 처리.</p>';
    return h;
  }

  function lhHistoryHTML() {
    var h = '<div class="cs-tw"><table class="cs-tbl"><thead><tr><th>고시일</th><th>고시</th><th>변동</th><th>확인된 금액·기준</th></tr></thead><tbody>';
    LH_HISTORY.forEach(function (x) {
      h += '<tr><td class="cs-tn"><b>' + esc(x.d) + '</b></td><td>' + esc(x.g) + '</td><td>' + esc(x.ch) + '</td><td class="cs-tnote">' + esc(x.amt) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<p class="cs-dnote">2000.08~2004.09 고시표는 층수 구분(5층 이하 / 6~10 / 11~15 / 16층 이상)이 2008.12 개편(5층 이하 / 6~10 / 11~20 / 21층 이상)과 달라, 보도된 <b>평당 평균</b>만 수록했습니다.</p>';
    return h;
  }

  function baseListHTML() {
    var h = '<div class="cs-tw"><table class="cs-tbl"><thead><tr><th>고시</th><th>구분</th><th>천원/㎡</th><th>만원/평</th><th>직전 대비</th></tr></thead><tbody>';
    BASE.forEach(function (b, i) {
      var prev = i ? BASE[i - 1].v : null;
      var ch = prev ? signed((b.v - prev) / prev * 100) : '—';
      h += '<tr' + (i === BASE.length - 1 ? ' class="cs-now"' : '') + '><td class="cs-tn"><b>' + b.t[0] + '.' + (b.t[1] < 10 ? '0' : '') + b.t[1] + '</b></td><td>' + b.kind + '</td><td>' + num(b.v) + '</td><td>' + f1(pyFromM2(b.v)) + '</td><td class="' + dCls(ch) + '">' + ch + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<p class="cs-dnote">16~25층 이하 · 전용면적 60~85㎡ 지상층 기준(주택공급면적, VAT 포함) · 정기 고시 매년 3.1·9.15, 자재 급등 시 비정기 · 2026.09 고시는 국토교통부 고시 제2026-488호 · <b>2026.09 2,328천원/㎡ = 769.6만원/평</b>.</p>';
    return h;
  }

  function historyHTML() {
    var h = '';
    /* 1) 범CM 3개년 */
    h += '<div class="cs-blk"><h3 class="cs-h"><span>🏗️ 범CM 공사비 연도별 비교</span><b>2024.02 → 2025.02 → 2026.02 · 천원/평</b></h3>' + compareTable() +
      '<details class="cs-more"><summary>범CM 2025.02 전체 유형·공종별 내역 펼치기 (13개 유형)</summary>' + table2025() + '</details></div>';

    /* 2) 라인차트 */
    var lg = '<div class="cs-legend cs-lg2">' +
      '<span><i style="background:#0b2a4a"></i>LH 공공임대 표준건축비 (11~20층·50~60㎡)</span>' +
      '<span><i style="background:#0b6bcb"></i>분양가상한제 기본형건축비 (16~25층·60~85㎡ 지상층)</span>' +
      '<span><i style="background:#c8a34a"></i>과밀부담금 표준건축비 (연 1회 고시)</span></div>';

    h += '<div class="cs-blk"><h3 class="cs-h"><span>📈 LH 표준건축비 · 기본형건축비 · 과밀부담금 추이</span><b>만원/평 · 1평=3.3058㎡</b></h3>' + lg + chartSVG() +
      '<p class="cs-dnote">세 계열은 <b>각각 다른 기준</b>입니다 — LH 표준(임대, 11~20층·50~60㎡, VAT 포함) / 기본형(분양가상한제, 16~25층·60~85㎡ 지상층, VAT 포함) / 과밀부담금(수도권정비계획법, 단일 고시값). 같은 축에 겹쳐 보기 위한 환산(만원/평)이며 서로 같은 체급으로 직접 비교하지 않습니다.</p>' +
      '<details class="cs-more" open><summary>연도별 통합 표 (2011~2026)</summary>' + yearTable() + '</details>' +
      '<details class="cs-more"><summary>LH 표준건축비 고시 연혁 (2000~2026)</summary>' + lhHistoryHTML() + '</details>' +
      '<details class="cs-more"><summary>기본형건축비 고시 이력 (2020.09~2026.09, 15회)</summary>' + baseListHTML() + '</details></div>';

    h += '<p class="cs-src-line">출처·고시번호는 <b>📐 기준·출처</b> 탭에 정리했습니다. 확인되지 않은 연도·수치는 비워 두었습니다(미확보).</p>';
    return h;
  }

  /* ── ③ 기준·출처 탭 ── */
  function basisTable() {
    return '<div class="cs-tw"><table class="cs-tbl cs-basis"><thead><tr><th>구분</th><th>기준 · 단위 · 전제</th><th>출처</th></tr></thead><tbody>' +
      '<tr><td class="cs-tn"><b>범CM 건축물 유형별 공사비</b></td><td>2026년 02월 기준 · <b>천원/평</b>(VAT 별도) · 인테리어/FF&E 제외 · 연면적 1만평 기준 · <b>간접비 포함</b> · 공종 = 건축·기계·전기/통신·소방·토목/조경</td><td>범CM 공식 페이지</td></tr>' +
      '<tr><td class="cs-tn"><b>LH 공공건설임대주택 표준건축비</b></td><td>국토교통부 고시 · <b>천원/㎡</b>(VAT 포함) · 11~20층·전용 50~60㎡ 칸 · 주택공급면적 기준 · 공공임대 임대료·분양전환가·일부 정비사업 임대 인수가격 산정 기준 · <b>2023.02 이후 동결</b></td><td>고시 제2023-64호 (2023.02.01)</td></tr>' +
      '<tr><td class="cs-tn"><b>분양가상한제 기본형건축비</b></td><td>국토교통부 고시 · <b>천원/㎡</b>(VAT 포함) · 16~25층·전용 60~85㎡ 지상층(주택공급면적) · 매년 3.1·9.15 정기 + 자재 급등 시 비정기</td><td>고시 제2026-488호 (2026.09.15)</td></tr>' +
      '<tr><td class="cs-tn"><b>과밀부담금 표준건축비</b></td><td>수도권정비계획법 제14조 · <b>원/㎡</b> · 연 1회 고시 · 업무용 2.5만㎡·판매용 1.5만㎡·공공청사 1천㎡ 이상 신·증축 시 건축비의 5~10% 부과 기준</td><td>고시 제2026-25호 (2026.01.13)</td></tr>' +
      '</tbody></table></div>';
  }

  function sourcesHTML() {
    var h = basisTable();
    h += '<details class="cs-more" open><summary>출처 목록 (' + SOURCES.length + '건)</summary><ul class="cs-srcs">';
    SOURCES.forEach(function (s) {
      h += '<li><span class="cs-st">' + esc(s.tag) + '</span> ' + esc(s.t) + ' — <a href="' + esc(s.u) + '" target="_blank" rel="noopener">' + esc(s.u) + '</a></li>';
    });
    h += '</ul></details>';
    h += '<div class="cs-disc"><b>면책 · 참고</b><p>이 위젯은 공개 고시와 공개 웹 자료(범CM·국토교통부 고시·보도)를 정리한 <b>참고용 벤치마크</b>입니다. 실제 공사비는 현장 조건·설계·시공사·자재 시세에 따라 달라지며, 분양가·임대료·과밀부담금은 관계 법령·심사에 따라 결정됩니다. 투자·사업 결정 전 반드시 원문 고시와 견적을 확인하세요. 수치·기준일은 각 출처의 고시·게시 시점 기준입니다.</p></div>';
    h += '<p class="cs-src-line">확인되지 않은 값은 추측하지 않고 비워 두었습니다 — 2000.08·2002.12 표준건축비 금액, 2023년 이전 범CM 공사비, 2020.03 이전 기본형건축비 동일 체급 값, LH 표준건축비 2009·2012·2014 개정 연혁의 금액 변동분.</p>';
    return h;
  }

  /* ── 탭 패널 포함 전체 섹션 ── */
  function sectionHTML() {
    var h = '<section class="home-card hc-cost" id="hcCost" aria-label="섹터별 공사비 · LH 표준건축비">';
    h += '<div class="hc-head"><h2>🏗️ 섹터별 공사비 · LH 표준건축비 <span class="hc-tag">공개 고시·업계 단가 · 참고용</span></h2>' +
      '<span class="hc-hint">범CM 2026.02 건축물 유형별 공사비 · LH 표준건축비·기본형건축비·과밀부담금 연도별 추이</span></div>';
    h += '<div class="cs-tabs" role="tablist" aria-label="공사비 자료 탭">' +
      '<button type="button" role="tab" class="cs-tab' + (state.tab === 'latest' ? ' on' : '') + '" data-cs-tab="latest" aria-selected="' + (state.tab === 'latest') + '">📊 섹터별 최신 (2026.02)</button>' +
      '<button type="button" role="tab" class="cs-tab' + (state.tab === 'history' ? ' on' : '') + '" data-cs-tab="history" aria-selected="' + (state.tab === 'history') + '">📈 연도별 히스토리</button>' +
      '<button type="button" role="tab" class="cs-tab' + (state.tab === 'src' ? ' on' : '') + '" data-cs-tab="src" aria-selected="' + (state.tab === 'src') + '">📐 기준·출처</button>' +
      '</div>';
    h += '<div class="cs-pane' + (state.tab === 'latest' ? ' on' : '') + '" data-cs-pane="latest" role="tabpanel">' + latestHTML() + '</div>';
    h += '<div class="cs-pane' + (state.tab === 'history' ? ' on' : '') + '" data-cs-pane="history" role="tabpanel">' + historyHTML() + '</div>';
    h += '<div class="cs-pane' + (state.tab === 'src' ? ' on' : '') + '" data-cs-pane="src" role="tabpanel">' + sourcesHTML() + '</div>';
    h += '</section>';
    return h;
  }

  /* 상태 (홈이 다시 그려져도 탭·섹터·펼침 유지) */
  var state = { tab: 'latest', sec: 'ALL', open: '' };

  function applyState(host) {
    if (!host) return;
    var i, els;
    els = host.querySelectorAll('[data-cs-tab]');
    for (i = 0; i < els.length; i++) {
      var on = els[i].getAttribute('data-cs-tab') === state.tab;
      els[i].classList.toggle('on', on);
      els[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    els = host.querySelectorAll('[data-cs-pane]');
    for (i = 0; i < els.length; i++) els[i].classList.toggle('on', els[i].getAttribute('data-cs-pane') === state.tab);
  }

  /* 최신 탭 다시 그리기 (섹터 전환·펼침) */
  function repaintLatest(host) {
    var pane = host.querySelector('[data-cs-pane="latest"]');
    if (!pane) return;
    var chips = pane.querySelectorAll('[data-cs-sec]');
    for (var i = 0; i < chips.length; i++) chips[i].classList.toggle('on', chips[i].getAttribute('data-cs-sec') === state.sec);
    var grid = pane.querySelector('#csLatestGrid');
    if (!grid) return;
    var html = '';
    T2026.forEach(function (t) {
      if (state.sec !== 'ALL' && t.sec !== state.sec) return;
      html += rowHTML(t, '2026.02 범CM', state.open);
    });
    grid.innerHTML = html || '<p class="cs-empty">해당 섹터 자료가 없습니다.</p>';
  }

  function afterRender() {
    var host = document.getElementById('hcCost');
    if (!host) return;
    applyState(host);
  }

  /* 문서 단위 위임 — 홈이 다시 그려져도 1회만 등록 */
  if (!window.__homeCostBound) {
    window.__homeCostBound = 1;
    document.addEventListener('click', function (e) {
      var host = document.getElementById('hcCost');
      if (!host || !e.target || !e.target.closest) return;
      var tab = e.target.closest('[data-cs-tab]');
      if (tab && host.contains(tab)) {
        state.tab = tab.getAttribute('data-cs-tab') || 'latest';
        applyState(host);
        return;
      }
      var chip = e.target.closest('[data-cs-sec]');
      if (chip && host.contains(chip)) {
        state.sec = chip.getAttribute('data-cs-sec') || 'ALL';
        repaintLatest(host);
        return;
      }
      var row = e.target.closest('[data-cs-type]');
      if (row && host.contains(row)) {
        var id = row.getAttribute('data-cs-type');
        state.open = (state.open === id) ? '' : id;
        var grid = host.querySelector('#csLatestGrid');
        if (grid) {
          var rows = grid.querySelectorAll('[data-cs-type]');
          for (var i = 0; i < rows.length; i++) {
            var on = rows[i].getAttribute('data-cs-type') === state.open;
            rows[i].classList.toggle('on', on);
            rows[i].setAttribute('aria-expanded', on ? 'true' : 'false');
          }
        }
        return;
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var row = e.target && e.target.closest ? e.target.closest('[data-cs-type]') : null;
      if (!row) return;
      e.preventDefault();
      row.click();
    });
  }

  window.ConstructionCost = {
    version: VER,
    sectionHTML: sectionHTML,
    afterRender: afterRender,
    data: { latest2026: T2026, hist2025: T2025, hist2024: T2024, compare: COMPARE, lhStd: LH_STD, base: BASE, overcrowd: OVER }
  };
})();
