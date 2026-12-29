/* =============================================================================
   딜브릿지 (DealBridge) — mass_study.js
   개략 가설계(매스 스터디) · 등각투영 3D · PNG 저장 · RLV 전달 · AI 조감도 (초안 2026-11-29)
   -----------------------------------------------------------------------------
   이 파일이 하는 일
    1) 입력: 대지면적(㎡/평) · 용도지역 프리셋(법정 건폐율·용적률 상한) · 목표 용도 ·
       지하층수 · 기준층 전용률 · 층고 · 타워 기준층 비율 · 주차 기준(서울/국토부)
    2) 산출: 건축면적 · 지상/지하/총 연면적 · 추정 전용면적 · 지상 층수 ·
       법정 주차대수 개략치 · 주차 소요 면적
    3) 시각화: ① 단면·층별 배분 SVG ② 등각투영 3D 매스(Canvas, 회전/각도/확대, PNG 저장)
    4) 연결: ㉠ 기존 개발수지(RLV, valuation.js dev_res)로 원클릭 전달
             ㉡ 수익형 밸류에이션으로 전달(임대면적 기준)
             ㉢ 인라인 AI(ai_inline.js)로 HBU 대안 비교표 생성
             ㉣ AiProxy.gs ai_render_mass 로 조감도·투시도 이미지 생성(+프롬프트 폴백)
   ※ 모든 화면·생성물에 "초기 사업성·HBU 검토용 개략 가설계이며 인허가·실시설계 CAD 도면이 아님"을 표기합니다.

   적용: mass_study.patch.md   (index.html 에 스크립트/CSS 추가 + 자동 버튼 주입)
   공개 API: window.NAI_MASS.open(asset?) · .openForAsset(a) · .state · .calc(inp) · .toRLV()
   ========================================================================== */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var PY = 3.305785;              /* 1평 = 3.305785㎡ */
  var STORE_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':mass:v1';
  var DISCLAIM = '초기 사업성·HBU 검토용 개략 가설계이며 인허가·실시설계 CAD 도면이 아닙니다.';

  /* ─────────────────────────── 1. 용도지역 프리셋 — 서울시 도시계획조례 기본 + 국토법 시행령 법정 상한 ───────────────────────────
     · bcr · far    : 서울시 도시계획조례 기준 기본값(서울 사업지의 일반적인 인허가 기준)
     · maxBcr·maxFar: 국토의 계획 및 이용에 관한 법률 시행령 §84(건폐율)·§85(용적률) [별표] 법정 최대 상한
     (2026-12-20 — 이전에는 법정 상한을 기본값으로 넣어 '일반상업' 이면 용적률 1,300% 가 무조건 들어갔습니다.) */
  var ZONES = [
    { k: 'gen_com', n: '일반상업지역', bcr: 60, far: 800, maxBcr: 80, maxFar: 1300 },
    { k: 'ctr_com', n: '중심상업지역', bcr: 60, far: 1000, maxBcr: 90, maxFar: 1500 },
    { k: 'neu_com', n: '근린상업지역', bcr: 60, far: 600, maxBcr: 70, maxFar: 900 },
    { k: 'dist_com', n: '유통상업지역', bcr: 60, far: 800, maxBcr: 80, maxFar: 1100 },
    { k: 'quasi_res', n: '준주거지역', bcr: 60, far: 400, maxBcr: 70, maxFar: 500 },
    { k: 'jun_ind', n: '준공업지역', bcr: 60, far: 400, maxBcr: 70, maxFar: 400 },
    { k: 'gen_ind', n: '일반공업지역', bcr: 60, far: 200, maxBcr: 70, maxFar: 300 },
    { k: 'r2', n: '제2종일반주거지역', bcr: 60, far: 200, maxBcr: 60, maxFar: 250 },
    { k: 'r3', n: '제3종일반주거지역', bcr: 50, far: 250, maxBcr: 50, maxFar: 300 },
    { k: 'r1', n: '제1종일반주거지역', bcr: 60, far: 150, maxBcr: 60, maxFar: 200 },
    { k: 'nat_green', n: '자연녹지지역', bcr: 20, far: 100, maxBcr: 20, maxFar: 100 },
    { k: 'custom', n: '직접 입력', bcr: 0, far: 0, maxBcr: 0, maxFar: 0 }
  ];

  /* ─────────────────────────── 2. 용도 프로그램 ───────────────────────────
     eff   = 기준층 전용률(코어·복도 제외) 가정
     fh    = 기준층 층고(m) 가정
     tr    = 타워 기준층 면적 / 건축면적 (1 = 전면 매스)
     prog  = 저층부(1층부터) 프로그램 [{use, floors}] — 없으면 전면 매스
     pkey  = 주차 기준표 키 */
  var USES = {
    office: {
      n: '오피스', icon: '🏢', eff: 65, fh: 4.0, tr: 0.62, sector: 'office',
      prog: [{ use: 'retail', floors: 2, label: '저층 리테일·로비' }],
      pkey: 'office',
      note: '저층 2개 층 리테일·로비, 상부 오피스. 코어 비율 35% 가정.'
    },
    hotel: {
      n: '호텔', icon: '🏨', eff: 62, fh: 3.6, tr: 0.70, sector: 'hotel',
      prog: [{ use: 'lobby', floors: 1, label: '1층 로비·F&B' }, { use: 'retail', floors: 1, label: '2층 연회·부대' }],
      pkey: 'hotel',
      note: '1~2층 공용부, 상부 객실. 성급 프리셋의 객실 전용면적·객실부 비율로 객실 수를 산출합니다.'
    },
    logistics: {
      n: '물류센터', icon: '🚚', eff: 92, fh: 10.0, tr: 1.0, sector: 'logistics',
      prog: [], pkey: 'logistics',
      note: '전면 매스(저층부 없음). 유효고 10m·바닥하중 2.0t/㎡ 기준. 지상 2층 이상이면 차량 램프·도크를 함께 산출합니다.'
    },
    mixed: {
      n: '주거복합', icon: '🏙️', eff: 68, fh: 3.0, tr: 0.55, sector: 'living',
      prog: [{ use: 'retail', floors: 2, label: '저층 상업·공용' }, { use: 'residential', label: '상부 주거' }],
      pkey: 'mixed',
      note: '저층 2개 층 상업, 상부 주거. 세대 전용 84㎡·전용률 68% 가정.'
    },
    retail: {
      n: '리테일', icon: '🛍️', eff: 78, fh: 4.5, tr: 1.0, sector: 'retail',
      prog: [], pkey: 'retail',
      note: '전면 매스. 판매시설 효율 78%, 층고 4.5m 가정.'
    },
    dc: {
      n: '데이터센터', icon: '🖥️', eff: 85, fh: 7.5, tr: 1.0, sector: 'datacenter',
      prog: [], pkey: 'dc',
      note: '전면 매스. 전기·기계실 포함 효율 85%, 층고 7.5m 가정.'
    }
  };

  /* ─────────────────── 2-b. 호텔 성급 프리셋 (객실 수 산출) ───────────────────
     객실 전용면적·객실부 비율은 국내 호텔 개발·설계 실무에서 쓰는 통상 범위입니다.
     (3성 비즈니스 26~30㎡ / 4성 33~38㎡ / 5성 42~50㎡,
      지상 연면적 중 객실부 — 객실+객실 복도·코어 — 비중 3성 64~70%·4성 63~70%·5성 58~64%)
     개별 사업은 브랜드(메리어트·힐튼·롯데 등)의 객실 최소 전용면적·부대시설 기준을
     우선 적용해야 하므로, 성급 선택 후 값을 직접 고칠 수 있게 했습니다. */
  var HOTEL = {
    g3: { k: '3', n: '3성 비즈니스', roomM2: 28, block: 66, fb: 7, banquet: 5, lobby: 7, roomEff: 71 },
    g4: { k: '4', n: '4성', roomM2: 35, block: 66, fb: 10, banquet: 8, lobby: 6, roomEff: 70 },
    g5: { k: '5', n: '5성 럭셔리', roomM2: 46, block: 60, fb: 12, banquet: 12, lobby: 6, roomEff: 68 }
  };

  /* ─────────────────── 2-c. 물류센터 실무 지표 기본값 ───────────────────
     램프 경사 1:8~1:12(12% 이내, 통상 10%), 유효폭 7.5m(2차선)+여유 1.5m,
     도크 피치 3.5~4.0m, 접안장 깊이 30~35m(회차 포함), 유효고 10~13m,
     바닥하중 1.5~2.5t/㎡. 아래 기본값은 이 범위의 중앙값입니다. */
  var LOGI = {
    rampW: 7.5, rampShoulder: 1.5, slope: 10, dockPitch: 3.8, apronD: 32,
    dockPerDay: 15, m2PerTruck: 150, clearH: 10, floorLoad: 2.0, usablePerim: 0.45
  };

  /* ─────────────────────── 3. 법정 주차대수 기준 (검증된 표) ───────────────────────
     서울: 서울특별시 주차장 설치 및 관리 조례 [별표2](2023.12.29 개정) — "시설면적 N㎡당 1대"
     국토: 주차장법 시행령 [별표1](2026.8.25 개정) */
  var PARK = {
    seoul: {
      label: '서울시 조례 별표2',
      per: { office: 100, retail: 100, hotel: 134, logistics: 267, dc: 200, lobby: 100 },
      note: '일반업무 100㎡당 1대 · 판매 100㎡ · 숙박 134㎡ · 창고 267㎡ · 그 밖의 건축물 200㎡'
    },
    national: {
      label: '주차장법 시행령 별표1',
      per: { office: 150, retail: 150, hotel: 200, logistics: 400, dc: 400, lobby: 150 },
      note: '업무·판매 150㎡당 1대 · 숙박 200㎡ · 창고 400㎡ · 데이터센터 400㎡'
    }
  };

  var C = {
    retail: '#d9a441', lobby: '#c8b78b', office: '#3f7ecb', hotel: '#9067c9',
    residential: '#4a9f6b', logistics: '#7c8b99', dc: '#4a68d8',
    parking: '#8a95a3', mech: '#aab3bd', site: '#e2eaf5', ground: '#eef3f9'
  };
  var USE_LABEL = { retail: '리테일', lobby: '로비·부대', office: '오피스', hotel: '객실', residential: '주거', logistics: '창고', dc: '전산·기계', parking: '주차·기계' };
  /* 🏗️ 3D 매스(브이월드 Cesium) 색 — 기존 실제 건물 위에 겹쳐 보이도록 시안·블루 계열 반투명 (2026-12-19) */
  var MASS3D_COL = {
    retail: '#38bdf8', lobby: '#7dd3fc', office: '#22d3ee', hotel: '#2dd4bf',
    residential: '#60a5fa', logistics: '#0ea5e9', dc: '#3b82f6', mech: '#94a3b8'
  };

  var DEFAULTS = {
    siteM2: 5000, unit: 'py', zone: 'gen_com', bcr: null, farBase: null, far: null, farManual: false, use: 'office',
    /* 조건부 용적률 인센티브(%p) — 호텔 관광숙박 완화 · 공공기여(기부채납 연동) · 친환경(ZEB·G-SEED) · 지구단위/역세권 (2026-12-20) */
    inhHotel: false, inhHotelPct: 20, inhDonation: true, inhDonationFactor: 1, inhEco: false, inhEcoPct: 6, inhDistrict: false, inhDistrictPct: 0,
    basement: 3, eff: 65, fh: 4.0, tr: 0.62, donation: 0, parkRegime: 'seoul',
    avgUnitM2: 84, aspect: 1.0, view: 'iso',
    siteW: 0, siteD: 0,                       /* 대지 가로·세로(m). 0이면 면적·비율로 계산 */
    hotelGrade: '4', roomM2: 0, roomBlockPct: 0,   /* 0 = 성급 프리셋 값 */
    plateMode: 'auto', plateW: 0, plateD: 0, plateM2: 0, corePct: 0, corePos: 'center', facadeM: 0,
    clearH: LOGI.clearH, floorLoad: LOGI.floorLoad, rampSlope: LOGI.slope, rampW: LOGI.rampW,
    dockPitch: LOGI.dockPitch, apronD: LOGI.apronD, dockPerDay: LOGI.dockPerDay, m2PerTruck: LOGI.m2PerTruck,
    unitPreset: '84',
    roof: 'flat', renderMode: 'remodel', styles: ['keep'], styleNote: ''
  };

  var S = {
    inp: null,
    asset: null,
    open: false,
    yaw: -32, pitch: 34, zoom: 1,
    showBasement: true,
    autoRotate: false,
    raf: null,
    imgBusy: false,
    lastImg: null,
    mounts: false,
    floorList: null,
    calc: null,
    planImg: '',
    planName: '',
    assetAreaM2: 0,
    massShot: '',
    outlinePts: [],
    outline: null,
    outlineOpen: false,
    bldgMsg: '',
    bldgForm: false
  };

  /* ─────────────────────────── util ─────────────────────────── */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function txt(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function num(v, d) { var n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : (d || 0); }
  function n0(v) { return isFinite(v) ? Math.round(v).toLocaleString('ko-KR') : '-'; }
  function n1(v) { return isFinite(v) ? (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: 1 }) : '-'; }
  function n2(v) { return isFinite(v) ? (Math.round(v * 100) / 100).toLocaleString('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : '-'; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function toast(msg, isErr) {
    if (window.naiToast) { try { window.naiToast(msg, isErr); return; } catch (e) { /* noop */ } }
    var el = $('#toast'); if (!el) return;
    el.textContent = msg; el.className = 'toast' + (isErr ? ' err' : '');
    setTimeout(function () { el.classList.add('hidden'); }, 3200);
  }
  function zoneOf(k) { for (var i = 0; i < ZONES.length; i++) if (ZONES[i].k === k) return ZONES[i]; return ZONES[0]; }
  function useOf(k) { return USES[k] || USES.office; }
  /* ── 조건부 용적률 인센티브 (2026-12-20) ──
     합산 적용 용적률 = 기본 용적률(서울시 조례 또는 물건 실제값) + 조건부 인센티브 합계.
     · 호텔(관광숙박시설): 용도를 hotel 로 고르면 자동 켜지고 기본 +20%p 제안(사용자 수정 가능)
     · 공공기여(기부채납): 기부채납률(%) × 배수만큼 완화(기본 배수 1.0)
     · 친환경·제로에너지(ZEB·G-SEED): 기본 +6%p 제안(사용자 수정 가능)
     · 지구단위계획·역세권·특별계획 등 조건부 완화: 직접 입력(%p)
     · 법정 상한(maxFar) 초과 시 상한으로 캡(안내 표시), '적용 용적률 직접 수정' 을 켜면 입력값을 그대로 사용. */
  var INH_HOTEL_PCT = 20;
  var INH_ECO_PCT = 6;
  function farIncentives(i) {
    var out = { hotel: 0, donation: 0, eco: 0, district: 0, total: 0 };
    if (i.inhHotel) out.hotel = Math.max(0, num(i.inhHotelPct, INH_HOTEL_PCT));
    if (i.inhDonation) out.donation = Math.max(0, num(i.donation, 0)) * Math.max(0, num(i.inhDonationFactor, 1));
    if (i.inhEco) out.eco = Math.max(0, num(i.inhEcoPct, INH_ECO_PCT));
    if (i.inhDistrict) out.district = Math.max(0, num(i.inhDistrictPct, 0));
    out.hotel = Math.round(out.hotel * 100) / 100;
    out.donation = Math.round(out.donation * 100) / 100;
    out.eco = Math.round(out.eco * 100) / 100;
    out.district = Math.round(out.district * 100) / 100;
    out.total = Math.round((out.hotel + out.donation + out.eco + out.district) * 100) / 100;
    return out;
  }
  function farResult(i, z) {
    z = z || zoneOf(i.zone);
    var seedBase = (i.farBase != null && i.farBase !== '') ? i.farBase : ((i.far != null && i.far !== '') ? i.far : z.far);
    var base = clamp(num(seedBase, z.far || DEFAULTS.farBase), 1, 2500);
    var inc = farIncentives(i);
    var maxFar = num(z.maxFar, 0);
    var raw = Math.round((base + inc.total) * 100) / 100;
    var capped = false, far;
    if (i.farManual) {
      far = clamp(num(i.far, base), 1, 2500);
    } else {
      far = raw;
      if (maxFar > 0 && far > maxFar) { far = maxFar; capped = true; }
      far = clamp(far, 1, 2500);
    }
    return { base: base, inc: inc, raw: raw, far: far, maxFar: maxFar, capped: capped, over: maxFar > 0 && far > maxFar + 0.001 };
  }
  /* 물건 데이터(asset.facts · notes · scale_info 등)에 실제 용적률·건폐율 수치가 있으면 최우선 적용 (2026-12-20) */
  function assetFarBcr(a) {
    var out = { far: 0, bcr: 0 };
    if (!a) return out;
    var texts = [];
    (a.facts || []).forEach(function (f) { if (f) texts.push(String(f.label || '') + ' ' + String(f.value || '')); });
    texts.push(String(a.notes || ''), String(a.scale_info || ''), String(a.sub_type || ''), String(a.name || ''));
    var s = texts.join(' ');
    var mf = s.match(/용적률[^0-9]{0,8}([\d,\.]+)\s*%/);
    if (mf) out.far = num(String(mf[1]).replace(/,/g, ''), 0);
    var mb = s.match(/건폐율[^0-9]{0,8}([\d,\.]+)\s*%/);
    if (mb) out.bcr = num(String(mb[1]).replace(/,/g, ''), 0);
    return out;
  }
  function today() {
    var d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
  }
  function hexToRgb(h) {
    h = String(h || '#888').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }
  function shade(hex, k) {
    var c = hexToRgb(hex);
    var f = function (v) { return clamp(Math.round(v * k), 0, 255); };
    return 'rgb(' + f(c.r) + ',' + f(c.g) + ',' + f(c.b) + ')';
  }
  /* 물건별 입력값 보관 — 다른 물건의 대지면적이 따라오지 않도록 id 별로 저장합니다. */
  var STORE = { byId: {}, view: null, lastId: '' };
  function loadStore() {
    try {
      var o = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (o && o.byId) {
        STORE.byId = o.byId;
        STORE.view = o.view || null;
        STORE.lastId = o.lastId || '';
      } else if (o && o.inp) {
        /* 예전 형식(단일 입력) 호환 */
        STORE.byId = { __free: o.inp };
        STORE.view = { yaw: o.yaw, pitch: o.pitch, zoom: o.zoom, basement: o.basement };
      }
    } catch (e) { /* noop */ }
    if (STORE.view) {
      if (isFinite(STORE.view.yaw)) S.yaw = STORE.view.yaw;
      if (isFinite(STORE.view.pitch)) S.pitch = STORE.view.pitch;
      if (isFinite(STORE.view.zoom)) S.zoom = STORE.view.zoom;
      if (STORE.view.basement !== undefined) S.showBasement = !!STORE.view.basement;
    }
  }
  function keyOf(asset) { return (asset && asset.id) ? String(asset.id) : (S.key || '__free'); }
  function save() {
    try {
      if (S.inp) STORE.byId[keyOf(S.asset)] = S.inp;
      STORE.view = { yaw: S.yaw, pitch: S.pitch, zoom: S.zoom, basement: S.showBasement };
      STORE.lastId = keyOf(S.asset);
      localStorage.setItem(STORE_KEY, JSON.stringify(STORE));
    } catch (e) { /* noop */ }
  }

  function mergeInp(o) {
    var p = {}, k;
    for (k in DEFAULTS) if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) p[k] = DEFAULTS[k];
    for (k in o) if (Object.prototype.hasOwnProperty.call(o, k)) p[k] = o[k];
    return p;
  }

  /* ─────────────────────────── 4. 산출 엔진 ─────────────────────────── */
  function calc(raw) {
    var i = mergeInp(raw || S.inp || {});
    var z = zoneOf(i.zone);
    var u = useOf(i.use);

    var siteM2 = Math.max(1, num(i.siteM2, DEFAULTS.siteM2));
    /* 대지 형상 — 가로(m)·세로(m)를 받았으면 그 곱이 대지면적이고, 없으면 면적과 종횡비로 역산합니다.
       정방형 대지(예: 1,000㎡ = 31.6×31.6m)가 넓적한 판으로 그려지지 않도록
       이 비율을 3D 매스·단면·배치도·조감도 캡처에 그대로 씁니다. */
    var siteW = num(i.siteW, 0), siteD = num(i.siteD, 0);
    var dimsGiven = (siteW > 0 && siteD > 0);
    if (!dimsGiven) {
      var asp0 = clamp(num(i.aspect, 1.0), 0.2, 5);
      siteW = Math.sqrt(siteM2 / asp0); siteD = asp0 * siteW;
    }
    var aspect = clamp(siteD / Math.max(0.01, siteW), 0.2, 5);
    var bcr = clamp(num((i.bcr != null && i.bcr !== '') ? i.bcr : z.bcr, z.bcr || 60), 1, 100);
    /* 용적률 = 기본 용적률 + 조건부 인센티브 합계(법정 상한 캡) — 2026-12-20 */
    var fr = farResult(i, z);
    var far = fr.far, farBase = fr.base, farInc = fr.inc, farRaw = fr.raw, farCapped = fr.capped;
    var farMax = num(z.maxFar, 0) || num(z.far, 0) || 0;
    var basement = clamp(Math.round(num(i.basement, 3)), 0, 8);
    var eff = clamp(num(i.eff, u.eff), 20, 100);
    var fh = clamp(num(i.fh, u.fh), 2.4, 15);
    var tr = clamp(num(i.tr, u.tr), 0.2, 1);
    var donation = clamp(num(i.donation, 0), 0, 60);

    /* 대지·건축면적 */
    var sitePy = siteM2 / PY;
    var netSiteM2 = siteM2 * (1 - donation / 100);          /* 기부채납 차감(참고) */
    var buildM2 = siteM2 * bcr / 100;
    var aboveGfa = siteM2 * far / 100;
    var baseM2 = buildM2 * 0.92;                            /* 지하층당 바닥면적(외곽·램프 제외) */
    var basementM2 = baseM2 * basement;
    var totalGfa = aboveGfa + basementM2;

    /* 저층부·타워 배분 */
    var podiumFloors = 0, podiumLabels = [];
    (u.prog || []).forEach(function (p) { podiumFloors += Math.max(0, p.floors | 0); podiumLabels.push(p); });
    var podiumArea = Math.min(aboveGfa, podiumFloors * buildM2);
    var towerFootprint = buildM2 * tr;
    var towerArea = Math.max(0, aboveGfa - podiumArea);
    var towerFloorsExact = towerFootprint > 0 ? towerArea / towerFootprint : 0;
    var aboveFloorsExact = podiumFloors + towerFloorsExact;
    var aboveFloors = Math.max(1, Math.ceil(aboveFloorsExact - 1e-6));

    /* 매스 기하(3D·배치도용) — 대지 종횡비를 그대로 유지한 채 건축면적만큼 축소합니다 */
    var fpScale = Math.sqrt(clamp(buildM2 / (siteW * siteD), 0.01, 1));
    var bW = siteW * fpScale, bD = siteD * fpScale;
    var trScale = Math.sqrt(tr);
    var tW = bW * trScale, tD = bD * trScale;

    /* 전용면적 */
    var effArea = aboveGfa * eff / 100;
    var podEff = podiumArea * Math.min(100, eff + 12) / 100;   /* 저층부는 코어 부담이 작음 */
    var towerEff = Math.max(0, effArea - podEff);

    /* ── 세대수·객실수·용도별 계획 지표 ──
       산출 근거를 두 가지로 나뒀습니다.
       ① 도면 실측(drawn): 기준층 평면 치수·코어 비율·채광 외피 길이를 넣으면
          객실 모듈을 실제 형상 위에 놓고 층당 객실 수를 센다.
       ② 표준면적 추정(est): 평면 자료가 없을 때 연면적을 표준 1실·1세대 면적으로 나눈다.
       두 결과를 나란히 보여 주고, 화면에는 항상 어느 근거인지 배지로 표시합니다. */
    var towerFloorsInt = Math.max(0, Math.ceil(towerFloorsExact - 1e-6));
    var avgUnit = clamp(num(i.avgUnitM2, 84), 20, 300);
    var units = 0, rooms = 0;
    var hotel = null, logi = null, officeM = null, retailM = null, mixed = null;

    if (i.use === 'hotel') {
      var hg = HOTEL['g' + String(i.hotelGrade || '4')] || HOTEL.g4;
      var roomM2 = clamp(num(i.roomM2, 0) || hg.roomM2, 18, 120);
      var roomGross = roomM2 / (hg.roomEff / 100);         /* 객실 1실당 소요 연면적(복도·코어 포함) */
      var blockPct = clamp(num(i.roomBlockPct, 0) || hg.block, 40, 88);
      var roomBlockM2 = aboveGfa * blockPct / 100;
      var plateMode = (i.plateMode === 'drawn');
      var corePct = clamp(num(i.corePct, 100 - eff), 5, 45);
      var plateM2 = num(i.plateM2, 0), plateW = num(i.plateW, 0), plateD = num(i.plateD, 0);
      if (!plateM2) plateM2 = (plateW > 0 && plateD > 0) ? plateW * plateD : towerFootprint;
      if (!(plateW > 0 && plateD > 0)) {
        plateD = Math.sqrt(plateM2 / aspect); plateW = plateM2 / plateD;
      }
      var facadeM = num(i.facadeM, 0);
      if (!(facadeM > 0)) facadeM = 2 * (plateW + plateD) * 0.9;  /* 4면 중 90%를 채광 외피로 */
      var corridorW = 1.6;                                /* 객실 복도 유효폭 1.5~1.8m */
      var roomDepth = clamp((plateD - corridorW) / 2, 5.5, 9.0);   /* 한쪽 객실 깊이 */
      var bayW = clamp(roomM2 / roomDepth, 2.8, 6.0);             /* 객실 1모듈 폭 */
      var facadeCap = Math.floor(facadeM / bayW);
      var areaCap = Math.floor(plateM2 * (1 - corePct / 100) / roomGross);
      var roomsPerFloor = Math.max(1, Math.min(facadeCap, areaCap));
      var roomsByArea = Math.floor(roomBlockM2 / roomGross);
      var roomsByFloors = roomsPerFloor * towerFloorsInt;
      rooms = Math.max(0, Math.min(roomsByArea, roomsByFloors));
      var fbM2 = aboveGfa * hg.fb / 100, banM2 = aboveGfa * hg.banquet / 100, lobM2 = aboveGfa * hg.lobby / 100;
      var bohM2 = Math.max(0, aboveGfa - roomBlockM2 - fbM2 - banM2 - lobM2);
      hotel = {
        grade: hg, roomM2: roomM2, roomGross: roomGross, blockPct: blockPct, roomBlockM2: roomBlockM2,
        plateMode: plateMode, plateM2: plateM2, plateW: plateW, plateD: plateD,
        corePct: corePct, corePos: i.corePos || 'center', facadeM: facadeM,
        corridorW: corridorW, roomDepth: roomDepth, bayW: bayW,
        facadeCap: facadeCap, areaCap: areaCap, roomsPerFloor: roomsPerFloor,
        roomsByArea: roomsByArea, roomsByFloors: roomsByFloors, stdFloors: towerFloorsInt,
        fbM2: fbM2, banM2: banM2, lobM2: lobM2, bohM2: bohM2,
        basis: plateMode ? 'drawn' : 'est'
      };
    }

    if (i.use === 'logistics') {
      var clearH = clamp(num(i.clearH, LOGI.clearH), 6, 16);
      var loadT = clamp(num(i.floorLoad, LOGI.floorLoad), 1, 5);
      var floorsAbove = Math.max(1, towerFloorsInt);
      var rampNeeded = floorsAbove >= 2;
      var slopePct = clamp(num(i.rampSlope, LOGI.slope), 8, 12);
      var rampLen = Math.ceil(fh * 100 / slopePct);          /* 층고 10m · 10% ≈ 100m */
      var rampW = clamp(num(i.rampW, LOGI.rampW), 6, 12) + LOGI.rampShoulder;
      var rampLevels = Math.max(0, floorsAbove - 1);
      var rampArea = rampNeeded ? rampLen * rampW * Math.max(1, rampLevels) : 0;
      var dockPitch = clamp(num(i.dockPitch, LOGI.dockPitch), 3.5, 4.0);
      var apronD = clamp(num(i.apronD, LOGI.apronD), 30, 35);
      var perim = 2 * (bW + bD);
      var usablePerim = perim * LOGI.usablePerim;
      var docksByPerim = Math.floor(usablePerim / dockPitch);
      var trucksPerDay = Math.round(buildM2 * floorsAbove / clamp(num(i.m2PerTruck, LOGI.m2PerTruck), 60, 600));
      var dockPerDay = clamp(num(i.dockPerDay, LOGI.dockPerDay), 6, 40);
      var docksByFlow = Math.ceil(trucksPerDay / dockPerDay);
      var docks = Math.max(1, Math.min(docksByFlow, Math.max(1, docksByPerim)));
      var rampType = !rampNeeded ? '불필요(1층)' :
        ((rampLen > Math.max(siteW, siteD) * 0.8 || floorsAbove >= 4) ? '나선형 램프' :
          (floorsAbove === 2 ? '외부 직선 경사로' : '외부 경사로 + 내부 램프'));
      logi = {
        clearH: clearH, floorLoad: loadT, floors: floorsAbove, rampNeeded: rampNeeded,
        slopePct: slopePct, rampLen: rampLen, rampW: rampW, rampLevels: rampLevels, rampArea: rampArea,
        rampType: rampType, rampShare: rampArea / Math.max(1, siteM2),
        dockPitch: dockPitch, apronD: apronD, docks: docks, docksByPerim: docksByPerim,
        docksByFlow: docksByFlow, trucksPerDay: trucksPerDay, dockPerDay: dockPerDay,
        apronM2: docks * dockPitch * apronD, perimeter: perim, usablePerim: usablePerim,
        perimLimited: docksByFlow > docksByPerim,
        basis: dimsGiven ? 'drawn' : 'est'
      };
    }

    if (i.use === 'office') {
      officeM = {
        corePct: 100 - eff, coreM2: towerFootprint * (100 - eff) / 100,
        leasableFloor: towerFootprint * eff / 100,
        personsPerFloor: Math.floor(towerFootprint * eff / 100 / 12),
        leasableTotal: aboveGfa * eff / 100, basis: dimsGiven ? 'drawn' : 'est'
      };
    }
    if (i.use === 'mixed') {
      var supplyPerUnit = avgUnit / 0.68;                  /* 전용 84㎡ → 공급 약 123㎡ */
      units = towerArea / supplyPerUnit;
      mixed = {
        unitM2: avgUnit, supplyPerUnit: supplyPerUnit,
        coeff: (avgUnit < 60 ? 0.8 : (avgUnit < 85 ? 1.0 : 1.2)),
        basis: 'est'
      };
    }
    if (i.use === 'retail') {
      retailM = {
        oneF: buildM2, leasable1F: buildM2 * eff / 100,
        storesPerFloor: Math.max(1, Math.floor(buildM2 * eff / 100 / 150)),
        leasableTotal: aboveGfa * eff / 100, basis: dimsGiven ? 'drawn' : 'est'
      };
    }

    /* 법정 주차 — 시설면적(지상 바닥면적 합계) 기준 */
    var parkReg = PARK[i.parkRegime] ? i.parkRegime : 'seoul';
    var perTable = PARK[parkReg].per;
    function slotsFor(areaM2, key) {
      var per = perTable[key];
      if (!per) return 0;
      var v = areaM2 / per;
      /* 서울 조례 비고6: 소수 0.5 이상은 1대로 (총 1대 미만이면 0) */
      if (v < 1) return 0;
      return Math.floor(v) + ((v - Math.floor(v)) >= 0.5 ? 1 : 0);
    }
    var parkDetail = [];
    var parkSlots = 0;
    if (i.use === 'mixed') {
      var sRetail = slotsFor(podiumArea, 'retail');
      var coeff = (mixed && mixed.coeff) || 1.0;
      var sRes = units * coeff;
      parkDetail.push({ k: '상업(저층)', slots: sRetail, basis: '판매시설 ' + (perTable.retail || '-') + '㎡당 1대' });
      parkDetail.push({ k: '주거(상부)', slots: sRes, basis: '세대당 ' + coeff + '대(전용 ' + n0(avgUnit) + '㎡)' });
      parkSlots = sRetail + sRes;
    } else {
      var key = u.pkey === 'mixed' ? 'retail' : u.pkey;
      parkSlots = slotsFor(aboveGfa, key);
      parkDetail.push({ k: u.n, slots: parkSlots, basis: '시설면적 ' + (perTable[key] || '-') + '㎡당 1대 (지상 ' + n0(aboveGfa) + '㎡)' });
    }
    parkSlots = Math.round(parkSlots * 10) / 10;
    var parkM2 = parkSlots * 30;                              /* 1대당 30㎡(자주식 35·기계식 25) 가정 */
    var baseCapM2 = baseM2 * basement * 0.72;                 /* 지하층의 72%를 주차로 쓸 수 있다고 보수적으로 */
    var parkFit = parkM2 <= baseCapM2;

    /* 층별 목록 */
    var levels = [];
    var y = 0;
    for (var b = basement; b >= 1; b--) {
      levels.push({ label: 'B' + b, use: (b === 1 ? 'parking' : 'parking'), areaM2: baseM2, y0: -b * 3.6, y1: -(b - 1) * 3.6, below: true });
    }
    var fl = 0;
    podiumLabels.forEach(function (p) {
      for (var k = 0; k < p.floors; k++) {
        fl++;
        if (fl * buildM2 > aboveGfa + 0.5) continue;
        levels.push({ label: fl + 'F', use: p.use, areaM2: buildM2, y0: (fl - 1) * fh, y1: fl * fh, note: p.label || '' });
      }
    });
    var towerFloorsInt2 = towerFloorsInt;
    for (var t = 0; t < towerFloorsInt2; t++) {
      fl++;
      levels.push({ label: fl + 'F', use: i.use, areaM2: towerFootprint, y0: (fl - 1) * fh, y1: fl * fh,
        note: (hotel ? hotel.roomsPerFloor + '실/층' : '') });
    }
    var heightM = aboveFloors * fh;

    return {
      inp: i, zone: z, use: u,
      siteM2: siteM2, sitePy: sitePy, netSiteM2: netSiteM2, donation: donation,
      bcr: bcr, far: far, farBase: farBase, farInc: farInc, farRaw: farRaw, farMax: farMax, farCapped: farCapped, tr: tr, buildM2: buildM2, aboveGfa: aboveGfa, basementM2: basementM2,
      totalGfa: totalGfa, eff: eff, effArea: effArea, towerEff: towerEff, podEff: podEff,
      podiumFloors: podiumFloors, podiumArea: podiumArea, towerFootprint: towerFootprint,
      towerArea: towerArea, towerFloorsExact: towerFloorsExact, aboveFloorsExact: aboveFloorsExact,
      aboveFloors: aboveFloors, basement: basement, fh: fh, heightM: heightM, hLimit: num(i._hLimit, 0),
      units: units, rooms: rooms, avgUnit: avgUnit,
      hotel: hotel, logi: logi, officeM: officeM, retailM: retailM, mixed: mixed,
      siteW: siteW, siteD: siteD, dimsGiven: dimsGiven,
      parkRegime: parkReg, parkLabel: PARK[parkReg].label, parkNote: PARK[parkReg].note,
      parkSlots: parkSlots, parkM2: parkM2, parkFit: parkFit, parkDetail: parkDetail, baseCapM2: baseCapM2,
      levels: levels, bookEok: (S.asset && assetPriceEok(S.asset)) || 0,
      geo: { siteW: siteW, siteD: siteD, bW: bW, bD: bD, tW: tW, tD: tD, aspect: aspect },
      flags: {
        farOver: far > ((z.maxFar || z.far || 99999) + 0.001),
        farCapped: !!farCapped,
        bcrOver: bcr > ((z.maxBcr || z.bcr || 101) + 0.001),
        /* 고시·지구단위계획 높이 제한(NAI_FAR officeBasis·gosiNote 에서 추출) 초과 (2026-12-28) */
        hOver: (num(i._hLimit) > 0 && heightM > num(i._hLimit) + 0.5),
        lowEff: eff < 55,
        parkShort: !parkFit
      }
    };
  }

  /* ─────────────────────────── 5. 화면 — 껍데기 ─────────────────────────── */
  function overlay() {
    var el = $('#massStudyRoot');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'massStudyRoot';
    el.className = 'ms-overlay hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'msTitle');
    el.innerHTML = [
      '<div class="ms-shell">',
      '  <div class="ms-head">',
      '    <div class="ms-head-t"><span class="ms-ic">🧱</span><h3 id="msTitle">개략 가설계 · 매스 스터디</h3>',
      '      <span class="ms-ctx" id="msCtx"></span></div>',
      '    <div class="ms-head-r"><span class="ms-tag">HBU 검토용</span>',
      '      <button type="button" class="ms-x" id="msClose" data-close aria-label="닫기">×</button></div>',
      '  </div>',
      '  <div class="ms-disclaim" role="note"><b>※ ' + esc(DISCLAIM) + '</b> ',
      '    법정 건폐율·용적률은 시·군 도시계획조례·지구단위계획으로 더 낮아질 수 있고, 층수·전용률·주차는 가정치입니다.</div>',
      '  <div class="ms-body">',
      '    <aside class="ms-in" id="msInputs"></aside>',
      '    <main class="ms-out" id="msOut"></main>',
      '  </div>',
      '  <div class="ms-foot">',
      '    <span>🧱 초기 사업성·HBU 검토용 개략 가설계 — 인허가·실시설계 CAD 도면 아님</span>',
      '    <span class="ms-foot-r">법정 상한: 국토계획법 시행령 §84·§85 · 주차: 서울시 조례 별표2 / 주차장법 시행령 별표1</span>',
      '  </div>',
      '</div>'
    ].join('\n');
    document.body.appendChild(el);
    el.addEventListener('click', function (e) { if (e.target === el) close(); });
    $('#msClose', el).addEventListener('click', close);
    document.addEventListener('keydown', function (e) {
      if (S.open && e.key === 'Escape' && !S.imgBusy) close();
    });
    return el;
  }

  /* ── 지도 외곽선 찍기 · 건축물대장(무료 공개데이터) ── */
  function drawOutlineCanvas() {
    var cv = $('#msOutline');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    if (!ctx) return;
    var W = cv.width, H = cv.height, g = 32;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#f7fbff'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#e4edf7'; ctx.lineWidth = 1;
    for (var x = g; x < W; x += g) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (var y = g; y < H; y += g) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    var pts = S.outlinePts || [];
    if (!pts.length) {
      ctx.fillStyle = '#9fb3cc'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('위성·지도 지붕 윤곽을 보고 외곽 모서리를 차례로 찍으세요', W / 2, H / 2);
      return;
    }
    ctx.beginPath();
    pts.forEach(function (p, i) {
      var px = p.x * W, py = p.y * H;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(11,92,176,.14)'; ctx.fill();
    ctx.strokeStyle = '#0b5cb0'; ctx.lineWidth = 1.6; ctx.stroke();
    pts.forEach(function (p, i) {
      ctx.beginPath(); ctx.arc(p.x * W, p.y * H, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#0b5cb0'; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '700 8px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), p.x * W, p.y * H + 2.6);
    });
  }

  function bldgKey() {
    try { return localStorage.getItem('nai-map:bldgKey') || String(CFG.BLDG_API_KEY || ''); } catch (e) { return String(CFG.BLDG_API_KEY || ''); }
  }

  /* 공공데이터포털 건축물대장정보(무료) — 총괄표제부
     키가 없거나 조회가 실패해도 입력값으로 계속 진행하고, 사유를 한 줄로 보여 줍니다. */
  function lookupBuilding() {
    var key = bldgKey();
    var sig = ($('#msSigCd') || {}).value || '', bjd = ($('#msBjdCd') || {}).value || '';
    var bun = ($('#msBun') || {}).value || '0000', ji = ($('#msJi') || {}).value || '0';
    if (!key) {
      S.bldgMsg = '무료 API 키가 없어 조회하지 못했습니다 — 입력값으로 계속 진행합니다.';
      render(); return;
    }
    if (!sig || !bjd) { S.bldgMsg = '시군구코드·법정동코드를 입력해 주세요.'; render(); return; }
    S.bldgMsg = '건축물대장 조회 중…'; render();
    var url = 'https://apis.data.go.kr/1613000/BldRgstHubService/getBrTitleInfo?serviceKey=' + encodeURIComponent(key) +
      '&sigunguCd=' + encodeURIComponent(sig) + '&bjdongCd=' + encodeURIComponent(bjd) +
      '&bun=' + encodeURIComponent(bun) + '&ji=' + encodeURIComponent(ji) + '&numOfRows=10&pageNo=1&_type=json';
    fetch(url).then(function (r) { return r.json(); }).then(function (j) {
      var body = ((j || {}).response || {}).body || {};
      var items = body.items || {};
      var item = (items.item && items.item[0]) || null;
      if (!item) { S.bldgMsg = '대장에서 해당 번지 건축물을 찾지 못했습니다 — 입력값으로 계속 진행합니다.'; render(); return; }
      var tot = num(item.totArea, 0), plat = num(item.platArea, 0), grnd = num(item.grndFlrCnt, 0), ugr = num(item.ugrndFlrCnt, 0);
      if (plat > 0) S.inp.siteM2 = Math.round(plat);
      if (tot > 0 && plat > 0) { var ledFar = Math.max(50, Math.round(tot / plat * 100)); S.inp.farBase = ledFar; S.inp.farManual = true; S.inp.far = ledFar; }
      if (ugr > 0) S.inp.basement = Math.min(8, Math.round(ugr));
      S.bldgMsg = '건축물대장 반영 — ' + (item.mainPurpsCdNm || '용도 미상') + ' · 지상 ' + grnd + '층/지하 ' + ugr +
        '층 · 연면적 ' + n0(tot) + '㎡ · 대지 ' + n0(plat) + '㎡ (무료 공개정보 — 실제 도면과 차이 있을 수 있음)';
      render();
    }).catch(function () {
      S.bldgMsg = '건축물대장 조회에 실패했습니다(네트워크·키·CORS) — 입력값으로 계속 진행합니다.';
      render();
    });
  }

  function farSummaryHTML(fr) {
    return '<b>적용 용적률 ' + n1(fr.far) + '%</b>' +
      '<span>기본 ' + n1(fr.base) + '% + 인센티브 ' + n1(fr.inc.total) + '%p' +
      (fr.inc.total > 0 ? ' (호텔 ' + n1(fr.inc.hotel) + ' · 기부채납 ' + n1(fr.inc.donation) + ' · 친환경 ' + n1(fr.inc.eco) + ' · 지구단위 ' + n1(fr.inc.district) + ')' : '') +
      (fr.capped ? ' → <em>법정 상한 ' + n0(fr.maxFar) + '% 캡 (계산값 ' + n1(fr.raw) + '%)</em>' : '') + '</span>';
  }
  function farCapWarnHTML(fr) {
    return '⚠️ 기본 용적률 + 인센티브 합계(' + n1(fr.raw) + '%)가 법정 상한 ' + n0(fr.maxFar) + '% 를 넘어 상한으로 캡했습니다. 직접 수정을 켜면 입력값을 그대로 씁니다.';
  }
  /* 입력 중에도 값이 바뀌는 계산 표시(적용 용적률·요약·캡 안내·직접 수정)만 가볍게 갱신 — 타이핑 포커스를 잃지 않게 */
  function syncFarUI() {
    if (!S.open || !S.inp) return;
    var i = S.inp, z = zoneOf(i.zone), fr = farResult(i, z);
    var sum = $('#msFarSum'); if (sum) sum.innerHTML = farSummaryHTML(fr);
    var farEl = $('#msFar');
    if (farEl) {
      farEl.readOnly = !i.farManual;
      if (document.activeElement !== farEl) farEl.value = String(Math.round(fr.far * 10) / 10);
    }
    var man = $('#msFarManual'); if (man) man.checked = !!i.farManual;
    var warn = $('#msFarCapWarn'); if (warn) { warn.style.display = fr.capped ? '' : 'none'; warn.innerHTML = farCapWarnHTML(fr); }
    var dp = $('#msDonPctTxt'); if (dp) dp.textContent = n1(i.donation) + '%';
    var dout = $('#msInhDonOut'); if (dout) dout.textContent = '+' + n1(fr.inc.donation) + '%p';
  }

  function inputsHTML() {
    var i = S.inp, z = zoneOf(i.zone), u = useOf(i.use);
    var d0 = S.calc || calc();
    var isM2 = i.unit !== 'py';
    /* number input 에는 콤마 없는 원시값을 넣습니다('5,000' 은 브라우저가 거부) */
    var siteShown = String(Math.round((isM2 ? i.siteM2 : i.siteM2 / PY) * 100) / 100);
    /* 대지 가로·세로 — 입력이 없으면 면적과 종횡비로 역산한 값을 보여 줍니다 */
    var sw = num(i.siteW, 0), sd = num(i.siteD, 0);
    if (!(sw > 0 && sd > 0)) {
      var asp = clamp(num(i.aspect, 1.0), 0.2, 5);
      sw = Math.sqrt(i.siteM2 / asp); sd = asp * sw;
    }
    var areaFromDims = sw * sd;
    var dimMismatch = (i.siteW > 0 && i.siteD > 0) ? Math.abs(areaFromDims - i.siteM2) / Math.max(1, i.siteM2) : 0;
    var assetMismatch = (S.assetAreaM2 > 0 && Math.abs(i.siteM2 - S.assetAreaM2) / S.assetAreaM2 > 0.02);
    var h = '';

    h += '<section class="ms-grp"><h4>대지</h4>';
    h += '<div class="ms-field"><label for="msSite">대지면적</label>';
    h += '<div class="ms-unit"><span class="ms-unit-t">' + (isM2 ? '㎡' : '평') + '</span>';
    h += '<input id="msSite" data-k="site" type="number" inputmode="decimal" step="' + (isM2 ? '10' : '1') + '" value="' + esc(siteShown) + '">';
    h += '<button type="button" class="ms-unit-btn" data-unit="' + (isM2 ? 'py' : 'm2') + '" title="단위 전환">' + (isM2 ? '평으로' : '㎡로') + '</button></div></div>';
    h += '<p class="ms-hint ms-area-ref">' + '<b>' + n1(i.siteM2 / PY) + '평</b> · ' + n0(i.siteM2) + '㎡' +
      (!S.asset
        ? ' — <b>물건 미선택 · 임의 기본값</b> (물건을 고르면 그 면적이 들어옵니다)'
        : (S.assetAreaM2 > 0
          ? ' — 물건 면적 <b>' + n1(S.assetAreaM2 / PY) + '평</b>(' + n0(S.assetAreaM2) + '㎡) 그대로'
          : ' — <b>물건 면적 미확인(임의 기본값)</b>')) +
      ' · 기부채납 ' + n1(i.donation) + '% 차감 시 ' + n0(i.siteM2 * (1 - i.donation / 100)) + '㎡</p>';
    if (i._areaUnknown || (!(S.assetAreaM2 > 0) && S.asset)) {
      h += '<p class="ms-warnline">⚠️ 이 물건의 대지면적을 시트에서 찾지 못했습니다 — 아래 5,000㎡는 <b>임의 기본값</b>입니다. 대지면적을 직접 입력하세요.</p>';
    }

    /* ── 대지 형상 (가로×세로) ── */
    h += '<div class="ms-sub-h">대지 형상 <span>가로×세로가 3D·배치도에 그대로 반영</span></div>';
    h += '<div class="ms-grid2">';
    h += '<div class="ms-field"><label for="msSiteW">가로(m)</label><input id="msSiteW" data-k="siteW" type="number" min="1" step="0.1" value="' + esc(Math.round(sw * 10) / 10) + '"></div>';
    h += '<div class="ms-field"><label for="msSiteD">세로(m)</label><input id="msSiteD" data-k="siteD" type="number" min="1" step="0.1" value="' + esc(Math.round(sd * 10) / 10) + '"></div>';
    h += '</div>';
    h += '<div class="ms-chips"><button type="button" class="ms-mini" data-shape="square">정방형</button>' +
      '<button type="button" class="ms-mini" data-shape="rect">장방형 1.6:1</button>' +
      '<button type="button" class="ms-mini" data-shape="long">세장형 2.5:1</button>' +
      '<button type="button" class="ms-mini" data-shape="fromArea">면적에 맞춤</button>' +
      '<button type="button" class="ms-mini" data-preset="jongno">예: 종로플레이스</button></div>';
    h += '<p class="ms-hint">' + n1(sw) + 'm × ' + n1(sd) + 'm = ' + n0(areaFromDims) + '㎡ · 종횡비 ' + n2(sd / Math.max(0.1, sw)) + ' : 1' +
      (Math.abs(sw - sd) / Math.max(sw, sd) < 0.03 ? ' (정방형)' : '') + '</p>';
    if (dimMismatch > 0.02) {
      h += '<p class="ms-warnline">⚠️ 가로×세로(' + n0(areaFromDims) + '㎡)와 대지면적(' + n0(i.siteM2) + '㎡)이 다릅니다. ' +
        '<button type="button" class="ms-link" data-shape="fromArea">면적 기준으로 비율 유지</button></p>';
    }
    if (assetMismatch) {
      h += '<p class="ms-warnline">⚠️ 물건 대지면적 ' + n0(S.assetAreaM2) + '㎡와 다릅니다(입력 ' + n0(i.siteM2) + '㎡). ' +
        '<button type="button" class="ms-link" data-fixarea="1">물건 값으로 맞추기</button></p>';
    }
    h += '</section>';

    h += '<section class="ms-grp"><h4>형상·근거 <span class="ms-grp-s">도면 없이 근사</span></h4>';
    var addr = (S.asset && (S.asset.address || S.asset.name)) || '';
    h += '<p class="ms-hint">신뢰도 순: ① 기준층 도면 업로드 · ② 위성·지도 캡처/외곽선 · ③ 면적만 입력</p>';
    if (addr) {
      var q = encodeURIComponent(addr);
      h += '<div class="ms-chips">' +
        '<a class="ms-mini" href="https://map.kakao.com/?q=' + q + '" target="_blank" rel="noopener noreferrer">카카오맵</a>' +
        '<a class="ms-mini" href="https://map.naver.com/p/search/' + q + '" target="_blank" rel="noopener noreferrer">네이버 지도</a>' +
        '<a class="ms-mini" href="https://www.google.com/maps/@?api=1&amp;map_action=map&amp;basemap=satellite&amp;q=' + q + '" target="_blank" rel="noopener noreferrer">구글 위성</a>' +
        '<a class="ms-mini" href="https://map.kakao.com/link/roadview/' + q + '" target="_blank" rel="noopener noreferrer">로드뷰</a>' +
        '</div>';
      h += '<p class="ms-hint">' + esc(addr) + ' — 지도에서 위성·로드뷰로 외곽·지붕을 확인하고 캡처해 올리세요.</p>';
    } else {
      h += '<p class="ms-hint">물건 주소가 없습니다 — 물건을 선택하거나 아래 외곽선 찍기로 형상을 잡으세요.</p>';
    }
    h += '<div class="ms-field" style="margin-top:6px"><label for="msRoof">지붕 형태</label><select id="msRoof" data-k="roof">' +
      '<option value="flat"' + (i.roof !== 'mech' && i.roof !== 'setback' ? ' selected' : '') + '>평지붕</option>' +
      '<option value="mech"' + (i.roof === 'mech' ? ' selected' : '') + '>평지붕 + 옥탑</option>' +
      '<option value="setback"' + (i.roof === 'setback' ? ' selected' : '') + '>세트백(상부 후퇴)</option></select></div>';
    h += '<div class="ms-chips"><button type="button" class="ms-mini" id="msOutlineOpen">지도에서 외곽선 4~8점 찍기</button>' +
      '<button type="button" class="ms-mini" id="msBldgBtn">건축물대장(무료) 조회</button></div>';
    h += '<div id="msOutlineWrap" class="ms-outline-wrap' + (S.outlineOpen ? '' : ' hidden') + '"><canvas id="msOutline" width="320" height="200"></canvas>' +
      '<div class="ms-outline-acts"><button type="button" class="ms-mini" id="msOutlineApply">이 형상 적용</button>' +
      '<button type="button" class="ms-mini" id="msOutlineClear">지우기</button>' +
      '<span class="ms-hint" id="msOutlineInfo">' + ((S.outlinePts || []).length ? ((S.outlinePts || []).length + '점 찍음') : '점을 찍어 건물 외곽을 그리세요(3점 이상)') + '</span></div></div>';
    h += '<div id="msBldgMsg" class="ms-hint">' + esc(S.bldgMsg || '') + '</div>';
    if (S.bldgForm) {
      h += '<div class="ms-grid2" style="margin-top:6px">' +
        '<div class="ms-field"><label for="msSigCd">시군구코드(5)</label><input id="msSigCd" type="text" placeholder="11110"></div>' +
        '<div class="ms-field"><label for="msBjdCd">법정동코드(5)</label><input id="msBjdCd" type="text" placeholder="10100"></div>' +
        '<div class="ms-field"><label for="msBun">번지(4)</label><input id="msBun" type="text" placeholder="0123"></div>' +
        '<div class="ms-field"><label for="msJi">지(0/1)</label><input id="msJi" type="text" placeholder="0"></div>' +
        '</div><button type="button" class="ms-mini" id="msBldgGo">조회</button>';
    }
    h += '</section>';

    var fr0 = farResult(i, z);
    h += '<section class="ms-grp"><h4>용도지역 <span class="ms-grp-s">서울시 조례 기본 · 법정 상한</span></h4>';
    h += '<div class="ms-field"><select id="msZone" data-k="zone">' + ZONES.map(function (zz) {
      return '<option value="' + zz.k + '"' + (zz.k === i.zone ? ' selected' : '') + '>' + esc(zz.n) +
        (zz.k === 'custom' ? '' : ' (조례 ' + zz.bcr + '% / ' + n0(zz.far) + '% · 상한 ' + n0(zz.maxFar) + '%)') + '</option>';
    }).join('') + '</select></div>';
    h += '<div class="ms-grid2">';
    var bcrShown = (i.bcr != null && i.bcr !== '') ? i.bcr : z.bcr;
    h += '<div class="ms-field"><label for="msBcr">건폐율(%)</label><input id="msBcr" data-k="bcr" type="number" step="1" value="' + esc(bcrShown) + '"></div>';
    h += '<div class="ms-field"><label for="msFarBase">기본 용적률(%)</label><input id="msFarBase" data-k="farBase" type="number" step="10" value="' + esc(fr0.base) + '"></div>';
    h += '</div>';
    h += '<p class="ms-hint">' + (z.k === 'custom' ? '직접 입력' : '서울시 도시계획조례 기본 건폐율 ' + z.bcr + '% · 용적률 ' + n0(z.far) + '%') +
      ' · 법정 상한 건폐율 ' + (z.maxBcr || '-') + '% · 용적률 ' + n0(z.maxFar) + '% (국토계획법 시행령 §84·§85) — 조례·지구단위계획으로 더 낮을 수 있음</p>';
    /* 적용 규정 — 지구단위계획·정비구역·고시 등 (far_data 2026-12-24, seedMass 가 물건에서 넘긴 값) (2026-12-28) */
    if (i._farSrc || i._districts || num(i._hLimit) > 0) {
      h += '<div class="ms-farreg" style="border-left:3px solid #9db4cf;background:#f5f8fb;padding:6px 8px;margin:5px 0;font-size:11.5px;line-height:1.45">' +
        '<b>🏛️ 적용 규정</b>' + (i._farZone ? ' ' + esc(i._farZone) : '') +
        (i._districts ? '<br>' + esc(i._districts) : '') +
        (i._farSrc ? '<br>' + esc(i._farSrc) : '') +
        (num(i._hLimit) > 0 ? '<br>높이 제한 ' + n0(num(i._hLimit)) + 'm 이하(고시 기준)' : '') + '</div>';
    }

    /* ── 조건부 용적률 인센티브 (2026-12-20) ── */
    h += '<div class="ms-sub-h">조건부 용적률 인센티브 <span>기본 용적률에 가산 → 연면적·층수·3D 매스·RLV 연동</span></div>';
    h += '<div class="ms-inh-row"><label class="ms-inh"><input type="checkbox" id="msInhHotel" data-k="inhHotel"' + (i.inhHotel ? ' checked' : '') + '> 🏨 호텔(관광숙박) 완화</label>' +
      '<span class="ms-inh-num">+<input type="number" id="msInhHotelPct" data-k="inhHotelPct" min="0" max="300" step="1" value="' + esc(num(i.inhHotelPct, INH_HOTEL_PCT)) + '">%p</span></div>';
    h += '<p class="ms-hint">용도를 호텔로 고르면 자동으로 켜지고 +' + INH_HOTEL_PCT + '%p 를 제안합니다(다른 용도에서도 켜고 끌 수 있음).</p>';
    h += '<div class="ms-inh-row"><label class="ms-inh"><input type="checkbox" id="msInhDon" data-k="inhDonation"' + (i.inhDonation ? ' checked' : '') + '> 🎁 공공기여(기부채납) 완화</label>' +
      '<span class="ms-inh-num">기부채납 <b id="msDonPctTxt">' + n1(i.donation) + '%</b> × <input type="number" id="msInhDonFactor" data-k="inhDonationFactor" min="0" max="5" step="0.1" value="' + esc(num(i.inhDonationFactor, 1)) + '">배 = <b id="msInhDonOut">+' + n1(fr0.inc.donation) + '%p</b></span></div>';
    h += '<div class="ms-inh-row"><label class="ms-inh"><input type="checkbox" id="msInhEco" data-k="inhEco"' + (i.inhEco ? ' checked' : '') + '> 🌱 친환경·제로에너지(ZEB·G-SEED)</label>' +
      '<span class="ms-inh-num">+<input type="number" id="msInhEcoPct" data-k="inhEcoPct" min="0" max="50" step="1" value="' + esc(num(i.inhEcoPct, INH_ECO_PCT)) + '">%p</span></div>';
    h += '<div class="ms-inh-row"><label class="ms-inh"><input type="checkbox" id="msInhDist" data-k="inhDistrict"' + (i.inhDistrict ? ' checked' : '') + '> 📐 지구단위계획·역세권·특별계획 등</label>' +
      '<span class="ms-inh-num">+<input type="number" id="msInhDistPct" data-k="inhDistrictPct" min="0" max="500" step="5" value="' + esc(num(i.inhDistrictPct, 0)) + '">%p</span></div>';
    h += '<div class="ms-far-sum" id="msFarSum">' + farSummaryHTML(fr0) + '</div>';
    h += '<div class="ms-grid2">';
    h += '<div class="ms-field"><label for="msFar">적용 용적률(%)</label><input id="msFar" data-k="far" type="number" step="10" value="' + esc(Math.round(fr0.far * 10) / 10) + '"' + (i.farManual ? '' : ' readonly') + '></div>';
    h += '<div class="ms-field ms-field-chk"><label class="ms-inh"><input type="checkbox" id="msFarManual" data-k="farManual"' + (i.farManual ? ' checked' : '') + '> 적용 용적률 직접 수정</label></div>';
    h += '</div>';
    h += '<p class="ms-warnline" id="msFarCapWarn" style="' + (fr0.capped ? '' : 'display:none') + '">' + farCapWarnHTML(fr0) + '</p>';
    h += '</section>';

    h += '<section class="ms-grp"><h4>목표 용도</h4><div class="ms-chips">';
    Object.keys(USES).forEach(function (k) {
      h += '<button type="button" class="ms-chip' + (k === i.use ? ' on' : '') + '" data-use="' + k + '">' + USES[k].icon + ' ' + esc(USES[k].n) + '</button>';
    });
    h += '</div><p class="ms-hint">' + esc(u.note) + '</p></section>';

    /* ── 호텔: 성급·객실 수 산출 근거 ── */
    if (i.use === 'hotel') {
      var hg = HOTEL['g' + String(i.hotelGrade || '4')] || HOTEL.g4;
      var rm2 = num(i.roomM2, hg.roomM2) || hg.roomM2;
      var blk = num(i.roomBlockPct, hg.block) || hg.block;
      h += '<section class="ms-grp ms-grp-hl"><h4>호텔 객실 기준 <span class="ms-grp-s">객실 수 산출</span></h4>';
      h += '<div class="ms-chips">';
      ['3', '4', '5'].forEach(function (g) {
        var gg = HOTEL['g' + g];
        h += '<button type="button" class="ms-chip' + (g === String(i.hotelGrade || '4') ? ' on' : '') + '" data-hgrade="' + g + '">' + esc(gg.n) + '</button>';
      });
      h += '</div>';
      h += '<div class="ms-grid2" style="margin-top:7px">';
      h += '<div class="ms-field"><label for="msRoomM2">객실 전용면적(㎡)</label><input id="msRoomM2" data-k="roomM2" type="number" min="18" max="120" step="1" value="' + esc(rm2) + '"></div>';
      h += '<div class="ms-field"><label for="msBlock">객실부 비율(%)</label><input id="msBlock" data-k="roomBlockPct" type="number" min="40" max="88" step="1" value="' + esc(blk) + '"></div>';
      h += '</div>';
      h += '<p class="ms-hint">' + esc(hg.n) + ' 프리셋: 전용 ' + hg.roomM2 + '㎡ · 객실부 ' + hg.block + '% (F&B ' + hg.fb + '% · 연회 ' + hg.banquet + '% · 로비 ' + hg.lobby + '% · BOH 나머지) · 객실부 내 전용률 ' + hg.roomEff + '%</p>';

      h += '<div class="ms-sub-h">산출 근거 <span>도면이 있으면 실측으로</span></div>';
      h += '<div class="ms-chips">';
      h += '<button type="button" class="ms-chip' + (i.plateMode !== 'drawn' ? ' on' : '') + '" data-plate="auto">표준면적 추정</button>';
      h += '<button type="button" class="ms-chip' + (i.plateMode === 'drawn' ? ' on' : '') + '" data-plate="drawn">도면 실측</button>';
      h += '</div>';
      if (i.plateMode === 'drawn') {
        var pw = num(i.plateW, 0), pd = num(i.plateD, 0), pm = num(i.plateM2, 0);
        h += '<div class="ms-grid2" style="margin-top:7px">';
        h += '<div class="ms-field"><label for="msPlateW">기준층 가로(m)</label><input id="msPlateW" data-k="plateW" type="number" min="1" step="0.1" value="' + esc(pw || '') + '"></div>';
        h += '<div class="ms-field"><label for="msPlateD">기준층 세로(m)</label><input id="msPlateD" data-k="plateD" type="number" min="1" step="0.1" value="' + esc(pd || '') + '"></div>';
        h += '<div class="ms-field"><label for="msPlateM2">기준층 면적(㎡)</label><input id="msPlateM2" data-k="plateM2" type="number" min="100" step="10" value="' + esc(pm || '') + '"></div>';
        h += '<div class="ms-field"><label for="msCorePct">코어 비율(%)</label><input id="msCorePct" data-k="corePct" type="number" min="5" max="45" step="1" value="' + esc(num(i.corePct, 100 - i.eff)) + '"></div>';
        h += '</div>';
        h += '<div class="ms-grid2">';
        h += '<div class="ms-field"><label for="msCorePos">코어 위치</label><select id="msCorePos" data-k="corePos">' +
          '<option value="center"' + (i.corePos !== 'end' ? ' selected' : '') + '>중심 코어</option>' +
          '<option value="end"' + (i.corePos === 'end' ? ' selected' : '') + '>편심(단부) 코어</option></select></div>';
        h += '<div class="ms-field"><label for="msFacade">채광 외피 길이(m)</label><input id="msFacade" data-k="facadeM" type="number" min="0" step="1" value="' + esc(num(i.facadeM, 0) || Math.round(2 * ((pw || 30) + (pd || 30)) * 0.9)) + '"></div>';
        h += '</div>';
        var tf0 = d0.towerFootprint || 0;
        var pm0 = pm || (pw > 0 && pd > 0 ? pw * pd : 0);
        if (tf0 > 50 && pm0 > 50 && Math.abs(pm0 - tf0) / tf0 > 0.15) {
          h += '<p class="ms-warnline">⚠️ 도면 기준층 ' + n0(pm0) + '㎡ 와 매스 기준층 ' + n0(tf0) + '㎡ 가 다릅니다 — 층당 객실 수가 왜곡됩니다. ' +
            '<button type="button" class="ms-link" data-fixplate="1">매스 기준층을 도면 값으로 맞추기</button></p>';
        }
        h += '<p class="ms-hint">층 면적·종횡비·코어 비율·채광 외피 길이로 객실 모듈(폭 ' + n2(rm2 / clamp(((pd || 30) - 1.6) / 2, 5.5, 9)) + 'm)을 형상 위에 놓아 층당 객실 수를 셉니다.</p>';
      }
      h += '<p class="ms-hint"><button type="button" class="ms-link" id="msPlanUp">기준층 평면 이미지 올리기</button> — 도면을 배경으로 깔고 모듈 배치를 겹쳐 봅니다(이미지는 이 브라우저에만 머뭄).</p>';
      h += '</section>';
    }

    /* ── 물류: 램프·도크 ── */
    if (i.use === 'logistics') {
      h += '<section class="ms-grp ms-grp-hl"><h4>물류 설비 기준 <span class="ms-grp-s">램프·도크</span></h4>';
      h += '<div class="ms-grid2">';
      h += '<div class="ms-field"><label for="msClearH">유효고(m)</label><input id="msClearH" data-k="clearH" type="number" min="6" max="16" step="0.5" value="' + esc(num(i.clearH, LOGI.clearH)) + '"></div>';
      h += '<div class="ms-field"><label for="msLoad">바닥하중(t/㎡)</label><input id="msLoad" data-k="floorLoad" type="number" min="1" max="5" step="0.1" value="' + esc(num(i.floorLoad, LOGI.floorLoad)) + '"></div>';
      h += '<div class="ms-field"><label for="msSlope">램프 경사(%)</label><input id="msSlope" data-k="rampSlope" type="number" min="8" max="12" step="0.5" value="' + esc(num(i.rampSlope, LOGI.slope)) + '"></div>';
      h += '<div class="ms-field"><label for="msRampW">램프 유효폭(m)</label><input id="msRampW" data-k="rampW" type="number" min="6" max="12" step="0.5" value="' + esc(num(i.rampW, LOGI.rampW)) + '"></div>';
      h += '<div class="ms-field"><label for="msPitch">도크 피치(m)</label><input id="msPitch" data-k="dockPitch" type="number" min="3.5" max="4" step="0.1" value="' + esc(num(i.dockPitch, LOGI.dockPitch)) + '"></div>';
      h += '<div class="ms-field"><label for="msApron">접안장 깊이(m)</label><input id="msApron" data-k="apronD" type="number" min="30" max="35" step="1" value="' + esc(num(i.apronD, LOGI.apronD)) + '"></div>';
      h += '<div class="ms-field"><label for="msDockDay">도크당 처리(대/일)</label><input id="msDockDay" data-k="dockPerDay" type="number" min="6" max="40" step="1" value="' + esc(num(i.dockPerDay, LOGI.dockPerDay)) + '"></div>';
      h += '<div class="ms-field"><label for="msTruckM2">트럭 1대당 면적(㎡)</label><input id="msTruckM2" data-k="m2PerTruck" type="number" min="60" max="600" step="10" value="' + esc(num(i.m2PerTruck, LOGI.m2PerTruck)) + '"></div>';
      h += '</div>';
      h += '<p class="ms-hint">램프 경사 1:8~1:12(12% 이내) · 유효폭 7.5m(2차선) · 도크 피치 3.5~4.0m · 접안장 30~35m(회차 포함) · 바닥하중 1.5~2.5t/㎡</p>';
      h += '</section>';
    }

    h += '<section class="ms-grp"><h4>규모 가정</h4><div class="ms-grid2">';
    h += '<div class="ms-field"><label for="msBase">지하 층수</label><input id="msBase" data-k="basement" type="number" min="0" max="8" step="1" value="' + esc(i.basement) + '"></div>';
    h += '<div class="ms-field"><label for="msFh">기준층 층고(m)</label><input id="msFh" data-k="fh" type="number" min="2.4" max="15" step="0.1" value="' + esc(i.fh) + '"></div>';
    h += '<div class="ms-field"><label for="msEff">전용률(%)</label><input id="msEff" data-k="eff" type="number" min="20" max="100" step="1" value="' + esc(i.eff) + '"></div>';
    h += '<div class="ms-field"><label for="msTr">타워 기준층 비율(%)</label><input id="msTr" data-k="tr" type="number" min="20" max="100" step="5" value="' + esc(Math.round(i.tr * 100)) + '"></div>';
    h += '</div><p class="ms-hint">타워 기준층 비율 = 타워 바닥면적 ÷ 건축면적. 100%면 전면 매스(단일 박스)입니다.</p></section>';

    h += '<section class="ms-grp"><h4>기부채납 · 주차 기준</h4><div class="ms-grid2">';
    h += '<div class="ms-field"><label for="msDon">기부채납률(%)</label><input id="msDon" data-k="donation" type="number" min="0" max="60" step="0.5" value="' + esc(i.donation) + '"></div>';
    if (i.use === 'mixed') {
      h += '<div class="ms-field"><label for="msAvg">세대 전용면적(㎡)</label><input id="msAvg" data-k="avgUnitM2" type="number" min="20" max="300" step="1" value="' + esc(i.avgUnitM2) + '"></div>';
    } else {
      h += '<div class="ms-field"><label for="msAvg">세대 전용면적(㎡)</label><input id="msAvg" data-k="avgUnitM2" type="number" min="20" max="300" step="1" value="' + esc(i.avgUnitM2) + '"></div>';
    }
    h += '</div>';
    if (i.use === 'mixed') {
      h += '<div class="ms-chips"><button type="button" class="ms-mini' + (Math.round(i.avgUnitM2) === 59 ? ' on' : '') + '" data-unitpreset="59">59㎡</button>' +
        '<button type="button" class="ms-mini' + (Math.round(i.avgUnitM2) === 74 ? ' on' : '') + '" data-unitpreset="74">74㎡</button>' +
        '<button type="button" class="ms-mini' + (Math.round(i.avgUnitM2) === 84 ? ' on' : '') + '" data-unitpreset="84">84㎡</button></div>';
    }
    h += '<div class="ms-field" style="margin-top:7px"><label for="msPark">주차 기준</label><select id="msPark" data-k="parkRegime">' +
      '<option value="seoul"' + (i.parkRegime === 'seoul' ? ' selected' : '') + '>서울시 조례 별표2</option>' +
      '<option value="national"' + (i.parkRegime === 'national' ? ' selected' : '') + '>주차장법 시행령 별표1(국토부)</option></select></div>';
    h += '<p class="ms-hint">' + esc(PARK[i.parkRegime === 'national' ? 'national' : 'seoul'].note) + ' — 감면·기계식·부설 조정은 미반영</p></section>';

    h += '<div class="ms-in-acts"><button type="button" class="ms-btn ghost" id="msReset">기본값</button></div>';
    h += '<input type="file" id="msPlanFile" accept="image/*" style="display:none">';
    return h;
  }

  function basisChip(kind) {
    return kind === 'drawn'
      ? '<span class="ms-basis drawn">도면 실측 기반</span>'
      : '<span class="ms-basis est">표준면적 추정 — 도면 입력 시 정확도 향상</span>';
  }

  function outputHTML(d) {
    var i = d.inp;
    var h = '';
    /* KPI */
    h += '<div class="ms-kpis">';
    h += kpi('건축면적', n0(d.buildM2) + '㎡', n0(d.buildM2 / PY) + '평 · 건폐율 ' + n1(d.bcr) + '% · ' + n1(d.geo.bW) + '×' + n1(d.geo.bD) + 'm', d.flags.bcrOver ? 'bad' : '');
    h += kpi('지상 연면적', n0(d.aboveGfa) + '㎡', n0(d.aboveGfa / PY) + '평 · 용적률 ' + n0(d.far) + '%' + ((d.farInc && d.farInc.total > 0) ? ' (기본 ' + n0(d.farBase) + '% + 인센 ' + n1(d.farInc.total) + '%p)' : ''), d.flags.farOver ? 'bad' : '');
    h += kpi('지하 연면적', n0(d.basementM2) + '㎡', 'B' + d.basement + ' · 지하층당 ' + n0(d.buildM2 * 0.92) + '㎡', '');
    h += kpi('총 연면적', n0(d.totalGfa) + '㎡', n0(d.totalGfa / PY) + '평 (지상+지하)', 'strong');
    h += kpi('추정 전용면적', n0(d.effArea) + '㎡', n0(d.effArea / PY) + '평 · 전용률 ' + n1(d.eff) + '%', '');
    h += kpi('지상 층수', d.aboveFloors + '층', '높이 약 ' + n0(d.heightM) + 'm (층고 ' + n1(d.fh) + 'm)' +
      (d.hLimit > 0 ? ' · 고시 높이 제한 ' + n0(d.hLimit) + 'm' + (d.flags.hOver ? ' 초과' : ' 이내') : ''), d.flags.hOver ? 'bad' : '');
    h += kpi('법정 주차', n1(d.parkSlots) + '대', '약 ' + n0(d.parkM2) + '㎡ 필요 · ' + (d.parkFit ? '지하 수용 가능' : '지하 용량 부족'), d.parkFit ? '' : 'bad');
    h += kpi('기준층 면적', n0(d.towerFootprint) + '㎡', '타워 ' + n1(d.towerFloorsExact) + '개층 상당 · ' + n1(d.geo.tW) + '×' + n1(d.geo.tD) + 'm', '');

    if (d.hotel) {
      h += kpi('객실 수', n0(d.rooms) + '실', '', 'strong', esc(d.hotel.grade.n + ' · ' + n0(d.hotel.roomM2) + '㎡/실 · ') + basisChip(d.hotel.basis));
      h += kpi('층당 객실', n0(d.hotel.roomsPerFloor) + '실/층', '채광 외피 ' + n0(d.hotel.facadeCap) + '실 · 면적 한도 ' + n0(d.hotel.areaCap) + '실 중 작은 값', '');
      h += kpi('객실부 면적', n0(d.hotel.roomBlockM2) + '㎡', '지상의 ' + n1(d.hotel.blockPct) + '% · 1실당 연면적 ' + n1(d.hotel.roomGross) + '㎡', '');
      h += kpi('객실층', n0(d.hotel.stdFloors) + '개층', '층당 ' + n0(d.hotel.roomsPerFloor) + '실 × ' + d.hotel.stdFloors + '층 = ' + n0(d.hotel.roomsByFloors) + '실 한도', '');
    }
    if (d.logi) {
      h += kpi('접안 도크', n0(d.logi.docks) + '개', '피치 ' + n1(d.logi.dockPitch) + 'm · 일일 ' + n0(d.logi.trucksPerDay) + '대 처리', 'strong');
      h += kpi('차량 램프', d.logi.rampNeeded ? (n0(d.logi.rampLen) + 'm') : '불필요', d.logi.rampNeeded ? (d.logi.rampType + ' · 경사 1:' + Math.round(100 / d.logi.slopePct)) : '지상 1층 단층 창고', '');
      h += kpi('램프 소요면적', n0(d.logi.rampArea) + '㎡', '폭 ' + n1(d.logi.rampW) + 'm × ' + d.logi.rampLevels + '개층 · 대지의 ' + n1(d.logi.rampShare * 100) + '%', '');
      h += kpi('창고 기준', n1(d.logi.clearH) + 'm / ' + n1(d.logi.floorLoad) + 't', '', '', esc('유효고 / 바닥하중 · ') + basisChip(d.logi.basis));
    }
    if (d.officeM) {
      h += kpi('기준층 임대면적', n0(d.officeM.leasableFloor) + '㎡', '전용률 ' + n1(d.eff) + '% 기준', 'strong');
      h += kpi('코어 면적·비율', n0(d.officeM.coreM2) + '㎡', n1(d.officeM.corePct) + '% (EV·계단·화장실·샤프트)', '');
      h += kpi('층당 인원', n0(d.officeM.personsPerFloor) + '인', '임대면적 12㎡/인 가정', '');
    }
    if (d.mixed) {
      h += kpi('추정 세대수', n0(d.units) + '세대', '전용 ' + n0(d.mixed.unitM2) + '㎡ · 공급 ' + n1(d.mixed.supplyPerUnit) + '㎡', 'strong');
      h += kpi('세대당 주차', n1(d.mixed.coeff) + '대', '전용 ' + n0(d.mixed.unitM2) + '㎡ 구간 계수(0.8~1.2)', '');
    }
    if (d.retailM) {
      h += kpi('1층 임대면적', n0(d.retailM.leasable1F) + '㎡', '건축면적 × 전용률 ' + n1(d.eff) + '%', 'strong');
      h += kpi('층당 매장 수', n0(d.retailM.storesPerFloor) + '개', '매장 150㎡ 기준 개략', '');
    }
    h += '</div>';

    h += '<p class="ms-cap">산출은 대지면적 × 법정(또는 입력) 건폐율·용적률의 단순 곱과 층고·전용률 가정으로 계산했습니다. ' + esc(DISCLAIM) + '</p>';

    /* 탭: 3D / 단면 / 배치 / 층별 / 계획지표 / 주차 */
    h += '<div class="ms-tabs" role="tablist">';
    h += tabBtn('iso', '🧊 3D 매스', true);
    h += tabBtn('sec', '📐 단면·배분', false);
    h += tabBtn('plan', '🗺️ 배치(평면)', false);
    h += tabBtn('flr', '🧾 층별 내역', false);
    h += tabBtn('meet', '📋 계획 지표', false);
    h += tabBtn('park', '🅿️ 주차·체크', false);
    h += tabBtn('dxf', '📐 도면(DXF)', false);
    h += '</div>';

    /* 3D 패널 */
    h += '<section class="ms-pane" data-pane="iso">';
    h += '<div class="ms-view-bar">';
    h += '<button type="button" class="ms-vb on" data-view="iso">등각(조감)</button>';
    h += '<button type="button" class="ms-vb" data-view="front">정면</button>';
    h += '<button type="button" class="ms-vb" data-view="top">상부(지붕)</button>';
    h += '<button type="button" class="ms-vb" data-view="eye">눈높이</button>';
    h += '<span class="ms-vb-sep"></span>';
    h += '<button type="button" class="ms-vb" data-rot="-15" title="왼쪽으로 회전">⟲</button>';
    h += '<button type="button" class="ms-vb" data-rot="15" title="오른쪽으로 회전">⟳</button>';
    h += '<label class="ms-vb-check"><input type="checkbox" id="msBasement"' + (S.showBasement ? ' checked' : '') + '> 지하 표시</label>';
    h += '<span class="ms-vb-sep"></span>';
    h += '<button type="button" class="ms-vb" id="msPng">⬇ PNG 저장</button>';
    h += '<button type="button" class="ms-vb v3d" id="msView3D" data-mass3d="1" title="브이월드 3D 지도 위에 이 가설계 매스를 반투명으로 겹쳐 띄웁니다 (물건 좌표 필요)">🏗️ 3D 매스 보기</button>';
    h += '<button type="button" class="ms-vb main" id="msShot">📸 캡처해서 조감도로</button>';
    h += '</div>';
    h += '<div class="ms-canvas-wrap"><canvas id="msCanvas" class="ms-canvas" width="900" height="520" aria-label="등각투영 3D 매스 조감도"></canvas>';
    h += '<div class="ms-canvas-hint">드래그: 회전 · 휠: 확대 · 더블클릭: 초기화</div></div>';
    h += '<div class="ms-legend">' + legendHTML(d) + '</div>';
    h += '</section>';

    /* 단면 */
    h += '<section class="ms-pane hidden" data-pane="sec">' + sectionHTML(d) + '</section>';

    /* 배치(평면) */
    h += '<section class="ms-pane hidden" data-pane="plan">' + planHTML(d) + '</section>';

    /* 층별 */
    h += '<section class="ms-pane hidden" data-pane="flr">' + floorsTableHTML(d) + '</section>';

    /* 계획 지표 */
    h += '<section class="ms-pane hidden" data-pane="meet">' + planTableHTML(d) + '</section>';

    /* 주차 */
    h += '<section class="ms-pane hidden" data-pane="park">' + parkHTML(d) + '</section>';

    /* 도면(DXF) 파이프라인 — 8단계 도면 기반 3D·물량·하중·공사비·공정표 (2026-12-29) */
    h += '<section class="ms-pane hidden" data-pane="dxf"><div id="msDxfRoot" class="ms-dxf-root"></div></section>';

    /* 액션 */
    h += '<div class="ms-acts">';
    h += '<button type="button" class="ms-btn v3d" data-mass3d="1" title="브이월드 3D 지도 위에 이 가설계 매스를 반투명으로 겹쳐 띄웁니다 (물건 좌표 필요)">🏗️ 3D 매스 보기</button>';
    h += '<button type="button" class="ms-btn main" id="msToCase">📊 사업수지(IRR·역산 매입가)로</button>';
    if (d.inp.use === 'mixed') h += '<button type="button" class="ms-btn" id="msToRlv" title="공동주택 분양형만 쓰는 RLV(감당 지가) 화면입니다">🏗 공동주택 분양 RLV</button>';
    h += '<button type="button" class="ms-btn" id="msToInc">💰 운영 수익형(밸류에이션)</button>';
    h += '<button type="button" class="ms-btn" id="msAiText">🤖 AI HBU 대안 비교표</button>';
    h += '<button type="button" class="ms-btn" id="msAiImg">🖼 AI 조감도·투시도</button>';
    h += '</div>';
    h += '<div id="msAiImgPane" class="ms-aipane hidden"></div>';
    h += '<p class="ms-disclaim2">※ ' + esc(DISCLAIM) + ' 생성형 AI 이미지는 개념 참고용이며 실제 설계·인허가 결과와 무관합니다.</p>';
    return h;
  }

  function kpi(label, value, sub, cls, subHtml) {
    return '<div class="ms-kpi' + (cls ? ' ' + cls : '') + '"><span class="ms-kpi-l">' + esc(label) + '</span>' +
      '<span class="ms-kpi-v">' + value + '</span><span class="ms-kpi-s">' + (subHtml || esc(sub)) + '</span></div>';
  }
  function tabBtn(k, label, on) {
    return '<button type="button" class="ms-tab' + (on ? ' on' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-tab="' + k + '">' + label + '</button>';
  }
  function legendHTML(d) {
    var seen = {}, out = [];
    d.levels.forEach(function (l) { if (!l.below && !seen[l.use]) { seen[l.use] = 1; out.push(l.use); } });
    out.push('parking');
    return out.map(function (k) {
      return '<span class="ms-lg"><i style="background:' + (C[k] || '#999') + '"></i>' + esc(USE_LABEL[k] || k) + '</span>';
    }).join('') + '<span class="ms-lg"><i class="ms-lg-line"></i>층 구분선</span>';
  }

  /* ─────────────────────── 6-b. 배치(평면) 도해 ─────────────────────── */
  /* 대지 가로×세로를 그대로 축척해 그리고, 그 위에 건축면적·코어·객실 모듈·
     도크·램프를 앉혀 "이 형상에서 몇 개가 들어가는가"를 눈으로 확인합니다. */
  function planHTML(d) {
    var W = 760, H = 360, pad = 30;
    var sc = Math.min((W - 2 * pad) / Math.max(1, d.siteW), (H - 2 * pad) / Math.max(1, d.siteD));
    var cx = W / 2, cy = H / 2;
    var px = function (x) { return cx + x * sc; }, py = function (y) { return cy - y * sc; };
    var siteW2 = d.siteW / 2, siteD2 = d.siteD / 2;
    var svg = '<svg class="ms-plan" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="대지 배치 평면도">';
    svg += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#fbfdff"/>';
    /* 대지 */
    svg += '<rect x="' + px(-siteW2) + '" y="' + py(siteD2) + '" width="' + (d.siteW * sc) + '" height="' + (d.siteD * sc) +
      '" fill="#eef3f9" stroke="#9fb3cc" stroke-width="1.2"/>';
    /* 건축면적 */
    var bw = d.geo.bW, bd = d.geo.bD;
    var fpColor = d.use.k === 'hotel' ? C.hotel : (d.use.k === 'logistics' ? C.logistics : C.office);
    svg += '<rect x="' + px(-bw / 2) + '" y="' + py(bd / 2) + '" width="' + (bw * sc) + '" height="' + (bd * sc) +
      '" fill="' + fpColor + '" fill-opacity=".26" stroke="' + fpColor + '" stroke-width="1.6"/>';

    if (d.hotel) {
      var ht = d.hotel;
      var tW = ht.plateMode ? ht.plateW : d.geo.tW;
      var tD = ht.plateMode ? ht.plateD : d.geo.tD;
      var coreW = Math.sqrt(ht.corePct / 100) * tW, coreD = Math.min(tD * 0.55, coreW * 1.6);
      svg += '<rect x="' + px(-tW / 2) + '" y="' + py(tD / 2) + '" width="' + (tW * sc) + '" height="' + (tD * sc) +
        '" fill="' + C.hotel + '" fill-opacity=".1" stroke="' + C.hotel + '" stroke-width="1"/>';
      /* 객실 모듈 — 양쪽 채광면에 bay 폭으로 앉힙니다 */
      var bay = ht.bayW * sc, dep = Math.min(ht.roomDepth, (tD - ht.corridorW) / 2) * sc;
      var half = Math.max(0, Math.floor((tW - coreW) / 2 / ht.bayW));
      var x0 = -tW / 2;
      for (var s2 = 0; s2 < 2; s2++) {
        for (var k2 = 0; k2 < half; k2++) {
          var xk = (s2 === 0) ? x0 + k2 * ht.bayW : (tW / 2 - (k2 + 1) * ht.bayW);
          svg += '<rect x="' + px(xk) + '" y="' + (py(tD / 2) + 1) + '" width="' + bay + '" height="' + dep +
            '" fill="#fff" stroke="' + C.hotel + '" stroke-width=".5" fill-opacity=".85"/>';
          svg += '<rect x="' + px(xk) + '" y="' + (py(-tD / 2) - dep) + '" width="' + bay + '" height="' + dep +
            '" fill="#fff" stroke="' + C.hotel + '" stroke-width=".5" fill-opacity=".85"/>';
        }
      }
      /* 코어 · 복도 */
      svg += '<rect x="' + px(-coreW / 2) + '" y="' + py(coreD / 2) + '" width="' + (coreW * sc) + '" height="' + (coreD * sc) +
        '" fill="#54657a" fill-opacity=".55"/>';
      svg += '<text x="' + px(0) + '" y="' + (py(0) + 3) + '" text-anchor="middle" class="ms-sec-gl" fill="#fff">코어 ' + n0(ht.corePct) + '%</text>';
      svg += '<text x="' + px(0) + '" y="' + (py(0) + 14) + '" text-anchor="middle" class="ms-sec-tick">복도 ' + n1(ht.corridorW) + 'm</text>';
      svg += '<text x="' + px(-tW / 2 + ht.bayW / 2) + '" y="' + (py(tD / 2) - 4) + '" class="ms-sec-tick">모듈 ' + n1(ht.bayW) + '×' + n1(ht.roomDepth) + 'm</text>';
      svg += '<text x="' + px(tW / 2 + 3) + '" y="' + py(tD / 2 + 6) + '" class="ms-sec-gl">기준층 ' + n0(ht.plateM2) + '㎡ · ' + n0(ht.plateW) + '×' + n0(ht.plateD) + 'm</text>';
    }

    if (d.logi) {
      /* 도크 — 남측 외괴에 피치대로 */
      var pitchPx = d.logi.dockPitch * sc;
      var nDock = d.logi.docks;
      var stripX = -Math.min(bw / 2, (nDock * d.logi.dockPitch) / 2);
      var apPx = Math.min(d.siteD / 2 - bd / 2, d.logi.apronD) * sc;
      svg += '<rect x="' + px(-bw / 2) + '" y="' + (py(-bd / 2) + 1) + '" width="' + (bw * sc) + '" height="' + Math.max(4, apPx) +
        '" fill="#dde8f4" fill-opacity=".7" stroke="#9fb3cc" stroke-dasharray="3 3"/>';
      for (var dk = 0; dk < nDock; dk++) {
        var dx = stripX + dk * d.logi.dockPitch;
        svg += '<rect x="' + px(dx) + '" y="' + (py(-bd / 2) + 1) + '" width="' + Math.max(2, pitchPx - 1.5) + '" height="6" fill="#7c8b99"/>';
      }
      svg += '<text x="' + px(stripX) + '" y="' + (py(-bd / 2) + Math.max(12, apPx - 4)) + '" class="ms-sec-gl">도크 ' + nDock + '개 · 피치 ' + n1(d.logi.dockPitch) + 'm · 접안장 ' + n1(d.logi.apronD) + 'm</text>';
      /* 램프 — 동측 외부 경사로 */
      var roomN = Math.max(0, (d.siteD - bd) / 2 - 2);          /* 건물 북측에 남는 여유 */
      var rw = Math.min(d.logi.rampW, Math.max(4, bw * 0.08)) * sc;
      var rl = Math.min(d.logi.rampLen, Math.max(6, roomN)) * sc;
      if (d.logi.rampNeeded) {
        svg += '<rect x="' + (px(bw / 2) - rw - 2) + '" y="' + (py(bd / 2) - rl) + '" width="' + rw + '" height="' + Math.max(2, rl) +
          '" fill="#c9d6e6" stroke="#7c8b99" stroke-width=".8"/>';
        for (var rr = 8; rr < rl; rr += 9) {
          svg += '<line x1="' + (px(bw / 2) - rw - 2) + '" y1="' + (py(bd / 2) - rl + rr) + '" x2="' + (px(bw / 2) - 2) + '" y2="' + (py(bd / 2) - rl + rr) + '" stroke="#8fa3bb" stroke-width=".5"/>';
        }
        svg += '<text x="' + (px(bw / 2) - rw - 4) + '" y="' + (py(bd / 2) - rl - 4) + '" text-anchor="end" class="ms-sec-gl">램프 ' + n0(d.logi.rampLen) + 'm' + (rl < d.logi.rampLen * sc - 1 ? '(도해 축약)' : '') + '</text>';
      }
    }

    /* 대지 치수 */
    svg += '<line x1="' + px(-siteW2) + '" y1="' + (py(-siteD2) + 14) + '" x2="' + px(siteW2) + '" y2="' + (py(-siteD2) + 14) + '" stroke="#5b6b7f" stroke-width="1"/>';
    svg += '<text x="' + px(0) + '" y="' + (py(-siteD2) + 26) + '" text-anchor="middle" class="ms-sec-gl">가로 ' + n1(d.siteW) + 'm</text>';
    svg += '<line x1="' + (px(siteW2) + 12) + '" y1="' + py(-siteD2) + '" x2="' + (px(siteW2) + 12) + '" y2="' + py(siteD2) + '" stroke="#5b6b7f" stroke-width="1"/>';
    svg += '<text x="' + (px(siteW2) + 16) + '" y="' + py(0) + '" class="ms-sec-gl" transform="rotate(90 ' + (px(siteW2) + 16) + ' ' + py(0) + ')" text-anchor="middle">세로 ' + n1(d.siteD) + 'm</text>';
    svg += '<text x="' + (W - 24) + '" y="26" class="ms-sec-gl">N ↑</text>';
    svg += '</svg>';

    var tag = d.hotel ? ((d.hotel.plateMode ? '도면 실측' : '표준면적 추정') + ' · 기준층 ' + n0(d.hotel.plateM2) + '㎡ · 층당 ' + d.hotel.roomsPerFloor + '실') :
      (d.logi ? ('도크 ' + d.logi.docks + '개 · 램프 ' + (d.logi.rampNeeded ? n0(d.logi.rampLen) + 'm' : '불필요')) : '');
    var img = S.planImg ? '<img class="ms-plan-img" src="' + S.planImg + '" alt="기준층 평면">' : '';
    return '<div class="ms-plan-wrap">' + img + '<div class="ms-plan-svg">' + svg + '</div></div>' +
      '<div class="ms-sec-meta">대지 ' + n1(d.siteW) + '×' + n1(d.siteD) + 'm (' + n0(d.siteW * d.siteD) + '㎡) · 건축면적 ' + n0(d.buildM2) + '㎡ (' + n1(d.geo.bW) + '×' + n1(d.geo.bD) + 'm) · 지상 ' + d.aboveFloors + '층<br>' +
      '<span>' + (tag ? esc(tag) + ' · ' : '') + '객실 모듈·도크·램프는 입력 치수로 앉힌 개략 배치이며 실시설계 배치도가 아닙니다.</span>' +
      (d.hotel ? '<br><span>' + (S.planImg ? '올린 평면(' + esc(S.planName || '이미지') + ')을 배경으로 겹쳐 표시 중 — 평면이 정방향·정비척인지 확인하세요.' : '기준층 평면 이미지를 올리면 이 도해의 배경으로 깔립니다.') + '</span>' : '') +
      '</div>';
  }

  /* ─────────────────────── 6-c. 계획 지표 표 (공통 구조) ─────────────────────── */
  function planTableHTML(d) {
    var rows = [];
    function push(group, label, value, basis, note) { rows.push({ g: group, l: label, v: value, b: basis, n: note || '' }); }
    var bg = d.dimsGiven ? 'drawn' : 'est';
    push('대지·규모', '대지면적', n0(d.siteM2) + '㎡ (' + n0(d.siteM2 / PY) + '평)', d.dimsGiven ? 'drawn' : 'est', '가로 ' + n1(d.siteW) + 'm × 세로 ' + n1(d.siteD) + 'm · 종횡비 ' + n2(d.siteD / Math.max(0.1, d.siteW)));
    push('대지·규모', '건축면적', n0(d.buildM2) + '㎡', bg, '건폐율 ' + n1(d.bcr) + '% → ' + n1(d.geo.bW) + '×' + n1(d.geo.bD) + 'm');
    push('대지·규모', '지상 연면적', n0(d.aboveGfa) + '㎡', '', '용적률 ' + n0(d.far) + '%');
    push('대지·규모', '기준층(타워) 면적', n0(d.towerFootprint) + '㎡', '', '타워 비율 ' + n1(d.tr * 100) + '%');
    push('대지·규모', '지상/지하 층수', d.aboveFloors + '층 / B' + d.basement, '', '층고 ' + n1(d.fh) + 'm · 높이 ' + n0(d.heightM) + 'm');
    push('대지·규모', '전용률', n1(d.eff) + '%', '', '추정 전용 ' + n0(d.effArea) + '㎡');

    if (d.hotel) {
      var ht = d.hotel;
      push('호텔', '성급 / 객실 전용면적', ht.grade.n + ' / ' + n0(ht.roomM2) + '㎡', ht.basis, '객실 1실당 연면적 ' + n1(ht.roomGross) + '㎡(객실부 내 전용률 ' + ht.grade.roomEff + '%)');
      push('호텔', '객실부 면적 / 비율', n0(ht.roomBlockM2) + '㎡ / ' + n1(ht.blockPct) + '%', ht.basis, '지상 연면적 대비');
      push('호텔', '부대시설 면적', 'F&B ' + n0(ht.fbM2) + ' · 연회 ' + n0(ht.banM2) + ' · 로비 ' + n0(ht.lobM2) + ' · BOH ' + n0(ht.bohM2) + '㎡', '', '성급 프리셋 비중');
      push('호텔', '기준층 객실 배치', ht.roomsPerFloor + '실/층', ht.basis, '외피 ' + n0(ht.facadeCap) + '실 vs 면적 ' + n0(ht.areaCap) + '실 중 작은 값 · 모듈 ' + n1(ht.bayW) + '×' + n1(ht.roomDepth) + 'm · 복도 ' + n1(ht.corridorW) + 'm');
      push('호텔', '객실층 / 총 객실수', ht.stdFloors + '개층 / ' + n0(d.rooms) + '실', ht.basis, '면적 기준 ' + n0(ht.roomsByArea) + '실 · 층 기준 ' + n0(ht.roomsByFloors) + '실 중 작은 값');
      push('호텔', '채광 외피 길이', n0(ht.facadeM) + 'm', ht.basis, '코어 ' + n0(ht.corePct) + '% (' + (ht.corePos === 'end' ? '편심' : '중심') + ')');
    }
    if (d.logi) {
      var lg = d.logi;
      push('물류', '유효고 / 바닥하중', n1(lg.clearH) + 'm / ' + n1(lg.floorLoad) + 't/㎡', lg.basis, '지상 ' + lg.floors + '층 창고');
      push('물류', '차량 램프', lg.rampNeeded ? lg.rampType : '불필요', lg.basis, lg.rampNeeded ? ('경사 1:' + Math.round(100 / lg.slopePct) + '(' + n1(lg.slopePct) + '%) · 유효폭 ' + n1(lg.rampW) + 'm') : '1층 창고는 지상 접안');
      push('물류', '램프 연장 / 소요면적', lg.rampNeeded ? (n0(lg.rampLen) + 'm / ' + n0(lg.rampArea) + '㎡') : '-', lg.basis, lg.rampNeeded ? ('층고 ' + n1(d.fh) + 'm ÷ 경사 · ' + lg.rampLevels + '개층 × 폭 · 대지의 ' + n1(lg.rampShare * 100) + '%') : '');
      push('물류', '접안 도크 수', n0(lg.docks) + '개', lg.basis, '처리량 ' + n0(lg.docksByFlow) + '개 vs 둘레 ' + n0(lg.docksByPerim) + '개 중 작은 값');
      push('물류', '도크 피치 / 접안장', n1(lg.dockPitch) + 'm / ' + n1(lg.apronD) + 'm', '', '접안장 면적 ' + n0(lg.apronM2) + '㎡(회차 포함)');
      push('물류', '일일 처리', n0(lg.trucksPerDay) + '대/일', lg.basis, '도크당 ' + n0(lg.dockPerDay) + '대 · 트럭 1대당 ' + n0(num(d.inp.m2PerTruck, LOGI.m2PerTruck)) + '㎡');
    }
    if (d.officeM) {
      push('오피스', '코어 비율', n1(d.officeM.corePct) + '%', '', n0(d.officeM.coreM2) + '㎡ — EV·계단·화장실·샤프트');
      push('오피스', '기준층 임대면적', n0(d.officeM.leasableFloor) + '㎡', d.officeM.basis, '전용률 ' + n1(d.eff) + '%');
      push('오피스', '층당 인원', n0(d.officeM.personsPerFloor) + '인', '', '임대면적 12㎡/인');
      push('오피스', '총 임대면적', n0(d.officeM.leasableTotal) + '㎡', '', '지상 연면적 × 전용률');
    }
    if (d.mixed) {
      push('주거복합', '세대 전용면적 / 공급면적', n0(d.mixed.unitM2) + '㎡ / ' + n1(d.mixed.supplyPerUnit) + '㎡', 'est', '전용률 68% 가정');
      push('주거복합', '추정 세대수', n0(d.units) + '세대', 'est', '상부 주거 연면적 ' + n0(d.towerArea) + '㎡ ÷ 세대당 공급면적');
      push('주거복합', '세대당 주차', n1(d.mixed.coeff) + '대', '', '전용 60㎡ 미만 0.8 · 85㎡ 미만 1.0 · 이상 1.2');
    }
    if (d.retailM) {
      push('리테일', '1층 임대면적', n0(d.retailM.leasable1F) + '㎡', d.retailM.basis, '건축면적 ' + n0(d.retailM.oneF) + '㎡ × 전용률');
      push('리테일', '층당 매장 수', n0(d.retailM.storesPerFloor) + '개', 'est', '매장 150㎡ 기준 개략');
    }
    push('주차·법규', '법정 주차대수', n1(d.parkSlots) + '대', '', d.parkLabel + ' · 필요 면적 ' + n0(d.parkM2) + '㎡ (' + (d.parkFit ? '지하 수용 가능' : '지하 용량 부족') + ')');

    var h = '<div class="ms-tbl-wrap"><table class="ms-tbl"><thead><tr><th>구분</th><th>지표</th><th>값</th><th>산출 근거</th></tr></thead><tbody>';
    var lastG = '';
    rows.forEach(function (r) {
      h += '<tr><td class="b">' + (r.g === lastG ? '' : esc(r.g)) + '</td><td>' + esc(r.l) + '</td><td class="num b">' + r.v + '</td>' +
        '<td class="memo">' + (r.b ? (r.b === 'drawn' ? '📐 도면 실측 · ' : '≈ 추정 · ') : '') + esc(r.n) + '</td></tr>';
      lastG = r.g;
    });
    h += '</tbody></table></div>';
    h += '<p class="ms-hint">📐 <b>도면 실측</b> = 입력한 기준층 치수·코어·외피에서 모듈을 세어 산출 · ≈ <b>추정</b> = 표준면적 나눗셈. ' +
      '도면(기준층 평면)을 올리고 치수를 넣으면 추정 항목이 실측으로 바뀝니다.</p>';
    return h;
  }

  /* ─────────────────────────── 6. 단면 SVG ─────────────────────────── */
  /* 층을 낱개로 그리면 선이 많아 안 보이므로, 같은 용도가 이어지는 구간을
     한 밴드로 묶고 5개층마다 얇은 층선만 넣습니다. */
  function secGroups(d) {
    var groups = [];
    var below = d.levels.filter(function (l) { return l.below; });
    if (below.length) {
      groups.push({ below: true, use: 'parking', n: below.length,
        y0: below[0].y0, y1: 0, areaM2: below[0].areaM2 });
    }
    d.levels.filter(function (l) { return !l.below; }).forEach(function (l) {
      var last = groups[groups.length - 1];
      if (last && !last.below && last.use === l.use && Math.abs(last.areaM2 - l.areaM2) < 0.5) {
        last.y1 = l.y1; last.n++;
      } else {
        groups.push({ below: false, use: l.use, n: 1, y0: l.y0, y1: l.y1, areaM2: l.areaM2 });
      }
    });
    return groups;
  }

  function floorRange(g, d) {
    if (g.below) return 'B' + g.n + '~B1';
    var top = Math.round(g.y1 / d.fh), bot = top - g.n + 1;
    return (g.n === 1) ? (top + 'F') : (bot + '~' + top + 'F');
  }

  function sectionHTML(d) {
    var W = 760, padL = 66, padR = 168, padT = 16, padB = 30;
    var H = 320;
    var totalH = d.heightM + d.basement * 3.6;
    var usableH = H - padT - padB;
    var scaleY = usableH / Math.max(totalH, 10);
    var zeroY = padT + d.heightM * scaleY;
    var maxW = W - padL - padR;
    var wOf = function (m2) { return Math.max(8, maxW * Math.sqrt(clamp(m2 / d.siteM2, 0.02, 1))); };
    var svg = '<svg class="ms-sec" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="층별 용도 배분 단면도">';
    svg += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#fbfdff"/>';

    /* 밴드 계산 → 라벨은 오른쪽 열에서 겹치지 않게 아래로 밀어 배치(리더선) */
    var bands = secGroups(d).map(function (g) {
      var yTop = padT + (d.heightM - g.y1) * scaleY;
      var yBot = padT + (d.heightM - g.y0) * scaleY;
      return { g: g, yTop: yTop, hgt: Math.max(7, yBot - yTop), w: wOf(g.areaM2), x: padL + (maxW - wOf(g.areaM2)) / 2 };
    }).sort(function (a, b) { return a.yTop - b.yTop; });   /* 위층부터 → 라벨도 위에서 아래로 */
    var lastLabY = -1e9;
    bands.forEach(function (b) {
      var g = b.g, yTop = b.yTop, hgt = b.hgt, w = b.w, x = b.x;
      svg += '<rect x="' + x + '" y="' + yTop + '" width="' + w + '" height="' + hgt + '" fill="' + (C[g.use] || '#9aa6b4') + '"' +
        (g.below ? ' opacity=".62"' : '') + ' stroke="rgba(255,255,255,.85)" stroke-width="1"/>';
      var step = (g.below ? 1 : (g.use === 'retail' || g.use === 'lobby' ? 1 : 5));
      for (var k = step; k < g.n; k += step) {
        var yy = padT + (d.heightM - (g.y0 + k * d.fh)) * scaleY;
        svg += '<line x1="' + x + '" y1="' + yy + '" x2="' + (x + w) + '" y2="' + yy + '" stroke="rgba(255,255,255,.55)" stroke-width=".8"/>';
      }
      svg += '<text x="' + (padL - 8) + '" y="' + (yTop + hgt / 2 + 3.5) + '" text-anchor="end" class="ms-sec-lab">' + esc(floorRange(g, d)) + '</text>';

      /* 오른쪽 라벨 — 최소 24px 간격 확보 */
      var desired = yTop + hgt / 2 + 1;
      var labY = Math.max(desired, lastLabY + 24);
      lastLabY = labY;
      var lx = padL + maxW + 12;
      if (Math.abs(labY - desired) > 1.5) {
        svg += '<line x1="' + (x + w) + '" y1="' + desired.toFixed(1) + '" x2="' + (lx - 4) + '" y2="' + (labY - 3.5).toFixed(1) + '" stroke="#c7d2e0" stroke-width=".8"/>';
      }
      svg += '<text x="' + lx + '" y="' + labY + '" class="ms-sec-area"><tspan class="ms-sec-use">' +
        esc(USE_LABEL[g.use] || g.use) + '</tspan> · ' + n0(g.areaM2) + '㎡/층</text>';
      svg += '<text x="' + lx + '" y="' + (labY + 11) + '" class="ms-sec-area2">' +
        ((g.use === 'hotel' && d.hotel) ? (g.n + '개층 · ' + d.hotel.roomsPerFloor + '실/층 · 합 ' + n0(g.areaM2 * g.n) + '㎡') : (g.n + '개층 · 합 ' + n0(g.areaM2 * g.n) + '㎡')) + '</text>';
      lastLabY = labY + 11;
    });

    /* 지상선 */
    svg += '<line x1="' + padL + '" y1="' + zeroY + '" x2="' + (padL + maxW + 6) + '" y2="' + zeroY + '" stroke="#5b6b7f" stroke-width="1.2"/>';
    /* 높이 눈금 */
    [0.5, 1].forEach(function (f) {
      var yy = padT + (d.heightM - d.heightM * f) * scaleY;
      svg += '<line x1="' + (padL - 2) + '" y1="' + yy + '" x2="' + padL + '" y2="' + yy + '" stroke="#c7d2e0"/>';
      svg += '<text x="6" y="' + (yy + 3) + '" class="ms-sec-tick">' + n0(d.heightM * f) + 'm</text>';
    });
    /* 옥상선 */
    svg += '<line x1="' + (padL - 6) + '" y1="' + padT + '" x2="' + (padL + maxW + 6) + '" y2="' + padT + '" stroke="#b9c7d8" stroke-dasharray="3 3"/>';

    /* 물류 — 차량 램프·도크 단면 표시 */
    if (d.logi) {
      var lg = d.logi;
      if (lg.rampNeeded) {
        var runPx = Math.min(maxW * 0.42, Math.max(30, (lg.rampLen / Math.max(1, d.siteD)) * maxW * 0.4));
        var rx0 = padL + 6, ry0 = zeroY - 1, ry1 = zeroY - d.fh * scaleY;
        svg += '<line x1="' + rx0 + '" y1="' + ry0 + '" x2="' + (rx0 + runPx) + '" y2="' + ry1 + '" stroke="#7c8b99" stroke-width="3" stroke-linecap="round"/>';
        svg += '<line x1="' + (rx0 + runPx) + '" y1="' + ry1 + '" x2="' + (rx0 + runPx + 22) + '" y2="' + ry1 + '" stroke="#7c8b99" stroke-width="3" stroke-linecap="round"/>';
        svg += '<text x="' + (rx0 + 2) + '" y="' + (ry1 - 5) + '" class="ms-sec-gl">차량 램프 1:' + Math.round(100 / lg.slopePct) + ' · ' + n0(lg.rampLen) + 'm</text>';
      }
      /* 도크 1개 표시(대표) — 지상 접안 높이 */
      var dkx = padL + maxW * 0.5, dkW = 26, dkH = Math.max(8, 1.2 * scaleY);
      svg += '<rect x="' + dkx + '" y="' + (zeroY - dkH) + '" width="' + dkW + '" height="' + dkH + '" fill="#7c8b99" fill-opacity=".85"/>';
      svg += '<text x="' + (dkx + dkW + 4) + '" y="' + (zeroY - 3) + '" class="ms-sec-gl">도크 ' + lg.docks + '개 · 접안장 ' + n1(lg.apronD) + 'm</text>';
    }
    svg += '</svg>';
    return '<div class="ms-sec-wrap">' + svg + '</div>' +
      '<div class="ms-sec-meta">지상 ' + d.aboveFloors + '층 · 높이 ' + n0(d.heightM) + 'm · 지하 ' + d.basement + '층 · 기준층 ' + n0(d.towerFootprint) + '㎡ (가로선 = 지상 0m)<br>' +
      '<span>막대 너비 = 그 층 바닥면적의 제곱근 비례 — 상부로 갈수록 좁아지는 타워 형태를 보여줍니다. 층선은 5개층 간격.</span></div>';
  }

  /* ─────────────────────────── 7. 층별 표 ─────────────────────────── */
  function floorsTableHTML(d) {
    var rows = d.levels.slice().sort(function (a, b) { return b.y0 - a.y0; });
    var h = '<div class="ms-tbl-wrap"><table class="ms-tbl"><thead><tr><th>층</th><th>용도</th><th>바닥면적(㎡)</th><th>바닥면적(평)</th><th>층고(m)</th><th>비고</th></tr></thead><tbody>';
    rows.forEach(function (l) {
      h += '<tr' + (l.below ? ' class="below"' : '') + '><td class="b">' + esc(l.label) + '</td>' +
        '<td><span class="ms-dot" style="background:' + (C[l.use] || '#999') + '"></span>' + esc(USE_LABEL[l.use] || l.use) + '</td>' +
        '<td class="num">' + n0(l.areaM2) + '</td><td class="num">' + n0(l.areaM2 / PY) + '</td>' +
        '<td class="num">' + n1(l.y1 - l.y0) + '</td><td class="memo">' + esc(l.note || (l.below ? '주차·기계(외곽 92%)' : '')) + '</td></tr>';
    });
    h += '</tbody><tfoot><tr><th colspan="2">합계 (지상 ' + n0(d.aboveGfa) + ' + 지하 ' + n0(d.basementM2) + ')</th>' +
      '<td class="num">' + n0(d.totalGfa) + '</td><td class="num">' + n0(d.totalGfa / PY) + '</td><td></td><td class="memo">추정 전용 ' + n0(d.effArea) + '㎡</td></tr></tfoot></table></div>';
    h += '<p class="ms-hint">층고는 3.6m(지하)·' + n1(d.fh) + 'm(지상) 가정입니다. 상부 타워는 기준층 ' + n0(d.towerFootprint) + '㎡ × ' + n1(d.towerFloorsExact) + '개층 상당으로 배분했습니다.</p>';
    return h;
  }

  /* ─────────────────────────── 8. 주차·체크 ─────────────────────────── */
  function parkHTML(d) {
    var h = '<div class="ms-park">';
    h += '<div class="ms-park-h">법정 주차대수 개략치 — <b>' + esc(d.parkLabel) + '</b></div>';
    h += '<table class="ms-tbl sm"><thead><tr><th>구분</th><th>필요 대수</th><th>산정 근거</th></tr></thead><tbody>';
    d.parkDetail.forEach(function (p) {
      h += '<tr><td>' + esc(p.k) + '</td><td class="num b">' + n1(p.slots) + '대</td><td class="memo">' + esc(p.basis) + '</td></tr>';
    });
    h += '<tr class="sum"><td>합계</td><td class="num">' + n1(d.parkSlots) + '대</td><td class="memo">소수 0.5 이상 = 1대(서울 조례 비고6)</td></tr>';
    h += '</tbody></table>';
    h += '<p class="ms-hint">' + esc(d.parkNote) + '</p>';
    h += '<div class="ms-park-flex ' + (d.parkFit ? 'ok' : 'warn') + '">';
    h += '<div><span>필요 주차 면적</span><b>' + n0(d.parkM2) + '㎡</b><em>1대당 30㎡(자주식 35·기계식 25) 가정</em></div>';
    h += '<div><span>지하 주차 가능 면적</span><b>' + n0(d.baseCapM2) + '㎡</b><em>지하 ' + d.basement + '개층 × 72% 가정</em></div>';
    h += '<div><span>판정</span><b>' + (d.parkFit ? '수용 가능' : '부족 — 지하 1개층 추가 또는 기계식') + '</b><em>인허가 시 정밀 산정 필요</em></div>';
    h += '</div>';

    /* 체크리스트 */
    h += '<ul class="ms-checks">';
    h += '<li class="' + (d.flags.farOver ? 'warn' : 'ok') + '">' + (d.flags.farOver ? '⚠️' : '✅') + ' 용적률 ' + n0(d.far) + '% — 법정 상한 ' + n0(d.zone.maxFar || d.zone.far) + '% ' + (d.flags.farOver ? '초과' : '이내') + (d.flags.farCapped ? ' (상한 캡)' : '') + ' · 기본 ' + n0(d.farBase) + '% + 인센티브 ' + n1((d.farInc || {}).total || 0) + '%p</li>';
    h += '<li class="' + (d.flags.bcrOver ? 'warn' : 'ok') + '">' + (d.flags.bcrOver ? '⚠️' : '✅') + ' 건폐율 ' + n1(d.bcr) + '% — 법정 상한 ' + (d.zone.maxBcr || d.zone.bcr) + '% ' + (d.flags.bcrOver ? '초과' : '이내') + '</li>';
    h += '<li class="' + (d.parkFit ? 'ok' : 'warn') + '">' + (d.parkFit ? '✅' : '⚠️') + ' 법정 주차 ' + n1(d.parkSlots) + '대 vs 지하 수용력</li>';
    h += '<li class="' + (d.flags.lowEff ? 'warn' : 'ok') + '">' + (d.flags.lowEff ? '⚠️' : '✅') + ' 기준층 전용률 ' + n1(d.eff) + '% — ' + (d.flags.lowEff ? '코어·설비 비중이 큽니다(재검토)' : '통상 범위(55~80%)') + '</li>';
    h += '<li class="warn">⚠️ 조례 완화·지구단위계획·경관심의·교통영향평가 미반영 — 인허가 검토는 별도</li>';
    h += '<li class="warn">⚠️ 이 화면은 <b>개략 가설계</b>입니다. 인허가·실시설계 CAD 도면이 아닙니다.</li>';
    h += '</ul>';
    h += '</div>';
    return h;
  }
  /* ─────────────────────────── 9. 3D 매스 (Canvas) ─────────────────────────── */
  var cam = { yaw: -32, pitch: 34, zoom: 1 };

  function project(p, ctx, s, cx, cy) {
    var yaw = cam.yaw * Math.PI / 180, pitch = cam.pitch * Math.PI / 180;
    var cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    var X = p.x * cyaw - p.z * syaw;
    var Z = p.x * syaw + p.z * cyaw;
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    return {
      x: cx + X * s,
      y: cy + (Z * sp - p.y * cp) * s,
      /* 깊이는 화면 기준과 맞아야 합니다 — 화면에서 아래(＋y)·뒤(＋Z)로 갈수록 가까운 쪽입니다.
         앞서 부호를 반대로 두어 "속이 빈 상자"처럼 안쪽 벽이 앞면을 덮었습니다. */
      d: -(p.y * sp + Z * cp)
    };
  }

  /* 면의 바깥쪽 법선 — 상자 중심에서 멀어지는 방향으로 부호를 맞춥니다.
     (평균 깊이 정렬만 하면 높은 건물에서 안쪽 면이 앞면을 덮어 "속이 빈 상자"처럼 보입니다) */
  function normalOf(pts, ctr) {
    if (!pts || pts.length < 3) return null;
    var a = pts[0], b = pts[1], c = pts[2];
    var ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
    var vx = c.x - b.x, vy = c.y - b.y, vz = c.z - b.z;
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= len; ny /= len; nz /= len;
    if (ctr) {
      var cx = 0, cy = 0, cz = 0;
      pts.forEach(function (p) { cx += p.x; cy += p.y; cz += p.z; });
      cx /= pts.length; cy /= pts.length; cz /= pts.length;
      if (nx * (cx - ctr.x) + ny * (cy - ctr.y) + nz * (cz - ctr.z) < 0) { nx = -nx; ny = -ny; nz = -nz; }
    }
    return { x: nx, y: ny, z: nz };
  }

  function boxFaces(list, x0, x1, z0, z1, y0, y1, color, opt) {
    opt = opt || {};
    var alpha = opt.alpha === undefined ? 1 : opt.alpha;
    var ctr = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 };
    function push(pts, k, kind) {
      list.push({ pts: pts, color: color, k: k, kind: kind, alpha: alpha, floorH: opt.floorH, y0: y0, y1: y1, stroke: opt.stroke, nrm: normalOf(pts, ctr) });
    }
    /* 윗면 */
    push([{ x: x0, y: y1, z: z0 }, { x: x1, y: y1, z: z0 }, { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z1 }], 1.16, 'top');
    /* 남(-z)·북(+z)·서(-x)·동(+x) */
    push([{ x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z0 }, { x: x1, y: y1, z: z0 }, { x: x0, y: y1, z: z0 }], 0.84, 'side');
    push([{ x: x1, y: y0, z: z1 }, { x: x0, y: y0, z: z1 }, { x: x0, y: y1, z: z1 }, { x: x1, y: y1, z: z1 }], 0.98, 'side');
    push([{ x: x0, y: y0, z: z1 }, { x: x0, y: y0, z: z0 }, { x: x0, y: y1, z: z0 }, { x: x0, y: y1, z: z1 }], 0.90, 'side');
    push([{ x: x1, y: y0, z: z0 }, { x: x1, y: y0, z: z1 }, { x: x1, y: y1, z: z1 }, { x: x1, y: y1, z: z0 }], 1.04, 'side');
  }

  function buildScene(d) {
    var g = d.geo, faces = [], ground = [];
    var hw = g.siteW / 2, hd = g.siteD / 2;
    /* 대지 주변 지면 — 건물보다 '항상 아래'에 깔리도록 별도 레이어로 먼저 그립니다 */
    boxFaces(ground, -hw * 1.9, hw * 1.9, -hd * 1.9, hd * 1.9, -1.2, -0.55, '#eef3f9', { floorH: 0 });
    boxFaces(ground, -hw, hw, -hd, hd, -0.55, 0, C.site, { floorH: 0 });

    /* 지하 */
    if (S.showBasement && d.basement > 0) {
      var bh = d.basement * 3.6;
      boxFaces(faces, -g.bW / 2, g.bW / 2, -g.bD / 2, g.bD / 2, -bh, 0, '#8496ab', { alpha: 0.3, floorH: 3.6, stroke: 'rgba(70,95,125,.45)' });
    }

    /* 층 목록으로 매스 구성: 저층부는 전면(건축면적), 상부는 타워면적 */
    var y = 0, placedPodium = 0;
    var podium = d.levels.filter(function (l) { return !l.below && (l.use === 'retail' || l.use === 'lobby'); });
    var tower = d.levels.filter(function (l) { return !l.below && l.use !== 'retail' && l.use !== 'lobby'; });

    /* 저층부 — 한 층씩 쌓아 색을 살립니다 */
    podium.forEach(function (l) {
      var hgt = d.fh;
      var x = g.bW / 2, z = g.bD / 2;
      boxFaces(faces, -x, x, -z, z, y, y + hgt, C[l.use] || C.retail, { floorH: hgt });
      y += hgt;
    });
    /* 상부 타워 — 용도별로 묶어 한 박스, 층선은 floorH 간격 */
    if (tower.length) {
      var tx = g.tW / 2, tz = g.tD / 2;
      var groups = [];
      tower.forEach(function (l) {
        var last = groups[groups.length - 1];
        if (last && last.use === l.use) { last.n++; }
        else groups.push({ use: l.use, n: 1 });
      });
      var roofMode = d.inp.roof || 'flat';
      var sbH = (roofMode === 'setback') ? Math.min(d.fh * 1.5, d.heightM * 0.12) : 0;
      groups.forEach(function (grp, gi) {
        var hgt = grp.n * d.fh;
        if (sbH > 0 && gi === groups.length - 1) hgt = Math.max(d.fh * 0.4, hgt - sbH);
        boxFaces(faces, -tx, tx, -tz, tz, y, y + hgt, C[grp.use] || C.office, { floorH: d.fh });
        y += hgt;
      });
      if (sbH > 0) {
        var sx = tx * 0.84, sz = tz * 0.84;
        boxFaces(faces, -sx, sx, -sz, sz, y, y + sbH, C[groups[groups.length - 1].use] || C.office, { floorH: d.fh });
        y += sbH;
      }
    }
    /* 옥탑(기계) — 지봉 형태 선택 반영 */
    if (y > 0 && (d.inp.roof || 'flat') === 'mech') {
      var mx = g.tW * 0.22, mz = g.tD * 0.22;
      boxFaces(faces, -mx, mx, -mz, mz, y, y + d.fh * 0.45, C.mech, { floorH: 0 });
    }

    /* 물류 — 도크 접안부와 차량 램프를 매스에 함께 그립니다 */
    if (d.logi) {
      var lg = d.logi, dkD = 0.9;
      var nd = Math.min(60, lg.docks);
      var totalW = nd * lg.dockPitch;
      var dx0 = -Math.min(g.bW / 2, totalW / 2);
      for (var di = 0; di < nd; di++) {
        var dxx = dx0 + di * lg.dockPitch + lg.dockPitch * 0.1;
        boxFaces(faces, dxx, dxx + lg.dockPitch * 0.8, -g.bD / 2 - dkD, -g.bD / 2, 0, 1.2, '#55636f', { floorH: 0 });
      }
      if (lg.rampNeeded) {
        var rx0 = g.bW / 2 + 0.3, rx1 = rx0 + Math.min(lg.rampW, 12);
        var rl = Math.min(lg.rampLen, Math.max(d.siteD, 30) * 0.85);
        var z0 = -g.bD / 2, z1 = z0 + rl, hTop = d.fh;
        var rctr = { x: (rx0 + rx1) / 2, y: hTop / 2, z: (z0 + z1) / 2 };
        var rTop = [{ x: rx0, y: 0, z: z0 }, { x: rx1, y: 0, z: z0 }, { x: rx1, y: hTop, z: z1 }, { x: rx0, y: hTop, z: z1 }];
        var rA = [{ x: rx0, y: 0, z: z0 }, { x: rx0, y: 0, z: z1 }, { x: rx0, y: hTop, z: z1 }];
        var rB = [{ x: rx1, y: 0, z: z0 }, { x: rx1, y: 0, z: z1 }, { x: rx1, y: hTop, z: z1 }];
        faces.push({ pts: rTop, color: '#a8b8c9', k: 1.08, kind: 'top', alpha: 1, floorH: 0, nrm: normalOf(rTop, rctr) });
        faces.push({ pts: rA, color: '#8d9cad', k: 0.9, kind: 'side', alpha: 1, floorH: 0, nrm: normalOf(rA, rctr) });
        faces.push({ pts: rB, color: '#8d9cad', k: 1.0, kind: 'side', alpha: 1, floorH: 0, nrm: normalOf(rB, rctr) });
      }
    }
    return { ground: ground, faces: faces };
  }

  function draw(exportMode) {
    var cv = $('#msCanvas');
    if (!cv) return;
    var d = S.calc || calc();
    var wrap = cv.parentNode;
    var cssW = Math.max(320, (wrap ? wrap.clientWidth : 900) - 2);
    var cssH = Math.max(300, Math.min(560, Math.round(cssW * 0.58)));
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.width = cssW + 'px';
    cv.style.height = cssH + 'px';
    if (cv.width !== Math.round(cssW * dpr) || cv.height !== Math.round(cssH * dpr)) {
      cv.width = Math.round(cssW * dpr);
      cv.height = Math.round(cssH * dpr);
    }
    var ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(ctx, cssW, cssH, d, exportMode);
  }

  /* 캡처용 고해상 렌더 — AI 조감도(img2img)의 입력 이미지가 됩니다.
     화면 캔버스 크기에 기대지 않고 1440×900 으로 따로 그립니다. */
  function captureDataURL() {
    var d = S.calc || calc();
    var W = 1440, H = 900;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    if (!ctx) return '';
    paint(ctx, W, H, d, false);
    try { return cv.toDataURL('image/png'); } catch (e) { return ''; }
  }

  function paint(ctx, cssW, cssH, d, exportMode) {
    /* 배경(하늘) */
    var g = ctx.createLinearGradient(0, 0, 0, cssH);
    g.addColorStop(0, '#eef6ff'); g.addColorStop(0.62, '#f7fbff'); g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, cssW, cssH);

    var titleBand = 26, captionBand = exportMode ? 46 : 30;

    /* 화면 맞춤 — 대지와 건물 높이를 함께 감싸도록 투영 상자를 재고, 높은 건물이 위로 잘리지 않게 합니다. */
    var g0 = d.geo, H0 = d.heightM, fitPts = [];
    [[-g0.siteW / 2, -g0.siteD / 2], [g0.siteW / 2, -g0.siteD / 2], [g0.siteW / 2, g0.siteD / 2], [-g0.siteW / 2, g0.siteD / 2]].forEach(function (p) {
      fitPts.push({ x: p[0], y: 0, z: p[1] });
    });
    var tw0 = g0.tW / 2, td0 = g0.tD / 2;
    [[-tw0, -td0], [tw0, -td0], [tw0, td0], [-tw0, td0]].forEach(function (p) {
      fitPts.push({ x: p[0], y: H0, z: p[1] });
    });
    var fMinX = 1e9, fMaxX = -1e9, fMinY = 1e9, fMaxY = -1e9;
    fitPts.forEach(function (p) {
      var q = project(p, null, 1, 0, 0);
      if (q.x < fMinX) fMinX = q.x; if (q.x > fMaxX) fMaxX = q.x;
      if (q.y < fMinY) fMinY = q.y; if (q.y > fMaxY) fMaxY = q.y;
    });
    var needW = Math.max(1, fMaxX - fMinX), needH = Math.max(1, fMaxY - fMinY);
    var areaTop = titleBand + 10, areaBot = cssH - captionBand - 12;
    var sBase = Math.min((cssW * 0.92) / needW, Math.max(20, areaBot - areaTop) / needH);
    var s = sBase * (cam.zoom || 1);
    var cx = cssW / 2 - ((fMinX + fMaxX) / 2) * s;
    var cy = (areaTop + areaBot) / 2 - ((fMinY + fMaxY) / 2) * s;

    var scene = buildScene(d);
    /* 지면 레이어 먼저 */
    scene.ground.forEach(function (f) {
      var pts = f.pts.map(function (p) { return project(p, ctx, s, cx, cy); });
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = shade(f.color, f.k); ctx.fill();
      ctx.strokeStyle = 'rgba(190,205,225,.55)'; ctx.lineWidth = 0.6; ctx.stroke();
    });
    /* 건물 그림자(대지 위) — 입체감용 */
    (function () {
      var g = d.geo, ox = g.bW * 0.17, oz = g.bD * 0.17;
      var pts2 = [
        { x: -g.bW / 2 + ox, y: 0, z: -g.bD / 2 + oz },
        { x: g.bW / 2 + ox, y: 0, z: -g.bD / 2 + oz },
        { x: g.bW / 2 + ox, y: 0, z: g.bD / 2 + oz },
        { x: -g.bW / 2 + ox, y: 0, z: g.bD / 2 + oz }
      ].map(function (p) { return project(p, ctx, s, cx, cy); });
      ctx.beginPath();
      ctx.moveTo(pts2[0].x, pts2[0].y);
      for (var i = 1; i < pts2.length; i++) ctx.lineTo(pts2[i].x, pts2[i].y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(24,44,74,.13)';
      ctx.fill();
    })();

    /* 투영·깊이 계산 후 보이는 면만 남겨 먼 것부터.
       앞면/뒷면은 법선과 시선의 내적으로 가릅니다(뒷면은 그리지 않음). */
    var yawR = cam.yaw * Math.PI / 180, pitchR = cam.pitch * Math.PI / 180;
    var vY = -Math.sin(pitchR), vZ = -Math.cos(pitchR), vX = 0;
    var drawn = scene.faces.map(function (f) {
      var pts = f.pts.map(function (p) { return project(p, ctx, s, cx, cy); });
      var dsum = 0;
      pts.forEach(function (p) { dsum += p.d; });
      return { f: f, pts: pts, depth: dsum / pts.length };
    }).filter(function (item) {
      /* 깊이 정렬만으로 축에 맞는 상자는 올바르게 가려집니다.
         (법선 컬링은 부호 한 번으로 앞면이 사라져 "속이 빈 상자"를 만들었습니다) */
      return true;
    }).sort(function (a, b) { return b.depth - a.depth; });

    drawn.forEach(function (item) {
      var f = item.f, pts = item.pts;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.globalAlpha = f.alpha;
      ctx.fillStyle = shade(f.color, f.k);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = f.stroke || 'rgba(30,50,75,.18)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      /* 층선(측면) */
      if (f.kind === 'side' && f.floorH > 0 && (f.y1 - f.y0) > f.floorH * 1.6) {
        var n = Math.round((f.y1 - f.y0) / f.floorH);
        ctx.strokeStyle = 'rgba(255,255,255,.42)';
        ctx.lineWidth = 0.7;
        for (var k = 1; k < n; k++) {
          var yy = f.y0 + k * f.floorH;
          var pA = project({ x: f.pts[0].x, y: yy, z: f.pts[0].z }, ctx, s, cx, cy);
          var pB = project({ x: f.pts[1].x, y: yy, z: f.pts[1].z }, ctx, s, cx, cy);
          ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
        }
      }
    });

    /* 높이 표시선 — 건물 외곽(화면 오른쪽)에 세웁니다 */
    var bb = { minX: 1e9, maxX: -1e9, minY: 1e9 };
    drawn.forEach(function (item) {
      item.pts.forEach(function (p) { if (p.x < bb.minX) bb.minX = p.x; if (p.x > bb.maxX) bb.maxX = p.x; if (p.y < bb.minY) bb.minY = p.y; });
    });
    var pGround = project({ x: 0, y: 0, z: 0 }, ctx, s, cx, cy);
    if (d.aboveFloors > 0 && bb.maxX > -1e8) {
      var lx = bb.maxX + 16;
      var yTopPx = bb.minY + 10, yBotPx = pGround.y;
      ctx.strokeStyle = 'rgba(70,95,125,.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(lx, yTopPx); ctx.lineTo(lx, yBotPx); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lx - 4, yTopPx); ctx.lineTo(lx + 4, yTopPx); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(lx - 4, yBotPx); ctx.lineTo(lx + 4, yBotPx); ctx.stroke();
      /* 층 눈금(5개층마다) */
      var fhPx = (yBotPx - yTopPx) / Math.max(1, d.aboveFloors);
      if (fhPx > 3) {
        for (var fk = 5; fk < d.aboveFloors; fk += 5) {
          var yy2 = yBotPx - fk * fhPx;
          ctx.beginPath(); ctx.moveTo(lx - 3, yy2); ctx.lineTo(lx + 3, yy2); ctx.stroke();
        }
      }
      ctx.fillStyle = '#3c4b5f';
      ctx.font = '700 10.6px ' + (getComputedStyle(document.body).fontFamily || 'sans-serif');
      ctx.fillText('지상 ' + d.aboveFloors + '층', lx + 6, yTopPx + 10);
      ctx.fillStyle = '#6b7c91';
      ctx.font = '500 9.8px ' + (getComputedStyle(document.body).fontFamily || 'sans-serif');
      ctx.fillText(n0(d.heightM) + 'm', lx + 6, yTopPx + 22);
    }

    /* 북쪽 화살표 (−z 방향) */
    var pN = project({ x: 0, y: 0, z: -1 }, ctx, s, cx, cy);
    var pO = project({ x: 0, y: 0, z: 0 }, ctx, s, cx, cy);
    var nx = pN.x - pO.x, ny = pN.y - pO.y;
    var nlen = Math.sqrt(nx * nx + ny * ny) || 1;
    var ax = cssW - 42, ay = cssH - (captionBand + 30);
    nx = nx / nlen * 13; ny = ny / nlen * 13;
    ctx.strokeStyle = '#5b6b7f'; ctx.fillStyle = '#5b6b7f'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + nx, ay + ny); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ax + nx, ay + ny);
    ctx.lineTo(ax + nx - 4 - ny * .35, ay + ny - 4 + nx * .35);
    ctx.lineTo(ax + nx - 4 + ny * .35, ay + ny - 4 - nx * .35);
    ctx.closePath(); ctx.fill();
    ctx.font = '800 10px ' + (getComputedStyle(document.body).fontFamily || 'sans-serif');
    ctx.fillText('N', ax + nx * 1.6 - 4, ay + ny * 1.6 + 4);

    /* 스케일 바 20m */
    var pS0 = project({ x: -6, y: 0, z: d.geo.siteD / 2 }, ctx, s, cx, cy);
    var pS1 = project({ x: 14, y: 0, z: d.geo.siteD / 2 }, ctx, s, cx, cy);
    var barY = Math.min(cssH - captionBand - 14, Math.max(pS0.y, pS1.y) + 22);
    pS0 = { x: pS0.x, y: barY }; pS1 = { x: pS1.x, y: barY };
    ctx.strokeStyle = '#5b6b7f'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(pS0.x, pS0.y); ctx.lineTo(pS1.x, pS1.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pS0.x, pS0.y - 3); ctx.lineTo(pS0.x, pS0.y + 3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pS1.x, pS1.y - 3); ctx.lineTo(pS1.x, pS1.y + 3); ctx.stroke();
    ctx.font = '500 9.2px ' + (getComputedStyle(document.body).fontFamily || 'sans-serif');
    ctx.fillStyle = '#5b6b7f';
    ctx.fillText('20m', (pS0.x + pS1.x) / 2 - 9, pS0.y - 5);

    /* 제목 */
    ctx.fillStyle = '#0b2a4a';
    ctx.font = '700 13px ' + (getComputedStyle(document.body).fontFamily || 'sans-serif');
    var nm = (S.asset && S.asset.name) || d.inp.name || '개략 가설계';
    ctx.fillText(String(nm).slice(0, 40) + ' · ' + d.use.n, 14, 19);
    ctx.fillStyle = '#6b7c91';
    ctx.font = '500 10.6px ' + (getComputedStyle(document.body).fontFamily || 'sans-serif');
    ctx.fillText(d.zone.n + ' · 대지 ' + n1(d.siteM2 / PY) + '평(' + n0(d.siteM2) + '㎡) · 건폐율 ' + n1(d.bcr) + '% · 용적률 ' + n0(d.far) +
      '% · 연면적 ' + n0(d.totalGfa / PY) + '평(' + n0(d.totalGfa) + '㎡)', 14, 33);

    /* 캡션(다운로드 파일에 각인) */
    ctx.fillStyle = 'rgba(248,251,255,.92)';
    ctx.fillRect(0, cssH - captionBand, cssW, captionBand);
    ctx.strokeStyle = 'rgba(206,220,236,.9)';
    ctx.beginPath(); ctx.moveTo(0, cssH - captionBand); ctx.lineTo(cssW, cssH - captionBand); ctx.stroke();
    ctx.fillStyle = '#6b7c91';
    ctx.font = '500 9.8px ' + (getComputedStyle(document.body).fontFamily || 'sans-serif');
    ctx.fillText('※ ' + DISCLAIM, 12, cssH - captionBand + 15);
    ctx.fillText('딜브릿지 개략 가설계 · ' + today() + ' · 지상 ' + d.aboveFloors + '층/지하 ' + d.basement + '층 · ' +
      '전용률 ' + n1(d.eff) + '% · 법정 주차 ' + n1(d.parkSlots) + '대(개략)', 12, cssH - captionBand + 30);
  }

  /* ─────────────────────────── 10. 렌더·바인딩 ─────────────────────────── */
  function render() {
    var d = calc();
    S.calc = d;
    var out = $('#msOut'), inp = $('#msInputs');
    if (inp) inp.innerHTML = inputsHTML();
    if (out) out.innerHTML = outputHTML(d);
    bindInputs();
    bindOutput();
    bindCanvas();
    mountDxf();
    /* 3D는 레이아웃 잡힌 뒤 */
    setTimeout(function () { draw(false); }, 30);
    save();
  }

  var STR_KEYS = { zone: 1, parkRegime: 1, corePos: 1, plateMode: 1, hotelGrade: 1, roof: 1 };
  /* 용도 변경 시 — 프로그램 기본값(전용률·층고·타워 비율) + 호텔이면 관광숙박 완화 자동 온, 호텔에서 빠지면 자동 오프 */
  function applyUseChangeIfNeeded(i) {
    if (i._usePrev === i.use) return;
    var u = useOf(i.use);
    i.eff = u.eff; i.fh = u.fh; i.tr = u.tr;
    if (i.use === 'hotel') {
      if (num(i._hotelFar) > 0) { i.farBase = num(i._hotelFar); i.inhHotel = false; }
      else { i.inhHotel = true; if (!(num(i.inhHotelPct, 0) > 0)) i.inhHotelPct = INH_HOTEL_PCT; }
    } else if (i._usePrev === 'hotel') {
      i.inhHotel = false;
      if (num(i._officeFar) > 0 && Math.abs(num(i.farBase) - num(i._hotelFar)) < 0.01) i.farBase = num(i._officeFar);
    }
    i._usePrev = i.use;
  }
  function readInputs(srcEl) {
    var i = S.inp;
    $$('#msInputs [data-k]').forEach(function (el) {
      var k = el.getAttribute('data-k');
      if (k === 'siteW' || k === 'siteD') return;      /* 전용 리스너에서 처리 */
      if (k === 'site') {
        var v = num(el.value, 0);
        var newArea = (i.unit === 'py') ? v * PY : v;
        /* 형상이 있으면 비율을 유지한 채 가로·세로를 다시 맞춥니다 */
        if (i.siteW > 0 && i.siteD > 0 && newArea > 0) {
          var k2 = Math.sqrt(newArea / (i.siteW * i.siteD));
          i.siteW = Math.round(i.siteW * k2 * 10) / 10;
          i.siteD = Math.round(i.siteD * k2 * 10) / 10;
        }
        i.siteM2 = newArea;
      } else if (k === 'tr') {
        i.tr = clamp(num(el.value, 62), 20, 100) / 100;
      } else if (el.type === 'checkbox') {
        i[k] = !!el.checked;
      } else if (STR_KEYS[k] || el.tagName === 'SELECT') {
        i[k] = el.value;
      } else if (el.type === 'number') {
        i[k] = num(el.value, i[k]);
      }
    });
    /* 용도지역 바뀌면 서울시 조례 기본값으로 리셋 */
    var z = zoneOf(i.zone);
    if (i.zone !== 'custom' && (i._zonePrev !== i.zone)) {
      i.bcr = z.bcr; i.farBase = z.far; i.farManual = false;
    }
    i._zonePrev = i.zone;
    /* 용도 바뀌면 프로그램 기본값 + 호텔 완화 자동 온/오프 (2026-12-20) */
    applyUseChangeIfNeeded(i);
    /* 적용 용적률 = 기본 용적률 + 조건부 인센티브 — '적용 용적률' 칸을 직접 고치면 직접 수정 모드로 */
    var srcK = (srcEl && srcEl.getAttribute) ? srcEl.getAttribute('data-k') : '';
    if (srcK === 'far' && !i.farManual) i.farManual = true;
    if (i.farManual) i.far = clamp(num(i.far, farResult(i, z).base), 1, 2500);
    else i.far = farResult(i, z).far;
    /* 기준층 치수를 고치면 면적을 곱으로 맞춤 */
    if (i.plateW > 0 && i.plateD > 0) i.plateM2 = Math.round(i.plateW * i.plateD * 10) / 10;
  }

  function setShape(aspectOrScale, scaleToArea) {
    var i = S.inp;
    var area = i.siteM2;
    if (scaleToArea) {
      var w = i.siteW, d = i.siteD;
      if (!(w > 0 && d > 0)) { w = Math.sqrt(area / clamp(num(i.aspect, 1), 0.2, 5)); d = area / w; }
      var k = Math.sqrt(area / (w * d));
      i.siteW = Math.round(w * k * 10) / 10; i.siteD = Math.round(d * k * 10) / 10;
    } else {
      var a = clamp(aspectOrScale || 1, 0.2, 5);
      i.siteW = Math.round(Math.sqrt(area / a) * 10) / 10;
      i.siteD = Math.round(Math.sqrt(area * a) * 10) / 10;
      if (i.siteW * i.siteD !== area) i.siteM2 = Math.round(i.siteW * i.siteD * 10) / 10;
    }
    i.aspect = i.siteD / Math.max(0.1, i.siteW);
  }

  function bindInputs() {
    var host = $('#msInputs');
    if (!host) return;
    $$('[data-k]', host).forEach(function (el) {
      var ev = (el.tagName === 'SELECT') ? 'change' : 'input';
      el.addEventListener(ev, function () {
        if (el.getAttribute('data-k') !== 'site') readInputs(el);
        else { var v = num(el.value, 0); S.inp.siteM2 = (S.inp.unit === 'py') ? v * PY : v; }
        debounceRender();
      });
    });
    $$('[data-unit]', host).forEach(function (b) {
      b.addEventListener('click', function () { S.inp.unit = b.getAttribute('data-unit'); render(); });
    });
    $$('[data-use]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        S.inp.use = b.getAttribute('data-use');
        applyUseChangeIfNeeded(S.inp);
        if (!S.inp.farManual) S.inp.far = farResult(S.inp, zoneOf(S.inp.zone)).far;
        render();
      });
    });

    /* ── 대지 형상: 가로·세로 직접 입력 · 프리셋 ── */
    ['#msSiteW', '#msSiteD'].forEach(function (sel) {
      var el = $(sel, host);
      if (!el) return;
      el.addEventListener('input', function () {
        var w = num(($('#msSiteW', host) || {}).value, 0), d = num(($('#msSiteD', host) || {}).value, 0);
        if (w > 0 && d > 0) {
          S.inp.siteW = w; S.inp.siteD = d; S.inp.siteM2 = Math.round(w * d * 10) / 10; S.inp.aspect = d / w;
          debounceRender();
        }
      });
      el.addEventListener('change', function () {
        var w = num(($('#msSiteW', host) || {}).value, 0), d = num(($('#msSiteD', host) || {}).value, 0);
        if (w > 0 && d > 0) { S.inp.siteW = w; S.inp.siteD = d; S.inp.siteM2 = Math.round(w * d * 10) / 10; S.inp.aspect = d / w; render(); }
      });
    });
    $$('[data-shape]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-shape');
        if (k === 'square') setShape(1);
        else if (k === 'rect') setShape(1.6);
        else if (k === 'long') setShape(2.5);
        else setShape(0, true);
        render();
        toast('대지 형상 ' + n1(S.inp.siteW) + 'm × ' + n1(S.inp.siteD) + 'm 로 맞췄습니다.');
      });
    });
    $$('[data-fixarea]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        if (!(S.assetAreaM2 > 0)) return;
        S.inp.siteM2 = Math.round(S.assetAreaM2 * 10) / 10;
        setShape(0, true);
        render();
        toast('물건 대지면적 ' + n0(S.inp.siteM2) + '㎡에 맞춰 가로·세로를 비율대로 조정했습니다.');
      });
    });
    $$('[data-preset]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        var p = PRESETS[b.getAttribute('data-preset')];
        if (!p) return;
        S.inp = mergeInp(p);
        S.inp.farBase = p.farBase || p.far || 800; S.inp.farManual = false;
        S.inp._zonePrev = p.zone; S.inp._usePrev = p.use; S.inp.hotelGrade = '4';
        S.assetAreaM2 = 0; S.outline = null; S.outlinePts = [];
        render();
        toast('예시 적용 — ' + p.name + ' (대지 ' + n0(p.siteM2) + '㎡ · 지상 층수는 용적률로 계산)');
      });
    });

    /* ── 호텔 성급·산출 근거 ── */
    $$('[data-hgrade]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        S.inp.hotelGrade = b.getAttribute('data-hgrade');
        S.inp.roomM2 = 0; S.inp.roomBlockPct = 0;      /* 성급 프리셋 값으로 */
        render();
      });
    });
    $$('[data-plate]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        var mode = b.getAttribute('data-plate');
        S.inp.plateMode = mode;
        if (mode === 'drawn' && !(S.inp.plateM2 > 0)) {
          var d = calc();
          S.inp.plateW = Math.round(d.geo.tW * 10) / 10;
          S.inp.plateD = Math.round(d.geo.tD * 10) / 10;
          S.inp.plateM2 = Math.round(d.towerFootprint);
          S.inp.corePct = Math.round(100 - d.eff);
          S.inp.facadeM = Math.round(2 * (S.inp.plateW + S.inp.plateD) * 0.9);
        }
        render();
      });
    });
    $$('[data-fixplate]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        var pm = num(S.inp.plateM2, 0) || (num(S.inp.plateW, 0) * num(S.inp.plateD, 0));
        var bm = (S.calc || calc()).buildM2;
        if (!(pm > 0) || !(bm > 0)) return;
        S.inp.tr = Math.round(clamp(pm / bm, 0.2, 1) * 100) / 100;
        render();
        toast('타워 기준층을 도면 면적(' + n0(pm) + '㎡)에 맞췄습니다 — 층당 객실 수가 실제와 가까워집니다.');
      });
    });
    $$('[data-unitpreset]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        S.inp.avgUnitM2 = num(b.getAttribute('data-unitpreset'), 84);
        render();
      });
    });
    var up = $('#msPlanUp', host);
    var fp = $('#msPlanFile', host);    if (up && fp) {
      up.addEventListener('click', function () { fp.click(); });
      fp.addEventListener('change', function () {
        var f = fp.files && fp.files[0];
        if (!f) return;
        if (!/^image\//.test(f.type)) {
          toast('PDF·도면 파일은 이미지(PNG·JPG)로 캡처해 올려 주세요.', true);
          return;
        }
        if (f.size > 8 * 1024 * 1024) { toast('이미지는 8MB 이하로 올려 주세요.', true); return; }
        var rd = new FileReader();
        rd.onload = function () {
          S.planImg = String(rd.result || '');
          S.planName = f.name;
          S.inp.plateMode = 'drawn';
          render();
          toast('기준층 평면을 배경으로 올렸습니다 — 배치 탭에서 모듈 배치를 확인하세요.');
        };
        rd.readAsDataURL(f);
      });
    }

    /* ── 지도 외곽선 · 건축물대장 ── */
    var oo = $('#msOutlineOpen', host);
    if (oo) oo.addEventListener('click', function () {
      S.outlineOpen = !S.outlineOpen;
      var w = $('#msOutlineWrap', host);
      if (w) w.classList.toggle('hidden', !S.outlineOpen);
      if (S.outlineOpen) drawOutlineCanvas();
    });
    var oc = $('#msOutline', host);
    if (oc) {
      oc.addEventListener('click', function (e) {
        var r = oc.getBoundingClientRect();
        S.outlinePts = S.outlinePts || [];
        if (S.outlinePts.length >= 8) { toast('외곽선은 8점까지 찍을 수 있습니다.', true); return; }
        S.outlinePts.push({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
        drawOutlineCanvas();
        var inf = $('#msOutlineInfo', host);
        if (inf) inf.textContent = S.outlinePts.length + '점 찍음';
      });
      drawOutlineCanvas();
    }
    var oa = $('#msOutlineApply', host);
    if (oa) oa.addEventListener('click', function () {
      var pts = S.outlinePts || [];
      if (pts.length < 3) { toast('3점 이상 찍어 주세요.', true); return; }
      var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
      var bw0 = Math.max.apply(null, xs) - Math.min.apply(null, xs);
      var bh0 = Math.max.apply(null, ys) - Math.min.apply(null, ys);
      if (bw0 < 0.05 || bh0 < 0.05) { toast('외곽선이 너무 작습니다 — 크게 찍어 주세요.', true); return; }
      var asp = bh0 / bw0;
      S.inp.siteW = Math.round(Math.sqrt(S.inp.siteM2 / asp) * 10) / 10;
      S.inp.siteD = Math.round(Math.sqrt(S.inp.siteM2 * asp) * 10) / 10;
      S.inp.aspect = asp; S.inp._shapeFrom = 'map';
      var minX = Math.min.apply(null, xs), minY = Math.min.apply(null, ys);
      S.outline = pts.map(function (p) { return { x: (p.x - minX) / bw0, y: (p.y - minY) / bh0 }; });
      S.outlineOpen = false;
      render();
      toast('외곽선 종횡비 ' + n2(asp) + ':1 — 위성·지도 추정으로 대지 형상을 잡았습니다.');
    });
    var ocl = $('#msOutlineClear', host);
    if (ocl) ocl.addEventListener('click', function () { S.outlinePts = []; S.outline = null; drawOutlineCanvas(); render(); });

    var bb = $('#msBldgBtn', host);
    if (bb) bb.addEventListener('click', function () {
      if (!bldgKey()) {
        S.bldgMsg = '무료 공개데이터(건축물대장) API 키가 없습니다 — 주소·외곽선·면적 입력으로 계속 진행합니다. 키가 있으면 층수·연면적을 자동으로 채웁니다.';
        S.bldgForm = false;
      } else {
        S.bldgForm = !S.bldgForm;
        S.bldgMsg = S.bldgForm ? '시군구·법정동 코드와 번지를 넣고 조회하세요(무료 API).' : '';
      }
      render();
    });
    var bg = $('#msBldgGo', host);
    if (bg) bg.addEventListener('click', function () { lookupBuilding(); });
    var rs = $('#msReset', host);
    if (rs) rs.addEventListener('click', function () {
      S.inp = mergeInp({ name: (S.inp && S.inp.name) || '' });
      render(); toast('기본값으로 되돌렸습니다.');
    });
    var zs = $('#msZone', host);
    if (zs) zs.addEventListener('change', function () {
      var z = zoneOf(zs.value);
      S.inp.zone = zs.value;
      if (z.k !== 'custom') { S.inp.bcr = z.bcr; S.inp.farBase = z.far; S.inp.farManual = false; }
      S.inp._zonePrev = zs.value;
      if (!S.inp.farManual) S.inp.far = farResult(S.inp, z).far;
      render();
    });
  }

  var rdTimer = null;
  function debounceRender() {
    clearTimeout(rdTimer);
    rdTimer = setTimeout(function () {
      S.calc = calc();
      if (S.inp) { if (!S.inp.farManual) S.inp.far = S.calc.far; }
      try { syncFarUI(); } catch (eS) { /* noop */ }
      var out = $('#msOut');
      if (out) { out.innerHTML = outputHTML(S.calc); bindOutput(); bindCanvas(); mountDxf(); setTimeout(function () { draw(false); }, 20); }
      save();
    }, 140);
  }

  var msActiveTab = 'iso';
  function bindOutput() {
    /* 탭 */
    $$('.ms-tab').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-tab');
        msActiveTab = k;
        $$('.ms-tab').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', String(x === b)); });
        $$('.ms-pane').forEach(function (p) { p.classList.toggle('hidden', p.getAttribute('data-pane') !== k); });
        var bodyEl = $('.ms-body');
        if (bodyEl) bodyEl.classList.toggle('ms-dxf-wide', k === 'dxf');
        if (k === 'iso') setTimeout(function () { draw(false); }, 20);
        if (k === 'dxf') setTimeout(function () { if (window.NAI_DXF) window.NAI_DXF.show(); }, 30);
      });
    });
    /* 재렌더 뒤에도 보던 탭을 유지 (도면(DXF) 탭 포함) */
    if (msActiveTab && msActiveTab !== 'iso') {
      var actTb = $('.ms-tab[data-tab="' + msActiveTab + '"]');
      if (actTb) actTb.click();
    }
    /* 뷰 프리셋 */
    $$('.ms-vb[data-view]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-view');
        $$('.ms-vb[data-view]').forEach(function (x) { x.classList.toggle('on', x === b); });
        if (v === 'iso') { cam.yaw = -32; cam.pitch = 34; cam.zoom = 1; }
        if (v === 'front') { cam.yaw = 0; cam.pitch = 8; cam.zoom = 1.05; }
        if (v === 'top') { cam.yaw = 0; cam.pitch = 85; cam.zoom = 0.88; }
        if (v === 'eye') { cam.yaw = -18; cam.pitch = 4; cam.zoom = 1.15; }
        S.yaw = cam.yaw; S.pitch = cam.pitch; S.zoom = cam.zoom;
        draw(false); save();
      });
    });
    $$('.ms-vb[data-rot]').forEach(function (b) {
      b.addEventListener('click', function () {
        cam.yaw += num(b.getAttribute('data-rot'), 15);
        S.yaw = cam.yaw; draw(false); save();
      });
    });
    var bs = $('#msBasement');
    if (bs) bs.addEventListener('change', function () { S.showBasement = bs.checked; draw(false); save(); });

    var png = $('#msPng');
    if (png) png.addEventListener('click', function () { exportPNG(); });
    var shot = $('#msShot');
    if (shot) shot.addEventListener('click', function () { aiImagePane({ auto: false }); });

    var toCase = $('#msToCase');
    if (toCase) toCase.addEventListener('click', toCaseStudy);
    var toRlv = $('#msToRlv');
    if (toRlv) toRlv.addEventListener('click', toRLV);
    var toInc = $('#msToInc');
    if (toInc) toInc.addEventListener('click', toIncome);
    var aiT = $('#msAiText');
    if (aiT) aiT.addEventListener('click', aiText);
    var aiI = $('#msAiImg');
    if (aiI) aiI.addEventListener('click', function () { aiImagePane({ auto: true }); });
    /* 🏗️ 3D 매스 보기 — 브이월드 3D(Cesium) 위에 반투명 매스 (2026-12-19) */
    $$('[data-mass3d]').forEach(function (b) {
      if (b._ms3dBound) return;
      b._ms3dBound = 1;
      b.addEventListener('click', function () { viewMass3D(); });
    });
  }

  /* ══════════════════════════════════════════════════════════════════════
     🏗️ 3D 매스 — 브이월드 3D 지도(Cesium) 위에 가설계 건물 매스 겹쳐 보기
     (2026-12-19)
     · 매스 좌표계: 로컬 미터 — x = 동쪽(+E), z = 북쪽(+N), y = 지면 위 높이(m).
       원점(0,0)은 물건 좌표(lat·lng).
     · 지적·필지 폴리곤 자료가 없으면(현재 DB 에 좌표만 있음):
        ① 대지 외곽선(지도에서 찍은 S.outline)이 있으면 그 형상을 건축면적 상자
          (bW×bD)에 맞춰 축소한 다각형 풋프린트를,
        ② 없으면 bW×bD 사각형 풋프린트를 씁니다.
       상부 타워는 같은 형상을 중심 기준 tW/bW(√타워 비율)로 축소합니다.
     · 층 높이는 calc() 의 층별 목록(d.levels) y0·y1 그대로 — 지상층수 × 층고(d.fh).
     · 지붕 형태(세트백·옥탑)도 2D 매스(buildScene)와 같은 규칙으로 얹습니다.
     ══════════════════════════════════════════════════════════════════════ */
  function polyScale(poly, k) {
    var cx = 0, cz = 0, i;
    for (i = 0; i < poly.length; i++) { cx += poly[i][0]; cz += poly[i][1]; }
    cx /= poly.length; cz /= poly.length;
    return poly.map(function (p) { return [cx + (p[0] - cx) * k, cz + (p[1] - cz) * k]; });
  }

  function buildMassSpec() {
    var d = S.calc || calc();
    var a = S.asset;
    if (!a) return { error: 'noasset' };
    var lat = Number(a.lat), lng = Number(a.lng);
    if (!(isFinite(lat) && isFinite(lng) && Math.abs(lat) > 0.01 && Math.abs(lng) > 0.01)) return { error: 'nocoord' };

    var g = d.geo, fh = d.fh;
    /* 건축면적 풋프린트 — 외곽선(찍은 형상) 있으면 그 모양, 없으면 bW×bD 사각형 */
    var pod;
    if (S.outline && S.outline.length >= 3) {
      pod = S.outline.map(function (p) { return [(p.x - 0.5) * g.bW, (0.5 - p.y) * g.bD]; });
    } else {
      pod = [[-g.bW / 2, -g.bD / 2], [g.bW / 2, -g.bD / 2], [g.bW / 2, g.bD / 2], [-g.bW / 2, g.bD / 2]];
    }
    var trK = clamp(g.tW / Math.max(0.01, g.bW), 0.2, 1);
    var tower = polyScale(pod, trK);

    var up = (d.levels || []).filter(function (l) { return !l.below; });
    var bands = [], i, topY = 0;

    /* 저층부(리테일·로비) — 층마다 전면 풋프린트 */
    for (i = 0; i < up.length; i++) {
      var l = up[i];
      if (l.use === 'retail' || l.use === 'lobby') {
        bands.push({ poly: pod, y0: l.y0, y1: l.y1, floorH: fh, use: l.use,
          color: MASS3D_COL[l.use] || MASS3D_COL.retail, podium: true, note: l.label || '' });
        if (l.y1 > topY) topY = l.y1;
      }
    }
    /* 상부 타워 — 같은 용도가 이어지는 층을 한 덩어리로 (층선은 floorH 간격) */
    var towerLevels = up.filter(function (x) { return x.use !== 'retail' && x.use !== 'lobby'; });
    for (i = 0; i < towerLevels.length; i++) {
      var tl = towerLevels[i];
      var lastB = bands[bands.length - 1];
      if (lastB && !lastB.podium && lastB.use === tl.use && Math.abs(lastB.y1 - tl.y0) < 0.01) {
        lastB.y1 = tl.y1;
      } else {
        bands.push({ poly: tower, y0: tl.y0, y1: tl.y1, floorH: fh, use: tl.use,
          color: MASS3D_COL[tl.use] || MASS3D_COL.office, podium: false });
      }
      if (tl.y1 > topY) topY = tl.y1;
    }
    if (!bands.length) {
      /* 층 목록이 비었을 때의 안전값 — 지상층수 × 층고 */
      var h0 = Math.max(fh, Number(d.heightM) || fh);
      bands.push({ poly: pod, y0: 0, y1: h0, floorH: fh, use: d.inp.use,
        color: MASS3D_COL[d.inp.use] || MASS3D_COL.office, podium: false });
      topY = h0;
    }

    /* 지붕 형태 — 2D 매스(buildScene)와 같은 규칙 */
    var roofMode = d.inp.roof || 'flat';
    var topBand = bands[bands.length - 1];
    if (roofMode === 'setback' && topBand && !topBand.podium) {
      var sbH = Math.min(fh * 1.5, (Number(d.heightM) || topY) * 0.12);
      var cut = Math.max(topBand.y0 + fh * 0.4, topBand.y1 - sbH);
      sbH = Math.max(0, topBand.y1 - cut);
      topBand.y1 = cut;
      if (sbH > 0.01) {
        bands.push({ poly: polyScale(tower, 0.84), y0: cut, y1: cut + sbH, floorH: 0, use: topBand.use,
          color: topBand.color, podium: false, note: '세트백' });
        topY = Math.max(topY, cut + sbH);
      }
    }
    if (roofMode === 'mech') {
      var mh = fh * 0.45;
      bands.push({ poly: polyScale(tower, 0.44), y0: topY, y1: topY + mh, floorH: 0, use: 'mech',
        color: MASS3D_COL.mech, podium: false, note: '옥탑' });
      topY += mh;
    }

    return {
      id: String(a.id || 'mass'),
      name: txt(a.name) || d.inp.name || '개략 가설계',
      lat: lat, lng: lng,
      heightM: Math.round((Number(d.heightM) || topY) * 10) / 10,
      topY: Math.round(topY * 10) / 10,
      aboveFloors: d.aboveFloors, far: d.far, bcr: d.bcr,
      gfaM2: Math.round(d.totalGfa), aboveGfa: Math.round(d.aboveGfa), siteM2: Math.round(d.siteM2),
      fh: fh, useName: d.use.n, useKey: d.inp.use,
      footW: Math.round(g.bW * 10) / 10, footD: Math.round(g.bD * 10) / 10,
      towerW: Math.round(g.tW * 10) / 10, towerD: Math.round(g.tD * 10) / 10,
      bands: bands,
      outlineUsed: !!(S.outline && S.outline.length >= 3)
    };
  }

  function viewMass3D() {
    var spec = buildMassSpec();
    if (spec.error === 'noasset') {
      toast('물건을 먼저 선택해야 그 위치에 3D 매스를 띄울 수 있습니다.', true); return;
    }
    if (spec.error === 'nocoord') {
      toast('이 물건은 위치(위도·경도)가 없어 3D 매스를 띄울 수 없습니다 — 지도에서 위치를 먼저 지정해 주세요.', true); return;
    }
    if (!window.NAI_PILOT3D || typeof window.NAI_PILOT3D.openMass !== 'function') {
      toast('3D 모드를 찾지 못했습니다 — 새로고침 후 다시 시도해 주세요.', true); return;
    }
    /* 지도 화면이 아니면(밸류에이션 등) 지도 탭으로 전환 — 3D 레이어는 .map-area 안에 뜹니다 */
    var body = document.querySelector('.app-body');
    if (body && body.classList.contains('hidden') && window.naiShowView) {
      try { window.naiShowView('map'); } catch (e) { /* noop */ }
    }
    /* 가설계 패널을 닫고(입력은 저장됨) 3D 매스로 — 이미 3D 가 열려 있으면 매스만 갈아끼웁니다 */
    close();
    try {
      window.NAI_PILOT3D.openMass(spec);
    } catch (e) {
      toast('3D 매스를 띄우지 못했습니다: ' + String((e && e.message) || e), true);
    }
  }

  /* ─────────────────────────── 11. 캔버스 상호작용 ─────────────────────────── */
  function bindCanvas() {
    var cv = $('#msCanvas');
    if (!cv || cv._msBound) return;
    cv._msBound = 1;
    var drag = null;
    cv.addEventListener('pointerdown', function (e) {
      drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch };
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    });
    cv.addEventListener('pointermove', function (e) {
      if (!drag) return;
      cam.yaw = drag.yaw + (e.clientX - drag.x) * 0.4;
      cam.pitch = clamp(drag.pitch - (e.clientY - drag.y) * 0.25, 2, 82);
      draw(false);
    });
    cv.addEventListener('pointerup', function () { if (drag) { S.yaw = cam.yaw; S.pitch = cam.pitch; save(); } drag = null; });
    cv.addEventListener('pointercancel', function () { drag = null; });
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      cam.zoom = clamp(cam.zoom * (e.deltaY > 0 ? 0.94 : 1.06), 0.45, 2.6);
      S.zoom = cam.zoom; draw(false); save();
    }, { passive: false });
    cv.addEventListener('dblclick', function () { cam.yaw = -32; cam.pitch = 34; cam.zoom = 1; draw(false); });
  }

  /* ─────────────────────────── 12. PNG 저장 ─────────────────────────── */
  function exportPNG() {
    var cv = $('#msCanvas');
    if (!cv) return;
    draw(true);
    var name = ((S.asset && S.asset.name) || S.calc.inp.name || '매스스터디').replace(/[\\/:*?"<>|\s]+/g, '_');
    try {
      var url = cv.toDataURL('image/png');
      var a = document.createElement('a');
      a.href = url;
      a.download = '딜브릿지_개략가설계_' + name + '_' + today().replace(/-/g, '') + '.png';
      document.body.appendChild(a); a.click();
      setTimeout(function () { a.remove(); }, 1200);
      toast('3D 매스 PNG를 저장했습니다.');
    } catch (e) {
      toast('이미지 저장이 차단되었습니다 — 새 탭에서 캔버스를 열어 저장하세요.', true);
    }
    setTimeout(function () { draw(false); }, 60);
  }

  /* ─────────────────────────── 13. RLV·밸류에이션 연결 ─────────────────────────── */
  function rlvPayload(d) {
    var gfaFactor = d.aboveGfa > 0 ? (d.totalGfa / d.aboveGfa) : 1.45;
    return {
      mode: 'dev_res',
      name: ((S.asset && S.asset.name) || d.inp.name || '개략 가설계') + ' · 매스 전달',
      area_py: Math.round(d.siteM2 / PY),
      far_pct: Math.round(d.far),
      donation_pct: Math.round(d.donation * 10) / 10,
      gfa_factor: Math.round(gfaFactor * 100) / 100,
      unit_py: Math.round(d.avgUnit / PY * 10) / 10,
      book_eok: currentBookEok()
    };
  }

  /* 기준 토지가액(장부원가) — 현재 물건 기준으로만 채웁니다.
     가격 미상 물건에 케이카 오산 프리셋의 463.7억이 따라붙지 않도록,
     이전 RLV 입력값은 '같은 물건'일 때만 이어받고 아니면 0(미입력)으로 넘깁니다. */
  function currentBookEok() {
    var price = (S.asset && assetPriceEok(S.asset)) || 0;
    if (price > 0) return price;
    var prev = (window.NAI_VAL && window.NAI_VAL.state && window.NAI_VAL.state.inp) || {};
    var sameAsset = !!(S.asset && S.asset.id && String(prev.asset_id || '') === String(S.asset.id));
    var pb = num(prev.book_eok, 0);
    return (sameAsset && pb > 0) ? pb : 0;
  }

  function toRLV() {
    var d = S.calc || calc();
    if (!window.NAI_VAL || !window.NAI_VAL.state) { toast('밸류에이션 모듈을 찾지 못했습니다.', true); return; }
    if (!window.naiShowView) { toast('화면 전환 기능을 찾지 못했습니다.', true); return; }
    var payload = rlvPayload(d);
    var st = window.NAI_VAL.state;
    var prev = st.inp || {};
    st.presetId = '';
    st.inp = {
      mode: 'dev_res', name: payload.name, asset_id: (S.asset && S.asset.id) || '',
      area_py: payload.area_py, far_pct: payload.far_pct, donation_pct: payload.donation_pct,
      gfa_factor: payload.gfa_factor, unit_py: payload.unit_py,
      sale_price_py: prev.sale_price_py || 1650, dev_cost_py: prev.dev_cost_py || 680,
      soft_cost_pct: prev.soft_cost_pct === undefined ? 18 : prev.soft_cost_pct,
      profit_pct: prev.profit_pct === undefined ? 10 : prev.profit_pct,
      book_eok: payload.book_eok
    };
    close();
    try { window.naiShowView('valuation'); } catch (e) { /* noop */ }
    setTimeout(function () {
      try { if (window.NAI_VAL && window.NAI_VAL.show) window.NAI_VAL.show(); } catch (e) { /* noop */ }
      toast('🏗 개발수지(RLV)로 전달했습니다 — 대지 ' + n0(payload.area_py) + '평 · 용적률 ' + payload.far_pct +
        '% · 지하계수 ' + payload.gfa_factor + '. 분양가·공사비는 기존 값을 유지하니 실제 자료로 보정하세요.');
    }, 80);
  }

  /* ── 개략설계 → 사업수지(IRR·역산 매입가) — 2026-12-10 새 연결 고리
     대지면적·용도지역·개발유형·용적률·객실/층수를 그대로 넘겨, 사업수지가 같은 기준으로 계산됩니다. */
  function toCaseStudy() {
    var d = S.calc || calc();
    if (!window.NAI_DEVCASE) { toast('사업수지 모듈을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.', true); return; }
    if (S.asset && !(S.assetAreaM2 > 0)) {
      toast('물건 대지면적을 시트에서 찾지 못했습니다 — 사업수지에서 면적을 먼저 확인하세요.', true);
    }
    var payload = { asset: S.asset, inp: S.inp, calc: d };
    close();
    try { window.NAI_DEVCASE.open(payload); } catch (e) { toast('사업수지를 열지 못했습니다.', true); }
  }

  function toIncome() {
    var d = S.calc || calc();
    if (!window.NAI_VAL || !window.NAI_VAL.state || !window.naiShowView) { toast('밸류에이션 모듈을 찾지 못했습니다.', true); return; }
    var sectorMap = { office: 'office', hotel: 'hotel', logistics: 'logistics', retail: 'retail', dc: 'datacenter', mixed: 'office' };
    var sec = sectorMap[d.inp.use] || 'office';
    var st = window.NAI_VAL.state;
    st.presetId = '';
    st.inp = {
      mode: 'income', name: ((S.asset && S.asset.name) || d.inp.name || '개략 가설계') + ' · 매스 전달',
      sector: sec, area_py: Math.round(d.effArea / PY),
      hold_years: 5, anchor: 'price',
      /* 매입가를 임의 기본값(1,000억)으로 채우지 않습니다 — 물건 값이 없으면 0(미입력)으로 두고 화면에서 입력합니다. */
      price_eok: (S.asset && assetPriceEok(S.asset)) || 0,
      entry_cap: 0, acq_cost_pct: sec === 'logistics' ? 4.6 : 6.4, exit_cost_pct: 0.5,
      exit_cap_pct: sec === 'office' ? 4.5 : 5.5,
      rent_mode: 'pyeong', rent_annual: 0,
      rent_per_py_month: sec === 'office' ? 95000 : (sec === 'logistics' ? 33000 : 45000),
      rf_months: 2, other_income: 0, vacancy_pct: 3, rent_growth_pct: 2,
      opex: 0, opex_growth_pct: 2, other_cost: 0,
      capex_initial: 0, capex_annual: 0, exit_capex: 0, add_noi: 0, add_noi_start: 2,
      ltv_senior: 60, ltv_mezz: 0, deposit_eok: 0,
      s_rate1: 5.2, s_rate2: 4.8, s_rate3: 4.5, m_rate1: 6.7, m_rate2: 6.2, m_rate3: 5.8,
      target_irr: 10, asset_id: (S.asset && S.asset.id) || ''
    };
    close();
    try { window.naiShowView('valuation'); } catch (e) { /* noop */ }
    setTimeout(function () {
      try { if (window.NAI_VAL && window.NAI_VAL.show) window.NAI_VAL.show(); } catch (e) { /* noop */ }
      toast('💰 수익형 밸류에이션으로 전달했습니다 — 연면적이 아닌 추정 전용면적(' + n0(d.effArea / PY) +
        '평)을 임대면적으로 넣었습니다. 임대료·OPEX는 시장 가정치이니 실제 자료로 보정하세요.');
    }, 80);
  }

  function assetPriceEok(a) {
    var s = String((a && a.price_info) || '');
    var m = s.match(/(?:매각가|희망매각가|희망 매각가|매입가|분양가|제안가|가격)\s*[:：]?\s*([\d,]+(?:\.\d+)?)\s*억/);
    return m ? num(String(m[1]).replace(/,/g, '')) : 0;
  }

  /* ─────────────────────────── 14. AI 텍스트·이미지 ─────────────────────────── */
  function aiPrompt(d) {
    var a = S.asset || {};
    var L = [];
    L.push('[딜브릿지 개략 가설계(HBU) 검토 요청]');
    L.push('');
    L.push('■ 사업 개요');
    if (a.name) L.push('- 자산명: ' + txt(a.name));
    if (a.address) L.push('- 주소: ' + txt(a.address));
    if (a.region) L.push('- 권역: ' + txt(a.region));
    L.push('- 대지면적: ' + n0(d.siteM2) + '㎡ (' + n0(d.siteM2 / PY) + '평)' + (d.donation ? ' · 기부채납 ' + n1(d.donation) + '%' : ''));
    L.push('- 용도지역: ' + d.zone.n + ' (서울시 조례 기본 건폐율 ' + d.zone.bcr + '% · 용적률 ' + n0(d.zone.far) + '% / 법정 상한 건폐율 ' + d.zone.maxBcr + '% · 용적률 ' + n0(d.zone.maxFar) + '%)');
    L.push('- 적용 규모: 건폐율 ' + n1(d.bcr) + '% · 용적률 ' + n0(d.far) + '% (기본 ' + n0(d.farBase) + '% + 조건부 인센티브 ' + n1((d.farInc || {}).total || 0) + '%p)');
    L.push('- 목표 용도: ' + d.use.n);
    L.push('- 건축면적 ' + n0(d.buildM2) + '㎡ · 지상 연면적 ' + n0(d.aboveGfa) + '㎡ · 지하 연면적 ' + n0(d.basementM2) +
      '㎡ · 총 연면적 ' + n0(d.totalGfa) + '㎡');
    L.push('- 지상 ' + d.aboveFloors + '층 / 지하 ' + d.basement + '층 · 층고 ' + n1(d.fh) + 'm · 높이 약 ' + n0(d.heightM) + 'm');
    L.push('- 추정 전용면적 ' + n0(d.effArea) + '㎡ (전용률 ' + n1(d.eff) + '%)');
    if (d.units) L.push('- 추정 세대수: ' + n0(d.units) + '세대 (전용 ' + n0(d.avgUnit) + '㎡ 기준)');
    if (d.rooms) L.push('- 추정 객실수: ' + n0(d.rooms) + '실 (1실당 50㎡ 가정)');
    L.push('- 법정 주차 개략치: ' + n1(d.parkSlots) + '대 (' + d.parkLabel + ')');
    L.push('');
    L.push('■ 층별 용도 배분');
    var rows = d.levels.slice().sort(function (x, y) { return y.y0 - x.y0; }).slice(0, 26);
    L.push('| 층 | 용도 | 바닥면적(㎡) |');
    L.push('|---|---|---|');
    rows.forEach(function (l) { L.push('| ' + l.label + ' | ' + (USE_LABEL[l.use] || l.use) + ' | ' + n0(l.areaM2) + ' |'); });
    if (d.levels.length > rows.length) L.push('| … | (이하 생략) | |');
    L.push('');
    L.push('■ 요청 사항');
    L.push('1) HBU 대안 3개를 비교표로: ① 현재 계획 ② 대안 A(용도·규모 조정) ③ 대안 B(용도전환·복합화). ' +
      '각 안의 규모(연면적·층수)·예상 공사비(평당)·예상 수익(임대료 또는 분양가)·개발이익·핵심 리스크를 같은 기준으로 비교해 주세요.');
    L.push('2) 현재 안의 기준층 조닝안 1개: 코어 위치(중심/편심), 임대 분절(전층/반층), 전용률 개선 여지, 피난·설비 샤프트 배치를 간단한 평면 설명으로 제시해 주세요.');
    L.push('3) 인허가·설계 리스크 5개: 용도지역 상한과 조례 완화/강화, 경관·교통영향, 주차, 일조·이격, 구조·층고(특히 ' + d.use.n + ') 관점.');
    L.push('4) 사업성 결론 3줄: 이 규모·용도가 이 대지에서 합리적인지, 어떤 조건이면 성립하는지.');
    L.push('');
    L.push('※ 수치는 위 가설계 가정에서 나온 값입니다. 확인된 사실과 추정을 구분하고, 추정에는 가정을 명시해 주세요.');
    L.push('※ 답변 끝에 "초기 사업성·HBU 검토용 개략 가설계이며 인허가·실시설계 도면이 아님"을 표기해 주세요.');
    L.push('(출처: 딜브릿지 개략 가설계 · ' + today() + ')');
    return L.join('\n');
  }

  function aiText() {
    var d = S.calc || calc();
    if (window.NAI_AI_INLINE && window.NAI_AI_INLINE.open) {
      window.NAI_AI_INLINE.open({ prompt: aiPrompt(d), scope: 'mass', title: 'HBU 비교 · ' + ((S.asset && S.asset.name) || d.use.n), assetId: (S.asset && S.asset.id) || '' });
      return;
    }
    /* 인라인 모듈이 없으면 프롬프트 복사 + Gemini 폴백 */
    copyFallback(aiPrompt(d), 'HBU 검토 프롬프트를 복사했습니다. Gemini·Claude 창에 붙여넣기(Ctrl+V) 하세요.');
  }

  function materialHint(d) {
    var seen = {}, out = [];
    d.levels.filter(function (l) { return !l.below; }).forEach(function (l) { if (!seen[l.use]) { seen[l.use] = 1; out.push(USE_LABEL[l.use] || l.use); } });
    var m = {
      '오피스': '유리 커튼월과 알루미늄 멀리언', '객실': '객실층은 깊이 있는 창호와 수평 루버, 저층부는 석재',
      '창고': '색상 패널과 대형 셔터, 상부 채광창', '리테일': '1층은 개방형 쇼윈도와 캐노피',
      '주거': '발코니 유리난간과 밝은 석재', '로비·부대': '석재·금속 캐노피와 개방감',
      '전산·기계': '금속 패널과 루버'
    };
    return out.map(function (k) { return k + ' — ' + (m[k] || '현실적인 마감재'); }).join(', ');
  }

  /* 이미지 편집(img2img) 지시문 — 매스 캡처를 입력 이미지로 넣고 "형태는 두고 재질만" 요청합니다. */
  function imageEditPrompt(d, view) {
    var a = S.asset || {};
    var L = [];
    L.push('[이미지 편집 요청 — 첨부한 3D 매스 캡처를 실사 ' + (view === 'eye' ? '투시도' : '조감도') + '로]');
    L.push('첨부 이미지는 ' + (a.name ? txt(a.name) + ' ' : '') + d.use.n + ' 개발 계획의 등각 3D 매스 스터디 화면 캡처입니다.');
    L.push('규칙');
    L.push('1) 건물의 매스 형태·층수·높이 비율·대지 경계·용도별 배치를 그대로 유지하세요. 층을 더하거나 빼지 말고 형태를 넓히거나 줄이지 마세요.');
    L.push('2) 색으로 구분된 매스를 실제 재료로 바꾸세요 — ' + materialHint(d) + '.');
    L.push('3) 주변에 도로·보도·가로수·보행자·차량 진입부 등 한국 도심 맥락을 자연스럽게 넣으세요.');
    L.push('4) ' + (view === 'eye' ? '사람 눈높이의 3/4 투시' : '45도 상공의 3/4 조감') + ' — 첨부 이미지와 같은 방향·구도를 유지하고, 낮 시간·맑은 하늘·사실적 건축 렌더링으로.');
    L.push('5) 이미지 안에 글자·치수선·워터마크·로고는 넣지 마세요.');
    L.push('스펙(참고용): 대지 ' + n0(d.siteM2) + '㎡ (' + n1(d.siteW) + '×' + n1(d.siteD) + 'm), 건폐율 ' + n1(d.bcr) + '%, 용적률 ' + n0(d.far) +
      '%, 지상 ' + d.aboveFloors + '층·지하 ' + d.basement + '층, 높이 약 ' + n0(d.heightM) + 'm, 연면적 ' + n0(d.totalGfa) + '㎡.' +
      (d.hotel ? (' 객실 ' + n0(d.rooms) + '실 규모 호텔(' + d.hotel.grade.n + ').') : '') +
      (d.logi ? (' 도크 ' + d.logi.docks + '개·차량 램프 ' + n0(d.logi.rampLen) + 'm 물류센터.') : ''));
    L.push('English: keep the exact massing, floor count and site boundary of the attached image; re-render only materials, glazing, landscaping and urban context as a photoreal architectural ' +
      (view === 'eye' ? 'eye-level perspective' : 'aerial view') + '. No text, dimensions or watermark.');
    L.push('※ ' + DISCLAIM);
    return L.join('\n');
  }

  /* 예전 이름 유지(공개 API) */
  function imagePromptFull(d, view) { return imageEditPrompt(d, view); }

  var STYLES = [
    { k: 'keep', n: '현재 그대로', note: '' },
    { k: 'curtain', n: '유리 커튼월', note: '고성능 유리 커튼월과 얇은 알루미늄 멀리언, 유리 반사가 깊은 현대적 업무 외피' },
    { k: 'stone', n: '석재 클래식', note: '화강석·라임스톤 마감의 클래식한 기단부와 수평 코니스, 중후한 석재 외피' },
    { k: 'greenery', n: '우드+그린월', note: '친환경 목재 루버와 외벽 그린월, 옥상 조경이 어우러진 웰니스 스타일' },
    { k: 'minimal', n: '미니멀', note: '장식 없는 단순한 매스와 메탈패널, 절제된 흑백 톤의 미니멀리즘' }
  ];
  function styleNoteOf(key) { for (var i = 0; i < STYLES.length; i++) if (STYLES[i].k === key) return STYLES[i]; return STYLES[0]; }


  function scrollOutToBottom() {
    setTimeout(function () {
      var host = $('.ms-out');
      if (host) { try { host.scrollTop = host.scrollHeight; } catch (e) { /* noop */ } }
    }, 60);
  }

  function aiImagePane(opts) {
    var pane = $('#msAiImgPane');
    if (!pane) return;
    var d = S.calc || calc();
    pane.classList.remove('hidden');
    S.massShot = captureDataURL();
    if (!Array.isArray(S.inp.styles) || !S.inp.styles.length) S.inp.styles = ['keep'];
    var st = S.inp.styles;
    pane.innerHTML = [
      '<div class="ms-aipane-h">🖼 AI 조감도·투시도 <span>아래 매스 캡처를 그대로 입력 이미지로 보내 실사 렌더합니다</span></div>',
      '<div class="ms-aipane-row">',
      '  <label class="ms-radio"><input type="radio" name="msView" value="aerial" checked> 조감도</label>',
      '  <label class="ms-radio"><input type="radio" name="msView" value="eye"> 투시도(눈높이)</label>',
      '  <label class="ms-radio"><input type="radio" name="msView" value="both"> 둘 다</label>',
      '</div>',
      '<div class="ms-aipane-row"><span class="ms-lbl">렌더 모드</span>',
      '  <button type="button" class="ms-chip' + (S.inp.renderMode !== 'new' ? ' on' : '') + '" data-rmode="remodel">리모델링 · 형상 유지</button>',
      '  <button type="button" class="ms-chip' + (S.inp.renderMode === 'new' ? ' on' : '') + '" data-rmode="new">재건축·신축 · 형상 자유</button>',
      '</div>',
      '<div class="ms-aipane-row"><span class="ms-lbl">스타일</span>',
      STYLES.map(function (s) {
        return '<button type="button" class="ms-chip' + (st.indexOf(s.k) >= 0 ? ' on' : '') + '" data-style="' + s.k + '">' + esc(s.n) + '</button>';
      }).join(''),
      '</div>',
      '<div class="ms-field" style="margin:2px 0 6px"><input id="msStyleNote" type="text" placeholder="스타일 직접 입력 (예: 유리 커튼월, 저층 석재 상가, 옥상 조경)" value="' + esc(S.inp.styleNote || '') + '"></div>',
      '<div class="ms-shot">' + (S.massShot ? '<img src="' + S.massShot + '" alt="입력 매스 캡처">' : '<div class="ms-img-empty">매스 캡처를 만들지 못했습니다 — 3D 탭을 한 번 열어 주세요.</div>') +
      '<div class="ms-shot-h">입력 이미지 · ' + n0(d.siteW) + '×' + n0(d.siteD) + 'm 대지 · ' + d.aboveFloors + '층 매스' + (S.planImg ? ' · 평면 도면 함께 전송' : '') + '</div></div>',
      '<div class="ms-aipane-row">',
      '  <button type="button" class="ms-btn main" id="msImgRun">🎨 실사 조감도 생성</button>',
      '  <button type="button" class="ms-btn" id="msShotSave">📸 캡처 PNG 저장</button>',
      '  <button type="button" class="ms-btn ghost" id="msImgCopy">프롬프트 복사</button>',
      '</div>',
      '<div class="ms-aipane-note">Gemini 이미지 편집(gemini-2.5-flash-image 계열)으로 <b>매스 형태를 유지한 채</b> 재질·조경·주변만 실사로 바꿉니다. ' +
      '스타일을 2~3개 고르면 같은 매스로 안을 나란힌 비교합니다. 키가 없거나 서버가 옛 버전이면 <b>캡처 PNG + 프롬프트</b>로 바로 넘어갈 수 있게 안내합니다.</div>',
      '<div id="msImgOut" class="ms-imgout"><div class="ms-img-empty">아직 생성한 이미지가 없습니다 — [실사 조감도 생성]을 누르세요.</div></div>',
      '<p class="ms-disclaim2">※ 생성 이미지는 개념 참고용입니다. ' + esc(DISCLAIM) + '</p>'
    ].join('\n');

    $$('[data-rmode]', pane).forEach(function (b) {
      b.addEventListener('click', function () { S.inp.renderMode = b.getAttribute('data-rmode'); aiImagePane(); });
    });
    $$('[data-style]', pane).forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-style');
        var arr = (S.inp.styles || []).slice();
        var at = arr.indexOf(k);
        if (at >= 0) { if (arr.length > 1) arr.splice(at, 1); }
        else { arr.push(k); if (arr.length > 3) arr.shift(); }
        if (arr.indexOf('keep') >= 0 && arr.length > 1) arr = arr.filter(function (x) { return x !== 'keep'; });
        S.inp.styles = arr;
        aiImagePane();
      });
    });
    var sn = $('#msStyleNote', pane);
    if (sn) sn.addEventListener('input', function () { S.inp.styleNote = sn.value; });
    $('#msShotSave', pane).addEventListener('click', function () {
      if (S.massShot) downloadDataUrl(S.massShot, '딜브릿지_매스캡처_' + today().replace(/-/g, '') + '.png');
      else toast('캡처가 없습니다.', true);
    });
    $('#msImgCopy', pane).addEventListener('click', function () {
      var picks = (S.inp.styles && S.inp.styles.length) ? S.inp.styles : ['keep'];
      var pr = imageEditPrompt(d, 'aerial', styleNoteOf(picks[0]));
      copyFallback(pr, '이미지 편집 지시문을 복사했습니다. Gemini에 [매스 캡처 PNG]와 함께 붙여넣으세요.');
    });
    $('#msImgRun', pane).addEventListener('click', function () {
      var v = ($$('input[name="msView"]', pane).filter(function (r) { return r.checked; })[0] || {}).value || 'aerial';
      runImage(d, v, pane);
    });

    /* 패널이 화면 밖(아래)에 열려 "아무 변화 없음"으로 보이던 문제 — 열자마자 보이게 스크롤 */
    try { pane.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* noop */ }
    var outHost = $('.ms-out');
    if (outHost) { try { outHost.scrollTop = outHost.scrollHeight; } catch (e2) { /* noop */ } }
    if (opts && opts.auto) runImage(d, 'aerial', pane);
  }

  function runImage(d, view, pane) {
    var out = $('#msImgOut', pane);
    if (!out || S.imgBusy) return;
    S.massShot = S.massShot || captureDataURL();
    var picks = (S.inp.styles && S.inp.styles.length) ? S.inp.styles : ['keep'];
    if (!window.NAI_AI_INLINE || !window.NAI_AI_INLINE.renderMass) {
      fallbackImage(d, view, out, { code: 'no_server', message: '인라인 AI 모듈(ai_inline.js)이 없습니다.' }, picks[0]);
      return;
    }
    if (!S.massShot) {
      fallbackImage(d, view, out, { code: 'no_capture', message: '매스 캡처를 만들지 못했습니다.' }, picks[0]);
      return;
    }
    S.imgBusy = true;
    var btn = $('#msImgRun', pane);
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="ms-spin"></span> 생성 중…'; }
    var views = view === 'both' ? ['aerial', 'eye'] : [view];
    var tasks = [];
    views.forEach(function (v) { picks.forEach(function (k) { tasks.push({ v: v, k: k }); }); });
    out.innerHTML = '<div class="ms-img-loading"><span class="ms-spin"></span> 매스 캡처를 Gemini 이미지 편집으로 보내는 중… (' +
      tasks.length + '장 · 보통 15~40초, 순차 생성)</div>';
    var results = [];
    var b64 = String(S.massShot).split(',')[1] || '';
    var chain = Promise.resolve();
    tasks.forEach(function (t) {
      chain = chain.then(function () {
        var pr = imageEditPrompt(d, t.v, styleNoteOf(t.k));
        return window.NAI_AI_INLINE.renderMass({
          prompt: pr, view: t.v, aspect: '16:9', scope: 'mass',
          mode: S.inp.renderMode || 'remodel',
          image: { mime: 'image/png', base64: b64 },
          asset_id: (S.asset && S.asset.id) || ''
        }).then(function (j) { results.push({ v: t.v, k: t.k, j: j }); },
          function (e) { results.push({ v: t.v, k: t.k, j: { ok: false, code: 'error', message: String(e && e.message || e) } }); });
      });
    });
    chain.then(function () {
      S.imgBusy = false;
      if (btn) { btn.disabled = false; btn.innerHTML = '🎨 실사 조감도 생성'; }
      var ok = results.filter(function (r) { return r.j && r.j.ok; });
      if (!ok.length) {
        fallbackImage(d, view, out, (results[0] && results[0].j) || { code: 'error', message: '이미지 생성 실패' }, picks[0]);
        return;
      }
      var h = '<div class="ms-img-grid">';
      ok.forEach(function (r, idx) {
        var j = r.j;
        S.lastImg = j;
        var stl = styleNoteOf(r.k);
        h += '<figure class="ms-img-card"><img src="' + j.image.dataUrl + '" alt="' + (r.v === 'eye' ? '투시도' : '조감도') + '">';
        h += '<figcaption><b>' + (r.v === 'eye' ? '투시도' : '조감도') + '</b> · ' + esc(stl.k === 'keep' ? '기본' : stl.n) + ' · ' + esc(j.model || '') + ' · ' + n1((j.ms || 0) / 1000) + '초' +
          '<span class="ms-img-acts"><button type="button" class="ms-mini" data-dl="' + idx + '">PNG 저장</button>' +
          '<button type="button" class="ms-mini" data-regen="' + r.v + '">다시</button></span></figcaption></figure>';
      });
      h += '</div>';
      h += '<div class="ms-img-check">🔍 입력 매스(위 썸네일)와 비교해 <b>층수·매스 윤곽·코어 위치</b>가 달라졌으면 [다시]로 재생성하세요. ' +
        '형태가 크게 달라진 결과를 그대로 보고서에 쓰지 마세요.</div>';
      var fails = results.filter(function (r) { return !(r.j && r.j.ok); });
      if (fails.length) {
        h += '<div class="ms-img-warn">⚠️ ' + fails.length + '장은 생성되지 않았습니다 — ' +
          esc((fails[0].j && (fails[0].j.message || fails[0].j.code)) || '') + '</div>';
      }
      h += '<p class="ms-disclaim2">※ 생성 이미지는 개념 참고용입니다. ' + esc(DISCLAIM) + '</p>';
      out.innerHTML = h;
      scrollOutToBottom();
      $$('[data-dl]', out).forEach(function (b) {
        b.addEventListener('click', function () {
          var i = parseInt(b.getAttribute('data-dl'), 10);
          var j = ok[Math.min(i, ok.length - 1)].j;
          downloadDataUrl(j.image.dataUrl, '딜브릿지_AI_' + (ok[i] ? (ok[i].v === 'eye' ? '투시도' : '조감도') : '이미지') + '_' + today().replace(/-/g, '') + '.png');
        });
      });
      $$('[data-regen]', out).forEach(function (b) {
        b.addEventListener('click', function () { runImage(d, b.getAttribute('data-regen'), pane); });
      });
    });
  }

  function fallbackImage(d, view, out, j, styleKey) {
    var code = (j && j.code) || 'error';
    var label = {
      no_api_key: '서버에 이미지 생성 키가 없습니다',
      image_model_unsupported: '이 키로 쓸 수 있는 이미지 편집 모델이 없습니다',
      model_not_found: '이미지 모델명을 쓸 수 없습니다',
      no_server: '서버 주소(SYNC_URL)가 없습니다',
      no_capture: '매스 캡처를 만들지 못했습니다',
      bad_request: '이미지 요청이 서버에서 거부되었습니다',
      quota_exceeded: '오늘 이미지 생성 한도를 넘었습니다',
      forbidden: '이 계정에는 AI 권한이 없습니다',
      unknown_action: '서버에 AI 프록시가 아직 없습니다(AiProxy v18 배포 전)',
      unauthorized: '접속 세션이 만료되었습니다'
    }[code] || '이미지 생성 실패';
    var pr = imageEditPrompt(d, view === 'eye' ? 'eye' : 'aerial', styleNoteOf(styleKey || 'keep'));
    out.innerHTML = [
      '<div class="ms-img-fallback">',
      '  <div class="ms-img-fb-h">⚠️ ' + esc(label) + '</div>',
      '  <div class="ms-img-fb-b">' + esc((j && j.message) || '') + '</div>',
      (j && j.hint) ? '  <div class="ms-img-fb-hint">' + esc(j.hint) + '</div>' : '',
      '  <div class="ms-img-fb-note"><b>바로 하는 방법:</b> ① [매스 캡처 PNG 내려받기] ② Gemini 이미지 편집 창을 열고 ③ 캡처를 첨부한 뒤 ④ 지시문을 붙여넣으세요. 첨부한 캡처가 그대로 기준 매스가 됩니다.</div>',
      '  <div class="ms-img-fb-acts">',
      '    <button type="button" class="ms-btn main" id="msFbSave">📸 매스 캡처 PNG 내려받기</button>',
      '    <button type="button" class="ms-btn" id="msFbCopy">지시문 복사</button>',
      '    <button type="button" class="ms-btn" id="msFbGemini">Gemini 새 창</button>',
      '    <button type="button" class="ms-btn ghost" id="msFbRetry">다시 시도</button>',
      '  </div>',
      '  <pre class="ms-img-fb-prompt">' + esc(pr) + '</pre>',
      '  <p class="ms-disclaim2">※ ' + esc(DISCLAIM) + '</p>',
      '</div>'
    ].join('\n');
    scrollOutToBottom();
    var sv = $('#msFbSave', out);
    if (sv) sv.addEventListener('click', function () {
      if (S.massShot) downloadDataUrl(S.massShot, '딜브릿지_매스캡처_' + today().replace(/-/g, '') + '.png');
      else toast('캡처가 없습니다 — 3D 탭을 한 번 열어 주세요.', true);
    });
    var cp = $('#msFbCopy', out);
    if (cp) cp.addEventListener('click', function () { copyFallback(pr, '이미지 편집 지시문을 복사했습니다.'); });
    var gm = $('#msFbGemini', out);
    if (gm) gm.addEventListener('click', function () { copyFallback(pr, '지시문을 복사했습니다. Gemini 창에 매스 캡처를 첨부하고 붙여넣기 하세요.'); try { window.open('https://gemini.google.com/app', 'oaabGemini'); } catch (e) { /* noop */ } });
    var rt = $('#msFbRetry', out);
    if (rt) rt.addEventListener('click', function () {
      var pane = $('#msAiImgPane');
      if (pane) runImage(S.calc || calc(), view, pane);
    });
  }

  function downloadDataUrl(url, name) {
    try {
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { a.remove(); }, 1200);
    } catch (e) { toast('이미지 저장이 차단되었습니다.', true); }
  }

  function copyFallback(text, okMsg) {
    function legacy(t) {
      try {
        var ta = document.createElement('textarea');
        ta.value = t; ta.style.position = 'fixed'; ta.style.top = '-1000px';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy'); ta.remove(); return ok;
      } catch (e) { return false; }
    }
    var p = (navigator.clipboard && navigator.clipboard.writeText)
      ? navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacy(text); })
      : Promise.resolve(legacy(text));
    p.then(function (ok) { toast(ok ? okMsg : '복사가 차단되었습니다 — 자물쇠 아이콘에서 클립보드 권한을 허용하세요.', !ok); });
  }

  /* ─────────────────────────── 15. 열기/닫기 ─────────────────────────── */
  /* 테스트·예시 프리셋 — 실제 물건 수치로 형상·도해를 확인할 때 */
  var PRESETS = {
    jongno: {
      name: '종로플레이스(서울 종로구 창경궁로 120)', siteM2: 3382.96, siteW: 78, siteD: 43.4,
      use: 'office', zone: 'gen_com', bcr: 59, far: 800, basement: 7, eff: 60, fh: 4.0, tr: 1.0, roof: 'mech'
    }
  };

  /* ─────────────────── 접근 범위 — 일반 공개 잠금 (2026-12-02) ───────────────────
     개략 가설계(매스 스터디)는 사용 제한 권한, 그중에서도 밸류에이션 화면이 열리는
     계정만 씁니다. 일반 공개(비로그인·외부 방문자·초대 게스트)에게는 버튼·모달·
     지도 상세 진입점을 모두 만들지 않고, 열려 있으면 즉시 닫습니다.
     판정은 앱의 단일 기준(app.js canView)을 그대로 따릅니다. */
  function canUse() {
    var nm = window.naiMap;
    if (nm && typeof nm.canView === 'function') {
      try { return !!nm.canView('valuation'); } catch (e) { return false; }
    }
    if (nm && typeof nm.role === 'function') {
      try { var r = nm.role(); return !(r === 'external' || r === 'guest'); } catch (e2) { return false; }
    }
    return false;   /* 앱 컨텍스트를 확인할 수 없으면 열지 않습니다 */
  }
  function removeButtons() {
    var list = document.querySelectorAll('[data-mass-study]');
    Array.prototype.forEach.call(list, function (b) { if (b.parentNode) b.parentNode.removeChild(b); });
  }

  /* ─────────────────── 도면(DXF) 파이프라인 연결 (2026-12-29) ───────────────────
     개략설계 「📐 도면(DXF)」 탭 안에 8단계 파이프라인(dxf_pipeline.js)을 붙이고,
     「사업수지에 공사비·연면적 반영」을 기존 개략설계→사업수지 경로(NAI_DEVCASE.open)로 이어 줍니다. */
  function mountDxf() {
    var root = $('#msDxfRoot');
    if (!root || !window.NAI_DXF) return;
    window.NAI_DXF.attach(root, {
      getCalc: function () { return S.calc || calc(); },
      getInp: function () { return S.inp; },
      getAsset: function () { return S.asset; },
      toCase: function (payload) {
        if (!window.NAI_DEVCASE) { toast('사업수지 모듈을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.', true); return; }
        var d = S.calc || calc();
        var p = { asset: S.asset, inp: S.inp, calc: d };
        if (payload && payload.cost) p.cost = payload.cost;
        if (payload && payload.area) p.area = payload.area;
        msActiveTab = 'iso';
        close();
        try { window.NAI_DEVCASE.open(p); } catch (e) { toast('사업수지를 열지 못했습니다.', true); }
      }
    });
  }

  function open(asset) {
    if (!canUse()) {
      toast('개략 가설계는 사용 제한 권한에서 열립니다.', true);
      return;
    }
    overlay();
    msActiveTab = 'iso';
    var bd0 = $('.ms-body'); if (bd0) bd0.classList.remove('ms-dxf-wide');
    loadStore();
    S.asset = asset || null;
    S.assetAreaM2 = 0;
    S.massShot = '';
    S.key = (asset && asset.id) ? String(asset.id) : '__free';
    var saved = STORE.byId[S.key];
    /* ① 다른 물건의 입력값이 따라오지 않게 — 저장값의 물건 ID 가 다르면 버립니다 */
    if (saved && asset && String(saved._assetId || '') !== String(asset.id)) saved = null;
    var ar = asset ? assetAreaPy(asset) : 0;
    if (saved) {
      S.inp = mergeInp(saved);
      /* 예전 저장값 호환 — 기본 용적률 칸이 없으면 저장된 용적률을 기본값으로 */
      if ((saved.farBase == null || saved.farBase === '') && saved.far != null) S.inp.farBase = num(saved.far, zoneOf(S.inp.zone).far);
      if (S.inp._usePrev === undefined) S.inp._usePrev = S.inp.use;
      if (S.inp._zonePrev === undefined) S.inp._zonePrev = S.inp.zone;
      /* ② 시트 면적이 정본 — 물건에서 자동으로 넣은 값(_autoArea)은 열 때마다 다시 맞춥니다 */
      if (asset && saved._autoArea && ar > 50) {
        S.inp.siteM2 = ar * PY;
        S.assetAreaM2 = Math.round(S.inp.siteM2 * 10) / 10;
      }
    } else if (asset) {
      var base = mergeInp({});
      base.name = txt(asset.name) || base.name;
      base._assetId = String(asset.id);
      if (ar > 50) {
        base.siteM2 = ar * PY;
        base._autoArea = true;
        S.assetAreaM2 = Math.round(base.siteM2 * 10) / 10;
      } else {
        /* 물건에서 대지면적을 못 찾았습니다 — 5,000㎡ 프리셋을 물건 면적인 것처럼 쓰지 않습니다 */
        base._autoArea = false;
        base._areaUnknown = true;
      }
      var z = guessZone(asset);
      if (z) base.zone = z;
      var zz0 = zoneOf(base.zone);
      base.bcr = zz0.bcr; base.farBase = zz0.far;
      /* 물건 데이터(asset.facts 등)에 실제 용적률·건폐율 수치가 있으면 최우선 적용 (2026-12-20) */
      var ab = assetFarBcr(asset);
      if (ab.bcr > 0) base.bcr = ab.bcr;
      if (ab.far > 0) base.farBase = ab.far;
      base._zonePrev = base.zone;
      var u = guessUse(asset);
      if (u) { base.use = u; }
      if (base.use === 'hotel') { base.inhHotel = true; base.inhHotelPct = INH_HOTEL_PCT; }
      base._usePrev = base.use;
      base.far = farResult(base, zoneOf(base.zone)).far;
      S.inp = base;
    } else if (!S.inp) {
      S.inp = mergeInp({});
    } else {
      S.inp = mergeInp(S.inp);
    }
    if (!asset) S.assetAreaM2 = S.assetAreaM2 || 0;
    cam.yaw = S.yaw; cam.pitch = S.pitch; cam.zoom = S.zoom;
    $('#msCtx').textContent = (asset && asset.name) ? txt(asset.name) : (S.inp.name || '자유 입력');
    $('#massStudyRoot').classList.remove('hidden');
    document.body.classList.add('ms-body-lock');
    S.open = true;
    /* 📐 용적률 조사본(NAI_FAR, 2026-12-23)의 허용 용적률·대지면적을 매스 시작값으로 — CM 개략설계 이식 */
    if (asset && window.NAI_FAR_UI && window.NAI_FAR_UI.seedMass) { try { window.NAI_FAR_UI.seedMass(asset); } catch (eFar) { /* noop */ } }
    render();
  }

  function close() {
    var el = $('#massStudyRoot');
    if (el) el.classList.add('hidden');
    document.body.classList.remove('ms-body-lock');
    S.open = false;
    save();
  }

  /* 대지면적 추출 — '연면적 12,000평' 같은 값을 대지로 오인하지 않도록
     '대지·사업지·부지·토지' 앞에 붙은 숫자를 먼저 찾습니다. */
  function assetAreaPy(a) {
    var s = String((a && (a.scale_info || '')) + ' ' + String((a && a.notes) || ''));
    var pref = s.match(/(?:대지|사업지|부지|토지|매입면적)[^0-9]{0,6}([\d,\.]+)\s*(평|㎡)/);
    if (pref) {
      var v = num(pref[1].replace(/,/g, ''), 0);
      return pref[2] === '㎡' ? v / PY : v;
    }
    /* 연면적·건축면적·전용면적은 대지가 아니므로 건너뜁니다 */
    var re = /([\d,\.]+)\s*(평|㎡)/g, mm;
    while ((mm = re.exec(s)) !== null) {
      var head = s.slice(Math.max(0, mm.index - 10), mm.index);
      if (/(연면적|건축면적|전용면적|공급면적|임대면적|분양면적)/.test(head)) continue;
      var val = num(mm[1].replace(/,/g, ''), 0);
      return mm[2] === '㎡' ? val / PY : val;
    }
    return 0;
  }
  function guessZone(a) {
    var s = String((a && (a.sub_type || '')) + ' ' + (a.name || '') + ' ' + ((a.facts || []).map(function (f) { return f.label + ' ' + f.value; }).join(' ')));
    if (/중심상업/.test(s)) return 'ctr_com';
    if (/일반상업/.test(s)) return 'gen_com';
    if (/근린상업/.test(s)) return 'neu_com';
    if (/준주거/.test(s)) return 'quasi_res';
    if (/준공업/.test(s)) return 'jun_ind';
    if (/일반공업/.test(s)) return 'gen_ind';
    if (/3종/.test(s)) return 'r3';
    if (/2종/.test(s)) return 'r2';
    if (/자연녹지/.test(s)) return 'nat_green';
    return '';
  }
  function guessUse(a) {
    var s = String((a && (a.sector || '')) + ' ' + (a.name || '') + ' ' + (a.sub_type || ''));
    if (/호텔|hotel/.test(s)) return 'hotel';
    if (/물류|창고|logistic/.test(s)) return 'logistics';
    if (/데이터센터|DC\b/.test(s)) return 'dc';
    if (/리테일|상가|retail/.test(s)) return 'retail';
    if (/주거|공동주택|아파트|living|재건축|재개발/.test(s)) return 'mixed';
    if (/오피스|업무|office/.test(s)) return 'office';
    return '';
  }

  /* ─────────────────────────── 16. 버튼 주입 ─────────────────────────── */
  function injectButtons() {
    /* 일반 공개에게는 진입점을 만들지 않습니다 — 이미 붙어 있던 버튼도 지웁니다 */
    if (!canUse()) { removeButtons(); return; }
    /* 물건 상세 패널 액션 */
    var acts = $('.detail-actions');
    if (acts && !$('[data-mass-study]', acts)) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'action-btn';
      b.setAttribute('data-mass-study', '1');
      b.innerHTML = '🧱 개략 가설계';
      b.title = '대지면적·용도지역·용도로 개략 매스·연면적·주차를 산출하고 RLV·AI로 연결 (인허가 도면 아님)';
      /* 📊 밸류에이션 버튼(app.js) 앞에 넣어 🧱 개략 가설계 · 📊 개발 수지 · 📊 밸류에이션 순으로 나란히 둡니다 (2026-12-15) */
      var anchor = $('[data-act="simulate"]', acts) || $('.da-more', acts);
      if (anchor) acts.insertBefore(b, anchor); else acts.appendChild(b);
    }
    /* 밸류에이션 화면 상단 */
    var fav = $('.val-favbar');
    if (fav && !$('[data-mass-study]', fav)) {
      var blk = document.createElement('div');
      blk.className = 'vf-block';
      blk.innerHTML = '<span class="vf-t">🧱 매스 스터디</span><div class="vf-chips">' +
        '<button type="button" class="mini-btn" data-mass-study="1">개략 가설계 열기</button></div>';
      fav.appendChild(blk);
    }
  }

  /* 역할·미리보기 전환이 생기면 즉시 맞춥니다(app.js applyRoleUI 가 호출) */
  function syncVisibility() {
    if (!canUse()) {
      removeButtons();
      if (S.open) { try { close(); } catch (e) { /* noop */ } }
      return;
    }
    injectButtons();
  }

  function mount() {
    injectButtons();
    if (S.mounts) return;
    S.mounts = true;
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () {
        if (S._mt) return;
        S._mt = setTimeout(function () { S._mt = null; injectButtons(); }, 150);
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (!t.closest('[data-mass-study]')) return;
      e.preventDefault();
      open(currentAsset());
    });
  }

  function currentAsset() {
    try {
      var st = window.naiMap && window.naiMap.state;
      if (!st || !st.selectedId || !st.index) return null;
      return st.index[st.selectedId] || null;
    } catch (e) { return null; }
  }

  /* ─────────────────────────── 17. 공개 API ─────────────────────────── */
  window.NAI_MASS = {
    open: open,
    openForAsset: open,
    /* 🏗️ 3D 매스 — 3D HUD 의 [🧱 가설계 수정] 이 부릅니다 (마지막 물건 그대로 다시 열기) */
    openLast: function () { open(S.asset); },
    view3D: viewMass3D,
    buildMassSpec: buildMassSpec,
    close: close,
    calc: calc,
    toRLV: toRLV,
    toIncome: toIncome,
    toCase: toCaseStudy,
    areaPy: assetAreaPy,
    guessZone: guessZone,
    guessUse: guessUse,
    render: render,
    draw: draw,
    png: exportPNG,
    aiPrompt: aiPrompt,
    imagePrompt: imagePromptFull,
    mount: mount,
    canUse: canUse,
    sync: syncVisibility,
    state: S,
    zones: ZONES,
    uses: USES,
    parking: PARK
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
