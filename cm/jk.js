/* =========================================================================
   JK 캐피탈마켓 2027 (JK Capital Markets 2027) — jk.js
   -------------------------------------------------------------------------
   단독 페이지의 껍데기(접속 게이트 · 상단 바 · 데이터 연결 · 아티클 본문).

   · 데이터는 딜브릿지와 **같은 비공개 시트**를 같은 Apps Script 로 읽습니다
     (config.js 의 SYNC_URL). 새 저장소를 만들지 않습니다.
   · 접속은 캐피탈마켓 팀 접속코드(내부 세션) 또는 관리자 코드만 허용합니다.
     외부·비로그인은 게이트에서 막힙니다.
   · 토큰은 본 사이트와 같은 키(nai-map:token:v1)에 저장해, 이미 로그인한
     브라우저에서는 다시 입력하지 않아도 됩니다.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var SYNC = String(CFG.SYNC_URL || '').trim();
  var TOKEN_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':token:v1';
  var CACHE_KEY = 'jk-cm:assets:v1';
  var CACHE_MAX_AGE = 1000 * 60 * 60 * 12;   /* 12시간 — 지나면 캐시를 쓰지 않습니다 */

  var ME = null, ROLE = 'external', ASSETS = [], BOOTED = false, LOADING = false;
  window.JK = window.JK || { me: null, role: 'external' };

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function token() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function setToken(t) { try { localStorage.setItem(TOKEN_KEY, t); } catch (e) { } }
  function delToken() { try { localStorage.removeItem(TOKEN_KEY); } catch (e) { } }
  function normCode(s) { return String(s || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase(); }
  function sha256Hex(text) {
    if (!(window.crypto && window.crypto.subtle)) {
      return Promise.reject(new Error('이 주소에서는 접속코드를 쓸 수 없습니다 — https 로 열어 주세요.'));
    }
    var buf = new TextEncoder().encode(text);
    return window.crypto.subtle.digest('SHA-256', buf).then(function (h) {
      return Array.prototype.map.call(new Uint8Array(h), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }
  function codeToToken(code) {
    var raw = String(code || '').trim();
    if (normCode(raw).length >= 40) return Promise.resolve(raw);
    return sha256Hex('nai-asset-map:' + normCode(raw));
  }

  /* ── 알림·상태 표시 ─────────────────────────────────────────────────── */
  var toastT = null;
  function toast(msg, err) {
    var el = $('#jkToast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'jk-toast is-on' + (err ? ' is-err' : '');
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.className = 'jk-toast'; }, 3200);
  }
  function status(text, bad) {
    var el = $('#jkRole');
    if (!el) return;
    el.textContent = text;
    el.className = 'jk-chip' + (bad ? ' is-bad' : '');
  }

  /* ── 데이터 ────────────────────────────────────────────────────────── */
  function keepCm(a) {
    var f = a && a.facts;
    if (typeof f === 'string') { try { f = JSON.parse(f); } catch (e) { return false; } }
    if (!Array.isArray(f)) return false;
    for (var i = 0; i < f.length; i++) {
      var L = String((f[i] && f[i].label) || '');
      if (L.indexOf('CM·') === 0) return true;
    }
    return false;
  }
  function slim(list) {
    return (list || []).filter(keepCm);
  }
  function cacheSave(list) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), assets: list })); } catch (e) { /* 용량 초과 — 캐시 생략 */ }
  }
  function cacheLoad() {
    try {
      var o = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (!o || !Array.isArray(o.assets) || !o.assets.length) return null;
      if (Date.now() - (o.at || 0) > CACHE_MAX_AGE) return null;
      return o;
    } catch (e) { return null; }
  }

  function roleOf(r) {
    var s = String(r || '');
    if (s === 'admin') return 'admin';
    if (s === 'internal' || s === 'readonly') return 'internal';
    return 'external';
  }
  function roleLabel() {
    return ROLE === 'admin' ? '관리자' : ROLE === 'internal' ? 'CM팀' : '외부';
  }

  function connect(t) {
    if (!SYNC) return Promise.reject(new Error('SYNC_URL 이 없습니다.'));
    var u = SYNC + (SYNC.indexOf('?') < 0 ? '?' : '&') + 'token=' + encodeURIComponent(t);
    return fetch(u, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || j.ok !== true) throw new Error((j && j.error === 'unauthorized') ? 'unauthorized' : ((j && j.error) || 'server_error'));
      var ro = roleOf(j.role);
      if (ro !== 'admin' && ro !== 'internal') throw new Error('forbidden_role');
      if (!Array.isArray(j.assets) || !j.assets.length) throw new Error('empty');
      ROLE = ro;
      ME = j.me || null;
      ASSETS = slim(j.assets);
      setToken(t);
      cacheSave(ASSETS);
      return true;
    });
  }

  /* cm2027.js 가 읽는 공통 상태 — 본 사이트의 naiMap 과 같은 모양 */
  function publish() {
    window.naiMap = window.naiMap || {};
    window.naiMap.state = { assets: ASSETS };
    window.naiMap.role = function () { return ROLE; };
    window.naiMap.isAdmin = function () { return ROLE === 'admin'; };
    window.JK.me = ME;
    window.JK.role = ROLE;
  }

  function paintTop() {
    var who = $('#jkMe');
    if (who) who.textContent = ME ? (ME.name || '') + (ME.company ? ' · ' + ME.company : '') : '';
    status(roleLabel() + ' 세션');
    var chip = $('#jkRole');
    if (chip) chip.title = ROLE === 'admin' ? '관리자 코드 — 메인 타겟(★)까지 보입니다' : 'CM팀 코드 — 메인 타겟(★)·연락처는 숨김';
  }

  function render() {
    var host = $('#jkApp');
    if (!host) return;
    if (!window.NAI_CM || !window.NAI_CM.mount) { host.innerHTML = '<p class="jk-load">화면 스크립트를 불러오지 못했습니다. 새로고침해 주세요.</p>'; return; }
    window.NAI_CM.mount(host);
    paintTop();
    BOOTED = true;
  }

  var t0 = 0;
  function load(fresh) {
    if (LOADING) return;
    LOADING = true;
    t0 = Date.now();
    hideGate();
    try { window.scrollTo(0, 0); } catch (e) { }
    status('데이터 불러오는 중…');
    connect(token()).then(function () {
      publish();
      render();
      var sec = Math.round((Date.now() - t0) / 100) / 10;
      status(roleLabel() + ' 세션 · 반영 ' + sec + '초');
      $('#jkRole').title = '자산 ' + ASSETS.length + '건(CM 라벨 보유) · 기준일 2026-12-12';
      if (!fresh) toast('시트에서 최신 데이터를 받았습니다.');
    }).catch(function (e) {
      var m = String((e && e.message) || e || '');
      if (m === 'forbidden_role') {
        delToken();
        showGate('이 페이지는 캐피탈마켓 팀 접속코드로만 열립니다.');
      } else if (m === 'unauthorized') {
        delToken();
        showGate('접속코드가 올바르지 않습니다.');
      } else if (m === 'empty') {
        showGate('접속은 됐지만 표시할 CM 데이터가 없습니다. 코드를 확인해 주세요.');
      } else {
        showGate('연결하지 못했습니다 — ' + m);
      }
    }).then(function () { LOADING = false; });
  }

  /* ── 접속 게이트 ───────────────────────────────────────────────────── */
  function hideGate() {
    var g = $('#jkGate');
    if (g) g.classList.add('hidden');
  }
  function showGate(msg) {
    var g = $('#jkGate');
    if (!g) return;
    g.classList.remove('hidden');
    var err = $('#jkGateErr');
    if (err) { err.textContent = msg || ''; err.classList.toggle('hidden', !msg); }
    status('접속 필요', true);
    var who = $('#jkMe'); if (who) who.textContent = '';
    var code = $('#jkCode');
    if (code) setTimeout(function () { try { code.focus({ preventScroll: true }); } catch (e) { } }, 80);
  }
  function bindGate() {
    var f = $('#jkGateForm');
    if (!f) return;
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var code = ($('#jkCode') || {}).value || '';
      var err = $('#jkGateErr');
      var btn = $('#jkGateGo');
      if (!normCode(code)) { if (err) { err.textContent = '접속코드를 입력하세요.'; err.classList.remove('hidden'); } return; }
      if (btn) { btn.disabled = true; btn.textContent = '확인 중…'; }
      codeToToken(code).then(function (t) {
        return connect(t).then(function () {
          publish();
          hideGate();
          render();
          paintTop();
          status(roleLabel() + ' 세션');
          toast('접속했습니다 — 시트 데이터를 반영했습니다.');
          try { window.scrollTo(0, 0); } catch (e) { }
        });
      }).then(function () {
        if (btn) { btn.disabled = false; btn.textContent = '입장'; }
        var c = $('#jkCode'); if (c) c.value = '';
      }).catch(function (e) {
        if (btn) { btn.disabled = false; btn.textContent = '입장'; }
        var m = String((e && e.message) || e || '');
        var msg = m === 'forbidden_role' ? '이 페이지는 캐피탈마켓 팀 접속코드로만 열립니다.'
          : m === 'unauthorized' ? '접속코드가 올바르지 않습니다.'
            : m === 'empty' ? '접속은 됐지만 표시할 CM 데이터가 없습니다.'
              : '연결하지 못했습니다 — ' + m;
        showGate(msg);
      });
    });
  }

  /* ── 아티클 본문 ───────────────────────────────────────────────────── */
  function openArticle(id) {
    var box = $('#jkArt');
    if (!box) return;
    var arts = (window.NAI_CM && window.NAI_CM.state && window.NAI_CM.state.arts) || [];
    var a = null;
    for (var i = 0; i < arts.length; i++) if (String(arts[i].id) === String(id)) { a = arts[i]; break; }
    if (!a) { toast('아티클을 찾지 못했습니다.', true); return; }
    var tags = String(a.tags || '').split(/[,\s]+/).filter(Boolean);
    box.innerHTML = '<div class="jk-art-card" role="dialog" aria-modal="true" aria-label="아티클 본문">' +
      '<div class="jk-art-h"><div><span class="jk-art-date">' + esc(a.date || '') + '</span>' +
      '<h2>' + esc(String(a.title || '').replace(/<[^>]*>/g, '')) + '</h2></div>' +
      '<button class="jk-art-x" id="jkArtX" aria-label="닫기">×</button></div>' +
      (tags.length ? '<div class="jk-art-tags">' + tags.slice(0, 12).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="jk-art-body">' + String(a.body || a.summary || '') + '</div>' +
      '<div class="jk-art-foot">출처: 아티클 DB(articles 시트) · ' + esc(a.date || '') + '</div>' +
      '</div>';
    box.classList.remove('hidden');
    document.body.classList.add('jk-lock');
    try { box.scrollTop = 0; } catch (e) { }
  }
  function closeArticle() {
    var box = $('#jkArt');
    if (box) { box.classList.add('hidden'); box.innerHTML = ''; }
    document.body.classList.remove('jk-lock');
  }

  /* ── 시작 ──────────────────────────────────────────────────────────── */
  function boot() {
    window.JK = window.JK || {};
    window.JK.me = null;
    window.JK.role = 'external';
    window.JK.openArticle = openArticle;
    window.JK.reload = function () { load(true); };
    window.naiToast = toast;

    bindGate();
    var t = token();
    if (!t) { showGate(''); return; }

    /* 캐시가 있으면 먼저 보여 주고, 시트 응답이 오면 다시 그립니다 (18MB 응답 대기 완화) */
    var c = cacheLoad();
    if (c) {
      ASSETS = c.assets;
      publish();
      render();
      status('저장된 화면 · 시트 확인 중…');
    } else {
      var host = $('#jkApp');
      if (host) host.innerHTML = '<p class="jk-load">시트에서 데이터를 불러오는 중입니다… (처음에는 10초 안팎 걸립니다)</p>';
    }
    load(true);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeArticle();
    });
    document.addEventListener('click', function (e) {
      if (e.target && e.target.id === 'jkArtX') closeArticle();
      if (e.target && e.target.id === 'jkArt') closeArticle();
    });
    var rl = $('#jkReload');
    if (rl) rl.addEventListener('click', function () { load(true); toast('시트에서 다시 받는 중…'); });
    var lo = $('#jkLogout');
    if (lo) lo.addEventListener('click', function () {
      delToken(); ROLE = 'external'; ME = null; ASSETS = [];
      publish(); showGate('접속을 종료했습니다.');
      var host = $('#jkApp'); if (host) host.innerHTML = '';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
