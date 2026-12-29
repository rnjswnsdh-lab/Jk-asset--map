/* =============================================================================
   딜브릿지 (DealBridge) — dxf_material_presets.js  (2026-12-29)
   -----------------------------------------------------------------------------
   도면(DXF) 기반 3D·물량·하중·공사비·공정표 파이프라인의 **자재 프리셋 표**입니다.
   자재 선택 UI · 3D 색/질감 · 고정하중 · 공사비 조정 · 공정표 공기 계수가
   모두 이 표 하나를 읽어 계산됩니다. 나중에 자재 화면 캡처 기준으로 세부 항목을
   맞출 때는 **이 파일의 숫자·이름만** 고치면 됩니다.

   ※ 단가 조정(delta, 천원/평)·자중(dead, kN/㎡)·공기 계수(sched)는
     표준품셈 원문이 아닌 **일반 현장 범위 가정값**입니다.
   ※ 공사비 기준 단가는 딜브릿지 홈 「섹터별 공사비」 위젯(construction_cost.js,
     범CM 2026.02 유형별 공사비 원문)을 그대로 읽고, 자재 조정분만 더합니다.
   ========================================================================== */
(function () {
  'use strict';

  var NOTE = '표준품셈 원문이 아닌 일반 현장 범위 가정값 — 실시설계·시공사 견적으로 보정하세요.';

  /* ── 레이어 분류(카테고리) — 레이어 이름 규칙·드롭다운 선택지와 같은 순서 ── */
  var CATS = [
    { k: 'wall',      n: '벽',        color: '#2f5f9e' },
    { k: 'partition', n: '내벽·칸막', color: '#6a86a8' },
    { k: 'column',    n: '기둥',      color: '#c46a1a' },
    { k: 'slab',      n: '슬래브',    color: '#7f8ea3' },
    { k: 'roof',      n: '지붕',      color: '#5c6f86' },
    { k: 'opening',   n: '개구부',    color: '#2a9d8f' },
    { k: 'core',      n: '코어',      color: '#8b5cf6' },
    { k: 'site',      n: '대지',      color: '#4a9f6b' },
    { k: 'anno',      n: '텍스트·주석', color: '#9aa7b8' },
    { k: 'other',     n: '기타',      color: '#b0bccb' }
  ];

  /* ── 부위별 자재 프리셋 ────────────────────────────────────────────────────
     dead  : 자중 기여 (kN/㎡)  — 구조체=골조+슬래브 자중 / 마감=단위면적 자중 /
             외장·내벽=벽 면적(㎡)당 자중 (바닥면적 환산은 파이프라인이 계산)
     delta : 건축 공종 단가 조정 (천원/평). 기준(RC·커튼월·경량벽체·악세스플로어·경질우레탄)=0
     sched : 공기 계수 (1.0 = 기준. 골조/외장/마감 트랙에 곱함)
     short : 레이어 재질 드롭다운의 「자동 (…)」 표시명 겸 표면 재질명
     pat   : 3D 질감 힌트 — concrete | steel | glass | stone | panel | metal |
             drywall | block | brick | epoxy | tile | insul
  */
  var PARTS = [
    {
      k: 'structure', n: '구조체', icon: '🏗️', cats: ['column', 'core'],
      unit: '자중 kN/㎡(골조+슬래브)',
      items: [
        { k: 'rc',    n: 'RC 철근콘크리트',          short: '노출 콘크리트',      color: '#b9c1cc', pat: 'concrete', dead: 5.4, delta: 0,   sched: 1.00, note: '슬래브 200mm + 보·기둥 자중 포함 가정 (RC 5.0~6.0)' },
        { k: 'src',   n: 'SRC 철골철근콘크리트',    short: '노출 콘크리트(SRC)', color: '#a4aeba', pat: 'concrete', dead: 6.1, delta: 180, sched: 1.05, note: 'RC 코어 + 철골 골조 — 자중·단가·공기 모두 소폭 증가 가정' },
        { k: 'steel', n: 'S 철골',                   short: '철골',              color: '#7d8ea4', pat: 'steel',    dead: 3.4, delta: 90,  sched: 0.85, note: '철골 보·기둥 + 데크슬래브 — 자중 감소·공기 단축 가정' },
        { k: 'pc',    n: 'PC 프리캐스트 콘크리트',   short: 'PC 콘크리트',       color: '#c6cbd2', pat: 'concrete', dead: 4.6, delta: 60,  sched: 0.78, note: '공장 제작 PC 부재 — 공기 단축·양중 비용 소폭 증가 가정' }
      ]
    },
    {
      k: 'facade', n: '외장재', icon: '🪟', cats: ['wall', 'opening'],
      unit: '자중 kN/㎡(외피 면적)',
      items: [
        { k: 'curtain', n: '커튼월(로이복층)',   short: '커튼월·유리',   color: '#7fb9e8', pat: 'glass',    dead: 1.20, delta: 0,    sched: 1.00, note: '알루미늄 커튼월 + 로이 복층유리 (1.0~1.5 kN/㎡)' },
        { k: 'granite', n: '화강석 판석',        short: '석재',          color: '#a8a29a', pat: 'stone',    dead: 1.70, delta: 60,   sched: 1.12, note: '30mm 화강석 + 백업 벽체 (1.5~2.0 kN/㎡)' },
        { k: 'exposed', n: '노출콘크리트',       short: '노출 콘크리트', color: '#c7cacd', pat: 'concrete', dead: 0.40, delta: -60,  sched: 0.95, note: '외단열 + 노출콘크리트 마감 — 판넬·석재 공사 절감 가정' },
        { k: 'alc',     n: 'ALC·패널(물류용)',   short: 'ALC 패널',      color: '#d9dee3', pat: 'panel',    dead: 0.55, delta: -120, sched: 0.85, note: '물류센터 표준 ALC·샌드위치 패널 (0.4~0.7 kN/㎡)' },
        { k: 'zinc',    n: '징크·금속패널',      short: '징크·금속패널', color: '#8b98a7', pat: 'metal',    dead: 0.50, delta: -40,  sched: 0.96, note: '징크·알루미늄 금속 패널 (0.4~0.6 kN/㎡)' }
      ]
    },
    {
      k: 'partition', n: '내벽/칸막이', icon: '🧱', cats: ['partition'],
      unit: '자중 kN/㎡(벽 면적)',
      items: [
        { k: 'gypsum',    n: '석고보드 경량벽체', short: '경량벽체/석고', color: '#e4e8ed', pat: 'drywall', dead: 0.50, delta: 0,  sched: 1.00, note: '스터드 + 석고보드 2겹 (0.4~0.6 kN/㎡)' },
        { k: 'alc_block', n: 'ALC 블록',           short: 'ALC 블록',      color: '#d5dade', pat: 'block',   dead: 1.50, delta: 20, sched: 1.06, note: 'ALC 블록 100mm (1.2~1.8 kN/㎡)' },
        { k: 'brick',     n: '조적',               short: '조적',          color: '#b98c70', pat: 'brick',   dead: 2.20, delta: 40, sched: 1.12, note: '시멘트벽돌 조적 (2.0~2.4 kN/㎡)' }
      ]
    },
    {
      k: 'floorFinish', n: '바닥 마감', icon: '🧿', cats: ['slab'],
      unit: '자중 kN/㎡(바닥 면적)',
      items: [
        { k: 'epoxy',   n: '에폭시(물류·주차)',          short: '에폭시',            color: '#8ea6ba', pat: 'epoxy', dead: 0.25, delta: -40, sched: 0.85, note: '에폭시 도장 — 물류·주차 표준 (0.2~0.3 kN/㎡)' },
        { k: 'access',  n: '악세스플로어·타일(오피스)',  short: '악세스플로어·타일', color: '#c9d4e0', pat: 'tile',  dead: 0.60, delta: 0,   sched: 1.00, note: '악세스플로어 300mm + 카펫·타일 마감 (0.5~0.7 kN/㎡)' },
        { k: 'deco',    n: '데코타일',                   short: '데코타일',          color: '#d8c9b2', pat: 'tile',  dead: 0.30, delta: -20, sched: 0.95, note: '데코타일 마감 (0.25~0.35 kN/㎡)' },
        { k: 'terrazzo', n: '테라조·석재',               short: '테라조·석재',       color: '#cfd4d8', pat: 'stone', dead: 0.80, delta: 50,  sched: 1.10, note: '테라조·석재 마감 (0.6~1.0 kN/㎡)' }
      ]
    },
    {
      k: 'roof', n: '단열·지붕', icon: '☔', cats: ['roof'],
      unit: '자중 kN/㎡(지붕 면적)',
      items: [
        { k: 'pir',       n: '표준 경질우레탄',   short: '경질우레탄', color: '#9ba6b2', pat: 'insul', dead: 0.55, delta: 0,  sched: 1.00, note: '경질우레탄 100mm + 방수 (0.5~0.6 kN/㎡)' },
        { k: 'glasswool', n: '준불연 그라스울',   short: '그라스울',   color: '#b7c1cb', pat: 'insul', dead: 0.50, delta: 15, sched: 1.03, note: '준불연 그라스울 120mm + 방수 (0.45~0.55 kN/㎡)' },
        { k: 'zinc_wp',   n: '징크·방수',         short: '징크·방수',  color: '#7f8b99', pat: 'metal', dead: 0.40, delta: 30, sched: 1.05, note: '징크 시트 방수 (0.35~0.45 kN/㎡)' }
      ]
    }
  ];

  /* 레이어 카테고리 → 어느 부위 프리셋을 "자동"으로 따르는가 */
  var CAT_TO_PART = {
    column: 'structure', core: 'structure',
    wall: 'facade', opening: 'facade',
    partition: 'partition',
    slab: 'floorFinish',
    roof: 'roof'
  };

  /* ── 용도별 기본 프리셋 (자동 추천) ── */
  var USE_PRESETS = {
    office:    { n: '오피스',     structure: 'rc',  facade: 'curtain', partition: 'gypsum', floorFinish: 'access',   roof: 'pir',       live: 'office' },
    logistics: { n: '물류센터',   structure: 'pc',  facade: 'alc',     partition: 'gypsum', floorFinish: 'epoxy',    roof: 'pir',       live: 'logistics' },
    dc:        { n: '데이터센터', structure: 'src', facade: 'zinc',    partition: 'gypsum', floorFinish: 'epoxy',    roof: 'glasswool', live: 'dc' },
    hotel:     { n: '호텔',       structure: 'rc',  facade: 'granite', partition: 'gypsum', floorFinish: 'deco',     roof: 'pir',       live: 'hotel' },
    retail:    { n: '리테일',     structure: 'rc',  facade: 'curtain', partition: 'gypsum', floorFinish: 'terrazzo', roof: 'pir',       live: 'retail' }
  };

  /* ── 활하중 — KDS 41 10 15 건축물 하중기준의 일반 범위 가정값 (구조 설계하중 아님) ── */
  var LIVE_LOADS = {
    office:    { n: '사무실',       v: 2.5,  lo: 2.5, hi: 3.0,  note: '사무실 2.45 · 복도·회의실 2.94 kN/㎡' },
    logistics: { n: '물류창고',     v: 10.0, lo: 5.0, hi: 20.0, note: '창고 기본 4.9 kN/㎡ · 랙 적재 시 1.0~2.0 t/㎡(10~20 kN/㎡) 가정' },
    dc:        { n: '전산·기계실',  v: 12.0, lo: 7.5, hi: 15.0, note: '서버랙·UPS·기계 배치에 따른 장비하중 7.5~15 kN/㎡ 가정' },
    hotel:     { n: '객실',         v: 2.0,  lo: 2.0, hi: 4.9,  note: '객실 1.96 · 로비·연회장 4.9 kN/㎡' },
    retail:    { n: '판매장',       v: 4.0,  lo: 2.5, hi: 4.9,  note: '판매장 4.9 · 창고 4.9 · 부대시설 2.45 kN/㎡' }
  };

  /* ── 공사비 기준 단가 — 딜브릿지 홈 공사비 위젯(construction_cost.js)의
        범CM 2026.02 원문 행 id와 연결한다. 위젯이 없을 때를 위한 사본도 둔다. ── */
  var COST_ROW_BY_USE = {
    office:    { id: 'office-g',  n: '업무시설 · 일반형' },
    logistics: { id: 'logi-amb',  n: '물류창고 (상온)' },
    dc:        { id: 'dc',        n: '데이터센터' },
    hotel:     { id: 'hotel-biz', n: '호텔 · 비즈니스호텔' },
    retail:    { id: 'retail-p',  n: '판매시설 · 고급형' }
  };
  /* construction_cost.js 가 없을 때 쓰는 사본 (천원/평, 하한~상한 — 원문과 동일) */
  var COST_ROWS_FALLBACK = {
    'office-g':  { total: [7600, 8300],  p: { b: [4070, 4550], m: [1230, 1320], e: [1130, 1150], f: [370, 380], c: [800, 900] } },
    'logi-amb':  { total: [3800, 4200],  p: { b: [2710, 2870], m: [140, 190],   e: [240, 280],   f: [370, 430], c: [340, 430] } },
    'dc':        { total: [13300, 14700], p: { b: [3370, 3720], m: [2970, 3290], e: [6050, 6680], f: [540, 600], c: [370, 410] } },
    'hotel-biz': { total: [8370, 9380],  p: { b: [4920, 5270], m: [1280, 1490], e: [1080, 1210], f: [380, 440], c: [710, 970] } },
    'retail-p':  { total: [7300, 8000],  p: { b: [3850, 4160], m: [1310, 1450], e: [1230, 1320], f: [410, 470], c: [500, 600] } }
  };
  var COST_PARTS = [
    { k: 'b', n: '건축',      color: '#0b2a4a' },
    { k: 'm', n: '기계',      color: '#2f6fa8' },
    { k: 'e', n: '전기/통신', color: '#5b9bd5' },
    { k: 'f', n: '소방',      color: '#d98b2b' },
    { k: 'c', n: '토목/조경', color: '#7fa650' }
  ];
  var COST_SOURCE = '범CM 「건축물 유형별 공사비」 2026.02 (딜브릿지 홈 공사비 위젯 원문) · 인테리어·FF&E 제외 · 연면적 1만평 기준';

  /* ── 물량 기본 가정 (두께·단면 — DXF에서 두께를 읽지 않으므로 추정) ── */
  var QTY_DEFAULTS = {
    wallThick: 0.25,        /* m — 외벽 두께 기본값 */
    partitionThick: 0.15,   /* m — 내벽·칸막이 두께 기본값 */
    slabThick: 0.20,        /* m — 바닥 슬래브 두께 기본값 */
    roofThick: 0.25,        /* m — 지붕 슬래브 두께 기본값 */
    colSection: 0.36,       /* ㎡ — 기둥 단면을 읽지 못할 때 0.6m × 0.6m */
    colFallbackSide: 0.6,   /* m */
    openingHeight: 2.2      /* m — 개구부 높이 가정 (3D 패널 표시용) */
  };

  window.NAI_DXF_MATERIALS = {
    version: '2026-12-29a',
    note: NOTE,
    cats: CATS,
    parts: PARTS,
    catToPart: CAT_TO_PART,
    usePresets: USE_PRESETS,
    liveLoads: LIVE_LOADS,
    costRowByUse: COST_ROW_BY_USE,
    costRowsFallback: COST_ROWS_FALLBACK,
    costParts: COST_PARTS,
    costSource: COST_SOURCE,
    qtyDefaults: QTY_DEFAULTS,
    /* 편의 — 자재 k 로 찾기 */
    itemByKey: function (k) {
      for (var i = 0; i < PARTS.length; i++) {
        for (var j = 0; j < PARTS[i].items.length; j++) if (PARTS[i].items[j].k === k) {
          return { part: PARTS[i].k, item: PARTS[i].items[j] };
        }
      }
      return null;
    }
  };
})();
