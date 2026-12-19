/* =========================================================================
   딜브릿지 — 매수인(임차인) 풀 · SI 3분류  (2026-12-19)
   -------------------------------------------------------------------------
   준오님 지시: "매수인 탭에서 SI 기업 중 Hotel Op.Co 와 DC 관련 Op.Co 와
   임차사 투자자는 구분해서 관리해줘"

   · 투자자 Pool 의 SI 서브탭(매수인 탭)을 아래 3분류(+ 분류 확인)로 나눠 봅니다.
       1) 🏨 Hotel Op.Co  — 호텔 운영사(호텔 체인·위탁운영·마스터리스/임차 운영사)
       2) ⚡ DC Op.Co     — 데이터센터 운영사(운영·클라우드·하이퍼스케일러·코로케이션)
       3) 🏢 임차사 투자자 — 일반 사옥·물류·공장 실수요 임차/직접 매수 SI 기업
       4) ❔ 분류 확인     — 위 셋으로 단정하기 어려운 항목(자산운용사 등) — 확인 필요
   · 공개 저장소 파일입니다 — 회사명·연락처는 넣지 않고 inv_id → 분류 코드만 둡니다.
   · 시트 investors 의 category(호텔 운영사 / DC 운용·임차 / SI·대기업) 가 우선이고,
     시트 분류만으로 갈리지 않는 SI 행만 이 파일의 byId 로 보정합니다.
   · 행에 si_cls 가 있거나(서버가 내려줄 때) category_basis 에 'SI분류: …' 표식이 있으면
     (폼에서 직접 지정·변경한 값) 그것이 가장 우선합니다.
   ========================================================================= */
window.NAI_SI_ROLES = {
  v: '20261219a',
  asof: '2026-12-19',
  /* 분류 정의 */
  defs: {
    hotel:  { k: 'hotel',  label: 'Hotel Op.Co',  short: 'Hotel', icon: '🏨', cls: 'si-hotel',  desc: '호텔 운영사 — 호텔 체인·위탁운영·마스터리스/임차 운영사' },
    dc:     { k: 'dc',     label: 'DC Op.Co',     short: 'DC',    icon: '⚡', cls: 'si-dc',     desc: '데이터센터 운영사 — DC 운영·클라우드·하이퍼스케일러·코로케이션' },
    tenant: { k: 'tenant', label: '임차사 투자자', short: '임차사', icon: '🏢', cls: 'si-tenant', desc: '일반 사옥·물류·공장 실수요 임차 / 직접 매수 SI 기업' },
    check:  { k: 'check',  label: '분류 확인',     short: '확인',  icon: '❔', cls: 'si-check',  desc: '분류가 모호하거나 SI 실수요 밖(FI·운용사 등)으로 보이는 항목 — 확인 필요' }
  },
  order: ['hotel', 'dc', 'tenant', 'check'],
  labels: { 'Hotel Op.Co': 'hotel', 'DC Op.Co': 'dc', '임차사 투자자': 'tenant', '분류 확인': 'check' },

  /* 분류 집계 (2026-12-19 시트 investors 기준 · SI 풀 919행) */
  summary: {"hotel": {"rows": 26, "companies": 17}, "dc": {"rows": 5, "companies": 4}, "tenant": {"rows": 875, "companies": 870}, "check": {"rows": 13, "companies": 12}, "total": 919},

  /* 시트 category 로는 갈리지 않는 SI 행만 보정 — inv_id → 분류 (나머지는 임차사 투자자) */
  byId: {
    "inv-off-062": "hotel",
    "inv-hq-009": "dc",
    "inv-off-068": "dc",
    "inv-rf-0195": "hotel",
    "inv-rem-0035": "hotel",
    "inv-rem-0057": "dc",
    "inv-rem-0129": "hotel",
    "inv-rem-0180": "hotel",
    "inv-rem-0354": "hotel",
    "inv-rem-0438": "hotel",
    "inv-rem-0523": "hotel",
    "inv-rem-0612": "hotel",
    "inv-rem-0613": "hotel",
    "inv-rem-0617": "hotel",
    "inv-rem-0707": "hotel",
    "inv-rem-0708": "hotel",
    "inv-rem-0709": "hotel",
    "inv-rem-0710": "hotel",
    "inv-rem-0745": "hotel",
    "inv-rem-0791": "hotel",
    "inv-rem-0826": "hotel",
    "inv-rem-0842": "hotel",
    "inv-rem-0847": "hotel",
    "inv-rem-0857": "hotel",
    "inv-rem-0958": "hotel",
    "inv-rem-0972": "hotel",
    "inv-rem-1014": "hotel",
    "inv-bs-021": "check",
    "inv-bs-028": "hotel",
    "inv-bs-029": "check",
    "inv-bs-030": "check",
    "inv-bs-031": "check",
    "inv-bs-032": "check",
    "inv-bs-033": "hotel",
    "inv-bs-034": "check",
    "inv-bs-036": "check",
    "inv-bs-037": "check",
    "inv-bs-038": "check",
    "inv-bs-039": "check",
    "inv-bs-040": "dc",
    "inv-bs-041": "dc",
    "inv-bs-042": "check",
    "inv-bs-043": "check",
    "inv-bs-044": "check",
  },

  /* 보정 근거 (보고서·상세 표시용, 개인정보 없음) */
  basis: {
    "inv-off-062": "시트 분류: 호텔 운영사",
    "inv-off-068": "시트 분류: DC 운용/임차",
    "inv-rf-0195": "시트 분류: 호텔 운영사",
    "inv-rem-0035": "시트 분류: 호텔 운영사",
    "inv-rem-0057": "시트 분류: DC 운용/임차",
    "inv-rem-0129": "시트 분류: 호텔 운영사",
    "inv-rem-0180": "시트 분류: 호텔 운영사",
    "inv-rem-0354": "시트 분류: 호텔 운영사",
    "inv-rem-0438": "시트 분류: 호텔 운영사",
    "inv-rem-0523": "시트 분류: 호텔 운영사",
    "inv-rem-0612": "시트 분류: 호텔 운영사",
    "inv-rem-0613": "시트 분류: 호텔 운영사",
    "inv-rem-0617": "시트 분류: 호텔 운영사",
    "inv-rem-0707": "시트 분류: 호텔 운영사",
    "inv-rem-0708": "시트 분류: 호텔 운영사",
    "inv-rem-0709": "시트 분류: 호텔 운영사",
    "inv-rem-0710": "시트 분류: 호텔 운영사",
    "inv-rem-0745": "시트 분류: 호텔 운영사",
    "inv-rem-0791": "시트 분류: 호텔 운영사",
    "inv-rem-0826": "시트 분류: 호텔 운영사",
    "inv-rem-0842": "시트 분류: 호텔 운영사",
    "inv-rem-0847": "시트 분류: 호텔 운영사",
    "inv-rem-0857": "시트 분류: 호텔 운영사",
    "inv-rem-0958": "시트 분류: 호텔 운영사",
    "inv-rem-0972": "시트 분류: 호텔 운영사",
    "inv-rem-1014": "시트 분류: 호텔 운영사",
    "inv-bs-021": "인터넷 플랫폼·클라우드 — DC Op.Co(네이버클라우드)인지 자체 R&D·DC 실수요 SI인지 확인 필요",
    "inv-bs-028": "업종·역할: 호텔 운영",
    "inv-bs-029": "자산운용·투자사 — FI(운용사)로 보임, 확인 필요",
    "inv-bs-030": "자산운용·투자사 — FI(운용사)로 보임, 확인 필요",
    "inv-bs-031": "자산운용·투자사 — FI(운용사)로 보임, 확인 필요",
    "inv-bs-032": "자산운용·투자사 — FI(운용사)로 보임, 확인 필요",
    "inv-bs-033": "업종·역할: 호텔 운영(파르나스·나인트리)",
    "inv-bs-034": "자산운용·투자사 — FI(운용사)로 보임, 확인 필요",
    "inv-bs-036": "업종 \"확인 필요\" — 컨소시엄 참여사, 분류 확인 필요",
    "inv-bs-037": "자산운용·투자사 — FI(운용사)로 보임, 확인 필요",
    "inv-bs-038": "자산운용·투자사 — FI(운용사)로 보임, 확인 필요",
    "inv-bs-039": "자산운용·투자사 — FI(운용사)로 보임, 확인 필요",
    "inv-bs-040": "업종·역할: 데이터센터 개발·운영",
    "inv-bs-041": "업종·역할: 데이터센터 시행·운영",
    "inv-bs-042": "자산운용·투자사 — FI(운용사)로 보임, 확인 필요",
    "inv-bs-043": "부동산 개발(대구)·공동 매수(80%) — SI 실수요인지 개발·투자 법인인지 확인 필요",
    "inv-bs-044": "자산운용·투자사 — FI(운용사)로 보임, 확인 필요",
    "inv-hq-009": "같은 회사의 다른 SI 행 분류(DC Op.Co)에 맞춤",
  },

  /* kind → category 폴백 (investors.js catOf 와 같은 규칙) */
  KIND_CAT: {
    office_si: 'SI/대기업', office: 'SI/대기업', shipper: '물류 화주/임차',
    blind_fund: '자산운용사/AMC', reit_foreign: '리츠/부동산신탁', pension_lp: '연금/보험/LP',
    broker: '증권사(IB·리서치)', hotel: '호텔 운영사', dc_op: 'DC 운용/임차',
    design: 'CI/건축설계', eng: '엔지니어링/시공', legal: '법무/감정/회계',
    agency: '중개/지역부동산', etc: '기타'
  },

  /** 행의 시트 분류(category) — 14종 밖이면 kind 로 폴백 */
  catOf: function (r) {
    var c = r && r.category;
    if (c && (c === 'SI/대기업' || c === '호텔 운영사' || c === 'DC 운용/임차' || c === '물류 화주/임차' || c === '자산운용사/AMC' ||
      c === '사모펀드/PE' || c === '증권사(IB·리서치)' || c === '리츠/부동산신탁' || c === '연금/보험/LP' ||
      c === 'CI/건축설계' || c === '엔지니어링/시공' || c === '법무/감정/회계' || c === '중개/지역부동산' || c === '기타')) return c;
    var k = String((r && r.kind) || '').trim();
    if (k === 'office_si' || k === 'office' || k === 'corp_bid' || k === '') return 'SI/대기업';
    return this.KIND_CAT[k] || 'SI/대기업';
  },

  /** 신규 행용 키워드 규칙 — 아직 byId 에 없는 행을 글자 그대로 보고 분류 */
  kwClass: function (r) {
    var co = String((r && r.company) || '').trim();
    var ind = String((r && r.industry) || '').trim();
    var rl = String((r && r.role) || '').trim();
    if ((ind.indexOf('호텔') >= 0 && ind.indexOf('운영') >= 0) || (rl.indexOf('호텔') >= 0 && rl.indexOf('운영') >= 0)) return 'hotel';
    if ((ind.indexOf('데이터센터') >= 0 && ind.indexOf('운영') >= 0) || (rl.indexOf('데이터센터') >= 0 && rl.indexOf('운영') >= 0)) return 'dc';
    if (/(자산운용|투자운용|에셋운용|해외투자사)\s*$/.test(co) || ind.indexOf('자산운용') === 0 || ind.indexOf('해외투자사') === 0 || ind.indexOf('인프라 운용') === 0) return 'check';
    if (!co || co === '확인 필요' || ind === '확인 필요') return 'check';
    return '';
  },

  /**
   * 행 하나의 SI 세부 분류 — SI 풀(매수인 탭 SI 서브탭) 밖이면 null
   * 우선순위: ① 행 si_cls(서버 필드) ② category_basis 'SI분류:' 표식(폼에서 직접 지정)
   *           ③ 시트 category(호텔 운영사 / DC 운용·임차) ④ byId 보정 ⑤ 키워드 ⑥ 임차사 투자자
   */
  classOf: function (r, cat) {
    if (!r) return null;
    var c = cat || this.catOf(r);
    if (c !== 'SI/대기업' && c !== '호텔 운영사' && c !== 'DC 운용·임차' && c !== 'DC 운용/임차') return null;
    var sc = String(r.si_cls || '').trim();
    if (sc && this.defs[sc]) return sc;
    var m = /SI분류\s*:\s*(Hotel Op\.Co|DC Op\.Co|임차사 투자자|분류 확인)/.exec(String(r.category_basis || ''));
    if (m && this.labels[m[1]]) return this.labels[m[1]];
    if (c === '호텔 운영사') return 'hotel';
    if (c === 'DC 운용/임차' || c === 'DC 운용·임차') return 'dc';
    if (this.byId[r.id]) return this.byId[r.id];
    return this.kwClass(r) || 'tenant';
  },

  def: function (k) { return this.defs[k] || this.defs.tenant; },
  /** '🏨 Hotel Op.Co' 처럼 아이콘 포함 라벨 */
  iconLabel: function (k) { var d = this.def(k); return d.icon + ' ' + d.label; },

  /* 폼(추가·수정)에서 고르는 SI 세부 구분 → 시트 category 값 */
  catFor: { hotel: '호텔 운영사', dc: 'DC 운용/임차', tenant: 'SI/대기업' },

  /* 물건 섹터 → 우선 매칭할 SI 분류 (호텔=Hotel Op.Co · DC=DC Op.Co · 그 밖 오피스/물류/공장=임차사 투자자) */
  targetForSector: function (sector) {
    var s = String(sector || '').toLowerCase();
    if (s === 'hotel') return 'hotel';
    if (s === 'datacenter' || s === 'dc' || s === 'idc') return 'dc';
    if (s === 'office' || s === 'logistics' || s === 'factory' || s === 'plant' || s === 'land' || s === 'retail' || s === 'living' || s === 'senior' || s === 'golf' || s === 'shipper') return 'tenant';
    return 'tenant';
  },
  targetLabelForSector: function (sector) { return this.iconLabel(this.targetForSector(sector)); },
  targetDefForSector: function (sector) { return this.def(this.targetForSector(sector)); }
};
