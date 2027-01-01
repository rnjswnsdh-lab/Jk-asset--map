/* =========================================================================
   딜브릿지 — backnav.js (첫 화면 · 뒤로가기 공통 처리)
   -------------------------------------------------------------------------
   겪은 증상
   1) 즐겨찾기·새 탭으로 들어오면 홈이 아니라 지도가 먼저 떴습니다.   (11-28 수정)
   2) 창(모달)을 열었다가 뒤로가기를 누르면 창은 닫히고 홈으로 돌아오는 게
      아니라 브라우저가 사이트를 벗어났습니다.                        (11-28 수정)
   3) 그런데도 **폰(Android Chrome·삼성 인터넷·인앱 웹뷰)에서 열어 되돌아가면
      페이지 아웃**된다는 제보가 다시 왔습니다.                        (11-29 수정)

   11-28 코드의 문제 (원인)
   - 페이지 로드 직후(사용자 제스처 전) `history.pushState` 로 '바닥' 칸을 심었습니다.
     Android Chromium 은 **사용자 제스처 없이 만들어진 히스토리 칸을 뒤로가기에서
     건너뜁니다**(Browser History Manipulation Intervention). 그래서 심어 둔 칸이
     통째로 무시되고, 뒤로가기는 곧장 사이트 밖(이전 페이지)으로 나갔습니다.
   - 화면 상태(탭·창)와 히스토리 칸 수가 따로 놀았습니다. 칸은 최대 1개였고,
     popstate 뒤 다시 쌓는 칸은 또 '제스처 밖' 호출이라 같은 이유로 건너뛰어졌습니다.

   11-29 방식 (고친 방식)
   - 로드 시점에는 히스토리를 **전혀 건드리지 않습니다**.
   - 화면이 한 층 깊어질 때(탭 열기 · 상세 패널 · 창)만 칸을 하나 쌓고,
     한 층 얕아질 때(닫기 버튼·뒤로가기)는 칸을 하나 소비합니다.
     → 화면 단계 수 = 히스토리 칸 수. 뒤로가기 한 번에 한 층씩 정확히 닫힙니다.
   - 뒤로가기는 창 → 상세 패널 → 홈(#home) 순서로 닫고, 보호할 화면이 더 없으면
     브라우저 기본 동작(이전 페이지)에 맡깁니다.
   - 칸은 **사용자 클릭/키 입력 안에서(활성화된 상태에서)만** 쌓습니다. 이래야
     Android 가 칸을 건너뛰지 않습니다.
   ========================================================================= */
(function () {
  'use strict';
  if (window.OAAB_BACK) return;

  /* 창(모달) 판별 — 앱의 모든 창은 role=dialog + aria-modal=true 로 그립니다. */
  var DIALOG_SEL = '[role="dialog"][aria-modal="true"]';
  /* 창을 닫는 버튼 — 전용 속성을 먼저 찾고(전체화면 ⤢ 버튼과 겹치지 않게), 없으면 공통 × 클래스를 씁니다. */
  var CLOSE_SEL = '[data-hub="close"],[data-vdr="close"],[data-rfp="close"],[data-crm-close],' +
    '[data-sh="close"],[data-sl-close],[data-tft-modal-close],[data-tr="close"],[data-im="cancel"],' +
    '.hm-close,.rp-close,.tr-x:not(.hub-full),.rfp-x,.sl-x,[data-close-modal],[data-close]';

  var depth = 0;            /* 이 페이지에서 우리가 쌓은 히스토리 칸 수 */
  var lastCnt = 0;          /* 마지막으로 히스토리에 반영한 화면 층 수 */
  var ignorePop = 0;        /* 우리가 스스로 부른 history.back() 의 popstate 무시 횟수 */
  var suppressUntil = 0;    /* 우리가 프로그램으로 닫는 동안에는 다시 쌓지 않음 */

  function visible(el) {
    if (!el || !el.getClientRects) return false;
    if (el.closest('.hidden')) return false;
    var cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
    if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
    return el.getClientRects().length > 0;
  }

  /** 지금 보이는 창들 — 접속 게이트(#gate)는 뒤로가기 대상이 아닙니다. */
  function dialogs() {
    var all = document.querySelectorAll(DIALOG_SEL), out = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.id === 'gate' || el.closest('#gate')) continue;
      if (visible(el)) out.push(el);
    }
    return out;
  }
  function hasDialog() { return dialogs().length > 0; }

  /** 물건 상세 패널(모바일에서는 바텀시트) — 창은 아니지만 뒤로가기로 닫히는 층입니다. */
  function panelEl() {
    var p = document.getElementById('detailPanel');
    if (!p || !visible(p)) return null;
    return p;
  }

  function activeView() {
    /* 2모드 화면(shell.js)부터 봅니다 — 경·공매 화면(auc-*)은 .vt-btn 이 없어 종전에는 늘 홈으로
       판정돼 뒤로가기가 동작하지 않았습니다 (2027-01-01). */
    if (window.NAI_SHELL && window.NAI_SHELL.view) {
      try { var sv = window.NAI_SHELL.view(); if (sv) return sv; } catch (e0) { /* noop */ }
    }
    var b = document.querySelector('.vt-btn.is-active');
    return (b && b.getAttribute('data-view')) || '';
  }
  function isHome() {
    var v = activeView();
    return !v || v === 'home' || v === 'auc-home';
  }
  function homeTab() { return document.querySelector('.vt-btn[data-view="home"]'); }
  function showHome() {
    if (isHome()) return;
    if (window.naiShowView) {
      try { window.naiShowView('home'); return; } catch (e) { /* noop */ }
    }
    var b = homeTab();
    if (b) { try { b.click(); } catch (e2) { /* noop */ } }
  }

  /* ESC 로 닫는 화면이 많아 마지막 수단으로 ESC 키를 보냅니다. */
  function pressEscape() {
    try {
      var ev;
      try {
        ev = new KeyboardEvent('keydown', {
          key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true
        });
      } catch (e1) {
        ev = document.createEvent('Event');
        ev.initEvent('keydown', true, true);
        ev.key = 'Escape'; ev.keyCode = 27; ev.which = 27;
      }
      document.dispatchEvent(ev);
    } catch (e2) { /* noop */ }
  }

  /** 그래도 안 닫히는 창은 DOM 에서 직접 치웁니다(스크롤 잠금 클래스도 함께 해제). */
  function hideOverlay(el) {
    var node = el, i;
    for (i = 0; i < 5 && node && node !== document.body; i++) {
      if (node.id) {
        if (node.id === 'modalRoot' || node.id === 'poolModal') node.innerHTML = '';
        else { node.classList.add('hidden'); node.innerHTML = ''; }
        break;
      }
      node = node.parentElement;
    }
    if (!node || node === document.body) {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }
    try {
      document.body.classList.remove('rp-open', 'hub-full');
      if (document.documentElement) document.documentElement.classList.remove('mg-panel-lock');
    } catch (e2) { /* noop */ }
  }

  /** 가장 위(마지막에 그려진) 창 하나를 닫습니다. 닫았으면 true. */
  function closeTopDialog() {
    var list = dialogs();
    if (!list.length) return false;
    var el = list[list.length - 1];
    var btn = el.querySelector(CLOSE_SEL);
    if (!btn && el.parentElement) btn = el.parentElement.querySelector(CLOSE_SEL);
    suppressUntil = Date.now() + 500;
    if (btn) { try { btn.click(); } catch (e) { /* noop */ } }
    if (visible(el)) pressEscape();
    if (visible(el)) hideOverlay(el);
    return true;
  }

  /** 상세 패널(바텀시트)을 닫습니다. 닫았으면 true. */
  function closePanel() {
    var p = panelEl();
    if (!p) return false;
    suppressUntil = Date.now() + 500;
    var btn = p.querySelector('[data-act="close"]') || p.querySelector('[data-close]');
    if (btn) { try { btn.click(); } catch (e) { /* noop */ } }
    if (panelEl()) { try { p.classList.add('hidden'); } catch (e2) { /* noop */ } }
    return true;
  }

  /* ───────────── 히스토리 칸 관리 ───────────── */

  /** 화면 층 수 — 홈(0) / 탭(1) / 상세 패널(2) / 창(3 이상) */
  function layers() {
    return (isHome() ? 0 : 1) + (panelEl() ? 1 : 0) + dialogs().length;
  }

  /**
   * 이 페이지가 사용자 제스처로 '활성화'된 적이 있는지.
   * Chromium 은 활성화 전에 만들어진 히스토리 칸을 뒤로가기에서 건너뛰므로,
   * 활성화 전에는 칸을 쌓지 않습니다(쌓아 봐야 무시됩니다).
   */
  function hasActivation() {
    try { if (navigator.userActivation) return !!navigator.userActivation.hasBeenActive; } catch (e) { /* noop */ }
    return true;   /* userActivation 미지원 브라우저는 종전대로 동작 */
  }

  function push(why) {
    try {
      history.pushState({ oaab: 1, n: layers(), why: why || '' }, '', location.href);
      depth++;
      return true;
    } catch (e) { return false; }
  }

  /** UI 가 한 층 얕아졌을 때(닫기 버튼 등) 우리가 쌓아 둔 칸 하나를 소비합니다. */
  function shrink() {
    if (depth <= 0) return false;
    if (ignorePop > 0) return false;
    ignorePop++;
    depth--;
    try { history.back(); return true; } catch (e) { ignorePop--; depth++; return false; }
  }

  /** 지금 화면 층 수를 히스토리에 반영합니다. */
  function sync(why) {
    if (Date.now() < suppressUntil) return;
    var n = layers();
    if (n === lastCnt) return;
    if (n > lastCnt) {
      if (!hasActivation()) return;   /* 아직 활성화 전 — 쌓아도 뒤로가기에서 무시되므로 다음 제스처에서 쌓습니다 */
      if (push(why)) lastCnt = n;
      return;
    }
    /* n < lastCnt — 화면이 닫혔습니다. 그만큼 칸을 소비합니다. */
    var need = lastCnt - n;
    lastCnt = n;
    for (var i = 0; i < need; i++) { if (!shrink()) break; }
  }

  function onPop() {
    if (ignorePop > 0) {
      ignorePop--; lastCnt = layers();
      /* 우리가 부른 history.back() 이 직전 칸의 옛 주소(#home 등)를 되살리면 지금 화면의 해시로 되돌립니다 (2027-01-01) */
      if (window.NAI_HASH_SYNC) { try { window.NAI_HASH_SYNC(); } catch (eH) { /* noop */ } }
      return;
    }
    if (depth > 0) depth--;
    suppressUntil = Date.now() + 500;
    if (hasDialog()) {
      closeTopDialog();
    } else if (panelEl()) {
      closePanel();
    } else if (!isHome()) {
      showHome();
    }
    lastCnt = layers();
    depth = Math.max(0, depth);
    /* 남은 층은 남은 칸이 그대로 담당합니다. 칸이 모자란 경우(브라우저가 칸을 건너뛴
       경우)만 한 칸 보충해, 다음 뒤로가기가 사이트 밖으로 나가지 않게 합니다. */
    if (lastCnt > 0 && depth === 0) {
      setTimeout(function () {
        if (layers() > 0 && depth === 0 && hasActivation()) {
          if (push('restack')) lastCnt = layers();
        }
      }, 60);
    }
  }

  function bind() {
    window.addEventListener('popstate', function () { try { onPop(); } catch (e) { /* noop */ } });

    /* 화면을 바꾸는 것은 거의 항상 클릭/키 입력입니다. 그 직후(같은 제스처의 활성화가
       살아 있는 동안) 화면 층 수가 바뀌었는지 보고 칸을 맞춥니다. */
    document.addEventListener('click', function () {
      setTimeout(function () { try { sync('click'); } catch (e) { /* noop */ } }, 0);
    }, true);
    document.addEventListener('pointerup', function () {
      setTimeout(function () { try { sync('tap'); } catch (e) { /* noop */ } }, 0);
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        setTimeout(function () { try { sync('key'); } catch (e2) { /* noop */ } }, 0);
      }
    }, true);

    /* 클릭 없이 열리는 창(자동 안내·딥링크·다른 스크립트)도 잡습니다 — 120ms 로 묶어서. */
    try {
      var timer = null;
      var queue = function () {
        clearTimeout(timer);
        timer = setTimeout(function () { try { sync('dom'); } catch (e) { /* noop */ } }, 120);
      };
      var mo = new MutationObserver(queue);
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    } catch (e2) { /* noop */ }

    /* 뒤로가기로 페이지를 떠났다가 bfcache 로 돌아오면 칸 수를 다시 셉니다. */
    window.addEventListener('pageshow', function (e) {
      if (!e || !e.persisted) return;
      depth = 0; ignorePop = 0; lastCnt = layers();
    });
  }

  function start() {
    /* ★ 로드 시점에는 pushState 를 쓰지 않습니다(Android 뒤로가기 건너뛰기 방지). */
    depth = 0; ignorePop = 0; lastCnt = layers();
    bind();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  window.OAAB_BACK = {
    dialogs: dialogs, hasDialog: hasDialog, closeTop: closeTopDialog,
    closePanel: closePanel, home: showHome, guard: function () { return sync('manual'); },
    depth: function () { return depth; }, layers: layers
  };
})();
