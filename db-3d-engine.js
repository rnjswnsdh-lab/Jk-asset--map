/* =============================================================================
   딜브릿지 (DealBridge) — db-3d-engine.js  (2027-01-02)
   -----------------------------------------------------------------------------
   🧊 3D 입체 보기 엔진 (window.NAI_DB3D) — 용산 포르쉐타워 3D 미니앱과 같은 결의
      단일 자산 3D 뷰어. 외부 인증키 없이 동작합니다.
        · 대상 물건: 물건 스펙(연면적·층수·층고)으로 만든 PBR 매스
          (커튼월 유리·석재·금속 패널 등 유형별 절차적 텍스처 + 금속도/거칠기 + 환경 반사)
        · 주변 건물·도로·녹지·물: OpenStreetMap(OpenFreeMap 벡터 타일 · 키 없음)에서
          현재 타일을 받아 실제 건물 외곽선·높이(render_height)로 세움.
        · 지형: 지면 + 도로망 + 녹지/수면 + 안개. (실측 DEM 아님 — 평평한 지면)
        · 조명: ☀️ 주간 / 🌇 노을 / 🌙 야간 — 하늘·태양 방향·그림자·환경맵·창문 불빛 전환
        · 카메라: OrbitControls(감쇠) + 조감/정면/측면/탑뷰 프리셋 + 부드러운 전환
        · 바닥: 🛰️ 브이월드 위성지도(Hybrid 영상+라벨 / Satellite) — config.js 의 VWORLD_KEY 로
          WMTS 타일을 받아 지면에 매핑. 2027-01-02 부터 3D 입체 보기 진입 시 **기본 ON** —
          실패·타임아웃 시 기본 지형으로 자동 폴백 (토글 OFF 가능)
        · 폴백: WebGL/THREE/컨텍스트 실패 시 검은 화면 대신 2D Canvas 입체도로 대체
   원칙
        · 값은 물건 데이터에 적힌 것만 씁니다(면적 없으면 매스를 만들지 않음).
        · 대상 매스는 스펙 기반 '추정' — 화면에 추정 표기를 남깁니다.
   공개 API
        window.NAI_DB3D.open({ assetId | asset | mass })   열기
        window.NAI_DB3D.close()                            닫기
        window.NAI_DB3D.setTod('day'|'dusk'|'night')
        window.NAI_DB3D.setView('iso'|'front'|'side'|'top')
        window.NAI_DB3D.state()                            점검용 상태
   ========================================================================== */
(function () {
  'use strict';

  var OV_ID = 'db3eOv';
  var TILEJSON_URL = 'https://tiles.openfreemap.org/planet';
  var TILE_FALLBACK = 'https://tiles.openfreemap.org/planet/20261227_080001_pt/{z}/{x}/{y}.pbf';
  var TILE_Z = 14;
  var RADIUS = 560;          /* 주변 건물 반경(m) — 가까운 동 + 블록 너머 맥락까지 */
  var ROAD_RADIUS = 640;
  var M_PER_LAT = 110540, M_PER_LNG = 111320;
  var HERO_TILE_W = 14.4;    /* 텍스처 1타일 가로 = 4베이(3.6m×4) */
  var OSM_TILE = 14.4;
  var OSM_MAT = 0.0001;      /* (미사용) */

  var S = {
    ov: null, stage: null, host: null, tgt: null,
    tod: 'day', view: 'iso', fallback: false, fallbackReason: '',
    T: null, renderer: null, scene: null, camera: null, controls: null,
    sky: null, skyUni: null, sun: null, hemi: null, fill: null, sunDirV: null,
    pmrem: null, envCache: {}, envTex: [],
    mats: {}, acc: {}, texs: {}, disposables: [],
    heroGroup: null, ctxGroup: null, label: null,
    raf: 0, tween: null, loadSeq: 0, loading: true,
    ctx: null, tpl: '', tplAt: 0,
    compassNeedle: null, canvas2d: null, fbMsg: null, lastAz: null,
    onKey: null, noteEl: null, loadEl: null, loadTxt: null, noteBase: '',
    hasHero: false, nBuildings: 0, nRoads: 0, nGreen: 0, nWater: 0,
    /* 🛰️ 브이월드 위성지도 바닥 레이어 (2027-01-02) — want=true 이면 3D 입체 보기 진입 시 자동으로 ON 시도 */
    sat: { on: false, loading: false, want: true, token: 0, group: null, prevGroup: null, loaded: 0, failed: 0, tiles: 0, source: '', zoom: 0, R: 0, timer: 0, texs: [], planAt: 0, lastD: 0, stillAt: 0 },
    satDefault: true,
    satBtn: null
  };

  /* ───────────────────────────── 공통 유틸 ───────────────────────────── */
  function $(sel, root) { try { return (root || document).querySelector(sel); } catch (e) { return null; } }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function fmtInt(v) { return (v == null || v === '' || !isFinite(+v)) ? '—' : Math.round(+v).toLocaleString('ko-KR'); }
  function fmt1(v) { return !isFinite(+v) ? '—' : (Math.round(+v * 10) / 10).toLocaleString('ko-KR', { maximumFractionDigits: 1 }); }
  function toast(msg, err) {
    try { if (window.naiToast) { window.naiToast(msg, !!err); return; } } catch (e) { /* noop */ }
  }
  function mkCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function rndGen(seed) { var s = (seed >>> 0) || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  /* ───────────────────────────── 대상 물건 해석 ───────────────────────────── */
  function lookupAsset(id) {
    try {
      var st = window.naiMap && window.naiMap.state;
      if (!st || !id) return null;
      if (st.index && st.index[id]) return st.index[id];
      if (Array.isArray(st.assets)) {
        for (var i = 0; i < st.assets.length; i++) if (st.assets[i] && String(st.assets[i].id) === String(id)) return st.assets[i];
      }
      if (window.NAI_BLITZ && typeof window.NAI_BLITZ.asset === 'function') {
        try { var b = window.NAI_BLITZ.asset(id); if (b) return b; } catch (e0) { /* noop */ }
      }
    } catch (e) { /* noop */ }
    return null;
  }
  function rectPoly(cx, cz, w, d) {
    var hw = w / 2, hd = d / 2;
    return [[cx - hw, cz - hd], [cx + hw, cz - hd], [cx + hw, cz + hd], [cx - hw, cz + hd]];
  }
  function kindOf(sec, code) {
    var s = String(sec || '') + ' ' + String(code || '');
    if (/office|오피스/i.test(s)) return 'glass';
    if (/hotel|호텔/i.test(s)) return 'hotel';
    if (/logist|물류|shipper|화주/i.test(s)) return 'logistics';
    if (/data|데이터|datacenter|\bdc\b/i.test(s)) return 'datacenter';
    if (/retail|리테일|상업|shipping/i.test(s)) return 'retail';
    if (/liv|주거|resid|multi|코리빙|아파트/i.test(s)) return 'resid';
    if (/lobby|로비/i.test(s)) return 'podium';
    if (/mech|옥탑|기계/i.test(s)) return 'mech';
    return 'glass';
  }
  function aspectOf(kind) {
    if (kind === 'logistics') return 1.7;
    if (kind === 'datacenter') return 1.45;
    if (kind === 'retail') return 1.35;
    if (kind === 'hotel') return 1.25;
    if (kind === 'resid') return 1.55;
    return 1.22;
  }
  /* 매스 밴드 합성 — 저층부(포디움) + 타워 + 옥탑 */
  function synthBands(w, d, h, floors, fh, kind) {
    var bands = [];
    var f = floors || 0;
    var podiumH = 0;
    if (f >= 6 && (kind === 'glass' || kind === 'hotel' || kind === 'resid' || kind === 'retail')) {
      podiumH = Math.min(2 * fh, h * 0.28);
      bands.push({ poly: rectPoly(0, 0, w * 1.16, d * 1.16), y0: 0, y1: podiumH, use: 'podium', kind: 'podium', floorH: fh });
    }
    if (kind === 'logistics' || kind === 'datacenter') {
      bands.push({ poly: rectPoly(0, 0, w, d), y0: 0, y1: h, use: kind, kind: kind, floorH: fh });
      var mh = Math.max(2.2, Math.min(4.5, h * 0.09));
      bands.push({ poly: rectPoly(0, 0, w * 0.46, d * 0.4), y0: h, y1: h + mh, use: 'mech', kind: 'mech', floorH: 0 });
      h += mh;
    } else {
      bands.push({ poly: rectPoly(0, 0, w, d), y0: podiumH, y1: h, use: kind, kind: kind, floorH: fh });
      var crown = Math.max(1.4, Math.min(3.2, h * 0.035));
      bands.push({ poly: rectPoly(0, 0, w * 0.56, d * 0.52), y0: h, y1: h + crown, use: 'mech', kind: 'mech', floorH: 0 });
      h += crown;
    }
    return { bands: bands, heightM: h, podiumH: podiumH };
  }

  function fromAsset(asset) {
    var lat = Number(asset.lat), lng = Number(asset.lng);
    if (!isFinite(lat) || !isFinite(lng) || !asset.lat || !asset.lng) return null;
    var spec = null;
    try { if (window.NAI_3DSPEC && window.NAI_3DSPEC.fromAsset) spec = window.NAI_3DSPEC.fromAsset(asset, { lat: lat, lng: lng }); } catch (e) { spec = null; }
    var secLabel = spec ? spec.sec : '';
    var kind = kindOf(secLabel, asset.sector);
    var gfa = spec && spec.gfaM2 ? +spec.gfaM2 : 0;
    var fp = spec && spec.footprintM2 ? +spec.footprintM2 : 0;
    var floors = spec && spec.floorsAbove ? +spec.floorsAbove : 0;
    var fh = spec && spec.fh ? +spec.fh : 4;
    var land = spec && spec.landM2 ? +spec.landM2 : 0;
    var far = spec && spec.far ? +spec.far : 0;
    var t = {
      mode: 'asset', assetId: String(asset.id || ''), name: asset.name || spec && spec.name || '물건',
      address: asset.address || '', sec: secLabel || asset.sector || '', sector: asset.sector || '',
      lat: lat, lng: lng, kind: kind, fh: fh, floors: floors, gfaM2: gfa, landM2: land, far: far,
      footW: 0, footD: 0, heightM: 0, bands: [], nomass: true, srcLabel: '물건 스펙(연면적·층수) 기반 추정',
      chips: [], excl: 0, massId: ''
    };
    if (fp > 0) {
      var w = Math.sqrt(fp * aspectOf(kind)), d = fp / w;
      var h = Math.max(fh, floors * fh);
      var sb = synthBands(w, d, h, floors, fh, kind);
      t.bands = sb.bands; t.footW = w; t.footD = d; t.heightM = sb.heightM; t.nomass = false;
      t.chips.push({ t: '연면적 ' + fmtInt(gfa / 3.305785) + '평', g: false });
      if (floors) t.chips.push({ t: '지상 ' + floors + '층', g: false });
      t.chips.push({ t: '높이 ' + fmt1(t.heightM) + 'm', g: false });
      t.chips.push({ t: '풋프린트 ' + fmt1(w) + '×' + fmt1(d) + 'm', g: false });
      if (far) t.chips.push({ t: '용적률 ' + fmt1(far) + '%', g: false });
      t.excl = Math.max(w, d) * 0.72 + 6;
    } else {
      t.chips.push({ t: '면적 미확인 — 매스 없음', g: true });
    }
    return t;
  }

  function fromMass(mass, asset) {
    var lat = Number(mass.lat), lng = Number(mass.lng);
    if (!isFinite(lat) || !isFinite(lng)) return null;
    var bands = [];
    var useName = mass.useName || mass.useKey || '';
    if (Array.isArray(mass.bands) && mass.bands.length) {
      mass.bands.forEach(function (b) {
        if (!b || !Array.isArray(b.poly) || b.poly.length < 3) return;
        var use = String(b.use || 'office');
        bands.push({
          poly: b.poly.map(function (p) { return [Number(p[0]) || 0, Number(p[1]) || 0]; }),
          y0: Number(b.y0) || 0, y1: Number(b.y1) || 0, use: use,
          kind: kindOf(use), floorH: Number(b.floorH) || 0, podium: !!b.podium
        });
      });
    }
    var heightM = +(mass.heightM || mass.topY) || 0;
    var fw = +(mass.footW) || 0, fd = +(mass.footD) || 0;
    if (!bands.length && fw > 0 && fd > 0 && heightM > 0) {
      var k0 = kindOf(useName);
      var fh0 = +(mass.fh) || 4, fl0 = +(mass.aboveFloors) || Math.max(1, Math.round(heightM / fh0));
      var sb0 = synthBands(fw, fd, heightM, fl0, fh0, k0);
      bands = sb0.bands;
    }
    if (!bands.length) return null;
    var top = 0;
    bands.forEach(function (b) { if (b.y1 > top) top = b.y1; });
    if (!heightM || heightM < top) heightM = top;
    var t = {
      mode: 'mass', assetId: String((asset && asset.id) || mass.assetId || mass.id || ''), massId: String(mass.id || ''),
      name: mass.name || (asset && asset.name) || '개략 가설계 매스',
      address: (asset && asset.address) || mass.address || '',
      sec: useName || '', sector: '', lat: lat, lng: lng,
      kind: kindOf(useName), fh: +(mass.fh) || 4, floors: +(mass.aboveFloors) || 0,
      gfaM2: +(mass.gfaM2) || 0, landM2: +(mass.siteM2) || 0, far: +(mass.far) || 0,
      footW: fw, footD: fd, heightM: heightM, bands: bands, nomass: false,
      srcLabel: (mass.real ? '실사형 매스' : '개략 가설계·물건 매스') + ' · 입력값 기반',
      chips: [], excl: Math.max(fw, fd, 20) * 0.9 + 8
    };
    if (mass.aboveFloors) t.chips.push({ t: '지상 ' + mass.aboveFloors + '층', g: false });
    t.chips.push({ t: '높이 ' + fmt1(heightM) + 'm', g: false });
    if (mass.far) t.chips.push({ t: '용적률 ' + fmt1(mass.far) + '%', g: false });
    if (mass.gfaM2) t.chips.push({ t: '연면적 ' + fmtInt(mass.gfaM2) + '㎡', g: false });
    if (mass.bcr) t.chips.push({ t: '건폐율 ' + fmt1(mass.bcr) + '%', g: false });
    var firstBand = bands[0];
    if (firstBand) t.kind = firstBand.kind || 'glass';
    return t;
  }

  function resolveTarget(opts) {
    opts = opts || {};
    var asset = opts.asset || null;
    if (!asset && opts.assetId) asset = lookupAsset(String(opts.assetId));
    var mass = opts.mass || null;
    if (mass) {
      var tm = fromMass(mass, asset);
      if (tm) return tm;
    }
    if (asset) return fromAsset(asset);
    return null;
  }

  /* ───────────────────────────── 절차적 텍스처(PBR) ───────────────────────────── */
  var KIND_MUL = { glass: 1.0, podium: 1.15, retail: 1.0, hotel: 0.7, resid: 0.75, logistics: 0.25, datacenter: 0.14, mech: 0, osm: 0.8, roof: 0 };
  var KIND_PBR = {
    glass: { metalness: 0.52, roughness: 0.17, envInt: 1.2 },
    podium: { metalness: 0.30, roughness: 0.34, envInt: 0.95 },
    retail: { metalness: 0.22, roughness: 0.42, envInt: 0.85 },
    hotel: { metalness: 0.06, roughness: 0.80, envInt: 0.5 },
    resid: { metalness: 0.06, roughness: 0.82, envInt: 0.5 },
    logistics: { metalness: 0.42, roughness: 0.44, envInt: 0.8 },
    datacenter: { metalness: 0.10, roughness: 0.74, envInt: 0.6 },
    mech: { metalness: 0.40, roughness: 0.56, envInt: 0.7 },
    osm: { metalness: 0.08, roughness: 0.80, envInt: 0.45 }
  };

  function paintTextures(kind) {
    var W = 512, H = 512;
    var cv = mkCanvas(W, H), c = cv.getContext('2d');
    var ce = mkCanvas(W, H), e = ce.getContext('2d');
    e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
    var rnd = rndGen(kind.length * 7919 + 17);
    var COLS = 4, ROWS = 4, cw = W / COLS, ch = H / ROWS, col, r, x, y, g, i;
    function lit(x0, y0, w0, h0, a, warm) {
      e.fillStyle = warm === false ? 'rgba(200,226,255,' + a + ')' : 'rgba(255,209,134,' + a + ')';
      e.fillRect(x0, y0, w0, h0);
    }
    if (kind === 'glass') {
      g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#8aaac6'); g.addColorStop(0.5, '#6588a6'); g.addColorStop(1, '#4f708d');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      for (r = 0; r < ROWS; r++) for (col = 0; col < COLS; col++) {
        if (rnd() < 0.55) { c.fillStyle = 'rgba(255,255,255,' + (0.02 + rnd() * 0.07).toFixed(2) + ')'; c.fillRect(col * cw + 5, r * ch + 28, cw - 10, ch - 36); }
      }
      for (r = 0; r < ROWS; r++) {
        y = r * ch;
        g = c.createLinearGradient(0, y, 0, y + 26); g.addColorStop(0, '#7d96ae'); g.addColorStop(1, '#47607a');
        c.fillStyle = g; c.fillRect(0, y, W, 26);
        c.fillStyle = 'rgba(255,255,255,.30)'; c.fillRect(0, y, W, 2);
      }
      for (i = 0; i <= COLS; i++) { c.fillStyle = 'rgba(224,234,244,.88)'; c.fillRect(i * cw - 2.5, 0, 5, H); }
      for (i = 0; i < COLS; i++) { c.fillStyle = 'rgba(214,228,242,.22)'; c.fillRect(i * cw + cw / 2 - 1, 0, 2, H); }
      for (r = 0; r < ROWS; r++) for (col = 0; col < COLS; col++) {
        if (rnd() < 0.30) lit(col * cw + 8, r * ch + 32, cw - 16, ch - 44, (0.45 + rnd() * 0.5).toFixed(2), rnd() < 0.82);
      }
    } else if (kind === 'hotel') {
      c.fillStyle = '#d3c8b5'; c.fillRect(0, 0, W, H);
      for (r = 0; r < ROWS; r++) { c.fillStyle = 'rgba(120,104,84,.28)'; c.fillRect(0, r * ch, W, 4); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(0, r * ch + 4, W, 2); }
      for (r = 0; r < ROWS; r++) for (col = 0; col < COLS; col++) {
        x = col * cw + 30; y = r * ch + 34;
        c.fillStyle = 'rgba(70,56,40,.35)'; c.fillRect(x - 3, y - 3, 72, 70);
        g = c.createLinearGradient(0, y, 0, y + 62); g.addColorStop(0, '#5b7186'); g.addColorStop(1, '#3b4f63');
        c.fillStyle = g; c.fillRect(x, y, 66, 62);
        c.fillStyle = 'rgba(200,190,170,.9)'; c.fillRect(x + 31, y, 4, 62);
        if (rnd() < 0.17) lit(x + 3, y + 3, 62, 56, (0.4 + rnd() * 0.5).toFixed(2), rnd() < 0.75);
      }
    } else if (kind === 'resid') {
      c.fillStyle = '#dad4cb'; c.fillRect(0, 0, W, H);
      for (r = 0; r < ROWS; r++) for (col = 0; col < COLS; col++) {
        x = col * cw; y = r * ch;
        c.fillStyle = 'rgba(60,70,82,.28)'; c.fillRect(x, y, cw, 3);
        g = c.createLinearGradient(0, y + 28, 0, y + 70); g.addColorStop(0, '#586e83'); g.addColorStop(1, '#3f5468');
        c.fillStyle = g; c.fillRect(x + 16, y + 28, cw - 32, 42);
        c.fillStyle = 'rgba(143,169,191,.82)'; c.fillRect(x + 4, y + ch - 34, cw - 8, 24);
        c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x + 4, y + ch - 34, cw - 8, 2);
        if (rnd() < 0.24) lit(x + 19, y + 31, cw - 38, 36, (0.4 + rnd() * 0.45).toFixed(2), true);
      }
    } else if (kind === 'retail') {
      c.fillStyle = '#c4baa8'; c.fillRect(0, 0, W, H);
      for (r = 0; r < ROWS; r++) for (col = 0; col < COLS; col++) {
        x = col * cw; y = r * ch;
        c.fillStyle = '#e7e0d1'; c.fillRect(x + 4, y + 6, cw - 8, 18);
        g = c.createLinearGradient(0, y + 26, 0, y + ch - 4); g.addColorStop(0, '#6689a7'); g.addColorStop(1, '#3d5873');
        c.fillStyle = g; c.fillRect(x + 6, y + 26, cw - 12, ch - 32);
        c.fillStyle = 'rgba(230,238,245,.7)'; c.fillRect(x + cw / 2 - 1.5, y + 26, 3, ch - 32);
        if (rnd() < 0.72) lit(x + 9, y + 29, cw - 18, ch - 40, (0.35 + rnd() * 0.45).toFixed(2), true);
      }
    } else if (kind === 'podium') {
      c.fillStyle = '#3c4956'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#c9b689'; c.fillRect(0, 0, W, 14);
      for (r = 0; r < ROWS; r++) for (col = 0; col < COLS; col++) {
        x = col * cw; y = r * ch;
        g = c.createLinearGradient(0, y + 24, 0, y + ch - 6); g.addColorStop(0, '#84a6c3'); g.addColorStop(1, '#48657f');
        c.fillStyle = g; c.fillRect(x + 26, y + 24, cw - 30, ch - 30);
        c.fillStyle = 'rgba(228,237,245,.62)'; c.fillRect(x + 26 + (cw - 30) * 0.5 - 1.5, y + 24, 3, ch - 30);
        if (rnd() < 0.78) lit(x + 30, y + 28, cw - 38, ch - 38, (0.35 + rnd() * 0.45).toFixed(2), true);
      }
      for (i = 0; i <= COLS; i++) { c.fillStyle = '#2c3641'; c.fillRect(i * cw - 11, 14, 22, H - 14); }
    } else if (kind === 'logistics') {
      c.fillStyle = '#c7cdd2'; c.fillRect(0, 0, W, H);
      for (i = 0; i < W; i += 14) { c.fillStyle = 'rgba(72,82,92,.20)'; c.fillRect(i, 0, 2, H); c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(i + 2, 0, 1, H); }
      for (r = 0; r <= ROWS; r++) { c.fillStyle = 'rgba(58,68,80,.30)'; c.fillRect(0, r * ch - 2, W, 4); }
      for (r = 0; r < ROWS; r++) for (col = 0; col < COLS; col++) {
        if (rnd() < 0.10) lit(col * cw + 18, r * ch + ch - 24, 30, 11, 0.8, true);
      }
      c.fillStyle = 'rgba(70,80,92,.35)'; c.fillRect(0, H - 26, W, 26);
    } else if (kind === 'datacenter') {
      c.fillStyle = '#b7bdc3'; c.fillRect(0, 0, W, H);
      for (i = 0; i < 2600; i++) { c.fillStyle = 'rgba(' + (rnd() < 0.5 ? '255,255,255,' : '40,48,58,') + (0.02 + rnd() * 0.05).toFixed(2) + ')'; c.fillRect(rnd() * W, rnd() * H, 2, 2); }
      for (i = 0; i <= COLS; i++) { c.fillStyle = 'rgba(52,62,74,.40)'; c.fillRect(i * cw - 2, 0, 4, H); }
      for (r = 0; r < ROWS; r++) {
        y = r * ch;
        c.fillStyle = 'rgba(52,62,74,.40)'; c.fillRect(0, y, W, 4);
        for (i = 0; i < 54; i += 4) { c.fillStyle = 'rgba(44,54,66,.42)'; c.fillRect(8, y + 12 + i * 0.62, W - 16, 2); }
        c.fillStyle = 'rgba(255,255,255,.20)'; c.fillRect(0, y + 86, W, 2);
      }
      for (r = 0; r < ROWS; r++) for (col = 0; col < COLS; col++) {
        if (rnd() < 0.07) lit(col * cw + 14, r * ch + 100, 10, 4, 0.85, false);
      }
    } else if (kind === 'mech') {
      c.fillStyle = '#6f7882'; c.fillRect(0, 0, W, H);
      for (i = 0; i < H; i += 7) { c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, i, W, 2); c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(0, i + 2, W, 1); }
      c.fillStyle = 'rgba(30,36,44,.45)'; c.fillRect(0, 0, W, 10); c.fillRect(0, H - 10, W, 10);
    } else { /* osm — 주변 건물 공용 (저채도·저대비로 대상 매스가 돋보이게) */
      c.fillStyle = '#c3cad2'; c.fillRect(0, 0, W, H);
      for (r = 0; r < ROWS; r++) {
        c.fillStyle = 'rgba(70,82,96,.16)'; c.fillRect(0, r * ch, W, 3);
        for (col = 0; col < COLS; col++) {
          var a = 0.30 + rnd() * 0.30;
          c.fillStyle = 'rgba(92,112,134,' + a.toFixed(2) + ')';
          c.fillRect(col * cw + 16, r * ch + 18, cw - 32, ch - 34);
          c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(col * cw + 16, r * ch + 18, cw - 32, 3);
          if (rnd() < 0.22) lit(col * cw + 20, r * ch + 22, cw - 40, ch - 42, (0.35 + rnd() * 0.45).toFixed(2), rnd() < 0.82);
        }
      }
    }
    return { mapCv: cv, emisCv: ce };
  }

  function makeKindTex(T, kind) {
    if (S.texs[kind]) return S.texs[kind];
    var p = paintTextures(kind);
    var map = new T.CanvasTexture(p.mapCv); map.wrapS = map.wrapT = T.RepeatWrapping;
    try { map.encoding = T.sRGBEncoding; } catch (e) { }
    map.anisotropy = 8;
    var emis = new T.CanvasTexture(p.emisCv); emis.wrapS = emis.wrapT = T.RepeatWrapping;
    try { emis.encoding = T.sRGBEncoding; } catch (e2) { }
    emis.anisotropy = 4;
    var o = { map: map, emis: emis };
    S.texs[kind] = o;
    return o;
  }

  function getMat(kind) {
    if (S.mats[kind]) return S.mats[kind];
    var T = S.T, tx = makeKindTex(T, kind), pbr = KIND_PBR[kind] || KIND_PBR.osm;
    var m = new T.MeshStandardMaterial({
      map: tx.map, emissiveMap: tx.emis, emissive: new T.Color(0xffffff), emissiveIntensity: 0,
      metalness: pbr.metalness, roughness: pbr.roughness, envMapIntensity: pbr.envInt, vertexColors: true
    });
    S.mats[kind] = m;
    return m;
  }
  function getRoofMat() {
    if (S.mats._roof) return S.mats._roof;
    var T = S.T;
    S.mats._roof = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.04, envMapIntensity: 0.35 });
    return S.mats._roof;
  }
  function getFlatMat(kind) {
    var k = '_flat_' + kind;
    if (S.mats[k]) return S.mats[k];
    var T = S.T;
    S.mats[k] = new T.MeshStandardMaterial({ vertexColors: true, roughness: kind === 'water' ? 0.25 : 0.96, metalness: kind === 'water' ? 0.25 : 0.0, envMapIntensity: kind === 'water' ? 0.9 : 0.15 });
    return S.mats[k];
  }

  /* ───────────────────────────── 지오메트리 누적기 ───────────────────────────── */
  function GeoAcc() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; this.n = 0; }
  GeoAcc.prototype.quad = function (a, b, c, d, uv, col) {
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
    var i = this.n, P = [a, b, c, d];
    for (var k = 0; k < 4; k++) {
      this.pos.push(P[k][0], P[k][1], P[k][2]);
      this.nor.push(nx, ny, nz);
      this.uv.push(uv[k * 2], uv[k * 2 + 1]);
      this.col.push(col[0], col[1], col[2]);
    }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    this.n += 4;
  };
  /* 위를 향하는 평면 삼각형 (지붕·녹지·수면·도로) */
  GeoAcc.prototype.triUp = function (a, b, c, col, uvScale) {
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var ny = uz * vx - ux * vz;
    if (ny < 0) { var t = b; b = c; c = t; }
    var s = uvScale || 10;
    var i = this.n, P = [a, b, c];
    for (var k = 0; k < 3; k++) {
      this.pos.push(P[k][0], P[k][1], P[k][2]);
      this.nor.push(0, 1, 0);
      this.uv.push(P[k][0] / s, P[k][2] / s);
      this.col.push(col[0], col[1], col[2]);
    }
    this.idx.push(i, i + 1, i + 2);
    this.n += 3;
  };
  GeoAcc.prototype.mesh = function (mat) {
    var T = S.T;
    if (!this.n) return null;
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return new T.Mesh(g, mat);
  };
  function getAcc(kind) { if (!S.acc[kind]) S.acc[kind] = new GeoAcc(); return S.acc[kind]; }

  function ringCentroid(ring) {
    var cx = 0, cz = 0; for (var i = 0; i < ring.length; i++) { cx += ring[i][0]; cz += ring[i][1]; }
    return [cx / ring.length, cz / ring.length];
  }
  function addRingWalls(acc, ring, y0, y1, tileW, tileH, col) {
    var n = ring.length; if (n < 3) return;
    var cen = ringCentroid(ring), cx = cen[0], cz = cen[1];
    var cum = 0;
    for (var i = 0; i < n; i++) {
      var p = ring[i], q = ring[(i + 1) % n];
      var dx = q[0] - p[0], dz = q[1] - p[1];
      var len = Math.sqrt(dx * dx + dz * dz); if (len < 0.05) continue;
      var mx = (p[0] + q[0]) / 2 - cx, mz = (p[1] + q[1]) / 2 - cz;
      /* a(p,y0)→b(q,y0)→c(q,y1)→d(p,y1) 의 법선 방향 = (-dz,0,dx) */
      var nx = -dz, nz = dx;
      var flip = (nx * mx + nz * mz) < 0;
      var u0 = cum / tileW, u1 = (cum + len) / tileW; cum += len;
      var v0 = y0 / tileH, v1 = y1 / tileH;
      if (!flip) {
        acc.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], [u0, v0, u1, v0, u1, v1, u0, v1], col);
      } else {
        acc.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], [u1, v0, u0, v0, u0, v1, u1, v1], col);
      }
    }
  }
  function addCap(acc, ring, y, col) {
    var T = S.T, n = ring.length; if (n < 3) return;
    var pts = [];
    for (var i = 0; i < n; i++) pts.push(new T.Vector2(ring[i][0], ring[i][1]));
    var faces = null;
    try { faces = T.ShapeUtils.triangulateShape(pts, []); } catch (e) { faces = null; }
    if (!faces || !faces.length) {
      for (var k = 1; k < n - 1; k++) acc.triUp([ring[0][0], y, ring[0][1]], [ring[k][0], y, ring[k][1]], [ring[k + 1][0], y, ring[k + 1][1]], col, 10);
      return;
    }
    for (var f = 0; f < faces.length; f++) {
      var a = ring[faces[f][0]], b = ring[faces[f][1]], c = ring[faces[f][2]];
      acc.triUp([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], col, 10);
    }
  }
  function addFlatPoly(acc, ring, y, col) {
    var T = S.T, n = ring.length; if (n < 3) return;
    var pts = [];
    for (var i = 0; i < n; i++) pts.push(new T.Vector2(ring[i][0], ring[i][1]));
    var faces = null;
    try { faces = T.ShapeUtils.triangulateShape(pts, []); } catch (e) { faces = null; }
    if (!faces || !faces.length) {
      for (var k = 1; k < n - 1; k++) acc.triUp([ring[0][0], y, ring[0][1]], [ring[k][0], y, ring[k][1]], [ring[k + 1][0], y, ring[k + 1][1]], col, 12);
      return;
    }
    for (var f = 0; f < faces.length; f++) {
      var a = ring[faces[f][0]], b = ring[faces[f][1]], c = ring[faces[f][2]];
      acc.triUp([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], col, 12);
    }
  }
  function addRibbon(acc, pts, width, y, col) {
    if (!pts || pts.length < 2) return;
    var hw = width / 2;
    for (var i = 0; i < pts.length - 1; i++) {
      var p = pts[i], q = pts[i + 1];
      var dx = q[0] - p[0], dz = q[1] - p[1];
      var len = Math.sqrt(dx * dx + dz * dz); if (len < 0.05) continue;
      var nx = -dz / len * hw, nz = dx / len * hw;
      var a = [p[0] - nx, y, p[1] - nz], b = [q[0] - nx, y, q[1] - nz], c = [q[0] + nx, y, q[1] + nz], d = [p[0] + nx, y, p[1] + nz];
      acc.triUp(a, b, c, col, 12); acc.triUp(a, c, d, col, 12);
    }
  }

  /* ───────────────────────────── 조명 프리셋 ───────────────────────────── */
  var TOD = {
    day: {
      skyTop: 0x3c7ac6, skyHor: 0xcfe3f5, skyGnd: 0x7d8791, sunCol: 0xfff3dc, sunAmt: 1.0, star: 0.0,
      sunDir: [0.46, 0.70, 0.54], sunColor: 0xfff4e2, sunInt: 0.98, hemiSky: 0xd6e6fb, hemiGnd: 0x5c5952, hemiInt: 0.34,
      fillColor: 0x9cc4ff, fillInt: 0.12, fog: 0xb9cfe2, fogNear: 360, fogFar: 2050, exposure: 0.86, win: 0.0, ground: 0x7d8690,
      eq: [[0, '#3c7ac4'], [0.26, '#70a8de'], [0.44, '#c4e0f3'], [0.50, '#e8f1f7'], [0.53, '#8d9585'], [0.72, '#6c7565'], [1, '#4f594d']]
    },
    dusk: {
      skyTop: 0x2a2258, skyHor: 0xff9450, skyGnd: 0x3b2c38, sunCol: 0xffb066, sunAmt: 1.36, star: 0.10,
      sunDir: [-0.72, 0.11, 0.30], sunColor: 0xff9a4e, sunInt: 0.68, hemiSky: 0xb586ac, hemiGnd: 0x2e2636, hemiInt: 0.22,
      fillColor: 0xffb684, fillInt: 0.16, fog: 0xa06a52, fogNear: 360, fogFar: 1900, exposure: 0.90, win: 0.62, ground: 0x4c4347,
      eq: [[0, '#1c1b4c'], [0.24, '#5a3f7c'], [0.40, '#c46a52'], [0.49, '#ff9c58'], [0.53, '#4a343c'], [0.75, '#2e2129'], [1, '#1f171e']]
    },
    night: {
      skyTop: 0x030713, skyHor: 0x15264a, skyGnd: 0x05080e, sunCol: 0xd8e4ff, sunAmt: 0.72, star: 1.0,
      sunDir: [0.34, 0.52, -0.56], sunColor: 0x9fb8e8, sunInt: 0.22, hemiSky: 0x2a3a60, hemiGnd: 0x07090f, hemiInt: 0.20,
      fillColor: 0x3f5c98, fillInt: 0.08, fog: 0x060b16, fogNear: 300, fogFar: 1700, exposure: 0.95, win: 1.0, ground: 0x161d29,
      eq: [[0, '#030713'], [0.30, '#0a1730'], [0.47, '#17284a'], [0.50, '#22345a'], [0.53, '#0d141f'], [0.75, '#080d15'], [1, '#05080e']]
    }
  };
  var VIEWS = { iso: { az: 215, el: 34 }, front: { az: 180, el: 14 }, side: { az: 95, el: 14 }, top: { az: 180, el: 86 } };

  /* ───────────────────────────── MVT(OpenFreeMap) 디코더 ───────────────────────────── */
  var TD = (typeof TextDecoder !== 'undefined') ? new TextDecoder('utf-8') : null;
  function mvtDecode(buf) {
    var b = new Uint8Array(buf), i = 0, n = b.length, layers = [];
    function vint() { var r = 0, s = 1, c; do { if (i >= n) throw new Error('eof'); c = b[i++]; r += (c & 127) * s; s *= 128; } while (c & 128); return r; }
    function mstr() { var l = vint(); var sub = b.subarray(i, i + l); i += l; return TD ? TD.decode(sub) : String.fromCharCode.apply(null, sub); }
    function mval(o) {
      var j = 0, m = o.length, r = null;
      function vv() { var r2 = 0, s = 1, c; do { c = o[j++]; r2 += (c & 127) * s; s *= 128; } while (c & 128); return r2; }
      while (j < m) {
        var k = vv(), f = Math.floor(k / 8), wt = k & 7;
        if (f === 1) { var l = vv(); r = TD ? TD.decode(o.subarray(j, j + l)) : ''; j += l; }
        else if (f === 2) { r = new DataView(o.buffer, o.byteOffset + j, 4).getFloat32(0, true); j += 4; }
        else if (f === 3) { r = new DataView(o.buffer, o.byteOffset + j, 8).getFloat64(0, true); j += 8; }
        else if (f === 4 || f === 5) { r = vv(); }
        else if (f === 6) { var z = vv(); r = (z % 2 === 1) ? -(z + 1) / 2 : z / 2; }
        else if (f === 7) { r = !!vv(); }
        else break;
      }
      return r;
    }
    function zz(v) { return (v % 2 === 1) ? -(v + 1) / 2 : v / 2; }
    function geomRings(g) {
      var j = 0, x = 0, y = 0, rings = [], cur = null, m = g.length;
      while (j < m) {
        var cmd = g[j++], id = cmd & 7, cnt = Math.floor(cmd / 8), k;
        if (id === 1) {
          for (k = 0; k < cnt; k++) { x += zz(g[j++]); y += zz(g[j++]); if (k === 0) { cur = []; rings.push(cur); } cur.push([x, y]); }
        } else if (id === 2) {
          for (k = 0; k < cnt; k++) { x += zz(g[j++]); y += zz(g[j++]); if (cur) cur.push([x, y]); }
        } else if (id === 7) { /* close */ } else break;
      }
      return rings;
    }
    while (i < n) {
      var key = vint(), f = Math.floor(key / 8), wt = key & 7;
      if (f === 3 && wt === 2) {
        var len = vint(), end = i + len;
        var L = { name: '', extent: 4096, keys: [], vals: [], feats: [] };
        while (i < end) {
          var k2 = vint(), f2 = Math.floor(k2 / 8), w2 = k2 & 7;
          if (f2 === 1 && w2 === 2) L.name = mstr();
          else if (f2 === 2 && w2 === 2) { var l2 = vint(), e2 = i + l2; L.feats.push([i, e2]); i = e2; }
          else if (f2 === 3 && w2 === 2) L.keys.push(mstr());
          else if (f2 === 4 && w2 === 2) { var l4 = vint(); L.vals.push(mval(b.subarray(i, i + l4))); i += l4; }
          else if (f2 === 5 && w2 === 0) L.extent = vint();
          else if (w2 === 0) vint();
          else if (w2 === 1) i += 8;
          else if (w2 === 2) { var l5 = vint(); i += l5; }
          else if (w2 === 5) i += 4;
          else break;
        }
        /* feature 본문 해석 */
        if (L.name === 'building' || L.name === 'transportation' || L.name === 'water' || L.name === 'landcover' || L.name === 'landuse') {
          var feats = [];
          for (var fi = 0; fi < L.feats.length; fi++) {
            var start = L.feats[fi][0], fend = L.feats[fi][1], p = start;
            var tags = null, geom = null, ftype = 0;
            while (p < fend) {
              var kk = 0, s2 = 1, c2;
              do { c2 = b[p++]; kk += (c2 & 127) * s2; s2 *= 128; } while (c2 & 128);
              var ff = Math.floor(kk / 8), ww = kk & 7;
              if (ff === 2 && ww === 2) {
                var tl = 0, ts = 1, tc; do { tc = b[p++]; tl += (tc & 127) * ts; ts *= 128; } while (tc & 128);
                var te = p + tl; tags = [];
                while (p < te) { var tv = 0, tss = 1, tcc; do { tcc = b[p++]; tv += (tcc & 127) * tss; tss *= 128; } while (tcc & 128); tags.push(tv); }
              } else if (ff === 3 && ww === 0) { ftype = 0; var fs = 1, fcc; do { fcc = b[p++]; ftype += (fcc & 127) * fs; fs *= 128; } while (fcc & 128); }
              else if (ff === 4 && ww === 2) {
                var gl = 0, gs = 1, gc; do { gc = b[p++]; gl += (gc & 127) * gs; gs *= 128; } while (gc & 128);
                var ge = p + gl; geom = [];
                while (p < ge) { var gv = 0, gss = 1, gcc; do { gcc = b[p++]; gv += (gcc & 127) * gss; gss *= 128; } while (gcc & 128); geom.push(gv); }
              } else if (ww === 0) { var sl = 0, ss = 1, sc; do { sc = b[p++]; sl += (sc & 127) * ss; ss *= 128; } while (sc & 128); }
              else if (ww === 1) p += 8;
              else if (ww === 2) { var ll = 0, ls = 1, lc; do { lc = b[p++]; ll += (lc & 127) * ls; ls *= 128; } while (lc & 128); p += ll; }
              else if (ww === 5) p += 4;
              else break;
            }
            if (!tags || !geom || !geom.length) continue;
            var props = {};
            for (var ti = 0; ti + 1 < tags.length; ti += 2) props[L.keys[tags[ti]]] = L.vals[tags[ti + 1]];
            feats.push({ type: ftype, props: props, rings: ftype === 3 ? geomRings(geom) : null, line: ftype === 2 ? geomRings(geom) : null });
          }
          layers.push({ name: L.name, extent: L.extent, feats: feats });
        }
        i = end;
      } else if (wt === 0) vint();
      else if (wt === 1) i += 8;
      else if (wt === 2) { var l3 = vint(); i += l3; }
      else if (wt === 5) i += 4;
      else throw new Error('mvt wt ' + wt);
    }
    return layers;
  }
  function lat2y(lat, z) {
    var r = lat * Math.PI / 180;
    return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z);
  }

  function parseTiles(tiles, tz, tgt) {
    var nT = Math.pow(2, tz);
    var mLng = M_PER_LNG * Math.cos(tgt.lat * Math.PI / 180), mLat = M_PER_LAT;
    var out = { buildings: [], roads: [], greens: [], waters: [] };
    var roadW = { motorway: 24, trunk: 20, primary: 18, secondary: 14, tertiary: 11, minor: 8, service: 5, living_street: 5, track: 4, path: 2.2 };
    tiles.forEach(function (tl) {
      if (!tl.buf || !tl.buf.byteLength) return;
      var layers;
      try { layers = mvtDecode(tl.buf); } catch (e) { return; }
      layers.forEach(function (L) {
        var ext = L.extent || 4096;
        function loc(px, py) {
          var lng = (tl.x + px / ext) / nT * 360 - 180;
          var lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (tl.y + py / ext) / nT))) * 180 / Math.PI;
          return [(lng - tgt.lng) * mLng, -(lat - tgt.lat) * mLat];
        }
        if (L.name === 'building') {
          L.feats.forEach(function (f) {
            if (!f.rings || !f.rings.length) return;
            var pr = f.props;
            if (pr.hide_3d) return;
            var rh = pr.render_height != null ? Number(pr.render_height) : (parseFloat(String(pr.height || '').replace(',', '.')) || 0);
            if (!(rh > 1.5)) return;
            rh = clamp(rh, 3, 260);
            var minH = Number(pr.render_min_height) || 0;
            /* 가장 큰 링 = 외곽선 */
            var best = null, bestA = 0;
            for (var ri = 0; ri < f.rings.length; ri++) {
              var rg = f.rings[ri]; if (rg.length < 4) continue;
              var a = 0; for (var k = 0; k < rg.length; k++) { var p0 = rg[k], p1 = rg[(k + 1) % rg.length]; a += p0[0] * p1[1] - p1[0] * p0[1]; }
              if (Math.abs(a) > bestA) { bestA = Math.abs(a); best = rg; }
            }
            if (!best) return;
            var ring = [], cxs = 0, czs = 0, inside = false;
            for (var j = 0; j < best.length - 1; j++) {
              var xy = loc(best[j][0], best[j][1]);
              if (j === best.length - 1) continue;
              ring.push(xy); cxs += xy[0]; czs += xy[1];
            }
            if (ring.length < 3) return;
            /* 중복 끝점 제거 */
            if (Math.abs(ring[0][0] - ring[ring.length - 1][0]) < 0.05 && Math.abs(ring[0][1] - ring[ring.length - 1][1]) < 0.05) ring.pop();
            var cx = cxs / ring.length, cz = czs / ring.length;
            var d = Math.sqrt((cx * cx + cz * cz));
            if (d > RADIUS + 60) return;
            /* 대상 물건 자리(스펙 매스)의 OSM 건물은 겹치므로 제외 */
            if (tgt.excl > 0) {
              if (pointInRing(0, 0, ring)) return;
              if (d < tgt.excl) return;
            }
            var rnd = rndGen(Math.round((cx + 5000) * 31 + (cz + 5000) * 17));
            var base = rh < 10 ? [0.78, 0.76, 0.72] : rh < 22 ? [0.70, 0.72, 0.76] : rh < 45 ? [0.62, 0.68, 0.76] : rh < 90 ? [0.52, 0.60, 0.71] : [0.44, 0.53, 0.66];
            var kk2 = 0.88 + rnd() * 0.16;
            out.buildings.push({ ring: ring, h: rh, min: minH, d: d, col: [base[0] * kk2, base[1] * kk2, base[2] * kk2] });
          });
        } else if (L.name === 'transportation') {
          L.feats.forEach(function (f) {
            if (!f.line || !f.line.length) return;
            var pr = f.props, cls = String(pr['class'] || '');
            if (cls === 'rail' || cls === 'transit' || cls === 'ferry' || cls === 'aerialway') return;
            if (cls === 'path' && !(pr.subclass === 'pedestrian' || pr.subclass === 'footway')) return;
            var w = roadW[cls]; if (!w) return;
            var sub = String(pr.subclass || '');
            if (sub === 'platform' || sub === 'steps' || sub === 'bus_stop') return;
            var rmax = ROAD_RADIUS + 200, ok = false;
            var lines = [];
            for (var li = 0; li < f.line.length; li++) {
              var ln = f.line[li]; if (ln.length < 2) continue;
              var pts = [];
              for (var q = 0; q < ln.length; q++) {
                var xy = loc(ln[q][0], ln[q][1]);
                pts.push(xy);
                if (Math.abs(xy[0]) < rmax && Math.abs(xy[1]) < rmax) ok = true;
              }
              lines.push(pts);
            }
            if (!ok) return;
            var col = cls === 'path' ? [0.74, 0.71, 0.64] : (cls === 'service' ? [0.47, 0.49, 0.52] : [0.36, 0.39, 0.44]);
            lines.forEach(function (pts2) { out.roads.push({ pts: pts2, w: w, col: col, y: cls === 'path' ? 0.07 : 0.05 }); });
          });
        } else if (L.name === 'water') {
          L.feats.forEach(function (f) {
            if (!f.rings || !f.rings.length) return;
            for (var ri = 0; ri < f.rings.length; ri++) {
              var rg = f.rings[ri]; if (rg.length < 4) continue;
              var ring = [], near = false;
              for (var j = 0; j < rg.length - 1; j++) { var xy = loc(rg[j][0], rg[j][1]); ring.push(xy); if (Math.abs(xy[0]) < 700 && Math.abs(xy[1]) < 700) near = true; }
              if (near && ring.length >= 3) out.waters.push(ring);
            }
          });
        } else if (L.name === 'landcover' || L.name === 'landuse') {
          L.feats.forEach(function (f) {
            if (!f.rings || !f.rings.length) return;
            var pr = f.props, cls = String(pr['class'] || ''), sub = String(pr.subclass || '');
            var green = (L.name === 'landcover' && (cls === 'grass' || cls === 'wood')) ||
              (L.name === 'landuse' && /^(park|pitch|playground|garden|recreation_ground|cemetery|grass|forest|meadow|orchard|village_green)$/.test(cls));
            if (!green) return;
            var col = cls === 'wood' ? [0.52, 0.68, 0.47] : (cls === 'pitch' ? [0.56, 0.74, 0.52] : [0.64, 0.78, 0.57]);
            for (var ri = 0; ri < f.rings.length; ri++) {
              var rg = f.rings[ri]; if (rg.length < 4) continue;
              var ring = [], near = false, cxs = 0, czs = 0;
              for (var j = 0; j < rg.length - 1; j++) { var xy = loc(rg[j][0], rg[j][1]); ring.push(xy); cxs += xy[0]; czs += xy[1]; }
              if (ring.length < 3) continue;
              cxs /= ring.length; czs /= ring.length;
              if (Math.abs(cxs) < 560 && Math.abs(czs) < 560) out.greens.push({ ring: ring, col: col });
            }
          });
        }
      });
    });
    out.buildings.sort(function (a, b) { return a.d - b.d; });
    if (out.buildings.length > 380) out.buildings.length = 380;
    return out;
  }
  function pointInRing(x, z, ring) {
    var ins = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], zi = ring[i][1], xj = ring[j][0], zj = ring[j][1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) ins = !ins;
    }
    return ins;
  }

  /* ───────────────────────────── 오버레이 DOM ───────────────────────────── */
  function buildOverlay(t) {
    var ov = document.createElement('div');
    ov.className = 'db3e'; ov.id = OV_ID;
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', '3D 입체 보기 — ' + (t.name || ''));
    var chips = '';
    chips += '<span class="db3e-chip gold">' + esc(t.srcLabel) + '</span>';
    (t.chips || []).forEach(function (c) { chips += '<span class="db3e-chip' + (c.g ? ' gold' : '') + '">' + esc(c.t) + '</span>'; });
    ov.innerHTML =
      '<div class="db3e-bar">' +
        '<b>🧊 ' + esc(t.name || '3D 입체 보기') + '</b>' +
        '<span class="db3e-sub">3D 입체 보기 · 물건 매스 + 주변 건물·도로(OpenStreetMap) · 조명 주간/노을/야간</span>' +
        '<span class="sp"></span>' +
        '<span class="db3e-tod" role="group" aria-label="시간대 조명">' +
          '<button type="button" data-tod="day" class="on" aria-pressed="true">☀️ 주간</button>' +
          '<button type="button" data-tod="dusk" aria-pressed="false">🌇 노을</button>' +
          '<button type="button" data-tod="night" aria-pressed="false">🌙 야간</button>' +
        '</span>' +
        '<button type="button" class="db3e-x" data-act="close" title="닫기 (Esc)">닫기 ✕</button>' +
      '</div>' +
      '<div class="db3e-stage">' +
        '<div class="db3e-host"></div>' +
        '<div class="db3e-meta" aria-label="물건 스펙 요약">' + chips + '</div>' +
        '<div class="db3e-compass" aria-hidden="true"><span class="nlbl" style="transform:translateX(-50%) rotate(0deg)">N</span><span class="ndl"></span></div>' +
        '<div class="db3e-views" role="group" aria-label="카메라 시점">' +
          '<button type="button" data-view="iso" class="on" title="남서쪽 위에서 내려다보는 조감도">조감</button>' +
          '<button type="button" data-view="front" title="남쪽 정면">정면</button>' +
          '<button type="button" data-view="side" title="동쪽 측면">측면</button>' +
          '<button type="button" data-view="top" title="위에서 내려다보기">탑뷰</button>' +
          '<span class="vsep"></span>' +
          '<button type="button" data-act="zin" title="확대">＋</button>' +
          '<button type="button" data-act="zout" title="축소">−</button>' +
          '<button type="button" data-act="spin-l" title="왼쪽으로 회전">⟲</button>' +
          '<button type="button" data-act="spin-r" title="오른쪽으로 회전">⟳</button>' +
          '<span class="vsep"></span>' +
          /* 🛰️ 브이월드 위성지도 바닥 레이어 토글 (2027-01-02 기본 ON) — 인증키는 config.js 의 VWORLD_KEY 를 그대로 읽습니다 */
          '<button type="button" class="db3e-satbtn" data-act="sat" aria-pressed="false" title="브이월드 위성지도(영상+라벨)를 3D 바닥에 깝니다(기본 ON) — 불러오지 못하면 기본 지형으로 자동 복귀">🛰️ 위성지도</button>' +
        '</div>' +
        '<div class="db3e-legend" aria-hidden="true">' +
          '<span><i class="db3e-sw" style="background:#6f93b8"></i>대상 물건</span>' +
          '<span><i class="db3e-sw" style="background:#a9b7c6"></i>주변 건물</span>' +
          '<span><i class="db3e-sw" style="background:#cfd6dc"></i>지형·도로</span>' +
        '</div>' +
        '<div class="db3e-hint">드래그: 회전 · 휠/핀치: 확대 · 우클릭(두 손가락): 이동</div>' +
        '<div class="db3e-note">' + (t.nomass
          ? '이 물건은 연면적 스펙이 없어 매스를 만들지 않았습니다 — 주변 건물·도로만 표시합니다.'
          : '매스는 물건 스펙(연면적·층수·층고)으로 만든 추정 형상입니다 — 실제 설계 도면이 아닙니다. 주변 건물·도로 © OpenStreetMap 기여자 · OpenFreeMap')
        + '</div>' +
        '<div class="db3e-load"><span class="spin"></span><span class="db3e-loadtx">3D 장면을 준비하는 중…</span></div>' +
        '<div class="db3e-fbmsg hidden"></div>' +
      '</div>';
    return ov;
  }

  function setLoading(on, msg) {
    S.loading = !!on;
    if (!S.loadEl) return;
    if (on) { if (msg) S.loadTxt.textContent = msg; S.loadEl.classList.remove('hidden'); }
    else S.loadEl.classList.add('hidden');
  }
  function setNote(txt) { if (S.noteEl) { if (txt) S.noteEl.textContent = txt; } }
  function setFbMsg(txt) {
    if (!S.fbMsg) return;
    if (txt) { S.fbMsg.textContent = txt; S.fbMsg.classList.remove('hidden'); }
    else S.fbMsg.classList.add('hidden');
  }

  /* ───────────────────────────── Three.js 장면 ───────────────────────────── */
  function probeWebGL() {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return false;
      try { var ex = gl.getExtension('WEBGL_lose_context'); if (ex) ex.loseContext(); } catch (e) { }
      return true;
    } catch (e) { return false; }
  }

  function eqCanvas(tod) {
    var cfg = TOD[tod] || TOD.day;
    var cv = mkCanvas(512, 256), c = cv.getContext('2d');
    var g = c.createLinearGradient(0, 0, 0, 256);
    for (var i = 0; i < cfg.eq.length; i++) g.addColorStop(cfg.eq[i][0], cfg.eq[i][1]);
    c.fillStyle = g; c.fillRect(0, 0, 512, 256);
    var rnd = rndGen(tod === 'day' ? 101 : tod === 'dusk' ? 202 : 303);
    if (tod === 'day') {
      for (var k = 0; k < 14; k++) {
        var cx = rnd() * 512, cy = 44 + rnd() * 62, rx = 26 + rnd() * 46, ry = 6 + rnd() * 10;
        for (var sx = -1; sx <= 1; sx++) {
          c.save(); c.translate(cx + sx * 512, cy); c.scale(rx, ry);
          var cg = c.createRadialGradient(0, 0, 0, 0, 0, 1);
          cg.addColorStop(0, 'rgba(255,255,255,' + (0.35 + rnd() * 0.35).toFixed(2) + ')');
          cg.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = cg; c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill(); c.restore();
        }
      }
    } else if (tod === 'night') {
      for (var s = 0; s < 90; s++) { c.fillStyle = 'rgba(220,230,255,' + (0.25 + rnd() * 0.6).toFixed(2) + ')'; c.fillRect(rnd() * 512, rnd() * 112, 1.2, 1.2); }
    }
    return cv;
  }
  function ensureEnv(tod) {
    if (!S.pmrem) return null;
    if (S.envCache[tod]) return S.envCache[tod];
    try {
      var T = S.T;
      var et = new T.CanvasTexture(eqCanvas(tod));
      et.mapping = T.EquirectangularReflectionMapping;
      try { et.encoding = T.sRGBEncoding; } catch (e) { }
      et.needsUpdate = true;
      var rt = S.pmrem.fromEquirectangular(et);
      try { et.dispose(); } catch (e2) { }
      S.envCache[tod] = rt;
      S.envTex.push(rt);
      return rt;
    } catch (eEnv) { return null; }
  }

  function startWebGL() {
    var T = window.THREE;
    if (!T || !T.WebGLRenderer) throw new Error('three.js 라이브러리를 불러오지 못했습니다');
    if (!T.OrbitControls) throw new Error('OrbitControls를 불러오지 못했습니다');
    if (!probeWebGL()) throw new Error('이 기기·브라우저에서는 WebGL을 사용할 수 없습니다');
    S.T = T;
    var R = null, lastErr = null;
    var opts = [{ antialias: true, alpha: false, powerPreference: 'high-performance' }, { antialias: false, alpha: false }];
    for (var oi = 0; oi < opts.length && !R; oi++) {
      try { var rr = new T.WebGLRenderer(opts[oi]); if (rr && rr.getContext && rr.getContext()) R = rr; else lastErr = new Error('GL 컨텍스트 없음'); }
      catch (e2) { lastErr = e2; R = null; }
    }
    if (!R) throw (lastErr || new Error('WebGLRenderer 생성 실패'));
    S.renderer = R;
    try { R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); } catch (e3) { }
    try { R.shadowMap.enabled = true; if (T.PCFSoftShadowMap !== undefined) R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; } catch (e4) { }
    try { if (T.sRGBEncoding !== undefined && ('outputEncoding' in R)) R.outputEncoding = T.sRGBEncoding; } catch (e5) { }
    try { if (T.ACESFilmicToneMapping !== undefined) { R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.0; } } catch (e6) { }
    R.domElement.className = 'db3e-gl';
    R.domElement.setAttribute('aria-label', '3D 장면');
    S.host.appendChild(R.domElement);
    R.domElement.addEventListener('webglcontextlost', function (ev) {
      try { ev.preventDefault(); } catch (e0) { }
      switchToFallback('그래픽 컨텍스트가 끊겨 2D 입체도로 대신 표시합니다');
    }, false);

    var scene = new T.Scene(); S.scene = scene;
    scene.fog = new T.Fog(0xc8d9e8, 420, 2300);
    var cam = new T.PerspectiveCamera(36, 1, 1, 9000); S.camera = cam;
    var controls = new T.OrbitControls(cam, R.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.075;
    controls.rotateSpeed = 0.62; controls.zoomSpeed = 0.85; controls.panSpeed = 0.8;
    controls.screenSpacePanning = false;
    controls.minDistance = 30; controls.maxDistance = 1100;
    controls.minPolarAngle = 0.04; controls.maxPolarAngle = Math.PI * 0.485;
    controls.enablePan = true;
    S.controls = controls;

    /* 스카이 돔 */
    S.skyUni = {
      cTop: { value: new T.Color(0x3f7fc9) }, cHor: { value: new T.Color(0xd8e9f8) }, cGnd: { value: new T.Color(0x8f9aa2) },
      cSun: { value: new T.Color(0xfff3dc) }, sunDir: { value: new T.Vector3(0.46, 0.70, 0.54).normalize() },
      sunAmt: { value: 1.0 }, starAmt: { value: 0.0 }
    };
    var skyMat = new T.ShaderMaterial({
      uniforms: S.skyUni, side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 vWP; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
      fragmentShader: [
        'precision highp float;',
        'uniform vec3 cTop; uniform vec3 cHor; uniform vec3 cGnd; uniform vec3 cSun; uniform vec3 sunDir; uniform float sunAmt; uniform float starAmt;',
        'varying vec3 vWP;',
        'float hash3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }',
        'void main(){',
        '  vec3 d = normalize(vWP - cameraPosition);',
        '  float h = d.y;',
        '  float up = pow(clamp(h * 1.5, 0.0, 1.0), 0.55);',
        '  vec3 col = mix(cHor, cTop, up);',
        '  col = mix(col, cGnd, smoothstep(0.0, 0.10, -h));',
        '  col = mix(col, cHor, exp(-abs(h) * 12.0) * 0.55);',
        '  float sd = max(dot(d, sunDir), 0.0);',
        '  col += cSun * sunAmt * (pow(sd, 1400.0) * 2.4 + pow(sd, 48.0) * 0.32 + pow(sd, 6.0) * 0.10);',
        '  if (starAmt > 0.001 && h > -0.02) {',
        '    vec3 gcell = floor(d * 150.0);',
        '    float rnd = hash3(gcell);',
        '    float dotv = smoothstep(0.34, 0.02, length(fract(d * 150.0) - 0.5));',
        '    float st = step(0.994, rnd) * dotv * smoothstep(-0.02, 0.2, h);',
        '    col += vec3(0.86, 0.92, 1.0) * st * starAmt * (0.55 + 0.45 * hash3(gcell + 7.0));',
        '  }',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    S.sky = new T.Mesh(new T.SphereGeometry(3800, 32, 20), skyMat);
    S.sky.renderOrder = -100; S.sky.frustumCulled = false;
    scene.add(S.sky);

    /* 조명 */
    S.hemi = new T.HemisphereLight(0xdbeaff, 0x6f6b62, 0.52); scene.add(S.hemi);
    var sun = new T.DirectionalLight(0xfff4e2, 2.05);
    sun.castShadow = true;
    try {
      var sm = (window.innerWidth < 720 && (window.devicePixelRatio || 1) > 1) ? 1024 : 2048;
      sun.shadow.mapSize.set(sm, sm);
      sun.shadow.bias = -0.0004;
      if ('normalBias' in sun.shadow) sun.shadow.normalBias = 0.6;
      var sc = sun.shadow.camera;
      var sr = 240;
      sc.left = -sr; sc.right = sr; sc.top = sr; sc.bottom = -sr; sc.near = 40; sc.far = 2200;
      sc.updateProjectionMatrix();
    } catch (e8) { }
    scene.add(sun);
    S.sun = sun;
    var sunTarget = new T.Object3D(); scene.add(sunTarget); sun.target = sunTarget;
    S.sunDirV = new T.Vector3(0.46, 0.70, 0.54).normalize();
    S.fill = new T.DirectionalLight(0x9cc4ff, 0.24); scene.add(S.fill);

    /* PMREM 환경맵 */
    try {
      if (T.PMREMGenerator) {
        S.pmrem = new T.PMREMGenerator(R);
        if (S.pmrem.compileEquirectangularShader) S.pmrem.compileEquirectangularShader();
      }
    } catch (ePm) { S.pmrem = null; }

    /* 지면 */
    S.groundMat = new T.MeshStandardMaterial({ color: 0x8d959e, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.1 });
    var ground = new T.Mesh(new T.PlaneGeometry(7000, 7000), S.groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; ground.name = 'ground';
    scene.add(ground);

    /* 대상 매스 */
    buildHero();
    addEventListener('resize', onResize);
    try { S.ro = new ResizeObserver(onResize); S.ro.observe(S.stage); } catch (e9) { }
    onResize();
    setTod('day', true);
    setView('iso', true);
    R.shadowMap.needsUpdate = true;
    loop();
    return true;
  }

  function onResize() {
    if (!S.renderer || !S.camera || !S.stage) return;
    var w = S.stage.clientWidth || 1, h = S.stage.clientHeight || 1;
    try { S.renderer.setSize(w, h, false); } catch (e) { }
    S.camera.aspect = w / h; S.camera.updateProjectionMatrix();
    if (S.fallback) draw2D();
  }

  /* 대상 매스 (히어로) 구성 */
  function buildHero() {
    var T = S.T, t = S.tgt;
    S.hasHero = false;
    if (!t.bands || !t.bands.length) return;
    var grp = new T.Group(); grp.name = 'hero';
    var roofAcc = new GeoAcc();
    var fhBase = t.fh || 4;
    t.bands.forEach(function (b) {
      var kind = KIND_PBR[b.kind] ? b.kind : 'glass';
      if (kind !== 'mech' && kind !== 'logistics' && kind !== 'datacenter') {
        /* 유형별 타일: 가로 4베이(14.4m), 세로 4개 층(4×층고) */
      }
      var fhB = b.floorH || fhBase || 4;
      var tileH = (kind === 'mech' || kind === 'logistics') ? 14.4 : 4 * fhB;
      var col = [1, 1, 1];
      if (kind === 'glass') col = [0.93, 0.97, 1.0];
      else if (kind === 'mech') col = [0.82, 0.84, 0.86];
      var a = getAcc(kind);
      addRingWalls(a, b.poly, b.y0, b.y1, HERO_TILE_W, tileH, col);
      addCap(roofAcc, b.poly, b.y1, kind === 'mech' ? [0.36, 0.39, 0.43] : [0.56, 0.59, 0.63]);
    });
    Object.keys(S.acc).forEach(function (kind) {
      if (kind === 'osm' || kind === 'roof' || kind === 'road' || kind === 'green' || kind === 'water') return;
      if (!S._heroAccs) S._heroAccs = {};
      var m = S.acc[kind].mesh(getMat(kind));
      if (m) { m.castShadow = true; m.receiveShadow = true; m.name = 'hero-' + kind; grp.add(m); S._heroAccs = S._heroAccs || {}; S._heroAccs[kind] = S.acc[kind]; S.acc[kind] = new GeoAcc(); }
    });
    var rm = roofAcc.mesh(getRoofMat());
    if (rm) { rm.castShadow = true; rm.receiveShadow = true; grp.add(rm); }

    /* 이름표 스프라이트 */
    try {
      var lab = makeLabelSprite(t.name || '물건', t.heightM);
      lab.position.set(0, t.heightM + 7, 0);
      grp.add(lab); S.label = lab;
    } catch (eL) { /* noop */ }

    S.heroGroup = grp;
    S.scene.add(grp);
    S.hasHero = true;
    /* 대상 매스가 있으면 그 자리의 OSM 건물은 제외되므로, ctxGroup 은 나중에 만들어진다 */
  }

  function makeLabelSprite(text, h) {
    var T = S.T;
    var txt = String(text || ''); if (txt.length > 22) txt = txt.slice(0, 21) + '…';
    var fs = 40, pad = 22;
    var cv = mkCanvas(1024, 96), c = cv.getContext('2d');
    c.font = '800 ' + fs + 'px "Pretendard","Noto Sans KR","Malgun Gothic",sans-serif';
    var tw = Math.min(960, Math.ceil(c.measureText(txt).width));
    cv.width = tw + pad * 2 + 40; cv.height = fs + pad * 2 - 8;
    c = cv.getContext('2d');
    c.font = '800 ' + fs + 'px "Pretendard","Noto Sans KR","Malgun Gothic",sans-serif';
    var w = cv.width, hh = cv.height, r = 22;
    c.fillStyle = 'rgba(11,39,70,.86)';
    c.beginPath(); c.moveTo(r, 0); c.lineTo(w - r, 0); c.quadraticCurveTo(w, 0, w, r); c.lineTo(w, hh - r); c.quadraticCurveTo(w, hh, w - r, hh); c.lineTo(r, hh); c.quadraticCurveTo(0, hh, 0, hh - r); c.lineTo(0, r); c.quadraticCurveTo(0, 0, r, 0); c.fill();
    c.fillStyle = '#e8b25a'; c.beginPath(); c.arc(pad + 8, hh / 2, 9, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff'; c.textBaseline = 'middle'; c.fillText(txt, pad + 28, hh / 2 + 3);
    var tex = new T.CanvasTexture(cv); tex.minFilter = T.LinearFilter;
    var mat = new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
    var sp = new T.Sprite(mat);
    var scale = 0.05;
    sp.scale.set(cv.width * scale, cv.height * scale, 1);
    sp.renderOrder = 50;
    return sp;
  }

  /* 주변 건물·도로·녹지·수면 구성 */
  function buildSurroundings(ctx) {
    if (!S.scene || !ctx) return;
    if (S.ctxGroup) { try { S.scene.remove(S.ctxGroup); } catch (e) { } S.ctxGroup = null; }
    var T = S.T, grp = new T.Group(); grp.name = 'context';
    var osmAcc = new GeoAcc(), roofAcc = new GeoAcc(), roadAcc = new GeoAcc(), greenAcc = new GeoAcc(), waterAcc = new GeoAcc();
    var nb = 0, nr = 0, ng = 0, nw = 0;
    ctx.buildings.forEach(function (b) {
      if (S.tgt.excl > 0) {
        var c = ringCentroid(b.ring);
        if (Math.sqrt(c[0] * c[0] + c[1] * c[1]) < S.tgt.excl) return;
      }
      addRingWalls(osmAcc, b.ring, b.min || 0, b.h, OSM_TILE, OSM_TILE, b.col);
      addCap(roofAcc, b.ring, b.h, [b.col[0] * 0.80, b.col[1] * 0.82, b.col[2] * 0.85]);
      nb++;
    });
    ctx.roads.forEach(function (r) { addRibbon(roadAcc, r.pts, r.w, r.y, r.col); nr++; });
    ctx.greens.forEach(function (g) { addFlatPoly(greenAcc, g.ring, 0.02, g.col); ng++; });
    ctx.waters.forEach(function (w) { addFlatPoly(waterAcc, w, 0.025, [0.40, 0.62, 0.80]); nw++; });
    var meshes = [
      ['osm', osmAcc.mesh(getMat('osm'))], ['roof', roofAcc.mesh(getRoofMat())],
      ['road', roadAcc.mesh(getFlatMat('road'))], ['green', greenAcc.mesh(getFlatMat('green'))], ['water', waterAcc.mesh(getFlatMat('water'))]
    ];
    meshes.forEach(function (p) {
      if (!p[1]) return;
      p[1].name = 'ctx-' + p[0];
      if (p[0] === 'osm' || p[0] === 'roof') { p[1].castShadow = true; p[1].receiveShadow = true; }
      else p[1].receiveShadow = true;
      grp.add(p[1]);
    });
    S.ctxGroup = grp; S.scene.add(grp);
    /* 위성지도가 켜져 있으면 새로 그린 벡터 바닥(도로·녹지·수면)은 숨긴 채로 둡니다 */
    if (S.sat && S.sat.on) grp.children.forEach(function (ch) { if (ch.name === 'ctx-road' || ch.name === 'ctx-green' || ch.name === 'ctx-water') ch.visible = false; });
    S.nBuildings = nb; S.nRoads = nr; S.nGreen = ng; S.nWater = nw;
    try { if (S.renderer && S.renderer.shadowMap) S.renderer.shadowMap.needsUpdate = true; } catch (eS) { }
  }

  /* ───────────────────────────── 조명 적용 ───────────────────────────── */
  function setTod(tod, silent) {
    if (!TOD[tod]) tod = 'day';
    S.tod = tod;
    var cfg = TOD[tod];
    if (S.ov) {
      Array.prototype.forEach.call(S.ov.querySelectorAll('.db3e-tod button'), function (b) {
        var on = b.getAttribute('data-tod') === tod;
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
      });
    }
    if (S.fallback) { draw2D(); return; }
    if (!S.scene) return;
    var T = S.T;
    /* 하늘 */
    var su = S.skyUni;
    if (su) {
      su.cTop.value.setHex(cfg.skyTop); su.cHor.value.setHex(cfg.skyHor); su.cGnd.value.setHex(cfg.skyGnd);
      su.cSun.value.setHex(cfg.sunCol); su.sunAmt.value = cfg.sunAmt; su.starAmt.value = cfg.star;
      S.sunDirV.set(cfg.sunDir[0], cfg.sunDir[1], cfg.sunDir[2]).normalize();
      su.sunDir.value.copy(S.sunDirV);
    }
    /* 태양·하늘빛 */
    if (S.sun) {
      S.sun.color.setHex(cfg.sunColor); S.sun.intensity = cfg.sunInt;
      S.sun.position.set(S.sunDirV.x * 820, S.sunDirV.y * 820 + 10, S.sunDirV.z * 820);
      S.sun.target.position.set(0, 0, 0);
    }
    if (S.hemi) { S.hemi.color.setHex(cfg.hemiSky); S.hemi.groundColor.setHex(cfg.hemiGnd); S.hemi.intensity = cfg.hemiInt; }
    if (S.fill) { S.fill.color.setHex(cfg.fillColor); S.fill.intensity = cfg.fillInt; S.fill.position.set(-S.sunDirV.x * 500, 220, -S.sunDirV.z * 500); }
    if (S.scene.fog) {
      /* 큰 물건은 카메라가 멀리 물러나므로 안개 시작·끝도 그만큼 늦춥니다 (뿌연 화면 방지) */
      var fk = clamp(fitDistance() / 230, 0.9, 4.2);
      S.scene.fog.color.setHex(cfg.fog); S.scene.fog.near = cfg.fogNear * fk; S.scene.fog.far = cfg.fogFar * fk * 1.15;
    }
    if (S.groundMat) S.groundMat.color.setHex(cfg.ground != null ? cfg.ground : 0x8d959e);
    if (S.renderer) { try { S.renderer.toneMappingExposure = cfg.exposure; } catch (e0) { } }
    /* 환경맵 */
    var rt = ensureEnv(tod);
    if (rt) S.scene.environment = rt.texture;
    /* 창문 불빛 */
    Object.keys(S.mats).forEach(function (k) {
      var m = S.mats[k];
      if (!m || !m.emissiveMap) return;
      var mul = KIND_MUL[k]; if (mul == null) mul = 1;
      m.emissiveIntensity = cfg.win * mul;
    });
    if (S.renderer && S.renderer.shadowMap) S.renderer.shadowMap.needsUpdate = true;
  }

  /* ───────────────────────────── 카메라 ───────────────────────────── */
  function fitDistance() {
    var t = S.tgt || {};
    var h = t.heightM || 30, w = Math.max(t.footW || 0, t.footD || 0, 30);
    var d = Math.max(h * 2.5, w * 3.3, 95);
    /* 세로 화면(모바일)은 가로 화각이 좀으므로 그만틈 물러서서 전체가 들어오게 합니다 */
    var aspect = (S.camera && S.camera.aspect) ? S.camera.aspect : 1.6;
    if (aspect < 0.95) d *= Math.min(2.1, Math.sqrt(0.95 / Math.max(0.3, aspect)));
    return clamp(d, 80, 900);
  }
  function targetPoint() {
    var t = S.tgt || {}; var h = t.heightM || 30;
    return [0, clamp(h * 0.42, 6, 95), 0];
  }
  function camPosFor(viewName, dist) {
    var v = VIEWS[viewName] || VIEWS.iso;
    var a = v.az * Math.PI / 180, e = v.el * Math.PI / 180;
    var tg = targetPoint();
    return [tg[0] + Math.sin(a) * Math.cos(e) * dist, tg[1] + Math.sin(e) * dist, tg[2] - Math.cos(a) * Math.cos(e) * dist];
  }
  function setView(name, instant) {
    if (!VIEWS[name]) name = 'iso';
    S.view = name;
    if (S.ov) {
      Array.prototype.forEach.call(S.ov.querySelectorAll('.db3e-views button[data-view]'), function (b) {
        b.classList.toggle('on', b.getAttribute('data-view') === name);
      });
    }
    if (S.fallback) { draw2D(); return; }
    if (!S.camera || !S.controls) return;
    var dist = fitDistance();
    if (name === 'top') dist *= 1.08;
    var to = camPosFor(name, dist), tg = targetPoint();
    if (instant) {
      S.camera.position.set(to[0], to[1], to[2]);
      S.controls.target.set(tg[0], tg[1], tg[2]);
      S.controls.update(); S.tween = null;
      return;
    }
    S.tween = { t0: nowMs(), dur: 760, fromPos: S.camera.position.clone(), toPos: new (S.T.Vector3)(to[0], to[1], to[2]), fromTgt: S.controls.target.clone(), toTgt: new (S.T.Vector3)(tg[0], tg[1], tg[2]) };
  }
  function nowMs() { try { return (window.performance && performance.now) ? performance.now() : Date.now(); } catch (e) { return Date.now(); } }
  function ez(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function zoomBy(f) {
    if (S.fallback) return;
    if (!S.camera || !S.controls) return;
    var tg = S.controls.target, pos = S.camera.position;
    var dx = pos.x - tg.x, dy = pos.y - tg.y, dz = pos.z - tg.z;
    var d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    var nd = clamp(d * f, S.controls.minDistance, S.controls.maxDistance);
    var k = nd / d;
    pos.set(tg.x + dx * k, tg.y + dy * k, tg.z + dz * k);
    S.tween = null;
  }
  function spinBy(deg) {
    if (S.fallback) { S.view = 'iso'; S._spin = (S._spin || 0) + deg; draw2D(); return; }
    if (!S.camera || !S.controls) return;
    var tg = S.controls.target, pos = S.camera.position;
    var dx = pos.x - tg.x, dz = pos.z - tg.z;
    var r = Math.sqrt(dx * dx + dz * dz), ang = Math.atan2(dx, -dz) + deg * Math.PI / 180;
    pos.x = tg.x + Math.sin(ang) * r; pos.z = tg.z - Math.cos(ang) * r;
    S.tween = null;
  }

  function updateCompass() {
    if (!S.compassNeedle || !S.camera || !S.controls) return;
    var tg = S.controls.target, p = S.camera.position;
    var az = Math.atan2(p.x - tg.x, -(p.z - tg.z)) * 180 / Math.PI;
    if (S.lastAz != null && Math.abs(S.lastAz - az) < 0.2) return;
    S.lastAz = az;
    S.compassNeedle.style.transform = 'rotate(' + (180 - az).toFixed(1) + 'deg)';
  }

  function loop() {
    if (!S.ov || S.fallback) return;
    S.raf = requestAnimationFrame(loop);
    var T = S.T;
    if (S.tween) {
      var k = clamp((nowMs() - S.tween.t0) / S.tween.dur, 0, 1), e = ez(k);
      S.camera.position.lerpVectors(S.tween.fromPos, S.tween.toPos, e);
      S.controls.target.lerpVectors(S.tween.fromTgt, S.tween.toTgt, e);
      if (k >= 1) S.tween = null;
    }
    try { S.controls.update(); } catch (e) { }
    try { S.renderer.render(S.scene, S.camera); } catch (e2) { }
    updateCompass();
    try { if (S.sat.on && S.sat.loaded) maybeReplanSat(); } catch (eSatR) { }
  }

  /* ───────────────────────────── 2D Canvas 폴백 ───────────────────────────── */
  function switchToFallback(reason) {
    if (S.fallback) return;
    S.fallback = true; S.fallbackReason = String(reason || 'WebGL을 사용할 수 없습니다');
    if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
    S.sat.token++; S.sat.on = false; S.sat.loading = false;
    try { clearTimeout(S.sat.timer); } catch (eSat) { }
    S.sat.group = null;
    try { if (S.controls) S.controls.dispose(); } catch (e) { }
    try { if (S.renderer) S.renderer.dispose(); } catch (e2) { }
    if (S.host) S.host.innerHTML = '';
    S.renderer = null; S.scene = null; S.camera = null; S.controls = null;
    S.canvas2d = document.createElement('canvas'); S.canvas2d.className = 'db3e-2d';
    S.canvas2d.setAttribute('aria-label', '3D 입체 보기 (2D 대체 표시)');
    S.host.appendChild(S.canvas2d);
    setFbMsg('2D 입체도로 표시 — ' + S.fallbackReason);
    setLoading(false);
    draw2D();
  }
  function boxPrisms(t) {
    /* 2D 폴백용 박스 목록: {ring, y0, y1, colTop, colSide, hero:bool} */
    var list = [];
    if (t.bands && t.bands.length) {
      t.bands.forEach(function (b) {
        var kind = b.kind || 'glass';
        var base = kind === 'glass' ? [0.42, 0.58, 0.76] : kind === 'podium' ? [0.30, 0.42, 0.55] : kind === 'mech' ? [0.50, 0.54, 0.60] : kind === 'logistics' ? [0.72, 0.76, 0.80] : kind === 'datacenter' ? [0.68, 0.71, 0.75] : kind === 'hotel' ? [0.76, 0.70, 0.60] : kind === 'retail' ? [0.70, 0.66, 0.58] : kind === 'resid' ? [0.78, 0.75, 0.70] : [0.55, 0.65, 0.78];
        list.push({ ring: b.poly, y0: b.y0, y1: b.y1, col: base, hero: true });
      });
    }
    if (S.ctx) {
      S.ctx.buildings.forEach(function (b) {
        if (t.excl > 0) {
          var c = ringCentroid(b.ring);
          if (Math.sqrt(c[0] * c[0] + c[1] * c[1]) < t.excl) return;
        }
        list.push({ ring: b.ring, y0: b.min || 0, y1: b.h, col: [b.col[0] * 0.82, b.col[1] * 0.86, b.col[2] * 0.92], hero: false });
      });
    }
    return list;
  }
  function draw2D() {
    if (!S.canvas2d || !S.host) return;
    var t = S.tgt || {};
    var W = S.host.clientWidth || 800, H = S.host.clientHeight || 600;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    S.canvas2d.width = Math.round(W * dpr); S.canvas2d.height = Math.round(H * dpr);
    var c = S.canvas2d.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    var tod = S.tod, P = {
      day: { bgTop: '#dce9f6', bgBot: '#f4f7fa', ground: '#cfd6dc', ground2: '#c3ccd4', heroTop: [0.80, 0.87, 0.94], line: 'rgba(255,255,255,.25)' },
      dusk: { bgTop: '#2f2a5c', bgBot: '#f2a273', ground: '#6c5a60', ground2: '#5a4a52', heroTop: [0.95, 0.78, 0.62], line: 'rgba(255,220,180,.22)' },
      night: { bgTop: '#050a17', bgBot: '#16264a', ground: '#111a2b', ground2: '#0d1522', heroTop: [0.30, 0.40, 0.56], line: 'rgba(150,190,255,.18)' }
    }[tod] || {};
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, P.bgTop); g.addColorStop(0.62, P.bgBot); g.addColorStop(0.63, P.ground); g.addColorStop(1, P.ground2);
    c.fillStyle = g; c.fillRect(0, 0, W, H);

    var v = VIEWS[S.view] || VIEWS.iso;
    var az = v.az * Math.PI / 180, el = v.el * Math.PI / 180;
    if (S.view !== 'top' && S._spin) az += S._spin * Math.PI / 180;
    var dx = Math.sin(az) * Math.cos(el), dy = Math.sin(el), dz = -Math.cos(az) * Math.cos(el);
    var rx = -Math.cos(az), rz = -Math.sin(az);
    var ux = -Math.sin(az) * Math.sin(el), uy = Math.cos(el), uz = Math.cos(az) * Math.sin(el);
    var hM = Math.max(t.heightM || 30, 20);
    /* 화면에는 대상 주변 약 300m가 들어오게 맞춥니다 (대상 매스는 중심에 작게라도 보이게) */
    var spanR = 300;
    var scale = Math.min(W / (spanR * 2.05), H / (spanR * 1.18));
    var cx = W / 2, cy = H * 0.60;
    function pr(x, y, z) {
      var X = x * rx + z * rz;          /* right */
      var Y = x * ux + y * uy + z * uz; /* up */
      var D = x * dx + y * dy + z * dz; /* depth */
      return [cx + X * scale, cy - Y * scale, D];
    }
    /* 도로·녹지 (가장 아래) */
    if (S.ctx) {
      c.lineCap = 'round'; c.lineJoin = 'round';
      S.ctx.greens.forEach(function (gr) {
        c.beginPath();
        gr.ring.forEach(function (p, i) { var q = pr(p[0], 0, p[1]); if (i === 0) c.moveTo(q[0], q[1]); else c.lineTo(q[0], q[1]); });
        c.closePath();
        c.fillStyle = tod === 'night' ? 'rgba(24,52,42,.85)' : (tod === 'dusk' ? 'rgba(86,104,72,.86)' : 'rgba(' + Math.round(gr.col[0] * 255) + ',' + Math.round(gr.col[1] * 255) + ',' + Math.round(gr.col[2] * 255) + ',.92)');
        c.fill();
      });
      S.ctx.waters.forEach(function (wr) {
        c.beginPath();
        wr.forEach(function (p, i) { var q = pr(p[0], 0, p[1]); if (i === 0) c.moveTo(q[0], q[1]); else c.lineTo(q[0], q[1]); });
        c.closePath(); c.fillStyle = tod === 'night' ? '#16294a' : (tod === 'dusk' ? '#b98a7a' : '#8db9dc'); c.fill();
      });
      S.ctx.roads.forEach(function (rd) {
        var col = rd.col, k = tod === 'night' ? 0.28 : (tod === 'dusk' ? 0.72 : 1.0);
        c.strokeStyle = 'rgba(' + Math.round(col[0] * k * 255) + ',' + Math.round(col[1] * k * 255) + ',' + Math.round(col[2] * k * 255) + ',.95)';
        c.lineWidth = Math.max(1, rd.w * 0.55 * scale);
        c.beginPath();
        rd.pts.forEach(function (p, i) { var q = pr(p[0], 0, p[1]); if (i === 0) c.moveTo(q[0], q[1]); else c.lineTo(q[0], q[1]); });
        c.stroke();
      });
    }
    /* 건물 프리즘 — 뒤(작은 depth)부터 */
    var list = boxPrisms(t);
    list.forEach(function (b) {
      var cen = ringCentroid(b.ring);
      b._d = cen[0] * dx + cen[1] * dz;
    });
    list.sort(function (a, b) { return (a._d - b._d) || (a.y1 - b.y1) || (a.y0 - b.y0); });
    var winMul = tod === 'night' ? 1.0 : (tod === 'dusk' ? 0.55 : 0.0);
    list.forEach(function (b) {
      var rnd = rndGen(Math.round((b._d + 9000) * 13 + b.ring.length * 7));
      var ring = b.ring, n = ring.length;
      var cen = ringCentroid(ring);
      /* 옆면: 카메라를 향하는 변만 */
      var hx = dx, hz = dz; /* 수평 카메라 방향 */
      for (var i = 0; i < n; i++) {
        var p = ring[i], q = ring[(i + 1) % n];
        var ex = q[0] - p[0], ez2 = q[1] - p[1];
        var nx = -ez2, nz = ex; /* 법선 */
        var mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        if (nx * (mid[0] - cen[0]) + nz * (mid[1] - cen[1]) < 0) { nx = -nx; nz = -nz; }
        var face = nx * hx + nz * hz;
        if (face <= 0.02) continue;
        var a = pr(p[0], b.y0, p[1]), bb = pr(q[0], b.y0, q[1]), cc = pr(q[0], b.y1, q[1]), dd = pr(p[0], b.y1, p[1]);
        var lum = 0.52 + 0.34 * face;
        if (tod === 'dusk') lum *= 0.95;
        var rr = Math.round(clamp(b.col[0] * lum * 255, 0, 255)), gg = Math.round(clamp(b.col[1] * lum * 255, 0, 255)), bl = Math.round(clamp(b.col[2] * lum * 255, 0, 255));
        c.fillStyle = 'rgb(' + rr + ',' + gg + ',' + bl + ')';
        c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(bb[0], bb[1]); c.lineTo(cc[0], cc[1]); c.lineTo(dd[0], dd[1]); c.closePath(); c.fill();
        /* 창문 점등 (야간·노을) */
        if (winMul > 0 && (b.hero || b.y1 > 10)) {
          var floors = Math.max(1, Math.round(b.y1 / (b.hero ? 4 : 3.5)));
          var cols = Math.max(1, Math.round(Math.sqrt(ex * ex + ez2 * ez2) / (b.hero ? 3.6 : 4.2)));
          if (floors <= 60 && cols <= 60) {
            for (var fr = 0; fr < floors; fr++) for (var cl = 0; cl < cols; cl++) {
              if (rnd() > (b.hero ? 0.42 : 0.30) * winMul + 0.08) continue;
              var t0 = (cl + 0.25) / cols, t1 = (cl + 0.75) / cols;
              var v0 = (fr + 0.30) / floors, v1 = (fr + 0.78) / floors;
              function pt(tv, vv2) {
                var X = p[0] + (q[0] - p[0]) * tv, Z = p[1] + (q[1] - p[1]) * tv, Y = b.y0 + (b.y1 - b.y0) * vv2;
                return pr(X, Y, Z);
              }
              var w1 = pt(t0, v0), w2 = pt(t1, v0), w3 = pt(t1, v1), w4 = pt(t0, v1);
              c.fillStyle = rnd() < 0.8 ? 'rgba(255,214,140,' + (0.55 * winMul + 0.25).toFixed(2) + ')' : 'rgba(190,220,255,' + (0.5 * winMul + 0.2).toFixed(2) + ')';
              c.beginPath(); c.moveTo(w1[0], w1[1]); c.lineTo(w2[0], w2[1]); c.lineTo(w3[0], w3[1]); c.lineTo(w4[0], w4[1]); c.closePath(); c.fill();
            }
          }
        }
      }
      /* 윗면 */
      c.beginPath();
      for (var k = 0; k < n; k++) { var q2 = pr(ring[k][0], b.y1, ring[k][1]); if (k === 0) c.moveTo(q2[0], q2[1]); else c.lineTo(q2[0], q2[1]); }
      c.closePath();
      var topK = tod === 'night' ? 0.42 : (tod === 'dusk' ? 0.82 : 0.95);
      c.fillStyle = 'rgb(' + Math.round(clamp((b.hero ? P.heroTop[0] : b.col[0] * 1.05) * topK * 255, 0, 255)) + ',' + Math.round(clamp((b.hero ? P.heroTop[1] : b.col[1] * 1.05) * topK * 255, 0, 255)) + ',' + Math.round(clamp((b.hero ? P.heroTop[2] : b.col[2] * 1.05) * topK * 255, 0, 255)) + ')';
      c.fill();
      c.strokeStyle = P.line; c.lineWidth = 0.7; c.stroke();
    });
  }

  /* ───────────────────────────── 타일 로딩 ───────────────────────────── */
  function tileTemplate() {
    if (S.tpl && (Date.now() - S.tplAt) < 3600000) return Promise.resolve(S.tpl);
    try {
      var cached = JSON.parse(sessionStorage.getItem('db3e:tpl') || 'null');
      if (cached && cached.url && (Date.now() - cached.t) < 43200000) { S.tpl = cached.url; S.tplAt = cached.t; return Promise.resolve(S.tpl); }
    } catch (e0) { }
    return fetch(TILEJSON_URL, { cache: 'force-cache' }).then(function (r) {
      if (!r.ok) throw new Error('tilejson ' + r.status);
      return r.json();
    }).then(function (j) {
      var u = (j && j.tiles && j.tiles[0]) || TILE_FALLBACK;
      S.tpl = u; S.tplAt = Date.now();
      try { sessionStorage.setItem('db3e:tpl', JSON.stringify({ url: u, t: S.tplAt })); } catch (e1) { }
      return u;
    }).catch(function () { S.tpl = TILE_FALLBACK; S.tplAt = Date.now(); return TILE_FALLBACK; });
  }

  function loadContext(t) {
    var seq = ++S.loadSeq;
    var n = Math.pow(2, TILE_Z);
    var xf = (t.lng + 180) / 360 * n, yf = lat2y(t.lat, TILE_Z);
    var x = Math.floor(xf), y = Math.floor(yf);
    var xs = [x], ys = [y];
    if (xf - x < 0.34) xs.push(x - 1); else if (xf - x > 0.66) xs.push(x + 1);
    if (yf - y < 0.34) ys.push(y - 1); else if (yf - y > 0.66) ys.push(y + 1);
    var cells = [];
    xs.forEach(function (xx) { ys.forEach(function (yy) { cells.push({ x: xx, y: yy }); }); });
    tileTemplate().then(function (tpl) {
      return Promise.all(cells.map(function (c) {
        var u = tpl.replace('{z}', TILE_Z).replace('{x}', c.x).replace('{y}', c.y);
        return fetch(u).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
          .then(function (ab) { return { x: c.x, y: c.y, buf: ab }; })
          .catch(function () { return { x: c.x, y: c.y, buf: null }; });
      }));
    }).then(function (tiles) {
      if (seq !== S.loadSeq || !S.ov) return;
      var okAny = tiles.some(function (tl) { return tl.buf && tl.buf.byteLength > 0; });
      if (!okAny) throw new Error('주변 지도 타일이 비어 있습니다');
      var ctx = parseTiles(tiles, TILE_Z, t);
      S.ctx = ctx;
      setLoading(false);
      if (S.fallback) { draw2D(); return; }
      buildSurroundings(ctx);
    }).catch(function (e) {
      if (seq !== S.loadSeq || !S.ov) return;
      setLoading(false);
      setNote('주변 건물·도로를 불러오지 못해 대상 매스만 표시합니다 — ' + String((e && e.message) || e).slice(0, 80));
      if (S.fallback) draw2D();
    });
  }

  /* ══════════════════════════════════════════════════════════════════════
     🛰️ 브이월드(VWorld) 위성지도 바닥 레이어 — 2027-01-02
     ----------------------------------------------------------------------
     · 인증키: config.js 의 window.NAI_MAP_CONFIG.VWORLD_KEY / VWORLD_DOMAIN 를
       그대로 읽습니다 (키 원문은 이 파일에 적지 않습니다 — 딜브릿지 도메인 제한 키).
     · 엔드포인트: VWorld WMTS 1.0.0
         https://api.vworld.kr/req/wmts/1.0.0/{key}/{layer}/{z}/{y}/{x}.{ext}
       Hybrid(영상+라벨) → Satellite(영상) 순서로 첫 타일을 탐사해 되는 소스만 씁니다.
     · 바닥: 대상 주변을 덮는 타일을 3D 지면에 깝니다(태양·그림자·안개·조명 영향 받음).
       위성지도가 켜지면 기본 지면·도로·녹지·수면 벡터 레이어는 숨깁니다.
     · 폴백: 키 없음 / 네트워크·CORS 오류 / 타일 타임아웃 / 전 타일 실패 →
       자동으로 기본 지형으로 되돌리고 안내(토스트·노트)만 남깁니다. 검은 화면 없음.
     ══════════════════════════════════════════════════════════════════════ */
  var SAT_LAYERS = [
    { layer: 'Hybrid', ext: 'png' }, { layer: 'Hybrid', ext: 'jpg' },
    { layer: 'Satellite', ext: 'jpeg' }, { layer: 'Satellite', ext: 'jpg' }
  ];
  function vwCfg() {
    var C = window.NAI_MAP_CONFIG || {};
    return { key: String(C.VWORLD_KEY || '').trim(), domain: String(C.VWORLD_DOMAIN || 'dealbridge.co.kr').trim() };
  }
  function latFromTileY(ty, n) { var s = Math.PI * (1 - 2 * ty / n); return Math.atan(Math.sinh(s)) * 180 / Math.PI; }
  function satUrl(key, layer, ext, z, x, y) {
    return 'https://api.vworld.kr/req/wmts/1.0.0/' + encodeURIComponent(key) + '/' + layer + '/' + z + '/' + y + '/' + x + '.' + ext;
  }
  function loadImg(url, ms) {
    return new Promise(function (resolve) {
      var img = new Image(), done = false;
      img.crossOrigin = 'anonymous';
      var t = setTimeout(function () { if (done) return; done = true; try { img.src = ''; } catch (e) { } resolve(null); }, ms || 9000);
      img.onload = function () { if (done) return; done = true; clearTimeout(t); resolve(img && img.width ? img : null); };
      img.onerror = function () { if (done) return; done = true; clearTimeout(t); resolve(null); };
      try { img.src = url; } catch (e) { clearTimeout(t); if (!done) { done = true; resolve(null); } }
    });
  }
  function satPlan(tgt, dist) {
    var latR = tgt.lat * Math.PI / 180;
    var R = clamp(dist * 1.8, 230, 780);
    var z = 18;
    while (z > 13) { var span = 256 * 156543.03392 * Math.cos(latR) / Math.pow(2, z); if (Math.ceil(2 * R / span) <= 6) break; z--; }
    var dLat = R / 110540, dLng = R / (111320 * Math.max(0.2, Math.cos(latR)));
    var n = Math.pow(2, z);
    var x0 = Math.floor((tgt.lng - dLng + 180) / 360 * n), x1 = Math.floor((tgt.lng + dLng + 180) / 360 * n);
    var y0 = Math.floor(lat2y(tgt.lat + dLat, z)), y1 = Math.floor(lat2y(tgt.lat - dLat, z));
    var mLng = M_PER_LNG * Math.cos(latR), mLat = M_PER_LAT;
    var tiles = [];
    for (var tx = x0; tx <= x1; tx++) for (var ty = y0; ty <= y1; ty++) {
      var lon0 = tx / n * 360 - 180, lon1 = (tx + 1) / n * 360 - 180;
      var latN = latFromTileY(ty, n), latS = latFromTileY(ty + 1, n);
      tiles.push({
        x: tx, y: ty,
        cx: ((lon0 + lon1) / 2 - tgt.lng) * mLng, cz: -(((latN + latS) / 2) - tgt.lat) * mLat,
        w: (lon1 - lon0) * mLng * 1.004, h: (latN - latS) * mLat * 1.004
      });
    }
    return { z: z, tiles: tiles, R: R };
  }
  function updateSatBtn() {
    if (!S.satBtn) return;
    var b = S.satBtn;
    b.classList.toggle('on', !!S.sat.on);
    b.classList.toggle('busy', !!S.sat.loading);
    b.setAttribute('aria-pressed', String(!!S.sat.on));
    b.textContent = S.sat.loading ? '🛰️ 위성 불러오는 중…' : (S.sat.on ? '🛰️ 위성지도 ON' : '🛰️ 위성지도');
  }
  function setSatNote(msg) { if (S.noteEl) S.noteEl.textContent = (msg || S.noteBase); }
  function killSatGroup(g) {
    if (!g) return;
    if (S.scene) { try { S.scene.remove(g); } catch (e2) { } }
    g.traverse(function (o) {
      if (o.geometry) { try { o.geometry.dispose(); } catch (eg) { } }
      if (o.material) { try { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } catch (em) { } }
    });
  }
  function clearSat() {
    try { clearTimeout(S.sat.timer); } catch (e) { }
    killSatGroup(S.sat.group);
    killSatGroup(S.sat.prevGroup);
    S.sat.prevGroup = null;
    S.sat.group = null; S.sat.loaded = 0; S.sat.failed = 0; S.sat.tiles = 0;
  }
  function setGroundVisible(on) {
    if (!S.scene) return;
    S.scene.traverse(function (o) { if (o.name === 'ground') o.visible = on; });
    if (S.ctxGroup) S.ctxGroup.children.forEach(function (ch) {
      if (ch.name === 'ctx-road' || ch.name === 'ctx-green' || ch.name === 'ctx-water') ch.visible = on;
    });
  }
  function satFail(msg) {
    var sat = S.sat;
    if (!sat.on && !sat.loading) return;
    sat.token++;
    sat.on = false; sat.loading = false;
    clearSat(); setGroundVisible(true); updateSatBtn(); setSatNote('');
    toast('브이월드 위성지도를 불러오지 못해 기본 지형으로 표시합니다 — ' + (msg || '오류'), true);
  }
  function buildSat(plan, C, src, centerImg, centerTile, tok) {
    var T = S.T, sat = S.sat;
    /* 다시 계획할 때(확대/축소)는 새 타일이 다 올 때까지 기존 위성 타일을 그대로 두고,
       새 그룹을 살짝 위(y +0.0015)에 겹쳐 그려 빈 바닥이 번쩍이지 않게 합니다. */
    var oldG = sat.group;
    sat.prevGroup = oldG || null;
    sat.group = null;
    var grp = new T.Group(); grp.name = 'satellite';
    if (oldG) grp.position.y = 0.0015;
    sat.group = grp;
    S.scene.add(grp);
    setGroundVisible(false);
    var pending = plan.tiles.length;
    function finish() {
      if (tok !== sat.token || !sat.on) return;
      sat.loading = false;
      try { clearTimeout(sat.timer); } catch (e) { }
      updateSatBtn();
      if (!sat.loaded) { satFail('타일을 받지 못했습니다'); return; }
      if (sat.prevGroup) { killSatGroup(sat.prevGroup); sat.prevGroup = null; }
      grp.position.y = 0;
      setSatNote('바닥: 브이월드 위성지도(' + (src.layer === 'Hybrid' ? '영상·라벨' : '영상') + ') © VWorld(국토교통부) · 대상 매스는 물건 스펙(연면적·층수·층고) 기반 추정 — 실제 설계 도면이 아닙니다.' + (sat.failed ? ' · 일부 타일 누락 ' + sat.failed + '장' : ''));
      try { if (S.renderer && S.renderer.shadowMap) S.renderer.shadowMap.needsUpdate = true; } catch (eS) { }
    }
    plan.tiles.forEach(function (t) {
      var p = (t === centerTile) ? Promise.resolve(centerImg) : loadImg(satUrl(C.key, src.layer, src.ext, plan.z, t.x, t.y), 11000);
      p.then(function (img) {
        if (tok !== sat.token || !sat.on) return;
        if (!img) { sat.failed++; pending--; if (pending <= 0) finish(); return; }
        try {
          var tex = new T.Texture(img);
          tex.needsUpdate = true;
          try { tex.encoding = T.sRGBEncoding; } catch (e3) { }
          tex.minFilter = T.LinearMipmapLinearFilter; tex.magFilter = T.LinearFilter;
          tex.anisotropy = 8;
          var mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.08 });
          var geo = new T.PlaneGeometry(t.w, t.h);
          var m = new T.Mesh(geo, mat);
          m.rotation.x = -Math.PI / 2;
          m.position.set(t.cx, 0.04, t.cz);
          m.receiveShadow = true;
          grp.add(m);
          sat.loaded++;
        } catch (e4) { sat.failed++; }
        pending--; if (pending <= 0) finish();
      });
    });
  }
  function setSatellite(on, auto) {
    if (!S.ov) return;
    var sat = S.sat;
    if (!on) {
      /* 사용자가 토글을 끄면 같은 3D 보기 안에서는 다시 자동으로 켜지 않습니다(기본 지형 복귀) */
      sat.want = false;
      if (S.fallback) return;
      sat.token++; sat.on = false; sat.loading = false;
      clearSat(); setGroundVisible(true); updateSatBtn(); setSatNote('');
      return;
    }
    if (S.fallback) { if (!auto) toast('2D 대체 표시 중에는 위성지도를 켤 수 없습니다.', true); return; }
    if (!S.renderer || !S.camera) return;
    sat.want = true;
    var tok = ++sat.token;
    var C = vwCfg();
    if (!C.key) {
      sat.on = false; sat.loading = false;
      toast('브이월드 인증키(VWORLD_KEY)가 설정되지 않아 위성지도를 표시할 수 없습니다 — 기본 지형으로 표시합니다.', true);
      updateSatBtn(); return;
    }
    sat.on = true; sat.loading = true; sat.source = '';
    sat.loaded = 0; sat.failed = 0;
    sat.planAt = nowMs(); sat.lastD = 0; sat.stillAt = 0;
    updateSatBtn();
    var dist = S.controls ? S.camera.position.distanceTo(S.controls.target) : fitDistance();
    sat.lastD = dist;
    var plan = satPlan(S.tgt, dist);
    sat.zoom = plan.z; sat.tiles = plan.tiles.length; sat.R = plan.R;
    var center = null, bestD = 1e18;
    plan.tiles.forEach(function (t) { var d = t.cx * t.cx + t.cz * t.cz; if (d < bestD) { bestD = d; center = t; } });
    var si = 0;
    function probe() {
      if (tok !== sat.token || !sat.on) return;
      if (si >= SAT_LAYERS.length) { satFail('타일 응답 없음'); return; }
      var s = SAT_LAYERS[si++];
      loadImg(satUrl(C.key, s.layer, s.ext, plan.z, center.x, center.y), 6000).then(function (img) {
        if (tok !== sat.token || !sat.on) return;
        if (!img) { probe(); return; }
        sat.source = s.layer + '/' + s.ext;
        sat.zoom = plan.z;
        buildSat(plan, C, s, img, center, tok);
      });
    }
    probe();
    try { clearTimeout(sat.timer); } catch (e0) { }
    sat.timer = setTimeout(function () {
      if (tok !== sat.token || !sat.on) return;
      if (!sat.loaded) satFail('응답 시간 초과');
    }, 11000);
  }

  /* 🛰️ 위성지도가 기본 ON 이므로 확대/축소로 보이는 범위가 달라지면 타일 계획을 다시 잡습니다.
     카메라가 멈춘 뒤(약 0.4초) 현재 시야 거리에 맞는 반경이 기존 계획과 22% 이상 다를 때만 —
     축소하면 넓게(낮은 줌), 확대하면 더 선명하게(높은 줌) 다시 받습니다. 실패하면 기존처럼 기본 지형 폴백. */
  function maybeReplanSat() {
    var sat = S.sat;
    if (!sat.on || sat.loading || !sat.loaded || !S.controls || !S.camera) return;
    var t = nowMs();
    var d = S.camera.position.distanceTo(S.controls.target);
    if (Math.abs(d - sat.lastD) > 1.5) { sat.lastD = d; sat.stillAt = t; }
    if (!sat.stillAt || t - sat.stillAt < 420 || sat.stillAt <= sat.planAt) return;
    var wantR = clamp(d * 1.8, 230, 780);
    if (!sat.R || Math.abs(wantR / sat.R - 1) < 0.22) return;
    setSatellite(true, true);
  }

  /* ───────────────────────────── 열기 / 닫기 ───────────────────────────── */
  function onKey(ev) {
    if (!ev || ev.key !== 'Escape') return;
    if ($('#' + OV_ID)) { ev.preventDefault(); ev.stopPropagation(); close(); }
  }
  function close() {
    S.loadSeq++;
    if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
    try { if (S.ro) S.ro.disconnect(); } catch (e) { }
    window.removeEventListener('resize', onResize);
    try { if (S.controls) S.controls.dispose(); } catch (e0) { }
    try { if (S.renderer) S.renderer.dispose(); } catch (e1) { }
    S.sat.token++; S.sat.on = false; S.sat.loading = false;
    try { clearTimeout(S.sat.timer); } catch (eSat) { }
    clearSat(); S.sat.source = ''; S.sat.zoom = 0; S.sat.R = 0; S.sat.planAt = 0; S.sat.lastD = 0; S.sat.stillAt = 0; S.sat.want = true; S.satBtn = null; S.noteBase = '';
    if (S.scene) { try { S.scene.traverse(function (o) { if (o.geometry) { try { o.geometry.dispose(); } catch (eg) { } } }); } catch (e2) { } }
    try { if (S.sky) S.sky.geometry.dispose(); } catch (e2b) { }
    Object.keys(S.mats).forEach(function (k) { try { S.mats[k].dispose(); } catch (e3) { } });
    Object.keys(S.texs).forEach(function (k) { try { S.texs[k].map.dispose(); S.texs[k].emis.dispose(); } catch (e4) { } });
    (S.envTex || []).forEach(function (rt) { try { rt.dispose(); } catch (e5) { } });
    try { if (S.pmrem) S.pmrem.dispose(); } catch (e6) { }
    if (S.ov && S.ov.parentNode) S.ov.parentNode.removeChild(S.ov);
    document.removeEventListener('keydown', S.onKey, true);
    S.ov = null; S.stage = null; S.host = null; S.tgt = null; S.T = null;
    S.renderer = null; S.scene = null; S.camera = null; S.controls = null; S.sky = null; S.skyUni = null;
    S.sun = null; S.hemi = null; S.fill = null; S.pmrem = null; S.envCache = {}; S.envTex = [];
    S.mats = {}; S.acc = {}; S.texs = {}; S.heroGroup = null; S.ctxGroup = null; S.label = null; S._heroAccs = null;
    S.ctx = null; S.groundMat = null; S.fallback = false; S.fallbackReason = ''; S.canvas2d = null; S.tween = null; S.lastAz = null;
    S.compassNeedle = null; S.nBuildings = 0; S.nRoads = 0; S.nGreen = 0; S.nWater = 0; S.hasHero = false; S._spin = 0;
  }

  function open(opts) {
    opts = opts || {};
    if (S.ov) close();
    var tgt = resolveTarget(opts);
    if (!tgt) { toast('3D로 볼 물건의 위치·규모 정보를 찾지 못했습니다.', true); return false; }
    var ov = buildOverlay(tgt);
    document.body.appendChild(ov);
    S.ov = ov; S.tgt = tgt; S.tod = 'day'; S.view = 'iso'; S.fallback = false; S._spin = 0;
    S.stage = $('.db3e-stage', ov); S.host = $('.db3e-host', ov);
    S.loadEl = $('.db3e-load', ov); S.loadTxt = $('.db3e-loadtx', ov); S.noteEl = $('.db3e-note', ov); S.fbMsg = $('.db3e-fbmsg', ov);
    S.compassNeedle = $('.db3e-compass .ndl', ov);
    S.noteBase = S.noteEl ? S.noteEl.textContent : '';
    S.satBtn = $('.db3e-satbtn', ov);
    /* 버튼 연결 */
    ov.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (!b) return;
      var tod = b.getAttribute('data-tod');
      if (tod) { setTod(tod); return; }
      var vw = b.getAttribute('data-view');
      if (vw) { setView(vw); return; }
      var act = b.getAttribute('data-act');
      if (act === 'close') { close(); return; }
      if (act === 'sat') { setSatellite(!S.sat.on); return; }
      if (act === 'zin') { zoomBy(0.8); return; }
      if (act === 'zout') { zoomBy(1.25); return; }
      if (act === 'spin-l') { spinBy(-35); return; }
      if (act === 'spin-r') { spinBy(35); return; }
    });
    S.onKey = onKey;
    document.addEventListener('keydown', onKey, true);
    setLoading(true, tgt.nomass ? '주변 건물·도로를 불러오는 중…' : '3D 장면을 준비하는 중…');
    var started = false;
    try {
      started = startWebGL();
    } catch (e) {
      started = false;
      try { console.warn('[NAI_DB3D] WebGL 시작 실패 — 2D 대체:', e && e.message || e); } catch (eL) { }
      switchToFallback((e && e.message) ? e.message : '3D 엔진을 시작하지 못했습니다');
    }
    loadContext(tgt);
    /* 🛰️ 위성지도 기본 ON (2027-01-02) — 3D 입체 보기에 들어오면 브이월드 위성 타일(Hybrid→Satellite)을 바로 시도합니다.
       키 없음·네트워크/CORS 오류·403·타임아웃이면 satFail 이 기본 지형으로 되돌리고 안내 토스트만 남깁니다. */
    if (started && S.satDefault) { try { setSatellite(true, true); } catch (eSat0) { /* noop */ } }
    return started;
  }

  window.NAI_DB3D = {
    open: open,
    close: close,
    setTod: function (n) { if (S.ov) setTod(n); },
    setView: function (n, instant) { if (S.ov) setView(n, instant); },
    state: function () {
      return {
        open: !!S.ov, tod: S.tod, view: S.view, fallback: !!S.fallback, fallbackReason: S.fallbackReason,
        ready: !!(S.ov && !S.loading), hasHero: !!S.hasHero, buildings: S.nBuildings, roads: S.nRoads, green: S.nGreen, water: S.nWater,
        name: S.tgt ? S.tgt.name : '', mode: S.tgt ? S.tgt.mode : '', nomass: S.tgt ? !!S.tgt.nomass : null,
        heightM: S.tgt ? S.tgt.heightM : 0, footW: S.tgt ? S.tgt.footW : 0, footD: S.tgt ? S.tgt.footD : 0,
        floors: S.tgt ? S.tgt.floors : 0, hasEnv: !!Object.keys(S.envCache).length,
        sat: { on: !!S.sat.on, loading: !!S.sat.loading, loaded: S.sat.loaded, failed: S.sat.failed, tiles: S.sat.tiles, source: S.sat.source, zoom: S.sat.zoom, R: Math.round(S.sat.R || 0), want: !!S.sat.want, defaultOn: !!S.satDefault },
        canvas: S.renderer ? { w: S.renderer.domElement.width, h: S.renderer.domElement.height } : null,
        cam: S.camera ? { x: Math.round(S.camera.position.x), y: Math.round(S.camera.position.y), z: Math.round(S.camera.position.z),
          fov: S.camera.fov, aspect: Math.round(S.camera.aspect * 100) / 100,
          dist: S.controls ? Math.round(S.camera.position.distanceTo(S.controls.target)) : null } : null
      };
    }
  };
})();
