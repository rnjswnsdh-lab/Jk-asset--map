/* =========================================================================
   딜브릿지 — 🤝 SI·화주 풀 / 🏦 FI 풀 (investors 시트)
   - 하나의 비공개 시트(investors) + Apps Script type=investors GET/POST
   - 5개 분류: 오피스 SI / 물류 화주 | 블라인드펀드 / 리츠·해외투자사 / 연기금·LP
   - 상단 탭에서 🤝 SI·화주 풀(kind: office_si, shipper)과
     🏦 FI 풀(kind: blind_fund, reit_foreign, pension_lp)을 분리 표시
   - 탭별 분류 필터·권역 필터·전략 필터(FI)·검색·다중 선택·티저 메일 발송 바
   - FI 카드/상세: 펀드명·LP·전략·규모·드라이파우더·목표 IRR·지역 가이드·만기
     (case_info / notes 의 "[펀드명] LP:… | 전략:… | … " 규격을 파싱)
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var TOKEN_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':token:v1';
  var PREF_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':pool:pref:v4';
  var CACHE_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':pool:cache:v4';

  /* 5개 분류 — kind 값은 시트의 실제 값(office_si, shipper, blind_fund, reit_foreign, pension_lp)
     ※ 2026-12-08 부터 화면의 분류 칩은 아래 CATS(시트 category 열)를 씁니다. kind 는 저장·권한용으로만 남깁니다. */
  var KINDS = [
    { k: 'all', label: '전체', icon: '📋', badge: '전체' },
    { k: 'office', label: 'SI·대기업', icon: '🏢', badge: '🏢 SI·대기업', cls: 'k-office' },
    { k: 'shipper', label: '물류 화주·임차', icon: '🚚', badge: '🚚 물류 화주·임차', cls: 'k-ship' },
    { k: 'blind_fund', label: '자산운용사·AMC', icon: '💰', badge: '💰 자산운용사·AMC', cls: 'k-bf' },
    { k: 'reit_foreign', label: '리츠·부동산신탁', icon: '🌐', badge: '🌐 리츠·부동산신탁', cls: 'k-rf' },
    { k: 'pension_lp', label: '연금·보험·LP', icon: '🏛', badge: '🏛 연금·보험·LP', cls: 'k-lp' }
  ];
  var KIND_MAP = {};
  KINDS.forEach(function (x) { KIND_MAP[x.k] = x; });

  /* 14개 카테고리 — 시트 investors!category 값 그대로 (2026-12-08 리멤버·기존 컨택 분류)
     화면의 분류 칩·카드 배지·상세·엑셀은 모두 이 값을 씁니다. */
  var CATS = [
    { k: 'SI/대기업', label: 'SI·대기업', icon: '🏢', cls: 'k-office' },
    { k: '물류 화주/임차', label: '물류 화주·임차', icon: '🚚', cls: 'k-ship' },
    { k: '자산운용사/AMC', label: '자산운용사·AMC', icon: '💰', cls: 'k-bf' },
    { k: '사모펀드/PE', label: '사모펀드·PE', icon: '💼', cls: 'k-bf' },
    { k: '증권사(IB·리서치)', label: '증권사(IB·리서치)', icon: '📈', cls: 'k-br' },
    { k: '리츠/부동산신탁', label: '리츠·부동산신탁', icon: '🌐', cls: 'k-rf' },
    { k: '연금/보험/LP', label: '연금·보험·LP', icon: '🏛', cls: 'k-lp' },
    { k: '호텔 운영사', label: '호텔 운영사', icon: '🏨', cls: 'k-ht' },
    { k: 'DC 운용/임차', label: 'DC 운용·임차', icon: '⚡', cls: 'k-dc' },
    { k: 'CI/건축설계', label: 'CI·건축설계', icon: '📐', cls: 'k-ds' },
    { k: '엔지니어링/시공', label: '엔지니어링·시공', icon: '🛠️', cls: 'k-en' },
    { k: '법무/감정/회계', label: '법무·감정·회계', icon: '⚖️', cls: 'k-lg' },
    { k: '중개/지역부동산', label: '중개·지역부동산', icon: '🤝', cls: 'k-ag' },
    { k: '기타', label: '기타', icon: '🏷️', cls: 'k-etc' }
  ];
  var CAT_MAP = {};
  CATS.forEach(function (x) { CAT_MAP[x.k] = x; });
  /* kind → category (시트에 category 가 없거나 서버가 아직 안 내려줄 때의 폴백) */
  var KIND_CAT = {
    office_si: 'SI/대기업', office: 'SI/대기업', shipper: '물류 화주/임차',
    blind_fund: '자산운용사/AMC', reit_foreign: '리츠/부동산신탁', pension_lp: '연금/보험/LP',
    broker: '증권사(IB·리서치)', hotel: '호텔 운영사', dc_op: 'DC 운용/임차',
    design: 'CI/건축설계', eng: '엔지니어링/시공', legal: '법무/감정/회계',
    agency: '중개/지역부동산', etc: '기타'
  };

  /* 💼 투자자 Pool 은 하나의 탭이고, 이 네 모드가 그 안의 서브탭(SI / FI / 물류·화주 / 전문·파트너)입니다.
     같은 investors 시트를 쓰되 카테고리(category) 범위만 나눕니다 (2026-12-08 14개 카테고리). */
  var MODES = {
    si: {
      key: 'si',
      name: 'SI',
      title: '🏢 SI',
      kinds: ['office'],
      /* 2026-12-19 — 매수인 탭 SI 를 3분류로: 🏨 Hotel Op.Co · ⚡ DC Op.Co · 🏢 임차사 투자자 (+ ❔ 분류 확인).
         호텔 운영사·DC 운용/임차 카테고리도 매수인(SI) 풀에 포함해 운영사(Op.Co)를 여기서 관리합니다. */
      cats: ['SI/대기업', '호텔 운영사', 'DC 운용/임차'],
      siRoles: true,
      desc: 'SI — 🏨 Hotel Op.Co · ⚡ DC Op.Co · 🏢 임차사 투자자 3분류 (매수인·임차인 풀). 티저 메일 발송 연계',
      searchPlaceholder: '회사 · 업종 · 사례 · 담당자 · 이메일 검색',
      composeTitle: '📧 티저 메일 발송',
      limit: 400
    },
    ship: {
      key: 'ship',
      name: '물류·화주',
      title: '🚚 물류·화주',
      kinds: ['shipper'],
      cats: ['물류 화주/임차'],
      desc: '물류·화주 — 물류센터 화주(사용·임차 수요). 부족권역·확장 계획·담당자',
      searchPlaceholder: '화주사 · 업종 · 사용센터 · 부족권역 · 담당자 검색',
      composeTitle: '📧 물류센터 제안 메일 발송',
      limit: 500
    },
    fi: {
      key: 'fi',
      name: 'FI',
      title: '🏦 FI',
      kinds: ['blind_fund', 'reit_foreign', 'pension_lp'],
      cats: ['자산운용사/AMC', '사모펀드/PE', '증권사(IB·리서치)', '리츠/부동산신탁', '연금/보험/LP'],
      desc: 'FI — 자산운용사·AMC · 사모펀드·PE · 증권사 · 리츠·부동산신탁 · 연금·보험·LP. 펀드 전략·목표 IRR·드라이파우더·만기',
      searchPlaceholder: '운용사 · 펀드명 · 전략 · LP · 담당자 · 이메일 검색',
      composeTitle: '📧 딜 소개 메일 발송',
      limit: 700
    },
    /* 🧩 전문·파트너 — 2026-12-08 추가. 호텔·DC·설계·시공·법무·감정·회계·중개·지역부동산 */
    partner: {
      key: 'partner',
      name: '전문·파트너',
      title: '🧩 전문·파트너',
      /* 2026-12-19 — 호텔 운영사·DC 운용/임차(Op.Co)는 매수인 탭 SI 3분류로 옮겼습니다 */
      kinds: ['design', 'eng', 'legal', 'agency', 'etc'],
      cats: ['CI/건축설계', '엔지니어링/시공', '법무/감정/회계', '중개/지역부동산', '기타'],
      desc: '전문·파트너 — CI·건축설계 · 엔지니어링·시공 · 법무·감정·회계 · 중개·지역부동산 (호텔·DC Op.Co 는 매수인 탭 SI 3분류로)',
      searchPlaceholder: '회사 · 직함 · 담당자 · 이메일 검색',
      composeTitle: '📧 파트너 제안 메일 발송',
      limit: 400
    }
  };

  /* FI 전략(펀드 종류) 필터 — case_info 의 전략: 값과 industry 의 블라인드(...) 를 모아 분류 */
  var STRATS = ['Loan', 'Core', 'Core+', 'Value-add', 'Opportunistic', '개발', '미확인'];
  var STRAT_CLS = {
    'Loan': 'loan', 'Core': 'core', 'Core+': 'corep', 'Value-add': 'va',
    'Opportunistic': 'opp', '개발': 'dev', '미확인': 'na'
  };

  /* 권역 표시 순서 (데이터에 있는 것만 노출, 목록에 없는 값도 자동 추가) */
  var REGION_ORDER = [
    'CBD', 'GBD', 'YBD', '강남·서초·수서', '판교·분당', '서부·마곡·구로',
    '수도권 동남', '수도권 남부', '수도권 서부', '수도권 동부', '충청', '지방·전국', '전국·미확인',
    '서울 오피스', '수도권 물류·DC', '전국'
  ];
  var REGION_NOTE = {
    'CBD': '도심(종로·중구·을지로·명동·서울역)',
    'GBD': '강남(역삼·삼성·논현·신사)',
    'YBD': '여의도·영등포',
    '강남·서초·수서': '서초·수서·문정·송파',
    '판교·분당': '판교·분당·성남',
    '서부·마곡·구로': '마곡·마포·DMC·구로',
    '수도권 동남': '용인·이천·여주',
    '수도권 남부': '오산·평택·화성·안성',
    '수도권 서부': '인천·김포·부천·시흥',
    '수도권 동부': '광주·남양주·하남',
    '충청': '진천·음성·천안',
    '지방·전국': '부산·대구·광주·강원 등',
    '전국·미확인': '권역 미확인(전국 단위 3PL 등)',
    '서울 오피스': '서울 권역 오피스(코어 중심)',
    '수도권 물류·DC': '수도권 물류센터·데이터센터',
    '전국': '지역 제한 없음(전국·대출형 포함)'
  };

  var state = {
    rows: [],
    loaded: false,
    role: '',
    mode: 'si',
    kind: 'all',
    region: 'ALL',
    strat: 'ALL',
    tier: 'ALL',        /* 🧭 판정 필터 — ALL 은 '제외'를 숨깁니다 (2026-12-16) */
    q: '',
    onlyEmail: false,
    fundOnly: false,
    finOnly: false,
    owner: 'ALL',
    siWatch: null,      /* 관리자 전용 — 주요 SI 사옥·펀드 만기 (company 키) */
    siEvent: 'ALL',     /* ALL | EVENT | 2026~2032 */

    sel: {},
    busy: false
  };
  var modeStore = {};   /* si / fi 각각의 필터·선택 상태 */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  /* 플랫폼 표기 — 개인 실명·회사명을 화면에 고정하지 않습니다 (config.js PLATFORM) */
  function platName() { return (window.NAI_PLATFORM && window.NAI_PLATFORM.name) ? window.NAI_PLATFORM.name() : '딜브릿지'; }
  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function toast(msg, isErr) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (isErr ? ' err' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.add('hidden'); }, 2800);
  }

  /* ─────────────── 모드(탭) 상태 ─────────────── */
  function modeDef(m) { return MODES[m] || MODES.si; }
  function modeKinds() { return modeDef(state.mode).kinds; }
  function modeCats() { return modeDef(state.mode).cats || []; }
  /** 행의 카테고리 — 시트 category 우선, 없으면 kind 로 폴백 (서버가 새 열을 아직 안 내려줄 때) */
  function catOf(r) {
    var c = r && r.category;
    if (c && CAT_MAP[c]) return c;
    return KIND_CAT[normKind(r && r.kind)] || 'SI/대기업';
  }
  function catDef(r) { return CAT_MAP[catOf(r)] || CAT_MAP['기타']; }
  function inMode(r) { return modeCats().indexOf(catOf(r)) >= 0; }

  /* ═══════════ 🏨 Hotel Op.Co · ⚡ DC Op.Co · 🏢 임차사 투자자 (2026-12-19) ═══════════
     매수인(임차인) 탭의 SI 풀을 3분류로 나눠 봅니다. 분류 규칙·inv_id 매핑은 si_roles.js(NAI_SI_ROLES),
     시트 investors!category(호텔 운영사 / DC 운용·임차 / SI·대기업)가 우선입니다. */
  var SI_ROLE_KEY = { all: 1, hotel: 1, dc: 1, tenant: 1, check: 1 };
  var SI_ROLE_FALLBACK = {
    hotel: { k: 'hotel', label: 'Hotel Op.Co', icon: '🏨', cls: 'si-hotel', desc: '호텔 운영사 — 호텔 체인·위탁운영·마스터리스/임차 운영사' },
    dc: { k: 'dc', label: 'DC Op.Co', icon: '⚡', cls: 'si-dc', desc: '데이터센터 운영사 — DC 운영·클라우드·하이퍼스케일러·코로케이션' },
    tenant: { k: 'tenant', label: '임차사 투자자', icon: '🏢', cls: 'si-tenant', desc: '일반 사옥·물류·공장 실수요 임차 / 직접 매수 SI 기업' },
    check: { k: 'check', label: '분류 확인', icon: '❔', cls: 'si-check', desc: '분류가 모호하거나 SI 실수요 밖(FI·운용사 등)으로 보이는 항목 — 확인 필요' }
  };
  function siRoles_() { return window.NAI_SI_ROLES || null; }
  function siMode() { return state.mode === 'si'; }
  function siDef_(k) {
    var SR = siRoles_();
    if (SR && SR.defs && SR.defs[k]) return SR.defs[k];
    return SI_ROLE_FALLBACK[k] || SI_ROLE_FALLBACK.tenant;
  }
  /** 행의 SI 세부 분류 — SI 풀이 아니면 null */
  function siClassOf(r) {
    var cat = catOf(r);
    if (cat !== 'SI/대기업' && cat !== '호텔 운영사' && cat !== 'DC 운용/임차') return null;
    var SR = siRoles_();
    if (SR && SR.classOf) { try { return SR.classOf(r, cat); } catch (eS) { /* 아래 기본값 */ } }
    if (cat === '호텔 운영사') return 'hotel';
    if (cat === 'DC 운용/임차') return 'dc';
    return 'tenant';
  }
  /** 그룹(같은 회사 행 묶음)의 SI 분류 — Op.Co(호텔·DC) 행이 하나라도 있으면 그 분류 */
  function siClassOfGroup(g) {
    var rows = (g && g.rows) || [];
    var out = null;
    for (var i = 0; i < rows.length; i++) {
      var k = siClassOf(rows[i]);
      if (!k) continue;
      if (k === 'hotel' || k === 'dc') return k;
      if (!out || (out === 'tenant' && (k === 'check'))) out = k;
    }
    return out;
  }
  /** 필터 칩(kind) 하나에 해당하는 행인가 — SI 모드에서는 kind 가 SI 세부 분류 키 */
  function inKind(r, k) {
    if (!k || k === 'all') return true;
    if (siMode()) return siClassOf(r) === k;
    return catOf(r) === k;
  }
  function countSiClass(k) {
    if (k === 'all') return modeRows().length;
    return modeRows().filter(function (r) { return siClassOf(r) === k; }).length;
  }
  function countSiCompany(k) {
    var set = {};
    modeRows().forEach(function (r) {
      if (k && k !== 'all' && siClassOf(r) !== k) return;
      if (r.company) set[normCo_(r.company)] = 1;
    });
    return Object.keys(set).length;
  }
  /** SI 세부 분류 배지 */
  function siRoleBadge(r) {
    var k = siClassOf(r);
    if (!k) return '';
    var d = siDef_(k);
    return '<span class="pr-sir ' + d.cls + '" title="SI 3분류 · ' + esc(d.label + ' — ' + d.desc) + '">' + d.icon + ' ' + esc(d.label) + '</span>';
  }
  function siRoleBadgeK(k, basis) {
    if (!k) return '';
    var d = siDef_(k);
    return '<span class="pr-sir ' + d.cls + '" title="SI 3분류 · ' + esc(d.label + ' — ' + d.desc + (basis ? ' · ' + basis : '')) + '">' + d.icon + ' ' + esc(d.label) + '</span>';
  }
  /* 서브탭 표시용 목록 (partner 서브탭은 관리자·내부만) */
  var MODE_LIST = ['si', 'fi', 'ship', 'partner'];
  function isFiKind(k) { return MODES.fi.kinds.indexOf(k) >= 0; }
  function isShipMode() { return state.mode === 'ship'; }

  function snapshotMode() {
    modeStore[state.mode] = {
      kind: state.kind, region: state.region, strat: state.strat,
      onlyEmail: state.onlyEmail, fundOnly: state.fundOnly, finOnly: state.finOnly, sel: state.sel
    };
  }
  function setMode(mode) {
    if (!MODES[mode]) mode = 'si';
    if (state.mode !== mode) snapshotMode();
    state.mode = mode;
    var m = modeStore[mode] || {};
    state.kind = m.kind || 'all';
    state.region = m.region || 'ALL';
    state.strat = m.strat || 'ALL';
    state.onlyEmail = !!m.onlyEmail;
    state.fundOnly = !!m.fundOnly;
    state.finOnly = !!m.finOnly;
    state.sel = m.sel || {};
    if (siMode()) { if (!SI_ROLE_KEY[state.kind]) state.kind = 'all'; }
    else if (modeCats().indexOf(state.kind) < 0) state.kind = 'all';
    syncModeDom();
  }

  /** 탭에 따라 제목·안내문·검색 placeholder·전용 필터 표시를 바꿉니다. */
  function syncModeDom() {
    var def = modeDef(state.mode);
    var fi = state.mode === 'fi';
    var t = $('#poolTitle');
    if (t) t.textContent = '💼 투자자 Pool';
    var s = $('#poolView');
    if (s) s.setAttribute('aria-label', '투자자 Pool — ' + def.name);
    syncSubTabs();
    var q = $('#poolSearch');
    if (q) {
      q.placeholder = def.searchPlaceholder;
      if (q.value !== state.q) q.value = state.q;
    }
    var oe = $('#poolOnlyEmail');
    if (oe) oe.checked = state.onlyEmail;
    var fo = $('#poolFundOnly');
    if (fo) fo.checked = state.fundOnly;
    var fno = $('#poolFinOnly');
    if (fno) fno.checked = state.finOnly;
    var fow = $('#poolFundOnlyWrap');
    if (fow) fow.classList.toggle('hidden', !fi);
    var sc = $('#poolStratChips');
    if (sc) sc.classList.toggle('hidden', !fi);
    var ct = $('#composeTitle');
    if (ct) ct.textContent = def.composeTitle;
    var sub = $('#poolSubtitle');
    if (sub) sub.textContent = def.desc;
    syncAddLabel();
  }

  /** 💼 투자자 Pool 서브탭(SI / FI / 물류·화주) 표시
   *  - 물류TF 는 화주만
   *  - 개인·게스트는 부여받은 범위(pool / fi / ship)의 서브탭만 */
  function syncSubTabs() {
    var r = appRole_();
    var sc = (window.naiMap && window.naiMap.scopes) ? window.naiMap.scopes() : null;
    var firstOk = '';
    $$('#poolView [data-pool-mode]').forEach(function (b) {
      var m = b.getAttribute('data-pool-mode');
      var allowed = modeAllowed_(m);
      if (allowed && !firstOk) firstOk = m;
      var on = m === state.mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
      b.classList.toggle('hidden', !allowed);
      b.disabled = !allowed;
    });
    var hint = $('#poolView .pool-subhint');
    if (hint) hint.classList.toggle('hidden', r === 'logi' || !!(sc && sc.length < 3));
    /* 범위상 지금 모드가 막혔다면(예: 화주만 부여된 계정) 열 수 있는 첫 모드로 */
    if (firstOk && state.mode !== firstOk && !modeAllowed_(state.mode) && !syncSubTabs._busy) {
      syncSubTabs._busy = true;
      try { setMode(firstOk); } finally { syncSubTabs._busy = false; }
    }
  }

  /** 지금 앱 역할 — investors 는 자체 role 도 들고 있어(normRole_) 앱 쪽을 우선합니다. */
  function appRole_() {
    return (window.naiMap && window.naiMap.role) ? window.naiMap.role() : state.role;
  }
  /** 모드(si/fi/ship)를 지금 역할·범위로 볼 수 있는가 — app.js canSeePool 과 같은 규칙 */
  function modeAllowed_(m) {
    var r = appRole_();
    if (r === 'admin' || r === 'internal') return true;
    if (r === 'logi') return m === 'ship';
    if (r === 'logistics_tft' || isLogiTft_()) return m === 'ship';   /* 물류TFT — 화주만 */
    if (r === 'person' || r === 'guest') {
      var sc = (window.naiMap && window.naiMap.scopes) ? window.naiMap.scopes() : null;
      if (!sc) return false;
      if (m === 'si' || m === 'partner') return sc.indexOf('pool') >= 0;   /* 전문·파트너는 pool 범위로 */
      return sc.indexOf(m) >= 0;
    }
    return false;
  }

  /** 탭별 '＋ 컨택포인트 추가' 버튼 문구 */
  function syncAddLabel() {
    var add = $('#poolAddBtn');
    if (!add) return;
    /* 전문·파트너 신규 등록은 서버 investor_save 허용 kind 확장 전까지 닫아 둡니다 */
    if (state.mode === 'partner') {
      add.classList.add('hidden');
      add.title = '전문·파트너 신규 등록은 서버 investor_save 허용목록 확장 후 열립니다';
      return;
    }
    add.classList.toggle('hidden', !canEdit());
    add.textContent = state.mode === 'ship' ? '＋ 화주 컨택포인트 추가'
      : state.mode === 'fi' ? '＋ FI 대상 추가'
        : '＋ SI 컨택포인트 추가';
    add.title = '담당자(컨택포인트)를 새로 등록합니다';
  }

  /* ─────────────── 환경설정 저장 ─────────────── */
  function savePref() {
    try {
      snapshotMode();
      var o = { mode: state.mode, states: {} };
      Object.keys(modeStore).forEach(function (k) {
        var m = modeStore[k];
        if (!m) return;
        o.states[k] = { kind: m.kind, region: m.region, strat: m.strat, onlyEmail: m.onlyEmail, fundOnly: m.fundOnly, finOnly: m.finOnly };
      });
      localStorage.setItem(PREF_KEY, JSON.stringify(o));
    } catch (e) { /* noop */ }
  }
  function loadPref() {
    try {
      var p = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
      if (!p || !p.states) return;
      Object.keys(p.states).forEach(function (k) {
        var s = p.states[k] || {};
        modeStore[k] = {
          kind: s.kind || 'all', region: s.region || 'ALL', strat: s.strat || 'ALL',
          onlyEmail: !!s.onlyEmail, fundOnly: !!s.fundOnly, finOnly: !!s.finOnly, sel: {}
        };
      });
    } catch (e) { /* noop */ }
  }

  /** 시트의 kind 값을 분류 키로 정규화 */
  function normKind(k) {
    var s = String(k || '').trim();
    if (s === 'office' || s === 'office_si') return 'office';
    if (KIND_CAT[s]) return s;                       /* broker·hotel·agency 등 2026-12-08 확장 kind */
    return 'office';
  }

  function api(params, body) {
    var base = CFG.SYNC_URL;
    if (!base) return Promise.reject(new Error('SYNC_URL 없음'));
    if (!body) {
      var qs = 'type=investors&token=' + encodeURIComponent(getToken());
      if (params) qs += '&' + params;
      return fetch(base + (base.indexOf('?') < 0 ? '?' : '&') + qs, { cache: 'no-store' })
        .then(function (r) { return r.json(); });
    }
    var payload = Object.assign({ type: 'investors', token: getToken() }, body);
    return fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }

  /* 컨택포인트 편집: 관리자·내부(CM) 허용, 물류TF는 화주(shipper)만, 개인 계정은 부여 범위+수정 허용, 외부·게스트 불가 */
  function canEdit() {
    if (isLogiTft_()) return false;                 /* 물류TFT — 컨택포인트 수정 불가(연락처 비노출) */
    if (state.role === 'admin' || state.role === 'internal' || state.role === 'logi') return true;
    if (state.role === 'person') return !!(window.naiMap && window.naiMap.canEditScope && window.naiMap.canEditScope());
    return false;
  }
  function canEditRow(r) {
    if (state.role === 'admin' || state.role === 'internal') return true;
    if (state.role === 'logi') return !r || r.kind === 'shipper';
    if (state.role === 'person') return canEdit();
    return false;
  }
  function canDelete() { return state.role === 'admin'; }
  function isExternal() { return state.role === 'external'; }
  function isAdminUser() { return state.role === 'admin'; }
  /** 🔒 2026-12-15 — 사내(관리자·CM팀·물류TF)가 아닌 외부 회원에게는 이메일 원문 대신 **익명 코드**.
     사내는 종전과 동일(이름·직함 원본, 이메일은 앞 2자만 보이는 부분 가림) — 새 가림 없음. */
  function cmask_() { return window.DealBridgeContact || null; }
  function isSa_() {
    var C = cmask_();
    if (C && C.canSeeRaw) { try { return !!C.canSeeRaw(); } catch (e) { /* noop */ } }
    return state.role === 'admin' || state.role === 'internal' || state.role === 'logi' || state.role === 'logistics_tft';
  }
  function maskEmail(v) {
    var s0 = String(v == null ? '' : v).trim();
    if (!s0) return '';
    if (isAdminUser()) return s0;
    if (!isSa_()) {
      var C0 = cmask_();
      if (C0 && C0.email) { try { return C0.email(s0, 'I'); } catch (e) { /* noop */ } }
    }
    return s0.split(/[,;]/).map(function (one) {
      var e = one.trim();
      var at = e.indexOf('@');
      if (at < 1) return e ? '•••' : '';
      var local = e.slice(0, at), dom = e.slice(at);
      var keep = local.slice(0, Math.min(2, Math.max(0, local.length - 1)));
      return keep + '•••' + dom;
    }).filter(Boolean).join(', ');
  }
  /** 담당자 이름·전화 — 외부 회원에게는 코드 */
  function maskPerson(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s || isSa_()) return s;
    var C = cmask_();
    if (C && C.person) { try { return C.person(s, 'I'); } catch (e) { /* noop */ } }
    return '담당자';
  }
  function maskPhone(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s || isSa_()) return s;
    var C = cmask_();
    if (C && C.phone) { try { return C.phone(s, 'I'); } catch (e) { /* noop */ } }
    return CONTACT_HINT;
  }
  /** 전화·연락처 자리 표기 — 가려진 칸은 '제한' 배지 대신 안내 문구로 */
  var CONTACT_HINT = '연락처는 담당자에게 문의';
  function roleName_() {
    return state.role === 'admin' ? '관리자'
      : (state.role === 'logistics_tft' || isLogiTft_()) ? '물류TFT'
      : state.role === 'logi' ? '물류TF'
        : state.role === 'internal' ? 'CM팀 내부'
          : state.role === 'person' ? '담당자'
            : state.role === 'guest' ? '초대 열람' : '외부 방문자';
  }
  /** 서버가 '권한 없음'류로 거부한 응답인지 — 이 경우 요청 모양을 바꿔도 결과가 같습니다. */
  function isDenied_(e) { return /unauth|forbid|denied|permission|not\s*allowed|권한|거부/i.test(String(e || '')); }

  /** 컨택포인트 저장 — 앱이 기대하는 규격(POST action:'investor_save', type:'investors')으로 보냅니다.
   *  서버가 이 액션을 모르는 경우 다른 모양으로 추측해 보내지 않습니다 — 알 수 없는 upsert 가
   *  다른 시트에 잘못 쓸 수 있기 때문입니다. 실패는 그대로 화면에 알리고 관리자에게 전달하게 합니다. */
  function saveInvestor_(out) {
    return api(null, { action: 'investor_save', investor: out }).catch(function (e) {
      return { ok: false, error: (e && e.message) || 'network' };
    });
  }
  function isLogi_() { return state.role === 'logi' || ((window.naiMap && window.naiMap.role) ? window.naiMap.role() === 'logi' : false); }
  /* 🏭 물류센터 TFT (2026-12-08) — 화주사 리스트는 보되 담당자·연락처·이메일은 전부 감춥니다 */
  function isLogiTft_() {
    if (window && window.naiMap && window.naiMap.isLogiTft) { try { return !!window.naiMap.isLogiTft(); } catch (e) { return false; } }
    return state.role === 'logistics_tft';
  }
  var TFT_CONTACT_BLIND = '🔒 물류TFT 권한 — 담당자 이름·연락처·이메일은 표시하지 않습니다';
  function normRole_(r) {
    var s = String(r || '');
    if (s === 'admin') return 'admin';
    if (s === 'logistics_tft' || s === 'logi_tft') return 'logistics_tft';
    if (s === 'logi') return 'logi';
    if (s === 'person') return 'person';
    if (s === 'guest') return 'guest';
    if (s === 'internal' || s === 'readonly') return 'internal';
    return 'external';
  }

  /* ─────────────── FI 펀드 메타데이터 파싱 ───────────────
     시트 필드는 v3 기준 19개로 고정되어 있고, 펀드 정보는
       case_info : "[펀드명] LP:… | 전략:… | 규모:… | 드라이파우더:… | 목표IRR:… | 지역:… | 만기:… || [다른 펀드] …"
       notes     : "드라이파우더 합계 6,000억 · 목표IRR: 6.1% (각 보수 차감) · 지역가이드: … · 명함첩 20건"
     형태로 들어 있습니다. 아래는 그 규격을 그대로 읽습니다(없으면 빈 값). */
  function grab(text, key) {
    var m = String(text || '').match(new RegExp(key + '\\s*:\\s*([^|]*)'));
    return m ? m[1].trim() : '';
  }
  function cleanSep(s) {
    return String(s || '').split('/').map(function (x) { return x.trim(); }).filter(Boolean).join(' · ');
  }
  function parseFunds(r) {
    var out = [];
    String(r.case_info || '').split('||').forEach(function (b) {
      b = b.trim();
      if (!b) return;
      var f = {
        name: (b.match(/^\[([^\]]+)\]/) || [null, ''])[1],
        lp: grab(b, 'LP'),
        gp: grab(b, 'GP'),
        strat: grab(b, '전략'),
        size: grab(b, '규모') || grab(b, '약정'),
        dry: grab(b, '드라이파우더'),
        remain: grab(b, '잔여'),
        irr: grab(b, '목표IRR'),
        target: cleanSep(grab(b, '대상')),
        region: cleanSep(grab(b, '지역')),
        term: grab(b, '만기').replace(/\s+/g, ' ').trim(),
        raw: b
      };
      if (f.name || f.lp || f.strat || f.size || f.dry || f.irr || f.term || f.remain) out.push(f);
    });
    return out;
  }
  function parseNote(r) {
    var n = String(r.notes || '');
    return {
      dryTotal: (n.match(/드라이파우더\s*합계\s*([0-9,]+\s*억)/) || [null, ''])[1],
      irr: ((n.match(/목표IRR\s*:\s*([^·|]+)/) || [null, ''])[1] || '').trim(),
      region: cleanSep((n.match(/지역가이드\s*:\s*([^·|]+)/) || [null, ''])[1] || ''),
      raw: n
    };
  }
  function stratTags(r, funds) {
    var raw = [];
    var m = String(r.industry || '').match(/블라인드\s*\(([^)]*)\)/);
    if (m) raw = raw.concat(m[1].split(/[,/]/));
    funds.forEach(function (f) { if (f.strat) raw = raw.concat(f.strat.split(/[,/]/)); });
    /* LP 쪽 원문은 '[국내 부동산 대출형 펀드] GP:… | Loan | 잔여:…' 처럼
       전략 이름이 '전략:' 없이 토큰으로만 들어가 있어 함께 읽습니다. */
    String(r.case_info || '').split(/[|]/).forEach(function (tok) {
      var t = tok.trim();
      if (t && t.length <= 24 && /^(loan|core\+?|core\/core\+|core\+|value-?add|opportunistic|대출|개발)$/i.test(t)) raw.push(t);
    });
    var set = {};
    raw.forEach(function (t0) {
      var t = String(t0 || '').toLowerCase();
      if (!t.trim()) return;
      if (/loan|대출/.test(t)) set.Loan = 1;
      if (/opportun/.test(t)) set.Opportunistic = 1;
      if (/value/.test(t)) set['Value-add'] = 1;
      if (/core\s*\+/.test(t)) set['Core+'] = 1; else if (/core/.test(t)) set.Core = 1;
      if (/개발/.test(t)) set['개발'] = 1;
    });
    var out = STRATS.filter(function (s) { return set[s]; });
    if (!out.length) out.push('미확인');
    return out;
  }
  /** FI 행의 파싱 결과를 한 번만 계산해 붙여 둡니다. */
  function fiData(r) {
    if (r._fi) return r._fi;
    var funds = parseFunds(r);
    var d = { funds: funds, note: parseNote(r), tags: stratTags(r, funds) };
    try { r._fi = d; } catch (e) { /* noop */ }
    return d;
  }
  function uniqJoin(list, max) {
    var out = [], seen = {};
    list.forEach(function (v) {
      v = String(v || '').trim();
      if (!v || seen[v.toLowerCase()]) return;
      seen[v.toLowerCase()] = 1;
      out.push(v);
    });
    if (max && out.length > max) return out.slice(0, max).join(' · ') + ' 외 ' + (out.length - max);
    return out.join(' · ');
  }
  function briefIrr(s) { return String(s || '').replace(/\s*\([^)]*\)/g, '').trim(); }

  /* ─────────────── 📊 5개년 재무현황 (fin_json + 정적 폴백) ───────────────
     1순위: Apps Script(type=investors) 응답의 r.fin_json / r.fin_asof / r.fin_src / r.fin_unit
     2순위: investors_fin.js 의 window.NAI_INV_FIN[inv_id] — 시트 반영분(96개사)의 정적 사본
     두 경로 모두 inv_id 와 재무 수치만 읽고, 연도·지표 배열이 없으면 섹션을 그리지 않습니다. */
  var FIN_METRICS = ['매출액', '영업이익', '당기순이익', '자산', '부채', '자본'];
  /* 원자료 단위 → 억원 환산 제수: 1억 = 1십억×0.1 = 1억×1 = 100백만 = 100,000천원 = 100,000,000원 */
  var FIN_DIVS = [[/십억/, 0.1], [/억/, 1], [/백만/, 100], [/천\s*원/, 100000], [/원/, 100000000]];
  function finDiv(unit) {
    var u = String(unit || '').replace(/\s+/g, '');
    if (!u) return 0;
    for (var i = 0; i < FIN_DIVS.length; i++) if (FIN_DIVS[i][0].test(u)) return FIN_DIVS[i][1];
    return 0;
  }
  function finNum(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    return isNaN(n) ? null : n;
  }
  /** 억원 환산 표기 — 1,234.5 / -593.8 / (단위 미확인 시) 원자료 값 그대로 */
  function finTxt(v, unit) {
    if (v === null || v === undefined) return null;
    var d = finDiv(unit);
    if (!d) return Math.round(v).toLocaleString('ko-KR');
    var n = v / d, a = Math.abs(n);
    var s = a.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return (n < 0 ? '-' : '') + s;
  }
  /** 행의 5개년 재무 — Apps Script 응답 우선, 없으면 정적 사본. 한 번만 계산해 붙여 둡니다. */
  function finInfo(r) {
    if (!r) return null;
    if (r._fin !== undefined) return r._fin;
    var src = r.fin_src || r.finSrc || '', asof = r.fin_asof || r.finAsof || '';
    var unit = r.fin_unit || r.finUnit || '', raw = r.fin_json || r.finJson || r.fin || '';
    var from = raw ? 'api' : '';
    if (!raw && r.id && window.NAI_INV_FIN) {
      var fb = window.NAI_INV_FIN[r.id];
      if (fb) {
        raw = fb.json || fb.fin_json || '';
        src = src || fb.src || '';
        asof = asof || fb.asof || '';
        unit = unit || fb.unit || '';
        from = 'static';
      }
    }
    var obj = raw;
    if (typeof obj === 'string') { try { obj = JSON.parse(obj); } catch (e0) { obj = null; } }
    var out = null;
    if (obj && typeof obj === 'object' && obj.years && obj.years.length) {
      var years = obj.years.map(function (y) { return String(y); });
      var series = {}, any = false;
      FIN_METRICS.forEach(function (m) {
        var arr = (obj[m] && obj[m].length) ? obj[m] : [];
        series[m] = years.map(function (_, i) { return finNum(arr[i]); });
        if (!any && series[m].some(function (v) { return v !== null; })) any = true;
      });
      if (any) out = { years: years, series: series, src: src, asof: asof, unit: unit, from: from };
    }
    try { r._fin = out; } catch (e1) { /* noop */ }
    return out;
  }
  /** 카드용 📊 재무 배지 — 재무 데이터가 있는 기업에만 */
  function finBadge(r) {
    if (!finInfo(r)) return '';
    return '<span class="pr-fin" title="5개년 재무현황 있음 — 🔎 상세에서 확인">📊 재무</span>';
  }
  /** 상세 패널용 재무 표 (연도별 매출액·영업이익·당기순이익·자산·부채·자본) */
  function finSectionHtml(r) {
    var f = finInfo(r);
    if (!f) return '';
    var unitTxt = f.unit || '';
    var div = finDiv(unitTxt);
    var note = [];
    if (f.asof) note.push(esc(f.asof) + ' 기준');
    note.push(div ? '단위 억원' : (unitTxt ? '단위 ' + esc(unitTxt) : '단위 미확인'));
    if (f.src) note.push('출처 ' + esc(f.src));

    var last = f.years.length - 1;
    var head = '<tr><th scope="col">구분</th>' + f.years.map(function (y, i) {
      return '<th scope="col"' + (i === last ? ' class="is-latest"' : '') + '>' + esc(y) + '</th>';
    }).join('') + '</tr>';
    var body = '';
    FIN_METRICS.forEach(function (m) {
      var arr = f.series[m] || [];
      if (!arr.some(function (v) { return v !== null; })) return;
      body += '<tr><th scope="row">' + esc(m) + '</th>' + arr.map(function (v, i) {
        var cls = [];
        if (i === last) cls.push('is-latest');
        if (v !== null && v < 0) cls.push('neg');
        var t = finTxt(v, f.unit);
        return '<td class="num' + (cls.length ? ' ' + cls.join(' ') : '') + '">' +
          (t === null ? '<span class="fin-na">—</span>' : t) + '</td>';
      }).join('') + '</tr>';
    });
    if (!body) return '';
    return '<div class="dc-sec dc-fin"><h4>📊 재무현황 (5개년)' +
      '<span class="dc-fin-note">' + note.join(' · ') + '</span></h4>' +
      '<div class="fin-wrap"><table class="fin-table" aria-label="' + esc(r.company || '') + ' 5개년 재무현황">' +
      '<thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      (div ? '<div class="dc-fin-src">원자료 단위 ' + esc(unitTxt) + ' → 억원 환산' +
        (f.from === 'static' ? ' · investors 시트 반영분' : '') + '</div>'
        : '<div class="dc-fin-src">원자료 단위를 알 수 없어 값을 그대로 표시했습니다.</div>') +
      '</div>';
  }

  /* ─────────────── 🏢 사옥 이벤트 (si_watch · 관리자 전용) ─────────────── */
  /** 회사명 비교 키 — (주)·그룹·홀딩스 표기와 공백·기호를 제거 */
  function normCo_(s) {
    return String(s || '').replace(/\(주\)|㈜|주식회사|그룹|홀딩스/g, '').replace(/[^0-9A-Za-z가-힣]/g, '').toLowerCase();
  }

  /** si_watch 는 관리자 로그인일 때만 서버에서 받습니다(비관리자는 요청 자체를 하지 않음). */
  function loadSiWatch_() {
    state.siWatch = {};
    if (state.role !== 'admin') { renderSiEventSel_(); return Promise.resolve(); }
    var base = CFG.SYNC_URL;
    if (!base) return Promise.resolve();
    var url = base + (base.indexOf('?') < 0 ? '?' : '&') + 'type=si_watch&token=' + encodeURIComponent(getToken());
    return fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      var map = {};
      if (j && j.ok === true && (j.items || []).length) {
        j.items.forEach(function (x) { var k = normCo_(x.company); if (k) map[k] = x; });
      }
      state.siWatch = map;
      renderSiEventSel_();
    }).catch(function () { state.siWatch = {}; renderSiEventSel_(); });
  }

  function siInfo(r) {
    if (!state.siWatch || !r) return null;
    var k = normCo_(r.company);
    return k ? (state.siWatch[k] || null) : null;
  }

  /** 이벤트 연도 집합 — event_year('2027·2031') + 펀드/임차 만기 연도 */
  function siYears(si) {
    var set = {};
    String((si && si.event_year) || '').split(/[^0-9]/).forEach(function (y) { if (y && y.length === 4) set[y] = 1; });
    [si && si.fund_maturity, si && si.lease_maturity].forEach(function (v) {
      var m = String(v || '').match(/(19|20)\d{2}/);
      if (m) set[m[0]] = 1;
    });
    return Object.keys(set).sort();
  }

  function renderSiEventSel_() {
    var sel = $('#poolSiEvent');
    if (!sel) return;
    var show = state.role === 'admin' && state.mode === 'si';
    sel.classList.toggle('hidden', !show);
    if (!show) return;
    var years = {}, n = 0;
    Object.keys(state.siWatch || {}).forEach(function (k) {
      var si = state.siWatch[k];
      n++;
      siYears(si).forEach(function (y) { years[y] = 1; });
    });
    var h = '<option value="ALL">🏢 사옥 이벤트 전체 (' + n + ')</option>' +
      '<option value="EVENT">사옥 이벤트 있는 기업만</option>';
    Object.keys(years).sort().forEach(function (y) { h += '<option value="' + y + '">' + y + '년 만기·이벤트</option>'; });
    sel.innerHTML = h;
    if (state.siEvent !== 'ALL' && state.siEvent !== 'EVENT' && !years[state.siEvent]) state.siEvent = 'ALL';
    sel.value = state.siEvent;
  }

  /** 카드 배지 — 관리자에게만 표시 */
  function siBadge(r) {
    if (state.role !== 'admin') return '';
    var si = siInfo(r);
    if (!si) return '';
    var yrs = siYears(si);
    var g = String(si.grade || '').trim();
    return '<span class="pr-siox" title="사옥 이벤트 · ' + esc(si.asset || '') + '">' +
      '🏢 사옥 이벤트' + (g ? ' ' + esc(g) : '') + (yrs.length ? ' · ' + esc(yrs.join('/')) : '') + '</span>';
  }

  /** 상세 패널 — 만기·구조·트리거 */
  function siSectionHtml(r) {
    if (state.role !== 'admin') return '';
    var si = siInfo(r);
    if (!si) return '';
    var kv = [
      ['등급', si.grade], ['자산', si.asset], ['소재지', si.location],
      ['연면적', (si.gfa_pyeong ? si.gfa_pyeong + '평' : '') + (si.gfa_sqm ? (si.gfa_pyeong ? ' · ' : '') + si.gfa_sqm + '㎡' : '')],
      ['보유 구조', si.structure], ['운용사', si.manager], ['지분·투자', si.stake_amount],
      ['취득·매각', si.acq_disposal], ['펀드 만기', si.fund_maturity], ['임차 만기', si.lease_maturity],
      ['본사', si.hq], ['동향', si.trend], ['가능성', si.probability], ['이벤트 연도', si.event_year],
      ['NAI 포인트', si.nai_point], ['확신도', si.confidence]
    ].filter(function (x) { return String(x[1] || '').trim(); });
    return '<div class="dc-sec dc-si"><h4>🏢 사옥 이벤트 <span class="dc-si-lock">관리자 전용</span></h4>' +
      '<div class="dc-kv">' + kv.map(function (x) {
        return '<span><b>' + esc(x[0]) + '</b>' + esc(x[1]) + '</span>';
      }).join('') + '</div>' +
      (si.source ? '<div class="dc-fin-src">출처 ' + esc(si.source) + (si.updated_at ? ' · ' + esc(si.updated_at) : '') + '</div>' : '') +
      '</div>';
  }

  /* ─────────────── 불러오기 ─────────────── */
  function load(force) {
    if (state.busy) return Promise.resolve();
    if (!getToken()) { renderNotReady(); return Promise.resolve(); }
    /* 💼 투자자 Pool 은 사용 제한 전용 — 일반 접속자(외부) 세션에서는 서버에 요청하지 않습니다 */
    if (window.naiMap && window.naiMap.canSeePool && !window.naiMap.canSeePool()) {
      state.loaded = false; state.rows = []; state.sel = {};
      try { localStorage.removeItem(CACHE_KEY); } catch (eX) { /* noop */ }
      renderNotReady('투자자 Pool은 사용 제한 화면입니다.');
      return Promise.resolve();
    }
    if (state.loaded && !force) return Promise.resolve();
    state.busy = true;
    $('#poolMeta').textContent = '불러오는 중…';
    return api().then(function (j) {
      state.busy = false;
      if (!j || j.ok !== true) {
        if (j && j.error === 'unauthorized') renderNotReady('접속코드가 필요합니다. 상단 🔑 로 접속코드를 입력하세요.');
        else renderNotReady('불러오지 못했습니다' + (j && j.error ? ' (' + j.error + ')' : ''));
        return;
      }
      state.role = normRole_(j.role);
      /* 물류TF · 물류TFT — 화주 풀만 사용 */
      if (state.role === 'logi' || state.role === 'logistics_tft' || isLogiTft_()) { try { setMode('ship'); } catch (e0) { /* noop */ } }
      state.rows = (j.investors || []).map(function (r) {
        var o = Object.assign({}, r);
        o.kind = normKind(o.kind);
        return o;
      });
      state.loaded = true;
      window.NAI_POOL_ROWS = state.rows;   /* 🗒 CRM 모듈이 카드 정보를 찾을 수 있게 노출 */
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), rows: state.rows })); } catch (e) { /* noop */ }
      applyRole();
      renderChips();
      render();
      loadSiWatch_().then(render);
    }).catch(function (e) {
      state.busy = false;
      renderNotReady('오프라인/연결 오류 — ' + (e && e.message ? e.message : '네트워크 오류'));
    });
  }

  function renderNotReady(msg) {
    $('#poolMeta').textContent = '데이터 없음';
    $('#poolList').innerHTML = '<div class="pool-empty">' + esc(msg || '투자자·화주 데이터를 불러올 수 없습니다.') + '</div>';
    $('#poolResultCount').textContent = '0건';
    $('#composeHint').textContent = '선택 0건';
  }

  function applyRole() {
    var badge = $('#poolRole');
    var ext = isExternal();
    if (badge) {
      /* 투자자 Pool 자체가 열리지 않는 화면(일반 접속자·👁️ 공개 미리보기)에서는 역할 칩도 감춥니다 */
      var poolOpen = (window.naiMap && window.naiMap.canSeePool) ? window.naiMap.canSeePool() : true;
      badge.classList.toggle('hidden', !poolOpen);
      badge.className = 'role-chip' + ((state.role === 'internal' || state.role === 'logi' || state.role === 'person' || state.role === 'logistics_tft') ? ' is-internal' : ((ext || state.role === 'guest') ? ' is-external' : ''));
      badge.textContent = state.role === 'admin' ? '관리자'
        : (state.role === 'internal' ? '사용 제한 · 전화번호 비공개'
          : (state.role === 'logistics_tft' || isLogiTft_() ? '물류TFT · 화주사 리스트(연락처 비공개)'
            : (state.role === 'logi' ? '사용 제한(물류TF) · 화주만'
              : (state.role === 'person' ? '사용 제한(범위) · 본인 등록 컨택트만'
                : (state.role === 'guest' ? '사용 제한(초대)' : '일반 방문자 · 연락처 비공개')))));
    }
    var add = $('#poolAddBtn');
    if (add) add.classList.toggle('hidden', !canEdit());
    syncAddLabel();
    var compose = $('#poolCompose');
    if (compose) compose.classList.toggle('hidden', ext);
    var oe = $('#poolOnlyEmail');
    if (oe && oe.parentNode) oe.parentNode.classList.toggle('hidden', ext);
    var hint = $('#poolCompose');
    if (hint) hint.setAttribute('aria-hidden', String(ext));
    syncSubTabs();
  }

  /** 접속코드를 바꾸거나 외부 세션이 시작되면 앱 게이트 권한을 풀 화면에 맞춥니다.
   *  권한이 바뀌면 이전 권한으로 받아 둔 목록을 버리고 새 권한으로 다시 받아옵니다.
   *  (관리자 → 내부용/외부로 내려갈 때 가려야 할 전화번호·연락처가 화면에 남지 않도록) */
  function syncRoleFromApp() {
    try {
      var r = window.naiMap && window.naiMap.state && window.naiMap.state.role;
      if (!r) return;
      var norm = normRole_(r);
      if (norm !== state.role) {
        state.role = norm;
        state.loaded = false;
        state.rows = [];
        state.sel = {};
        state.siWatch = {};
        state.siEvent = 'ALL';
        try { localStorage.removeItem(CACHE_KEY); } catch (e0) { /* noop */ }
        applyRole();
        renderChips();
        render();
        /* 2026-12-09 — 권한이 바뀌어도 풀 목록은 **풀 화면을 열 때** 받습니다.
           홈 진입(로그인) 때 이 2,982행 호출이 아티클 호출과 겹져 아티클 타임아웃을 만들었습니다. */
        if (getToken() && document.body.classList.contains('view-pool')) load(true);
      }
    } catch (e) { /* noop */ }
  }
  window.NAI_POOL_ROLE_SYNC = function () { syncRoleFromApp(); };
  /** 접속(로그인) 직후: 권한이 같아도 지금 세션의 권한으로 풀 목록을 다시 받아옵니다.
   *  2026-12-09 — 목록(2,982행·56~72초)을 접속 즉시 받지 않고 **풀 화면을 열 때** 받습니다.
   *  홈 진입 때 이 호출과 아티클 호출이 겹쳐 『오늘 아티클』이 30초 타임아웃으로 실패했습니다.
   *  권한이 바뀌었을 때 예전 권한 목록을 쓰지 않는 원칙은 그대로 — 행을 먼저 비웁니다. */
  window.NAI_POOL_FORCE_RELOAD = function () {
    state.loaded = false;
    state.rows = [];
    state.sel = {};
    state.siWatch = {};
    state.siEvent = 'ALL';
    try { localStorage.removeItem(CACHE_KEY); } catch (e0) { /* noop */ }
    state.role = normRole_((window.naiMap && window.naiMap.state && window.naiMap.state.role) || state.role);
    applyRole();
    renderChips();
    render();
    if (!getToken()) return;
    /* 풀 화면을 보고 있을 때만 바로 받습니다 — 그 밖에는 showView('pool') 의 load() 가 이어받습니다 */
    if (document.body.classList.contains('view-pool')) load(true);
  };

  /* ─────────────── 필터 ─────────────── */
  function modeRows() {
    return state.rows.filter(inMode);
  }
  function countByKind(k) {
    if (k === 'all') return modeRows().length;
    return state.rows.filter(function (r) { return r.kind === k; }).length;
  }
  /** 카테고리별 건수 — 지금 서브탭(모드) 범위 안에서 */
  function countByCat(c) {
    if (c === 'all') return modeRows().length;
    return state.rows.filter(function (r) { return catOf(r) === c; }).length;
  }
  function countCompanyCat(c) {
    var set = {};
    state.rows.forEach(function (r) { if (catOf(r) === c && r.company) set[r.company] = 1; });
    return Object.keys(set).length;
  }
  function countCompany(kind) {
    var set = {};
    state.rows.forEach(function (r) { if (r.kind === kind && r.company) set[r.company] = 1; });
    return Object.keys(set).length;
  }

  function regionsFor(kind) {
    var set = {}, list = [];
    state.rows.forEach(function (r) {
      if (!inMode(r)) return;
      if (!inKind(r, kind)) return;
      if (r.region) set[r.region] = 1;
    });
    REGION_ORDER.forEach(function (x) { if (set[x]) { list.push(x); delete set[x]; } });
    Object.keys(set).sort().forEach(function (x) { list.push(x); });
    return list;
  }

  function countRegion(region) {
    return state.rows.filter(function (r) {
      if (!inMode(r)) return false;
      if (!inKind(r, state.kind)) return false;
      return region === 'ALL' ? true : r.region === region;
    }).length;
  }

  function countStrat(s) {
    return state.rows.filter(function (r) {
      if (!inMode(r)) return false;
      if (!inKind(r, state.kind)) return false;
      return fiData(r).tags.indexOf(s) >= 0;
    }).length;
  }

  /* ═══════════ 🧭 판정 근거 — investors_evidence.js (2026-12-16) ═══════════
     투자자 1건마다 "왜 이 후보인가 / 왜 아닌가"를 근거·기준시점과 함께 보여 줍니다.
     데이터가 없는 투자자는 아무것도 그리지 않습니다(기존 화면 그대로). */
  var EV_DEAL = 'jongno-place';     /* 지금 판정 데이터가 있는 딜 */
  function ev_() { return window.NAI_INV_EVIDENCE || null; }
  function tierInfo_(r) {
    var E = ev_();
    if (!E || !E.tierOf || !r || !r.id) return null;
    /* 판정·사유는 사내 판단값 — 사내(관리자·CM팀·물류TF)에게만 보입니다 */
    if (!isSa_()) return null;
    try { return E.tierOf(EV_DEAL, r.id); } catch (e) { return null; }
  }
  function tierOfRow_(r) { var t = tierInfo_(r); return t ? t.t : ''; }
  function tierRank_(r) {
    var t = tierOfRow_(r);
    return t === '1차' ? 0 : t === '2차' ? 1 : (t === '제외' ? 3 : 2);
  }
  function tierCls_(t) { return t === '1차' ? 't-1' : (t === '제외' ? 't-x' : 't-2'); }
  function tierBadge_(r) {
    var t = tierInfo_(r);
    if (!t) return '';
    return '<span class="pr-tier ' + tierCls_(t.t) + '" title="' + esc(t.t + ' — ' + (t.r || '') + ' (' + (t.s || '') + ' ' + (t.a || '') + ')') + '">'
      + '🧭 ' + esc(t.t) + '</span>';
  }
  /** 카드에 붙는 근거 배지 — 여력·연락 신선도·이력 */
  function evBadges_(r) {
    var E = ev_();
    if (!E || !E.flags || !r) return '';
    var f = [];
    try { f = E.flags(r.id) || []; } catch (e) { return ''; }
    if (!f.length) return '';
    return '<span class="pr-ev">' + f.map(function (x) {
      var cls = x.warn ? (x.k === 'cap' ? 'na' : 'warn') : (x.k === 'cap' ? 'ok' : '');
      return '<span class="pr-ev-i ' + cls + '">' + esc(x.t) + '</span>';
    }).join('') + '</span>';
  }
  function countTier_(t) {
    return state.rows.filter(function (r) {
      if (!inMode(r)) return false;
      var v = tierOfRow_(r);
      return t === 'ALL' ? true : v === t;
    }).length;
  }
  /* 이 회사(그룹)의 판정 — 같은 회사 여러 행이면 첫 값 */
  function groupTier_(g) {
    var ids = (g && g.rows) || [];
    for (var i = 0; i < ids.length; i++) { var t = tierInfo_(ids[i]); if (t) return t; }
    return null;
  }

  /** 상세 패널 — 판정 근거·성향·이력·여력·신선도 + 채움 규칙 5개 블록 */
  function evSectionHtml(r) {
    var E = ev_();
    if (!E || !r || !r.id) return '';
    if (!E.get) return '';
    if (!isSa_()) return '';      /* 판정·근거는 사내 전용 (외부 회원에게는 그리지 않음) */
    var rec = null, t = null;
    try { rec = E.get(r.id); t = E.tierOf(EV_DEAL, r.id); } catch (e) { return ''; }
    if (!rec && !t) return '';
    var h = '';
    /* ① 판정 */
    if (t) {
      h += '<div class="dc-sec"><h4>🧭 판정 — ' + esc((E.dealOf(EV_DEAL) || {}).label || '이 딜') +
        ' <span class="pr-tier ' + tierCls_(t.t) + '">' + esc(t.t) + '</span></h4>';
      h += '<div class="dc-text">' + esc(t.r || '사유 미기재') + '</div>';
      h += '<dl class="ev-kv"><dt>근거</dt><dd>' + esc(t.s || '—') + ' <span class="ev-tag g-확인">확인</span></dd>' +
        '<dt>기준시점</dt><dd>' + esc(t.a || '—') + '</dd>' +
        (t.tags ? '<dt>갈래 태그</dt><dd>' + t.tags.split('').map(function (c) { return c.trim() ? '<span class="ev-tag">' + esc(c) + '</span>' : ''; }).join('') + '</dd>' : '') +
        '</dl></div>';
    }
    /* ② 성향 */
    if (rec && rec.profile) {
      var tg = (rec.profile.tags || []).join(' ');
      h += '<div class="dc-sec"><h4>📈 성향</h4><dl class="ev-kv">' +
        '<dt>유형</dt><dd>' + esc(rec.profile.kind || '미확인') + '</dd>' +
        '<dt>태그</dt><dd>' + esc(tg || '—') + '</dd>' +
        '<dt>근거</dt><dd>' + esc(rec.profile.src || '—') + ' · ' + esc(rec.profile.asof || '') + '</dd>' +
        '<dt>규모대·전략</dt><dd>미확인 — 공시·보도로 확인된 것만 채움</dd>' +
        '</dl></div>';
    }
    /* ③ 이력 */
    if (rec && rec.track && rec.track.length) {
      h += '<div class="dc-sec"><h4>🧾 이력 <span class="pr-cnt">' + rec.track.length + '건</span></h4>' +
        '<table class="ev-tbl"><thead><tr><th>연도</th><th>물건</th><th>결과</th><th>출처</th></tr></thead><tbody>' +
        rec.track.map(function (x) {
          return '<tr><td>' + esc(x.y) + '</td><td>' + esc(x.asset) + '</td><td class="' +
            (String(x.result).indexOf('포기') >= 0 ? 'no' : 'ok') + '">' + esc(x.result) + '</td><td>' + esc(x.src) +
            ' <span class="ev-tag g-' + esc(x.grade || '미확인') + '">' + esc(x.grade || '미확인') + '</span></td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    /* ④ 투자 여력·현황 */
    if (rec) {
      var cap = rec.cap || {};
      var stale = 0;
      try { stale = E.staleDays ? E.staleDays(r.id) : 0; } catch (e2) { stale = 0; }
      h += '<div class="dc-sec"><h4>💰 투자 여력·현황</h4>' +
        (stale !== null && stale > 180 ? '<div class="ev-stale">갱신 ' + stale + '일 경과 — 다시 확인이 필요합니다</div>' : '') +
        '<dl class="ev-kv">' +
        '<dt>드라이파우더</dt><dd>' + (cap.fund ? esc(cap.fund) + ' <span class="ev-tag g-' + esc(cap.grade || '미확인') + '">' + esc(cap.grade || '미확인') + '</span>' : '<span class="ev-tag g-미확인">미확인</span>') + '</dd>' +
        '<dt>펀드 잔여</dt><dd><span class="ev-tag g-미확인">미확인</span> — 만기·소진율은 공시(리츠 투자보고서)로 채움</dd>' +
        '<dt>최근 클로징</dt><dd><span class="ev-tag g-미확인">미확인</span></dd>' +
        '<dt>매입 의사</dt><dd><span class="ev-tag g-미확인">미확인</span> — 영업 접촉으로만 갱신</dd>' +
        '<dt>갱신일</dt><dd>' + esc(rec.refresh || '—') + '</dd>' +
        '</dl></div>';
    }
    /* ⑤ 연락 신선도 */
    if (rec && rec.contact) {
      var c = rec.contact;
      var lvl = c.level === '장기' ? '장기 경과 — 퇴사·이직 위험' : (c.level === '주의' ? '2년 이상 경과 — 확인 필요' : '최근');
      h += '<div class="dc-sec"><h4>☎ 연락 신선도</h4><dl class="ev-kv">' +
        '<dt>명함 최신</dt><dd>' + esc(c.latest) + ' (' + Math.round((c.months || 0) / 12 * 10) / 10 + '년 전) <span class="ev-tag ' +
          (c.level === '최근' ? 'g-확인' : 'g-추정') + '">' + esc(lvl) + '</span></dd>' +
        '<dt>명함 수</dt><dd>' + (c.n || 0) + '명 · 리멤버 등록일 기준</dd>' +
        '</dl></div>';
    }
    /* ⑥ 채움 규칙 — 필드별로 어디서 채우는지 */
    var M = E.META;
    if (M && M.fieldDefs) {
      h += '<div class="dc-sec"><details class="ev-legend"><summary>📋 이 값들은 어디서 채우나 (필드·출처 규칙)</summary>' +
        '<table class="ev-tbl"><thead><tr><th>필드</th><th>범위</th><th>채우는 곳</th></tr></thead><tbody>' +
        M.fieldDefs.map(function (f) {
          var srcs = (f.fill || []).map(function (k) {
            var s = (M.sources || []).filter(function (x) { return x.k === k; })[0];
            return s ? s.label : k;
          }).join(' · ');
          return '<tr><td><b>' + esc(f.label) + '</b></td><td>' + esc(f.scope) + '</td><td>' + esc(srcs) +
            (f.note ? '<br><span style="color:#98a2b3">' + esc(f.note) + '</span>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></details></div>';
    }
    return h;
  }

  function renderChips() {
    var def = modeDef(state.mode);
    var kc = $('#poolKindChips');
    if (kc) {
      if (def.siRoles) {
        /* 2026-12-19 — 매수인 탭 SI 3분류 칩: 전체 SI / 🏨 Hotel Op.Co / ⚡ DC Op.Co / 🏢 임차사 투자자 (+ ❔ 분류 확인) */
        var siHtml = ['<span class="seg-label">SI 3분류</span>'];
        var allN = countSiClass('all');
        var allOn = state.kind === 'all';
        siHtml.push('<button type="button" class="chip kc-all ' + (allOn ? 'is-on' : 'is-off') + '" data-kind="all" aria-pressed="' + allOn + '" title="모든 SI 대상 (Hotel Op.Co · DC Op.Co · 임차사 투자자 · 분류 확인)">' +
          '<span>📋 전체 SI</span><span class="cnt">' + allN + '</span></button>');
        ['hotel', 'dc', 'tenant', 'check'].forEach(function (rk) {
          var n = countSiClass(rk);
          if (!n && rk === 'check') return;      /* 확인 필요 항목이 없으면 칩 숨김 */
          var d = siDef_(rk);
          var on = state.kind === rk;
          var ccls = rk === 'hotel' ? 'ht' : (rk === 'dc' ? 'dc' : (rk === 'tenant' ? 'office' : 'etc'));
          siHtml.push('<button type="button" class="chip kc-' + ccls + ' ' + (on ? 'is-on' : 'is-off') + '" data-kind="' + esc(rk) + '" aria-pressed="' + on + '" title="' + esc(d.desc) + '">' +
            '<span>' + d.icon + ' ' + esc(d.label) + '</span><span class="cnt">' + n + '</span></button>');
        });
        kc.innerHTML = siHtml.join('');
      } else {
        /* 2026-12-08 — 분류 칩을 kind 5종이 아니라 카테고리(14종)로. 이 서브탭에 있는 카테고리만 노출 */
        var catList = (def.cats || []).filter(function (c) { return countByCat(c) > 0 || c === state.kind; });
        kc.innerHTML = ['all'].concat(catList).map(function (k) {
          var x = (k === 'all') ? { icon: '📋', label: '전체' } : (CAT_MAP[k] || { icon: '🏷️', label: k });
          var n = (k === 'all') ? countByCat('all') : countByCat(k);
          var on = state.kind === k;
          return '<button type="button" class="chip ' + (on ? 'is-on' : 'is-off') + ' kc-' + (k === 'all' ? 'all' : (CAT_MAP[k] ? String(CAT_MAP[k].cls).replace(/^k-/, '') : 'etc')) + '" data-kind="' + esc(k) + '" aria-pressed="' + on + '">' +
            '<span>' + x.icon + ' ' + esc(x.label) + '</span><span class="cnt">' + n + '</span></button>';
        }).join('');
      }
    }

    var sc = $('#poolStratChips');
    if (sc) {
      if (state.mode === 'fi') {
        var html = ['<span class="seg-label">전략</span>'];
        var allOn = state.strat === 'ALL';
        html.push('<button type="button" class="chip s-all ' + (allOn ? 'is-on' : 'is-off') + '" data-strat="ALL" aria-pressed="' + allOn + '">' +
          '<span>전체 전략</span><span class="cnt">' + countRegion('ALL') + '</span></button>');
        STRATS.forEach(function (s) {
          var n = countStrat(s);
          if (!n && s !== '미확인') return;
          var on = state.strat === s;
          html.push('<button type="button" class="chip s-' + STRAT_CLS[s] + ' ' + (on ? 'is-on' : 'is-off') + '" data-strat="' + esc(s) + '" aria-pressed="' + on + '">' +
            '<span>' + esc(s) + '</span><span class="cnt">' + n + '</span></button>');
        });
        sc.innerHTML = html.join('');
      } else {
        sc.innerHTML = '';
      }
    }

    var tc = $('#poolTierChips');
    if (tc) {
      var n1 = countTier_('1차'), n2 = countTier_('2차'), nx = countTier_('제외'), nAll = countTier_('ALL');
      if (!ev_() || (!n1 && !n2 && !nx)) { tc.innerHTML = ''; tc.classList.add('hidden'); }
      else {
        tc.classList.remove('hidden');
        var th = ['<span class="seg-label">🧭 판정</span>'];
        var tdefs = [['ALL', '판정 전체', nAll, ''], ['1차', '1차', n1, 'tier-1'], ['2차', '2차', n2, 'tier-2'], ['제외', '제외', nx, 'tier-x']];
        tdefs.forEach(function (x) {
          if (x[0] !== 'ALL' && !x[2]) return;
          var on = state.tier === x[0];
          th.push('<button type="button" class="chip ' + x[3] + ' ' + (on ? 'is-on' : 'is-off') + '" data-tier="' + esc(x[0]) + '" aria-pressed="' + on + '">' +
            '<span>' + esc(x[1]) + '</span><span class="cnt">' + x[2] + '</span></button>');
        });
        tc.innerHTML = th.join('');
      }
    }

    var rc = $('#poolRegionChips');
    if (!rc) return;
    var list = regionsFor(state.kind);
    var rhtml = ['<span class="seg-label">권역</span>',
      '<button type="button" class="chip ' + (state.region === 'ALL' ? 'is-on' : 'is-off') + '" data-region="ALL" aria-pressed="' + (state.region === 'ALL') + '">' +
      '<span>권역 전체</span><span class="cnt">' + countRegion('ALL') + '</span></button>'];
    list.forEach(function (r) {
      var n = countRegion(r);
      var on = state.region === r;
      rhtml.push('<button type="button" class="chip ' + (on ? 'is-on' : 'is-off') + '" data-region="' + esc(r) + '" title="' + esc(REGION_NOTE[r] || '') + '" aria-pressed="' + on + '">' +
        '<span>' + esc(r) + '</span><span class="cnt">' + n + '</span></button>');
    });
    rc.innerHTML = rhtml.join('');
    renderOwnerSel();
    renderSiEventSel_();
  }

  /** NAI 담당자 필터 — 현재 탭의 담당자 목록 */
  function renderOwnerSel() {
    var sel = $('#poolOwnerSel');
    if (!sel) return;
    var counts = {};
    modeRows().forEach(function (r) {
      var o = String(r.owner || '').trim();
      var key = o || '__NONE__';
      counts[key] = (counts[key] || 0) + 1;
    });
    var keys = Object.keys(counts).filter(function (k) { return k !== '__NONE__'; })
      .sort(function (a, b) { return counts[b] - counts[a]; });
    var h = '<option value="ALL">담당자 전체 (' + modeRows().length + ')</option>';
    keys.forEach(function (k) { h += '<option value="' + esc(k) + '">' + esc(k) + ' (' + counts[k] + ')</option>'; });
    if (counts.__NONE__) h += '<option value="__NONE__">담당 미지정 (' + counts.__NONE__ + ')</option>';
    sel.innerHTML = h;
    if (state.owner && (state.owner === 'ALL' || counts[state.owner])) sel.value = state.owner;
    else { state.owner = 'ALL'; sel.value = 'ALL'; }
  }

  /* ─────────────── 📥 엑셀 다운로드 (현재 탭·필터 기준) ─────────────── */
  function kindLabel(k) { var x = KIND_MAP[normKind(k)] || KIND_MAP.office; return x.label; }
  /** 카테고리 라벨 — 화면·엑셀 공통 (2026-12-08) */
  function catLabel(c) { var x = CAT_MAP[c]; return x ? x.label : String(c || '기타'); }
  function ymd() {
    var d = new Date();
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    return '' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate());
  }
  /* 컨택포인트(담당자·직함·이메일·전화)를 화면 카드와 **같은 규칙**으로 가립니다.
     🔒 2026-12-15 — 외부 회원은 내보내는 파일에서도 코드만 나갑니다(원문 없음). */
  function exportContactView(r) {
    var phone = String((r && r.phone) || '');
    if (isExternal() || (r && r.contact_private) || isLogiTft_()) {
      return { contact: '비공개', title: '', email: '', phone: '비공개' };
    }
    if (!isAdminUser()) {
      return {
        contact: (r && r.contact) ? maskPerson(r.contact) : '',
        title: (r && r.title) ? '담당자' : '',
        email: maskEmail(r && r.email),
        phone: phone ? maskPhone(phone) : ''
      };
    }
    if (state.role === 'internal' || state.role === 'logi' || !phone || phone === '비공개') phone = CONTACT_HINT;
    return {
      contact: (r && r.contact) || '', title: (r && r.title) || '',
      email: maskEmail(r && r.email), phone: phone
    };
  }

  /** 🏭 물류TFT — 원문 출처(메신저·명함 등)는 파일에도 남기지 않습니다 */
  function tftSrc_(v) { return isLogiTft_() ? '' : v; }
  /* 🧭 판정 내보내기 칸 — 데이터가 없는 탭은 빈 값 */
  function tierCell_(r) { var t = tierInfo_(r); return t ? t.t : ''; }
  function tierReason_(r) { var t = tierInfo_(r); return t ? t.r : ''; }
  function exportRows() {
    var rows = filtered();
    var mode = state.mode;
    var m = {
      si: {
        name: 'SI', head: ['분류', 'SI 구분', '권역', '회사·기관', '업종·섹터', '성격·역할', '담당자', '직함', '이메일', '전화', 'NAI 담당자', '사례·비고', '확장·수요', '금액(억)', '출처', '판정', '판정 사유'],
        map: function (r) { var c = exportContactView(r); var sk = siClassOf(r); return [catLabel(catOf(r)), sk ? siDef_(sk).label : '', r.region, r.company, r.industry, r.role, c.contact, c.title, c.email, c.phone, r.owner, r.case_info || r.notes, r.expansion, r.amount, tftSrc_(r.source), tierCell_(r), tierReason_(r)]; }
      },
      ship: {
        name: '물류화주', head: ['분류', '권역', '화주사', '업종', '담당자', '직함', '이메일', '전화', 'NAI 담당자', '온도대', '확인 센터수', '확장·수요 권역', '비고', '출처', '판정', '판정 사유'],
        map: function (r) { var c = exportContactView(r); return [catLabel(catOf(r)), r.region, r.company, r.industry, c.contact, c.title, c.email, c.phone, r.owner, r.temp, r.centers, r.expansion, r.notes, tftSrc_(r.source), tierCell_(r), tierReason_(r)]; }
      },
      fi: {
        name: 'FI풀', head: ['분류', '권역', '운용사·기관', '전략·업종', '성격·역할', '담당자', '직함', '이메일', '전화', 'NAI 담당자', '펀드·전략 상세', '금액(억)', '연도', '출처', '비고', '판정', '판정 사유'],
        map: function (r) { var c = exportContactView(r); return [catLabel(catOf(r)), r.region, r.company, r.industry, r.role, c.contact, c.title, c.email, c.phone, r.owner, r.case_info, r.amount, r.year, tftSrc_(r.source), r.notes, tierCell_(r), tierReason_(r)]; }
      },
      partner: {
        name: '파트너', head: ['분류', '회사·기관', '직함·부서', '담당자', '이메일', '전화', 'NAI 담당자', '비고', '분류근거', '출처'],
        map: function (r) { var c = exportContactView(r); return [catLabel(catOf(r)), r.company, r.role, c.contact, c.title || r.title, c.email, c.phone, r.owner, r.notes, r.category_basis || '', tftSrc_(r.source)]; }
      }
    }[mode] || null;
    if (!m) return null;
    return { name: m.name, head: m.head, body: rows.map(m.map), count: rows.length };
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v).replace(/"/g, '""');
    return /[",\n]/.test(s) ? '"' + s + '"' : s;
  }

  function downloadXlsx() {
    var d = exportRows();
    if (!d) return;
    if (!d.count) { toast('다운로드할 항목이 없습니다. 필터를 조정해 보세요.', true); return; }
    var base = 'NAI_' + d.name + '_' + ymd();
    var note = isExternal() ? '외부 공개본(연락처 비공개)'
      : (state.role === 'internal' || state.role === 'logi') ? '사용 제한(전화번호 비공개)'
        : state.role === 'person' ? '담당자용(본인 등록분 외 비공개)'
          : state.role === 'guest' ? '초대 열람용(등록자 외 비공개)' : '관리자용';
    if (window.XLSX && window.XLSX.utils) {
      try {
        var aoa = [d.head].concat(d.body);
        var ws = window.XLSX.utils.aoa_to_sheet(aoa);
        ws['!cols'] = d.head.map(function (h) { return { wch: Math.max(10, Math.min(46, String(h).length * 2 + 8)) }; });
        var wb = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(wb, ws, d.name.slice(0, 28));
        window.XLSX.writeFile(wb, base + '.xlsx');
        toast(d.count + '건을 엑셀(.xlsx)로 내려받았습니다 · ' + note);
        return;
      } catch (e) { /* 아래 CSV 대체로 */ }
    }
    var lines = [d.head.map(csvCell).join(',')].concat(d.body.map(function (r) { return r.map(csvCell).join(','); }));
    var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = base + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
    toast(d.count + '건을 CSV(엑셀 호환)로 내려받았습니다 · ' + note);
  }

  function haystack(r) {
    var siLbl = '';
    try { var sk = siClassOf(r); if (sk) { var sd = siDef_(sk); siLbl = sd.label + ' ' + sd.desc; } } catch (eH) { /* noop */ }
    return [r.company, r.industry, r.role, r.case_info, r.contact, r.title, r.email, r.phone,
      r.region, r.notes, r.expansion, r.temp, r.source, r.year, r.amount, r.owner,
      catOf(r), r.category_basis, siLbl]
      .concat(isFiKind(r.kind) ? fiData(r).tags : [])
      .join(' ').toLowerCase();
  }

  function filtered() {
    var q = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var out = state.rows.filter(function (r) {
      if (!inMode(r)) return false;
      if (!inKind(r, state.kind)) return false;
      if (state.region !== 'ALL' && r.region !== state.region) return false;
      if (state.onlyEmail && !r.email) return false;
      if (state.finOnly && !finInfo(r)) return false;
      if (state.mode === 'si' && state.role === 'admin' && state.siEvent !== 'ALL') {
        var si = siInfo(r);
        if (!si) return false;
        if (state.siEvent === 'EVENT') { if (!siYears(si).length) return false; }
        else if (siYears(si).indexOf(state.siEvent) < 0) return false;
      }
      if (state.owner && state.owner !== 'ALL') {
        var ow = String(r.owner || '').trim();
        if (state.owner === '__NONE__') { if (ow) return false; }
        else if (ow !== state.owner) return false;
      }
      if (state.mode === 'fi') {
        var d = fiData(r);
        if (state.fundOnly && !d.funds.length) return false;
        if (state.strat !== 'ALL' && d.tags.indexOf(state.strat) < 0) return false;
      }
      /* 🧭 판정 — 전체는 '제외'를 숨기고, 1차/2차/제외 칩은 그 값만 */
      if (ev_()) {
        var tv = tierOfRow_(r);
        if (state.tier === 'ALL') { if (tv === '제외') return false; }
        else if (tv !== state.tier) return false;
      }
      if (q.length) {
        var hay = haystack(r);
        for (var i = 0; i < q.length; i++) if (hay.indexOf(q[i]) === -1) return false;
      }
      return true;
    });
    /* 🧭 판정이 있는 탭은 1차 → 2차 → 미판정 순으로 정렬(같은 회사는 붙여서) */
    if (ev_() && out.some && out.some(function (x) { return !!tierOfRow_(x); })) {
      out.sort(function (a, b) {
        var d0 = tierRank_(a) - tierRank_(b);
        if (d0) return d0;
        return String(a.company || '').localeCompare(String(b.company || ''), 'ko');
      });
    }
    return out;
  }

  /* ─────────────── 목록 ─────────────── */
  function subLine(r) {
    if (catOf(r) === '물류 화주/임차') {
      return [r.temp ? '온도 ' + r.temp : '', r.centers ? '확인 센터 ' + r.centers + '곳' : '',
        r.expansion ? '확장 ' + r.expansion : ''].filter(Boolean).join(' · ');
    }
    return [r.expansion ? '확장·수요: ' + r.expansion : '', r.notes || ''].filter(Boolean).join(' · ');
  }

  function ownerBadge(r) {
    var o = String((r && r.owner) || '').trim();
    if (!o) return '<span class="pr-owner none" title="NAI 담당자 미지정">👤 담당 미지정</span>';
    return '<span class="pr-owner" title="NAI 담당자">👤 ' + esc(o) + '</span>';
  }

  function kindBadge(r) {
    var km = catDef(r);
    return '<span class="pr-kind ' + km.cls + '">' + km.icon + ' ' + esc(km.label) + '</span>';
  }

  function contactHtml(r) {
    if (isExternal()) {
      return '<div class="pr-contact pr-masked">🔒 담당자 연락처·이메일은 비공개입니다 <span class="pc-title">· 문의: ' + esc(platName()) + '</span></div>';
    }
    if (isLogiTft_()) {
      return '<div class="pr-contact pr-masked">' + esc(TFT_CONTACT_BLIND) + '</div>';
    }
    /* 다른 사람이 등록한 컨택트 포인트 — 서버가 값을 내려보내지 않습니다 */
    if (r && r.contact_private) {
      return '<div class="pr-contact pr-masked">🔒 다른 담당자가 등록한 컨택포인트입니다 — 등록자와 관리자만 볼 수 있습니다</div>';
    }
    /* 🔒 2026-12-15 — 외부 회원(사내 제외)에게는 담당자·이메일·전화를 코드로만 */
    if (!isSa_()) {
      var phone0 = String(r.phone || '');
      return '<div class="pr-contact pr-masked">' +
        (r.contact ? '<span class="pc-name">👤 ' + esc(maskPerson(r.contact)) + '</span>' : '<span class="pc-none">👤 담당자 미기재</span>') +
        (r.email ? '<span class="pc-mail pc-masked-mail" title="개인 이메일은 코드로만 표시됩니다">✉️ ' + esc(maskEmail(r.email)) + '</span>' : '') +
        (phone0 && phone0 !== '비공개' ? '<span class="pc-none">☎ ' + esc(maskPhone(phone0)) + '</span>' : '') +
        '<span class="pc-title">· 연결은 담당자에게 요청</span></div>';
    }
    var phone = String(r.phone || '');
    var phoneMasked = !phone || phone === '비공개';
    return '<div class="pr-contact">' +
      (r.contact ? '<span class="pc-name">👤 ' + esc(r.contact) + (r.title ? ' <span class="pc-title">' + esc(r.title) + '</span>' : '') + '</span>' : '') +
      (r.email ? (isAdminUser()
          ? '<a class="pc-mail" href="mailto:' + esc(r.email.split(',')[0].trim()) + '">✉️ ' + esc(r.email) + '</a>'
          : '<span class="pc-mail pc-masked-mail" title="개인 이메일은 담당자에게 문의해 주세요">✉️ ' + esc(maskEmail(r.email)) + '</span>')
        : '<span class="pc-none">이메일 없음</span>') +
      (phoneMasked ? '<span class="pc-none">☎ ' + esc(CONTACT_HINT) + '</span>'
        : '<a class="pc-tel" href="tel:' + esc(phone.replace(/[^0-9+]/g, '')) + '">☎ ' + esc(phone) + '</a>') +
      '</div>';
  }

  function crmInline(r) {
    if (!window.NAI_CRM) return '';
    if (window.NAI_CRM.visible && !window.NAI_CRM.visible()) return '';
    try { return window.NAI_CRM.inline(r, isFiKind(r.kind) ? 'FI' : (catOf(r) === '물류 화주/임차' ? '화주' : 'SI')); } catch (e) { return ''; }
  }

  function rowActions(r) {
    return '<div class="pr-actions">' +
      '<button type="button" class="mini-btn" data-open="' + esc(r.id) + '" title="상세 보기">🔎</button>' +
      (canEditRow(r) ? '<button type="button" class="mini-btn" data-edit="' + esc(r.id) + '" title="컨택포인트·NAI 담당자 수정">✏️</button>' : '') +
      (canDelete() ? '<button type="button" class="mini-btn danger" data-del="' + esc(r.id) + '">🗑</button>' : '') +
      '</div>';
  }

  /* ─────────────── 한 회사 = 여러 컨택포인트 (2026-11-28) ───────────────
     시트 구조는 '행 1개 = 컨택포인트 1개'입니다(같은 회사가 여러 행 — 예: 롯데건설 3행).
     목록에서는 같은 회사(정규화 이름 + 분류)의 행을 한 카드로 묶고,
     회사 정보(권역·업종·센터·NAI 담당자)는 값이 있는 행에서, 담당자·공개 여부는 행마다 그대로 보여 줍니다. */
  var CO_FIELDS = ['region', 'industry', 'role', 'temp', 'centers', 'expansion', 'case_info', 'amount', 'year', 'notes', 'owner'];

  function companyKeyOf(r) { return normCo_(r && r.company) + '|' + ((r && r.kind) || ''); }

  function groupRows(rows) {
    var map = {}, out = [];
    (rows || []).forEach(function (r) {
      var k = companyKeyOf(r);
      if (k === '|') return;
      var g = map[k];
      if (!g) {
        g = map[k] = {
          key: k, company: r.company || '', kind: r.kind, rows: [], first: r,
          region: '', industry: '', role: '', temp: '', centers: '', expansion: '',
          case_info: '', amount: '', year: '', notes: '', owner: ''
        };
        out.push(g);
      }
      g.rows.push(r);
      CO_FIELDS.forEach(function (f) { if (!g[f] && r[f]) g[f] = r[f]; });
    });
    out.forEach(function (g) {
      g.named = g.rows.filter(function (r) { return r.contact || r.email || r.phone; }).length;
      g.privateN = g.rows.filter(function (r) { return !!r.contact_private; }).length;
    });
    return out;
  }

  /** 그룹 안의 담당자 한 줄 — 이름·직책·이메일·전화 + 그 행의 수정/삭제 */
  function contactLine(r) {
    var on = !!state.sel[r.id];
    var priv = !!r.contact_private;
    var masked = isExternal() || priv || isLogiTft_();
    var phone = String(r.phone || '');
    var body;
    if (isExternal()) {
      body = '🔒 담당자 연락처·이메일은 비공개입니다 <span class="pc-title">· 문의: ' + esc(platName()) + '</span>';
    } else if (isLogiTft_()) {
      body = esc(TFT_CONTACT_BLIND);
    } else if (priv) {
      body = '🔒 다른 담당자가 등록한 컨택포인트입니다 — 등록자와 관리자만 볼 수 있습니다';
    } else if (!isSa_()) {
      /* 🔒 2026-12-15 — 외부 회원: 이름·직책·이메일·전화를 코드로 */
      var ph0 = String(r.phone || '');
      body = (r.contact
          ? '<span class="pc-name">👤 ' + esc(maskPerson(r.contact)) + '</span>'
          : '<span class="pc-none">👤 담당자 미기재</span>') +
        (r.email ? '<span class="pc-mail pc-masked-mail" title="개인 이메일은 코드로만 표시됩니다">✉️ ' + esc(maskEmail(r.email)) + '</span>' : '') +
        ((ph0 && ph0 !== '비공개') ? '<span class="pc-none">☎ ' + esc(maskPhone(ph0)) + '</span>' : '') +
        '<span class="pc-title">· 연결은 담당자에게 요청</span>';
    } else {
      body = (r.contact
          ? '<span class="pc-name">👤 ' + esc(r.contact) + (r.title ? ' <span class="pc-title">' + esc(r.title) + '</span>' : '') + '</span>'
          : '<span class="pc-none">👤 담당자 미기재</span>') +
        (r.email ? (isAdminUser()
            ? '<a class="pc-mail" href="mailto:' + esc(String(r.email).split(',')[0].trim()) + '">✉️ ' + esc(r.email) + '</a>'
            : '<span class="pc-mail pc-masked-mail" title="개인 이메일은 담당자에게 문의해 주세요">✉️ ' + esc(maskEmail(r.email)) + '</span>')
          : '<span class="pc-none">이메일 없음</span>') +
        ((!phone || phone === '비공개') ? '<span class="pc-none">☎ ' + esc(CONTACT_HINT) + '</span>'
          : '<a class="pc-tel" href="tel:' + esc(phone.replace(/[^0-9+]/g, '')) + '">☎ ' + esc(phone) + '</a>');
    }
    return '<div class="pr-crow' + (on ? ' is-sel' : '') + '" data-id="' + esc(r.id) + '">' +
      '<label class="pr-check"><input type="checkbox" data-check="' + esc(r.id) + '"' + (on ? ' checked' : '') + ' aria-label="' + esc(r.company) + ' 담당자 선택"></label>' +
      '<div class="pr-cbody">' +
        '<div class="pr-contact' + (masked ? ' pr-masked' : '') + '">' + body + '</div>' +
        crmInline(r) +
      '</div>' +
      rowActions(r) +
      '</div>';
  }

  /** 🤝 SI·화주 카드 — 한 회사 아래 담당자(컨택포인트) 여러 명 */
  function groupRowHtml(g) {
    var ids = g.rows.map(function (r) { return r.id; }).join(' ');
    var allOn = g.rows.length > 0 && g.rows.every(function (r) { return !!state.sel[r.id]; });
    var sub = subLine(g);
    var addBtn = canEditRow({ kind: g.kind })
      ? '<button type="button" class="mini-btn pr-addc" data-addc="' + esc(g.rows[0].id) + '" title="이 회사에 담당자(컨택포인트)를 추가합니다">＋ 담당자</button>'
      : '';
    /* 2026-12-19 — SI 모드는 카테고리 배지 대신 SI 3분류 배지(Hotel Op.Co / DC Op.Co / 임차사 투자자 / 분류 확인) */
    var topBadge = siMode() ? siRoleBadgeK(siClassOfGroup(g)) : kindBadge(g.first);
    return '<div class="pool-row pool-group' + (allOn ? ' is-sel' : '') + '" data-group="' + esc(g.key) + '" role="listitem">' +
      '<label class="pr-check pr-check-all" title="이 회사 담당자 모두 선택"><input type="checkbox" data-gids="' + esc(ids) + '"' + (allOn ? ' checked' : '') + ' aria-label="' + esc(g.company) + ' 담당자 전체 선택"></label>' +
      '<div class="pr-main">' +
        '<div class="pr-top">' + topBadge +
          '<span class="pr-region">' + esc(g.region || '-') + '</span>' +
          finBadge(g.first) +
          siBadge(g.first) +
          tierBadge_(g.first) +
          evBadges_(g.first) +
          (g.industry ? '<span class="pr-role">' + esc(g.industry) + '</span>' : '') +
          (g.year ? '<span class="pr-year">' + esc(g.year) + '</span>' : '') +
          (g.amount ? '<span class="pr-amount">' + esc(g.amount) + '억</span>' : '') +
          ownerBadge(g) +
          '<span class="pr-cnt" title="이 회사의 컨택포인트 수">👥 담당자 ' + g.named + '명' + (g.privateN ? ' · 🔒 ' + g.privateN : '') + '</span>' +
        '</div>' +
        '<div class="pr-name">' + esc(g.company) +
          (g.rows.length > 1 ? '<span class="pr-multi">컨택포인트 ' + g.rows.length + '개</span>' : '') + '</div>' +
        (g.case_info ? '<div class="pr-case">' + esc(g.case_info) + '</div>' : '') +
        (sub ? '<div class="pr-sub">' + esc(sub) + '</div>' : '') +
        '<div class="pr-contacts">' + g.rows.map(contactLine).join('') + '</div>' +
        (addBtn ? '<div class="pr-groupfoot">' + addBtn + '</div>' : '') +
      '</div>' +
      '</div>';
  }

  function fiRowHtmlTail(r) {
    return crmInline(r);
  }

  /** 🏦 FI 카드 — 펀드 메타데이터(전략·IRR·드라이파우더·지역·만기)를 한눈에 */
  function fiRowHtml(r) {
    var on = !!state.sel[r.id];
    var d = fiData(r);
    var tags = d.tags.map(function (t) {
      return '<span class="pr-strat s-' + (STRAT_CLS[t] || 'na') + '">' + esc(t) + '</span>';
    }).join('');

    var kv = [];
    var irr = briefIrr(d.note.irr || uniqJoin(d.funds.map(function (f) { return f.irr; }), 2));
    var dry = d.note.dryTotal || uniqJoin(d.funds.map(function (f) { return f.dry; }), 2);
    var dryLabel = '드라이파우더';
    if (!dry) {
      var remain = uniqJoin(d.funds.map(function (f) { return f.remain; }), 2);
      if (remain) { dry = remain; dryLabel = '잔여 약정'; }
    }
    var area = d.note.region || uniqJoin(d.funds.map(function (f) { return f.region; }), 2);
    var term = uniqJoin(d.funds.map(function (f) { return f.term; }), 2);
    if (irr) kv.push('<span class="fk fk-irr"><b>목표IRR</b>' + esc(irr) + '</span>');
    if (dry) kv.push('<span class="fk fk-dry"><b>' + dryLabel + '</b>' + esc(dry) + '</span>');
    if (area) kv.push('<span class="fk fk-area"><b>지역</b>' + esc(area) + '</span>');
    if (term) kv.push('<span class="fk fk-term"><b>만기</b>' + esc(term) + '</span>');

    var fundLine = '';
    var named = d.funds.filter(function (f) { return f.name; });
    if (named.length) {
      fundLine = '<div class="pr-funds">' + named.slice(0, 3).map(function (f) {
        return '<span class="pr-fund">📁 ' + esc(f.name) +
          (f.lp ? ' <span class="pr-lp">LP ' + esc(f.lp) + '</span>' : '') +
          (f.gp ? ' <span class="pr-lp">GP ' + esc(f.gp) + '</span>' : '') +
          (f.size ? ' <span class="pr-size">' + esc(f.size) + '</span>' : '') + '</span>';
      }).join('') + (named.length > 3 ? '<span class="pr-fund more">+ ' + (named.length - 3) + '개 펀드</span>' : '') + '</div>';
    } else if (d.funds.length) {
      fundLine = '<div class="pr-funds">' + d.funds.slice(0, 2).map(function (f) {
        return '<span class="pr-fund">📁 ' + esc(f.raw.slice(0, 90)) + '</span>';
      }).join('') + '</div>';
    } else {
      fundLine = '<div class="pr-sub">' + esc(r.case_info || '펀드 상세 정보 없음') + '</div>';
    }

    return '<div class="pool-row' + (on ? ' is-sel' : '') + ' fi-row" data-id="' + esc(r.id) + '" role="listitem">' +
      '<label class="pr-check"><input type="checkbox" data-check="' + esc(r.id) + '"' + (on ? ' checked' : '') + ' aria-label="' + esc(r.company) + ' 선택"></label>' +
      '<div class="pr-main">' +
        '<div class="pr-top">' + kindBadge(r) +
          '<span class="pr-region">' + esc(r.region || '-') + '</span>' +
          finBadge(r) +
          tierBadge_(r) +
          evBadges_(r) +
          (r.industry ? '<span class="pr-role">' + esc(r.industry) + '</span>' : '') +
          tags +
          (r.amount ? '<span class="pr-amount">D/P ' + esc(r.amount) + '억</span>' : '') +
          ownerBadge(r) +
        '</div>' +
        '<div class="pr-name">' + esc(r.company) + (r.role ? ' <span class="pr-industry">' + esc(r.role) + '</span>' : '') + '</div>' +
        fundLine +
        (kv.length ? '<div class="pr-fundkv">' + kv.join('') + '</div>' : '') +
        contactHtml(r) +
        crmInline(r) +
      '</div>' + rowActions(r) +
      '</div>';
  }

  function render() {
    var rows = filtered();
    var groups = state.mode === 'fi' ? null : groupRows(rows);
    var host = $('#poolList');
    var selCount = selectedRows().length;
    var withEmail = rows.filter(function (r) { return r.email; }).length;
    var fundRows = state.mode === 'fi' ? rows.filter(function (r) { return fiData(r).funds.length; }).length : 0;
    var finRows = rows.filter(function (r) { return !!finInfo(r); }).length;
    $('#poolResultCount').textContent = rows.length + '건' +
      (groups ? ' · ' + groups.length + '개사' : '') +
      ' · 이메일 ' + withEmail + '건' +
      (finRows ? ' · 📊 재무 ' + finRows + '건' : '') +
      (state.mode === 'fi' ? ' · 펀드정보 ' + fundRows + '건' : '');

    /* 메타 줄 — SI 탭은 3분류별 건수(개사), 다른 탭은 카테고리별 건수(2026-12-08) */
    var metaBits, metaTail;
    if (siMode()) {
      metaBits = ['hotel', 'dc', 'tenant', 'check'].map(function (k) {
        var n = countSiClass(k);
        if (!n) return '';
        var d = siDef_(k);
        return d.icon + ' ' + d.label + ' ' + n + '건(' + countSiCompany(k) + '개사)';
      }).filter(Boolean);
      metaTail = '시트 분류·SI 3분류 기준 2026-12-19';
    } else {
      metaBits = (modeDef(state.mode).cats || []).map(function (c) {
        var n = countByCat(c);
        return n ? (CAT_MAP[c] ? CAT_MAP[c].label : c) + ' ' + n + '건(' + countCompanyCat(c) + '개사)' : '';
      }).filter(Boolean);
      metaTail = '시트 분류 기준 2026-12-08';
    }
    $('#poolMeta').textContent = (metaBits.length ? metaBits.join(' · ') + ' — ' : '') +
      '총 ' + modeRows().length.toLocaleString('ko-KR') + '건 · ' + metaTail;

    if (!rows.length) {
      host.innerHTML = '<div class="pool-empty">조건에 맞는 대상이 없습니다.<br>필터·검색어를 조정해 보세요.</div>';
      updateCompose(selCount);
      return;
    }
    var limit = modeDef(state.mode).limit || 400;
    var html;
    if (groups) {
      var gshown = groups.slice(0, limit);
      html = gshown.map(groupRowHtml).join('');
      if (groups.length > gshown.length) {
        html = '<div class="pool-empty" style="padding:8px 4px;font-size:12px">' +
          groups.length + '개사 중 ' + gshown.length + '개사만 표시 — 분류·권역·검색으로 좁히세요 (선택·메일 발송은 필터 결과 전체에 적용)</div>' + html;
      }
    } else {
      var shown = rows.slice(0, limit);
      html = shown.map(fiRowHtml).join('');
      if (rows.length > shown.length) {
        html = '<div class="pool-empty" style="padding:8px 4px;font-size:12px">' +
          rows.length + '건 중 ' + shown.length + '건만 표시 — 분류·권역·검색으로 좁히세요 (선택·메일 발송은 필터 결과 전체에 적용)</div>' + html;
      }
    }
    host.innerHTML = html;
    updateCompose(selCount);
  }

  function selectedRows() {
    return state.rows.filter(function (r) { return state.sel[r.id] && inMode(r); });
  }

  function updateCompose(selCount) {
    if (selCount === undefined) selCount = selectedRows().length;
    var sel = selectedRows();
    var mail = sel.filter(function (r) { return r.email; });
    var hint = $('#composeHint');
    if (hint) {
      hint.innerHTML = '선택 <b>' + sel.length + '</b>건 · 이메일 보유 <b>' + mail.length + '</b>건' +
        (sel.length && !mail.length ? ' <span class="warn">— 이메일이 있는 대상을 선택하세요</span>' : '');
    }
    var b1 = $('#btnMailto'), b2 = $('#btnCopyEmails'), b3 = $('#btnCopyRequest');
    [b1, b2, b3].forEach(function (b) { if (b) b.disabled = !mail.length; });
  }

  /* ─────────────── 메일 발송 바 ─────────────── */
  function emailsOf(rows) {
    var out = [], seen = {};
    rows.forEach(function (r) {
      String(r.email || '').split(/[,;]/).forEach(function (e) {
        e = e.trim();
        if (e && e.indexOf('@') > 0 && !seen[e.toLowerCase()]) { seen[e.toLowerCase()] = 1; out.push(e); }
      });
    });
    return out;
  }

  function composeSubject() {
    var s = ($('#mailSubject') && $('#mailSubject').value || '').trim();
    return s || '[' + platName() + '] 물건 티저 안내';
  }
  function composeLink() {
    return ($('#mailLink') && $('#mailLink').value || '').trim();
  }
  function composeBody() {
    var msg = ($('#mailBody') && $('#mailBody').value || '').trim();
    var link = composeLink();
    var lines = [];
    if (msg) lines.push(msg);
    if (link) lines.push(link);
    lines.push('');
    lines.push('감사합니다.');
    lines.push(platName());
    return lines.join('\n');
  }

  function openMailto() {
    var sel = selectedRows().filter(function (r) { return r.email; });
    var list = emailsOf(sel);
    if (!list.length) { toast('이메일이 있는 대상을 선택하세요.', true); return; }
    var bcc = list.slice(0, 90).join(',');
    if (list.length > 90) toast('메일 앱 한도로 앞 90명만 넣었습니다. 나머지는 목록 복사로 보내세요.', true);
    var url = 'mailto:?bcc=' + encodeURIComponent(bcc) +
      '&subject=' + encodeURIComponent(composeSubject()) +
      '&body=' + encodeURIComponent(composeBody());
    if (url.length > 1900) {
      toast('수신자가 많아 메일 앱 주소가 깁니다. “이메일 목록 복사”를 쓰는 편이 안전합니다.', true);
    }
    window.location.href = url;
  }

  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast(okMsg || '복사했습니다.'); }
      catch (e) { toast('복사하지 못했습니다.', true); }
      ta.remove();
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || '복사했습니다.'); }, fallback);
    } else fallback();
  }

  function copyEmails() {
    var sel = selectedRows().filter(function (r) { return r.email; });
    var list = emailsOf(sel);
    if (!list.length) { toast('이메일이 있는 대상을 선택하세요.', true); return; }
    copyText(list.join('; '), list.length + '개 이메일을 복사했습니다.');
  }

  function copyRequest() {
    var sel = selectedRows().filter(function (r) { return r.email; });
    if (!sel.length) { toast('이메일이 있는 대상을 선택하세요.', true); return; }
    var subject = composeSubject();
    var link = composeLink();
    var msg = ($('#mailBody') && $('#mailBody').value || '').trim();
    var names = sel.map(function (r) { return r.company + '(' + r.email + ')'; });
    var txt = '아래 ' + sel.length + '개사에 [' + subject + ']' + (link ? ' (' + link + ')' : '') + ' 메일 초안 작성해줘' +
      (msg ? '. 메시지: ' + msg : '') + ':\n' + names.join(', ');
    copyText(txt, sel.length + '개사 발송 요청문을 복사했습니다.');
  }

  /* ─────────────── 상세 보기 (읽기) ─────────────── */
  function openDetail(r) {
    if (!r) return;
    var km = catDef(r);
    var fi = isFiKind(r.kind);
    var d = fi ? fiData(r) : null;
    var body = '';

    body += '<div class="dc-meta">' +
      '<span class="pr-kind ' + km.cls + '">' + km.icon + ' ' + esc(km.label) + '</span>' +
      siRoleBadge(r) +
      '<span class="pr-region">' + esc(r.region || '-') + '</span>' +
      (r.industry ? '<span class="pr-role">' + esc(r.industry) + '</span>' : '') +
      (r.role ? '<span class="pr-role">' + esc(r.role) + '</span>' : '') +
      (r.year ? '<span class="pr-year">' + esc(r.year) + '</span>' : '') +
      (r.amount ? '<span class="pr-amount">' + (fi ? 'D/P ' : '') + esc(r.amount) + '억</span>' : '') +
      '</div>';

    body += siSectionHtml(r);
    body += finSectionHtml(r);
    body += evSectionHtml(r);      /* 🧭 판정 근거·성향·이력·여력·신선도 (2026-12-16) */
    /* 🏭 산업단지 입주기업 대조 — 같은 상호가 10개 산단 입주기업에 있으면 표시 (indtenants.js, 지연 색인) */
    if (window.NAI_IND_TENANTS && window.NAI_IND_TENANTS.investorSection) {
      try { body += window.NAI_IND_TENANTS.investorSection(r.company); } catch (eInd) { /* noop */ }
    }

    var canEdRow = canEditRow(r);
    /* 같은 회사의 컨택포인트를 모두 모아 보여 줍니다 (행 1개 = 담당자 1명) */
    var peers = state.rows.filter(function (x) { return companyKeyOf(x) === companyKeyOf(r); });
    if (!peers.length) peers = [r];
    if (peers.indexOf(r) < 0) peers.unshift(r);
    var anyContact = peers.some(function (x) { return x.contact || x.email || x.phone; });
    body += '<div class="dc-sec"><h4>담당자(컨택포인트)' +
      (peers.length > 1 ? ' <span class="pr-cnt">' + peers.length + '명</span>' : '') +
      (canEdRow ? ' <button type="button" class="mini-btn dc-edit" data-addc="' + esc(r.id) + '">＋ 담당자 추가</button>' : '') + '</h4>' +
      peers.map(function (p) {
        var masked = isExternal() || !!p.contact_private;
        var tel = String(p.phone || '');
        return '<div class="dc-contact dc-crow">' +
          (masked
            ? '<span class="pc-mask">🔒 ' + (isExternal() ? '담당자 연락처·이메일은 비공개입니다'
              : '다른 담당자가 등록한 컨택포인트 — 등록자와 관리자만 볼 수 있습니다') + '</span>'
            : ((p.contact ? '<span class="pc-name">👤 ' + esc(p.contact) + (p.title ? ' <span class="pc-title">' + esc(p.title) + '</span>' : '') + '</span>'
                : '<span class="pc-none">👤 담당자 미기재</span>') +
              (p.email ? '<a class="pc-mail" href="mailto:' + esc(String(p.email).split(',')[0].trim()) + '">✉️ ' + esc(p.email) + '</a>'
                : '<span class="pc-none">이메일 없음</span>') +
              ((!tel || tel === '비공개') ? '' : '<a class="pc-tel" href="tel:' + esc(tel.replace(/[^0-9+]/g, '')) + '">☎ ' + esc(tel) + '</a>'))) +
          (canEditRow(p) ? '<button type="button" class="mini-btn dc-edit" data-edit="' + esc(p.id) + '" title="이 담당자 정보 수정">✏️</button>' : '') +
          '</div>';
      }).join('') +
      (anyContact ? '' : '<div class="dc-none">등록된 담당자 없음' + (canEdRow ? ' — <b>＋ 담당자 추가</b>로 추가하세요.' : '') + '</div>') +
      '</div>';

    if (fi) {
      body += '<div class="dc-sec"><h4>펀드 · 전략 ' + (d.funds.length ? '(' + d.funds.length + '건)' : '') + '</h4>';
      if (d.tags.length) {
        body += '<div class="dc-tags">' + d.tags.map(function (t) {
          return '<span class="pr-strat s-' + (STRAT_CLS[t] || 'na') + '">' + esc(t) + '</span>';
        }).join('') + '</div>';
      }
      if (d.funds.length) {
        d.funds.forEach(function (f) {
          var rows = [];
          if (f.lp) rows.push(['LP', f.lp]);
          if (f.gp) rows.push(['GP', f.gp]);
          if (f.strat) rows.push(['전략', f.strat]);
          if (f.size) rows.push(['규모·약정', f.size]);
          if (f.dry) rows.push(['드라이파우더', f.dry]);
          if (f.remain) rows.push(['잔여 약정', f.remain]);
          if (f.irr) rows.push(['목표 IRR', f.irr]);
          if (f.target) rows.push(['투자 대상', f.target]);
          if (f.region) rows.push(['지역 가이드', f.region]);
          if (f.term) rows.push(['만기', f.term]);
          body += '<div class="dc-fund">' +
            '<div class="dc-fund-name">📁 ' + esc(f.name || '펀드 정보') + '</div>' +
            (rows.length
              ? '<div class="dc-kv">' + rows.map(function (kv) {
                return '<span><b>' + esc(kv[0]) + '</b>' + esc(kv[1]) + '</span>';
              }).join('') + '</div>'
              : '<div class="dc-none">' + esc(f.raw) + '</div>') +
            '</div>';
        });
      } else {
        body += '<div class="dc-none">펀드 상세 미확인 — 카드의 업종·비고를 참고하세요.</div>';
      }
      body += '</div>';
    }

    if (r.case_info) {
      body += '<div class="dc-sec"><h4>' + (fi ? '원문(사례·펀드 상세)' : '사례·수요') + '</h4>' +
        '<div class="dc-text">' + esc(r.case_info).replace(/\|\|/g, '<br>').replace(/\s\|\s/g, ' · ') + '</div></div>';
    }
    if (!fi && r.expansion) {
      body += '<div class="dc-sec"><h4>확장·수요 권역</h4><div class="dc-text">' + esc(r.expansion) + '</div></div>';
    }
    if (r.notes) {
      body += '<div class="dc-sec"><h4>비고</h4><div class="dc-text">' + esc(r.notes) + '</div></div>';
    }
    /* 2026-12-19 — SI 3분류(호텔 Op.Co / DC Op.Co / 임차사 투자자 / 분류 확인)와 그 근거 */
    var siClsR = siClassOf(r);
    if (siClsR) {
      var siDefR = siDef_(siClsR);
      var siBasisR = '';
      var SRb = siRoles_();
      if (SRb && SRb.basis && SRb.basis[r.id]) siBasisR = SRb.basis[r.id];
      body += '<div class="dc-sec dc-si-role"><h4>SI 3분류</h4><div class="dc-text">' +
        siDefR.icon + ' <b>' + esc(siDefR.label) + '</b> — ' + esc(siDefR.desc) +
        (siBasisR ? '<br><span class="si-basis">근거: ' + esc(siBasisR) + '</span>' : '') + '</div></div>';
    }
    if (r.category_basis || r.category_confidence) {
      body += '<div class="dc-sec"><h4>분류 근거</h4><div class="dc-text">' +
        esc(catOf(r)) + (r.category_confidence ? ' · ' + esc(r.category_confidence) : '') +
        (r.category_basis ? ' — ' + esc(r.category_basis) : '') + '</div></div>';
    }
    if (r.source && !isLogiTft_()) {   /* 🏭 물류TFT — 원문 출처(메신저·명함) 비노출 */ 
      body += '<div class="dc-sec"><h4>출처</h4><div class="dc-text">' + esc(r.source) + (r.updated_at ? ' · ' + esc(r.updated_at) : '') + '</div></div>';
    }
    /* 🗒 미팅·의향 히스토리 (사용 제한·관리자만) */
    if (window.NAI_CRM) {
      try { body += window.NAI_CRM.detail(r, isFiKind(r.kind) ? 'FI' : (catOf(r) === '물류 화주/임차' ? '화주' : 'SI')); } catch (e) { /* noop */ }
    }

    var selOn = !!state.sel[r.id];
    var html = '<div class="modal-card dc-card" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h3>' + esc(r.company) + '</h3>' +
      '<button type="button" class="icon-btn" data-close="1" aria-label="닫기">×</button></div>' +
      body +
      '<div class="modal-foot">' +
      '<button type="button" class="btn btn-outline" data-sel="' + esc(r.id) + '">' + (selOn ? '선택 해제' : '메일 대상으로 선택') + '</button>' +
      '<button type="button" class="btn btn-outline" data-close="1">닫기</button>' +
      '<button type="button" class="btn btn-solid" data-mail="' + esc(r.id) + '">✉️ 이 대상에게 메일</button>' +
      '</div></div>';

    var root = $('#poolModal');
    root.innerHTML = '<div class="modal-backdrop" data-close="1"></div>' + html;
    root.classList.remove('hidden');
    root.onclick = function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      if (t.getAttribute('data-close')) { closeEditor(); return; }
      var ms = t.getAttribute('data-sel');
      if (ms) {
        state.sel[ms] = !state.sel[ms];
        closeEditor();
        render();
        toast(state.sel[ms] ? '선택했습니다.' : '선택을 해제했습니다.');
        return;
      }
      var mm = t.getAttribute('data-mail');
      if (mm) {
        var row = state.rows.filter(function (x) { return x.id === mm; })[0];
        if (!row || !row.email) { toast('이메일이 없습니다.', true); return; }
        var url = 'mailto:' + encodeURIComponent(row.email.split(',')[0].trim()) +
          '?subject=' + encodeURIComponent(composeSubject()) +
          '&body=' + encodeURIComponent(composeBody());
        window.location.href = url;
        return;
      }
      var edId = t.getAttribute('data-edit');
      if (edId) {
        var er = state.rows.filter(function (x) { return x.id === edId; })[0];
        if (er) openEditor(er);
        return;
      }
      var acId = t.getAttribute('data-addc');
      if (acId) {
        var ab = state.rows.filter(function (x) { return x.id === acId; })[0];
        if (ab) openContactAdd(ab);
      }
    };
  }

  /* ─────────────── 관리자 편집 ─────────────── */
  function fieldRow(label, key, val, opts) {
    opts = opts || {};
    var v = esc(val || '');
    if (opts.keep) {
      /* 🔒 2026-12-15 — 외부 회원이 컨택포인트를 수정할 때: 기존 값은 **화면에 그리지 않고**,
         빈 칸으로 저장하면 원래 값을 그대로 다시 보냅니다(엎어쓰기 사고 방지). */
      return '<label class="mf"><span>' + esc(label) + '</span><input data-k="' + key + '" data-cm-keep="1" type="text" value="" placeholder="비어 있으면 기존 값 유지 · 새로 입력하면 교체"></label>';
    }
    if (opts.textarea) {
      return '<label class="mf"><span>' + esc(label) + '</span><textarea data-k="' + key + '" rows="' + (opts.rows || 3) + '">' + v + '</textarea></label>';
    }
    if (opts.pairs) {
      return '<label class="mf"><span>' + esc(label) + '</span><select data-k="' + key + '">' +
        opts.pairs.map(function (o) {
          return '<option value="' + esc(o[0]) + '"' + (String(val) === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
        }).join('') + '</select></label>';
    }
    return '<label class="mf"><span>' + esc(label) + '</span><input data-k="' + key + '" type="text" value="' + v + '"></label>';
  }

  /** NAI 담당자 후보 — 시트에 이미 지정된 이름 + 기본 팀원 */
  var OWNER_BASE = [];   /* 담당자 표기는 개인 실명을 쓰지 않습니다(2026-11-28). 필요하면 화면에서 직접 추가합니다. */
  function ownerOptions() {
    var set = {};
    OWNER_BASE.forEach(function (x) { set[x] = 1; });
    state.rows.forEach(function (r) { var o = String(r.owner || '').trim(); if (o) set[o] = 1; });
    return Object.keys(set).sort().map(function (o) { return '<option value="' + esc(o) + '"></option>'; }).join('');
  }

  /** 컨택포인트 편집 — opt.base 를 주면 "기존 기업에 담당자만 추가"(회사 정보는 잠금). */
  /** 🔒 외부 회원이 컨택포인트를 고칠 때는 쓰기 전용 칸(기존 값 미표시) — 사내는 종전대로 */
  function ctcOpt_() { return isSa_() ? null : { keep: true }; }
  /** 폼 값 모으기 — data-cm-keep 칸이 비어 있으면 기존 행 값 유지(외부 회원이 사내 연락처를 지우지 않게) */
  function collectForm_(base, into) {
    into = into || {};
    $$('#poolModal [data-k]').forEach(function (el) {
      var k = el.getAttribute('data-k');
      var v = el.value.trim();
      if (!v && el.getAttribute('data-cm-keep') === '1') v = String((base && base[k]) || '');
      into[k] = v;
    });
    return into;
  }
  function openEditor(row, opt) {
    opt = opt || {};
    var isNew = !row;
    var lockCo = isNew && !!opt.base;
    if (lockCo) {
      var b0 = opt.base;
      row = {
        id: '', kind: b0.kind, region: b0.region || '', company: b0.company || '', industry: b0.industry || '',
        role: b0.role || '', case_info: '', amount: '', year: '', contact: '', title: '', email: '', phone: '',
        temp: '', centers: '', expansion: '', notes: '', source: '', owner: b0.owner || ''
      };
    }
    row = row || {
      id: '',
      /* 화주 탭에서 새로 추가할 때는 구분·권역 기본값도 화주에 맞춤 */
      kind: (state.role === 'logi' ? 'shipper'
        : (state.mode === 'fi' ? 'blind_fund' : (state.mode === 'ship' ? 'shipper' : 'office'))),
      region: (state.mode === 'fi' ? '전국' : (state.mode === 'ship' ? '전국·미확인' : 'CBD')),
      company: '', industry: '', role: '', case_info: '', amount: '', year: '', contact: '', title: '',
      email: '', phone: '', temp: '', centers: '', expansion: '', notes: '', source: '',
      owner: ''
    };
    var kindPairs = KINDS.filter(function (x) { return x.k !== 'all'; })
      .map(function (x) { return [x.k, x.label]; });
    if (state.role === 'logi') kindPairs = kindPairs.filter(function (p) { return p[0] === 'shipper'; });
    /* 2026-12-19 — SI 탭에서는 SI 세부 구분(🏨 Hotel Op.Co / ⚡ DC Op.Co / 🏢 임차사 투자자 / ❔ 분류 확인)을 고릅니다 */
    var siCls0 = '';
    if (siMode()) {
      siCls0 = lockCo ? (siClassOf(opt.base) || 'tenant') : (isNew ? 'tenant' : (siClassOf(row) || 'tenant'));
      if (!SI_ROLE_KEY[siCls0] || siCls0 === 'all') siCls0 = 'tenant';
    }
    var siClsPairs = [['hotel', '🏨 Hotel Op.Co — 호텔 운영사'], ['dc', '⚡ DC Op.Co — 데이터센터 운영사'], ['tenant', '🏢 임차사 투자자 — 실수요 임차·매수 SI'], ['check', '❔ 분류 확인 — 모호·SI 밖(FI 등)']];
    var regionOpts = regionsFor('all').concat(['CBD', 'GBD', 'YBD', '강남·서초·수서', '판교·분당', '서부·마곡·구로',
      '수도권 동남', '수도권 남부', '수도권 서부', '수도권 동부', '충청', '지방·전국', '전국·미확인',
      '서울 오피스', '수도권 물류·DC', '전국'])
      .filter(function (x, i, a) { return a.indexOf(x) === i; });
    var headTitle = isNew ? (lockCo ? '컨택포인트 추가 — ' + (row.company || '') : '컨택포인트 추가') : '컨택포인트 변경';
    var headHint = lockCo
      ? '기존에 등록된 회사 정보(회사명·권역·업종)는 그대로 두고 담당자(컨택포인트)만 새로 추가합니다. 저장하면 같은 회사의 새 행으로 비공개 시트 <code>investors</code>에 쌓이고, 목록 카드에는 이 회사 담당자로 함께 표시됩니다.'
      : ((isNew ? 'SI·화주사 담당자(컨택포인트)를 새로 등록합니다. ' : '기존 담당자 정보를 수정합니다. ') +
        '저장하면 비공개 시트 <code>investors</code>에 반영되고 목록·상세에 바로 표시됩니다.<br>펀드 상세는 <code>[펀드명] LP:… | 전략:… | 규모:… | 목표IRR:… | 지역:… | 만기:…</code> 형식으로 넣으면 🏦 FI 카드에 자동 표시됩니다.');
    var html =
      '<div class="modal-card mf-card">' +
      '<div class="modal-head"><h3>' + esc(headTitle) + '</h3><button type="button" class="icon-btn" data-close="1" aria-label="닫기">×</button></div>' +
      '<p class="mf-hint">' + headHint + '</p>' +
      '<div id="mfError" class="mf-err hidden"></div>' +
      '<div class="mf-sec">① 회사·구분' + (lockCo ? ' <span class="mf-lock">기존 등록값 유지</span>' : '') + '</div>' +
      (lockCo
        ? ('<div class="mf-roco">' + kindBadge({ kind: row.kind }) +
            '<b>' + esc(row.company) + '</b>' +
            '<span class="pr-region">' + esc(row.region || '-') + '</span>' +
            (row.industry ? '<span class="pr-role">' + esc(row.industry) + '</span>' : '') +
            '</div>' +
            '<input type="hidden" data-k="kind" value="' + esc(row.kind) + '">' +
            (siMode() ? '<input type="hidden" data-k="si_cls" value="' + esc(siCls0) + '">' : '') +
            '<input type="hidden" data-k="region" value="' + esc(row.region) + '">' +
            '<input type="hidden" data-k="company" value="' + esc(row.company) + '">' +
            '<input type="hidden" data-k="industry" value="' + esc(row.industry) + '">' +
            '<input type="hidden" data-k="role" value="' + esc(row.role) + '">')
        : ('<div class="mf-grid">' +
            (siMode()
              ? fieldRow('SI 세부 구분', 'si_cls', siCls0, { pairs: siClsPairs }) + '<input type="hidden" data-k="kind" value="' + esc(row.kind) + '">'
              : fieldRow('구분', 'kind', row.kind, { pairs: kindPairs })) +
            fieldRow('권역', 'region', row.region, { pairs: regionOpts.map(function (x) { return [x, x]; }) }) +
            '<label class="mf mf-wide"><span>회사·기관명 <b class="mf-req">필수</b></span>' +
              '<input data-k="company" type="text" value="' + esc(row.company || '') + '" placeholder="예) ○○자산운용 · ○○물류"></label>' +
            fieldRow('업종·섹터', 'industry', row.industry) +
            fieldRow('성격·역할', 'role', row.role) +
            '</div>')) +
      '<div class="mf-sec">② 컨택포인트(담당자)' + (lockCo ? ' <b class="mf-req">담당자명 또는 이메일 필수</b>' : '') + '</div>' +
      (row.contact_private ? '<p class="mf-hint">🔒 이 화주사의 컨택포인트는 다른 담당자가 등록했습니다. 회사·업종·센터 정보만 수정되고, 컨택포인트는 그대로 보존됩니다.</p>' : '') +
      '<div class="mf-grid">' +
        fieldRow('담당자명', 'contact', row.contact, ctcOpt_()) +
        fieldRow('부서·직책', 'title', row.title, ctcOpt_()) +
        fieldRow('연락처(전화)', 'phone', row.phone, ctcOpt_()) +
        fieldRow('이메일', 'email', row.email, ctcOpt_()) +
      '</div>' +
      (lockCo
        ? ('<div class="mf-sec">③ 메모·NAI 담당자</div>' +
            '<div class="mf-grid">' +
              '<label class="mf"><span>NAI 담당자</span>' +
                '<input data-k="owner" list="mfOwnerList" type="text" value="' + esc(row.owner || '') + '" placeholder="예) 담당자 구분명 — 비우면 담당 미지정">' +
                '<datalist id="mfOwnerList">' + ownerOptions() + '</datalist></label>' +
              '<label class="mf mf-wide"><span>메모·근거(선택)</span><textarea data-k="notes" rows="3" placeholder="통화·미팅 내용, 추가 사유 등">' + esc(row.notes || '') + '</textarea></label>' +
            '</div>')
        : ('<div class="mf-sec">③ 관심도·관리 정보</div>' +
            '<div class="mf-grid">' +
              fieldRow('관심도·온도', 'temp', row.temp) +
              fieldRow('확인 센터수', 'centers', row.centers) +
              fieldRow('확장·수요 권역', 'expansion', row.expansion) +
              '<label class="mf"><span>NAI 담당자</span>' +
                '<input data-k="owner" list="mfOwnerList" type="text" value="' + esc(row.owner || '') + '" placeholder="예) 담당자 구분명 — 비우면 담당 미지정">' +
                '<datalist id="mfOwnerList">' + ownerOptions() + '</datalist></label>' +
            '</div>' +
            '<div class="mf-sec">④ 상세·근거</div>' +
            '<div class="mf-grid">' +
              fieldRow('사례·펀드·전략 상세', 'case_info', row.case_info, { textarea: true, rows: 3 }) +
              fieldRow('금액·규모(억)', 'amount', row.amount) +
              fieldRow('연도', 'year', row.year) +
              fieldRow('출처', 'source', row.source) +
              '<label class="mf mf-wide"><span>메모·근거</span><textarea data-k="notes" rows="3" placeholder="미팅·통화 내용, 변경 사유 등">' + esc(row.notes || '') + '</textarea></label>' +
            '</div>')) +
      '<div class="modal-foot">' +
        '<button type="button" class="btn btn-outline" data-close="1">취소</button>' +
        '<button type="button" class="btn btn-solid" id="mfSave">저장</button>' +
      '</div></div>';
    var root = $('#poolModal');
    root.innerHTML = '<div class="modal-backdrop" data-close="1"></div>' + html;
    root.classList.remove('hidden');
    root.onclick = function (e) {
      if (e.target.getAttribute && e.target.getAttribute('data-close')) { closeEditor(); }
    };
    function changeText(o) {
      /* 🔒 외부 회원이 복사하는 변경 요청문에는 연락처 원문을 넣지 않습니다 (2026-12-15) */
      var sa = isSa_();
      return '[' + (isNew ? '컨택포인트 추가' : '컨택포인트 변경') + '] ' + (o.company || '') +
        ' / ' + kindLabel(o.kind) + ' / ' + (o.region || '') +
        '\n담당자: ' + (o.contact ? (sa ? o.contact : maskPerson(o.contact)) : '-') + ' ' + (o.title ? (sa ? o.title : '담당자') : '') +
        '\n연락처: ' + (o.phone ? (sa ? o.phone : maskPhone(o.phone)) : '-') + ' / 이메일: ' + (o.email ? (sa ? o.email : maskEmail(o.email)) : '-') +
        '\n관심도: ' + (o.temp || '-') + ' / NAI 담당: ' + (o.owner || '-') +
        (o.notes ? '\n메모: ' + o.notes : '') +
        '\n(id: ' + o.id + ') — 변경자: ' + roleName_();
    }
    function showErr(msg, detail) {
      var box = $('#mfError');
      if (!box) { toast(msg, true); return; }
      box.className = 'mf-err';
      var out0 = { id: row.id || '' };
      collectForm_(row, out0);
      box.innerHTML = '<b>' + esc(msg) + '</b>' + (detail ? '<br><span>' + esc(detail) + '</span>' : '') +
        (/권한/.test(msg) ? '<br><button type="button" class="mini-btn" id="mfCopy">📋 변경 내용 복사</button>' : '');
      var cp = $('#mfCopy');
      if (cp) cp.onclick = function () { copyText(changeText(out0), '변경 내용을 복사했습니다.'); };
      try { box.scrollIntoView({ block: 'nearest' }); } catch (e0) { /* noop */ }
    }
    $('#mfSave').onclick = function () {
      var out = { id: row.id || '' };
      collectForm_(row, out);
      /* 기존 기업에 담당자만 추가할 때 — 화면에 없는 회사 정보(센터·확장·사례 등)는 기존 행 값을 그대로 복제 */
      if (lockCo && opt.base) {
        ['kind', 'region', 'company', 'industry', 'role', 'temp', 'centers', 'expansion', 'case_info', 'amount', 'year', 'owner'].forEach(function (f) {
          if (!out[f] && opt.base[f]) out[f] = opt.base[f];
        });
      }
      /* 2026-12-19 — SI 세부 구분을 시트 category(호텔 운영사 / DC 운용·임차 / SI·대기업)로 저장하고,
         폼에서 고른 값이 정적 매핑(byId)보다 우선하도록 category_basis 에 'SI분류: …' 표식을 남깁니다. */
      if (siMode()) {
        var scOut = String(out.si_cls || '').trim();
        if (!SI_ROLE_KEY[scOut] || scOut === 'all') scOut = siCls0 || 'tenant';
        out.si_cls = scOut;
        out.category = scOut === 'hotel' ? '호텔 운영사' : (scOut === 'dc' ? 'DC 운용/임차' : 'SI/대기업');
        var basisPrev = String((lockCo && opt.base ? opt.base.category_basis : (row && row.category_basis)) || '').trim();
        basisPrev = basisPrev.replace(/^SI분류\s*:\s*(Hotel Op\.Co|DC Op\.Co|임차사 투자자|분류 확인)\s*(·\s*)?/, '').trim();
        out.category_basis = ('SI분류: ' + siDef_(scOut).label + (basisPrev ? ' · ' + basisPrev : '')).slice(0, 200);
        out.category_confidence = '확정';
      }
      var bad = '';
      if (!out.company) bad = '회사·기관명을 입력하세요.';
      else if (lockCo && !out.contact && !out.email) bad = '담당자명 또는 이메일 중 하나를 입력하세요.';
      else if (out.email && out.email.indexOf('@') < 1) bad = '이메일 형식(@)을 확인하세요.';
      else if (out.phone && out.phone !== '비공개' && String(out.phone).replace(/[^0-9]/g, '').length < 7) bad = '연락처(전화)를 확인하세요.';
      else if (out.email) {
        var dupE = state.rows.filter(function (x) {
          return x.id !== out.id && companyKeyOf(x) === companyKeyOf(out) &&
            String(x.email || '').toLowerCase().trim() === String(out.email).toLowerCase().trim();
        })[0];
        if (dupE) bad = '이미 이 회사에 같은 이메일의 담당자가 있습니다' + (dupE.contact ? ' (' + dupE.contact + ')' : '') + '.';
      }
      if (bad) { showErr(bad); return; }
      if (!out.id) {
        var pre = out.kind === 'blind_fund' ? 'bf' : out.kind === 'reit_foreign' ? 'rf'
          : out.kind === 'pension_lp' ? 'lp' : out.kind === 'shipper' ? 'shp' : 'off';
        out.id = 'inv-' + pre + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      }
      out.kind = normKind(out.kind);
      out.updated_at = ymd();
      if (!out.source) out.source = (lockCo ? '기존 ' + (state.mode === 'ship' ? '화주사' : 'SI 기업') + '에 컨택포인트 추가' : '앱 직접 입력') + ' · ' + roleName_();
      var btn = $('#mfSave');
      if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }
      saveInvestor_(out).then(function (j) {
        if (btn) { btn.disabled = false; btn.textContent = '저장'; }
        if (j && j.ok) {
          /* 서버가 붙인 값(등록자 contact_owner·updated_at)을 반영해 카드가 바로 맞게 보이도록 */
          var saved = (j && j.items && j.items[0]) ? Object.assign({}, out, j.items[0]) : out;
          if (!saved.id) saved.id = out.id;
          saved.kind = normKind(saved.kind);
          var i = state.rows.findIndex(function (r) { return r.id === saved.id; });
          if (i >= 0) state.rows[i] = saved; else state.rows.unshift(saved);
          try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), rows: state.rows })); } catch (e1) { /* noop */ }
          closeEditor();
          renderChips(); render();
          toast(lockCo ? (saved.company + ' — 담당자를 추가했습니다.')
            : (isNew ? '컨택포인트를 추가했습니다.' : '컨택포인트를 변경했습니다.'));
        } else {
          var e = (j && j.error) ? String(j.error) : '알 수 없는 오류';
          if (isDenied_(e)) {
            showErr('이 접속 권한으로는 서버 저장이 거부되었습니다.',
              '접속 권한이 SI·화주 컨택포인트 저장을 허용하지 않았습니다(서버 응답: ' + e + '). 아래 변경 내용을 복사해 관리자에게 전달하거나, 관리자 코드로 다시 접속해 저장하세요.');
          } else {
            showErr('저장하지 못했습니다.', '서버 응답: ' + e);
          }
        }
      });
    };
  }

  function closeEditor() {
    var root = $('#poolModal');
    if (root) { root.classList.add('hidden'); root.innerHTML = ''; }
  }

  /* ─────────────── ＋ 추가 방식 선택 · 기존 기업 고르기 (2026-11-28) ───────────────
     '기존 화주사에 담당자 추가' 와 '새 화주사 등록' 두 갈래를 고르게 합니다. */
  function addNoun_() { return state.mode === 'ship' ? '화주사' : (state.mode === 'fi' ? 'FI 대상' : (state.mode === 'partner' ? '파트너' : 'SI 기업')); }

  function openAddChooser() {
    var noun = addNoun_();
    var addBtn = $('#poolAddBtn');
    var title = addBtn ? addBtn.textContent : '＋ 컨택포인트 추가';
    var html = '<div class="modal-card mf-card addc-card" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h3>' + esc(title) + '</h3>' +
      '<button type="button" class="icon-btn" data-close="1" aria-label="닫기">×</button></div>' +
      '<p class="mf-hint">어느 방식으로 추가할까요?</p>' +
      '<div class="addc-list">' +
        '<button type="button" class="addc-opt" data-addmode="existing">' +
          '<b>🏢 기존 ' + esc(noun) + '에 담당자 추가</b>' +
          '<span>이미 등록된 ' + esc(noun) + '를 고르면 회사 정보는 그대로 두고 담당자(컨택포인트)만 새로 쌓입니다. 같은 회사에 담당자가 여러 명일 때 쓰세요.</span></button>' +
        '<button type="button" class="addc-opt" data-addmode="new">' +
          '<b>✨ 새 ' + esc(noun) + ' 등록</b>' +
          '<span>회사 정보부터 새로 입력해 등록합니다.</span></button>' +
      '</div></div>';
    var root = $('#poolModal');
    root.innerHTML = '<div class="modal-backdrop" data-close="1"></div>' + html;
    root.classList.remove('hidden');
    root.onclick = function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('[data-close]')) { closeEditor(); return; }
      var m = t.closest('[data-addmode]');
      if (!m) return;
      if (m.getAttribute('data-addmode') === 'new') openEditor(null);
      else openCompanyPicker();
    };
  }

  function openCompanyPicker() {
    var noun = addNoun_();
    var all = groupRows(state.rows.filter(inMode));
    var html = '<div class="modal-card mf-card pick-card" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h3>기존 ' + esc(noun) + ' 선택</h3>' +
      '<button type="button" class="icon-btn" data-close="1" aria-label="닫기">×</button></div>' +
      '<p class="mf-hint">담당자를 추가할 ' + esc(noun) + '를 고르세요. 회사 정보는 그대로 두고 담당자만 새로 추가됩니다.<span id="pkCount" class="pf-count"></span></p>' +
      '<label class="mf mf-wide"><span>검색</span>' +
        '<input id="pkSearch" type="text" autocomplete="off" placeholder="회사명·업종·권역 검색"></label>' +
      '<div id="pkList" class="pk-list"></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-outline" data-back="1">← 방식 다시 고르기</button>' +
      '<button type="button" class="btn btn-outline" data-close="1">취소</button></div>' +
      '</div>';
    var root = $('#poolModal');
    root.innerHTML = '<div class="modal-backdrop" data-close="1"></div>' + html;
    root.classList.remove('hidden');

    function paint() {
      var inp = $('#pkSearch');
      var q = String((inp && inp.value) || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
      var list = all.filter(function (g) {
        if (!q.length) return true;
        var hay = [g.company, g.industry, g.region, g.role, catLabel(catOf(g))].join(' ').toLowerCase();
        for (var i = 0; i < q.length; i++) if (hay.indexOf(q[i]) === -1) return false;
        return true;
      });
      var c = $('#pkCount');
      if (c) c.textContent = ' · ' + list.length + '개사';
      var host = $('#pkList');
      if (!host) return;
      host.innerHTML = list.length ? list.map(function (g) {
        return '<button type="button" class="pk-item" data-pick="' + esc(g.rows[0].id) + '">' +
          '<span class="pk-name">' + esc(g.company) + '</span>' +
          '<span class="pk-meta">' + esc([g.region, g.industry].filter(Boolean).join(' · ')) + '</span>' +
          '<span class="pk-cnt">담당자 ' + g.named + '명</span></button>';
      }).join('') : '<div class="pk-empty">검색 결과가 없습니다. “새 ' + esc(noun) + ' 등록”으로 진행하세요.</div>';
    }
    paint();
    var si = $('#pkSearch');
    if (si) { si.focus(); si.addEventListener('input', paint); }
    root.onclick = function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('[data-close]')) { closeEditor(); return; }
      if (t.closest('[data-back]')) { openAddChooser(); return; }
      var p = t.closest('[data-pick]');
      if (!p) return;
      var pid = p.getAttribute('data-pick');
      var base = state.rows.filter(function (x) { return x.id === pid; })[0];
      if (!base) { toast('회사를 찾지 못했습니다. 목록을 새로고침한 뒤 다시 시도하세요.', true); return; }
      openContactAdd(base);
    };
  }

  /** 카드·상세의 '＋ 담당자' — 기존 회사 정보를 잠근 채 담당자만 추가 */
  function openContactAdd(base) {
    if (!base) return;
    if (!canEditRow(base)) { toast('이 항목을 추가할 권한이 없습니다.', true); return; }
    openEditor(null, { base: base });
  }

  function deleteRow(id) {
    var row = state.rows.find(function (r) { return r.id === id; });
    if (!row) return;
    if (!window.confirm('“' + row.company + '” 항목을 비공개 시트(investors)에서도 삭제할까요?')) return;
    api(null, { action: 'delete', id: id }).then(function (j) {
      if (j && j.ok) {
        state.rows = state.rows.filter(function (r) { return r.id !== id; });
        delete state.sel[id];
        renderChips(); render();
        toast('삭제했습니다.');
      } else toast('삭제 실패: ' + (j && j.error ? j.error : '알 수 없는 오류'), true);
    }).catch(function () { toast('삭제 실패(네트워크)', true); });
  }

  /* ─────────────── 탭 전환 (홈 / 지도 / 💼 투자자 Pool[SI·FI·물류·화주] / 밸류에이션) ─────────────── */
  var VIEWS = ['home', 'map', 'dc', 'demand', 'insurance', 'nai', 'lm', 'rfp', 'vdr', 'advise', 'portal', 'finance', 'match', 'pool', 'ship', 'fi', 'partner', 'valuation', 'admin', 'adminhq',
    /* 🧭 2모드·8탭 골격에서 새로 생긴 대분류 화면 — 실제 그리기는 shell.js (2026-12-08) */
    'sector', 'sectorlist', 'occupy', 'pipeline', 'owner-holdings', 'owner-lease', 'owner-docs', 'partners', 'bidroom',
    'analysis-rights', 'analysis-tenant', 'analysis-market', 'analysis-design',
    'auc-home', 'auc-rights', 'auc-board', 'contracts', 'dealcycle', 'dealroom-nai',
    /* 📍 강남 18개 블록 — 임시 등록 (2026-12-09) */
    'gangnam18',
    /* 🏙️ 캐피탈마켓 · 사전 마케팅 (2026-12-12) */
    'cm'];
  var SHELL_VIEWS = {
    'sector': 1, 'sectorlist': 1, 'occupy': 1, 'pipeline': 1, 'owner-holdings': 1, 'owner-lease': 1, 'owner-docs': 1, 'partners': 1, 'bidroom': 1,
    'analysis-rights': 1, 'analysis-tenant': 1, 'analysis-market': 1, 'analysis-design': 1,
    'auc-home': 1, 'auc-rights': 1, 'auc-board': 1, 'contracts': 1, 'dealcycle': 1, 'dealroom-nai': 1,
    'gangnam18': 1,
    'cm': 1
  };
  function showView(view) {
    if (VIEWS.indexOf(view) < 0) view = 'home';
    /* 🛡️ 역할별 공개 범위의 단일 판정은 app.js 의 canView 입니다 (2026-12-02).
       일반 접속자(비로그인·외부)는 홈·물건 지도만 열립니다 — 그 밖 화면은 탭에도 없고, 주소로 들어와도 막힙니다. */
    if (view !== 'home' && window.naiMap && window.naiMap.canView && !window.naiMap.canView(view)) {
      if (window.naiToast) window.naiToast('이 화면은 사용 제한 권한(NAI 아이디)으로 로그인해야 볼 수 있습니다.', true);
      view = 'home';
    }
    var home = view === 'home';
    var lmMode = view === 'lm';
    var nai = view === 'nai' || lmMode;
    var vdr = view === 'vdr';
    var adv = view === 'advise';
    var rfpView = view === 'rfp';       /* 📑 RFP 발주 — 의뢰인(관리자·내부 CM) 전용 */
    var portalView = view === 'portal'; /* 🤝 자문사 포털 — 승인 코드로 범위 제한 */
    var fi = view === 'fi';
    var poolLike = view === 'pool' || fi || view === 'ship' || view === 'partner';
    var val = view === 'valuation';
    var dcView = view === 'dc';        /* ⚡ DC 스크리닝 — 전국 DC·후보지·변전소 스크리닝 (2026-12-02) */
    var demandView = view === 'demand'; /* 📦 화주 수요 — 확장계획 기반 임차 매칭·물류 준공예정 (2026-12-02) */
    var insView = view === 'insurance';  /* 🛡️ 보험 견적 — 물류센터 화재·종합보험 요청·회수·비교 (2026-12-06) */
    var match = view === 'match';
    var adminView = view === 'admin';    /* 관리자 탭은 관리자만 — 아니면 홈으로 되돌립니다 */
    var hqView = view === 'adminhq';     /* 🗂️ NAI 행정(회의록) — 관리자/권한 부여자만 */
    var shellView = !!SHELL_VIEWS[view]; /* 🧭 새 대분류 화면 — shell.js 가 #shellView 에 그립니다 */
    if (adminView || hqView) {
      var r0 = (window.naiMap && window.naiMap.role) ? window.naiMap.role() : 'external';
      if (r0 !== 'admin') {
        if (window.naiToast) window.naiToast('관리자 전용 화면입니다.', true);
        view = 'home'; adminView = false; hqView = false;
        home = true;
      }
    }
    /* RFP 발주는 의뢰인(관리자·내부 CM) 화면 — 자문사·매수자는 🤝 자문사 포털로 보냅니다 */
    if (rfpView) {
      var r1 = (window.naiMap && window.naiMap.role) ? window.naiMap.role() : 'external';
      if (r1 !== 'admin' && r1 !== 'internal') {
        if (window.naiToast) window.naiToast('RFP 발주는 의뢰인 화면입니다. 자문사·매수자는 🤝 자문사 포털을 이용하세요.', true);
        view = 'portal'; rfpView = false; portalView = true;
      }
    }
    /* ⚡ DC 스크리닝 · 📦 화주 수요 — 관리자·내부(CM팀) 전용 (2026-12-02).
       판단은 app.js 의 canSeeInternalOps() 한 곳에서 합니다(탭 숨김과 같은 규칙). */
    if (dcView || demandView || insView) {
      var opsFn = (demandView && !dcView && !insView && window.naiMap && window.naiMap.canSeeDemand)
        ? window.naiMap.canSeeDemand
        : ((window.naiMap && window.naiMap.canSeeInternalOps) ? window.naiMap.canSeeInternalOps : null);
      var opsOk = opsFn ? opsFn() : false;
      if (!opsOk) {
        if (window.naiToast) window.naiToast('DC 스크리닝·화주 수요·보험 견적은 사용 제한 화면입니다.', true);
        view = 'home'; dcView = false; demandView = false; insView = false; home = true;
      }
    }
    /* 💼 투자자 Pool — 외부·일반고객에게는 열지 않습니다 (2026-11-30).
       판단은 app.js 의 canSeePool() 한 곳에서 합니다(탭 숨김과 같은 규칙). */
    if (poolLike) {
      var poolOk = (window.naiMap && window.naiMap.canSeePool) ? window.naiMap.canSeePool() : true;
      var want = view === 'ship' ? 'ship' : (fi ? 'fi' : (view === 'partner' ? 'partner' : 'si'));
      if (!poolOk) {
        if (window.naiToast) window.naiToast('투자자 Pool은 사용 제한 화면입니다.', true);
        view = 'home'; fi = false; poolLike = false; home = true;
      } else if (!modeAllowed_(want)) {
        /* 물류TF · 범위 제한 계정 — 열 수 있는 첫 서브탭으로 */
        var pick = MODE_LIST.filter(modeAllowed_)[0];
        if (!pick) {
          if (window.naiToast) window.naiToast('투자자 Pool을 볼 범위가 없습니다.', true);
          view = 'home'; fi = false; poolLike = false; home = true;
        } else {
          view = pick === 'si' ? 'pool' : pick;
          fi = pick === 'fi';
        }
      }
    }
    if (poolLike) setMode(view === 'ship' ? 'ship' : (fi ? 'fi' : (view === 'partner' ? 'partner' : 'si')));
    document.body.classList.toggle('view-pool', poolLike);
    document.body.classList.toggle('view-val', val);
    document.body.classList.toggle('view-nai', nai);
    document.body.classList.toggle('view-vdr', vdr);
    document.body.classList.toggle('view-advise', adv);
    document.body.classList.toggle('view-rfp', rfpView);
    document.body.classList.toggle('view-portal', portalView);
    document.body.classList.toggle('view-fin', view === 'finance');
    var fvx = $('#finView'); if (fvx) fvx.classList.toggle('hidden', view !== 'finance');
    document.body.classList.toggle('view-match', match);
    document.body.classList.toggle('view-admin', adminView);
    document.body.classList.toggle('view-adminhq', hqView);
    var mv = $('#matchView');
    if (mv) mv.classList.toggle('hidden', !match);
    var av = $('#adminView');
    if (av) av.classList.toggle('hidden', !adminView);
    var hqv = $('#adminHqView');
    if (hqv) hqv.classList.toggle('hidden', !hqView);
    var hv = $('#homeView');
    if (hv) hv.classList.toggle('hidden', !home);
    var nv = $('#naiView');
    if (nv) nv.classList.toggle('hidden', !nai);
    /* 옛 HTML 캐시로 이 노드가 없어도 화면 전환 전체가 죽지 않도록 가드 (2026-12-10, 홈 빈 화면 제보) */
    var pv = $('#poolView');
    if (pv) pv.classList.toggle('hidden', !poolLike);
    var vv = $('#valView');
    if (vv) vv.classList.toggle('hidden', !val);
    var dcv = $('#dcView');
    if (dcv) dcv.classList.toggle('hidden', !dcView);
    document.body.classList.toggle('view-dc', dcView);
    var dmdv = $('#demandView');
    if (dmdv) dmdv.classList.toggle('hidden', !demandView);
    document.body.classList.toggle('view-demand', demandView);
    var insv = $('#insuranceView');
    if (insv) insv.classList.toggle('hidden', !insView);
    document.body.classList.toggle('view-ins', insView);
    var dv = $('#vdrView');
    if (dv) dv.classList.toggle('hidden', !vdr);
    var advv = $('#adviseView');
    if (advv) advv.classList.toggle('hidden', !adv);
    var rv = $('#rfpView');
    if (rv) rv.classList.toggle('hidden', !rfpView);
    var ptv = $('#portalView');
    if (ptv) ptv.classList.toggle('hidden', !portalView);
    /* 🧭 새 대분류 화면 호스트 — 다른 섹션은 모두 hidden 이 되고 이 호스트만 보입니다 */
    document.body.classList.toggle('view-shell', shellView);
    var shv = $('#shellView');
    if (shv) shv.classList.toggle('hidden', !shellView);
    /* 💼 투자자 Pool 버튼 하나가 SI·FI·물류·화주 모드를 모두 담당합니다 */
    var tabView = (view === 'ship' || view === 'fi') ? 'pool' : view;
    $$('.vt-btn').forEach(function (b) {
      var on = b.getAttribute('data-view') === tabView;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    var body = document.querySelector('.app-body');
    if (body) body.classList.toggle('hidden', view !== 'map');
    if (view === 'map' && window.naiMap && window.naiMap.onShow) window.naiMap.onShow();
    if (poolLike) {
      renderChips(); render();
      load();
      syncRoleFromApp();
    }
    if (val && window.NAI_VAL && window.NAI_VAL.show) window.NAI_VAL.show();
    if (dcView && window.NAI_DC && window.NAI_DC.show) window.NAI_DC.show();
    if (demandView && window.NAI_DMD && window.NAI_DMD.show) window.NAI_DMD.show();
    if (insView && window.NAI_INSURANCE && window.NAI_INSURANCE.show) window.NAI_INSURANCE.show();
    if (match && window.NAI_MATCH && window.NAI_MATCH.show) window.NAI_MATCH.show();
    if (adminView && window.NAI_LOGS && window.NAI_LOGS.show) window.NAI_LOGS.show();
    if (hqView && window.NAI_HQ && window.NAI_HQ.show) window.NAI_HQ.show();
    if (home && window.NAI_HOME && window.NAI_HOME.show) window.NAI_HOME.show();
    if (nai && window.NAI_NAI && window.NAI_NAI.show) window.NAI_NAI.show(lmMode ? 'lm' : 'sale');
    if (vdr && window.NAI_VDR && window.NAI_VDR.show) window.NAI_VDR.show();
    if (adv && window.NAI_ADVISE && window.NAI_ADVISE.show) window.NAI_ADVISE.show();
    if (rfpView && window.NAI_RFP && window.NAI_RFP.show) window.NAI_RFP.show();
    if (portalView && window.NAI_PORTAL && window.NAI_PORTAL.show) window.NAI_PORTAL.show();
    if (view === 'finance' && window.NAI_FIN && window.NAI_FIN.show) window.NAI_FIN.show();
    if (shellView && window.NAI_SHELL && window.NAI_SHELL.render) { try { window.NAI_SHELL.render(view); } catch (eSh) { /* noop */ } }
    if (window.naiLog) {
      var VIEW_LABEL = { home: '홈', map: '물건 지도', dc: 'DC 스크리닝', demand: '화주 수요', insurance: '보험 견적', nai: 'NAI 매각', lm: 'NAI 임대(LM)', rfp: 'RFP 발주', vdr: '자문사 VDR', advise: '자문사 딜 현황', portal: '자문사 포털', match: 'AI 매물 매칭', pool: '투자자 Pool · SI', ship: '투자자 Pool · 물류·화주', fi: '투자자 Pool · FI', partner: '투자자 Pool · 전문·파트너', valuation: '밸류에이션', admin: '관리자', adminhq: 'NAI 행정',
        sector: '물건검색 · 섹터별', sectorlist: '물건검색 · 섹터 물건목록', occupy: '물건검색 · 화주 입주현황', pipeline: '물건검색 · 연도별 딜현황', 'owner-holdings': '매도인 · 보유 리스트', 'owner-lease': '매도인 · 임대차 현황', 'owner-docs': '매도인 · 서류 제출함', partners: '파트너 매칭 · 전문가', bidroom: '자문사 딜룸 · 입찰·평가',
        contracts: '본계약·법무검토', dealcycle: '3주체 딜 사이클', 'dealroom-nai': '딜룸 · NAI 진행 딜',
        'analysis-rights': '물건분석 · 권리분석', 'analysis-tenant': '물건분석 · 임차인', 'analysis-market': '물건분석 · 시장분석', 'analysis-design': '물건분석 · 개략설계',
        'auc-home': '경·공매 홈', 'auc-rights': '경·공매 권리분석기', 'auc-board': '경·공매 아티클·지표',
        'gangnam18': '물건검색 · 강남 18개 블록', cm: '캐피탈마켓 · 사전 마케팅' };
      window.naiLog('tab', VIEW_LABEL[view] || view);
    }
    try {
      var HASHES = { home: '#home', dc: '#dc', demand: '#demand', insurance: '#insurance', nai: '#nai', lm: '#lm', rfp: '#rfp', vdr: '#vdr', advise: '#advise', portal: '#portal', match: '#match', admin: '#admin', adminhq: '#adminhq', ship: '#ship', pool: '#pool', fi: '#fi', partner: '#partner', valuation: '#valuation',
        sector: '#sector', sectorlist: '#sector-list', occupy: '#occupy', pipeline: '#pipeline', 'owner-holdings': '#owner', 'owner-lease': '#owner-lease', 'owner-docs': '#owner-docs', partners: '#partners', bidroom: '#bidroom',
        'analysis-rights': '#analysis-rights', 'analysis-tenant': '#analysis-tenant', 'analysis-market': '#analysis-market', 'analysis-design': '#analysis-design',
        'auc-home': '#auction', 'auc-rights': '#auction-rights', 'auc-board': '#auction-board',
        contracts: '#contracts', dealcycle: '#dealcycle', 'dealroom-nai': '#dealroom-nai', cm: '#cm' };
      /* history.state 는 보존합니다 — 뒤로가기 처리(backnav.js)가 상태 표시를 씁니다 */
      history.replaceState(history.state, '', HASHES[view] || (location.pathname + location.search));
    } catch (e) { /* noop */ }
  }
  window.naiShowView = showView;

  function bind() {
    var tabs = $$('.vt-btn');
    if (!tabs.length) return;
    tabs.forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-view');
        /* 💼 투자자 Pool 탭은 마지막으로 보던 서브탭(SI/FI/물류·화주/전문·파트너)을 그대로 열어 줍니다 */
        if (v === 'pool') v = state.mode === 'fi' ? 'fi' : (state.mode === 'ship' ? 'ship' : (state.mode === 'partner' ? 'partner' : 'pool'));
        showView(v);
      });
    });

    /* 💼 투자자 Pool 서브탭 — SI / FI / 물류·화주 전환 (같은 탭 안에서 모드만 버꿈) */
    $$('#poolView [data-pool-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.disabled) return;
        var m = b.getAttribute('data-pool-mode');
        showView(m === 'si' ? 'pool' : m);
      });
    });

    $('#poolKindChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-kind]');
      if (!b) return;
      state.kind = b.getAttribute('data-kind');
      if (state.region !== 'ALL' && regionsFor(state.kind).indexOf(state.region) < 0) state.region = 'ALL';
      savePref(); renderChips(); render();
    });
    var sc = $('#poolStratChips');
    if (sc) {
      sc.addEventListener('click', function (e) {
        var b = e.target.closest('[data-strat]');
        if (!b) return;
        var s = b.getAttribute('data-strat');
        state.strat = (s === 'ALL' || state.strat === s) ? 'ALL' : s;
        savePref(); renderChips(); render();
      });
    }
    var tchip = $('#poolTierChips');
    if (tchip) {
      tchip.addEventListener('click', function (e) {
        var b = e.target.closest('[data-tier]');
        if (!b) return;
        var v = b.getAttribute('data-tier');
        state.tier = (v === 'ALL' || state.tier === v) ? 'ALL' : v;
        renderChips(); render();
      });
    }
    $('#poolRegionChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-region]');
      if (!b) return;
      var r = b.getAttribute('data-region');
      state.region = (r === 'ALL' || state.region === r) ? 'ALL' : r;
      savePref(); renderChips(); render();
    });
    var q = $('#poolSearch');
    var t = null;
    q.addEventListener('input', function () {
      clearTimeout(t);
      t = setTimeout(function () { state.q = q.value; render(); }, 120);
    });
    /* Enter 로 즉시 검색 — 한글 조합 중 Enter 는 글자 확정용이라 건너뜁니다 (2026-11-27) */
    q.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      e.stopPropagation();
      clearTimeout(t);
      state.q = q.value;
      render();
      if (window.innerWidth <= 900) q.blur();
    });
    $('#poolOnlyEmail').addEventListener('change', function (e) {
      state.onlyEmail = e.target.checked; savePref(); render();
    });
    var fno = $('#poolFinOnly');
    if (fno) {
      fno.addEventListener('change', function (e) {
        state.finOnly = e.target.checked; savePref(); render();
      });
    }
    var fo = $('#poolFundOnly');
    if (fo) {
      fo.addEventListener('change', function (e) {
        state.fundOnly = e.target.checked; savePref(); renderChips(); render();
      });
    }
    $('#poolSelectAll').addEventListener('click', function () {
      filtered().forEach(function (r) { state.sel[r.id] = true; });
      render();
    });
    $('#poolClearSel').addEventListener('click', function () { state.sel = {}; render(); });
    $('#poolRefresh').addEventListener('click', function () { state.loaded = false; load(true); });
    var xb = $('#poolXlsx');
    if (xb) xb.addEventListener('click', downloadXlsx);
    var os = $('#poolOwnerSel');
    if (os) os.addEventListener('change', function () { state.owner = os.value || 'ALL'; render(); });
    var sie = $('#poolSiEvent');
    if (sie) sie.addEventListener('change', function () { state.siEvent = sie.value || 'ALL'; render(); });
    $('#poolAddBtn').addEventListener('click', function () {
      if (!canEdit()) { toast('읽기 전용 모드입니다.', true); return; }
      if (state.mode === 'fi') { openEditor(null); return; }   /* FI는 새 대상 등록 흐름 그대로 */
      openAddChooser();
    });
    /* 회사 카드의 '담당자 전체 선택' 체크박스 상태를 맞춥니다 */
    function syncGroupCheck_(grp) {
      if (!grp) return;
      var boxes = $$('[data-check]', grp);
      var all = boxes.length > 0 && boxes.every(function (b) { return b.checked; });
      var gb = $('[data-gids]', grp);
      if (gb) gb.checked = all;
      grp.classList.toggle('is-sel', all);
    }
    $('#poolList').addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var gc = t.closest('[data-gids]');
      if (gc) {
        var gids = String(gc.getAttribute('data-gids') || '').split(' ').filter(Boolean);
        var on = !!gc.checked;
        gids.forEach(function (id) {
          state.sel[id] = on;
          var bx = $('#poolList [data-check="' + id + '"]');
          if (bx) bx.checked = on;
          var cr = bx ? bx.closest('.pr-crow') : null;
          if (cr) cr.classList.toggle('is-sel', on);
        });
        var gp = gc.closest('.pool-group');
        if (gp) gp.classList.toggle('is-sel', on);
        updateCompose();
        return;
      }
      var chk = t.closest('[data-check]');
      if (chk) {
        state.sel[chk.getAttribute('data-check')] = chk.checked;
        var crow = chk.closest('.pr-crow');
        if (crow) crow.classList.toggle('is-sel', chk.checked);
        var grow = chk.closest('.pool-row');
        if (grow) grow.classList.toggle('is-sel', chk.checked);
        syncGroupCheck_(chk.closest('.pool-group'));
        updateCompose();
        return;
      }
      var ad = t.closest('[data-addc]');
      if (ad) {
        var abase = state.rows.filter(function (x) { return x.id === ad.getAttribute('data-addc'); })[0];
        openContactAdd(abase);
        return;
      }
      var op = t.closest('[data-open]');
      if (op) {
        openDetail(state.rows.filter(function (r) { return r.id === op.getAttribute('data-open'); })[0]);
        return;
      }
      var ed = e.target.closest('[data-edit]');
      if (ed) {
        var id = ed.getAttribute('data-edit');
        openEditor(state.rows.find(function (r) { return r.id === id; }));
        return;
      }
      var dl = e.target.closest('[data-del]');
      if (dl) { deleteRow(dl.getAttribute('data-del')); return; }
      if (e.target.closest('a')) return;
      /* 회사 카드 안의 담당자 줄을 누르면 그 담당자만 선택 토글 */
      var cr2 = e.target.closest('.pr-crow');
      if (cr2) {
        var bx2 = cr2.querySelector('[data-check]');
        if (bx2) {
          bx2.checked = !bx2.checked;
          state.sel[bx2.getAttribute('data-check')] = bx2.checked;
          cr2.classList.toggle('is-sel', bx2.checked);
          syncGroupCheck_(cr2.closest('.pool-group'));
          updateCompose();
        }
        return;
      }
      var r = e.target.closest('.pool-row');
      if (r && !r.classList.contains('pool-group') && !e.target.closest('label')) {
        var box = r.querySelector('[data-check]');
        if (box) { box.checked = !box.checked; state.sel[box.getAttribute('data-check')] = box.checked; r.classList.toggle('is-sel', box.checked); updateCompose(); }
      }
    });
    $('#btnMailto').addEventListener('click', openMailto);
    $('#btnCopyEmails').addEventListener('click', copyEmails);
    $('#btnCopyRequest').addEventListener('click', copyRequest);
    $('#poolComposeToggle').addEventListener('click', function () {
      var open = $('#poolComposeFields').classList.toggle('hidden');
      this.textContent = open ? '▴ 입력칸 펼치기' : '▾ 입력칸 접기';
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeEditor();
    });
  }

  function boot() {
    if (!$('#poolView')) return;
    loadPref();
    bind();
    syncModeDom();
    renderChips();
    setInterval(function () {
      if (document.body.classList.contains('view-pool')) syncRoleFromApp();
    }, 1500);
    /* 첫 화면은 항상 홈 (2026-11-28)
       — 예전에는 남아 있는 해시(#home·#nai 등)를 보고 화면을 골랐고, 해시가 아예 없거나
         HTML 기본값(지도)일 때는 지도가 먼저 떴습니다. 그래서 즐겨찾기·새 탭으로
         들어오면 늘 지도 화면이 나왔습니다. 이제 진입 시에는 해시와 무관하게 홈을 띄웁니다.
       (딥링크로 특정 탭을 열던 경로는 없습니다 — 모든 화면 이동은 탭 클릭입니다.) */
    showView('home');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
