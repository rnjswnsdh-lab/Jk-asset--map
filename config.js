/* =========================================================================
   딜브릿지 (DealBridge) — 설정 파일 · 풀네임 Open AI Deal Bridge (딜브릿지 통합 지도)
   -------------------------------------------------------------------------
   ▶ 카카오맵을 쓰려면 아래 KAKAO_JS_KEY 에 'JavaScript 키'를 넣으세요.
     1) https://developers.kakao.com → 내 애플리케이션 → 앱 선택
     2) [플랫폼] → Web 플랫폼 등록 → 이 앱을 여는 도메인 등록
        (예: file:// 로 열면 도메인 등록이 안 되므로, 아래 README의
         '로컬 서버로 열기' 방법을 쓰거나 호스팅 주소를 등록하세요)
     3) [앱 키] → JavaScript 키 복사 → 아래 따옴표 안에 붙여넣기
   ▶ 키가 비어 있으면 앱은 '미리보기 모드'(좌표 점 지도)로 동작합니다.
     데이터·검색·수정·추가·내보내기는 키 없이도 모두 사용할 수 있습니다.
   ========================================================================= */
window.NAI_MAP_CONFIG = {
  KAKAO_JS_KEY: "38ad693430e19f1395ff6005d6250dce",

  /* 🏞️ 브이월드(VWorld) 오픈API — 연속지적도·용도지역·용도지구 WMS 레이어 (2026-12-13)
     발급: vworld.kr → 오픈API → 인증키 발급(개발키, 6개월·3회 연장). 서비스명 '딜브릿지 (DealBridge)'.
     · 등록 서비스URL https://dealbridge.co.kr — 요청의 domain 파라미터가 등록값과 같아야 합니다.
     · 이 값은 공개 저장소(정적 JS)에 그대로 들어가는 도메인 제한 키입니다. 등록 도메인이 아닌
       곳에서 부르면 domain 파라미터가 달라 호출이 거부됩니다(키 자체는 공개 전제).
     · 호출량 보호·키 은닉이 필요하면 VWORLD_PROXY 에 프록시 주소를 넣으세요 — 비우면
       브라우저가 api.vworld.kr 을 직접 호출합니다. 프록시 예시: docs/VworldProxy.gs */
  VWORLD_KEY: "3A0ED21C-8951-4538-B166-663D3185FB27",
  VWORLD_DOMAIN: "dealbridge.co.kr",
  VWORLD_PROXY: "",

  /* 🗺️ 브이월드 WebGL 3D 지도 (2026-12-19 발급 — 개발키 · 만료 2027-06-19 · 서비스명 '딜브릿지 상업용 부동산 지도')
     발급: vworld.kr → 오픈API → 인증키 발급. 등록 서비스URL https://dealbridge.co.kr.
     · 브이월드 WebGL 3D 지도 API 3.0 은 Cesium 기반(map.vworld.kr/js/webglMapInit.js.do)이라
       MapLibre 스타일 URL 이 없습니다. 3D 진입 시점에만 pilot3d/vworld3d.html iframe 이
       이 키를 apiKey 로 불러옵니다(도메인 제한 키 — 공개 정적 JS 에 들어가는 것은 2D 키와 같은 전제).
     · domain 파라미터에는 스킴을 붙인 https://dealbridge.co.kr 로 보냅니다(스킴이 없으면 VWorld 가
       http:// 스크립트를 내려 https 페이지에서 차단됩니다).
     · 비우면 3D 시범 모드는 기존 MapLibre(OpenFreeMap) 배경으로 동작합니다. */
  VWORLD_3D_KEY: "347468DB-A459-4390-95DE-F07878A2526C",
  VWORLD_3D_DOMAIN: "dealbridge.co.kr",

  /* 데이터 파일 위치 (기본: 같은 폴더의 data/assets.json) */
  DATA_URL: "",

  /* ── 선택 사항: 원격 동기화 ─────────────────────────────────────────────
     Google Apps Script 웹앱 등과 연결하면 수정 내용이 여러 기기에서 공유됩니다.
     비워 두면 브라우저 localStorage 에만 저장됩니다.
     연동 규격은 README.md 의 'syncAdapter 규격'을 참고하세요. */
  SYNC_URL: "https://script.google.com/macros/s/AKfycbz2Kxvr6Mow5LBWLZcCxK1jE-XTWIiVnFxNEBCeoDjAvwOiWAR_419LvLkAepQtqknz/exec",
  SYNC_TOKEN: "",
  SYNC_POLL_SECONDS: 0, // 0 = 자동 새로고침 없음 (예: 30 입력 시 30초마다 pull)

  /* 저장 키 접두어 (같은 브라우저에서 여러 지도를 쓸 때 구분용) */
  STORAGE_PREFIX: "nai-map",

  /* 🏛️ 경·공매 주거·소액 분류 기준 (2026-11-29)
     감정가가 이 값(억원) 미만이면 '주거·소액' 트랙으로 봅니다. 토지 섹터는 제외. 0 이면 소액 규칙을 끕니다.
     시트 assets 에 track 컬럼('residential' | 'commercial')이 생기면 그 값이 항상 우선합니다.
     판별 순서: ① track 컬럼 ② facts '경매트랙' ③ 용도·물건명 키워드(아파트·오피스텔 등) ④ 이 소액 기준 */
  AUCTION_RESI_MAX_EOK: 5,

  /* 🔨 경·공매 대형 ↔ 소액 구분 기준 (2026-12-20 개편)
     감정가 30억원 이상은 기관·법인 검토 대상 '대형 경·공매'로 보고 상업용 모드에 함께 노출합니다.
     감정가 30억원 미만은 개인 투자자는 소액·중소형 경·공매 모드로 봅니다.
     (감정가가 없는 수집분은 최저입찰가·면적으로 보완 판정합니다 — app.js auctionIsLarge 참고) */
  AUCTION_LARGE_MIN_EOK: 30,

  /* 🔨 경·공매 용도 섹터 — 상업용 섹터(멀티패밀리·임대·코리빙 등)와 분리해 경·공매 모드에서만 씁니다 (2026-12-20) */
  AUCTION_SECTORS: {
    apt:        { label: "아파트",          icon: "🏢", color: "#2563eb", short: "아파트" },
    officetel:  { label: "오피스텔",        icon: "🏢", color: "#7c3aed", short: "오피스텔" },
    multi:      { label: "다세대/연립",     icon: "🏘️", color: "#0891b2", short: "다세대" },
    house:      { label: "다가구/단독",     icon: "🏠", color: "#0f766e", short: "단독" },
    shop:       { label: "근린·상가",       icon: "🛍️", color: "#db2777", short: "상가" },
    office:     { label: "오피스",          icon: "🏢", color: "#12a06b", short: "오피스" },
    industrial: { label: "공장·물류·창고",  icon: "🏭", color: "#2f6fed", short: "공장" },
    land:       { label: "토지·임야",       icon: "🏞️", color: "#65a30d", short: "토지" },
    lodging:    { label: "숙박·기타",       icon: "🏨", color: "#d97706", short: "기타" }
  },

  /* 지도 초기 위치 (서울시청) */
  DEFAULT_CENTER: { lat: 37.5665, lng: 126.9780 },
  DEFAULT_LEVEL: 8,

  /* 섹터 정의 — 색상·라벨·아이콘 문자 */
  SECTORS: {
    hotel:      { label: "호텔",       color: "#e5484d", dark: "#b3262c", short: "H" },
    logistics:  { label: "물류센터",   color: "#2f6fed", dark: "#1d4fbe", short: "L" },
    office:     { label: "오피스",     color: "#12a06b", dark: "#0b7a50", short: "O" },
    /* 지식산업센터 — 공장(지식산업센터)·지원시설 집합건물. 청록(틸)색으로 구분 (2026-12-20 신설) */
    kic:        { label: "지식산업센터", icon: "🏭", color: "#0d9488", dark: "#0f766e", short: "K" },
    datacenter: { label: "데이터센터", color: "#8b5cf6", dark: "#6d3fd4", short: "D" },
    /* 5번째 섹터 — 화주·임차수요(사용 물류센터·부족권역·공개 신규수요). 주황색으로 구분 */
    shipper:    { label: "화주 입주 현황", color: "#f97316", dark: "#c2410c", short: "S" },
    /* 6번째 섹터 — 리테일(백화점·아울렛·쇼핑몰·대형마트·상가). 로즈색으로 구분 */
    retail:     { label: "리테일",     color: "#db2777", dark: "#9d174d", short: "R" },
    /* 7번째 섹터 — 멀티패밀리·임대주택·코리빙(공공지원민간임대·뉴스테이·청년주택·기숙사). 청록색으로 구분 */
    living:     { label: "멀티패밀리·임대·코리빙", color: "#0891b2", dark: "#0e7490", short: "M" },
    /* 8번째 섹터 — 토지·개발부지(경·공매 수집분의 핵심 분류). 올리브색으로 구분 */
    land:       { label: "토지·개발부지", icon: "🏞️", color: "#65a30d", dark: "#4d7c0f", short: "T" },
    /* 9번째 섹터 — 시니어 하우징(실버타운·노인복지주택·요양·케어리조트). 브라운으로 구분 (2026-11-24) */
    senior:     { label: "시니어 하우징", icon: "👴", color: "#92400e", dark: "#78350f", short: "S" },
    /* 10번째 섹터 — 골프장(회원제·대중제·비회원제). 진녹색으로 구분 (2026-11-26) */
    golf:       { label: "골프장", icon: "⛳", color: "#166534", dark: "#14532d", short: "G" },
    /* 지도 레이어 — TR 임차의뢰(수요). 자산이 아니라 '수요 핀'이므로 스카이색 */
    tr:         { label: "TR 임차수요", icon: "📋", color: "#0ea5e9", dark: "#0284c7", short: "TR" },
    /* 지도 레이어 — SI 사옥·매입 수요(수요 핀). 보라색으로 구분 (2026-11-27) */
    si:         { label: "SI·사옥 매입수요", icon: "🏢", color: "#7c3aed", dark: "#5b21b6", short: "SI" }
  },

  /* 섹터 그룹 — 물건 지도 섹터 필터를 '실수요자'와 '자산', '화주 입주 현황'으로 분리 (2026-11-27)
     실수요자 = 실제 접수된 신청(TR 임차·SI 매입)만 — 숫자는 접수 건수 그대로(없으면 0)
     화주 입주 현황 = 화주가 실제 사용 중인 물류센터(점유) — '수요'가 아니므로 따로 표시 */
  SECTOR_GROUPS: [
    { key: "demand", label: "🎯 실수요자", hint: "TR 임차·SI 매입 — 접수된 신청만",
      sectors: ["tr", "si"] },
    { key: "asset", label: "🏢 자산", hint: "매각·임대·투자·개발 물건",
      sectors: ["office", "kic", "logistics", "datacenter", "hotel", "retail", "living", "land", "senior", "golf"] },
    { key: "occupy", label: "🏭 화주 입주 현황", hint: "화주가 실제 사용 중인 물류센터(점유)",
      sectors: ["shipper"] }
  ],

  /* 거래 상태 표시 — 일반자산/경·공매와 별개로 '매각중·임대중'을 한눈에 (2026-11-27) */
  TRADE_STATES: {
    sale:  { label: "매각중", color: "#dc2626", icon: "🏷️" },
    lease: { label: "임대중", color: "#0f766e", icon: "🔑" }
  },

  /* 물건 구분 — 🗺️ 물건 지도 상단 토글 (일반 자산 / 경·공매) */
  DEAL_TYPES: {
    all:     { label: "전체", color: "#334155" },
    general: { label: "🏢 일반 자산", color: "#0b2a4a" },
    auction: { label: "🏛️ 경·공매", color: "#b45309" }
  },

  /* 진행상태 그룹 — 배지 색상 */
  STATUS_GROUPS: {
    "운영중":       "#12a06b",
    "운용중":       "#12a06b",   /* 시트에 섞여 들어온 표기 — app.js에서 '운영중'으로 정규화 */
    "개발중":       "#f59e0b",
    "거래진행중":   "#ef4444",
    "거래완료":     "#6b7280",
    /* 2026-12-08 신설 — 계약 체결·잔금 대기 건(거래완료와 구분) */
    "계약체결":     "#d97706",
    /* 2026-12-08 신설 — 타사 참고 IM·벤치마크(완료 건수에서 제외) */
    "참고/벤치마크": "#64748b",
    "만기·매각예정": "#2563eb",
    "매각철회":     "#9ca3af",
    "검토중":       "#a855f7",
    "확인 필요":    "#94a3b8",
    "경·공매":      "#b45309",
    /* 2026-11-24 신설 — 국토부 건축HUB 건축인허가(신축) 수집분. 하늘색으로 구분 */
    "🏗️ 개발 인허가": "#0ea5e9",
    /* 2026-11-24 신설 — 임대(LM) 물건 전용 진행상태 (매각과 구분) */
    "임차인 모집 중": "#0f766e",
    "임대 진행 중":   "#0891b2",
    "임대 완료":      "#6b7280",
    "임대 보류":      "#94a3b8",
    /* TR 임차의뢰(수요) 레이어 */
    "임차수요":       "#0ea5e9",
    /* SI 사옥·매입 수요 레이어 */
    "매입수요":       "#7c3aed"
  },

  /* 목록에 표시할 최대 건수 (검색·필터 결과가 많을 때 성능 보호) */
  LIST_RENDER_LIMIT: 600,

  /* 목록 페이징 단위 — 처음 이 건수만 그리고 '더 보기'로 이만큼씩 추가 (2026-11-24) */
  LIST_PAGE: 200,

  /* ✨ AI 심층분석(Pickle) 진입 — 물건 상세·AI 매물 매칭 공통 (2026-11-28)
     PICKLE_MODE: "default" 만 사용합니다. 개인 초대·추천 링크는 화면에 노출하지 않습니다(2026-11-28 지시).
     초대 링크를 다시 쓰려면 PICKLE_INVITE_URL 에 주소를 넣고 PICKLE_MODE 를 "invite" 로 바꾸면 됩니다. */
  PICKLE_MODE: "default",
  PICKLE_INVITE_URL: "",
  /* ★ 2026-12-15 확인 — 피클에는 웹 버전이 없습니다(PC 는 Mac/Windows 데스크톱 앱).
     기존 "https://pickle.com/app" 은 "페이지를 찾을 수 없어요"로 열리지 않아
     앱 다운로드·안내가 있는 pickle.com 으로 바꿨습니다. */
  PICKLE_DEFAULT_URL: "https://pickle.com",

  /* 🏷️ 플랫폼 표기 — 운영 주체·문의처·푸터 (2026-11-28)
     지금은 개인·회사 이름 없이 중립 표기로 운영합니다. 나중에 법인을 만들면 아래 세 값만 채우면
     상단·푸터·문의·발신 표기가 한 번에 바뀝니다. 비워 두면 플랫폼 이름(딜브릿지)을 씁니다.
       operator: 운영 주체 (법인명)   contact: 문의처(이메일·전화)   footer: 저작권·푸터 문구
     dataSources 는 '데이터 출처' 표기에만 씁니다(운영 주체 표기와 별개). */
  PLATFORM: {
    name: "딜브릿지",          /* 메인 브랜드명 — 화면·문서·발신 문구의 기본 표기 (2026-11-29 개편) */
    enName: "DealBridge",      /* 영문 병기 — 로고·타이틀·약칭 ("딜브릿지 (DealBridge)") */
    fullName: "Open AI Deal Bridge",  /* 풀네임·부제 표기 */
    operator: "",
    contact: "",
    footer: "",
    dataSources: { nai: "딜브릿지 리서치" }
  },

  /* 🤝 PR(임차의뢰) 공유 파트너 — 물건별 공유는 폐지하고 TR 접수만 공유합니다 (2026-11-27)
     수신자 이메일은 코드에 두지 않습니다. 앱이 실제로 메일을 발송하지도 않습니다.
     서버 프리셋(GET ?type=partners)이 있으면 그 목록을 우선 사용하고, 없을 때만 아래 이름·역할을
     화면에 표시합니다. 실제 수신자·주소 지정은 사용자가 정합니다.
     형식: { org: '기관명', role: '역할', note: '메모' } */
  PARTNERS: [
    { org: "아이스케어", role: "임차현황 시스템·SI 임차 파트너", note: "임차 현황 시스템 연동은 방향만 확정(보류)" },
    { org: "S1", role: "시설·보안 SI 파트너", note: "" },
    { org: "에스원", role: "시설·보안 SI 파트너", note: "" },
    { org: "알스퀘어", role: "상업용 부동산 중개 파트너", note: "" }
  ],

  /* 🤝 공유 그룹(TFT·파트너) — 그룹 → 대상 섹터/업무유형 매핑 (2026-11-27)
     types: 'PR'(임차의뢰·매입 등 접수 공유) · '매각'(매각·입찰 진행 물건) · '공개'(공개·공고 성격 건)
     그룹을 켜면 물건 지도·홈 매각 목록·PR 공유가 같은 필터를 함께 타게 됩니다.
     새 TFT는 여기에 한 줄만 추가하면 됩니다. 수신자·발송은 여기서 정하지 않습니다. */
  SHARE_GROUPS: [
    /* 2026-12-20 — 물류센터 TFT 공유 그룹 제거(내부 CM·물류TF 권한 폐지). 새 그룹은 여기에 한 줄만 추가합니다. */
  ]
};


/* =========================================================================
   🏷️ 플랫폼 표기 헬퍼 — 운영 주체·문의처·푸터·데이터 출처를 한 곳에서 (2026-11-28)
   -------------------------------------------------------------------------
   · 화면·문서·발신 문구에 개인 실명·직함·연락처를 하드코딩하지 않고 이 값을 씁니다.
   · 지금은 운영 주체가 비어 있어 플랫폼 이름(딜브릿지 (DealBridge))으로 표기됩니다.
   · 풀네임 표기가 필요한 곳(타이틀·부제·메타데이터)은 fullName() 을 씁니다.
     법인 설립 시 NAI_MAP_CONFIG.PLATFORM.operator 만 채우면 전체에 반영됩니다.
   · 데이터 출처 표기는 아래 dataSources 에 둡니다 — sourceOf('nai').
   ========================================================================= */
(function () {
  'use strict';
  var CFG = window.NAI_MAP_CONFIG || {};
  var P = CFG.PLATFORM || {};
  function clean(s) { return String(s == null ? '' : s).trim(); }
  var NAME = clean(P.name) || '딜브릿지';
  var EN = clean(P.enName) || 'DealBridge';
  var FULL = clean(P.fullName) || 'Open AI Deal Bridge';
  window.NAI_PLATFORM = {
    name: function () { return NAME; },
    enName: function () { return EN; },
    fullName: function () { return FULL; },
    /* "딜브릿지 (DealBridge)" — 로고·타이틀·문서 표제용 */
    title: function () { return NAME + ' (' + EN + ')'; },
    operator: function () { return clean(P.operator); },
    operatorOrName: function () { return clean(P.operator) || NAME; },
    contact: function () { return clean(P.contact); },
    footer: function () { return clean(P.footer) || NAME; },
    sourceOf: function (key) { return clean((P.dataSources || {})[key] || ''); },
    /* 화면 표기용 정리 — 데이터의 출처·문구에 남은 운영 주체명을 플랫폼 표기로 바꿉니다 */
    cleanText: function (s) {
      return String(s == null ? '' : s)
        .replace(/NAI\s*Korea\s*(Research|MarketReview)/gi, '딜브릿지 리서치')
        .replace(/NAI\s*Korea/gi, '딜브릿지')
        .replace(/NAI\s*Research/gi, '딜브릿지 리서치')
        .replace(/NAI\s*코리아/g, '딜브릿지')
        .replace(/엔에이아이/g, '딜브릿지')
        .replace(/\bNAI\b/g, '딜브릿지');
    },
    sourceLine: function (key, detail) {
      var s = window.NAI_PLATFORM.sourceOf(key);
      if (!s) return clean(detail);
      return '출처: ' + s + (clean(detail) ? ' · ' + clean(detail) : '');
    }
  };
})();
