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
  function isSmallAuc(a) { return !!(window.naiMap && window.naiMap.isSmallAuction && window.naiMap.isSmallAuction(a)); }
  function isLargeAuc(a) { return !!(window.naiMap && window.naiMap.isLargeAuction && window.naiMap.isLargeAuction(a)); }
  function trackOf(a) { return (window.naiMap && window.naiMap.auctionTrack) ? window.naiMap.auctionTrack(a) : (a && a.track) || ''; }
  /* 2026-12-20 개편 — 상업용 = 일반자산 + 대형 경·공매(감정가 30억↑), 경·공매 = 소액·중소형만 */
  function inMode(a, m) { return m === 'auction' ? isSmallAuc(a) : !isSmallAuc(a); }
  function aucSecOf(a) { return (window.naiMap && window.naiMap.auctionSector) ? window.naiMap.auctionSector(a) : 'land'; }
  function aucSecLabel(a) { return (window.naiMap && window.naiMap.auctionSectorLabel) ? window.naiMap.auctionSectorLabel(aucSecOf(a)) : '숙박·기타'; }
  function aucSecIcon(a) { return (window.naiMap && window.naiMap.auctionSectorIcon) ? window.naiMap.auctionSectorIcon(aucSecOf(a)) : '🏷️'; }
  function aucSecColor(a) { return (window.naiMap && window.naiMap.auctionSectorColor) ? window.naiMap.auctionSectorColor(aucSecOf(a)) : '#64748b'; }
  /* 현재 모드에서 이 물건이 속한 섹터 키 — 경·공매 모드의 경·공매 물건만 경·공매 용도 섹터를 씁니다. */
  function secKeyOf(a) { return (curMode === 'auction' && isAuc(a)) ? aucSecOf(a) : (a && a.sector) || ''; }
  function secLabelOf(a) { return (curMode === 'auction' && isAuc(a)) ? aucSecLabel(a) : sectorLabel(a && a.sector); }
  function secIconOf(a) { return (curMode === 'auction' && isAuc(a)) ? aucSecIcon(a) : sectorIcon(a && a.sector); }
  function secColorOf(a) { return (curMode === 'auction' && isAuc(a)) ? aucSecColor(a) : sectorColor(a && a.sector); }
  function tradeStates(a) { try { return (window.naiMap.tradeStates(a) || []); } catch (e) { return []; } }
  function ownerLabel(a) { try { return window.naiMap.ownerLabel(a); } catch (e) { return (a && a.owner_amc) || ''; } }
  function isNai(a) { try { return !!window.naiMap.isNai(a); } catch (e) { return false; } }
  function sectorLabel(k) {
    var S = CFG.SECTORS || {};
    return (S[k] && S[k].label) || k || '기타';
  }
  function sectorIcon(k) {
    var S = CFG.SECTORS || {};
    return (S[k] && S[k].icon) || ({ office: '🏢', kic: '🏭', logistics: '🏭', datacenter: '⚡', hotel: '🏨', retail: '🛍️', living: '🏘️', land: '🏞️', senior: '👴', golf: '⛳', shipper: '🚚', tr: '📋', si: '🏢' })[k] || '🏷️';
  }
  function sectorColor(k) {
    var S = CFG.SECTORS || {};
    return (S[k] && S[k].color) || '#64748b';
  }
  function todayStr() {
    var d = new Date(), p = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* ─────────────────── 🌐 상단 필터 — 섹터 · 매각/임대 (2026-12-19 개편) ───────────────────
     좌측 섹터 필터를 지도 상단(#dbTopTools · DC 후보지·변전소 우측)으로 올리고
     홈·섹터별 물건정보·연도별 딜현황 등 모든 화면에 같은 섹터 선택을 적용합니다.
     매각/임대는 지도 상단에서 따로 클릭·필터합니다(state.filters.trade). */
  var TOP_SECTOR_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':top-sector:v1';
  var TOP_AUC_SECTOR_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':top-auc-sector:v1';
  var TOPF = { sector: 'ALL', aucSector: 'ALL' };
  try {
    var __ts = localStorage.getItem(TOP_SECTOR_KEY);
    if (__ts === 'ALL' || (CFG.SECTORS && CFG.SECTORS[__ts] && ['tr', 'si', 'shipper'].indexOf(__ts) < 0)) TOPF.sector = __ts;
    var __ta = localStorage.getItem(TOP_AUC_SECTOR_KEY);
    if (__ta === 'ALL' || (CFG.AUCTION_SECTORS && CFG.AUCTION_SECTORS[__ta])) TOPF.aucSector = __ta;
  } catch (eTS) { /* noop */ }
  var TOP_SECTORS = Object.keys(CFG.SECTORS || {}).filter(function (k) { return ['tr', 'si', 'shipper'].indexOf(k) < 0; });
  var TOP_AUC_SECTORS = Object.keys(CFG.AUCTION_SECTORS || {});
  function topKey() { return curMode === 'auction' ? (TOPF.aucSector || 'ALL') : (TOPF.sector || 'ALL'); }
  function topScope() { var k = topKey(); return (k && k !== 'ALL') ? k : ''; }
  function catOf(a) {
    try { if (window.naiMap && window.naiMap.statusCategory) return window.naiMap.statusCategory(a); } catch (e) { /* noop */ }
    var sg = String((a && a.status_group) || '');
    return /개발|인허가/.test(sg) ? 'dev' : 'oper';
  }
  /* 진행 상태 2분류(개발중/운용중) 토글 — 꺼진 분류는 셸 화면 목록·섹터 카드에서도 뺍니다 (2026-12-19) */
  function statusAllows(a) {
    try {
      var s = st();
      if (s && s.filters && s.filters.statuses && s.filters.statuses[catOf(a)] === false) return false;
    } catch (e) { /* noop */ }
    return true;
  }
  function renderTopTools() {
    var host = $('#dbTopTools');
    if (!host) return;
    var list = assets();
    var aucMode = curMode === 'auction';
    /* 경·공매 모드 = 소액·중소형, 상업용 모드 = 일반자산 + 대형 경·공매.
       참고 IM·벤치마크(isNaiRef)는 물건 지도 목록에서 빠지므로 상단 숫자에서도 뺍니다. */
    var base = list.filter(function (a) {
      if (isNai(a) && window.naiMap && window.naiMap.naiKind && window.naiMap.naiKind(a) === '참고') return false;
      return inMode(a, curMode);
    });
    var stat = (st() && st().filters && st().filters.statuses) || {};
    var stOff = aucMode ? function () { return false; } : function (a) { return stat[catOf(a)] === false; };
    var secCount = {};
    base.forEach(function (a) {
      if (stOff(a)) return;
      if (a.sector === 'shipper') return;
      var k = aucMode ? aucSecOf(a) : a.sector;
      secCount[k] = (secCount[k] || 0) + 1;
    });
    var curKey = aucMode ? (TOPF.aucSector || 'ALL') : (TOPF.sector || 'ALL');
    if (aucMode) {
      var aopts = '<option value="ALL"' + (curKey === 'ALL' ? ' selected' : '') + '>전체 용도</option>' +
        TOP_AUC_SECTORS.map(function (k) {
          var S = (CFG.AUCTION_SECTORS || {})[k] || {};
          return '<option value="' + esc(k) + '"' + (curKey === k ? ' selected' : '') + '>' +
            esc((S.icon || '') + ' ' + (S.label || k)) + ' (' + (secCount[k] || 0) + ')</option>';
        }).join('');
      var ascope = topScope();
      var minEok = (window.naiMap && window.naiMap.auctionLargeMinEok) ? window.naiMap.auctionLargeMinEok() : 30;
      host.innerHTML =
        '<label class="dbn-tsel" title="경·공매 용도 선택 — 경·공매 모드 목록에 적용됩니다"><span>경·공매 용도</span>' +
          '<select id="dbTopSector" aria-label="경·공매 용도 필터">' + aopts + '</select></label>' +
        '<span class="dbn-tdiv"></span>' +
        '<span class="dbn-tinfo">소액·중소형 ' + cnt(base.length) + '건 · 감정가 ' + esc(String(minEok)) + '억 미만</span>' +
        (ascope ? '<span class="dbn-tinfo">' + esc((CFG.AUCTION_SECTORS[ascope] || {}).icon + ' ' + (CFG.AUCTION_SECTORS[ascope] || {}).label) + '만 보기</span>' : '');
      return;
    }
    var opts = '<option value="ALL"' + (curKey === 'ALL' ? ' selected' : '') + '>전체 섹터</option>' +
      TOP_SECTORS.map(function (k) {
        var S = CFG.SECTORS[k] || {};
        return '<option value="' + esc(k) + '"' + (curKey === k ? ' selected' : '') + '>' +
          esc((S.icon || '') + ' ' + (S.label || k)) + ' (' + (secCount[k] || 0) + ')</option>';
      }).join('');
    var scope = topScope();
    var scoped = base.filter(function (a) { return !scope || a.sector === scope; });
    var tc = { sale: 0, lease: 0 };
    scoped.forEach(function (a) {
      if (stOff(a)) return;
      tradeStates(a).forEach(function (t) { tc[t] = (tc[t] || 0) + 1; });
    });
    /* 진행 상태 2분류 건수 — 토글과 무관하게 분류별 건수(상단 섹터 범위 안 · 화주 입주현황 355건은 별도 탭이라 제외해 좌측 일반자산 건수와 합이 맞음) */
    var catN = { dev: 0, oper: 0 };
    scoped.forEach(function (a) {
      if (a.sector === 'shipper' || TOP_SECTORS.indexOf(a.sector) < 0) return;
      catN[catOf(a) === 'dev' ? 'dev' : 'oper']++;
    });
    var tr = (st() && st().filters && st().filters.trade) || '';
    var statSeg = ['dev', 'oper'].map(function (g) {
      var on = stat[g] !== false;
      var lb = (GROUP_LABEL && GROUP_LABEL[g]) || (g === 'dev' ? '🏗️ 개발중(인허가 포함)' : '🏢 운용중(준공자산)');
      return '<button type="button" class="dbn-tbtn t-stat t-' + g + (on ? ' on' : '') + '" data-top-status="' + g + '" aria-pressed="' + on + '" ' +
        'title="' + (g === 'dev' ? '개발중(인허가 포함) 물건 보기·숨기기 (다시 누르면 해제)' : '운용중(준공자산) 물건 보기·숨기기 (다시 누르면 해제)') + '">' +
        esc(lb) + ' <b>' + cnt(catN[g] || 0) + '</b></button>';
    }).join('');
    host.innerHTML =
      '<label class="dbn-tsel" title="섹터 선택 — 모든 화면에 적용됩니다"><span>섹터</span>' +
        '<select id="dbTopSector" aria-label="섹터 필터">' + opts + '</select></label>' +
      '<span class="dbn-tdiv"></span>' +
      '<span class="dbn-tseg" role="group" aria-label="매각·임대 필터">' +
        '<button type="button" class="dbn-tbtn t-sale' + (tr === 'sale' ? ' on' : '') + '" data-top-trade="sale" aria-pressed="' + (tr === 'sale') + '" title="매각 진행 자산만 보기 (다시 누르면 해제)">🏷️ 매각 ' + cnt(tc.sale) + '</button>' +
        '<button type="button" class="dbn-tbtn t-lease' + (tr === 'lease' ? ' on' : '') + '" data-top-trade="lease" aria-pressed="' + (tr === 'lease') + '" title="임대(임차인 모집·진행) 자산만 보기 (다시 누르면 해제)">🔑 임대 ' + cnt(tc.lease) + '</button>' +
      '</span>' +
      '<span class="dbn-tdiv"></span>' +
      '<span class="dbn-tseg dbn-tstat" role="group" aria-label="진행 상태 필터">' + statSeg + '</span>' +
      (scope ? '<span class="dbn-tinfo">' + esc(sectorLabel(scope)) + '만 보기</span>' : '');
  }
  function applyTopSector(k) {
    k = k || 'ALL';
    var s = st();
    if (curMode === 'auction') {
      if (k !== 'ALL' && !(CFG.AUCTION_SECTORS && CFG.AUCTION_SECTORS[k])) k = 'ALL';
      TOPF.aucSector = k;
      try { localStorage.setItem(TOP_AUC_SECTOR_KEY, k); } catch (eA1) { /* noop */ }
      if (s && s.filters) s.filters.aucSector = k;
      renderTopTools();
      if (window.naiMap && window.naiMap.refreshFilters) { try { window.naiMap.refreshFilters(); } catch (eAR) { /* noop */ } }
      if (document.body.classList.contains('view-shell') && RENDER[LAST_VIEW]) {
        try { rerenderKeepScroll(LAST_VIEW); } catch (eAS) { /* noop */ }
      }
      return;
    }
    if (k !== 'ALL' && !(CFG.SECTORS && CFG.SECTORS[k])) k = 'ALL';
    TOPF.sector = k;
    try { localStorage.setItem(TOP_SECTOR_KEY, k); } catch (e1) { /* noop */ }
    if (s && s.filters) {
      if (!s.filters.sectors) s.filters.sectors = {};
      Object.keys(CFG.SECTORS || {}).forEach(function (x) {
        if (x === 'tr' || x === 'si' || x === 'shipper') s.filters.sectors[x] = (k === x);
        else s.filters.sectors[x] = (k === 'ALL' || x === k);
      });
      try {
        if (k === 'datacenter' && window.NAI_DC && window.NAI_DC.focusSector) window.NAI_DC.focusSector();
        else if (window.NAI_DC && window.NAI_DC.clearLayers) window.NAI_DC.clearLayers();
      } catch (eDC) { /* noop */ }
    }
    renderTopTools();
    if (window.naiMap && window.naiMap.refreshFilters) { try { window.naiMap.refreshFilters(); } catch (eR) { /* noop */ } }
    /* 홈·다른 탭에도 같은 섹터 선택을 적용합니다 */
    var home = $('#homeView');
    if (home && !home.classList.contains('hidden')) {
      if (window.NAI_HOME && window.NAI_HOME.refresh) { try { window.NAI_HOME.refresh(); } catch (eH) { /* noop */ } }
    }
    if (document.body.classList.contains('view-shell') && RENDER[LAST_VIEW]) {
      try { rerenderKeepScroll(LAST_VIEW); } catch (eS) { /* noop */ }
    }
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
          /* 🏭 화주 입주현황 — 좌측 섹터 필터에서 상단 탭으로 올림 (2026-12-19 지시) */
          { id: 'occupy', label: '🏭 화주 입주현황', view: 'occupy' },
          /* 📍 개인 소유 강남 18개 블록 — 임시 등록 (2026-12-09). 카드·권역 클러스터는 ownpo.js */
          { id: 'gangnam18', label: '📍 강남 18개 블록', view: 'gangnam18' },
          /* 🏛️ 종전 부동산 — 지방이전·청사 신축으로 비워질 수 있는 공공 청사·부지 (2026-12-20). 데이터·카드는 gov_move_data.js */
          { id: 'govmove', label: '🏛️ 종전 부동산', view: 'govmove' },
          { id: 'pipeline', label: '📅 연도별 딜현황·예정', view: 'pipeline' },
          { id: 'dc', label: '⚡ DC 후보지·변전소', view: 'dc' }
        ]
      },
      { id: 'match', label: '🤖 AI매칭', view: 'match' },
      /* 2026-12-15 — 캐피탈마켓은 탭 줄에서 빼고 관리자 탭 안으로 옮겼습니다 (준오님 지시) */
      {
        /* 2026-12-09 — 보유·운용 리스트가 먼저, RFP 발주·관리는 그다음 (준오님 지시) */
        id: 'seller', label: '🏢 매도인(임대인)', view: 'owner-holdings', subs: [
          { id: 'holdings', label: '📋 보유·운용 리스트', view: 'owner-holdings' },
          { id: 'rfp', label: '📑 RFP 발주·관리', view: 'rfp' },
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
          { id: 'cycle', label: '🔗 딜 사이클', view: 'dealcycle', acl: 'advise' }
        ]
      },
      {
        id: 'analysis', label: '📊 물건분석', view: 'valuation', subs: [
          { id: 'val', label: '📊 밸류에이션', view: 'valuation' },
          { id: 'rights', label: '⚖️ 권리분석', view: 'analysis-rights' },
          { id: 'tenant', label: '👥 임차인 분석', view: 'analysis-tenant' },
          { id: 'market', label: '📈 시장분석·사례', view: 'analysis-market' },
          { id: 'design', label: '📐 개략설계·조감도', view: 'analysis-design' },
          /* 📊 매입가 기준 수익성 · 밸류애드 순위 (score.js · 잣대 v1, 2026-12-23) */
          { id: 'score', label: '📊 수익성·밸류애드 순위', view: 'score' },
          /* 📈 역산 매각가 · 매도인 IRR 우선순위 (exit.js · 캐피탈마켓 cm-exit 이식, 2026-12-28) */
          { id: 'exit', label: '📈 역산 매각가·매도인 IRR', view: 'exit' }
        ]
      },
      {
        /* 🧩 파트너 매칭 — 2026-12-08 종류별 큰 카드 8개로 재구성.
           첫 화면(종류별)은 shell.js 의 viewPartners(), 데이터는 partners-data.js */
        id: 'partner', label: '🧩 파트너 매칭', view: 'partners', subs: [
          { id: 'partners', label: '🤝 쌍방·자동 매칭', view: 'partners' },
          { id: 'fin', label: '💰 금융·자금', view: 'finance' },
          { id: 'ins', label: '🛡️ 보험 견적', view: 'insurance' }
        ]
      },
      {
        id: 'admin', label: '🛰️ 관리자', view: 'admin', subs: [
          { id: 'nai', label: '🏷️ 매각 딜', view: 'nai' },
          { id: 'lm', label: '🔑 임대 딜', view: 'lm' },
          { id: 'hq', label: '🗂️ 행정', view: 'adminhq' },
          { id: 'demand', label: '📦 화주 수요', view: 'demand' },
          { id: 'cm', label: '🏙️ 캐피탈마켓', view: 'cm' },
          { id: 'sys', label: '⚙️ 시스템·권한', view: 'admin' }
        ]
      }
    ],
    auction: [
      { id: 'home', label: '🏠 홈', view: 'auc-home' },
      /* 2026-12-20 경매마당(madangs.com) 탭 구조 벤치마킹 — 🏠 홈은 그대로 1번, 나머지를 실무 흐름으로 개편.
         경매검색 · 공매검색 · 신건·예정 · 매각·공매일정 · 관심물건 + 기존 권리분석기·AI매칭·관리자. */
      { id: 'a-map', label: '🗺️ 통합 지도', view: 'map' },
      { id: 'a-court', label: '⚖️ 경매검색', view: 'auc-court' },
      { id: 'a-onbid', label: '🏛️ 공매검색', view: 'auc-onbid' },
      { id: 'a-new', label: '📌 신건·예정', view: 'auc-new' },
      { id: 'a-cal', label: '📅 매각·공매일정', view: 'auc-cal' },
      { id: 'a-fav', label: '⭐ 관심물건', view: 'auc-fav' },
      /* 🎯 유찰 레이더 — 유찰 시 다음 회차 최저가 기준 밸류에이션 추천 (2026-12-23) — 별도 화면 */
      { id: 'a-radar', label: '🎯 유찰 레이더', view: 'auc-radar' },
      /* 🏛️ 지방이전 주거수요·서울 공실 — 이전지 주거 수요와 서울 사무실 공실 가능 물량 (2026-12-31) */
      { id: 'a-reloc', label: '🏛️ 지방이전·공실', view: 'auc-reloc' },
      { id: 'rights', label: '🧾 권리분석기', view: 'auc-rights' },
      { id: 'match', label: '🤖 AI매칭', view: 'match' },
      /* 2026-12-20 — 상단 '📰 아티클·지표' 탭 제거(준오님 지시). 아티클 전체 검색·분기 리포트·섹터 지표는 홈 안에서 엽니다. */
      /* 2026-12-20 — 경·공매 모드 관리자 탭은 시스템·권한만. 상업용 관리 메뉴(매각·임대 딜·행정·화주 수요·캐피탈마켓)는
         경·공매 모드에 두지 않습니다 (상업용 전용 메뉴 제거 지시). */
      {
        id: 'admin', label: '🛰️ 관리자', view: 'admin', subs: [
          { id: 'sys', label: '⚙️ 시스템·권한', view: 'admin' }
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
    if (b) {
      if (!(b.classList.contains('hidden') || b.disabled)) return true;
      /* 2026-12-20 — 경·공매 모드의 🤖 AI매칭은 비회원도 사용 (canView 에서 모드별로 판정) */
      if (view === 'match' && curMode === 'auction') {
        try { return !!(window.naiMap && window.naiMap.canView && window.naiMap.canView(view)); } catch (e) { return false; }
      }
      return false;
    }
    /* 새 대분류 화면(shell.js)은 .vt-btn 이 없습니다 — 같은 판정(canView)으로 봅니다 */
    try { return !!(window.naiMap && window.naiMap.canView && window.naiMap.canView(view)); } catch (e) { return false; }
  }
  function tabLabel(t) {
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

  /* ───────────── 🗺️ 지도 레이어 — 상단 진입점·팝오버 (2026-12-20) ─────────────
     지도 위 우측에 플로팅하던 DC·수전 레이어(dc.js) · 물류 임대·준공예정 레이어(demand.js) 패널과
     지도 오버레이 토글(지적도·브이월드·3D·수요 핀)을 상단 탭 영역의 [🗺️ 레이어] 팝오버로 옮겼습니다.
     · 상업용(commercial) 모드에서만 노출 — 경·공매(auction) 모드에서는 CSS·syncMapLayersMode 로 숨김
     · 패널·토글의 켜짐 상태는 DOM 을 옮기지 않고 유지하므로 모드를 오가도 그대로 복원됩니다 */
  /* 2026-12-20 2차 — 지적도·브이월드(용도지역)·3D·수요 핀 토글은 지도 위에 그대로 둡니다.
     🗺️ 레이어 팝오버에는 DC·수전 레이어와 물류 임대·준공예정 레이어 패널만 둡니다. */
  var MAP_OVERLAY_BTNS_PLACEHOLDER = 0;
  var MAP_OVERLAY_BTNS = [];
  function layerPopOpen() {
    var p = $('#dbLayerPop');
    return !!(p && !p.classList.contains('hidden'));
  }
  function closeLayerPop() {
    var p = $('#dbLayerPop');
    if (p) p.classList.add('hidden');
    var b = $('#dbLayerBtn');
    if (b) { b.setAttribute('aria-expanded', 'false'); }
  }
  function adoptMapLayerButtons() {
    var host = $('#dbLayerPopMap');
    if (!host) return;
    /* 지도 오버레이 토글(지적도·브이월드·3D·수요 핀)은 지도 위에 그대로 둡니다.
       팝오버의 '지도 오버레이' 칸이 비면 그 칸을 접어 둡니다. */
    var sec = host.parentNode;
    if (sec && sec.classList && sec.classList.contains('db-layer-pop-sec')) {
      sec.classList.toggle('hidden', !host.children.length);
    }
  }
  function toggleLayerPop() {
    var p = $('#dbLayerPop');
    if (!p) return;
    if (curMode === 'auction') { closeLayerPop(); return; }
    adoptMapLayerButtons();
    var open = p.classList.contains('hidden');
    p.classList.toggle('hidden', !open);
    var b = $('#dbLayerBtn');
    if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function syncLayerEntry() {
    var b = $('#dbLayerBtn');
    if (!b) return;
    var show = curMode !== 'auction';
    b.classList.toggle('hidden', !show);
    b.disabled = !show;
    if (!show) closeLayerPop();
    adoptMapLayerButtons();
  }
  /** 모드 변경 시 — 상단 진입점·팝오버를 맞추고 지도 레이어 모듈에 다시 그리기를 알립니다 */
  function syncMapLayersMode() {
    syncLayerEntry();
    if (curMode === 'auction') closeLayerPop();
    if (window.NAI_DC && window.NAI_DC.attach) { try { window.NAI_DC.attach(); } catch (eDC) { /* noop */ } }
    if (window.NAI_DMD && window.NAI_DMD.refreshLayer) { try { window.NAI_DMD.refreshLayer(); } catch (eDM) { /* noop */ } }
    if (curMode === 'auction' && window.NAI_PILOT3D && window.NAI_PILOT3D.isOpen && window.NAI_PILOT3D.isOpen()) {
      try { window.NAI_PILOT3D.close(); } catch (eP3) { /* noop */ }
    }
  }

  function tabForView(mode, view, preferTab) {
    var tabs = tabsOf(mode);
    var first = null;
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i];
      var hit = null;
      /* 서브탭을 먼저 봅니다 — 탭의 기본 view(seller=owner-holdings)와 같은 화면이
         서브탭으로도 있으면 서브탭이 활성으로 보여야 합니다 (2026-12-09) */
      var subs = t.subs || [];
      for (var j = 0; j < subs.length; j++) {
        if (subs[j].view === view || (subs[j].alias || []).indexOf(view) >= 0) { hit = { tab: t, sub: subs[j] }; break; }
      }
      if (!hit && t.view === view) hit = { tab: t, sub: null };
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
        /* 🏛️ 서브탭이 넘칠 때(상업용 물건검색 7개 등) 활성 서브탭이 보이도록 가로 스크롤을 맞춥니다 (2026-12-20) */
        var actSub = subHost.querySelector ? subHost.querySelector('.dbn-sub.is-active') : null;
        if (actSub && actSub.getBoundingClientRect && subHost.getBoundingClientRect) {
          try {
            var ar = actSub.getBoundingClientRect(), hr = subHost.getBoundingClientRect();
            if (ar.left < hr.left || ar.right > hr.right) subHost.scrollLeft += (ar.left - hr.left) - Math.max(0, (hr.width - ar.width) / 2);
          } catch (eSubS) { /* noop */ }
        }
      } else {
        subHost.innerHTML = '';
      }
    }
    renderTopTools();
    syncModeSeg();
    syncLayerEntry();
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
    /* 헤더 📊 버튼 — 경·공매 모드에서는 경·공매 분기 리포트를 엽니다 (report.js 가 모드로 분기) */
    var rb = document.getElementById('btnReport');
    if (rb) {
      if (curMode === 'auction') {
        rb.setAttribute('aria-label', '2026 3Q 경·공매 분기별 마켓 리포트');
        rb.title = '📊 2026 3Q 경·공매 분기별 마켓 리포트 (낙찰가율 · 공실 · 공매 · 4Q·2027 전망)';
      } else {
        rb.setAttribute('aria-label', '2026 3Q 통합 마켓 리포트');
        rb.title = '📊 2026 3Q 통합 마켓 리포트 (공실률 2계열 · 거래 35건 · 4Q 전망)';
      }
    }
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
    /* 모드별 상단 섹터 상태를 app.js 필터에 먼저 동기화한 뒤 필터를 계산합니다 (2026-12-20). */
    var s0 = st();
    if (s0 && s0.filters) {
      if (!s0.filters.sectors) s0.filters.sectors = {};
      if (m === 'auction') {
        s0.filters.aucSector = (TOPF.aucSector && CFG.AUCTION_SECTORS && CFG.AUCTION_SECTORS[TOPF.aucSector]) ? TOPF.aucSector : 'ALL';
      } else {
        var k0 = TOPF.sector || 'ALL';
        Object.keys(CFG.SECTORS || {}).forEach(function (x) {
          if (x === 'tr' || x === 'si' || x === 'shipper') s0.filters.sectors[x] = (k0 === x);
          else s0.filters.sectors[x] = (k0 === 'ALL' || x === k0);
        });
      }
    }
    if (window.naiMap && window.naiMap.setMode) { try { window.naiMap.setMode(m); } catch (e) { /* noop */ } }
    renderNav();
    syncMapLayersMode();
    if (!opts.quiet) {
      var cur = currentView();
      /* 현재 화면이 새 모드의 탭에 없으면 그 모드의 홈으로 — 이때도 아래 모드 안내(toast)는 그대로 띄웁니다 (2027-01-01) */
      if (!tabForView(m, cur)) go(MODES[m].home);
      else renderNav();
    }
    if (opts.toast) toast(m === 'auction' ? '🔨 경·공매 모드 — 감정가 30억 미만 소액·중소형 경·공매만 표시합니다.' : '🏢 상업용 부동산 모드 — 일반자산과 대형 경·공매(감정가 30억 이상)를 함께 표시합니다.');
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
    all.forEach(function (x) { if (isSmallAuc(x)) a++; else c++; });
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
    if (ts.indexOf('sale') >= 0) out.push('<span class="shb sale">🏷️ 매각</span>');
    if (ts.indexOf('lease') >= 0) out.push('<span class="shb lease">🔑 임대</span>');
    var sg = String(a.status_group || '').trim();
    if (sg) out.push('<span class="shb grp' + (isProgress(a) ? ' prog' : '') + '">' + esc(sg) + '</span>');
    return out.join('');
  }

  /* ── 섹터 색상 범례 (공통) — 색·이름은 config.SECTORS 에서 읽습니다 ── */
  var LEGEND_ORDER = ['hotel', 'office', 'kic', 'logistics', 'datacenter', 'shipper', 'retail', 'living', 'land', 'senior', 'golf'];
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
    var list = all.filter(function (a) { return inMode(a, curMode); });
    var k = topScope();
    if (k) list = list.filter(function (a) { return secKeyOf(a) === k; });
    /* 상단 진행 상태 필터(개발중/운용중)도 같은 모집단에 적용 (2026-12-19) — 경·공매 모드에서는 쓰지 않습니다 */
    if (curMode !== 'auction') list = list.filter(statusAllows);
    return list;
  }
  /* 상단 섹터 필터와 무관하게 쓰는 모집단 — 화주 입주현황 탭 전용 */
  function modeAssetsAllSectors() {
    return assets().filter(function (a) { return inMode(a, curMode); });
  }
  function hasSale(a) { return tradeStates(a).indexOf('sale') >= 0; }
  function hasLease(a) { return tradeStates(a).indexOf('lease') >= 0; }
  /* 용어 통일 (2026-12-19) — 매각 / 임대 / 개발중(인허가 포함) / 운용중(준공자산)
     세부 진행상태(매각 예정·매각 진행중·매각 완료 등)는 인라인 상세와 연도별 딜현황·자문사 딜에서 봅니다. */
  /* ⚡ DC 후보지(개발 전·후보 부지) ↔ assets 중복 판정 (2026-12-19 지시)
     후보지는 아직 투자하지 않은 후보 부지라 섹터별 물건정보(assets) 목록·집계에서만 분리합니다(시트 원본 유지).
     dc_data.js 후보지(변전소 제외)의 명칭(공백 무시) 또는 좌표(위·경도 합 <0.001°, 약 100m)로 맞춥니다. */
  var DC_CAND_IX = null;
  function dcNormName(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }
  function dcCandidateIndex() {
    if (DC_CAND_IX) return DC_CAND_IX;
    var recs = (window.NAI_DC_RECORDS || []).filter(function (r) { return r && r.type !== '변전소'; });
    var byName = {}, coord = [];
    recs.forEach(function (r) {
      var k = dcNormName(r.name);
      if (k && !byName[k]) byName[k] = r;
      if (isFinite(Number(r.lat)) && isFinite(Number(r.lng))) coord.push(r);
    });
    DC_CAND_IX = { list: recs, byName: byName, coord: coord };
    return DC_CAND_IX;
  }
  function isDcCandidateAsset(a) {
    if (!a || a.sector !== 'datacenter') return false;
    var ix = dcCandidateIndex();
    var nm = dcNormName(a.name);
    if (nm && ix.byName[nm]) return true;
    var la = Number(a.lat), ln = Number(a.lng);
    if (!isFinite(la) || !isFinite(ln)) return false;
    for (var i = 0; i < ix.coord.length; i++) {
      var c = ix.coord[i];
      if (Math.abs(la - Number(c.lat)) + Math.abs(ln - Number(c.lng)) < 0.001) return true;
    }
    return false;
  }
  function dcCandCount() {
    return dcCandidateIndex().list.length;
  }
  function sectorGroupSets(k) {
    var all = modeAssets().filter(function (a) { return !k || a.sector === k; });
    /* ⚡ 데이터센터 물건목록 — 후보지 성격 건(개발 전 후보 부지)은 제외하고 후보지 화면에서만 보여 줍니다 */
    if (k === 'datacenter') all = all.filter(function (a) { return !isDcCandidateAsset(a); });
    var sale = all.filter(hasSale);
    var lease = all.filter(hasLease);
    var dev = all.filter(function (a) { return catOf(a) === 'dev'; });
    var oper = all.filter(function (a) { return catOf(a) === 'oper'; });
    return { all: all, sale: sale, lease: lease, dev: dev, oper: oper };
  }
  var GROUP_LABEL = {
    sale: '🏷️ 매각',
    lease: '🔑 임대',
    dev: '🏗️ 개발중(인허가 포함)',
    oper: '🏢 운용중(준공자산)'
  };
  var GROUP_HINT = {
    sale: '매각을 진행 중인 물건 — 세부 단계(매각 예정·진행·완료)는 물건 상세에서 확인',
    lease: '임대(임차인 모집·임대 진행) 중인 물건 — LM 포함',
    dev: '개발중·개발 인허가 등 개발 단계(인허가 포함) 물건',
    oper: '준공자산으로 운용 중인 물건(임대·매각 진행 포함)'
  };
  var GROUP_KEYS = ['sale', 'lease', 'dev', 'oper'];

  /* ── 행 클릭 시 그 자리에서 펼치는 인라인 상세 (지도로 넘기지 않음) ── */
  var DETAIL = { id: '', scroll: 0 };   /* scroll — 펼쳐 볼 때의 목록 스크롤 위치(지도 왕복용) */
  function pii(s) { try { return (window.naiMap && window.naiMap.pii) ? window.naiMap.pii(s) : s; } catch (e) { return s; } }
  function canSeeSrc() { try { return !!(window.naiMap && window.naiMap.canSeeSource && window.naiMap.canSeeSource()); } catch (e) { return false; } }

  /* ───────────── 인라인 상세의 임대차 현황 (2026-12-09) ─────────────
     새 업로드 UI를 만들지 않고, RFP 모듈(rfpcore)에 이미 올라온 렌트롤 문서를 그대로 읽어
     ① 임차인·용도·면적·보증금·월세·계약기간·만기·비고(옵션) ② 만기 분포(Staggering)를 보여 줍니다.
     렌트롤에 없는 값은 계산해 넣지 않고 '미기재'로 둡니다. */
  function canRfp_() {
    try { return !!(window.naiMap && window.naiMap.canView && window.naiMap.canView('rfp')); } catch (e) { return false; }
  }
  function won(v) {
    var n = Number(v);
    if (!isFinite(n) || n === 0) return '0원';
    return Math.round(n).toLocaleString('ko-KR') + '원';
  }
  function py(v) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return '미기재';
    return (Math.round(n * 10) / 10).toLocaleString('ko-KR') + '평';
  }
  function pct(v, base) {
    if (!base) return 0;
    return Math.round((v / base) * 1000) / 10;
  }
  /* 보증금 같은 큰 금액 — 렌트롤에 적힌 숫자를 억/만원 단위로만 바꿔 보여 줍니다(값은 그대로) */
  function moneyKR(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '미기재';
    var n = Number(s.replace(/[^0-9.]/g, ''));
    if (!isFinite(n) || !/[0-9]/.test(s)) return s;
    if (n >= 1e8) {
      var eok = Math.round(n / 1e6) / 100;
      return (Math.round(eok * 100) / 100).toString().replace(/\.0+$/, '') + '억원';
    }
    if (n >= 1e4) return Math.round(n / 1e4).toLocaleString('ko-KR') + '만원';
    return n.toLocaleString('ko-KR') + '원';
  }
  function rentDocOf(id) {
    var C = window.NAI_RFPC;
    if (!C || !C.docsOf) return null;
    var arr = (C.docsOf(id) || []).filter(function (d) { return d && d.kind === 'rentroll'; });
    return arr[0] || null;
  }
  function rentSumOf(doc) {
    if (!doc) return null;
    if (doc.summary && doc.summary.items && doc.summary.items.length) return doc.summary;
    var C = window.NAI_RFPC;
    try { return (C && C.rentRollSummary) ? C.rentRollSummary(doc.rows || []) : null; } catch (e) { return null; }
  }
  /* 만기 연도 버킷 — 렌트롤의 만기일에서만. 만기일이 비면 '미기재'로 묶습니다. */
  function staggerBuckets(sum) {
    var C = window.NAI_RFPC;
    var out = [], idx = {}, undated = null;
    (sum.items || []).forEach(function (it) {
      if (it.vacant) return;
      var d = null;
      try { d = (C && C.parseDateLoose) ? C.parseDateLoose(it.exp) : null; } catch (e) { d = null; }
      if (!d) {
        if (!undated) undated = { key: '미기재', label: '만기 미기재', area: 0, rent: 0, n: 0 };
        undated.area += it.area_py || 0; undated.rent += it.rent_month || 0; undated.n++;
        return;
      }
      var y = String(d.getFullYear());
      if (!idx[y]) { idx[y] = { key: y, label: y + '년', area: 0, rent: 0, n: 0 }; out.push(idx[y]); }
      idx[y].area += it.area_py || 0; idx[y].rent += it.rent_month || 0; idx[y].n++;
    });
    out.sort(function (a, b) { return Number(a.key) - Number(b.key); });
    if (undated) out.push(undated);
    return out;
  }
  function rentBlock(a) {
    if (!canRfp_()) return '';
    var id = a.id;
    var doc = rentDocOf(id);
    var sum = rentSumOf(doc);
    var h = '<div class="shd-rent">';
    if (!doc || !sum) {
      h += '<div class="shd-rent-h"><b>👥 임차인 현황</b><span class="sh-sub2">렌트롤 미등록</span></div>' +
        '<p class="shd-rent-empty">렌트롤 미등록 — <b>RFP 발주 관리</b>에서 업로드하면 여기에 자동으로 표시됩니다.</p>' +
        '<div class="shd-acts"><button type="button" class="sh-btn" data-owrfp="' + esc(id) + '">📑 RFP 발주 — 렌트롤 업로드</button></div></div>';
      return h;
    }
    var items = sum.items || [];
    var leasedArea = sum.leasedArea || 0;
    /* ① 렌트롤 수준 요약 */
    h += '<div class="shd-rent-h"><b>👥 임차인 현황</b>' +
      '<span class="sh-sub2">' + esc(doc.name || '렌트롤') + (doc.month ? ' · ' + esc(doc.month) + ' 기준' : '') + '</span></div>';
    h += '<div class="shd-rent-kpis">' +
      '<span class="shd-rk"><i>임차인</i><b>' + cnt(sum.tenantCount) + '명</b></span>' +
      '<span class="shd-rk"><i>임대면적</i><b>' + py(sum.leasedArea) + '</b></span>' +
      '<span class="shd-rk"><i>공실률</i><b>' + (Math.round((sum.vacancyRate || 0) * 10) / 10) + '%</b></span>' +
      '<span class="shd-rk"><i>월 임대료</i><b>' + won(sum.monthlyRent) + '</b></span>' +
      '<span class="shd-rk"><i>평균 임대료</i><b>' + (sum.avgRentPerPy ? won(sum.avgRentPerPy) + '/평' : '미기재') + '</b></span>' +
      '<span class="shd-rk"><i>WALE</i><b>' + (sum.wale == null ? '미기재' : sum.wale.toFixed(1) + '년') + '</b></span></div>';
    if (a.tenants) h += '<p class="shd-rent-op">운영·임차 방식 · ' + esc(pii(String(a.tenants))) + '</p>';
    /* 어떤 임차인들이 들어와 있는지 — 렌트롤 비고의 업종·용도를 건수로 (옵션 문구는 제외) */
    var kinds = {}, kindOrder = [];
    items.forEach(function (it) {
      if (it.vacant) return;
      var n = String(it.note || '').trim();
      if (!n || /(갱신|해지|옵션|연장|철회|terminat|renew)/i.test(n)) return;
      if (!kinds[n]) { kinds[n] = 0; kindOrder.push(n); }
      kinds[n]++;
    });
    if (kindOrder.length) {
      kindOrder.sort(function (x, y) { return kinds[y] - kinds[x]; });
      h += '<p class="shd-rent-kinds">업종·용도 · ' + kindOrder.slice(0, 10).map(function (n) {
        return '<span class="shd-kind">' + esc(n) + ' <b>' + kinds[n] + '</b></span>';
      }).join('') + '</p>';
    }
    /* ② 임차인 한 줄씩 (임차인 + 용도·운영방식 + 층/전용 + 보증금 + 월세 + 계약기간·만기 + 비고) */
    h += '<div class="shd-rent-scroll"><table class="shd-rent-t"><thead><tr>' +
      '<th>임차인 · 운영방식/업종</th><th>층 / 전용</th><th>보증금</th><th>월세</th><th>계약기간 · 만기</th><th>옵션·비고</th>' +
      '</tr></thead><tbody>' + items.map(function (it) {
        var unit = (it.area_py > 0 && !it.vacant) ? ' <span class="shdr-unit">(' + won(it.rent_month / it.area_py) + '/평)</span>' : '';
        var note = String(it.note || '').trim();
        var isOpt = /(갱신|해지|옵션|연장|철회|terminat|renew)/i.test(note);
        return '<tr' + (it.vacant ? ' class="is-vac"' : '') + '>' +
          '<td><b>' + esc(it.tenant || '미기재') + '</b>' + (note && !isOpt ? ' <span class="shdr-op">· ' + esc(note) + '</span>' : '') + '</td>' +
          '<td>' + esc([it.floor, py(it.area_py)].filter(Boolean).join(' / ')) + '</td>' +
          '<td>' + esc(moneyKR(it.deposit)) + '</td>' +
          '<td>' + (it.vacant ? '공실' : (it.rent_month ? won(it.rent_month) + unit : '미기재')) + '</td>' +
          '<td>' + esc(String(it.exp || '').trim() || '미기재') + '</td>' +
          '<td>' + (isOpt ? esc(note) : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="shd-rent-hint">표가 잘려 보이면 좌우로 넘겨 전체 항목을 볼 수 있습니다.</p>';
    /* ③ 만기 분포 (Staggering) */
    var buckets = staggerBuckets(sum);
    if (buckets.length) {
      h += '<div class="shd-stag"><div class="shd-stag-h"><b>📅 만기 분포 (Staggering)</b>' +
        '<span class="sh-sub2">만기도래 면적·임대료 비중을 연도별로 본 것입니다 — 렌트롤 만기일 기준, 만기일이 비면 “미기재”</span></div>';
      buckets.forEach(function (b) {
        var w = pct(b.area, leasedArea);
        h += '<div class="shd-stag-row"><span class="shdr-y">' + esc(b.label) + '</span>' +
          '<span class="shdr-bar"><i style="width:' + Math.max(1, Math.min(100, w)) + '%"></i></span>' +
          '<span class="shdr-n">' + b.n + '명 · ' + py(b.area) + ' (' + w + '%)</span>' +
          '<span class="shdr-r">월 ' + won(b.rent) + ' (' + pct(b.rent, sum.monthlyRent) + '%)</span></div>';
      });
      h += '</div>';
    }
    h += '<p class="shd-rent-src">출처 · 렌트롤 ' + esc(doc.name || '') + (doc.month ? ' (' + esc(doc.month) + ')' : '') +
      (doc.at ? ' · 등록 ' + esc(String(doc.at).slice(0, 10)) : '') +
      ' — 값이 빈 항목은 렌트롤에 없는 값이라 그대로 비워 두었습니다.</p>';
    h += '<div class="shd-acts"><button type="button" class="sh-btn" data-owrfp="' + esc(id) + '">📑 RFP 발주 · 렌트롤 관리</button></div></div>';
    return h;
  }
  /* 좌표 유무 — 상세의 📍 위치 확인 버튼 활성/사유 판정 (2026-12-19) */
  function shHasCoord(a) {
    if (!a) return false;
    var la = Number(a.lat), ln = Number(a.lng);
    if (!isFinite(la) || !isFinite(ln)) return false;
    if (la < -90 || la > 90 || ln < -180 || ln > 180) return false;
    if (Math.abs(la) < 0.5 && Math.abs(ln) < 0.5) return false;
    return true;
  }
  function inlineDetail(a) {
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
      var fl = String(f.label || '');
      if (fl === 'NAI 구분' || fl === 'NAI 상태') return false;
      return true;
    });
    if (facts.length) {
      html += '<div class="shd-facts">' + facts.slice(0, 12).map(function (f) {
        return '<span class="shd-f"><i>' + esc(f.label) + '</i>' + esc(pii(f.value)) + '</span>';
      }).join('') + '</div>';
    }
    if (a.notes) {
      html += '<p class="shd-note">📝 ' + esc(pii(String(a.notes).slice(0, 400))) + '</p>';
    }
    if (a.source && canSeeSrc()) html += '<p class="shd-src">출처 · ' + esc(a.source) + '</p>';
    /* 보유·운용 리스트에서 눌렀을 때 임대차 현황도 같이 (2026-12-09) */
    html += rentBlock(a);
    var locOk = shHasCoord(a);
    html += '<div class="shd-acts">' +
      '<button type="button" class="sh-btn primary" data-asset-map="' + esc(a.id) + '"' +
      (locOk ? ' title="지도 탭으로 이동해 이 물건의 위치를 확인합니다"' : ' disabled aria-disabled="true" title="좌표 없음 — 지도에서 위치를 확인할 수 없습니다"') + '>📍 위치 확인</button>' +
      (locOk ? '' : '<span class="locate-why">좌표 없음</span>') +
      (canRfp_() ? '<button type="button" class="sh-btn" data-owrfp="' + esc(a.id) + '">📑 RFP 발주</button>' : '') +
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
    DETAIL.scroll = host ? host.scrollTop : 0;
  }
  /* 🗺️ 지도로 보기 — 내용을 본 뒤 상세 안의 버튼으로만 부릅니다.
     넘어갈 때는 클릭한 맥락(섹터·권역)을 그대로 들고 가서 그 물건만 남기고,
     돌아올 수 있는 [← 목록] 버튼을 지도 옆에 달아 둡니다 (2026-12-08). */
  var MAPCTX = null;
  var MAP_BACK_LABEL = {
    sectorlist: '섹터 물건 목록', pipeline: '연도별 딜현황 목록', occupy: '화주 입주현황', 'owner-holdings': '보유·운용 리스트',
    'owner-lease': '임대차 현황', partners: '파트너 목록', 'owner-docs': '서류 제출함',
    'analysis-rights': '권리분석', 'analysis-tenant': '임차인 분석', 'analysis-market': '시장분석',
    'analysis-design': '개략설계', sector: '섹터 물건정보'
  };
  /* 두 갈래 호출을 모두 받습니다 — {backView, backLabel} 옵션(다른 화면에서 부를 때) 또는
     숫자 스크롤 위치(보유·운용 리스트에서 부를 때, 2026-12-09) */
  function openMapAsset(id, opts) {
    var o = (opts && typeof opts === 'object') ? opts : {};
    var backY = (typeof opts === 'number') ? opts : null;
    var s = st();
    var a = s && s.index && s.index[id];
    var host = $('#shellView');
    if (!a) { toast('물건 정보를 찾지 못했습니다.', true); return; }
    if (!shHasCoord(a)) { toast('좌표가 없어 지도에서 위치를 확인할 수 없습니다.', true); return; }
    /* 다른 화면(홈·자문사 딜 등)에서 부르면 그 화면으로 돌아갈 수 있게 함께 기억합니다 */
    MAPCTX = { view: LAST_VIEW || 'sector', scroll: (backY != null ? backY : (host ? host.scrollTop : 0)), id: id,
               backView: o.backView || '', backLabel: o.backLabel || '' };
    go('map');
    setTimeout(function () {
      /* 📍 위치 확인과 같은 동작 — focusAssets 로 지도 탭에서 그 물건만 남기고 위치·확대 (2026-12-19) */
      if (window.naiMap && window.naiMap.focusAssets) {
        try { window.naiMap.focusAssets([id], { label: a.name }); } catch (e4) { /* noop */ }
      } else {
        if (window.naiMap && window.naiMap.refreshFilters) { try { window.naiMap.refreshFilters(); } catch (e) { /* noop */ } }
        if (window.naiMap && window.naiMap.select) { try { window.naiMap.select(id); } catch (e2) { /* noop */ } }
      }
      if (s && s.map && s.map.relayout) { try { s.map.relayout(); } catch (e3) { /* noop */ } }
    }, 90);
    paintMapBack();
  }
  /* '으로/로' — 자문사 딜로 / 홈으로 처럼 받침에 맞춥니다 */
  function roLabel(s) {
    var t = String(s == null ? '' : s);
    var c = t.charCodeAt(t.length - 1);
    if (c < 0xAC00 || c > 0xD7A3) return t + '으로';
    var jong = (c - 0xAC00) % 28;
    return t + ((jong === 0 || jong === 8) ? '로' : '으로');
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
    b.textContent = '← ' + roLabel(MAPCTX.backLabel || MAP_BACK_LABEL[MAPCTX.view] || '목록');
    b.addEventListener('click', backFromMap);
    area.appendChild(b);
  }
  function backFromMap() {
    if (!MAPCTX) return;
    var v = MAPCTX.backView || MAPCTX.view, y = MAPCTX.scroll, id = MAPCTX.id;
    MAPCTX = null;
    var b = document.getElementById('shMapBack');
    if (b) b.parentNode.removeChild(b);
    go(v);
    setTimeout(function () {
      var h = $('#shellView');
      /* 지도로 넘어가기 전에 보고 있던 물건의 인라인 상세를 그대로 되살립니다 —
         돌아왔을 때 행만 '열림' 으로 남고 내용이 사라지는 문제를 막고, 스크롤 위치도 맞춥니다 (2026-12-09) */
      if (h && id) {
        var row = h.querySelector('[data-asset="' + String(id).replace(/"/g, '\\"') + '"]');
        if (row && !h.querySelector('.sh-detail')) {
          try { DETAIL.id = ''; toggleInlineDetail(row); } catch (e) { /* noop */ }
        }
      }
      /* 화면을 되살리는 중에는 아직 레이아웃이 잡히지 않아 scrollTop 이 0 으로 되돌아갑니다 —
         프레임 뒤에 한 번 더 앉혀 둡니다 */
      var apply = function () { var box = $('#shellView'); if (box) box.scrollTop = y; };
      apply();
      try {
        requestAnimationFrame(function () { requestAnimationFrame(apply); });
      } catch (e2) { /* noop */ }
      setTimeout(apply, 120);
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

  /* ── 다른 화면(홈 · 자문사 딜 · 관리자 목록)도 같은 인라인 상세를 씁니다 (2026-12-09) ──
     목록 칸을 누르면 그 자리에서 내용을 펼치고, 지도는 상세 안의 [🗺️ 지도에서 찾기]로만 갑니다.
     모양·닫기(X)는 shell.js 의 inlineDetail 하나만 씁니다 — 새 패턴을 만들지 않습니다. */
  var EXT = null;
  function extTarget(row) {
    if (!row || !row.closest) return null;
    if (row.tagName === 'TR') return row;
    var tr = row.closest('tr');
    if (tr) return tr;                              /* 표 안의 버튼 → 그 행 아래에 펼침 */
    var cr = row.closest('.cards-row');
    if (cr) return cr;                              /* 가로 카드 줄 → 줄 전체 아래에 펼침 */
    var par = row.parentNode;
    if (par && par.nodeType === 1) {
      var disp = '';
      try { disp = (window.getComputedStyle(par).display || ''); } catch (er) { disp = ''; }
      if (disp === 'grid' || disp === 'inline-grid') return par;   /* 카드 격자 → 격자 아래에 펼침 */
    }
    return row;
  }
  function closeExtDetail() {
    if (EXT && EXT.box && EXT.box.parentNode) EXT.box.parentNode.removeChild(EXT.box);
    if (EXT && EXT.anchor && EXT.anchor.classList) EXT.anchor.classList.remove('is-open');
    EXT = null;
  }
  function openExtDetail(row, id, opts) {
    opts = opts || {};
    var s = st();
    var a = s && s.index && s.index[id];
    if (!a || !row) return false;
    var target = extTarget(row);
    if (!target || !target.parentNode) return false;
    if (EXT && EXT.id === id && EXT.anchor === row) { closeExtDetail(); return true; }  /* 같은 칸 다시 누르면 접기 */
    closeExtDetail();
    var box = null;
    if (target.tagName === 'TR') {
      var tr = document.createElement('tr');
      tr.className = 'shd-tr';
      var td = document.createElement('td');
      td.colSpan = target.children.length || 1;
      td.innerHTML = inlineDetail(a);
      tr.appendChild(td);
      target.parentNode.insertBefore(tr, target.nextSibling);
      box = td;
    } else {
      target.insertAdjacentHTML('afterend', inlineDetail(a));
      box = target.nextElementSibling;
    }
    if (!box) return false;
    EXT = { box: box, anchor: row, id: id };
    row.classList.add('is-open');
    box.addEventListener('click', function (e) {
      if (e.target.closest('[data-detail-close]')) { closeExtDetail(); return; }
      var am = e.target.closest('[data-asset-map]');
      if (!am) return;
      var goId = am.getAttribute('data-asset-map');
      var before = opts.beforeMap;
      closeExtDetail();
      if (before) { try { before(); } catch (er) { /* noop */ } }
      openMapAsset(goId, { backView: opts.backView || '', backLabel: opts.backLabel || '' });
    });
    if (box.scrollIntoView) { try { box.scrollIntoView({ block: 'nearest' }); } catch (er) { /* noop */ } }
    return true;
  }
  /* ESC · 바깥 클릭으로 닫기 — 지도 상세 패널(hotfix/panel-close)과 같은 규칙 */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && EXT) closeExtDetail();
  });
  document.addEventListener('click', function (e) {
    if (!EXT) return;
    if (EXT.box.contains(e.target)) return;
    if (EXT.anchor === e.target || (EXT.anchor.contains && EXT.anchor.contains(e.target))) return;
    closeExtDetail();
  });

  /* ─────────────────────────── 8. 대분류 화면들 ─────────────────────────── */

  /* 8-1. 섹터별 물건정보 (DC 포함) — 용어 통일: 일반자산/경·공매 · 매각/임대 · 개발중(인허가 포함)/운용중(준공자산) */
  function viewSector() {
    var allRaw = modeAssets();
    /* ⚡ 데이터센터 후보지(개발 전 후보 부지)는 물건정보 집계에서 제외 — 후보지 화면에서만 봅니다 */
    var dcCandN = allRaw.filter(isDcCandidateAsset).length;
    var all = allRaw.filter(function (a) { return !isDcCandidateAsset(a); });
    var groups = {};
    all.forEach(function (a) {
      if (!groups[a.sector]) groups[a.sector] = { n: 0, sale: 0, lease: 0, dev: 0, oper: 0, items: [] };
      var g = groups[a.sector];
      g.n++;
      if (hasSale(a)) g.sale++;
      if (hasLease(a)) g.lease++;
      if (catOf(a) === 'dev') g.dev++; else g.oper++;
      if (g.items.length < 4) g.items.push(a);
    });
    var S = CFG.SECTORS || {};
    var order = Object.keys(S).filter(function (k) { return groups[k]; });
    Object.keys(groups).forEach(function (k) { if (order.indexOf(k) < 0) order.push(k); });
    order.sort(function (a, b) { return groups[b].n - groups[a].n; });

    var total = all.length;
    var modeTerm = (curMode === 'auction') ? '경·공매' : '일반자산';
    var body = '<div class="sh-kpis">' +
      kpiCard(modeTerm + ' 전체', cnt(total) + '건', curMode === 'auction' ? '경·공매 모드' : '일반자산 (경·공매 제외)') +
      kpiCard('섹터', order.length + '개', '데이터센터(DC) 포함') +
      kpiCard('🏷️ 매각', cnt(all.filter(hasSale).length) + '건', '매각 진행 중') +
      kpiCard('🔑 임대', cnt(all.filter(hasLease).length) + '건', '임차인 모집·임대 진행') +
      kpiCard('🏗️ 개발중(인허가 포함)', cnt(all.filter(function (a) { return catOf(a) === 'dev'; }).length) + '건', '개발·인허가 단계') +
      kpiCard('🏢 운용중(준공자산)', cnt(all.filter(function (a) { return catOf(a) === 'oper'; }).length) + '건', '준공자산 운용') +
      '</div>';

    body += sectorLegend();
    if (topScope()) body += '<div class="sh-tools-line"><span class="sh-sub2">상단 섹터 필터: <b>' + esc(sectorIcon(topScope()) + ' ' + sectorLabel(topScope())) + '</b> — 전체 섹터를 보려면 상단에서 [전체 섹터]를 고르세요.</span></div>';

    body += '<div class="sh-note">섹터 카드를 누르면 그 섹터의 <b>물건 목록</b>(🏷️ 매각 · 🔑 임대 · 🏗️ 개발중(인허가 포함) · 🏢 운용중(준공자산))이 나옵니다. 카드 안의 <b>숫자</b>를 누르면 그 그룹 목록으로 바로 열립니다. 세부 진행상태(매각 예정·매각 진행중·매각 완료 등)는 물건 <b>상세</b>와 <b>연도별 딜현황·예정·자문사 딜</b>에서 확인합니다. ⚡ 데이터센터는 일반 DC 자산이고, 후보지·변전소 스크리닝은 <b>물건검색 › ⚡ DC 후보지·변전소</b>(관리자·지정권한 전용)에서 봅니다.</div>';
    body += '<div class="sh-note dc-pool-note">⚡ <b>물건정보 · 데이터센터 ' + cnt(groups.datacenter ? groups.datacenter.n : 0) + '건</b>(투자·운영·거래 대상) / <b>DC 후보지 ' + cnt(dcCandCount()) + '건</b>(개발 전 후보 부지 — 투자 전)·변전소 ' + cnt((window.NAI_DC_RECORDS || []).filter(function (r) { return r && r.type === '변전소'; }).length) + '건은 <b>물건검색 › ⚡ DC 후보지·변전소</b> 화면에서만 봅니다. 후보지는 아직 투자하지 않은 후보 부지라 물건정보 집계·목록에서 제외했습니다' + (dcCandN ? ' (이 화면 집계에서 뺀 후보지 중복 ' + cnt(dcCandN) + '건)' : '') + '.</div>';

    body += '<div class="sh-grid">';
    order.forEach(function (k) {
      var g = groups[k];
      body += '<div class="sh-sector" data-sector="' + esc(k) + '">' +
        '<div class="ss-top"><span class="ss-ico" style="background:' + sectorColor(k) + '">' + sectorIcon(k) + '</span>' +
        '<b>' + esc(sectorLabel(k)) + '</b><span class="ss-n">' + cnt(g.n) + '건</span></div>' +
        '<div class="ss-meta">매각 ' + cnt(g.sale) + ' · 임대 ' + cnt(g.lease) + ' · 개발중 ' + cnt(g.dev) + ' · 운용중 ' + cnt(g.oper) + '</div>' +
        '<ul class="ss-list">' + g.items.map(function (a) {
          return '<li data-asset="' + esc(a.id) + '">' + esc(a.name) + '</li>';
        }).join('') + '</ul>' +
        '<div class="ss-groups">' +
        GROUP_KEYS.map(function (gk) {
          return '<button type="button" class="ss-g" data-slgoto="' + gk + '" data-sector="' + esc(k) + '">' + GROUP_LABEL[gk] + ' <b>' + cnt(g[gk]) + '</b></button>';
        }).join('') +
        '</div>' +
        '<div class="ss-acts"><button type="button" class="sh-mini" data-slgoto="all" data-sector="' + esc(k) + '">📋 물건 목록 전체</button>' +
        '<button type="button" class="sh-mini" data-sector-go="' + esc(k) + '">지도에서 보기 →</button></div>' +
        '</div>';
    });
    body += '</div>';
    return pageHead('🏷️ 섹터별 물건정보', modeTerm + ' · ' + cnt(total) + '건 — 섹터별 분포와 대표 물건', '') + body;
  }

  /* 8-1a-2. 🏭 화주 입주현황 — 좌측 섹터 필터에서 상단 탭으로 올림 (2026-12-19 지시)
     화주(기업)별로 입주 센터를 묶고, 물건·화주를 누르면 지도에서 해당 핀을 바로 띄웁니다(복귀 버튼 포함). */
  function companyOfOcc(a) {
    var o = String(ownerLabel(a) || '').trim();
    var c = o.split('/')[0].trim();
    if (!c) {
      var nm = String(a.name || '').replace(/^\[화주\]\s*/, '');
      var i = nm.indexOf(' - ');
      c = i > 0 ? nm.slice(0, i).trim() : nm;
    }
    return c || '화주 미기재';
  }
  function viewOccupy() {
    var all = modeAssetsAllSectors().filter(function (a) { return a.sector === 'shipper' && !a._tr; });
    var by = {};
    all.forEach(function (a) { var c = companyOfOcc(a); (by[c] = by[c] || []).push(a); });
    var names = Object.keys(by).sort(function (a, b) { return by[b].length - by[a].length; });
    var regions = {};
    all.forEach(function (a) { if (a.region) regions[a.region] = 1; });
    var body = '<div class="sh-kpis">' +
      kpiCard('화주', cnt(names.length) + '곳', '입주 화주 기업') +
      kpiCard('입주 센터', cnt(all.length) + '건', '화주가 사용 중인 물류센터') +
      kpiCard('권역', cnt(Object.keys(regions).length) + '개', Object.keys(regions).slice(0, 5).join(' · ')) +
      '</div>' +
      '<div class="sh-note">화주·물건을 누르면 <b>지도에서 해당 핀을 바로 띄웁니다</b>. 지도 왼쪽 위 <b>[← 화주 입주현황]</b> 버튼으로 이 화면으로 돌아옵니다. 화주 이름 옆 <b>[🗺️ 지도에서 보기]</b>는 그 화주 센터 전체를 지도에 모아 보여 줍니다.</div>';
    if (!all.length) return pageHead('🏭 화주 입주현황', '화주가 실제 사용 중인 물류센터(점유)', '') + body + emptyBox('화주 입주현황 자료가 없습니다.');
    body += '<div class="occ-groups">';
    names.forEach(function (c) {
      var list = by[c];
      body += '<section class="sh-grp occ-grp" data-occ-owner="' + esc(c) + '">' +
        '<div class="sh-grp-head"><h3 class="sh-h3">🏭 <b>' + esc(c) + '</b> <span class="sh-h3s">' + cnt(list.length) + '건</span>' +
        '<span class="sh-h3h">물건을 누르면 지도에서 그 핀으로 이동합니다</span></h3>' +
        '<span class="sh-grp-tools"><button type="button" class="sh-mini" data-occ-owner-map="' + esc(c) + '" title="이 화주 센터 전체를 지도에 표시">🗺️ 지도에서 보기</button></span></div>' +
        '<div class="sh-list">' + list.map(function (a) {
          return '<button type="button" class="sh-row" data-occ-go="' + esc(a.id) + '">' +
            '<span class="shr-dot" style="background:' + (a.sub_type && /공급|인허가/.test(a.sub_type) ? '#f59e0b' : sectorColor('shipper')) + '"></span>' +
            '<span class="shr-main"><b>' + esc(a.name) + '</b>' +
            '<span class="shr-sub">' + esc([a.sub_type, a.region, a.address].filter(Boolean).join(' · ')) + '</span>' +
            (a.scale_info ? '<span class="shr-meta">' + esc(a.scale_info) + '</span>' : '') + '</span>' +
            '<span class="shr-x">' + esc([a.status || a.status_group, a.lat && a.lng ? '🗺️' : ''].filter(Boolean).join(' · ')) + '</span></button>';
        }).join('') + '</div></section>';
    });
    body += '</div>';
    return pageHead('🏭 화주 입주현황', '화주가 실제 사용 중인 물류센터(점유) · ' + cnt(all.length) + '건 · 화주 ' + cnt(names.length) + '곳', '') + body;
  }
  function openOccupyAsset(id) {
    var s = st();
    var a = s && s.index && s.index[id];
    if (!a) return;
    closeInlineDetail();
    openMapAsset(id, { backView: 'occupy', backLabel: '화주 입주현황' });
  }
  function focusOccupyOwner(name) {
    var list = modeAssetsAllSectors().filter(function (a) { return a.sector === 'shipper' && !a._tr && companyOfOcc(a) === name; });
    if (!list.length) { toast('이 화주의 센터가 없습니다.', true); return; }
    var ids = list.map(function (a) { return a.id; });
    var s = st();
    var host = $('#shellView');
    if (s && s.filters) { s.filters.ids = []; s.filters.idsLabel = ''; s.filters.trade = ''; s.filters.query = ''; s.filters.region = 'ALL'; s.filters.subType = 'ALL'; }
    applySectorContext('shipper');
    MAPCTX = { view: 'occupy', scroll: (host ? host.scrollTop : 0), id: '', backView: 'occupy', backLabel: '화주 입주현황' };
    go('map');
    setTimeout(function () {
      if (window.naiMap && window.naiMap.focusIds) { try { window.naiMap.focusIds(ids, name); } catch (e) { /* noop */ } }
      if (s && s.map && s.map.relayout) { try { s.map.relayout(); } catch (e2) { /* noop */ } }
    }, 140);
    paintMapBack();
  }

  /* 8-1b. 섹터 물건 목록 — 용어 통일 그룹 (🏷️ 매각 · 🔑 임대 · 🏗️ 개발중(인허가 포함) · 🏢 운용중(준공자산)) */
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
    if (topScope()) k = topScope();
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
    if (sel === 'planned' || sel === 'progress') sel = 'dev';
    var body = sectorLegend();

    body += '<div class="sh-tools-line sh-grp-pick">' +
      '<button type="button" class="sh-btn' + (sel === '' ? ' primary' : '') + '" data-slgroup="">전체 <b>' + cnt(sets.all.length) + '</b></button>' +
      GROUP_KEYS.map(function (key) {
        return '<button type="button" class="sh-btn' + (sel === key ? ' primary' : '') + '" data-slgroup="' + key + '">' +
          GROUP_LABEL[key] + ' <b>' + cnt(sets[key].length) + '</b></button>';
      }).join('') +
      '<span class="sh-search"><input id="slq" type="search" placeholder="물건명·주소·소유주 검색" value="' + esc(SECLIST.q || '') + '"></span>' +
      (q ? '<span class="sh-sub2">검색 ' + cnt(sets.all.filter(match).length) + '건</span>' : '') +
      '</div>';

    var any = false;
    GROUP_KEYS.forEach(function (key) {
      if (sel && sel !== key) return;
      any = true;
      body += groupSection(key, sets[key].filter(match), {
        title: GROUP_LABEL[key],
        hint: GROUP_HINT[key],
        empty: key === 'oper' ? '이 섹터에 운용중(준공자산)으로 집계된 물건이 없습니다.' : '해당 물건이 없습니다.',
        extra: function (a) { return '<span class="shr-when">' + esc(String(a.maturity_schedule || '').slice(0, 30)) + '</span>'; }
      });
    });
    if (!any) body += emptyBox('그룹을 선택하세요.');

    var head = pageHead(sectorIcon(k) + ' ' + esc(sectorLabel(k)) + ' 물건 목록',
      cnt(sets.all.length) + '건 · 매각 ' + cnt(sets.sale.length) + ' · 임대 ' + cnt(sets.lease.length) +
      ' · 개발중(인허가 포함) ' + cnt(sets.dev.length) + ' · 운용중(준공자산) ' + cnt(sets.oper.length),
      '<button type="button" class="sh-btn" data-go="sector">← 섹터 목록</button>' +
      '<button type="button" class="sh-btn primary" data-sector-go="' + esc(k) + '">🗺️ 지도에서 보기 →</button>');
    if (k === 'datacenter') {
      head += '<div class="sh-note dc-pool-note">⚡ <b>물건정보 · 데이터센터 ' + cnt(sets.all.length) + '건</b>(투자·운영·거래 대상) / <b>DC 후보지 ' + cnt(dcCandCount()) + '건</b>(개발 전 후보 부지 — 투자 전)은 <b>물건검색 › ⚡ DC 후보지·변전소</b> 화면에서만 봅니다. 후보지는 아직 투자하지 않은 후보 부지라 이 물건 목록·집계에서 제외했습니다.</div>';
    }
    return head + body;
  }

  /* 8-1c. 📍 강남 18개 블록 (임시 등록) — 카드·권역 클러스터는 ownpo.js 가 그립니다.
     여기서는 화면만 붙이고, 지도로 넘기는 [🗺️ 지도에서 18블록 보기] 를 이어 줍니다 (2026-12-09) */
  function viewGangnam18() {
    if (window.NAI_OWNPO && window.NAI_OWNPO.render) {
      try { return window.NAI_OWNPO.render(); } catch (e) { return emptyBox('블록 화면을 그리지 못했습니다. 새로고침해 주세요.'); }
    }
    return emptyBox('블록 화면(ownpo.js)을 불러오지 못했습니다. 새로고침해 주세요.');
  }
  /* 8-1d. 🏛️ 종전 부동산 — 목록·카드·지도 핀은 gov_move_data.js(NAI_GOVMOVE)가 그립니다 (2026-12-20).
     강남 18개 블록(viewGangnam18 · focusGangnam)과 같은 방식으로 화면만 붙이고 지도로 넘깁니다. */
  function viewGovMove() {
    if (window.NAI_GOVMOVE && window.NAI_GOVMOVE.render) {
      try { return window.NAI_GOVMOVE.render(); } catch (e) { return emptyBox('종전 부동산 화면을 그리지 못했습니다. 새로고침해 주세요.'); }
    }
    return emptyBox('종전 부동산 자료(gov_move_data.js)를 불러오지 못했습니다. 새로고침해 주세요.');
  }
  function focusGovMove(id) {
    var list = (window.NAI_GOVMOVE && window.NAI_GOVMOVE.list) ? window.NAI_GOVMOVE.list() : [];
    if (!list.length) { toast('종전 부동산 자료를 불러오지 못했습니다.', true); return; }
    var s = st();
    var host = $('#shellView');
    MAPCTX = { view: 'govmove', scroll: (host ? host.scrollTop : 0), id: '', backView: 'govmove', backLabel: '종전 부동산' };
    go('map');
    setTimeout(function () {
      /* 이 목록은 assets(물건 DB)와 섞지 않습니다 — 일반 물건 핀을 숨기고(없는 id 로 필터) 지도 모듈에 핀을 얹습니다 */
      if (window.naiMap && window.naiMap.focusIds) { try { window.naiMap.focusIds(['__govmove_none__'], '종전 부동산'); } catch (e) { /* noop */ } }
      if (window.NAI_GOVMOVE && window.NAI_GOVMOVE.mapShow) { try { window.NAI_GOVMOVE.mapShow(id || ''); } catch (eG) { /* noop */ } }
      if (s && s.map && s.map.relayout) { try { s.map.relayout(); } catch (e2) { /* noop */ } }
    }, 140);
    paintMapBack();
  }

  /* 18블록만 지도에 남기기 — 다른 화면에서 부른 지도처럼 [← 블록 목록] 을 함께 붙입니다 */
  function focusGangnam() {
    var ids = (window.NAI_OWNPO && window.NAI_OWNPO.ids) ? window.NAI_OWNPO.ids() : [];
    if (!ids.length) { toast('블록 자료를 불러오지 못했습니다.', true); return; }
    var s = st();
    var host = $('#shellView');
    MAPCTX = { view: 'gangnam18', scroll: (host ? host.scrollTop : 0), id: '', backView: 'gangnam18', backLabel: '강남 18개 블록' };
    go('map');
    setTimeout(function () {
      if (window.naiMap && window.naiMap.focusIds) { try { window.naiMap.focusIds(ids, '강남 18개 블록'); } catch (e) { /* noop */ } }
      if (s && s.map && s.map.relayout) { try { s.map.relayout(); } catch (e2) { /* noop */ } }
    }, 140);
    paintMapBack();
  }

  /* 8-2. 연도별 딜현황·예정 (2026-12-19 개편)
     · 2026년은 '예정'이 아니라 진행중·종결 / 2027년부터 '예정'
     · 표의 섹터×연도 숫자를 누르면 아래 목록이 그 섹터×연도로 정확히 필터됩니다.
     · 2027 만기·예정 데이터는 CM(캐피탈마켓) 2027 리스트에서 공개 가능한 일정만 pipeline_sync.js 로 동기화 */
  var PIPE = { year: 0, sector: 'ALL' };
  function pipelineYears() {
    var nowY = new Date().getFullYear();
    var ys = [];
    for (var i = 0; i <= 5; i++) ys.push(nowY + i);
    return ys;
  }
  function supMat(id) {
    var P = window.NAI_PIPELINE_SYNC;
    return (P && P.schedules && id) ? (P.schedules[id] || '') : '';
  }
  function yearOf(a, y) {
    var txt = String(a.maturity_schedule || '') + ' ' + String(a.notes || '').slice(0, 400);
    var reY = new RegExp('\\b' + y + '\\b');
    var re2 = new RegExp('(^|[^0-9])' + String(y).slice(2) + '\\s*년');
    if (reY.test(txt) || re2.test(txt)) return true;
    var sup = supMat(a && a.id);
    if (sup && (reY.test(sup) || re2.test(sup))) return true;
    return false;
  }
  var DONE_GROUPS = ['거래완료', '계약체결', '매각추진', '임차인 모집 중', '임대 진행 중'];
  /** 해당 연도 버킷에 드는 물건인가 — 2026 은 진행중·종결, 2027+ 는 예정·만기 */
  function inYearBucket(a, y) {
    var nowY = new Date().getFullYear();
    if (y <= nowY) {
      var sg = String(a.status_group || '').trim();
      if (isProgress(a) || DONE_GROUPS.indexOf(sg) >= 0) return true;
      return yearOf(a, y);
    }
    return yearOf(a, y);
  }
  function yearTitle(y) {
    var nowY = new Date().getFullYear();
    return (y <= nowY) ? (String(y) + '년 진행·종결') : (String(y).slice(2) + '년 예정');
  }
  function viewPipeline() {
    var all = modeAssets();
    var years = pipelineYears();
    var nowY = new Date().getFullYear();
    var nextY = nowY + 1;
    var pick = years.indexOf(PIPE.year) >= 0 ? PIPE.year : (years.indexOf(nextY) >= 0 ? nextY : years[0]);
    PIPE.year = pick;
    if (topScope()) PIPE.sector = topScope();
    var cellSector = PIPE.sector || 'ALL';
    if (cellSector !== 'ALL' && all.every(function (a) { return a.sector !== cellSector; })) { cellSector = 'ALL'; PIPE.sector = 'ALL'; }

    var rows = {};
    all.forEach(function (a) {
      if (!rows[a.sector]) rows[a.sector] = { n: 0, sale: 0, lease: 0, dev: 0, oper: 0, yy: {} };
      var r = rows[a.sector];
      r.n++;
      if (hasSale(a)) r.sale++;
      if (hasLease(a)) r.lease++;
      if (catOf(a) === 'dev') r.dev++; else r.oper++;
      years.forEach(function (y) { if (inYearBucket(a, y)) r.yy[y] = (r.yy[y] || 0) + 1; });
    });
    var order = Object.keys(rows).sort(function (a, b) { return rows[b].n - rows[a].n; });
    function cntYear(y, sec) {
      var c = 0;
      all.forEach(function (a) { if ((sec === 'ALL' || a.sector === sec) && inYearBucket(a, y)) c++; });
      return c;
    }
    var pickTotal = cntYear(pick, cellSector);
    var y2026 = years[0], y2027 = (years.indexOf(2027) >= 0 ? 2027 : nextY);

    var body = sectorLegend();
    body += '<div class="sh-tools-line">' + years.map(function (y) {
      return '<button type="button" class="sh-btn' + (y === pick ? ' primary' : '') + '" data-year="' + y + '">' +
        yearTitle(y) + ' <b>' + cnt(cntYear(y, 'ALL')) + '</b></button>';
    }).join('') + '<span class="sh-sub2">' + nowY + '년은 진행중·종결 · ' + nextY + '년부터 예정 — 일정·비고와 CM 2027 만기·예정 동기화 기준</span></div>';

    body += '<div class="sh-kpis">' +
      kpiCard(yearTitle(y2026), cnt(cntYear(y2026, 'ALL')) + '건', '진행중·종결 (예정 아님)') +
      kpiCard(yearTitle(y2027), cnt(cntYear(y2027, 'ALL')) + '건', '예정·만기 (' + y2027 + ' 표기)') +
      kpiCard(topScope() ? sectorLabel(topScope()) + ' 전체' : '전체 물건', cnt(all.length) + '건', topScope() ? '상단 섹터 필터 적용' : '일반자산 기준') +
      '</div>';

    body += '<div class="sh-note"><b>' + yearTitle(pick) + '</b> ' + pick + '년 기준입니다. 표의 <b>연도×섹터 숫자</b>를 누르면 아래 목록이 그 섹터·그 연도의 건수 그대로(예: 27년 예정 물류센터 41건) 필터됩니다. 세부 진행상태(매각 예정·매각 진행중·매각 완료 등)는 목록 행의 배지와 <b>물건 상세</b>, <b>자문사 딜</b>에서 확인합니다.</div>';

    body += '<div class="sh-table-wrap"><table class="sh-table pipe-table"><thead><tr>' +
      '<th>섹터</th><th>전체</th><th>매각</th><th>임대</th><th>개발중(인허가 포함)</th><th>운용중(준공자산)</th>' +
      years.map(function (y) {
        return '<th class="' + (y === pick ? 'hot' : '') + '">' + yearTitle(y) + '</th>';
      }).join('') + '</tr></thead><tbody>';
    order.forEach(function (k) {
      var r = rows[k];
      body += '<tr><td><button type="button" class="sh-tbl-nm" data-slgoto="all" data-sector="' + esc(k) + '">' +
        sectorIcon(k) + ' <b>' + esc(sectorLabel(k)) + '</b></button></td>' +
        '<td>' + cnt(r.n) + '</td>' +
        '<td><button type="button" class="sh-tbl-n" data-slgoto="sale" data-sector="' + esc(k) + '">' + cnt(r.sale) + '</button></td>' +
        '<td><button type="button" class="sh-tbl-n" data-slgoto="lease" data-sector="' + esc(k) + '">' + cnt(r.lease) + '</button></td>' +
        '<td><button type="button" class="sh-tbl-n" data-slgoto="dev" data-sector="' + esc(k) + '">' + cnt(r.dev) + '</button></td>' +
        '<td><button type="button" class="sh-tbl-n" data-slgoto="oper" data-sector="' + esc(k) + '">' + cnt(r.oper) + '</button></td>' +
        years.map(function (y) {
          var c = r.yy[y] || 0;
          var on = (y === pick && cellSector === k);
          return '<td><button type="button" class="sh-tbl-n' + (c ? ' hot' : '') + (on ? ' on' : '') + '" data-pipe-cell="' + esc(k) + '|' + y + '"' +
            ' title="' + esc(sectorLabel(k) + ' · ' + yearTitle(y)) + ' 목록 보기">' + cnt(c) + '</button></td>';
        }).join('') + '</tr>';
    });
    /* 합계 줄 */
    body += '<tr class="pipe-total"><td><b>전체</b></td><td>' + cnt(all.length) + '</td>' +
      '<td>' + cnt(all.filter(hasSale).length) + '</td><td>' + cnt(all.filter(hasLease).length) + '</td>' +
      '<td>' + cnt(all.filter(function (a) { return catOf(a) === 'dev'; }).length) + '</td>' +
      '<td>' + cnt(all.filter(function (a) { return catOf(a) === 'oper'; }).length) + '</td>' +
      years.map(function (y) {
        return '<td><b>' + cnt(cntYear(y, 'ALL')) + '</b></td>';
      }).join('') + '</tr>';
    body += '</tbody></table></div>';

    /* 아래 목록 — 선택한 섹터×연도의 정확한 목록 */
    var listItems = all.filter(function (a) { return (cellSector === 'ALL' || a.sector === cellSector) && inYearBucket(a, pick); });
    listItems.sort(function (a, b) { return String(a.sector).localeCompare(String(b.sector)) || String(a.name).localeCompare(String(b.name), 'ko'); });
    var secTxt = (cellSector === 'ALL') ? '전체 섹터' : (sectorIcon(cellSector) + ' ' + sectorLabel(cellSector));
    body += '<div id="pipeList" class="pipe-list-anchor">' +
      '<div class="sh-tools-line"><h3 class="sh-h3" style="margin:0">📅 ' + esc(yearTitle(pick)) + ' · ' + esc(secTxt) + ' <span class="sh-h3s">' + cnt(listItems.length) + '건</span></h3>' +
      (cellSector !== 'ALL' ? '<button type="button" class="sh-mini" data-pipe-cell="ALL|' + pick + '">✕ 전체 섹터로</button>' : '') +
      '<span class="sh-sub2">표에서 다른 연도·섹터 숫자를 누르면 이 목록이 바뀝니다</span></div>';
    body += groupSection('pipe-list', listItems, {
      title: '📅 ' + yearTitle(pick) + ' · ' + esc(secTxt) + ' 물건',
      hint: pick <= nowY ? '상태가 진행중·종결인 물건 (예정 아님)' : (pick + '년으로 일정·만기가 기재된 물건'),
      empty: pick <= nowY ? '진행중·종결 물건이 없습니다.' : ('일정에 <b>' + pick + '</b>이 적힌 물건이 아직 없습니다.'),
      extra: function (a) {
        var m = String(a.maturity_schedule || '').trim() || supMat(a.id) || '';
        return '<span class="shr-when">' + esc((m || String(a.status || '')).slice(0, 34)) + '</span>';
      }
    });
    body += '</div>';

    return pageHead('📅 연도별 딜현황·예정',
      (topScope() ? '상단 섹터: ' + sectorLabel(topScope()) + ' · ' : '') +
      '2026년 진행중·종결 → 2027년부터 예정 · 표의 섹터×연도 숫자를 누르면 아래 목록이 그 건수 그대로 필터됩니다', '') + body;
  }

  /* 8-3. 매도인 — 보유(운용) 리스트
     🏦 운용사 / 🏢 매도인(소유주) / ⚪ 소유주 미기재 3섹션 · 카드를 누르면 그 아래로 물건이 쭉 펼쳐집니다 (2026-12-08)
     2026-12-09 — ① 회사명 검색(부분일치) ② 카드 안 섹터 버튼 → 그 섹터 물건만 ③ 카드·행에서 RFP 발주 연결 */
  var OWNER = { open: {}, all: false, more: {}, q: '', sec: {} };
  /* 이름 기준 자동 분류입니다 — 시트에 owner_type 컬럼이 없어 루카운트가 생길 수 있습니다. */
  var AMC_NAME_RE = /(자산운용|투자운용|자산관리|AMC|리츠|REIT|코람코|이지스|라살|마스턴|젠스턴|캡스톤|캑스톤|멀티에셋|스톤브릿지|SRA)/i;
  var NO_OWNER = '(소유주 미기재)';
  function ownerKind(name) {
    if (!name || name === NO_OWNER) return 'none';
    return AMC_NAME_RE.test(name) ? 'amc' : 'seller';
  }
  /* 섹터 키 — 섹터 값이 비어 있는 물건은 '기타' 한 칸으로 묶습니다 */
  function ownerSecKey(a) { var k = String((a && a.sector) || '').trim(); return k || 'etc'; }
  function ownerSecLabel(k) { return k === 'etc' ? '기타' : sectorLabel(k); }
  function ownerSecIcon(k) { return k === 'etc' ? '🏷️' : sectorIcon(k); }
  function ownerSecColor(k) { return k === 'etc' ? '#94a3b8' : sectorColor(k); }
  /* 회사명 검색 — 대소문자·공백 무시 부분일치 */
  function owNorm(s) { return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ''); }
  function ownerHits(names, q) {
    var n = owNorm(q);
    if (!n) return [];
    return names.filter(function (o) { return owNorm(o).indexOf(n) >= 0; });
  }
  function ownerCard(o, g, opts) {
    opts = opts || {};
    var open = !!OWNER.open[o] || OWNER.all || !!opts.force;
    var sel = OWNER.sec[o] || '';
    var secKeys = Object.keys(g.sectors).sort(function (a, b) { return g.sectors[b] - g.sectors[a]; });
    var items = sel ? g.items.filter(function (a) { return ownerSecKey(a) === sel; }) : g.items;
    var base = opts.force ? 30 : 10;
    var lim = OWNER.all ? items.length : (OWNER.more[o] || base);
    var shown = Math.min(lim, items.length);
    var h = '<div class="sh-owner' + (open ? ' is-open' : '') + '" data-owner-card="' + esc(o) + '">' +
      '<button type="button" class="so-top so-toggle" data-owner="' + esc(o) + '" aria-expanded="' + open + '">' +
      '<span class="so-chev">' + (open ? '▾' : '▸') + '</span><b>' + esc(o) + '</b>' +
      '<span class="so-n">' + cnt(g.n) + '건</span></button>' +
      '<div class="so-badges">' +
      (g.sale ? '<span class="sh-chip">🏷️ 매각중 ' + cnt(g.sale) + '</span>' : '') +
      (g.lease ? '<span class="sh-chip">🔑 임대중 ' + cnt(g.lease) + '</span>' : '') +
      (g.planned ? '<span class="sh-chip">📅 진행·예정 ' + cnt(g.planned) + '</span>' : '') +
      '<button type="button" class="sh-mini so-rfp" data-owrfp-pick="' + esc(o) + '" title="이 회사 물건 중 하나를 골라 RFP 발주 화면으로 넘어갑니다">📑 RFP 발주</button></div>' +
      '<div class="so-secs">' + secKeys.map(function (k) {
        var on2 = sel === k;
        return '<button type="button" class="so-sec' + (on2 ? ' on' : '') + '" data-owsec-owner="' + esc(o) + '" data-owsec="' + esc(k) + '"' +
          ' aria-pressed="' + (on2 ? 'true' : 'false') + '"><i style="background:' + ownerSecColor(k) + '"></i>' +
          ownerSecIcon(k) + ' ' + esc(ownerSecLabel(k)) + ' <b>' + cnt(g.sectors[k]) + '</b></button>';
      }).join('') + '</div>';
    if (!open) return h + '</div>';
    if (sel) {
      h += '<div class="so-secbar"><span>' + ownerSecIcon(sel) + ' <b>' + esc(ownerSecLabel(sel)) + '</b> ' + cnt(items.length) + '건만 표시 중</span>' +
        '<button type="button" class="sh-mini" data-owsec-clear="' + esc(o) + '">✕ 전체 섹터</button></div>';
    }
    h += '<div class="sh-list so-rows">' + items.slice(0, shown).map(function (a) { return assetRow(a); }).join('') + '</div>';
    if (shown < items.length) {
      h += '<button type="button" class="sh-btn sh-more" data-owner-more="' + esc(o) + '">더 보기 +' + Math.min(20, items.length - shown) + ' <span class="sh-sub2">(' + cnt(shown) + '/' + cnt(items.length) + ')</span></button>';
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
      var sk = ownerSecKey(a);
      g.sectors[sk] = (g.sectors[sk] || 0) + 1;
      g.items.push(a);
    });
    var names = Object.keys(by);
    var amc = names.filter(function (o) { return ownerKind(o) === 'amc'; }).sort(function (a, b) { return by[b].n - by[a].n; });
    var seller = names.filter(function (o) { return ownerKind(o) === 'seller'; }).sort(function (a, b) { return by[b].n - by[a].n; });
    var none = names.filter(function (o) { return ownerKind(o) === 'none'; });
    var countOf = function (list) { return list.reduce(function (s, o) { return s + by[o].n; }, 0); };
    /* 회사명 검색 (2026-12-09) — 일치하는 회사만 위에 따로, 아래 전체 리스트는 그대로 */
    var q = OWNER.q || '';
    var hits = ownerHits(names, q).sort(function (a, b) { return by[b].n - by[a].n; });
    var hitCount = countOf(hits);

    var body = '<div class="sh-kpis">' +
      kpiCard('🏦 운용사', cnt(amc.length) + '곳', cnt(countOf(amc)) + '건 보유·운용') +
      kpiCard('🏢 매도인(소유주)', cnt(seller.length) + '곳', cnt(countOf(seller)) + '건 보유') +
      kpiCard('물건', cnt(all.length) + '건', '현재 모드 기준') +
      kpiCard('매각·임대 진행', cnt(all.filter(function (a) { return tradeStates(a).length; }).length) + '건', '매각중·임대중') +
      '</div>' +
      '<div class="sh-note"><b>운용사·리츠</b>는 이름 기준으로 자동 분류합니다(이지스·라살·마스턴·코람코·젠스턴·캡스톤자산운용, ㈜…리츠 등). 나머지는 <b>매도인(소유주)</b>으로, 이름이 비면 맨 아래 <b>미기재</b>로 묶습니다. 시트에 소유 유형(owner_type) 컬럼이 없어 루카운트 오분류가 있을 수 있습니다 — 컬럼이 생기면 이 화면에서 정확도를 바로 보정합니다.<br>' +
        '<b>회사명을 쓰면</b> 그 회사 카드가 위에 올라오고, 카드 안 <b>섹터 버튼</b>을 누르면 그 섹터 물건만 남습니다. 물건을 누르면 스펙·상태·일정과 함께 <b>임차인 현황(렌트롤)</b>이 그 자리에서 열리고, 여기서 <b>📑 RFP 발주</b>로 바로 넘어갑니다. 렌트롤은 RFP 발주 관리에서 올린 자료만 씁니다.</div>';

    body += '<div class="sh-tools-line ow-search">' +
      '<input id="owq" type="search" class="ow-q" autocomplete="off" spellcheck="false" value="' + esc(q) + '"' +
      ' placeholder="회사·운용사 이름으로 찾기 (예: 이지스자산운용)" aria-label="회사·운용사 이름으로 찾기">' +
      (q ? '<button type="button" class="sh-mini" data-owclear="1">지우기 ✕</button>' : '') +
      '<span class="sh-sub2">' + (q ? ('“' + esc(q) + '” — ' + cnt(hits.length) + '곳 · ' + cnt(hitCount) + '건') :
        '이름 일부만 써도 됩니다 · 회사를 누르면 물건이 펼쳐지고, 섹터를 누르면 그 섹터만 남습니다') + '</span></div>';
    if (q) {
      body += '<section class="sh-grp ow-hit"><div class="sh-grp-head"><h3 class="sh-h3">🔎 회사 검색 결과' +
        ' <span class="sh-h3s">' + cnt(hits.length) + '곳 · ' + cnt(hitCount) + '건</span>' +
        '<span class="sh-h3h">섹터를 누르면 그 섹터 물건만, 물건을 누르면 임대차 현황까지 그 자리에서</span></h3></div>' +
        (hits.length
          ? '<div class="sh-list">' + hits.map(function (o) { return ownerCard(o, by[o], { force: true }); }).join('') + '</div>'
          : '<div class="sh-empty">이름에 “' + esc(q) + '” 가 들어간 회사·운용사가 없습니다 — 아래 전체 리스트에서 직접 찾아보세요.</div>') +
        '</section>';
      body += '<h3 class="sh-h3">전체 리스트 <span class="sh-h3s">검색어와 상관없이 그대로</span></h3>';
    }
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

  /* 8-6. 🤝 파트너 매칭 — 쌍방(요청/제공) 등록 + 자동 매칭 (2026-12-10)
     · 데이터·매칭 엔진은 partners-data.js, 화면·마법사는 partners-ui.js (window.NAI_PARTNER_UI)
     · 수요자 '요청'과 공급자 '제공'을 각각 올리고 서비스·지역·규모·검증 조건으로 자동 매칭
     · 연락처는 연결 '성립' 후 두 당사자에게만 — 목록·공개 화면에는 넣지 않습니다. */
  var PH = { sel: '' };   /* 선택된 축 key — 빈 값이면 6개 축 첫 화면 */
  function viewPartners() {
    if (window.NAI_PARTNER_UI) { try { return window.NAI_PARTNER_UI.view(PH.sel || ''); } catch (e) { /* noop */ } }
    return pageHead('🤝 파트너 매칭', '쌍방 등록 · 자동 매칭', '') +
      emptyBox('파트너 매칭 화면을 불러오지 못했습니다. 새로고침해 주세요.');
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

  /* 8-9. 딜룸 — 진행 딜 (관리자 탭 매각·임대 딜과 같은 레코드, 외부 홍보 풀 없음) */
  function viewDealroomNai() {
    var base = ((st() && st().base) || []);
    var all = base.filter(function (a) { return isNai(a); });
    var live = all.filter(function (a) { return tradeStates(a).length > 0; });
    var sale = live.filter(function (a) { return tradeStates(a).indexOf('sale') >= 0; });
    var lease = live.filter(function (a) { return tradeStates(a).indexOf('lease') >= 0; });
    var body = '<div class="sh-note">매각·임대 딜 <b>진행 중인 딜</b>은 <b>관리자 › 매각 딜 · 임대 딜</b>에서 관리하고, 같은 레코드를 여기 딜룸에도 보여 줍니다(단일 소스). <b>외부 홍보용으로 따로 풀지 않습니다</b> — 이 화면은 딜룸 권한자만 봅니다.</div>';
    body += '<div class="sh-kpis">' + kpiCard('진행 딜', cnt(live.length) + '건', '매각중·임대중') +
      kpiCard('매각', cnt(sale.length) + '건', '🏷️') +
      kpiCard('임대', cnt(lease.length) + '건', '🔑') + '</div>';
    if (!live.length) return pageHead('🏷️ 자문사 딜룸 · 진행 딜', '관리자 탭 매각·임대 딜과 연동', '') + body + emptyBox('진행 중인 매각·임대 딜이 없습니다.');
    body += '<div class="sh-list">';
    live.slice(0, 80).forEach(function (a) {
      var ts = tradeStates(a);
      body += assetRow(a, ts.indexOf('sale') >= 0 ? '<span class="sh-chip">🏷️ 매각중</span>' : '<span class="sh-chip">🔑 임대중</span>');
    });
    body += '</div>';
    return pageHead('🏷️ 자문사 딜룸 · 진행 딜', '관리자 탭 매각·임대 딜과 연동 (외부 홍보 없음)', '') + body;
  }

  /* ─────────── 8-10. 물건분석 — 시장분석·사례 (섹터 대시보드) ─────────── */
  /* ==== MK-MODULE:BEGIN ====
     이 구간이 시장분석 화면의 원본(단일 소스)입니다.
     CM(rnjswnsdh-lab/jk-capital-market)은 scripts/sync_from_dealbridge.sh 로 이 구간+MK-CSS 구간+market_dash_2026q3.js 를
     그대로 옮겨 씁니다. 여기를 고치면 CM도 같은 스크립트 한 번으로 같은 화면이 됩니다.
     사용하는 바깥 함수는 esc()·pageHead() 둘뿐이고, 모듈 빌더가 그 둘을 대체 구현으로 채웁니다. */
  var MK_COLORS = ['#0f4c81', '#0e9f6e', '#c2410c', '#7c3aed', '#0891b2', '#be123c'];
  var MK_SECTOR_ORDER = ['office', 'logistics', 'hotel', 'retail', 'dc', 'golf'];

  function mkD() { return window.OAAB_MKT_DASH || { sectors: {} }; }
  function mkEsc(v) { return esc(v == null ? '' : String(v)); }
  function mkNum(v, d) {
    if (v === null || v === undefined || v === '') return '';
    var n = Number(v);
    if (!isFinite(n)) return String(v);
    var f = Math.pow(10, d == null ? 1 : d);
    var r = Math.round(n * f) / f;
    return String(r).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function mkEmpty(txt) { return '<span class="mk-na">' + mkEsc(txt || '미공개') + '</span>'; }
  function mkVal(v, empty) {
    return (v !== null && v !== undefined && String(v) !== '') ? mkEsc(v) : mkEmpty(empty || '미공개');
  }
  function mkPct(v, empty) {
    return (v === null || v === undefined || v === '') ? mkEmpty(empty || '미공개') : mkNum(v, 2) + '%';
  }
  function mkBuyer(c) {
    if (c.buyer) return mkEsc(c.buyer);
    return (c.status && c.status !== '거래종결') ? '<span class="mk-na">진행·예정(미정)</span>' : mkEmpty('미공개');
  }

  function mkLatest(list) {
    for (var i = list.length - 1; i >= 0; i--) { if (list[i] !== null && list[i] !== undefined) return list[i]; }
    return null;
  }

  function mkChart(se, sec) {
    var labels = se.labels || [], vals = se.values || [];
    var all = [];
    vals.forEach(function (arr) { (arr || []).forEach(function (v) { if (typeof v === 'number' && isFinite(v)) all.push(v); }); });
    if (!all.length) return '<div class="mk-chart-empty">시계열 값이 없습니다.</div>';
    var min = Math.min.apply(null, all), max = Math.max.apply(null, all);
    if (min === max) { min = min - 1; max = max + 1; }
    var span = max - min;
    var n = labels.length;
    function X(i) { return n <= 1 ? 0 : 100 * i / (n - 1); }
    function Y(v) { return 100 * (1 - (v - min) / span); }
    var g = '';
    for (var k = 0; k <= 4; k++) {
      var yv = 100 * k / 4;
      g += '<line x1="0" x2="100" y1="' + yv.toFixed(2) + '" y2="' + yv.toFixed(2) + '" vector-effect="non-scaling-stroke" class="mk-grid"/>';
    }
    var lines = '';
    vals.forEach(function (arr, si) {
      var color = MK_COLORS[si % MK_COLORS.length];
      var seg = [], segs = [];
      (arr || []).forEach(function (v, i) {
        if (typeof v === 'number' && isFinite(v)) seg.push(X(i).toFixed(2) + ',' + Y(v).toFixed(2));
        else { if (seg.length) segs.push(seg); seg = []; }
      });
      if (seg.length) segs.push(seg);
      segs.forEach(function (sg) {
        if (sg.length === 1) {
          var p = sg[0].split(',');
          lines += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.4" fill="' + color + '" vector-effect="non-scaling-stroke"/>';
        } else {
          lines += '<polyline points="' + sg.join(' ') + '" fill="none" stroke="' + color + '" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>';
        }
      });
    });
    var names = se.keys || sec.regions || [];
    var legend = vals.map(function (arr, si) {
      var nm = names[si] || ('계열 ' + (si + 1));
      var lastIdx = -1;
      (arr || []).forEach(function (v, i) { if (typeof v === 'number' && isFinite(v)) lastIdx = i; });
      var lv = lastIdx >= 0 ? mkNum(arr[lastIdx], 1) : '-';
      return '<span class="mk-lg"><i style="background:' + MK_COLORS[si % MK_COLORS.length] + '"></i>' + mkEsc(nm) +
        ' <b>' + lv + '</b></span>';
    }).join('');
    var tick = Math.max(1, Math.ceil(n / 5));
    var xs = '';
    for (var i = 0; i < n; i += tick) xs += '<span>' + mkEsc(labels[i]) + '</span>';
    if ((n - 1) % tick !== 0) xs += '<span>' + mkEsc(labels[n - 1]) + '</span>';
    return '<div class="mk-chart-head"><b>' + mkEsc(se.label) + '</b><span class="mk-unit">' + mkEsc(se.unit) + '</span>' +
      '<span class="mk-badge">' + mkEsc(se.grade) + '</span></div>' +
      '<div class="mk-legend">' + legend + '</div>' +
      '<div class="mk-chart-wrap"><div class="mk-ylab"><span>' + mkNum(max, 1) + '</span><span>' + mkNum(min, 1) + '</span></div>' +
      '<svg viewBox="0 0 100 100" preserveAspectRatio="none" class="mk-chart">' + g + lines + '</svg></div>' +
      '<div class="mk-xaxis">' + xs + '</div>' +
      '<div class="mk-range">범위 ' + mkNum(min, 1) + ' ~ ' + mkNum(max, 1) + mkEsc(se.unitShort ? ' ' + se.unitShort : '') +
      ' · 기준일 ' + mkEsc(se.asOf) + '</div>' +
      '<div class="mk-src">출처: ' + mkEsc(se.src) + (se.note ? ' · ' + mkEsc(se.note) : '') + '</div>';
  }

  function mkSeriesGrid(sec) {
    var s = sec.series || [];
    if (!s.length) {
      return '<div class="mk-note-box">' + mkEsc(sec.note || '이 섹터의 시장 시계열 자료는 아직 확보하지 못했습니다.') + '</div>';
    }
    return '<div class="mk-charts">' + s.map(function (se) { return '<div class="mk-chart-card">' + mkChart(se, sec) + '</div>'; }).join('') + '</div>' +
      (sec.note ? '<div class="mk-note-box">' + mkEsc(sec.note) + '</div>' : '');
  }

  function mkSortComps(list) {
    return (list || []).slice().sort(function (a, b) {
      var da = String(a.date || ''), db = String(b.date || '');
      return db.localeCompare(da);
    });
  }

  function mkCompDetail(c) {
    var note = [c.note, c.extra].filter(function (x) { return x; }).join(' · ');
    return '<div class="mk-detail">' +
      '<div class="mk-dl"><b>자산</b><span>' + mkEsc(c.name) + '</span></div>' +
      '<div class="mk-dl"><b>소재지</b><span>' + mkEsc(c.addr || c.sub || '-') + '</span></div>' +
      '<div class="mk-dl"><b>준공</b><span>' + mkEsc(c.built || '미확인') + '</span></div>' +
      '<div class="mk-dl"><b>연면적</b><span>' + (c.py ? mkNum(c.py, 1) + '평' : '미공개') + '</span></div>' +
      '<div class="mk-dl"><b>매매가</b><span>' + (c.price ? mkNum(c.price, 1) + '억원' : '미공개') + '</span></div>' +
      '<div class="mk-dl"><b>평당가</b><span>' + (c.ppp ? mkNum(c.ppp, 0) + '만원/평' : '계산 불가(면적·가격 중 미공개)') + '</span></div>' +
      '<div class="mk-dl"><b>계약·잔금</b><span>' + mkEsc(c.date || '미확인') + '</span></div>' +
      '<div class="mk-dl"><b>매도인</b><span>' + mkVal(c.seller) + '</span></div>' +
      '<div class="mk-dl"><b>매수인</b><span>' + mkBuyer(c) + '</span></div>' +
      '<div class="mk-dl"><b>매수자 유형</b><span>' + mkVal(c.buyerType) + '</span></div>' +
      '<div class="mk-dl"><b>매각 구조</b><span>' + mkVal(c.structure) + '</span></div>' +
      '<div class="mk-dl"><b>임차인</b><span>' + mkVal(c.tenant) + '</span></div>' +
      '<div class="mk-dl"><b>임대료</b><span>' + mkVal(c.rent) + '</span></div>' +
      '<div class="mk-dl"><b>관리비</b><span>' + mkVal(c.opex) + '</span></div>' +
      '<div class="mk-dl"><b>NOC(임대료+관리비)</b><span>' + mkVal(c.noc) + '</span></div>' +
      '<div class="mk-dl"><b>보증금</b><span>' + mkVal(c.deposit) + '</span></div>' +
      '<div class="mk-dl"><b>렌트프리</b><span>' + mkVal(c.rentFree) + '</span></div>' +
      '<div class="mk-dl"><b>Cap rate</b><span>' + mkPct(c.cap) + (c.capStab != null ? ' (안정화 ' + mkNum(c.capStab, 2) + '%)' : '') + '</span></div>' +
      '<div class="mk-dl"><b>대출금리</b><span>' + mkPct(c.loanRate) + '</span></div>' +
      (note ? '<div class="mk-dl wide"><b>비고</b><span>' + mkEsc(note) + '</span></div>' : '') +
      '<div class="mk-dl wide"><b>출처·등급</b><span>' + mkEsc(c.src) + (c.grade ? ' · ' + mkEsc(c.grade) : '') + (c.url ? ' · <a href="' + mkEsc(c.url) + '" target="_blank" rel="noopener">기사</a>' : '') + '</span></div>' +
      '</div>';
  }

  function mkCompCells(c, skipGrade) {
    return '<span class="mk-name">' + mkEsc(c.name) + '</span>' +
      '<span>' + mkEsc(c.sub || c.addr || '-') + '</span>' +
      '<span>' + mkEsc(c.built || '미확인') + '</span>' +
      '<span>' + (c.sqm ? mkNum(c.sqm, 0) : mkEmpty('미공개')) + '</span>' +
      '<span>' + (c.py ? mkNum(c.py, 1) : mkEmpty('미공개')) + '</span>' +
      '<span>' + (c.price ? mkNum(c.price, 1) : mkEmpty('미공개')) + '</span>' +
      '<span>' + (c.ppp ? mkNum(c.ppp, 0) : mkEmpty('계산 불가')) + '</span>' +
      '<span>' + mkEsc(c.date || '미확인') + '</span>' +
      '<span class="mk-st">' + mkEsc(c.status) + '</span>' +
      '<span title="' + mkEsc(c.seller || '') + '">' + mkVal(c.seller) + '</span>' +
      '<span title="' + mkEsc(c.buyer || '') + '">' + mkBuyer(c) + '</span>' +
      '<span title="' + mkEsc(c.noc || '') + '">' + mkVal(c.noc) + '</span>' +
      '<span>' + mkPct(c.cap) + '</span>' +
      (skipGrade ? '' : '<span class="mk-gd">' + mkEsc(c.grade || '-') + '</span>');
  }

  function mkCompsTable(sec) {
    var rows = mkSortComps(sec.comps);
    if (!rows.length) return '<div class="mk-note-box">등록된 사례가 없습니다.</div>';
    var head = ['자산명', '소재지', '준공', '연면적(㎡)', '연면적(평)', '매매가(억)', '평당(만원)', '계약시점', '상태',
      '매도인', '매수인', 'NOC(원/평·월)', 'Cap(%)', '출처·등급'];
    var h = '<div class="mk-table"><div class="mk-hrow mk-g14">' + head.map(function (x) { return '<span>' + mkEsc(x) + '</span>'; }).join('') + '</div>';
    rows.forEach(function (c) {
      h += '<details class="mk-row"><summary class="mk-rrow mk-g14">' + mkCompCells(c) + '</summary>' + mkCompDetail(c) + '</details>';
    });
    h += '</div>';
    return h;
  }

  /* 전체 탭 — 섹터를 가리지 않고 모든 거래사례를 한 표에 모읍니다. */
  function mkAllCompsTable(secs) {
    var all = [];
    MK_SECTOR_ORDER.forEach(function (k) {
      var s = secs[k] || {};
      (s.comps || []).forEach(function (c) { all.push({ c: c, sec: (s.icon || '•') + ' ' + (s.label || k) }); });
    });
    all.sort(function (a, b) { return String(b.c.date || '').localeCompare(String(a.c.date || '')); });
    if (!all.length) return '<div class="mk-note-box">등록된 사례가 없습니다.</div>';
    var head = ['섹터', '자산명', '소재지', '준공', '연면적(㎡)', '연면적(평)', '매매가(억)', '평당(만원)', '계약시점', '상태',
      '매도인', '매수인', 'NOC(원/평·월)', 'Cap(%)'];
    var h = '<div class="mk-table"><div class="mk-hrow mk-g14 mk-gall">' + head.map(function (x) { return '<span>' + mkEsc(x) + '</span>'; }).join('') + '</div>';
    all.forEach(function (o) {
      h += '<div class="mk-row mk-arow mk-g14 mk-gall"><span class="mk-sec">' + mkEsc(o.sec) + '</span>' + mkCompCells(o.c, true) + '</div>';
    });
    h += '</div>';
    return h;
  }

  function mkSectorSummary(sec) {
    var out = [];
    (sec.series || []).forEach(function (se) {
      var arrs = se.values || [];
      var arr = arrs.length ? (arrs[0] || []) : [];
      var last = null, lastLabel = '';
      for (var i = arr.length - 1; i >= 0; i--) {
        if (typeof arr[i] === 'number' && isFinite(arr[i])) { last = arr[i]; lastLabel = (se.labels || [])[i] || ''; break; }
      }
      var basis = (se.keys && se.keys[0]) ? se.keys[0] : '';
      out.push('<div class="mk-kpi"><span class="k">' + mkEsc(se.label) + (basis ? ' · ' + mkEsc(basis) : '') + '</span><b>' +
        (last === null ? '-' : mkNum(last, 1)) + '<small>' + mkEsc(se.unitShort || '') + '</small></b>' +
        '<span class="d">' + mkEsc(lastLabel) + '</span></div>');
    });
    return out.join('');
  }

  function viewMarket() {
    var R = window.OAAB_MARKET_REPORT_2026Q3 || {};
    var D = mkD();
    var secs = D.sectors || {};
    var meta = D.meta || R.meta || {};
    var count = {};
    MK_SECTOR_ORDER.forEach(function (k) { count[k] = ((secs[k] || {}).comps || []).length; });
    var totalComps = MK_SECTOR_ORDER.reduce(function (a, k) { return a + count[k]; }, 0);

    var body = '<div class="sh-tools-line"><button type="button" class="sh-btn primary" data-go="report">📊 2026 3Q 통합 마켓 리포트 열기</button>' +
      '<span class="sh-sub2">데이터 기준일 ' + mkEsc(meta.asOf || '-') + ' · 사례 <b>' + mkNum(totalComps, 0) + '건</b> (' +
      MK_SECTOR_ORDER.map(function (k) { return mkEsc((secs[k] || {}).label || k) + ' ' + mkNum(count[k], 0) + '건'; }).join(' · ') + ')</span></div>';

    if (R.headline && R.headline.length) {
      body += '<ul class="sh-headlines">' + R.headline.slice(0, 4).map(function (h) { return '<li>' + mkEsc(h) + '</li>'; }).join('') + '</ul>';
    }

    /* 섹터 탭 — 라디오 입력 + 라벨 + 패널 (자바스크립트 없이 동작) */
    var tabs = [['all', '전체', '📈']].concat(MK_SECTOR_ORDER.map(function (k) {
      var s = secs[k] || {};
      return [k, s.label || k, s.icon || '•'];
    }));
    var radios = tabs.map(function (t, i) {
      return '<input type="radio" name="mkTab" id="mkTab-' + t[0] + '"' + (i === 0 ? ' checked' : '') + '>';
    }).join('');
    var labels = tabs.map(function (t) {
      return '<label for="mkTab-' + t[0] + '">' + t[2] + ' ' + mkEsc(t[1]) +
        '<small>' + (t[0] === 'all' ? mkNum(totalComps, 0) : mkNum(count[t[0]], 0)) + '</small></label>';
    }).join('');

    var panels = '<div class="mk-panel" data-mk="all">' + mkAllPanel(secs, count) + '</div>';
    MK_SECTOR_ORDER.forEach(function (k) {
      var s = secs[k] || {};
      panels += '<div class="mk-panel" data-mk="' + k + '">' +
        '<div class="sh-kpis mk-kpis">' + mkSectorSummary(s) + '</div>' +
        '<h3 class="sh-h3">시장 추이</h3>' + mkSeriesGrid(s) +
        '<h3 class="sh-h3">거래사례 <span class="mk-cnt">' + mkNum((s.comps || []).length, 0) + '건</span>' +
        ' <span class="mk-cnt">— 전체 ' + mkNum(totalComps, 0) + '건 중</span></h3>' +
        mkCompsTable(s) +
        '<div class="mk-caution">행을 누르면 상세가 펼쳐집니다. 매도인·매수인·Cap rate·임대료·NOC·렌트프리·대출금리는 공개 보도와 공개된 시장 자료에서 확인된 값을 그대로 표시합니다. 값이 없는 칸은 <b>미공개</b>이며 추정으로 채우지 않았습니다.</div>' +
        '</div>';
    });

    body += '<div class="mk-tabs">' + radios + '<div class="mk-tabbar">' + labels + '</div><div class="mk-panels">' + panels + '</div></div>';
    return pageHead('📈 물건분석 · 시장분석·사례', '섹터별 시장 추이와 거래사례 — 오피스·물류·호텔·리테일·DC·골프', '') + body;
  }

  function mkAllPanel(secs, count) {
    var D = mkD();
    var cards = MK_SECTOR_ORDER.map(function (k) {
      var s = secs[k] || {};
      return '<div class="mk-sum"><div class="mk-sum-top"><span>' + (s.icon || '•') + '</span><b>' + mkEsc(s.label || k) + '</b>' +
        '<em>' + mkNum((s.comps || []).length, 0) + '건</em></div>' +
        '<div class="mk-sum-body">' + (mkSectorSummary(s) || '<span class="mk-na">시장 시계열 미확보</span>') + '</div>' +
        '<div class="mk-sum-src">' + ((s.series || []).length ? '시계열 ' + (s.series || []).length + '종' : '시계열 없음') +
        ' · ' + ((s.comps || []).length ? '사례 ' + (s.comps || []).length + '건' : '사례 없음') + '</div></div>';
    }).join('');

    var cover = [
      ['오피스', '5종(공실률·임대료·관리비·Cap·거래규모)', (count.office || 0) + '건', '딜브릿지 리서치 시장 집계·거래사례', '시장 집계 확보'],
      ['물류센터', '4종(임대료·공실률·관리비·Cap)', (count.logistics || 0) + '건', 'Rsquare 물류 DB 25.4Q + 공개 보도', '시장 집계 확보'],
      ['호텔', '6종(서울 OCC·ADR·RevPAR — 2025 CoStar·CBRE / 2015~2024 한국호텔업협회)', (count.hotel || 0) + '건', 'CBRE 호텔 리포트 · 한국호텔업협회 + 공개 보도', '거래사례는 공개 보도'],
      ['리테일', '1종(일반상가 공실률 2026 1~3Q)', (count.retail || 0) + '건', '한국부동산원 3Q 임대동향 + 공개 보도', '공실률·임대지수 확보 · Cap 시계열 원본 미확보'],
      ['데이터센터', '1종(수도권 상면임대료 2019·2025)', (count.dc || 0) + '건', 'CBRE Research + 공개 보도', 'Cap·임대료 리서치값(보도)'],
      ['골프장', '1종(내장객 2022~2025)', (count.golf || 0) + '건', '한국골프장경영협회 + 공개 보도', '가격은 우협가·보도 기준']
    ];
    var rows = cover.map(function (r) {
      return '<tr><td><b>' + mkEsc(r[0]) + '</b></td><td>' + mkEsc(r[1]) + '</td><td>' + mkEsc(r[2]) + '</td><td>' + mkEsc(r[3]) + '</td><td>' + mkEsc(r[4]) + '</td></tr>';
    }).join('');

    var totalComps = MK_SECTOR_ORDER.reduce(function (a, k) { return a + (count[k] || 0); }, 0);
    var mix = MK_SECTOR_ORDER.map(function (k) { return mkEsc((secs[k] || {}).label || k) + ' ' + mkNum(count[k] || 0, 0) + '건'; }).join(' · ');
    return '<div class="mk-sums">' + cards + '</div>' +
      '<h3 class="sh-h3">전체 거래사례 <span class="mk-cnt">' + mkNum(totalComps, 0) + '건</span> <span class="mk-cnt">— ' + mix + '</span></h3>' +
      mkAllCompsTable(secs) +
      '<h3 class="sh-h3">자료 커버리지</h3><div class="sh-table-wrap"><table class="sh-table"><thead><tr>' +
      '<th>섹터</th><th>시계열 지표</th><th>사례</th><th>출처</th><th>비고</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="mk-caution">공실률·임대료·Cap·거래량 같은 <b>시장 집계값은 공개</b>입니다. 개별 딜의 매도인·매수인·Cap·임대료·NOC·렌트프리·대출금리는 공개 보도와 공개된 시장 자료에서 확인된 값을 그대로 표시하며, 확인되지 않은 칸은 <b>미공개</b>로 두었습니다(추정으로 채우지 않음). 미공표 분기는 빈 칸으로 두었습니다.</div>';
  }
  /* ==== MK-MODULE:END ==== */

  /* ─────────── 파트너 매칭 요청 (물건 상세 → 종류 선택 → 자동 채움) ─────────── */
  /* 2026-12-08 — 저장은 partners-data.js 의 NAI_PARTNERS.store 로 옮겼습니다.
     (localStorage + 서버 ?type=partner_requests 어댑터 · v1 기록은 자동 이관 · 스펙 docs/파트너_매칭_서버_패치.md) */
  var PREQ_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':partner-req:v1';   /* v1 이관용 — 새 저장은 store */
  function partnerReqs(cat) {
    var P = window.NAI_PARTNERS;
    if (P && P.store) { try { return P.store.list(cat || ''); } catch (e) { /* noop */ } }
    var arr = [];
    try { var v = JSON.parse(localStorage.getItem(PREQ_KEY) || '[]'); arr = Array.isArray(v) ? v : []; } catch (e2) { arr = []; }
    return cat ? arr.filter(function (r) { return (r.cat || 'etc') === cat; }) : arr;
  }
  function savePartnerReq(rec) {
    var P = window.NAI_PARTNERS;
    if (P && P.store) { try { return P.store.add(rec); } catch (e) { /* noop */ } }
    var l = partnerReqs();
    l.unshift(rec);
    try { localStorage.setItem(PREQ_KEY, JSON.stringify(l.slice(0, 40))); } catch (e2) { /* noop */ }
    return rec;
  }
  function assetById(id) {
    var s = st();
    if (!s) return null;
    if (s.index && s.index[id]) return s.index[id];
    var base = s.base || [];
    for (var i = 0; i < base.length; i++) if (base[i].id === id) return base[i];
    return null;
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
  /* ── 파트너 매칭 등록·요청 모달 — 2026-12-10 쌍방(요청/제공) 마법사로 교체.
     실제 화면·입력·저장은 partners-ui.js 가 맡고, 여기서는 물건 상세 버튼에서 부르는 입구만 제공합니다. */
  function openPartnerModal(id, cat) {
    if (window.NAI_PARTNER_UI) { try { return window.NAI_PARTNER_UI.open(id || '', cat || ''); } catch (e) { /* noop */ } }
    toast('파트너 매칭 화면을 불러오지 못했습니다.', true);
  }
  function partnerModalAction(kind) {
    if (window.NAI_PARTNER_UI) { try { return window.NAI_PARTNER_UI.action(kind); } catch (e) { /* noop */ } }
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
      /* 기본값 — 자문사 딜이 연결된 물건, 없으면 진행 딜 */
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
      '<span class="cyc-badges">' + (isNai(a) ? '<span class="sh-chip">진행 딜</span>' : '') +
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
      '<tr><td><b>파트너 요청</b></td><td>' + (reqs.length ? cnt(reqs.length) + '건 — ' + esc((reqs[0].services || reqs[0].types || []).join(', ')) : '—') + '</td></tr>' +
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
    /* 섹터 카드 = 바로 그 섹터 프리셋으로 개략 가설계 열기 (2026-12-09: 눌러도 반응 없던 문제 수정) */
    body += '<div class="sh-grid docs">' +
      [['호텔', '🏨', '객실 수(3·4·5성) — 도면 실측 / 표준면적 추정 배지', 'hotel'],
      ['물류센터', '🏭', '램프·도크 수, 층고, 상·저온 구획', 'logistics'],
      ['오피스', '🏢', '층별 임대면적·코어 효율, 리모델링 매스', 'office'],
      ['토지·개발', '🏞️', '대지 형상·용적률·건폐율 상한, 3D 매스', 'land']].map(function (x) {
        return '<button type="button" class="sh-doc doc-go" data-mass-preset="' + x[3] + '">' +
          '<div class="sd-top"><b>' + x[1] + ' ' + x[0] + '</b><i>열기 →</i></div>' +
          '<div class="sd-desc">' + esc(x[2]) + '</div></button>';
      }).join('') +
      /* 진입 경로 3 — 밸류에이션·개발 RLV (2026-12-09) */
      [['밸류에이션', '📊', '수익환원·IRR·감정평가 교차 검토', 'office', ''],
      ['밸류애드', '🏗️', '리모델링·공실 해소·임대료 정상화로 엑짓 캡·IRR 개선', 'office', '1'],
      ['개발 사업성', '🏗', '공동주택·토지 개발 RLV — 잔여지가로 판단', 'dev_res', '']].map(function (x) {
        return '<button type="button" class="sh-doc doc-go" data-val-enter="' + x[3] + '"' + (x[4] ? ' data-val-va="1"' : '') + '>' +
          '<div class="sd-top"><b>' + x[1] + ' ' + x[0] + '</b><i>열기 →</i></div>' +
          '<div class="sd-desc">' + esc(x[2]) + '</div></button>';
      }).join('') + '</div>';
    if (!canUse) body += '<div class="sh-note">계산 화면은 사용 제한 권한에서 열립니다.</div>';
    return pageHead('📐 물건분석 · 개략설계·조감도', '도면 기반 가설계 · 3D 매스 · AI 조감도', '') + body;
  }

  /* ─────────── 경·공매 모드 ─────────── */

  /* 9-1. 경·공매 홈 ─ 입찰 기일 D-day 보드 (2026-12-08 개편)
     입찰일을 읽는 순서
       ① auction_bid_dates.js 인덱스(window.NAI_AUC_BID_DATES) — 법원경매정보 수집분(물건 id 기준)
       ② facts '입찰일'  ③ maturity_schedule
     ①을 먼저 보는 이유: 공개(비회원) 응답은 facts·maturity_schedule 을 아예 빼고 내려 주기 때문에
     (Public.gs 화이트리스트) 그 화면에서는 인덱스가 유일한 입찰일 원천입니다.
     ※ 원본에 없는 날짜는 만들지 않습니다. 셋 다 없으면 '입찰일 미등록'으로 셉니다. */
  function bidIndex() { return (window.NAI_AUC_BID_DATES && window.NAI_AUC_BID_DATES.items) || {}; }
  function bidDateParts(str) {
    var m = String(str || '').match(/(\d{4})[.\-/]?\s*(\d{1,2})[.\-/]?\s*(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    if (!m) return null;
    return { d: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), hm: m[4] ? (m[4] + ':' + m[5]) : '' };
  }
  function parseBidMeta(a) {
    if (!a) return null;
    var e = bidIndex()[a.id];
    if (e && e[0]) {
      var p0 = bidDateParts(e[0]);
      if (p0) return { d: p0.d, date: String(e[0]), hm: e[1] || p0.hm || '', src: 'index', court: e[2] || '', caseNo: e[3] || '', itemNo: e[4] || '', appraisal: e[5] };
    }
    var facts = a.facts || [];
    for (var i = 0; i < facts.length; i++) {
      var lb = String(facts[i] && facts[i].label || '');
      if (lb.indexOf('입찰') >= 0 && lb.indexOf('일') >= 0) {
        var p1 = bidDateParts(facts[i].value);
        if (p1) return { d: p1.d, date: String(facts[i].value), hm: p1.hm, src: 'facts', court: '', caseNo: '', itemNo: '', appraisal: null };
      }
    }
    var p2 = bidDateParts(a.maturity_schedule);
    if (p2) return { d: p2.d, date: String(a.maturity_schedule), hm: p2.hm, src: 'maturity', court: '', caseNo: '', itemNo: '', appraisal: null };
    return null;
  }
  function parseBidDate(a) { var m = parseBidMeta(a); return m ? m.d : null; }
  function daysFromToday(d) {
    var t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.round((d.getTime() - t.getTime()) / 86400000);
  }
  function aucFact(a, label) {
    var f = (a && a.facts) || [];
    for (var i = 0; i < f.length; i++) if (String(f[i] && f[i].label || '') === label) return String(f[i].value || '');
    return '';
  }
  function aucEokFrom(text) {
    var s = String(text || '').replace(/,/g, '');
    var m = s.match(/([\d.]+)\s*억/);
    if (m) return Number(m[1]);
    var m2 = s.match(/([\d.]+)\s*조/);
    if (m2) return Number(m2[1]) * 10000;
    return null;
  }
  function aucAppraisal(a, meta) {
    if (meta && meta.appraisal) return Number(meta.appraisal);
    var v = aucEokFrom(aucFact(a, '감정가') || aucFact(a, '감정평가액'));
    if (v) return v;
    var pi = String(a && a.price_info || '');
    var m = pi.match(/감정\s*([\d,.]+)\s*억/);
    if (m) return Number(m[1].replace(/,/g, ''));
    var m2 = pi.match(/^\s*감정\s*([\d,.]+)/);
    if (m2) return Number(m2[1].replace(/,/g, ''));
    return null;
  }
  function aucEokText(v) {
    if (v === null || v === undefined || !isFinite(v) || v <= 0) return '';
    if (v >= 10000) return (Math.round(v / 100) / 100) + '조원';
    return (Math.round(v * 10) / 10).toLocaleString('ko-KR') + '억원';
  }
  function aucBidLabel(dd) {
    return dd < 0 ? 'D+' + Math.abs(dd) : (dd === 0 ? 'D-DAY' : 'D-' + dd);
  }
  function aucBidCard(x) {
    var a = x.a, m = x.m;
    var cls = x.dd <= 3 ? 'hot' : (x.dd <= 7 ? 'warm' : '');
    var when = (m.d.getMonth() + 1) + '/' + m.d.getDate() + (m.hm ? ' ' + m.hm : '');
    var ap = aucAppraisal(a, m);
    var sub = [aucSecLabel(a), a.region].filter(Boolean).join(' · ');
    var courtShort = String(m.court || '').replace(/(지방법원|고등법원|가정법원|회생법원)/, '');
    var ref = [courtShort, m.caseNo ? m.caseNo + (m.itemNo ? ' 물건' + m.itemNo : '') : ''].filter(Boolean).join(' ');
    return '<button type="button" class="sh-dday ' + cls + '" data-asset="' + esc(a.id) + '"' +
      (ref ? ' title="' + esc(ref) + '"' : '') + '>' +
      '<span class="dd-d">' + aucBidLabel(x.dd) + '</span>' +
      '<span class="dd-n" title="' + esc(a.name) + '">' + esc(a.name) + '</span>' +
      '<span class="dd-m">' + esc(sub || '권역 미상') + '</span>' +
      '<span class="dd-p">' + (ap ? '감정 ' + esc(aucEokText(ap)) : '감정가 미상') + '</span>' +
      '<span class="dd-t">' + esc(when) + ' 입찰</span>' +
      (ref ? '<span class="dd-c">' + esc(ref) + '</span>' : '') + '</button>';
  }
  /* ─────────────── 경·공매 홈 (2026-12-20 개편) ───────────────
     상업용 홈(home.js)의 정보 밀도·위계와 경매 사이트의 탐색 흐름(입찰 임박·신건/유찰·법원별/섹터별 집계·
     분기 마켓 리포트·섹터별 시장지표 롤링)을 한 화면에 모읍니다. 상단 탭과 겹치는 바로가기 버튼은 두지 않습니다.
     · KPI 클릭 → 해당 조건의 경·공매 물건 목록(map, ids 필터)으로 이동
     · 법원·섹터 클릭 → 해당 법원(ids 필터) · 용도 섹터(상단 경·공매 용도 필터)로 이동 */
  var AUC_COURT_CODES = {
    "B0002102": "서울중앙지방법원", "B0002112": "서울동부지방법원", "B0002122": "서울남부지방법원", "B0002132": "서울북부지방법원",
    "B0002142": "의정부지방법원", "B0002152": "서울서부지방법원", "B2148072": "고양지원", "B2148042": "남양주지원",
    "B0002402": "인천지방법원", "B0002412": "부천지원", "B0002502": "수원지방법원", "B0002512": "성남지원",
    "B0002522": "여주지원", "B0002532": "평택지원", "B0002542": "안양지원", "B2508262": "안산지원",
    "B0002602": "춘천지방법원", "B0002612": "강릉지원", "B0002622": "원주지원", "B0002632": "속초지원",
    "B0002642": "영월지원", "B0002702": "청주지방법원", "B0002712": "충주지원", "B0002722": "제천지원",
    "B0002732": "영동지원", "B0002802": "대전지방법원", "B0002812": "홍성지원", "B0002822": "논산지원",
    "B0002832": "천안지원", "B0002842": "공주지원", "B0002852": "서산지원", "B0003102": "대구지방법원",
    "B0003112": "안동지원", "B0003122": "경주지원", "B0003132": "김천지원", "B0003142": "상주지원",
    "B0003152": "의성지원", "B0003162": "영덕지원", "B0003172": "포항지원", "B0003202": "대구서부지원",
    "B0004102": "부산지방법원", "B0004112": "울산지방법원", "B0004122": "부산동부지원", "B0004142": "부산서부지원",
    "B0004202": "창원지방법원", "B0004212": "진주지원", "B0004222": "통영지원", "B0004232": "밀양지원",
    "B0004242": "거창지원", "B0004312": "마산지원", "B0005102": "광주지방법원", "B0005112": "목포지원",
    "B0005122": "장흥지원", "B0005132": "순천지원", "B0005142": "해남지원", "B0005202": "전주지방법원",
    "B0005212": "군산지원", "B0005222": "정읍지원", "B0005232": "남원지원", "B0005302": "제주지방법원"
  };
  var AUC_MKT = { sector: 'ALL', timers: [] };
  function aucInfoOf(a) { try { return (window.naiMap && window.naiMap.auctionInfo) ? window.naiMap.auctionInfo(a) : null; } catch (e) { return null; } }
  function aucCourtCodeMap() {
    var out = {};
    try {
      var it = bidIndex(), k;
      for (k in it) {
        if (String(k).indexOf('auc-crt-') !== 0) continue;
        if (it[k] && it[k][2]) out[String(k).slice(8, 16)] = String(it[k][2]);
      }
    } catch (e) { /* noop */ }
    return out;
  }
  var AUC_COURT_MAP = null;
  function aucCourtName(a, ai) {
    if (ai && ai.court) return String(ai.court);
    var id = String((a && a.id) || '');
    if (id.indexOf('auc-crt-') === 0) {
      var code = id.slice(8, 16);
      if (AUC_COURT_CODES[code]) return AUC_COURT_CODES[code];
      if (!AUC_COURT_MAP) AUC_COURT_MAP = aucCourtCodeMap();
      if (AUC_COURT_MAP[code]) return AUC_COURT_MAP[code];
      return '기타 법원';
    }
    if (id.indexOf('auc-onbid-') === 0) return '온비드 공매';
    return '기타';
  }
  function aucIdsWhere(pred) {
    var s = st(), base = (s && s.base) || [], out = [];
    base.forEach(function (a) {
      if (!isSmallAuc(a)) return;
      var ai = aucInfoOf(a) || {};
      try { if (pred(a, ai)) out.push(a.id); } catch (e) { /* noop */ }
    });
    return out;
  }
  function aucHomeCounts(auc) {
    var out = { f0: 0, f1: 0, f2: 0, fN: 0, f12: 0, f35: 0, f6: 0, low50: 0,
      ratio: { r30: 0, r30_50: 0, r50_70: 0, r70: 0 }, sectors: {}, courts: {}, unknownCourt: 0 };
    Object.keys(CFG.AUCTION_SECTORS || {}).forEach(function (k) { out.sectors[k] = 0; });
    auc.forEach(function (a) {
      var ai = aucInfoOf(a) || {};
      var fn = ai.failsN;
      if (fn === 0) { out.f0++; }
      else if (fn === 1) { out.f1++; out.f12++; }
      else if (fn !== null && fn !== undefined && fn >= 2) {
        out.f2++;
        if (fn <= 2) out.f12++; else if (fn <= 5) out.f35++; else out.f6++;
        if (ai.ratio !== null && ai.ratio !== undefined && ai.ratio <= 50) out.low50++;
      } else out.fN++;
      if (ai.ratio !== null && ai.ratio !== undefined) {
        if (ai.ratio < 30) out.ratio.r30++;
        else if (ai.ratio < 50) out.ratio.r30_50++;
        else if (ai.ratio < 70) out.ratio.r50_70++;
        else out.ratio.r70++;
      }
      var sk = aucSecOf(a);
      out.sectors[sk] = (out.sectors[sk] || 0) + 1;
      var cn = aucCourtName(a, ai);
      out.courts[cn] = (out.courts[cn] || 0) + 1;
      if (cn === '기타 법원' || cn === '기타') out.unknownCourt++;
    });
    out.f12 = out.f12 || 0;
    return out;
  }
  function aucKpiBtn(kind, label, value, sub, cls) {
    return '<button type="button" class="sh-kpi auc-kpi-btn' + (cls ? ' ' + cls : '') + '" data-auc-kpi="' + esc(kind) + '" title="누르면 이 조건의 경·공매 물건 목록으로 이동">' +
      '<span class="k">' + esc(label) + '</span><strong class="v">' + esc(value) + '</strong>' +
      (sub ? '<span class="s">' + esc(sub) + '</span>' : '') + '</button>';
  }
  function aucResetFiltersSoft() {
    var s = st();
    if (s && s.filters) { s.filters.auc = { fail: 'ALL', ratio: 'ALL', due: 'ALL', date: '', equity: '' }; s.filters.ids = []; s.filters.idsLabel = ''; }
  }
  function aucGoListByIds(ids, label) {
    aucResetFiltersSoft();
    if (window.NAI_TOP && window.NAI_TOP.aucSector && window.NAI_TOP.aucSector() !== 'ALL' && window.NAI_TOP.setSector) {
      try { window.NAI_TOP.setSector('ALL'); } catch (e0) { /* noop */ }
      aucResetFiltersSoft();
    }
    if (window.naiMap && window.naiMap.focusIds) { try { window.naiMap.focusIds(ids, label); } catch (e1) { /* noop */ } }
    go('map');
  }
  function aucKpiGo(kind) {
    if (kind === 'all') {
      aucResetFiltersSoft();
      if (window.NAI_TOP && window.NAI_TOP.aucSector && window.NAI_TOP.aucSector() !== 'ALL' && window.NAI_TOP.setSector) {
        try { window.NAI_TOP.setSector('ALL'); } catch (e0) { /* noop */ }
      }
      if (window.naiMap && window.naiMap.refreshFilters) { try { window.naiMap.refreshFilters(); } catch (e1) { /* noop */ } }
      go('map');
      return;
    }
    var label = { upcoming: '입찰예정(신건)', fail1: '1회 유찰', fail2: '2회 이상 유찰' }[kind] || '경·공매';
    var ids = [];
    if (kind === 'upcoming') ids = aucIdsWhere(function (a, ai) { return ai.failsN === 0; });
    else if (kind === 'fail1') ids = aucIdsWhere(function (a, ai) { return ai.failsN === 1; });
    else if (kind === 'fail2') ids = aucIdsWhere(function (a, ai) { return ai.failsN !== null && ai.failsN >= 2; });
    aucGoListByIds(ids, label);
  }
  function aucCourtGo(court) {
    var ids = aucIdsWhere(function (a, ai) { return aucCourtName(a, ai) === court; });
    aucGoListByIds(ids, '법원 · ' + court);
  }
  function aucSectorGo(k) {
    var s = st();
    if (s && s.filters) { s.filters.ids = []; s.filters.idsLabel = ''; s.filters.auc = { fail: 'ALL', ratio: 'ALL', due: 'ALL', date: '', equity: '' }; }
    go('map');
    if (window.NAI_TOP && window.NAI_TOP.setSector) { try { window.NAI_TOP.setSector(k || 'ALL'); } catch (e) { /* noop */ } }
  }
  /* 📅 2주 입찰 캘린더 날짜 칩 → 물건검색 해당 입찰일 필터로 이동 (요이땅 '다가오는 경매' 참고, 2026-12-21) */
  function aucDateGo(iso) {
    if (!iso) return;
    var s = st(); if (!s || !s.filters) return;
    if (window.NAI_TOP && window.NAI_TOP.aucSector && window.NAI_TOP.aucSector() !== 'ALL' && window.NAI_TOP.setSector) {
      try { window.NAI_TOP.setSector('ALL'); } catch (e1) { /* noop */ }
      s = st();
    }
    if (!s || !s.filters) return;
    s.filters.auc = { fail: 'ALL', ratio: 'ALL', due: 'ALL', date: iso, equity: '' };
    s.filters.ids = []; s.filters.idsLabel = '';
    if (window.naiMap && window.naiMap.refreshFilters) { try { window.naiMap.refreshFilters(); } catch (e0) { /* noop */ } }
    go('map');
    try { toast('📅 ' + iso + ' 입찰일 물건만 표시합니다 — 왼쪽 [입찰일] 칩의 해제 ✕ 로 풀 수 있습니다.'); } catch (e2) { /* noop */ }
  }
  function aucQuickGo(spec) {
    var parts = String(spec || '').split(':');
    var g = parts[0], v = parts[1];
    var s = st(); if (!s || !s.filters) return;
    /* 칩에 적힌 건수는 전체 소액 풀 기준 — 상단 용도 필터가 걸려 있으면 먼저 풉니다 */
    if (window.NAI_TOP && window.NAI_TOP.aucSector && window.NAI_TOP.aucSector() !== 'ALL' && window.NAI_TOP.setSector) {
      try { window.NAI_TOP.setSector('ALL'); } catch (e1) { /* noop */ }
      s = st();
    }
    if (!s || !s.filters) return;
    if (!s.filters.auc) s.filters.auc = { fail: 'ALL', ratio: 'ALL', due: 'ALL', date: '', equity: '' };
    s.filters.ids = []; s.filters.idsLabel = '';
    s.filters.auc[g] = v;
    if (window.naiMap && window.naiMap.refreshFilters) { try { window.naiMap.refreshFilters(); } catch (e0) { /* noop */ } }
    go('map');
  }

  /* 섹터별 시장 지표 — 자동 롤링 (auction_report_2026q3.js 의 home_metrics) */
  function aucMktData() { var d = window.DB_AUCTION_REPORT_2026Q3 || {}; return d.home_metrics || []; }
  function aucMktOf(key) { var data = aucMktData(); for (var i = 0; i < data.length; i++) if (data[i].key === key) return data[i]; return null; }
  function stopAucMktRoll() {
    for (var i = 0; i < AUC_MKT.timers.length; i++) { try { clearInterval(AUC_MKT.timers[i]); } catch (e) { /* noop */ } }
    AUC_MKT.timers = [];
  }
  function aucMktApply(tile, i, anim) {
    var sec = aucMktOf(tile.getAttribute('data-key'));
    if (!sec || !(sec.metrics || []).length) return;
    var list = sec.metrics, n = list.length;
    i = ((i % n) + n) % n;
    tile.setAttribute('data-i', String(i));
    var m = list[i];
    function put(role, html) { var el = tile.querySelector('[data-role="' + role + '"]'); if (el) el.innerHTML = html; }
    put('label', esc(m.label || ''));
    put('val', esc(m.value || '-') + (m.unit ? '<small> ' + esc(m.unit) + '</small>' : ''));
    put('delta', esc(m.delta || ''));
    put('src', esc([m.src, m.as_of].filter(Boolean).join(' · ')));
    var dots = tile.querySelectorAll('[data-auc-mkt-dot]');
    for (var k = 0; k < dots.length; k++) dots[k].classList.toggle('on', k === i);
    if (anim) {
      var body = tile.querySelector('.mkt-body');
      if (body) { body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap'); }
    }
  }
  function aucMktInnerHTML() {
    var data = aucMktData();
    if (!data.length) return '<div class="sh-empty">섹터별 시장 지표 데이터를 불러오지 못했습니다.</div>';
    var h = '<div class="auc-mkt-chips" role="tablist" aria-label="경·공매 섹터별 시장 지표">';
    h += '<button type="button" class="auc-mkt-chip' + (AUC_MKT.sector === 'ALL' ? ' on' : '') + '" data-auc-mkt-chip="ALL">전체 <b>' + data.length + '</b></button>';
    data.forEach(function (s) {
      h += '<button type="button" class="auc-mkt-chip' + (AUC_MKT.sector === s.key ? ' on' : '') + '" data-auc-mkt-chip="' + esc(s.key) + '">' +
        esc((s.icon || '') + ' ' + s.name) + ' <b>' + (s.metrics || []).length + '</b></button>';
    });
    h += '</div>';
    var list = AUC_MKT.sector === 'ALL' ? data : data.filter(function (s) { return s.key === AUC_MKT.sector; });
    h += '<div class="mkt-grid auc-mkt-grid" id="aucMktGrid">';
    list.forEach(function (s) {
      var metrics = s.metrics || [];
      var m = metrics[0] || {};
      var dots = metrics.length > 1 ? '<span class="mkt-dots">' + metrics.map(function (_, j) {
        return '<span class="mkt-dot' + (j === 0 ? ' on' : '') + '" data-auc-mkt-dot="' + j + '"></span>';
      }).join('') + '</span>' : '';
      h += '<button type="button" class="mkt-tile mkt-rot auc-mkt-tile" data-auc-mkt-tile="1" data-key="' + esc(s.key) + '" data-report="' + esc(s.report || 'summary') + '" data-i="0" title="' + esc(s.name) + ' 시장 지표 — 누르면 리포트">' +
        '<span class="mkt-top"><span class="mkt-i">' + esc(s.icon || '') + '</span><span class="mkt-n">' + esc(s.name) + '</span></span>' +
        '<span class="mkt-mlabel" data-role="label">' + esc(m.label || '') + '</span>' +
        '<span class="mkt-body"><b data-role="val">' + esc(m.value || '-') + (m.unit ? '<small> ' + esc(m.unit) + '</small>' : '') + '</b>' +
        '<span class="mkt-d" data-role="delta">' + esc(m.delta || '') + '</span></span>' +
        '<span class="mkt-src" data-role="src">' + esc([m.src, m.as_of].filter(Boolean).join(' · ')) + '</span>' + dots + '</button>';
    });
    h += '</div>';
    return h;
  }
  function paintAucMkt() {
    var host = $('#aucMktHost');
    if (!host) return;
    host.innerHTML = aucMktInnerHTML();
    bindAucMktRoll();
  }
  function bindAucMktRoll() {
    stopAucMktRoll();
    var grid = document.getElementById('aucMktGrid');
    if (!grid) return;
    var tiles = grid.querySelectorAll('[data-auc-mkt-tile]');
    for (var i = 0; i < tiles.length; i++) {
      (function (tile, idx) {
        var n = tile.querySelectorAll('[data-auc-mkt-dot]').length;
        if (n < 2) return;
        var t = setInterval(function () {
          if (document.hidden) return;
          if (tile._pause && Date.now() < tile._pause) return;
          aucMktApply(tile, Number(tile.getAttribute('data-i') || 0) + 1, true);
        }, 5200 + idx * 420);
        AUC_MKT.timers.push(t);
      })(tiles[i], i);
    }
  }
  function aucCourtShort(nm) {
    return String(nm || '').replace(/지방법원/g, '지법').replace(/^서울([가-힣]+지법)$/, '서울$1');
  }

  /* ═══════════════ 🔨 경·공매 검색 탭 — 경매마당(madangs.com) 벤치마킹 (2026-12-20) ═══════════════
     경·공매 모드 상단 탭: 🏠 홈(그대로) · 🗺️ 통합 지도 · ⚖️ 경매검색 · 🏛️ 공매검색 · 📌 신건·예정 ·
     📅 매각·공매일정 · ⭐ 관심물건 · 🧾 권리분석기 · 🤖 AI매칭 · 🛰️ 관리자
       · ⚖️ 경매검색 : 법원경매(auc-crt-*)만 — 지역(수도권/지방·시도별) · 용도 · 유찰 · 최저가율 · 기일 · 감정가 구간
       · 🏛️ 공매검색 : 온비드·기타 공매(auc-onbid-* 등)만 — 재산종류(용도) · 처분방식(수의계약 가능/입찰) · 유찰 · 최저가율 · 기일
       · 📌 신건·예정 : 유찰 0회 신건 + 입찰 기일이 남은 예정 물건
       · 📅 매각·공매일정 : 매각기일·입찰마감일 기준 달력 + 날짜별 일정
       · ⭐ 관심물건 : localStorage 에 저장한 관심 물건 (목록·상세의 ☆ 관심 토글과 연동)
     ※ 온비드 공매 수집분은 전량 감정가 30억 이상 '대형'이라 검색 탭은 전체 경·공매 DB(법원경매 + 공매)를
        대상으로 하고, 감정가 구간 필터(전체 / 소액·중소형 <30억 / 대형 ≥30억)로 모드 경계의 풀을 고를 수 있습니다. */
  var AUC_FAV_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':auc-fav:v1';
  var AUC_METRO = ['서울', '경기'];
  var AUC_LOCAL = ['부산', '대구', '인천', '광주', '대전', '울산', '세종', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];
  var AUC_REGION_ORDER = ['서울', '경기', '인천', '부산', '대구', '대전', '울산', '세종', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '광주', '제주'];
  var AUC_PAGE_STEP = 60;
  var AUC_SEARCH = {
    court: { region: 'ALL', sec: 'ALL', fail: 'ALL', ratio: 'ALL', due: 'ALL', size: 'ALL', reloc: 'ALL', sort: 'dday', q: '', shown: AUC_PAGE_STEP },
    onbid: { region: 'ALL', sec: 'ALL', fail: 'ALL', ratio: 'ALL', due: 'ALL', size: 'ALL', method: 'ALL', reloc: 'ALL', sort: 'dday', q: '', shown: AUC_PAGE_STEP }
  };
  var AUC_NEW = { kind: 'ALL', region: 'ALL', shownFresh: 30, shownUp: 30 };
  var AUC_CAL = { ym: '', day: '' };
  var AUC_FAV = { ids: null };

  function aucEokFine(v) {
    if (v === null || v === undefined || !isFinite(v)) return '-';
    if (Math.abs(v) < 0.1) return Math.round(v * 10000).toLocaleString('ko-KR') + '만원';
    var r = Math.round(v * 100) / 100;
    return r.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '억원';
  }
  function aucRegionClass(r) {
    r = String(r || '');
    if (AUC_METRO.indexOf(r) >= 0) return 'metro';
    if (AUC_LOCAL.indexOf(r) >= 0) return 'local';
    return '';
  }
  function aucRegionLabel(r) { return r || '지역 미상'; }
  function aucCountText(n) { return cnt(n || 0); }
  /* 경·공매 물건 전체(법원경매 + 공매) — 상업용 일반자산은 넣지 않습니다 */
  function aucAll() {
    var s = st(), base = (s && s.base) || [];
    return base.filter(function (a) { return isAuc(a); });
  }
  /* 🧮 안전 점수·투자 역산 — auction_analyzer.js(NAI_AUC_AN) 위임. 없으면 null (추정하지 않음) */
  function aucScoreOf(a) {
    try { var A = window.NAI_AUC_AN; return (A && A.safetyScore) ? A.safetyScore(a) : null; } catch (e) { return null; }
  }
  function aucPlanOf(a) {
    try { var A = window.NAI_AUC_AN; return (A && A.investPlan) ? A.investPlan(a) : null; } catch (e) { return null; }
  }
  /* 📅 2주 입찰 캘린더 스트립 — auction_bid_dates.js 일자별 실제 기일 건수(추정 없음)
     · 오늘부터 14일 · 법원경매정보 수집 구간(기준일~+13일) 안은 일자별 건수(0은 '기일 없음'), 밖은 '미수집'
     · '등재 N' = 이 화면 DB(소액·중형)에 있고 그 날이 기일인 물건 수
     · 날짜 칩을 누르면 물건검색 해당 입찰일 필터로 이동(aucDateGo) */
  function aucBidStripHTML(auc) {
    var src = window.NAI_AUC_BID_DATES || {};
    var items = src.items || {};
    var byDate = {}, asof = String(src.asof || '');
    Object.keys(items).forEach(function (k) {
      var d = String((items[k] && items[k][0]) || '').slice(0, 10);
      if (d) byDate[d] = (byDate[d] || 0) + 1;
    });
    var endD = '';
    var pm = String(src.period || '').match(/~\s*(\d{4}-\d{2}-\d{2})/);
    if (pm) endD = pm[1];
    if (!endD && asof) {
      var pd = bidDateParts(asof);
      if (pd) { pd.d.setDate(pd.d.getDate() + 13); endD = pd.d.getFullYear() + '-' + ('0' + (pd.d.getMonth() + 1)).slice(-2) + '-' + ('0' + pd.d.getDate()).slice(-2); }
    }
    var today = new Date(); today.setHours(0, 0, 0, 0);
    function isoOfD(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
    var pool = {};
    (auc || []).forEach(function (a) { var ai = aucInfoOf(a) || {}; if (ai.bidIso) pool[ai.bidIso] = (pool[ai.bidIso] || 0) + 1; });
    var DOW = ['일', '월', '화', '수', '목', '금', '토'];
    var h = '<div class="auc-bidstrip" role="group" aria-label="2주 입찰 캘린더">';
    for (var i = 0; i < 14; i++) {
      var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      var iso = isoOfD(d);
      var dow = DOW[d.getDay()];
      var inPeriod = (!asof || iso >= asof) && (!endD || iso <= endD);
      var n = byDate[iso] || 0;
      var pn = pool[iso] || 0;
      var ddTxt = i === 0 ? '오늘' : 'D-' + i;
      var md = (d.getMonth() + 1) + '/' + d.getDate();
      if (!inPeriod) {
        h += '<div class="auc-bd-chip na" title="' + iso + ' — 미수집(법원경매정보는 기준일부터 2주까지만 조회됩니다)"><span class="auc-bd-dow">' + dow + '</span><b class="auc-bd-date">' + md + '</b><span class="auc-bd-n">미수집</span><span class="auc-bd-dd">' + ddTxt + '</span></div>';
      } else if (!n) {
        h += '<div class="auc-bd-chip zero" title="' + iso + ' — 수집된 기일 없음(주말·공휴일 등)"><span class="auc-bd-dow">' + dow + '</span><b class="auc-bd-date">' + md + '</b><span class="auc-bd-n">기일 없음</span><span class="auc-bd-dd">' + ddTxt + '</span></div>';
      } else {
        var cls = i <= 2 ? ' hot' : (i <= 6 ? ' warm' : '');
        h += '<button type="button" class="auc-bd-chip has' + cls + '" data-auc-cal-go="' + iso + '" title="' + iso + ' (' + dow + ') — 법원경매 기일 ' + n.toLocaleString('ko-KR') + '건 · 누르면 이 날 입찰일 필터로 물건검색 이동">' +
          '<span class="auc-bd-dow">' + dow + '</span><b class="auc-bd-date">' + md + '</b>' +
          '<span class="auc-bd-n">' + n.toLocaleString('ko-KR') + '건</span>' + (pn ? '<span class="auc-bd-pool">등재 ' + pn + '</span>' : '') + '<span class="auc-bd-dd">' + ddTxt + '</span></button>';
      }
    }
    h += '</div>';
    return h;
  }
  /* 법원경매 ↔ 공매 구분 — 수집 facts '경매구분' · sub_type · id 접두어 */
  function aucKindOf(a) {
    if (!a) return '';
    var ai = aucInfoOf(a) || {};
    var k = String(ai.kind || a.sub_type || '');
    if (/법원/.test(k) || /^auc-crt-/i.test(String(a.id || ''))) return 'court';
    return 'onbid';
  }
  function aucFavLoad() {
    try {
      var raw = localStorage.getItem(AUC_FAV_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter(Boolean) : [];
    } catch (e) { return []; }
  }
  function aucFavSave(arr) { try { localStorage.setItem(AUC_FAV_KEY, JSON.stringify(arr)); } catch (e) { /* noop */ } }
  function aucFavIds() { if (!AUC_FAV.ids) AUC_FAV.ids = aucFavLoad(); return AUC_FAV.ids; }
  function aucFavHas(id) { return aucFavIds().indexOf(id) >= 0; }
  function aucFavPaint(id, on) {
    try {
      Array.prototype.slice.call(document.querySelectorAll('[data-auc-fav="' + String(id).replace(/"/g, '\\"') + '"]')).forEach(function (b) {
        b.classList.toggle('on', !!on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (b.getAttribute('data-auc-fav-label') === '1') b.innerHTML = on ? '★ 관심' : '☆ 관심';
        else b.textContent = on ? '★' : '☆';
      });
    } catch (e) { /* noop */ }
  }
  function aucFavToggle(id) {
    if (!id) return false;
    var ids = aucFavIds().slice();
    var i = ids.indexOf(id), on;
    if (i >= 0) { ids.splice(i, 1); on = false; } else { ids.unshift(id); on = true; }
    AUC_FAV.ids = ids; aucFavSave(ids);
    aucFavPaint(id, on);
    return on;
  }
  function aucFavStarHTML(id, withLabel) {
    var on = aucFavHas(id);
    if (withLabel) {
      return '<button type="button" class="sh-btn auc-fav-toggle' + (on ? ' on' : '') + '" data-auc-fav="' + esc(id) + '" data-auc-fav-label="1" aria-pressed="' + (on ? 'true' : 'false') + '" title="관심물건에 저장/해제 (⭐ 관심물건 탭)">' + (on ? '★ 관심' : '☆ 관심') + '</button>';
    }
    return '<button type="button" class="auc-fav-star' + (on ? ' on' : '') + '" data-auc-fav="' + esc(id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="관심물건 저장·해제" title="관심물건에 저장/해제">' + (on ? '★' : '☆') + '</button>';
  }

  /* ── 경·공매 조건 판정 — auctionInfo(a) 계산값만 씁니다 (추정 없음) ── */
  function aucFailsBand(ai) {
    if (!ai || ai.failsN === null || ai.failsN === undefined) return 'none';
    if (ai.failsN === 0) return 'new';
    if (ai.failsN <= 2) return '1_2';
    if (ai.failsN <= 5) return '3_5';
    return '6';
  }
  function aucRatioBand(ai) {
    if (!ai || ai.ratio === null || ai.ratio === undefined) return 'none';
    if (ai.ratio < 30) return 'r30';
    if (ai.ratio < 50) return 'r30_50';
    if (ai.ratio < 70) return 'r50_70';
    return 'r70';
  }
  function aucDueBand(ai) {
    if (!ai || ai.dday === null || ai.dday === undefined) return 'none';
    if (ai.dday < 0) return 'past';
    if (ai.dday <= 7) return 'soon';
    if (ai.dday <= 30) return 'mid';
    return 'up';
  }
  function aucMethodOf(a) {
    var s = String((a && a.status) || '');
    if (/수의계약/.test(s)) return 'sole';
    if (/입찰|공매/.test(s)) return 'bid';
    return 'other';
  }
  function aucSizeBand(a) { return isSmallAuc(a) ? 'small' : 'large'; }
  function aucRegionHit(a, region) {
    if (!region || region === 'ALL') return true;
    if (region === 'METRO') return aucRegionClass(a && a.region) === 'metro';
    if (region === 'LOCAL') return aucRegionClass(a && a.region) === 'local';
    return String((a && a.region) || '') === region;
  }
  function aucFilterPred(a, f) {
    var ai = aucInfoOf(a) || {};
    if (!aucRegionHit(a, f.region)) return false;
    /* 🏛️ 지방이전 이전지 필터 — 물건 주소가 이전지(2차 확정·1차 혁신도시)일 때만 (2026-12-31) */
    if (f.reloc === 'Y' && !(window.NAI_RELOC_API && window.NAI_RELOC_API.regionFor(a))) return false;
    if (f.sec && f.sec !== 'ALL' && aucSecOf(a) !== f.sec) return false;
    if (f.fail && f.fail !== 'ALL' && aucFailsBand(ai) !== f.fail) return false;
    if (f.ratio && f.ratio !== 'ALL' && aucRatioBand(ai) !== f.ratio) return false;
    if (f.due && f.due !== 'ALL' && aucDueBand(ai) !== f.due) return false;
    if (f.size && f.size !== 'ALL' && aucSizeBand(a) !== f.size) return false;
    if (f.method && f.method !== 'ALL' && aucMethodOf(a) !== f.method) return false;
    if (f.q) {
      var tok = String(f.q).trim().toLowerCase().split(/\s+/).filter(Boolean);
      if (tok.length) {
        var hay = [a.name, a.address, a.region, a.id, ai.court, ai.caseNo, ai.institution, ai.usage, a.status, a.sub_type].join(' ').toLowerCase();
        for (var i = 0; i < tok.length; i++) if (hay.indexOf(tok[i]) < 0) return false;
      }
    }
    return true;
  }
  function aucDdayKey(ai) {
    if (!ai || ai.dday === null || ai.dday === undefined) return 1e9;
    return ai.dday >= 0 ? ai.dday : 500000 + (-ai.dday);
  }
  function aucSortList(list, sort) {
    var arr = (list || []).slice();
    function nn(x, y, dir) {
      var nx = (x === null || x === undefined || !isFinite(x)), ny = (y === null || y === undefined || !isFinite(y));
      if (nx && ny) return 0; if (nx) return 1; if (ny) return -1;
      return dir * (x - y);
    }
    arr.sort(function (a, b) {
      var ia = aucInfoOf(a) || {}, ib = aucInfoOf(b) || {};
      var r = 0;
      switch (sort) {
        case 'ratio_asc': r = nn(ia.ratio, ib.ratio, 1); break;
        case 'ratio_desc': r = nn(ia.ratio, ib.ratio, -1); break;
        case 'fail_desc': r = nn(ia.failsN, ib.failsN, -1); break;
        case 'fail_asc': r = nn(ia.failsN, ib.failsN, 1); break;
        case 'appr_desc': r = nn(ia.appraisal, ib.appraisal, -1); break;
        case 'appr_asc': r = nn(ia.appraisal, ib.appraisal, 1); break;
        case 'safe_desc': { var saS = aucScoreOf(a), sbS = aucScoreOf(b); r = nn(saS ? saS.score : null, sbS ? sbS.score : null, -1); break; }
        case 'dday': default: { var ka = aucDdayKey(ia), kb = aucDdayKey(ib); r = ka === kb ? 0 : (ka < kb ? -1 : 1); break; }
      }
      if (r) return r;
      var sa = aucSecOf(a), sb = aucSecOf(b);
      if (sa !== sb) return String(sa).localeCompare(String(sb));
      return String(a.name || '').localeCompare(String(b.name || ''), 'ko');
    });
    return arr;
  }
  function aucDdayChipHTML(ai) {
    if (!ai || !ai.bidD || ai.dday === null || ai.dday === undefined) return '<span class="ar-chip none">⏱ 기일 미등록</span>';
    var cls = ai.dday < 0 ? ' past' : (ai.dday <= 3 ? ' hot' : (ai.dday <= 7 ? ' warm' : ''));
    var txt = ai.dday < 0 ? ('기일 경과 D+' + Math.abs(ai.dday)) : (ai.dday === 0 ? 'D-DAY' : ('D-' + ai.dday));
    var md = (ai.bidD.getMonth() + 1) + '/' + ai.bidD.getDate();
    return '<span class="ar-chip' + cls + '" title="매각기일·입찰마감 ' + esc(ai.bidDate || '') + '">⏱ ' + md + ' ' + esc(txt) + '</span>';
  }
  function aucSearchRowHTML(a) {
    var ai = aucInfoOf(a) || {};
    var kind = aucKindOf(a);
    var court = kind === 'court' ? aucCourtShort(aucCourtName(a, ai)) : '';
    var sub = [aucRegionLabel(a.region), court, ai.institution].filter(Boolean).join(' · ');
    var price = [];
    if (ai.minBid !== null && ai.minBid !== undefined) price.push('최저 ' + aucEokFine(ai.minBid));
    if (ai.appraisal !== null && ai.appraisal !== undefined) price.push('감정 ' + aucEokFine(ai.appraisal));
    /* 🧮 안전등급 · 권고입찰가 · 실투자금 적합 여부 (요이땅 참고 스크리닝 동선, 2026-12-21) */
    var si = aucScoreOf(a);
    var scoreChip = '';
    if (si) {
      scoreChip = si.score !== null
        ? '<span class="ar-chip an-sg an-sg-' + si.gradeKey + '" title="수집된 권리 요약 기준 안전 점수 ' + si.score + '/100">' + esc(si.gradeLabel + ' ' + si.score + '점') + '</span>'
        : '<span class="ar-chip an-sg an-sg-na" title="등기·명세서 미수집 — 임의 점수를 주지 않습니다">권리 미수집</span>';
    }
    var pl = aucPlanOf(a);
    var planChip = '';
    if (pl && pl.min) {
      if (pl.estSale === null) planChip = '<span class="ar-chip" title="같은 용도 실거래가 없어 최대선 미산출">시세 근거 부족</span>';
      else if (pl.maxBid !== null && !pl.belowMin) planChip = '<span class="ar-chip" title="목표 자기자본 수익률 ' + pl.targetPct + '% 기준 (최대선 ' + esc(aucEokFine(pl.maxBid)) + ')">권고 ' + esc(aucEokFine(pl.minBid)) + '~' + esc(aucEokFine(pl.maxBid)) + '</span>';
      else if (pl.maxBid !== null && pl.belowMin) planChip = '<span class="ar-chip hot" title="시세 초과 — 최저입찰가가 추정 시세보다 높아 목표 수익률 확보 불가">⚠ 시세 초과</span>';
    }
    var s0 = st(); var eqEok = s0 && s0.filters && s0.filters.auc ? Number(s0.filters.auc.equity) : 0;
    var eqChip = '';
    var needW = null;
    if (window.NAI_AUC_AN && window.NAI_AUC_AN.needEquityAtMin) {
      try {
        needW = window.NAI_AUC_AN.needEquityAtMin(a, {});
        var needChip = needW !== null ? '<span class="ar-chip eq" title="최저입찰가 낙찰 시 필요한 자기자본(취득세·부대비용 포함 · 경락잔금대출 0% 가정)">💰 예상 실투자금 ' + esc(aucEokFine(needW / 1e8)) + '</span>' : '';
        if (eqEok > 0 && needW !== null) eqChip = needW <= eqEok * 1e8 ? '<span class="ar-chip ok" title="내 실투자금 ' + eqEok + '억원으로 최저입찰가 입찰 가능">실투자금 적합</span>' : '<span class="ar-chip" title="최저입찰가 입찰에 필요한 자기자본이 내 실투자금을 넘습니다">실투자금 초과</span>';
        else eqChip = needChip;
      } catch (eEqq) { /* noop */ }
    }
    var relocChip = '';
    if (window.NAI_RELOC_API) { try { relocChip = window.NAI_RELOC_API.chipHTML(a); } catch (eRlC) { relocChip = ''; } }
    var chips = '<span class="auc-sec-chip" style="--c:' + aucSecColor(a) + '" title="경·공매 용도">' + esc(aucSecIcon(a) + ' ' + aucSecLabel(a)) + '</span>' +
      (ai.ratio !== null && ai.ratio !== undefined ? '<span class="ar-chip' + (ai.ratio <= 50 ? ' hot' : '') + '" title="최저입찰가 ÷ 감정가">최저가율 ' + ai.ratio + '%</span>' : '') +
      (ai.failsN !== null && ai.failsN !== undefined ? '<span class="ar-chip" title="유찰 횟수">' + (ai.failsN === 0 ? '신건' : '유찰 ' + ai.failsN + '회') + '</span>' : '') +
      aucDdayChipHTML(ai) +
      (kind === 'onbid' && a.status ? '<span class="ar-chip' + (aucMethodOf(a) === 'sole' ? ' sole' : '') + '">' + esc(a.status) + '</span>' : '') +
      scoreChip + planChip + eqChip + relocChip;
    return '<div class="sh-row auc-srow" role="button" tabindex="0" data-auc-open="' + esc(a.id) + '" aria-label="' + esc(a.name) + ' 권리분석 열기">' +
      '<span class="shr-dot" style="background:' + aucSecColor(a) + '"></span>' +
      '<span class="shr-main"><b>' + esc(a.name) + '</b>' +
        '<span class="shr-sub">' + esc(sub) + '</span>' +
        '<span class="shr-meta ar-m2 auc-srow-chips">' + chips + '</span></span>' +
      '<span class="shr-x auc-srow-r">' + (price.length ? '<span class="aucs-price">' + esc(price.join(' · ')) + '</span>' : '') + '<span class="aucs-go">권리분석 →</span>' + aucFavStarHTML(a.id) + '</span>' +
    '</div>';
  }
  function aucSelectionBar(cur, opts) {
    /* opts: [{v:'ALL',label:'전체'}, ...] */
    return opts.map(function (o) {
      var on = String(cur) === String(o.v);
      return '<button type="button" class="aa-chip' + (on ? ' is-on' : '') + '" data-aa-f="' + esc(o.group + ':' + o.v) + '" aria-pressed="' + on + '">' + esc(o.label) + (o.n !== undefined ? ' <b>' + cnt(o.n) + '</b>' : '') + '</button>';
    }).join('');
  }
  function aucFilterGroupsHTML(kind, f, all) {
    var c = { new: 0, '1_2': 0, '3_5': 0, '6': 0, r30: 0, r30_50: 0, r50_70: 0, r70: 0, soon: 0, mid: 0, up: 0, past: 0, none: 0, sole: 0, bid: 0, small: 0, large: 0, local: 0, metro: 0, reloc: 0 };
    all.forEach(function (a) {
      var ai = aucInfoOf(a) || {};
      var fb = aucFailsBand(ai); if (c[fb] !== undefined) c[fb]++;
      var rb = aucRatioBand(ai); if (c[rb] !== undefined) c[rb]++;
      var db = aucDueBand(ai); if (c[db] !== undefined) c[db]++;
      if (aucMethodOf(a) === 'sole') c.sole++; else if (aucMethodOf(a) === 'bid') c.bid++;
      if (aucSizeBand(a) === 'small') c.small++; else c.large++;
      if (aucRegionClass(a.region) === 'local') c.local++; else if (aucRegionClass(a.region) === 'metro') c.metro++;
      if (window.NAI_RELOC_API && window.NAI_RELOC_API.regionFor(a)) c.reloc++;
    });
    var h = '';
    h += '<div class="aucs-frow"><span class="aucs-fh">지역</span><div class="aucs-fchips">' +
      aucSelectionBar(f.region, [{ group: 'region', v: 'ALL', label: '전체' }, { group: 'region', v: 'METRO', label: '수도권', n: c.metro }, { group: 'region', v: 'LOCAL', label: '지방(비수도권)', n: c.local }]) +
      '</div></div>';
    h += '<div class="aucs-frow"><span class="aucs-fh">용도·재산종류</span><div class="aucs-fchips">' +
      aucSelectionBar(f.sec, [{ group: 'sec', v: 'ALL', label: '전체' }].concat(Object.keys(CFG.AUCTION_SECTORS || {}).map(function (k) {
        var S = CFG.AUCTION_SECTORS[k] || {};
        return { group: 'sec', v: k, label: (S.icon || '') + ' ' + (S.label || k) };
      }))) + '</div></div>';
    h += '<div class="aucs-frow"><span class="aucs-fh">유찰</span><div class="aucs-fchips">' +
      aucSelectionBar(f.fail, [{ group: 'fail', v: 'ALL', label: '전체' }, { group: 'fail', v: 'new', label: '신건 0회', n: c.new }, { group: 'fail', v: '1_2', label: '1~2회', n: c['1_2'] }, { group: 'fail', v: '3_5', label: '3~5회', n: c['3_5'] }, { group: 'fail', v: '6', label: '6회↑', n: c['6'] }]) + '</div></div>';
    h += '<div class="aucs-frow"><span class="aucs-fh">최저가율</span><div class="aucs-fchips">' +
      aucSelectionBar(f.ratio, [{ group: 'ratio', v: 'ALL', label: '전체' }, { group: 'ratio', v: 'r30', label: '~30%', n: c.r30 }, { group: 'ratio', v: 'r30_50', label: '30~50%', n: c.r30_50 }, { group: 'ratio', v: 'r50_70', label: '50~70%', n: c.r50_70 }, { group: 'ratio', v: 'r70', label: '70%~', n: c.r70 }]) + '</div></div>';
    h += '<div class="aucs-frow"><span class="aucs-fh">기일</span><div class="aucs-fchips">' +
      aucSelectionBar(f.due, [{ group: 'due', v: 'ALL', label: '전체' }, { group: 'due', v: 'soon', label: 'D-7 이내', n: c.soon }, { group: 'due', v: 'mid', label: 'D-8~30', n: c.mid }, { group: 'due', v: 'up', label: 'D-31 이후', n: c.up }, { group: 'due', v: 'past', label: '지난 기일', n: c.past }, { group: 'due', v: 'none', label: '미등록', n: c.none }]) + '</div></div>';
    if (kind === 'onbid') {
      h += '<div class="aucs-frow"><span class="aucs-fh">처분방식</span><div class="aucs-fchips">' +
        aucSelectionBar(f.method, [{ group: 'method', v: 'ALL', label: '전체' }, { group: 'method', v: 'sole', label: '수의계약 가능', n: c.sole }, { group: 'method', v: 'bid', label: '입찰(공매) 진행', n: c.bid }]) + '</div></div>';
    }
    h += '<div class="aucs-frow"><span class="aucs-fh">🏛️ 지방이전</span><div class="aucs-fchips">' +
      aucSelectionBar(f.reloc || 'ALL', [{ group: 'reloc', v: 'ALL', label: '전체' }, { group: 'reloc', v: 'Y', label: '🏛️ 이전지 수요', n: c.reloc }]) + '</div></div>';
    h += '<div class="aucs-frow"><span class="aucs-fh">감정가</span><div class="aucs-fchips">' +
      aucSelectionBar(f.size, [{ group: 'size', v: 'ALL', label: '전체' }, { group: 'size', v: 'small', label: '소액·중소형 (<' + esc(String(CFG.AUCTION_LARGE_MIN_EOK || 30)) + '억)', n: c.small }, { group: 'size', v: 'large', label: '대형 (≥' + esc(String(CFG.AUCTION_LARGE_MIN_EOK || 30)) + '억)', n: c.large }]) + '</div></div>';
    return h;
  }
  function aucRegionSelectHTML(cur) {
    var o = '<option value="ALL"' + (cur === 'ALL' ? ' selected' : '') + '>전체 지역</option>';
    o += '<option value="METRO"' + (cur === 'METRO' ? ' selected' : '') + '>수도권 (서울·경기)</option>';
    o += '<option value="LOCAL"' + (cur === 'LOCAL' ? ' selected' : '') + '>지방 (비수도권 15개 시·도)</option>';
    o += '<optgroup label="수도권">' + AUC_METRO.map(function (r) { return '<option value="' + r + '"' + (cur === r ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</optgroup>';
    o += '<optgroup label="지방 (비수도권)">' + AUC_LOCAL.map(function (r) { return '<option value="' + r + '"' + (cur === r ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</optgroup>';
    return o;
  }
  function aucSecSelectHTML(cur) {
    return '<option value="ALL"' + (cur === 'ALL' ? ' selected' : '') + '>전체 용도·재산종류</option>' +
      Object.keys(CFG.AUCTION_SECTORS || {}).map(function (k) {
        var S = CFG.AUCTION_SECTORS[k] || {};
        return '<option value="' + esc(k) + '"' + (cur === k ? ' selected' : '') + '>' + esc((S.icon || '') + ' ' + (S.label || k)) + '</option>';
      }).join('');
  }
  function aucSortSelectHTML(kind, cur) {
    var opts = [['dday', '매각기일 임박순'], ['safe_desc', '안전점수 높은순'], ['ratio_asc', '최저가율 낮은순'], ['ratio_desc', '최저가율 높은순'], ['fail_desc', '유찰 많은순'], ['fail_asc', '유찰 적은순'], ['appr_desc', '감정가 높은순'], ['appr_asc', '감정가 낮은순']];
    if (kind === 'onbid') opts = [['dday', '입찰마감 임박순']].concat(opts.slice(1));
    return opts.map(function (o) { return '<option value="' + o[0] + '"' + (cur === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
  }

  /* 9-2a. ⚖️ 경매검색 · 🏛️ 공매검색 (법원경매 / 온비드·기타 공매) */
  function viewAucSearch(kind) {
    stopAucMktRoll();
    if (!AUC_SEARCH[kind]) AUC_SEARCH[kind] = { region: 'ALL', sec: 'ALL', fail: 'ALL', ratio: 'ALL', due: 'ALL', size: 'ALL', sort: 'dday', q: '', shown: AUC_PAGE_STEP };
    var f = AUC_SEARCH[kind];
    if (kind === 'onbid' && !f.method) f.method = 'ALL';
    var all = aucAll().filter(function (a) { return aucKindOf(a) === kind; });
    var hit = all.filter(function (a) { return aucFilterPred(a, f); });
    hit = aucSortList(hit, f.sort);
    var locN = hit.filter(function (a) { return aucRegionClass(a.region) === 'local'; }).length;
    var metN = hit.filter(function (a) { return aucRegionClass(a.region) === 'metro'; }).length;
    var isCourt = kind === 'court';
    var title = isCourt ? '⚖️ 경매검색' : '🏛️ 공매검색';
    var sub = isCourt
      ? ('법원경매 물건 <b>' + cnt(all.length) + '건</b> — 지역(수도권·지방 시·도별) · 용도 · 유찰 · 최저가율 · 기일 필터와 정렬로 바로 찾기')
      : ('온비드·기타 공매 물건 <b>' + cnt(all.length) + '건</b> — 재산종류 · 처분방식 · 유찰 · 최저가율 · 기일 필터와 정렬로 바로 찾기');
    var h = pageHead(title, sub, '') +
      '<div class="aucs-bar">' +
        '<input type="search" id="aucq" class="aucs-q" autocomplete="off" placeholder="' + (isCourt ? '물건명·주소·법원·사건번호 검색' : '물건명·주소·기관 검색') + '" value="' + esc(f.q || '') + '" aria-label="경·공매 검색어">' +
        '<select id="aucRegionSel" aria-label="지역 선택">' + aucRegionSelectHTML(f.region) + '</select>' +
        '<select id="aucSecSel" aria-label="용도·재산종류 선택">' + aucSecSelectHTML(f.sec) + '</select>' +
        '<select id="aucSizeSel" aria-label="감정가 구간">' +
          '<option value="ALL"' + (f.size === 'ALL' ? ' selected' : '') + '>감정가 전체</option>' +
          '<option value="small"' + (f.size === 'small' ? ' selected' : '') + '>소액·중소형 (&lt;' + esc(String(CFG.AUCTION_LARGE_MIN_EOK || 30)) + '억)</option>' +
          '<option value="large"' + (f.size === 'large' ? ' selected' : '') + '>대형 (≥' + esc(String(CFG.AUCTION_LARGE_MIN_EOK || 30)) + '억)</option>' +
        '</select>' +
        '<select id="aucSortSel" aria-label="정렬">' + aucSortSelectHTML(kind, f.sort) + '</select>' +
        '<button type="button" class="sh-btn" id="aucReset">조건 초기화</button>' +
      '</div>' +
      '<div class="aucs-chips">' + aucFilterGroupsHTML(kind, f, all) + '</div>' +
      '<div class="aucs-sum"><b>' + cnt(hit.length) + '건</b>' + (hit.length !== all.length ? ' <span class="sh-sub2">/ 전체 ' + cnt(all.length) + '건</span>' : '') +
        ' · 지방(비수도권) <b>' + cnt(locN) + '건</b> (' + (hit.length ? Math.round(locN / hit.length * 1000) / 10 : 0) + '%) · 수도권 <b>' + cnt(metN) + '건</b>' +
        (isCourt ? ' · 법원경매' : ' · 공매(온비드 등)') +
      '</div>';
    if (!hit.length) {
      h += emptyBox('조건에 맞는 물건이 없습니다. 필터를 조정하거나 <b>조건 초기화</b>를 눌러 보세요.');
    } else {
      var lim = Math.min(hit.length, f.shown || AUC_PAGE_STEP);
      h += '<div class="sh-list aucs-list">' + hit.slice(0, lim).map(aucSearchRowHTML).join('') + '</div>';
      if (hit.length > lim) {
        h += '<div class="aucs-more"><span class="sh-sub2">전체 <b>' + cnt(hit.length) + '</b>건 중 ' + cnt(lim) + '건 표시</span> ' +
          '<button type="button" class="sh-btn" data-auc-more="' + kind + '">더 보기 +' + Math.min(AUC_PAGE_STEP, hit.length - lim) + '건</button></div>';
      }
    }
    h += '<div class="sh-note">· 경매검색 = 대법원 법원경매정보 수집분(법원경매), 공매검색 = 온비드 공매 공고 수집분(수의계약 가능·입찰 진행·입찰마감). ' +
      '감정가·최저입찰가·유찰 횟수는 수집 공고값, 최저가율은 최저입찰가 ÷ 감정가 계산값입니다. ' +
      '지방(비수도권 15개 시·도) = ' + esc(AUC_LOCAL.join('·')) + ' (수도권 = 서울·경기). 기일은 수집 시점 기준이므로 입찰 전 원문을 확인하세요.</div>';
    return '<div class="sh-page auc-search">' + h + '</div>';
  }

  /* 9-2a-2. 목록 행 클릭 → 물건 상세 · ⚖️ 권리분석 탭 바로 열기 (2026-12-21)
     기존에는 작은 요약 모달만 떠서 전문 분석으로 이어지지 않았습니다. 목록에서 누르면
     지도 상세 패널을 권리분석 탭으로 열고, 뒤로 가기로 목록에 돌아옵니다. */
  function openAucRightsFromList(id) {
    var s = st(), a = s && s.index && s.index[id];
    if (!a) { toast('물건 정보를 찾지 못했습니다.', true); return; }
    var host = $('#shellView');
    var backLabel = LAST_VIEW === 'auc-court' ? '경매검색' : (LAST_VIEW === 'auc-onbid' ? '공매검색' : (LAST_VIEW === 'auc-new' ? '신건·예정' : (LAST_VIEW === 'auc-cal' ? '매각·공매일정' : (LAST_VIEW === 'auc-fav' ? '관심물건' : (LAST_VIEW === 'auc-rights' ? '권리분석기' : '경·공매')))));
    MAPCTX = { view: LAST_VIEW || 'auc-court', scroll: host ? host.scrollTop : 0, id: id, backView: LAST_VIEW || '', backLabel: backLabel, rightsTab: true };
    closeDbModal();
    if (s && s.filters) s.filters.aucTab = 'rights';
    go('map');
    function openNow() {
      if (window.naiMap && window.naiMap.select) { try { window.naiMap.select(id, { pan: !!shHasCoord(a) }); } catch (e1) { /* noop */ } }
      var tb = document.querySelector('.auc-tab[data-auc-tab="rights"]');
      if (tb && !tb.classList.contains('is-active')) { try { tb.click(); } catch (e2) { /* noop */ } }
      if (window.NAI_AUC_AN && window.NAI_AUC_AN.tryMount) { try { window.NAI_AUC_AN.tryMount(); } catch (e3) { /* noop */ } }
    }
    setTimeout(function () {
      if (window.naiMap && window.naiMap.focusAssets && shHasCoord(a)) {
        try { window.naiMap.focusAssets([id], { label: a.name, mode: 'auction' }); } catch (e4) { /* noop */ }
      }
      if (s && s.map && s.map.relayout) { try { s.map.relayout(); } catch (e5) { /* noop */ } }
      openNow();
      setTimeout(openNow, 220);
    }, 100);
    paintMapBack();
  }

  /* 9-2b. 경·공매 물건 상세 모달 — 탭 목록에서 row 클릭 시 */
  function openAucDetailModal(id) {
    var s = st(), a = s && s.index && s.index[id];
    if (!a) { toast('물건 정보를 찾지 못했습니다.', true); return; }
    var ai = aucInfoOf(a) || {};
    var isCourt = aucKindOf(a) === 'court';
    var cells = [];
    function cl(k, v, cls) { cells.push('<div class="aucs-mcell' + (cls ? ' ' + cls : '') + '"><span>' + esc(k) + '</span><b>' + v + '</b></div>'); }
    cl('감정가', ai.appraisal !== null && ai.appraisal !== undefined ? esc(aucEokFine(ai.appraisal)) : '미확인');
    cl('최저입찰가', ai.minBid !== null && ai.minBid !== undefined ? esc(aucEokFine(ai.minBid)) : '미확인', 'ac');
    cl('최저가율', ai.ratio !== null && ai.ratio !== undefined ? ai.ratio + '%' : '미확인', 'ac');
    cl('유찰 횟수', ai.failsN !== null && ai.failsN !== undefined ? (ai.failsN === 0 ? '신건 (0회)' : ai.failsN + '회') : (ai.fails && ai.fails !== '미확인' ? esc(ai.fails) : '미확인'));
    if (ai.bidD) {
      var ddT = ai.dday < 0 ? ('기일 경과 D+' + Math.abs(ai.dday)) : (ai.dday === 0 ? 'D-DAY' : ('D-' + ai.dday));
      cl(isCourt ? '매각기일' : '입찰마감일', esc(ai.bidDate || ai.bidIso) + ' <span class="auc-hero-dd' + (ai.dday < 0 ? ' past' : (ai.dday <= 3 ? ' hot' : (ai.dday <= 7 ? ' warm' : ''))) + '">' + esc(ddT) + '</span>');
    } else {
      cl(isCourt ? '매각기일' : '입찰일·방식', esc(ai.bidDate || a.maturity_schedule || '미확인'));
    }
    if (isCourt) cl('법원·사건번호', esc([ai.court, ai.caseNo].filter(Boolean).join(' ') || '미확인') + (ai.itemNo ? ' · 물건 ' + esc(ai.itemNo) : ''));
    else if (ai.institution) cl('진행기관', esc(ai.institution));
    cl('용도', esc(ai.usage || aucSecLabel(a)));
    if (ai.area) cl('면적', esc(ai.area));
    cl('지역', esc(aucRegionLabel(a.region)) + (aucRegionClass(a.region) === 'local' ? ' <span class="aucs-tag local">지방</span>' : (aucRegionClass(a.region) === 'metro' ? ' <span class="aucs-tag metro">수도권</span>' : '')));
    cl('상태', esc(a.status || a.status_group || '미확인'));
    var body = '<div class="aucs-modal" data-auc-modal="' + esc(id) + '">' +
      '<div class="aucs-m-head">' +
        '<span class="badge auc">' + (isCourt ? '⚖️ 법원경매' : '🏛️ 공매') + '</span>' +
        '<span class="auc-sec-chip" style="--c:' + aucSecColor(a) + '">' + esc(aucSecIcon(a) + ' ' + aucSecLabel(a)) + '</span>' +
        '<span class="sh-chip' + (isSmallAuc(a) ? '' : ' hot') + '">' + (isSmallAuc(a) ? '소액·중소형' : '대형') + '</span>' +
      '</div>' +
      '<h3 class="aucs-m-title">' + esc(a.name) + '</h3>' +
      '<div class="aucs-m-addr">' + esc(a.address || '') + '</div>' +
      '<div class="aucs-mgrid">' + cells.join('') + '</div>' +
      (a.notes ? '<div class="aucs-notes">' + esc(pii(a.notes)).slice(0, 600) + '</div>' : '') +
      '<div class="aucs-macts">' +
        '<button type="button" class="sh-btn primary" data-auc-map="' + esc(id) + '" title="지도 탭으로 이동해 이 물건만 남기고 상세 패널을 엽니다">📍 지도에서 보기 · 상세 패널</button>' +
        aucFavStarHTML(id, true) +
        '<button type="button" class="sh-btn" data-auc-close="1">닫기</button>' +
      '</div>' +
      '<p class="sh-sub2 aucs-mfoot">값 등급: 감정가·최저입찰가·유찰·기일은 수집 공고값(확정), 최저가율은 계산값(실측)입니다. ' +
        '입찰보증금·권리관계는 지도 상세 패널의 경·공매 카드에서 확인하세요 (추정·미확인 구분 표시).</p>' +
    '</div>';
    var m = openDbModal((isCourt ? '⚖️ 법원경매' : '🏛️ 공매') + ' 물건 상세', body);
    var card = m.querySelector('.db-modal-card');
    if (card) card.classList.add('aucs-modal-card');
  }

  /* 탭 목록에서 지도 상세로 — 경·공매 모드를 유지한 채 그 물건만 남기고 상세 패널을 엽니다 (대형 포함) */
  function openAucMap(id) {
    var s = st(), a = s && s.index && s.index[id];
    if (!a) { toast('물건 정보를 찾지 못했습니다.', true); return; }
    if (!shHasCoord(a)) { toast('좌표가 없어 지도에서 위치를 확인할 수 없습니다.', true); return; }
    var host = $('#shellView');
    var backLabel = LAST_VIEW === 'auc-court' ? '경매검색' : (LAST_VIEW === 'auc-onbid' ? '공매검색' : (LAST_VIEW === 'auc-new' ? '신건·예정' : (LAST_VIEW === 'auc-cal' ? '매각·공매일정' : (LAST_VIEW === 'auc-fav' ? '관심물건' : '경·공매'))));
    MAPCTX = { view: LAST_VIEW || 'auc-court', scroll: host ? host.scrollTop : 0, id: id, backView: LAST_VIEW || '', backLabel: backLabel };
    closeDbModal();
    go('map');
    setTimeout(function () {
      if (window.naiMap && window.naiMap.focusAssets) {
        try { window.naiMap.focusAssets([id], { label: a.name, mode: 'auction' }); } catch (e4) { /* noop */ }
      }
      if (s && s.map && s.map.relayout) { try { s.map.relayout(); } catch (e3) { /* noop */ } }
    }, 90);
    paintMapBack();
  }

  /* 9-2c. 📌 신건·예정 — 유찰 0회 신건 + 입찰 기일이 남은 예정 물건 */
  function viewAucNew() {
    stopAucMktRoll();
    var f = AUC_NEW;
    var all = aucAll().filter(function (a) {
      if (f.kind !== 'ALL' && aucKindOf(a) !== f.kind) return false;
      return aucRegionHit(a, f.region);
    });
    var fresh = aucSortList(all.filter(function (a) { var ai = aucInfoOf(a) || {}; return ai.failsN === 0; }), 'dday');
    var upcoming = aucSortList(all.filter(function (a) { var ai = aucInfoOf(a) || {}; return ai.dday !== null && ai.dday !== undefined && ai.dday >= 0; }), 'dday');
    var locF = fresh.filter(function (a) { return aucRegionClass(a.region) === 'local'; }).length;
    var locU = upcoming.filter(function (a) { return aucRegionClass(a.region) === 'local'; }).length;
    var h = pageHead('📌 신건·예정', '유찰 0회 <b>신건</b>과 입찰 기일이 남은 <b>예정 물건</b> — 법원경매·공매(온비드)를 모아 봅니다', '') +
      '<div class="aucs-frow aucs-nfrow"><span class="aucs-fh">구분</span><div class="aucs-fchips">' +
        aucSelectionBar(f.kind, [{ group: 'newk', v: 'ALL', label: '전체' }, { group: 'newk', v: 'court', label: '⚖️ 법원경매' }, { group: 'newk', v: 'onbid', label: '🏛️ 공매' }]) +
      '</div></div>' +
      '<div class="aucs-frow"><span class="aucs-fh">지역</span><div class="aucs-fchips">' +
        aucSelectionBar(f.region, [{ group: 'newr', v: 'ALL', label: '전체' }, { group: 'newr', v: 'METRO', label: '수도권' }, { group: 'newr', v: 'LOCAL', label: '지방(비수도권)' }]) +
      '</div></div>' +
      '<div class="sh-kpis auc-kpis">' +
        kpiCard('🆕 신건 (유찰 0회)', cnt(fresh.length) + '건', '지방 ' + cnt(locF) + '건 (' + (fresh.length ? Math.round(locF / fresh.length * 100) : 0) + '%)') +
        kpiCard('⏳ 입찰 예정 (기일 미도래)', cnt(upcoming.length) + '건', '지방 ' + cnt(locU) + '건 (' + (upcoming.length ? Math.round(locU / upcoming.length * 100) : 0) + '%)') +
      '</div>';
    function band(id, title, hint, list, shown, moreKey) {
      var b = '<div class="sh-band"><div class="sh-band-h"><b>' + esc(title) + '</b><span class="sh-band-n">' + cnt(list.length) + '건</span><span class="sh-band-s">' + esc(hint) + '</span></div>';
      if (!list.length) return b + '<div class="sh-band-empty">조건에 맞는 물건이 없습니다.</div></div>';
      var lim = Math.min(list.length, shown);
      b += '<div class="sh-list aucs-list">' + list.slice(0, lim).map(aucSearchRowHTML).join('') + '</div>';
      if (list.length > lim) b += '<div class="aucs-more"><span class="sh-sub2">' + cnt(lim) + '건 표시 / ' + cnt(list.length) + '건</span> <button type="button" class="sh-btn" data-auc-more="' + esc(moreKey) + '">더 보기 +' + Math.min(30, list.length - lim) + '건</button></div>';
      return b + '</div>';
    }
    h += band('fx', '🆕 신건 — 유찰 0회 첫 입찰', '유찰이 없어 첫 기일인 물건 · 기일 임박순', fresh, f.shownFresh, 'fresh');
    h += band('up', '⏳ 예정 물건 — 입찰 기일 예정', '기일이 오늘 이후로 남은 물건 (신건 포함) · 기일 임박순', upcoming, f.shownUp, 'upcoming');
    h += '<div class="sh-note">· 신건 = 유찰 0회(수집 공고의 유찰횟수 기준). 예정 = 입찰 기일(D-day)이 오늘 이후인 물건. ' +
      '기일이 등록되지 않은 물건은 기일 인덱스에 없어 예정에서 빠집니다. 기일 변경·유찰이 있을 수 있으니 입찰 전 원문을 확인하세요.</div>';
    return '<div class="sh-page auc-new">' + h + '</div>';
  }

  /* 9-2d. 📅 매각·공매일정 — 매각기일·입찰마감일 달력 + 날짜별 일정 */
  function aucCalYM(offset) {
    var y = Number(AUC_CAL.ym.slice(0, 4)), m = Number(AUC_CAL.ym.slice(5, 7));
    var d = new Date(y, m - 1 + offset, 1);
    AUC_CAL.ym = d.getFullYear() + '-' + (('0' + (d.getMonth() + 1)).slice(-2));
    AUC_CAL.day = '';
  }
  function viewAucCal() {
    stopAucMktRoll();
    var today = new Date(); today.setHours(0, 0, 0, 0);
    if (!AUC_CAL.ym) AUC_CAL.ym = today.getFullYear() + '-' + (('0' + (today.getMonth() + 1)).slice(-2));
    var y = Number(AUC_CAL.ym.slice(0, 4)), m = Number(AUC_CAL.ym.slice(5, 7));
    var all = aucAll();
    var monthRows = [], allDated = 0, noDate = 0;
    all.forEach(function (a) {
      var ai = aucInfoOf(a) || {};
      if (!ai.bidD || !ai.bidIso) { noDate++; return; }
      allDated++;
      if (ai.bidIso.slice(0, 7) === AUC_CAL.ym) monthRows.push({ a: a, ai: ai, iso: ai.bidIso, d: ai.bidD, dd: ai.dday });
    });
    var byDate = {};
    monthRows.forEach(function (x) { (byDate[x.iso] = byDate[x.iso] || []).push(x); });
    Object.keys(byDate).forEach(function (k) { byDate[k] = aucSortList(byDate[k].map(function (x) { return x.a; }), 'dday').map(function (a) { var ai = aucInfoOf(a) || {}; return { a: a, ai: ai, iso: ai.bidIso, d: ai.bidD, dd: ai.dday }; }); });
    var first = new Date(y, m - 1, 1);
    var startDow = first.getDay(), daysInMonth = new Date(y, m, 0).getDate();
    var DOW = ['일', '월', '화', '수', '목', '금', '토'];
    var cal = '<div class="aucs-cal"><div class="aucs-cal-head">' +
      '<button type="button" class="sh-btn" data-auc-cal-nav="-1" aria-label="이전 달">‹ 이전 달</button>' +
      '<b>' + y + '년 ' + m + '월</b>' +
      '<button type="button" class="sh-btn" data-auc-cal-nav="1" aria-label="다음 달">다음 달 ›</button>' +
      (AUC_CAL.day ? '<button type="button" class="sh-btn" data-auc-cal-day="ALL">' + esc(AUC_CAL.day.slice(5).replace('-', '/')) + ' 선택 해제</button>' : '') +
      '</div><div class="aucs-cal-grid">' +
      DOW.map(function (d, i) { return '<div class="aucs-cal-dow' + (i === 0 ? ' sun' : (i === 6 ? ' sat' : '')) + '">' + d + '</div>'; }).join('');
    for (var i = 0; i < startDow; i++) cal += '<div class="aucs-cal-cell empty"></div>';
    for (var d = 1; d <= daysInMonth; d++) {
      var iso = AUC_CAL.ym + '-' + (('0' + d).slice(-2));
      var n = byDate[iso] ? byDate[iso].length : 0;
      var dObj = new Date(y, m - 1, d);
      var dd = daysFromToday(dObj);
      var cls = n ? (' has' + (dd < 0 ? ' pastd' : (dd === 0 ? ' todayd' : (dd <= 7 ? ' soond' : '')))) : '';
      if (dfy(iso, today)) cls += ' istoday';
      if (AUC_CAL.day === iso) cls += ' sel';
      cal += '<button type="button" class="aucs-cal-cell' + cls + '" data-auc-cal-day="' + iso + '"' + (n ? '' : ' disabled aria-disabled="true"') + ' title="' + iso + ' · ' + n + '건">' +
        '<span class="d">' + d + '</span>' + (n ? '<span class="n">' + n.toLocaleString('ko-KR') + '</span>' : '') + '</button>';
    }
    cal += '</div></div>';
    function dfy(iso, t) { return iso === (t.getFullYear() + '-' + (('0' + (t.getMonth() + 1)).slice(-2)) + '-' + (('0' + t.getDate()).slice(-2))); }

    /* 날짜별 일정 */
    var dates = Object.keys(byDate).sort();
    if (AUC_CAL.day) dates = dates.filter(function (k) { return k === AUC_CAL.day; });
    var listH = '';
    var PER_DAY = AUC_CAL.day ? 400 : 6;
    dates.forEach(function (iso) {
      var rows = byDate[iso];
      var dObj = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
      var dd = daysFromToday(dObj);
      var ddTxt = dd === 0 ? 'D-DAY' : (dd < 0 ? 'D+' + Math.abs(dd) : 'D-' + dd);
      var head = '<div class="aucs-calday-h"><b>' + Number(iso.slice(5, 7)) + '월 ' + Number(iso.slice(8, 10)) + '일 (' + DOW[dObj.getDay()] + ')</b>' +
        '<span class="auc-hero-dd' + (dd < 0 ? ' past' : (dd <= 3 ? ' hot' : (dd <= 7 ? ' warm' : ''))) + '">' + ddTxt + '</span>' +
        '<span class="sh-band-n">' + cnt(rows.length) + '건</span></div>';
      var show = rows.slice(0, PER_DAY);
      listH += '<div class="aucs-calday">' + head +
        '<div class="sh-list aucs-list">' + show.map(function (x) { return aucSearchRowHTML(x.a); }).join('') + '</div>' +
        (rows.length > PER_DAY ? '<div class="aucs-more"><span class="sh-sub2">' + cnt(PER_DAY) + '건 표시 / ' + cnt(rows.length) + '건 — ' + (AUC_CAL.day ? '경매검색' : '날짜를 눌러') + ' 전체 보기</span></div>' : '') +
        '</div>';
    });
    if (!listH) listH = emptyBox('이 달에 매각기일·입찰마감일이 등록된 물건이 없습니다.' + (AUC_CAL.day ? ' <b>날짜 선택 해제</b>를 눌러 보세요.' : ' 다른 달을 선택해 보세요.'));
    var up7 = 0, up30 = 0;
    all.forEach(function (a) { var ai = aucInfoOf(a) || {}; if (ai.dday !== null && ai.dday !== undefined && ai.dday >= 0) { if (ai.dday <= 7) up7++; if (ai.dday <= 30) up30++; } });
    var h = pageHead('📅 매각·공매일정', '매각기일·입찰마감일 기준 — 달력에서 날짜를 고르면 그날 일정을, 물건을 누르면 상세를 엽니다', '') +
      '<div class="aucs-sum"><b>D-7 이내 ' + cnt(up7) + '건</b> · D-30 이내 ' + cnt(up30) + '건 · 전체 ' + cnt(allDated) + '건 기일 등록 (' + cnt(all.length) + '건 중 기일 미등록 ' + cnt(noDate) + '건)</div>' +
      cal +
      '<h3 class="sh-h3">' + y + '년 ' + m + '월 일정' + (AUC_CAL.day ? ' — <b>' + Number(AUC_CAL.day.slice(5, 7)) + '/' + Number(AUC_CAL.day.slice(8, 10)) + '</b>' : '') + ' <span class="sh-h3s">' + (AUC_CAL.day ? '선택한 날짜 · ' + cnt(dates.length ? byDate[dates[0]].length : 0) + '건' : '날짜별 · 많은 날은 물건 일부만 표시') + '</span></h3>' +
      listH +
      '<div class="sh-note">· 기일은 대법원 법원경매정보 기일 인덱스(window.NAI_AUC_BID_DATES)와 온비드 공고의 입찰마감일 기준입니다. ' +
      '기일이 등록되지 않은 물건은 일정에 나오지 않습니다 (추정값을 만들지 않음). 기일변경·취소·유찰이 있을 수 있어 입찰 전 원문을 확인하세요.</div>';
    return '<div class="sh-page auc-cal">' + h + '</div>';
  }

  /* 9-2e. ⭐ 관심물건 — localStorage 저장 (계정·서버 저장 아님) */
  function viewAucFav() {
    stopAucMktRoll();
    var ids = aucFavIds();
    var s = st(), idx = (s && s.index) || {};
    var items = [];
    ids.forEach(function (id) { var a = idx[id]; if (a && isAuc(a)) items.push(a); });
    var locN = items.filter(function (a) { return aucRegionClass(a.region) === 'local'; }).length;
    var h = pageHead('⭐ 관심물건', '목록·상세에서 <b>☆ 관심</b>을 누른 경·공매 물건 — 이 브라우저(localStorage)에 저장됩니다', '');
    if (!items.length) {
      h += emptyBox('아직 관심 저장한 물건이 없습니다.<br>⚖️ <b>경매검색</b> · 🏛️ <b>공매검색</b> · 📌 <b>신건·예정</b> · 🗺️ <b>통합 지도</b> 목록·상세의 <b>☆ 관심</b> 버튼을 누르면 여기에 모입니다.');
    } else {
      h += '<div class="aucs-sum"><b>' + cnt(items.length) + '건</b> 저장 · 지방(비수도권) <b>' + cnt(locN) + '건</b> (' + Math.round(locN / items.length * 100) + '%) · 수도권 ' + cnt(items.length - locN) + '건</div>' +
        '<div class="sh-list aucs-list">' + items.map(aucSearchRowHTML).join('') + '</div>';
    }
    h += '<div class="sh-note">· 관심물건은 서버·계정에 저장하지 않고 이 브라우저의 localStorage(키: <code>' + esc(AUC_FAV_KEY) + '</code>)에만 남습니다. ' +
      '다른 기기·브라우저에서는 보이지 않으며, 브라우저 데이터를 지우면 함께 사라집니다.</div>';
    return '<div class="sh-page auc-fav">' + h + '</div>';
  }

  /* 9-2f. 🎯 유찰 레이더 — auc_radar.js 가 전수 평가·추천 카드를 그립니다 (2026-12-23) */
  function viewAucRadar() {
    stopAucMktRoll();
    if (!window.NAI_AUC_RADAR) {
      return '<div class="sh-page auc-radar"><div class="sh-empty">유찰 레이더 모듈을 불러오지 못했습니다 — 새로고침해 주세요.</div></div>';
    }
    try {
      return '<div class="sh-page auc-radar">' + window.NAI_AUC_RADAR.html() + '</div>';
    } catch (e) {
      return '<div class="sh-page auc-radar"><div class="sh-empty">유찰 레이더를 그리지 못했습니다.<br><code>' + esc(String(e && e.message || e)) + '</code></div></div>';
    }
  }

  /* 9-2f-1. 🏛️ 지방이전 주거수요 · 서울 공실 — reloc_demand.js (2026-12-31) */
  function viewAucReloc() {
    stopAucMktRoll();
    if (!window.NAI_RELOC_API) {
      return '<div class="sh-page auc-reloc"><div class="sh-empty">지방이전·공실 모듈을 불러오지 못했습니다 — 새로고침해 주세요.</div></div>';
    }
    try {
      return '<div class="sh-page auc-reloc">' + window.NAI_RELOC_API.viewHTML() + '</div>';
    } catch (e) {
      return '<div class="sh-page auc-reloc"><div class="sh-empty">지방이전·공실 화면을 그리지 못했습니다.<br><code>' + esc(String(e && e.message || e)) + '</code></div></div>';
    }
  }

  /* 9-2g. 📊 매입가 기준 수익성 · 밸류애드 순위 — score.js (2026-12-23) */
  function viewScore() {
    if (!window.NAI_SCORE) return '<div class="sh-page score-page"><div class="sh-empty">순위 모듈을 불러오지 못했습니다 — 새로고침해 주세요.</div></div>';
    try {
      return '<div class="sh-page score-page">' + window.NAI_SCORE.rankBlockHTML() +
        '<p class="sc-note" style="margin-top:10px">자료 기준: 딜브릿지 물건 목록(현재 불러온 데이터) · 용적률 조사본 2026-12-23 · 오피스 임대료·공실 RSquare 2026 Q3 권역×5규모(T3) · Exit Cap 2026 3Q(BBD는 젠스타 서울 4.2% 대용치) · 물류 시장 대시보드(딜브릿지 리서치 2026 2Q · Rsquare 25.4Q). 섹터 탭(오피스·물류·호텔)별로 매입가·연면적·시장 지표가 확인되는 물건만 순위에 올립니다.</p></div>';
    } catch (e) {
      return '<div class="sh-page score-page"><div class="sh-empty">순위를 그리지 못했습니다.<br><code>' + esc(String(e && e.message || e)) + '</code></div></div>';
    }
  }

  /* 9-2h. 📈 역산 매각가 · 매도인 IRR 우선순위 — exit.js (2026-12-28 · 캐피탈마켓 cm-exit 이식)
     물건 전체를 일괄 계산하므로 화면을 그린 뒤 NAI_EXIT.mount 가 청크 단위로 계산하며 집계·표를 채웁니다. */
  function viewExit() {
    if (!window.NAI_EXIT) return '<div class="sh-page score-page"><div class="sh-empty">역산 매각가 모듈을 불러오지 못했습니다 — 새로고침해 주세요.</div></div>';
    try {
      return '<div class="sh-page score-page" id="exitRoot">' + window.NAI_EXIT.rankBlockHTML() +
        '<p class="sc-note" style="margin-top:10px">자료 기준: 딜브릿지 물건 목록(현재 불러온 데이터) · 용적률 조사본 2026-12-24(130건) · 오피스 임대료·공실 RSquare 2026 Q3 권역×5규모 · Exit Cap 2026 3Q · 물류 시장 대시보드(딜브릿지 리서치 2026 2Q · Rsquare 25.4Q) · 렌트롤 실측(INNO88·김포 고촌 KMTC) · 지구단위계획 고시 검증 22건. 오피스·물류·호텔 물건만 순위에 올립니다(경·공매 제외).</p></div>';
    } catch (e) {
      return '<div class="sh-page score-page"><div class="sh-empty">역산 매각가 표를 그리지 못했습니다.<br><code>' + esc(String(e && e.message || e)) + '</code></div></div>';
    }
  }

  function viewAucHome() {
    stopAucMktRoll();
    var s = st();
    var base = (s && s.base) || [];
    /* 2026-12-20 개편 — 경·공매 홈은 소액·중소형(감정가 30억 미만)만 보여 줍니다. */
    var auc = base.filter(isSmallAuc);
    var largeN = base.filter(isLargeAuc).length;
    var H = aucHomeCounts(auc);
    var up = [], past = [], nodate = 0;
    auc.forEach(function (a) {
      var m = parseBidMeta(a);
      if (!m) { nodate++; return; }
      var dd = daysFromToday(m.d);
      var row = { a: a, m: m, d: m.d, dd: dd, hm: m.hm || '' };
      if (dd < 0) past.push(row); else up.push(row);
    });
    var byWhen = function (x, y) {
      if (x.dd !== y.dd) return x.dd - y.dd;
      if (x.hm !== y.hm) return String(x.hm).localeCompare(String(y.hm));
      return (aucAppraisal(y.a, y.m) || 0) - (aucAppraisal(x.a, x.m) || 0);   /* 같은 기일이면 큰 물건 먼저 */
    };
    up.sort(byWhen);
    past.sort(function (x, y) { return y.dd - x.dd; });
    var pastTotal = past.length;
    var g1 = up.filter(function (x) { return x.dd <= 7; });
    var g2 = up.filter(function (x) { return x.dd >= 8 && x.dd <= 30; });
    var g3 = up.filter(function (x) { return x.dd >= 31; });
    var src = window.NAI_AUC_BID_DATES || {};

    var body = '';

    /* ① 히어로 + 📊 경·공매 분기별 마켓 리포트 배너 (상업용 홈 hh-report 스타일) */
    body += '<div class="sh-hero auc"><div class="sh-hero-txt"><h2>🔨 경·공매</h2>' +
      '<p>법원경매 · 온비드 공매 중 감정가 30억원 미만 <b>소액·중소형 ' + cnt(auc.length) + '건</b> — 용도 섹터·법원별 집계와 분기 지표로 바로 찾기</p>' +
      '<button type="button" class="hh-report auc-report-banner" data-auc-report="summary" title="2026 3Q 경·공매 분기별 마켓 리포트 열기">' +
      '<span class="hr-i">📊</span>' +
      '<span class="hr-t"><b>2026 3Q 경·공매 분기별 마켓 리포트<span class="hr-new">NEW</span></b>' +
      '<em>주거 · 근린·상가 · 토지·기타 · 공매(온비드·신탁·PF) · 4Q·2027 전망</em></span>' +
      '<span class="hr-go">바로 보기 →</span></button>' +
      '</div></div>';

    /* ② KPI — 카드를 누르면 해당 조건의 경·공매 물건 목록으로 이동 */
    var f2pct = H.f2 ? Math.round(H.low50 / H.f2 * 100) : 0;
    body += '<div class="sh-kpis auc-kpis">' +
      aucKpiBtn('all', '전체 경·공매 DB', cnt(auc.length) + '건', '소액·중소형 풀 · 감정가 30억 미만' + (largeN ? ' · 대형 ' + cnt(largeN) + '건은 상업용 모드' : ''), 'primary') +
      aucKpiBtn('upcoming', '입찰예정 (신건)', cnt(H.f0) + '건', '유찰 0회 · 첫 입찰 대기', '') +
      aucKpiBtn('fail1', '1회 유찰', cnt(H.f1) + '건', '다음 기일 재입찰 대기', '') +
      aucKpiBtn('fail2', '2회 이상 유찰', cnt(H.f2) + '건', '최저가율 50% 이하 ' + cnt(H.low50) + '건(' + f2pct + '%)', 'hot') +
      '</div>';

    /* ②-b 🏛️ 지방이전 주거수요 · 서울 공실 카드 (reloc_demand.js, 2026-12-31) — 누르면 auc-reloc 화면 */
    if (window.NAI_RELOC_API) { try { body += window.NAI_RELOC_API.homeCardHTML(); } catch (eRlH) { /* noop */ } }

    /* ③ 법원·기관별 / 용도 섹터별 건수 + 최저가율 분포 — 클릭하면 해당 필터로 이동 */
    var courtList = Object.keys(H.courts).map(function (k) { return { name: k, n: H.courts[k] }; })
      .filter(function (x) { return x.name !== '기타 법원' && x.name !== '기타'; })
      .sort(function (a, b) { return b.n - a.n || a.name.localeCompare(b.name); });
    var courtTop = courtList.slice(0, 12);
    var courtRest = courtList.slice(12).reduce(function (n, x) { return n + x.n; }, 0);
    var courtHtml = courtTop.map(function (c) {
      return '<button type="button" class="auc-count-chip" data-auc-court="' + esc(c.name) + '" title="' + esc(c.name) + ' 물건만 보기">' +
        '<span>' + esc(aucCourtShort(c.name)) + '</span><b>' + cnt(c.n) + '</b></button>';
    }).join('');
    if (courtRest) courtHtml += '<span class="auc-count-rest">그 외 ' + cnt(courtRest) + '건</span>';
    var courtKnown = auc.length - H.unknownCourt;

    var secKeys = Object.keys(CFG.AUCTION_SECTORS || {});
    var secHtml = secKeys.map(function (k) {
      var S = CFG.AUCTION_SECTORS[k] || {};
      var n = H.sectors[k] || 0;
      var pct = auc.length ? Math.round(n / auc.length * 1000) / 10 : 0;
      return '<button type="button" class="auc-sec-count" data-auc-sec="' + esc(k) + '" style="--c:' + esc(S.color || '#64748b') + '" title="' + esc(S.label || k) + ' 물건만 보기">' +
        '<span class="isc">' + esc(S.icon || '🏷️') + '</span><span class="lb">' + esc(S.label || k) + '</span><b>' + cnt(n) + '</b>' +
        '<span class="bar"><i style="width:' + pct + '%"></i></span></button>';
    }).join('');

    var qHtml = [
      ['ratio:r30', '~30%', H.ratio.r30], ['ratio:r30_50', '30~50%', H.ratio.r30_50], ['ratio:r50_70', '50~70%', H.ratio.r50_70], ['ratio:r70', '70%~', H.ratio.r70],
      ['fail:new', '신건', H.f0], ['fail:1_2', '유찰 1~2회', H.f12], ['fail:3_5', '유찰 3~5회', H.f35], ['fail:6', '유찰 6회↑', H.f6]
    ].map(function (x) {
      return '<button type="button" class="auc-qchip" data-auc-quick="' + x[0] + '">' + esc(x[1]) + ' <b>' + cnt(x[2]) + '</b></button>';
    }).join('');

    body += '<div class="auc-cnt-grid">' +
      '<div class="auc-cnt-card"><div class="auc-cnt-h"><h3>⚖️ 법원별 건수</h3><span>소액·중소형 ' + cnt(auc.length) + '건 중 법원 확인 ' + cnt(courtKnown) + '건' +
        (H.unknownCourt ? ' · 미확인 ' + cnt(H.unknownCourt) + '건' : '') + '</span></div>' +
        '<div class="auc-count-chips">' + courtHtml + '</div>' +
        '<p class="sh-sub2 auc-cnt-note">버튼을 누르면 해당 법원 물건만 물건검색 목록에 표시됩니다. 공매(온비드·신탁)는 감정가 30억원 이상 대형으로 상업용 모드에 있습니다. 법원은 기일 인덱스·물건 id 법원코드 기준.</p></div>' +
      '<div class="auc-cnt-card"><div class="auc-cnt-h"><h3>🏷️ 용도 섹터별 건수</h3><span>경·공매 용도 9개 섹터 · 누르면 해당 섹터만</span></div>' +
        '<div class="auc-sec-counts">' + secHtml + '</div>' +
        '<div class="auc-qrow"><span class="auc-qh">💸 최저가율 분포</span><span class="auc-qrow-in">' + qHtml + '</span></div>' +
        '<p class="sh-sub2 auc-cnt-note">용도 섹터는 공개 응답의 물건명·용도 단서로 판별합니다(물건용도 상세 facts는 비공개). 버튼을 누르면 상단 경·공매 용도 필터가 그 섹터로 바뀝니다.</p></div>' +
      '</div>';

    /* ④ 섹터별 시장 지표 — 자동 롤링 + 섹터 칩 전환 */
    var mk = aucMktData();
    var mkTotal = mk.reduce(function (n, x) { return n + ((x.metrics || []).length); }, 0);
    body += '<section class="auc-mkt-sec" id="aucMktSec"><div class="auc-mkt-head">' +
      '<h3 class="sh-h3">📊 섹터별 시장 지표 <span class="sh-h3s">' + mk.length + '개 섹터 · 지표 ' + mkTotal + '개 · 2026 3Q / 최신 2026-11</span></h3>' +
      '<span class="auc-mkt-hint">카드가 5초마다 다른 지표로 넘어갑니다 · 점을 누르면 바로 전환 · 카드를 누르면 리포트 해당 섹터로</span></div>' +
      '<div id="aucMktHost">' + aucMktInnerHTML() + '</div>' +
      '<div class="auc-mkt-fold"><details class="sh-past auc-stats-fold"><summary>📊 권역별 주택·경·공매 지표 표 <b>12개 권역</b> — 집값 · 거래량 · 전세가율 · 월세전환율 · 낙찰가율</summary>' +
      '<div id="shAucHomeStats" class="sh-stats"><div class="sh-empty">권역별 지표를 불러오는 중…</div></div></details></div>' +
      '</section>';

    /* ④-b 🧮 DB 자체 지표 · 거래량 (auction_market_db.js, 2026-12-20) — 우리 DB로 계산한 값만 */
    body += '<div id="shAucHomeDb" class="sh-auc-home-db"></div>';

    /* ⑤ 📰 경·공매 아티클 — 상업용 모드 홈처럼 최신 아티클을 바로 노출. 전체 목록·검색은 모달로 엽니다. */
    body += '<div class="auc-home-art"><div class="auc-home-art-h">' +
      '<h3 class="sh-h3">📰 경·공매 아티클 <span class="sh-h3s">데일리 브리핑 · 법원경매 · 온비드/캠코 공매 · 전세·HUG · 규제·세제</span></h3>' +
      '<button type="button" class="sh-btn" data-auc-open-list="1">전체 아티클 검색 →</button></div>' +
      '<div id="shAucHomeArt" class="auc-art-body"><div class="sh-empty">아티클을 불러오는 중…</div></div></div>';

    /* ⑤-b 📅 2주 입찰 캘린더 스트립 — 요이땅(yoiddang) '다가오는 경매' 참고 (2026-12-21).
       auction_bid_dates.js 의 일자별 실제 기일 건수(추정 없음) · 오늘부터 14일 · 수집 구간 밖은 '미수집'
       · 날짜 칩 클릭 → 피건검색 해당 입찰일 필터로 이동(aucDateGo) */
    body += '<h3 class="sh-h3">📅 2주 입찰 캘린더 <span class="sh-h3s">오늘부터 14일 · 법원경매 기일 건수(전국) · 날짜를 누르면 그날 입찰일 물건만 보기</span></h3>' +
      '<div class="auc-bidstrip-wrap">' + aucBidStripHTML(auc) + '</div>' +
      '<p class="sh-sub2 auc-bd-note">일자별 건수는 ' + esc(src.src || '대법원 법원경매정보') + ' 기일 인덱스(' + esc(src.asof || '') + ' 수집 · ' + cnt(src.count || 0) + '건) 기준 <b>전국 기일 건수</b>입니다. ' +
      '<b>등재 N</b>은 이 화면 DB(소액·중소형)에 있고 그 날이 기일인 물건 수 — 날짜를 누르면 그날 입찰일 물건만 물건검색에 표시합니다. ' +
      '<b>기일 없음</b>은 수집 구간 안임에도 기일이 없는 날(주말·공휴일 등), <b>미수집</b>은 법원경매정보 조회 기간(기준일부터 2주) 밖입니다. 추정값을 넣지 않습니다. ' +
      '이 DB 물건의 입찰일은 기일 인덱스와 일치하는 물건만 최신 기일로 갱신되고, 나머지는 11월 수집 스냅샷 값입니다.</p>';

    /* ⑥ 입찰 기일 D-day — ① D-7 이내 ② D-8~30 ③ D-31 이후 — 지난 기일은 보드에서 빼고 '마감'으로 따로 셉니다. */
    body += '<h3 class="sh-h3">⏳ 입찰 기일 D-day <span class="sh-h3s">마감임박 순 · 지난 기일 제외</span></h3>';
    if (up.length) {
      body += ddayBand('① 7일 이내', g1, 'D-7 이내 — 이번 주 안에 입찰');
      body += ddayBand('② 8~30일', g2, 'D-8 ~ D-30 — 다음 기일 준비');
      body += ddayBand('③ 30일 초과', g3, 'D-31 이후 — 중장기 스크리닝');
    } else if (auc.length) {
      body += emptyBox('입찰일이 확인된 물건이 앞으로 30일 안에 없습니다. ' +
        '<b>입찰일 미등록 ' + cnt(nodate) + '건 — 자료 보강 중</b>' +
        (pastTotal ? ' · 지난 기일 ' + cnt(past.length) + '건은 마감으로 분류' : '') +
        '. <b>물건검색</b>에서 전체 경·공매를 보세요.');
    } else {
      body += emptyBox('경·공매 물건이 없습니다. <b>물건검색</b>에서 다시 확인하세요.');
    }
    if (past.length) {
      body += '<details class="sh-past"><summary>지난 기일 <b>' + cnt(past.length) + '건</b> — 마감(기일 경과)</summary>' +
        '<div class="sh-dday-wrap past-wrap">' + past.slice(0, 24).map(function (x) {
          return '<button type="button" class="sh-dday past" data-asset="' + esc(x.a.id) + '">' +
            '<span class="dd-d">' + aucBidLabel(x.dd) + '</span>' +
            '<span class="dd-n">' + esc(x.a.name) + '</span>' +
            '<span class="dd-m">' + esc([aucSecLabel(x.a), x.a.region].filter(Boolean).join(' · ')) + '</span>' +
            '<span class="dd-t">' + (x.d.getMonth() + 1) + '/' + x.d.getDate() + ' 기일 경과</span></button>';
        }).join('') + (past.length > 24 ? '<span class="dd-more">외 ' + cnt(past.length - 24) + '건</span>' : '') + '</div></details>';
    }

    /* ⑦ 접수·의뢰 */
    body += '<h3 class="sh-h3">📥 접수·의뢰</h3><div class="sh-tools-line">' +
      '<button type="button" class="sh-btn" data-home-act="register">경·공매 물건 접수</button>' +
      '<button type="button" class="sh-btn" data-home-act="tr">임차·매입 의뢰</button>' +
      '<button type="button" class="sh-btn" data-home-act="openAucList">🔎 전체 아티클 검색</button></div>';

    body += '<div class="sh-note">경·공매 수치는 <b>온비드 공고 · 법원경매정보 수집분</b> 기준입니다.' +
      (src.count ? ' 입찰일 출처: ' + esc(src.src || '법원경매정보') + ' ' + esc(src.asof || '') + ' 수집' +
        (src.period ? ' (' + esc(src.period) + ')' : '') + ' · ' + cnt(src.count) + '건.' : '') +
      ' 기일변경·취소·유찰이 있을 수 있어 입찰 전 온비드 원문과 등기부등본을 다시 확인하세요. (감정가·최저입찰가·유찰 횟수는 물건 상세에서 확인) ' +
      '섹터별 시장 지표·분기 리포트는 공개 통계(지지옥션·대법원 매각통계·온비드·한국부동산원 등)에 기준일·출처를 붙였습니다.</div>';
    return '<div class="sh-page auc-home">' + body + '</div>';
  }

  function ddayBand(title, rows, hint) {
    var h = '<div class="sh-band"><div class="sh-band-h"><b>' + esc(title) + '</b>' +
      '<span class="sh-band-n">' + cnt(rows.length) + '건</span>' +
      '<span class="sh-band-s">' + esc(hint) + '</span></div>';
    if (!rows.length) {
      return h + '<div class="sh-band-empty">이 구간에 입찰일이 확인된 물건이 없습니다 — 자료 보강 중</div></div>';
    }
    /* 같은 사건(다세대·일괄매각)이 카드 12장을 다 차지하지 않게 사건당 1장까지만 */
    var perCase = {}, pick = [];
    for (var i = 0; i < rows.length && pick.length < 12; i++) {
      var ck = rows[i].m.caseNo || rows[i].a.id;
      perCase[ck] = (perCase[ck] || 0) + 1;
      if (perCase[ck] <= 1) pick.push(rows[i]);
    }
    h += '<div class="sh-dday-wrap">' + pick.map(aucBidCard).join('') + '</div>';
    if (rows.length > 12) h += '<div class="sh-band-more">외 ' + cnt(rows.length - 12) + '건 — 물건검색에서 전체 보기</div>';
    return h + '</div>';
  }

  /* 9-2. 경·공매 권리분석기 — 2026-12-20 경·공매 전용으로 새로 구성 (auction_analyzer.js)
     상업용 구성(밸류에이션·권리분석(commercial)·RFP·파트너 매칭)을 그대로 쓰지 않고
     [입찰 안전성 판정 → 등기·말소기준·인수/소멸 → 임차인·대항력 → 예상 배당 → 비용·수익 계산 → 매도가·임대 → 자료실 → AI] 흐름으로 만든 전용 화면입니다. */
  function viewAucRights() {
    return pageHead('⚖️ 경·공매 권리분석기', '① 권리·말소기준 ② 주변 시세(실거래) ③ 적정 매입가 ④ 매도·출구 ⑤ 권리·실무 이슈 ⑥ 공적 자료 · 실투자금 역산 매칭', '') +
      '<div id="aucRightsTab" class="auc-rights-tab"><div class="sh-empty">권리분석기를 불러오는 중…</div></div>';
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

  /* 경·공매 아티클 피드 (2026-12-20 상업용 모드 수준으로 개편)
     원천 1) auction_articles.json — tools/pull_auction_articles.py 가 매일 수집·누적 + 데일리 브리핑
     2) auction_articles_draft.json — 기존 심층 초안 3건(이제 '초안' 표시 없이 주제 분석 기사로 표시)
     3) auction_housing_stats.json news — 기존 지표 파일에 묶인 주택·경매 기사
     세 원천을 합쳐 제목 중복을 빼고 날짜 내림차순·같은 날짜는 데일리 먼저로 정렬합니다. */
  var AUC_ART = { loading: false, loaded: false, err: '', items: [], byId: {}, q: '', shown: 0, cbs: [] };
  var AUC_ART_INIT = 20, AUC_ART_STEP = 30;

  function aucNormKey(t) { return String(t || '').toLowerCase().replace(/[^0-9a-z가-힣]/g, ''); }
  function aucDayNum(a) {
    var m = String((a && a.date) || '').match(/(\d{4})\D?(\d{1,2})\D?(\d{1,2})/);
    return m ? Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]) : 0;
  }
  function aucIsDaily(a) { return !!(a && (a.daily || a.kind === 'briefing' || /데일리/.test(a.title || ''))); }
  function aucSortItems(list) {
    return (list || []).slice().sort(function (x, y) {
      var d = aucDayNum(y) - aucDayNum(x);
      if (d) return d;
      var xd = aucIsDaily(x) ? 1 : 0, yd = aucIsDaily(y) ? 1 : 0;
      if (xd !== yd) return yd - xd;
      var p = String(y.published || '').localeCompare(String(x.published || ''));
      if (p) return p;
      return String(y.id || '').localeCompare(String(x.id || ''));
    });
  }
  function aucTags(v) {
    if (!v) return [];
    if (typeof v === 'string') return v.split(',').map(function (t) { return t.trim(); }).filter(Boolean);
    return v.slice ? v.slice() : [];
  }
  function aucItemFromFeed(raw) {
    var date = String(raw.date || raw.published || '').slice(0, 10);
    return {
      id: raw.id || ('auc-' + date.replace(/-/g, '') + '-' + Math.abs(aucHash(raw.title || ''))),
      kind: raw.kind || 'news', daily: !!raw.daily, date: date, published: raw.published || '',
      publisher: raw.publisher || raw.media || raw.source || '', author: raw.author || '',
      title: raw.title || '(제목 없음)', summary: raw.summary || '',
      topic: raw.topic || raw.category || '', tags: aucTags(raw.tags),
      url: raw.url || raw.link || '',
      body_markdown: raw.body_markdown || '', summary_bullets: raw.summary_bullets || raw.key_numbers || [],
      key_points: raw.key_points || [], data_citations: raw.data_citations || [],
      reading_minutes: raw.reading_minutes || 0, disclaimer: raw.disclaimer || ''
    };
  }
  function aucItemFromDraft(raw) {
    return {
      id: raw.id || raw.slug || ('art-' + aucHash(raw.title || '')),
      kind: 'feature', daily: false,
      date: String(raw.created_at || raw.date || '').slice(0, 10), published: raw.created_at || raw.date || '',
      publisher: raw.author || '딜브릿지 리서치', author: raw.author || '',
      title: raw.title || '(제목 없음)', summary: raw.dek || raw.summary || '',
      topic: raw.category || '주제분석', tags: aucTags(raw.tags), url: '',
      body_markdown: raw.body_markdown || '', summary_bullets: raw.summary_bullets || [],
      key_points: raw.key_points || [], data_citations: raw.data_citations || [],
      reading_minutes: raw.reading_minutes || 0, disclaimer: raw.disclaimer || ''
    };
  }
  function aucItemFromStatNews(raw) {
    var date = String(raw.published || raw.date || '').slice(0, 10);
    return {
      id: raw.id || ('stat-news-' + aucHash(raw.title || '')), kind: 'news', daily: false,
      date: date, published: raw.published || date,
      publisher: raw.publisher || '', author: raw.reporter ? raw.reporter + ' 기자' : '',
      title: raw.title || '(제목 없음)', summary: raw.summary || '',
      topic: raw.topic || '주택시장', tags: [raw.topic || '주택시장'], url: raw.url || '',
      body_markdown: '', summary_bullets: raw.key_numbers || [], key_points: [],
      data_citations: [], reading_minutes: 0, disclaimer: ''
    };
  }
  function aucHash(s) {
    var h = 0, t = String(s || '');
    for (var i = 0; i < t.length; i++) h = ((h << 5) - h + t.charCodeAt(i)) | 0;
    return h;
  }
  function aucFetchJson(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }
  function aucFlushCbs() {
    var cbs = AUC_ART.cbs.slice(); AUC_ART.cbs = [];
    cbs.forEach(function (f) { try { f(AUC_ART); } catch (e) { /* noop */ } });
  }
  function loadAucArticles(cb) {
    if (cb) AUC_ART.cbs.push(cb);
    if (AUC_ART.loaded) { aucFlushCbs(); return; }
    if (AUC_ART.loading) return;
    AUC_ART.loading = true; AUC_ART.err = '';
    Promise.all([
      aucFetchJson('auction_articles.json').catch(function (e) { AUC_ART.err = String((e && e.message) || e); return null; }),
      aucFetchJson('auction_articles_draft.json').catch(function () { return null; }),
      aucFetchJson('auction_housing_stats.json').catch(function () { return null; })
    ]).then(function (res) {
      var feed = res[0], draft = res[1], stats = res[2];
      var items = [], seen = {};
      function add(a) {
        if (!a || !a.title) return;
        var k = aucNormKey(a.title);
        if (!k || seen[k]) return;
        seen[k] = 1; items.push(a);
      }
      ((feed && feed.articles) || []).forEach(function (r) { add(aucItemFromFeed(r)); });
      ((draft && draft.articles) || []).forEach(function (r) { add(aucItemFromDraft(r)); });
      ((stats && stats.news) || []).forEach(function (r) { add(aucItemFromStatNews(r)); });
      AUC_ART.items = aucSortItems(items);
      AUC_ART.byId = {};
      AUC_ART.items.forEach(function (x) { AUC_ART.byId[x.id] = x; });
      AUC_ART.loaded = true; AUC_ART.loading = false;
      aucFlushCbs();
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
    var body = pageHead('📰 경·공매 아티클 & 주택 지표', '경·공매 데일리 브리핑 · 법원경매 · 온비드/캠코 공매 · 전세·HUG · 규제·세제 최신 보도 — 최신순', '') +
      '<div class="auc-art-sec">' +
        '<div class="art-search">' +
          '<input id="shAucArtQ" type="search" autocomplete="off" placeholder="제목 · 요약 · 날짜 · 태그 검색 (예: 온비드, 12/18, 전세)" value="' + esc(AUC_ART.q || '') + '">' +
          '<span class="art-qcount" id="shAucArtCount"></span>' +
          '<button type="button" class="mini-btn" data-auc-open-list="1">🔎 전체 목록</button>' +
        '</div>' +
        '<div id="shAucArtBody" class="auc-art-body"><div class="sh-empty">아티클을 불러오는 중…</div></div>' +
      '</div>' +
      '<h3 class="sh-h3">📊 권역별 주택·경·공매 지표 <span class="sh-h3s">집값 · 거래량 · 거래가격 · 전세가율 · 월세전환율 · 낙찰가율</span></h3>' +
      '<div id="shStats" class="sh-stats"><div class="sh-empty">권역별 지표를 불러오는 중…</div></div>' +
      '<div class="sh-note">모든 수치에 <b>기준일·출처</b>를 붙였습니다. 공표되지 않은 값은 <b>미공표</b>로 두고 추정치를 넣지 않습니다. 아티클은 제목·매체·발행일·요약·원문 링크만 수집하며 기사 전문은 복제하지 않습니다.</div>';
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

  /* ── 경·공매 아티클 렌더링 — 상업용 모드(home.js)와 같은 구조: 목록 행 → 상세 모달 ── */
  function aucMd(md) {
    var s = String(md || '');
    try {
      if (window.NAI_QA && window.NAI_QA.mdToHtml) return window.NAI_QA.mdToHtml(s);
      if (window.NAI_AI_INLINE && window.NAI_AI_INLINE.mdToHtml) return window.NAI_AI_INLINE.mdToHtml(s);
    } catch (e) { /* noop */ }
    return '<pre class="dr-pre">' + esc(s) + '</pre>';
  }
  function aucArtRowHTML(a) {
    var top = '<span class="aa-date">' + esc(a.date || '') + '</span>';
    if (aucIsDaily(a)) top += '<em class="ai-badge">데일리</em>';
    else if (a.kind === 'feature') top += '<span class="aa-topic feat">주제 심층</span>';
    if (a.topic && !aucIsDaily(a) && a.kind !== 'feature') top += '<span class="aa-topic">' + esc(a.topic) + '</span>';
    if (aucIsDaily(a) && a.topic && a.topic !== '데일리') top += '<span class="aa-topic">' + esc(a.topic) + '</span>';
    if (a.publisher) top += '<span class="aa-media">' + esc(a.publisher) + '</span>';
    if (a.tags && a.tags.length) {
      top += '<span class="aa-tags">' + a.tags.slice(0, 3).map(function (t) { return '#' + esc(t); }).join(' ') + '</span>';
    }
    return '<button type="button" class="art-item auc-art-item" data-auc-art="' + esc(a.id) + '">' +
      '<span class="aa-top">' + top + '</span>' +
      '<span class="ai-title">' + esc(a.title) + '</span>' +
      (a.summary ? '<span class="ai-sum">' + esc(a.summary) + '</span>' : '') +
      '</button>';
  }
  function aucHay(a) {
    var d = String(a.date || '');
    var short = d.slice(5);
    return [d, d.replace(/-/g, '/'), short, short.replace(/-/g, '/'), short.replace(/-/g, '.'),
      a.title, a.summary, a.publisher, a.author, a.topic, (a.tags || []).join(' ')].join(' ').toLowerCase();
  }
  function aucFiltered() {
    var q = String(AUC_ART.q || '').trim().toLowerCase();
    if (!q) return AUC_ART.items.slice();
    return AUC_ART.items.filter(function (a) { return aucHay(a).indexOf(q) >= 0; });
  }
  function aucNewsBody(a) {
    var h = '';
    if (a.summary) h += '<p>' + esc(a.summary) + '</p>';
    if (a.summary_bullets && a.summary_bullets.length) {
      h += '<ul class="auc-bullets">' + a.summary_bullets.map(function (b) { return '<li>' + esc(String(b)) + '</li>'; }).join('') + '</ul>';
    }
    return h || '<p class="hs-empty">요약이 없는 기사입니다. 아래 원문 링크에서 확인하세요.</p>';
  }
  function aucBodyHTML(a) {
    var h = '';
    if (a.body_markdown) h += '<div class="auc-md">' + aucMd(a.body_markdown) + '</div>';
    else h += aucNewsBody(a);
    if (a.kind === 'feature' && a.key_points && a.key_points.length) {
      h += '<div class="auc-keypts"><h4>핵심 포인트</h4><ul>' + a.key_points.map(function (p) { return '<li>' + esc(String(p)) + '</li>'; }).join('') + '</ul></div>';
    }
    return h;
  }
  function aucCiteHTML(a) {
    var c = a.data_citations || [];
    if (!c.length) return '';
    var li = c.map(function (x) {
      if (typeof x === 'string') return '<li>' + esc(x) + '</li>';
      var label = x.label || x.metric || x.name || '';
      var meta = [x.period, x.source].filter(Boolean).join(' · ');
      var u = x.url || '';
      return '<li>' + (u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + ' ↗</a>' : esc(label)) +
        (meta ? ' <span class="sh-sub2">' + esc(meta) + '</span>' : '') + '</li>';
    }).join('');
    return '<div class="auc-cites"><h4 class="sh-h3">데이터 출처</h4><ul class="dr-cites">' + li + '</ul></div>';
  }
  function aucOriginHTML(a) {
    if (!a.url) return '';
    var host = '';
    try { host = new URL(a.url).hostname.replace(/^www\./, ''); } catch (e) { host = ''; }
    var isG = /news\.google\.com/.test(a.url), isD = /(^|\.)daum\.net/.test(host);
    var label = (isG || isD) ? '기사 열기 ↗' : '원문 기사 보기 ↗';
    return '<div class="auc-origin">' +
      '<a class="sh-btn primary" href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>' +
      '<span class="sh-sub2">' + esc(a.publisher || '') + (a.date ? ' · ' + esc(a.date) : '') + (host ? ' · ' + esc(host) : '') +
        (a.summary ? ' · 요약 발췌(메타 설명·검색 스니펫)' : '') + '</span></div>';
  }
  function paintAucHomeArt(box) {
    if (!box) return;
    if (!AUC_ART.loaded) { box.innerHTML = '<div class="sh-empty">아티클을 불러오는 중…</div>'; return; }
    if (!AUC_ART.items.length) {
      box.innerHTML = '<div class="sh-empty">경·공매 아티클이 아직 없습니다.' + (AUC_ART.err ? '<br><span class="sh-sub2">(' + esc(AUC_ART.err) + ')</span>' : '') + '</div>';
      return;
    }
    var list = AUC_ART.items.slice(0, 4);
    box.innerHTML = '<div class="art-list auc-art-list">' + list.map(aucArtRowHTML).join('') + '</div>' +
      '<div class="art-foot"><span class="art-count">전체 ' + AUC_ART.items.length.toLocaleString('ko-KR') + '건 · 최신순</span>' +
      '<span class="art-btns"><button type="button" class="mini-btn" data-auc-open-list="1">🔎 전체 아티클 검색</button>' +
      '<button type="button" class="mini-btn art-all-btn" data-auc-open-list="1">전체 보기 →</button></span></div>';
  }
  function paintAucBoardArticles() {
    var box = $('#shAucArtBody');
    if (!box) return;
    var cntEl = $('#shAucArtCount');
    if (!AUC_ART.loaded) {
      box.innerHTML = '<div class="sh-empty">아티클을 불러오는 중…</div>';
      return;
    }
    if (!AUC_ART.items.length) {
      box.innerHTML = '<div class="sh-empty">경·공매 아티클이 아직 없습니다.' + (AUC_ART.err ? '<br><span class="sh-sub2">(' + esc(AUC_ART.err) + ')</span>' : '') + '</div>';
      if (cntEl) cntEl.textContent = '0건';
      return;
    }
    var q = String(AUC_ART.q || '').trim();
    var rows = aucFiltered();
    if (cntEl) cntEl.textContent = rows.length.toLocaleString('ko-KR') + '건';
    if (!rows.length) {
      box.innerHTML = '<div class="sh-empty">검색 결과가 없습니다. 다른 키워드로 찾아보세요. (예: 온비드, 12/18, 전세, 세제)</div>';
      return;
    }
    var shown = Math.min(Math.max(AUC_ART.shown || AUC_ART_INIT, AUC_ART_INIT), rows.length);
    var rest = rows.length - shown;
    var h = '<div class="art-list auc-art-list">' + rows.slice(0, shown).map(aucArtRowHTML).join('') + '</div>' +
      '<div class="art-foot"><span class="art-count">' + rows.length.toLocaleString('ko-KR') + '건 · 최신순' +
      (rest > 0 ? ' · ' + shown + '건 표시' : '') + (q ? ' · 검색어 “' + esc(q) + '”' : '') + '</span><span class="art-btns">';
    if (rest > 0) h += '<button type="button" class="mini-btn" data-auc-more="1">더 보기 (+' + Math.min(AUC_ART_STEP, rest) + '건)</button>';
    h += '<button type="button" class="mini-btn art-all-btn" data-auc-open-list="1">🔎 전체 아티클 검색</button></span></div>';
    box.innerHTML = h;
  }
  function openAucArticleList() {
    if (!AUC_ART.loaded && !AUC_ART.loading) loadAucArticles(function () { renderAucArtAll(); });
    var body = '<div class="art-search"><input id="aucArtQ" type="search" autocomplete="off" placeholder="제목 · 요약 · 날짜 · 태그 검색 (예: 온비드, 12/18, 전세)" value="' + esc(AUC_ART.q || '') + '">' +
      '<span class="art-qcount" id="aucArtQCount"></span></div>' +
      '<div class="art-all-list" id="aucArtAllList"><p class="hs-empty">불러오는 중…</p></div>';
    var m = openDbModal('📰 경·공매 아티클 — 최신순', body);
    var card = m.querySelector('.db-modal-card');
    if (card) card.classList.add('art-modal');
    renderAucArtAll();
    var q = m.querySelector('#aucArtQ');
    if (q) {
      q.addEventListener('input', function () { AUC_ART.q = q.value; renderAucArtAll(); });
      q.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (e.isComposing || e.keyCode === 229) return;
        AUC_ART.q = q.value; renderAucArtAll();
      });
      setTimeout(function () { try { q.focus(); } catch (e) { /* noop */ } }, 60);
    }
  }
  function renderAucArtAll() {
    var host = $('#aucArtAllList');
    if (!host) return;
    if (!AUC_ART.loaded) { host.innerHTML = '<p class="hs-empty">불러오는 중…</p>'; return; }
    var rows = aucFiltered();
    var cntEl = $('#aucArtQCount');
    if (cntEl) cntEl.textContent = rows.length.toLocaleString('ko-KR') + '건';
    if (!rows.length) { host.innerHTML = '<p class="hs-empty">검색 결과가 없습니다. 다른 키워드로 찾아보세요.</p>'; return; }
    host.innerHTML = rows.map(aucArtRowHTML).join('');
    host.scrollTop = 0;
  }
  function openAucArticle(id, fromList) {
    var a = AUC_ART.byId[id];
    if (!a) return;
    var meta = '<span class="aa-date">' + esc(a.date || '') + '</span>';
    if (aucIsDaily(a)) meta += '<em class="ai-badge">데일리</em>';
    if (a.topic && !(aucIsDaily(a) && a.topic === '데일리')) meta += '<span class="sh-chip' + (aucIsDaily(a) ? ' hot' : '') + '">' + esc(a.topic) + '</span>';
    if (a.publisher) meta += '<span class="aa-media">' + esc(a.publisher) + '</span>';
    if (a.author && a.author !== a.publisher) meta += '<span class="sh-sub2">' + esc(a.author) + '</span>';
    if (a.reading_minutes) meta += '<span class="sh-sub2">약 ' + a.reading_minutes + '분</span>';
    var body = (fromList ? '<div class="read-top"><button type="button" class="mini-btn" data-auc-list="1">← 아티클 목록</button></div>' : '') +
      '<div class="read-meta auc-read-meta">' + meta + '</div>' +
      '<h2 class="read-title">' + esc(a.title) + '</h2>' +
      (a.summary ? '<p class="read-sum">' + esc(a.summary) + '</p>' : '') +
      '<div class="read-body auc-read-body">' + aucBodyHTML(a) + '</div>' +
      aucOriginHTML(a) +
      aucCiteHTML(a) +
      (a.tags && a.tags.length ? '<div class="rd-tags">' + a.tags.map(function (t) { return '<span class="rd-tag">#' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
      (a.disclaimer ? '<p class="dr-dis">⚠️ ' + esc(a.disclaimer) + '</p>' : '');
    var m = openDbModal('📰 ' + a.title, body);
    var card = m.querySelector('.db-modal-card');
    if (card) card.classList.add('art-modal');
    m.setAttribute('data-auc-open', id);
  }

  /* ─────────────────────────── 9. 화면 라우터 ─────────────────────────── */
  var RENDER = {
    'cm': viewCm,
    'sector': viewSector,
    'sectorlist': viewSectorList,
    'occupy': viewOccupy,
    'gangnam18': viewGangnam18,
    'govmove': viewGovMove,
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
    'auc-court': function () { return viewAucSearch('court'); },
    'auc-onbid': function () { return viewAucSearch('onbid'); },
    'auc-new': viewAucNew,
    'auc-cal': viewAucCal,
    'auc-fav': viewAucFav,
    'auc-radar': viewAucRadar,
    'auc-reloc': viewAucReloc,
    'auc-rights': viewAucRights,
    'auc-board': viewAucBoard,
    /* 📊 수익성·밸류애드 순위 (score.js) */
    'score': viewScore,
    /* 📈 역산 매각가·매도인 IRR 우선순위 (exit.js) */
    'exit': viewExit
  };

  /* 🏙️ 캐피탈마켓 — 호스트만 만들고 실제 그리기는 cm.js(NAI_CM.mount)가 합니다 */
  function viewCm() {
    return '<div id="cmHost" class="cm-host"></div>';
  }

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
    if (view === 'cm' && window.NAI_CM && window.NAI_CM.mount) {
      try { window.NAI_CM.mount($('#cmHost', host)); } catch (eCm) { host.innerHTML = emptyBox('캐피탈마켓 화면을 그리지 못했습니다. 새로고침해 주세요.'); return; }
    }
    /* 📈 역산 매각가 — 물건 전체를 청크로 계산해 집계·표를 채웁니다 (2026-12-28) */
    if (view === 'exit' && window.NAI_EXIT && window.NAI_EXIT.mount) {
      try { window.NAI_EXIT.mount($('#exitRoot', host)); } catch (eEx) { /* noop */ }
    }
    if (view === 'auc-board') {
      var b1 = $('#shStats', host);
      loadStats(function (S) { paintStats(b1, S); });
      paintAucBoardArticles();
      loadAucArticles(function () { paintAucBoardArticles(); });
    }
    if (view === 'auc-home') {
      var hb = $('#shAucHomeArt', host);
      paintAucHomeArt(hb);
      loadAucArticles(function () { paintAucHomeArt(hb); });
      /* 섹터별 시장 지표 자동 롤링 시작 (2026-12-20) */
      bindAucMktRoll();
      var sb = $('#shAucHomeStats', host);
      if (sb) loadStats(function (S) { paintStats(sb, S); });
      if (window.NAI_AUC_MKT && window.NAI_AUC_MKT.paintHome) { try { window.NAI_AUC_MKT.paintHome($('#shAucHomeDb', host)); } catch (eDb) { /* noop */ } }
      if (window.NAI_AUC_AN && window.NAI_AUC_AN.ensureIndex) { try { window.NAI_AUC_AN.ensureIndex(); } catch (eIdx2) { /* noop */ } }
    } else {
      stopAucMktRoll();
    }
    if (view === 'auc-reloc' && window.NAI_RELOC_API && window.NAI_RELOC_API.mount) {
      try { window.NAI_RELOC_API.mount(host); } catch (eRlM) { /* noop */ }
    }
    if (view === 'auc-rights' && window.NAI_AUC_AN && window.NAI_AUC_AN.paintTab) {
      try { window.NAI_AUC_AN.paintTab($('#aucRightsTab', host)); } catch (eAnT) { /* noop */ }
    }
    if (window.innerWidth <= 900) host.scrollTop = 0;
  }

  /* ─────────────────────────── 10. 이벤트 ─────────────────────────── */
  function bindNav() {
    var nav = $('#dbNav');
    if (nav) nav.addEventListener('click', function (e) {
      var layerBtn = e.target.closest('#dbLayerBtn');
      if (layerBtn) { e.preventDefault(); toggleLayerPop(); return; }
      if (e.target.closest('#dbLayerPopClose')) { closeLayerPop(); return; }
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
        if (tab.view === 'partners') PH.sel = '';   /* 🧩 종류별 첫 화면은 항상 카드 그리드 */
        if (subs.length) { openSub(subs[0]); return; }
        go(tab.view);
        return;
      }
      var sb = e.target.closest('[data-sub]');
      if (sb) {
        var tab2 = tabForView(curMode, currentView(), navState.lastTab);
        var list = tab2 ? visibleSubs(tab2.tab) : [];
        var sub = list.filter(function (s) { return s.id === sb.getAttribute('data-sub'); })[0];
        if (sub) {
          if (sub.view === 'partners') PH.sel = '';   /* 🧩 종류별 — 누르면 카드 그리드로 */
          openSub(sub);
        }
      }
    });

    /* 상단 필터(섹터 select · 매각/임대 버튼) — #dbTopTools (2026-12-19) */
    var topTools = $('#dbTopTools');
    if (topTools) {
      topTools.addEventListener('change', function (e) {
        if (e.target && e.target.id === 'dbTopSector') applyTopSector(e.target.value);
      });
      topTools.addEventListener('click', function (e) {
        var sb = e.target.closest('[data-top-status]');
        if (sb) {
          var g = sb.getAttribute('data-top-status');
          if (window.naiMap && window.naiMap.toggleStatus) { window.naiMap.toggleStatus(g); return; }
          var s4 = st();
          if (!s4) return;
          if (!s4.filters.statuses) s4.filters.statuses = {};
          s4.filters.statuses[g] = s4.filters.statuses[g] === false;
          if (window.naiMap && window.naiMap.refreshFilters) { try { window.naiMap.refreshFilters(); } catch (er1) { /* noop */ } }
          renderTopTools();
          return;
        }
        var b = e.target.closest('[data-top-trade]');
        if (!b) return;
        var s2 = st();
        if (!s2) return;
        var k = b.getAttribute('data-top-trade');
        s2.filters.trade = (s2.filters.trade === k) ? '' : k;
        if (window.naiMap && window.naiMap.refreshFilters) { try { window.naiMap.refreshFilters(); } catch (er) { /* noop */ } }
        renderTopTools();
      });
    }

    var seg = $('#modeSeg');
    if (seg) seg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mode]');
      if (!b) return;
      var m = b.getAttribute('data-mode');
      if (m === curMode) {
        /* 이미 그 모드인데 화면이 그 모드 탭에 없는 화면이면(예: 모드만 경·공매인데 상업용 홈이 떠 있던 상태)
           누를 때 그 모드의 홈으로 바로 옮깁니다 (2027-01-01). */
        if (!tabForView(m, currentView())) go(MODES[m].home);
        return;
      }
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
    /* DETAIL.scroll 은 남겨 둡니다 — 지도에서 돌아올 때 그 자리로 복귀하는 데 씁니다 */
  }

  function bindShellView() {
    var host = $('#shellView');
    if (!host) return;
    /* 검색어 — 다시 그린 뒤에도 입력 위치를 유지합니다 */
    host.addEventListener('input', function (e) {
      if (!e.target) return;
      if (e.target.id === 'slq') {
        SECLIST.q = e.target.value;
        var pos = 0;
        try { pos = e.target.selectionStart || 0; } catch (er) { pos = 0; }
        render('sectorlist');
        var inp = $('#slq');
        if (inp) { try { inp.focus(); inp.setSelectionRange(pos, pos); } catch (er2) { /* noop */ } }
        return;
      }
      /* 매도인 보유·운용 — 회사명 검색 (2026-12-09) */
      if (e.target.id === 'owq') {
        OWNER.q = e.target.value;
        var opos = 0;
        try { opos = e.target.selectionStart || 0; } catch (er3) { opos = 0; }
        DETAIL.id = '';
        render('owner-holdings');
        var oinp = $('#owq');
        if (oinp) { try { oinp.focus(); oinp.setSelectionRange(opos, opos); } catch (er4) { /* noop */ } }
      }
      /* 경·공매 아티클 검색 — 목록만 다시 그리고 입력 포커스는 유지 (2026-12-20) */
      if (e.target.id === 'shAucArtQ') {
        AUC_ART.q = e.target.value;
        paintAucBoardArticles();
      }
      /* 🔨 경·공매 검색어 (경매검색·공매검색) — 다시 그린 뒤에도 입력 위치를 유지합니다 (2026-12-20) */
      if (e.target.id === 'aucq') {
        var kkq = LAST_VIEW === 'auc-onbid' ? 'onbid' : 'court';
        AUC_SEARCH[kkq].q = e.target.value;
        AUC_SEARCH[kkq].shown = AUC_PAGE_STEP;
        var qpos = 0;
        try { qpos = e.target.selectionStart || 0; } catch (erq) { qpos = 0; }
        render(LAST_VIEW);
        var qinp = $('#aucq');
        if (qinp) { try { qinp.focus(); qinp.setSelectionRange(qpos, qpos); } catch (erq2) { /* noop */ } }
      }
    });
    /* 🔨 경·공매 검색 탭 — 지역·용도·감정가·정렬 select (2026-12-20) */
    host.addEventListener('change', function (e) {
      if (!e.target) return;
      var cid = e.target.id;
      if (cid === 'aucRegionSel' || cid === 'aucSecSel' || cid === 'aucSizeSel' || cid === 'aucSortSel') {
        var kk = LAST_VIEW === 'auc-onbid' ? 'onbid' : 'court';
        var key = cid === 'aucRegionSel' ? 'region' : (cid === 'aucSecSel' ? 'sec' : (cid === 'aucSizeSel' ? 'size' : 'sort'));
        AUC_SEARCH[kk][key] = e.target.value;
        AUC_SEARCH[kk].shown = AUC_PAGE_STEP;
        render(LAST_VIEW);
      }
    });
    /* 🔨 경·공매 검색 탭 — 키보드 Enter·Space 로 행 열기·관심 토글 (role=button 접근성, 2026-12-20) */
    host.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var el = e.target && e.target.closest ? e.target.closest('[data-auc-open], [data-auc-fav], [data-auc-cal-day], [data-auc-cal-go]') : null;
      if (!el) return;
      e.preventDefault();
      try { el.click(); } catch (eK) { /* noop */ }
    });
    host.addEventListener('click', function (e) {
      /* 🔨 경·공매 검색 탭 (경매마당 벤치마킹, 2026-12-20) — 관심 토글·상세 모달·지도 이동·필터 칩·더 보기·달력 */
      var afav = e.target.closest('[data-auc-fav]');
      if (afav) {
        e.preventDefault(); e.stopPropagation();
        var favId = afav.getAttribute('data-auc-fav');
        var favOn = aucFavToggle(favId);
        toast(favOn ? '⭐ 관심물건에 저장했습니다.' : '관심물건에서 뺐습니다.');
        if (LAST_VIEW === 'auc-fav') { try { rerenderKeepScroll('auc-fav'); } catch (eFa) { /* noop */ } }
        return;
      }
      var aopen = e.target.closest('[data-auc-open]');
      if (aopen) { openAucRightsFromList(aopen.getAttribute('data-auc-open')); return; }
      var amap = e.target.closest('[data-auc-map]');
      if (amap) { openAucMap(amap.getAttribute('data-auc-map')); return; }
      if (e.target.closest('[data-auc-close]')) { closeDbModal(); return; }
      var aaf = e.target.closest('[data-aa-f]');
      if (aaf) {
        var spec = String(aaf.getAttribute('data-aa-f') || '').split(':');
        var gg = spec[0], vv = spec[1] || 'ALL';
        if (gg === 'newk') { AUC_NEW.kind = vv; AUC_NEW.shownFresh = 30; AUC_NEW.shownUp = 30; }
        else if (gg === 'newr') { AUC_NEW.region = vv; AUC_NEW.shownFresh = 30; AUC_NEW.shownUp = 30; }
        else if (LAST_VIEW === 'auc-court' || LAST_VIEW === 'auc-onbid') {
          var kk = LAST_VIEW === 'auc-court' ? 'court' : 'onbid';
          AUC_SEARCH[kk][gg] = vv; AUC_SEARCH[kk].shown = AUC_PAGE_STEP;
        }
        closeDbModal();
        rerenderKeepScroll(LAST_VIEW || 'auc-court');
        return;
      }
      var amore = e.target.closest('[data-auc-more]');
      if (amore) {
        var mk = amore.getAttribute('data-auc-more');
        if (mk === 'court' || mk === 'onbid') AUC_SEARCH[mk].shown = (AUC_SEARCH[mk].shown || AUC_PAGE_STEP) + AUC_PAGE_STEP;
        else if (mk === 'fresh') AUC_NEW.shownFresh = (AUC_NEW.shownFresh || 30) + 30;
        else if (mk === 'upcoming') AUC_NEW.shownUp = (AUC_NEW.shownUp || 30) + 30;
        rerenderKeepScroll(LAST_VIEW || 'auc-court');
        return;
      }
      var acnav = e.target.closest('[data-auc-cal-nav]');
      if (acnav) { aucCalYM(Number(acnav.getAttribute('data-auc-cal-nav')) || 0); rerenderKeepScroll('auc-cal'); return; }
      var acday = e.target.closest('[data-auc-cal-day]');
      if (acday) {
        var dv = acday.getAttribute('data-auc-cal-day');
        AUC_CAL.day = (dv === 'ALL' || AUC_CAL.day === dv) ? '' : dv;
        rerenderKeepScroll('auc-cal');
        return;
      }
      /* 📅 경·공매 홈 2주 입찰 캘린더 — 날짜 칩 → 피건검색 해당 입찰일 필터 */
      var acgo = e.target.closest('[data-auc-cal-go]');
      if (acgo) { aucDateGo(acgo.getAttribute('data-auc-cal-go')); return; }
      if (e.target.closest('#aucReset')) {
        if (LAST_VIEW === 'auc-court') AUC_SEARCH.court = { region: 'ALL', sec: 'ALL', fail: 'ALL', ratio: 'ALL', due: 'ALL', size: 'ALL', sort: 'dday', q: '', shown: AUC_PAGE_STEP };
        else if (LAST_VIEW === 'auc-onbid') AUC_SEARCH.onbid = { region: 'ALL', sec: 'ALL', fail: 'ALL', ratio: 'ALL', due: 'ALL', size: 'ALL', method: 'ALL', sort: 'dday', q: '', shown: AUC_PAGE_STEP };
        render(LAST_VIEW);
        return;
      }
      /* 🔨 경·공매 홈 — KPI · 법원 · 섹터 · 최저가율 분포 · 분기 리포트 · 섹터별 지표 롤링 (2026-12-20) */
      var akpi = e.target.closest('[data-auc-kpi]');
      if (akpi) { aucKpiGo(akpi.getAttribute('data-auc-kpi')); return; }
      var acrt = e.target.closest('[data-auc-court]');
      if (acrt) { aucCourtGo(acrt.getAttribute('data-auc-court')); return; }
      var asec2 = e.target.closest('[data-auc-sec]');
      if (asec2) { aucSectorGo(asec2.getAttribute('data-auc-sec')); return; }
      var aq2 = e.target.closest('[data-auc-quick]');
      if (aq2) { aucQuickGo(aq2.getAttribute('data-auc-quick')); return; }
      var amkchip = e.target.closest('[data-auc-mkt-chip]');
      if (amkchip) { AUC_MKT.sector = amkchip.getAttribute('data-auc-mkt-chip') || 'ALL'; paintAucMkt(); return; }
      var amkdot = e.target.closest('[data-auc-mkt-dot]');
      if (amkdot) {
        var dtile = amkdot.closest('[data-auc-mkt-tile]');
        if (dtile) { dtile._pause = Date.now() + 12000; aucMktApply(dtile, Number(amkdot.getAttribute('data-auc-mkt-dot')) || 0, true); }
        return;
      }
      var arpt = e.target.closest('[data-auc-report]');
      if (arpt) {
        if (window.NAI_AUC_REPORT && window.NAI_AUC_REPORT.open) { try { window.NAI_AUC_REPORT.open(arpt.getAttribute('data-auc-report') || 'summary'); } catch (erR) { /* noop */ } }
        return;
      }
      var amktile = e.target.closest('[data-auc-mkt-tile]');
      if (amktile) {
        if (window.NAI_AUC_REPORT && window.NAI_AUC_REPORT.open) { try { window.NAI_AUC_REPORT.open(amktile.getAttribute('data-report') || 'summary'); } catch (erT) { /* noop */ } }
        return;
      }
      /* 🧩 파트너 매칭 — 카드·마법사 이벤트는 partners-ui.js 가 처리합니다 (2026-12-10) */
      /* 소유주 카드 펼치기/접기 + 더 보기 + 전체 펼치기 */
      /* 회사 카드 안 섹터 버튼 — 그 회사·그 섹터 물건만 카드 안에서 펼칩니다 (2026-12-09) */
      var osec = e.target.closest('[data-owsec]');
      if (osec) {
        var sow = osec.getAttribute('data-owsec-owner') || '';
        var sk2 = osec.getAttribute('data-owsec') || '';
        OWNER.sec[sow] = (OWNER.sec[sow] === sk2) ? '' : sk2;
        OWNER.open[sow] = true;
        closeInlineDetail();
        rerenderKeepScroll('owner-holdings');
        return;
      }
      var osecx = e.target.closest('[data-owsec-clear]');
      if (osecx) {
        OWNER.sec[osecx.getAttribute('data-owsec-clear')] = '';
        closeInlineDetail();
        rerenderKeepScroll('owner-holdings');
        return;
      }
      var oqc = e.target.closest('[data-owclear]');
      if (oqc) {
        OWNER.q = ''; OWNER.sec = {};
        DETAIL.id = '';
        render('owner-holdings');
        var oqi = $('#owq');
        if (oqi) { try { oqi.focus(); } catch (er5) { /* noop */ } }
        return;
      }
      var orfp = e.target.closest('[data-owrfp-pick]');
      if (orfp) { openOwnerRfpPicker(orfp.getAttribute('data-owrfp-pick')); return; }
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
      if (am) {
        /* 지도로 넘어가기 전, 물건을 펼쳐 보던 목록 스크롤 위치를 들고 갑니다 — 돌아오면 그 자리로 */
        var backY = DETAIL.scroll || 0;
        closeInlineDetail();
        openMapAsset(am.getAttribute('data-asset-map'), backY);
        return;
      }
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
        PIPE.sector = 'ALL';
        SECLIST.shown['pipe-list'] = 0; SECLIST.all['pipe-list'] = false;
        closeInlineDetail();
        rerenderKeepScroll('pipeline');
        return;
      }
      /* 표의 섹터×연도 칸 — 그 섹터·그 연도 목록만 정확히 필터해서 아래에 보여 줍니다 */
      var pc = e.target.closest('[data-pipe-cell]');
      if (pc) {
        var raw = String(pc.getAttribute('data-pipe-cell') || '').split('|');
        var pk = raw[0] || 'ALL';
        var py2 = Number(raw[1]) || PIPE.year;
        PIPE.year = py2;
        PIPE.sector = pk;
        SECLIST.shown['pipe-list'] = 0; SECLIST.all['pipe-list'] = false;
        closeInlineDetail();
        rerenderKeepScroll('pipeline');
        setTimeout(function () {
          var el = document.getElementById('pipeList');
          if (el && el.scrollIntoView) { try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (erS) { /* noop */ } }
        }, 60);
        return;
      }
      /* 🏭 화주 입주현황 — 물건 클릭 → 지도 핀 포커스 + 복귀 버튼 */
      var ogo = e.target.closest('[data-occ-go]');
      if (ogo) { openOccupyAsset(ogo.getAttribute('data-occ-go')); return; }
      var oom = e.target.closest('[data-occ-owner-map]');
      if (oom) { focusOccupyOwner(oom.getAttribute('data-occ-owner-map')); return; }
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
      /* 개략설계 섹터 카드 — 섹터 프리셋으로 가설계 열기 */
      /* 밸류에이션·개발 RLV 진입 — 섬터 엔진으로 넘기고 화면 이동 */
      var ve = e.target.closest('[data-val-enter]');
      if (ve) {
        var vk = ve.getAttribute('data-val-enter') || 'office';
        var wantVA = !!ve.getAttribute('data-val-va');
        if (window.NAI_VAL && window.NAI_VAL.launch) {
          try { window.NAI_VAL.launch(vk); } catch (er) { toast('밸류에이션을 열지 못했습니다.', 1); }
        }
        go('valuation');
        /* 밸류애드로 들어온 경우 시뮬레이터까지 내려준다 */
        if (wantVA) setTimeout(function () {
          var el = document.getElementById('valVA');
          if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 90);
        return;
      }
      var mp = e.target.closest('[data-mass-preset]');
      if (mp) {
        var pk = mp.getAttribute('data-mass-preset') || '';
        if (window.NAI_MASS && window.NAI_MASS.open) {
          try {
            var pn = { hotel: '호텔 개발', logistics: '물류센터 개발', office: '오피스 개발', land: '토지 개발' }[pk] || '개략 가설계';
            window.NAI_MASS.open(pk === 'land' ? null : { id: 'preset-' + pk, sector: pk, name: pn });
          } catch (er) { toast('개략 가설계를 열지 못했습니다.', 1); }
        } else {
          toast('개략 가설계 모듈을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.', 1);
        }
        return;
      }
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
        if (kind === 'openAucList') { openAucArticleList(); return; }
        if (window.NAI_HOME && window.NAI_HOME.openRegister && kind === 'register') { try { window.NAI_HOME.openRegister('직접'); } catch (e3) { /* noop */ } return; }
        if (window.NAI_HOME && window.NAI_HOME.openLOI) { try { window.NAI_HOME.openLOI(''); } catch (e4) { /* noop */ } return; }
      }
      var dft = e.target.closest('[data-draft]');
      if (dft) { return; }
      /* 경·공매 아티클 — 행 클릭 → 상세 모달, 더 보기, 전체 목록 */
      var aart = e.target.closest('[data-auc-art]');
      if (aart) { openAucArticle(aart.getAttribute('data-auc-art'), false); return; }
      var aol = e.target.closest('[data-auc-open-list]');
      if (aol) { openAucArticleList(); return; }
      var amore = e.target.closest('[data-auc-more]');
      if (amore) {
        AUC_ART.shown = Math.min(AUC_ART.items.length, Math.max(AUC_ART.shown || AUC_ART_INIT, AUC_ART_INIT) + AUC_ART_STEP);
        paintAucBoardArticles();
        return;
      }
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
    /* 섹터를 고르면 '18블록만 보기' 같은 물건 한정 필터는 풉니다 — 모집단이 엉키지 않게 */
    if (s.filters) s.filters.ids = [];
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
    /* 상단 섹터 필터를 그 섹터로 바꾸고 지도로 — 모든 화면의 섹터 선택이 함께 바뀝니다 (2026-12-19) */
    if (curMode === 'auction') {
      TOPF.aucSector = k || 'ALL';
      try { localStorage.setItem(TOP_AUC_SECTOR_KEY, TOPF.aucSector); } catch (eL2) { /* noop */ }
      if (s.filters) s.filters.aucSector = TOPF.aucSector;
    } else {
      TOPF.sector = k || 'ALL';
      try { localStorage.setItem(TOP_SECTOR_KEY, TOPF.sector); } catch (eL) { /* noop */ }
    }
    go('map');
    setTimeout(function () {
      applyTopSector(topKey());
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
      /* 📑 RFP 발주 — 물건 인라인 상세·회사 카드 고르기 모달 공통 (2026-12-09) */
      var owf = e.target.closest('[data-owrfp]');
      if (owf) { goRfpForAsset(owf.getAttribute('data-owrfp')); return; }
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

  /* 📑 RFP 발주 — 보유·운용 리스트에서 물건을 골라 기존 RFP 발주 화면으로 넘깁니다 (2026-12-09)
     새 화면·새 모듈을 만들지 않고 rfp.js 의 상태(S)와 화면(naiShowView('rfp'))을 그대로 씁니다. */
  function goRfpForAsset(id) {
    var C = window.NAI_RFPC;
    var S = window.NAI_RFP && window.NAI_RFP.state;
    if (!C || !S) { toast('RFP 모듈을 불러오지 못했습니다.', true); return; }
    var a = assetById(id);
    try { if (C.pinAsset) C.pinAsset(id); } catch (e) { /* noop */ }
    S.assetId = id; S.rfpId = ''; S.evalRfpId = ''; S.folderRfpId = ''; S.tab = 'docs';
    closeDbModal();
    closeInlineDetail();
    go('rfp');
    toast('📑 RFP 발주 — ' + ((a && a.name) || id) + ' 물건으로 열었습니다. 렌트롤을 올리면 임차인 현황에 바로 붙습니다.');
  }
  /* 회사 카드의 [📑 RFP 발주] — 어느 물건인지 먼저 고릅니다(임의 선택 없이) */
  function openOwnerRfpPicker(o) {
    var items = modeAssets().filter(function (a) { return (ownerLabel(a) || NO_OWNER) === o; });
    if (!items.length) { toast('이 회사의 물건이 없습니다.', true); return; }
    if (items.length === 1) { goRfpForAsset(items[0].id); return; }
    var body = '<p class="pq-guide"><b>' + esc(o) + '</b> 보유 <b>' + cnt(items.length) + '건</b> 중 RFP를 발주할 물건을 고르세요. ' +
      '고르면 기존 <b>RFP 발주</b> 화면(물건 자료 → RFP 작성)이 그 물건으로 열립니다.</p>' +
      '<div class="sh-list ow-rfp-pick">' + items.slice(0, 200).map(function (a) {
        return '<button type="button" class="sh-row" data-owrfp="' + esc(a.id) + '">' +
          '<span class="shr-dot" style="background:' + sectorColor(a.sector) + '"></span>' +
          '<span class="shr-main"><b>' + esc(a.name) + '</b>' +
          '<span class="shr-sub">' + esc([sectorLabel(a.sector), a.region, a.price_info].filter(Boolean).join(' · ')) + '</span></span>' +
          '<span class="shr-badges">' + tradeBadges(a) + '</span></button>';
      }).join('') + '</div>' +
      (items.length > 200 ? '<p class="sh-sub2">* 화면에는 200건까지 보입니다 — 위 검색으로 회사를 좁힌 뒤 고르세요.</p>' : '');
    openDbModal('📑 RFP 발주 — ' + o, body);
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
  /* 🔨 경·공매 홈을 볼 수 있는 권한인지 — 제한 계정(scope 에 map 없음)에게는 상업용 홈으로 남겨 둡니다 */
  function canSeeAucHome() {
    try { return !(window.naiMap && window.naiMap.canView) || !!window.naiMap.canView(MODES.auction.home); } catch (e) { return true; }
  }

  function wrapShowView() {
    if (!window.naiShowView || window.naiShowView.__dbShell) return;
    var orig = window.naiShowView;
    var wrapped = function (v) {
      var args = Array.prototype.slice.call(arguments);
      /* 🔨 경·공매 모드에서 'home' 은 상업용 부동산 홈이 아니라 경·공매 홈이다 (2027-01-01).
         권한 재판정(app.js applyRoleUI) · 로그인 뒤 홈 자동 열기(home.js autoOpen) · 뒤로가기(backnav.js)가
         모두 'home' 을 부르므로, 여기서 모드에 맞는 홈으로 바꿔 화면이 상업용 홈으로 되돌아가지 않게 합니다. */
      if (args[0] === 'home' && curMode === 'auction' && canSeeAucHome()) args[0] = MODES.auction.home;
      var r = orig.apply(window, args);
      var opened = args[0] || v;
      try {
        navState.lastView = opened;
        renderNav();
      } catch (e) { /* noop */ }
      /* 지도를 떠나면 종전 부동산 핀을 내립니다 (2026-12-20) */
      if (opened !== 'map' && window.NAI_GOVMOVE && window.NAI_GOVMOVE.mapClear) { try { window.NAI_GOVMOVE.mapClear(); } catch (eGm) { /* noop */ } }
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
    syncMapLayersMode();
    /* 저장된 모드가 경·공매면 첫 화면도 경·공매 홈으로 (2027-01-01) — investors.js boot() 가 늘 'home'(상업용 홈)을
       먼저 열기 때문에, 새로고침·재방문 때 모드 버튼만 경·공매이고 화면은 상업용 홈이 뜨던 버그. */
    if (curMode === 'auction' && canSeeAucHome()) { try { go(MODES.auction.home); } catch (eHome0) { /* noop */ } }
    /* 🗺️ 레이어 팝오버 — 바깥 클릭·Esc 로 닫기 */
    document.addEventListener('click', function (e) {
      if (!layerPopOpen()) return;
      var t = e.target;
      if (t && t.closest && (t.closest('#dbLayerPop') || t.closest('#dbLayerBtn'))) return;
      closeLayerPop();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeLayerPop();
    });
    /* 저장된 상단 섹터 선택을 지도 필터·좌측 숫자에도 적용 (2026-12-19) */
    var savedTop = topKey();
    if (savedTop && savedTop !== 'ALL') { try { applyTopSector(savedTop); } catch (eTop0) { /* noop */ } }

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
      try { adoptMapLayerButtons(); } catch (eAd) { /* noop */ }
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

  /* 🌐 상단 필터 공개 인터페이스 — app.js(필터 초기화) · home.js 가 같은 선택을 공유합니다 */
  window.NAI_TOP = {
    sector: function () { return TOPF.sector || 'ALL'; },
    aucSector: function () { return TOPF.aucSector || 'ALL'; },
    scope: topScope,
    setSector: applyTopSector,
    trade: function () { var s = st(); return (s && s.filters && s.filters.trade) || ''; },
    render: renderTopTools,
    /* 상단 상태 필터 변경 뒤 app.js 가 현재 셸 화면(섹터 카드 등)을 다시 그림 */
    rerenderCurrent: function () {
      try {
        if (document.body.classList.contains('view-shell') && RENDER[LAST_VIEW]) rerenderKeepScroll(LAST_VIEW);
      } catch (e) { /* noop */ }
    },
    /* 필터 초기화 뒤 상단 섹터 선택을 다시 적용 (app.js) */
    applyMap: function () {
      var s = st();
      if (s && s.filters) {
        if (!s.filters.sectors) s.filters.sectors = {};
        Object.keys(CFG.SECTORS || {}).forEach(function (x) {
          if (x === 'tr' || x === 'si' || x === 'shipper') s.filters.sectors[x] = (TOPF.sector === x);
          else s.filters.sectors[x] = (TOPF.sector === 'ALL' || x === TOPF.sector);
        });
        if (curMode === 'auction') s.filters.aucSector = (TOPF.aucSector && TOPF.aucSector !== 'ALL') ? TOPF.aucSector : 'ALL';
      }
      renderTopTools();
    }
  };
  /* 경·공매 아티클 — 모달 내부 클릭(목록 행 → 기사, 기사 → 목록 복귀). 모달은 #shellView 밖에 있어 document 에서 받습니다. */
  document.addEventListener('click', function (e) {
    var al = e.target.closest('[data-auc-list]');
    if (al) { e.preventDefault(); openAucArticleList(); return; }
    if (e.target.closest('#dbModal')) {
      var ma = e.target.closest('#dbModal [data-auc-art]');
      if (ma) { e.preventDefault(); openAucArticle(ma.getAttribute('data-auc-art'), !!e.target.closest('#aucArtAllList')); return; }
      /* 🔨 경·공매 물건 상세 모달 — ☆ 관심 토글 · 📍 지도에서 보기 · 닫기 (2026-12-20) */
      var mf = e.target.closest('#dbModal [data-auc-fav]');
      if (mf) {
        e.preventDefault();
        var mOn = aucFavToggle(mf.getAttribute('data-auc-fav'));
        toast(mOn ? '⭐ 관심물건에 저장했습니다.' : '관심물건에서 뺐습니다.');
        if (LAST_VIEW === 'auc-fav') { try { rerenderKeepScroll('auc-fav'); } catch (eFm) { /* noop */ } }
        return;
      }
      var mm = e.target.closest('#dbModal [data-auc-map]');
      if (mm) { e.preventDefault(); openAucMap(mm.getAttribute('data-auc-map')); return; }
      if (e.target.closest('#dbModal [data-auc-close]')) { e.preventDefault(); closeDbModal(); return; }
    }
  });

  window.NAI_AUC_ART = {
    state: function () { return { loaded: AUC_ART.loaded, loading: AUC_ART.loading, count: AUC_ART.items.length, q: AUC_ART.q, shown: AUC_ART.shown, err: AUC_ART.err }; },
    items: function () { return AUC_ART.items.slice(); },
    load: loadAucArticles,
    open: openAucArticle,
    openList: openAucArticleList
  };

  window.NAI_SHELL = {
    render: render,
    go: go,
    mode: function () { return curMode; },
    /* 지금 열린 화면 — 2모드 셸 화면(auc-* 등)은 .vt-btn 이 없어 backnav.js 가 알 수 없으므로 여기서 알려 줍니다 (2027-01-01) */
    view: function () {
      if (document.body.classList.contains('view-shell')) return LAST_VIEW || '';
      var b = document.querySelector('.vt-btn.is-active');
      return (b && b.getAttribute('data-view')) || LAST_VIEW || '';
    },
    setMode: function (m) { saveMode(m === 'auction' ? 'auction' : 'commercial'); applyMode(m, { toast: true }); },
    /* 🔨 경·공매 관심물건 (localStorage) — app.js 상세 패널의 ☆ 관심 버튼과 공유 (2026-12-20) */
    aucFavToggle: aucFavToggle,
    aucFavHas: aucFavHas,
    aucFavIds: function () { return aucFavIds().slice(); },
    openAucDetail: openAucDetailModal,
    aucFilter: function (kind) { return AUC_SEARCH[kind] || null; },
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
    tabs: NAV,
    /* 🗂️ 다른 화면에서 같은 인라인 상세 펼치기 — open(칸, 물건ID, {backView, backLabel, beforeMap}) */
    detail: openExtDetail,
    detailClose: closeExtDetail,
    /* 🧩 파트너 매칭 — 테스트·딥링크용 (assetId 없이 부르면 종류부터 고르는 요청서) */
    openPartner: openPartnerModal,
    partnerCategory: function (key) { if (key === undefined) return PH.sel; PH.sel = key || ''; return PH.sel; },
    /* 📍 강남 18개 블록 — 카드에서 [지도에서 18블록 보기] */
    gangnamMap: focusGangnam,
    /* 🏛️ 종전 부동산 — 카드에서 [📍 지도에서 보기] */
    govmoveMap: focusGovMove,
    partnerReqs: partnerReqs
  };
  /* 다른 파일(home·advisor·nai …)에서 window.NAI_DETAIL.open(...) 으로 같은 상세를 씁니다 */
  window.NAI_DETAIL = { open: openExtDetail, close: closeExtDetail, html: function (id) {
    var s = st(), a = s && s.index && s.index[id];
    return a ? inlineDetail(a) : '';
  },
    /* 🤝 파트너 매칭 화면(partners-ui.js)이 쓰는 공용 도구 (2026-12-10)
       2026-12-20 — partnerCategory 빠짐 → 6개 축 카드 클릭이 PH.sel 을 못 바꿔 아무 반응이 없던 버그 수정 */
    render: render, go: go, asset: assetById, sectorLabel: sectorLabel,
    modal: openDbModal, closeModal: closeDbModal, toast: toast,
    canView: legacyVisible, rfpForAsset: goRfpForAsset,
    partnerCategory: function (key) { if (key === undefined) return PH.sel; PH.sel = key || ''; return PH.sel; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
