/* =============================================================================
   딜브릿지 (DealBridge) — db-3d-view.js  (2027-01-01)
   -----------------------------------------------------------------------------
   물건 상세 패널에 「📐 실내외 3D 시뮬레이션」 버튼을 붙이고 오버레이로 엽니다.
     · 스펙: db-3dspec.js (NAI_3DSPEC.fromAsset) — 규모(scale_info)·facts 만 사용
     · 렌더: db-3d-sim.js (NAI3DSIM) — three.js r147 + OrbitControls, 외부 서버 없음
     · app.js · shell.js 는 건드리지 않습니다(db-teaser.js 와 같은 방식으로
       MutationObserver + 이벤트 위임으로 버튼만 직접 붙입니다).
   원칙
     · 값은 물건 데이터에 적힌 것만 씁니다. 면적이 없으면 매스를 만들지 않고
       '면적 미확인' 안내만 띄웁니다(임의 수치를 만들지 않음).
     · 캐피탈마켓·NBL 실내외 3D 시뮬레이션과 같은 모듈·같은 양식입니다.
   공개 API
     window.DB_3DVIEW.open(assetId?)   해당 물건(또는 현재 선택 물건)으로 열기
     window.DB_3DVIEW.close()          닫기
     window.DB_3DVIEW.spec(assetId?)   스펙(검증용)
   ========================================================================== */
(function () {
  'use strict';

  var OV_ID = 'db3dSimOv';
  var HOST_ID = 'db3dSimHost';
  var S = { ov: null, inst: null, assetId: '' };

  function $(s, r) { try { return (r || document).querySelector(s); } catch (e) { return null; } }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function toast(msg, err) {
    try { if (window.naiToast) { window.naiToast(msg, !!err); return; } } catch (e) { /* noop */ }
  }
  function appState() {
    try { return (window.naiMap && window.naiMap.state) || {}; } catch (e) { return {}; }
  }
  function assetById(id) {
    var s = appState();
    if (!id) return null;
    if (s.index && s.index[id]) return s.index[id];
    if (Array.isArray(s.assets)) {
      for (var i = 0; i < s.assets.length; i++) {
        if (s.assets[i] && String(s.assets[i].id) === String(id)) return s.assets[i];
      }
    }
    return null;
  }
  function selectedId() {
    var s = appState();
    return s.selectedId ? String(s.selectedId) : '';
  }

  function buildSpec(a) {
    if (!a) return null;
    if (!window.NAI_3DSPEC || !window.NAI_3DSPEC.fromAsset) return null;
    try { return window.NAI_3DSPEC.fromAsset(a, { lat: a.lat, lng: a.lng }); } catch (e) { return null; }
  }

  function close() {
    if (S.inst) { try { S.inst.destroy(); } catch (e) { /* noop */ } S.inst = null; }
    if (S.ov && S.ov.parentNode) S.ov.parentNode.removeChild(S.ov);
    S.ov = null;
    document.removeEventListener('keydown', onKey, true);
  }
  function onKey(ev) {
    if (!ev || ev.key !== 'Escape') return;
    if (S.ov) { ev.preventDefault(); ev.stopPropagation(); close(); }
  }

  function open(assetId) {
    var id = assetId ? String(assetId) : selectedId();
    var a = id ? assetById(id) : null;
    if (!a) { toast('먼저 물건을 선택해 주세요.', true); return; }
    if (!window.NAI3DSIM) { toast('3D 시뮬레이션 모듈을 불러오지 못했습니다 — 새로 고침해 주세요.', true); return; }
    if (S.ov) close();
    var spec = buildSpec(a);
    if (!spec) { toast('물건 스펙을 읽지 못했습니다.', true); return; }

    var ov = document.createElement('div');
    ov.className = 'db3sim'; ov.id = OV_ID;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-label', '실내외 3D 시뮬레이션');
    ov.innerHTML = '<div class="db3sim-bar"><b>📐 ' + esc(spec.name || a.name || '') + '</b>' +
      '<span class="db3sim-sub">실내외 3D 시뮬레이션 · 물건 스펙 기반 추정 모델</span><span class="sp"></span>' +
      '<button type="button" class="db3sim-x" data-db3simx>닫기 ✕</button></div>' +
      '<div class="db3sim-host" id="' + HOST_ID + '"></div>';
    document.body.appendChild(ov);
    S.ov = ov;
    document.addEventListener('keydown', onKey, true);
    ov.querySelector('[data-db3simx]').addEventListener('click', function (e) { if (e) e.stopPropagation(); close(); });

    var specForSim = spec;
    if (!(spec.footprintM2 > 0)) {
      specForSim = { origin: 'asset', key: spec.key, name: spec.name, address: spec.address, lat: spec.lat, lng: spec.lng, sec: spec.sec, gate: '면적 미확인 — 이 물건은 3D 매스를 만들 수 없습니다' };
    }
    var inst = null;
    try { inst = window.NAI3DSIM.mount('#' + HOST_ID, { spec: specForSim }); }
    catch (e) {
      toast('3D 시뮬레이션을 열지 못했습니다: ' + (e && e.message ? e.message : e), true);
      close();
      return;
    }
    S.inst = inst;
    S.assetId = id;
  }

  /* ───────────────────────────── 버튼 주입 ───────────────────────────── */
  function removeBtn() {
    var b = document.querySelectorAll('.db3d-open-btn, .db3d-city-btn');
    Array.prototype.forEach.call(b, function (el) { if (el && el.parentNode) el.parentNode.removeChild(el); });
  }
  function inject() {
    var dp = document.getElementById('detailPanel');
    if (!dp || dp.classList.contains('hidden') || dp.querySelector('#assetForm')) { removeBtn(); return; }
    var acts = dp.querySelector('.detail-actions');
    if (!acts) return;
    var id = selectedId();
    var a = assetById(id);
    if (!a) return;
    /* 🧊 3D 입체 보기 — 물건 매스 + 주변 건물·도로·시간대 조명 (2027-01-02 · NAI_DB3D) */
    if (!acts.querySelector('.db3d-city-btn') && window.NAI_DB3D) {
      var c = document.createElement('button');
      c.type = 'button'; c.className = 'action-btn db3d-city-btn'; c.setAttribute('data-db3d-city', id);
      c.title = '이 물건의 매스와 주변 건물·도로를 3D 입체로 봅니다 — 주간/노을/야간 조명 · 포르쉐타워 3D와 같은 방식(외부 키 없이 동작)';
      c.textContent = '🧊 3D 입체 보기';
      acts.appendChild(c);
    }
    if (acts.querySelector('.db3d-open-btn')) return;
    var on = !!specFootprint(a);
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'action-btn db3d-open-btn'; b.setAttribute('data-db3d-open', '1');
    b.setAttribute('data-db3d-id', id);
    b.title = on ? '물건 스펙(연면적·대지·층수)으로 실내외 3D 모델을 만들어 봅니다 — 도면(DXF·이미지)을 올려 실제 평면으로 바꿀 수 있습니다'
      : '면적 미확인 — 시뮬레이션을 열면 사유를 보여 주고 도면(DXF·이미지)으로 직접 만들 수 있습니다';
    b.textContent = '📐 실내외 3D 시뮬레이션';
    acts.appendChild(b);
  }
  function specFootprint(a) {
    var sp = buildSpec(a);
    return !!(sp && sp.footprintM2 > 0);
  }

  var injTimer = null;
  function scheduleInject() { if (injTimer) return; injTimer = setTimeout(function () { injTimer = null; inject(); }, 30); }

  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var c = t.closest('[data-db3d-city]');
    if (c) {
      e.preventDefault(); e.stopPropagation();
      var cid = c.getAttribute('data-db3d-city') || selectedId();
      if (window.NAI_DB3D && typeof window.NAI_DB3D.open === 'function') {
        try { window.NAI_DB3D.open({ assetId: cid }); } catch (eC) { /* noop */ }
      } else { toast('3D 입체 보기 엔진을 불러오지 못했습니다 — 새로 고침해 주세요.', true); }
      return;
    }
    var b = t.closest('[data-db3d-open]');
    if (b) { e.preventDefault(); e.stopPropagation(); open(b.getAttribute('data-db3d-id') || selectedId()); return; }
  }

  function init() {
    try {
      var mo = new MutationObserver(scheduleInject);
      var dp = document.getElementById('detailPanel');
      if (dp) mo.observe(dp, { childList: true, subtree: true });
      var bo = new MutationObserver(scheduleInject);
      bo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    } catch (e) { /* noop */ }
    document.addEventListener('click', onClick, true);
    inject();
    /* 상세 패널이 열린 뒤 state 만 바뀌는 경우까지 따라가도록 가벼운 재시도 */
    setInterval(scheduleInject, 900);
  }

  window.DB_3DVIEW = {
    open: open,
    close: close,
    spec: function (assetId) { var id = assetId ? String(assetId) : selectedId(); return buildSpec(assetById(id)); },
    state: S
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
