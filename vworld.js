/* =========================================================================
   🏞️ 브이월드(VWorld) WMS 레이어 — 연속지적도 · 용도지역 · 용도지구·구역
   -------------------------------------------------------------------------
   · 카카오맵(256px 타일) 위에 브이월드 WMS 타일을 CustomOverlay 로 얹습니다.
     지도 화면 격자에 맞춘 256px 타일을 만들고, idle(이동·확대가 끝난 시점)에만
     화면 밖 타일을 걷고 새 타일을 요청합니다 — 팬 중에는 요청하지 않습니다.
   · 레이어 3종 (config.js 의 VWORLD_KEY 필요 — 도메인 제한 개발키)
       🏞️ 지적(정밀)  lp_pa_cbnd_bonbun + lp_pa_cbnd_bubun  (지도 4단계 이상 확대)
       🎨 용도지역    lt_c_uq111~114 (도시·관리·농림·자연환경보전) (지도 8단계 이하)
       📐 용도지구·구역 lt_c_upisuq161·lt_c_ud801·lt_c_uq121·lt_c_uq123 (8단계 이하)
   · 카카오 내장 지적편집도(mapcad.js)와 별개입니다. 카카오 레이어는 개요 지도에서
     필지·용도지역을 눈으로 보는 용도, 이 브이월드 레이어는 확대했을 때의 정밀
     도형·용도지구 확인용입니다(브이월드 축척 제한 실측: 지적 ≈1:4,500, 용도지역 ≈1:113,000).
   · 출처 표기 의무: 레이어를 켜면 지도 우하단에 "브이월드(국토교통부)" 표기가 뜹니다.
   · 키 보호: config.js 의 VWORLD_KEY 는 공개 저장소에 그대로 들어갑니다(도메인 제한
     개발키). 호출량 보호·키 은닉이 필요하면 VWORLD_PROXY 에 프록시 주소를 넣으면
     타일 요청이 그쪽으로 우회합니다(docs/VworldProxy.gs 참고).
   2026-12-13
   ========================================================================= */
(function () {
  var CFG = window.NAI_MAP_CONFIG || {};
  var KEY = String(CFG.VWORLD_KEY || '').trim();
  var DOMAIN = String(CFG.VWORLD_DOMAIN || 'dealbridge.co.kr').trim();
  var PROXY = String(CFG.VWORLD_PROXY || '').trim();
  var PREFIX = (CFG.STORAGE_PREFIX || 'nai-map') + ':vworld:v1:';
  var TILE = 256;           /* 카카오 타일 격자 */
  var MAX_TILES = 120;      /* 화면당 타일 상한(폭주 방지) */
  var R = 20037508.342789244;

  var DEFS = [
    {
      id: 'cad', label: '🏞️ 지적(정밀)',
      title: '브이월드 연속지적도 — 필지 경계를 정밀 도형으로 표시합니다 (지도 3단계 이하 확대)',
      layers: ['lp_pa_cbnd_bonbun', 'lp_pa_cbnd_bubun'],
      styles: ['lp_pa_cbnd_bonbun_line', 'lp_pa_cbnd_bubun_line'],
      minLevel: 0, maxLevel: 3, opacity: 0.95
    },
    {
      id: 'zone', label: '🎨 용도지역',
      title: '브이월드 용도지역 — 도시·관리·농림·자연환경보전지역 (지도 4~8단계)',
      layers: ['lt_c_uq111', 'lt_c_uq112', 'lt_c_uq113', 'lt_c_uq114'],
      styles: ['lt_c_uq111', 'lt_c_uq112', 'lt_c_uq113', 'lt_c_uq114'],
      minLevel: 4, maxLevel: 8, opacity: 0.45
    },
    {
      id: 'dist', label: '📐 용도지구·구역',
      title: '브이월드 용도지구·구역 — 지구단위계획·개발제한·경관·고도지구 (지도 4~8단계)',
      layers: ['lt_c_upisuq161', 'lt_c_ud801', 'lt_c_uq121', 'lt_c_uq123'],
      styles: ['lt_c_upisuq161', 'lt_c_ud801', 'lt_c_uq121', 'lt_c_uq123'],
      minLevel: 4, maxLevel: 8, opacity: 0.5
    }
  ];

  var S = { map: null, defs: {}, timer: 0 };

  function $(sel) { return document.querySelector(sel); }

  function appState() { return (window.naiMap && window.naiMap.state) || null; }
  function liveMap() {
    var st = appState();
    return (st && st.mapReady && st.map) ? st.map : null;
  }
  function hasKakao() {
    return typeof kakao !== 'undefined' && kakao.maps && kakao.maps.CustomOverlay && kakao.maps.Point;
  }

  function toast(msg, isErr) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (isErr ? ' err' : '');
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.add('hidden'); }, isErr ? 5200 : 3600);
  }

  function storeKey(def) { return PREFIX + def.id; }
  function savedOn(def) { try { return localStorage.getItem(storeKey(def)) === '1'; } catch (e) { return false; } }
  function saveOn(def, on) { try { localStorage.setItem(storeKey(def), on ? '1' : '0'); } catch (e) { /* noop */ } }

  /* ── 좌표 ───────────────────────────────────────────────────────────── */
  function mercX(lng) { return lng * R / 180; }
  function mercY(lat) {
    var s = Math.sin(lat * Math.PI / 180);
    s = Math.max(-0.9999999, Math.min(0.9999999, s));
    return R * Math.log((1 + s) / (1 - s)) / (2 * Math.PI);   /* R = 반둘레(m) → 2π 로 나누어 WGS84 구면 머케이터 y */
  }

  /* 현재 지도 레벨의 픽셀 격자 → 타일 범위 */
  function tileRange(proj, bounds) {
    var sw = proj.pointFromCoords(bounds.getSouthWest());
    var ne = proj.pointFromCoords(bounds.getNorthEast());
    return {
      x0: Math.floor(Math.min(sw.x, ne.x) / TILE),
      x1: Math.floor(Math.max(sw.x, ne.x) / TILE),
      y0: Math.floor(Math.min(sw.y, ne.y) / TILE),
      y1: Math.floor(Math.max(sw.y, ne.y) / TILE)
    };
  }

  function tileBBox(proj, tx, ty) {
    var nw = proj.coordsFromPoint(new kakao.maps.Point(tx * TILE, ty * TILE));
    var se = proj.coordsFromPoint(new kakao.maps.Point((tx + 1) * TILE, (ty + 1) * TILE));
    var x0 = mercX(nw.getLng()), x1 = mercX(se.getLng());
    var y0 = mercY(se.getLat()), y1 = mercY(nw.getLat());
    return [Math.min(x0, x1).toFixed(2), Math.min(y0, y1).toFixed(2),
      Math.max(x0, x1).toFixed(2), Math.max(y0, y1).toFixed(2)].join(',');
  }

  function tileUrl(def, bbox) {
    var q = 'service=WMS&request=GetMap&version=1.3.0' +
      '&layers=' + def.layers.join(',') +
      '&styles=' + def.styles.join(',') +
      '&format=image/png&transparent=TRUE&crs=EPSG:3857' +
      '&bbox=' + bbox + '&width=' + TILE + '&height=' + TILE;
    if (PROXY) return PROXY + (PROXY.indexOf('?') >= 0 ? '&' : '?') + q;
    return 'https://api.vworld.kr/req/wms?' + q +
      '&key=' + encodeURIComponent(KEY) + '&domain=' + encodeURIComponent(DOMAIN);
  }

  /* ── 타일 그리기 ────────────────────────────────────────────────────── */
  function clearTiles(L) {
    Object.keys(L.tiles).forEach(function (k) {
      try { L.tiles[k].setMap(null); } catch (e) { /* noop */ }
      delete L.tiles[k];
    });
  }

  function draw(def, L, map) {
    var level = map.getLevel();
    var proj = map.getProjection();
    var rg = tileRange(proj, map.getBounds());
    var need = {}, count = 0;
    for (var x = rg.x0; x <= rg.x1 && count < MAX_TILES; x++) {
      for (var y = rg.y0; y <= rg.y1 && count < MAX_TILES; y++) {
        need[level + '_' + x + '_' + y] = [x, y];
        count++;
      }
    }
    Object.keys(L.tiles).forEach(function (k) {
      if (need[k]) return;
      try { L.tiles[k].setMap(null); } catch (e) { /* noop */ }
      delete L.tiles[k];
    });
    Object.keys(need).forEach(function (k) {
      if (L.tiles[k]) return;
      var tx = need[k][0], ty = need[k][1];
      var nw = proj.coordsFromPoint(new kakao.maps.Point(tx * TILE, ty * TILE));
      var img = document.createElement('img');
      img.className = 'vw-tile vw-tile-' + def.id;
      img.alt = '';
      img.setAttribute('aria-hidden', 'true');
      img.style.opacity = String(def.opacity);
      img.src = tileUrl(def, tileBBox(proj, tx, ty));
      var ov = new kakao.maps.CustomOverlay({
        position: nw, content: img, xAnchor: 0, yAnchor: 0, zIndex: 0, clickable: false
      });
      ov.setMap(map);
      L.tiles[k] = ov;
    });
  }

  function inRange(def, level) {
    return level >= (def.minLevel || 0) && level <= def.maxLevel;
  }

  function refreshLayer(def) {
    var L = S.defs[def.id];
    if (!L) return;
    var map = liveMap();
    if (!L.on || !map || !hasKakao()) { clearTiles(L); return; }
    if (!inRange(def, map.getLevel())) { clearTiles(L); return; }
    try { draw(def, L, map); } catch (e) { /* SDK 미지원·지도 소멸 — 다음 동기화에서 재시도 */ }
  }

  function refreshAll() {
    DEFS.forEach(refreshLayer);
    paintAll();
    updateAttrib();
  }

  function schedule() {
    clearTimeout(S.timer);
    S.timer = setTimeout(refreshAll, 160);
  }

  /* ── 버튼·상태 ──────────────────────────────────────────────────────── */
  function paintBtn(def) {
    var L = S.defs[def.id];
    if (!L || !L.btn) return;
    var map = liveMap();
    var locked = !!(L.on && map && !inRange(def, map.getLevel()));
    L.btn.classList.toggle('on', !!L.on);
    L.btn.classList.toggle('zoom-lock', locked);
    L.btn.setAttribute('aria-pressed', String(!!L.on));
    L.btn.title = L.on
      ? def.title + (locked ? ' — 지금 축척에서는 브이월드가 빈 타일을 주어 표시하지 않습니다. 확대/축소해 보세요.' : '') + ' · 눌러서 끄기'
      : def.title;
  }
  function paintAll() { DEFS.forEach(paintBtn); }

  function anyOn() { return DEFS.some(function (d) { var L = S.defs[d.id]; return L && L.on; }); }

  function updateAttrib() {
    var el = document.getElementById('vwAttrib');
    if (!el) {
      if (!anyOn()) return;
      el = document.createElement('div');
      el.id = 'vwAttrib';
      el.className = 'vw-attrib';
      el.innerHTML = '지적·용도지역 레이어 출처: <b>브이월드</b>(국토교통부)';
      var area = $('.map-area');
      if (area) area.appendChild(el);
      return;
    }
    el.classList.toggle('hidden', !anyOn());
  }

  function toggle(def) {
    var L = S.defs[def.id];
    if (!L) return;
    if (!KEY && !PROXY) {
      toast('브이월드 인증키가 없습니다 — config.js 의 VWORLD_KEY 를 확인하세요.', true);
      return;
    }
    var st = appState();
    var map = liveMap();
    if (!st || !map) { toast('카카오 지도를 불러온 뒤에 쓸 수 있습니다.', true); return; }
    if (!hasKakao()) { toast('이 브라우저에서는 브이월드 레이어를 표시할 수 없습니다.', true); return; }

    L.on = !L.on;
    saveOn(def, L.on);
    refreshLayer(def);
    paintAll();
    updateAttrib();
    if (!L.on) return;
    var level = map.getLevel();
    if (!inRange(def, level)) {
      toast(def.id === 'cad'
        ? '지적(정밀)은 지도 3단계 이하로 확대하면 표시됩니다 — 지도를 확대해 보세요.'
        : '용도지역·용도지구는 지도 4~8단계에서 표시됩니다 — 확대/축소해 보세요.');
    } else {
      toast(def.label.replace(/^\S+\s/, '') + ' 레이어를 켰습니다 — 참고용이며, 정확한 지적·용도지역은 공부 열람으로 확인하세요.');
    }
  }

  function mount() {
    var tools = $('.map-tools');
    if (!tools) return;
    var anchor = document.getElementById('btnCadLayer') || document.getElementById('mapTypeSeg');
    DEFS.forEach(function (def) {
      var L = S.defs[def.id];
      if (L.btn && document.body.contains(L.btn)) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.id = 'btnVw' + def.id;
      b.className = 'map-btn vw-layer';
      b.textContent = def.label;
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { toggle(def); });
      if (anchor && anchor.parentNode === tools) tools.insertBefore(b, anchor.nextSibling);
      else tools.appendChild(b);
      anchor = b;
      L.btn = b;
      paintBtn(def);
    });
  }

  /* 지도 인스턴스가 바뀌면(탭 전환·재시도·모바일 레이아웃) 그 지도에 맞춰 다시 그립니다. */
  function bind() {
    var map = liveMap();
    if (!map) { if (S.map) { S.map = null; DEFS.forEach(function (d) { clearTiles(S.defs[d.id]); }); } return; }
    if (S.map === map) return;
    S.map = map;
    DEFS.forEach(function (d) { S.defs[d.id].tiles = {}; });  /* 이전 지도와 함께 사라진 오버레이 정리 */
    try {
      kakao.maps.event.addListener(map, 'idle', schedule);
      kakao.maps.event.addListener(map, 'zoom_changed', schedule);
    } catch (e) { /* noop */ }
    schedule();
  }

  var booted = false;
  function boot() {
    if (!booted) {
      booted = true;
      DEFS.forEach(function (def) {
        S.defs[def.id] = { on: savedOn(def), tiles: {}, btn: null };   /* 기본값 꺼짐 — 켠 적 있는 사람만 복원 */
      });
    }
    mount();
    bind();
    refreshAll();
  }

  window.NAI_VWORLD = {
    toggle: function (id) {
      var def = DEFS.filter(function (d) { return d.id === id; })[0];
      if (def) toggle(def);
    },
    refresh: refreshAll,
    status: function () {
      var out = {};
      DEFS.forEach(function (d) {
        var L = S.defs[d.id];
        out[d.id] = { on: !!(L && L.on), tiles: L ? Object.keys(L.tiles).length : 0 };
      });
      return out;
    },
    defs: DEFS
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  setTimeout(boot, 1200);            /* app.js·shell.js 초기화가 늦게 끝나는 경우 대비 */
  setInterval(bind, 1500);           /* 지도 인스턴스 교체 따라가기 */
})();
