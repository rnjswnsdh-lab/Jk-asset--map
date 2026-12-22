/* =========================================================================
   🏛️ 종전부동산 / 공공기관 — 지도 레이어 (2026-12-23)
   -------------------------------------------------------------------------
   · 지도 화면의 [🏛️ 종전부동산 / 공공기관] 토글 칩(지도 도구 .map-tools)이 이 모듈을 켭니다.
   · 켜면 gov_move_data.js(NAI_GOVMOVE_DATA, 100건)의 좌표 핀을 기존 물건 핀 위에 얹습니다.
   · 핀을 누르면 상세 카드(기관·부지명·주소·면적·용도·진행단계·등급 근거·출처)와
     「하위 보유·개발 부동산」(sub_assets — 한국은행 강남본부 역삼동 개발 부지 등)을 함께 보여 줍니다.
   · 하위 부동산 행을 누르면 그 위치로 지도를 이동하고 해당 부동산의 상세 카드를 띄웁니다
     (좌표가 없는 항목은 이동하지 않습니다).
   · 기존 「종전 부동산」 서브탭의 지도 핀(NAI_GOVMOVE.mapShow · idsLabel='종전 부동산')과 겹치지 않도록,
     idsLabel 이 '종전 부동산' 인 동안에는 이 레이어 핀을 내려 둡니다.
   · 2026-12-23 보강②: public_recent_data.js(NAI_GOVMOVE_RECENT)의 공제회·공공기관 최근(2023~2026) 인수·개발 48건도
     같은 토글에서 기관·상태 배지 색 핀으로 얹고, 핀을 누르면 최근 인수·개발 카드(기관·자산명·거래유형·금액·상태·일정·출처)를
     보여 줍니다. 지도 오른쪽에는 기관별 그룹 패널(7개 기관)을 띄워 항목을 누르면 그 위치로 이동합니다.
     좌표 없는 항목(좌표 미확인)은 핀 없이 패널 목록에서만 보여 줍니다.
   · 상태는 localStorage 에 저장(기본 꺼짐 — 켠 사람만 복원). 지적도(mapcad.js)·브이월드(vworld.js)와 같은 방식입니다.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var STORE_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':govmove-layer:v1';
  var GOV_LABEL = '종전 부동산';

  var S = {
    on: false,
    btn: null,
    map: null,
    drawn: false,
    overlays: [],
    info: null,
    curGroup: null,
    curId: '',
    subOverlays: [],
    subInfo: null,
    rOverlays: [], rInfo: null, curRecent: '', panel: null, panelDismissed: false
  };

  function $(sel) { return document.querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function hasCoord(o) { return !!(o && typeof o.lat === 'number' && typeof o.lng === 'number' && isFinite(o.lat) && isFinite(o.lng)); }
  function rows() { return Array.isArray(window.NAI_GOVMOVE_DATA) ? window.NAI_GOVMOVE_DATA : []; }
  function recData() { return window.NAI_GOVMOVE_RECENT || null; }
  function recRows() { var R = recData(); return (R && Array.isArray(R.items)) ? R.items : []; }
  function recById(id) { var a = recRows(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function byId(id) { var a = rows(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function gradeCls(g) {
    if (g === '확정') return 'confirmed';
    if (g === '높음') return 'high';
    if (g === '검토 중') return 'review';
    return 'unknown';
  }
  function subStatusCls(st) {
    st = String(st || '');
    if (st.indexOf('취소') >= 0 || st.indexOf('중단') >= 0 || st.indexOf('백지화') >= 0) return 'cancel';
    if (st.indexOf('개발') >= 0) return 'dev';
    if (st.indexOf('매각 완료') >= 0) return 'sold';
    if (st.indexOf('매각') >= 0) return 'sell';
    if (st.indexOf('임대') >= 0 || st.indexOf('임차') >= 0) return 'lease';
    return 'own';
  }
  function isFormer(r) { return !!(r && (r.category === '1차 지방이전 종전부동산' || r.category === '캠코 종전부동산 매입·매각' || r.category === '한국농어촌공사 종전부동산 사업지구')); }
  function lab(r, a, b) { return isFormer(r) ? b : a; }
  function areaText(r) {
    var s = r.site || '미확인', f = r.floor || '미확인';
    if (s === '미확인' && f === '미확인') return '미확인';
    return '대지 ' + s + ' · 연면적 ' + f;
  }

  function toast(msg, isErr) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (isErr ? ' err' : '');
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.add('hidden'); }, isErr ? 4200 : 3200);
  }

  function appState() { return (window.naiMap && window.naiMap.state) || null; }
  /* 카드가 지도 위쪽 밖으로 넘치면(긴 카드) 지도를 조금 내려 카드가 지도 안에 들어오게 합니다. */
  function fitCard(el, map) {
    setTimeout(function () {
      try {
        var card = el && el.querySelector ? (el.querySelector('.gm-mc') || el) : el;
        var mapEl = document.getElementById('map');
        if (!card || !mapEl) return;
        var cr = card.getBoundingClientRect(), mr = mapEl.getBoundingClientRect();
        var need = (mr.top + 8) - cr.top;
        if (need <= 4) return;
        if (map && typeof map.panBy === 'function') { map.panBy(0, -need); return; }
      } catch (e) { /* noop */ }
    }, 70);
  }
  function liveMap() {
    var st = appState();
    if (!st || !st.mapReady || !st.map) return null;
    return st.map;
  }
  function inSubtabMap() {
    var st = appState();
    return !!(st && st.filters && st.filters.idsLabel === GOV_LABEL);
  }

  function saved() { try { return localStorage.getItem(STORE_KEY) === '1'; } catch (e) { return false; } }
  function save() { try { localStorage.setItem(STORE_KEY, S.on ? '1' : '0'); } catch (e) { /* noop */ } }

  /* ── 핀·카드 ──────────────────────────────────────────────────────── */
  function clearSubOverlays() {
    S.subOverlays.forEach(function (o) { try { o.setMap(null); } catch (e) { /* noop */ } });
    S.subOverlays = [];
    if (S.subInfo) { try { S.subInfo.setMap(null); } catch (e2) { /* noop */ } S.subInfo = null; }
  }
  function closeInfo() {
    if (S.info) { try { S.info.setMap(null); } catch (e) { /* noop */ } S.info = null; }
    clearSubOverlays();
    S.curGroup = null;
    S.curId = '';
  }
  function clearRecentCard() {
    if (S.rInfo) { try { S.rInfo.setMap(null); } catch (e) { /* noop */ } S.rInfo = null; }
    S.curRecent = '';
  }
  function clearRecentPins() {
    S.rOverlays.forEach(function (o) { try { o.setMap(null); } catch (e2) { /* noop */ } });
    S.rOverlays = [];
  }
  function clearRecentOverlays() { clearRecentCard(); clearRecentPins(); }
  function clearOverlays() {
    closeInfo();
    clearRecentOverlays();
    S.overlays.forEach(function (o) { try { o.setMap(null); } catch (e) { /* noop */ } });
    S.overlays = [];
    S.drawn = false;
  }

  function makePin(group, map) {
    var r = group[0];
    var el = document.createElement('div');
    el.className = 'gm-pin gm-layer-pin g-' + gradeCls(r.grade) + (group.length > 1 ? ' is-multi' : '');
    el.setAttribute('data-gm-layer-pin', r.id);
    el.innerHTML = '<span class="gm-pin-ic">🏛</span>' + (group.length > 1 ? '<span class="gm-pin-n">' + group.length + '</span>' : '');
    el.title = r.org + (group.length > 1 ? ' 외 ' + (group.length - 1) + '건' : '') + ' · ' + r.grade;
    var pos = new kakao.maps.LatLng(Number(r.lat), Number(r.lng));
    var ov = new kakao.maps.CustomOverlay({
      position: pos, content: el, zIndex: 20, clickable: true, xAnchor: 0.5, yAnchor: 0.5
    });
    ov.setMap(map);
    el.addEventListener('click', function (ev) {
      if (ev) ev.stopPropagation();
      S.curGroup = group;
      S.curId = group[0].id;
      showItem(r, group, pos, map);
    });
    S.overlays.push(ov);
    return ov;
  }

  function subListHTML(r) {
    var subs = (r && Array.isArray(r.sub_assets)) ? r.sub_assets : [];
    if (!subs.length) {
      return '<div class="gm-mc-subs gm-mc-subs-none">하위 보유·개발 부동산 — <b>' + esc(r.sub_assets_status || '공개자료 미확인') + '</b></div>';
    }
    var h = '<div class="gm-mc-subs"><div class="gm-mc-subh">하위 보유·개발 부동산 <b>' + subs.length + '건</b>' +
      '<span>항목을 누르면 해당 위치로 이동</span></div>';
    subs.forEach(function (s, idx) {
      var ok = hasCoord(s);
      h += '<button type="button" class="gm-mc-subrow' + (ok ? '' : ' is-nocoord') + '" data-mc-sub="' + idx + '"' +
        (ok ? '' : ' title="좌표 미확인 — 지도에서 이동할 수 없습니다"') + '>' +
        '<span class="gm-sub-st st-' + subStatusCls(s.status) + '">' + esc(s.status || '미확인') + '</span>' +
        '<span class="gm-mc-subnm">' + esc(s.name || '') + '</span>' +
        '<span class="gm-mc-subad">' + esc(s.address || '미확인') +
        (s.area && s.area !== '미확인' ? ' · ' + esc(s.area) : '') + (ok ? '' : ' · 좌표 미확인') + '</span>' +
        '</button>';
    });
    h += '</div>';
    return h;
  }

  function srcHTML(r) {
    if (!r.sources || !r.sources.length) return '';
    var h = '<div class="gm-mc-src"><i>출처</i>';
    r.sources.slice(0, 6).forEach(function (s) {
      h += '<div class="gm-mc-srcrow">' +
        (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + '</a>' : esc(s.name)) +
        (s.date ? ' <span>' + esc(s.date) + '</span>' : '') + '</div>';
    });
    if (r.sources.length > 6) h += '<div class="gm-mc-srcrow gm-mc-srcmore">외 ' + (r.sources.length - 6) + '건 (카드 상세에서 전체 보기)</div>';
    h += '</div>';
    return h;
  }

  function cardHTML(r, group) {
    var h = '<div class="gm-mc" data-gm-mc="' + esc(r.id) + '">';
    h += '<div class="gm-mc-h"><span class="gm-grade g-' + gradeCls(r.grade) + '">' + esc(r.grade) + '</span>' +
      '<span class="gm-mc-org">' + esc(r.org) + '</span>' +
      '<button type="button" class="gm-mc-x" data-mc-close="1" aria-label="닫기">×</button></div>';
    h += '<div class="gm-mc-bld">' + esc(r.building || '') + '</div>';
    if (group && group.length > 1) {
      h += '<div class="gm-mc-tabs">' + group.map(function (x) {
        return '<button type="button" class="gm-mc-tab' + (x.id === r.id ? ' is-on' : '') + '" data-mc-tabitem="' + esc(x.id) + '">' +
          esc((x.org || '').slice(0, 14)) + '</button>';
      }).join('') + '</div>';
    }
    h += '<div class="gm-mc-grid">' +
      '<div class="gm-mc-full"><i>주소</i><b>' + esc(r.address || '미확인') +
      (r.jibun && r.jibun !== '미확인' ? ' <span class="gm-jb">(' + esc(r.jibun) + ')</span>' : '') + '</b></div>' +
      '<div><i>면적</i><b>' + esc(areaText(r)) + '</b></div>' +
      '<div><i>' + lab(r, '이전지', '처분·활용 방향') + '</i><b>' + esc(r.dest || '미확인') + '</b></div>' +
      '<div><i>단계</i><b>' + esc(r.stage || '미확인') + '</b></div>' +
      '<div><i>' + lab(r, '이전 시기', '매각·사업 시기') + '</i><b>' + esc(r.timing || '미확인') + '</b></div>' +
      (r.tenure ? '<div><i>' + lab(r, '청사 소유', '소유·권리') + '</i><b>' + esc(r.tenure) + '</b></div>' : '') +
      '</div>';
    if (r.areaNote) h += '<div class="gm-mc-an">' + esc(r.areaNote) + '</div>';
    if (r.gradeBasis) h += '<div class="gm-mc-basis">' + esc(r.gradeBasis) + '</div>';
    if (r.note) h += '<div class="gm-mc-note">' + esc(r.note) + '</div>';
    h += subListHTML(r);
    if (r.sub_assets_note) h += '<div class="gm-mc-note">' + esc(r.sub_assets_note) + '</div>';
    h += srcHTML(r);
    h += '<div class="gm-mc-act"><button type="button" class="sh-btn gm-mc-open" data-mc-tab="' + esc(r.id) + '">📋 카드 상세 열기</button>' +
      '<span class="gm-mc-asof">기준일 ' + esc(r.asof || '2026-12-20') + '</span></div>';
    h += '</div>';
    return h;
  }

  function bindCard(el, r, group, pos, map) {
    var x = el.querySelector('[data-mc-close]');
    if (x) x.addEventListener('click', function (ev) { ev.stopPropagation(); closeInfo(); });
    el.querySelectorAll('[data-mc-tabitem]').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var id = b.getAttribute('data-mc-tabitem');
        var t = byId(id) || (group && group.filter(function (q) { return q.id === id; })[0]);
        if (t) { S.curId = t.id; showItem(t, group, pos, map); }
      });
    });
    el.querySelectorAll('[data-mc-sub]').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var idx = parseInt(b.getAttribute('data-mc-sub'), 10);
        showSub(r.id, idx);
      });
    });
    var tb = el.querySelector('[data-mc-tab]');
    if (tb) tb.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var id = tb.getAttribute('data-mc-tab');
      openGovMoveCard(id);
    });
  }

  function openGovMoveCard(id) {
    try { if (window.NAI_GOVMOVE && window.NAI_GOVMOVE.state) window.NAI_GOVMOVE.state.openId = id; } catch (e) { /* noop */ }
    try { if (window.naiShowView) window.naiShowView('govmove'); } catch (e2) { /* noop */ }
    try { if (window.NAI_DETAIL && window.NAI_DETAIL.go) window.NAI_DETAIL.go('govmove'); } catch (e3) { /* noop */ }
  }

  function showItem(r, group, pos, map) {
    if (S.info) { try { S.info.setMap(null); } catch (e) { /* noop */ } S.info = null; }
    clearSubOverlays();
    clearRecentCard();
    var el = document.createElement('div');
    el.className = 'gm-mc-wrap';
    el.innerHTML = cardHTML(r, group);
    var ov = new kakao.maps.CustomOverlay({
      position: pos, content: el, zIndex: 65, clickable: true, yAnchor: 1.06, xAnchor: 0.5
    });
    ov.setMap(map);
    S.info = ov;
    bindCard(el, r, group, pos, map);
    drawSubPins(r, map);
    fitCard(el, map);
  }

  function drawSubPins(r, map) {
    var subs = (r && Array.isArray(r.sub_assets)) ? r.sub_assets : [];
    subs.forEach(function (s, idx) {
      if (!hasCoord(s)) return;
      var el = document.createElement('div');
      el.className = 'gm-subpin st-' + subStatusCls(s.status);
      el.setAttribute('data-gm-subpin', r.id + '|' + idx);
      el.title = (s.name || '') + ' · ' + (s.status || '');
      el.innerHTML = '<span>●</span>';
      var p = new kakao.maps.LatLng(Number(s.lat), Number(s.lng));
      var ov = new kakao.maps.CustomOverlay({ position: p, content: el, zIndex: 40, clickable: true, xAnchor: 0.5, yAnchor: 0.5 });
      ov.setMap(map);
      el.addEventListener('click', function (ev) { if (ev) ev.stopPropagation(); showSub(r.id, idx); });
      S.subOverlays.push(ov);
    });
  }

  function subCardHTML(r, s, idx) {
    var h = '<div class="gm-mc gm-subcard" data-gm-subcard="' + esc(r.id) + '|' + idx + '">';
    h += '<div class="gm-mc-h"><span class="gm-sub-st st-' + subStatusCls(s.status) + '">' + esc(s.status || '미확인') + '</span>' +
      '<button type="button" class="gm-mc-x" data-mc-close="1" aria-label="닫기">×</button></div>';
    h += '<div class="gm-mc-subname">' + esc(s.name || '') + '</div>';
    h += '<div class="gm-mc-suborg">' + esc(r.org) + ' · 하위 부동산</div>';
    h += '<div class="gm-mc-grid">' +
      '<div class="gm-mc-full"><i>주소</i><b>' + esc(s.address || '미확인') + '</b></div>' +
      '<div class="gm-mc-full"><i>면적</i><b>' + esc(s.area || '미확인') + '</b></div>' +
      '</div>';
    if (s.note) h += '<div class="gm-mc-note">' + esc(s.note) + '</div>';
    if (s.coordNote) h += '<div class="gm-mc-an">좌표: ' + esc(s.coordNote) + '</div>';
    if (s.sources && s.sources.length) {
      h += '<div class="gm-mc-src"><i>출처</i>';
      s.sources.slice(0, 5).forEach(function (x) {
        h += '<div class="gm-mc-srcrow">' + (x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.name) + '</a>' : esc(x.name)) +
          (x.date ? ' <span>' + esc(x.date) + '</span>' : '') + '</div>';
      });
      h += '</div>';
    }
    h += '<div class="gm-mc-act"><button type="button" class="sh-btn gm-mc-back" data-mc-back="' + esc(r.id) + '">← 기관 상세로</button>' +
      '<span class="gm-mc-asof">기준일 2026-12-23</span></div>';
    h += '</div>';
    return h;
  }

  function showSub(itemId, idx) {
    var r = byId(itemId);
    if (!r) return;
    var subs = r.sub_assets || [];
    var s = subs[idx];
    if (!s) return;
    if (!hasCoord(s)) { toast('좌표 미확인 — 지도에서 이 부동산의 위치를 확인할 수 없습니다.', true); return; }

    /* 목록·카드 화면에서 불렀으면 지도 화면으로 옮긴 뒤 지도 인스턴스를 기다립니다 */
    if (!mapVisible()) { try { if (window.naiShowView) window.naiShowView('map'); } catch (e2) { /* noop */ } }
    var tries = 0;
    (function attempt() {
      tries++;
      var m = liveMap();
      if (!m) { if (tries < 40) setTimeout(attempt, 200); else toast('카카오 지도를 불러온 뒤에 쓸 수 있습니다.', true); return; }
      revealSub(r, s, idx, m);
    })();
  }

  function revealSub(r, s, idx, map) {
    /* 서브탭 지도 모드(idsLabel='종전 부동산')였다면 일반 지도로 되돌려 이 레이어를 보이게 합니다 */
    if (inSubtabMap()) {
      try { if (window.NAI_GOVMOVE && window.NAI_GOVMOVE.mapClear) window.NAI_GOVMOVE.mapClear(); } catch (e0) { /* noop */ }
      try { if (window.naiMap && window.naiMap.focusIds) window.naiMap.focusIds([], ''); } catch (e1) { /* noop */ }
    }
    if (!S.on) turnOn(true);

    var p = new kakao.maps.LatLng(Number(s.lat), Number(s.lng));
    try { map.setLevel(4); map.panTo(p); } catch (e3) { /* noop */ }

    setTimeout(function () {
      var m2 = liveMap() || map;
      if (S.subInfo) { try { S.subInfo.setMap(null); } catch (e) { /* noop */ } S.subInfo = null; }
      var el = document.createElement('div');
      el.className = 'gm-mc-wrap';
      el.innerHTML = subCardHTML(r, s, idx);
      var ov = new kakao.maps.CustomOverlay({ position: p, content: el, zIndex: 70, clickable: true, yAnchor: 1.06, xAnchor: 0.5 });
      ov.setMap(m2);
      S.subInfo = ov;
      fitCard(el, m2);
      var x = el.querySelector('[data-mc-close]');
      if (x) x.addEventListener('click', function (ev) { ev.stopPropagation(); try { ov.setMap(null); } catch (e) { /* noop */ } S.subInfo = null; });
      var bk = el.querySelector('[data-mc-back]');
      if (bk) bk.addEventListener('click', function (ev) {
        ev.stopPropagation();
        try { ov.setMap(null); } catch (e) { /* noop */ }
        S.subInfo = null;
        var pos = new kakao.maps.LatLng(Number(r.lat), Number(r.lng));
        try { m2.setLevel(4); m2.panTo(pos); } catch (e2) { /* noop */ }
        S.curGroup = [r]; S.curId = r.id;
        setTimeout(function () { showItem(r, [r], pos, m2); }, 120);
      });
    }, 480);
  }

  function mapVisible() {
    var body = document.querySelector('.app-body');
    return !!(body && !body.classList.contains('hidden'));
  }

  /* ── 🏢 최근 인수·개발 (2023~2026) 핀·카드 (2026-12-23) ─────────────────── */
  function recBadgeCls(r) { return 'b-' + (r && r.badge ? r.badge : 'unknown'); }

  function makeRecPin(r, map) {
    var el = document.createElement('div');
    el.className = 'gm-rpin ' + recBadgeCls(r);
    el.setAttribute('data-gm-recent-pin', r.id);
    el.title = r.institution + ' · ' + r.name + ' · ' + (r.badge_label || '');
    el.innerHTML = '<span>🏢</span>';
    var pos = new kakao.maps.LatLng(Number(r.lat), Number(r.lng));
    var ov = new kakao.maps.CustomOverlay({ position: pos, content: el, zIndex: 22, clickable: true, xAnchor: 0.5, yAnchor: 0.5 });
    ov.setMap(map);
    el.addEventListener('click', function (ev) {
      if (ev) ev.stopPropagation();
      showRecItem(r, pos, map);
    });
    S.rOverlays.push(ov);
    return ov;
  }

  function recCardHTML(r) {
    var h = '<div class="gm-mc gm-rcard" data-gm-rmc="' + esc(r.id) + '">';
    h += '<div class="gm-mc-h"><span class="gm-rbadge ' + recBadgeCls(r) + '">' + esc(r.badge_label || '') + '</span>' +
      '<span class="gm-mc-org">' + esc(r.institution) + '</span>' +
      '<button type="button" class="gm-mc-x" data-rmc-close="1" aria-label="닫기">×</button></div>';
    h += '<div class="gm-mc-bld">' + esc(r.name || '') + '</div>';
    h += '<div class="gm-mc-grid">' +
      '<div class="gm-mc-full"><i>주소</i><b>' + esc(r.address || '미확인') + '</b></div>' +
      '<div><i>면적</i><b>' + esc(r.area || '미확인') + '</b></div>' +
      '<div><i>거래유형</i><b>' + esc(r.deal_type || '미확인') + '</b></div>' +
      '<div class="gm-mc-full"><i>금액</i><b>' + esc(r.amount || '미확인') + '</b></div>' +
      '<div class="gm-mc-full"><i>상태</i><b>' + esc(r.status || '미확인') + '</b></div>' +
      '<div class="gm-mc-full"><i>일정</i><b>' + esc(r.timeline || '미확인') + '</b></div>' +
      '</div>';
    if (r.note) h += '<div class="gm-mc-note">' + esc(r.note) + '</div>';
    if (r.coord_note) h += '<div class="gm-mc-an">좌표: ' + esc(r.coord_note) + '</div>';
    if (r.sources && r.sources.length) {
      h += '<div class="gm-mc-src"><i>출처</i>' + r.sources.slice(0, 5).map(function (s) {
        return '<div class="gm-mc-srcrow">' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + '</a>' : esc(s.name)) +
          (s.date ? ' <span>' + esc(s.date) + '</span>' : '') + '</div>';
      }).join('') + '</div>';
    }
    h += '<div class="gm-mc-act"><button type="button" class="sh-btn gm-mc-open" data-rc-tab="' + esc(r.id) + '">📋 종전 부동산 탭에서 보기</button>' +
      '<span class="gm-mc-asof">기준일 ' + esc(r.asof || '2026-12-23') + '</span></div>';
    h += '</div>';
    return h;
  }

  function showRecItem(r, pos, map) {
    if (!r || !map) return;
    if (S.info) { try { S.info.setMap(null); } catch (e) { /* noop */ } S.info = null; }
    clearSubOverlays();
    S.curGroup = null; S.curId = '';
    clearRecentCard();
    var el = document.createElement('div');
    el.className = 'gm-mc-wrap';
    el.innerHTML = recCardHTML(r);
    var ov = new kakao.maps.CustomOverlay({ position: pos, content: el, zIndex: 66, clickable: true, yAnchor: 1.06, xAnchor: 0.5 });
    ov.setMap(map);
    S.rInfo = ov; S.curRecent = r.id;
    var x = el.querySelector('[data-rmc-close]');
    if (x) x.addEventListener('click', function (ev) { ev.stopPropagation(); clearRecentCard(); });
    var tb = el.querySelector('[data-rc-tab]');
    if (tb) tb.addEventListener('click', function (ev) {
      ev.stopPropagation();
      try { if (window.NAI_GOVMOVE && window.NAI_GOVMOVE.openRecent) window.NAI_GOVMOVE.openRecent(r.id); } catch (e1) { /* noop */ }
      try { if (window.naiShowView) window.naiShowView('govmove'); } catch (e2) { /* noop */ }
    });
    fitCard(el, map);
  }

  /* 최근 항목 위치로 이동(지도 화면 전환·레이어 ON 포함) — 종전부동산 탭의 [📍 지도에서 보기]가 부릅니다. */
  function showRecent(id) {
    var r = recById(id);
    if (!r) return;
    if (!hasCoord(r)) { toast('좌표 미확인 — 지도에서 이 자산의 위치를 확인할 수 없습니다.', true); return; }
    if (!mapVisible()) { try { if (window.naiShowView) window.naiShowView('map'); } catch (e2) { /* noop */ } }
    var tries = 0;
    (function attempt() {
      tries++;
      var m = liveMap();
      if (!m) { if (tries < 40) setTimeout(attempt, 200); else toast('카카오 지도를 불러온 뒤에 쓸 수 있습니다.', true); return; }
      if (inSubtabMap()) {
        try { if (window.NAI_GOVMOVE && window.NAI_GOVMOVE.mapClear) window.NAI_GOVMOVE.mapClear(); } catch (e0) { /* noop */ }
        try { if (window.naiMap && window.naiMap.focusIds) window.naiMap.focusIds([], ''); } catch (e1) { /* noop */ }
      }
      if (!S.on) turnOn(true);
      var p = new kakao.maps.LatLng(Number(r.lat), Number(r.lng));
      try { m.setLevel(4); m.panTo(p); } catch (e3) { /* noop */ }
      setTimeout(function () {
        var m2 = liveMap() || m;
        showRecItem(r, new kakao.maps.LatLng(Number(r.lat), Number(r.lng)), m2);
      }, 420);
    })();
  }

  /* ── 기관별 그룹 패널 — 지도 오른쪽에 7개 기관 그룹 카드 ─────────────────── */
  function panelHTML() {
    var R = recData(); if (!R) return '';
    var items = recRows();
    var insts = (R.meta && R.meta.institutions) || [];
    var h = '<div class="gm-rp-h"><b>🏢 최근 인수·개발 <span>' + items.length + '건</span></b>' +
      '<button type="button" class="gm-rp-x" data-rp-close="1" aria-label="닫기">×</button></div>';
    h += '<div class="gm-rp-body">';
    insts.forEach(function (inst) {
      var its = items.filter(function (r) { return r.institution === inst.institution; });
      h += '<details class="gm-rp-inst"><summary><b>' + esc(inst.institution) + '</b><span>' + its.length + '건 · 좌표 ' +
        its.filter(hasCoord).length + '</span></summary><ul>';
      its.forEach(function (r) {
        var ok = hasCoord(r);
        h += '<li><button type="button" class="gm-rp-item' + (ok ? '' : ' is-nocoord') + '" data-gm-recent-open="' + esc(r.id) + '"' +
          (ok ? '' : ' title="좌표 미확인 — 지도에서 이동할 수 없습니다"') + '>' +
          '<span class="gm-rbadge ' + recBadgeCls(r) + '">' + esc(r.badge_label || '') + '</span>' +
          '<span class="gm-rp-nm">' + esc(r.name || '') + '</span>' +
          '<span class="gm-rp-ad">' + esc(r.address || '') + (ok ? '' : ' · 좌표 미확인') + '</span></button></li>';
      });
      h += '</ul></details>';
    });
    h += '</div>';
    return h;
  }

  function mountPanel() {
    var area = $('.map-area');
    if (!area || $('#gmRecentPanel')) return;
    var p = document.createElement('aside');
    p.id = 'gmRecentPanel';
    p.className = 'gm-rpanel';
    p.setAttribute('aria-label', '최근 인수·개발 기관별 그룹');
    p.innerHTML = panelHTML();
    area.appendChild(p);
    S.panel = p;
    var x = p.querySelector('[data-rp-close]');
    if (x) x.addEventListener('click', function (ev) { if (ev) ev.stopPropagation(); S.panelDismissed = true; p.classList.add('is-hidden'); });
    p.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-gm-recent-open]') : null;
      if (!b) return;
      ev.preventDefault(); ev.stopPropagation();
      var id = b.getAttribute('data-gm-recent-open');
      var r = recById(id); if (!r) return;
      if (!hasCoord(r)) { toast('좌표 미확인 — 지도에서 이 자산의 위치를 확인할 수 없습니다.', true); return; }
      var m = liveMap(); if (!m) return;
      var pos = new kakao.maps.LatLng(Number(r.lat), Number(r.lng));
      try { m.setLevel(4); m.panTo(pos); } catch (e) { /* noop */ }
      showRecItem(r, pos, m);
    });
  }

  function paintPanel() {
    if (!S.panel) return;
    if (!S.on || S.panelDismissed) { S.panel.classList.add('is-hidden'); return; }
    S.panel.classList.remove('is-hidden');
  }

  /* ── 레이어 그리기 ─────────────────────────────────────────────────── */
  function draw() {
    var map = liveMap();
    if (!map || typeof kakao === 'undefined' || !kakao.maps) return false;
    if (inSubtabMap()) { clearOverlays(); S.map = map; return true; }
    if (S.drawn && S.map === map) return true;
    clearOverlays();
    S.map = map;
    var gmap = {}, groups = [];
    rows().forEach(function (r) {
      if (!hasCoord(r)) return;
      var k = Number(r.lat).toFixed(5) + ',' + Number(r.lng).toFixed(5);
      if (!gmap[k]) { gmap[k] = []; groups.push(gmap[k]); }
      gmap[k].push(r);
    });
    groups.forEach(function (g) { makePin(g, map); });
    recRows().forEach(function (r) { if (hasCoord(r)) makeRecPin(r, map); });
    S.drawn = true;
    return true;
  }

  function turnOn(silent) {
    var map = liveMap();
    if (!map) { toast('카카오 지도를 불러온 뒤에 쓸 수 있습니다.', true); return; }
    if (inSubtabMap()) {
      try { if (window.NAI_GOVMOVE && window.NAI_GOVMOVE.mapClear) window.NAI_GOVMOVE.mapClear(); } catch (e0) { /* noop */ }
      try { if (window.naiMap && window.naiMap.focusIds) window.naiMap.focusIds([], ''); } catch (e1) { /* noop */ }
    }
    S.on = true;
    save();
    paint();
    draw();
    S.panelDismissed = false;
    paintPanel();
    if (!silent) toast('종전부동산·공공기관 레이어를 켰습니다 — 종전부동산 100건과 최근 인수·개발 48건(기관별 그룹)을 보여 줍니다.');
  }
  function turnOff(silent) {
    S.on = false;
    save();
    clearOverlays();
    paint();
    paintPanel();
    if (!silent) toast('종전부동산·공공기관 레이어를 껐습니다.');
  }
  function toggle() { if (S.on) turnOff(false); else turnOn(false); }

  function paint() {
    if (!S.btn) return;
    S.btn.classList.toggle('on', !!S.on);
    S.btn.setAttribute('aria-pressed', String(!!S.on));
    S.btn.title = S.on
      ? '종전부동산·공공기관 레이어 끄기'
      : '종전부동산·공공기관 레이어 켜기 — 지방이전 종전부동산 100건·하위 보유 부동산과 최근 인수·개발 48건을 지도에 표시';
  }

  function mount() {
    mountPanel();
    var tools = $('.map-tools');
    if (!tools || $('#btnGovMoveLayer')) return;
    var b = document.createElement('button');
    b.id = 'btnGovMoveLayer';
    b.type = 'button';
    b.className = 'map-btn gm-layer';
    b.textContent = '🏛️ 종전부동산 / 공공기관';
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', toggle);
    tools.appendChild(b);
    S.btn = b;
    S.on = saved();
    paint();
  }

  /* 지도 인스턴스가 바뀌면(탭 전환·재시도·모바일 레이아웃) 새 지도에 핀을 다시 얹습니다. */
  function sync() {
    if (!S.btn) { mount(); }
    if (!S.panel) mountPanel();
    if (!S.on) {
      if (S.overlays.length || S.info || S.subOverlays.length || S.rOverlays.length || S.rInfo) clearOverlays();
      paintPanel();
      return;
    }
    paintPanel();
    var map = liveMap();
    if (!map) return;
    if (inSubtabMap()) { if (S.drawn || S.overlays.length) clearOverlays(); S.map = map; return; }
    if (!S.drawn || S.map !== map) draw();
  }

  window.NAI_GOVMOVE_LAYER = {
    toggle: toggle,
    on: function () { return !!S.on; },
    showSub: showSub,
    showRecent: showRecent,
    recentItems: recRows,
    refresh: function () { S.drawn = false; if (S.on) draw(); },
    status: function () { return { on: !!S.on, pins: S.overlays.length, recentPins: S.rOverlays.length, drawn: S.drawn }; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  setTimeout(mount, 1200);
  setInterval(sync, 1200);

  /* 지도 클릭 → 열린 카드 닫기 */
  function bindMapClick() {
    var st = appState();
    if (!st || !st.map || st.map === bindMapClick._m) return;
    bindMapClick._m = st.map;
    try {
      kakao.maps.event.addListener(st.map, 'click', function () { closeInfo(); clearRecentCard(); });
    } catch (e) { /* noop */ }
  }
  setInterval(bindMapClick, 1500);
})();
