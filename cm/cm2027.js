/* =========================================================================
   JK 캐피탈마켓 2027 (JK Capital Markets 2027) — cm2027.js
   -------------------------------------------------------------------------
   목적
     2027 사업계획 기준 AMC·리츠·오너 보유 자산 가운데 **매각 자문사를 아직
     선정하지 않은 '셀러블' 자산**을 모아, 캐피탈마켓 팀이 **회의에서 논의하고
     판단을 남기는** 플랫폼. 같은 데이터로 ① 매수자(고객사) 타겟 ② SI 3분류
     ③ 기업 바이사이드 ④ 섹터별 이슈 ⑤ 딜·시장 아티클을 한 화면에서 잇는다.

   판단 층 (2026-12-12 지시 — 조회가 아니라 회의용)
     · 자산별 상태 : 수임 추진 / 패스 / 미정 (2026-12-24 3개로 축소 — 옛 '검토'·'내가 할 가능성 있음'은 미정으로 읽음)
     · 자산별 메모 : 회의 전 근거·질문. 저장 시 직전 값 1건을 함께 보존
     · SI·바이사이드 : 타겟 지정 / 미팅 여부 / 메모
     · 섹터 이슈 보드 : 물류·호텔·DC·오피스·골프 (확인된 것만, 없으면 미확보)

   데이터 (단일 소스 = 비공개 Google 시트 — 딜브릿지와 같은 시트를 그대로 읽는다)
     · 대상·기준·시점·근거 : assets 시트 `facts` 열의 `CM·…` 라벨
       (서버가 자산 필드를 화이트리스트로 내려주므로 별도 열이 아니라 facts 로
        적재한다. build_cm_facts.py 가 기록, 이 파일이 읽는다.)
     · 자문사 선정 여부 : advisordata.js (NAI_ADVISOR_DATA.deals 의 asset_id 매칭)
     · 매수자·SI : investors 시트(??type=investors) — 실시간 조회 후 규칙 채점
     · 아티클 : articles 시트(??type=articles)

   권한
     · 관리자 — 전체 + 메인 타겟(주력) 배지
     · CM팀(내부) — 같은 화면에서 주력 배지만 제외 (배지·정렬·강조 모두 숨김)
     · 외부·비로그인 — 이 탭 자체가 열리지 않음(app.js canView('cm') = false)

   갱신(축적) 경로
     · 관리자 : 행에서 'CM 메모·시점' 수정 → facts 를 upsert 로 시트에 기록
     · 전원 : 💬 의견 → 기존 물건 Q&A(comments 시트) 에 그대로 쌓인다
     · 저장 실패·권한 없음 : 브라우저 대기열에 남겨 두고 다음 접속 때 재전송
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var SYNC_URL = CFG.SYNC_URL || '';
  var TOKEN_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':token:v1';
  var QUEUE_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':cm:queue:v1';
  var OVERLAY_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':cm:overlay:v1';
  var BASIS_DATE = '2026-12-12';

  var SECTOR = {
    office: { label: '오피스', icon: '🏢', color: '#12a06b' },
    logistics: { label: '물류센터', icon: '🚚', color: '#2f6fed' },
    hotel: { label: '호텔', icon: '🏨', color: '#e5484d' },
    datacenter: { label: '데이터센터', icon: '🖥️', color: '#8b5cf6' },
    golf: { label: '골프장', icon: '🏌️', color: '#0d9488' }
  };
  var SECTORS = ['office', 'logistics', 'hotel', 'datacenter', 'golf'];

  /* ── 팀 판단 상태 (2026-12-12 지시 · 2026-12-24 3개로 축소) ───────────────
     회의에서 "이 건은 수임 추진 / 패스 / 미정"을 자산마다 바로 붙이고,
     그 자리에서 집계·필터합니다. 기본값은 미정.
     옛 상태('검토'=rev·'내가 할 가능성 있음'=me)는 읽을 때 미정으로 정규화합니다.
     저장 위치 = assets 시트 facts 의 CM·상태 · CM·메모 · CM·메모수정 · CM·메모이전 */
  var ST = [
    { k: 'go', label: '수임 추진', hint: '이번 차수에 수임 활동을 시작' },
    { k: 'pass', label: '패스', hint: '이번 차수 제외 (행은 남김)' },
    { k: 'none', label: '미정', hint: '아직 정하지 않음' }
  ];
  var ST_MAP = {};
  ST.forEach(function (x) { ST_MAP[x.label] = x.k; ST_MAP[x.k] = x.k; });
  /* 옛 값(검토·내가 할 가능성 있음)은 미정으로 읽습니다 — 2026-12-24 3개로 축소 */
  ['rev', 'review', '검토', 'me', '내가 할 가능성 있음'].forEach(function (k) { ST_MAP[k] = 'none'; });
  function stKey(v) { return ST_MAP[String(v || '').trim()] || 'none'; }
  function stLabel(k) { for (var i = 0; i < ST.length; i++) if (ST[i].k === k) return ST[i].label; return '미정'; }
  function stOf(r) { return stKey(r && r.st); }

  /* 물류 평당 3단 기준 (2026-12-12 통화 지시)
     “600만원 이하 맞고 … 컨버전 공사비까지 다 포함해서 600만원인 거긴 한데,
      내가 봤을 때는 550 또는 500, 500 언더에 물건들을 사실 찾아야 할 것 같다.”
     → 500↓ 코어(최우선) / 500~550 우선 검토 / 550~600 참고(넓게 본 범위) */
  var PSQ = {
    core: { short: '500↓ 코어', desc: '500만원 이하 — 코어(최우선)', cls: 'is-core' },
    pri: { short: '550↓ 우선', desc: '500 초과 ~ 550만원 — 우선 검토', cls: 'is-pri' },
    ref: { short: '600↓ 참고', desc: '550 초과 ~ 600만원 — 넓게 본 범위(참고)', cls: 'is-ref' },
    out: { short: '600↑ 기준 외', desc: '600만원 초과 — 기준 외', cls: 'is-out' },
    unv: { short: '미확보', desc: 'DB 평당가 없음 — 추정하지 않음', cls: 'is-unv' }
  };
  var PSQ_ORDER = ['core', 'pri', 'ref', 'out', 'unv'];
  var PSQ_CAP = '600만원 상한에는 컨버전 공사비 포함';
  function psqTier(v) {
    if (v == null || !isFinite(v)) return 'unv';
    if (v <= 500) return 'core';
    if (v <= 550) return 'pri';
    if (v <= 600) return 'ref';
    return 'out';
  }
  /* 권역·용도지역 그룹 — 같은 평당 잣대로 재면 안 되는 자산을 분리한다(2026-12-12 통화)
     “동남권역이면 계획관리지역이라서 … 인천이나 김포나 이런 공업지역은 사실 좀 다른 얘기”
     2026-12-13 토지이음 전수 확인 → 관리지역(계획관리) 11 / 도시지역(공업·상업·준주거) 8 */
  var GRP = {
    dn: { label: '관리지역·계획관리 기준', short: '관리지역 3단', desc: '계획관리지역 확인 11건(이천·용인·안성·여주·광주) — 토지이음 2026-12-13 확인 · 500↓ 코어 / 550↓ 우선 / 600↓ 참고' },
    ind: { label: '도시지역·별도기준', short: '도시지역 별도', desc: '준공업·일반공업·유통상업·근린상업·준주거 8건 — 같은 평당 비교 금지, 대지 평당 용적률 역산으로 판정' },
    unc: { label: '권역·용도 미확정', short: '미확정', desc: '권역·용도지역 미확정 — 3단 판정 보류(2026-12-13 전수 확인 후 0건)' }
  };
  function grpOf(tags) {
    var s = ' ' + (tags || []).join(' ') + ' ';
    if (s.indexOf('관리지역·계획관리') >= 0 || s.indexOf('동남권·계획관리') >= 0) return 'dn';
    if (s.indexOf('도시지역·별도기준') >= 0 || s.indexOf('공업지역·별도기준') >= 0) return 'ind';
    if (s.indexOf('권역·용도 미확정') >= 0) return 'unc';
    return '';
  }
  function grpSel() { return grpOf(S.tags); }
  function GRP_LABELS() { return ['dn', 'ind', 'unc'].map(function (k) { return GRP[k].label; }); }
  /* "8,082평(26,718㎡)" → 8082 / "499%" → 499 */
  function pyOf(s) {
    var m = /([\d,]+(?:\.\d+)?)\s*평/.exec(String(s || ''));
    return m ? num(m[1]) : null;
  }
  function farOf(s) {
    var m = /([\d]+(?:\.\d+)?)\s*%/.exec(String(s || ''));
    return m ? num(m[1]) : null;
  }
  var FAR_COLS = [1.0, 1.5, 2.0, 2.5, 3.0];
  var CAP_ROWS = [500, 550, 600];
  function won(v) { return v == null ? '미확보' : Math.round(v).toLocaleString('ko-KR') + '만원'; }

  var S = {
    tab: 'targets',
    sector: 'ALL',
    adv: 'ALL',           // ALL | NONE(미선정) | SET(선정)
    region: 'ALL',
    scale: 'ALL',         // ALL | S(<300억) | M(300~1000) | L(1000~3000) | XL(3000+)
    tags: [],
    psq: 'ALL',           // ALL | core | pri | ref | out | unv (물류 평당 3단)
    bsRole: 'ALL',        // 기업 바이사이드 — 매수 관점 필터
    bsG: 'ALL',           // 기업 바이사이드 — 매출 성장률 구간
    bsCt: 'ALL',          // ALL | HAS | NONE(컨택 미보유 = 발굴 대상)
    bsSel: null,
    q: '',
    onlyMain: false,
    sort: 'main',
    sel: null,
    st: 'ALL',            // 자산 판단 상태 필터 (ALL | go | pass | none)
    jd: null,             // 판단 편집 초안 {id, st, memo, who}
    jmsg: null,           // 판단 저장 결과 메시지 {ok, text}
    who: '',              // 작성자 표기 (이 브라우저 기억)
    ij: null,             // SI·바이사이드 편집 초안 {id, tg, mt, memo, who}
    bnote: null,          // 섹터 이슈 팀 메모 — 서버(meta 시트) 값 {섹터:{text,at,who}}
    bseq: {},             // 섹터별 저장 순번 — 늦게 온 이전 응답을 버리기 위해
    mapOn: false,
    big: false,
    inv: null, invErr: '', invLoading: false,
    arts: null, artsErr: '', artsLoading: false,
    cmt: {},              // asset_id -> {n, last}
    page: 1
  };

  /* ── 해시 라우팅 (2026-12-12 — 2027 사업계획 워크숍 장표 링크) ─────────────
     장표 6쪽 카드·7쪽 DC 장표에서 링크를 누르면 그 탭이 바로 열리게 한다.
       #targets 사전 마케팅 대상 · #buyers 고객사(매수자) · #corp 기업 바이사이드 ·
       #si SI 3분류 · #board 섹터·회의 보드 · #news 아티클 · #basis 기준·제외
       #dc → 대상 탭 + 섹터 필터 DC(데이터센터). 7쪽 DC 장표 링크가 이리로 온다.
       #assets → #targets, #customers → #buyers (옛 cm-lists 임시 링크 호환)
     · 탭을 바꾸면 주소의 해시도 따라 바뀌고(뒤로가기로 되돌아옴), 해시를 직접
       바꾸거나 뒤로/앞으로 가면 그 탭으로 이동한다.
     · 로그인 게이트는 그대로 둔다 — 해시로 들어와도 게이트가 먼저 뜨고, 코드를
       넣고 들어오면 원래 해시의 탭으로 열린다(게이트는 jk.js 담당). */
  var HASH_TAB = {
    targets: 'targets', buyers: 'buyers', corp: 'corp', si: 'si', board: 'board', news: 'news', basis: 'basis',
    assets: 'targets', customers: 'buyers', dc: 'targets'
  };
  var TAB_HASH = { targets: 'targets', buyers: 'buyers', corp: 'corp', si: 'si', board: 'board', news: 'news', basis: 'basis' };
  var HSH = { ready: false, listen: false, muted: false, last: '' };

  function hashName() {
    try { return String(location.hash || '').replace(/^#!?/, '').replace(/\/+$/, '').toLowerCase(); } catch (e) { return ''; }
  }
  function routeFromHash() {
    var h = hashName();
    if (!h || !HASH_TAB[h]) return null;
    return { tab: HASH_TAB[h], sector: (h === 'dc' ? 'datacenter' : 'ALL') };
  }
  function hashForState() {
    if (S.tab === 'targets' && S.sector === 'datacenter') return '#dc';
    return '#' + (TAB_HASH[S.tab] || 'targets');
  }
  function routeKey() { return S.tab + '|' + (S.tab === 'targets' ? String(S.sector || 'ALL') : ''); }
  function applyRoute(o) {
    if (!o) return false;
    var changed = false;
    if (S.tab !== o.tab) { S.tab = o.tab; S.page = 1; S.sel = null; S.jd = null; S.ij = null; changed = true; }
    if (S.tab === 'targets' && S.sector !== o.sector) { S.sector = o.sector; S.psq = 'ALL'; S.sel = null; changed = true; }
    return changed;
  }
  /* 탭·섹터가 바뀐 뒤에만 주소를 갱신한다(검색어 입력 같은 재그리기로 기록이 쌓이지 않게) */
  function syncHash() {
    var key = routeKey();
    if (key === HSH.last) return;
    HSH.last = key;
    if (HSH.muted) return;
    var want = hashForState();
    if (String(location.hash || '') === want) return;
    try { history.pushState({ cm: key }, '', want); }
    catch (e) { try { location.hash = want; } catch (e2) { } }
  }
  function onRoute() {
    var o = routeFromHash();
    var key = o ? o.tab + '|' + (o.tab === 'targets' ? o.sector : '') : 'targets|ALL';
    if (key === routeKey()) { HSH.last = key; return; }
    HSH.muted = true;
    if (o) applyRoute(o);
    else { S.tab = 'targets'; S.sector = 'ALL'; S.psq = 'ALL'; S.page = 1; S.sel = null; }
    HSH.last = routeKey();
    paint();
    HSH.muted = false;
  }

  /* ───────────────────────────── 공통 유틸 ───────────────────────────── */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function role() { try { return (window.naiMap && window.naiMap.role) ? window.naiMap.role() : 'external'; } catch (e) { return 'external'; } }
  function isAdmin() { return role() === 'admin'; }
  function toast(m, err) { if (window.naiToast) window.naiToast(m, err); }
  function token() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : null; }
  function eok(v) { if (v == null) return '—'; return Math.round(v).toLocaleString('ko-KR') + '억원'; }
  function pyeong(v) { if (v == null) return '—'; return Math.round(v).toLocaleString('ko-KR') + '평'; }
  /* 규모 열은 원문(scale_info)을 그대로 보여 줍니다 — 파싱한 평수는 정렬에만 씁니다 */
  function shortScale(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '미확보';
    return s.length > 30 ? s.slice(0, 29) + '…' : s;
  }

  /* ─────────────────────── ① assets → CM 대상 레코드 ─────────────────────── */
  function allAssets() {
    try { return (window.naiMap && window.naiMap.state && window.naiMap.state.assets) || []; } catch (e) { return []; }
  }
  function factsOf(a) {
    var f = a && a.facts;
    if (typeof f === 'string') { try { f = JSON.parse(f); } catch (e) { f = []; } }
    return Array.isArray(f) ? f : [];
  }
  function cmOf(a) {
    var o = { scope: '', main: 0, tags: [], when: '', reason: '', upd: '', st: '', memo: '', jupd: '', prev: '' };
    factsOf(a).forEach(function (x) {
      if (!x || !x.label) return;
      var L = String(x.label).replace(/\s/g, '');
      if (L === 'CM·대상') o.scope = String(x.value || '');
      else if (L === 'CM·주력') o.main = parseInt(x.value, 10) || 0;
      else if (L === 'CM·기준') o.tags = String(x.value || '').split(' · ').map(function (s) { return s.trim(); }).filter(Boolean);
      else if (L === 'CM·시점') o.when = String(x.value || '');
      else if (L === 'CM·근거') o.reason = String(x.value || '');
      else if (L === 'CM·갱신') o.upd = String(x.value || '');
      else if (L === 'CM·권역') o.zregion = String(x.value || '');
      else if (L === 'CM·용도') o.zuse = String(x.value || '');
      else if (L === 'CM·지구') o.zdis = String(x.value || '');
      else if (L === 'CM·대지') o.land = String(x.value || '');
      else if (L === 'CM·용적률') o.far = String(x.value || '');
      else if (L === 'CM·법정용적률') o.zlfar = String(x.value || '');
      else if (L === 'CM·상태') o.st = String(x.value || '');
      else if (L === 'CM·메모') o.memo = String(x.value || '');
      else if (L === 'CM·메모수정') o.jupd = String(x.value || '');
      else if (L === 'CM·메모이전') o.prev = String(x.value || '');
      else if (L === '평당가') o.psq = num(String(x.value || ''));
    });
    return o;
  }
  /* DB 평당가(매입 시점) — facts 의 '평당가' 우선, 없으면 price_info 문장에서 읽는다 */
  function psqValOf(a, c) {
    if (c && c.psq != null) return c.psq;
    var m = /평당\s*([\d,]+(?:\.\d+)?)\s*만원/.exec(String((a && a.price_info) || ''));
    return m ? num(m[1]) : null;
  }
  function psqLine(r) {
    if (!r || !r.psqTier) return '';
    var p = PSQ[r.psqTier];
    var head = r.psqVal != null ? '매입 평당 ' + Math.round(r.psqVal).toLocaleString('ko-KR') + '만원' : '평당가 미확보';
    if (r.psqTier === 'unv') return head + ' → 3단 판정 불가(추정하지 않음)';
    if (r.psqTier === 'core') return head + ' → 500↓ 코어(최우선) · 상한 600만원에 컨버전 공사비 포함';
    if (r.psqTier === 'pri') return head + ' → 550↓ 우선 검토 · 상한 600만원에 컨버전 공사비 포함';
    if (r.psqTier === 'ref') return head + ' → 600↓ 참고(넓게 본 범위, 500↓ 코어 미달) · 상한 600만원에 컨버전 공사비 포함';
    return head + ' → 600↑ 기준 외 · 상한 600만원에 컨버전 공사비 포함';
  }
  /* 자문사 딜(advisordata.js) — asset_id 로 연결된 건만 */
  function adviseOf(a) {
    var D = window.NAI_ADVISOR_DATA;
    if (!D || !D.deals || !a) return null;
    for (var i = 0; i < D.deals.length; i++) {
      var d = D.deals[i];
      if (d && d.asset_id && d.asset_id === a.id) return d;
    }
    return null;
  }
  var ADV_NAME = {
    jll: 'JLL', cbre: 'CBRE', cushman: '쿠시먼', savills: '세빌스', colliers: '컬리어스',
    deloitte: '딜로이트', kpmg: 'KPMG', pwc: 'PwC', ey: 'EY', zenstar: '젠스타', nai: 'NAI',
    shinyoung: '신영', etc: '기타'
  };
  var STAGE_KO = { tf: '티저·마케팅', rfp: 'RFP·입찰', ex: '우협', spa: '매매계약', done: '종결' };
  function advLabel(d) {
    if (!d) return '';
    var names = (d.advisors || []).map(function (k) { return ADV_NAME[k] || k; }).filter(Boolean);
    var st = STAGE_KO[d.stage] || '';
    if (!names.length) return st ? st + ' (자문사 미정)' : '자문사 미정';
    return names.join('·') + (st ? ' · ' + st : '');
  }

  /* 평수·금액 파싱 (assets 의 scale_info / price_info 는 자유 서식)
     연면적은 facts 의 '연면적' 값을 먼저 쓰고, 없으면 scale_info·notes 에서 가장 큰 평수를 잡는다 */
  function areaOf(a) {
    var f = factsOf(a).filter(function (x) { return String((x && x.label) || '').replace(/\s/g, '') === '연면적'; })[0];
    if (f) {
      var m0 = /([\d,]+(?:\.\d+)?)\s*평/.exec(String(f.value || ''));
      if (m0) return num(m0[1]);
      var m1 = /([\d,]+(?:\.\d+)?)\s*㎡/.exec(String(f.value || ''));
      if (m1) return num(m1[1]) / 3.3058;
    }
    var txt = [a.scale_info, a.notes].join(' ');
    var best = null, m, re = /([\d,]+(?:\.\d+)?)\s*(평|㎡)/g;
    while ((m = re.exec(txt))) {
      var v = num(m[1]); if (v == null) continue;
      var py = m[2] === '평' ? v : v / 3.3058;
      if (best == null || py > best) best = py;
    }
    return best;
  }
  function priceOf(a) {
    var m = /매입\s*([\d,]+(?:\.\d+)?)\s*억/.exec(String(a.price_info || ''));
    if (m) return num(m[1]);
    m = /([\d,]+(?:\.\d+)?)\s*억/.exec(String(a.price_info || ''));
    return m ? num(m[1]) : null;
  }
  function scaleBand(v) {
    if (v == null) return 'NA';
    if (v < 300) return 'S'; if (v < 1000) return 'M'; if (v < 3000) return 'L'; return 'XL';
  }

  /* ─────────────────────── ② 로컬 오버레이(대기열) ─────────────────────── */
  function overlay() { try { return JSON.parse(localStorage.getItem(OVERLAY_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function overlaySet(id, patch) {
    var o = overlay(); o[id] = Object.assign({}, o[id] || {}, patch);
    try { localStorage.setItem(OVERLAY_KEY, JSON.stringify(o)); } catch (e) { }
  }
  function queue() { try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]') || []; } catch (e) { return []; } }
  function queuePush(item) {
    var q = queue(); q.push(item);
    try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-200))); } catch (e) { }
  }

  /* ───────────────────────── ③ 대상 목록 만들기 ───────────────────────── */
  function targets() {
    var ov = overlay();
    var out = [];
    allAssets().forEach(function (a) {
      var c = cmOf(a);
      if (c.scope !== '사전마케팅') return;
      if (ov[a.id]) {
        if (ov[a.id].when) c.when = ov[a.id].when;
        if (ov[a.id].reason) c.reason = ov[a.id].reason;
      }
      var d = adviseOf(a);
      var pv = psqValOf(a, c);
      var grp = a.sector === 'logistics' ? grpOf(c.tags) : '';
      var tier = (a.sector === 'logistics' && grp === 'dn') ? psqTier(pv) : '';
      var area = areaOf(a), price = priceOf(a);
      var land = pyOf(c.land), far = farOf(c.far);
      if (far == null && land && area) far = area / land * 100;
      var psqCalc = (price != null && area) ? price * 1e4 / area : null;
      var landPsq = (price != null && land) ? price * 1e4 / land : null;
      var ceils = far ? CAP_ROWS.map(function (c) { return c * far / 100; }) : null;
      out.push({
        a: a, id: a.id, name: a.name || a.id,
        sector: a.sector, sectorLabel: (SECTOR[a.sector] || {}).label || a.sector,
        region: a.region || '', owner: a.owner_amc || '',
        area: area, price: price, priceText: a.price_info || '',
        psqVal: pv, psqTier: tier, psq: tier ? PSQ[tier] : null,
        grp: grp, grpLabel: grp ? GRP[grp].label : '', zregion: c.zregion || '', zuse: c.zuse || '',
        zdis: c.zdis || '', zlfar: c.zlfar || '',
        land: land, landText: c.land || '', far: far, farText: c.far || '',
        psqCalc: psqCalc, landPsq: landPsq, ceils: ceils,
        conv: (c.tags || []).indexOf('컨버전 가능') >= 0,
        tags: (c.tags || []).filter(function (t) { return !/^평당/.test(String(t)); }),
        when: c.when || '미확보', reason: c.reason || '',
        st: c.st || '', stKey: stKey(c.st), memo: c.memo || '', jupd: c.jupd || '', prev: c.prev || '',
        main: c.main || 0, upd: c.upd || '', advDeal: d,
        adv: d ? advLabel(d) : '', advSet: !!d,
        lat: num(a.lat), lng: num(a.lng)
      });
    });
    return out;
  }
  function excludedTargets() {
    var out = [];
    allAssets().forEach(function (a) {
      var c = cmOf(a);
      if (c.scope !== '제외') return;
      out.push({ a: a, id: a.id, name: a.name, sector: a.sector, reason: c.reason });
    });
    return out;
  }

  /* ───────────────────────── ④ 필터·정렬 ───────────────────────── */
  function filtered() {
    var arr = targets();
    var q = S.q.trim().toLowerCase();
    arr = arr.filter(function (r) {
      if (S.sector !== 'ALL' && r.sector !== S.sector) return false;
      if (S.adv === 'NONE' && r.advSet) return false;
      if (S.adv === 'SET' && !r.advSet) return false;
      if (S.region !== 'ALL' && r.region !== S.region) return false;
      if (S.scale !== 'ALL' && scaleBand(r.price) !== S.scale) return false;
      if (S.onlyMain && !r.main) return false;
      if (S.tags.length && !S.tags.every(function (t) { return r.tags.indexOf(t) >= 0; })) return false;
      if (S.psq !== 'ALL' && !(r.grp === 'dn' && r.psqTier === S.psq)) return false;
      if (S.st !== 'ALL' && stOf(r) !== S.st) return false;
      if (q) {
        var hay = [r.name, r.owner, r.region, r.reason, r.tags.join(' '), r.adv].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    arr.sort(function (x, y) {
      if (S.sort === 'main') {
        var mx = x.main || 999, my = y.main || 999;
        if (mx !== my) return mx - my;
        if ((x.price || 0) !== (y.price || 0)) return (y.price || 0) - (x.price || 0);
      } else if (S.sort === 'price') return (y.price || 0) - (x.price || 0);
      else if (S.sort === 'area') return (y.area || 0) - (x.area || 0);
      else if (S.sort === 'when') return String(x.when).localeCompare(String(y.when));
      return 0;
    });
    return arr;
  }

  /* ───────────────────────── ⑤ 매수자·SI 규칙 채점 ───────────────────────── */
  function apiGet(qs) {
    if (!SYNC_URL) return Promise.reject(new Error('no_sync'));
    var u = SYNC_URL + (SYNC_URL.indexOf('?') < 0 ? '?' : '&') + qs + '&token=' + encodeURIComponent(token());
    return fetch(u, { cache: 'no-store' }).then(function (r) { return r.json(); });
  }
  /* investors 시트 — 세션 검증 전에 부르면 빈 목록이 올 수 있어, 비어 있으면 몇 번 다시 시도합니다 */
  function loadInvestors(force, attempt) {
    attempt = attempt || 1;
    if (S.inv && S.inv.length) return;
    if (S.invLoading) return;
    if (S.invErr && !force) return;
    S.invLoading = true; S.invErr = '';
    apiGet('type=investors').then(function (j) {
      var items = (j && j.ok && (j.investors || j.items || j.data)) || [];
      if (items.length) { S.inv = items; S.invAttempts = 0; }
      else if (attempt < 12) { S.invLoading = false; setTimeout(function () { loadInvestors(true, attempt + 1); }, 2500); return; }
      else S.invErr = '투자자 DB를 불러오지 못했습니다 — 잠시 뒤 다시 시도해 주세요.';
    }).catch(function () {
      if (attempt < 12) { S.invLoading = false; setTimeout(function () { loadInvestors(true, attempt + 1); }, 2500); return; }
      S.invErr = '불러오지 못했습니다';
    }).then(function () {
      if (S.inv && S.inv.length) { S.invLoading = false; paint(); }   /* 요약·보드 숫자도 함께 갱신 */
    });
  }
  function loadArticles(force) {
    if (S.arts || S.artsLoading) return;
    if (S.artsErr && !force) return;
    S.artsLoading = true; S.artsErr = '';
    apiGet('type=articles').then(function (j) {
      if (j && j.ok) S.arts = (j.items || j.data || []).filter(function (x) { return String(x.status || '공개') !== '비공개'; });
      else S.artsErr = '불러오지 못했습니다';
    }).catch(function () { S.artsErr = '불러오지 못했습니다'; })
      .then(function () { S.artsLoading = false; paint(); });   /* 최근 아티클·섹터 이슈도 함께 갱신 */
  }
  function yearOf(d) { var y = parseInt(d.year, 10); return isFinite(y) ? y : 0; }
  function amountOf(d) {
    var a = d.amount;
    if (typeof a === 'number') return a;
    var m = /([\d,]+(?:\.\d+)?)/.exec(String(a || ''));
    return m ? num(m[1]) : null;
  }
  /* 우선순위: 최근 사례(2025~2026) + 거래 규모 + 권역 적합 + 역할 명확성 */
  function scoreBuyer(d) {
    var sc = 0, why = [];
    var y = yearOf(d);
    if (y >= 2025) { sc += 3; why.push('최근 ' + y + '년 사례'); }
    else if (y === 2024) { sc += 2; why.push('2024년 사례'); }
    else if (y) { sc += 1; }
    var amt = amountOf(d);
    if (amt != null) {
      if (amt >= 3000) { sc += 3; why.push('3,000억원 이상'); }
      else if (amt >= 1000) { sc += 2; why.push('1,000억원 이상'); }
      else if (amt >= 300) { sc += 1; }
    }
    if (d.case_info) { sc += 1; }
    if (d.email || d.contact) { sc += 1; why.push('컨택 보유'); }
    /* 🧭 판정 근거(2026-12-16) — 여력·연락 신선도만 점수에 더합니다(딜별 1차/2차는 여기서 쓰지 않음) */
    try {
      var EV = window.NAI_INV_EVIDENCE;
      if (EV && EV.get) {
        var rec = EV.get(d.id);
        if (rec) {
          if (rec.cap && rec.cap.fund) { sc += 1; why.push('여력 확인'); }
          if (rec.contact && rec.contact.level === '장기') { sc -= 1; why.push('연락 장기 경과'); }
        }
      }
    } catch (eEv) { /* noop */ }
    return { sc: sc, why: why };
  }
  /* 같은 회사(운용사·SI)가 펀드·담당자별로 여러 줄 있어 회사 단위로 묶습니다 */
  function coKey(name) {
    return String(name || '').replace(/\(주\)|㈜|주식회사|그룹|홀딩스/g, '').replace(/[^0-9A-Za-z가-힣]/g, '').toLowerCase();
  }
  function buyers() {
    var inv = S.inv || [];
    var map = {}, order = [];
    inv.forEach(function (d) {
      var k = String(d.kind || '');
      if (['office_si', 'blind_fund', 'reit_foreign', 'pension_lp', 'fi', 'logistics_shipper', 'shipper', 'hotel', 'dc_op'].indexOf(k) < 0) return;
      var sc = scoreBuyer(d);
      var kindKo = {
        office_si: 'SI·사옥', blind_fund: '블라인드펀드', reit_foreign: '리츠·외국계', pension_lp: '연기금·LP',
        fi: 'FI', logistics_shipper: '물류 화주', shipper: '화주', hotel: '호텔 운영·투자', dc_op: 'DC 운영'
      }[k] || k;
      var key = coKey(d.company) || ('x' + order.length);
      var best = {
        id: d.id, company: d.company || '', industry: d.industry || '', kind: k, kindKo: kindKo,
        region: d.region || '', role: d.role || '', caseInfo: d.case_info || '',
        amount: amountOf(d), year: yearOf(d), contact: d.contact || '', title: d.title || '',
        email: d.email || '', phone: d.phone || '', score: sc.sc, why: sc.why,
        hasContact: !!(d.email || d.phone || d.contact)
      };
      if (!map[key]) { best.n = 1; best.contacts = []; best.kinds = {}; map[key] = best; order.push(key); }
      var m = map[key];
      m.n += 1;
      m.kinds[kindKo] = 1;
      if (sc.sc > m.score) { var keepN = m.n, keepC = m.contacts, keepK = m.kinds; Object.assign(m, best); m.n = keepN; m.contacts = keepC; m.kinds = keepK; }
      if (d.contact && m.contacts.indexOf(d.contact) < 0) m.contacts.push(d.contact + (d.title ? ' ' + d.title : ''));
      if (!m.email && d.email) m.email = d.email;
      if (!m.phone && d.phone) m.phone = d.phone;
      if (d.email || d.phone || d.contact) m.hasContact = true;
      if (amountOf(d) != null && (m.amount == null || amountOf(d) > m.amount)) m.amount = amountOf(d);
      if (yearOf(d) > m.year) m.year = yearOf(d);
      if (!m.caseInfo && d.case_info) m.caseInfo = d.case_info;
    });
    var out = order.map(function (k) {
      var m = map[k];
      m.kindKo = Object.keys(m.kinds).join('·');
      m.contactLabel = m.contacts.length ? m.contacts[0] : (m.email || '');
      return m;
    });
    out.sort(function (x, y) { return y.score - x.score || (y.amount || 0) - (x.amount || 0); });
    return out;
  }

  /* SI 3분류 — ① 성장산업 축 ② 부동산 다보유 ③ 경영권 승계 준비·진행 */
  var GROWTH = /(반도체|AI|인공지능|소프트웨어|플랫폼|인터넷|게임|엔터|바이오|제약|헬스|2차전지|배터리|로봇|방산|우주|항공|데이터|클라우드|통신|전기차|친환경|에너지|신소재|IT)/;
  var HOLDING = /(건설|유통|백화점|마트|식품|식음료|화학|철강|조선|중공업|자동차|타이어|시멘트|제지|섬유|지주|물류|부동산|호텔|리조트|면세|주류|담배|농협|수협|축협)/;
  function siClass(d) {
    var ind = String(d.industry || '') + ' ' + String(d.case_info || '');
    if (/^승계\s*(완료|진행|준비)/.test(String(d.role || ''))) return 'succ';
    if (/승계|가업|오너 2세|2세 경영|지분 승계/.test(String(d.case_info || '') + ' ' + String(d.notes || ''))) return 'succ';
    if (GROWTH.test(ind)) return 'growth';
    if (HOLDING.test(ind)) return 'holding';
    return 'etc';
  }
  /* 승계 단계 — investors 시트 role 값('승계 완료'·'승계 진행'·'승계 준비')을 그대로 읽습니다 */
  function succStage(d) {
    var r = String(d.role || '');
    if (/완료/.test(r)) return 'done';
    if (/진행/.test(r)) return 'going';
    if (/준비/.test(r)) return 'prep';
    var t = String(d.case_info || '') + ' ' + String(d.notes || '');
    if (/승계\s*완료|승계를\s*마무리|승계\s*마감/.test(t)) return 'done';
    if (/승계\s*준비|경영수업|사내이사\s*선임|입사/.test(t)) return 'prep';
    return 'going';
  }
  /* notes의 '부동산: …' 구간과 '계열 컨택: …' 구간을 나눠 씁니다 — 부동산 설명 안의 '·'는 구분자가 아니라 나열입니다 */
  function succProps(d) {
    var n = String(d.notes || '');
    var m = /부동산\s*:\s*([\s\S]*?)(?:\s*·\s*계열\s*컨택\s*:|$)/.exec(n);
    var c = /계열\s*컨택\s*:\s*([\s\S]+)$/.exec(n);
    var prop = m ? m[1].replace(/\s*·\s*$/, '').replace(/\s*·\s*컨택\s*미보유[\s\S]*$/, '').trim() : '';
    return { prop: prop, via: c ? c[1].trim() : '' };
  }
  function succLinks(d) {
    return String(d.source || '').split(/\s+/).map(function (u) { return u.trim(); })
      .filter(function (u) { return /^https?:\/\//.test(u); });
  }
  function hostOf(u) {
    var m = /^https?:\/\/([^\/]+)/.exec(String(u || ''));
    return m ? m[1].replace(/^www\./, '') : 'link';
  }
  /* 내부(CM팀) 세션은 전화번호를 '비공개'로 내려줍니다 — 실제 번호가 있을 때만 컨택 보유로 셉니다 */
  function realPhone(p) {
    var s = String(p || '').replace(/[^0-9]/g, '');
    return s.length >= 7;
  }
  function siList() {
    var inv = (S.inv || []).filter(function (d) {
      if (String(d.kind) !== 'office_si') return false;
      /* 부동산 중개법인·개인 사무소는 SI(수요자)가 아니므로 제외 */
      if (/중개/.test(String(d.industry || ''))) return false;
      return true;
    });
    /* 승계 국면 행을 먼저 처리합니다 — 같은 회사가 일반 SI 행으로도 있으면 승계 행이 이깁니다 */
    inv.sort(function (a, b) { return (siClass(b) === 'succ' ? 1 : 0) - (siClass(a) === 'succ' ? 1 : 0); });
    var out = [], seen = {};
    inv.forEach(function (d) {
      var blkP = cmBlkParse(d.notes);
      d = Object.assign({}, d, { notes: blkP.base });
      var ck = coKey(d.company);
      if (ck && seen[ck]) {
        seen[ck].n += 1;
        if (!seen[ck].hasContact && (d.contact || d.email || realPhone(d.phone))) {
          seen[ck].hasContact = true; seen[ck].contact = d.contact || seen[ck].contact;
          seen[ck].title = seen[ck].title || d.title || ''; seen[ck].email = seen[ck].email || d.email || '';
          seen[ck].phone = seen[ck].phone || d.phone || '';
        }
        return;
      }
      var cls = siClass(d);
      var sp = succProps(d);
      out.push({
        id: d.id, company: d.company || '', industry: d.industry || '', region: d.region || '',
        cls: cls, caseInfo: d.case_info || '', amount: amountOf(d), year: yearOf(d),
        contact: d.contact || '', title: d.title || '', email: d.email || '', phone: d.phone || '',
        hasContact: !!(d.contact || d.email || realPhone(d.phone)),
        stage: cls === 'succ' ? succStage(d) : '', props: sp.prop, via: sp.via,
        links: cls === 'succ' ? succLinks(d) : [], notesText: d.notes || '', cm: blkP.d || {},
        basis: cls === 'growth' ? '업종: ' + (d.industry || '미기재')
          : cls === 'holding' ? '업종: ' + (d.industry || '미기재') + ' · 부동산 보유 업종'
            : cls === 'succ' ? '승계 관련 기재' : '분류 미확정',
        score: scoreBuyer(d).sc, n: 1
      });
      if (ck) seen[ck] = out[out.length - 1];
    });
    out.sort(function (x, y) { return (y.caseInfo ? 1 : 0) - (x.caseInfo ? 1 : 0) || (y.hasContact ? 1 : 0) - (x.hasContact ? 1 : 0) || y.score - x.score; });
    return out;
  }

  /* 아티클 — 대상 자산·섹터와 연결 */
  function newsFor() {
    var arts = (S.arts || []).slice();
    var tg = targets();
    var byName = tg.map(function (t) { return { t: t, key: String(t.name).replace(/\(.*?\)/g, '').trim() }; })
      .filter(function (x) { return x.key && x.key.length >= 2; });
    return arts.map(function (a) {
      var hit = [];
      var body = String(a.title || '') + ' ' + String(a.summary || '');
      byName.forEach(function (x) { if (body.indexOf(x.key) >= 0) hit.push(x.t); });
      return { art: a, hits: hit };
    }).sort(function (x, y) {
      return (y.hits.length - x.hits.length) || String(y.art.date || '').localeCompare(String(x.art.date || ''));
    });
  }

  /* ───────────────────────── ⑥ 지도 ───────────────────────── */
  function loadKakao(key) {
    return new Promise(function (resolve, reject) {
      if (window.kakao && window.kakao.maps && window.kakao.maps.Map) return resolve();
      var existing = document.getElementById('kakaoSdk');
      var onReady = function () { try { window.kakao.maps.load(function () { resolve(); }); } catch (e) { reject(e); } };
      if (existing) { existing.addEventListener('load', onReady); return; }
      var s = document.createElement('script');
      s.id = 'kakaoSdk';
      s.async = true;
      s.src = 'https://dapi.kakao.com/v2/maps/sdk.js?appkey=' + encodeURIComponent(key) + '&libraries=services,clusterer&autoload=false';
      s.onload = onReady;
      s.onerror = function () { reject(new Error('SDK_LOAD_FAIL')); };
      document.head.appendChild(s);
    });
  }
  function drawMap(rows) {
    var el = $('#cmMap');
    if (!el) return;
    var key = String(CFG.KAKAO_JS_KEY || '').trim();
    if (!key) { el.innerHTML = '<div class="cm-mapnote">지도 키가 없어 미리보기로 표시합니다.</div>'; drawPreview(el, rows); return; }
    loadKakao(key).then(function () {
      var pts = rows.filter(function (r) { return r.lat && r.lng; });
      var center = pts.length ? new kakao.maps.LatLng(pts[0].lat, pts[0].lng) : new kakao.maps.LatLng(37.5665, 126.9780);
      /* 다시 그릴 때 #cmMap 컨테이너가 새로 만들어지므로, 이전 지도는 버리고 새로 만듭니다 */
      if (S.map && S.mapEl !== el) { S.map = null; S.mapObjs = []; }
      if (!S.map) {
        S.map = new kakao.maps.Map(el, { center: center, level: 8 });
        S.mapEl = el;
        S.mapObjs = [];
      } else {
        S.map.relayout();
      }
      (S.mapObjs || []).forEach(function (o) { try { o.setMap(null); } catch (e) { } });
      S.mapObjs = [];
      var bounds = new kakao.maps.LatLngBounds();
      pts.forEach(function (r) {
        var col = (SECTOR[r.sector] || {}).color || '#334155';
        var isMain = isAdmin() && r.main;
        var pos = new kakao.maps.LatLng(r.lat, r.lng);
        bounds.extend(pos);
        var mk = new kakao.maps.Marker({
          position: pos, map: S.map,
          title: r.name
        });
        mk.__id = r.id;
        kakao.maps.event.addListener(mk, 'click', function () { selectRow(r.id, true); });
        S.mapObjs.push(mk);
        var lbl = document.createElement('div');
        lbl.className = 'cm-pin' + (isMain ? ' is-main' : '') + (S.sel === r.id ? ' is-sel' : '');
        lbl.style.borderColor = col;
        lbl.innerHTML = '<i style="background:' + col + '"></i>' + (isMain ? '<b>★</b>' : '');
        lbl.title = r.name;
        var ov = new kakao.maps.CustomOverlay({ position: pos, content: lbl, yAnchor: 1.4, map: S.map });
        S.mapObjs.push(ov);
      });
      if (pts.length > 1) S.map.setBounds(bounds);
      else if (pts.length === 1) S.map.setLevel(6);
    }).catch(function () {
      el.innerHTML = '<div class="cm-mapnote">지도를 불러오지 못했습니다. 목록으로 확인해 주세요.</div>';
    });
  }
  /* 지도 키가 없을 때: 좌표를 등거리 투영해 점으로 찍는 미리보기 */
  function drawPreview(el, rows) {
    var pts = rows.filter(function (r) { return r.lat && r.lng; });
    if (!pts.length) { el.innerHTML = '<div class="cm-mapnote">좌표가 있는 대상이 없습니다.</div>'; return; }
    var lats = pts.map(function (r) { return r.lat; }), lngs = pts.map(function (r) { return r.lng; });
    var n = Math.min.apply(null, lats), s = Math.max.apply(null, lats), w = Math.min.apply(null, lngs), e = Math.max.apply(null, lngs);
    el.innerHTML = '<div class="cm-preview">' + pts.map(function (r) {
      var x = e === w ? 50 : (r.lng - w) / (e - w) * 92 + 4;
      var y = s === n ? 50 : (s - r.lat) / (s - n) * 88 + 6;
      var col = (SECTOR[r.sector] || {}).color || '#334155';
      return '<button class="cm-dot" data-id="' + esc(r.id) + '" style="left:' + x + '%;top:' + y + '%;background:' + col + '" title="' + esc(r.name) + '"></button>';
    }).join('') + '</div>';
  }

  /* ───────────────────────── ⑦ 그리기 ───────────────────────── */
  function shellHtml() {
    return '' +
      '<div class="cm-wrap">' +
      '<div id="cmSummary" class="cm-sum"></div>' +
      '<nav class="cm-tabs" role="tablist">' +
      tabBtn('targets', '🎯 사전 마케팅 대상', targets().length) +
      tabBtn('buyers', '🏦 고객사(매수자) 타겟', '') +
      tabBtn('corp', '🏢 기업 바이사이드', corpCount()) +
      tabBtn('si', '🏭 SI 3분류', '') +
      tabBtn('board', '🧭 섹터·회의 보드', '') +
      tabBtn('news', '📰 아티클', '') +
      tabBtn('basis', 'ℹ️ 기준·제외', '') +
      '</nav>' +
      '<div id="cmBody" class="cm-body"></div>' +
      '</div>';
  }
  function tabBtn(k, label, n) {
    return '<button class="cm-tab' + (S.tab === k ? ' is-on' : '') + '" data-cmtab="' + k + '" role="tab" aria-selected="' + (S.tab === k) + '">' +
      label + (n ? ' <em>' + n + '</em>' : '') + '</button>';
  }

  function paint() {
    var sum = $('#cmSummary');
    if (sum) sum.innerHTML = summaryHtml();
    var b = $('#cmBody');
    if (!b) return;
    if (S.tab === 'targets') b.innerHTML = targetsHtml();
    else if (S.tab === 'buyers') b.innerHTML = buyersHtml();
    else if (S.tab === 'corp') b.innerHTML = corpHtml();
    else if (S.tab === 'si') b.innerHTML = siHtml();
    else if (S.tab === 'board') b.innerHTML = boardHtml();
    else if (S.tab === 'news') b.innerHTML = newsHtml();
    else b.innerHTML = basisHtml();
    $$('.cm-tab').forEach(function (x) {
      var on = x.getAttribute('data-cmtab') === S.tab;
      x.classList.toggle('is-on', on);
      x.setAttribute('aria-selected', on ? 'true' : 'false');   /* 해시로 탭이 바뀌어도 스크린리더가 따라오게 */
    });
    /* 기업 바이사이드 탭 인원수는 투자자 DB 로드 뒤에 확정됩니다 */
    var bsTab = document.querySelector('.cm-tab[data-cmtab="corp"]');
    if (bsTab && S.inv && S.inv.length) {
      var bsN = corpCount();
      var bsEm = bsTab.querySelector('em');
      if (bsN) {
        if (!bsEm) { bsEm = document.createElement('em'); bsTab.appendChild(document.createTextNode(' ')); bsTab.appendChild(bsEm); }
        bsEm.textContent = bsN;
      }
    }
    if (S.tab === 'targets') { drawMap(filtered()); }
    if ((S.tab === 'buyers' || S.tab === 'corp' || S.tab === 'si') && (!S.inv || !S.inv.length)) loadInvestors(true);
    if (S.tab === 'news' && !S.arts) loadArticles();
    syncHash();
  }

  /* ⑦-1 대상 */
  function targetsHtml() {
    var rows = filtered();
    var all = targets();
    var tagPool = {};
    all.forEach(function (r) { r.tags.forEach(function (t) { tagPool[t] = (tagPool[t] || 0) + 1; }); });
    var tagList = Object.keys(tagPool).sort(function (a, b) { return tagPool[b] - tagPool[a]; });
    var regions = {};
    all.forEach(function (r) { if (r.region) regions[r.region] = 1; });
    var logi = all.filter(function (r) { return r.sector === 'logistics'; });
    var logiDn = logi.filter(function (r) { return r.grp === 'dn'; });

    return '' +
      '<div class="cm-filters">' +
      '<div class="cm-frow">' +
      '<div class="cm-chips" role="group" aria-label="섹터">' +
      '<button class="cm-chip' + (S.sector === 'ALL' ? ' is-on' : '') + '" data-cmsec="ALL">전체 <em>' + all.length + '</em></button>' +
      SECTORS.map(function (k) {
        var n = all.filter(function (r) { return r.sector === k; }).length;
        if (!n) return '';
        return '<button class="cm-chip' + (S.sector === k ? ' is-on' : '') + '" data-cmsec="' + k + '" style="--c:' + SECTOR[k].color + '">' +
          SECTOR[k].icon + ' ' + SECTOR[k].label + ' <em>' + n + '</em></button>';
      }).join('') +
      '</div>' +
      '<div class="cm-fright">' +
      '<label class="cm-f">자문사<select id="cmAdv"><option value="ALL">전체</option><option value="NONE"' + (S.adv === 'NONE' ? ' selected' : '') + '>미선정</option><option value="SET"' + (S.adv === 'SET' ? ' selected' : '') + '>선정(제외 후보)</option></select></label>' +
      '<label class="cm-f">권역<select id="cmRegion"><option value="ALL">전체</option>' +
      Object.keys(regions).sort().map(function (r) { return '<option value="' + esc(r) + '"' + (S.region === r ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="cm-f">규모<select id="cmScale">' +
      [['ALL', '전체'], ['S', '300억원 미만'], ['M', '300~1,000억원'], ['L', '1,000~3,000억원'], ['XL', '3,000억원 이상']].map(function (p) {
        return '<option value="' + p[0] + '"' + (S.scale === p[0] ? ' selected' : '') + '>' + p[1] + '</option>';
      }).join('') + '</select></label>' +
      '<label class="cm-f">정렬<select id="cmSort">' +
      [['main', '주력→규모'], ['price', '규모 큰 순'], ['area', '면적 큰 순'], ['when', '시점 순']].map(function (p) {
        return '<option value="' + p[0] + '"' + (S.sort === p[0] ? ' selected' : '') + '>' + p[1] + '</option>';
      }).join('') + '</select></label>' +
      '<input id="cmQ" class="cm-search" type="search" placeholder="물건명 · 운용사 · 근거 검색" value="' + esc(S.q) + '">' +
      (isAdmin() ? '<button class="cm-toggle' + (S.onlyMain ? ' is-on' : '') + '" id="cmOnlyMain">★ 주력만</button>' : '') +
      '<button class="cm-toggle' + (S.big ? ' is-on' : '') + '" id="cmBig">지도 크게</button>' +
      '</div></div>' +
      '<div class="cm-chips cm-tagchips" role="group" aria-label="선별 기준">' +
      '<span class="cm-chiplbl">기준</span>' +
      tagList.map(function (t) {
        return '<button class="cm-chip cm-tag' + (S.tags.indexOf(t) >= 0 ? ' is-on' : '') + '" data-cmtag="' + esc(t) + '">' + esc(t) + ' <em>' + tagPool[t] + '</em></button>';
      }).join('') +
      '</div>' +
      '<div class="cm-chips cm-stchips" role="group" aria-label="판단 상태">' +
      '<span class="cm-chiplbl">판단<em>회의에서 붙인 상태 — 누르면 그 상태만</em></span>' +
      '<button class="cm-chip' + (S.st === 'ALL' ? ' is-on' : '') + '" data-cmst="ALL">전체 <em>' + all.length + '</em></button>' +
      ST.map(function (x) {
        var n = all.filter(function (r) { return stOf(r) === x.k; }).length;
        if (x.k === 'none' && !n) return '';
        return '<button class="cm-chip cm-stchip st-' + x.k + (S.st === x.k ? ' is-on' : '') + '" data-cmst="' + x.k + '" title="' + esc(x.hint) + '">' + esc(x.label) + ' <em>' + n + '</em></button>';
      }).join('') +
      '</div>' +
      '<div class="cm-chips cm-psqchips" role="group" aria-label="물류 권역·용도 기준">' +
      '<span class="cm-chiplbl">물류 권역·용도<em>용도지역·지가 수준이 다르면 같은 평당으로 못 잼</em></span>' +
      '<button class="cm-chip cm-grp' + (grpSel() ? '' : ' is-on') + '" data-cmgrp="ALL">전체 <em>' + logi.length + '</em></button>' +
      ['dn', 'ind', 'unc'].map(function (k) {
        var n = logi.filter(function (r) { return r.grp === k; }).length;
        if (!n) return '';
        return '<button class="cm-chip cm-grp' + (grpSel() === k ? ' is-on' : '') + '" data-cmgrp="' + k + '" title="' + esc(GRP[k].desc) + '">' + esc(GRP[k].label) + ' <em>' + n + '</em></button>';
      }).join('') +
      '</div>' +
      '<div class="cm-chips cm-psqchips" role="group" aria-label="물류 평당 3단">' +
      '<span class="cm-chiplbl">물류 평당 3단<em>관리지역(계획관리) 기준 · 600만원 상한에 컨버전 공사비 포함</em></span>' +
      [['ALL', '전체']].concat(PSQ_ORDER.map(function (k) { return [k, PSQ[k].short]; })).map(function (p) {
        var n = p[0] === 'ALL' ? logiDn.length : logiDn.filter(function (r) { return r.psqTier === p[0]; }).length;
        if (p[0] !== 'ALL' && !n) return '';
        return '<button class="cm-chip cm-psq' + (S.psq === p[0] ? ' is-on' : '') + '" data-cmpsq="' + p[0] + '" title="' + esc(p[0] === 'ALL' ? '관리지역·계획관리 기준 3단 전체' : PSQ[p[0]].desc) + '">' + esc(p[1]) + ' <em>' + n + '</em></button>';
      }).join('') +
      '</div>' +
      '</div>' +
      '<div class="cm-split' + (S.big ? ' is-big' : '') + '">' +
      '<div class="cm-mapwrap"><div id="cmMap" class="cm-map"></div>' +
      '<div class="cm-legend">' + SECTORS.map(function (k) {
        return '<span><i style="background:' + SECTOR[k].color + '"></i>' + SECTOR[k].label + '</span>';
      }).join('') + (isAdmin() ? '<span class="cm-star">★ 메인 타겟</span>' : '') + '</div></div>' +
      '<div class="cm-listwrap">' +
      '<div class="cm-listhead"><b>' + rows.length + '건</b><span>' + (S.sector === 'ALL' ? '전 섹터' : SECTOR[S.sector].label) +
      (S.adv === 'NONE' ? ' · 자문사 미선정' : S.adv === 'SET' ? ' · 자문사 선정' : '') + '</span></div>' +
      (rows.length ? '<table class="cm-tbl"><thead><tr>' +
        (isAdmin() ? '<th class="c-main">주력</th>' : '') +
        '<th>물건</th><th class="c-sec">섹터</th><th class="c-num">규모</th><th class="c-num">금액</th><th class="c-when">시점</th><th>기준</th><th class="c-adv">자문사</th></tr></thead><tbody>' +
        rows.map(rowHtml).join('') + '</tbody></table>' : '<p class="cm-empty">조건에 맞는 대상이 없습니다. 필터를 풀어 보세요.</p>') +
      '</div></div>';
  }
  function stBadge(r) {
    var k = stOf(r);
    if (k === 'none') return '';
    return ' <span class="cm-st st-' + k + '">' + esc(stLabel(k)) + '</span>';
  }
  function rowHtml(r) {
    var col = (SECTOR[r.sector] || {}).color || '#334155';
    var main = isAdmin() && r.main;
    var badge = r.psqTier ? '<span class="cm-psqtag ' + PSQ[r.psqTier].cls + '" title="' + esc(psqLine(r)) + '">' +
      (r.psqTier === 'unv' ? '평당 미확보' : (r.psqVal != null ? '평당 ' + Math.round(r.psqVal).toLocaleString('ko-KR') + '만원' : '평당가 미확보') +
        '<em>' + esc(PSQ[r.psqTier].short) + '</em>') + '</span>' : '';
    return '<tr class="cm-row' + (S.sel === r.id ? ' is-sel' : '') + (main ? ' is-main' : '') + '" data-id="' + esc(r.id) + '">' +
      (isAdmin() ? '<td class="c-main">' + (r.main ? '<span class="cm-star">★' + (r.main < 10 ? ' ' + r.main : '') + '</span>' : '') + '</td>' : '') +
      '<td class="c-name"><b>' + esc(r.name) + '</b>' + stBadge(r) + '<span>' + esc(r.owner) + (r.region ? ' · ' + esc(r.region) : '') + '</span></td>' +
      '<td class="c-sec"><span class="cm-dotlbl" style="--c:' + col + '">' + (SECTOR[r.sector] || {}).icon + '</span></td>' +
      '<td class="c-num"><span title="' + esc((r.a && r.a.scale_info) || '') + '">' + esc(shortScale(r.a && r.a.scale_info)) + '</span></td>' +
      '<td class="c-num">' + (r.price != null ? eok(r.price) : '미확보') + '</td>' +
      '<td class="c-when">' + esc(r.when) + '</td>' +
      '<td class="c-tags">' + badge + r.tags.map(function (t) { return '<span class="cm-tg">' + esc(t) + '</span>'; }).join('') + '</td>' +
      '<td class="c-adv">' + (r.advSet ? '<span class="cm-advset">' + esc(r.adv) + '</span>' : '<span class="cm-advnone">미선정</span>') + '</td>' +
      '</tr>' +
      (S.sel === r.id ? detailRow(r) : '');
  }
  function detailRow(r) {
    var a = r.a;
    return '<tr class="cm-detail"><td colspan="' + (isAdmin() ? 8 : 7) + '">' +
      '<div class="cm-dbox">' +
      '<div class="cm-dgrid">' +
      '<div><span>주소</span><b>' + esc(a.address || '—') + '</b></div>' +
      '<div><span>규모</span><b>' + esc(a.scale_info || '—') + '</b></div>' +
      '<div><span>금액</span><b>' + esc(a.price_info || '미확보') + '</b></div>' +
      '<div><span>진행 상태</span><b>' + esc(a.status || '—') + ' · ' + esc(a.status_group || '—') + '</b></div>' +
      '<div><span>만기 표시</span><b>' + esc(a.maturity_schedule || '미기재') + '</b></div>' +
      '<div><span>임차인</span><b>' + esc(a.tenants || '미확보') + '</b></div>' +
      '</div>' +
      '<p class="cm-dreason"><b>선별 근거</b> ' + esc(r.reason || '—') + '</p>' +
      logiBox(r) +
      (r.advDeal ? '<p class="cm-dadv"><b>자문사 진행</b> ' + esc(r.adv) + ' <em>' + esc(r.advDeal.point || '') + '</em></p>' : '') +
      '<p class="cm-dnote">비고 · ' + esc(a.notes || '—') + '</p>' +
      judgeBox(r) +
      '<div class="cm-dacts">' +
      (isAdmin() ? '<button class="cm-btn" data-cmact="edit" data-id="' + esc(r.id) + '">✏️ CM 시점·근거 수정</button>' : '') +
      '<span class="cm-upd">CM 갱신 ' + esc(r.upd || '—') + '</span>' +
      '</div>' +
      (S.edit === r.id ? editBox(r) : '') +
      '</div></td></tr>';
  }

  /* ─────────────── 자산별 판단(상태·메모) — 팀 회의용 (2026-12-12) ───────────────
     저장 : assets 시트 facts 의 CM·상태 · CM·메모 · CM·메모수정 · CM·메모이전
     · 서버 upsert_ 는 넘긴 자산 객체로 그 행 전체를 다시 쓰므로(toRow_), 읽어 온
       필드를 **그대로** 모두 담아 보냅니다 — 메모·상태만 바꾸고 다른 열은 보존.
     · 직전 값 1건은 CM·메모이전 에 남깁니다. */
  function judgeDraft(r) {
    var d = S.jd;
    if (d && d.id === r.id) return d;
    return { id: r.id, st: stOf(r), memo: r.memo || '', who: S.who || '' };
  }
  function judgeBox(r) {
    var d = judgeDraft(r);
    var on = ST.filter(function (x) { return x.k === d.st; })[0] || ST.filter(function (x) { return x.k === 'none'; })[0] || ST[ST.length - 1];
    return '<div class="cm-judge">' +
      '<div class="cm-judge-h"><span>팀 판단</span><b class="cm-st st-' + on.k + '">' + esc(on.label) + '</b>' +
      '<em>' + (r.jupd ? '최근 수정 ' + esc(r.jupd) : '수정 기록 없음') + '</em></div>' +
      '<div class="cm-stbtns">' + ST.map(function (x) {
        return '<button class="cm-stbtn st-' + x.k + (d.st === x.k ? ' is-on' : '') + '" data-cmact="jst" data-v="' + x.k + '" data-id="' + esc(r.id) + '" title="' + esc(x.hint) + '">' + esc(x.label) + '</button>';
      }).join('') + '</div>' +
      '<label class="cm-jmemo"><span>메모 — 근거·질문·준비할 것</span><textarea id="cmMemo" rows="3" data-id="' + esc(r.id) + '" placeholder="예) 임대차 만기 2027-06 확인 · NOC 4.2% 사례 대비 낮음 · 매도인 의사 타진 필요">' + esc(d.memo) + '</textarea></label>' +
      '<div class="cm-jrow">' +
      '<label class="cm-jwho">작성자<input id="cmWho" value="' + esc(d.who || '') + '" placeholder="이니셜 (선택)"></label>' +
      '<button class="cm-btn cm-btn-p" data-cmact="jsave" data-id="' + esc(r.id) + '">판단 저장</button>' +
      '<button class="cm-btn" data-cmact="jreset" data-id="' + esc(r.id) + '">되돌리기</button>' +
      '</div>' +
      (S.jmsg ? '<p class="cm-jmsg ' + (S.jmsg.ok ? 'is-ok' : 'is-err') + '">' + esc(S.jmsg.text) + '</p>' : '') +
      (r.prev ? '<p class="cm-jprev"><b>직전 기록</b> ' + esc(r.prev) + '</p>' : '') +
      '<p class="cm-hint">저장하면 시트 assets 의 facts(CM·상태·CM·메모·CM·메모수정)에 기록됩니다 — 수정 이력과 직전 값 1건이 남고, 삭제는 하지 않습니다(상태를 <b>패스</b>로 바꾸는 것으로 끝).</p>' +
      '</div>';
  }
  /* 물류 상세 — 권역·용도지역·대지/용적률·두 기준(연면적 평당 / 대지 평당)·역산 판정 */
  function logiVerdict(r) {
    if (r.grp === 'dn') {
      if (!r.psqTier || r.psqTier === 'unv') return '3단 판정 보류(평당가 미확보) · 용도지역 ' + (r.zuse || '미확보');
      return PSQ[r.psqTier].short + (r.zuse ? ' · ' + r.zuse + ' 확인' : ' · 용도지역 미확보 → 잠정');
    }
    if (r.grp === 'ind') {
      if (!r.landPsq || !r.ceils) return '역산 판정 보류(대지면적·용적률 미확보) · 용도지역 ' + (r.zuse || '미확보');
      var hit = null;
      for (var i = 0; i < CAP_ROWS.length; i++) if (r.landPsq <= r.ceils[i]) { hit = CAP_ROWS[i]; break; }
      var zt = r.zuse ? ' · ' + r.zuse : '';
      if (hit === 500) return '역산: 500↓ 성립(대지 평당 상한 ' + won(r.ceils[0]) + ' 이내)' + zt;
      if (hit === 550) return '역산: 500↓ 초과~550↓ 성립(상한 ' + won(r.ceils[1]) + ')' + zt;
      if (hit === 600) return '역산: 550↓ 초과~600↓ 성립(상한 ' + won(r.ceils[2]) + ')' + zt;
      return '역산: 600↓ 상한(' + won(r.ceils[2]) + ') 초과 — ' + (r.landPsq / r.ceils[2]).toFixed(2) + '배' + zt;
    }
    if (r.grp === 'unc') return '3단 판정 보류(권역·용도 미확정)';
    return '';
  }
  function logiBox(r) {
    if (r.sector !== 'logistics') return '';
    var rows = [
      ['기준 그룹', r.grpLabel ? r.grpLabel + ' — ' + GRP[r.grp].desc : '미지정'],
      ['권역', r.zregion || '미확보'],
      ['용도지역', r.zuse || '미확보'],
      ['지정 지구·구역', r.zdis || '미확보'],
      ['법정 용적률 상한', r.zlfar || '미확보'],
      ['연면적', r.area != null ? pyeong(r.area) : '미확보'],
      ['대지면적', r.land != null ? (r.landText || pyeong(r.land)) : '미확보'],
      ['적용 용적률', r.far != null ? (r.farText || Math.round(r.far) + '%') : '미확보'],
      ['연면적 평당(매입)', r.psqCalc != null ? won(r.psqCalc) : '미확보'],
      ['대지 평당(매입)', r.landPsq != null ? won(r.landPsq) : '미확보']
    ];
    var out = '<div class="cm-logi"><b>물류 평당 기준</b><div class="cm-logigrid">' +
      rows.map(function (x) { return '<div><span>' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div>';
    out += '<p class="cm-hint">용도지역은 토지이음(eum.go.kr) 공개 열람으로 확인(2026-12-13). 법정 용적률은 국토계획법 시행령 제86조 상한이고, 적용 용적률은 연면적÷대지면적(지하 포함 산술)이라 지구단위·성장관리·물류단지 계획으로 법정 상한을 넘는 경우가 있습니다.</p>';
    if (r.ceils) {
      out += '<p class="cm-logiline"><b>적용 용적률 ' + Math.round(r.far) + '% 역산 대지 평당 상한</b> · 500↓ ' + won(r.ceils[0]) +
        ' / 550↓ ' + won(r.ceils[1]) + ' / 600↓ ' + won(r.ceils[2]) +
        ' <em>(대지 평당 = 연면적 평당 × 용적률)</em></p>';
    }
    out += '<p class="cm-logiline"><b>판정</b> ' + esc(logiVerdict(r)) + '</p>';
    if (r.conv && r.psqCalc != null) {
      var room = 600 - r.psqCalc;
      out += '<p class="cm-logiline"><b>컨버전 전제</b> 공사비 제외(순수 매입) ' + won(r.psqCalc) + ' · 공사비 포함 상한 600만원 대비 여력 ' +
        won(room) + (room <= 0 ? ' (여력 없음)' : '') + ' · 공사비 벤치마크 미확보 → 공사비 값 자체는 적지 않습니다</p>';
    }
    return out + '</div>';
  }
  function editBox(r) {
    return '<div class="cm-edit">' +
      '<label>시점<input id="cmEditWhen" value="' + esc(r.when) + '" placeholder="예) 2027.1Q / 미확보"></label>' +
      '<label>근거<textarea id="cmEditReason" rows="3">' + esc(r.reason) + '</textarea></label>' +
      '<div class="cm-editacts"><button class="cm-btn cm-btn-p" data-cmact="save" data-id="' + esc(r.id) + '">저장 (시트 반영)</button>' +
      '<button class="cm-btn" data-cmact="cancel" data-id="' + esc(r.id) + '">취소</button></div>' +
      '<p class="cm-hint">저장은 assets 시트의 facts(CM·시점·CM·근거)에 기록됩니다. 권한이 없으면 이 브라우저 대기열에 남고, 관리자 접속 때 다시 전송됩니다.</p>' +
      '</div>';
  }

  /* ⑦-2 매수자 */
  function buyersHtml() {
    if (!S.inv || !S.inv.length) { loadInvestors(true); return loadBox('매수자·투자자 DB(investors 시트)를 불러오는 중…', S.invErr); }
    var list = buyers();
    var top = list.slice(0, 40);
    var byKind = {};
    list.forEach(function (b) { byKind[b.kindKo] = (byKind[b.kindKo] || 0) + 1; });
    return '' +
      '<div class="cm-note">수임 시 “어디부터 만날지” 순서입니다. investors 시트의 <b>최근 거래 사례·규모·컨택 보유</b>로 채점해 정렬했습니다(규칙 기반 초안).</div>' +
      '<div class="cm-cards">' + Object.keys(byKind).map(function (k) {
        return '<div class="cm-card"><b>' + byKind[k] + '</b><span>' + esc(k) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="cm-listhead"><b>우선 접촉 ' + top.length + '곳</b><span>전체 ' + list.length + '건 · 점수 = 최근 사례 + 거래 규모 + 컨택 보유</span></div>' +
      '<table class="cm-tbl"><thead><tr><th class="c-num">#</th><th>회사</th><th>구분</th><th>업종·역할</th><th>최근 사례</th><th class="c-num">규모</th><th class="c-ct">컨택</th></tr></thead><tbody>' +
      top.map(function (b, i) {
        return '<tr class="cm-row"><td class="c-num">' + (i + 1) + '</td>' +
          '<td class="c-name"><b>' + esc(b.company) + (b.n > 1 ? ' <em class="cm-cnt">' + b.n + '건</em>' : '') + '</b><span>' + esc(b.region) + '</span></td>' +
          '<td>' + esc(b.kindKo) + '</td>' +
          '<td><b>' + esc(b.industry) + '</b><span>' + esc(b.role) + '</span></td>' +
          '<td class="c-case">' + esc(String(b.caseInfo).slice(0, 90)) + (String(b.caseInfo).length > 90 ? '…' : '') + '</td>' +
          '<td class="c-num">' + (b.amount != null ? eok(b.amount) : '—') + (b.year ? '<span>' + b.year + '</span>' : '') + '</td>' +
          '<td class="c-ct">' + (b.hasContact ? '<span class="cm-ok">' + esc(b.contactLabel || b.email || '보유') + (b.contacts.length > 1 ? ' 외 ' + (b.contacts.length - 1) : '') + '</span>' : '<span class="cm-no">미보유</span>') + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* ⑦-3 SI 3분류 */
  var CLS = {
    growth: { label: '① 성장산업 축', hint: '반도체·AI·플랫폼·바이오·2차전지·방산 등 성장 업종 — 사옥 매입 여력과 브랜딩 수요' },
    holding: { label: '② 부동산 다보유', hint: '건설·유통·제조·지주 등 부동산을 많이 보유한 기업 — 시장이 어려워지면 매각을 내놓는 쪽' },
    succ: { label: '③ 승계 국면', hint: '경영권 승계가 이미 끝났거나 진행·준비 중인 기업 — 상속·증여세 재원, 지주사 전환, 계열분리 과정에서 비핵심 부동산 매각 유인이 큽니다' }
  };
  var STAGE = {
    done: { label: '승계 완료', hint: '경영권·지분 이전이 끝난 회사' },
    going: { label: '승계 진행', hint: '지분·지주사·계열분리가 진행 중' },
    prep: { label: '승계 준비', hint: '2·3세 등기임원·경영수업 단계' }
  };
  /* SI·바이사이드 공통 — 타겟 지정·미팅 여부·메모 (2026-12-12 회의용) */
  function invJudgeBox(x) {
    var base = x.cm || {};
    var d = (S.ij && S.ij.id === x.id) ? S.ij : {
      id: x.id, st: base['상태'] || '미정', tg: base['타겟'] || '미지정',
      mt: base['미팅'] || '없음', memo: base['메모'] || '', who: S.who
    };
    function seg(field, opts, cur) {
      return opts.map(function (o) {
        return '<button class="cm-stbtn' + (cur === o ? ' is-on' : '') + '" data-cmact="ist" data-f="' + field + '" data-v="' + esc(o) + '" data-id="' + esc(x.id) + '">' + esc(o) + '</button>';
      }).join('');
    }
    return '<div class="cm-judge cm-judge-inv">' +
      '<div class="cm-judge-h"><span>타겟팅</span>' +
      '<b class="cm-st ' + (d.tg === '지정' ? 'st-go' : 'st-none') + '">' + esc(d.tg) + '</b>' +
      '<b class="cm-st ' + (d.mt === '완료' ? 'st-go' : d.mt === '예정' ? 'st-rev' : 'st-none') + '">미팅 ' + esc(d.mt) + '</b>' +
      '<em>' + (base['갱신'] ? '최근 수정 ' + esc(base['갱신']) : '기록 없음') + '</em></div>' +
      '<div class="cm-jrow2"><span class="cm-jlbl">타겟</span><div class="cm-stbtns">' + seg('tg', ['지정', '미지정'], d.tg) + '</div>' +
      '<span class="cm-jlbl">미팅</span><div class="cm-stbtns">' + seg('mt', ['없음', '예정', '완료'], d.mt) + '</div></div>' +
      '<label class="cm-jmemo"><span>메모 — 이 기업을 볼 때 확인할 것</span><textarea id="cmInvMemo" rows="2" data-id="' + esc(x.id) + '" placeholder="예) 승계 후 매각 의지 확인 · 보유 부동산 규모 미확보 · 1월 미팅 제안">' + esc(d.memo) + '</textarea></label>' +
      '<div class="cm-jrow"><label class="cm-jwho">작성자<input id="cmInvWho" data-id="' + esc(x.id) + '" value="' + esc(d.who || '') + '" placeholder="이니셜 (선택)"></label>' +
      '<button class="cm-btn cm-btn-p" data-cmact="isave" data-id="' + esc(x.id) + '">판단 저장</button>' +
      '<button class="cm-btn" data-cmact="ireset" data-id="' + esc(x.id) + '">되돌리기</button></div>' +
      (base['이전'] ? '<p class="cm-jprev"><b>직전 기록</b> ' + esc(base['이전']) + '</p>' : '') +
      '<p class="cm-hint">investors 시트 해당 행의 notes 끝에 판단 블록으로 기록됩니다(기존 메모는 앞에 그대로 보존 · 직전 값 1건 보존).</p>' +
      '</div>';
  }
  function invTags(x) {
    var c = x.cm || {};
    var out = '';
    if (c['타겟'] === '지정') out += '<span class="cm-st st-go">타겟</span>';
    if (c['미팅'] === '예정') out += '<span class="cm-st st-rev">미팅 예정</span>';
    else if (c['미팅'] === '완료') out += '<span class="cm-st st-go">미팅 완료</span>';
    if (c['메모']) out += '<span class="cm-memodot" title="' + esc(c['메모']) + '">메모</span>';
    return out;
  }
  function succItem(x) {
    var st = STAGE[x.stage] || STAGE.going;
    var links = (x.links || []).map(function (u) {
      return '<a class="cm-src" href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(hostOf(u)) + '</a>';
    }).join('');
    return '<details class="cm-sii cm-sii-d">' +
      '<summary>' +
      '<b>' + esc(x.company) + ' <em class="cm-stage s-' + (x.stage || 'going') + '">' + st.label + '</em>' + invTags(x) + '</b>' +
      '<span>' + esc(x.industry) + ' · ' + esc(x.region || '권역 미기재') + '</span>' +
      '<em>' + (x.hasContact ? '컨택 보유' + (x.contact ? ' · ' + esc(x.contact) + (x.title ? ' ' + esc(x.title) : '') : '') : '컨택 미보유 · 발굴 대상') + '</em>' +
      '<span class="cm-prop">🏢 ' + (x.props ? esc(x.props) : '보유 부동산 미확보') + ' · <b>규모 ' + (x.amount != null ? eok(x.amount) : '미확보') + '</b></span>' +
      '<span class="cm-open-hint">근거·링크 보기</span>' +
      '</summary>' +
      '<div class="cm-det">' +
      '<p>' + esc(x.caseInfo) + '</p>' +
      (x.via ? '<p class="cm-via">연락 경로: ' + esc(x.via) + '</p>' : '') +
      invJudgeBox(x) +
      '<div class="cm-srcs">근거 ' + (links || '<span class="cm-via">출처 미확보</span>') + '</div>' +
      '</div></details>';
  }
  function siHtml() {
    if (!S.inv || !S.inv.length) { loadInvestors(true); return loadBox('SI 풀(investors 시트)을 불러오는 중…', S.invErr); }
    var list = siList();
    var g = { growth: [], holding: [], succ: [], etc: [] };
    list.forEach(function (x) { (g[x.cls] || g.etc).push(x); });
    var noContact = list.filter(function (x) { return !x.hasContact; }).length;
    var succBy = { done: [], going: [], prep: [] };
    (g.succ || []).forEach(function (x) { (succBy[x.stage] || succBy.going).push(x); });
    var succNoCt = (g.succ || []).filter(function (x) { return !x.hasContact; }).length;
    return '' +
      '<div class="cm-note">SI 리스트를 3분류로 나눴습니다(업종·기재 내용 기준 규칙 분류). <b>컨택 포인트 미보유 ' + noContact + '곳</b>은 발굴 대상입니다.</div>' +
      '<div class="cm-cols">' +
      ['growth', 'holding', 'succ'].map(function (k) {
        var arr = g[k] || [];
        if (k === 'succ') {
          return '<section class="cm-col cm-col-succ"><header><b>' + CLS[k].label + '</b><em>' + arr.length + '곳</em></header>' +
            '<p class="cm-colhint">' + CLS[k].hint + '</p>' +
            '<div class="cm-stagebar">' +
            ['done', 'going', 'prep'].map(function (s) {
              return '<span class="cm-stagepill s-' + s + '">' + STAGE[s].label + ' <b>' + succBy[s].length + '</b></span>';
            }).join('') +
            '<span class="cm-stagepill no-ct">컨택 미보유 <b>' + succNoCt + '</b></span></div>' +
            (arr.length ? ['done', 'going', 'prep'].map(function (s) {
              var sub = succBy[s];
              if (!sub.length) return '';
              return '<div class="cm-stagegroup"><h4 class="s-' + s + '">' + STAGE[s].label + ' <em>' + sub.length + '곳</em><span>' + STAGE[s].hint + '</span></h4>' +
                '<div class="cm-collist cm-collist-succ">' + sub.map(succItem).join('') + '</div></div>';
            }).join('') : '<p class="cm-colhint">investors 시트에 승계 국면 행이 없습니다.</p>') +
            '</section>';
        }
        return '<section class="cm-col"><header><b>' + CLS[k].label + '</b><em>' + arr.length + '</em></header>' +
          '<p class="cm-colhint">' + CLS[k].hint + '</p>' +
          (arr.length ? '' : '<p class="cm-colhint">해당 분류 기업이 없습니다.</p>') +
          '<div class="cm-collist">' + arr.slice(0, 60).map(function (x) {
            return '<div class="cm-sii' + (x.hasContact ? '' : ' no-ct') + '">' +
              '<b>' + esc(x.company) + '</b>' +
              '<span>' + esc(x.industry) + ' · ' + esc(x.region || '권역 미기재') + '</span>' +
              '<em>' + (x.hasContact ? '컨택 보유' + (x.contact ? ' · ' + esc(x.contact) : '') : '컨택 미보유 · 발굴 대상') + '</em>' +
              (x.caseInfo ? '<p>' + esc(String(x.caseInfo).slice(0, 60)) + '</p>' : '') +
              '</div>';
          }).join('') + (arr.length > 60 ? '<p class="cm-more">외 ' + (arr.length - 60) + '곳</p>' : '') + '</div></section>';
      }).join('') +
      '</div>' +
      (g.etc.length ? '<p class="cm-more">분류 미확정 ' + g.etc.length + '곳 — 업종·보유 부동산 확인 후 배정</p>' : '');
  }

  /* ⑦-3b 기업 바이사이드 — 성장·매출 성장 축 (2026-12-12 통화)
     “산업 성장이 좀 무섭고, 매출이 늘어나고 있는 기업” — 성장·매출이 늘면 인원·물동량·설비가
     따라 늘어 사옥·물류·공장·DC가 필요해지고, 임차에서 자가로 넘어갈 여력도 생긴다.
     ※ 부동산을 많이 보유한 기업은 **셀사이드**(매각 후보, SI ② 부동산 다보유)입니다 —
       바이사이드 선정 이유로 삼지 않고, 겹치면 크로스셀 표시만 합니다. */
  var BS_ROLES = [
    { k: '사옥 이전·자가 취득', h: '임차→자가 전환·신사옥' },
    { k: '생산·물류 거점 확충', h: '공장·물류센터 증설' },
    { k: 'R&D·DC 확충', h: '연구소·데이터센터' },
    { k: '성장 여력·사옥 검토', h: '부동산 계획 미확보' }
  ];
  var BS_G = [
    { k: 'G50', label: '50% 이상', min: 50 },
    { k: 'G30', label: '30~50%', min: 30, max: 50 },
    { k: 'G10', label: '10~30%', min: 10, max: 30 },
    { k: 'G0', label: '10% 미만', min: -999, max: 10 },
    { k: 'GN', label: '미확보', min: null }
  ];
  function growthOf(d) {
    var m = /\(\s*([+-]?[\d.]+)\s*%\s*YoY/.exec(String(d.case_info || ''));
    if (!m) m = /매출[^()]{0,40}\(\s*([+-]?[\d.]+)\s*%/.exec(String(d.case_info || ''));
    return m ? parseFloat(m[1]) : null;
  }
  function isCorpRow(d) {
    return String(d.kind || '') === 'corp_bid' || String(d.temp || '') === '기업바이사이드';
  }
  function corpRows() {
    var inv = S.inv || [];
    /* 컨택은 같은 회사의 다른 행(inv-off·inv-rem 등)에 있을 수 있어 회사 단위로 모아 봅니다 */
    var ct = {};
    inv.forEach(function (d) {
      var ck = coKey(d.company); if (!ck) return;
      var has = !!(d.contact || d.email || realPhone(d.phone));
      if (!ct[ck] || (!ct[ck].has && has)) ct[ck] = { has: has, who: d.contact || (has ? (d.email || '') : ''), id: d.id };
    });
    var tg = targets();
    var si = [];
    try { si = siList(); } catch (e) { si = []; }
    var out = [];
    inv.forEach(function (d) {
      if (!isCorpRow(d)) return;
      var blkC = cmBlkParse(d.notes);
      var dRaw = d;
      d = Object.assign({}, d, { notes: blkC.base });
      var ck = coKey(d.company);
      var c = ct[ck] || { has: false };
      var sell = null;
      for (var i = 0; i < si.length; i++) {
        if (coKey(si[i].company) === ck && si[i].cls === 'holding') { sell = si[i]; break; }
      }
      var own = null, ten = null;
      tg.forEach(function (t) {
        if (!own && t.owner && String(t.owner).indexOf(d.company) >= 0) own = t;
        if (!ten && String((t.a && t.a.tenants) || '').indexOf(d.company) >= 0) ten = t;
      });
      out.push({
        id: d.id, company: d.company || '', industry: d.industry || '', region: d.region || '',
        role: d.role || '미지정', growth: growthOf(d), caseInfo: d.case_info || '',
        expansion: d.expansion || '미확보', amount: d.amount || '미확보', notes: d.notes || '',
        links: String(d.source || '').split(/\s+/).filter(function (u) { return /^https?:\/\//.test(u); }),
        hasContact: !!c.has, contactWho: c.who || '', contactRef: (c.has && c.id !== d.id) ? c.id : '',
        sell: sell ? sell.company : '', sellCase: sell ? String(sell.caseInfo || '') : '',
        ownerHit: own, tenantHit: ten, cm: blkC.d || {}, rawId: dRaw.id,
        upd: d.updated_at || ''
      });
    });
    out.sort(function (x, y) {
      var gx = x.growth == null ? -999 : x.growth, gy = y.growth == null ? -999 : y.growth;
      if (gy !== gx) return gy - gx;
      return String(x.company).localeCompare(String(y.company));
    });
    return out;
  }
  function corpCount() { try { return corpRows().length; } catch (e) { return 0; } }
  function bsGrowthBand(g) {
    if (g == null) return 'GN';
    if (g >= 50) return 'G50'; if (g >= 30) return 'G30'; if (g >= 10) return 'G10'; return 'G0';
  }
  function bsFiltered() {
    var q = String(S.bsQ || '').trim().toLowerCase();
    return corpRows().filter(function (r) {
      if (S.bsRole !== 'ALL' && r.role !== S.bsRole) return false;
      if (S.bsG !== 'ALL' && bsGrowthBand(r.growth) !== S.bsG) return false;
      if (S.bsCt === 'HAS' && !r.hasContact) return false;
      if (S.bsCt === 'NONE' && r.hasContact) return false;
      if (q) {
        var hay = [r.company, r.industry, r.region, r.role, r.caseInfo, r.expansion, r.notes].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }
  function gPct(v) { return v == null ? '미확보' : (v > 0 ? '+' : '') + v.toFixed(1) + '%'; }
  function gCls(v) { return v == null ? 'g-n' : v >= 50 ? 'g-50' : v >= 30 ? 'g-30' : v >= 10 ? 'g-10' : 'g-0'; }
  function corpHtml() {
    if (!S.inv || !S.inv.length) { loadInvestors(true); return loadBox('기업 바이사이드 풀(investors 시트 corp_bid)을 불러오는 중…', S.invErr); }
    var all = corpRows();
    var rows = bsFiltered();
    var hi = all.filter(function (r) { return r.growth != null && r.growth >= 30; }).length;
    var ev = all.filter(function (r) { return r.expansion && String(r.expansion).indexOf('미확보') !== 0; }).length;
    var nc = all.filter(function (r) { return !r.hasContact; }).length;
    var cross = all.filter(function (r) { return !!(r.sell || r.ownerHit || r.tenantHit); }).length;
    var roleN = {};
    all.forEach(function (r) { roleN[r.role] = (roleN[r.role] || 0) + 1; });
    var succN = siList().filter(function (x) { return x.cls === 'succ'; }).length;
    var gN = {};
    all.forEach(function (r) { var b = bsGrowthBand(r.growth); gN[b] = (gN[b] || 0) + 1; });
    return '' +
      '<div class="cm-note"><b>1순위 축 = 산업 성장 + 매출 성장</b>입니다 — 매출이 늘면 인원·물동량·설비가 따라 늘어 사옥·물류·공장·DC 수요가 생기고, 임차에서 자가로 넘어갈 여력도 생깁니다. ' +
      '반대로 <b>부동산을 많이 보유한 기업은 셀사이드</b>(매각 후보 · 🏭 SI 3분류 ②)로 봅니다 — 겹치면 아래 표에 <b>크로스셀</b>로만 표시하고, 선정 이유로 삼지 않았습니다. ' +
      '매출·성장률은 공시 결산(DART) 기준이며, 확보하지 못한 값은 <b>미확보</b>로 두었습니다.</div>' +
      /* 2027 사업계획 6쪽 '고객 CUSTOMER' 카드는 기업 바이사이드와 2세·3세 승계를 함께 본다 —
         장표 링크(#corp)로 들어온 사람이 SI 쪽을 놓치지 않게 여기서 이어 준다 */
      '<p class="cm-crossline"><b>고객 CUSTOMER = 두 갈래</b> 매수 여력을 보는 <b>기업 바이사이드 ' + all.length + '곳</b>과 ' +
      '2세·3세 경영권 전환 중심의 <b>🏭 SI 3분류</b>(승계 ' + succN + '곳 — 완료·진행·준비)입니다. ' +
      '<button class="cm-link" data-cmtab="si">🏭 SI 3분류로 보기</button></p>' +
      '<div class="cm-cards">' +
      '<div class="cm-card"><b>' + all.length + '</b><span>기업 바이사이드</span></div>' +
      '<div class="cm-card"><b>' + hi + '</b><span>매출 성장 30% 이상</span></div>' +
      '<div class="cm-card"><b>' + ev + '</b><span>부동산 수요 근거 보유</span></div>' +
      '<div class="cm-card"><b>' + nc + '</b><span>컨택 미보유(발굴 대상)</span></div>' +
      '<div class="cm-card"><b>' + cross + '</b><span>셀사이드·자산 겹침(크로스셀)</span></div>' +
      '</div>' +
      '<div class="cm-filters"><div class="cm-frow"><div class="cm-chips" role="group" aria-label="매수 관점">' +
      '<button class="cm-chip' + (S.bsRole === 'ALL' ? ' is-on' : '') + '" data-bsrole="ALL">전체 <em>' + all.length + '</em></button>' +
      BS_ROLES.map(function (x) {
        var n = roleN[x.k] || 0; if (!n) return '';
        return '<button class="cm-chip' + (S.bsRole === x.k ? ' is-on' : '') + '" data-bsrole="' + esc(x.k) + '" title="' + esc(x.h) + '">' + esc(x.k) + ' <em>' + n + '</em></button>';
      }).join('') + '</div>' +
      '<div class="cm-fright">' +
      '<label class="cm-f">성장률<select id="bsG"><option value="ALL">전체</option>' +
      BS_G.map(function (x) { return '<option value="' + x.k + '"' + (S.bsG === x.k ? ' selected' : '') + '>' + x.label + (gN[x.k] ? ' (' + gN[x.k] + ')' : '') + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="cm-f">컨택<select id="bsCt"><option value="ALL">전체</option><option value="HAS"' + (S.bsCt === 'HAS' ? ' selected' : '') + '>보유</option><option value="NONE"' + (S.bsCt === 'NONE' ? ' selected' : '') + '>미보유(발굴)</option></select></label>' +
      '<input id="bsQ" class="cm-search" type="search" placeholder="회사 · 업종 · 근거 검색" value="' + esc(S.bsQ || '') + '">' +
      '</div></div></div>' +
      '<div class="cm-listhead"><b>' + rows.length + '곳</b><span>성장률 큰 순 · 매출은 결산(DART) 기준 · 예상 매수 규모는 공개된 금액만</span></div>' +
      (rows.length ? '<table class="cm-tbl cm-tbl-bs"><thead><tr><th>회사</th><th class="c-bs-rev">매출·성장률</th><th class="c-bs-role">매수 관점</th><th class="c-bs-move">부동산 움직임</th><th class="c-num">예상 매수 규모</th><th class="c-ct">컨택</th><th class="c-bs-tg">타겟·미팅</th><th class="c-bs-cross">크로스셀</th></tr></thead><tbody>' +
        rows.map(bsRow).join('') + '</tbody></table>' : '<p class="cm-empty">조건에 맞는 기업이 없습니다. 필터를 풀어 보세요.</p>');
  }
  function bsRevLine(s) {
    var t = String(s || '').split('·')[0].trim();
    return t.length > 46 ? t.slice(0, 45) + '…' : t;
  }
  function bsRow(r) {
    return '<tr class="cm-row' + (S.bsSel === r.id ? ' is-sel' : '') + '" data-bsid="' + esc(r.id) + '">' +
      '<td class="c-name"><b>' + esc(r.company) + '</b><span>' + esc(r.industry) + (r.region ? ' · ' + esc(r.region) : '') + '</span></td>' +
      '<td class="c-bs-rev"><b class="cm-gr ' + gCls(r.growth) + '">' + esc(gPct(r.growth)) + '</b><span>' + esc(bsRevLine(r.caseInfo)) + '</span></td>' +
      '<td class="c-bs-role"><span class="cm-badge">' + esc(r.role) + '</span></td>' +
      '<td class="c-bs-move">' + esc(String(r.expansion).length > 64 ? String(r.expansion).slice(0, 63) + '…' : r.expansion) + '</td>' +
      '<td class="c-num">' + esc(String(r.amount).length > 30 ? String(r.amount).slice(0, 29) + '…' : r.amount) + '</td>' +
      '<td class="c-ct">' + (r.hasContact ? '<span class="cm-ok">' + esc(r.contactWho || '보유') + '</span>' : '<span class="cm-no">미보유</span>') + '</td>' +
      '<td class="c-bs-tg">' + (invTags(r) || '<span class="cm-via">—</span>') + '</td>' +
      '<td class="c-bs-cross">' + (r.sell ? '<span class="cm-cross" title="SI 3분류 ② 부동산 다보유(셀사이드)에도 있습니다">셀사이드 겸함</span>' : '') +
      (r.tenantHit ? '<span class="cm-cross" title="사전 마케팅 대상 자산의 임차인입니다">임차 자산</span>' : '') +
      (r.ownerHit ? '<span class="cm-cross" title="사전 마케팅 대상 자산의 보유 주체입니다">자산 보유</span>' : '') +
      (!r.sell && !r.tenantHit && !r.ownerHit ? '<span class="cm-via">—</span>' : '') + '</td></tr>' +
      (S.bsSel === r.id ? bsDetail(r) : '');
  }
  function bsDetail(r) {
    var links = r.links.map(function (u) { return '<a class="cm-src" href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(hostOf(u)) + '</a>'; }).join('');
    return '<tr class="cm-detail"><td colspan="8"><div class="cm-dbox">' +
      '<div class="cm-dgrid">' +
      '<div><span>업종·권역</span><b>' + esc(r.industry) + ' · ' + esc(r.region || '미기재') + '</b></div>' +
      '<div><span>매출 성장률(결산)</span><b class="cm-gr ' + gCls(r.growth) + '">' + esc(gPct(r.growth)) + '</b></div>' +
      '<div><span>매수 관점</span><b>' + esc(r.role) + '</b></div>' +
      '<div><span>예상 매수 규모</span><b>' + esc(r.amount) + '</b></div>' +
      '<div><span>컨택</span><b>' + (r.hasContact ? '보유' + (r.contactWho ? ' · ' + esc(r.contactWho) : '') + (r.contactRef ? ' (' + esc(r.contactRef) + ')' : '') : '미보유 · 발굴 대상') + '</b></div>' +
      '</div>' +
      '<p class="cm-dreason"><b>성장 근거</b> ' + esc(r.caseInfo) + '</p>' +
      '<p class="cm-dreason"><b>부동산 수요·확장 계획</b> ' + esc(r.expansion) + '</p>' +
      (r.notes ? '<p class="cm-dnote">' + esc(r.notes) + '</p>' : '') +
      invJudgeBox({ id: r.id, cm: r.cm || {} }) +
      (r.sell ? '<p class="cm-crossline"><b>크로스셀</b> 🏭 SI 3분류 ② 부동산 다보유(셀사이드)에도 있는 기업입니다 — 시장이 어려워지면 매각 후보, 지금은 매수 여력도 있는 양면 후보. <button class="cm-link" data-bsact="si">SI 3분류에서 보기</button></p>' : '') +
      (r.tenantHit ? '<p class="cm-crossline"><b>매칭</b> 사전 마케팅 대상 <b>' + esc(r.tenantHit.name) + '</b>의 임차인입니다 — 임차 만기·매입 협상 여지. <button class="cm-link" data-bsact="asset" data-id="' + esc(r.tenantHit.id) + '">대상에서 보기</button></p>' : '') +
      (r.ownerHit ? '<p class="cm-crossline"><b>매칭</b> 사전 마케팅 대상 <b>' + esc(r.ownerHit.name) + '</b>의 보유 주체로 잡혀 있습니다. <button class="cm-link" data-bsact="asset" data-id="' + esc(r.ownerHit.id) + '">대상에서 보기</button></p>' : '') +
      '<div class="cm-dacts">' + (links ? '<span class="cm-srcs">근거 ' + links + '</span>' : '<span class="cm-upd">출처 미확보</span>') +
      '<span class="cm-upd">갱신 ' + esc(r.upd || '—') + '</span></div>' +
      '</div></td></tr>';
  }

  /* ⑦-4 아티클 */
  /* ⑦-4 아티클 — 최신순 카드 + 본문 보기 (2026-12-12 지시: “아티클도 같이 올려”) */
  function artKind(a) {
    var id = String(a.id || '');
    if (/^art-.*daily$/.test(id)) return { k: 'daily', label: '데일리 딜 아티클' };
    if (/^trend-/.test(id)) return { k: 'trend', label: '시장동향 심층' };
    return { k: 'etc', label: '아티클' };
  }
  function artCard(a, hits) {
    var kd = artKind(a);
    var tags = String(a.tags || '').split(/[,\s]+/).filter(Boolean).slice(0, 4);
    return '<article class="cm-art cm-artc">' +
      '<div class="cm-art-h"><b>' + esc(String(a.title || '').replace(/<[^>]*>/g, '')) + '</b><span>' + esc(a.date || '') + '</span></div>' +
      '<div class="cm-artmeta"><span class="cm-artkind k-' + kd.k + '">' + kd.label + '</span>' +
      tags.map(function (t) { return '<span class="cm-tg">' + esc(t) + '</span>'; }).join('') + '</div>' +
      '<p>' + esc(String(a.summary || '').replace(/<[^>]*>/g, '').slice(0, 170)) + '</p>' +
      '<div class="cm-art-acts"><button class="cm-link" data-cmact="art" data-id="' + esc(a.id) + '">본문 보기</button>' +
      (hits && hits.length ? hits.slice(0, 3).map(function (t) {
        return '<button class="cm-link" data-cmact="row" data-id="' + esc(t.id) + '">🎯 ' + esc(t.name) + '</button>';
      }).join('') : '') + '</div></article>';
  }
  function newsHtml() {
    if (!S.arts) return loadBox('아티클(articles 시트)을 불러오는 중…', S.artsErr);
    var arts = S.arts.slice().sort(function (x, y) { return String(y.date || '').localeCompare(String(x.date || '')); });
    var latest = arts.slice(0, 12);
    var rows = newsFor();
    var hit = rows.filter(function (x) { return x.hits.length; });
    var daily = arts.filter(function (a) { return artKind(a).k === 'daily'; }).length;
    var trend = arts.filter(function (a) { return artKind(a).k === 'trend'; }).length;
    return '' +
      '<div class="cm-note">아티클 DB(articles 시트)를 <b>최신순</b>으로 그대로 보여 줍니다 — 데일리 딜 아티클 ' + daily + '건 · 시장동향 심층 ' + trend + '건. 카드를 누르면 <b>본문</b>이 열리고, 사전 마케팅 대상 자산명이 본문에 나온 기사는 해당 자산과 함께 붙여 두었습니다.</div>' +
      '<div class="cm-arts cm-arts-grid">' + latest.map(function (a) {
        var h = null;
        rows.forEach(function (x) { if (x.art.id === a.id) h = x.hits; });
        return artCard(a, h);
      }).join('') + '</div>' +
      '<div class="cm-listhead"><b>대상 자산과 연결된 아티클</b><span>자산명이 본문에 나온 기사 — 자산으로 바로 이동</span></div>' +
      (hit.length ? '<div class="cm-arts">' + hit.slice(0, 25).map(function (x) {
        return '<article class="cm-art"><div class="cm-art-h"><b>' + esc(String(x.art.title || '').replace(/<[^>]*>/g, '')) + '</b><span>' + esc(x.art.date || '') + '</span></div>' +
          '<p>' + esc(String(x.art.summary || '').replace(/<[^>]*>/g, '').slice(0, 150)) + '</p>' +
          '<div class="cm-art-links"><button class="cm-link" data-cmact="art" data-id="' + esc(x.art.id) + '">본문 보기</button>' +
          x.hits.slice(0, 5).map(function (t) {
            return '<button class="cm-link" data-cmact="row" data-id="' + esc(t.id) + '">🎯 ' + esc(t.name) + '</button>';
          }).join('') + '</div></article>';
      }).join('') + '</div>' : '<p class="cm-empty">대상 자산명이 본문에 나온 기사를 찾지 못했습니다.</p>');
  }

  /* ⑦-5 기준·제외 */
  function basisHtml() {
    var excl = excludedTargets();
    var t = targets();
    var secN = SECTORS.map(function (k) { return { k: k, n: t.filter(function (r) { return r.sector === k; }).length }; });
    return '' +
      '<div class="cm-basis">' +
      '<div class="cm-ednote"><b>JK 캐피탈마켓 2027 — 판(edition) 표기</b> · 데이터 기준일은 <b>' + BASIS_DATE + '</b>입니다. 2027은 2027 사업계획상 만기 도래·셀러블 자산을 골라 만든 판이라는 뜻이고, 이후 시트가 갱신되면 같은 화면에 바로 반영됩니다.</div>' +
      '<h3>선별 기준 (2026-12-12 지시 반영)</h3>' +
      '<div class="cm-bgrid">' +
      '<section><b>오피스</b><ul>' +
      '<li>권역(CBD 여부)은 보지 않음</li>' +
      '<li>① 임대차·대출·자본구조를 확인할 수 있는 자산</li>' +
      '<li>② 주변 사례 대비 <b>NOC가 낮아 밸류애드 여지</b></li>' +
      '<li>③ <b>호텔 전환</b>에 좋은 자산(여의도 등)</li>' +
      '<li>④ <b>데이터센터 전환</b> 적합 — 옛 금융기관 사용 이력</li>' +
      '<li>⑤ 역세권 활성화로 <b>개발까지 가능</b>한 자산</li>' +
      '<li>⑥ 장기 <b>코어 보유</b>·임대 안정 자산</li></ul></section>' +
      '<section><b>물류</b><ul>' +
      '<li>연면적 <b>15,000평(임만평) 이상</b> · 상호 <b>컨버전</b> 가능하면 포함</li>' +
      '<li><b>관리지역·계획관리 기준 — 3단</b> <em>(2026-12-12 통화: “500 언더에 물건을 찾아야” · 용도지역은 2026-12-13 토지이음 전수 확인)</em>' +
      '<ul><li><b>500만원 이하 = 코어(최우선)</b> — 실제로 찾는 구간</li>' +
      '<li><b>500 초과 ~ 550만원 = 우선 검토</b></li>' +
      '<li><b>550 초과 ~ 600만원 = 넓게 본 범위(참고)</b> — 600만원 상한에 <b>컨버전 공사비 포함</b></li></ul></li>' +
      '<li><b>도시지역(준공업·일반공업·유통상업·근린상업·준주거) — 별도 기준</b> <em>(같은 통화: “인천이나 김포나 공업지역은 다른 얘기”)</em> — 동일 평당으로 비교 금지, <b>용적률 역산</b> 대지 평당 상한으로 판정</li>' +
      '<li><b>용도지역·지구·법정 용적률</b>: 19건 전부 토지이음(eum.go.kr) 공개 열람으로 확인 — 계획관리 11건 / 준공업 3·일반공업 1·유통상업 2·근린상업 1·준주거 1. 법정 용적률은 국토계획법 시행령 제86조 상한이고, 지구단위·성장관리·물류단지 계획이 그 상한을 상향합니다</li>' +
      '<li>권역·용도지역이 확인되지 않은 자산은 <b>3단 판정 보류</b> — 추정하지 않음(2026-12-13 확인 후 0건)</li>' +
      '<li>개별: 페블스톤 인천 원창동(AW 헤어컷 예상), KPMG·SL 헤어컷 매각 자산</li>' +
      '<li><b>켄달스퀘어</b> — 자문사 선정(신비아/보도상 CBRE) → 제외 표시</li></ul></section>' +
      '<section><b>호텔</b><ul><li>보유 자산 중 <b>만기 도래</b> 건</li><li><b>일반 기업이 보유</b>해 태핑해 볼 만한 건</li></ul></section>' +
      '<section><b>데이터센터</b><ul><li>만기 기준이 아니라 <b>현황 정리</b> — 매물·전환 후보만 대상으로 표시</li></ul></section>' +
      '<section><b>골프장</b><ul><li>올해(2026) 나온 매물 정리</li></ul></section>' +
      '<section><b>기업 바이사이드 (매수 주체)</b><ul>' +
      '<li><b>1순위 축</b>: 산업이 성장 중이고 <b>매출이 늘어나는 기업</b> <em>(2026-12-12 통화: “산업 성장이 좀 무섭고, 매출이 늘어나고 있는 기업”)</em></li>' +
      '<li>매출 성장 → 인원·물동량·설비 증가 → 사옥·물류센터·공장·DC 수요, 임차→자가 전환 여력</li>' +
      '<li>보조 관점: 사옥 이전·자가 취득 / 생산·물류 거점 확충 / R&amp;D·DC 확충 / 전략적 투자(SI)·출자 / 교환·재투자</li>' +
      '<li><b>부동산 다보유는 바이사이드가 아니라 셀사이드</b> <em>(같은 통화: “부동산 많이 갖고 있는 기업은 셀사이드고”)</em> — SI 3분류 ②가 그 축이며, 겹치는 기업은 크로스셀로만 표시</li>' +
      '<li>성장률·매출은 <b>결산(DART) 기준</b>으로 연도·출처를 병기, 분기·연간 수치를 섞지 않음. 확보 못 한 값은 <b>미확보</b></li>' +
      '<li>비상장사(AI 클라우드 등)는 매출 성장률 검증 수단이 없어 이번 풀에서 제외 — 다음 차수에 별도 발굴</li></ul></section>' +
      '<section><b>표기 원칙</b><ul><li>수치·금액은 단위 생략 없이(평당 500만원, 15,000평, 대지 평당 2,846만원, NOC %)</li>' +
      '<li>물류 평당은 <b>매입 시점 평당가</b>(DB)이며, 현재 호가·감정가가 확인된 건은 근거에 병기 — 둘을 섮지 않습니다</li>' +
      '<li>확인되지 않은 값(대지면적·용적률·용도지역·공사비)은 <b>추정으로 메우지 않고 “미확보”</b></li>' +
      '<li>메인 타겟(★) 표시는 관리자 전용 — CM팀·외부 화면에는 나오지 않습니다</li></ul></section>' +
      '</div>' +
      '<h3>섹터별 대상 수</h3><div class="cm-cards">' + secN.map(function (x) {
        return '<div class="cm-card"><b>' + x.n + '</b><span>' + SECTOR[x.k].icon + ' ' + SECTOR[x.k].label + '</span></div>';
      }).join('') + '</div>' +
      matrixHtml() +
      logiTableHtml() +
      '<h3>자문사 선정·진행으로 제외 (' + excl.length + '건)</h3>' +
      '<table class="cm-tbl"><thead><tr><th>물건</th><th>제외 사유</th></tr></thead><tbody>' +
      excl.map(function (x) {
        return '<tr><td class="c-name"><b>' + esc(x.name) + '</b><span>' + esc(x.id) + '</span></td><td>' + esc(x.reason) + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<p class="cm-hint">자문사 선정 여부는 🧾 자문사 딜 DB(advisordata.js)의 asset_id 매칭으로 자동 반영됩니다. 여기 안 뜨는 건은 “미선정”입니다.</p>' +
      '</div>';
  }
  function loadBox(msg, err) {
    if (err) return '<p class="cm-empty">' + esc(err) + ' <button class="cm-btn" data-cmact="retry">다시 시도</button></p>';
    return '<p class="cm-empty">' + esc(msg) + '</p>';
  }
  /* 용적률 역산 매트릭스 — 연면적 평당 상한 × 용적률 = 대지 평당 상한 */
  function matrixHtml() {
    return '<h3>용적률 역산 — 대지 평당 상한 <em class="cm-h3em">대지 평당가 = 연면적 평당가 × 용적률</em></h3>' +
      '<div class="cm-note">연면적 평당 500·550·600만원을 각 용적률에서 <b>대지 평당</b>으로 환산한 값입니다. 공업지역은 대지(땅) 값이 먼저 결정되므로 이 표로“이 땅을 사서 이 용적률로 지으면 평당 몇 만원이 되는지”를 바로 봅니다. 600만원 상한에는 <b>컨버전 공사비 포함</b>.</div>' +
      '<div class="cm-tblwrap"><table class="cm-tbl cm-mx"><thead><tr><th>연면적 평당 ↓ / 용적률 →</th>' +
      FAR_COLS.map(function (f) { return '<th class="c-num">' + (f * 100) + '%</th>'; }).join('') + '</tr></thead><tbody>' +
      CAP_ROWS.map(function (c) {
        return '<tr><td><b>' + c + '만원</b>' + (c === 600 ? ' <em class="cm-mxem">공사비 포함</em>' : '') + '</td>' +
          FAR_COLS.map(function (f) { return '<td class="c-num">' + won(c * f) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="cm-hint">용적률 100% = 대지면적과 연면적이 같음(창고 1층). 150·200·250·300%로 높아질수록 같은 대지값에서 연면적 평당이 내려갑니다.</p>';
  }
  /* 물류 자산별 두 기준 + 판정 */
  function logiTableHtml() {
    var rows = targets().filter(function (r) { return r.sector === 'logistics'; });
    var order = { core: 0, pri: 1, ref: 2, out: 3, unv: 4 };
    rows.sort(function (x, y) {
      var gx = x.grp === 'dn' ? 0 : x.grp === 'ind' ? 1 : 2, gy = y.grp === 'dn' ? 0 : y.grp === 'ind' ? 1 : 2;
      if (gx !== gy) return gx - gy;
      return (order[x.psqTier] != null ? order[x.psqTier] : 5) - (order[y.psqTier] != null ? order[y.psqTier] : 5) ||
        (x.psqCalc || 9e9) - (y.psqCalc || 9e9);
    });
    var cnt = {};
    rows.filter(function (r) { return r.grp === 'dn'; }).forEach(function (r) { cnt[r.psqTier || 'unv'] = (cnt[r.psqTier || 'unv'] || 0) + 1; });
    return '<h3>물류 자산별 두 기준 <em class="cm-h3em">연면적 평당(취득원가) · 대지 평당(역산)</em></h3>' +
      '<div class="cm-cards">' +
      '<div class="cm-card"><b>' + (cnt.core || 0) + '</b><span>관리지역 500↓ 코어</span></div>' +
      '<div class="cm-card"><b>' + (cnt.pri || 0) + '</b><span>500~550↓ 우선</span></div>' +
      '<div class="cm-card"><b>' + (cnt.ref || 0) + '</b><span>550~600↓ 참고</span></div>' +
      '<div class="cm-card"><b>' + (cnt.out || 0) + '</b><span>600↑ 기준 외</span></div>' +
      '<div class="cm-card"><b>' + (cnt.unv || 0) + '</b><span>평당가 미확보</span></div>' +
      '</div>' +
      '<div class="cm-note">평당가는 내부 DB의 <b>매입 시점</b> 값입니다(현재 호가 아님). 확인된 최근 사례: 2025-07 곤지암물류센터(DWS) 1,186억원 · 연면적 19,257평 → <b>평당 616만원</b>, 대지 11,322평 → 대지 평당 1,048만원.</div>' +
      '<div class="cm-tblwrap"><table class="cm-tbl cm-lgt"><thead><tr><th>물건</th><th>권역</th><th>용도지역·지구</th><th>법정 용적률</th><th class="c-num">연면적</th><th class="c-num">대지면적</th><th class="c-num">적용 용적률</th><th class="c-num">매입가</th><th class="c-num">연면적 평당</th><th class="c-num">대지 평당</th><th>판정</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr class="cm-row" data-id="' + esc(r.id) + '"><td class="c-name"><b>' + esc(r.name) + '</b><span>' + esc(r.owner) + '</span></td>' +
          '<td>' + esc(r.zregion || '미확보') + '</td>' +
          '<td><b>' + esc(r.zuse || '미확보') + '</b>' + (r.zdis ? '<br><span>' + esc(r.zdis) + '</span>' : '') + '</td>' +
          '<td>' + esc(r.zlfar || '미확보') + '</td>' +
          '<td class="c-num">' + (r.area != null ? pyeong(r.area) : '미확보') + '</td>' +
          '<td class="c-num">' + (r.land != null ? pyeong(r.land) : '미확보') + '</td>' +
          '<td class="c-num">' + (r.far != null ? Math.round(r.far) + '%' : '미확보') + '</td>' +
          '<td class="c-num">' + (r.price != null ? eok(r.price) : '미확보') + '</td>' +
          '<td class="c-num">' + (r.psqCalc != null ? won(r.psqCalc) : '미확보') + '</td>' +
          '<td class="c-num">' + (r.landPsq != null ? won(r.landPsq) : '미확보') + '</td>' +
          '<td>' + (r.psqTier ? '<span class="cm-psqtag ' + PSQ[r.psqTier].cls + '">' + esc(PSQ[r.psqTier].short) + '</span>' : '') +
          '<span class="cm-tg">' + esc(logiVerdict(r)) + '</span></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="cm-hint">행을 누르면 상세(권역·용도지역·지구·법정/적용 용적률·역산 상한·공사비 여력)가 열립니다. <b>용도지역은 19건 전부 확인</b>(토지이음 2026-12-13) — 관리지역 11건은 계획관리 전제 3단이 그대로 성립하고, 도시지역 8건은 대지 평당 역산으로 따로 판정합니다. 법정 용적률은 시행령 제86조 상한이며 적용 용적률은 연면적÷대지(지하 포함)라 둘을 섞지 않습니다.</p>';
  }

  /* ───────────────────────── ⑧ 동작 ───────────────────────── */
  function selectRow(id, fromMap) {
    S.sel = (S.sel === id) ? null : id;
    S.edit = null;
    paint();
    if (S.sel && !fromMap) {
      var tr = document.querySelector('.cm-row.is-sel');
      if (tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
    }
  }
  function goMap(id) {
    if (window.naiShowView) window.naiShowView('map');
    setTimeout(function () {
      try {
        if (window.naiMap && window.naiMap.focusIds) window.naiMap.focusIds([id]);
        else if (window.naiMap && window.naiMap.select) window.naiMap.select(id);
      } catch (e) { }
    }, 260);
  }
  function openQa(id) {
    if (window.NAI_QA && window.NAI_QA.open) { window.NAI_QA.open(id); return; }
    toast('의견(Q&A) 화면을 열 수 없습니다. 물건 상세에서 이용해 주세요.', true);
  }
  function saveCm(id) {
    var when = ($('#cmEditWhen') || {}).value || '';
    var reason = ($('#cmEditReason') || {}).value || '';
    var a = allAssets().filter(function (x) { return x.id === id; })[0];
    if (!a) return;
    var facts = factsOf(a).filter(function (x) { return String((x || {}).label || '').indexOf('CM·') !== 0; });
    facts.push({ label: 'CM·대상', value: '사전마케팅' });
    var old = cmOf(a);
    if (old.main) facts.push({ label: 'CM·주력', value: String(old.main) });
    if (old.tags.length) facts.push({ label: 'CM·기준', value: old.tags.join(' · ') });
    facts.push({ label: 'CM·시점', value: when || '미확보' });
    facts.push({ label: 'CM·근거', value: reason });
    facts.push({ label: 'CM·갱신', value: new Date().toISOString().slice(0, 10) });
    a.facts = facts;
    overlaySet(id, { when: when, reason: reason });
    S.edit = null; S.sel = id; paint();
    toast('이 브라우저에 반영했습니다. 시트로 전송 중…');
    /* 서버 upsert_ 는 넘긴 자산 객체로 그 행 전체를 다시 씁니다(toRow_).
       id·facts 만 보내면 name·address 같은 나머지 열이 빈 값으로 덮이므로,
       원본 자산 필드를 모두 담아 보냅니다(2026-12-12). */
    var full = {};
    ['id', 'sector', 'sub_type', 'name', 'address', 'region', 'lat', 'lng', 'coord_precision',
      'owner_amc', 'fund_vehicle', 'scale_info', 'price_info', 'status', 'status_group', 'tenants',
      'maturity_schedule', 'notes', 'source', 'im_url', 'im_label', 'links'].forEach(function (k) {
        full[k] = a[k] == null ? '' : a[k];
      });
    full.facts = facts;
    full.updated_at = new Date().toISOString().slice(0, 10);
    var body = { action: 'upsert', asset: full, token: token() };
    if (!SYNC_URL) { queuePush(body); return; }
    fetch(SYNC_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.ok) toast('시트에 저장했습니다.');
      else { queuePush(body); toast('권한이 없어 대기열에 저장했습니다 — 관리자 접속 시 반영됩니다.', true); }
    }).catch(function () { queuePush(body); toast('전송 실패 — 대기열에 저장했습니다.', true); });
  }

  /* ─────────────── 공통: 시각·작성자·판단 저장 (2026-12-12) ─────────────── */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function stamp() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function meName() {
    try { return (window.JK && window.JK.me && window.JK.me.name) || ''; } catch (e) { return ''; }
  }
  function whoStr(who) {
    var w = String(who == null ? S.who : who).trim();
    var base = meName() || '캐피탈마켓팀';
    return w ? (w + ' · ' + base) : base;
  }
  function rememberWho(v) {
    S.who = String(v || '').trim();
    try { localStorage.setItem('jk-cm:who', S.who); } catch (e) { }
  }
  /* 자산 행 전체 필드 — 서버 upsert_ 가 행을 통째로 다시 쓰므로, 읽어 온 값을 그대로 담습니다 */
  var ASSET_FIELDS = ['id', 'sector', 'sub_type', 'name', 'address', 'region', 'lat', 'lng', 'coord_precision',
    'owner_amc', 'fund_vehicle', 'scale_info', 'price_info', 'status', 'status_group', 'tenants',
    'maturity_schedule', 'notes', 'source', 'im_url', 'im_label', 'links'];
  function assetRowWith(a, facts) {
    var o = {};
    ASSET_FIELDS.forEach(function (k) { o[k] = (a[k] == null ? '' : a[k]); });
    o.facts = facts;
    o.updated_at = new Date().toISOString().slice(0, 10);
    return o;
  }
  function postSync(payload) {
    if (!SYNC_URL) return Promise.reject(new Error('SYNC_URL 없음'));
    var body = Object.assign({ token: token() }, payload);
    return fetch(SYNC_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body)
    }).then(function (r) { return r.json(); });
  }

  /* 자산 판단 저장 — 상태·메모만 바꾸고 나머지 열은 읽은 값 그대로 */
  function saveJudge(id) {
    var rec = targets().filter(function (x) { return x.id === id; })[0];
    var a = allAssets().filter(function (x) { return x.id === id; })[0];
    if (!a || !rec) { S.jmsg = { ok: false, text: '저장 실패 — 자산을 찾지 못했습니다.' }; paint(); return; }
    var ta = document.querySelector('#cmMemo'), whoEl = document.querySelector('#cmWho');
    var d = judgeDraft(rec);
    var memo = ta ? ta.value : (d.memo || '');
    var who = whoEl ? whoEl.value : '';
    rememberWho(who);
    var cur = cmOf(a);
    var t = stamp();
    var prev = '상태 ' + (cur.st || '미정') + ' · 메모 ' + (cur.memo || '(없음)') + (cur.jupd ? ' · ' + cur.jupd : '');
    var facts = factsOf(a).filter(function (x) {
      var L = String((x && x.label) || '').replace(/\s/g, '');
      return ['CM·상태', 'CM·메모', 'CM·메모수정', 'CM·메모이전'].indexOf(L) < 0;
    });
    /* 상태 '미정' + 메모 없음 = 판단 없음 → 라벨을 남기지 않습니다(되돌리기 경로) */
    var clear = (d.st === 'none' && !String(memo).trim());
    if (!clear) {
      facts.push({ label: 'CM·상태', value: stLabel(d.st) });
      facts.push({ label: 'CM·메모', value: memo });
      facts.push({ label: 'CM·메모수정', value: t + ' · ' + whoStr(who) });
      facts.push({ label: 'CM·메모이전', value: prev.slice(0, 900) });
    }
    var row = assetRowWith(a, facts);
    S.jmsg = { ok: true, text: '저장 중…' }; paint();
    /* 1) 부분 갱신 액션(cm_judge)이 서버에 있으면 그것만 보냅니다 — 다른 열을 건드리지 않음
        2) 없으면(unknown_action) 관리자 전용 upsert 로 전체 행을 그대로 담아 보냅니다 */
    var tryJudge = function () { return postSync({ action: 'cm_judge', id: id, facts: facts }); };
    var tryUpsert = function () { return postSync({ action: 'upsert', asset: row }); };
    tryJudge().catch(function () { return { ok: false, error: 'unknown_action' }; }).then(function (j0) {
      if (j0 && j0.ok) return j0;
      if (j0 && (j0.error === 'unknown_action' || j0.error === 'bad_action')) return tryUpsert();
      return j0;
    }).then(function (j) {
      if (j && j.ok && !(j.updated === 0 && j.inserted === 0)) {
        a.facts = facts;
        S.jd = null;
        S.jmsg = { ok: true, text: clear ? '판단을 비웠습니다 — ' + t : '시트에 저장했습니다 — ' + t + ' · ' + whoStr(who) };
        paint();
        toast(clear ? '판단을 비웠습니다.' : '판단을 시트에 저장했습니다.');
      } else {
        var ew = (j && j.error) ? String(j.error) : '서버 응답 확인 불가';
        S.jmsg = { ok: false, text: '저장하지 못했습니다 — ' + ew + ' (시트에 반영되지 않았습니다)' + (ew === 'readonly' ? ' · 이 세션은 판단 저장 권한이 없습니다 — 캐피탈마켓 팀 코드(또는 관리자 코드)로 접속해야 저장됩니다.' : '') };
        paint();
      }
    }).catch(function (e) {
      S.jmsg = { ok: false, text: '저장하지 못했습니다 — ' + ((e && e.message) || '네트워크 오류') + ' (시트에 반영되지 않았습니다)' };
      paint();
    });
  }

  /* ─────────────── SI·바이사이드 판단 블록 — investors.notes 끝에 붙입니다 ───────────────
     investors 시트에는 새 열을 만들 수 없어(서버 화이트리스트) notes 끝에
     `⟦CM⟧ 상태:미정 ｜ 타겟:지정 ｜ 미팅:예정 ｜ 메모:… ｜ 갱신:… ｜ 이전:…`
     형태로 기록합니다. 읽을 때는 이 구간을 떼고 보여 줍니다. */
  var CMB = '⟦CM⟧';
  function cmBlkParse(notes) {
    var s = String(notes == null ? '' : notes);
    var i = s.lastIndexOf(CMB);
    if (i < 0) return { base: s.trim(), d: null };
    var base = s.slice(0, i).trim();
    var raw = s.slice(i + CMB.length).trim();
    var o = {};
    raw.split('｜').forEach(function (part) {
      var p = part.trim(), c = p.indexOf(':');
      if (c > 0) o[p.slice(0, c).trim()] = p.slice(c + 1).trim();
    });
    return { base: base, d: o };
  }
  function cmBlkBuild(parsed, o) {
    var parts = ['상태:' + (o.st || '미정'), '타겟:' + (o.tg || '미지정'), '미팅:' + (o.mt || '없음'),
      '메모:' + String(o.memo || '').replace(/[｜\n\r]+/g, ' ').replace(/\s{2,}/g, ' ').trim()];
    if (o.upd) parts.push('갱신:' + String(o.upd).replace(/[｜\n\r]+/g, ' '));
    if (o.prev) parts.push('이전:' + String(o.prev).replace(/[｜\n\r]+/g, ' ').slice(0, 240));
    return (parsed.base ? parsed.base + ' ' : '') + CMB + ' ' + parts.join(' ｜ ');
  }
  var INV_SEND = ['id', 'kind', 'region', 'company', 'industry', 'role', 'case_info', 'amount', 'year',
    'contact', 'title', 'email', 'phone', 'temp', 'centers', 'expansion', 'notes', 'source', 'owner'];
  function invById(id) {
    var inv = S.inv || [];
    for (var i = 0; i < inv.length; i++) if (String(inv[i].id) === String(id)) return inv[i];
    return null;
  }
  function saveInvJudge(id) {
    var d0 = invById(id);
    if (!d0) { S.jmsg = { ok: false, text: '대상 기업을 찾지 못했습니다.' }; paint(); return; }
    var draft = (S.ij && S.ij.id === id) ? S.ij : null;
    var ta = document.querySelector('#cmInvMemo'), whoEl = document.querySelector('#cmInvWho');
    var memo = ta ? ta.value : (draft ? draft.memo : '');
    var who = whoEl ? whoEl.value : (draft ? draft.who : '');
    rememberWho(who);
    var parsed = cmBlkParse(d0.notes);
    var old = parsed.d || {};
    var t = stamp();
    var prev = '상태 ' + (old['상태'] || '미정') + ' · 타겟 ' + (old['타겟'] || '미지정') + ' · 미팅 ' + (old['미팅'] || '없음') + ' · 메모 ' + (old['메모'] || '(없음)') + (old['갱신'] ? ' · ' + old['갱신'] : '');
    var o = {
      st: draft ? draft.st : (old['상태'] || '미정'),
      tg: draft ? draft.tg : (old['타겟'] || '미지정'),
      mt: draft ? draft.mt : (old['미팅'] || '없음'),
      memo: memo, upd: t + ' · ' + whoStr(who), prev: prev
    };
    var out = {};
    INV_SEND.forEach(function (k) { out[k] = (d0[k] == null ? '' : d0[k]); });
    out.notes = cmBlkBuild(parsed, o);
    out.updated_at = new Date().toISOString().slice(0, 10);
    S.jmsg = { ok: true, text: '저장 중…' }; paint();
    postSync({ action: 'investor_save', investor: out }).then(function (j) {
      if (!(j && j.ok)) throw new Error((j && j.error) ? String(j.error) : 'server_error');
      /* 실제로 들어갔는지 다시 읽어 확인합니다(성공으로 보이게 하지 않기 위해) */
      return apiGet('type=investors&_=' + Date.now()).then(function (k) {
        var items = (k && k.ok && (k.investors || k.items || k.data)) || [];
        var got = null;
        for (var i = 0; i < items.length; i++) if (String(items[i].id) === String(id)) { got = items[i]; break; }
        if (!got || String(got.notes || '').indexOf(o.upd) < 0) throw new Error('not_reflected');
        d0.notes = out.notes; d0.updated_at = out.updated_at;
        S.ij = null;
        S.jmsg = { ok: true, text: '시트에 저장했습니다 — ' + t + ' · ' + whoStr(who) };
        paint(); toast('판단을 시트에 저장했습니다.');
      });
    }).catch(function (e) {
      var msg = String((e && e.message) || e || '');
      S.jmsg = { ok: false, text: '저장하지 못했습니다 — ' + msg + ' (시트에 반영되지 않았습니다)' };
      paint();
    });
  }

  /* ─────────────── ⑧ 회의 요약 (맨 위 한 화면) ─────────────── */
  function summaryHtml() {
    var t = targets();
    var cnt = {};
    t.forEach(function (r) { var k = stOf(r); cnt[k] = (cnt[k] || 0) + 1; });
    var sec = {};
    t.forEach(function (r) { sec[r.sector] = (sec[r.sector] || 0) + 1; });
    var dn = t.filter(function (r) { return r.sector === 'logistics' && r.grp === 'dn'; });
    var psq = { core: 0, pri: 0, ref: 0, out: 0, unv: 0 };
    dn.forEach(function (r) { var k = r.psqTier || 'unv'; psq[k] = (psq[k] || 0) + 1; });
    var succBy = { done: 0, going: 0, prep: 0 }, succN = 0;
    var roleN = {}, bsN = 0, buyersN = 0, tgN = 0, mtgN = 0;
    try {
      siList().forEach(function (x) {
        if (x.cls !== 'succ') return;
        succN++;
        succBy[x.stage] = (succBy[x.stage] || 0) + 1;
        if (x.cm && x.cm['타겟'] === '지정') tgN++;
        if (x.cm && /예정|완료/.test(String(x.cm['미팅'] || ''))) mtgN++;
      });
      corpRows().forEach(function (x) {
        bsN++;
        roleN[x.role] = (roleN[x.role] || 0) + 1;
        if (x.cm && x.cm['타겟'] === '지정') tgN++;
        if (x.cm && /예정|완료/.test(String(x.cm['미팅'] || ''))) mtgN++;
      });
      buyersN = buyers().length;
    } catch (e) { }
    var advN = t.filter(function (r) { return r.advSet; }).length;
    var arts = (S.arts || []).slice().sort(function (x, y) { return String(y.date || '').localeCompare(String(x.date || '')); }).slice(0, 3);
    return '' +
      '<div class="cm-sum-h"><b>🧭 이번 회의 요약</b>' +
      '<span>기준일 ' + BASIS_DATE + ' · 2027 사업계획상 만기 도래·셀러블 자산 · 숫자를 누르면 해당 탭으로 갑니다</span></div>' +
      '<div class="cm-sum-grid">' +
      '<div class="cm-sumblk"><span>사전 마케팅 대상</span><b>' + t.length + '</b>' +
      '<em>자문사 선정 ' + advN + '건 · 제외 ' + excludedTargets().length + '건</em>' +
      '<div class="cm-sumbar">' + SECTORS.map(function (k) {
        return '<button class="cm-sumpill" data-cmsec="' + k + '" data-cmtab="targets"><i style="background:' + SECTOR[k].color + '"></i>' + SECTOR[k].label + ' <b>' + (sec[k] || 0) + '</b></button>';
      }).join('') + '</div></div>' +
      '<div class="cm-sumblk"><span>팀 판단</span><div class="cm-sumbar">' + ST.map(function (x) {
        return '<button class="cm-sumpill cm-stpill st-' + x.k + (S.st === x.k ? ' is-on' : '') + '" data-cmst="' + x.k + '" data-cmtab="targets">' + esc(x.label) + ' <b>' + (cnt[x.k] || 0) + '</b></button>';
      }).join('') + '</div><em>누르면 그 상태의 자산만 보입니다 — 자산을 눌러 상태·메모를 남기세요</em></div>' +
      '<div class="cm-sumblk"><span>물류 3단 (관리지역·계획관리)</span><b>' + (psq.core || 0) + '<i>건</i></b>' +
      '<div class="cm-sumbar">' + PSQ_ORDER.map(function (k) {
        return '<button class="cm-sumpill" data-cmpsq="' + k + '" data-cmtab="targets">' + esc(PSQ[k].short) + ' <b>' + (psq[k] || 0) + '</b></button>';
      }).join('') + '</div><em>600만원 상한에 컨버전 공사비 포함 · 공업지역은 별도 기준</em></div>' +
      '<div class="cm-sumblk"><span>SI 승계 국면</span><b>' + succN + '<i>곳</i></b>' +
      '<div class="cm-sumbar">' +
      ['done', 'going', 'prep'].map(function (s) { return '<span class="cm-stagepill s-' + s + '">' + STAGE[s].label + ' <b>' + (succBy[s] || 0) + '</b></span>'; }).join('') +
      '</div><em>타겟 지정 ' + tgN + ' · 미팅 예정·완료 ' + mtgN + '</em></div>' +
      '<div class="cm-sumblk"><span>기업 바이사이드</span><b>' + bsN + '<i>곳</i></b>' +
      '<div class="cm-sumbar">' + BS_ROLES.map(function (x) {
        return '<span class="cm-sumpill is-static">' + esc(x.k) + ' <b>' + (roleN[x.k] || 0) + '</b></span>';
      }).join('') + '</div><em>1순위 축 = 산업 성장 + 매출 성장</em></div>' +
      '<div class="cm-sumblk"><span>고객사(매수자) 타겟</span><b>' + (buyersN ? buyersN.toLocaleString('ko-KR') : '—') + '<i>곳</i></b>' +
      '<em>최근 사례·거래 규모·컨택 보유로 채점해 정렬 · 미팅 순서 판단용</em></div>' +
      '<div class="cm-sumblk cm-sumarts"><span>최근 아티클</span>' +
      (arts.length ? '<ul>' + arts.map(function (a) {
        return '<li><button class="cm-sumart" data-cmact="art" data-id="' + esc(a.id) + '">' + esc(String(a.title || '').replace(/<[^>]*>/g, '').slice(0, 74)) + '</button><em>' + esc(a.date || '') + '</em></li>';
      }).join('') + '</ul>' : '<em>아티클을 불러오는 중…</em>') +
      '</div>' +
      '</div>';
  }

  /* ─────────────── ⑨ 섹터·회의 보드 ─────────────── */
  var BNOTE_KEY = 'jk-cm:board:v1';
  /* 이 브라우저 사본 — 서버가 없을 때의 대체본입니다(서버 값이 오면 서버가 정답). */
  function bNotes() { try { return JSON.parse(localStorage.getItem(BNOTE_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function bNoteSet(k, text, at, who) {
    var o = bNotes();
    o[k] = { text: String(text || ''), at: at || (o[k] && o[k].at) || stamp(), who: who || (o[k] && o[k].who) || whoStr('') };
    try { localStorage.setItem(BNOTE_KEY, JSON.stringify(o)); } catch (e) { }
  }
  /* 화면에 쓰는 팀 메모 — 서버(meta 시트) 값 우선, 아직 못 받았으면 브라우저 사본 */
  function boardNotes() {
    var o = bNotes();
    var srv = S.bnote;
    if (srv) {
      Object.keys(srv).forEach(function (k) {
        var n = srv[k];
        if (!n) return;
        o[k] = { text: String(n.text == null ? '' : n.text), at: n.at || '', who: n.who || '', srv: true };
      });
    }
    return o;
  }
  function bstat(k, msg, err) {
    var el = document.querySelector('[data-bstat="' + k + '"]');
    if (el) { el.textContent = msg; el.className = 'cm-bstat' + (err ? ' is-err' : ''); }
  }
  function bmeta(k) {
    var el = document.querySelector('[data-bmeta="' + k + '"]');
    var n = S.bnote && S.bnote[k];
    if (el && n && n.at) el.textContent = n.at + ' · ' + (n.who || '');
  }
  /* ?type=cm_board — 섹터 메모 5개를 서버에서 받아 옵니다(부분 갱신·직전 1건 보존) */
  function loadBoard(force) {
    if (!SYNC_URL) return;
    if (S.bnote && !force) return;
    apiGet('type=cm_board&_=' + Date.now()).then(function (j) {
      if (!j || !j.ok) return;
      var m = {};
      (j.items || []).forEach(function (x) {
        if (!x || !x.sector) return;
        m[x.sector] = { text: String(x.memo == null ? '' : x.memo), at: String(x.at || ''), who: String(x.by || '') };
      });
      S.bnote = m;
      Object.keys(m).forEach(function (k) { bNoteSet(k, m[k].text, m[k].at, m[k].who); });
      if (S.tab === 'board') paint();
    }).catch(function () { /* 조회 실패 — 브라우저 사본으로 계속 표시 */ });
  }
  /* 섹터 메모 저장 — 화면에 먼저 쓰고 서버 meta 시트에 저장, 응답의 시각·작성자로 맞춥니다 */
  function saveBoardNote(k, text) {
    var t = String(text == null ? '' : text);
    bNoteSet(k, t);
    var seq = (S.bseq[k] || 0) + 1;
    S.bseq[k] = seq;
    S.bnote = S.bnote || {};
    if (!S.bnote[k]) S.bnote[k] = { text: t, at: '', who: '', srv: true };
    bstat(k, '시트에 저장 중…', false);
    postSync({ action: 'cm_board_save', sector: k, memo: t }).then(function (j) {
      if (!(j && j.ok)) throw new Error((j && j.error) ? String(j.error) : 'server_error');
      if (S.bseq[k] !== seq) return;                 /* 이전 응답이 늦게 오면 무시 */
      S.bnote[k] = { text: String(j.memo == null ? t : j.memo), at: String(j.at || ''), who: String(j.writer || ''), srv: true };
      bNoteSet(k, S.bnote[k].text, S.bnote[k].at, S.bnote[k].who);
      bmeta(k);
      bstat(k, '시트에 저장했습니다 — ' + (S.bnote[k].at || '') + (S.bnote[k].who ? ' · ' + S.bnote[k].who : ''), false);
    }).catch(function (e) {
      if (S.bseq[k] !== seq) return;
      var m = String((e && e.message) || '');
      var msg = (m === 'readonly') ? '저장 권한이 없습니다 — 캐피탈마켓 팀 코드로 접속해야 저장됩니다.'
        : (m === 'unknown_action' || m === 'bad_action') ? '서버 저장 액션이 아직 없습니다 — 이 브라우저에만 저장했습니다.'
          : '저장하지 못했습니다 — ' + (m || '네트워크 오류') + ' (시트에 반영되지 않았습니다)';
      bstat(k, msg, true);
    });
  }
  function latestArtOf(sector) {
    var key = sector === 'datacenter' ? 'data-center' : sector;
    var arts = (S.arts || []).slice().sort(function (x, y) { return String(y.date || '').localeCompare(String(x.date || '')); });
    var any = null;
    for (var i = 0; i < arts.length; i++) {
      var raw = String(arts[i].sectors || '');
      if (raw.indexOf(key) < 0) continue;
      if (!any) any = arts[i];
      /* 데일리 브리핑은 섹터 태그가 거의 다 붙습니다 — 섹터가 좁게 잡힌 글을 먼저 씁니다 */
      var n = raw.split(/[,\s]+/).filter(Boolean).length;
      if (n <= 3) return arts[i];
    }
    return any;
  }
  function boardHtml() {
    var t = targets();
    var bn = boardNotes();
    var open = t.filter(function (r) { return stOf(r) === 'go'; });
    return '' +
      '<div class="cm-note">회의에서 <b>섹터별로 한 줄씩</b> 보고 넘어가는 자리입니다. <b>최근 아티클</b>은 아티클 DB에서 그 섹터 태그가 붙은 최신 기사를 그대로 붙인 것이고(섹터가 좁게 잡힌 글 우선), <b>팀 메모</b>는 시트(서버)에 저장되어 팀이 함께 봅니다 — 덮어쓰기 직전 값 1건을 보존합니다.</div>' +
      '<div class="cm-board">' + SECTORS.map(function (k) {
        var n = t.filter(function (r) { return r.sector === k; }).length;
        var go = t.filter(function (r) { return r.sector === k && stOf(r) === 'go'; }).length;
        var a = latestArtOf(k);
        var note = bn[k] || null;
        return '<section class="cm-bcard"><header><b>' + SECTOR[k].icon + ' ' + SECTOR[k].label + '</b><em>대상 ' + n + '건 · 수임 추진 ' + go + '</em></header>' +
          '<div class="cm-bauto"><span>최근 아티클 (섹터 태그 포함)</span>' +
          (a ? '<button class="cm-bart" data-cmact="art" data-id="' + esc(a.id) + '"><b>' + esc(String(a.title || '').replace(/<[^>]*>/g, '')) + '</b><em>' + esc(a.date || '') + ' · 본문 보기</em></button>'
            : '<b class="cm-miss">미확보</b><em>' + (S.arts ? '이 섹터로 분류된 최근 아티클이 없습니다' : '아티클 DB를 불러오는 중…') + '</em>') +
          '</div>' +
          '<label class="cm-bnote"><span>팀 메모 <em data-bmeta="' + k + '">' + (note && note.at ? esc(note.at + ' · ' + (note.who || '')) : (S.bnote ? '아직 없음' : '불러오는 중…')) + '</em></span>' +
          '<textarea data-bnote="' + k + '" rows="2" placeholder="예) ' + esc(secHint(k)) + '">' + esc(note ? note.text : '') + '</textarea>' +
          '<em class="cm-bstat" data-bstat="' + k + '">시트에 저장됩니다 — 팀 공유</em></label>' +
          '</section>';
      }).join('') + '</div>' +
      '<div class="cm-listhead"><b>수임 추진 ' + open.length + '건</b><span>회의에서 다음 행동을 정할 자산</span></div>' +
      (open.length ? '<table class="cm-tbl cm-tbl-st"><thead><tr><th>물건</th><th class="c-sec">섹터</th><th class="c-num">금액</th><th>판단</th><th>메모</th></tr></thead><tbody>' +
        open.map(function (r) {
          var k = stOf(r);
          return '<tr class="cm-row" data-id="' + esc(r.id) + '"><td class="c-name"><b>' + esc(r.name) + '</b><span>' + esc(r.owner) + '</span></td>' +
            '<td class="c-sec">' + SECTOR[r.sector].icon + '</td>' +
            '<td class="c-num">' + (r.price != null ? eok(r.price) : '미확보') + '</td>' +
            '<td><span class="cm-st st-' + k + '">' + esc(stLabel(k)) + '</span></td>' +
            '<td class="c-memo">' + esc(String(r.memo || '').slice(0, 90) || '—') + '</td></tr>';
        }).join('') + '</tbody></table>' : '<p class="cm-empty">아직 수임 추진으로 표시한 자산이 없습니다 — 🎯 대상 탭에서 자산을 열어 판단을 남기세요.</p>');
  }
  function secHint(k) {
    return ({ logistics: '이천·용인 500↓ 코어 1건뿐 — 나머지는 호가 확인 필요',
      hotel: '만기 도래 · 일반 기업 보유 건 접촉 순서',
      datacenter: '전환 후보 · 수전 여유 확인',
      office: 'NOC 낮은 자산 · 호텔·DC 전환 여지',
      golf: '2026년 시장에 나온 매물 정리' })[k] || '';
  }

  function bind() {
    var host = document.querySelector('.cm-wrap');
    if (!host || host.__bound) return;
    host.__bound = true;
    host.addEventListener('click', function (ev) {
      var t = ev.target.closest ? ev.target.closest('[data-cmtab],[data-cmsec],[data-cmtag],[data-cmact],[data-cmpsq],[data-cmgrp],[data-cmst],[data-id],[data-bsrole],[data-bsid],[data-bsact]') : null;
      if (!t) return;
      /* 요약·보드의 지름길 — 탭·필터를 함께 바꿔 바로 보여 줍니다 */
      var tabAt = t.getAttribute('data-cmtab');
      if (tabAt && (t.hasAttribute('data-cmst') || t.hasAttribute('data-cmpsq') || t.hasAttribute('data-cmsec'))) {
        S.tab = tabAt; S.page = 1; S.sel = null;
        if (t.hasAttribute('data-cmst')) S.st = t.getAttribute('data-cmst');
        var pqS = t.getAttribute('data-cmpsq');
        if (pqS) { S.psq = pqS; S.sector = 'logistics'; S.tags = []; }
        var scS = t.getAttribute('data-cmsec');
        if (scS) { S.sector = scS; S.psq = 'ALL'; }
        paint(); return;
      }
      var stv = t.getAttribute('data-cmst');
      if (stv) { S.st = stv; S.sel = null; paint(); return; }
      var bsact = t.getAttribute('data-bsact');
      if (bsact === 'si') { S.tab = 'si'; S.page = 1; paint(); return; }
      if (bsact === 'asset') { S.tab = 'targets'; S.sel = t.getAttribute('data-id'); paint(); return; }
      var bsrole = t.getAttribute('data-bsrole');
      if (bsrole) { S.bsRole = bsrole; S.bsSel = null; paint(); return; }
      var bsid = t.getAttribute('data-bsid');
      if (bsid) { S.bsSel = (S.bsSel === bsid) ? null : bsid; paint(); return; }
      var tab = t.getAttribute('data-cmtab');
      if (tab) { S.tab = tab; S.page = 1; if (tab === 'board') loadBoard(); paint(); return; }
      var sec = t.getAttribute('data-cmsec');
      if (sec) { S.sector = sec; if (sec !== 'logistics') S.psq = 'ALL'; S.sel = null; paint(); return; }
      var pq = t.getAttribute('data-cmpsq');
      if (pq) { S.psq = pq; if (pq !== 'ALL') S.sector = 'logistics'; S.sel = null; paint(); return; }
      var gr = t.getAttribute('data-cmgrp');
      if (gr) {
        var gl = GRP_LABELS();
        S.tags = S.tags.filter(function (x) { return gl.indexOf(x) < 0; });
        if (gr !== 'ALL') { S.tags.push(GRP[gr].label); S.sector = 'logistics'; S.psq = 'ALL'; }
        S.sel = null; paint(); return;
      }
      var tag = t.getAttribute('data-cmtag');
      if (tag) {
        var i = S.tags.indexOf(tag);
        if (i >= 0) S.tags.splice(i, 1); else S.tags.push(tag);
        paint(); return;
      }
      var act = t.getAttribute('data-cmact');
      var id = t.getAttribute('data-id');
      if (act === 'map') return goMap(id);
      if (act === 'qa') return openQa(id);
      if (act === 'retry') { loadInvestors(true); loadArticles(true); return paint(); }
      if (!act && id && t.classList.contains('cm-row')) return selectRow(id);
      if (!act && id && t.classList.contains('cm-dot')) return selectRow(id, true);
      if (act === 'row') { S.tab = 'targets'; S.sel = id; return paint(); }
      if (act === 'save') return saveCm(id);
      if (act === 'cancel') { S.edit = null; return paint(); }
      if (act === 'edit') { S.edit = id; return paint(); }
      /* 판단(상태·메모) */
      if (act === 'jst') {
        var rec = targets().filter(function (x) { return x.id === id; })[0];
        if (!rec) return;
        var ta0 = document.querySelector('#cmMemo');
        S.jd = { id: id, st: t.getAttribute('data-v'), memo: ta0 ? ta0.value : (rec.memo || ''), who: S.who };
        S.jmsg = null; return paint();
      }
      if (act === 'jsave') return saveJudge(id);
      if (act === 'jreset') { S.jd = null; S.jmsg = null; return paint(); }
      if (act === 'art') { if (window.JK && window.JK.openArticle) window.JK.openArticle(id); return; }
      if (act === 'ist') {
        var d1 = invById(id); if (!d1) return;
        var blk = cmBlkParse(d1.notes), od = blk.d || {};
        var cur = (S.ij && S.ij.id === id) ? S.ij : { id: id, st: od['상태'] || '미정', tg: od['타겟'] || '미지정', mt: od['미팅'] || '없음', memo: od['메모'] || '', who: S.who };
        var fld = t.getAttribute('data-f'), val = t.getAttribute('data-v');
        if (fld === 'st') cur.st = val;
        else if (fld === 'tg') cur.tg = val;
        else if (fld === 'mt') cur.mt = val;
        S.ij = cur; S.jmsg = null; return paint();
      }
      if (act === 'isave') return saveInvJudge(id);
      if (act === 'ireset') { S.ij = null; S.jmsg = null; return paint(); }
    });
    host.addEventListener('change', function (ev) {
      var id = ev.target.id;
      if (id === 'cmAdv') { S.adv = ev.target.value; paint(); }
      else if (id === 'cmRegion') { S.region = ev.target.value; paint(); }
      else if (id === 'cmScale') { S.scale = ev.target.value; paint(); }
      else if (id === 'cmSort') { S.sort = ev.target.value; paint(); }
      else if (id === 'bsG') { S.bsG = ev.target.value; paint(); }
      else if (id === 'bsCt') { S.bsCt = ev.target.value; paint(); }
    });
    host.addEventListener('input', function (ev) {
      var id0 = ev.target.id;
      if (id0 === 'cmMemo' || id0 === 'cmWho') {
        var recJ = targets().filter(function (x) { return x.id === ev.target.getAttribute('data-id'); })[0];
        if (!S.jd || (ev.target.getAttribute('data-id') && S.jd.id !== ev.target.getAttribute('data-id'))) {
          S.jd = { id: (recJ && recJ.id) || '', st: recJ ? stOf(recJ) : 'none', memo: recJ ? (recJ.memo || '') : '', who: S.who };
        }
        if (id0 === 'cmMemo') S.jd.memo = ev.target.value; else S.jd.who = ev.target.value;
        return;
      }
      if (id0 === 'cmInvMemo' || id0 === 'cmInvWho') {
        var invId = ev.target.getAttribute('data-id');
        var d2 = invById(invId); if (!d2) return;
        if (!S.ij || S.ij.id !== invId) {
          var blk2 = cmBlkParse(d2.notes), o2 = blk2.d || {};
          S.ij = { id: invId, st: o2['상태'] || '미정', tg: o2['타겟'] || '미지정', mt: o2['미팅'] || '없음', memo: o2['메모'] || '', who: S.who };
        }
        if (id0 === 'cmInvMemo') S.ij.memo = ev.target.value; else S.ij.who = ev.target.value;
        return;
      }
      if (ev.target.hasAttribute && ev.target.hasAttribute('data-bnote')) {
        clearTimeout(host.__bnt);
        var el = ev.target, key = el.getAttribute('data-bnote');
        host.__bnt = setTimeout(function () { saveBoardNote(key, el.value); }, 600);
        return;
      }
      if (ev.target.id === 'bsQ') {
        S.bsQ = ev.target.value;
        clearTimeout(host.__bqt);
        host.__bqt = setTimeout(function () {
          var q = document.querySelector('#bsQ'); var pos = q ? q.selectionStart : 0;
          paint();
          var q2 = document.querySelector('#bsQ'); if (q2) { q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (e) { } }
        }, 320);
        return;
      }
      if (ev.target.id !== 'cmQ') return;
      S.q = ev.target.value;
      clearTimeout(host.__qt);
      host.__qt = setTimeout(function () {
        var q = document.querySelector('#cmQ'); var pos = q ? q.selectionStart : 0;
        paint();
        var q2 = document.querySelector('#cmQ'); if (q2) { q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (e) { } }
      }, 320);
    });
    /* 주력만 / 지도 크게 */
    host.addEventListener('click', function (ev) {
      if (ev.target.id === 'cmOnlyMain') { S.onlyMain = !S.onlyMain; paint(); }
      if (ev.target.id === 'cmBig') { S.big = !S.big; paint(); }
    });
  }

  /* ───────────────────────── ⑨ 진입 ───────────────────────── */
  function mount(hostEl) {
    var host = hostEl || document.querySelector('#cmHost');
    if (!host) return;
    try { S.who = localStorage.getItem('jk-cm:who') || ''; } catch (e) { }
    /* 해시로 들어왔으면 그 탭으로 시작 (로그인 게이트를 통과한 뒤 처음 그릴 때 한 번) */
    if (!HSH.ready) {
      HSH.ready = true;
      var o0 = routeFromHash();
      if (o0) applyRoute(o0);
      HSH.last = routeKey();
    }
    if (!HSH.listen) {
      HSH.listen = true;
      window.addEventListener('hashchange', onRoute);
      window.addEventListener('popstate', onRoute);
    }
    host.innerHTML = shellHtml();
    bind();
    paint();
    loadInvestors();
    loadArticles();
    loadBoard();
  }

  window.NAI_CM = {
    mount: mount, paint: paint, reload: mount,
    state: S,
    basisDate: BASIS_DATE,
    countTargets: function () { return targets().length; },
    countMain: function () { return targets().filter(function (r) { return r.main; }).length; },
    excluded: function () { return excludedTargets(); },
    siClasses: function () { var l = siList(), o = { growth: 0, holding: 0, succ: 0, etc: 0 }; l.forEach(function (x) { o[x.cls] = (o[x.cls] || 0) + 1; }); return o; },
    flushQueue: function () { return queue(); }
  };
})();
