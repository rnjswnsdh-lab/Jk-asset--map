/* =========================================================================
   딜브릿지 — insurance.js  (🛡️ 보험 견적 탭, 2026-12-06)
   -------------------------------------------------------------------------
   물류센터(창고·냉동·냉장) 보험 견적 요청 흐름
     ① 요청 접수 → ② 담당자 매칭 → ③ 견적 요청 초안(첨부서류 체크) →
     ④ 회수·비교(보험사별 견적 입력·비교표 XLSX) → ⑤ 상태 관리

   원칙
   · 이 화면은 메일을 실제로 보내지 않습니다. 초안을 만들고, 발송은 준오 님이
     메일 앱에서 직접 합니다. ‘발송 기록’은 상태 표시일 뿐입니다.
   · 보험사 담당자 이메일은 비어 있습니다. 준오 님이 확인한 주소만 명부에 넣습니다.
     (주소를 지어내지 않습니다)
   · 견적 금액은 임의로 채우지 않습니다. 입력한 값만 비교표에 반영됩니다.
   · 담당자 주소는 관리자에게만 그대로 보이고, 그 밖의 계정에는 가려서 표시합니다.
   · 데이터는 브라우저(localStorage)에 저장합니다. 서버(?type=insurance)가 준비되면
     자동으로 서버 저장으로 바뀝니다(docs/보험_서버_패치.md).
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var SYNC_URL = CFG.SYNC_URL || '';
  var PREFIX = CFG.STORAGE_PREFIX || 'nai-map';
  var DATA_KEY = PREFIX + ':insurance:v1';
  var TOKEN_KEY = PREFIX + ':token:v1';

  var STAGES = ['접수', '발송', '회신 대기', '견적 도착', '비교 완료'];
  var STAGE_HINT = ['요청 정보를 채웁니다', '초안 작성·발송 기록', '보험사 회신 대기', '받은 견적 입력', '비교표 확정'];

  var INSURERS = ['메리츠화재', '흥국화재', '삼성화재', '현대해상', 'KB손보', 'DB손보',
                  '한화손보', '롯데손보', 'MG손보', 'NH농협손보', '더케이손보', 'AIG손보'];

  var DOCS = [
    '건축물대장', '소방시설 완비증명(또는 점검 결과 보고서)', '재조달가액 산정자료(감정평가서·원가 산정서)',
    '건물 배치도·평면도', '화주(임차인) 현황 및 재고 신고서', '기계·설비 대장(냉동·냉장 포함)',
    '최근 3년 화재·사고 이력', '기존 보험 증권 사본(갱신 시)', '사업자등록증·법인등기부등본'
  ];

  var FIRE_FEATS = ['스프링클러', '옥내소화전', '자동화재탐지', '방화구획', 'CCTV', '비상발전'];

  var QUOTE_FIELDS = [
    ['상품명 / 보험종목', 'text', '예: 기업재산종합보험'],
    ['상품 유형', 'select', ['화재 단독', '종합', '절충형']],
    ['증권 구성', 'text', '단독 / 패키지 / 공동인수'],
    ['견적일', 'date', ''],
    ['총 보험료', 'text', '예: 205,000,000'],
    ['보험료율', 'text', '‰ (예: 4.14)'],
    ['1사고당 보상한도', 'text', '예: 495억'],
    ['총보상한도(보험기간 누적)', 'text', '예: 700억'],
    ['건물 자기부담금', 'text', '예: 1억'],
    ['재고 자기부담금', 'text', '예: 2,000만'],
    ['자연재해 자기부담금', 'text', '예: 보험가액의 5%'],
    ['배상책임 자기부담금', 'text', '예: 500만'],
    ['주요 특약 목록', 'text', '예: 타인소유물·기계·휴업'],
    ['주요 면책 사항', 'text', '예: 계약상 배상, 리콜'],
    ['인수 거절·조건부 인수', 'text', '예: 정비계약 체결 조건'],
    ['비고', 'text', '']
  ];

  var QUOTE_COVERS = [
    '화재(직접손해)', '폭발·붕괴', '풍수해(태풍·홍수·호우)', '지진', '전기위험(전기적 사고)',
    '급배수·누출', '잔존물 제거비용', '시설소유(관리)자 배상책임', '임차인 배상책임(화재 대인·대물)',
    '생산물배상책임', '기계손해(기계보험)', '냉동·냉장 설비 손해', '온도변화 손해(냉동물류 전용)',
    '타인소유물(화주 재고) 특약', '휴업손해(이득손해) — 보상기간'
  ];

  /* 03 시트(v2)와 같은 항목 구조 — 트랙, 구분, 항목, 단위·입력형식, 보상한도 산정 기준, 자기부담금 기준, 면책·특약 확인 */
  var ROWS = [
    ["공통", "기본 정보", "보험사(회사명)", "텍스트", "", "", ""],
    ["공통", "기본 정보", "상품명 / 보험종목", "텍스트(예: 재산종합보험)", "", "", "기업성 전용 상품인지 확인"],
    ["공통", "기본 정보", "상품 유형", "화재 단독 / 종합 / 절충형", "", "", "증권 1장인지 패키지인지"],
    ["공통", "기본 정보", "증권 구성", "단독 / 패키지 / 공동인수·출재", "공동인수 시 지분율", "", "출재 시 다른 보험사 인수 여부"],
    ["공통", "기본 정보", "견적일", "YYYY-MM-DD", "", "", ""],
    ["공통", "기본 정보", "보험기간", "YYYY-MM-DD ~ YYYY-MM-DD", "", "", "1년 미만 단기 시 할인·할증"],
    ["공통", "기본 정보", "보험료 납입방법", "일시납 / 분납(횟수)", "", "", "분납 할부이자 유무"],
    ["공통", "기본 정보", "인수 형태", "단독 / 공동인수(지분)", "", "", "공동인수 시 각사 지분·주간사"],
    ["공통", "기본 정보", "수수료·시책(참고·내부)", "% 또는 원", "", "", "비교표 공개 범위는 미정(내부용)"],
    ["공통", "목적물·보험가액", "소재지·물건명", "텍스트(연면적 m2 병기)", "", "", ""],
    ["공통", "목적물·보험가액", "연면적", "m2", "", "", "창고·사무실·부대시설 구분 기재"],
    ["공통", "목적물·보험가액", "건물 — 재조달가액", "원", "재건축 원가 기준(재조달가액). 신축단가×면적+부대비", "", "보험가액 초과 가입 시 초과분 보상 불가"],
    ["공통", "목적물·보험가액", "부속시설(옹벽·포장·조경 등)", "원", "재조달가액에 포함 또는 별도 가입", "", "담장·주차장·조경 포함 여부"],
    ["공통", "목적물·보험가액", "기계·집기·비품", "원", "재조달가액(설치비 포함)", "", "냉동·냉장 설비는 별도 표기"],
    ["공통", "목적물·보험가액", "시설·개량비(임차 개선비)", "원", "재조달가액", "", "임차인 소유 개량비는 임차인 가입 대상"],
    ["공통", "목적물·보험가액", "재고자산 — 자사 보유분", "원", "장부가액 또는 재조달가액(보험사 산정 기준 확인)", "", "재고 평가 방식(선입선출·평균법) 확인"],
    ["공통", "목적물·보험가액", "화주(임차인) 재고 포함 여부", "포함 / 별도 / 미포함", "포함 시 타인소유물 특약 한도", "", "화주가 자체 가입한 경우 이중보험·보상 조정"],
    ["공통", "목적물·보험가액", "화주 재고 금액", "원", "화주별 장부가액 신고액", "", "월별 변동 시 최대액 기준 여부"],
    ["공통", "목적물·보험가액", "보험가액 합계", "원", "건물+부속+기계+시설+재고", "", ""],
    ["공통", "목적물·보험가액", "재조달가액 산정 근거", "감정평가 / 원가법 / 보험사 산정", "감정평가서 우선, 없으면 원가법", "", "산정일·산정자 기재"],
    ["공통", "목적물·보험가액", "부보비율", "%", "가입금액 ÷ 보험가액 × 100", "", "80% 미달 시 비례보상(화재보험 표준약관)"],
    ["공통", "목적물·보험가액", "소방시설", "스프링클러·옥내소화전·자탐·방화구획·CCTV", "", "", "설비 유무가 할인율·인수 판단의 핵심"],
    ["공통", "목적물·보험가액", "건물 구조·지붕", "RC / 철골조 / 샌드위치패널 / 기타", "", "", "샌드위치패널(우레탄)은 인수 제한·할증 사유"],
    ["화재 단독", "담보 — 재산손해", "화재(직접손해)", "가입 / 미가입 · 한도", "재조달가액(부보비율 80% 이상 유지)", "1사고당 정액 또는 손해액의 5~10%", "고의·중대한 과실, 자연소모·마모 면책"],
    ["화재 단독", "담보 — 재산손해", "폭발·붕괴", "가입 / 미가입 · 한도", "재산손해 보험가액 범위 내", "화재와 동일", "보일러·압력용기 결함으로 인한 폭발 제한 여부"],
    ["화재 단독", "담보 — 재산손해", "낙뢰·소방손해·피난손해", "가입 / 미가입 · 한도", "실제 손해액(별도 한도 없음이 통상)", "화재와 동일", "소방 활동 중 손해 포함 여부"],
    ["화재 단독", "담보 — 자연재해", "풍수해(태풍·홍수·호우)", "가입 / 미가입 · 한도", "재산손해 보험가액의 50~100% 별도 한도", "보험가액의 5~10% 또는 정액", "지반침하·해일·침식 제외 여부, 풍속 기준"],
    ["화재 단독", "담보 — 자연재해", "지진", "가입 / 미가입 · 한도", "재산손해 보험가액의 10~30% 별도 한도(보험사별)", "보험가액의 5~10%", "여진·지진해일 포함 여부, 내진설계 할인"],
    ["화재 단독", "담보 — 재산손해", "전기위험(전기적 사고)", "가입 / 미가입 · 한도", "재산손해 보험가액 범위 내", "1사고당 정액", "전기공급 중단·설비 노후 면책 여부"],
    ["화재 단독", "담보 — 재산손해", "급배수·누출", "가입 / 미가입 · 한도", "재산손해 보험가액 범위 내", "1사고당 정액", "배관 노후·결빙 파열 면책 여부"],
    ["화재 단독", "담보 — 재산손해", "도난(선택)", "가입 / 미가입 · 한도", "재산손해 보험가액의 일정 비율", "1사고당 정액", "관리자 상주·경비 용역·CCTV 조건"],
    ["화재 단독", "담보 — 비용", "잔존물 제거비용", "가입 / 미가입 · 한도", "보험가액의 5~10% 한도가 통상", "없음 또는 소액", "오염토양·석면 처리 제외 여부"],
    ["화재 단독", "담보 — 비용", "손해방지·소방비용", "가입 / 미가입 · 한도", "실제 발생액(보험가액 외 추가)", "없음", "필요·유익비용 인정 범위"],
    ["종합", "담보 — 배상책임", "시설소유(관리)자 배상책임", "가입 / 미가입 · 1사고당·총한도", "1사고당 한도(통상 1억~10억) · 총한도 별도", "1사고당 100~500만 원", "계약상 배상책임·전문가 배상 제외, 발생주의"],
    ["종합", "담보 — 배상책임", "임차인 배상책임(화재 대인·대물)", "가입 / 미가입 · 한도", "1사고당 한도", "1사고당 정액", "임대차계약상 원상회복 의무 범위"],
    ["종합", "담보 — 배상책임", "생산물배상책임", "가입 / 미가입 · 1사고당·총한도", "1사고당 한도 · 보상기준시점 확인", "1사고당 정액", "청구기준(claims-made) 시 소급기간 필수 입력"],
    ["종합", "담보 — 배상책임", "고용주 배상책임(선택)", "가입 / 미가입 · 한도", "1사고당 한도 · 재해자 1인당 한도", "1사고당 정액", "산재보험과의 관계(초과손해만 보상)"],
    ["종합", "담보 — 배상책임", "보관자 배상책임(화주 물량)", "가입 / 미가입 · 한도", "보관물 가액 한도", "1사고당 정액", "화주 직접 가입 시 중복 여부"],
    ["종합", "담보 — 기계", "기계손해(기계보험)", "가입 / 미가입 · 한도", "기계 재조달가액(설치·운송비 포함)", "1사고당 100~500만 원", "노후·마모·전압변동 면책, 정비이력 요구"],
    ["종합", "담보 — 기계", "냉동·냉장 설비 손해", "가입 / 미가입 · 한도", "설비 재조달가액 + 부속 배관·제어반", "1사고당 정액", "설비 연식·정비계약·온도기록장치 조건"],
    ["종합", "담보 — 기계", "온도변화 손해(냉동물류 전용)", "가입 / 미가입 · 한도", "내용물(보관 화물) 가액 · 1사고당 한도", "1사고당 정액 또는 손해액의 10%", "정전·설비고장·냉매누출 원인별 담보 범위, 상온 이탈 허용시간"],
    ["종합", "담보 — 재산", "타인소유물(화주 재고) 특약", "가입 / 미가입 · 한도", "화주별 신고 장부가액 · 총한도", "1사고당 정액", "화주 미신고분·고가품 제외 여부"],
    ["종합", "담보 — 이득", "휴업손해(이득손해) — 보상기간", "가입 / 미가입 · 개월", "(연간 영업이익+고정비) × 보상기간, 월한도", "개월수(통상 7일) 공제", "임대수입 감소 포함 여부, 개산지급 조건"],
    ["종합", "담보 — 이득", "조업중단·계속비용(선택)", "가입 / 미가입 · 한도", "고정비 실액 · 월 한도", "기간 공제", "대체조업 비용 인정 범위"],
    ["공통", "보상 구조", "담보별 보상한도", "원(담보별 기재)", "담보별 한도 합계 ≠ 총보상한도", "", "담보 간 한도 공유 여부"],
    ["공통", "보상 구조", "1사고당 보상한도", "원", "사고 1건 기준", "", "동일 원인 연쇄 사고를 1사고로 보는지"],
    ["공통", "보상 구조", "총보상한도(보험기간 누적)", "원", "보험기간 전체 누적 한도", "", "소진 시 재가입·추가 보험료"],
    ["공통", "보상 구조", "비례보상 여부", "적용 / 미적용", "부보비율 80% 미달 시 손해액 × 가입금액÷보험가액", "", "실손보상 특약으로 배제 가능한지"],
    ["공통", "보상 구조", "손해사정 방식", "보험사 손해사정 / 공동 손해사정", "실제손해액 기준(감정)", "", "감정 비용 부담 주체"],
    ["공통", "자기부담금", "건물", "원 또는 %", "", "", "사고 1건당 적용"],
    ["공통", "자기부담금", "기계·집기", "원 또는 %", "", "", ""],
    ["공통", "자기부담금", "재고자산", "원 또는 %", "", "", "화주 재고 별도 여부"],
    ["공통", "자기부담금", "자연재해(풍수해·지진)", "보험가액의 % 또는 정액", "", "", "지진은 별도 자기부담금이 통상"],
    ["공통", "자기부담금", "배상책임", "원", "", "", "1사고당"],
    ["공통", "자기부담금", "기계손해", "원", "", "", ""],
    ["공통", "자기부담금", "휴업손해", "기간(일) 또는 원", "", "", "개월 공제 방식 확인"],
    ["공통", "보험료", "총 보험료", "원", "", "", "부가세 포함/별도 명시"],
    ["공통", "보험료", "보험료율", "‰(대상액 대비)", "총보험료 ÷ 보험가액 × 1,000", "", "담보별 요율 분리 여부"],
    ["공통", "보험료", "담보별 보험료(재산/배상/기계/휴업)", "원", "", "", "어느 담보가 보험료를 끌어올리는지"],
    ["공통", "보험료", "할인·할증 사유", "스프링클러·방화구획·CCTV·무사고·내진 등", "", "", "적용률(%) 기재"],
    ["공통", "보험료", "부가세", "포함 / 별도", "", "", ""],
    ["공통", "특약·면책·인수", "주요 특약 목록", "텍스트", "", "", "특약별 한도·자기부담금"],
    ["공통", "특약·면책·인수", "주요 면책 사항", "텍스트", "", "", "고의·중과실, 자연소모, 전쟁·내란, 핵, 지진 미가입 등"],
    ["공통", "특약·면책·인수", "인수 거절·조건부 인수", "텍스트", "", "", "조건(소방 보완·정비계약·경비용역) 이행 기한"],
    ["공통", "특약·면책·인수", "손해사정·보상 절차 특약", "텍스트", "", "", "사고 통지 기한, 개산금 지급 조건"],
    ["공통", "특약·면책·인수", "준공·운영 조건", "텍스트", "", "", "사용승인 전 인수 제한, 시설 인증 요건"],
    ["공통", "비교 메모", "종합 전환 시 추가 담보", "텍스트", "", "", "화재 단독 대비 늘어나는 보장"],
    ["공통", "비교 메모", "화재 단독 ↔ 종합 보험료 차이", "원 / %", "", "", "차이 대비 추가 보장의 실익"],
    ["공통", "비교 메모", "실무 의견·추천", "텍스트", "", "", "화주 요구·대출 covenant와의 정합"]
  ];

  /* ───────────────────────────── 유틸 ───────────────────────────── */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function role() { return (window.naiMap && window.naiMap.role) ? window.naiMap.role() : 'external'; }
  function isAdmin() { return role() === 'admin'; }
  function canOpen() {
    if (window.naiMap && window.naiMap.canSeeInternalOps) return window.naiMap.canSeeInternalOps();
    var r = role();
    return r === 'admin' || r === 'internal';
  }
  function token() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function toast(msg, err) { if (window.naiToast) window.naiToast(msg, err); }
  function uid(p) { return (p || 'INS') + '-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase(); }
  function today() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function nowText() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function addDays(n) { var d = new Date(); d.setDate(d.getDate() + Number(n || 0)); var p = function (x) { return (x < 10 ? '0' : '') + x; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function num(v) {
    var s = String(v == null ? '' : v).replace(/[^0-9.\-]/g, '');
    if (!s || s === '-' || s === '.') return NaN;
    return Number(s);
  }
  function eok(v) {
    var n = num(v);
    if (!isFinite(n) || !n) return '';
    return (n / 100000000).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + '억';
  }
  function won(v) {
    var n = num(v);
    if (!isFinite(n) || !n) return '';
    return n.toLocaleString('ko-KR');
  }
  function getPath(o, path) {
    var parts = String(path).split('.'), cur = o;
    for (var i = 0; i < parts.length; i++) { if (cur == null) return ''; cur = cur[parts[i]]; }
    return cur == null ? '' : cur;
  }
  function setPath(o, path, val) {
    var parts = String(path).split('.'), cur = o;
    for (var i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = val;
  }
  function store(k, v) {
    try {
      if (v === undefined) { var x = localStorage.getItem(k); return x ? JSON.parse(x) : null; }
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { /* noop */ }
    return null;
  }
  function safeName(s) { return String(s || '물류센터').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40); }
  function displayVal(v, unit) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '';
    if (/^[0-9]{4,}$/.test(s) && String(unit || '').indexOf('원') >= 0) {
      return Number(s).toLocaleString('ko-KR');
    }
    if (/^[0-9]{4,}$/.test(s)) return Number(s).toLocaleString('ko-KR');
    return s;
  }
  function maskEmail(e) {
    var s = String(e || '');
    if (!s) return '';
    if (isAdmin()) return s;
    var at = s.indexOf('@');
    if (at < 1) return '•••';
    return s.slice(0, Math.min(2, at)) + '•••' + s.slice(at);
  }

  /* ───────────────────────────── 데이터 ───────────────────────────── */
  var S = { tab: 'req', sel: null, built: false, filter: 'ALL', doc: null, dirty: false, savedAt: '', server: false, openQuote: {} };

  function blankDoc() {
    return { v: 1, updated: '', contacts: {}, requests: [] };
  }
  function blankRequest() {
    var r = {
      id: uid('INS'), createdAt: nowText(),
      asset: { name: '', address: '', area: '', useType: '창고', structure: '', land: '' },
      coverage: '종합',
      values: { building: '', annex: '', machine: '', facility: '', ownStock: '', tenantStockIncluded: '미포함', tenantStock: '', basis: '' },
      period: { from: '', to: '' }, dueDate: addDays(7),
      requester: { name: '', org: '', phone: '', email: '' },
      notes: '', feats: {}, docs: {},
      insurers: [],
      history: []
    };
    INSURERS.forEach(function (nm) {
      r.insurers.push({ name: nm, target: false, status: '미요청', sentAt: '', memo: '', v: {} });
    });
    log(r, '요청 접수');
    return r;
  }
  function log(req, text) {
    req.history = req.history || [];
    req.history.unshift({ at: nowText(), text: text });
    if (req.history.length > 60) req.history.length = 60;
  }
  function contactOf(name) {
    var d = S.doc && S.doc.contacts ? S.doc.contacts[name] : null;
    return d || { name: '', dept: '', email: '', phone: '', scope: '', note: '', at: '' };
  }
  function save(msg) {
    if (!S.doc) return;
    S.doc.updated = nowText();
    store(DATA_KEY, S.doc);
    S.savedAt = S.doc.updated;
    S.dirty = false;
    var el = $('#insSave');
    if (el) { el.textContent = S.server ? '☁ 서버 동기화' : '💾 저장됨'; el.classList.toggle('is-server', !!S.server); }
    if (S.server) pushRemote();
    if (msg) toast(msg);
  }
  var saveT = null;
  function saveSoon() {
    S.dirty = true;
    var el = $('#insSave');
    if (el) { el.textContent = '✎ 입력 중'; el.classList.remove('is-server'); }
    clearTimeout(saveT);
    saveT = setTimeout(function () { save(); }, 600);
  }
  function apiGet(qs) {
    if (!SYNC_URL) return Promise.reject(new Error('no_sync'));
    var u = SYNC_URL + (SYNC_URL.indexOf('?') < 0 ? '?' : '&') + qs + '&token=' + encodeURIComponent(token());
    return fetch(u, { cache: 'no-store' }).then(function (r) { return r.json(); });
  }
  function apiPost(payload) {
    if (!SYNC_URL) return Promise.reject(new Error('no_sync'));
    var body = Object.assign({ token: token() }, payload);
    return fetch(SYNC_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); });
  }
  function loadRemote() {
    if (!SYNC_URL) return Promise.resolve(null);
    return apiGet('type=insurance').then(function (j) {
      if (j && j.ok && j.data) return j.data;
      return null;
    }).catch(function () { return null; });
  }
  function pushRemote() {
    if (!SYNC_URL || !S.doc) return;
    apiPost({ action: 'insurance_save', doc: S.doc }).then(function (j) {
      var ok = !!(j && j.ok);
      S.server = ok;
      var el = $('#insSave');
      if (el && ok) { el.textContent = '☁ 서버 동기화'; el.classList.add('is-server'); }
    }).catch(function () { /* 로컬 저장 유지 */ });
  }

  function load() {
    var local = store(DATA_KEY);
    S.doc = (local && local.requests) ? local : blankDoc();
    if (!S.doc.contacts) S.doc.contacts = {};
    if (!S.doc.requests) S.doc.requests = [];
    return loadRemote().then(function (remote) {
      if (remote && remote.requests && remote.requests.length) {
        var localTime = String((local && local.updated) || '');
        var remoteTime = String(remote.updated || '');
        if (!local || remoteTime > localTime) { S.doc = remote; S.server = true; }
      }
      if (!S.doc.contacts) S.doc.contacts = {};
      if (!S.doc.requests) S.doc.requests = [];
    });
  }

  function current() {
    if (!S.doc) return null;
    var r = S.doc.requests.filter(function (x) { return x.id === S.sel; })[0];
    if (!r) { r = S.doc.requests[0] || null; S.sel = r ? r.id : null; }
    return r;
  }
  function targets(req) { return (req.insurers || []).filter(function (i) { return i.target; }); }
  function stageOf(req) {
    if (!req) return 0;
    if (req.comparedAt) return 4;
    var t = targets(req), q = 0, s = 0, dr = 0;
    t.forEach(function (i) {
      if (i.v && Object.keys(i.v).length) q++;
      if (i.sentAt || i.status === '발송' || i.status === '회신 대기' || i.status === '견적 도착') s++;
      if (i.status === '초안 작성' || i.status === '발송' || i.status === '회신 대기' || i.status === '견적 도착') dr++;
    });
    if (q) return 3;
    if (s) return 2;
    if (dr) return 1;
    return 0;
  }
  function pct(req) {
    var t = targets(req);
    if (!t.length) return 0;
    var done = 0;
    t.forEach(function (i) { if (i.v && Object.keys(i.v).length) done++; else if (i.sentAt) done += 0.5; });
    return Math.min(100, Math.round(done / t.length * 100));
  }
  function sumValues(v) {
    return ['building', 'annex', 'machine', 'facility', 'ownStock', 'tenantStock'].reduce(function (a, k) { return a + (isFinite(num(v[k])) ? num(v[k]) : 0); }, 0);
  }

  /* 요청 값 → 비교표 기준값 (견적 입력이 비어 있어도 요청 정보는 보이게) */
  function baseVals(req) {
    var v = req.values, a = req.asset;
    var feats = FIRE_FEATS.filter(function (f) { return req.feats && req.feats[f]; }).join('·');
    var total = sumValues(v);
    return {
      '보험기간': (req.period.from || '') + (req.period.to ? ' ~ ' + req.period.to : ''),
      '상품 유형': req.coverage === '둘 다' ? '화재 단독 / 종합 비교' : (req.coverage || ''),
      '소재지·물건명': [a.name, a.address].filter(Boolean).join(' / '),
      '연면적': a.area,
      '건물 — 재조달가액': won(v.building),
      '부속시설(옹벽·포장·조경 등)': won(v.annex),
      '기계·집기·비품': won(v.machine),
      '시설·개량비(임차 개선비)': won(v.facility),
      '재고자산 — 자사 보유분': won(v.ownStock),
      '화주(임차인) 재고 포함 여부': v.tenantStockIncluded,
      '화주 재고 금액': won(v.tenantStock),
      '보험가액 합계': total ? won(total) : '',
      '재조달가액 산정 근거': v.basis,
      '소방시설': feats,
      '건물 구조·지붕': a.structure
    };
  }
  function valFor(req, ins, item, base) {
    if (ins && ins.v && ins.v[item] != null && ins.v[item] !== '') return ins.v[item];
    if (item === '보험사(회사명)') return ins ? ins.name : '';
    if (base && base[item] != null) return base[item];
    return '';
  }

  /* ───────────────────────────── 초안 문안 ───────────────────────────── */
  function draftFor(req, ins) {
    var a = req.asset, v = req.values, c = contactOf(ins.name);
    var feats = FIRE_FEATS.filter(function (f) { return req.feats && req.feats[f]; }).join(', ');
    var total = sumValues(v);
    var covers = req.coverage === '화재' ? '화재보험 단독' : (req.coverage === '종합' ? '종합보험(재산종합·패키지)' : '화재보험 단독 + 종합보험 비교');
    var subject = '[보험 견적 요청] ' + (a.name || '물류센터') + ' — ' + covers;
    var lines = [];
    lines.push((c.name ? c.name + ' 님,' : '안녕하세요,') + '');
    lines.push('');
    lines.push('물류센터 보험 견적을 요청드립니다. 아래 조건으로 검토해 주시면 감사하겠습니다.');
    lines.push('');
    lines.push('■ 목적물');
    lines.push('- 물건명: ' + (a.name || ''));
    lines.push('- 소재지: ' + (a.address || ''));
    lines.push('- 연면적: ' + (a.area || '') + (a.area ? '㎡' : ''));
    lines.push('- 용도: ' + (a.useType || '') + (a.structure ? ' / 구조: ' + a.structure : ''));
    lines.push('- 소방시설: ' + (feats || '(확인 중)'));
    lines.push('');
    lines.push('■ 보험가액');
    lines.push('- 건물(재조달가액): ' + (won(v.building) ? won(v.building) + '원' : ''));
    lines.push('- 부속시설: ' + (won(v.annex) ? won(v.annex) + '원' : ''));
    lines.push('- 기계·집기·비품: ' + (won(v.machine) ? won(v.machine) + '원' : ''));
    lines.push('- 시설·개량비: ' + (won(v.facility) ? won(v.facility) + '원' : ''));
    lines.push('- 재고자산(자사): ' + (won(v.ownStock) ? won(v.ownStock) + '원' : ''));
    lines.push('- 화주 재고: ' + (v.tenantStockIncluded || '미포함') + (won(v.tenantStock) ? ' (' + won(v.tenantStock) + '원)' : ''));
    lines.push('- 합계: ' + (total ? won(total) + '원' : ''));
    if (v.basis) lines.push('- 재조달가액 산정: ' + v.basis);
    lines.push('');
    lines.push('■ 요청 담보 — ' + covers);
    lines.push('- 재산: 화재·폭발·붕괴, 자연재해(풍수해·지진), 전기위험, 급배수, 잔존물제거, 소방비용');
    if (req.coverage !== '화재') {
      lines.push('- 배상: 시설소유(관리)자, 임차인, 생산물' + (a.useType.indexOf('냉동') >= 0 ? ', 보관자' : '') + ' 배상책임');
      lines.push('- 기계: 기계손해' + (a.useType.indexOf('냉동') >= 0 ? ', 냉동·냉장 설비, 온도변화 손해' : '') + ', 휴업손해(이득손해)');
      if (v.tenantStockIncluded === '포함') lines.push('- 기타: 타인소유물(화주 재고) 특약');
    }
    lines.push('');
    lines.push('■ 보험기간: ' + ((req.period.from || '') + (req.period.to ? ' ~ ' + req.period.to : '')));
    lines.push('■ 견적 회신 기한: ' + (req.dueDate || ''));
    lines.push('');
    lines.push('■ 첨부 서류');
    DOCS.forEach(function (d, i) {
      lines.push(' ' + (i + 1) + ') [' + (req.docs && req.docs[d] ? 'O' : ' ') + '] ' + d);
    });
    lines.push('');
    lines.push('■ 회신 요청 항목');
    lines.push('- 총 보험료 및 보험료율(‰), 담보별 보상한도·자기부담금');
    lines.push('- 주요 특약·면책 사항, 인수 조건(조건부 인수 시 이행 조건)');
    lines.push('- 배상책임 담보의 보상기준시점(발생주의/청구기준)과 소급기간');
    if (req.notes) { lines.push(''); lines.push('■ 참고: ' + req.notes); }
    lines.push('');
    lines.push('감사합니다.');
    var rq = req.requester || {};
    lines.push([rq.name, rq.org].filter(Boolean).join(' / '));
    lines.push([rq.phone, rq.email].filter(Boolean).join(' · '));
    return { subject: subject, body: lines.join('\n') };
  }

  /* ───────────────────────────── 화면 ───────────────────────────── */
  function buildShell() {
    var host = $('#insuranceView');
    if (!host || S.built) return;
    S.built = true;
    host.innerHTML =
      '<div class="ins-shell">' +
        '<div class="ins-top">' +
          '<div class="ins-title">' +
            '<h2>🛡️ 보험 견적 — 물류센터 화재·종합보험</h2>' +
            '<p>물류센터 보험 요청이 들어오면 <b>담당자 매칭 → 요청 초안 → 견적 회수 → 비교</b>까지 이 화면에서 진행합니다. ' +
              '이 화면은 메일을 보내지 않습니다 — 초안을 만들고, 발송은 메일 앱에서 직접 합니다.</p>' +
          '</div>' +
          '<div class="ins-top-actions">' +
            '<span class="ins-save" id="insSave">💾 로컬 저장</span>' +
            '<button type="button" class="ins-btn primary" data-ins="new">＋ 새 견적 요청</button>' +
            '<button type="button" class="ins-btn sm" data-ins="backup" title="요청·명부를 JSON 파일로 내려받습니다">⬇ 백업</button>' +
            '<label class="ins-btn sm" style="cursor:pointer" title="백업한 JSON을 불러옵니다">⬆ 불러오기' +
              '<input type="file" id="insImport" accept="application/json,.json" style="display:none"></label>' +
          '</div>' +
        '</div>' +
        '<div class="ins-tabs">' +
          '<button type="button" class="ins-tab" data-instab="req">📋 요청·진행<span class="n" id="insTabReqN"></span></button>' +
          '<button type="button" class="ins-tab" data-instab="roster">🏢 보험사 담당자 명부</button>' +
          '<button type="button" class="ins-tab" data-instab="cmp">📐 비교표·내보내기</button>' +
        '</div>' +
        '<div id="insBody"></div>' +
      '</div>';
    bindShell();
  }

  function bindShell() {
    var host = $('#insuranceView');
    if (!host || host._insBound) return;   /* 다시 그려도 리스너는 한 번만 */
    host._insBound = true;
    host.addEventListener('click', onClick);
    host.addEventListener('input', onInput);
    host.addEventListener('change', onChange);
  }

  function render() {
    if (!S.doc) return;
    var body = $('#insBody');
    if (!body) return;
    $$('.ins-tab', $('#insuranceView')).forEach(function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-instab') === S.tab);
    });
    var rn = $('#insTabReqN');
    if (rn) rn.textContent = S.doc.requests.length ? ' ' + S.doc.requests.length : '';
    if (S.tab === 'req') renderReq(body);
    else if (S.tab === 'roster') renderRoster(body);
    else renderCmp(body);
    var el = $('#insSave');
    if (el && !S.dirty) { el.textContent = S.server ? '☁ 서버 동기화' : '💾 저장됨'; el.classList.toggle('is-server', !!S.server); }
  }

  /* ── 요청 목록 + 상세 ── */
  function renderReq(body) {
    var reqs = S.doc.requests.slice().sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
    var list = reqs.filter(function (r) {
      if (S.filter === 'ALL') return true;
      var st = STAGES[stageOf(r)];
      if (S.filter === '진행') return stageOf(r) < 4;
      return st === S.filter;
    });
    var cur = current();

    var html = '';
    html += '<div class="ins-note"><b>돈이 오가는 곳은 직접 확인합니다.</b> 이 화면은 견적 <b>요청 초안</b>까지 만들고, 실제 발송·서명·결제는 하지 않습니다. ' +
            '보험사 담당자 주소는 <b>준오 님이 확인한 값만</b> 명부에 넣습니다(비어 있으면 초안에 수신자가 없습니다). 견적 금액도 받은 값만 입력합니다.</div>';

    html += '<div class="ins-cols">';

    /* 목록 */
    html += '<div class="ins-list">' +
      '<div class="ins-list-h">📋 견적 요청 <span class="cnt">' + reqs.length + '건</span></div>' +
      '<div class="ins-filter">' +
        ['ALL', '진행', '접수', '발송', '회신 대기', '견적 도착', '비교 완료'].map(function (f) {
          return '<button type="button" class="ins-fchip' + (S.filter === f ? ' is-on' : '') + '" data-insfilter="' + esc(f) + '">' + (f === 'ALL' ? '전체' : f) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="ins-items">';
    if (!list.length) {
      html += '<div class="ins-empty">' + (reqs.length ? '이 상태의 요청이 없습니다.' : '아직 견적 요청이 없습니다.<br>오른쪽 위 <b>＋ 새 견적 요청</b>으로 물류센터를 등록하세요.') + '</div>';
    } else {
      list.forEach(function (r) {
        var st = stageOf(r), t = targets(r).length, q = targets(r).filter(function (i) { return i.v && Object.keys(i.v).length; }).length;
        html += '<button type="button" class="ins-item' + (cur && cur.id === r.id ? ' is-on' : '') + '" data-insreq="' + esc(r.id) + '">' +
          '<span class="nm">' + esc(r.asset && r.asset.name || '(물건명 없음)') + '<span class="ins-chip s' + st + '">' + STAGES[st] + '</span></span>' +
          '<span class="mt"><span>' + esc(r.coverage === '둘 다' ? '화재+종합' : (r.coverage || '')) + '</span>' +
            (r.dueDate ? '<span>회신 ' + esc(r.dueDate) + '</span>' : '') +
            (t ? '<span>대상 ' + t + ' · 견적 ' + q + '</span>' : '<span>담당자 미지정</span>') + '</span>' +
          '<span class="bar"><i style="width:' + pct(r) + '%"></i></span>' +
        '</button>';
      });
    }
    html += '</div></div>';

    /* 상세 */
    html += '<div class="ins-detail" id="insDetail">' + (cur ? detailHtml(cur) : emptyDetail()) + '</div>';
    html += '</div>';
    body.innerHTML = html;
  }

  function emptyDetail() {
    return '<div class="ins-empty" style="padding:60px 20px">' +
      '<b>새 견적 요청</b>을 눌러 물류센터를 등록하세요.<br>' +
      '① 목적물·보험가액 → ② 요청할 보험사 선택 → ③ 초안·첨부서류 → ④ 견적 입력·비교 → ⑤ 상태' +
      '</div>';
  }

  function detailHtml(req) {
    var st = stageOf(req);
    var h = '';
    h += '<div class="ins-det-h">' +
      '<h3>' + esc(req.asset && req.asset.name || '(물건명 없음)') + '</h3>' +
      '<span class="ins-chip s' + st + '">' + STAGES[st] + '</span>' +
      '<span class="ins-muted">' + esc(req.id) + '</span>' +
      '<span class="act">' +
        '<button type="button" class="ins-btn sm" data-ins="dup" data-id="' + esc(req.id) + '" title="이 요청을 복사해 새 요청을 만듭니다">복사</button>' +
        '<button type="button" class="ins-btn sm danger" data-ins="del" data-id="' + esc(req.id) + '">삭제</button>' +
      '</span>' +
    '</div>';

    /* 스텝 */
    h += '<div class="ins-stepper">';
    STAGES.forEach(function (s, i) {
      h += '<div class="ins-step' + (i < st ? ' is-done' : '') + (i === st ? ' is-on' : '') + '">' +
        '<b>' + (i + 1) + '. ' + s + '</b><span>' + STAGE_HINT[i] + '</span></div>';
    });
    h += '</div>';

    h += '<div class="ins-body">';

    /* ① 요청 접수 */
    h += '<div class="ins-sec">' +
      '<div class="ins-sec-h"><span class="no">1</span><h4>요청 접수 — 목적물·보험가액</h4>' +
        '<span class="hint">여기 입력한 값이 견적 요청 초안과 비교표에 그대로 들어갑니다</span></div>' +
      '<div class="ins-grid">' +
        fText('물건명', 'asset.name', req.asset.name, '예: 이천 덕평 물류센터') +
        fText('소재지', 'asset.address', req.asset.address, '도로명 주소') +
        fText('연면적', 'asset.area', req.asset.area, '㎡') +
        fSelect('용도', 'asset.useType', req.asset.useType, ['창고', '물류센터', '냉동·냉장', '상온+냉동 혼합', '기타']) +
        fText('건물 구조·지붕', 'asset.structure', req.asset.structure, '예: 철골조·판넬(불연)') +
        fSelect('담보 구분', 'coverage', req.coverage, ['종합', '화재', '둘 다'], '화재=화재보험 단독 · 종합=재산종합·패키지') +
      '</div>' +
      '<div style="margin:8px 0 4px;font-size:11px;font-weight:750;color:var(--muted)">소방시설<b style="font-weight:600"> — 스프링클러·방화구획 여부가 보험료와 인수 판단을 좌우합니다</b></div>' +
      '<div style="display:flex;gap:12px;flex-wrap:wrap">' +
        FIRE_FEATS.map(function (f) {
          return '<label class="ins-checkbox"><input type="checkbox" data-insfeat="' + esc(f) + '"' + (req.feats && req.feats[f] ? ' checked' : '') + '>' + esc(f) + '</label>';
        }).join('') +
      '</div>' +
      '<div class="ins-grid" style="margin-top:10px">' +
        fMoney('건물 재조달가액', 'values.building', req.values.building) +
        fMoney('부속시설(옹벽·포장)', 'values.annex', req.values.annex) +
        fMoney('기계·집기·비품', 'values.machine', req.values.machine) +
        fMoney('시설·개량비', 'values.facility', req.values.facility) +
        fMoney('재고(자사)', 'values.ownStock', req.values.ownStock) +
        fSelect('화주 재고', 'values.tenantStockIncluded', req.values.tenantStockIncluded, ['미포함', '포함', '별도']) +
        fMoney('화주 재고 금액', 'values.tenantStock', req.values.tenantStock) +
        fText('재조달가액 산정 근거', 'values.basis', req.values.basis, '감정평가 / 원가법 / 보험사 산정') +
      '</div>' +
      '<div class="ins-grid" style="margin-top:8px">' +
        '<div class="ins-f"><label>보험가액 합계 <span class="u">(자동)</span></label><input class="ins-inp" readonly value="' + esc(sumValues(req.values) ? won(sumValues(req.values)) + '원' : '') + '"></div>' +
        fDate('보험기간 시작', 'period.from', req.period.from) +
        fDate('보험기간 종료', 'period.to', req.period.to) +
        fDate('견적 회신 기한', 'dueDate', req.dueDate) +
      '</div>' +
      '<div class="ins-grid" style="margin-top:8px">' +
        fText('요청자 성명', 'requester.name', req.requester.name, '초안 서명에 들어갑니다') +
        fText('소속', 'requester.org', req.requester.org, '') +
        fText('연락처', 'requester.phone', req.requester.phone, '') +
        fText('이메일', 'requester.email', req.requester.email, '') +
      '</div>' +
      '<div class="ins-f wide" style="margin-top:8px"><label>참고 사항 <span class="u">(위험물·냉동설비 연식·화주 특이사항)</span></label>' +
        '<textarea class="ins-ta" data-b="notes" rows="2">' + esc(req.notes) + '</textarea></div>' +
    '</div>';

    /* ② 담당자 매칭 */
    h += '<div class="ins-sec">' +
      '<div class="ins-sec-h"><span class="no">2</span><h4>담당자 매칭 — 보험사 선택</h4>' +
        '<span class="hint">주소가 비어 있으면 명부에 먼저 넣어야 초안에 수신자가 생깁니다</span>' +
        '<span class="act"><button type="button" class="ins-btn sm" data-instag="roster">🏢 명부 열기</button></span></div>' +
      '<div style="overflow:auto"><table class="ins-table"><thead><tr>' +
        '<th style="width:38px">대상</th><th>보험사</th><th>담당자</th><th>이메일</th><th>기업성 위탁</th><th>진행 상태</th><th>작업</th>' +
      '</tr></thead><tbody>';
    req.insurers.forEach(function (ins, idx) {
      var c = contactOf(ins.name);
      var noMail = !c.email;
      h += '<tr class="' + (ins.target ? '' : 'is-off') + '">' +
        '<td class="c"><input type="checkbox" data-instarget="' + idx + '"' + (ins.target ? ' checked' : '') + '></td>' +
        '<td><span class="who">' + esc(ins.name) + '</span></td>' +
        '<td>' + (c.name ? esc(c.name) + (c.dept ? '<div class="sub">' + esc(c.dept) + '</div>' : '') : '<span class="sub">명부에 없음</span>') + '</td>' +
        '<td>' + (c.email ? '<span class="sub">' + esc(maskEmail(c.email)) + '</span>' : '<span class="ins-chip warn">주소 없음</span>') + '</td>' +
        '<td class="c sub">' + esc(c.scope || '미확인') + '</td>' +
        '<td class="c"><select data-insstatus="' + idx + '">' +
          ['미요청', '초안 작성', '발송', '회신 대기', '견적 도착'].map(function (o) {
            return '<option' + (ins.status === o ? ' selected' : '') + '>' + o + '</option>';
          }).join('') + '</select></td>' +
        '<td class="act-cell c">' +
          (ins.target ? '<button type="button" class="ins-btn sm" data-insdraft="' + idx + '">초안</button> ' : '') +
          (ins.target && noMail ? '<span class="ins-chip gray" title="명부에 이메일이 없습니다">메일 없음</span>' : '') +
        '</td>' +
      '</tr>';
    });
    h += '</tbody></table></div>' +
      '<div class="ins-muted" style="margin-top:6px">선택한 보험사만 초안·비교 대상입니다. 주소는 <b>🏢 보험사 담당자 명부</b>에서 입력합니다(비어 있는 것이 정상이며, 확인한 주소만 넣습니다).</div>' +
    '</div>';

    /* ③ 초안 */
    var draftIns = targets(req);
    h += '<div class="ins-sec">' +
      '<div class="ins-sec-h"><span class="no">3</span><h4>견적 요청 초안 · 첨부서류</h4>' +
        '<span class="hint">메일 본문을 복사하거나 .txt로 내려받아 보냅니다 (이 화면은 발송하지 않습니다)</span>' +
        (draftIns.length ? '<span class="act"><button type="button" class="ins-btn sm" data-ins="alltxt">전체 초안 .txt</button></span>' : '') +
      '</div>';
    if (!draftIns.length) {
      h += '<div class="ins-muted">②에서 요청할 보험사를 선택하면 초안이 만들어집니다.</div>';
    } else {
      h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">' +
        draftIns.map(function (ins, i) {
          var on = S.openQuote['draft:' + ins.name];
          return '<button type="button" class="ins-btn sm' + (on ? ' primary' : '') + '" data-insdraft="' + req.insurers.indexOf(ins) + '">' + esc(ins.name) + ' 초안</button>';
        }).join('') + '</div>';
      draftIns.forEach(function (ins) {
        if (!S.openQuote['draft:' + ins.name]) return;
        var d = draftFor(req, ins), c = contactOf(ins.name);
        h += '<div class="ins-quote">' +
          '<div class="qh"><b>' + esc(ins.name) + '</b>' +
            (c.email ? '<span class="ins-muted">→ ' + esc(maskEmail(c.email)) + '</span>' : '<span class="ins-chip warn">명부에 주소 없음</span>') +
            '<span class="act">' +
              '<button type="button" class="ins-btn sm" data-inscopy="' + req.insurers.indexOf(ins) + '">📋 본문 복사</button>' +
              '<button type="button" class="ins-btn sm" data-instxt="' + req.insurers.indexOf(ins) + '">⬇ .txt</button>' +
              (isAdmin() && c.email ? '<button type="button" class="ins-btn sm" data-insmailto="' + req.insurers.indexOf(ins) + '" title="메일 앱이 열릴 뿐, 이 화면에서 발송되지 않습니다">✉️ 메일 앱에서 열기</button>' : '') +
            '</span></div>' +
          '<div class="ins-draft"><span class="subj">' + esc(d.subject) + '</span>' + esc(d.body) + '</div>' +
        '</div>';
      });
      h += '<div class="ins-muted" style="margin-top:6px">‘✉️ 메일 앱에서 열기’는 메일 작성 창만 엽니다. 발송 버튼은 준오 님이 직접 누릅니다.</div>';
    }

    h += '<div style="margin:10px 0 4px;font-size:11.4px;font-weight:750;color:var(--muted)">첨부서류 체크리스트</div>' +
      '<div class="ins-docs">' + DOCS.map(function (d) {
        return '<label><input type="checkbox" data-insdoc="' + esc(d) + '"' + (req.docs && req.docs[d] ? ' checked' : '') + '> <span>' + esc(d) + '</span></label>';
      }).join('') + '</div>' +
      '<div style="margin-top:8px">' +
        '<button type="button" class="ins-btn sm" data-ins="sentall">📨 선택 보험사 전원 ‘발송’으로 기록</button>' +
        '<span class="ins-muted" style="margin-left:8px">실제 메일을 보낸 뒤 누르는 상태 기록입니다. 이 버튼은 메일을 보내지 않습니다.</span>' +
      '</div>' +
    '</div>';

    /* ④ 회수·비교 */
    h += '<div class="ins-sec">' +
      '<div class="ins-sec-h"><span class="no">4</span><h4>회수·비교 — 받은 견적 입력</h4>' +
        '<span class="hint">보험사별로 받은 값만 입력합니다. 빈 칸은 비교표에 ‘-’로 남습니다</span>' +
        '<span class="act"><button type="button" class="ins-btn sm" data-ins="cmp">📐 비교표 열기</button>' +
        '<button type="button" class="ins-btn sm" data-insxlsx="1">⬇ 비교표 XLSX</button></span></div>';
    if (!targets(req).length) {
      h += '<div class="ins-muted">②에서 보험사를 선택하면 견적 입력칸이 열립니다.</div>';
    } else {
      targets(req).forEach(function (ins) {
        var idx = req.insurers.indexOf(ins);
        var filled = ins.v && Object.keys(ins.v).length;
        var open = S.openQuote['q:' + ins.name];
        h += '<div class="ins-quote">' +
          '<div class="qh"><b>' + esc(ins.name) + '</b>' +
            (filled ? '<span class="ins-chip s3">입력 ' + Object.keys(ins.v).length + '항목</span>' : '<span class="ins-chip gray">견적 미입력</span>') +
            '<span class="act"><button type="button" class="ins-btn sm" data-insq="' + idx + '">' + (open ? '접기' : '견적 입력') + '</button></span></div>';
        if (open) {
          h += '<div class="ins-grid">';
          QUOTE_FIELDS.forEach(function (f) {
            h += qField(idx, f[0], f[1], f[2], ins.v ? ins.v[f[0]] : '');
          });
          h += '</div>';
          h += '<div style="margin:8px 0 3px;font-size:11px;font-weight:750;color:var(--muted)">담보별 가입·한도 (가입 / 미가입 · 한도)</div><div class="ins-grid">';
          QUOTE_COVERS.forEach(function (cv) {
            h += qField(idx, cv, 'text', '예: 가입 345억 / 미가입', ins.v ? ins.v[cv] : '');
          });
          h += '</div>';
        }
        h += '</div>';
      });
      h += '<div style="margin-top:8px">' +
        '<button type="button" class="ins-btn primary sm" data-ins="done">✅ 비교 완료로 표시</button>' +
        (req.comparedAt ? '<span class="ins-muted" style="margin-left:8px">' + esc(req.comparedAt) + ' 비교 완료</span>' : '') +
      '</div>';
    }
    h += '</div>';

    /* ⑤ 상태 */
    h += '<div class="ins-sec">' +
      '<div class="ins-sec-h"><span class="no">5</span><h4>상태 관리</h4><span class="hint">요청 → 발송 → 회신 대기 → 견적 도착 → 비교 완료</span></div>' +
      '<div class="ins-kpi">' +
        '<div><b>' + targets(req).length + '</b>대상 보험사</div>' +
        '<div><b>' + targets(req).filter(function (i) { return i.sentAt; }).length + '</b>발송 기록</div>' +
        '<div><b>' + targets(req).filter(function (i) { return i.v && Object.keys(i.v).length; }).length + '</b>견적 도착</div>' +
        '<div><b>' + (req.dueDate || '-') + '</b>회신 기한</div>' +
      '</div>' +
      '<div class="ins-hist">' + (req.history || []).slice(0, 12).map(function (x) {
        return '<div><span class="t">' + esc(x.at) + '</span><span>' + esc(x.text) + '</span></div>';
      }).join('') + '</div>' +
    '</div>';

    h += '</div>';
    return h;
  }

  function fText(label, path, val, ph) {
    return '<div class="ins-f"><label>' + esc(label) + '</label><input class="ins-inp" type="text" data-b="' + path + '" value="' + esc(val) + '" placeholder="' + esc(ph || '') + '"></div>';
  }
  function fMoney(label, path, val) {
    return '<div class="ins-f"><label>' + esc(label) + ' <span class="u">원</span></label><input class="ins-inp" type="text" inputmode="numeric" data-b="' + path + '" value="' + esc(val) + '" placeholder="예: 30000000000"><span class="ins-muted" style="font-size:10.4px">' + (eok(val) ? eok(val) + '원' : '') + '</span></div>';
  }
  function fDate(label, path, val) {
    return '<div class="ins-f"><label>' + esc(label) + '</label><input class="ins-inp" type="date" data-b="' + path + '" value="' + esc(val) + '"></div>';
  }
  function fSelect(label, path, val, opts, hint) {
    return '<div class="ins-f"><label>' + esc(label) + (hint ? ' <span class="u">' + esc(hint) + '</span>' : '') + '</label><select class="ins-sel" data-b="' + path + '">' +
      opts.map(function (o) { return '<option value="' + esc(o) + '"' + (String(val) === String(o) ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') +
      '</select></div>';
  }
  function qField(idx, label, kind, ph, val) {
    var id = 'data-q="' + idx + '|' + esc(label) + '"';
    if (kind === 'select' && Array.isArray(ph)) {
      return '<div class="ins-f"><label>' + esc(label) + '</label><select class="ins-sel" ' + id + '>' +
        ['',].concat(ph).map(function (o) { return '<option value="' + esc(o) + '"' + (String(val) === String(o) ? ' selected' : '') + '>' + (o || '(선택)') + '</option>'; }).join('') +
        '</select></div>';
    }
    return '<div class="ins-f"><label>' + esc(label) + '</label><input class="ins-inp" type="' + (kind === 'date' ? 'date' : 'text') + '" ' + id + ' value="' + esc(val) + '" placeholder="' + esc(ph || '') + '"></div>';
  }

  /* ── 명부 ── */
  function renderRoster(body) {
    var names = INSURERS.slice();
    Object.keys(S.doc.contacts).forEach(function (k) { if (names.indexOf(k) < 0) names.push(k); });
    var filled = names.filter(function (n) { return contactOf(n).email; }).length;
    var h = '';
    h += '<div class="ins-note gray"><b>담당자 명부</b> — 보험사별 기업성(화재·종합) 담당자 연락처입니다. <b>지금은 비어 있는 것이 맞습니다.</b> ' +
      '준오 님이 확인한 주소만 넣어 주세요. 주소·이름은 관리자에게만 그대로 보이고, 다른 계정에는 가려집니다. ' +
      '엑셀(<b>02_취급 보험사 목록</b> 시트)에 채운 뒤 CSV로 붙여넣어도 됩니다.</div>';

    h += '<div class="ins-roster">' +
      '<div class="hd"><b>🏢 보험사 담당자 명부</b><span class="ins-muted">등록 ' + filled + ' / ' + names.length + '개사</span>' +
        '<span class="act">' +
          '<button type="button" class="ins-btn sm" data-ins="paste">📋 CSV 붙여넣기</button>' +
          '<button type="button" class="ins-btn sm" data-ins="rostercsv">⬇ CSV 내려받기</button>' +
          '<button type="button" class="ins-btn sm" data-ins="addr">＋ 보험사 추가</button>' +
        '</span></div>' +
      '<div style="overflow:auto"><table class="ins-rost"><thead><tr>' +
        '<th style="width:150px">보험사</th><th style="width:96px">담당자명</th><th style="width:110px">부서·직책</th>' +
        '<th style="width:210px">이메일</th><th style="width:130px">전화</th>' +
        '<th style="width:104px">기업성 위탁</th><th style="width:150px">비고</th><th style="width:88px">최종 확인</th>' +
      '</tr></thead><tbody>';
    names.forEach(function (n) {
      var c = contactOf(n);
      var cls = c.email ? 'ok' : 'missing';
      h += '<tr class="' + cls + '">' +
        '<td class="nm">' + esc(n) + '</td>' +
        '<td><input type="text" data-cn="' + esc(n) + '" data-cf="name" value="' + esc(c.name) + '" placeholder=""></td>' +
        '<td><input type="text" data-cn="' + esc(n) + '" data-cf="dept" value="' + esc(c.dept) + '" placeholder=""></td>' +
        '<td><input type="text" data-cn="' + esc(n) + '" data-cf="email" value="' + esc(isAdmin() ? c.email : maskEmail(c.email)) + '" placeholder="name@insurer.co.kr"></td>' +
        '<td><input type="text" data-cn="' + esc(n) + '" data-cf="phone" value="' + esc(c.phone) + '" placeholder=""></td>' +
        '<td><select data-cn="' + esc(n) + '" data-cf="scope">' +
          ['미확인', '기업성 가능', '기업성 불가', '본사 협의'].map(function (o) { return '<option' + (c.scope === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') +
        '</select></td>' +
        '<td><input type="text" data-cn="' + esc(n) + '" data-cf="note" value="' + esc(c.note) + '" placeholder=""></td>' +
        '<td class="c ins-muted" style="font-size:10.4px">' + esc((c.email || c.name || c.phone) ? (c.at || '') : '') + '</td>' +
      '</tr>';
    });
    h += '</tbody></table></div></div>';
    h += '<div class="ins-muted" style="margin-top:8px">CSV 형식: <code>보험사,담당자명,부서·직책,이메일,전화,기업성 위탁,비고</code> — 엑셀에서 이 순서로 복사해 붙여넣으면 됩니다. 기존 보험사는 덮어쓰고, 새 이름은 추가합니다.</div>';
    body.innerHTML = h;
  }

  /* ── 비교표 ── */
  function cmpInsurers(req) {
    var t = targets(req).filter(function (i) { return i.v && Object.keys(i.v).length; });
    if (!t.length) return targets(req).slice(0, 5);
    return t.slice(0, 5);
  }
  function renderCmp(body) {
    var req = current();
    if (!req) { body.innerHTML = emptyDetail(); return; }
    var list = cmpInsurers(req);
    var base = baseVals(req);
    var h = '';
    h += '<div class="ins-note gray">받은 견적을 <b>03 시트(v2)와 같은 항목·순서</b>로 나란히 놓습니다. 값이 없는 칸은 ‘-’이고, 요청 정보(목적물·보험가액)는 견적이 없어도 채워집니다. ' +
      '<b>⬇ XLSX</b>로 내려받으면 엑셀에서 그대로 이어서 쓸 수 있습니다.</div>';
    h += '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px">' +
      '<select class="ins-sel" id="insCmpSel" style="max-width:340px">' + S.doc.requests.map(function (r) {
        return '<option value="' + esc(r.id) + '"' + (r.id === req.id ? ' selected' : '') + '>' + esc((r.asset && r.asset.name) || '(물건명 없음)') + '</option>';
      }).join('') + '</select>' +
      '<span class="ins-muted">비교 대상 ' + list.length + '개사</span>' +
      '<span style="margin-left:auto"><button type="button" class="ins-btn primary sm" data-insxlsx="1">⬇ 비교표 XLSX</button></span>' +
    '</div>';
    if (!list.length) {
      h += '<div class="ins-muted">②에서 보험사를 선택하면 비교표가 만들어집니다.</div>';
      body.innerHTML = h; return;
    }
    h += '<div class="ins-cmp-wrap"><table class="ins-cmp"><thead><tr><th style="min-width:190px">항목</th><th style="width:56px">트랙</th>' +
      list.map(function (i) { return '<th>' + esc(i.name) + '<div style="font-weight:600;color:#64748b">' + (i.status || '') + '</div></th>'; }).join('') +
      '</tr></thead><tbody>';
    var lastGroup = '';
    ROWS.forEach(function (row, n) {
      var track = row[0], group = row[1], item = row[2], unit = row[3];
      var vals = list.map(function (i) { return valFor(req, i, item, base); });
      /* 요청 정보도 견적도 없는 행은 표에서 뺀다(빈 항목 69줄을 다 보여주지 않는다) */
      if (!vals.some(function (v) { return v; }) && !base[item]) return;
      if (group !== lastGroup) {
        h += '<tr><td class="grp" colspan="' + (2 + list.length) + '">' + esc(group) + '</td></tr>';
        lastGroup = group;
      }
      h += '<tr><td class="item">' + esc(item) + '</td><td class="track">' + esc(track) + '</td>' +
        vals.map(function (v) { return '<td class="num' + (v ? '' : ' empty') + '">' + (v ? esc(displayVal(v, unit)) : '-') + '</td>'; }).join('') + '</tr>';
    });
    h += '</tbody></table></div>';
    h += '<div class="ins-muted" style="margin-top:6px">단위 — 금액은 원, 보험료율은 ‰(1,000분율), 보상기간은 개월. 항목별 산정 기준·면책은 엑셀 v2의 03·05 시트와 같습니다.</div>';
    body.innerHTML = h;
    var selEl = $('#insCmpSel');
    if (selEl) selEl.addEventListener('change', function () { S.sel = selEl.value; render(); });
  }

  /* ───────────────────────────── 동작 ───────────────────────────── */
  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var host = $('#insuranceView');

    var tab = t.closest('[data-instab]');
    if (tab && host.contains(tab)) { S.tab = tab.getAttribute('data-instab'); render(); return; }

    var tag = t.closest('[data-instag]');
    if (tag) { S.tab = tag.getAttribute('data-instag'); render(); return; }

    var fc = t.closest('[data-insfilter]');
    if (fc) { S.filter = fc.getAttribute('data-insfilter'); renderReq($('#insBody')); return; }

    var ri = t.closest('[data-insreq]');
    if (ri) { S.sel = ri.getAttribute('data-insreq'); render(); return; }

    var act = t.closest('[data-ins]');
    if (act) { action(act.getAttribute('data-ins'), act.getAttribute('data-id'), act); return; }

    var idx;
    idx = t.closest('[data-insdraft]');
    if (idx) { openDraft(Number(idx.getAttribute('data-insdraft'))); return; }
    idx = t.closest('[data-inscopy]');
    if (idx) { copyDraft(Number(idx.getAttribute('data-inscopy')), 'body'); return; }
    idx = t.closest('[data-instxt]');
    if (idx) { copyDraft(Number(idx.getAttribute('data-instxt')), 'txt'); return; }
    idx = t.closest('[data-insmailto]');
    if (idx) { mailtoDraft(Number(idx.getAttribute('data-insmailto'))); return; }
    idx = t.closest('[data-insq]');
    if (idx) {
      var req = current(), ins = req && req.insurers[Number(idx.getAttribute('data-insq'))];
      if (ins) { S.openQuote['q:' + ins.name] = !S.openQuote['q:' + ins.name]; render(); }
      return;
    }
    var xl = t.closest('[data-insxlsx]');
    if (xl) { exportXlsx(); return; }
  }

  function onInput(e) {
    var t = e.target;
    if (!t || !S.doc) return;
    var req = current();

    if (t.hasAttribute('data-b') && req) {
      setPath(req, t.getAttribute('data-b'), t.value);
      if (t.closest('.ins-grid')) {
        /* 입력 중에는 다시 그리지 않아 커서를 잃지 않게 — 저장만 예약 */
      }
      saveSoon();
      return;
    }
    var q = t.getAttribute('data-q');
    if (q && req) {
      var parts = q.split('|'), idx = Number(parts[0]), item = parts.slice(1).join('|');
      var ins = req.insurers[idx];
      if (ins) {
        ins.v = ins.v || {};
        if (t.value) ins.v[item] = t.value; else delete ins.v[item];
        if (t.value && (ins.status === '미요청' || ins.status === '초안 작성')) ins.status = '견적 도착';
        saveSoon();
      }
      return;
    }
    var cn = t.getAttribute('data-cn');
    if (cn) {
      var cf = t.getAttribute('data-cf');
      S.doc.contacts[cn] = S.doc.contacts[cn] || {};
      if (cf === 'email' && !isAdmin()) return;  /* 가린 값을 저장하지 않는다 */
      S.doc.contacts[cn][cf] = t.value;
      S.doc.contacts[cn].at = today();
      saveSoon();
    }
  }

  function onChange(e) {
    var t = e.target;
    if (!t || !S.doc) return;
    var req = current();

    var tg = t.getAttribute('data-instarget');
    if (tg && req) {
      var ins = req.insurers[Number(tg)];
      if (ins) {
        ins.target = !!t.checked;
        if (ins.target && ins.status === '미요청') ins.status = '초안 작성';
        log(req, ins.name + (ins.target ? ' 대상 포함' : ' 대상 제외'));
        save(); render();
      }
      return;
    }
    var st = t.getAttribute('data-insstatus');
    if (st && req) {
      var i2 = req.insurers[Number(st)];
      if (i2) { i2.status = t.value; if (t.value === '발송' && !i2.sentAt) i2.sentAt = today(); save(); render(); }
      return;
    }
    var ft = t.getAttribute('data-insfeat');
    if (ft && req) { req.feats = req.feats || {}; req.feats[ft] = !!t.checked; save(); return; }
    var dc = t.getAttribute('data-insdoc');
    if (dc && req) { req.docs = req.docs || {}; req.docs[dc] = !!t.checked; save(); return; }

    if (t.hasAttribute('data-b') && req) { setPath(req, t.getAttribute('data-b'), t.value); save(); render(); return; }
    if (t.getAttribute('data-cn')) {
      save();
      if (t.getAttribute('data-cf') === 'email') render();
      return;
    }
    if (t.id === 'insImport') { importJson(t); }
  }

  function action(name, id, el) {
    var req = current();
    if (name === 'new') {
      var r = blankRequest();
      S.doc.requests.unshift(r);
      S.sel = r.id; S.tab = 'req';
      save(); render();
      setTimeout(function () { var f = $('[data-b="asset.name"]'); if (f) f.focus(); }, 30);
      return;
    }
    if (name === 'dup' && req) {
      var cp = JSON.parse(JSON.stringify(req));
      cp.id = uid('INS'); cp.createdAt = nowText(); cp.comparedAt = '';
      cp.history = []; log(cp, '요청 복사(' + req.asset.name + '에서)');
      cp.insurers.forEach(function (i) { i.sentAt = ''; i.status = i.target ? '초안 작성' : '미요청'; });
      S.doc.requests.unshift(cp); S.sel = cp.id; save(); render();
      toast('요청을 복사했습니다. 견적 입력값은 지웠습니다.');
      return;
    }
    if (name === 'del' && req) {
      if (!window.confirm('“' + (req.asset.name || '이 요청') + '”을 삭제할까요? 되돌릴 수 없습니다.')) return;
      S.doc.requests = S.doc.requests.filter(function (x) { return x.id !== req.id; });
      S.sel = S.doc.requests[0] ? S.doc.requests[0].id : null;
      save(); render();
      return;
    }
    if (name === 'sentall' && req) {
      var n = 0;
      targets(req).forEach(function (i) { if (!i.sentAt) { i.sentAt = today(); n++; } i.status = '회신 대기'; });
      log(req, '발송 기록 — ' + n + '개사 (실제 발송은 메일 앱에서)');
      save(); render();
      toast(n + '개사를 회신 대기로 표시했습니다. 메일은 보내지 않았습니다.');
      return;
    }
    if (name === 'done' && req) {
      req.comparedAt = nowText();
      log(req, '비교 완료');
      save(); render();
      return;
    }
    if (name === 'cmp') { S.tab = 'cmp'; render(); return; }
    if (name === 'backup') {
      var blob = JSON.stringify(S.doc, null, 1);
      download('보험견적_백업_' + today() + '.json', blob);
      return;
    }
    if (name === 'paste') { pasteCsv(); return; }
    if (name === 'rostercsv') { exportRosterCsv(); return; }
    if (name === 'addr') {
      var nm = window.prompt('추가할 보험사 이름', '');
      if (!nm) return;
      S.doc.contacts[nm.trim()] = contactOf(nm.trim());
      save(); render();
      return;
    }
    if (name === 'alltxt') {
      var parts = [];
      targets(req).forEach(function (ins) {
        var d = draftFor(req, ins);
        parts.push('===== ' + ins.name + ' =====\n제목: ' + d.subject + '\n\n' + d.body);
      });
      download('보험견적요청_초안_' + safeName(req.asset.name) + '_' + today() + '.txt', parts.join('\n\n\n'));
      return;
    }
  }

  function openDraft(idx) {
    var req = current(); if (!req) return;
    var ins = req.insurers[idx]; if (!ins) return;
    var key = 'draft:' + ins.name;
    S.openQuote[key] = !S.openQuote[key];
    if (S.openQuote[key]) {
      if (ins.status === '미요청') ins.status = '초안 작성';
      log(req, ins.name + ' 초안 생성');
    }
    save(); render();
    setTimeout(function () {
      var el = $('.ins-draft');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 40);
  }

  function copyDraft(idx, mode) {
    var req = current(); if (!req) return;
    var ins = req.insurers[idx]; if (!ins) return;
    var d = draftFor(req, ins);
    if (mode === 'txt') {
      download('보험견적요청_' + ins.name + '_' + safeName(req.asset.name) + '.txt', '제목: ' + d.subject + '\n\n' + d.body);
      return;
    }
    var txt = '제목: ' + d.subject + '\n\n' + d.body;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () {
        toast(ins.name + ' 초안을 복사했습니다.');
        if (ins.status === '미요청') ins.status = '초안 작성';
        save(); render();
      }).catch(function () { window.prompt('복사할 내용', txt); });
    } else window.prompt('복사할 내용', txt);
  }

  function mailtoDraft(idx) {
    var req = current(); if (!req) return;
    var ins = req.insurers[idx]; if (!ins) return;
    var c = contactOf(ins.name);
    var d = draftFor(req, ins);
    if (!c.email) { toast('명부에 이메일이 없습니다. ②에서 주소를 먼저 넣어 주세요.', true); return; }
    var url = 'mailto:' + encodeURIComponent(c.email) + '?subject=' + encodeURIComponent(d.subject) + '&body=' + encodeURIComponent(d.body);
    if (url.length > 7000) { toast('본문이 길어 메일 앱으로 넘기지 못했습니다. 본문 복사를 써 주세요.', true); return; }
    try { window.open(url, '_blank'); } catch (e) { /* noop */ }
    toast('메일 작성 창을 열었습니다. 발송은 직접 눌러 주세요.');
  }

  function download(name, text) {
    try {
      var blob = new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    } catch (e) { toast('내려받기에 실패했습니다.', true); }
  }

  function exportRosterCsv() {
    var names = INSURERS.slice();
    Object.keys(S.doc.contacts).forEach(function (k) { if (names.indexOf(k) < 0) names.push(k); });
    var rows = ['보험사,담당자명,부서·직책,이메일,전화,기업성 위탁,비고'];
    names.forEach(function (n) {
      var c = contactOf(n);
      rows.push([n, c.name, c.dept, c.email, c.phone, c.scope, c.note].map(function (x) {
        return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"';
      }).join(','));
    });
    download('보험사_담당자_명부_' + today() + '.csv', rows.join('\n'));
  }

  function pasteCsv() {
    var txt = window.prompt('CSV를 붙여넣으세요.\n형식: 보험사,담당자명,부서·직책,이메일,전화,기업성 위탁,비고\n(첫 줄이 머리글이면 자동으로 건너뜁니다)', '');
    if (!txt) return;
    var lines = txt.split(/\r?\n/).filter(function (l) { return l.trim(); });
    var n = 0;
    lines.forEach(function (l, i) {
      var cells = parseCsvLine(l);
      if (i === 0 && /보험사/.test(cells[0])) return;
      var name = String(cells[0] || '').trim();
      if (!name) return;
      S.doc.contacts[name] = {
        name: String(cells[1] || '').trim(), dept: String(cells[2] || '').trim(),
        email: String(cells[3] || '').trim(), phone: String(cells[4] || '').trim(),
        scope: String(cells[5] || '미확인').trim() || '미확인', note: String(cells[6] || '').trim(),
        at: today()
      };
      n++;
    });
    save();
    render();
    toast(n + '개사 명부를 반영했습니다.');
  }
  function parseCsvLine(l) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < l.length; i++) {
      var ch = l[i];
      if (q) {
        if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') q = false;
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',' || ch === '\t') { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }

  function importJson(input) {
    var f = input.files && input.files[0];
    if (!f) return;
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var j = JSON.parse(String(fr.result || '{}'));
        if (!j || !Array.isArray(j.requests)) throw new Error('형식');
        if (!window.confirm('백업 파일의 요청 ' + j.requests.length + '건으로 현재 데이터를 바꿀까요?')) return;
        S.doc = j;
        S.sel = j.requests[0] ? j.requests[0].id : null;
        save(); render();
        toast('불러왔습니다.');
      } catch (e) { toast('백업 파일을 읽지 못했습니다.', true); }
    };
    fr.readAsText(f);
  }

  /* ── XLSX (v2 03 시트와 같은 구조) ── */
  function exportXlsx() {
    var req = current();
    if (!req) { toast('요청을 먼저 선택해 주세요.', true); return; }
    var X = window.XLSX;
    if (!X || !X.utils) { toast('엑셀 모듈을 아직 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.', true); return; }
    var list = cmpInsurers(req);
    var base = baseVals(req);
    var aoa = [];
    aoa.push(['물류센터 보험 견적 비교 — ' + (req.asset.name || '')]);
    aoa.push(['요청 ID', req.id, '담보 구분', req.coverage === '둘 다' ? '화재+종합' : req.coverage, '회신 기한', req.dueDate || '']);
    aoa.push(['보험기간', (req.period.from || '') + (req.period.to ? ' ~ ' + req.period.to : ''), '요청자', [req.requester.name, req.requester.org].filter(Boolean).join(' / ')]);
    aoa.push(['※ 출력일 ' + nowText() + ' · 금액 단위 원 · 빈 칸은 견적 미입력']);
    aoa.push([]);
    var head = ['연번', '트랙', '구분', '항목', '단위·입력형식', '보상한도 산정 기준', '자기부담금 기준', '면책·특약 확인'];
    list.forEach(function (i) { head.push(i.name); });
    aoa.push(head);
    ROWS.forEach(function (row, n) {
      var line = [n + 1, row[0], row[1], row[2], row[3], row[4], row[5], row[6]];
      list.forEach(function (i) { line.push(valFor(req, i, row[2], base)); });
      aoa.push(line);
    });
    var ws = X.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 5 }, { wch: 10 }, { wch: 12 }, { wch: 32 }, { wch: 20 }, { wch: 40 }, { wch: 26 }, { wch: 40 }]
      .concat(list.map(function () { return { wch: 22 }; }));
    var wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, ws, '보험 견적 비교');
    X.writeFile(wb, '보험견적비교_' + safeName(req.asset.name) + '_' + today() + '.xlsx');
    log(req, '비교표 XLSX 내려받기');
    save();
  }

  /* ───────────────────────────── 공개 ───────────────────────────── */
  function show() {
    if (!canOpen()) {
      if (window.naiToast) window.naiToast('보험 견적은 사용 제한(관리자·내부) 화면입니다.', true);
      return;
    }
    buildShell();
    var host = $('#insuranceView');
    if (host) host.classList.remove('hidden');
    if (!S.doc) {
      $('#insBody').innerHTML = '<div class="ins-empty">불러오는 중…</div>';
      load().then(function () { save(); render(); });
    } else render();
  }
  function reset() {
    var host = $('#insuranceView');
    if (host) host.innerHTML = '';
    S.built = false; S.doc = null; S.sel = null;
    S.tab = 'req'; S.openQuote = {};
  }

  window.NAI_INSURANCE = { show: show, reset: reset };
})();
