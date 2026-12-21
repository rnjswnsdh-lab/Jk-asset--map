/* =========================================================================
   🧪 3D 시범 모드 — 메타버스 · STO 실험 화면 (2026-12-13)
   -------------------------------------------------------------------------
   지도 화면(.map-area)의 [🧪 3D 시범] 버튼으로 들어갑니다.
   2D 카카오 지도는 그대로 두고 잠시 비켜 두었다가 [2D 지도] 로 돌아오면
   보고 있던 위치·배율을 그대로 이어받습니다.

   · 3D 엔진: MapLibre GL JS 4.7.1 (vendor/maplibre-gl.js — BSD-3, 로컬 사본)
     조작: 왼쪽 드래그=이동 · 오른쪽 드래그=회전·기울기 · Ctrl+드래그=기울기
           휠·핀치=확대 · 모바일 두 손가락=회전·기울기
   · 배경 지도: OpenFreeMap 벡터 타일(OpenStreetMap 기반, 인증키 없음)
     + 건물 fill-extrusion(render_height) → 기울인 화면에서 입체 건물
   · 물건 핀: 현재 2D 지도에 걸린 필터 결과(state.filtered)를 그대로 옮겨
     섹터 색으로 찍습니다. 같은 좌표의 물건은 한 핀으로 묶고, 멀리서 보면
     MapLibre 기본 클러스터로 뭉칩니다.
   · 시범 카드: 공개 기본 필드(물건명·주소·권역·섹터·연면적·진행 상태)만
     표시합니다. facts·소유자 실명·비공개 가격·내부 메모·비고는 절대
     카드로 옮기지 않습니다(비회원 공개 화면에서도 열릴 수 있음).
     - 📸 현장 사진: 이 기기(localStorage)에만 임시 저장 — 서버 전송 없음
     - STO 관심: 모의 단위 선택 → 이 기기의 시범 참여 수·금액만 올라감

   🗺️ 브이월드 3D (2026-12-19): config.js 에 VWORLD_3D_KEY 가 있으면 3D 진입 시
      배경을 브이월드 WebGL 3D 지도 API 3.0 (Cesium 기반)으로 불러옵니다.
      · 브이월드 3D API 는 MapLibre 용 스타일 URL 이 없는 별도 SDK 라서
        pilot3d/vworld3d.html iframe 안에서 map.vworld.kr/js/webglMapInit.js.do 를
        불러옵니다(iframe 은 3D 를 열 때만 생성·제거 — 기본 OFF·지연 로드).
        ※ 예전 VWORLD_3D_STYLE 훅(styleTarget)은 MapLibre 경로 전용으로 남겨 둡니다.
      · 로드 실패 · 키 만료/무효(403) · WebGL 미지원/컨텍스트 손실 · 타임아웃이면
        iframe 을 걷어 내고 카카오 2D 지도로 돌아갑니다(토스트 안내).
      · 모바일은 첫 진입 시 데이터 사용 경고 확인을 받고, WebGL 을 먼저 점검합니다.
      · 3D 를 보는 동안 카카오 지도는 숨김(.p3-away) + 드래그·줌 잠금, 나가면 복원.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var STORE = (CFG.STORAGE_PREFIX || 'nai-map') + ':3d:v1:';
  /* 🗺️ 브이월드 3D 키 — 있으면 3D 배경을 브이월드 3D(Cesium)로, 없으면 기존 MapLibre 배경으로 */
  var VW_KEY = String(CFG.VWORLD_3D_KEY || '').trim();
  var VW_DOMAIN = String(CFG.VWORLD_3D_DOMAIN || CFG.VWORLD_DOMAIN || 'dealbridge.co.kr').trim();
  var VW_PAGE = 'pilot3d/vworld3d.html';
  var USE_VWORLD = !!VW_KEY;
  var SECTORS = CFG.SECTORS || {
    hotel: { label: '호텔', color: '#e5484d' },
    logistics: { label: '물류센터', color: '#2f6fed' },
    office: { label: '오피스', color: '#12a06b' },
    datacenter: { label: '데이터센터', color: '#8b5cf6' },
    shipper: { label: '화주 입주 현황', color: '#f97316' },
    retail: { label: '리테일', color: '#db2777' },
    living: { label: '멀티패밀리·임대·코리빙', color: '#0891b2' }
  };
  var DEFAULT_CENTER = CFG.DEFAULT_CENTER || { lat: 37.5665, lng: 126.978 };
  var PITCH = 55, BEARING = -18;
  var LIB_URL = 'vendor/maplibre-gl.js';
  var CSS_URL = 'vendor/maplibre-gl.css';
  var STYLE_URL = 'pilot3d/style.json';

  /* 카드에 올릴 수 있는 공개 필드 — 이 목록 밖의 값은 읽지도 쓰지도 않습니다. */
  var CARD_FIELDS = ['id', 'name', 'sector', 'address', 'region', 'sub_type', 'scale_info', 'status_group', 'lat', 'lng'];

  var S = {
    open: false, booted: false, btn: null, root: null, mapEl: null, cardEl: null,
    map: null, lib: null, libPromise: null, ready: false,
    groups: {}, sig: '', cardKey: '', selectedUnit: 10000,
    poll: 0, baseZoom: 14, baseLevel: 8, error: '',
    /* 📍 내 위치(GPS) — 좌표는 이 브라우저 메모리 안에서만 씁니다. 서버 전송·저장 없음 */
    geo: null, geoPending: false,
    /* 💰 공개 거래가 배지 (시범) — price_chart_20y.js 공개 데이터만 사용 */
    priceBadges: true,
    /* 🗺️ 브이월드 3D 엔진 상태 (iframe) — null 이면 미사용/미로드 */
    v3: null,
    /* 🏗️ 개략 가설계 3D 매스 — mass_study.js 가 넘긴 spec (2026-12-19) */
    pendingMass: null, nextStart: null, massSpec: null, massVisible: true, massOpacity: 0.4,
    massHour: 14, massPlay: 0, massTimeInfo: null,
    /* 🏢 오피스 층별 투시(스태킹플랜) 시범 — stacking3d.js 가 만든 plan (2026-12-20) */
    stackSpec: null, stackOn: false, pendingStack: null, lastOfficeSel: '',
    distOn: '', distItem: null
  };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function toast(msg, isErr) {
    if (window.naiToast) { window.naiToast(msg, isErr); return; }
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (isErr ? ' err' : '');
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.add('hidden'); }, 3200);
  }
  function appState() { return (window.naiMap && window.naiMap.state) || null; }
  function sectorLabel(k) { return (SECTORS[k] && SECTORS[k].label) || k || '기타'; }
  function sectorColor(k) { return (SECTORS[k] && SECTORS[k].color) || '#64748b'; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function shorten(s) {
    s = String(s == null ? '' : s).trim();
    return s.length > 18 ? s.slice(0, 17) + '…' : s;
  }

  function fmtWon(v) {
    v = Math.max(0, Math.round(Number(v) || 0));
    if (v >= 100000000) return (Math.round(v / 10000000) / 10) + '억원';
    if (v >= 10000) return Math.round(v / 10000) + '만원';
    return v + '원';
  }

  /* ── 저장소(이 기기 한정) ─────────────────────────────────────────────── */
  function load(key, dflt) {
    try { var raw = localStorage.getItem(STORE + key); return raw ? JSON.parse(raw) : dflt; }
    catch (e) { return dflt; }
  }
  function save(key, val) {
    try { localStorage.setItem(STORE + key, JSON.stringify(val)); return true; }
    catch (e) { return false; }
  }

  /* ── 배경 스타일 — 브이월드 3D 키가 준비되면 그쪽으로 바뀝니다 ─────────── */
  function styleTarget() {
    var vw = String(CFG.VWORLD_3D_STYLE || '').trim();
    if (!vw) return STYLE_URL;
    var key = String(CFG.VWORLD_3D_KEY || CFG.VWORLD_KEY || '').trim();
    if (!key) return vw;
    return vw + (vw.indexOf('?') < 0 ? '?' : '&') + 'key=' + encodeURIComponent(key);
  }

  /* ── 3D 엔진 불러오기 ────────────────────────────────────────────────── */
  function ensureLib() {
    if (window.maplibregl) { S.lib = window.maplibregl; return Promise.resolve(S.lib); }
    if (S.libPromise) return S.libPromise;
    S.libPromise = new Promise(function (resolve, reject) {
      if (!document.getElementById('p3LibCss')) {
        var l = document.createElement('link');
        l.id = 'p3LibCss'; l.rel = 'stylesheet'; l.href = CSS_URL;
        document.head.appendChild(l);
      }
      var t = 0;
      var done = function () {
        clearInterval(t);
        if (window.maplibregl) { S.lib = window.maplibregl; resolve(S.lib); }
        else { S.libPromise = null; reject(new Error('3D 엔진을 불러오지 못했습니다.')); }
      };
      var sc = document.createElement('script');
      sc.src = LIB_URL; sc.async = true;
      sc.onload = done;
      sc.onerror = function () {
        clearInterval(t); S.libPromise = null;
        reject(new Error('3D 엔진 파일(vendor/maplibre-gl.js)을 불러오지 못했습니다.'));
      };
      document.head.appendChild(sc);
      /* 스크립트는 왔는데 전역 등록이 늦는 경우 대비 */
      t = setInterval(function () { if (window.maplibregl) done(); }, 120);
      setTimeout(function () { clearInterval(t); }, 20000);
    });
    return S.libPromise;
  }

  /* ── 화면 골격 ──────────────────────────────────────────────────────── */
  function buildRoot() {
    if (S.root) return S.root;
    var area = $('.map-area');
    if (!area) return null;
    var root = document.createElement('div');
    root.className = 'p3-root hidden';
    root.setAttribute('aria-label', '3D 시범 모드');
    root.innerHTML =
      '<div class="p3-map" style="position:absolute;inset:0"></div>' +
      '<div class="p3-hud">' +
        '<div class="p3-title"><b>🧪 3D 시범</b><span>메타버스 · STO 실험 화면 — 실제 서비스 전 확인용</span></div>' +
        '<div class="p3-actions">' +
          /* 🦅 버드뷰 / 🚶 아바타(휴먼스케일) 시점 전환 — 브이월드 3D (2026-12-19) */
          '<span class="p3-seg" role="group" aria-label="시점 전환 (버드뷰 · 아바타)">' +
            '<button type="button" class="p3-btn p3-vmode on" data-act="view-bird" aria-pressed="true" title="버드뷰 — 위에서 내려다보는 조감도">🦅 버드뷰</button>' +
            '<button type="button" class="p3-btn p3-vmode" data-act="view-avatar" aria-pressed="false" title="아바타(휴먼스케일) — 사람 눈높이에서 건물 보기 · 드래그 시선 회전 · WASD/방향 버튼 이동">🚶 아바타</button>' +
          '</span>' +
          '<button type="button" class="p3-btn p3-zoom" data-act="zoom-in" aria-label="확대">＋</button>' +
          '<button type="button" class="p3-btn p3-zoom" data-act="zoom-out" aria-label="축소">−</button>' +
          '<button type="button" class="p3-btn p3-rot" data-act="rot-l" aria-label="왼쪽으로 회전" title="왼쪽으로 회전">⟲</button>' +
          '<button type="button" class="p3-btn p3-rot" data-act="rot-r" aria-label="오른쪽으로 회전" title="오른쪽으로 회전">⟳</button>' +
          '<button type="button" class="p3-btn p3-geo" data-act="geo" title="내 위치(GPS)로 이동 — 위치 정보는 이 브라우저 안에서만 사용하며 서버에 저장하지 않습니다">📍 내 위치</button>' +
          /* 📷 로드뷰 — 현재 3D 위치(아바타·시점 중심) 또는 선택 물건 좌표로 카카오 로드뷰를 엽니다 (2026-12-19) */
          '<button type="button" class="p3-btn p3-rv-btn" data-act="roadview" title="현재 3D 위치(아바타·보고 있는 지점) 또는 선택 물건 주변의 카카오 로드뷰를 엽니다">📷 로드뷰</button>' +
          '<button type="button" class="p3-btn p3-price-btn on" data-act="price-badge" aria-pressed="true" title="공개 확인 거래가 배지 표시 (시범) — 확대 시 표시">💰 가격 배지</button>' +
          '<button type="button" class="p3-btn" data-act="buildings" title="건물이 입체로 보이는 배율로 확대 — 물건이 많은 곳을 중심으로">🏙️ 건물 보기</button>' +
          '<button type="button" class="p3-btn" data-act="reset" title="북쪽·기울기 55°·처음 배율로">↺ 리셋</button>' +
          /* 🏗️ 개략 가설계 3D 매스 컨트롤 — 매스가 있을 때만 표시 (2026-12-19) */
          '<span class="p3-mass-ctl hidden" role="group" aria-label="가설계 매스 표시">' +
            '<button type="button" class="p3-btn p3-mass-btn" data-act="mass-toggle" aria-pressed="true" title="가설계 매스 숨기기 / 다시 보기">🏗️ 매스 숨기기</button>' +
            '<label class="p3-mass-sun" title="시간대 — 태양 위치·그림자·야간 조명 (05:00~24:00)"><span class="p3-mass-sun-lbl" id="p3MassTimeLbl">☀️ 14:00 낮</span><input type="range" id="p3MassTime" min="5" max="24" step="0.5" value="14" aria-label="시간대 (시)"></label>' +
            '<button type="button" class="p3-btn p3-mass-play" data-act="mass-time-play" aria-pressed="false" title="시간대 자동 재생 (낮 → 일몰 → 야간)" aria-label="시간대 자동 재생">▶</button>' +
            '<label class="p3-mass-op" title="매스 불투명도 — 낮추면 반투명"><span>불투명</span><input type="range" id="p3MassOpacity" min="15" max="100" step="5" value="100" aria-label="매스 불투명도"></label>' +
            '<button type="button" class="p3-btn p3-mass-edit" data-act="mass-edit" title="가설계 입력으로 돌아가 층수·건폐율·용적률을 바꾼 뒤 다시 [🏗️ 3D 매스 보기]">🧱 가설계 수정</button>' +
          '</span>' +
          /* 🏙️ 서울 개발사업지 레이어 — 국제업무지구·이촌1구역·서울역 북부·잠실·GBC (2026-12-20) */
          '<span class="p3-dist-ctl hidden" role="group" aria-label="서울 개발사업지 3D 매스">' +
            '<button type="button" class="p3-btn p3-dist-btn" data-act="dist-toggle" data-dist="yibd" title="용산 국제업무지구(정비창) 계획 매스 — 공개 자료 기반 개략 재현">🏙️ 국제업무지구</button>' +
            '<button type="button" class="p3-btn p3-dist-btn" data-act="dist-toggle" data-dist="ichon1" title="이촌1구역 재건축 — 정비구역 지정(2026-10-22)">🏘️ 이촌1구역</button>' +
            '<button type="button" class="p3-btn p3-dist-btn" data-act="dist-toggle" data-dist="seoulstn" title="서울역 북부역세권 복합개발 — 공사 중">🚉 서울역 북부</button>' +
            '<button type="button" class="p3-btn p3-dist-btn" data-act="dist-toggle" data-dist="jamsil" title="잠실 스포츠·MICE 복합공간 — 실시협약 단계">🏟️ 잠실 MICE</button>' +
            '<button type="button" class="p3-btn p3-dist-btn" data-act="dist-toggle" data-dist="gbc" title="삼성동 GBC 부지 — 계획변경 협상 중">🏢 GBC</button>' +
            '<span class="p3-dist-sep" aria-hidden="true">│ 2차 후보</span>' +
            '<button type="button" class="p3-btn p3-dist-btn p3-dist-cand" data-act="dist-toggle" data-dist="cand-sdbc" title="창동·상계 서울디지털바이오시티(S-DBC) — 창동차량기지 246,998㎡, 산단 지정 추진">🏭 S-DBC</button>' +
            '<button type="button" class="p3-btn p3-dist-btn p3-dist-cand" data-act="dist-toggle" data-dist="cand-arena" title="창동 서울아레나 — 18,000석 K-POP 공연장, 2027 상반기 개관 목표">🎤 서울아레나</button>' +
            '<button type="button" class="p3-btn p3-dist-btn p3-dist-cand" data-act="dist-toggle" data-dist="cand-dmc" title="상암 DMC 랜드마크 용지(F1·F2) — 37,262.3㎡, 7차 공급공고">🗼 DMC 랜드마크</button>' +
            '<button type="button" class="p3-btn p3-dist-btn p3-dist-cand" data-act="dist-toggle" data-dist="cand-susaek" title="수색·DMC역 철도부지 복합개발 — 재검토 단계">🚉 수색·DMC</button>' +
            '<button type="button" class="p3-btn p3-dist-btn p3-dist-cand" data-act="dist-toggle" data-dist="cand-magok" title="마곡산업단지 복합용지 33필지 125,227㎡ — 공급공고">🧪 마곡 복합용지</button>' +
            '<button type="button" class="p3-btn p3-dist-btn p3-dist-cand" data-act="dist-toggle" data-dist="cand-wbt" title="서부트럭터미널 도시첨단물류단지 — 104,000㎡, 1조 9,000억 원">🚛 서부트럭터미널</button>' +
            '<button type="button" class="p3-btn p3-dist-btn p3-dist-cand" data-act="dist-toggle" data-dist="cand-mpm" title="마포농수산물시장 복합화 — 110,350㎡, 민관동행 공모 예정">🐟 마포농수산물</button>' +
            '<button type="button" class="p3-btn p3-dist-btn p3-dist-cand" data-act="dist-toggle" data-dist="cand-gcf" title="독산동 공군부대 부지 — 125,000㎡, 공간혁신구역(화이트 존)">✈️ 독산동 군부지</button>' +
            '<button type="button" class="p3-btn p3-dist-btn p3-dist-cand" data-act="dist-toggle" data-dist="cand-yeouido" title="동여의도 주차장 부지 사전협상 — 여의도동 61-1, 8,264㎡">🏦 동여의도 주차장</button>' +
            '<button type="button" class="p3-btn p3-dist-btn p3-dist-cand" data-act="dist-toggle" data-dist="cand-yeomchang" title="염창역 남측 도심 공공주택 복합사업 후보지 — 117,900㎡, 4,222가구">🏘️ 염창역 남측</button>' +
          '</span>' +
          /* 🏢 층별 투시(스태킹플랜) 컨트롤 — 오피스 물건 카드가 열려 있을 때만 표시 (2026-12-20) */
          '<span class="p3-stk-ctl hidden" role="group" aria-label="층별 투시">' +
            '<button type="button" class="p3-btn p3-stk-hud-btn" data-act="stack-toggle" aria-pressed="false" title="선택한 오피스의 층별 임차·공실 현황을 3D 블록으로 표시/숨김 (시범)">🏢 층별 투시</button>' +
          '</span>' +
          '<button type="button" class="p3-btn p3-back" data-act="back" title="원래 2D 지도로 돌아갑니다">2D 지도</button>' +
        '</div>' +
      '</div>' +
      '<div class="p3-legend hidden" aria-label="섹터 범례"></div>' +
      '<div class="p3-stk-hud-legend hidden" aria-label="층별 투시 범례"></div>' +
      '<div class="p3-hint2">드래그: 이동 · 우클릭 드래그: 회전·기울기 · Ctrl+드래그: 기울기 · 휠·핀치: 확대</div>' +
      /* 🚶 아바타 뷰 온스크린 이동 버튼 (모바일 터치용 · 아바타 모드에서만 보임) */
      '<div class="p3-dpad hidden" role="group" aria-label="아바타 이동 (앞·뒤·좌·우)">' +
        '<button type="button" class="p3-dbtn" data-act="av-fwd" aria-label="앞으로 한 걸음">▲</button>' +
        '<button type="button" class="p3-dbtn" data-act="av-left" aria-label="왼쪽 한 걸음">◀</button>' +
        '<button type="button" class="p3-dbtn" data-act="av-back" aria-label="뒤로 한 걸음">▼</button>' +
        '<button type="button" class="p3-dbtn" data-act="av-right" aria-label="오른쪽 한 걸음">▶</button>' +
      '</div>' +
      '<div class="p3-status hidden"></div>' +
      '<div class="p3-card hidden" role="dialog" aria-label="3D 물건 카드"></div>' +
      '<div class="p3-dist-panel hidden" role="dialog" aria-label="개발사업지 개요"></div>' +
      /* 📱 모바일 첫 3D 진입 확인 — 데이터 사용 경고 (기본 OFF 유지) */
      '<div class="p3-confirm hidden" role="dialog" aria-modal="true" aria-label="모바일 3D 불러오기 확인">' +
        '<div class="p3-confirm-card">' +
          '<h3>📱 모바일에서 3D 지도를 불러올까요?</h3>' +
          '<p>브이월드 3D는 건물 입체 모형·영상 타일을 내려받아 <b>데이터를 많이 사용</b>하고(수 MB~수십 MB), 저사양 기기에서는 느리거나 멈출 수 있습니다.</p>' +
          '<p class="p3-confirm-note">Wi-Fi 환경을 권장합니다. 불러오지 못하면 2D 지도로 그대로 돌아갑니다.</p>' +
          '<div class="p3-confirm-btns">' +
            '<button type="button" class="p3-btn" data-act="v3-cancel">취소 (2D 유지)</button>' +
            '<button type="button" class="p3-btn p3-back" data-act="v3-ok">불러오기</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    area.appendChild(root);
    S.root = root;
    S.mapEl = $('.p3-map', root);
    S.cardEl = $('.p3-card', root);

    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'back') { close3d(); return; }
      if (act === 'geo') { locate3d(); return; }
      if (act === 'roadview') { openRoadviewFrom3D(); return; }
      if (act === 'price-badge') { togglePriceBadge(); return; }
      /* 모바일 확인 대화상자 */
      if (act === 'v3-ok') { save('mobileAck', true); hideMobileConfirm(); startVWorldLoad(); return; }
      if (act === 'v3-cancel') { close3d(true); toast('2D 지도로 돌아왔습니다.'); return; }
      /* 🏢 층별 투시 토글 — 카드 버튼은 onCardClick 이 먼저 처리(stopPropagation), 여기는 HUD 버튼 */
      if (act === 'stack-toggle') { toggleStackForCard(); return; }
      /* 🗺️ 브이월드 3D 엔진 */
      if (S.v3) {
        if (act === 'mass-edit') { openMassEditor(); return; }
        if (act === 'mass-time-play') { toggleMassPlay(); return; }
        if (act === 'dist-toggle') { toggleDistrict(b.getAttribute('data-dist')); return; }
        if (act === 'dist-close') { closeDistPanel(); return; }
        var api = v3api();
        if (!api || !S.v3.ready) return;
        if (act === 'mass-toggle') { setMassVisible(!S.massVisible); return; }
        if (act === 'view-bird') { api.setMode('bird'); return; }
        if (act === 'view-avatar') { api.setMode('avatar'); return; }
        if (act === 'av-fwd') { api.step(3, 0); return; }
        if (act === 'av-back') { api.step(-3, 0); return; }
        if (act === 'av-left') { api.step(0, -2.5); return; }
        if (act === 'av-right') { api.step(0, 2.5); return; }
        if (act === 'zoom-in') api.zoomBy(1);
        else if (act === 'zoom-out') api.zoomBy(-1);
        else if (act === 'buildings') showBuildingsV3();
        else if (act === 'rot-l') api.rotateBy(-30);
        else if (act === 'rot-r') api.rotateBy(30);
        else if (act === 'reset') api.reset();
        return;
      }
      if (!S.map) return;
      if (act === 'zoom-in') S.map.zoomIn({ duration: 260 });
      else if (act === 'zoom-out') S.map.zoomOut({ duration: 260 });
      else if (act === 'buildings') showBuildings();
      else if (act === 'rot-l') S.map.easeTo({ bearing: S.map.getBearing() - 30, duration: 320 });
      else if (act === 'rot-r') S.map.easeTo({ bearing: S.map.getBearing() + 30, duration: 320 });
      else if (act === 'reset') S.map.easeTo({ pitch: PITCH, bearing: BEARING, zoom: S.baseZoom, duration: 520 });
    });

    S.cardEl.addEventListener('click', onCardClick);
    S.cardEl.addEventListener('change', onCardChange);
    /* 🏗️ 매스 투명도 슬라이더 */
    root.addEventListener('input', function (e) {
      var t = e.target;
      if (t && t.id === 'p3MassOpacity') setMassOpacity(Number(t.value) / 100);
      else if (t && t.id === 'p3MassTime') { stopMassPlay(); setMassTime(Number(t.value), true); }
    });
    return root;
  }

  function status(msg, isErr, keep) {
    var el = S.root && $('.p3-status', S.root);
    if (!el) return;
    if (!msg) { el.classList.add('hidden'); el.innerHTML = ''; return; }
    el.className = 'p3-status' + (isErr ? ' err' : '');
    el.innerHTML = msg + (keep ? '' : '');
    if (!keep) {
      clearTimeout(status._t);
      status._t = setTimeout(function () { el.classList.add('hidden'); }, 5200);
    }
  }

  /* ── 2D 지도 → 3D 카메라 ────────────────────────────────────────────── */
  function viewFrom2d() {
    var st = appState();
    var c = null, level = 8;
    if (st && st.map && st.mapReady) {
      try {
        c = st.map.getCenter();
        level = st.map.getLevel();
      } catch (e) { c = null; }
    }
    var lat = (c && Math.abs(c.getLat()) > 1) ? c.getLat() : DEFAULT_CENTER.lat;
    var lng = (c && Math.abs(c.getLng()) > 1) ? c.getLng() : DEFAULT_CENTER.lng;
    /* 카카오 레벨 ≈ 20 - 줌 (레벨 8 = 서울권 ≈ 줌 12, 레벨 14 = 전국 ≈ 줌 6).
       2D 화면을 그대로 이어받고, 건물은 확대하면 보입니다.
       (전국 단위 화면에서는 이대로 보이고 [🏙️ 건물 보기] 로 한 번에 내려갑니다.) */
    var zoom = clamp(20 - (Number(level) || 8), 4, 17.2);
    return { lat: lat, lng: lng, zoom: zoom, level: level };
  }

  /* 필터 결과가 가장 빽빽한 곳(0.01° 격자) — [🏙️ 건물 보기] 의 목적지 */
  function densestTarget() {
    var st = appState();
    var list = (st && st.filtered) || [];
    var cells = {}, best = null;
    list.forEach(function (a) {
      if (!a || !a.lat || !a.lng) return;
      if (!isFinite(Number(a.lat)) || !isFinite(Number(a.lng))) return;
      var k = Math.round(Number(a.lat) * 100) + ',' + Math.round(Number(a.lng) * 100);
      var c = cells[k] || (cells[k] = { n: 0, lat: 0, lng: 0 });
      c.n++; c.lat += Number(a.lat); c.lng += Number(a.lng);
    });
    Object.keys(cells).forEach(function (k) {
      var c = cells[k];
      if (!best || c.n > best.n) best = { n: c.n, lat: c.lat / c.n, lng: c.lng / c.n };
    });
    return best;
  }

  function showBuildings() {
    if (!S.map) return;
    var t = densestTarget();
    if (!t) { toast('지금 필터에 좌표가 있는 물건이 없습니다.', true); return; }
    S.map.flyTo({ center: [t.lng, t.lat], zoom: 16.1, pitch: PITCH, bearing: BEARING, duration: 1600 });
  }

  /* ── 📍 내 위치(GPS) — 3D 시범 (2026-12-18) ────────────────────────
     · 위치 좌표는 이 브라우저 메모리 안에서만 사용합니다. 서버 전송·저장 없음.
     · GeoJSON source(p3-geo) 하나에 정확도 원(폴리곤)과 현재 위치 점을 담아
       레이어 두 장(p3-geo-acc · p3-geo-dot)으로 그립니다. 재클릭 시 데이터만 갈아끼움.
     · 카메라는 지정 좌표로 flyTo(줌 ≥ 15.5, 기울기 55°, 900ms). */
  var GEOR = 6371000;
  function geoMeters(lat1, lng1, lat2, lng2) {
    var rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * GEOR * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  function geoCounts(lat, lng) {
    var st = appState();
    var list = (st && st.filtered) || [];
    var n1 = 0, n3 = 0;
    list.forEach(function (a) {
      if (!a || !a.lat || !a.lng) return;
      var la = Number(a.lat), ln = Number(a.lng);
      if (!isFinite(la) || !isFinite(ln)) return;
      var d = geoMeters(lat, lng, la, ln);
      if (d <= 1000) n1++;
      if (d <= 3000) n3++;
    });
    return { n1: n1, n3: n3 };
  }
  function geoErrorText(err) {
    var code = err && err.code;
    if (code === 1) return '위치 권한이 거부되었습니다 — 브라우저 주소창의 위치 권한을 허용한 뒤 다시 눌러 주세요.';
    if (code === 2) return '현재 위치를 확인할 수 없습니다 — GPS·네트워크 상태를 확인해 주세요.';
    if (code === 3) return '위치 확인 시간이 초과되었습니다 — 잠시 후 다시 시도해 주세요.';
    return '내 위치를 확인하지 못했습니다.';
  }
  function geoFeatures(lat, lng, radius) {
    var steps = 64, ring = [], rad = Math.PI / 180;
    var dLat = radius / 111320;
    var dLng = radius / (111320 * Math.max(0.2, Math.cos(lat * rad)));
    for (var i = 0; i <= steps; i++) {
      var a = (i / steps) * Math.PI * 2;
      ring.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
    }
    return { type: 'FeatureCollection', features: [
      { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: { kind: 'accuracy' } },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: { kind: 'me' } }
    ] };
  }
  function ensureGeoLayers() {
    if (!S.map || !S.ready) return false;
    try {
      if (!S.map.getSource('p3-geo')) {
        S.map.addSource('p3-geo', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      }
      if (!S.map.getLayer('p3-geo-acc')) {
        S.map.addLayer({
          id: 'p3-geo-acc', type: 'fill', source: 'p3-geo',
          filter: ['==', ['get', 'kind'], 'accuracy'],
          paint: { 'fill-color': '#3b82f6', 'fill-opacity': 0.14 }
        });
      }
      if (!S.map.getLayer('p3-geo-dot')) {
        S.map.addLayer({
          id: 'p3-geo-dot', type: 'circle', source: 'p3-geo',
          filter: ['==', ['get', 'kind'], 'me'],
          paint: {
            'circle-radius': 7, 'circle-color': '#2563eb',
            'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3
          }
        });
      }
    } catch (e) { return false; }
    return true;
  }
  function paintGeoData(g) {
    if (!S.map || !S.ready || !g) return;
    if (!ensureGeoLayers()) return;
    try {
      S.map.getSource('p3-geo').setData(geoFeatures(g.lat, g.lng, Math.max(Number(g.accuracy) || 0, 15)));
    } catch (e) { /* noop */ }
  }
  function applyGeo3d(g, fly) {
    if (!S.map || !S.ready || !g) return;
    paintGeoData(g);
    if (fly) {
      try {
        S.map.flyTo({ center: [g.lng, g.lat], zoom: Math.max(S.map.getZoom(), 15.5), pitch: 55, duration: 900 });
      } catch (e) { /* noop */ }
    }
  }
  /* 🗺️ 브이월드 3D — 내 위치 표시 + 이동 */
  function applyGeoV3(g, fly) {
    var api = v3api();
    if (!api || !g) return;
    try { api.setGeo({ lat: g.lat, lng: g.lng, accuracy: Number(g.accuracy) || 0 }); } catch (e) { /* noop */ }
    if (fly) {
      try { api.flyTo({ lat: g.lat, lng: g.lng, zoom: 15.5, heading: BEARING, pitch: PITCH }, 900); } catch (e) { /* noop */ }
    }
  }
  function locate3d() {
    if (!navigator.geolocation || typeof navigator.geolocation.getCurrentPosition !== 'function') {
      toast('이 브라우저에서는 위치 기능을 사용할 수 없습니다.', true);
      return;
    }
    var btn = S.root && $('.p3-btn[data-act="geo"]', S.root);
    var busy = function (on) {
      if (!btn) return;
      btn.disabled = !!on;
      btn.classList.toggle('is-busy', !!on);
      btn.textContent = on ? '📍 확인 중…' : '📍 내 위치';
    };
    busy(true);
    navigator.geolocation.getCurrentPosition(function (pos) {
      busy(false);
      var c = pos && pos.coords;
      var lat = Number(c && c.latitude), lng = Number(c && c.longitude);
      var accuracy = Number(c && c.accuracy) || 0;
      if (!isFinite(lat) || !isFinite(lng)) { toast('위치 좌표를 읽지 못했습니다.', true); return; }
      S.geo = { lat: lat, lng: lng, accuracy: accuracy };
      if (S.v3) {
        if (!S.v3.ready) {
          S.geoPending = true;
          status('3D 지도를 불러오는 중입니다 — 잠시 후 내 위치로 이동합니다.', false, true);
          return;
        }
        applyGeoV3(S.geo, true);
        var cnt3 = geoCounts(lat, lng);
        toast('📍 내 위치로 이동 — 반경 1km ' + cnt3.n1 + '건 · 3km ' + cnt3.n3 + '건 (현재 필터 기준)');
        return;
      }
      if (!S.map) { toast('3D 지도를 불러온 뒤에 내 위치를 쓸 수 있습니다.', true); return; }
      if (!S.ready) {
        S.geoPending = true;
        status('3D 지도를 불러오는 중입니다 — 잠시 후 내 위치로 이동합니다.', false, true);
        return;
      }
      applyGeo3d(S.geo, true);
      var cnt = geoCounts(lat, lng);
      toast('📍 내 위치로 이동 — 반경 1km ' + cnt.n1 + '건 · 3km ' + cnt.n3 + '건 (현재 필터 기준)');
    }, function (err) {
      busy(false);
      toast(geoErrorText(err), true);
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
  }

  /* ── 💰 공개 거래가 배지 (시범) — price_chart_20y.js 공개 데이터만 사용 ───── */
  function applyPriceBadgeLayer() {
    if (S.map && S.ready) {
      try {
        if (S.map.getLayer('p3-price')) S.map.setLayoutProperty('p3-price', 'visibility', S.priceBadges !== false ? 'visible' : 'none');
      } catch (e) { /* noop */ }
    }
    if (S.v3 && S.v3.ready) {
      var api = v3api();
      if (api) { try { api.setPriceBadges(S.priceBadges !== false); } catch (e) { /* noop */ } }
    }
    var b = S.root && $('.p3-btn[data-act="price-badge"]', S.root);
    if (b) { b.classList.toggle('on', S.priceBadges !== false); b.setAttribute('aria-pressed', String(S.priceBadges !== false)); }
  }
  function togglePriceBadge() {
    S.priceBadges = !(S.priceBadges !== false);
    applyPriceBadgeLayer();
    toast(S.priceBadges ? '💰 가격 배지 ON — 확대하면 공개 거래가가 표시됩니다.' : '💰 가격 배지 OFF');
  }

  /* ── 필터 결과 → 핀 ─────────────────────────────────────────────────── */
  function pinsData() {
    var st = appState();
    var list = (st && st.filtered) || [];
    var groups = {}, feats = [];
    list.forEach(function (a) {
      if (!a || !a.lat || !a.lng) return;
      if (!isFinite(Number(a.lat)) || !isFinite(Number(a.lng))) return;
      var k = Number(a.lat).toFixed(5) + ',' + Number(a.lng).toFixed(5);
      (groups[k] = groups[k] || []).push(a);
    });
    Object.keys(groups).forEach(function (k) {
      var g = groups[k];
      var a = g[0];
      var pb = (window.NAI_PC20Y && window.NAI_PC20Y.badgeForAssetObject) ? window.NAI_PC20Y.badgeForAssetObject(a) : null;
      feats.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [Number(a.lng), Number(a.lat)] },
        properties: {
          key: k,
          ids: g.map(function (x) { return x.id; }).join('|'),
          count: g.length,
          name: String(a.name || ''),
          /* 지도 위 라벨은 짧게 — 전체 이름은 카드에서 보입니다. */
          name_short: shorten(a.name),
          sector: String(a.sector || ''),
          color: sectorColor(a.sector),
          has_badge: pb ? 1 : 0,
          badge: pb ? String(pb.text) : '',
          badge_dir: pb ? String(pb.dir) : ''
        }
      });
    });
    /* 블리츠 특계7·특계8 카드용 보완 그룹(필터 밖에서 연 경우) 유지 */
    if (S.extraGroups) {
      Object.keys(S.extraGroups).forEach(function (k) { if (!groups[k]) groups[k] = S.extraGroups[k]; });
    }
    S.groups = groups;
    return feats;
  }

  function pinsSignature() {
    var st = appState();
    var list = (st && st.filtered) || [];
    var f = (st && st.filters) || {};
    var head = list.slice(0, 3).map(function (a) { return a.id; }).join(',');
    var tail = list.slice(-3).map(function (a) { return a.id; }).join(',');
    return list.length + '|' + head + '|' + tail + '|' + (f.region || '') + '|' + (f.query || '') +
      '|' + (f.dealType || '') + '|' + (f.mode || '');
  }

  function paintPins(force) {
    if (S.v3) return paintPinsV3(force);
    if (!S.map || !S.ready) return;
    var sig = pinsSignature();
    if (!force && sig === S.sig) return;
    S.sig = sig;
    var src = S.map.getSource('p3-assets');
    if (!src) return;
    var feats = pinsData();
    src.setData({ type: 'FeatureCollection', features: feats });
    paintLegend(feats);
    if (!feats.length) status('지금 필터에 지도로 표시할 물건이 없습니다.<br>왼쪽 목록의 필터를 조정해 보세요.', false, false);
  }

  function paintLegend(feats) {
    var el = S.root && $('.p3-legend', S.root);
    if (!el) return;
    var seen = {}, order = [];
    feats.forEach(function (f) {
      var s = f.properties.sector;
      if (!s || seen[s]) return;
      seen[s] = 1; order.push(s);
    });
    if (!order.length) { el.classList.add('hidden'); el.innerHTML = ''; return; }
    el.innerHTML = order.map(function (s) {
      return '<span><i style="background:' + esc(sectorColor(s)) + '"></i>' + esc(sectorLabel(s)) + '</span>';
    }).join('');
    el.classList.remove('hidden');
  }

  /* ══════════════════════════════════════════════════════════════════════
     🗺️ 브이월드 WebGL 3D 엔진 (iframe · API 3.0 Cesium) — 2026-12-19
     - 3D 진입 때만 pilot3d/vworld3d.html iframe 을 만듭니다(기본 OFF·지연 로드).
     - 준비되면 iframe 이 NAI_PILOT3D._vworldEvent('ready') 로 알려 줍니다.
     - 키 무효·403·스크립트 실패·WebGL 불가/손실·시간초과 → iframe 제거 + 2D 복귀
     ══════════════════════════════════════════════════════════════════════ */
  function v3api() {
    try {
      var cw = S.v3 && S.v3.iframe && S.v3.iframe.contentWindow;
      return (cw && cw.P3V3 && typeof cw.P3V3.setPins === 'function') ? cw.P3V3 : null;
    } catch (e) { return null; }
  }
  function isMobileUA() {
    try {
      if (navigator.userAgentData && navigator.userAgentData.mobile) return true;
      return /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(navigator.userAgent || '');
    } catch (e) { return false; }
  }
  function probeWebGL() {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return false;
      try { var ex = gl.getExtension('WEBGL_lose_context'); if (ex) ex.loseContext(); } catch (e) { /* noop */ }
      return true;
    } catch (e) { return false; }
  }
  /* 2D 카카오 지도 제스처 잠금 — 3D 중 #map 은 display:none(.p3-away) 이기도 하지만
     드래그·줌·키보드까지 확실히 막고, 2D 로 돌아오면 복원합니다. */
  function lockMapGestures(on) {
    var st = appState();
    var m = st && st.map;
    if (!m) return;
    try { if (typeof m.setDraggable === 'function') m.setDraggable(!on); } catch (e) { /* noop */ }
    try { if (typeof m.setZoomable === 'function') m.setZoomable(!on); } catch (e) { /* noop */ }
    try { if (typeof m.setKeyboardShortcuts === 'function') m.setKeyboardShortcuts(!on); } catch (e) { /* noop */ }
  }
  function hideMobileConfirm() {
    var el = S.root && $('.p3-confirm', S.root);
    if (el) el.classList.add('hidden');
  }
  /* ══════════════════════════════════════════════════════════════════════
     🏙️ 서울 개발사업지 레이어 (districts3d.js · 2026-12-20)
     · HUD 버튼으로 레이어를 켜고 끄며, 매스 클릭 시 사업 개요 패널을 엽니다.
     ══════════════════════════════════════════════════════════════════════ */
  function districtData() { try { return window.NAI_DISTRICTS || null; } catch (e) { return null; } }
  function paintDistCtl() {
    if (!S.root) return;
    var ctl = $('.p3-dist-ctl', S.root);
    if (!ctl) return;
    ctl.classList.toggle('hidden', !(S.v3 && S.v3.ready && districtData()));
    var bs = ctl.querySelectorAll('.p3-dist-btn');
    for (var i = 0; i < bs.length; i++) {
      var on = bs[i].getAttribute('data-dist') === S.distOn;
      bs[i].classList.toggle('on', on);
      bs[i].setAttribute('aria-pressed', String(on));
    }
  }
  function closeDistPanel() {
    var p = S.root && $('.p3-dist-panel', S.root);
    if (p) p.classList.add('hidden');
    S.distItem = null;
  }
  function openDistPanel(found) {
    var p = S.root && $('.p3-dist-panel', S.root);
    if (!p || !found || !found.mass) return;
    var m = found.mass, det = m.detail || {};
    var stageKey = det.stage || 'planning';
    var rows = (det.items || []).map(function (r) {
      return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>';
    }).join('');
    var srcs = (det.sources || []).map(function (s) {
      return '<li><a href="' + esc(s[1]) + '" target="_blank" rel="noopener">' + esc(s[0]) + '</a></li>';
    }).join('');
    p.innerHTML = '' +
      '<div class="p3-dist-head">' +
        '<div><span class="p3-dist-stage ' + esc(stageKey) + '">' + esc(det.stageLabel || '단계 미확인') + '</span>' +
        '<h3>' + esc(m.name) + '</h3><p class="p3-dist-addr">' + esc(det.address || '') + '</p></div>' +
        '<button type="button" class="p3-dist-x" data-act="dist-close" aria-label="닫기">×</button>' +
      '</div>' +
      '<table class="p3-dist-facts">' + rows + '</table>' +
      '<p class="p3-dist-date"><b>계획 공개·기준</b> ' + esc(det.date || '미확인') + '</p>' +
      '<p class="p3-dist-basis">' + esc(det.basis || '') + '</p>' +
      (m.parcelMeta ? '<p class="p3-dist-basis">🧭 필지 정합 — ' + esc(m.parcelMeta.jibun || '') + ' <span class="p3-dist-pnu">' + esc(m.parcelMeta.pnu || '') + '</span> · ' + esc(m.parcelMeta.note || '') + '</p>' : '') +
      (m.street ? '<p class="p3-dist-basis">🛣️ 바닥 도로 차선·횡단보도·차량 — 접도 기준 개략 재현</p>' : '') +
      '<div class="p3-dist-src"><b>출처</b><ul>' + srcs + '</ul></div>' +
      '<p class="p3-dist-note">딜브릿지 개략 재현 — 공개 자료의 수치만 사용했으며 화면의 외장·높이·배치는 실제 설계와 다를 수 있습니다.</p>';
    p.classList.remove('hidden');
    S.distItem = m.id;
  }
  function toggleDistrict(gid) {
    var D = districtData();
    var api = v3api();
    if (!D || !api) return;
    if (!gid || !D.groups[gid]) return;
    if (S.distOn === gid) {
      try { api.clearDistricts(); } catch (e) { /* noop */ }
      S.distOn = ''; closeDistPanel(); paintDistCtl();
      toast('🏙️ 개발사업지 레이어를 껐습니다');
      return;
    }
    var grp = D.groups[gid];
    try {
      var res = api.setDistricts({ groupId: gid, masses: grp.masses });
      S.distOn = gid;
      api.flyTo({ lat: grp.center.lat, lng: grp.center.lng, range: grp.range || 1200, heading: BEARING, pitch: PITCH }, 900);
      var p = S.root && $('.p3-dist-panel', S.root);
      if (p) {
        p.innerHTML = '<div class="p3-dist-head"><div><h3>' + esc(grp.label) + '</h3></div>' +
          '<button type="button" class="p3-dist-x" data-act="dist-close" aria-label="닫기">×</button></div>' +
          '<p class="p3-dist-intro">' + esc(grp.intro || '') + '</p>' +
          '<p class="p3-dist-note">매스를 누르면 사업 개요가 열립니다 · 공개 자료 기반 딜브릿지 개략 재현<br>🧭 바닥 필지 경계·방위각: 브이월드 연속지적도 대표 필지 기준 · 🛣️ 도로·차선·차량: 접도 기준 개략 재현</p>';
        p.classList.remove('hidden');
      }
      toast(grp.label + ' — 매스 ' + res.count + '개 표시 (공개 자료 기반 개략 재현)');
    } catch (e2) {
      toast('개발사업지 레이어를 표시하지 못했습니다: ' + String((e2 && e2.message) || e2), true);
    }
    paintDistCtl();
  }
  function onDistrictPick(id) {
    var D = districtData();
    if (!D || !id) return;
    var f = D.find(id);
    if (!f) return;
    openDistPanel(f);
    var api = v3api();
    if (api) {
      try { api.flyTo({ lat: f.mass.lat, lng: f.mass.lng, range: Math.min(f.group.range || 700, 700), heading: BEARING, pitch: PITCH }, 650); } catch (e) { /* noop */ }
    }
  }
  function teardownVWorld() {
    if (!S.v3) return;
    stopMassPlay();
    S.massTimeInfo = null;
    try { clearTimeout(S.v3.timer); } catch (e) { /* noop */ }
    try { if (S.v3.iframe && S.v3.iframe.parentNode) S.v3.iframe.parentNode.removeChild(S.v3.iframe); } catch (e) { /* noop */ }
    S.v3 = null;
    S.pendingMass = null; S.massSpec = null; S.nextStart = null; S.lastBlitzSel = '';
    S.distOn = ''; closeDistPanel();
    S.stackSpec = null; S.stackOn = false; S.pendingStack = null; S.lastOfficeSel = '';
    hideMobileConfirm();
    paintMassCtl();
    paintStackCtl();
    if (S.root) S.root.classList.remove('p3-vworld');
    if (S.root) S.root.classList.remove('p3-avatar-on');
  }
  function startVWorldLoad() {
    if (!S.v3 || S.v3.loading || S.v3.ready) return;
    hideMobileConfirm();
    var v = S.v3.startView;
    var fr = document.createElement('iframe');
    fr.className = 'p3-v3frame';
    fr.setAttribute('title', '브이월드 3D 지도');
    fr.setAttribute('allow', 'fullscreen; geolocation');
    var q = 'lat=' + Number(v.lat).toFixed(6) + '&lng=' + Number(v.lng).toFixed(6) +
      '&zoom=' + ((v.zoom != null && isFinite(v.zoom)) ? Number(v.zoom).toFixed(2) : '16.00') +
      '&heading=' + (v.heading != null ? Number(v.heading) : BEARING) +
      '&pitch=' + (v.pitch != null ? Number(v.pitch) : PITCH);
    /* 🏗️ 3D 매스 진입 — 건물이 화면에 꽉 차는 카메라 거리(미터)를 직접 지정 */
    if (v.range != null && isFinite(v.range)) q += '&range=' + Number(v.range).toFixed(1);
    fr.src = VW_PAGE + '?v=20261221a#' + q;
    S.v3.iframe = fr;
    S.v3.loading = true;
    if (S.mapEl) S.mapEl.appendChild(fr);
    status('브이월드 3D를 불러오는 중…', false, true);
    S.v3.timer = setTimeout(function () {
      if (S.v3 && !S.v3.ready) failVWorld('timeout', '브이월드 3D 응답이 제한 시간 안에 오지 않았습니다');
    }, 90000);
  }
  function enterVWorldFlow() {
    /* 1) WebGL 지원 점검 — 컨텍스트를 못 만들면 2D 유지 + 안내 */
    if (!probeWebGL()) {
      toast('이 기기·브라우저에서는 3D(WebGL)를 지원하지 않아 2D 지도를 유지합니다.', true);
      return;
    }
    var st = appState();
    if (!st) { toast('지도 화면을 먼저 열어 주세요.', true); return; }
    var root = buildRoot();
    if (!root) { toast('지도 화면을 찾지 못했습니다.', true); return; }
    var v = S.nextStart || viewFrom2d();
    S.nextStart = null;
    S.baseZoom = v.zoom; S.baseLevel = v.level || 8;
    S.origin = { lat: v.lat, lng: v.lng, level: v.level || 8 };
    S.start = { lat: v.lat, lng: v.lng, zoom: (v.range != null ? null : v.zoom) };
    S.open = true;
    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');
    root.classList.add('p3-vworld');
    document.body.classList.add('p3-open');
    var mp = $('#map');
    if (mp) mp.classList.add('p3-away');
    lockMapGestures(true);
    var dp = $('#detailPanel');
    if (dp && !dp.classList.contains('hidden')) {
      var dc = dp.querySelector('.detail-close');
      if (dc) { try { dc.click(); } catch (e) { /* noop */ } }
    }
    paintBtn();
    S.v3 = { iframe: null, ready: false, loading: false, failing: false, timer: 0, sig: '', pins: [],
      startView: { lat: v.lat, lng: v.lng, zoom: v.zoom, range: (v.range != null ? v.range : null),
        heading: (v.heading != null ? v.heading : BEARING), pitch: (v.pitch != null ? v.pitch : PITCH) } };
    startPoll();
    /* 2) 모바일 첫 진입 확인 — 데이터 사용 경고 (기본 OFF 유지, 기기별 1회) */
    if (isMobileUA() && !load('mobileAck', false)) {
      var cf = root && $('.p3-confirm', root);
      if (cf) { cf.classList.remove('hidden'); return; }
    }
    startVWorldLoad();
  }
  function failVWorld(code, msg) {
    if (!S.v3) return;
    if (S.v3.failing) return;
    S.v3.failing = true;
    var reason = String(msg || '');
    if (code === 'invalid-key') reason = '브이월드 인증키가 유효하지 않거나 만료되었습니다';
    else if (code === 'sdk-load') reason = '브이월드 3D 스크립트를 불러오지 못했습니다 (네트워크·차단 확인)';
    else if (code === 'context-lost') reason = 'WebGL 그래픽 컨텍스트가 끊겼습니다';
    else if (code === 'no-webgl') reason = '기기에서 WebGL을 지원하지 않습니다';
    else if (code === 'no-key') reason = '브이월드 3D 인증키가 설정되지 않았습니다';
    else if (code === 'timeout') reason = '응답 시간이 초과되었습니다';
    else if (!reason) reason = '알 수 없는 오류';
    S.v3.ready = false;
    teardownVWorld();
    close3d(true);
    toast('브이월드 3D를 불러오지 못해 2D 지도로 돌아왔습니다 — ' + reason, true);
  }
  function selectV3Pin(key) {
    var api = v3api();
    if (api) { try { api.select(key || ''); } catch (e) { /* noop */ } }
  }
  function onVWorldReady() {
    if (!S.v3 || S.v3.ready) return;
    S.v3.ready = true; S.v3.loading = false;
    clearTimeout(S.v3.timer);
    status('');
    S.v3.sig = '';
    paintVWorldMode('bird');
    paintDistCtl();
    paintPins(true);
    applyPriceBadgeLayer();
    if (S.geo) applyGeoV3(S.geo, !!S.geoPending);
    S.geoPending = false;
    if (S.cardKey) selectV3Pin(S.cardKey);
    /* 🏗️ 가설계 3D 매스 — 대기 중인 spec 이 있으면 띄우고 그 위치로 카메라 이동 */
    if (S.pendingMass) {
      var pm = S.pendingMass; S.pendingMass = null;
      applyMass(pm, true);
      if (pm.blitzId) openCardForAsset(pm.blitzId);
    } else if (S.baseZoom < 14.2) {
      toast('확대하면 브이월드 3D 건물이 입체로 보입니다 — [🏙️ 건물 보기] 로 한 번에 내려갈 수 있습니다.');
    }
    /* 🏢 층별 투시 — 대기 중인 plan 이 있으면 카드와 함께 블록을 띄우고 그 위치로 이동 */
    if (S.pendingStack) {
      var ps = S.pendingStack; S.pendingStack = null;
      S.stackSpec = ps; S.stackOn = true;
      openCardForAsset(ps.assetId);
      applyStack(ps, true);
    }
    if (!S.cardKey) { try { autoBlitzForSelection(); } catch (eBA) { /* noop */ } }
  }
  /* 🦅 버드뷰 / 🚶 아바타(휴먼스케일) 모드 UI 동기화 — iframe 의 'mode' 이벤트로도 갱신 */
  function paintVWorldMode(mode) {
    if (!S.root) return;
    var av = mode === 'avatar';
    S.root.classList.toggle('p3-avatar-on', av);
    var bb = $('.p3-btn[data-act="view-bird"]', S.root);
    var ab = $('.p3-btn[data-act="view-avatar"]', S.root);
    if (bb) { bb.classList.toggle('on', !av); bb.setAttribute('aria-pressed', String(!av)); }
    if (ab) { ab.classList.toggle('on', av); ab.setAttribute('aria-pressed', String(av)); }
    var dp = $('.p3-dpad', S.root);
    if (dp) dp.classList.toggle('hidden', !av);
    if (S.v3) S.v3.mode = av ? 'avatar' : 'bird';
  }
  function onVWorldMode(mode) {
    if (!S.v3) return;
    paintVWorldMode(mode === 'avatar' ? 'avatar' : 'bird');
  }
  function onVWorldPick(key) {
    if (!S.v3) return;
    if (key) { if (S.groups[key]) openCard(key); }
    else closeCard();
  }
  function paintPinsV3(force) {
    if (!S.v3 || !S.v3.ready) return;
    var sig = pinsSignature();
    if (!force && sig === S.v3.sig) return;
    S.v3.sig = sig;
    var feats = pinsData();
    var list = [];
    feats.forEach(function (f) {
      var p = f.properties;
      list.push({
        key: p.key,
        lat: f.geometry.coordinates[1],
        lng: f.geometry.coordinates[0],
        color: p.color,
        name: p.name_short || '',
        count: p.count,
        badge: p.badge || '',
        badgeDir: p.badge_dir || ''
      });
    });
    S.v3.pins = list;
    var api = v3api();
    if (api) {
      try { api.setPins(list); } catch (e) { /* noop */ }
      try { api.setPriceBadges(S.priceBadges !== false); } catch (e) { /* noop */ }
      if (S.cardKey) selectV3Pin(S.cardKey);
    }
    paintLegend(feats);
    if (!feats.length) status('지금 필터에 지도로 표시할 물건이 없습니다.<br>왼쪽 목록의 필터를 조정해 보세요.', false, false);
  }
  function showBuildingsV3() {
    var api = v3api();
    if (!api) return;
    var t = densestTarget();
    if (!t) { toast('지금 필터에 좌표가 있는 물건이 없습니다.', true); return; }
    try { api.flyTo({ lat: t.lat, lng: t.lng, zoom: 17.6, heading: BEARING, pitch: PITCH }, 1600); } catch (e) { /* noop */ }
  }

  /* ══════════════════════════════════════════════════════════════════════
     🏗️ 개략 가설계 3D 매스 (2026-12-19)
     - mass_study.js 가 만든 spec 을 받아 브이월드 3D(Cesium) 위에 반투명 매스로 띄웁니다.
     - 3D 가 닫혀 있으면 매스 위치로 3D 를 열고(카메라 거리 = massRange),
       이미 열려 있으면 이전 매스를 지우고 새 매스로 즉시 갈아끼웁니다.
     - HUD: 매스 숨기기/다시 보기 · 투명도 · [🧱 가설계 수정](mass_study 재열기).
     ══════════════════════════════════════════════════════════════════════ */
  function massRange(spec) {
    var h = Math.max(Number(spec && spec.heightM) || 0, Number(spec && spec.topY) || 0) || 30;
    var w = Math.max(Number(spec && spec.footW) || 0, Number(spec && spec.footD) || 0);
    /* 조감 시선(기울기 55° · 세로 화면각 32°)에서 건물 꼭대기 라벨까지 HUD 아래에 들어오는 카메라 거리(m) —
       지면 고도(서울 ≈ +10m)까지 포함해 높이×5.4 + 60 (60m → 384m · 104m → 622m, 최소 320·최대 1,700m) */
    /* 소형 건물(경·공매 매스)도 화면에 차도록 최소 거리 200m (2026-12-21) */
    return clamp(Math.max(h * 5.4 + 70, w * 3.0, 230), 200, 1700);
  }
  function openMass(spec) {
    if (!spec || !isFinite(spec.lat) || !isFinite(spec.lng)) { toast('매스 위치 좌표가 없습니다.', true); return false; }
    if (!USE_VWORLD) { toast('브이월드 3D 키가 없어 3D 매스를 띄울 수 없습니다.', true); return false; }
    S.pendingMass = spec;
    S.massVisible = true;
    if (S.open) {
      if (S.v3 && S.v3.ready) applyMass(spec, true);
      return true;
    }
    S.nextStart = { lat: Number(spec.lat), lng: Number(spec.lng), zoom: 16, range: massRange(spec), heading: BEARING, pitch: PITCH };
    open3d();
    return true;
  }
  function applyMass(spec, fly) {
    var api = v3api();
    if (!api || !S.v3 || !S.v3.ready) return;
    stopMassPlay();
    var changed = !S.massSpec || S.massSpec.id !== spec.id;
    S.massSpec = spec;
    S.massVisible = true;
    /* 실사형 매스는 기본 불투명(1.0), 기존 반투명 가설계 매스는 0.4 */
    if (changed) S.massOpacity = spec.real ? 1 : 0.4;
    try { api.setMass(spec); } catch (e) { /* noop */ }
    try { api.setMassStyle({ visible: true, opacity: S.massOpacity }); } catch (e) { /* noop */ }
    if (spec.real) {
      try { S.massTimeInfo = api.setMassTime(S.massHour); } catch (eT) { S.massTimeInfo = null; }
      if (changed) S.massHour = 14;
      try { S.massTimeInfo = api.setMassTime(S.massHour); } catch (eT2) { /* noop */ }
    }
    paintMassCtl();
    if (fly !== false) {
      try {
        api.flyTo({ lat: Number(spec.lat), lng: Number(spec.lng), range: massRange(spec), heading: BEARING, pitch: PITCH }, 1000);
      } catch (e) { /* noop */ }
    }
    status('');
    /* 값이 없는 항목(경·공매 물건: 층수·용적률·연면적 미확인)은 빼고 표시 */
    var mtxt = [];
    if (spec.aboveFloors) mtxt.push('지상 ' + spec.aboveFloors + '층');
    if (Number(spec.heightM)) mtxt.push(Math.round(Number(spec.heightM)) + 'm');
    if (Number(spec.far)) mtxt.push('용적률 ' + Math.round(Number(spec.far)) + '%');
    if (Number(spec.gfaM2)) mtxt.push('연면적 ' + Math.round(Number(spec.gfaM2)).toLocaleString('ko-KR') + '㎡');
    if (spec.floorMissing) mtxt.push('규모 미확인');
    toast('🏗️ 3D 매스' + (mtxt.length ? ' — ' + mtxt.join(' · ') : '') + (spec.massMeta && spec.massMeta.source === 'default' ? ' · 대분류 기본 재질' : ''));
  }
  function paintMassCtl(info) {
    if (!S.root) return;
    var ctl = $('.p3-mass-ctl', S.root);
    if (!ctl) return;
    ctl.classList.toggle('hidden', !S.massSpec);
    var tb = $('.p3-mass-btn', ctl);
    if (tb) {
      tb.classList.toggle('on', !!S.massVisible);
      tb.setAttribute('aria-pressed', String(!!S.massVisible));
      tb.textContent = S.massVisible ? '🏗️ 매스 숨기기' : '🏗️ 매스 보기';
    }
    var rg = $('#p3MassOpacity', ctl);
    if (rg) rg.value = String(Math.round(S.massOpacity * 100));
    /* ⏰ 시간대 슬라이더 — 실사형 매스에만 표시 */
    var realMass = !!(S.massSpec && S.massSpec.real);
    var sunL = $('.p3-mass-sun', ctl);
    var pb = $('.p3-mass-play', ctl);
    if (sunL) sunL.classList.toggle('hidden', !realMass);
    if (pb) pb.classList.toggle('hidden', !realMass);
    if (realMass) {
      var st = $('#p3MassTime', ctl);
      if (st) st.value = String(S.massHour);
      var lbl = $('#p3MassTimeLbl', ctl);
      if (lbl) lbl.textContent = massTimeLabel(S.massHour, info || S.massTimeInfo);
      if (pb) {
        pb.textContent = S.massPlay ? '⏸' : '▶';
        pb.setAttribute('aria-pressed', String(!!S.massPlay));
        pb.classList.toggle('on', !!S.massPlay);
      }
    }
  }
  var massTimeTimer = 0, massTimeLast = 0;
  function massTimeLabel(hour, info) {
    var h = Math.max(0, Math.min(24, Number(hour) || 0));
    var hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    if (mm === 60) { hh += 1; mm = 0; }
    var txt = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
    if (info && info.icon && Math.abs(Number(info.hour) - h) < 0.01) return info.icon + ' ' + txt + ' ' + (info.label || '');
    /* 대략 구간(서울 12월 기준 일출 ~07:50 · 일몰 ~17:16) */
    if (h < 5.5 || h >= 19) return '🌙 ' + txt + ' 야간';
    if (h < 8) return '🌅 ' + txt + ' 일출';
    if (h < 16.8) return '☀️ ' + txt + ' 낮';
    if (h < 18) return '🌇 ' + txt + ' 일몰';
    return '🌆 ' + txt + ' 박명';
  }
  function applyMassTimeToApi() {
    var api = v3api();
    var info = null;
    if (api && S.v3 && S.v3.ready) {
      try { info = api.setMassTime(S.massHour); } catch (e) { info = null; }
    }
    S.massTimeInfo = info;
    if (S.root) paintMassCtl(info);
  }
  function setMassTime(h, user) {
    S.massHour = clamp(Number(h) || 0, 5, 24);
    if (S.root) paintMassCtl();
    var now = Date.now();
    if (massTimeTimer) { clearTimeout(massTimeTimer); massTimeTimer = 0; }
    /* 슬라이더를 빠르게 끌 때는 텍스처 재생성을 140ms 간격으로 묶습니다 */
    if (now - massTimeLast > 140) { massTimeLast = now; applyMassTimeToApi(); }
    else massTimeTimer = setTimeout(function () { massTimeTimer = 0; massTimeLast = Date.now(); applyMassTimeToApi(); }, 140);
  }
  function startMassPlay() {
    if (S.massPlay) return;
    S.massPlay = setInterval(function () {
      var h = S.massHour + 0.5;
      if (h > 24) h = 5;
      setMassTime(h, true);
    }, 520);
    paintMassCtl();
  }
  function stopMassPlay() {
    if (S.massPlay) { clearInterval(S.massPlay); S.massPlay = 0; }
    if (S.root) paintMassCtl();
  }
  function toggleMassPlay() { if (S.massPlay) stopMassPlay(); else startMassPlay(); }
  function setMassVisible(on) {
    S.massVisible = !!on;
    var api = v3api();
    if (api) { try { api.setMassStyle({ visible: S.massVisible }); } catch (e) { /* noop */ } }
    paintMassCtl();
    toast(S.massVisible ? '🏗️ 가설계 매스 표시' : '🏗️ 가설계 매스 숨김 — 주변 실제 건물만 표시');
  }
  function setMassOpacity(a) {
    S.massOpacity = clamp(Number(a) || 0.4, 0.15, 0.85);
    var api = v3api();
    if (api) { try { api.setMassStyle({ opacity: S.massOpacity }); } catch (e) { /* noop */ } }
  }
  /* 🧱 가설계 수정 — 가설계 패널을 3D 위에 다시 열어 층수·건폐율·용적률을 바꾸게 합니다 */
  function openMassEditor() {
    if (window.NAI_MASS && typeof window.NAI_MASS.openLast === 'function') {
      try { window.NAI_MASS.openLast(); return; } catch (e) { /* noop */ }
    }
    toast('개략 가설계 화면을 찾지 못했습니다.', true);
  }

  /* 📷 로드뷰 — 3D HUD 버튼 (2026-12-19)
     기준 좌표: ① 아바타(휴먼스케일) 모드이면 지금 서 있는 자리 → ② 카드로 고른 물건 →
              ③ 보고 있는 시점 중심(getView) → ④ 가설계 3D 매스의 물건 위치. */
  function openRoadviewFrom3D() {
    if (!window.NAI_ROADVIEW || typeof window.NAI_ROADVIEW.open !== 'function') {
      toast('로드뷰 모듈을 찾지 못했습니다 — 새로고침 후 다시 시도해 주세요.', true); return;
    }
    var lat = null, lng = null, name = '';
    var api = v3api();
    try {
      if (api && api.getMode && api.getMode() === 'avatar' && api.stats) {
        var st = api.stats();
        if (st && st.av && isFinite(st.av.lat) && isFinite(st.av.lng)) { lat = st.av.lat; lng = st.av.lng; name = '현재 아바타 위치'; }
      }
      if (lat == null && S.cardKey && S.groups[S.cardKey] && S.groups[S.cardKey][0]) {
        var a = S.groups[S.cardKey][0];
        if (a.lat && a.lng) { lat = Number(a.lat); lng = Number(a.lng); name = a.name || ''; }
      }
      if (lat == null && api && api.getView) {
        var v = api.getView();
        if (v && isFinite(v.lat) && isFinite(v.lng)) { lat = v.lat; lng = v.lng; name = '3D 보고 있는 지점'; }
      }
    } catch (e) { /* noop */ }
    if (lat == null && S.massSpec && isFinite(S.massSpec.lat)) { lat = S.massSpec.lat; lng = S.massSpec.lng; name = S.massSpec.name || ''; }
    if (lat == null && S.geo) { lat = S.geo.lat; lng = S.geo.lng; name = '내 위치'; }
    if (lat == null) { toast('로드뷰를 열 위치를 확인하지 못했습니다.', true); return; }
    window.NAI_ROADVIEW.open({ lat: Number(lat), lng: Number(lng), name: name });
  }

  /* ── 지도 초기화 ─────────────────────────────────────────────────────── */
  function initMap(v) {
    var lib = S.lib;
    if (!lib || !S.mapEl) return;
    if (S.map) {
      try { S.map.remove(); } catch (e) { /* noop */ }
      S.map = null; S.ready = false;
    }
    status('3D 지도를 그리는 중…', false, true);
    var m;
    try {
      m = new lib.Map({
        container: S.mapEl,
        style: styleTarget(),
        center: [v.lng, v.lat],
        zoom: v.zoom,
        pitch: PITCH,
        bearing: BEARING,
        minZoom: 3,
        maxZoom: 19,
        maxPitch: 72,
        attributionControl: false,
        dragRotate: true,
        pitchWithRotate: true,
        touchPitch: true,
        antialias: true
      });
    } catch (e) {
      status('이 브라우저에서는 3D 지도를 열 수 없습니다 (WebGL).<br>2D 지도는 그대로 쓸 수 있습니다.', true, true);
      return;
    }
    S.map = m;
    /* 컨테이너 폭이 바뀌면(좌측 필터 접기·회전·창 크기) 캔버스를 다시 맞춥니다. */
    if (!S.ro && typeof ResizeObserver !== 'undefined') {
      S.ro = new ResizeObserver(function () {
        if (!S.map || !S.open) return;
        try { S.map.resize(); } catch (e) { /* noop */ }
      });
      try { S.ro.observe(S.mapEl); } catch (e) { /* noop */ }
    }
    m.addControl(new lib.AttributionControl({ compact: true }), 'bottom-right');
    m.addControl(new lib.ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-left');

    /* 배경 타일·스타일이 응답하지 않을 때를 대비한 안내 (12초) */    setTimeout(function () {
      if (!S.open || S.map !== m || S.ready) return;
      status('3D 배경 지도가 제때 오지 않았습니다 — 네트워크를 확인해 주세요.<br>' +
        '<span style="opacity:.8">2D 지도는 그대로 쓸 수 있습니다.</span><br>' +
        '<button type="button" class="p3-btn p3-back" data-act="back">2D 지도로 돌아가기</button>', true, true);
    }, 12000);

    m.on('error', function (ev) {
      var msg = (ev && ev.error && (ev.error.message || ev.error)) || '';
      msg = String(msg);
      /* 타일 한 장 실패는 흔한 일이라 조용히 넘기고, 스타일·WebGL 실패만 알립니다. */
      if (/style|webgl|WebGL|context/i.test(msg) && !S.ready) {
        S.error = msg;
        status('3D 배경 지도를 불러오지 못했습니다.<br><span style="opacity:.8">' +
          esc(msg.slice(0, 120)) + '</span>', true, true);
      }
    });

    m.on('load', function () {
      S.ready = true;
      status('');
      try {
        m.addSource('p3-assets', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
          cluster: true,
          clusterRadius: 46,
          clusterMaxZoom: 15
        });
        m.addLayer({
          id: 'p3-clusters', type: 'circle', source: 'p3-assets',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': '#123a63',
            'circle-radius': ['step', ['get', 'point_count'], 12, 8, 15, 30, 19],
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': 2,
            'circle-opacity': 0.88
          }
        });
        m.addLayer({
          id: 'p3-cluster-text', type: 'symbol', source: 'p3-assets',
          filter: ['has', 'point_count'],
          layout: {
            'text-field': ['get', 'point_count_abbreviated'],
            'text-font': ['Noto Sans Bold'],
            'text-size': 11
          },
          paint: { 'text-color': '#ffffff' }
        });
        m.addLayer({
          id: 'p3-pts-sel', type: 'circle', source: 'p3-assets',
          filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'key'], S.cardKey]],
          paint: {
            'circle-radius': 14, 'circle-color': '#111827', 'circle-opacity': 0.16,
            'circle-stroke-color': '#111827', 'circle-stroke-width': 2
          }
        });
        m.addLayer({
          id: 'p3-pts', type: 'circle', source: 'p3-assets',
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': ['get', 'color'],
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 5, 15, 8, 18, 11],
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 11, 1.5, 15, 2.2],
            'circle-opacity': 0.95
          }
        });
        m.addLayer({
          id: 'p3-pts-text', type: 'symbol', source: 'p3-assets',
          filter: ['all', ['!', ['has', 'point_count']], ['>', ['get', 'count'], 1]],
          layout: {
            'text-field': ['get', 'count'],
            'text-font': ['Noto Sans Bold'],
            'text-size': 10,
            'text-allow-overlap': true
          },
          paint: { 'text-color': '#ffffff' }
        });
        m.addLayer({
          id: 'p3-names', type: 'symbol', source: 'p3-assets', minzoom: 15.2,
          filter: ['!', ['has', 'point_count']],
          layout: {
            'text-field': ['get', 'name_short'],
            'text-font': ['Noto Sans Regular'],
            'text-size': 10.5,
            'text-offset': [0, 1.05],
            'text-anchor': 'top',
            'text-max-width': 9,
            'text-optional': true
          },
          paint: {
            'text-color': '#24405c',
            'text-halo-color': 'rgba(255,255,255,.92)',
            'text-halo-width': 1.4
          }
        });
        /* 💰 공개 거래가 배지 (시범) — price_chart_20y.js 가 붙인 badge 텍스트를 핀 위에 표시. 배지는 확대 시에만. */
        m.addLayer({
          id: 'p3-price', type: 'symbol', source: 'p3-assets', minzoom: 13.2,
          filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'has_badge'], 1]],
          layout: {
            'text-field': ['get', 'badge'],
            'text-font': ['Noto Sans Bold'],
            'text-size': 11,
            'text-offset': [0, -1.55],
            'text-anchor': 'bottom',
            'text-optional': true,
            'text-allow-overlap': false,
            'text-padding': 3
          },
          paint: {
            'text-color': ['match', ['get', 'badge_dir'], 'up', '#dc2626', 'down', '#2563eb', '#1f2937'],
            'text-halo-color': 'rgba(255,255,255,.96)',
            'text-halo-width': 2.2
          }
        });

        ['p3-clusters', 'p3-pts'].forEach(function (id) {
          m.on('mouseenter', id, function () { m.getCanvas().style.cursor = 'pointer'; });
          m.on('mouseleave', id, function () { m.getCanvas().style.cursor = ''; });
        });

        m.on('click', 'p3-clusters', function (e) {
          var f = e.features && e.features[0];
          if (!f) return;
          clusterZoom(m.getSource('p3-assets'), f.properties.cluster_id).then(function (z) {
            m.easeTo({ center: f.geometry.coordinates, zoom: Math.min((z || 15) + 0.4, 17.5), duration: 520 });
          });
        });
        m.on('click', 'p3-pts', function (e) {
          var f = e.features && e.features[0];
          if (f && f.properties && f.properties.key) openCard(f.properties.key);
        });
        m.on('click', function (e) {
          var hit = m.queryRenderedFeatures(e.point, { layers: ['p3-clusters', 'p3-pts', 'p3-pts-text', 'p3-names'] });
          if (!hit.length) closeCard();
        });

        paintPins(true);
        ensureGeoLayers();
        applyPriceBadgeLayer();
        if (S.geo) {
          paintGeoData(S.geo);
          if (S.geoPending) { S.geoPending = false; applyGeo3d(S.geo, true); }
        }
      } catch (e) {
        status('3D 핀을 그리지 못했습니다: ' + esc(String(e && e.message || e).slice(0, 100)), true, false);
      }
    });
  }

  /* 클러스터 확장 배율 — v4 는 콜백, 최신 빌드는 Promise 를 돌려줍니다. 둘 다 받습니다. */
  function clusterZoom(src, id) {
    return new Promise(function (resolve) {
      if (!src || !src.getClusterExpansionZoom) { resolve(null); return; }
      var settled = false;
      var done = function (z) { if (!settled) { settled = true; resolve(z); } };
      try {
        var r = src.getClusterExpansionZoom(id, function (err, z) { done(err ? null : z); });
        if (r && typeof r.then === 'function') r.then(function (z) { done(z); }).catch(function () { done(null); });
      } catch (e) { done(null); }
    });
  }

  /* ── 카드 ───────────────────────────────────────────────────────────── */
  function publicView(a) {
    var o = {};
    CARD_FIELDS.forEach(function (k) { o[k] = (a && a[k] != null) ? a[k] : ''; });
    return o;
  }

  function stoTarget(id) {
    /* 시범용 모의 목표 금액 — 실제 모집·청약과 무관한 화면 장식입니다. */
    var h = 0, s = String(id || 'x');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100000;
    return 300000000 + (h % 90) * 10000000;   /* 3억 ~ 11.9억 */
  }

  /* 🏗️ 블리츠 용산 특계7·특계8 — IM 원문 조감도 · 계획 3D 매스 (blitz3d.js, 2026-12-19) */
  function blitzFor(id) {
    var B = window.NAI_BLITZ;
    if (!B || typeof B.get !== 'function' || !id) return null;
    try { return B.get(id); } catch (e) { return null; }
  }
  function blitzInGroup(key) {
    var g = S.groups[key] || [];
    for (var i = 0; i < g.length; i++) { var b = blitzFor(g[i].id); if (b) return b; }
    return null;
  }
  function pinKeyForAsset(id) {
    var keys = Object.keys(S.groups || {});
    for (var i = 0; i < keys.length; i++) {
      var g = S.groups[keys[i]] || [];
      for (var j = 0; j < g.length; j++) if (String(g[j].id) === String(id)) return keys[i];
    }
    return '';
  }
  function clearBlitzMass() {
    if (!S.massSpec) return;
    S.massSpec = null;
    var api = v3api();
    if (api) { try { api.setMass(null); } catch (e) { /* noop */ } }
    paintMassCtl();
  }
  /* 카드에 블리츠 물건이 있으면 계획 매스를 자동 표시, 다른 물건이면 블리츠 매스만 내립니다 */
  function applyBlitzForCard(key) {
    var b = blitzInGroup(key);
    if (!b) {
      if (S.massSpec && S.massSpec.blitz) clearBlitzMass();
      return;
    }
    if (S.massSpec && S.massSpec.id === b.mass.id) { paintMassCtl(); return; }
    applyMass(b.mass, true);
  }
  /* 물건 id 로 그 물건이 속한 핀 그룹을 열어 카드를 띄웁니다 — 필터 밖이면 물건 객체로 보완 */
  function openCardForAsset(id) {
    var k = pinKeyForAsset(id);
    if (!k) {
      var a = null;
      var st = appState();
      if (st && st.index && st.index[id]) a = st.index[id];
      if (!a && window.NAI_BLITZ && typeof window.NAI_BLITZ.asset === 'function') {
        try { a = window.NAI_BLITZ.asset(id); } catch (e) { a = null; }
      }
      if (a && a.lat && a.lng) {
        k = Number(a.lat).toFixed(5) + ',' + Number(a.lng).toFixed(5);
        if (!S.groups[k]) S.groups[k] = [a];
        S.extraGroups = S.extraGroups || {};
        S.extraGroups[k] = S.groups[k];
      }
    }
    if (k && S.groups[k]) { openCard(k); return true; }
    return false;
  }
  /* 3D 진입 시 선택된 물건이 블리츠 특계7·특계8 이면 카드와 계획 매스를 바로 띄웁니다 */
  function autoBlitzForSelection() {
    var st = appState();
    var id = (st && st.selectedId) || '';
    if (!id) return;
    S.lastBlitzSel = id;
    var b = blitzFor(id);
    if (!b) return;
    if (openCardForAsset(id)) return;
    applyMass(b.mass, true);
  }
  /* 3D 보는 동안 물건 목록에서 블리츠 특계7·특계8 을 고르면 카드+계획 매스로 이동 */
  function checkBlitzSelection(selId) {
    var id = (selId != null) ? String(selId) : String((appState() && appState().selectedId) || '');
    if (!id || id === S.lastBlitzSel) return;
    S.lastBlitzSel = id;
    var b = blitzFor(id);
    if (!b) return;
    var cur = S.cardKey ? blitzInGroup(S.cardKey) : null;
    if (cur && cur.id === b.id) return;
    if (!openCardForAsset(id)) applyMass(b.mass, true);
  }

  /* ══════════════════════════════════════════════════════════════════════
     🏢 오피스 층별 투시(스태킹플랜) 시범 — 2026-12-20
     - 카드·HUD의 [🏢 층별 투시] 버튼 → stacking3d.js 가 만든 plan 을
       iframe 의 P3V3.setStack(spec) 으로 넘기고 그 건물 높이에 맞게 카메라 이동.
     - 카드를 닫거나 다른 물건으로 바꾸면 블록을 내립니다.
     ══════════════════════════════════════════════════════════════════════ */
  function stackRange(spec) {
    var h = Math.max(Number(spec && spec.aboveFloors) || 0, 1) * (Number(spec && spec.floorH) || 4);
    var w = Number(spec && spec.footSide) || 24;
    /* 시점 목표가 해발 0m 기준이라 지면 고도(예: 강남 50m)만큼 타워가 화면 위쪽으로 올라옴 → 여유를 더 둠 (2026-12-20 실측) */
    return clamp(Math.max(h * 4.0 + 130, w * 3.6, 280), 280, 1700);
  }
  function paintStackCtl() {
    if (!S.root) return;
    var ctl = $('.p3-stk-ctl', S.root);
    var card = S.groups[S.cardKey] && S.groups[S.cardKey][0];
    var hasPlan = false;
    try { hasPlan = !!(card && String(card.sector || '') === 'office' && window.NAI_STACK && window.NAI_STACK.plan(card)); } catch (e0) { hasPlan = false; }
    if (ctl) ctl.classList.toggle('hidden', !hasPlan);
    var hudBtn = ctl && $('.p3-stk-hud-btn', ctl);
    if (hudBtn) {
      hudBtn.classList.toggle('on', !!S.stackOn);
      hudBtn.setAttribute('aria-pressed', String(!!S.stackOn));
      hudBtn.textContent = S.stackOn ? '🏢 층별 투시 끄기' : '🏢 층별 투시';
    }
    var cb = S.cardEl && $('.p3-stk-toggle', S.cardEl);
    if (cb) {
      cb.classList.toggle('on', !!S.stackOn);
      cb.setAttribute('aria-pressed', String(!!S.stackOn));
      cb.textContent = S.stackOn ? '🏢 층별 투시 끄기 (3D 블록 숨기기)' : '🏢 3D에 층별 투시 띄우기';
    }
    var lg = $('.p3-stk-hud-legend', S.root);
    if (lg) {
      if (S.stackOn && S.stackSpec) {
        var st = (window.NAI_STACK && window.NAI_STACK.states) ? window.NAI_STACK.states() : {};
        var sum = S.stackSpec.summary || {};
        var chips = [];
        ['tenant', 'leaving', 'vacant', 'partial', 'leased', 'unknown'].forEach(function (k) {
          if (sum[k] && st[k]) chips.push('<span><i style="background:' + esc(st[k].color) + '"></i>' + esc(st[k].label) + '</span>');
        });
        lg.innerHTML = chips.join('');
        lg.classList.toggle('hidden', !chips.length);
      } else { lg.classList.add('hidden'); lg.innerHTML = ''; }
    }
  }
  function applyStack(spec, fly) {
    var api = v3api();
    if (!api || !S.v3 || !S.v3.ready) return false;
    S.stackSpec = spec;
    S.stackOn = true;
    try { api.setStack(spec); } catch (e) { /* noop */ }
    if (fly !== false) {
      try {
        api.flyTo({ lat: Number(spec.lat), lng: Number(spec.lng), range: stackRange(spec), heading: BEARING, pitch: PITCH }, 1000);
      } catch (e2) { /* noop */ }
    }
    paintStackCtl();
    if (fly !== false) toast('🏢 층별 투시 — ' + spec.name + ' · ' + spec.caption);
    return true;
  }
  function clearStack() {
    S.pendingStack = null;
    var had = !!S.stackOn || !!S.stackSpec;
    S.stackOn = false; S.stackSpec = null;
    var api = v3api();
    if (api) { try { api.setStack(null); } catch (e) { /* noop */ } }
    paintStackCtl();
    return had;
  }
  function toggleStackForCard() {
    var g = S.groups[S.cardKey] || [];
    var a = g[0];
    if (!a || String(a.sector || '') !== 'office') { toast('오피스 물건을 선택하면 층별 투시를 볼 수 있습니다.', true); return; }
    if (S.stackOn && S.stackSpec && String(S.stackSpec.assetId) === String(a.id)) {
      clearStack();
      toast('🏢 층별 투시 표시를 껐습니다.');
      return;
    }
    var p = null;
    try { p = window.NAI_STACK ? window.NAI_STACK.plan(a) : null; } catch (e) { p = null; }
    if (!p) { toast('이 물건은 지상 층수 정보가 없어 층별 투시를 만들 수 없습니다.', true); return; }
    if (!S.v3 || !S.v3.ready) { S.pendingStack = p; toast('3D 지도가 준비되면 층별 투시를 표시합니다.'); return; }
    applyStack(p, true);
  }
  /* 상세 패널의 [🏢 3D에서 층별 투시로 보기] → 3D 를 열고 카드+층별 블록 */
  function openStack(id) {
    var st = appState();
    var a = st && st.index ? st.index[id] : null;
    if (!a || String(a.sector || '') !== 'office') { toast('오피스 물건 정보를 찾지 못했습니다.', true); return; }
    var p = null;
    try { p = window.NAI_STACK ? window.NAI_STACK.plan(a) : null; } catch (e) { p = null; }
    if (!p) { toast('이 물건은 지상 층수 정보가 없어 층별 투시를 만들 수 없습니다.', true); return; }
    if (S.open && S.v3 && S.v3.ready) {
      openCardForAsset(id);
      applyStack(p, true);
      return;
    }
    S.pendingStack = p;
    if (!S.open) {
      S.nextStart = { lat: p.lat, lng: p.lng, zoom: 16, range: stackRange(p), heading: BEARING, pitch: PITCH };
      open3d();
    }
  }
  /* 3D 보는 동안 목록에서 오피스 물건을 고르면 카드를 열어 층별 투시 버튼을 보여 줍니다 */
  function checkOfficeSelection(selId) {
    var id = (selId != null) ? String(selId) : String((appState() && appState().selectedId) || '');
    if (!id || id === S.lastOfficeSel) return;
    S.lastOfficeSel = id;
    var st = appState();
    var a = st && st.index ? st.index[id] : null;
    if (!a || String(a.sector || '') !== 'office') return;
    if (S.cardKey) {
      var cur = S.groups[S.cardKey] && S.groups[S.cardKey][0];
      if (cur && String(cur.id) === id) return;
    }
    openCardForAsset(id);
  }

  function cardHtml(key) {
    var g = S.groups[key] || [];
    var a = publicView(g[0] || {});
    if (!a.id) return '<div class="p3-card-head"><h3>물건 정보를 찾을 수 없습니다.</h3></div>';
    var color = sectorColor(a.sector);
    var photos = load('photo:' + a.id, []);
    var sto = load('sto:' + a.id, { amount: 0, people: 0 });
    var target = stoTarget(a.id);
    var pct = Math.min(100, Math.round((Number(sto.amount) || 0) / target * 1000) / 10);

    var kv = [];
    kv.push('<div><dt>섹터</dt><dd>' + esc(sectorLabel(a.sector)) + '</dd></div>');
    if (a.sub_type) kv.push('<div><dt>구분</dt><dd>' + esc(a.sub_type) + '</dd></div>');
    if (a.scale_info) kv.push('<div><dt>연면적·규모</dt><dd>' + esc(a.scale_info) + '</dd></div>');
    if (a.status_group) kv.push('<div><dt>진행 상태</dt><dd>' + esc(a.status_group) + '</dd></div>');

    var sibs = g.length > 1
      ? '<div class="p3-sibs">' + g.map(function (x, i) {
        return '<button type="button" class="p3-sib' + (i === 0 ? ' on' : '') + '" data-sib="' + esc(x.id) +
          '" title="' + esc(x.name) + '">' + esc(x.name) + '</button>';
      }).join('') + '</div>'
      : '';

    var gal = photos.map(function (p, i) {
      return '<div class="p3-ph"><img src="' + esc(p.u) + '" alt="현장 사진 ' + (i + 1) + '">' +
        '<button type="button" data-del-photo="' + i + '" aria-label="사진 삭제">×</button></div>';
    }).join('');

    var units = [10000, 100000, 500000].map(function (u) {
      return '<button type="button" class="p3-unit' + (u === S.selectedUnit ? ' on' : '') +
        '" data-unit="' + u + '">' + fmtWon(u) + '</button>';
    }).join('');

    return '' +
      '<div class="p3-card-head">' +
        '<button type="button" class="p3-x" data-act="close-card" aria-label="닫기">×</button>' +
        '<span class="p3-chip" style="--p3c:' + esc(color) + '">' + esc(sectorLabel(a.sector)) + '</span>' +
        (g.length > 1 ? ' <span class="p3-chip p3-chip-ghost">같은 자리 ' + g.length + '건</span>' : '') +
        '<h3>' + esc(a.name || '이름 없음') + '</h3>' +
        '<p class="p3-addr">' + esc(a.address || '주소 미등록') + (a.region ? ' · ' + esc(a.region) : '') + '</p>' +
        '<dl class="p3-kv">' + kv.join('') + '</dl>' +
        (window.NAI_PC20Y && window.NAI_PC20Y.chipsForAsset ? window.NAI_PC20Y.chipsForAsset(a, false, { quote: true }) : '') +
        '<div class="p3-detail-row">' +
          '<button type="button" class="p3-join p3-detail-btn" data-act="open-detail" title="이 물건의 딜브릿지 자산 상세(임대·공시·배당·20년 차트)를 엽니다 — 현재 권한에 맞는 내용만 표시됩니다">📋 자산 상세 보기</button>' +
        '</div>' +
        sibs +
        (window.NAI_PC20Y && window.NAI_PC20Y.pilotSection ? window.NAI_PC20Y.pilotSection(a) : '') +
      '</div>' +
      (window.NAI_BLITZ && window.NAI_BLITZ.cardSection ? window.NAI_BLITZ.cardSection(a.id) : '') +
      (window.NAI_STACK && window.NAI_STACK.cardSection ? window.NAI_STACK.cardSection(g[0] || {}) : '') +
      '<section class="p3-sec">' +
        '<h4>📸 현장 사진 올리기 <span class="p3-badge">시범</span></h4>' +
        '<p class="p3-note">시범 모드: 이 기기에만 임시 저장됩니다. 서버로 보내지 않습니다.</p>' +
        '<div class="p3-gallery">' + gal + '</div>' +
        '<label class="p3-upload">＋ 사진 찍기 · 올리기' +
          '<input type="file" accept="image/*" capture="environment" multiple aria-label="현장 사진 선택">' +
        '</label>' +
      '</section>' +
      '<section class="p3-sec">' +
        '<h4>🪙 STO 관심 · 모의 분산투자 <span class="p3-badge">시범</span></h4>' +
        '<p class="p3-mock">이 기기 시범 참여 <b>' + (Number(sto.people) || 0) + '명</b> · 관심 금액 <b>' +
          fmtWon(sto.amount) + '</b></p>' +
        '<div class="p3-gauge"><i style="width:' + pct + '%"></i></div>' +
        '<div class="p3-gauge-cap"><span>모의 모집 한도 ' + fmtWon(target) + '</span><span>' + pct + '%</span></div>' +
        '<div class="p3-units">' + units + '</div>' +
        '<button type="button" class="p3-join" data-act="join">' + fmtWon(S.selectedUnit) + ' 관심 등록 (모의)</button>' +
        '<p class="p3-mine"><span>누르면 이 기기의 시범 값만 올라갑니다.</span>' +
          '<button type="button" class="p3-mini" data-act="reset-sto">이 건 시범값 초기화</button></p>' +
        '<p class="p3-disc">실제 금융상품·청약이 아닌 시범 UI입니다. 금액이 청구·예치되지 않으며, 표시된 참여 수·금액은 이 기기에만 저장된 모의 값입니다.</p>' +
      '</section>';
  }

  function openCard(key) {
    if (!S.cardEl) return;
    if (!S.groups[key]) return;
    S.cardKey = key;
    S.cardEl.innerHTML = cardHtml(key);
    S.cardEl.classList.remove('hidden');
    S.cardEl.scrollTop = 0;
    document.body.classList.add('p3-card-open');
    if (S.map && S.ready) {
      try { S.map.setFilter('p3-pts-sel', ['all', ['!', ['has', 'point_count']], ['==', ['get', 'key'], key]]); }
      catch (e) { /* noop */ }
    }
    if (S.v3) selectV3Pin(key);
    try { applyBlitzForCard(key); } catch (eBL) { /* noop */ }
    /* 다른 물건 카드로 바꾸면 그 물건의 층별 투시는 내립니다 */
    if (S.stackSpec && String(S.stackSpec.assetId) !== String((S.groups[key][0] || {}).id || '')) clearStack();
    paintStackCtl();
    var ids = (S.groups[key] || []).map(function (x) { return x.id; });
    var st = appState();
    if (st && st.selectedId && ids.indexOf(st.selectedId) < 0) { /* 2D 선택은 건드리지 않습니다 */ }
  }

  function closeCard() {
    S.cardKey = '';
    S.lastBlitzSel = '';
    if (S.stackOn || S.stackSpec) clearStack();
    if (S.cardEl) { S.cardEl.classList.add('hidden'); S.cardEl.innerHTML = ''; }
    document.body.classList.remove('p3-card-open');
    if (S.map && S.ready) {
      try { S.map.setFilter('p3-pts-sel', ['==', ['get', 'key'], '__none__']); } catch (e) { /* noop */ }
    }
    if (S.v3) selectV3Pin('');
    paintStackCtl();
  }

  function onCardClick(e) {
    var b = e.target.closest('[data-act],[data-unit],[data-sib],[data-del-photo]');
    if (!b) return;
    if (b.hasAttribute('data-sib')) {
      var sid = b.getAttribute('data-sib');
      var k = S.cardKey;
      var g = S.groups[k] || [];
      var pick = g.filter(function (x) { return x.id === sid; })[0];
      if (!pick) return;
      /* 같은 좌표 안에서 다른 물건 보기 — 고른 물건을 맨 앞으로 올려 카드만 다시 그립니다 */
      S.groups[k] = [pick].concat(g.filter(function (x) { return x.id !== sid; }));
      S.cardEl.innerHTML = cardHtml(k);
      return;
    }
    if (b.hasAttribute('data-unit')) {
      S.selectedUnit = Number(b.getAttribute('data-unit')) || 10000;
      Array.prototype.forEach.call(S.cardEl.querySelectorAll('.p3-unit'), function (x) {
        x.classList.toggle('on', Number(x.getAttribute('data-unit')) === S.selectedUnit);
      });
      var jb = S.cardEl.querySelector('[data-act="join"]');
      if (jb) jb.textContent = fmtWon(S.selectedUnit) + ' 관심 등록 (모의)';
      return;
    }
    if (b.hasAttribute('data-del-photo')) {
      var idx = Number(b.getAttribute('data-del-photo'));
      var g2 = S.groups[S.cardKey] || [];
      var id = g2[0] && g2[0].id;
      if (!id) return;
      var list = load('photo:' + id, []);
      list.splice(idx, 1);
      save('photo:' + id, list);
      S.cardEl.innerHTML = cardHtml(S.cardKey);
      return;
    }
    var act = b.getAttribute('data-act');
    if (act === 'close-card') { closeCard(); return; }
    if (act === 'stack-toggle') { if (e && e.stopPropagation) e.stopPropagation(); toggleStackForCard(); return; }
    if (act === 'open-detail') {
      /* 3D 카드 → 딜브릿지 자산 상세 패널(#detailPanel, 렌더 권한 가드 그대로 적용)을 3D 위에 띄웁니다.
         닫기(×·Esc)하면 상세만 닫히고 3D 시범 화면과 카드는 그대로 남습니다. */
      var gd = S.groups[S.cardKey] || [];
      var idd = gd[0] && gd[0].id;
      if (idd && window.naiMap && window.naiMap.select) {
        try { window.naiMap.select(idd); } catch (eDT) { /* noop */ }
      } else if (window.naiToast) {
        window.naiToast('자산 상세를 열 수 없습니다.', true);
      }
      if (e && e.stopPropagation) e.stopPropagation();
      return;
    }
    if (act === 'pc20y') {
      var gpc = S.groups[S.cardKey] || [];
      var idpc = gpc[0] && gpc[0].id;
      if (idpc && window.NAI_PC20Y && window.NAI_PC20Y.openByAssetId) { try { window.NAI_PC20Y.openByAssetId(idpc); } catch (ePC20) { /* noop */ } }
      return;
    }
    if (act === 'join') { joinSto(); return; }
    if (act === 'reset-sto') {
      var g3 = S.groups[S.cardKey] || [];
      var id3 = g3[0] && g3[0].id;
      if (!id3) return;
      save('sto:' + id3, { amount: 0, people: 0 });
      S.cardEl.innerHTML = cardHtml(S.cardKey);
      toast('이 건의 시범 참여 값을 지웠습니다.');
      return;
    }
  }

  function joinSto() {
    var g = S.groups[S.cardKey] || [];
    var id = g[0] && g[0].id;
    if (!id) return;
    var sto = load('sto:' + id, { amount: 0, people: 0 });
    sto.amount = (Number(sto.amount) || 0) + S.selectedUnit;
    sto.people = (Number(sto.people) || 0) + 1;
    if (!save('sto:' + id, sto)) {
      toast('이 브라우저의 저장 공간이 부족해 시범 값을 저장하지 못했습니다.', true);
      return;
    }
    S.cardEl.innerHTML = cardHtml(S.cardKey);
    var btn = S.cardEl.querySelector('[data-act="join"]');
    if (btn) { btn.disabled = true; setTimeout(function () { btn.disabled = false; }, 900); }
    toast('모의 관심 ' + fmtWon(S.selectedUnit) + '을 등록했습니다 — 실제 청약·결제가 아닙니다.');
  }

  function onCardChange(e) {
    var inp = e.target;
    if (!inp || inp.type !== 'file') return;
    var files = Array.prototype.slice.call(inp.files || []);
    if (!files.length) return;
    var g = S.groups[S.cardKey] || [];
    var id = g[0] && g[0].id;
    if (!id) return;
    var stored = load('photo:' + id, []);
    var room = 6 - stored.length;
    if (room <= 0) { toast('사진은 물건당 6장까지 시범 저장됩니다.', true); inp.value = ''; return; }
    var todo = files.slice(0, room);
    status('사진을 이 기기에 저장하는 중…', false, true);
    Promise.all(todo.map(resizeImage)).then(function (arr) {
      var ok = arr.filter(Boolean);
      var next = stored.concat(ok.map(function (u) { return { u: u, t: Date.now() }; }));
      if (!save('photo:' + id, next)) {
        /* 용량 초과 — 큰 사진을 한 장씩 덜어 내며 재시도 */
        while (next.length > 1 && !save('photo:' + id, next)) next.shift();
        if (next.length === 1) save('photo:' + id, next);
      }
      status('');
      S.cardEl.innerHTML = cardHtml(S.cardKey);
      if (!ok.length) toast('사진을 읽지 못했습니다. 다른 파일로 다시 시도해 주세요.', true);
      else toast('사진 ' + ok.length + '장을 이 기기에만 임시 저장했습니다.');
    }).catch(function () {
      status('');
      toast('사진을 처리하지 못했습니다.', true);
    });
    inp.value = '';
  }

  /* 사진 → 640px 썸네일 dataURL (용량을 줄여 localStorage 에 담습니다) */
  function resizeImage(file) {
    return new Promise(function (resolve) {
      if (!file || !/^image\//.test(file.type || '')) { resolve(null); return; }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var MAX = 640;
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          var r = Math.min(1, MAX / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * r)), ch = Math.max(1, Math.round(h * r));
          var cv = document.createElement('canvas');
          cv.width = cw; cv.height = ch;
          var cx = cv.getContext('2d');
          cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, cw, ch);
          cx.drawImage(img, 0, 0, cw, ch);
          resolve(cv.toDataURL('image/jpeg', 0.7));
        } catch (e) { resolve(null); }
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  /* ── 열기 / 닫기 ────────────────────────────────────────────────────── */
  function open3d() {
    if (S.open) return;
    if (USE_VWORLD) { enterVWorldFlow(); return; }
    var st = appState();
    if (!st) { toast('지도 화면을 먼저 열어 주세요.', true); return; }
    var root = buildRoot();
    if (!root) { toast('지도 화면을 찾지 못했습니다.', true); return; }
    var v = viewFrom2d();
    S.baseZoom = v.zoom; S.baseLevel = v.level;
    S.origin = { lat: v.lat, lng: v.lng, level: v.level };
    S.start = { lat: v.lat, lng: v.lng, zoom: v.zoom };
    S.open = true;
    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('p3-open');
    var mp = $('#map');
    if (mp) mp.classList.add('p3-away');
    var dp = $('#detailPanel');
    if (dp && !dp.classList.contains('hidden')) {
      var dc = dp.querySelector('.detail-close');
      if (dc) { try { dc.click(); } catch (e) { /* noop */ } }
    }
    paintBtn();
    status('3D 엔진을 불러오는 중…', false, true);
    ensureLib().then(function () {
      if (!S.open) return;
      if (S.map && S.map.getSource('p3-assets')) {
        try { S.map.resize(); } catch (e) { /* noop */ }
        try {
          S.map.easeTo({ center: [v.lng, v.lat], zoom: v.zoom, pitch: PITCH, bearing: BEARING, duration: 0 });
        } catch (e) { /* noop */ }
        S.ready = true;
        S.sig = '';
        paintPins(true);
        status('');
      } else {
        initMap(v);
      }
      startPoll();
      if (v.zoom < 14.2) toast('확대하면 건물이 입체로 보입니다 — [🏙️ 건물 보기] 로 한 번에 내려갈 수 있습니다.');
    }).catch(function (err) {
      status(esc(err && err.message || '3D 엔진을 불러오지 못했습니다.') +
        '<br><button type="button" class="p3-btn p3-back" data-act="back">2D 지도로 돌아가기</button>', true, true);
      startPoll();
    });
  }

  function close3d(silent) {
    if (!S.open) return;
    S.open = false;
    stopPoll();
    var v = null;
    if (S.v3) {
      try {
        var api = v3api();
        if (api && S.v3.ready) {
          var gv = api.getView();
          if (gv) v = { lat: gv.lat, lng: gv.lng, zoom: gv.zoom };
        }
      } catch (e) { v = null; }
      teardownVWorld();
    } else if (S.map) {
      try {
        var c = S.map.getCenter();
        v = { lat: c.lat, lng: c.lng, zoom: S.map.getZoom() };
      } catch (e) { v = null; }
    }
    if (S.root) { S.root.classList.add('hidden'); S.root.setAttribute('aria-hidden', 'true'); }
    closeCard();
    document.body.classList.remove('p3-open');
    var mp = $('#map');
    if (mp) mp.classList.remove('p3-away');
    /* 2D 지도로 복귀 — 3D 를 움직였으면 보던 위치로, 아니면 원래 2D 화면 그대로. */
    var st = appState();
    if (st && st.map && st.mapReady) {
      var moved = false;
      if (v && S.start) {
        moved = (S.start.zoom != null && Math.abs(v.zoom - S.start.zoom) > 0.05) ||
          Math.abs(v.lat - S.start.lat) > 1e-5 || Math.abs(v.lng - S.start.lng) > 1e-5;
      }
      try {
        if (moved && v) {
          st.map.setCenter(new kakao.maps.LatLng(v.lat, v.lng));
          st.map.setLevel(clamp(Math.round(20 - v.zoom), 1, 13));
        } else if (S.origin) {
          st.map.setCenter(new kakao.maps.LatLng(S.origin.lat, S.origin.lng));
          st.map.setLevel(S.origin.level);
        }
      } catch (e) { /* noop */ }
    }
    if (st && st.map) { try { st.map.relayout(); } catch (e) { /* noop */ } }
    lockMapGestures(false);
    paintBtn();
    if (!silent) toast('2D 지도로 돌아왔습니다.');
  }

  function paintBtn() {
    if (!S.btn) return;
    S.btn.classList.toggle('on', !!S.open);
    S.btn.setAttribute('aria-pressed', String(!!S.open));
    S.btn.title = S.open ? '3D 시범 모드 닫기 (2D 지도로)' :
      (USE_VWORLD ? '3D 시범 모드 — 브이월드 3D 입체 건물 위에 물건 핀·현장 사진·STO 관심(모의)'
        : '3D 시범 모드 — 입체 건물 위에 물건 핀·현장 사진·STO 관심(모의)');
  }

  /* ── 상태 따라가기 ──────────────────────────────────────────────────── */
  function startPoll() {
    stopPoll();
    S.poll = setInterval(function () {
      if (!S.open) return;
      var body = $('.app-body');
      if (!body || body.classList.contains('hidden')) { close3d(true); return; }
      /* 3D 보는 동안 상세 패널은 닫힌 상태 유지 — 뒤로가기 히스토리 복원(hashchange)으로
         상세가 다시 열리면 닫습니다 (2026-12-19). */
      var dp = $('#detailPanel');
      var selBefore = (appState() && appState().selectedId) || '';
      if (dp && !dp.classList.contains('hidden')) {
        var dc = dp.querySelector('.detail-close');
        if (dc) { try { dc.click(); } catch (e0) { /* noop */ } }
      }
      if (S.v3) { if (S.v3.ready) paintPins(false); }
      else if (S.map && S.ready) paintPins(false);
      /* 🏗️ 3D 보는 동안 목록에서 블리츠 특계7·특계8 을 고르면 카드+계획 매스로 이동 */
      try { checkBlitzSelection(selBefore); } catch (eBS) { /* noop */ }
      /* 🏢 3D 보는 동안 목록에서 오피스 물건을 고르면 카드를 열어 층별 투시 버튼 표시 */
      try { checkOfficeSelection(selBefore); } catch (eOS) { /* noop */ }
    }, 800);
  }
  function stopPoll() { if (S.poll) { clearInterval(S.poll); S.poll = 0; } }

  /* ── 버튼 붙이기 ────────────────────────────────────────────────────── */
  function mount() {
    var tools = $('.map-tools');
    if (!tools) return;
    if (!S.btn || !document.body.contains(S.btn)) {
      var b = document.createElement('button');
      b.type = 'button';
      b.id = 'btnPilot3d';
      b.className = 'map-btn p3-toggle';
      b.textContent = '🧪 3D 시범';
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { S.open ? close3d() : open3d(); });
      var seg = $('#mapTypeSeg');
      if (seg && seg.parentNode === tools) tools.insertBefore(b, seg);
      else tools.appendChild(b);
      S.btn = b;
      S.booted = true;
    }
    paintBtn();
  }

  /* 다른 화면(탭)으로 갔다 오거나 지도가 다시 만들어져도 버튼을 유지합니다. */
  function sync() { if (!S.btn || !document.body.contains(S.btn)) mount(); }

  window.NAI_PILOT3D = {
    open: open3d,
    /* 🏗️ 개략 가설계 3D 매스 — mass_study.js 의 [🏗️ 3D 매스 보기] 가 부릅니다 (2026-12-19) */
    openMass: openMass,
    /* 🏗️ 블리츠 특계7·특계8 — blitz3d.js 가 부릅니다 (2026-12-19) */
    openCardForAsset: openCardForAsset,
    /* 🏢 오피스 층별 투시(스태킹플랜) 시범 — stacking3d.js · 상세 패널이 부릅니다 (2026-12-20) */
    openStack: openStack,
    toggleStack: toggleStackForCard,
    stack: function () { return S.stackSpec; },
    mass: function () { return S.massSpec; },
    /* ⏰ 시간대(태양·그림자·야간 조명) — 점검·외부 제어용 */
    setMassTime: function (h) { setMassTime(h, true); return S.massTimeInfo; },
    massHour: function () { return S.massHour; },
    close: function () { close3d(); },
    isOpen: function () { return !!S.open; },
    refresh: function () { paintPins(true); },
    /* 점검용 — 현재 3D 지도·카드 키·공개 필드 목록 */
    map: function () { return S.map; },
    cardKey: function () { return S.cardKey; },
    cardFields: function () { return CARD_FIELDS.slice(); },
    geo: function () { return S.geo; },
    priceBadges: function () { return S.priceBadges !== false; },
    /* 🗺️ 브이월드 3D iframe → 부모 이벤트(ready/error/pick) · 점검용 상태 */
    _vworldEvent: function (type, data) {
      if (type === 'ready') onVWorldReady();
      else if (type === 'error') failVWorld(data && data.code, data && data.message);
      else if (type === 'pick') onVWorldPick(data && data.key);
      else if (type === 'mode') onVWorldMode(data && data.mode);
      else if (type === 'district') onDistrictPick(data && data.id);
    },
    v3: function () {
      if (!S.v3) return null;
      var api = v3api();
      var st = null;
      try { st = api && api.stats ? api.stats() : null; } catch (e) { st = null; }
      var mi = null;
      try { mi = api && api.massInfo ? api.massInfo() : null; } catch (e) { mi = null; }
      var si = null;
      try { si = api && api.stackInfo ? api.stackInfo() : null; } catch (eSI) { si = null; }
      return {
        ready: !!S.v3.ready,
        loading: !!S.v3.loading,
        hasIframe: !!(S.v3.iframe && S.v3.iframe.parentNode),
        pins: S.v3.pins ? S.v3.pins.length : 0,
        mode: (api && api.getMode) ? api.getMode() : (S.v3.mode || 'bird'),
        view: api ? api.getView() : null,
        stats: st,
        mass: S.massSpec ? { name: S.massSpec.name, heightM: S.massSpec.heightM, far: S.massSpec.far,
          gfaM2: S.massSpec.gfaM2, aboveFloors: S.massSpec.aboveFloors, bands: (S.massSpec.bands || []).length,
          visible: !!S.massVisible, opacity: S.massOpacity, info: mi, hour: S.massHour, timeInfo: S.massTimeInfo } : null,
        stack: S.stackSpec ? { assetId: S.stackSpec.assetId, name: S.stackSpec.name,
          aboveFloors: S.stackSpec.aboveFloors, floors: (S.stackSpec.floors || []).length,
          on: !!S.stackOn, summary: S.stackSpec.summary, caption: S.stackSpec.caption, info: si } : null
      };
    }
  };

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !S.open) return;
    /* 📷 로드뷰 패널이 3D 위에 열려 있으면 ESC 는 로드뷰만 닫습니다 */
    if (window.NAI_ROADVIEW && window.NAI_ROADVIEW.isOpen && window.NAI_ROADVIEW.isOpen()) return;
    if (S.cardKey) closeCard();
    else close3d();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  setTimeout(mount, 1200);
  setTimeout(mount, 3000);
  setInterval(sync, 1800);
})();
