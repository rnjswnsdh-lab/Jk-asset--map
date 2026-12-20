/* =========================================================================
   딜브릿지 (DealBridge) — roadview_panel.js
   📷 로드뷰 — 카카오 로드뷰 전체 화면 패널 (2026-12-19)
   -------------------------------------------------------------------------
   · 진입점 ① 물건 상세 패널의 [📷 로드뷰] 버튼 (📍 위치 확인 옆 · 좌표 없으면 비활성)
     ② 🧪 3D 시범 화면 HUD 의 [📷 로드뷰] 버튼 (pilot3d.js → NAI_ROADVIEW.open)
   · 이미 로드된 카카오맵 SDK 의 kakao.maps.Roadview · kakao.maps.RoadviewClient 를 씁니다
     (별도 키 불필요). SDK 가 없으면 안전하게 안내만 하고 끝냅니다.
   · getNearestPanoId(position, 50) → 없으면 150m 재시도 →
     그래도 없으면 "주변에 카카오 로드뷰 촬영 지점이 없습니다" 안내(토스트 + 패널 메시지).
   · 패널은 오버레이 모달(모바일 390px 포함 전체 화면) · 닫기 × · ESC · 바깥 클릭으로 닫힘.
   공개 API: window.NAI_ROADVIEW = { open({lat,lng,name}), openForAsset(a), close(), isOpen() }
   ========================================================================= */
(function () {
  'use strict';

  var MODAL_ID = 'rvmModal';
  var state = { open: false, rv: null, client: null, token: 0, timer: 0, onClose: null };

  function $(s, r) { return (r || document).querySelector(s); }
  function toast(msg, isErr) {
    if (window.naiToast) { try { window.naiToast(msg, isErr); return; } catch (e) { /* noop */ } }
    var el = $('#toast'); if (!el) return;
    el.textContent = msg; el.className = 'toast' + (isErr ? ' err' : '');
    el.classList.remove('hidden');
    setTimeout(function () { el.classList.add('hidden'); }, 3200);
  }
  function hasKakaoRoadview() {
    try {
      return !!(window.kakao && window.kakao.maps &&
        typeof window.kakao.maps.Roadview === 'function' &&
        typeof window.kakao.maps.RoadviewClient === 'function');
    } catch (e) { return false; }
  }

  function ensureModal() {
    var el = document.getElementById(MODAL_ID);
    if (el) return el;
    el = document.createElement('div');
    el.id = MODAL_ID;
    el.className = 'rvm-overlay hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '카카오 로드뷰');
    el.innerHTML = [
      '<div class="rvm-shell">',
      '  <div class="rvm-head">',
      '    <div class="rvm-title"><span class="rvm-ic">📷</span><b>로드뷰</b><span class="rvm-sub" id="rvmSub"></span></div>',
      '    <button type="button" class="rvm-x" id="rvmClose" aria-label="로드뷰 닫기" title="닫기">×</button>',
      '  </div>',
      '  <div class="rvm-body">',
      '    <div id="rvmView" class="rvm-view"></div>',
      '    <div id="rvmMsg" class="rvm-msg hidden" role="alert"></div>',
      '  </div>',
      '  <div class="rvm-foot"><span>카카오 로드뷰 · 파노라마는 촬영 시점의 모습입니다.</span><span id="rvmCoord" class="rvm-coord"></span></div>',
      '</div>'
    ].join('\n');
    document.body.appendChild(el);
    el.addEventListener('click', function (e) { if (e.target === el) close(); });
    $('#rvmClose', el).addEventListener('click', close);
    /* ESC — 3D·상세 패널 등 뒤 화면의 ESC 처리보다 먼저 가로채 로드뷰만 닫습니다 (캡처 단계) */
    window.addEventListener('keydown', function (e) {
      if (!state.open || e.key !== 'Escape') return;
      try { e.stopPropagation(); e.preventDefault(); } catch (e2) { /* noop */ }
      close();
    }, true);
    return el;
  }

  function showMsg(text) {
    var el = document.getElementById(MODAL_ID);
    if (!el) return;
    var msg = $('#rvmMsg', el);
    if (!msg) return;
    msg.textContent = text;
    msg.classList.remove('hidden');
  }
  function hideMsg() {
    var el = document.getElementById(MODAL_ID);
    if (!el) return;
    var msg = $('#rvmMsg', el);
    if (msg) { msg.classList.add('hidden'); msg.textContent = ''; }
  }
  function relayout() {
    if (!state.rv) return;
    var run = function () { try { state.rv.relayout(); } catch (e) { /* noop */ } };
    run();
    if (window.requestAnimationFrame) window.requestAnimationFrame(run);
    setTimeout(run, 150);
    setTimeout(run, 450);
  }
  function applyPano(panoId, pos) {
    try {
      state.rv.setPanoId(panoId, pos);
      try { state.rv.setViewpoint({ pan: 0, tilt: 0, zoom: 0 }); } catch (e0) { /* noop */ }
      hideMsg();
      relayout();
    } catch (e) {
      showMsg('로드뷰를 표시하지 못했습니다.');
      toast('로드뷰를 표시하지 못했습니다.', true);
    }
  }
  function showNoPano() {
    showMsg('주변에 카카오 로드뷰 촬영 지점이 없습니다');
    toast('주변에 카카오 로드뷰 촬영 지점이 없습니다', true);
  }

  /* ── 열기 ─────────────────────────────────────────────────────────────── */
  function open(opts) {
    opts = opts || {};
    var lat = Number(opts.lat), lng = Number(opts.lng);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) < 0.01 || Math.abs(lng) < 0.01) {
      toast('좌표가 없어 로드뷰를 열 수 없습니다.', true);
      return false;
    }
    if (!hasKakaoRoadview()) {
      toast('카카오 로드뷰를 불러오지 못했습니다 — 카카오맵 SDK가 준비된 뒤 다시 시도해 주세요.', true);
      return false;
    }
    var el = ensureModal();
    var view = $('#rvmView', el);
    $('#rvmSub', el).textContent = opts.name ? String(opts.name) : '';
    $('#rvmCoord', el).textContent = lat.toFixed(5) + ', ' + lng.toFixed(5);
    el.classList.remove('hidden');
    document.body.classList.add('rvm-open');
    state.open = true;
    hideMsg();
    try {
      if (!state.rv) state.rv = new window.kakao.maps.Roadview(view);
      if (!state.client) state.client = new window.kakao.maps.RoadviewClient();
    } catch (e) {
      state.open = false;
      el.classList.add('hidden');
      document.body.classList.remove('rvm-open');
      toast('로드뷰를 초기화하지 못했습니다 — 잠시 후 다시 시도해 주세요.', true);
      return false;
    }
    relayout();
    var pos = new window.kakao.maps.LatLng(lat, lng);
    var my = ++state.token;
    showMsg('로드뷰를 찾는 중…');
    clearTimeout(state.timer);
    state.timer = setTimeout(function () {
      if (my !== state.token || !state.open) return;
      showMsg('로드뷰 응답이 없습니다 — 잠시 후 다시 시도해 주세요.');
    }, 9000);
    try {
      state.client.getNearestPanoId(pos, 50, function (panoId) {
        if (my !== state.token || !state.open) return;
        if (panoId !== null && panoId !== undefined) { clearTimeout(state.timer); applyPano(panoId, pos); return; }
        /* 50m 안에 없으면 150m 까지 넓혀 재시도 */
        state.client.getNearestPanoId(pos, 150, function (panoId2) {
          if (my !== state.token || !state.open) return;
          clearTimeout(state.timer);
          if (panoId2 !== null && panoId2 !== undefined) { applyPano(panoId2, pos); return; }
          showNoPano();
        });
      });
    } catch (e2) {
      clearTimeout(state.timer);
      showMsg('로드뷰를 불러오지 못했습니다.');
      toast('로드뷰를 불러오지 못했습니다.', true);
    }
    return true;
  }

  function close() {
    if (!state.open) return;
    state.open = false;
    state.token++;
    clearTimeout(state.timer);
    var el = document.getElementById(MODAL_ID);
    if (el) el.classList.add('hidden');
    document.body.classList.remove('rvm-open');
    /* 2026-12-20 — 지도 로드뷰 도로 오버레이(ROADVIEW)를 닫을 때 함께 끕니다 */
    if (typeof state.onClose === 'function') { try { state.onClose(); } catch (e) { /* noop */ } }
  }

  function openForAsset(a) {
    if (!a) return false;
    return open({ lat: a.lat, lng: a.lng, name: a.name || a.address || '' });
  }

  /* ── 물건 상세 패널 [📷 로드뷰] 버튼 주입 ────────────────────────────── */
  function currentAsset() {
    try {
      var st = window.naiMap && window.naiMap.state;
      if (!st || !st.selectedId || !st.index) return null;
      return st.index[st.selectedId] || null;
    } catch (e) { return null; }
  }

  function injectDetailButton() {
    var acts = document.querySelector('.detail-actions');
    if (!acts) return;
    var a = currentAsset();
    var has = !!(a && a.lat && a.lng);
    var b = acts.querySelector('[data-roadview]');
    if (!b) {
      var anchor = acts.querySelector('button[data-act="locate"]');
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'action-btn rv-open';
      b.setAttribute('data-roadview', '1');
      b.innerHTML = '📷 로드뷰';
      if (anchor && anchor.parentNode === acts) {
        var after = anchor.nextElementSibling;
        if (after && after.classList.contains('locate-why')) anchor = after;
        acts.insertBefore(b, anchor.nextSibling);
      } else {
        acts.insertBefore(b, acts.firstChild);
      }
    }
    b.disabled = !has;
    if (has) {
      b.removeAttribute('aria-disabled');
      b.title = '이 물건 주변의 카카오 로드뷰를 엽니다';
    } else {
      b.setAttribute('aria-disabled', 'true');
      b.title = '좌표 없음 — 로드뷰를 열 수 없습니다';
    }
  }

  function mount() {
    injectDetailButton();
    if (window.MutationObserver) {
      var t = null;
      var mo = new MutationObserver(function () {
        clearTimeout(t);
        t = setTimeout(injectDetailButton, 120);
      });
      try { mo.observe(document.body, { childList: true, subtree: true }); } catch (e) { /* noop */ }
    }
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var b = t.closest('[data-roadview]');
      if (!b) return;
      if (b.disabled) return;
      e.preventDefault();
      var a = currentAsset();
      if (!a || !a.lat || !a.lng) { toast('좌표가 없어 로드뷰를 열 수 없습니다.', true); return; }
      openForAsset(a);
    });
  }

  window.NAI_ROADVIEW = {
    open: open,
    openForAsset: openForAsset,
    close: close,
    isOpen: function () { return !!state.open; },
    /* 패널이 닫힐 때 호출할 함수 — app.js 가 지도 로드뷰 오버레이를 함께 끕니다 (2026-12-20) */
    setOnClose: function (fn) { state.onClose = (typeof fn === 'function') ? fn : null; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
