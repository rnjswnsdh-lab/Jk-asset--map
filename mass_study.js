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

  /* ─────────────────────────── 1. 법정 상한 프리셋 ───────────────────────────
     근거: 국토의 계획 및 이용에 관한 법률 시행령 §84(건폐율)·§85(용적률) [별표]
     값은 "법정 상한"이며, 실제 한도는 시·군 도시계획조례·지구단위계획이 더 낮게 정합니다. */
  var ZONES = [
    { k: 'gen_com', n: '일반상업지역', bcr: 80, far: 1300 },
    { k: 'ctr_com', n: '중심상업지역', bcr: 90, far: 1500 },
    { k: 'neu_com', n: '근린상업지역', bcr: 70, far: 900 },
    { k: 'dist_com', n: '유통상업지역', bcr: 80, far: 1100 },
    { k: 'quasi_res', n: '준주거지역', bcr: 70, far: 500 },
    { k: 'jun_ind', n: '준공업지역', bcr: 70, far: 400 },
    { k: 'r2', n: '제2종일반주거지역', bcr: 60, far: 250 },
    { k: 'r3', n: '제3종일반주거지역', bcr: 50, far: 300 },
    { k: 'r1', n: '제1종일반주거지역', bcr: 60, far: 200 },
    { k: 'nat_green', n: '자연녹지지역', bcr: 20, far: 100 },
    { k: 'custom', n: '직접 입력', bcr: 0, far: 0 }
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
      note: '1~2층 공용부, 상부 객실. 객실 1실당 50㎡(전용 33㎡+부대) 가정.'
    },
    logistics: {
      n: '물류센터', icon: '🚚', eff: 92, fh: 10.0, tr: 1.0, sector: 'logistics',
      prog: [], pkey: 'logistics',
      note: '전면 매스(저층부 없음). 층고 10m 클리어하이트, 창고 효율 92% 가정.'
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

  var DEFAULTS = {
    siteM2: 5000, unit: 'm2', zone: 'gen_com', bcr: 60, far: 600, use: 'office',
    basement: 3, eff: 65, fh: 4.0, tr: 0.62, donation: 0, parkRegime: 'seoul',
    avgUnitM2: 84, aspect: 1.35, view: 'iso'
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
    calc: null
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
    var bcr = clamp(num(i.bcr, z.bcr || DEFAULTS.bcr), 1, 100);
    var far = clamp(num(i.far, z.far || DEFAULTS.far), 1, 2500);
    var basement = clamp(Math.round(num(i.basement, 3)), 0, 8);
    var eff = clamp(num(i.eff, u.eff), 20, 100);
    var fh = clamp(num(i.fh, u.fh), 2.4, 15);
    var tr = clamp(num(i.tr, u.tr), 0.2, 1);
    var donation = clamp(num(i.donation, 0), 0, 60);
    var aspect = clamp(num(i.aspect, 1.35), 0.4, 3);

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

    /* 전용면적 */
    var effArea = aboveGfa * eff / 100;
    var podEff = podiumArea * Math.min(100, eff + 12) / 100;   /* 저층부는 코어 부담이 작음 */
    var towerEff = Math.max(0, effArea - podEff);

    /* 세대수·객실수 */
    var avgUnit = clamp(num(i.avgUnitM2, 84), 20, 300);
    var units = 0, rooms = 0;
    if (i.use === 'mixed') units = towerEff / avgUnit;
    if (i.use === 'hotel') rooms = towerEff / 50;              /* 객실 1실당 50㎡ 가정 */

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
      var coeff = avgUnit <= 30 ? 0.5 : (avgUnit <= 60 ? 0.8 : 1.0);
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
    var towerFloorsInt = Math.max(0, Math.ceil(towerFloorsExact - 1e-6));
    for (var t = 0; t < towerFloorsInt; t++) {
      fl++;
      levels.push({ label: fl + 'F', use: i.use, areaM2: towerFootprint, y0: (fl - 1) * fh, y1: fl * fh });
    }
    var heightM = aboveFloors * fh;

    /* 매스 기하(3D용) */
    var siteW = Math.sqrt(siteM2 / aspect);
    var siteD = aspect * siteW;
    var fpScale = Math.sqrt(clamp(buildM2 / siteM2, 0.01, 1));
    var bW = siteW * fpScale, bD = siteD * fpScale;
    var trScale = Math.sqrt(tr);
    var tW = bW * trScale, tD = bD * trScale;

    return {
      inp: i, zone: z, use: u,
      siteM2: siteM2, sitePy: sitePy, netSiteM2: netSiteM2, donation: donation,
      bcr: bcr, far: far, buildM2: buildM2, aboveGfa: aboveGfa, basementM2: basementM2,
      totalGfa: totalGfa, eff: eff, effArea: effArea, towerEff: towerEff, podEff: podEff,
      podiumFloors: podiumFloors, podiumArea: podiumArea, towerFootprint: towerFootprint,
      towerArea: towerArea, towerFloorsExact: towerFloorsExact, aboveFloorsExact: aboveFloorsExact,
      aboveFloors: aboveFloors, basement: basement, fh: fh, heightM: heightM,
      units: units, rooms: rooms, avgUnit: avgUnit,
      parkRegime: parkReg, parkLabel: PARK[parkReg].label, parkNote: PARK[parkReg].note,
      parkSlots: parkSlots, parkM2: parkM2, parkFit: parkFit, parkDetail: parkDetail, baseCapM2: baseCapM2,
      levels: levels, bookEok: (S.asset && assetPriceEok(S.asset)) || 0,
      geo: { siteW: siteW, siteD: siteD, bW: bW, bD: bD, tW: tW, tD: tD, aspect: aspect },
      flags: {
        farOver: far > (z.far || 99999) + 0.001,
        bcrOver: bcr > (z.bcr || 101) + 0.001,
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

  function inputsHTML() {
    var i = S.inp, z = zoneOf(i.zone), u = useOf(i.use);
    var isM2 = i.unit !== 'py';
    /* number input 에는 콤마 없는 원시값을 넣습니다('5,000' 은 브라우저가 거부) */
    var siteShown = String(Math.round((isM2 ? i.siteM2 : i.siteM2 / PY) * 100) / 100);
    var h = '';

    h += '<section class="ms-grp"><h4>대지</h4>';
    h += '<div class="ms-field"><label for="msSite">대지면적</label>';
    h += '<div class="ms-unit"><span class="ms-unit-t">' + (isM2 ? '㎡' : '평') + '</span>';
    h += '<input id="msSite" data-k="site" type="number" inputmode="decimal" step="' + (isM2 ? '10' : '1') + '" value="' + esc(siteShown) + '">';
    h += '<button type="button" class="ms-unit-btn" data-unit="' + (isM2 ? 'py' : 'm2') + '" title="단위 전환">' + (isM2 ? '평으로' : '㎡로') + '</button></div></div>';
    h += '<p class="ms-hint">' + (isM2 ? n0(i.siteM2 / PY) + '평' : n0(i.siteM2) + '㎡') + ' · 기부채납 ' + n1(i.donation) + '% 차감 시 ' + n0(i.siteM2 * (1 - i.donation / 100)) + '㎡</p>';
    h += '</section>';

    h += '<section class="ms-grp"><h4>용도지역 <span class="ms-grp-s">법정 상한</span></h4>';
    h += '<div class="ms-field"><select id="msZone" data-k="zone">' + ZONES.map(function (zz) {
      return '<option value="' + zz.k + '"' + (zz.k === i.zone ? ' selected' : '') + '>' + esc(zz.n) +
        (zz.k === 'custom' ? '' : ' (' + zz.bcr + '% / ' + n0(zz.far) + '%)') + '</option>';
    }).join('') + '</select></div>';
    h += '<div class="ms-grid2">';
    h += '<div class="ms-field"><label for="msBcr">건폐율(%)</label><input id="msBcr" data-k="bcr" type="number" step="1" value="' + esc(i.bcr) + '"></div>';
    h += '<div class="ms-field"><label for="msFar">용적률(%)</label><input id="msFar" data-k="far" type="number" step="10" value="' + esc(i.far) + '"></div>';
    h += '</div>';
    h += '<p class="ms-hint">법정 상한 건폐율 ' + z.bcr + '% · 용적률 ' + n0(z.far) + '% (시행령 §84·§85) — 조례·지구단위계획으로 더 낮을 수 있음</p>';
    h += '</section>';

    h += '<section class="ms-grp"><h4>목표 용도</h4><div class="ms-chips">';
    Object.keys(USES).forEach(function (k) {
      h += '<button type="button" class="ms-chip' + (k === i.use ? ' on' : '') + '" data-use="' + k + '">' + USES[k].icon + ' ' + esc(USES[k].n) + '</button>';
    });
    h += '</div><p class="ms-hint">' + esc(u.note) + '</p></section>';

    h += '<section class="ms-grp"><h4>규모 가정</h4><div class="ms-grid2">';
    h += '<div class="ms-field"><label for="msBase">지하 층수</label><input id="msBase" data-k="basement" type="number" min="0" max="8" step="1" value="' + esc(i.basement) + '"></div>';
    h += '<div class="ms-field"><label for="msFh">기준층 층고(m)</label><input id="msFh" data-k="fh" type="number" min="2.4" max="15" step="0.1" value="' + esc(i.fh) + '"></div>';
    h += '<div class="ms-field"><label for="msEff">전용률(%)</label><input id="msEff" data-k="eff" type="number" min="20" max="100" step="1" value="' + esc(i.eff) + '"></div>';
    h += '<div class="ms-field"><label for="msTr">타워 기준층 비율(%)</label><input id="msTr" data-k="tr" type="number" min="20" max="100" step="5" value="' + esc(Math.round(i.tr * 100)) + '"></div>';
    h += '</div><p class="ms-hint">타워 기준층 비율 = 타워 바닥면적 ÷ 건축면적. 100%면 전면 매스(단일 박스)입니다.</p></section>';

    h += '<section class="ms-grp"><h4>기부채납 · 주차 기준</h4><div class="ms-grid2">';
    h += '<div class="ms-field"><label for="msDon">기부채납률(%)</label><input id="msDon" data-k="donation" type="number" min="0" max="60" step="0.5" value="' + esc(i.donation) + '"></div>';
    h += '<div class="ms-field"><label for="msAvg">세대 전용면적(㎡)</label><input id="msAvg" data-k="avgUnitM2" type="number" min="20" max="300" step="1" value="' + esc(i.avgUnitM2) + '"></div>';
    h += '</div><div class="ms-field"><label for="msPark">주차 기준</label><select id="msPark" data-k="parkRegime">' +
      '<option value="seoul"' + (i.parkRegime === 'seoul' ? ' selected' : '') + '>서울시 조례 별표2</option>' +
      '<option value="national"' + (i.parkRegime === 'national' ? ' selected' : '') + '>주차장법 시행령 별표1(국토부)</option></select></div>';
    h += '<p class="ms-hint">' + esc(PARK[i.parkRegime === 'national' ? 'national' : 'seoul'].note) + ' — 감면·기계식·부설 조정은 미반영</p></section>';

    h += '<div class="ms-in-acts"><button type="button" class="ms-btn ghost" id="msReset">기본값</button></div>';
    return h;
  }

  function outputHTML(d) {
    var i = d.inp;
    var h = '';
    /* KPI */
    h += '<div class="ms-kpis">';
    h += kpi('건축면적', n0(d.buildM2) + '㎡', n0(d.buildM2 / PY) + '평 · 건폐율 ' + n1(d.bcr) + '%', d.flags.bcrOver ? 'bad' : '');
    h += kpi('지상 연면적', n0(d.aboveGfa) + '㎡', n0(d.aboveGfa / PY) + '평 · 용적률 ' + n0(d.far) + '%', d.flags.farOver ? 'bad' : '');
    h += kpi('지하 연면적', n0(d.basementM2) + '㎡', 'B' + d.basement + ' · 지하층당 ' + n0(d.buildM2 * 0.92) + '㎡', '');
    h += kpi('총 연면적', n0(d.totalGfa) + '㎡', n0(d.totalGfa / PY) + '평 (지상+지하)', 'strong');
    h += kpi('추정 전용면적', n0(d.effArea) + '㎡', n0(d.effArea / PY) + '평 · 전용률 ' + n1(d.eff) + '%', '');
    h += kpi('지상 층수', d.aboveFloors + '층', '높이 약 ' + n0(d.heightM) + 'm (층고 ' + n1(d.fh) + 'm)', '');
    h += kpi('법정 주차', n1(d.parkSlots) + '대', '약 ' + n0(d.parkM2) + '㎡ 필요 · ' + (d.parkFit ? '지하 수용 가능' : '지하 용량 부족'), d.parkFit ? '' : 'bad');
    h += kpi('기준층 면적', n0(d.towerFootprint) + '㎡', '타워 ' + n1(d.towerFloorsExact) + '개층 상당', '');
    h += '</div>';

    h += '<p class="ms-cap">산출은 대지면적 × 법정(또는 입력) 건폐율·용적률의 단순 곱과 층고·전용률 가정으로 계산했습니다. ' + esc(DISCLAIM) + '</p>';

    /* 탭: 3D / 단면 / 층별 / 주차 */
    h += '<div class="ms-tabs" role="tablist">';
    h += tabBtn('iso', '🧊 3D 매스', true);
    h += tabBtn('sec', '📐 단면·배분', false);
    h += tabBtn('flr', '🧾 층별 내역', false);
    h += tabBtn('park', '🅿️ 주차·체크', false);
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
    h += '<button type="button" class="ms-vb main" id="msPng">⬇ PNG 저장</button>';
    h += '</div>';
    h += '<div class="ms-canvas-wrap"><canvas id="msCanvas" class="ms-canvas" width="900" height="520" aria-label="등각투영 3D 매스 조감도"></canvas>';
    h += '<div class="ms-canvas-hint">드래그: 회전 · 휠: 확대 · 더블클릭: 초기화</div></div>';
    h += '<div class="ms-legend">' + legendHTML(d) + '</div>';
    h += '</section>';

    /* 단면 */
    h += '<section class="ms-pane hidden" data-pane="sec">' + sectionHTML(d) + '</section>';

    /* 층별 */
    h += '<section class="ms-pane hidden" data-pane="flr">' + floorsTableHTML(d) + '</section>';

    /* 주차 */
    h += '<section class="ms-pane hidden" data-pane="park">' + parkHTML(d) + '</section>';

    /* 액션 */
    h += '<div class="ms-acts">';
    h += '<button type="button" class="ms-btn main" id="msToRlv">📊 개발수지(RLV)로 전달</button>';
    h += '<button type="button" class="ms-btn" id="msToInc">💰 수익형 밸류에이션으로</button>';
    h += '<button type="button" class="ms-btn" id="msAiText">🤖 AI HBU 대안 비교표</button>';
    h += '<button type="button" class="ms-btn" id="msAiImg">🖼 AI 조감도·투시도</button>';
    h += '</div>';
    h += '<div id="msAiImgPane" class="ms-aipane hidden"></div>';
    h += '<p class="ms-disclaim2">※ ' + esc(DISCLAIM) + ' 생성형 AI 이미지는 개념 참고용이며 실제 설계·인허가 결과와 무관합니다.</p>';
    return h;
  }

  function kpi(label, value, sub, cls) {
    return '<div class="ms-kpi' + (cls ? ' ' + cls : '') + '"><span class="ms-kpi-l">' + esc(label) + '</span>' +
      '<span class="ms-kpi-v">' + value + '</span><span class="ms-kpi-s">' + esc(sub) + '</span></div>';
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
      svg += '<text x="' + lx + '" y="' + (labY + 11) + '" class="ms-sec-area2">' + g.n + '개층 · 합 ' + n0(g.areaM2 * g.n) + '㎡</text>';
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
    h += '<li class="' + (d.flags.farOver ? 'warn' : 'ok') + '">' + (d.flags.farOver ? '⚠️' : '✅') + ' 용적률 ' + n0(d.far) + '% — 법정 상한 ' + n0(d.zone.far) + '% ' + (d.flags.farOver ? '초과' : '이내') + '</li>';
    h += '<li class="' + (d.flags.bcrOver ? 'warn' : 'ok') + '">' + (d.flags.bcrOver ? '⚠️' : '✅') + ' 건폐율 ' + n1(d.bcr) + '% — 법정 상한 ' + d.zone.bcr + '% ' + (d.flags.bcrOver ? '초과' : '이내') + '</li>';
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
      /* 카메라는 위(+Y)·앞(−Z)에서 봅니다 → 높이가 클수록 '가까움'.
         (부호를 반대로 두면 상부 뷰에서 지붕이 지면에 가려집니다) */
      d: Z * cp - p.y * sp
    };
  }

  function boxFaces(list, x0, x1, z0, z1, y0, y1, color, opt) {
    opt = opt || {};
    var alpha = opt.alpha === undefined ? 1 : opt.alpha;
    function push(pts, k, kind) {
      list.push({ pts: pts, color: color, k: k, kind: kind, alpha: alpha, floorH: opt.floorH, y0: y0, y1: y1, stroke: opt.stroke });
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
      groups.forEach(function (grp) {
        var hgt = grp.n * d.fh;
        boxFaces(faces, -tx, tx, -tz, tz, y, y + hgt, C[grp.use] || C.office, { floorH: d.fh });
        y += hgt;
      });
    }
    /* 옥탑(기계) — 상부 1층 높이의 40% */
    if (y > 0) {
      var mx = g.tW * 0.22, mz = g.tD * 0.22;
      boxFaces(faces, -mx, mx, -mz, mz, y, y + d.fh * 0.45, C.mech, { floorH: 0 });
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

    /* 배경(하늘) */
    var g = ctx.createLinearGradient(0, 0, 0, cssH);
    g.addColorStop(0, '#eef6ff'); g.addColorStop(0.62, '#f7fbff'); g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, cssW, cssH);

    var titleBand = 26, captionBand = exportMode ? 46 : 30;
    var cx = cssW / 2, cy = cssH * 0.60 + (exportMode ? 6 : 0);
    var span = Math.max(d.geo.siteW * 1.55, d.geo.siteD * 1.55, 20);
    var s = (Math.min(cssW, cssH - titleBand) * 0.95 * (cam.zoom || 1)) / span;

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

    /* 투영·깊이 계산 후 먼 것부터 */
    var drawn = scene.faces.map(function (f) {
      var pts = f.pts.map(function (p) { return project(p, ctx, s, cx, cy); });
      var dsum = 0;
      pts.forEach(function (p) { dsum += p.d; });
      return { f: f, pts: pts, depth: dsum / pts.length };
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
    ctx.fillText(d.zone.n + ' · 대지 ' + n0(d.siteM2) + '㎡ · 건폐율 ' + n1(d.bcr) + '% · 용적률 ' + n0(d.far) +
      '% · 연면적 ' + n0(d.totalGfa) + '㎡', 14, 33);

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
    /* 3D는 레이아웃 잡힌 뒤 */
    setTimeout(function () { draw(false); }, 30);
    save();
  }

  function readInputs() {
    var i = S.inp;
    $$('#msInputs [data-k]').forEach(function (el) {
      var k = el.getAttribute('data-k');
      if (k === 'site') {
        var v = num(el.value, 0);
        i.siteM2 = (i.unit === 'py') ? v * PY : v;
      } else if (k === 'tr') {
        i.tr = clamp(num(el.value, 62), 20, 100) / 100;
      } else if (el.tagName === 'SELECT' || el.type === 'number') {
        i[k] = (k === 'zone' || k === 'parkRegime') ? el.value : num(el.value, i[k]);
      }
    });
    /* 용도지역 바뀌면 법정 상한으로 리셋 */
    var z = zoneOf(i.zone);
    if (i.zone !== 'custom' && (i._zonePrev !== i.zone)) {
      i.bcr = z.bcr; i.far = z.far;
    }
    i._zonePrev = i.zone;
    /* 용도 바뀌면 프로그램 기본값 */
    if (i._usePrev !== i.use) {
      var u = useOf(i.use);
      i.eff = u.eff; i.fh = u.fh; i.tr = u.tr;
      i._usePrev = i.use;
    }
  }

  function bindInputs() {
    var host = $('#msInputs');
    if (!host) return;
    $$('[data-k]', host).forEach(function (el) {
      var ev = (el.tagName === 'SELECT') ? 'change' : 'input';
      el.addEventListener(ev, function () {
        if (el.getAttribute('data-k') !== 'site') readInputs();
        else { var v = num(el.value, 0); S.inp.siteM2 = (S.inp.unit === 'py') ? v * PY : v; }
        debounceRender();
      });
    });
    $$('[data-unit]', host).forEach(function (b) {
      b.addEventListener('click', function () { S.inp.unit = b.getAttribute('data-unit'); render(); });
    });
    $$('[data-use]', host).forEach(function (b) {
      b.addEventListener('click', function () { S.inp.use = b.getAttribute('data-use'); render(); });
    });
    var rs = $('#msReset', host);
    if (rs) rs.addEventListener('click', function () {
      S.inp = mergeInp({ name: (S.inp && S.inp.name) || '' });
      render(); toast('기본값으로 되돌렸습니다.');
    });
    var zs = $('#msZone', host);
    if (zs) zs.addEventListener('change', function () {
      var z = zoneOf(zs.value);
      S.inp.zone = zs.value;
      if (z.k !== 'custom') { S.inp.bcr = z.bcr; S.inp.far = z.far; }
      S.inp._zonePrev = zs.value;
      render();
    });
  }

  var rdTimer = null;
  function debounceRender() {
    clearTimeout(rdTimer);
    rdTimer = setTimeout(function () {
      S.calc = calc();
      var out = $('#msOut');
      if (out) { out.innerHTML = outputHTML(S.calc); bindOutput(); bindCanvas(); setTimeout(function () { draw(false); }, 20); }
      save();
    }, 140);
  }

  function bindOutput() {
    /* 탭 */
    $$('.ms-tab').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-tab');
        $$('.ms-tab').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', String(x === b)); });
        $$('.ms-pane').forEach(function (p) { p.classList.toggle('hidden', p.getAttribute('data-pane') !== k); });
        if (k === 'iso') setTimeout(function () { draw(false); }, 20);
      });
    });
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

    var toRlv = $('#msToRlv');
    if (toRlv) toRlv.addEventListener('click', toRLV);
    var toInc = $('#msToInc');
    if (toInc) toInc.addEventListener('click', toIncome);
    var aiT = $('#msAiText');
    if (aiT) aiT.addEventListener('click', aiText);
    var aiI = $('#msAiImg');
    if (aiI) aiI.addEventListener('click', function () { aiImagePane(); });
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
      price_eok: (S.asset && assetPriceEok(S.asset)) || 1000,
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
    L.push('- 용도지역: ' + d.zone.n + ' (법정 상한 건폐율 ' + d.zone.bcr + '% · 용적률 ' + n0(d.zone.far) + '%)');
    L.push('- 적용 규모: 건폐율 ' + n1(d.bcr) + '% · 용적률 ' + n0(d.far) + '%');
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

  function imagePromptBase(d) {
    var a = S.asset || {};
    var L = [];
    L.push('한국 ' + (a.address ? a.address : (a.region || '서울')) + ' 소재 ' + d.use.n + ' 개발 계획의 개념 건축 이미지.');
    L.push('대지 ' + n0(d.siteM2) + '㎡, 용도지역 ' + d.zone.n + ', 건폐율 ' + n1(d.bcr) + '%, 용적률 ' + n0(d.far) + '%, ' +
      '연면적 ' + n0(d.totalGfa) + '㎡, 지상 ' + d.aboveFloors + '층·지하 ' + d.basement + '층, 높이 약 ' + n0(d.heightM) + 'm.');
    var prog = [];
    d.levels.filter(function (l) { return !l.below; }).forEach(function (l) {
      var lab = USE_LABEL[l.use] || l.use;
      if (prog.indexOf(lab) < 0) prog.push(lab);
    });
    L.push('저층부 ' + (prog.slice(0, 2).join('·') || '공용부') + ', 상부 ' + (prog[prog.length - 1] || d.use.n) + ' 프로그램.');
    L.push('현대적 커튼월 유리 외피와 수평 루버, 저층부는 개방형 파일로티·캐노피, 옥상 기계실과 스카이라인 정리. ' +
      '한국 도심의 상업·업무 지구 맥락, 주변 도로·보행자·가로수 포함.');
    L.push('건축가 프레젠테이션 수준의 사실적 렌더링.');
    return L.join(' ');
  }

  function imagePromptFull(d, view) {
    var tail = (view === 'eye')
      ? ' 건축 투시도(eye-level perspective), 사람 눈높이에서 본 정면 3/4 각도, 주변 가로·보행자 스케일 포함. 사실적 건축 렌더링, 낮 시간, 맑은 하늘, 고해상도. 이미지 안에 글자·워터마크·로고는 넣지 말 것.'
      : ' 건축 조감도(aerial axonometric view), 45도 상공에서 본 3/4 각도, 주변 도시 블록과 도로 맥락 포함. 사실적 건축 렌더링, 낮 시간, 맑은 하늘, 고해상도. 이미지 안에 글자·워터마크·로고는 넣지 말 것.';
    return imagePromptBase(d) + tail;
  }

  function aiImagePane() {
    var pane = $('#msAiImgPane');
    if (!pane) return;
    var d = S.calc || calc();
    pane.classList.remove('hidden');
    pane.innerHTML = [
      '<div class="ms-aipane-h">🖼 AI 조감도·투시도 <span>가설계 스펙이 자동으로 프롬프트에 들어갑니다</span></div>',
      '<div class="ms-aipane-row">',
      '  <label class="ms-radio"><input type="radio" name="msView" value="aerial" checked> 조감도</label>',
      '  <label class="ms-radio"><input type="radio" name="msView" value="eye"> 투시도(눈높이)</label>',
      '  <label class="ms-radio"><input type="radio" name="msView" value="both"> 둘 다</label>',
      '  <button type="button" class="ms-btn main" id="msImgRun">🎨 이미지 생성</button>',
      '  <button type="button" class="ms-btn ghost" id="msImgCopy">프롬프트 복사</button>',
      '</div>',
      '<div class="ms-aipane-note">서버에 GEMINI_API_KEY 가 등록돼 있어야 이미지가 생성됩니다. ' +
      '키가 없거나 모델을 못 쓰면 <b>프롬프트 복사 → 외부 생성(Gemini·ChatGPT·Midjourney)</b>으로 그대로 진행할 수 있습니다.</div>',
      '<div id="msImgOut" class="ms-imgout"><div class="ms-img-empty">아직 생성한 이미지가 없습니다.</div></div>',
      '<p class="ms-disclaim2">※ 생성 이미지는 개념 참고용입니다. ' + esc(DISCLAIM) + '</p>'
    ].join('\n');
    $('#msImgCopy', pane).addEventListener('click', function () {
      var v = ($$('input[name="msView"]', pane).filter(function (r) { return r.checked; })[0] || {}).value || 'aerial';
      var pr = v === 'both' ? imagePromptFull(d, 'aerial') + '\n\n---\n\n' + imagePromptFull(d, 'eye') : imagePromptFull(d, v);
      copyFallback(pr, '이미지 생성 프롬프트를 복사했습니다. Gemini·ChatGPT·Midjourney 등에 붙여넣으세요.');
    });
    $('#msImgRun', pane).addEventListener('click', function () {
      var v = ($$('input[name="msView"]', pane).filter(function (r) { return r.checked; })[0] || {}).value || 'aerial';
      runImage(d, v, pane);
    });
  }

  function runImage(d, view, pane) {
    var out = $('#msImgOut', pane);
    if (S.imgBusy) return;
    if (!window.NAI_AI_INLINE || !window.NAI_AI_INLINE.renderMass) {
      fallbackImage(d, view, out, { code: 'no_server', message: '인라인 AI 모듈(ai_inline.js)이 없습니다.' });
      return;
    }
    S.imgBusy = true;
    var views = view === 'both' ? ['aerial', 'eye'] : [view];
    out.innerHTML = '<div class="ms-img-loading"><span class="ms-spin"></span> 이미지 생성 중… (보통 10~30초, 2장이면 순차 생성)</div>';
    var results = [];
    var chain = Promise.resolve();
    views.forEach(function (v) {
      chain = chain.then(function () {
        return window.NAI_AI_INLINE.renderMass({
          prompt: imagePromptBase(d), view: v, aspect: '16:9', scope: 'mass',
          asset_id: (S.asset && S.asset.id) || ''
        }).then(function (j) {
          results.push({ view: v, j: j });
        });
      });
    });
    chain.then(function () {
      S.imgBusy = false;
      var ok = results.filter(function (r) { return r.j && r.j.ok; });
      if (!ok.length) {
        fallbackImage(d, views[0], out, (results[0] && results[0].j) || { code: 'error', message: '이미지 생성 실패' });
        return;
      }
      var h = '<div class="ms-img-grid">';
      ok.forEach(function (r, idx) {
        var j = r.j;
        S.lastImg = j;
        h += '<figure class="ms-img-card"><img src="' + j.image.dataUrl + '" alt="' + (r.view === 'eye' ? '투시도' : '조감도') + '">';
        h += '<figcaption><b>' + (r.view === 'eye' ? '투시도' : '조감도') + '</b> · ' + esc(j.model || '') + ' · ' + n1((j.ms || 0) / 1000) + '초' +
          '<span class="ms-img-acts"><button type="button" class="ms-mini" data-dl="' + idx + '">PNG 저장</button>' +
          '<button type="button" class="ms-mini" data-regen="' + r.view + '">다시</button></span></figcaption></figure>';
      });
      h += '</div>';
      var fails = results.filter(function (r) { return !(r.j && r.j.ok); });
      if (fails.length) {
        h += '<div class="ms-img-warn">⚠️ ' + fails.length + '장은 생성되지 않았습니다 — ' +
          esc((fails[0].j && (fails[0].j.message || fails[0].j.code)) || '') + '</div>';
      }
      h += '<p class="ms-disclaim2">※ 생성 이미지는 개념 참고용입니다. ' + esc(DISCLAIM) + '</p>';
      out.innerHTML = h;
      $$('[data-dl]', out).forEach(function (b) {
        b.addEventListener('click', function () {
          var i = parseInt(b.getAttribute('data-dl'), 10);
          var j = ok[Math.min(i, ok.length - 1)].j;
          downloadDataUrl(j.image.dataUrl, '딜브릿지_AI_' + (ok[i] ? (ok[i].view === 'eye' ? '투시도' : '조감도') : '이미지') + '_' + today().replace(/-/g, '') + '.png');
        });
      });
      $$('[data-regen]', out).forEach(function (b) {
        b.addEventListener('click', function () { runImage(d, b.getAttribute('data-regen'), pane); });
      });
    });
  }

  function fallbackImage(d, view, out, j) {
    var code = (j && j.code) || 'error';
    var label = {
      no_api_key: '서버에 이미지 생성 키가 없습니다',
      image_model_unsupported: '이 키로 쓸 수 있는 이미지 모델이 없습니다',
      model_not_found: '이미지 모델명을 쓸 수 없습니다',
      no_server: '서버 주소(SYNC_URL)가 없습니다',
      quota_exceeded: '오늘 이미지 생성 한도를 넘었습니다',
      forbidden: '이 계정에는 AI 권한이 없습니다',
      unknown_action: '서버에 AI 프록시가 아직 없습니다(AiProxy v17 배포 전)',
      unauthorized: '접속 세션이 만료되었습니다'
    }[code] || '이미지 생성 실패';
    var pr = imagePromptFull(d, view === 'eye' ? 'eye' : 'aerial');
    out.innerHTML = [
      '<div class="ms-img-fallback">',
      '  <div class="ms-img-fb-h">⚠️ ' + esc(label) + '</div>',
      '  <div class="ms-img-fb-b">' + esc((j && j.message) || '') + '</div>',
      (j && j.hint) ? '  <div class="ms-img-fb-hint">' + esc(j.hint) + '</div>' : '',
      '  <div class="ms-img-fb-acts">',
      '    <button type="button" class="ms-btn main" id="msFbCopy">프롬프트 복사</button>',
      '    <button type="button" class="ms-btn" id="msFbGemini">Gemini 새 창</button>',
      '    <button type="button" class="ms-btn" id="msFbGpt">ChatGPT 새 창</button>',
      '    <button type="button" class="ms-btn ghost" id="msFbRetry">다시 시도</button>',
      '  </div>',
      '  <pre class="ms-img-fb-prompt">' + esc(pr) + '</pre>',
      '  <div class="ms-img-fb-note">외부 생성 안내 — 프롬프트를 복사해 Gemini(이미지 생성)·ChatGPT·Midjourney·DALL·E 등에 붙여넣으면 같은 스펙의 개념 이미지를 얻을 수 있습니다. ' +
      '생성 이미지는 제안서·검토 보고서에 "개념 이미지"로 표기해 주세요.</div>',
      '  <p class="ms-disclaim2">※ ' + esc(DISCLAIM) + '</p>',
      '</div>'
    ].join('\n');
    var cp = $('#msFbCopy', out);
    if (cp) cp.addEventListener('click', function () { copyFallback(pr, '이미지 프롬프트를 복사했습니다.'); });
    var gm = $('#msFbGemini', out);
    if (gm) gm.addEventListener('click', function () { copyFallback(pr, '프롬프트를 복사했습니다. Gemini 창에 붙여넣기 하세요.'); try { window.open('https://gemini.google.com/app', 'oaabGemini'); } catch (e) { /* noop */ } });
    var gp = $('#msFbGpt', out);
    if (gp) gp.addEventListener('click', function () { copyFallback(pr, '프롬프트를 복사했습니다. ChatGPT 창에 붙여넣기 하세요.'); try { window.open('https://chatgpt.com/', 'oaabGpt'); } catch (e) { /* noop */ } });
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
  function open(asset) {
    overlay();
    loadStore();
    S.asset = asset || null;
    S.key = (asset && asset.id) ? String(asset.id) : '__free';
    var saved = STORE.byId[S.key];
    if (saved) {
      S.inp = mergeInp(saved);
    } else if (asset) {
      var base = mergeInp({});
      base.name = txt(asset.name) || base.name;
      var ar = assetAreaPy(asset);
      if (ar > 50) base.siteM2 = ar * PY;          /* 대지 표기가 없으면 기본값 유지 */
      var z = guessZone(asset);
      if (z) { base.zone = z; base.bcr = zoneOf(z).bcr; base.far = zoneOf(z).far; }
      base._zonePrev = base.zone;
      var u = guessUse(asset);
      if (u) { base.use = u; }
      S.inp = base;
    } else if (!S.inp) {
      S.inp = mergeInp({});
    } else {
      S.inp = mergeInp(S.inp);
    }
    cam.yaw = S.yaw; cam.pitch = S.pitch; cam.zoom = S.zoom;
    $('#msCtx').textContent = (asset && asset.name) ? txt(asset.name) : (S.inp.name || '자유 입력');
    $('#massStudyRoot').classList.remove('hidden');
    document.body.classList.add('ms-body-lock');
    S.open = true;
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
    /* 물건 상세 패널 액션 */
    var acts = $('.detail-actions');
    if (acts && !$('[data-mass-study]', acts)) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'action-btn';
      b.setAttribute('data-mass-study', '1');
      b.innerHTML = '🧱 개략 가설계';
      b.title = '대지면적·용도지역·용도로 개략 매스·연면적·주차를 산출하고 RLV·AI로 연결 (인허가 도면 아님)';
      acts.appendChild(b);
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
    close: close,
    calc: calc,
    toRLV: toRLV,
    toIncome: toIncome,
    render: render,
    draw: draw,
    png: exportPNG,
    aiPrompt: aiPrompt,
    imagePrompt: imagePromptFull,
    mount: mount,
    state: S,
    zones: ZONES,
    uses: USES,
    parking: PARK
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
