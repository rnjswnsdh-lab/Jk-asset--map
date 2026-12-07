/* =========================================================================
   딜브릿지 — shell.js  (2026-12-08)
   -------------------------------------------------------------------------
   ① 최상위 2모드 — 🏢 상업용 부동산 / 🔨 경·공매
      · 첫 진입 모드 선택(게이트 통과 후) + 헤더에서 언제든 전환
      · 모드 경계는 app.js 의 state.filters.mode 로 목록·지도에만 적용합니다.
        (데이터·권한 경계는 그대로 — 서버 ACL 이 낸 것만 화면에 남깁니다)
   ② 8개 대분류 탭 골격 — 기존 17개 탭을 대분류·서브탭으로 묶습니다.
      · 기존 화면(map·match·rfp·pool·advise·vdr·portal·valuation·finance·insurance·
        nai·lm·adminhq·demand·admin)은 그대로 재사용하고,
        새로 생긴 대분류 화면만 이 파일이 #shellView 에 그립니다.
      · 탭 노출은 기존 .vt-btn[data-view] 의 hidden/disabled(=app.js canView)를
        그대로 읽습니다 — 권한 경계를 두 번 만들지 않습니다.
   ③ 지도 화면 정리(2026-12-08 지시)
      · 좌측 검색·필터 접기/펼치기
      · 🤖 AI 채팅 / 💬 문의 — 상세 패널 대신 모달로 분리
   ④ 경·공매 홈 · 권리분석기 · 아티클·지표 보드
      · 권역별 6대 지표는 auction_housing_stats.json 을 읽습니다(없으면 준비 중 표시).
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var LS_MODE = (CFG.STORAGE_PREFIX || 'nai-map') + ':mode:v1';
  var LS_SB = (CFG.STORAGE_PREFIX || 'nai-map') + ':sidebar:v1';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function n(v) {
    var x = Number(String(v == null ? '' : v).replace(/[,\s]/g, ''));
    return isFinite(x) ? x : 0;
  }
  function cnt(v) { return (v || 0).toLocaleString('ko-KR'); }
  function st() { return (window.naiMap && window.naiMap.state) || null; }
  function assets() { var s = st(); return (s && s.assets) || []; }
  function toast(msg, err) { if (window.naiToast) { try { window.naiToast(msg, err); } catch (e) { /* noop */ } } }
  function isAuc(a) { return !!(window.naiMap && window.naiMap.isAuction && window.naiMap.isAuction(a)); }
  function trackOf(a) { return (window.naiMap && window.naiMap.auctionTrack) ? window.naiMap.auctionTrack(a) : (a && a.track) || ''; }
  function tradeStates(a) { try { return (window.naiMap.tradeStates(a) || []); } catch (e) { return []; } }
  function ownerLabel(a) { try { return window.naiMap.ownerLabel(a); } catch (e) { return (a && a.owner_amc) || ''; } }
  function isNai(a) { try { return !!window.naiMap.isNai(a); } catch (e) { return false; } }
  function sectorLabel(k) {
    var S = CFG.SECTORS || {};
    return (S[k] && S[k].label) || k || '기타';
  }
  function sectorIcon(k) {
    var S = CFG.SECTORS || {};
    return (S[k] && S[k].icon) || ({ office: '🏢', logistics: '🏭', datacenter: '⚡', hotel: '🏨', retail: '🛍️', living: '🏘️', land: '🏞️', senior: '👴', golf: '⛳', shipper: '🚚', tr: '📋', si: '🏢' })[k] || '🏷️';
  }
  function sectorColor(k) {
    var S = CFG.SECTORS || {};
    return (S[k] && S[k].color) || '#64748b';
  }
  function todayStr() {
    var d = new Date(), p = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* ─────────────────────────── 1. 2모드 · 탭 정의 ─────────────────────────── */
  var MODES = {
    commercial: { id: 'commercial', icon: '🏢', label: '상업용 부동산', home: 'home' },
    auction: { id: 'auction', icon: '🔨', label: '경·공매', home: 'auc-home' }
  };

  /* subs[].view 는 실제 화면(id). nav 는 이 화면이 열렸는지로 활성 상태를 정합니다. */
  var NAV = {
    commercial: [
      { id: 'home', label: '🏠 홈', view: 'home' },
      {
        id: 'search', label: '🔍 물건검색', view: 'map', subs: [
          { id: 'map', label: '🗺️ 지도찾기', view: 'map' },
          { id: 'sector', label: '🏷️ 섹터별 물건정보', view: 'sector', alias: ['sectorlist'] },
          { id: 'pipeline', label: '📅 27년 딜현황·예정', view: 'pipeline' },
          { id: 'dc', label: '⚡ DC 후보지·변전소', view: 'dc' }
        ]
      },
      { id: 'match', label: '🤖 AI매칭', view: 'match' },
      {
        id: 'seller', label: '🏢 매도인(임대인)', view: 'rfp', subs: [
          { id: 'rfp', label: '📑 RFP 발주·관리', view: 'rfp' },
          { id: 'holdings', label: '📋 보유·운용 리스트', view: 'owner-holdings' },
          { id: 'lease', label: '🔑 임대차 현황', view: 'owner-lease' },
          { id: 'docs', label: '🗂️ 서류 제출함', view: 'owner-docs' },
          { id: 'contracts', label: '📝 본계약·법무검토', view: 'contracts', acl: 'rfp' },
          { id: 'cycle', label: '🔗 딜 사이클', view: 'dealcycle', acl: 'rfp' }
        ]
      },
      {
        /* 💼 매수인(임차인)은 컨택포인트 조회 위주 — 관리자·지정권한은 본인 등록건만 (2026-12-08 확정) */
        id: 'buyer', label: '💼 매수인(임차인)', view: 'pool'
      },
      {
        id: 'dealroom', label: '🧾 자문사 딜룸', view: 'advise', subs: [
          { id: 'advise', label: '🧾 자문사 딜', view: 'advise' },
          { id: 'vdr', label: '🏢 VDR', view: 'vdr' },
          { id: 'portal', label: '🤝 포털', view: 'portal' },
          { id: 'bid', label: '⚖️ 입찰·평가', view: 'bidroom', acl: 'advise' },
          { id: 'contracts', label: '📝 본계약·법무검토', view: 'contracts', acl: 'advise' },
          { id: 'cycle', label: '🔗 딜 사이클', view: 'dealcycle', acl: 'advise' },
          { id: 'nairo', label: '🏷️ NAI 진행 딜', view: 'dealroom-nai', acl: 'advise' }
        ]
      },
      {
        id: 'analysis', label: '📊 물건분석', view: 'valuation', subs: [
          { id: 'val', label: '📊 밸류에이션', view: 'valuation' },
          { id: 'rights', label: '⚖️ 권리분석', view: 'analysis-rights' },
          { id: 'tenant', label: '👥 임차인 분석', view: 'analysis-tenant' },
          { id: 'market', label: '📈 시장분석·사례', view: 'analysis-market' },
          { id: 'design', label: '📐 개략설계·조감도', view: 'analysis-design' }
        ]
      },
      {
        id: 'partner', label: '🧩 파트너 매칭', view: 'finance', subs: [
          { id: 'fin', label: '🧩 매칭 마켓', view: 'finance' },
          { id: 'ins', label: '🛡️ 보험 견적', view: 'insurance' },
          { id: 'partners', label: '🤝 전문가·파트너', view: 'partners' }
        ]
      },
      {
        id: 'admin', label: '🛰️ 관리자', view: 'admin', subs: [
          { id: 'nai', label: '🏷️ NAI 매각', view: 'nai' },
          { id: 'lm', label: '🔑 NAI 임대', view: 'lm' },
          { id: 'hq', label: '🗂️ 행정', view: 'adminhq' },
          { id: 'demand', label: '📦 화주 수요', view: 'demand' },
          { id: 'sys', label: '⚙️ 시스템·권한', view: 'admin' }
        ]
      }
    ],
    auction: [
      { id: 'home', label: '🏠 홈', view: 'auc-home' },
      {
        id: 'search', label: '🔍 물건검색', view: 'map', subs: [
          { id: 'comm', label: '🏗️ 상업·개발', view: 'map', track: 'commercial' },
          { id: 'resi', label: '🏠 주거·소액', view: 'map', track: 'residential' }
        ]
      },
      { id: 'rights', label: '⚖️ 권리분석기', view: 'auc-rights' },
      { id: 'match', label: '🤖 AI매칭', view: 'match' },
      { id: 'board', label: '📰 아티클·지표', view: 'auc-board' },
      {
        id: 'admin', label: '🛰️ 관리자', view: 'admin', subs: [
          { id: 'sys', label: '⚙️ 시스템·권한', view: 'admin' },
          { id: 'nai', label: '🏷️ NAI 매각', view: 'nai' },
          { id: 'lm', label: '🔑 NAI 임대', view: 'lm' },
          { id: 'hq', label: '🗂️ 행정', view: 'adminhq' },
          { id: 'demand', label: '📦 화주 수요', view: 'demand' }
        ]
      }
    ]
  };

  var curMode = 'commercial';

  /* ─────────────────────── 2. 권한 — 기존 탭에서 그대로 읽기 ─────────────────────── */
  function legacyBtn(view) {
    return document.querySelector('.vt-btn[data-view="' + String(view).replace(/"/g, '\\"') + '"]');
  }
  function legacyVisible(view) {
    var b = legacyBtn(view);
    if (b) return !(b.classList.contains('hidden') || b.disabled);
    /* 새 대분류 화면(shell.js)은 .vt-btn 이 없습니다 — 같은 판정(canView)으로 봅니다 */
    try { return !!(window.naiMap && window.naiMap.canView && window.naiMap.canView(view)); } catch (e) { return false; }
  }
  /* 🏭 물류TFT (2026-12-08) — 관리자 탭은 '관리자'가 아니라 화주·LM 모음으로 보여 줍니다.
     (탭 노출 자체는 canView 가 결정 — 여기서는 이름만 바꿉니다) */
  function isLogiTft_() {
    if (window && window.naiMap && window.naiMap.isLogiTft) { try { return !!window.naiMap.isLogiTft(); } catch (e) { return false; } }
    return false;
  }
  function tabLabel(t) {
    if (t.id === 'admin' && isLogiTft_()) return '🏭 화주·LM';
    return t.label;
  }
  function tabVisible(tab) {
    var vs = [tab.view].concat((tab.subs || []).map(function (s) { return s.acl || s.view; }));
    for (var i = 0; i < vs.length; i++) if (legacyVisible(vs[i])) return true;
    return false;
  }
  function visibleSubs(tab) {
    return (tab.subs || []).filter(function (s) { return legacyVisible(s.acl || s.view); });
  }

  /* ─────────────────────────── 3. 네비게이션 그리기 ─────────────────────────── */
  function currentView() {
    var b = document.querySelector('.vt-btn.is-active');
    return (b && b.getAttribute('data-view')) || navState.lastView || 'home';
  }
  var navState = { lastView: 'home', lastTab: '' };

  function tabsOf(mode) { return NAV[mode] || NAV.commercial; }

  function tabForView(mode, view, preferTab) {
    var tabs = tabsOf(mode);
    var first = null;
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i];
      var hit = null;
      if (t.view === view) hit = { tab: t, sub: null };
      else {
        var subs = t.subs || [];
        for (var j = 0; j < subs.length; j++) {
          if (subs[j].view === view || (subs[j].alias || []).indexOf(view) >= 0) { hit = { tab: t, sub: subs[j] }; break; }
        }
      }
      if (!hit) continue;
      /* 같은 화면이 두 탭(매도인·딜룸)에 있을 때 — 지금 열려 있던 탭을 유지합니다 */
      if (preferTab && t.id === preferTab) return hit;
      if (!first) first = hit;
    }
    return first;
  }

  function renderNav() {
    var host = $('#dbTabs'), subHost = $('#dbSubs');
    if (!host) return;
    var tabs = tabsOf(curMode);
    var cur = currentView();
    navState.lastView = cur;
    var hit = tabForView(curMode, cur, navState.lastTab);
    var activeTab = hit ? hit.tab : null;
    if (activeTab) navState.lastTab = activeTab.id;

    var html = '';
    tabs.forEach(function (t) {
      if (!tabVisible(t)) return;
      var on = activeTab ? (t.id === activeTab.id) : (t.id === navState.lastTab);
      html += '<button type="button" class="dbn-tab' + (on ? ' is-active' : '') + '" role="tab" data-tab="' + t.id + '"' +
        ' aria-selected="' + (on ? 'true' : 'false') + '">' + esc(tabLabel(t)) + '</button>';
    });
    /* 모드 선택 다시 열기 */
    html += '<button type="button" class="dbn-modeopen" id="dbModeOpen" title="모드 선택 화면 다시 열기">🧭 모드</button>';
    host.innerHTML = html;

    /* 서브탭 */
    var subs = activeTab ? visibleSubs(activeTab) : [];
    var showSubs = subs.length > 1;
    if (subHost) {
      subHost.classList.toggle('hidden', !showSubs);
      if (showSubs) {
        var activeSubId = hit && hit.sub ? hit.sub.id : '';
        /* 경·공매 물건검색 — 지도 안의 트랙 토글과 같은 값을 씁니다 */
        if (curMode === 'auction' && cur === 'map') {
          var tr = filterTrack();
          activeSubId = tr === 'residential' ? 'resi' : 'comm';
        }
        var sh = '';
        subs.forEach(function (s) {
          var on2 = s.id === activeSubId;
          sh += '<button type="button" class="dbn-sub' + (on2 ? ' is-active' : '') + '" role="tab" data-sub="' + s.id + '"' +
            ' aria-selected="' + (on2 ? 'true' : 'false') + '">' + esc(s.label) + '</button>';
        });
        subHost.innerHTML = sh;
      } else {
        subHost.innerHTML = '';
      }
    }
    syncModeSeg();
    syncNavHeight();
  }

  function filterTrack() {
    var s = st();
    return (s && s.filters && s.filters.track) || 'commercial';
  }

  function syncModeSeg() {
    $$('#modeSeg [data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === curMode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.body.setAttribute('data-mode', curMode);
  }

  /* 탭 높이를 실제 DOM 높이로 맞춥니다 — app.js 의 --tabs-h(레이아웃 계산)와 연동 */
  var lastNavH = 0;
  function syncNavHeight() {
    var el = $('#dbNav');
    if (!el || el.classList.contains('hidden')) return;
    var h = Math.round(el.getBoundingClientRect().height || 0);
    if (!h || h === lastNavH) return;
    lastNavH = h;
    try { document.documentElement.style.setProperty('--tabs-h', h + 'px'); } catch (e) { /* noop */ }
  }

  /* ─────────────────────────── 4. 모드 ─────────────────────────── */
  function getSavedMode() {
    try { var v = localStorage.getItem(LS_MODE); return (v === 'auction' || v === 'commercial') ? v : ''; } catch (e) { return ''; }
  }
  function saveMode(m) { try { localStorage.setItem(LS_MODE, m); } catch (e) { /* noop */ } }

  function applyMode(m, opts) {
    opts = opts || {};
    m = (m === 'auction') ? 'auction' : 'commercial';
    curMode = m;
    if (window.naiMap && window.naiMap.setMode) { try { window.naiMap.setMode(m); } catch (e) { /* noop */ } }
    renderNav();
    if (!opts.quiet) {
      var cur = currentView();
      if (!tabForView(m, cur)) {
        go(MODES[m].home);
        return;
      }
      renderNav();
    }
    if (opts.toast) toast(m === 'auction' ? '🔨 경·공매 모드 — 법원경매·온비드 공매만 표시합니다.' : '🏢 상업용 부동산 모드 — 경·공매를 제외하고 표시합니다.');
  }

  function go(view) {
    if (window.naiShowView) { try { window.naiShowView(view); return; } catch (e) { /* noop */ } }
  }

  /* ─────────────────────────── 5. 상세 패널 · 좌측 접기 ─────────────────────────── */
  function openQa(kind) {
    var modal = $('#qaModal');
    if (!modal) return;
    var s = st();
    if (!s || !s.selectedId) { toast('먼저 물건을 선택하세요.', true); return; }
    var a = s.index && s.index[s.selectedId];
    if (!a || a.sector === 'tr' || a.sector === 'si') { toast('이 화면에서는 AI 채팅·문의를 쓸 수 없습니다.', true); return; }
    var t = $('#qaModalTitle');
    if (t) t.textContent = (kind === 'ask' ? '💬 문의 · 자료 요청' : '🤖 AI 채팅 · 질문·의견') + ' — ' + (a.name || '');
    modal.classList.remove('hidden');
    modal.setAttribute('data-kind', kind === 'ask' ? 'ask' : 'chat');
    if (window.NAI_QA && window.NAI_QA.open) { try { window.NAI_QA.open(); } catch (e) { /* noop */ } }
  }
  function closeQa() {
    var modal = $('#qaModal');
    if (!modal) return;
    modal.classList.add('hidden');
    if (window.NAI_QA && window.NAI_QA.detach) { try { window.NAI_QA.detach(); } catch (e) { /* noop */ } }
    var body = $('#qaModalBody');
    if (body) body.innerHTML = '';
  }

  /* ── 좌측 검색·필터 접기/펼치기 ── */
  function sidebarCollapsed() { return document.body.classList.contains('sb-collapsed'); }
  function setSidebar(off, remember) {
    document.body.classList.toggle('sb-collapsed', !!off);
    var b = $('#btnSbToggle');
    if (b) {
      b.setAttribute('aria-expanded', off ? 'false' : 'true');
      b.title = off ? '검색·필터 펼치기' : '검색·필터 접기';
      b.textContent = off ? '⟩' : '⟨';
    }
    if (remember) { try { localStorage.setItem(LS_SB, off ? '1' : '0'); } catch (e) { /* noop */ } }
    /* 지도는 컨테이너 폭이 바뀌면 다시 그려야 합니다 */
    setTimeout(function () {
      var sm = st() && st().map;
      if (sm && sm.relayout) { try { sm.relayout(); } catch (e) { /* noop */ } }
    }, 240);
  }
  function initSidebar() {
    var head = $('.sidebar-head');
    if (!head) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnSbToggle';
    btn.className = 'sb-toggle';
    btn.textContent = '⟨';
    btn.title = '검색·필터 접기';
    btn.setAttribute('aria-controls', 'sidebar');
    btn.setAttribute('aria-expanded', 'true');
    head.appendChild(btn);

    var handle = document.createElement('button');
    handle.type = 'button';
    handle.id = 'btnSbExpand';
    handle.className = 'sb-expand';
    handle.innerHTML = '<span aria-hidden="true">⟩</span><span class="sbe-t">검색·필터</span>';
    handle.title = '검색·필터 펼치기';
    var area = $('.map-area');
    if (area) area.appendChild(handle);

    btn.addEventListener('click', function () { setSidebar(!sidebarCollapsed(), true); });
    if (handle) handle.addEventListener('click', function () { setSidebar(false, true); });
    if (window.innerWidth > 900) {
      try { if (localStorage.getItem(LS_SB) === '1') setSidebar(true, false); } catch (e) { /* noop */ }
    }
  }

  /* ─────────────────────────── 6. 첫 진입 모드 선택 ─────────────────────────── */
  var pickShown = false;
  function modeCounts() {
    var all = assets(), c = 0, a = 0;
    all.forEach(function (x) { if (isAuc(x)) a++; else c++; });
    return { commercial: c, auction: a };
  }
  function paintPickCounts() {
    var c = modeCounts();
    var e1 = $('[data-mp-count="commercial"]'), e2 = $('[data-mp-count="auction"]');
    if (e1) e1.textContent = c.commercial ? cnt(c.commercial) + '건' : '—';
    if (e2) e2.textContent = c.auction ? cnt(c.auction) + '건' : '—';
  }
  function showPick() {
    var el = $('#modePick');
    if (!el) return;
    paintPickCounts();
    el.classList.remove('hidden');
    document.body.classList.add('mode-pick-open');
  }
  function hidePick(choice) {
    var el = $('#modePick');
    if (el) el.classList.add('hidden');
    document.body.classList.remove('mode-pick-open');
    if (choice === 'commercial' || choice === 'auction') {
      saveMode(choice);
      applyMode(choice, { quiet: true, toast: true });
      go(MODES[choice].home);
    }
  }
  function maybeOfferPick() {
    if (pickShown) return;
    if (getSavedMode()) return;
    var g = document.getElementById('gate');
    var gateOpen = g && !g.classList.contains('hidden');
    if (gateOpen) return;
    if (!assets().length) return;
    pickShown = true;
    showPick();
  }

  /* ─────────────────────────── 7. 공통 조각 ─────────────────────────── */
  function pageHead(title, sub, tools) {
    return '<div class="sh-head"><div><h2 class="sh-title">' + esc(title) + '</h2>' +
      (sub ? '<p class="sh-sub">' + sub + '</p>' : '') + '</div>' +
      (tools ? '<div class="sh-tools">' + tools + '</div>' : '') + '</div>';
  }
  function emptyBox(msg) { return '<div class="sh-empty">' + msg + '</div>'; }
  function kpiCard(k, v, s) {
    return '<div class="sh-kpi"><span class="k">' + esc(k) + '</span><strong class="v">' + v + '</strong>' +
      (s ? '<span class="s">' + esc(s) + '</span>' : '') + '</div>';
  }
  function chipsRow(items) {
    return '<div class="sh-chips">' + items.map(function (x) {
      return '<span class="sh-chip' + (x.on ? ' on' : '') + '">' + esc(x.label) + (x.n !== undefined ? ' <b>' + cnt(x.n) + '</b>' : '') + '</span>';
    }).join('') + '</div>';
  }
  /* ── 물건 목록 행 (2026-12-08 확장) — 상태 배지·권역·소유·면적·가격·일정을 한 행에 담습니다 ── */
  function assetRow(a, extra) {
    var meta = [a.scale_info, a.price_info].filter(Boolean).join(' · ');
    var sched = String(a.maturity_schedule || '').trim();
    if (sched && sched !== '미기재') meta += (meta ? ' · ' : '') + '일정 ' + sched;
    return '<button type="button" class="sh-row' + (DETAIL.id === a.id ? ' is-open' : '') + '" data-asset="' + esc(a.id) + '">' +
      '<span class="shr-dot" style="background:' + sectorColor(a.sector) + '"></span>' +
      '<span class="shr-main"><b>' + esc(a.name) + '</b>' +
      '<span class="shr-sub">' + esc([sectorLabel(a.sector), a.region, ownerLabel(a)].filter(Boolean).join(' · ')) + '</span>' +
      (meta ? '<span class="shr-meta">' + esc(meta) + '</span>' : '') +
      '</span>' +
      '<span class="shr-badges">' + tradeBadges(a) + '</span>' +
      (extra ? '<span class="shr-x">' + extra + '</span>' : '') +
      '</button>';
  }
  /* 상태 배지 — 매각중·임대중(거래상태) + 진행 구분(status_group) */
  function tradeBadges(a) {
    var ts = tradeStates(a), out = [];
    if (ts.indexOf('sale') >= 0) out.push('<span class="shb sale">🏷️ 매각중</span>');
    if (ts.indexOf('lease') >= 0) out.push('<span class="shb lease">🔑 임대중</span>');
    var sg = String(a.status_group || '').trim();
    if (sg) out.push('<span class="shb grp' + (isProgress(a) ? ' prog' : '') + '">' + esc(sg) + '</span>');
    return out.join('');
  }

  /* ── 섹터 색상 범례 (공통) — 색·이름은 config.SECTORS 에서 읽습니다 ── */
  var LEGEND_ORDER = ['hotel', 'office', 'logistics', 'datacenter', 'shipper', 'retail', 'living', 'land', 'senior', 'golf'];
  function sectorLegend(extraKeys) {
    var S = CFG.SECTORS || {};
    var keys = LEGEND_ORDER.filter(function (k) { return !!S[k]; });
    (extraKeys || []).forEach(function (k) { if (S[k] && keys.indexOf(k) < 0) keys.push(k); });
    return '<div class="sh-legend" aria-label="섹터 색상 범례"><span class="shl-t">섹터 색</span>' + keys.map(function (k) {
      return '<span class="shl-i" data-legend-sector="' + esc(k) + '">' +
        '<span class="shl-dot" style="background:' + esc(S[k].color) + '"></span>' + esc(S[k].label) + '</span>';
    }).join('') + '</div>';
  }

  /* ── 진행·예정 판정 — 집계와 목록이 같은 함수를 쓰게 한 곳에 모읍니다 ── */
  var PROGRESS_GROUPS = ['거래진행중', '계약체결', '🏗️ 개발 인허가', '개발중'];
  function isProgress(a) { return PROGRESS_GROUPS.indexOf(String(a.status_group || '').trim()) >= 0; }
  function hasSchedule(a) {
    var m = String(a.maturity_schedule || '').trim();
    if (!m || m === '미기재') return false;
    return /(19|20)\d{2}|\d{2}\s*년|\d{4}[-.]\d{1,2}/.test(m);
  }
  /* 모드 경계(상업용/경·공매)만 적용한 모집단 — 권한 경계는 state.assets 가 이미 지킵니다 */
  function modeAssets() {
    var all = assets();
    if (curMode === 'auction') return all.filter(isAuc);
    return all.filter(function (a) { return !isAuc(a); });
  }
  function hasSale(a) { return tradeStates(a).indexOf('sale') >= 0; }
  function hasLease(a) { return tradeStates(a).indexOf('lease') >= 0; }
  /* ① 매각중 ② 매각·진행 예정 ③ 임대중 — 같은 모집단에서 세 갈래로 나눕니다 */
  function sectorGroupSets(k) {
    var all = modeAssets().filter(function (a) { return !k || a.sector === k; });
    var sale = all.filter(hasSale);
    var lease = all.filter(hasLease);
    var planned = all.filter(function (a) { return !hasSale(a) && (isProgress(a) || hasSchedule(a)); });
    return { all: all, sale: sale, planned: planned, lease: lease };
  }
  var GROUP_LABEL = {
    sale: '🏷️ 매각중',
    planned: '📅 매각·진행 예정',
    lease: '🔑 임대중'
  };
  var GROUP_HINT = {
    sale: '매각을 추진 중인 물건',
    planned: '거래진행중·계약체결·인허가·개발중이거나 만기·예정 일정이 있는 물건',
    lease: '임대(모집·진행) 중인 물건 — LM 포함'
  };

  /* ── 행 클릭 시 그 자리에서 펼치는 인라인 상세 (지도로 넘기지 않음) ── */
  var DETAIL = { id: '' };
  function pii(s) { try { return (window.naiMap && window.naiMap.pii) ? window.naiMap.pii(s) : s; } catch (e) { return s; } }
  function canSeeSrc() { try { return !!(window.naiMap && window.naiMap.canSeeSource && window.naiMap.canSeeSource()); } catch (e) { return false; } }
  var TFT_CONTACT_RE = /(담당|연락|전화|휴대|이메일|메일|문의|컨택|contact|phone|e-?mail|카톡|메신저|명함)/i;
  function inlineDetail(a) {
    var tft = isLogiTft_();
    var kv = [
      ['섹터', sectorIcon(a.sector) + ' ' + sectorLabel(a.sector)],
      ['권역', a.region],
      ['주소', a.address],
      ['소유·의뢰', ownerLabel(a)],
      ['용도·형태', a.sub_type],
      ['규모', a.scale_info],
      ['가격·조건', a.price_info],
      ['상태', pii(a.status)],
      ['진행 구분', a.status_group],
      ['일정', a.maturity_schedule],
      ['임차인', a.tenants ? pii(a.tenants) : '']
    ].filter(function (r) { return r[1] !== undefined && r[1] !== null && String(r[1]).trim() !== ''; });
    var html = '<div class="sh-detail" data-detail-for="' + esc(a.id) + '">' +
      '<div class="shd-top"><b>' + esc(a.name) + '</b><span class="shd-badges">' + tradeBadges(a) + '</span>' +
      '<button type="button" class="sh-mini shd-x" data-detail-close="1">닫기 ✕</button></div>' +
      '<table class="shd-kv">' + kv.map(function (r) {
        return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>';
      }).join('') + '</table>';
    var facts = (a.facts || []).filter(function (f) {
      if (!f || !String(f.value || '').trim()) return false;
      if (tft && TFT_CONTACT_RE.test(String(f.label || ''))) return false;
      return true;
    });
    if (facts.length) {
      html += '<div class="shd-facts">' + facts.slice(0, 12).map(function (f) {
        return '<span class="shd-f"><i>' + esc(f.label) + '</i>' + esc(pii(f.value)) + '</span>';
      }).join('') + '</div>';
    }
    if (a.notes && !tft) {
      html += '<p class="shd-note">📝 ' + esc(pii(String(a.notes).slice(0, 400))) + '</p>';
    }
    if (a.source && canSeeSrc()) html += '<p class="shd-src">출처 · ' + esc(a.source) + '</p>';
    html += '<div class="shd-acts">' +
      '<button type="button" class="sh-btn primary" data-asset-map="' + esc(a.id) + '">🗺️ 지도에서 찾기</button>' +
      '<button type="button" class="sh-btn" data-act="partner" data-id="' + esc(a.id) + '">🧩 파트너 매칭</button>' +
      '<button type="button" class="sh-btn" data-act="match-this" data-id="' + esc(a.id) + '">🤖 AI 매칭</button>' +
      '<button type="button" class="sh-btn" data-act="dealroom" data-id="' + esc(a.id) + '">🧾 딜룸</button>' +
      '<span class="sh-sub2">ID ' + esc(a.id) + '</span></div>' +
      '</div>';
    return html;
  }
  function toggleInlineDetail(row) {
    var id = row.getAttribute('data-asset');
    var a = (st() && st().index && st().index[id]) || null;
    if (!a) return;
    var host = $('#shellView');
    var prev = host ? $('.sh-detail', host) : null;
    var same = prev && prev.getAttribute('data-detail-for') === id;
    if (prev) prev.parentNode.removeChild(prev);
    Array.prototype.slice.call(document.querySelectorAll('#shellView .sh-row.is-open')).forEach(function (r) { r.classList.remove('is-open'); });
    if (same) { DETAIL.id = ''; return; }
    DETAIL.id = id;
    var anchor = row;
    if (row.tagName === 'LI' && row.parentNode && row.parentNode.classList.contains('ss-list')) anchor = row.parentNode;
    anchor.insertAdjacentHTML('afterend', inlineDetail(a));
    row.classList.add('is-open');
    var box = anchor.nextElementSibling;
    if (box && box.scrollIntoView) { try { box.scrollIntoView({ block: 'nearest' }); } catch (e) { /* noop */ } }
  }
  /* 🗺️ 지도로 보기 — 내용을 본 뒤 상세 안의 버튼으로만 부릅니다.
     넘어갈 때는 클릭한 맥락(섹터·권역)을 그대로 들고 가서 그 물건만 남기고,
     돌아올 수 있는 [← 목록] 버튼을 지도 옆에 달아 둡니다 (2026-12-08). */
  var MAPCTX = null;
  var MAP_BACK_LABEL = {
    sectorlist: '섹터 물건 목록', pipeline: '딜현황 목록', 'owner-holdings': '보유·운용 리스트',
    'owner-lease': '임대차 현황', partners: '파트너 목록', 'owner-docs': '서류 제출함',
    'analysis-rights': '권리분석', 'analysis-tenant': '임차인 분석', 'analysis-market': '시장분석',
    'analysis-design': '개략설계', sector: '섹터 물건정보'
  };
  function openMapAsset(id) {
    var s = st();
    var a = s && s.index && s.index[id];
    var host = $('#shellView');
    MAPCTX = { view: LAST_VIEW || 'sector', scroll: host ? host.scrollTop : 0, id: id };
    /* 그 물건의 맥락만 남깁니다 — 섹터와 권역 */
    if (s && a) {
      applySectorContext(a.sector);
      if (a.region) s.filters.region = a.region;
      s.filters.query = '';
      s.filters.trade = '';
    }
    go('map');
    setTimeout(function () {
      if (window.naiMap && window.naiMap.refreshFilters) { try { window.naiMap.refreshFilters(); } catch (e) { /* noop */ } }
      if (window.naiMap && window.naiMap.select) { try { window.naiMap.select(id); } catch (e2) { /* noop */ } }
      if (s && s.map && s.map.relayout) { try { s.map.relayout(); } catch (e3) { /* noop */ } }
    }, 140);
    paintMapBack();
  }
  function paintMapBack() {
    var old = document.getElementById('shMapBack');
    if (old) old.parentNode.removeChild(old);
    if (!MAPCTX || !MAPCTX.view) return;
    var area = document.querySelector('.map-area') || document.body;
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 'shMapBack';
    b.className = 'sh-mapback';
    b.textContent = '← ' + (MAP_BACK_LABEL[MAPCTX.view] || '목록') + '으로';
    b.addEventListener('click', backFromMap);
    area.appendChild(b);
  }
  function backFromMap() {
    if (!MAPCTX) return;
    var v = MAPCTX.view, y = MAPCTX.scroll;
    MAPCTX = null;
    var b = document.getElementById('shMapBack');
    if (b) b.parentNode.removeChild(b);
    go(v);
    setTimeout(function () {
      var h = $('#shellView');
      if (h) h.scrollTop = y;
    }, 160);
  }
  /* 물건 “상세” — 지도로 넘기지 않고 그 자리에서 펼칩니다 (2026-12-08 확정) */
  function openAsset(id, rowEl) {
    var el = rowEl || document.querySelector('#shellView [data-asset="' + String(id).replace(/"/g, '\\"') + '"]');
    if (el) { toggleInlineDetail(el); return; }
    var s = st();
    var a = s && s.index && s.index[id];
    var host = $('#shellView');
    if (!a || !host) return;
    var dock = $('#shDetailDock', host);
    if (!dock) { host.insertAdjacentHTML('afterbegin', '<div id="shDetailDock"></div>'); dock = $('#shDetailDock', host); }
    dock.innerHTML = inlineDetail(a);
    DETAIL.id = id;
  }

  /* ─────────────────────────── 8. 대분류 화면들 ─────────────────────────── */

  /* 8-1. 섹터별 물건정보 (DC 포함) */
  function viewSector() {
    var all = modeAssets();
    var groups = {};
    all.forEach(function (a) {
      if (!groups[a.sector]) groups[a.sector] = { n: 0, sale: 0, lease: 0, planned: 0, items: [] };
      var g = groups[a.sector];
      g.n++;
      if (hasSale(a)) g.sale++;
      if (hasLease(a)) g.lease++;
      if (!hasSale(a) && (isProgress(a) || hasSchedule(a))) g.planned++;
      if (g.items.length < 4) g.items.push(a);
    });
    var S = CFG.SECTORS || {};
    var order = Object.keys(S).filter(function (k) { return groups[k]; });
    Object.keys(groups).forEach(function (k) { if (order.indexOf(k) < 0) order.push(k); });
    order.sort(function (a, b) { return groups[b].n - groups[a].n; });

    var total = all.length;
    var body = '<div class="sh-kpis">' +
      kpiCard('전체 물건', cnt(total) + '건', curMode === 'auction' ? '경·공매 모드' : '상업용 모드') +
      kpiCard('섹터', order.length + '개', '데이터센터(DC) 포함') +
      kpiCard('매각중', cnt(all.filter(hasSale).length) + '건', '매각 추진 중') +
      kpiCard('임대중', cnt(all.filter(hasLease).length) + '건', 'LM 포함') +
      '</div>';

    body += sectorLegend();

    body += '<div class="sh-note">섹터 카드를 누르면 그 섹터의 <b>물건 목록</b>(매각중 · 매각·진행 예정 · 임대중)이 나옵니다. 카드 안의 <b>숫자(매각중·임대중)</b>를 누르면 그 그룹 목록으로 바로 열립니다. 지도로 보려면 <b>[지도에서 보기 →]</b>를 누르세요. ⚡ 데이터센터는 일반 DC 자산이고, 후보지·변전소 스크리닝은 <b>물건검색 › ⚡ DC 후보지·변전소</b>(관리자·지정권한 전용)에서 봅니다.</div>';

    body += '<div class="sh-grid">';
    order.forEach(function (k) {
      var g = groups[k];
      body += '<div class="sh-sector" data-sector="' + esc(k) + '">' +
        '<div class="ss-top"><span class="ss-ico" style="background:' + sectorColor(k) + '">' + sectorIcon(k) + '</span>' +
        '<b>' + esc(sectorLabel(k)) + '</b><span class="ss-n">' + cnt(g.n) + '건</span></div>' +
        '<div class="ss-meta">매각중 ' + cnt(g.sale) + ' · 임대중 ' + cnt(g.lease) + '</div>' +
        '<ul class="ss-list">' + g.items.map(function (a) {
          return '<li data-asset="' + esc(a.id) + '">' + esc(a.name) + '</li>';
        }).join('') + '</ul>' +
        '<div class="ss-groups">' +
        '<button type="button" class="ss-g" data-slgoto="sale" data-sector="' + esc(k) + '">🏷️ 매각중 <b>' + cnt(g.sale) + '</b></button>' +
        '<button type="button" class="ss-g" data-slgoto="planned" data-sector="' + esc(k) + '">📅 매각·진행 예정 <b>' + cnt(g.planned) + '</b></button>' +
        '<button type="button" class="ss-g" data-slgoto="lease" data-sector="' + esc(k) + '">🔑 임대중 <b>' + cnt(g.lease) + '</b></button>' +
        '</div>' +
        '<div class="ss-acts"><button type="button" class="sh-mini" data-slgoto="all" data-sector="' + esc(k) + '">📋 물건 목록 전체</button>' +
        '<button type="button" class="sh-mini" data-sector-go="' + esc(k) + '">지도에서 보기 →</button></div>' +
        '</div>';
    });
    body += '</div>';
    return pageHead('🏷️ 섹터별 물건정보', '상업용 부동산 모드 · ' + cnt(total) + '건 — 섹터별 분포와 대표 물건', '') + body;
  }

  /* 8-1b. 섹터 물건 목록 — 상태별 3그룹 (매각중 · 매각·진행 예정 · 임대중) */
  var SECLIST = { sector: '', group: '', q: '', shown: {}, all: {} };
  function slHay(a) {
    return [a.name, a.sector, sectorLabel(a.sector), a.region, a.address, a.sub_type,
      a.status, a.status_group, a.owner_amc, a.tenants, a.scale_info, a.price_info, a.maturity_schedule]
      .filter(Boolean).join(' ').toLowerCase();
  }
  function slPage(key) { return SECLIST.shown[key] || 60; }
  function groupSection(key, items, opt) {
    opt = opt || {};
    var total = items.length;
    var shown = SECLIST.all[key] ? total : Math.min(total, slPage(key));
    var rows = items.slice(0, shown);
    var h = '<section class="sh-grp" data-group="' + key + '" data-total="' + total + '">' +
      '<div class="sh-grp-head"><h3 class="sh-h3">' + opt.title + ' <span class="sh-h3s">' + cnt(total) + '건</span>' +
      (opt.hint ? '<span class="sh-h3h">' + esc(opt.hint) + '</span>' : '') + '</h3>' +
      (total ? '<span class="sh-grp-tools">' + (shown < total
        ? '<button type="button" class="sh-mini" data-slall="' + key + '">전체 보기(' + cnt(total) + ')</button>'
        : (SECLIST.all[key] && total > 60 ? '<button type="button" class="sh-mini" data-slfold="' + key + '">접기</button>' : '')) +
        '</span>' : '') + '</div>';
    if (!total) return h + emptyBox(opt.empty || '해당 물건이 없습니다.') + '</section>';
    h += '<div class="sh-list">' + rows.map(function (a) {
      return assetRow(a, opt.extra ? opt.extra(a) : '');
    }).join('') + '</div>';
    if (shown < total) h += '<button type="button" class="sh-btn sh-more" data-slmore="' + key + '">더 보기 +' + Math.min(60, total - shown) + '</button>';
    return h + '</section>';
  }

  function viewSectorList() {
    var S = CFG.SECTORS || {};
    var k = SECLIST.sector;
    if (!k || !S[k]) {
      var m = {};
      modeAssets().forEach(function (a) { m[a.sector] = (m[a.sector] || 0) + 1; });
      k = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; })[0] || '';
      SECLIST.sector = k;
    }
    var sets = sectorGroupSets(k);
    var q = String(SECLIST.q || '').trim().toLowerCase();
    function match(a) { return !q || slHay(a).indexOf(q) >= 0; }
    var sel = SECLIST.group || '';
    if (sel === 'progress') sel = 'planned';   /* 딜현황·DC 화면에서 넘기는 진행중 = 예정·진행 그룹 */
    var body = sectorLegend();

    body += '<div class="sh-tools-line sh-grp-pick">' +
      '<button type="button" class="sh-btn' + (sel === '' ? ' primary' : '') + '" data-slgroup="">전체 <b>' + cnt(sets.all.length) + '</b></button>' +
      ['sale', 'planned', 'lease'].map(function (key) {
        return '<button type="button" class="sh-btn' + (sel === key ? ' primary' : '') + '" data-slgroup="' + key + '">' +
          GROUP_LABEL[key].replace(/^\S+\s/, '') + ' <b>' + cnt(sets[key].length) + '</b></button>';
      }).join('') +
      '<span class="sh-search"><input id="slq" type="search" placeholder="물건명·주소·소유주 검색" value="' + esc(SECLIST.q || '') + '"></span>' +
      (q ? '<span class="sh-sub2">검색 ' + cnt(sets.all.filter(match).length) + '건</span>' : '') +
      '</div>';

    var any = false;
    ['sale', 'planned', 'lease'].forEach(function (key) {
      if (sel && sel !== key) return;
      any = true;
      body += groupSection(key, sets[key].filter(match), {
        title: GROUP_LABEL[key],
        hint: GROUP_HINT[key],
        empty: key === 'lease' ? '이 섹터에 임대중으로 집계된 물건이 없습니다.' : '해당 물건이 없습니다.'
      });
    });
    if (!any) body += emptyBox('그룹을 선택하세요.');

    var head = pageHead(sectorIcon(k) + ' ' + esc(sectorLabel(k)) + ' 물건 목록',
      cnt(sets.all.length) + '건 · 매각중 ' + cnt(sets.sale.length) + ' · 매각·진행 예정 ' + cnt(sets.planned.length) + ' · 임대중 ' + cnt(sets.lease.length),
      '<button type="button" class="sh-btn" data-go="sector">← 섹터 목록</button>' +
      '<button type="button" class="sh-btn primary" data-sector-go="' + esc(k) + '">🗺️ 지도에서 보기 →</button>');
    return head + body;
  }

  /* 8-2. 섹터별 딜현황 및 예정 물건 — 연도는 하드코딩하지 않고 매년 자동 계산 */
  var PIPE = { year: 0, mode: 'planned' };
  function pipelineYears() {
    var nowY = new Date().getFullYear();
    var ys = [];
    for (var i = 0; i <= 5; i++) ys.push(nowY + i);   /* 올해부터 5년 뒤까지 — 지난 연도·먼 미래는 버튼으로 만들지 않습니다 */
    return ys;
  }
  function yearOf(a, y) {
    var txt = String(a.maturity_schedule || '') + ' ' + String(a.notes || '').slice(0, 400);
    return new RegExp('\\b' + y + '\\b').test(txt) || new RegExp(String(y).slice(2) + '\\s*년').test(txt);
  }
  function viewPipeline() {
    var all = modeAssets();
    var years = pipelineYears();
    var nextY = new Date().getFullYear() + 1;
    var pick = years.indexOf(PIPE.year) >= 0 ? PIPE.year : (years.indexOf(nextY) >= 0 ? nextY : years[0]);
    PIPE.year = pick;
    var mode = (PIPE.mode === 'progress') ? 'progress' : 'planned';

    var rows = {};
    all.forEach(function (a) {
      if (!rows[a.sector]) rows[a.sector] = { n: 0, sale: 0, lease: 0, planned: 0, inDeal: 0, yy: 0, dc: 0 };
      var r = rows[a.sector];
      r.n++;
      if (hasSale(a)) r.sale++;
      if (hasLease(a)) r.lease++;
      if (isProgress(a)) r.inDeal++;
      if (!hasSale(a) && (isProgress(a) || hasSchedule(a))) r.planned++;
      if (yearOf(a, pick)) r.yy++;
      if (a.sector === 'datacenter') r.dc++;
    });
    var order = Object.keys(rows).sort(function (a, b) { return rows[b].n - rows[a].n; });
    var yyTotal = order.reduce(function (s, k) { return s + rows[k].yy; }, 0);
    var progTotal = order.reduce(function (s, k) { return s + rows[k].inDeal; }, 0);
    var dcLive = all.filter(function (a) { return a.sector === 'datacenter' && (tradeStates(a).length || isProgress(a)); }).length;
    var yLabel = String(pick).slice(2) + '년';

    var body = sectorLegend();
    body += '<div class="sh-tools-line">' + years.map(function (y) {
      return '<button type="button" class="sh-btn' + (y === pick ? ' primary' : '') + '" data-year="' + y + '">' + String(y).slice(2) + '년' + (y === nextY ? ' (차기)' : '') + '</button>';
    }).join('') + '<span class="sh-sub2">올해부터 5년 뒤까지 — 일정·비고의 연도 표기를 자동 집계</span></div>';

    body += '<div class="sh-tools-line">' +
      '<button type="button" class="sh-btn' + (mode === 'planned' ? ' primary' : '') + '" data-pipe-mode="planned">📅 ' + yLabel + ' 예정·만기 <b>' + cnt(yyTotal) + '</b></button>' +
      '<button type="button" class="sh-btn' + (mode === 'progress' ? ' primary' : '') + '" data-pipe-mode="progress">🚧 거래·개발 진행중 <b>' + cnt(progTotal) + '</b></button>' +
      '<span class="sh-sub2">예정·만기는 연도 일정 기준, 진행중은 상태 구분(거래진행중·계약체결·인허가·개발중) 기준</span></div>';

    body += '<div class="sh-kpis">' +
      kpiCard(yLabel + ' 예정·만기', cnt(yyTotal) + '건', '일정·비고에 ' + pick + ' 표기') +
      kpiCard('거래·개발 진행', cnt(progTotal) + '건', '거래진행중·계약체결·인허가·개발중') +
      kpiCard('거래중 DC', cnt(dcLive) + '건', '데이터센터(개발·매각·임대 진행)') +
      '</div>' +
      '<div class="sh-note">매년 자동 갱신되는 섹터별 딜현황입니다. <b>' + yLabel + ' 예정</b>은 만기·매각예정 일정이나 비고에 ' + pick + '이 적힌 건, <b>거래·개발 진행</b>은 상태 구분이 진행 단계인 건입니다. 표와 섹터명·숫자를 누르면 그 섹터의 <b>물건 목록</b>이 열립니다.</div>';

    body += '<div class="sh-table-wrap"><table class="sh-table"><thead><tr>' +
      '<th>섹터</th><th>전체</th><th>매각중</th><th>매각·진행 예정</th><th>임대중</th><th>거래·개발 진행</th><th>' + yLabel + ' 예정</th></tr></thead><tbody>';
    order.forEach(function (k) {
      var r = rows[k];
      body += '<tr><td><button type="button" class="sh-tbl-nm" data-slgoto="all" data-sector="' + esc(k) + '">' +
        sectorIcon(k) + ' <b>' + esc(sectorLabel(k)) + '</b></button></td>' +
        '<td>' + cnt(r.n) + '</td>' +
        '<td><button type="button" class="sh-tbl-n" data-slgoto="sale" data-sector="' + esc(k) + '">' + cnt(r.sale) + '</button></td>' +
        '<td><button type="button" class="sh-tbl-n' + (r.planned ? ' hot' : '') + '" data-slgoto="planned" data-sector="' + esc(k) + '">' + cnt(r.planned) + '</button></td>' +
        '<td><button type="button" class="sh-tbl-n" data-slgoto="lease" data-sector="' + esc(k) + '">' + cnt(r.lease) + '</button></td>' +
        '<td>' + cnt(r.inDeal) + '</td>' +
        '<td>' + (r.yy ? '<b class="hot">' + cnt(r.yy) + '</b>' : '0') + '</td></tr>';
    });
    body += '</tbody></table></div>';

    if (mode === 'planned') {
      var planItems = all.filter(function (a) { return yearOf(a, pick); });
      planItems.sort(function (a, b) { return String(a.sector).localeCompare(String(b.sector)); });
      body += groupSection('pipe-planned', planItems, {
        title: '📅 ' + yLabel + ' 예정·만기 물건',
        hint: '매각·임대·개발 일정이 ' + pick + '년으로 기재된 물건',
        empty: '일정에 <b>' + pick + '</b>이 적힌 물건이 아직 없습니다. (만기·매각예정 일정이 채워지면 자동으로 올라옵니다)',
        extra: function (a) { return '<span class="shr-when">' + esc(String(a.maturity_schedule || '').slice(0, 34)) + '</span>'; }
      });
    } else {
      var progItems = all.filter(isProgress);
      body += groupSection('pipe-progress', progItems, {
        title: '🚧 거래·개발 진행중 물건',
        hint: '거래진행중·계약체결·인허가·개발중',
        empty: '상태 구분이 진행 단계인 물건이 아직 없습니다.',
        extra: function (a) { return '<span class="shr-when">' + esc(String(a.status || a.status_group || '').slice(0, 34)) + '</span>'; }
      });
    }
    return pageHead('📅 ' + yLabel + ' 섹터별 딜현황 및 예정 물건', '연도 자동 갱신 · 거래중 DC 포함 · 목록은 지도로 넘기지 않고 그 자리에서 펼쳐 봅니다', '') + body;
  }

  /* 8-3. 매도인 — 보유(운용) 리스트
     🏦 운용사 / 🏢 매도인(소유주) / ⚪ 소유주 미기재 3섹션 · 카드를 누르면 그 아래로 물건이 쭉 펼쳐집니다 (2026-12-08) */
  var OWNER = { open: {}, all: false, more: {} };
  /* 이름 기준 자동 분류입니다 — 시트에 owner_type 컬럼이 없어 루카운트가 생길 수 있습니다. */
  var AMC_NAME_RE = /(자산운용|투자운용|자산관리|AMC|리츠|REIT|코람코|이지스|라살|마스턴|젠스턴|캡스톤|캑스톤|멀티에셋|스톤브릿지|SRA)/i;
  var NO_OWNER = '(소유주 미기재)';
  function ownerKind(name) {
    if (!name || name === NO_OWNER) return 'none';
    return AMC_NAME_RE.test(name) ? 'amc' : 'seller';
  }
  function ownerCard(o, g) {
    var open = !!OWNER.open[o] || OWNER.all;
    var secs = Object.keys(g.sectors).sort(function (a, b) { return g.sectors[b] - g.sectors[a]; }).slice(0, 5)
      .map(function (k) { return sectorIcon(k) + ' ' + sectorLabel(k) + ' ' + g.sectors[k]; }).join(' · ');
    var lim = OWNER.all ? g.items.length : (OWNER.more[o] || 10);
    var shown = Math.min(lim, g.items.length);
    var h = '<div class="sh-owner' + (open ? ' is-open' : '') + '" data-owner-card="' + esc(o) + '">' +
      '<button type="button" class="so-top so-toggle" data-owner="' + esc(o) + '" aria-expanded="' + open + '">' +
      '<span class="so-chev">' + (open ? '▾' : '▸') + '</span><b>' + esc(o) + '</b>' +
      '<span class="so-n">' + cnt(g.n) + '건</span></button>' +
      '<div class="so-meta">' + esc(secs) + '</div>' +
      '<div class="so-badges">' +
      (g.sale ? '<span class="sh-chip">🏷️ 매각중 ' + cnt(g.sale) + '</span>' : '') +
      (g.lease ? '<span class="sh-chip">🔑 임대중 ' + cnt(g.lease) + '</span>' : '') +
      (g.planned ? '<span class="sh-chip">📅 진행·예정 ' + cnt(g.planned) + '</span>' : '') + '</div>';
    if (!open) return h + '</div>';
    h += '<div class="sh-list so-rows">' + g.items.slice(0, shown).map(function (a) { return assetRow(a); }).join('') + '</div>';
    if (shown < g.items.length) {
      h += '<button type="button" class="sh-btn sh-more" data-owner-more="' + esc(o) + '">더 보기 +' + Math.min(20, g.items.length - shown) + ' <span class="sh-sub2">(' + cnt(shown) + '/' + cnt(g.items.length) + ')</span></button>';
    }
    return h + '</div>';
  }
  function viewOwnerHoldings() {
    var all = modeAssets();
    var by = {};
    all.forEach(function (a) {
      var o = ownerLabel(a) || NO_OWNER;
      if (!by[o]) by[o] = { n: 0, sale: 0, lease: 0, planned: 0, sectors: {}, items: [] };
      var g = by[o];
      g.n++;
      if (hasSale(a)) g.sale++;
      if (hasLease(a)) g.lease++;
      if (!hasSale(a) && (isProgress(a) || hasSchedule(a))) g.planned++;
      g.sectors[a.sector] = (g.sectors[a.sector] || 0) + 1;
      g.items.push(a);
    });
    var names = Object.keys(by);
    var amc = names.filter(function (o) { return ownerKind(o) === 'amc'; }).sort(function (a, b) { return by[b].n - by[a].n; });
    var seller = names.filter(function (o) { return ownerKind(o) === 'seller'; }).sort(function (a, b) { return by[b].n - by[a].n; });
    var none = names.filter(function (o) { return ownerKind(o) === 'none'; });
    var countOf = function (list) { return list.reduce(function (s, o) { return s + by[o].n; }, 0); };

    var body = '<div class="sh-kpis">' +
      kpiCard('🏦 운용사', cnt(amc.length) + '곳', cnt(countOf(amc)) + '건 보유·운용') +
      kpiCard('🏢 매도인(소유주)', cnt(seller.length) + '곳', cnt(countOf(seller)) + '건 보유') +
      kpiCard('물건', cnt(all.length) + '건', '현재 모드 기준') +
      kpiCard('매각·임대 진행', cnt(all.filter(function (a) { return tradeStates(a).length; }).length) + '건', '매각중·임대중') +
      '</div>' +
      '<div class="sh-note"><b>운용사·리츠</b>는 이름 기준으로 자동 분류합니다(이지스·라살·마스턴·코람코·젠스턴·캡스톤자산운용, ㈜…리츠 등). 나머지는 <b>매도인(소유주)</b>으로, 이름이 비면 맨 아래 <b>미기재</b>로 묶습니다. 시트에 소유 유형(owner_type) 컬럼이 없어 루카운트 오분류가 있을 수 있습니다 — 컬럼이 생기면 이 화면에서 정확도를 바로 보정합니다. 주체 카드를 누르면 그 아래로 물건이 펼쳐지고, 행을 누르면 스펙·상태·일정이 그 자리에서 열립니다.</div>';

    body += '<div class="sh-tools-line"><button type="button" class="sh-btn" data-owner-all="1">' +
      (OWNER.all ? '전체 접기' : '전체 펼치기') + '</button><span class="sh-sub2">주체를 눌러도 펼치고 접을 수 있습니다</span></div>';

    function section(title, list, hint) {
      if (!list.length) return '';
      return '<section class="sh-grp" data-owner-sec="' + esc(title) + '"><div class="sh-grp-head"><h3 class="sh-h3">' + title +
        ' <span class="sh-h3s">' + cnt(list.length) + '곳 · ' + cnt(countOf(list)) + '건</span>' +
        '<span class="sh-h3h">' + esc(hint) + '</span></h3></div>' +
        '<div class="sh-list">' + list.map(function (o) { return ownerCard(o, by[o]); }).join('') + '</div></section>';
    }
    body += section('🏦 운용사 · 리츠', amc, '자산운용사·투자운용·리츠 (이름 기준)');
    body += section('🏢 매도인(소유주)', seller, '법인·기관·개인 소유주');
    body += section('⚪ ' + NO_OWNER, none, '소유주 이름이 비어 있는 물건 — 매도인 목록에는 넣지 않았습니다');
    body += '<p class="sh-sub2" style="margin-top:14px">※ 분류는 이름 기준 자동 분류입니다. DB(assets)에 owner_type(운용사·리츠·법인·기관·개인) 컬럼이 추가되면 정확도가 올라갑니다 — 시트 반영은 준오님 확인 후에 진행합니다.</p>';
    return pageHead('📋 매도인(임대인) · 보유·운용 리스트', cnt(all.length) + '건 · 주체 ' + cnt(names.length) + '곳 (운용사 ' + cnt(amc.length) + ' · 매도인 ' + cnt(seller.length) + ')', '') + body;
  }

  /* 8-4. 매도인 — 임대차 현황 */
  function viewOwnerLease() {
    var all = assets();
    var withT = all.filter(function (a) { return String(a.tenants || '').trim(); });
    var lease = all.filter(function (a) { return tradeStates(a).indexOf('lease') >= 0; });
    var body = '<div class="sh-kpis">' +
      kpiCard('임대차 정보 있음', cnt(withT.length) + '건', '임차인·면적·기간 기재') +
      kpiCard('임대중(모집·진행)', cnt(lease.length) + '건', 'LM 포함') +
      kpiCard('임대료 표기', cnt(all.filter(function (a) { return String(a.price_info || '').indexOf('임대') >= 0; }).length) + '건', 'price_info 기준') +
      '</div>' +
      '<div class="sh-note">임차인·면적·만기는 <b>물건 DB에 기재된 값</b>만 표시합니다. 렌트롤(WALE·공실률·임대료 상세)은 자문사 VDR에 자료가 있는 건부터 연결할 자리입니다.</div>';
    if (!withT.length) return pageHead('🔑 매도인(임대인) · 임대차 현황', '임차인·만기·임대조건', '') + body + emptyBox('임대차 정보가 기재된 물건이 아직 없습니다.');
    body += '<div class="sh-list">';
    withT.slice(0, 120).forEach(function (a) {
      body += '<button type="button" class="sh-row tall" data-asset="' + esc(a.id) + '">' +
        '<span class="shr-dot" style="background:' + sectorColor(a.sector) + '"></span>' +
        '<span class="shr-main"><b>' + esc(a.name) + '</b>' +
        '<span class="shr-sub">' + esc([sectorLabel(a.sector), a.region, ownerLabel(a)].filter(Boolean).join(' · ')) + '</span>' +
        '<span class="shr-tenant">👥 ' + esc(String(a.tenants).slice(0, 90)) + '</span></span>' +
        '<span class="shr-x">' + esc(String(a.maturity_schedule || '').slice(0, 24)) + '</span></button>';
    });
    body += '</div>';
    return pageHead('🔑 매도인(임대인) · 임대차 현황', '임차인·만기·임대조건', '') + body;
  }

  /* 8-5. 매도인 — 서류 자동제출함 (UI/구조 자리) */
  function viewOwnerDocs() {
    var docs = [
      { k: '사업자등록증', d: '법인·개인사업자 등록 증명', v: '발급일·유효기간 관리' },
      { k: '법인등기부등본', d: '법인 기본정보·임원·지분', v: '3개월 이내 발급본' },
      { k: '인감증명서', d: '법인 인감 증명', v: '3개월 이내 발급본' },
      { k: '사용인감계', d: '계약·입찰용 사용인감', v: '계약서와 동일 인영' },
      { k: '주주명부', d: '지분 구조 확인(금융기관)', v: '최근 기준' },
      { k: '납세증명서', d: '국세·지방세 완납', v: '유효기간 확인' }
    ];
    var body = '<div class="sh-note">입찰·계약 때마다 반복 요청하던 기본 서류를 <b>한 번 제출 → 자동 첨부</b>로 바꾸는 자리입니다. 지금은 화면 구조만 있고, 서버 저장소(Google Drive 연결)와 유효기간 알림은 다음 단계입니다.</div>';
    body += '<div class="sh-grid docs">';
    docs.forEach(function (d) {
      body += '<div class="sh-doc"><div class="sd-top"><b>' + esc(d.k) + '</b><span class="sh-chip off">준비 중</span></div>' +
        '<div class="sd-desc">' + esc(d.d) + '</div><div class="sd-meta">' + esc(d.v) + '</div>' +
        '<button type="button" class="sh-mini" disabled>제출함에 올리기 (준비 중)</button></div>';
    });
    body += '</div>';
    body += '<div class="sh-steps"><h3 class="sh-h3">제출 흐름(설계)</h3><ol>' +
      '<li>매도인·자문사가 기본 서류를 <b>1회 업로드</b> — 유효기간(3개월) 자동 계산</li>' +
      '<li>RFP·입찰 단계에서 요구 서류를 <b>선택하면 자동 첨부</b> (사업자등록증·법인등기부·인감증명·사용인감계)</li>' +
      '<li>만료 예정 서류는 <b>D-14 알림</b>, 만료 시 제출 잠금</li>' +
      '<li>제출 이력은 관리자 로그에 남김 — 누가·언제·어느 딜에 첨부했는지</li></ol></div>';
    return pageHead('🗂️ 매도인(임대인) · 서류 자동제출함', '기본 서류 1회 제출 → 입찰·계약 단계 자동 첨부 (구조 자리)', '') + body;
  }

  /* 8-6. 매수인 — 전문가·파트너 */
  function viewPartners() {
    var D = window.NAI_ADVISOR_DATA || {};
    var advisors = D.advisors || [];
    var cats = [
      { k: 'DC 운용·임차', i: '⚡', note: '데이터센터 운영사·앵커 임차인' },
      { k: '호텔 운영사', i: '🏨', note: '브랜드·운영 위탁사' },
      { k: '증권사·저축은행', i: '🏦', note: '대출·금융주선' },
      { k: 'CI(건설투자)', i: '🏗️', note: '시행·건설투자' },
      { k: '자문사', i: '🧾', note: '회계·PM·부동산 자문 — 아래 명부', n: advisors.length },
      { k: '건축설계', i: '📐', note: '설계·인허가' },
      { k: '엔지니어링', i: '🛠️', note: '구조·설비·감리' },
      { k: '법무법인', i: '⚖️', note: '실사·계약·분쟁' },
      { k: '감정평가', i: '📊', note: '감정·가치산정' },
      { k: '중개법인', i: '🤝', note: '상업용 중개' },
      { k: '지역부동산', i: '📍', note: '권역별 현지 네트워크(추가 확보)' }
    ];
    var body = '<div class="sh-note">파트너 유형별 창입니다. SI·FI·물류화주는 <b>매수인 › 투자자 Pool</b>에서 컨택포인트와 함께 보고(등록자 본인만 컨택 열람), 여기서는 <b>견적·의뢰가 필요한 전문 파트너</b>를 다룹니다.</div>';
    body += '<div class="sh-grid">';
    cats.forEach(function (c) {
      body += '<div class="sh-cat"><div class="sc-top"><span class="sc-ico">' + c.i + '</span><b>' + esc(c.k) + '</b>' +
        (c.n ? '<span class="ss-n">' + cnt(c.n) + '</span>' : '<span class="sh-chip off">DB 확장 예정</span>') + '</div>' +
        '<div class="sc-note">' + esc(c.note) + '</div></div>';
    });
    body += '</div>';
    if (advisors.length) {
      body += '<h3 class="sh-h3">🧾 자문사 명부 (확인된 자문사)</h3><div class="sh-list">';
      advisors.forEach(function (ad) {
        body += '<div class="sh-row static"><span class="shr-main"><b>' + esc(ad.name || ad.short) + '</b>' +
          '<span class="shr-sub">' + esc(ad.memo || '') + '</span></span>' +
          '<button type="button" class="sh-mini" data-go="advise">자문사 딜 →</button></div>';
      });
      body += '</div>';
    }
    /* 물건 상세에서 만든 요청(이 브라우저) — 서버 접수 전 임시 목록 */
    var reqs = partnerReqs();
    body += '<h3 class="sh-h3">📌 최근 파트너 매칭 요청 <span class="sh-h3s">이 브라우저 · 최대 40건</span></h3>';
    if (reqs.length) {
      body += '<div class="sh-list">' + reqs.slice(0, 10).map(function (r) {
        return '<button type="button" class="sh-row" data-asset="' + esc(r.assetId) + '">' +
          '<span class="shr-main"><b>' + esc(r.name || r.assetId) + '</b>' +
          '<span class="shr-sub">' + esc((r.types || []).join(' · ')) + (r.note ? ' — ' + esc(r.note) : '') + '</span></span>' +
          '<span class="shr-x">' + esc(String(r.at || '').slice(0, 10)) + '</span></button>';
      }).join('') + '</div>';
    } else {
      body += '<div class="sh-empty">아직 요청이 없습니다. <b>물건 상세 › 🏦 파트너 매칭</b>에서 물건 정보가 채워진 요청서를 만들 수 있습니다.</div>';
    }
    return pageHead('🧩 파트너 매칭 · 전문가·파트너', '조건 매칭 후 성사 시 상호 컨택 공개', '') + body;
  }

  /* 8-7. 자문사 딜룸 — 입찰·평가 */
  function viewBidroom() {
    var D = window.NAI_ADVISOR_DATA || {};
    var deals = (D.deals || []).filter(function (d) { return d.stage === 'rfp' || d.stage === 'ex'; });
    var advName = {};
    (D.advisors || []).forEach(function (a) { advName[a.id] = a.short || a.name; });
    var steps = [
      { t: '① 입찰 공고', d: '물건별 입찰 공고·요구 서류 등록, 입찰 기일은 홈 D-day에 표시' },
      { t: '② Bid Package 수령', d: '사업자등록증·법인등기부·인감증명·사용인감계는 서류 제출함에서 자동 첨부' },
      { t: '③ LOI · LOC', d: '투자의향서·자금확인서 제출 — 금융기관은 3단계 실체 진위확인 통과분만 인정' },
      { t: '④ AI 평가 + 담당자 평가', d: 'AI 평가 결과와 담당자 의견을 함께 보고 우협·차협 선정' },
      { t: '⑤ 선정 통지', d: '우협·차협 통지 후 자문계약·매매계약 단계로 이동' }
    ];
    var body = '<div class="sh-steps"><h3 class="sh-h3">입찰 · Bid Package · LOI/LOC · 평가</h3><ol class="sh-flow">';
    steps.forEach(function (s) { body += '<li><b>' + esc(s.t) + '</b><span>' + esc(s.d) + '</span></li>'; });
    body += '</ol></div>';
    body += '<div class="sh-kpis">' + kpiCard('입찰·우협 단계', cnt(deals.length) + '건', '자문사 딜 기준') +
      kpiCard('자문사', cnt((D.advisors || []).length) + '곳', '확인된 명부') +
      kpiCard('기준일', esc(D.asOf || '-'), '자문사 딜 데이터') + '</div>';
    if (!deals.length) return pageHead('⚖️ 자문사 딜룸 · 입찰·평가', '제안서·입찰·평가', '') + body + emptyBox('입찰·우협 단계 딜이 아직 없습니다.');
    body += '<div class="sh-list">';
    deals.forEach(function (d) {
      var advs = (d.advisors || []).map(function (id) { return advName[id] || id; }).join(' · ');
      body += '<div class="sh-row static tall"><span class="shr-main"><b>' + esc(d.name) + '</b>' +
        '<span class="shr-sub">' + esc([advs, d.seller, d.price].filter(Boolean).join(' · ')) + '</span>' +
        '<span class="shr-tenant">' + esc(String(d.point || '').slice(0, 120)) + '</span></span>' +
        '<span class="shr-x">' + (d.stage === 'ex' ? '<span class="sh-chip hot">우협</span>' : '<span class="sh-chip">입찰</span>') +
        (d.asset_id ? ' <button type="button" class="sh-mini" data-vdr="' + esc(d.asset_id) + '">VDR</button>' : '') + '</span></div>';
    });
    body += '</div>';
    return pageHead('⚖️ 자문사 딜룸 · 입찰·평가', 'Bid Package · LOI/LOC · AI 평가 · 우협 선정', '') + body;
  }

  /* 8-8. 물건분석 — 권리분석 */
  function viewRights() {
    var all = assets();
    var auc = all.filter(isAuc);
    var body = '<div class="sh-note">권리관계는 <b>등기부등본 갑구(소유권)·을구(근저당·가압류)</b>와 <b>건축물대장·토지대장</b>으로 확인합니다. 경·공매 물건은 말소기준권리·인수위험까지 봐야 하므로 <b>경·공매 모드 › 권리분석기</b>를 쓰세요.</div>';
    body += '<div class="sh-steps"><h3 class="sh-h3">확인 체크리스트</h3><ul class="sh-check">' +
      ['등기부등본 갑구 — 소유권 변동·가압류·가처분', '을구 — 근저당·전세권·임차권등기, 채권최고액', '건축물대장 — 용도·면적·위반건축물', '토지대장·토지이용계획 — 지목·용도지역·개발행위 제한', '임대차 — 전입일·확정일자·보증금(대항력)', '세금 — 취득세·재산세·종부세 체납'].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
    body += '<div class="sh-kpis">' + kpiCard('분석 대상', cnt(all.length) + '건', '현재 모드') +
      kpiCard('경·공매', cnt(auc.length) + '건', '권리분석기 대상') +
      kpiCard('좌표 없음', cnt(all.filter(function (a) { return !(a.lat && a.lng); }).length) + '건', '지번 확인 필요') + '</div>';
    if (auc.length) {
      body += '<h3 class="sh-h3">🏛️ 경·공매 물건 — 권리 요약</h3><div class="sh-list">';
      auc.slice(0, 30).forEach(function (a) {
        var r = a.rights || {};
        var bits = [];
        if (r.lessees || r.tenant_count) bits.push('임차인 ' + (r.lessees || r.tenant_count));
        if (r.deposit) bits.push('보증금 ' + r.deposit);
        if (r.takeover) bits.push('인수 ' + r.takeover);
        body += '<button type="button" class="sh-row" data-asset="' + esc(a.id) + '">' +
          '<span class="shr-dot" style="background:#b45309"></span>' +
          '<span class="shr-main"><b>' + esc(a.name) + '</b><span class="shr-sub">' + esc([a.region, a.status].filter(Boolean).join(' · ')) + '</span></span>' +
          '<span class="shr-x">' + esc(bits.join(' · ') || '권리 요약 없음') + '</span></button>';
      });
      body += '</div>';
    }
    return pageHead('⚖️ 물건분석 · 권리분석', '등기·대장·임대차 확인 체크리스트', '') + body;
  }

  /* 8-9. 물건분석 — 임차인 분석 */
  function viewTenant() {
    var all = assets();
    var withT = all.filter(function (a) { return String(a.tenants || '').trim(); });
    var names = {};
    withT.forEach(function (a) {
      String(a.tenants).split(/[,/·;]/).forEach(function (raw) {
        var s = String(raw || '').trim();
        if (!s) return;
        var nm = s.split(/[\(\（]/)[0].trim();
        if (nm.length < 2) return;
        names[nm] = (names[nm] || 0) + 1;
      });
    });
    var top = Object.keys(names).sort(function (a, b) { return names[b] - names[a]; }).slice(0, 14);
    var body = '<div class="sh-kpis">' + kpiCard('임차인 기재 물건', cnt(withT.length) + '건', 'tenants 컬럼 기준') +
      kpiCard('임차인(중복 제외)', cnt(Object.keys(names).length) + '곳', '이름 기준 집계') +
      kpiCard('WALE', '연결 전', '렌트롤 자료 필요') + '</div>';
    body += '<div class="sh-note">임차인명은 DB의 <b>tenants</b> 문구를 이름 단위로 나눈 집계입니다. <b>WALE·공실률·임대료 상세</b>는 렌트롤(자문사 VDR·매도인 제출 자료)이 연결되면 이 화면에서 계산합니다.</div>';
    if (top.length) {
      body += '<h3 class="sh-h3">주요 임차인</h3><div class="sh-chips">' +
        top.map(function (k) { return '<span class="sh-chip">' + esc(k) + ' <b>' + names[k] + '</b></span>'; }).join('') + '</div>';
    }
    if (withT.length) {
      body += '<h3 class="sh-h3">물건별 임차 현황</h3><div class="sh-list">';
      withT.slice(0, 60).forEach(function (a) {
        body += '<button type="button" class="sh-row tall" data-asset="' + esc(a.id) + '">' +
          '<span class="shr-dot" style="background:' + sectorColor(a.sector) + '"></span>' +
          '<span class="shr-main"><b>' + esc(a.name) + '</b><span class="shr-sub">' + esc([sectorLabel(a.sector), a.region].filter(Boolean).join(' · ')) + '</span>' +
          '<span class="shr-tenant">👥 ' + esc(String(a.tenants).slice(0, 110)) + '</span></span>' +
          '<span class="shr-x">' + esc(String(a.maturity_schedule || '').slice(0, 20)) + '</span></button>';
      });
      body += '</div>';
    } else {
      body += emptyBox('임차인 정보가 기재된 물건이 아직 없습니다.');
    }
    return pageHead('👥 물건분석 · 임차인 분석', '임차인·만기·임대조건 요약', '') + body;
  }

  /* 8-8. 본계약·법무 검토 — 매도인 ↔ 자문사 딜룸 쌍방 연동 (2026-12-08 확정) */
  var CONTRACT_STAGES = [
    { id: 'adv', label: '자문 선정', d: 'RFP 평가 → 우선협상 자문사 선정' },
    { id: 'ca', label: '수기 CA', d: '비밀유지계약 발송·결재·날인·등록·회수' },
    { id: 'advagree', label: '자문계약 체결', d: '자문 보수·범위 확정, 양쪽 동일 단계로 반영' },
    { id: 'draft', label: '본계약 초안', d: '매매계약·임대차계약 초안 작성(매도인↔매수인)' },
    { id: 'legal', label: '법무법인 검토', d: '계약서·특약 검토 의견' },
    { id: 'revise', label: '수정·회신', d: '검토 의견 반영, 조항 협의' },
    { id: 'sign', label: '서명·날인', d: '사용인감계 대조·전자서명' },
    { id: 'close', label: '체결·보관', d: '체결본 보관·등기·잔금 일정' }
  ];
  function viewContracts() {
    var D = window.NAI_ADVISOR_DATA || {};
    var deals = (D.deals || []).filter(function (d) { return d.stage === 'ex' || d.stage === 'spa' || d.stage === 'done'; });
    var closed = assets().filter(function (a) { return String(a.status_group || '') === '계약체결'; });
    var advName = {};
    (D.advisors || []).forEach(function (a) { advName[a.id] = a.short || a.name; });

    var body = '<div class="sh-note"><b>매도인 탭과 자문사 딜룸 탭은 같은 계약 레코드를 봅니다(쌍방 연동).</b> 어느 쪽에서 단계를 옮겨도 반대쪽에 그대로 보입니다. RFP·제안·수기 CA·자문계약은 기존 흐름을 그대로 쓰고, 그 뒤에 <b>본계약(매매·임대차) + 법무법인 검토</b> 단계를 이어 붙였습니다.</div>';

    body += '<div class="sh-steps"><h3 class="sh-h3">계약 단계</h3><ol class="sh-flow contract">' +
      CONTRACT_STAGES.map(function (s, i) {
        return '<li><b>' + (i + 1) + '. ' + esc(s.label) + '</b><span>' + esc(s.d) + '</span></li>';
      }).join('') + '</ol></div>';

    body += '<div class="sh-kpis">' +
      kpiCard('계약·우협 단계', cnt(deals.length) + '건', '자문사 딜 기준') +
      kpiCard('계약체결 표시 물건', cnt(closed.length) + '건', '물건 DB status_group') +
      kpiCard('법무 검토', '단계 정의 완료', '서버 저장(deal_contracts) 연결 전') +
      '</div>';

    body += '<h3 class="sh-h3">계약 레코드 구조 (저장 위치 설계)</h3><div class="sh-table-wrap"><table class="sh-table"><thead><tr>' +
      '<th>필드</th><th>값</th><th>설명</th></tr></thead><tbody>' +
      [['deal_id', '자문사 딜 ID', 'advisordata 의 딜과 1:1'],
        ['asset_id', '물건 DB ID', '지도·상세와 연결'],
        ['contract_type', '매매 | 임대차', '본계약 종류'],
        ['stage', CONTRACT_STAGES.map(function (s) { return s.id; }).join(' | '), '위 8단계'],
        ['counterparty', '매수인·임차인', '성사 전에는 마스킹'],
        ['law_firm', '법무법인', '검토 주체'],
        ['doc_url', '계약서·의견서', 'VDR 게이트 유지'],
        ['signed_at', '체결일', '잔금·등기 일정 기준']].map(function (r) {
        return '<tr><td><b>' + esc(r[0]) + '</b></td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    body += '<div class="sh-note">이 표의 레코드는 아직 <b>비공개 시트에 만들지 않았습니다</b> — 화면·상태 단계만 먼저 확정했고, 서버(Apps Script)에 <code>deal_contracts</code> 를 추가하면 저장·알림이 켜집니다. 저장 전까지 상태 변경은 하지 않습니다.</div>';

    if (deals.length) {
      body += '<h3 class="sh-h3">계약 단계에 있는 딜</h3><div class="sh-list">';
      deals.forEach(function (d) {
        var advs = (d.advisors || []).map(function (id) { return advName[id] || id; }).join(' · ');
        var stg = d.stage === 'done' ? '체결·보관' : (d.stage === 'spa' ? '서명·날인' : '법무 검토');
        body += '<div class="sh-row static tall"><span class="shr-main"><b>' + esc(d.name) + '</b>' +
          '<span class="shr-sub">' + esc([advs, d.seller, d.price].filter(Boolean).join(' · ')) + '</span></span>' +
          '<span class="shr-x"><span class="sh-chip">' + esc(stg) + '</span>' +
          (d.asset_id ? ' <button type="button" class="sh-mini" data-asset="' + esc(d.asset_id) + '">물건</button>' : '') + '</span></div>';
      });
      body += '</div>';
    }
    if (closed.length) {
      body += '<h3 class="sh-h3">물건 DB · 계약체결</h3><div class="sh-list">';
      closed.slice(0, 20).forEach(function (a) { body += assetRow(a, '<span class="sh-chip">계약체결</span>'); });
      body += '</div>';
    }
    return pageHead('📝 본계약·법무 검토', '매매·임대차 본계약 단계 · 법무법인 검토 — 매도인 ↔ 딜룸 쌍방 연동', '') + body;
  }

  /* 8-9. 딜룸 — NAI 진행 딜 (관리자 탭 NAI 매각·임대와 같은 레코드, 외부 홍보 풀 없음) */
  function viewDealroomNai() {
    var base = ((st() && st().base) || []);
    var all = base.filter(function (a) { return isNai(a); });
    var live = all.filter(function (a) { return tradeStates(a).length > 0; });
    var sale = live.filter(function (a) { return tradeStates(a).indexOf('sale') >= 0; });
    var lease = live.filter(function (a) { return tradeStates(a).indexOf('lease') >= 0; });
    var body = '<div class="sh-note">NAI 매각·임대 <b>진행 중인 딜</b>은 <b>관리자 › NAI 매각 · NAI 임대</b>에서 관리하고, 같은 레코드를 여기 딜룸에도 보여 줍니다(단일 소스). <b>외부 홍보용으로 따로 풀지 않습니다</b> — 이 화면은 딜룸 권한자만 봅니다.</div>';
    body += '<div class="sh-kpis">' + kpiCard('NAI 진행 딜', cnt(live.length) + '건', '매각중·임대중') +
      kpiCard('매각', cnt(sale.length) + '건', '🏷️') +
      kpiCard('임대', cnt(lease.length) + '건', '🔑') + '</div>';
    if (!live.length) return pageHead('🏷️ 자문사 딜룸 · NAI 진행 딜', '관리자 탭 NAI 매각·임대와 연동', '') + body + emptyBox('진행 중인 NAI 매각·임대 딜이 없습니다.');
    body += '<div class="sh-list">';
    live.slice(0, 80).forEach(function (a) {
      var ts = tradeStates(a);
      body += assetRow(a, ts.indexOf('sale') >= 0 ? '<span class="sh-chip">🏷️ 매각중</span>' : '<span class="sh-chip">🔑 임대중</span>');
    });
    body += '</div>';
    return pageHead('🏷️ 자문사 딜룸 · NAI 진행 딜', '관리자 탭 NAI 매각·임대와 연동 (외부 홍보 없음)', '') + body;
  }

  /* 8-10. 물건분석 — 시장분석·사례 */
  function viewMarket() {
    var R = window.OAAB_MARKET_REPORT_2026Q3 || {};
    var metrics = R.sectors_home_metrics || [];
    var meta = R.meta || {};
    var body = '<div class="sh-tools-line"><button type="button" class="sh-btn primary" data-go="report">📊 2026 3Q 통합 마켓 리포트 열기</button>' +
      '<span class="sh-sub2">기준일 ' + esc(meta.as_of || '-') + ' · ' + esc(meta.published || '-') + ' 발간</span></div>';
    if (R.headline && R.headline.length) {
      body += '<ul class="sh-headlines">' + R.headline.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul>';
    }
    if (metrics.length) {
      body += '<div class="sh-grid market">';
      metrics.forEach(function (m) {
        body += '<div class="sh-mcard"><div class="sm-top"><span>' + (m.icon || '📈') + '</span><b>' + esc(m.name || m.key) + '</b></div>';
        (m.metrics || []).slice(0, 4).forEach(function (x) {
          body += '<div class="sm-metric"><span class="k">' + esc(x.label) + '</span>' +
            '<b class="v">' + esc(x.value) + (x.unit ? '<small>' + esc(x.unit) + '</small>' : '') + '</b>' +
            '<span class="d">' + esc(x.delta || '') + '</span>' +
            '<span class="s">' + esc([x.src, x.as_of].filter(Boolean).join(' · ')) + '</span></div>';
        });
        body += '</div>';
      });
      body += '</div>';
    }
    body += '<div class="sh-note">거래·임대 <b>사례(comps)</b> 탭은 팀 드라이브 실적(오피스 거래 226건·진행 262건·임대 5×12권역)을 비공개 시트 경유로 연결하는 설계가 확정되어 있습니다. 공개 페이지에 내부 자료를 올리지 않기 위해 서버 ACL 경유로만 내리는 구조이며, 화면 자리는 이 섹션입니다.</div>';
    return pageHead('📈 물건분석 · 시장분석·사례', '섹터별·권역별 시장 지표와 사례', '') + body;
  }

  /* ─────────── 파트너 매칭 요청 (물건 상세 → 자동 채움) ─────────── */
  var PREQ_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':partner-req:v1';
  function partnerReqs() {
    try { var v = JSON.parse(localStorage.getItem(PREQ_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function savePartnerReq(rec) {
    var l = partnerReqs();
    l.unshift(rec);
    try { localStorage.setItem(PREQ_KEY, JSON.stringify(l.slice(0, 40))); } catch (e) { /* noop */ }
  }
  var PTYPES = ['대출·금융주선', '화재·종합보험', 'PM·FM 운영', '건축설계·엔지니어링', '감정평가', '법무·계약검토', '임차인 유치', '매수자 유치'];
  function assetById(id) {
    var s = st();
    if (!s) return null;
    if (s.index && s.index[id]) return s.index[id];
    var base = s.base || [];
    for (var i = 0; i < base.length; i++) if (base[i].id === id) return base[i];
    return null;
  }
  function partnerRequestText(a, types, note) {
    return '[딜브릿지 파트너 매칭 요청]\n' +
      '물건: ' + (a.name || '') + ' (' + (a.id || '') + ')\n' +
      '섹터·권역: ' + sectorLabel(a.sector) + ' · ' + (a.region || '-') + '\n' +
      '주소: ' + (a.address || '-') + '\n' +
      '규모/가격: ' + [a.scale_info, a.price_info].filter(Boolean).join(' · ') + '\n' +
      '소유·운용: ' + ownerLabel(a) + '\n' +
      '요청 유형: ' + types.join(', ') + '\n' +
      (note ? '요청 사항: ' + note + '\n' : '') +
      '요청일: ' + todayStr();
  }
  function ensureDbModal() {
    var m = $('#dbModal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'dbModal';
    m.className = 'modal-backdrop hidden';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="modal-card wide db-modal-card"><div class="modal-head"><h3 id="dbModalTitle"></h3>' +
      '<button type="button" class="icon-btn" data-dbm-close="1" aria-label="닫기">×</button></div>' +
      '<div class="modal-body" id="dbModalBody"></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) {
      if (e.target === m || e.target.closest('[data-dbm-close]')) closeDbModal();
    });
    return m;
  }
  function closeDbModal() { var m = $('#dbModal'); if (m) m.classList.add('hidden'); }
  function openDbModal(title, body) {
    var m = ensureDbModal();
    $('#dbModalTitle').textContent = title;
    $('#dbModalBody').innerHTML = body;
    m.classList.remove('hidden');
    return m;
  }
  function openPartnerModal(id) {
    var a = assetById(id);
    if (!a) { toast('먼저 물건을 선택하세요.', true); return; }
    var body = '<div class="pq-asset"><b>' + esc(a.name) + '</b><span>' +
      esc([sectorLabel(a.sector), a.region, a.id].filter(Boolean).join(' · ')) + '</span>' +
      '<span>' + esc([a.scale_info, a.price_info].filter(Boolean).join(' · ')) + '</span></div>' +
      '<p class="pq-guide">요청 유형을 고르면 <b>물건 정보·asset_id가 자동으로 채워진 요청서</b>가 만들어집니다. 담당자에게 보내거나, 파트너 매칭·보험 견적 화면에서 이어갈 수 있습니다.</p>' +
      '<div class="pq-types">' + PTYPES.map(function (t, i) {
        return '<label class="pq-t"><input type="checkbox" value="' + esc(t) + '"' + (i === 0 ? ' checked' : '') + '> ' + esc(t) + '</label>';
      }).join('') + '</div>' +
      '<label class="pq-note">요청 사항 (선택)<textarea id="pqNote" rows="2" placeholder="예) LTV 60% 기준 대출 가능액과 금리 조건"></textarea></label>' +
      '<div class="pq-actions">' +
      '<button type="button" class="sh-btn primary" data-pq="copy">📋 요청서 복사</button>' +
      '<button type="button" class="sh-btn" data-pq="save">💾 요청 저장 (이 브라우저)</button>' +
      '<button type="button" class="sh-btn" data-pq="fin">🧩 파트너 매칭으로</button>' +
      (legacyVisible('insurance') ? '<button type="button" class="sh-btn" data-pq="ins">🛡️ 보험 견적으로</button>' : '') +
      '</div><p class="pq-foot">서버 접수 API는 아직 없습니다 — 저장은 이 브라우저에만 남고, 실제 의뢰는 담당자에게 전달해 주세요.</p>';
    var m = openDbModal('🏦 파트너 매칭 요청', body);
    m.setAttribute('data-asset', a.id);
  }
  function partnerModalAction(kind) {
    var m = $('#dbModal');
    if (!m) return;
    var a = assetById(m.getAttribute('data-asset'));
    if (!a) return;
    var types = $$('#dbModal .pq-types input:checked').map(function (x) { return x.value; });
    var note = ($('#pqNote') && $('#pqNote').value || '').trim();
    if (!types.length) { toast('요청 유형을 하나 이상 고르세요.', true); return; }
    var text = partnerRequestText(a, types, note);
    if (kind === 'copy') {
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast('요청서를 복사했습니다. 담당자에게 붙여넣어 보내세요.'); });
      else toast('복사할 수 없습니다.', true);
      return;
    }
    if (kind === 'save') {
      savePartnerReq({ at: new Date().toISOString(), assetId: a.id, name: a.name, sector: a.sector, types: types, note: note });
      toast('요청을 저장했습니다 — 파트너 매칭 · 전문가·파트너 화면에 표시됩니다.');
      closeDbModal();
      if (currentView() === 'partners') { try { render('partners'); } catch (e) { /* noop */ } }
      return;
    }
    closeDbModal();
    go(kind === 'ins' ? 'insurance' : 'finance');
    if (kind !== 'ins') toast('매칭 마켓에서 이어서 진행하세요 — 요청서는 복사해 두었습니다.');
  }

  /* ─────────── 3주체 딜 사이클 (asset_id / deal_id 연결) ─────────── */
  var CYCLE = { assetId: '' };
  function directKey(id) { return (CFG.STORAGE_PREFIX || 'nai-map') + ':direct:' + id; }
  function isDirect(id) { try { return localStorage.getItem(directKey(id)) === '1'; } catch (e) { return false; } }
  function setDirect(id, on) { try { localStorage.setItem(directKey(id), on ? '1' : '0'); } catch (e) { /* noop */ } }
  function linkedDeals(assetId) {
    var out = [];
    try {
      if (window.NAI_ADVISE && window.NAI_ADVISE.linkedOf) out = window.NAI_ADVISE.linkedOf(assetId) || [];
    } catch (e) { out = []; }
    if (!out.length) {
      var D = window.NAI_ADVISOR_DATA || {};
      out = (D.deals || []).filter(function (d) { return d.asset_id === assetId; });
    }
    return out;
  }
  function viewDealcycle() {
    var base = ((st() && st().base) || []);
    var id = CYCLE.assetId;
    if (!id) {
      /* 기본값 — 자문사 딜이 연결된 물건, 없으면 NAI 진행 딜 */
      var D = window.NAI_ADVISOR_DATA || {};
      var withDeal = (D.deals || []).filter(function (d) { return d.asset_id; })[0];
      if (withDeal) id = withDeal.asset_id;
      else {
        var nai = base.filter(function (a) { return isNai(a) && tradeStates(a).length; })[0];
        if (nai) id = nai.id;
      }
    }
    var a = id ? assetById(id) : null;
    var picks = base.filter(function (x) { return isNai(x) && tradeStates(x).length; }).slice(0, 40);
    if (a && picks.indexOf(a) < 0) picks.unshift(a);

    var head = '<div class="sh-tools-line"><label class="sh-pick">물건 선택 <select id="cycPick">' +
      picks.map(function (x) { return '<option value="' + esc(x.id) + '"' + (a && x.id === a.id ? ' selected' : '') + '>' + esc(x.name) + ' · ' + esc(x.id) + '</option>'; }).join('') +
      '</select></label>' +
      (a ? '<span class="sh-sub2">asset_id <b>' + esc(a.id) + '</b></span>' : '') + '</div>';
    if (!a) return pageHead('🔗 3주체 딜 사이클', '매도인 · 자문사 · 매수인 연결', '') + head + emptyBox('연결할 물건을 고르세요.');

    var deals = linkedDeals(a.id);
    var deal = deals[0] || null;
    var reqs = partnerReqs().filter(function (r) { return r.assetId === a.id; });
    var direct = isDirect(a.id);
    var ts = tradeStates(a);

    var body = head;
    body += '<div class="cyc-asset"><b>' + esc(a.name) + '</b>' +
      '<span>' + esc([sectorLabel(a.sector), a.region, a.id].filter(Boolean).join(' · ')) + '</span>' +
      '<span class="cyc-badges">' + (isNai(a) ? '<span class="sh-chip">NAI 딜</span>' : '') +
      (ts.indexOf('sale') >= 0 ? '<span class="sh-chip">🏷️ 매각중</span>' : '') +
      (ts.indexOf('lease') >= 0 ? '<span class="sh-chip">🔑 임대중</span>' : '') +
      (deal ? '<span class="sh-chip on">자문사 딜 연결</span>' : '') + '</span></div>';

    body += '<div class="cyc-toggle"><span>거래 경로</span>' +
      '<button type="button" class="cyc-seg' + (!direct ? ' on' : '') + '" data-direct="0">자문사 경유</button>' +
      '<button type="button" class="cyc-seg' + (direct ? ' on' : '') + '" data-direct="1">직거래 (딜브릿지 단독)</button>' +
      '<span class="sh-sub2">' + (direct ? '자문사 단계를 건너뛰고 매도인 ↔ 매수인으로 바로 연결됩니다.' : 'RFP → 자문사 선정 → VDR → 입찰 단계를 거칩니다.') + '</span></div>';

    body += '<div class="cyc-flow">';
    body += '<div class="cyc-node seller"><div class="cn-h">🏢 매도인(임대인)</div>' +
      '<div class="cn-b"><b>' + esc(ownerLabel(a) || '소유주 미기재') + '</b>' +
      '<span>' + esc([a.scale_info, a.price_info].filter(Boolean).join(' · ')) + '</span></div>' +
      '<div class="cn-a"><button type="button" class="sh-mini" data-go="rfp">RFP 발주</button>' +
      '<button type="button" class="sh-mini" data-asset="' + esc(a.id) + '">물건 상세</button></div></div>';

    if (!direct) {
      body += '<div class="cyc-link">→<span>' + (deal ? '자문계약' : 'RFP·제안') + '</span></div>';
      body += '<div class="cyc-node advisor' + (deal ? '' : ' empty') + '"><div class="cn-h">🧾 자문사</div>' +
        '<div class="cn-b"><b>' + esc(deal ? (deal.advisors || []).join(' · ') || '자문사 미정' : '미연결') + '</b>' +
        '<span>' + esc(deal ? (deal.stage === 'ex' ? '우협' : deal.stage === 'spa' ? '매매계약' : deal.stage === 'done' ? '완료' : deal.stage === 'rfp' ? 'RFP·입찰' : '마케팅') : '자문사 딜을 연결하면 양쪽에 동시에 표시됩니다') + '</span></div>' +
        '<div class="cn-a">' + (deal ? '<button type="button" class="sh-mini" data-go="advise">자문사 딜</button>' : '<button type="button" class="sh-mini" data-go="advise">자문사 딜 둘러보기</button>') +
        '<button type="button" class="sh-mini" data-go="vdr">VDR</button></div></div>';
    } else {
      body += '<div class="cyc-link direct">⇒<span>직거래</span></div>';
    }

    body += '<div class="cyc-link">→<span>' + (direct ? '매매·임대차 협상' : '입찰·평가') + '</span></div>';
    body += '<div class="cyc-node buyer"><div class="cn-h">💼 매수인(임차인)</div>' +
      '<div class="cn-b"><b>' + (reqs.length ? '파트너 요청 ' + reqs.length + '건' : '미연결') + '</b>' +
      '<span>' + esc(a.tenants ? '현 임차: ' + String(a.tenants).slice(0, 40) : 'TR·LM·매입 수요를 매칭하세요') + '</span></div>' +
      '<div class="cn-a"><button type="button" class="sh-mini" data-act2="match-this" data-id="' + esc(a.id) + '">AI 매칭</button>' +
      '<button type="button" class="sh-mini" data-act2="partner" data-id="' + esc(a.id) + '">파트너 요청</button></div></div>';
    body += '</div>';

    body += '<h3 class="sh-h3">🔗 연결 키</h3><div class="sh-table-wrap"><table class="sh-table"><tbody>' +
      '<tr><td><b>asset_id</b></td><td>' + esc(a.id) + '</td></tr>' +
      '<tr><td><b>deal_id</b></td><td>' + esc(deal ? deal.id : '— (자문사 딜 미연결)') + '</td></tr>' +
      '<tr><td><b>거래 경로</b></td><td>' + (direct ? '직거래 (자문사 미경유)' : '자문사 경유') + '</td></tr>' +
      '<tr><td><b>파트너 요청</b></td><td>' + (reqs.length ? cnt(reqs.length) + '건 — ' + esc(reqs[0].types.join(', ')) : '—') + '</td></tr>' +
      '</tbody></table></div>';

    body += '<div class="sh-note">세 주체(매도인·자문사·매수인)가 같은 <b>asset_id</b>로 이어지고, 자문사 단계는 <b>deal_id</b>로 붙습니다. 직거래 토글은 일단 이 브라우저에만 저장되며, 서버 딜 테이블(rfp/deal_contracts)이 확장되면 그 값을 그대로 읽도록 바꿉니다.</div>';
    return pageHead('🔗 3주체 딜 사이클', '매도인 · 자문사 · 매수인 — asset_id / deal_id 연결', '') + body;
  }

  /* 8-11. 물건분석 — 개략설계·조감도 */
  function viewDesign() {
    var canUse = !!(window.NAI_MASS && window.NAI_MASS.canUse && window.NAI_MASS.canUse());
    var body = '<div class="sh-note">개략 가설계는 실제 도면·대지 형상으로 매스·객실 수·램프·도크를 계산하고, 3D 매스와 AI 조감도까지 이어집니다. (AI 조감도는 이미지 모델 결제 등록 전까지 생성이 막혀 있습니다)</div>';
    body += '<div class="sh-tools-line">' +
      (canUse ? '<button type="button" class="sh-btn primary" data-go="mass">📐 개략 가설계 열기</button>'
        : '<span class="sh-chip off">개략 가설계는 사용 제한 권한에서 열립니다</span>') +
      '<button type="button" class="sh-btn" data-go="valuation">📊 밸류에이션으로 →</button></div>';
    body += '<div class="sh-grid docs">' +
      [['호텔', '🏨', '객실 수(3·4·5성) — 도면 실측 / 표준면적 추정 배지'],
      ['물류센터', '🏭', '램프·도크 수, 층고, 상·저온 구획'],
      ['오피스', '🏢', '층별 임대면적·코어 효율, 리모델링 매스'],
      ['토지·개발', '🏞️', '대지 형상·용적률·건폐율 상한, 3D 매스']].map(function (x) {
        return '<div class="sh-doc"><div class="sd-top"><b>' + x[1] + ' ' + x[0] + '</b></div><div class="sd-desc">' + esc(x[2]) + '</div></div>';
      }).join('') + '</div>';
    return pageHead('📐 물건분석 · 개략설계·조감도', '도면 기반 가설계 · 3D 매스 · AI 조감도', '') + body;
  }

  /* ─────────── 경·공매 모드 ─────────── */

  /* 9-1. 경·공매 홈 */
  function parseBidDate(a) {
    var facts = a.facts || [];
    for (var i = 0; i < facts.length; i++) {
      var lb = String(facts[i].label || '');
      if (lb.indexOf('입찰') >= 0 && lb.indexOf('일') >= 0) {
        var m = String(facts[i].value || '').match(/(\d{4})[.\-/]?\s*(\d{1,2})[.\-/]?\s*(\d{1,2})/);
        if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      }
    }
    var m2 = String(a.maturity_schedule || '').match(/(\d{4})[.\-/]?\s*(\d{1,2})[.\-/]?\s*(\d{1,2})/);
    if (m2) return new Date(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
    return null;
  }
  function daysFromToday(d) {
    var t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.round((d.getTime() - t.getTime()) / 86400000);
  }
  function viewAucHome() {
    var s = st();
    var base = (s && s.base) || [];
    var auc = base.filter(isAuc);
    var comm = auc.filter(function (a) { return trackOf(a) !== 'residential'; });
    var resi = auc.filter(function (a) { return trackOf(a) === 'residential'; });
    var up = [];
    auc.forEach(function (a) {
      var d = parseBidDate(a);
      if (!d) return;
      var dd = daysFromToday(d);
      if (dd >= -1 && dd <= 30) up.push({ a: a, d: d, dd: dd });
    });
    up.sort(function (x, y) { return x.dd - y.dd; });

    var body = '<div class="sh-hero auc"><div class="sh-hero-txt"><h2>🔨 경·공매</h2>' +
      '<p>법원경매 · 온비드 공매 <b>' + cnt(auc.length) + '건</b> — 상업·개발 ' + cnt(comm.length) + ' · 주거·소액 ' + cnt(resi.length) + '</p>' +
      '<div class="sh-hero-btns">' +
      '<button type="button" class="sh-btn primary" data-track="commercial">🏗️ 상업·개발 검색</button>' +
      '<button type="button" class="sh-btn" data-track="residential">🏠 주거·소액 검색</button>' +
      '<button type="button" class="sh-btn" data-go="auc-rights">⚖️ 권리분석기</button>' +
      '<button type="button" class="sh-btn" data-go="auc-board">📰 아티클·지표</button>' +
      '</div></div></div>';

    body += '<div class="sh-kpis">' +
      kpiCard('경·공매 전체', cnt(auc.length) + '건', '상업·개발 + 주거·소액') +
      kpiCard('입찰 임박', cnt(up.filter(function (x) { return x.dd >= 0 && x.dd <= 7; }).length) + '건', 'D-7 이내') +
      kpiCard('이번 달 입찰', cnt(up.filter(function (x) { return x.dd >= 0 && x.dd <= 30; }).length) + '건', 'D-30 이내') +
      '</div>';

    /* 입찰 기일 D-day */
    body += '<h3 class="sh-h3">⏳ 입찰 기일 D-day <span class="sh-h3s">앞으로 30일 · 지난 1일</span></h3>';
    if (up.length) {
      body += '<div class="sh-dday-wrap">' + up.slice(0, 12).map(function (x) {
        var cls = x.dd < 0 ? 'past' : (x.dd <= 3 ? 'hot' : (x.dd <= 7 ? 'warm' : ''));
        var label = x.dd < 0 ? 'D+' + Math.abs(x.dd) : (x.dd === 0 ? 'D-DAY' : 'D-' + x.dd);
        return '<button type="button" class="sh-dday ' + cls + '" data-asset="' + esc(x.a.id) + '">' +
          '<span class="dd-d">' + label + '</span>' +
          '<span class="dd-n">' + esc(x.a.name) + '</span>' +
          '<span class="dd-m">' + esc([sectorLabel(x.a.sector), x.a.region].filter(Boolean).join(' · ')) + '</span>' +
          '<span class="dd-t">' + x.d.getMonth() + 1 + '/' + x.d.getDate() + ' 입찰</span></button>';
      }).join('') + '</div>';
    } else {
      body += emptyBox('입찰일이 확인된 물건이 앞으로 30일 안에 없습니다. <b>물건검색</b>에서 전체 경·공매를 보세요.');
    }

    /* 접수·의뢰 */
    body += '<h3 class="sh-h3">📥 접수·의뢰</h3><div class="sh-tools-line">' +
      '<button type="button" class="sh-btn" data-home-act="register">경·공매 물건 접수</button>' +
      '<button type="button" class="sh-btn" data-home-act="tr">임차·매입 의뢰</button>' +
      '<button type="button" class="sh-btn" data-go="match">🤖 AI 매칭</button></div>';

    body += '<div class="sh-note">경·공매 수치는 <b>온비드 공고 · 법원경매정보 수집분</b> 기준입니다. 입찰 전 온비드 원문과 등기부등본을 다시 확인하세요. (감정가·최저입찰가·유찰 횟수는 물건 상세에서 확인)</div>';
    return '<div class="sh-page auc-home">' + body + '</div>';
  }

  /* 9-2. 경·공매 권리분석기 */
  function viewAucRights() {
    var s = st();
    var auc = ((s && s.base) || []).filter(isAuc);
    var body = '<div class="sh-note">물건을 고르면 <b>지도 상세</b>에서 실투자금 계산기와 AI 권리분석기가 열립니다. (말소기준권리·대항력·인수위험·HUG 우선매수권 점검, 임차인 실명은 자동 마스킹)</div>';
    body += '<div class="sh-tools-line"><button type="button" class="sh-btn" data-track="commercial">🏗️ 상업·개발</button>' +
      '<button type="button" class="sh-btn" data-track="residential">🏠 주거·소액</button></div>';
    if (!auc.length) return pageHead('⚖️ 경·공매 권리분석기', '실투자금 계산 · AI 권리분석', '') + body + emptyBox('경·공매 물건이 없습니다.');
    body += '<div class="sh-list">';
    auc.slice(0, 40).forEach(function (a) {
      var r = a.rights || {};
      var bits = [];
      if (r.lessees) bits.push('임차인 ' + r.lessees);
      if (r.deposit) bits.push('보증금 ' + r.deposit);
      if (r.takeover) bits.push('인수 ' + r.takeover);
      var d = parseBidDate(a);
      body += '<button type="button" class="sh-row" data-asset="' + esc(a.id) + '">' +
        '<span class="shr-dot" style="background:#b45309"></span>' +
        '<span class="shr-main"><b>' + esc(a.name) + '</b><span class="shr-sub">' +
        esc([sectorLabel(a.sector), a.region, a.status].filter(Boolean).join(' · ')) + '</span></span>' +
        '<span class="shr-x">' + esc(bits.join(' · ') || (d ? '입찰 ' + (d.getMonth() + 1) + '/' + d.getDate() : '권리 요약 없음')) + '</span></button>';
    });
    body += '</div>';
    return pageHead('⚖️ 경·공매 권리분석기', '실투자금 계산 · AI 권리분석 (물건 상세에서 실행)', '') + body;
  }

  /* 9-3. 경·공매 아티클·지표 보드 */
  var STATS = { loaded: false, data: null, err: '' };
  function loadStats(cb) {
    if (STATS.loaded) { cb(STATS); return; }
    fetch('auction_housing_stats.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (j) {
      STATS.loaded = true; STATS.data = j || null; STATS.err = '';
      cb(STATS);
    }).catch(function (e) {
      STATS.loaded = true; STATS.data = null; STATS.err = String((e && e.message) || e);
      cb(STATS);
    });
  }
  var DRAFT = { loaded: false, items: [], err: '', data: null };
  function loadDrafts(cb) {
    if (DRAFT.loaded) { cb(DRAFT); return; }
    fetch('auction_articles_draft.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (j) {
      DRAFT.loaded = true; DRAFT.data = j || null;
      DRAFT.items = (j && j.articles) || [];
      DRAFT.err = '';
      cb(DRAFT);
    }).catch(function (e) {
      DRAFT.loaded = true; DRAFT.items = []; DRAFT.err = String((e && e.message) || e);
      cb(DRAFT);
    });
  }

  /* ── 지표 표시 도우미 ── */
  function pctText(v, digits) {
    if (v === null || v === undefined || v === '') return null;
    var x = Number(v);
    if (!isFinite(x)) return null;
    var d = (digits === undefined) ? 2 : digits;
    return (x > 0 ? '+' : '') + x.toFixed(d) + '%';
  }
  function numText(v) {
    if (v === null || v === undefined || v === '') return null;
    var x = Number(v);
    if (!isFinite(x)) return null;
    return x.toLocaleString('ko-KR');
  }
  var SRC_SHORT = {
    reb_monthly: '부동산원', reb_weekly: '부동산원 주간', reb_rone_trade: '부동산원 R-ONE',
    molit_2610: '국토부', kosis_jeonse: 'KOSIS', ggi_202610: '지지옥션', ggi_202611: '지지옥션'
  };
  function srcName(d, id) {
    if (!id) return '';
    if (SRC_SHORT[id]) return SRC_SHORT[id];
    var list = (d && d.sources) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].publisher || list[i].name || id;
    return '';
  }
  function pickAuction(ms) {
    var au = (ms && ms.auction) || {};
    var keys = Object.keys(au).filter(function (k) { return /^apartment/.test(k); });
    keys.sort();
    var last = keys[keys.length - 1];
    return { key: last, v: last ? au[last] : null, commercial: au.commercial_2026_10 || null };
  }
  function metricCells(d, r) {
    var ms = r.metrics || {};
    var cells = [];
    /* 1) 집값 — 월간(전월·전년) + 주간(아파트) */
    var p = ms.price || {};
    var mt = p.monthly_total || p.monthly_apartment || null;
    if (mt) {
      cells.push({ v: pctText(mt.mom), sub: [(mt.period || ''), srcName(d, mt.source)].filter(Boolean).join(' · '),
        title: [mt.yoy !== undefined ? '전년 ' + pctText(mt.yoy) : '', p.weekly_apartment && p.weekly_apartment.wow !== undefined ? '주간(11.30) 아파트 ' + pctText(p.weekly_apartment.wow) : ''].filter(Boolean).join(' · ') });
    } else cells.push({ v: null });
    /* 2) 거래량 */
    var tv = ms.trade_volume || {};
    cells.push(tv.houses !== undefined && tv.houses !== null
      ? { v: numText(tv.houses) + '건', sub: [(tv.period || ''), tv.mom_pct !== undefined ? '전월 ' + pctText(tv.mom_pct, 1) : ''].filter(Boolean).join(' · '),
          title: [tv.apartments !== undefined ? '아파트 ' + numText(tv.apartments) + '건' : '', tv.yoy_pct !== undefined ? '전년 ' + pctText(tv.yoy_pct, 1) : ''].filter(Boolean).join(' · ') }
      : { v: null });
    /* 3) 거래가격 — 중위(총주택) */
    var pl = ms.price_level || {};
    var tot = pl.total || null;
    cells.push(tot && tot.median_eok !== undefined && tot.median_eok !== null
      ? { v: Number(tot.median_eok).toFixed(2) + '억', sub: ['중위', pl.period].filter(Boolean).join(' · '),
          title: tot.mean_eok !== undefined ? '평균 ' + Number(tot.mean_eok).toFixed(2) + '억' : '' }
      : { v: null });
    /* 4) 전세가율 — 아파트 우선 */
    var jr = ms.jeonse_ratio || {};
    var jv = (jr.apartment !== undefined && jr.apartment !== null) ? jr.apartment : jr.total;
    cells.push((jv !== undefined && jv !== null)
      ? { v: Number(jv).toFixed(1) + '%', sub: [(jr.apartment !== undefined ? '아파트' : '주택종합'), jr.period].filter(Boolean).join(' · '),
          title: jr.total !== undefined ? '주택종합 ' + Number(jr.total).toFixed(1) + '%' : '' }
      : { v: null });
    /* 5) 월세전환율 */
    var rc = ms.rent_conversion || {};
    var rv = (rc.total !== undefined && rc.total !== null) ? rc.total : rc.apartment;
    cells.push((rv !== undefined && rv !== null)
      ? { v: Number(rv).toFixed(1) + '%', sub: ['중위', rc.period].filter(Boolean).join(' · '),
          title: rc.apartment !== undefined ? '아파트 ' + Number(rc.apartment).toFixed(1) + '%' : '' }
      : { v: null });
    /* 6) 경매 낙찰가율 — 아파트(최신) + 업무·상업 */
    var A = pickAuction(ms);
    cells.push(A.v && A.v.win_rate !== undefined && A.v.win_rate !== null
      ? { v: Number(A.v.win_rate).toFixed(1) + '%', sub: [(A.key || '').replace('apartment_', '').replace('_', '-'), srcName(d, (A.v && A.v.source) || 'ggi_202611')].filter(Boolean).join(' · '),
          title: [A.v.bid_rate !== undefined ? '낙찰률 ' + Number(A.v.bid_rate).toFixed(1) + '%' : '',
                  A.commercial && A.commercial.win_rate !== undefined ? '업무·상업(10월) ' + Number(A.commercial.win_rate).toFixed(1) + '%' : ''].filter(Boolean).join(' · ') }
      : { v: null });
    return cells;
  }

  function viewAucBoard() {
    var body = pageHead('📰 경·공매 아티클 & 주택 지표', '권역별 6대 지표 — 집값 · 거래량 · 거래가격 · 전세가율 · 월세전환율 · 낙찰가율', '') +
      '<div id="shStats" class="sh-stats"><div class="sh-empty">권역별 지표를 불러오는 중…</div></div>' +
      '<h3 class="sh-h3">📰 주택·경매 최신 기사</h3><div id="shAucArt" class="sh-arts"><div class="sh-empty">기사를 불러오는 중…</div></div>' +
      '<h3 class="sh-h3">✍️ 경·공매 아티클 <span class="sh-h3s">초안 — 발행 전 검토</span></h3><div id="shDrafts" class="sh-arts"></div>' +
      '<div class="sh-note">모든 수치에 <b>기준일·출처</b>를 붙였습니다. 공표되지 않은 값은 <b>미공표</b>로 두고 추정치를 넣지 않습니다.</div>';
    return '<div class="sh-page auc-board">' + body + '</div>';
  }

  function paintStats(box, S) {
    if (!box) return;
    var d = S && S.data;
    if (!d) {
      box.innerHTML = '<div class="sh-empty">권역별 지표 파일(<code>auction_housing_stats.json</code>)을 불러오지 못했습니다.' +
        (S && S.err ? '<br><span class="sh-sub2">(' + esc(S.err) + ')</span>' : '') + '</div>';
      return;
    }
    var regions = d.regions || [];
    if (!regions.length) { box.innerHTML = '<div class="sh-empty">지표 파일의 regions 항목이 비어 있습니다.</div>'; return; }

    var asOf = d.as_of || d.asOf || {};
    var html = '<div class="st-meta">' +
      '<span class="st-gen">' + esc(d.title || '권역별 주택·경·공매 지표') + '</span>' +
      '<span class="sh-sub2">' + esc(String(d.generated_at || '').replace('T', ' ').slice(0, 16)) + ' 생성' +
      (d.market_context && d.market_context.dealbridge_auction_db_count ? ' · 딜브릿지 경·공매 DB ' + cnt(d.market_context.dealbridge_auction_db_count) + '건' : '') + '</span>' +
      '</div>';
    /* 지표별 기준일 배지 */
    var badges = [
      ['집값', asOf.price_monthly], ['집값(주간)', asOf.price_weekly], ['거래량', asOf.trade_volume],
      ['거래가격', asOf.price_level], ['전세가율', asOf.jeonse_ratio], ['월세전환율', asOf.rent_conversion], ['낙찰가율', asOf.auction]
    ].filter(function (x) { return x[1]; });
    html += '<div class="st-asof">' + badges.map(function (x) {
      return '<span class="st-badge"><b>' + esc(x[0]) + '</b> ' + esc(String(x[1]).split('(')[0].trim()) + '</span>';
    }).join('') + '</div>';

    html += '<div class="sh-table-wrap"><table class="sh-table stats wide"><thead><tr><th>권역</th>' +
      ['집값', '거래량', '거래가격', '전세가율', '월세전환율', '낙찰가율'].map(function (x) { return '<th>' + x + '</th>'; }).join('') +
      '</tr></thead><tbody>';
    regions.forEach(function (r) {
      var cls = (r.level === 'country' || r.level === 'aggregate') ? ' class="agg"' : '';
      html += '<tr' + cls + '><td><b>' + esc(r.name || r.code || '-') + '</b></td>';
      metricCells(d, r).forEach(function (c) {
        if (c.v === null || c.v === undefined) {
          html += '<td><span class="st-na">미공표</span></td>';
        } else {
          html += '<td' + (c.title ? ' title="' + esc(c.title) + '"' : '') + '><b>' + esc(c.v) + '</b>' +
            (c.sub ? '<span class="st-src">' + esc(c.sub) + '</span>' : '') + '</td>';
        }
      });
      html += '</tr>';
    });
    html += '</tbody></table></div>';

    /* 출처·미확인 */
    if ((d.sources || []).length) {
      html += '<details class="st-srcs"><summary>출처 ' + d.sources.length + '건 보기</summary><ul>' +
        d.sources.map(function (s) {
          return '<li>' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.publisher || s.name) + ' ↗</a>' : esc(s.publisher || '')) +
            ' — ' + esc(s.name || '') + '</li>';
        }).join('') + '</ul></details>';
    }
    if ((d.unconfirmed || []).length) {
      html += '<details class="st-srcs"><summary>미공표·미확인 ' + d.unconfirmed.length + '건</summary><ul>' +
        d.unconfirmed.map(function (u) {
          return '<li><b>' + esc(u.item || '') + '</b> — ' + esc(u.reason || '') + '</li>';
        }).join('') + '</ul></details>';
    }
    box.innerHTML = html;
  }

  function articleCard(a, opt) {
    opt = opt || {};
    var t = esc(a.title || '(제목 없음)');
    var dt = esc(String(a.published || a.date || a.created_at || '').slice(0, 10));
    var media = esc(a.publisher || a.media || opt.media || '');
    var sm = esc(String(a.summary || a.dek || '').replace(/\s+/g, ' ').slice(0, 190));
    var url = a.url || a.link || '';
    return '<article class="sh-art">' +
      '<div class="sa-top">' +
      (opt.draft ? '<span class="sh-chip draft">draft</span>' : '') +
      (a.topic || a.category ? '<span class="sh-chip">' + esc(a.topic || a.category) + '</span>' : '') +
      (media ? '<span class="sh-art-media">' + media + '</span>' : '') +
      '<time>' + dt + '</time></div>' +
      '<h4>' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + t + ' ↗</a>' : t) + '</h4>' +
      '<p>' + sm + '</p>' +
      (opt.draft ? '<button type="button" class="sh-mini" data-draft="' + esc(a.id || a.slug || '') + '">초안 전문 보기</button>' : '') +
      '</article>';
  }
  function paintAucArticles(box, A) {
    if (!box) return;
    var d = STATS.data || {};
    var news = (d.news || []).slice(0, 5);
    if (!news.length) {
      box.innerHTML = '<div class="sh-empty">주택·경매 기사가 아직 없습니다.' + (A && A.err ? '<br><span class="sh-sub2">(' + esc(A.err) + ')</span>' : '') + '</div>';
      return;
    }
    box.innerHTML = '<div class="sh-arts-grid">' + news.map(function (a) {
      return articleCard({ title: a.title, published: a.published, publisher: a.publisher, summary: a.summary, url: a.url, topic: a.topic });
    }).join('') + '</div>';
  }
  function paintDrafts(box, D) {
    if (!box) return;
    if (!D.items.length) {
      box.innerHTML = '<div class="sh-empty">아티클 초안 파일(<code>auction_articles_draft.json</code>)을 불러오지 못했습니다.' +
        (D.err ? '<br><span class="sh-sub2">(' + esc(D.err) + ')</span>' : '') + '</div>';
      return;
    }
    box.innerHTML = '<div class="sh-arts-grid">' + D.items.map(function (a) {
      return articleCard({ id: a.id, title: a.title, dek: a.dek, created_at: a.created_at, category: a.category, url: '' }, { draft: true });
    }).join('') + '</div>';
  }
  function openDraft(id) {
    var a = (DRAFT.items || []).filter(function (x) { return (x.id === id || x.slug === id); })[0];
    if (!a) return;
    var md = String(a.body_markdown || '');
    var htmlBody = '';
    try { htmlBody = (window.NAI_QA && window.NAI_QA.mdToHtml) ? window.NAI_QA.mdToHtml(md) : ''; } catch (e) { htmlBody = ''; }
    if (!htmlBody) htmlBody = '<pre class="dr-pre">' + esc(md) + '</pre>';
    var cites = (a.data_citations || []).map(function (c) {
      var t = typeof c === 'string' ? c : (c.label || c.metric || c.name || '');
      var u = (c && c.url) || '';
      return '<li>' + (u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(t) + ' ↗</a>' : esc(t)) + '</li>';
    }).join('');
    var body = '<div class="dr-head"><span class="sh-chip draft">draft</span>' +
      '<span class="sh-chip">' + esc(a.category || '경·공매') + '</span>' +
      '<span class="sh-sub2">' + esc(a.author || '딜브릿지 리서치') + ' · ' + esc(String(a.created_at || '').slice(0, 10)) + '</span></div>' +
      '<p class="dr-dek">' + esc(a.dek || '') + '</p>' +
      '<div class="dr-body">' + htmlBody + '</div>' +
      (cites ? '<h4 class="sh-h3">데이터 출처</h4><ul class="dr-cites">' + cites + '</ul>' : '') +
      (a.disclaimer ? '<p class="dr-dis">⚠️ ' + esc(a.disclaimer) + '</p>' : '');
    openDbModal('✍️ 아티클 초안 — ' + (a.title || ''), body);
  }

  /* ─────────────────────────── 9. 화면 라우터 ─────────────────────────── */
  var RENDER = {
    'sector': viewSector,
    'sectorlist': viewSectorList,
    'pipeline': viewPipeline,
    'owner-holdings': viewOwnerHoldings,
    'owner-lease': viewOwnerLease,
    'owner-docs': viewOwnerDocs,
    'partners': viewPartners,
    'bidroom': viewBidroom,
    'analysis-rights': viewRights,
    'analysis-tenant': viewTenant,
    'analysis-market': viewMarket,
    'analysis-design': viewDesign,
    'contracts': viewContracts,
    'dealcycle': viewDealcycle,
    'dealroom-nai': viewDealroomNai,
    'auc-home': viewAucHome,
    'auc-rights': viewAucRights,
    'auc-board': viewAucBoard
  };

  var LAST_VIEW = '';
  function render(view) {
    var host = $('#shellView');
    if (!host) return;
    var fn = RENDER[view];
    if (!fn) { host.innerHTML = emptyBox('화면을 찾지 못했습니다.'); return; }
    LAST_VIEW = view;
    try {
      host.innerHTML = fn();
    } catch (e) {
      host.innerHTML = '<div class="sh-empty">화면을 그리지 못했습니다. 새로고침해 주세요.<br><code>' + esc(String(e && e.message || e)) + '</span></div>';
      return;
    }
    if (view === 'auc-board') {
      var b1 = $('#shStats', host), b2 = $('#shAucArt', host), b3 = $('#shDrafts', host);
      loadStats(function (S) { paintStats(b1, S); paintAucArticles(b2, { items: [], err: '' }); });
      loadDrafts(function (D) { paintDrafts(b3, D); });
    }
    if (window.innerWidth <= 900) host.scrollTop = 0;
  }

  /* ─────────────────────────── 10. 이벤트 ─────────────────────────── */
  function bindNav() {
    var nav = $('#dbNav');
    if (nav) nav.addEventListener('click', function (e) {
      var modeBtn = e.target.closest('#dbModeOpen');
      if (modeBtn) { showPick(); return; }
      var tb = e.target.closest('[data-tab]');
      if (tb) {
        var tabs = tabsOf(curMode);
        var tab = tabs.filter(function (t) { return t.id === tb.getAttribute('data-tab'); })[0];
        if (!tab) return;
        var subs = visibleSubs(tab);
        var hit = tabForView(curMode, currentView(), navState.lastTab);
        if (hit && hit.tab.id === tab.id && subs.length) return;    /* 이미 열린 탭 — 서브탭 유지 */
        navState.lastTab = tab.id;
        if (subs.length) { openSub(subs[0]); return; }
        go(tab.view);
        return;
      }
      var sb = e.target.closest('[data-sub]');
      if (sb) {
        var tab2 = tabForView(curMode, currentView(), navState.lastTab);
        var list = tab2 ? visibleSubs(tab2.tab) : [];
        var sub = list.filter(function (s) { return s.id === sb.getAttribute('data-sub'); })[0];
        if (sub) openSub(sub);
      }
    });

    var seg = $('#modeSeg');
    if (seg) seg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mode]');
      if (!b) return;
      var m = b.getAttribute('data-mode');
      if (m === curMode) return;
      saveMode(m);
      applyMode(m, { toast: true });
    });

    var pick = $('#modePick');
    if (pick) pick.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mode]');
      if (!b) return;
      var m = b.getAttribute('data-mode');
      hidePick(m === 'skip' ? '' : m);
    });
  }

  function openSub(sub) {
    if (curMode === 'auction' && sub.view === 'map' && sub.track) {
      applyTrack(sub.track);
      go('map');
      return;
    }
    go(sub.view);
  }

  function applyTrack(track) {
    if (window.naiMap && window.naiMap.setAuctionTrack) { try { window.naiMap.setAuctionTrack(track); } catch (e) { /* noop */ } }
  }

  function rerenderKeepScroll(view) {
    var host = $('#shellView');
    var y = host ? host.scrollTop : 0;
    var wy = window.pageYOffset || 0;
    render(view);
    if (host) host.scrollTop = y;
    try { window.scrollTo(0, wy); } catch (e) { /* noop */ }
  }
  function closeInlineDetail() {
    var d = $('#shellView .sh-detail');
    if (d) d.parentNode.removeChild(d);
    Array.prototype.slice.call(document.querySelectorAll('#shellView .sh-row.is-open')).forEach(function (r) { r.classList.remove('is-open'); });
    DETAIL.id = '';
  }

  function bindShellView() {
    var host = $('#shellView');
    if (!host) return;
    /* 검색어 — 다시 그린 뒤에도 입력 위치를 유지합니다 */
    host.addEventListener('input', function (e) {
      if (!e.target || e.target.id !== 'slq') return;
      SECLIST.q = e.target.value;
      var pos = 0;
      try { pos = e.target.selectionStart || 0; } catch (er) { pos = 0; }
      render('sectorlist');
      var inp = $('#slq');
      if (inp) { try { inp.focus(); inp.setSelectionRange(pos, pos); } catch (er2) { /* noop */ } }
    });
    host.addEventListener('click', function (e) {
      /* 소유주 카드 펼치기/접기 + 더 보기 + 전체 펼치기 */
      var ot = e.target.closest('[data-owner]');
      if (ot) {
        var on = ot.getAttribute('data-owner');
        OWNER.open[on] = !OWNER.open[on];
        closeInlineDetail();
        rerenderKeepScroll('owner-holdings');
        return;
      }
      var om = e.target.closest('[data-owner-more]');
      if (om) {
        var omk = om.getAttribute('data-owner-more');
        OWNER.more[omk] = (OWNER.more[omk] || 10) + 20;
        closeInlineDetail();
        rerenderKeepScroll('owner-holdings');
        return;
      }
      if (e.target.closest('[data-owner-all]')) {
        OWNER.all = !OWNER.all;
        OWNER.open = {}; OWNER.more = {};
        closeInlineDetail();
        rerenderKeepScroll('owner-holdings');
        return;
      }
      /* 목록·카드 안 물건 — 지도로 넘기지 않고 그 자리에서 내용을 펼칩니다 (2026-12-08 확정) */
      var row = e.target.closest('[data-asset]');
      if (row) { toggleInlineDetail(row); return; }
      if (e.target.closest('[data-detail-close]')) { closeInlineDetail(); return; }
      /* 지도는 내용을 본 뒤 상세 안의 [🗺️ 지도에서 찾기] 로만 */
      var am = e.target.closest('[data-asset-map]');
      if (am) { closeInlineDetail(); openMapAsset(am.getAttribute('data-asset-map')); return; }
      /* 섹터 -> 그룹 목록 (카드 숫자·딜현황 표 숫자 공통) */
      var lg = e.target.closest('[data-slgoto]');
      if (lg) {
        if (lg.getAttribute('data-sector')) SECLIST.sector = lg.getAttribute('data-sector');
        var gk = lg.getAttribute('data-slgoto');
        SECLIST.group = (gk === 'all') ? '' : gk;
        SECLIST.q = ''; SECLIST.shown = {}; SECLIST.all = {};
        DETAIL.id = '';
        go('sectorlist');
        return;
      }
      var grp = e.target.closest('[data-slgroup]');
      if (grp) { SECLIST.group = grp.getAttribute('data-slgroup'); closeInlineDetail(); rerenderKeepScroll('sectorlist'); return; }
      var more = e.target.closest('[data-slmore]');
      if (more) { var mk = more.getAttribute('data-slmore'); SECLIST.shown[mk] = slPage(mk) + 60; closeInlineDetail(); rerenderKeepScroll(LAST_VIEW); return; }
      var allBtn = e.target.closest('[data-slall]');
      if (allBtn) { SECLIST.all[allBtn.getAttribute('data-slall')] = true; closeInlineDetail(); rerenderKeepScroll(LAST_VIEW); return; }
      var fold = e.target.closest('[data-slfold]');
      if (fold) { SECLIST.all[fold.getAttribute('data-slfold')] = false; closeInlineDetail(); rerenderKeepScroll(LAST_VIEW); return; }
      /* 연도 버튼 — PIPE.year 를 바꾸고 같은 화면을 다시 그립니다 (스크롤 유지) */
      var yb = e.target.closest('[data-year]');
      if (yb) {
        PIPE.year = Number(yb.getAttribute('data-year')) || PIPE.year;
        SECLIST.shown['pipe-planned'] = 0; SECLIST.all['pipe-planned'] = false;
        closeInlineDetail();
        rerenderKeepScroll('pipeline');
        return;
      }
      var pm = e.target.closest('[data-pipe-mode]');
      if (pm) {
        PIPE.mode = pm.getAttribute('data-pipe-mode') === 'progress' ? 'progress' : 'planned';
        SECLIST.shown['pipe-progress'] = 0; SECLIST.all['pipe-progress'] = false;
        closeInlineDetail();
        rerenderKeepScroll('pipeline');
        return;
      }
      var sec = e.target.closest('[data-sector-go]');
      if (sec) { filterToSector(sec.getAttribute('data-sector-go').split('|')[0]); return; }
      /* 섹터 카드 본문 — 목록 화면 (지도 아님) */
      var card = e.target.closest('.sh-sector');
      if (card && !e.target.closest('[data-asset]')) {
        SECLIST.sector = card.getAttribute('data-sector');
        SECLIST.group = ''; SECLIST.q = ''; SECLIST.shown = {}; SECLIST.all = {};
        go('sectorlist');
        return;
      }
      var tr = e.target.closest('[data-track]');
      if (tr) { applyTrack(tr.getAttribute('data-track')); go('map'); return; }
      var g = e.target.closest('[data-go]');
      if (g) {
        var v = g.getAttribute('data-go');
        if (v === 'mass') { if (window.NAI_MASS && window.NAI_MASS.open) { try { window.NAI_MASS.open(); } catch (er) { /* noop */ } } return; }
        if (v === 'report') { if (window.NAI_REPORT && window.NAI_REPORT.open) { try { window.NAI_REPORT.open(); } catch (er2) { /* noop */ } } return; }
        go(v);
        return;
      }
      var hv = e.target.closest('[data-home-act]');
      if (hv) {
        var kind = hv.getAttribute('data-home-act');
        if (window.NAI_HOME && window.NAI_HOME.openRegister && kind === 'register') { try { window.NAI_HOME.openRegister('직접'); } catch (e3) { /* noop */ } return; }
        if (window.NAI_HOME && window.NAI_HOME.openLOI) { try { window.NAI_HOME.openLOI(''); } catch (e4) { /* noop */ } return; }
      }
      var dft = e.target.closest('[data-draft]');
      if (dft) { openDraft(dft.getAttribute('data-draft')); return; }
      var vb = e.target.closest('[data-vdr]');
      if (vb && window.NAI_VDR && window.NAI_VDR.openForAsset) {
        try { window.NAI_VDR.openForAsset(vb.getAttribute('data-vdr')); } catch (e5) { /* noop */ }
      }
    });
  }

  /* 🔦 섹터 → 레이어 매핑 (2026-12-08 확정)
     데이터센터 → DC 수전(DC 스크리닝) · 물류센터 → 화주 입주 현황 동반 · 그 밖 섹터는 자산 핀만.
     섹터를 하나도 고르지 않은 기본 지도에는 어떤 수요·스크리닝 레이어도 뜨지 않습니다. */
  function sectorLayerKeys(k) {
    if (!k) return [];
    if (k === 'logistics') return ['logistics', 'shipper'];
    return [k];
  }
  function applySectorContext(k) {
    var s = st();
    if (!s) return;
    var keep = sectorLayerKeys(k);
    Object.keys(s.filters.sectors || {}).forEach(function (x) { s.filters.sectors[x] = (keep.indexOf(x) >= 0); });
    keep.forEach(function (x) { s.filters.sectors[x] = true; });
    try {
      if (k === 'datacenter' && window.NAI_DC && window.NAI_DC.focusSector) window.NAI_DC.focusSector();
      else if (window.NAI_DC && window.NAI_DC.clearLayers) window.NAI_DC.clearLayers();
    } catch (eDC) { /* noop */ }
  }
  function filterToSector(k) {
    var s = st();
    if (!s) return;
    applySectorContext(k);
    go('map');
    setTimeout(function () {
      if (window.naiMap && window.naiMap.refreshFilters) { try { window.naiMap.refreshFilters(); } catch (e) { /* noop */ } }
      if (s.map && s.map.relayout) { try { s.map.relayout(); } catch (e2) { /* noop */ } }
    }, 80);
  }

  function bindDetailExtras() {
    /* 🤖 AI 채팅 / 💬 문의 / 파트너 요청 / AI 매칭 / 딜룸 / 딜 사이클 / 모달 닫기 */
    document.addEventListener('click', function (e) {
      var qa = e.target.closest('[data-act="qa-chat"],[data-act="qa-ask"]');
      if (qa) { openQa(qa.getAttribute('data-act') === 'qa-ask' ? 'ask' : 'chat'); return; }
      if (e.target.closest('[data-qa-close]')) { closeQa(); return; }
      var modal = e.target.closest('#qaModal');
      if (modal && e.target === modal) { closeQa(); return; }

      var sel = e.target.closest('[data-act="partner"],[data-act="match-this"],[data-act="dealroom"],[data-act="cycle"],[data-act2]');
      if (sel) {
        var act = sel.getAttribute('data-act') || sel.getAttribute('data-act2');
        var s0 = st();
        var id = sel.getAttribute('data-id') || (s0 && s0.selectedId) || '';
        if (act === 'partner') { openPartnerModal(id); return; }
        if (act === 'match-this') { matchForAsset(id); return; }
        if (act === 'dealroom') { dealroomForAsset(id); return; }
        if (act === 'cycle') { CYCLE.assetId = id; go('dealcycle'); return; }
        return;
      }
      var pq = e.target.closest('[data-pq]');
      if (pq) { partnerModalAction(pq.getAttribute('data-pq')); return; }
      var dr = e.target.closest('[data-direct]');
      if (dr) {
        var id2 = CYCLE.assetId || (st() && st().selectedId) || '';
        if (!id2) return;
        setDirect(id2, dr.getAttribute('data-direct') === '1');
        go('dealcycle');
        toast(dr.getAttribute('data-direct') === '1' ? '직거래(딜브릿지 단독) 경로로 표시합니다.' : '자문사 경유 경로로 표시합니다.');
        return;
      }
    });
    document.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'cycPick') {
        CYCLE.assetId = e.target.value;
        try { render('dealcycle'); } catch (er) { /* noop */ }
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var m = $('#qaModal');
        if (m && !m.classList.contains('hidden')) { closeQa(); return; }
        closeDbModal();
      }
    });
  }

  /* 🤖 AI 매칭 — 이 물건과 유사한 수요·물건을 조건으로 바로 대조 */
  function matchForAsset(id) {
    var a = assetById(id);
    if (!a) { toast('먼저 물건을 선택하세요.', true); return; }
    var q = [a.region, a.sector === 'office' ? '오피스' : sectorLabel(a.sector), '매입'].filter(Boolean).join(' ');
    go('match');
    setTimeout(function () {
      var inp = $('#mtQ');
      if (inp) inp.value = q;
      if (window.NAI_MATCH && window.NAI_MATCH.run) { try { window.NAI_MATCH.run(q); } catch (e) { /* noop */ } }
    }, 120);
  }
  /* 🧾 딜룸 — 이 물건의 자문사 딜·VDR 연결 */
  function dealroomForAsset(id) {
    var a = assetById(id);
    if (!a) { toast('먼저 물건을 선택하세요.', true); return; }
    var deals = linkedDeals(a.id);
    go('advise');
    setTimeout(function () {
      if (deals.length && window.NAI_ADVISE && window.NAI_ADVISE.focus) {
        try { window.NAI_ADVISE.focus(deals[0].id); toast('연결된 자문사 딜로 이동했습니다.'); } catch (e) { /* noop */ }
      } else {
        toast('이 물건에 연결된 자문사 딜이 없습니다. VDR·딜룸에서 새로 만들 수 있습니다.');
      }
    }, 140);
  }

  /* ─────────────────────────── 11. 부팅 ─────────────────────────── */
  function wrapShowView() {
    if (!window.naiShowView || window.naiShowView.__dbShell) return;
    var orig = window.naiShowView;
    var wrapped = function (v) {
      var r = orig.apply(window, arguments);
      try {
        navState.lastView = v;
        renderNav();
      } catch (e) { /* noop */ }
      return r;
    };
    wrapped.__dbShell = true;
    window.naiShowView = wrapped;
  }

  function start() {
    var nav = $('#dbNav');
    if (nav) nav.classList.remove('hidden');
    document.body.classList.add('db-shell');
    curMode = getSavedMode() || 'commercial';
    initSidebar();
    wrapShowView();
    bindNav();
    bindShellView();
    bindDetailExtras();
    if (window.naiMap && window.naiMap.setMode) { try { window.naiMap.setMode(curMode); } catch (e) { /* noop */ } }
    renderNav();

    /* 권한이 늦게 확정되면(app.js applyRoleUI) 탭 노출이 바뀝니다 — 그때마다 다시 그립니다 */
    var mo = null;
    if (window.MutationObserver) {
      mo = new MutationObserver(function () {
        if (start._t) return;
        start._t = setTimeout(function () { start._t = 0; try { renderNav(); } catch (e) { /* noop */ } }, 60);
      });
      $$('.vt-btn').forEach(function (b) {
        mo.observe(b, { attributes: true, attributeFilter: ['class', 'disabled'] });
      });
      var mseg = $('#modeSeg');
      if (mseg) mo.observe(mseg, { attributes: true, subtree: true, attributeFilter: ['class'] });
    }
    /* 게이트가 닫히고 데이터가 도착하면 첫 모드 선택 */
    setInterval(function () { try { maybeOfferPick(); } catch (e) { /* noop */ } }, 900);
    /* 경·공매 트랙 토글(auction_rights.js)과 서브탭 동기화 */
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ar-track]');
      if (b) setTimeout(function () { try { renderNav(); } catch (er) { /* noop */ } }, 90);
    }, true);
    window.addEventListener('resize', function () { syncNavHeight(); });
    /* 데이터가 나중에 와도 화면(섹터·딜현황)을 다시 그립니다 */
    var lastCount = 0;
    setInterval(function () {
      var n2 = assets().length;
      if (n2 !== lastCount) {
        lastCount = n2;
        var cur = currentView();
        if (RENDER[cur] && document.body.classList.contains('view-shell')) { try { render(cur); } catch (e) { /* noop */ } }
        renderNav();
        paintPickCounts();
      }
    }, 1500);
  }

  window.NAI_SHELL = {
    render: render,
    mode: function () { return curMode; },
    setMode: function (m) { saveMode(m === 'auction' ? 'auction' : 'commercial'); applyMode(m, { toast: true }); },
    openQa: openQa,
    closeQa: closeQa,
    collapseSidebar: function (off) { setSidebar(!!off, true); },
    renderNav: renderNav,
    /* 🗺️ 다른 화면(예: DC 스크리닝)에서 섹터 물건 목록을 바로 열기 */
    sectorList: function (k, group) {
      SECLIST.sector = k || '';
      SECLIST.group = group || '';
      SECLIST.q = '';
      SECLIST.shown = {};
      SECLIST.all = {};
      DETAIL.id = '';
      go('sectorlist');
    },
    tabs: NAV
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
