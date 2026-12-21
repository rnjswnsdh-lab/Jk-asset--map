/* =============================================================================
   🏗️ 경·공매 물건 3D 입체 매스 — 외관 캐시(사전 생성) 로더 · 2026-12-21
   -----------------------------------------------------------------------------
   · 생성은 배치, 표시는 캐시.
     - 배치(tools/mass_appearance_build.py, 매일 밤 GitHub Actions)가 물건별
       외장 재질·매스 파라미터를 미리 계산해 data/mass_appearance.json 에 둡니다.
     - 사용자가 [🏗️ 3D 입체 보기] 를 누르면 이 스크립트가 캐시에서 O(1) 로 찾아
       바로 vworld3d.html 실사 매스 렌더러(P3V3.setMass)로 넘깁니다.
   · 분류 규칙은 tools/mass_material_rules.json(문서 docs/3d-mass-material-rules.md)과 같습니다.
       office 오피스 · retail 상가·근린 · warehouse 물류창고 · factory 공장·산업 · resid 주거 · mixed 기타(기본)
     캐시 항목 = [재질, 출처, 층수, 높이m, 풋프린트 한변m]
       출처 c = 법원경매 물건상세(물건의 표시) 수집분에서 구조·층수 추출
       출처 d = 대분류 기본 재질 (건축물대장 API 데이터 미수집 → 없는 값은 null, 지어내지 않음)
   · 사전 생성이 안 된 물건(캐시 miss)은 대분류 기본 재질로 즉시 표시한 뒤,
     다음 틱에서 물건상세 텍스트(auction_detail_index)로 배경 보정을 시도합니다.
   · 토지 물건(건물 없음)은 매스를 세우지 않습니다.
   ========================================================================== */
(function () {
  'use strict';

  var CACHE_URL = 'data/mass_appearance.json';
  var CACHE = null;         /* { items: {id: [m,src,f,h,foot]} } */
  var LOAD_PROMISE = null;
  var LOAD_STATE = { state: 'idle', ms: 0, count: 0, at: 0 };

  /* 재질 라벨 */
  var MAT_LABEL = { office: '오피스', retail: '상가·근린', warehouse: '물류창고', factory: '공장·산업', resid: '주거', mixed: '기타(기본)', land: '토지' };
  /* 규모 미확인 기본 매스(표시용 자리표시자 — 사실값 아님): [층수, 기준층고m, 풋프린트 한변m] */
  var DEFAULT_MASS = {
    office: [4, 4.0, 22], retail: [3, 3.8, 20], warehouse: [2, 6.2, 30],
    factory: [2, 6.5, 28], resid: [4, 3.0, 18], mixed: [3, 3.6, 20]
  };
  var FLOOR_H = { office: 4.0, retail: 3.8, warehouse: 6.2, factory: 6.5, resid: 3.0, mixed: 3.6 };
  var FLOOR_H_STRUCT = { '목조': 2.8, '조적': 3.0, '연와조': 3.0, '벽돌': 3.0, '판넬': 5.5, '경량철골': 5.5, '철골': 4.5, '철근콘크리트': 4.0, '프리캐스트': 4.0 };

  function now() { try { return performance.now(); } catch (e) { return Date.now(); } }
  function toast(msg, err) {
    if (window.naiToast) { try { window.naiToast(msg, !!err); return; } catch (e) { /* noop */ } }
    if (window.console) { try { console[err ? 'warn' : 'log'](msg); } catch (e2) { /* noop */ } }
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function rectPoly(cx, cz, w, d) {
    var hw = w / 2, hd = d / 2;
    return [[cx - hw, cz - hd], [cx + hw, cz - hd], [cx + hw, cz + hd], [cx - hw, cz + hd]];
  }
  function cut(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  /* ── 캐시 로드 (1회 · 지연 실행) ───────────────────────────────────── */
  function prefetch() {
    if (CACHE) return Promise.resolve(CACHE);
    if (LOAD_PROMISE) return LOAD_PROMISE;
    var t0 = now();
    LOAD_STATE.state = 'loading';
    LOAD_PROMISE = fetch(CACHE_URL, { cache: 'force-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      CACHE = j && j.items ? j : { items: {} };
      LOAD_STATE.state = 'ready'; LOAD_STATE.ms = Math.round((now() - t0) * 10) / 10;
      LOAD_STATE.count = Object.keys(CACHE.items).length; LOAD_STATE.at = Date.now();
      return CACHE;
    }).catch(function (e) {
      LOAD_STATE.state = 'error'; LOAD_STATE.ms = Math.round((now() - t0) * 10) / 10;
      CACHE = { items: {} };
      return CACHE;
    });
    return LOAD_PROMISE;
  }
  function lookup(id) {
    if (!CACHE || !CACHE.items) return null;
    var e = CACHE.items[id];
    return Array.isArray(e) ? e : null;
  }

  /* ── 규칙 기반 기본 분류 (캐시 miss 폴백 · 배치 규칙표의 축약 미러) ──── */
  function detailOf(id) {
    try { var D = window.NAI_AUC_DETAIL; return (D && D.items && D.items[id]) || null; } catch (e) { return null; }
  }
  function classify(asset, rec) {
    var usage = rec ? String(rec[4] || '') : '';
    var areaText = rec ? String(rec[6] || '') : '';
    var sector = String((asset && asset.sector) || '');
    var name = String((asset && asset.name) || '');
    var scale = String((asset && asset.scale_info) || '');
    var text = name + ' ' + usage + ' ' + areaText;
    var hasBldg = /(\d{1,3})\s*층|철근콘크리트|철골|조적|목조|판넬|경량철골|스라브|슬래브/.test(areaText) || scale.indexOf('건물') >= 0;
    function has(re) { return re.test(text); }
    if (has(/물류|창고|냉동|냉장|보관|터미널/) || sector === 'logistics' || sector === 'datacenter') return 'warehouse';
    if (has(/공장|제조|공업|산업단지|지식산업|공장용지/) || sector === 'kic') return 'factory';
    if (has(/업무시설|업무용|오피스|사무소|사무실/) && !has(/오피스텔/) || sector === 'office' || sector === 'hotel') return 'office';
    if (has(/근린시설|근린생활시설|상가|점포|판매시설|시장|상업시설|카페|음식점/) || sector === 'retail') return 'retail';
    if (has(/아파트|주택|다세대|연립|다가구|빌라|오피스텔|주거|기숙사/) || sector === 'living') return 'resid';
    if (sector === 'land') return 'land';
    return 'mixed';
  }
  /* 물건상세 텍스트에서 층수·구조·연면적 추출 (배치 빌더와 같은 규칙) */
  function parseDesc(rec, asset, cls) {
    var areaText = rec ? String(rec[6] || '') : '';
    var scale = String((asset && asset.scale_info) || '');
    var out = { floors: null, struct: null, gfa: null };
    if (!areaText || cls === 'land') return out;
    var cleaned = areaText.replace(/지\s*하?\s*\d{1,2}\s*층/g, ' ');
    var fl = [], m, re = /(\d{1,3})\s*층/g;
    while ((m = re.exec(cleaned))) { var n = parseInt(m[1], 10); if (n >= 1 && n <= 60) fl.push(n); }
    if (fl.length) out.floors = Math.max.apply(null, fl);
    var ms = areaText.match(/철근콘크리트|철근?콘크리트조|철골|경량철골|조적|연와조|벽돌|목조|판넬|프리캐스트|스라브|슬래브/);
    if (ms) out.struct = ms[0];
    var mg = scale.match(/건물\s*([\d,]+(?:\.\d+)?)\s*평/);
    if (mg) { out.gfa = Math.round(parseFloat(mg[1].replace(/,/g, '')) * 3.3058 * 10) / 10; }
    if (out.gfa === null && areaText && out.floors) {
      var vals = [], re2 = /([\d,]+(?:\.\d+)?)\s*㎡/g, m2;
      while ((m2 = re2.exec(areaText))) { var v = parseFloat(m2[1].replace(/,/g, '')); if (v > 0) vals.push(v); }
      if (vals.length >= 2) out.gfa = Math.round(vals.reduce(function (a, b) { return a + b; }, 0) * 10) / 10;
      else if (vals.length === 1 && out.floors === 1) out.gfa = vals[0];
    }
    return out;
  }
  function floorHFor(cls, struct) {
    if (struct) {
      var keys = Object.keys(FLOOR_H_STRUCT);
      for (var i = 0; i < keys.length; i++) { if (struct.indexOf(keys[i]) >= 0) return FLOOR_H_STRUCT[keys[i]]; }
    }
    return FLOOR_H[cls] || 3.8;
  }

  /* ── 스펙 생성 ─────────────────────────────────────────────────────────
     opts.entry: 캐시 항목, opts.src: 'court_desc' | 'default', opts.cache: bool,
     opts.floors/height/foot: 직접 지정(배경 보정용) */
  function buildSpec(asset, opts) {
    opts = opts || {};
    if (!asset) return null;
    var id = String(asset.id || '');
    var lat = Number(asset.lat), lng = Number(asset.lng);
    if (!isFinite(lat) || !isFinite(lng) || !asset.lat || !asset.lng) return null;

    var rec = detailOf(id);
    var entry = (opts.entry !== undefined) ? opts.entry : lookup(id);
    var mat, src, floors, height, foot, cacheHit;
    if (entry) {
      mat = entry[0]; src = entry[1] === 'c' ? 'court_desc' : 'default';
      floors = entry[2] || null; height = entry[3] || null; foot = entry[4] || null;
      cacheHit = (opts.entry === null) ? false : true;
    } else {
      mat = classify(asset, rec); src = 'default'; floors = null; height = null; foot = null; cacheHit = false;
    }
    if (opts.floors) { floors = opts.floors; height = opts.height || null; foot = opts.foot || null; }
    if (!mat || mat === 'land') return { __land: true, id: id, name: asset.name };

    var matKey = MAT_LABEL[mat] ? mat : 'mixed';
    var viewMat = matKey === 'mixed' ? 'office' : matKey;
    var floorsKnown = !!(floors && floors > 0);
    var dflt = DEFAULT_MASS[matKey] || DEFAULT_MASS.mixed;
    var fh = floorsKnown ? ((height && floors) ? height / floors : floorHFor(matKey, opts.struct || null)) : dflt[1];
    var showFloors = floorsKnown ? floors : dflt[0];
    var heightM = floorsKnown ? Math.round((height || floors * fh) * 10) / 10 : Math.round(showFloors * fh * 10) / 10;
    var footM = (foot && foot > 0) ? foot : dflt[2];
    try { if (opts.entry === null && entry === null) cacheHit = false; } catch (e) {}

    var bands = [];
    if (viewMat === 'retail' && showFloors >= 3) {
      var podH = Math.round(2 * 3.8 * 10) / 10;
      bands.push({ poly: rectPoly(0, 0, footM, footM), y0: 0, y1: podH, floorH: 3.8, use: 'retail', podium: true, bays: 8, style: viewMat, cap: true });
      bands.push({ poly: rectPoly(0, 0, footM, footM), y0: podH, y1: heightM, floorH: Math.max(2.6, (heightM - podH) / Math.max(1, showFloors - 2)), use: 'retail', podium: false, style: viewMat, cap: true });
    } else {
      bands.push({ poly: rectPoly(0, 0, footM, footM), y0: 0, y1: heightM, floorH: Math.max(2.6, heightM / Math.max(1, showFloors)), use: viewMat, podium: viewMat === 'retail', style: viewMat, cap: true });
    }

    var noteTag = src === 'court_desc'
      ? '법원 물건설명 기반 외관 · 개략 재현'
      : '대분류 기본 재질' + (floorsKnown ? '' : ' · 규모 미확인') + ' · 개략 재현';
    var nm = cut(asset.name || '경·공매 물건', 40);
    return {
      id: 'auc3d-' + id, aucId: id,
      name: nm, shortName: cut(asset.name || '경·공매 물건', 18),
      lat: lat, lng: lng,
      heightM: heightM, topY: heightM,
      aboveFloors: floorsKnown ? floors : null,
      floorMissing: !floorsKnown,
      gfaM2: opts.gfa || ((entry && entry.gfa) || null),
      far: 0, bcr: 0,
      real: true, exterior: viewMat,
      rot: 0, extras: [], labels: [],
      street: { width: 12, lanes: 2 },
      noteTag: noteTag,
      stageTag: '경·공매',
      bands: bands,
      massMeta: {
        material: matKey, materialLabel: MAT_LABEL[matKey] || matKey,
        source: src, floorsKnown: floorsKnown, footKnown: !!(foot && foot > 0),
        cache: cacheHit, placeholder: !floorsKnown, refined: !!opts.refined
      }
    };
  }

  /* 사전 생성 안 된 물건 → 다음 틱 배경 보정: 물건상세 텍스트로 층수·구조·면적 재계산 */
  function refineSpec(asset, baseSpec) {
    var rec = detailOf(asset.id);
    if (!rec) return null;
    var cls = (baseSpec && baseSpec.massMeta && baseSpec.massMeta.material) || classify(asset, rec);
    var d = parseDesc(rec, asset, cls);
    if (!d.floors) return null;
    var fh = floorHFor(cls, d.struct);
    var h = Math.round(d.floors * fh * 10) / 10;
    var foot = null;
    if (d.gfa) foot = Math.round(Math.min(120, Math.max(6, Math.sqrt(d.gfa / Math.max(1, d.floors)))) * 10) / 10;
    var sp = buildSpec(asset, { floors: d.floors, height: h, foot: foot, src: 'court_desc', struct: d.struct, gfa: d.gfa, refined: true });
    if (!sp || sp.__land) return null;
    sp.massMeta.source = 'court_desc'; sp.massMeta.cache = false; sp.massMeta.bgRefined = true;
    return sp;
  }

  /* ── 열기 ──────────────────────────────────────────────────────────── */
  function open(asset) {
    if (!asset) return null;
    var P = window.NAI_PILOT3D;
    if (!P || typeof P.openMass !== 'function') { toast('3D 모드를 찾지 못했습니다 — 새로고침 후 다시 시도해 주세요.', true); return null; }
    var t0 = now();
    var spec = buildSpec(asset);
    var t1 = now();
    if (!spec) { toast('이 물건은 좌표가 없어 3D 매스를 띄울 수 없습니다.', true); return null; }
    if (spec.__land) { toast('🏞️ 토지 물건(건물 없음) — 입체 매스가 없습니다.', true); return null; }
    P.openMass(spec);
    var t2 = now();
    /* 캐시 miss → 기본 재질로 즉시 표시한 뒤 다음 틱에 상세 규칙으로 배경 보정 */
    if (!spec.massMeta.cache) {
      setTimeout(function () {
        try {
          var ref = refineSpec(asset, spec);
          if (ref) { try { P.openMass(ref); } catch (e2) {} window.__auc3dBg = { refined: true, at: Date.now(), floors: ref.aboveFloors }; }
          else window.__auc3dBg = { refined: false, at: Date.now() };
        } catch (e) { /* noop */ }
      }, 30);
    }
    window.__auc3dLast = {
      id: asset.id, cacheHit: spec.massMeta.cache, source: spec.massMeta.source,
      buildMs: Math.round((t1 - t0) * 100) / 100, openMs: Math.round((t2 - t1) * 100) / 100,
      totalMs: Math.round((t2 - t0) * 100) / 100, at: Date.now(),
      material: spec.massMeta.material, floors: spec.aboveFloors, placeholder: spec.massMeta.placeholder
    };
    return spec;
  }

  window.NAI_AUCTION3D = {
    prefetch: prefetch,
    state: function () { return { state: LOAD_STATE.state, ms: LOAD_STATE.ms, count: LOAD_STATE.count,
      rules: (CACHE && CACHE.rules) || '', asOf: (CACHE && CACHE.asOf) || '' }; },
    lookup: lookup,
    classify: classify,
    buildSpec: buildSpec,
    refineSpec: refineSpec,
    open: open,
    last: function () { return window.__auc3dLast || null; },
    materialLabel: function (k) { return MAT_LABEL[k] || k; }
  };

  /* 경·공매 화면 진입 뒤 조용히 캐시를 미리 받아 둡니다(첫 클릭 대기 없음) */
  function autoPrefetch() { try { prefetch(); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(autoPrefetch, 1500); });
  else setTimeout(autoPrefetch, 1500);
})();
