/* =========================================================================
   🗺️ 지적도 레이어 — 카카오 지적편집도(USE_DISTRICT) 오버레이 토글
   -------------------------------------------------------------------------
   · 카카오맵 JS SDK 는 지적편집도 타일을 '오버레이 지도 타입'으로 제공합니다.
     켜면 일반/위성 지도 위에 필지 경계·지번과 용도지역 색·이름이 함께 표시됩니다.
     (별도 인증키·서버 호출 없음 — 카카오 타일 서버가 그대로 서빙)
   · 적용 범위는 지도 화면 전체입니다(18블록 전용 아님). 화면·모드가 바뀌어도
     같은 지도 인스턴스(state.map)를 쓰므로 그대로 유지됩니다.
   · 기본값은 꺼짐 — 켠 사람만 다음 접속 때 복원됩니다(localStorage).
   · 카카오 고지: "지적편집도는 현행 지적 정보와 일치하지 않을 수 있으며
     참고 이외의 용도로 사용할 수 없습니다." → 켤 때 한 번 안내합니다.
   2026-12-10
   ========================================================================= */
(function () {
  var CFG = window.NAI_MAP_CONFIG || {};
  var STORE_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':cad-layer:v1';
  var S = { on: false, map: null, btn: null, told: false, added: false };

  function $(sel) { return document.querySelector(sel); }

  /* 앱 상태에서 지도 인스턴스를 가져옵니다 (app.js 가 window.naiMap.state 로 노출). */
  function appState() {
    return (window.naiMap && window.naiMap.state) || null;
  }
  function currentMap() {
    var st = appState();
    if (!st || !st.mapReady || !st.map) return null;
    return st.map;
  }
  function hasKakao() {
    return typeof kakao !== 'undefined' && kakao.maps && kakao.maps.MapTypeId &&
      kakao.maps.MapTypeId.USE_DISTRICT !== undefined;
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

  function paint() {
    if (!S.btn) return;
    S.btn.classList.toggle('on', !!S.on);
    S.btn.setAttribute('aria-pressed', String(!!S.on));
    S.btn.title = S.on
      ? '지적도 끄기 — 필지 경계·지번·용도지역 표시를 끕니다'
      : '지적도 켜기 — 필지 경계·지번·용도지역을 카카오 지적편집도로 표시 (참고용)';
  }

  function save() {
    try { localStorage.setItem(STORE_KEY, S.on ? '1' : '0'); } catch (e) { /* noop */ }
  }
  function saved() {
    try { return localStorage.getItem(STORE_KEY) === '1'; } catch (e) { return false; }
  }

  /* 지도 인스턴스에 현재 상태를 반영합니다. 지도가 다시 만들어졌으면 새 지도에 다시 붙입니다.
     꺼짐 상태에서는 아무것도 호출하지 않습니다(켠 적 있을 때만 걷어냅니다) — 첫 로딩에
     불필요한 오버레이 조작이 없도록. */
  function apply() {
    var map = currentMap();
    if (!map || !hasKakao()) { S.map = map; paint(); return; }
    if (map !== S.map) { S.map = map; S.added = false; }
    try {
      if (S.on) {
        if (!S.added) { map.addOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT); S.added = true; }
      } else if (S.added) {
        map.removeOverlayMapTypeId(kakao.maps.MapTypeId.USE_DISTRICT);
        S.added = false;
      }
    } catch (e) { /* SDK 미지원·지도 소멸 — 조용히 무시하고 다음 동기화에서 재시도 */ }
    paint();
  }

  function toggle() {
    var map = currentMap();
    if (!map) { toast('카카오 지도를 불러온 뒤에 쓸 수 있습니다.', true); return; }
    if (!hasKakao()) { toast('이 브라우저에서는 지적도를 표시할 수 없습니다.', true); return; }
    S.on = !S.on;
    apply();
    save();
    if (S.on && !S.told) {
      S.told = true;
      toast('지적도(카카오 지적편집도)를 켰습니다 — 참고용이며, 정확한 지적·용도지역은 공부 열람으로 확인하세요.');
    }
  }

  function mount() {
    var tools = $('.map-tools');
    if (!tools || $('#btnCadLayer')) return;
    var b = document.createElement('button');
    b.id = 'btnCadLayer';
    b.type = 'button';
    b.className = 'map-btn cad-layer';
    b.textContent = '🗺️ 지적도';
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', toggle);
    var seg = $('#mapTypeSeg');
    if (seg && seg.parentNode === tools) tools.insertBefore(b, seg.nextSibling);
    else tools.appendChild(b);
    S.btn = b;

    S.on = saved();          /* 기본값 꺼짐 — 켠 적이 있는 사람만 복원 */
    apply();
    paint();
  }

  /* 지도는 조건(탭 전환·재시도·모바일 레이아웃)에 따라 다시 만들어질 수 있습니다.
     값싼 동기화로 새 인스턴스를 따라가며 오버레이를 다시 붙입니다. */
  function sync() {
    if (!S.btn) { mount(); return; }
    var map = currentMap();
    if (map !== S.map) apply();
  }

  window.NAI_CAD = {
    toggle: toggle,
    isOn: function () { return S.on; },
    apply: apply,
    sync: sync
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  setTimeout(mount, 1200);          /* app.js·shell.js 초기화가 늦게 끝나는 경우 대비 */
  setInterval(sync, 1500);
})();
