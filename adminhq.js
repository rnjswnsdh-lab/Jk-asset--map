/* =========================================================================
   딜브릿지 — adminhq.js  (🗂️ 행정 — 팀장·월간 회의록 + 일정, 2026-11-27 / 일정 2026-12-01)
   -------------------------------------------------------------------------
   팀장회의·월간(월요)회의 기록과 관리자 일정(폰 캘린더 이전분)을 매각·임대(딜) 화면에서
   떼어 내 별도 화면으로 둡니다. 일정은 같은 `admin` 탭의 `kind='일정'` 행을 읽고,
   시간·종일·장소는 body JSON({start,end,all_day,location,note})에서 옵니다.

   데이터
     GET  ?type=admin        — 비공개 시트 `admin` 탭 (회의록 전용, 관리자 응답에만 포함)
     GET  ?type=articles     — 위 응답이 없을 때의 임시 경로(이관 전 원본이 articles에 있는 경우)
     POST {action:'admin_save', item:{…}}  — `admin` 탭 upsert + 편집 이력(updated_by/edit_log)
     POST {action:'article_save', …}        — admin 액션이 서버에 아직 없을 때의 대체 저장 경로
     POST {action:'log_event', kind:'admin_edit', detail:'id=…|fields=…'} — 수정 이력(access_logs)

   권한
     관리자(role==='admin')만 데이터를 요청합니다. 권한이 바뀌면 받아 둔 배열을 즉시 비웁니다.
     이 파일에는 회의록 내용이 한 줄도 들어 있지 않습니다(전부 서버 응답에서 옵니다).
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var SYNC_URL = CFG.SYNC_URL || '';
  var TOKEN_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':token:v1';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var S = {
    items: [], loaded: false, loading: false, err: '', src: '',
    q: '', kind: 'ALL', deal: 'ALL', sort: 'recent',
    open: {}, hist: null, histFor: '', built: false,
    /* 권한 — 관리자이거나, 서버가 admin_access 명단으로 허용한 사용자만 */
    granted: false, acl: [], aclLoaded: false, aclErr: '',
    dir: null, dirSrc: '', dirChecked: false,
    /* 📅 일정(2026-12-01) — 같은 admin 탭의 kind='일정' 행. 달력형 목록으로만 보여 줍니다. */
    cal: [], mode: 'meet', calPast: false,
    tab: 'notes',  /* 행정 화면 탭 — notes(회의록·일정) | settle(자문 보수 정산, 관리자만) */
    capRows: [],   /* admin 시트 kind='물류캡레이트' 행 — 관리자 전용 표시에만 씀(공개 응답에는 없음) */
    hconvRows: []  /* admin 시트 kind='호텔컨버전' 행 — 관리자 전용 표시에만 씀(공개 응답·파일에 없음) */
  };
  var loadedToken = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function token() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function role() { return (window.naiMap && window.naiMap.role) ? window.naiMap.role() : 'external'; }
  function isAdmin() { return role() === 'admin'; }
  /** 부여 범위에 adminhq 가 있는가(사람·게스트) */
  function hasHqScope() {
    if (isAdmin()) return true;
    var r = role();
    if (r !== 'person' && r !== 'guest') return false;
    return !!(window.naiMap && window.naiMap.hasScope && window.naiMap.hasScope('adminhq'));
  }
  /** 회의록 수정 가능 — 관리자 또는 adminhq + 수정 허용 */
  function canEditHq() {
    if (isAdmin()) return true;
    return hasHqScope() && !!(window.naiMap && window.naiMap.canEditScope && window.naiMap.canEditScope());
  }
  function assets() {
    var st = window.naiMap && window.naiMap.state;
    return (st && st.assets) ? st.assets : [];
  }
  function assetName(id) {
    if (!id) return '';
    var a = assets().filter(function (x) { return x.id === id; })[0];
    return a ? a.name : id;
  }
  function apiGet(qs) {
    if (!SYNC_URL) return Promise.reject(new Error('no_sync'));
    var u = SYNC_URL + (SYNC_URL.indexOf('?') < 0 ? '?' : '&') + qs + '&token=' + encodeURIComponent(token());
    return fetch(u, { cache: 'no-store' }).then(function (r) { return r.json(); });
  }
  function apiPost(payload) {
    if (!SYNC_URL) return Promise.reject(new Error('no_sync'));
    var body = Object.assign({ token: token() }, payload);
    return fetch(SYNC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); });
  }
  function toast(msg, err) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    el.style.background = err ? '#b3262c' : '';
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.add('hidden'); el.style.background = ''; }, 3200);
  }

  /* ───────────────── 데이터 정규화 ───────────────── */

  /* 딜 구분 미러 — 시트 `admin` 탭의 deal_tags 열과 같은 값입니다.
     서버가 admin 탭을 내려주지 않는 동안(articles 폴백) 필터·KPI가 동작하도록 두는 최소 색인이며,
     회의록 본문은 담지 않습니다. admin 탭을 읽게 되면 시트 값이 우선합니다. */
  var DEAL_TAGS = {
    'team-20261124-01': '매입,매각', 'team-20261124-02': 'LM', 'team-20261124-03': 'LM',
    'team-20261124-04': 'TR', 'team-20261124-05': '매입', 'team-20261124-06': '매각',
    'team-20261124-07': '매입', 'team-20261124-08': '매입', 'team-20261124-09': '매입',
    'team-20261124-10': '매각', 'team-20261124-11': '매각', 'team-20261124-12': 'LM,매입',
    'team-20261124-13': '매각', 'team-20261124-14': 'TR', 'team-20261124-15': '매입,매각',
    'team-20261124-16': '매각', 'team-20261124-17': '매입', 'team-20261124-18': '매입',
    'team-20261119-03': 'LM', 'team-20261119-06': '매입', 'team-20261119-07': '매입',
    'team-20261119-08': '매입', 'team-20261119-09': '매입,TR',
    'team-20261117': 'TR,LM,매입,매각', 'team-20261112': '매입,매각',
    'team-20261110': 'TR,LM,매입,매각',
    'team-20261027': 'TR,LM,매입,매각', 'team-20261022': '매각,TR', 'team-20261020': 'TR,LM,매입,매각',
    'weekly-261012': 'LM,매각', 'weekly-261019': 'LM,매각', 'weekly-261026': 'LM,매각',
    'weekly-261102': 'LM,매각', 'weekly-261109': 'LM,매각', 'weekly-261116': 'LM,매각',
    'weekly-261123': 'LM,매각'
  };

  function isMeeting(it) {
    var t = String((it && it.tags) || '') + ' ' + String((it && it.kind) || '');
    return t.indexOf('팀장회의') >= 0 || t.indexOf('월요회의') >= 0 || t.indexOf('월간회의') >= 0;
  }

  /** 관리자 화면이 읽는 행 — 회의록 + 일정 */
  function isHqRow(it) {
    if (isMeeting(it)) return true;
    return ['일정', 'calendar', 'schedule'].indexOf(String((it && it.kind) || '')) >= 0;
  }

  /** 물류 캡레이트 참고자료 행 — admin 시트의 kind='물류캡레이트'(share_scope=admin). 관리자 표시에만 씀. */
  function isCapRow(it) { return String((it && it.kind) || '') === '물류캡레이트'; }

  /** 호텔 컨버전 검토 행 — admin 시트의 kind='호텔컨버전'(share_scope=admin). 관리자 표시에만 씀. */
  function isHconvRow(it) { return String((it && it.kind) || '') === '호텔컨버전'; }

  function norm(it) {
    var b = {}, raw = false;
    try { b = JSON.parse(it.body || '{}'); } catch (e) { b = { text: String(it.body || '') }; raw = true; }
    if (!b || typeof b !== 'object' || (!b.text && !b.section && !b.start && !b.end && !b.all_day)) { b = { text: String(it.body || '') }; raw = true; }
    var kind = String(it.kind || '');
    if (!kind) kind = (String(it.tags || '').indexOf('팀장회의') >= 0) ? '팀장회의' : '월간회의';
    if (kind === 'calendar' || kind === 'schedule') kind = '일정';
    /* 일정이면 body JSON에 시간·종일·장소가 들어 있습니다. */
    var st = it.start || b.start || '', en = it.end || b.end || '';
    var ad = it.all_day === true || it.all_day === 'TRUE' || it.all_day === 'true' ||
      b.all_day === true || b.all_day === 'TRUE' || b.all_day === true;
    return { start: String(st).slice(0, 5), end: String(en).slice(0, 5), allDay: ad,
      location: String(it.location || b.location || ''), note: String(it.note || b.note || ''),
      slot: String(it.slot || b.slot || '').toLowerCase(),
      id: String(it.id || ''), date: String(it.date || '').slice(0, 10), kind: kind,
      title: String(it.title || ''), summary: String(it.summary || ''),
      section: String(it.section || b.section || ''), speaker: String(it.speaker || b.speaker || ''),
      due: String(it.due || b.due || ''), state: String(it.state || b.state || ''),
      asset: String(it.asset || b.asset || ''),
      dealTags: String(it.deal_tags || DEAL_TAGS[String(it.id || '')] || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean),
      tags: String(it.tags || ''),
      source: String(it.source || ''),
      text: String(b.text || ''), raw: raw,
      body: String(it.body || ''),
      updated_at: String(it.updated_at || ''), updated_by: String(it.updated_by || ''),
      edit_log: String(it.edit_log || ''),
      shareScope: String(it.share_scope || 'all'),
      shareWith: String(it.share_with || '')
    };
  }

  function clear() {
    S.items = []; S.loaded = false; S.loading = false; loadedToken = null; S.err = ''; S.src = '';
    S.granted = false; S.acl = []; S.aclLoaded = false; S.aclErr = '';
    S.capRows = []; S.hconvRows = [];
    window.NAI_TEAM = null;
    document.body.classList.remove('has-team');
  }

  /** 회의록 접근 가능 여부 — 관리자(role==='admin') 또는 서버가 허용한 명단 사용자 */
  function canAccess() { return isAdmin() || hasHqScope() || S.granted === true; }

  function syncTab() {
    var b = document.getElementById('btnAdminHqTab');
    if (!b) return;
    var ok = canAccess();
    b.classList.toggle('hidden', !ok);
    b.disabled = !ok;
  }

  function useItems(list, src) {
    var all = list.map(norm).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    /* 관리자 전용(share_scope='admin') 행은 관리자에게만 남깁니다. */
    if (!isAdmin()) all = all.filter(function (t) { return String(t.shareScope || '').toLowerCase() !== 'admin'; });
    S.cal = all.filter(function (t) { return t.kind === '일정'; });
    S.items = all.filter(function (t) { return t.kind !== '일정'; });
    S.loaded = true; S.src = src; S.err = '';
    buildTeamIndex();
  }

  /** 지도·목록의 🔒 배지가 쓸 물건별 팀장회의 개수 */
  function buildTeamIndex() {
    var byAsset = {};
    S.items.forEach(function (t) {
      if (t.kind === '팀장회의' && t.asset) byAsset[t.asset] = (byAsset[t.asset] || 0) + 1;
    });
    window.NAI_TEAM = { items: S.items, byAsset: byAsset, ready: true };
    document.body.classList.toggle('has-team', Object.keys(byAsset).length > 0);
    if (window.naiMap && window.naiMap.reload && window.naiMap.state && window.naiMap.state.assets && window.naiMap.state.assets.length) {
      try { window.naiMap.reload(); } catch (e) { /* noop */ }
    }
  }

  function load(force) {
    if (!token()) { clear(); return Promise.resolve(false); }
    if (!isAdmin() && !S.granted) {
      /* 관리자가 아니면 서버에 한 번만 물어봅니다 — 명단에 있으면 서버가 데이터를 내려줍니다. */
      if (S.loaded && !force) return Promise.resolve(false);
      S.loaded = true;
      return apiGet('type=admin').then(function (j) {
        if (j && j.ok && Array.isArray(j.items)) {
          S.granted = true; loadedToken = token();
          S.capRows = isAdmin() ? j.items.filter(isCapRow) : [];
        S.hconvRows = isAdmin() ? j.items.filter(isHconvRow) : [];
          S.hconvRows = isAdmin() ? j.items.filter(isHconvRow) : [];
          useItems(j.items.filter(isHqRow), 'admin'); syncTab();
          if (built()) { render(); refreshExtTools(); }
          return true;
        }
        return false;
      }).catch(function () { return false; });
    }
    var tk = token();
    if (loadedToken && loadedToken !== tk) clear();
    if (S.loading) return Promise.resolve(false);
    if (S.loaded && !force) return Promise.resolve(true);
    S.loading = true;
    if (built()) render();
    return apiGet('type=admin').then(function (j) {
      if (j && j.ok && Array.isArray(j.items)) {
        S.loading = false; loadedToken = tk;
        S.capRows = isAdmin() ? j.items.filter(isCapRow) : [];
        S.hconvRows = isAdmin() ? j.items.filter(isHconvRow) : [];
        useItems(j.items.filter(isHqRow), 'admin');
        if (built()) render();
        refreshExtTools();
        return true;
      }
      /* 서버에 admin 액션이 아직 없을 때 — 이관 전 원본(articles)에서 회의록만 골라 보여 줍니다. */
      return apiGet('type=articles').then(function (k) {
        S.loading = false; loadedToken = tk;
        var items = (k && k.ok && Array.isArray(k.items)) ? k.items.filter(isMeeting) : [];
        useItems(items, 'articles');
        if (!items.length) S.err = '회의록을 불러오지 못했습니다(권한 또는 네트워크).';
        if (built()) render();
        return items.length > 0;
      });
    }).catch(function () {
      S.loading = false; loadedToken = tk; S.loaded = true;
      S.err = '회의록을 불러오지 못했습니다(권한 또는 네트워크).';
      if (built()) render();
      return false;
    });
  }

  /* ───────────────── 필터 ───────────────── */

  function rows() {
    var q = S.q.trim().toLowerCase();
    return S.items.filter(function (t) {
      if (S.kind !== 'ALL' && t.kind !== S.kind) return false;
      if (S.deal !== 'ALL' && t.dealTags.indexOf(S.deal) < 0) return false;
      if (!q) return true;
      var hay = [t.title, t.summary, t.text, t.section, t.speaker, t.state, t.due, t.tags, t.dealTags.join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    }).sort(function (a, b) {
      if (S.sort === 'old') return String(a.date).localeCompare(String(b.date));
      if (S.sort === 'kind') {
        var d = (a.kind === b.kind ? 0 : (a.kind === '팀장회의' ? -1 : 1));
        if (d) return d;
      }
      return String(b.date).localeCompare(String(a.date));
    });
  }

  /* ───────────────── 렌더 ───────────────── */

  function built() { return !!$('#adminHqBody'); }

  /* ═════════════ 🔗 외부 도구 · NBL 콘텐츠 이관 자리 (2026-12-13) ═════════════
     준오님 지시: “딜브릿지 홈에는 캐피탈마켓·NBL을 올리지 말고, 관리자 쪽에 들어가는
     그 안에 넣어 놓고 아무도 못 보게 연결해 놓아라.”
     → 홈 카드는 제거하고, 이 영역은 **관리자(isAdmin)에게만** 그립니다.
       다른 역할(사용 제한·물류TF·사람·게스트·비회원)의 DOM에는 링크 문자열이 없습니다.
   ─────────────────────────────────────────────────────────────────────────
     🚚 NBL 콘텐츠 이관 (예정) — 지금은 자리·라벨만 있습니다. 데이터는 아직 연결하지 않았습니다.
     나중에 NBL(물류 화주 TFT)의 화주 · TR 임차수요 · 물류 물건 · 시장 지표를 이 화면으로
     옮겨 올 때 window.NAI_HQ_EXT.setNbl({...}) 로 넘기면 아래 자리에 그대로 그립니다. */
  var CM_URL = 'https://rnjswnsdh-lab.github.io/jk-capital-market/';
  var NBL_URL = 'https://rnjswnsdh-lab.github.io/nbl/';
  var NBL_SLOTS = [
    { k: 'shipper', label: '🚚 화주', note: '화주 기업·입주 현황' },
    { k: 'tr', label: '📥 TR 임차수요', note: '임차·매입 수요 조건' },
    { k: 'logistics', label: '🏭 물류 물건', note: '물류센터·DC 물건' },
    { k: 'market', label: '📈 시장 지표', note: '물류 권역 임대료·공실률' }
  ];

  function extToolsHTML() {
    if (!isAdmin()) return '';      /* 관리자 전용 — 다른 역할에는 마크업 자체를 만들지 않음 */
    var nbl = S.nbl || null;
    return '<section class="hxe" id="hqExtTools" aria-label="외부 도구 · 콘텐츠 이관">' +
      '<div class="hxe-head">' +
        '<h2>🔗 외부 도구 · 콘텐츠</h2>' +
        '<span class="hxe-sub">관리자 전용 — 다른 역할 화면에는 보이지 않습니다</span>' +
      '</div>' +
      '<div class="hxe-links">' +
        '<a class="hxe-link" href="' + CM_URL + '" target="_blank" rel="noopener">' +
          '<span class="hxe-i">📈</span><span class="hxe-t"><b>캐피탈마켓 (CM)</b><em>물건 · 공시 · 담당자 · 2027 사업계획</em></span><span class="hxe-go">열기 →</span></a>' +
        '<a class="hxe-link" href="' + NBL_URL + '" target="_blank" rel="noopener">' +
          '<span class="hxe-i">🚚</span><span class="hxe-t"><b>NBL</b><em>물류 화주 TFT · 화주 · TR · 물류 물건</em></span><span class="hxe-go">열기 →</span></a>' +
      '</div>' +
      '<div class="hxe-nbl" id="hqNblSlot" data-src="nbl">' +
        '<div class="hxe-nbl-head">' +
          '<h3>🚚 NBL 콘텐츠 이관 <span class="hxe-badge' + (nbl ? ' on' : '') + '">' + (nbl ? '연결됨' : '준비 중') + '</span></h3>' +
          '<p>물류 화주 TFT의 화주 · TR 임차수요 · 물류 물건 · 시장 지표를 이 관리자 영역에서 함께 보도록 옮겨 올 예정입니다.' +
          ' 지금은 자리만 잡아 두었고, 데이터는 아직 연결하지 않았습니다.</p>' +
        '</div>' +
        '<div class="hxe-slots">' +
          NBL_SLOTS.map(function (s) {
            var cnt = nbl && nbl[s.k] != null ? String(nbl[s.k]) + '건' : '준비 중';
            return '<span class="hxe-slot' + (nbl && nbl[s.k] != null ? ' on' : '') + '" title="' + esc(s.note) + '">' +
              esc(s.label) + ' <i>' + esc(cnt) + '</i></span>';
          }).join('') +
        '</div>' +
      '</div>' +
      capRefHTML() +
      hconvRefHTML() +
      '</section>';
  }

  /* 📊 물류 캡레이트 참고자료 블록 (2026-12-29) — extToolsHTML 안, isAdmin() 일 때만.
     데이터: admin 시트 kind='물류캡레이트' 행에서 온 S.capRows (GET ?type=admin · 관리자 토큰).
     이 파일에는 캡레이트 값이 한 줄도 없습니다 — 서버 응답이 없으면 아무것도 그리지 않습니다. */
  function capNumPct(v) { return (v == null || v === '' || !isFinite(Number(v))) ? '—' : Number(v).toFixed(2) + '%'; }
  function capRefHTML() {
    if (!isAdmin()) return '';
    var carows = S.capRows || [];
    if (!carows.length) return '';
    var sum = null, stats = null, ims = [], deals = [];
    carows.forEach(function (r) {
      try {
        var b = JSON.parse(r.body || '{}');
        if (!b || !b.v) return;
        if (b.kind === 'logistics_cap_summary') sum = b;
        else if (b.kind === 'logistics_cap_stats') stats = b;
        else if (b.kind === 'logistics_cap_im') ims.push(b);
        else if (b.kind === 'logistics_cap_deal') deals.push(b);
      } catch (e) { /* 형식이 다른 행은 건너뜀 */ }
    });
    if (!sum && !deals.length && !ims.length && !stats) return '';
    var badgeIm = '<span style="background:#f3e8e6;color:#8c4b3f;padding:1px 5px;border-radius:3px;font-weight:700">IM 내부 참고</span>';
    var badgePub = '<span style="background:#e6ecf2;color:#39536b;padding:1px 5px;border-radius:3px;font-weight:700">공개 리서치</span>';
    var h = '<div class="hxe-nbl" id="hqCapRef" data-src="admin-cap">' +
      '<div class="hxe-nbl-head"><h3>📊 물류 캡레이트 참고자료 <span class="hxe-badge on">연결됨 ' + carows.length + '건</span> <span class="hxe-badge">관리자 전용 · share_scope=admin</span></h3>' +
      '<p>admin 시트(kind=물류캡레이트)에서 <b>관리자 토큰으로만</b> 내려오는 값입니다 — 공개 화면·비회원 응답에는 없습니다. ' +
      badgeIm + '와 ' + badgePub + '를 배지로 구분했습니다.</p></div>';
    if (sum) {
      h += '<div style="font-size:11.5px;color:var(--text);line-height:1.75;margin-bottom:6px">' +
        '개별 거래사례 <b>' + (sum.cap_deals_count || deals.length) + '건</b> · 전체 평균 <b>' + capNumPct(sum.all_avg && sum.all_avg.avg) + '</b>' +
        ' · 유형별 ' + (sum.type_avg || []).map(function (t) { return esc(t.type) + ' ' + t.n + '건 ' + capNumPct(t.avg); }).join(' · ') +
        '<br>권역 평균(표본 3건 이상): ' + (sum.zone_avg || []).filter(function (z) { return z.display; }).map(function (z) {
          return esc(z.zone) + ' ' + z.n + '건 <b>' + capNumPct(z.avg) + '</b>(' + Number(z.min).toFixed(2) + '~' + Number(z.max).toFixed(2) + '%)';
        }).join(' · ') + '</div>';
    }
    if (stats && (stats.zones || []).length) {
      var zs = stats.zones.filter(function (z) { return z.cap_pct != null && (z.zone === '수도권 평균' || /권$/.test(String(z.zone || ''))); });
      h += '<div style="font-size:11px;color:var(--muted);line-height:1.7;margin-bottom:6px">권역별 통계(수도권 상온 2025) — ' +
        zs.map(function (z) { return esc(z.zone) + ' ' + Number(z.cap_pct) + '%'; }).join(' · ') + ' · 중앙권 수치 없음</div>';
    }
    (ims || []).forEach(function (s2) {
      h += '<div style="border:1px solid var(--line);border-left:3px solid #8c4b3f;border-radius:4px;padding:7px 9px;margin:5px 0;font-size:11.5px;line-height:1.7">' +
        '<b>' + esc(s2.asset || '') + '</b> ' + badgeIm + ' <span style="color:var(--muted)">' + esc(s2.as_of || '') + ' · ' + esc(s2.doc || '') + '</span><br>' +
        (s2.caps || []).map(function (c) { return esc(c.label || '') + ' <b>' + capNumPct(c.cap_pct) + '</b>'; }).join(' · ') +
        (s2.savills_subject_calc ? '<br>+' + esc(s2.savills_subject_calc.label || '') + ' <b>' + capNumPct(s2.savills_subject_calc.cap_pct) + '</b> ' + badgePub : '') +
        '</div>';
    });
    if (deals.length) {
      h += '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11px">' +
        '<thead><tr>' + ['자산', '권역', '유형', '시점', '매매가(억)', '평당(만원)', '면적(평)', 'Cap', '매도 → 매수 (투자자)'].map(function (x) {
          return '<th style="text-align:left;border-bottom:1px solid var(--line);padding:4px 5px;white-space:nowrap">' + x + '</th>';
        }).join('') + '</tr></thead><tbody>';
      deals.forEach(function (d) {
        h += '<tr>' +
          '<td style="padding:3px 5px;border-bottom:1px solid #eef1f5">' + esc(d.name || '') + ' <span style="color:var(--muted)">' + esc(d.city || '') + '</span></td>' +
          '<td style="padding:3px 5px">' + esc(d.zone || '') + '</td><td style="padding:3px 5px">' + esc(d.type || '') + '</td>' +
          '<td style="padding:3px 5px;white-space:nowrap">' + esc(d.deal_date || '') + '</td>' +
          '<td style="padding:3px 5px;text-align:right">' + (d.price_eok != null ? esc(String(d.price_eok)) : '—') + '</td>' +
          '<td style="padding:3px 5px;text-align:right">' + (d.ppp_man != null ? esc(String(d.ppp_man)) : '—') + '</td>' +
          '<td style="padding:3px 5px;text-align:right">' + (d.area_py != null ? esc(String(d.area_py)) : '—') + '</td>' +
          '<td style="padding:3px 5px;text-align:right"><b>' + capNumPct(d.cap_pct) + '</b></td>' +
          '<td style="padding:3px 5px">' + esc([d.seller, d.buyer].filter(Boolean).join(' → ')) + (d.investor ? ' (' + esc(d.investor) + ')' : '') + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    var srcs = (sum && sum.sources && sum.sources.length) ? sum.sources.join(' / ') : 'admin 시트 kind=물류캡레이트';
    h += '<p style="margin:6px 0 0;font-size:10.5px;color:var(--muted);line-height:1.6">출처: ' + esc(srcs) + ' — 관리자 전용(대외 공유 금지)</p>';
    return h + '</div>';
  }
  function refreshExtTools() {
    var old = document.getElementById('hqExtTools');
    if (old && old.parentNode) {
      var tmp = document.createElement('div');
      tmp.innerHTML = extToolsHTML();
      if (tmp.firstChild) old.parentNode.replaceChild(tmp.firstChild, old);
    }
  }

  /* 🏗️ 호텔 컨버전 검토 블록 (2026-12-29) — extToolsHTML 안, isAdmin() 일 때만.
     데이터: admin 시트 kind='호텔컨버전' 행에서 온 S.hconvRows (GET ?type=admin · 관리자 토큰).
     원본 CAD·도면·NDA 원문은 파일에 넣지 않았습니다 — 검토 요약 수치만 서버 응답으로 그립니다. */
  function hconvRefHTML() {
    if (!isAdmin()) return '';
    var rows0 = S.hconvRows || [];
    if (!rows0.length) return '';
    var sum = null, spec = null, legal = null, space = null, eco = null;
    rows0.forEach(function (r) {
      try {
        var b = JSON.parse(r.body || '{}');
        if (!b) return;
        if (b.kind === 'yongsan_hotel_summary') sum = b;
        else if (b.kind === 'yongsan_hotel_spec') spec = b;
        else if (b.kind === 'yongsan_hotel_legal') legal = b;
        else if (b.kind === 'yongsan_hotel_space') space = b;
        else if (b.kind === 'yongsan_hotel_eco') eco = b;
      } catch (e) { /* 형식이 다른 행은 건너뜀 */ }
    });
    if (!sum && !spec && !legal && !space && !eco) return '';
    var h = '<div class="hxe-nbl" id="hqHotelConv" data-src="admin-hotelconv">' +
      '<div class="hxe-nbl-head"><h3>🏗️ 호텔 컨버전 검토 — (구)용산 포르쉐센터(이촌동 212-1) <span class="hxe-badge on">연결됨 ' + rows0.length + '건</span> <span class="hxe-badge">관리자 전용 · share_scope=admin</span></h3>' +
      '<p>admin 시트(kind=호텔컨버전)에서 <b>관리자 토큰으로만</b> 내려오는 검토 요약입니다. 원본 CAD·도면·NDA 원문은 파일에 넣지 않았습니다(비밀유지각서 접수 후 전달 조건).</p></div>';
    if (sum) {
      h += '<div style="font-size:12px;line-height:1.75;margin-bottom:6px">' +
        '<b>' + esc(sum.asset || '') + '</b> <span style="background:#f3e8e6;color:#8c4b3f;padding:1px 5px;border-radius:3px;font-weight:700">' + esc(sum.legal_conclusion || '') + '</span><br>' +
        esc(sum.scale || '') + '<br><span style="color:var(--muted)">' + esc(sum.zone || '') + '</span><br>' +
        '<b>' + esc(sum.legal_note || '') + '</b><br>' +
        '객실 수 추정 <b>' + esc(sum.rooms_est || '') + '</b> · 수익률 <b>' + esc(sum.yield_est || '') + '</b><br>' +
        '<span style="color:var(--muted)">' + esc(sum.nda || '') + '</span></div>';
    }
    if (legal && (legal.items || []).length) {
      h += '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr>' +
        ['구분', '근거', '내용', '판정'].map(function (x) { return '<th style="text-align:left;border-bottom:1px solid var(--line);padding:4px 5px">' + x + '</th>'; }).join('') + '</tr></thead><tbody>';
      legal.items.forEach(function (it) {
        h += '<tr><td style="padding:3px 5px;white-space:nowrap"><b>' + esc(it.k || '') + '</b></td>' +
          '<td style="padding:3px 5px;color:var(--muted)">' + esc(it.law || '') + '</td>' +
          '<td style="padding:3px 5px">' + esc(it.txt || '') + '</td>' +
          '<td style="padding:3px 5px;white-space:nowrap"><b>' + esc(it.r || '') + '</b></td></tr>';
      });
      h += '</tbody></table></div>';
    }
    if (spec && (spec.floors || []).length) {
      h += '<div style="margin-top:8px;font-size:11.5px"><b>건물 스펙</b> — ' + esc(spec.structure || '') + ' · 축선 X ' + esc((spec.grid || {}).x || '') + ' / Y ' + esc((spec.grid || {}).y || '') +
        ' · 코어 ' + esc(spec.core || '') + ' · 주차 ' + esc(spec.parking || '') + ' · 외피 ' + esc(spec.skin || '') + '</div>' +
        '<div style="overflow-x:auto;margin-top:4px"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr>' +
        ['층', 'EL(m)', '층고(m)', '면적(㎡)', '도면상 용도'].map(function (x) { return '<th style="text-align:left;border-bottom:1px solid var(--line);padding:4px 5px">' + x + '</th>'; }).join('') + '</tr></thead><tbody>';
      spec.floors.forEach(function (f) {
        h += '<tr><td style="padding:3px 5px"><b>' + esc(f.fl || '') + '</b></td><td style="padding:3px 5px;text-align:right">' + esc(f.el != null ? String(f.el) : '') + '</td><td style="padding:3px 5px;text-align:right">' + esc(f.h != null ? String(f.h) : '') + '</td><td style="padding:3px 5px;text-align:right">' + esc(f.area != null ? Number(f.area).toLocaleString() : '—') + '</td><td style="padding:3px 5px">' + esc(f.use || '') + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    if (space) {
      if ((space.zoning || []).length) {
        h += '<div style="margin-top:8px;font-size:11.5px"><b>호텔 전환 조닝(안)</b> — ' + (space.zoning || []).map(function (z) { return '<b>' + esc(z.fl || '') + '</b> ' + esc(z.plan || ''); }).join(' · ') + '</div>';
      }
      if (space.rooms) h += '<div style="font-size:11.5px;margin-top:3px">객실 수: <b>' + esc(space.rooms) + '</b></div>';
      if ((space.notes || []).length) h += '<ul style="margin:4px 0 0 16px;padding:0;font-size:11px;color:var(--muted);line-height:1.7">' + space.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
    }
    if (eco && (eco.rows || []).length) {
      h += '<div style="overflow-x:auto;margin-top:8px"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr><th style="text-align:left;border-bottom:1px solid var(--line);padding:4px 5px">개략 사업성</th><th style="text-align:left;border-bottom:1px solid var(--line);padding:4px 5px">값</th></tr></thead><tbody>';
      eco.rows.forEach(function (r2) { h += '<tr><td style="padding:3px 5px">' + esc(r2[0] || '') + '</td><td style="padding:3px 5px"><b>' + esc(r2[1] || '') + '</b></td></tr>'; });
      h += '</tbody></table></div>' + (eco.note ? '<div style="font-size:10.5px;color:var(--muted)">' + esc(eco.note) + '</div>' : '');
    }
    h += '<p style="margin:6px 0 0;font-size:10.5px;color:var(--muted);line-height:1.6">출처: ' + esc((sum && sum.sources) || 'admin 시트 kind=호텔컨버전') + ' — 관리자 전용(대외 공유 금지)</p></div>';
    return h;
  }

  /* NBL 콘텐츠가 준비되면 이 함수로 넘깁니다(지금은 비어 있음). */
  window.NAI_HQ_EXT = {
    setNbl: function (data) {
      S.nbl = (data && typeof data === 'object') ? data : null;
      var old = document.getElementById('hqExtTools');
      if (old && old.parentNode) {
        var tmp = document.createElement('div');
        tmp.innerHTML = extToolsHTML();
        old.parentNode.replaceChild(tmp.firstChild, old);
      }
    },
    nbl: function () { return S.nbl || null; },
    slots: function () { return NBL_SLOTS.slice(); }
  };

  /* 🏷️ 실행 딜 — 좌측 검색 탭에서 관리자(행정) 탭으로 옮긴 그룹 (2026-12-19 지시).
     기존 dealType 필터(naiSale · naiLm)와 카운트 로직을 그대로 씁니다. 누르면 지도 목록으로 이동합니다. */
  function naiDealHTML() {
    var c = (window.naiMap && window.naiMap.naiDealCounts) ? window.naiMap.naiDealCounts() : { naiSale: 0, naiLm: 0, nai: 0 };
    return '<div class="hq-nai-h"><b>🏷️ 실행 딜</b>' +
      '<span>좌측 검색 탭에서 옮긴 매각 · 임대(LM) 딜 그룹 — 기존 필터·건수 그대로 동작합니다. 누르면 지도 목록이 그 조건으로 열립니다.</span></div>' +
      '<div class="hq-nai-btns">' +
        '<button type="button" class="hq-nai-btn t-sale" data-hq-naideal="naiSale">🏷️ 매각 딜 <b>' + (c.naiSale || 0) + '</b></button>' +
        '<button type="button" class="hq-nai-btn t-lm" data-hq-naideal="naiLm">🔑 임대 딜(LM) <b>' + (c.naiLm || 0) + '</b></button>' +
        '<span class="hq-nai-note">합계 ' + ((c.naiSale || 0) + (c.naiLm || 0)) + '건 · 매각·임대 병행 ' + (c.dual || 0) + '건</span>' +
      '</div>';
  }
  function shellHTML() {
    var settleTab = isAdmin()
      ? '<button type="button" class="vdr-tab' + (S.tab === 'settle' ? ' on' : '') + '" data-hq-tab="settle" role="tab" aria-selected="' + (S.tab === 'settle') + '">🧮 자문 보수 정산</button>'
      : '';
    return '<div class="ad-wrap hq-wrap">' +
      '<div class="ad-head">' +
      '<div class="ad-title"><h1 id="hqTitle">' + (S.tab === 'settle' ? '🧮 행정 — 자문 보수 정산' : '🗂️ 행정 — 회의록 · 일정') + '</h1>' +
      '<p id="hqDesc">' + (S.tab === 'settle'
        ? '자문 보수를 한 풀로 합쳐 <b>비율(1차) · 기여도(2차)</b>로 나누고 A안/B안 유불리를 비교합니다. 관리자 전용이며 값은 브라우저에만 저장됩니다.'
        : '팀장회의(화 08:31)·월간회의 기록과 <b>관리자 일정(폰 캘린더 이전분)</b>을 <b>매각·임대(딜) 화면과 분리</b>해 두는 자리입니다. 관리자만 열람·수정할 수 있고, 수정할 때마다 누가·언제·무엇을 고쳤는지 기록이 남습니다.') + '</p></div>' +
      '<div class="ad-tools">' +
      '<button type="button" class="btn btn-ghost' + (S.tab === 'settle' ? ' hidden' : '') + '" id="hqRefresh">↻ 새로고침</button>' +
      (isAdmin() ? '<button type="button" class="btn btn-ghost' + (S.tab === 'settle' ? ' hidden' : '') + '" id="hqBroadcast">📰 아티클 배포</button>' : '') +
      (isAdmin() ? '<button type="button" class="btn btn-ghost' + (S.tab === 'settle' ? ' hidden' : '') + '" id="hqAcl">🔐 접근 권한</button>' : '') +
      (isAdmin() ? '<button type="button" class="btn btn-outline' + (S.tab === 'settle' ? ' hidden' : '') + '" id="hqNew">＋ 회의록 등록</button>' : '') +
      '</div></div>' +
      '<div class="vdr-tabs" id="hqTabs" role="tablist">' +
      '<button type="button" class="vdr-tab' + (S.tab === 'settle' ? '' : ' on') + '" data-hq-tab="notes" role="tab" aria-selected="' + (S.tab !== 'settle') + '">📝 회의록·일정</button>' +
      settleTab +
      '</div>' +
      '<div id="hqNotesPane">' +
      '<div id="hqNaiDealWrap" class="hq-naideal"></div>' +
      '<div id="hqKpi" class="ad-kpi"></div>' +
      '<div class="ad-bar">' +
      '<div class="ad-subs" id="hqModeChips"></div>' +
      '<div class="hq-chips" id="hqKindChips"></div>' +
      '<div class="hq-chips" id="hqDealChips"></div>' +
      '<div class="ad-filters">' +
      '<input id="hqQ" type="search" data-enter="search" placeholder="검색 — 제목 · 본문 · 담당 · 물건" value="' + esc(S.q) + '" autocomplete="off">' +
      '<select id="hqSort">' +
      [['recent', '최신순'], ['old', '오래된순'], ['kind', '구분별']].map(function (o) {
        return '<option value="' + o[0] + '"' + (S.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select>' +
      '<span id="hqNote" class="ad-note"></span>' +
      '</div></div>' +
      '<div id="adminHqBody" class="hq-body"></div>' +
      extToolsHTML() +
      '</div>' +
      '<div id="hqSettlePane" class="hidden"></div>' +
      '</div>';
  }

  /** 탭 전환 — 회의록·일정 / 자문 보수 정산 (정산 탭은 관리자에게만 보임) */
  function applyTab() {
    if (S.tab === 'settle' && !isAdmin()) S.tab = 'notes';
    var notes = $('#hqNotesPane'), settle = $('#hqSettlePane');
    var h1 = $('#hqTitle'), desc = $('#hqDesc');
    $$('#hqTabs [data-hq-tab]').forEach(function (b) {
      var on = b.getAttribute('data-hq-tab') === S.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    ['hqRefresh', 'hqBroadcast', 'hqAcl', 'hqNew'].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.classList.toggle('hidden', S.tab === 'settle');
    });
    if (h1) h1.textContent = S.tab === 'settle' ? '🧮 행정 — 자문 보수 정산' : '🗂️ 행정 — 회의록 · 일정';
    if (desc) desc.innerHTML = S.tab === 'settle'
      ? '자문 보수를 한 풀로 합쳐 <b>비율(1차) · 기여도(2차)</b>로 나누고 A안/B안 유불리를 비교합니다. 관리자 전용이며 값은 브라우저에만 저장됩니다.'
      : '팀장회의(화 08:31)·월간회의 기록과 <b>관리자 일정(폰 캘린더 이전분)</b>을 <b>매각·임대(딜) 화면과 분리</b>해 두는 자리입니다. 관리자만 열람·수정할 수 있고, 수정할 때마다 누가·언제·무엇을 고쳤는지 기록이 남습니다.';
    if (notes) notes.classList.toggle('hidden', S.tab === 'settle');
    if (settle) settle.classList.toggle('hidden', S.tab !== 'settle');
    if (S.tab === 'settle' && settle && window.NAI_SETTLE) {
      try { window.NAI_SETTLE.mount(settle, { key: 'nai-map:settle:v1', allow: isAdmin }); } catch (e) { /* 계산 화면 오류는 행정 화면을 막지 않음 */ }
    }
  }

  /* ═════════════════ 📅 일정 (2026-12-01) ═════════════════
     같은 admin 탭의 kind='일정' 행을 달력형 목록으로 보여 줍니다.
     본문은 body JSON의 start/end/all_day/location/note만 읽고,
     시트의 date가 그 일정의 날짜입니다. */

  function fmtTime(t) { return t ? String(t).slice(0, 5) : ''; }
  function weekdayOf(d) {
    var x = new Date(String(d) + 'T00:00:00');
    return isNaN(x.getTime()) ? '' : '일월화수목금토'.charAt(x.getDay());
  }
  function isoOf(d) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function calKey(t) { return t.date + ' ' + (t.allDay ? '00:00' : (t.start || '99:99')); }

  function renderMode() {
    var host = $('#hqModeChips');
    if (!host) return;
    host.innerHTML = [['meet', '🗂️ 회의록', S.items.length], ['cal', '📅 일정', S.cal.length]].map(function (o) {
      return '<button type="button" class="ad-sub' + (S.mode === o[0] ? ' is-active' : '') + '" data-hq-mode="' + o[0] + '">' +
        o[1] + ' <em style="font-style:normal;opacity:.72">' + o[2] + '</em></button>';
    }).join('');
    syncBar();
  }

  /** 모드에 따라 검색 문구·정렬 감추기를 맞춤 */
  function syncBar() {
    var q = $('#hqQ');
    if (q) q.placeholder = S.mode === 'cal' ? '검색 — 일정 · 장소 · 비고' : '검색 — 제목 · 본문 · 담당 · 물건';
    var so = $('#hqSort');
    if (so) so.style.display = S.mode === 'cal' ? 'none' : '';
  }

  function renderKpiCal(host) {
    var today = todayStr();
    var up = S.cal.filter(function (t) { return t.date >= today; });
    var d = new Date(today + 'T00:00:00');
    var dow = (d.getDay() + 6) % 7;                     /* 월=0 */
    var mon = new Date(d); mon.setDate(d.getDate() - dow);
    var sun = new Date(mon); sun.setDate(mon.getDate() + 6);
    var week = up.filter(function (t) { return t.date >= isoOf(mon) && t.date <= isoOf(sun); });
    var tod = up.filter(function (t) { return t.date === today; });
    var next = up.slice().sort(function (a, b) { return calKey(a).localeCompare(calKey(b)); })[0];
    var adm = S.cal.filter(function (t) { return String(t.shareScope || '').toLowerCase() === 'admin'; }).length;
    var k = [
      ['예정 일정', up.length + '건', '오늘 이후'],
      ['오늘', tod.length + '건', today],
      ['이번 주', week.length + '건', isoOf(mon).slice(5) + '~' + isoOf(sun).slice(5)],
      ['다음 일정', next ? next.date.slice(5) + ' ' + (next.allDay ? '종일' : fmtTime(next.start)) : '—',
        next ? String(next.title).slice(0, 16) : '없음'],
      ['관리자 전용', adm + '건', 'share_scope=admin']
    ];
    host.innerHTML = k.map(function (x) {
      return '<div class="ad-k"><span>' + esc(x[0]) + '</span><strong>' + esc(x[1]) + '</strong><em>' + esc(x[2]) + '</em></div>';
    }).join('');
  }

  function calRows() {
    var q = S.q.trim().toLowerCase();
    var today = todayStr();
    return S.cal.filter(function (t) {
      if (!S.calPast && t.date < today) return false;
      if (!q) return true;
      return [t.title, t.location, t.note, t.start, t.summary].join(' ').toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return calKey(a).localeCompare(calKey(b)); });
  }

  /* 점심·저녁 구분 색 — 🟦 점심, 🟥 저녁 */
  var SLOTC = { lunch: '#1a56c4', dinner: '#c62828' };
  var SLOTN = { lunch: '점심', dinner: '저녁' };
  var SLOTB = { lunch: '#e8f0fe', dinner: '#fdeaea' };

  function calRowHTML(t) {
    var today = t.date === todayStr();
    var when = t.allDay ? '종일' : (fmtTime(t.start) || '—');
    var till = (!t.allDay && t.end) ? '~' + fmtTime(t.end) : '';
    var sub = [t.location, t.note].filter(Boolean).join(' · ');
    var sc = SLOTC[t.slot] || '';
    return '<div class="ad-row' + (today ? ' is-focus' : '') + '"' + (sc ? ' style="border-left:3px solid ' + sc + '"' : '') + '>' +
      '<button type="button" class="ad-row-main" data-hq-cal="' + esc(t.id) + '">' +
      '<span class="ad-cnt"' + (sc ? ' style="color:' + sc + '"' : '') + '>' + esc(when) + '</span>' +
      '<div class="ad-who"><strong>' + esc(t.title) + '</strong>' +
      (sub ? '<em>' + esc(sub.slice(0, 120)) + '</em>' : '') + '</div>' +
      (sc ? '<span class="nt-tag" style="background:' + SLOTB[t.slot] + ';color:' + sc + '">' + SLOTN[t.slot] + '</span>' : '') +
      '<span class="ad-when">' + esc([till, today ? '오늘' : ''].filter(Boolean).join(' · ')) + '</span>' +
      '<span class="ad-caret">›</span></button></div>';
  }

  function renderCalBody(host) {
    var note = $('#hqNote');
    if (note) note.textContent = S.loading ? '불러오는 중…' : (S.err || (S.src === 'articles' ? '※ 시트 admin 이관 전 원본(articles) 표시' : '관리자 전용 · 앱에서는 열람만 · 🟦 점심 / 🟥 저녁'));
    if (S.loading && !S.cal.length) { host.innerHTML = '<p class="ad-empty">일정을 불러오는 중…</p>'; return; }
    var list = calRows();
    if (!list.length) {
      host.innerHTML = '<div class="hq-empty"><b>표시할 일정이 없습니다.</b><p>' +
        esc(S.err || (S.calPast ? '등록된 일정이 없습니다.' : '오늘 이후 예정된 일정이 없습니다. 지난 일정은 위 [지난 일정 포함]을 누르면 보입니다.')) + '</p></div>';
      return;
    }
    var g = {};
    list.forEach(function (t) { (g[t.date] = g[t.date] || []).push(t); });
    var dates = Object.keys(g).sort();
    host.innerHTML = '<div class="hq-count">' + list.length + '건</div>' + dates.map(function (d) {
      return '<div class="nt-date"><span class="nt-d">' + esc(d + ' (' + weekdayOf(d) + ')') + '</span>' +
        '<span class="nt-c">' + g[d].length + '건</span></div>' +
        '<div class="ad-list">' + g[d].map(calRowHTML).join('') + '</div>';
    }).join('');
  }

  function openCal(id) {
    var t = byId(id);
    if (!t) return;
    var when = t.allDay ? (t.date + ' · 종일') : (t.date + ' (' + weekdayOf(t.date) + ') ' +
      fmtTime(t.start) + (t.end ? ' ~ ' + fmtTime(t.end) : ''));
    modalOpen('📅 일정', '<div class="read-meta">' + esc(when) + ' · 🔒 관리자 전용' +
      (SLOTN[t.slot] ? ' · <b style="color:' + SLOTC[t.slot] + '">' + SLOTN[t.slot] + '</b>' : '') + '</div>' +
      '<h2 class="read-title">' + esc(t.title) + '</h2>' +
      (t.location ? '<p class="read-sum">장소: ' + esc(t.location) + '</p>' : '') +
      (t.note ? '<div class="read-body nw-body">' + paragraphs(t.note) + '</div>' : '') +
      '<p class="hq-meta">출처 ' + esc(t.source || '—') + ' · 최근 수정 ' + esc(t.updated_at || '—') + '</p>');
  }

  function renderKpi() {
    var host = $('#hqKpi');
    if (!host) return;
    if (S.mode === 'cal') { renderKpiCal(host); return; }
    var team = S.items.filter(function (t) { return t.kind === '팀장회의'; }).length;
    var mon = S.items.length - team;
    var tr = 0, lm = 0, buy = 0, sell = 0;
    S.items.forEach(function (t) {
      if (t.dealTags.indexOf('TR') >= 0) tr++;
      if (t.dealTags.indexOf('LM') >= 0) lm++;
      if (t.dealTags.indexOf('매입') >= 0) buy++;
      if (t.dealTags.indexOf('매각') >= 0) sell++;
    });
    var k = [
      ['회의록', S.items.length + '건', S.src === 'admin' ? '시트 admin 탭' : (S.src ? 'articles(이관 전)' : '—')],
      ['팀장회의', team + '건', '화 08:31'],
      ['월간회의', mon + '건', '월요·월간'],
      ['TR·LM', tr + ' / ' + lm, '임차·임대'],
      ['매입·매각', buy + ' / ' + sell, '딜 구분']
    ];
    host.innerHTML = k.map(function (x) {
      return '<div class="ad-k"><span>' + esc(x[0]) + '</span><strong>' + esc(x[1]) + '</strong><em>' + esc(x[2]) + '</em></div>';
    }).join('');
  }

  function renderChips() {
    var kc = $('#hqKindChips');
    var dc = $('#hqDealChips');
    if (S.mode === 'cal') {
      if (kc) {
        kc.innerHTML = [['up', '📅 예정'], ['all', '지난 일정 포함']].map(function (o) {
          var on = (o[0] === 'all') === S.calPast;
          return '<button type="button" class="pf-chip' + (on ? ' on' : '') + '" data-hq-past="' + (o[0] === 'all' ? '1' : '0') + '">' + o[1] + '</button>';
        }).join('');
      }
      if (dc) dc.innerHTML = '';
      return;
    }
    if (kc) {
      kc.innerHTML = [['ALL', '전체'], ['팀장회의', '팀장회의'], ['월간회의', '월간회의']].map(function (o) {
        return '<button type="button" class="pf-chip' + (S.kind === o[0] ? ' on' : '') + '" data-hq-kind="' + o[0] + '">' + o[1] + '</button>';
      }).join('');
    }
    var dc = $('#hqDealChips');
    if (dc) {
      dc.innerHTML = [['ALL', '딜 구분 전체'], ['TR', 'TR 임차'], ['LM', 'LM 임대'], ['매입', '매입'], ['매각', '매각']].map(function (o) {
        return '<button type="button" class="pf-chip' + (S.deal === o[0] ? ' on' : '') + '" data-hq-deal="' + o[0] + '">' + o[1] + '</button>';
      }).join('');
    }
  }

  function groupsHTML(list) {
    var g = {};
    list.forEach(function (t) { (g[t.date] = g[t.date] || []).push(t); });
    var dates = Object.keys(g).sort(function (a, b) { return S.sort === 'old' ? a.localeCompare(b) : b.localeCompare(a); });
    return dates.map(function (d) {
      var items = g[d];
      return '<div class="nt-date"><span class="nt-d">' + esc(d) + '</span><span class="nt-c">' + items.length + '건</span></div>' +
        '<div class="nt-grid">' + items.map(cardHTML).join('') + '</div>';
    }).join('');
  }

  function cardHTML(t) {
    var a = t.asset ? assetName(t.asset) : '';
    var body = t.text.length > 260 ? t.text.slice(0, 260) + '…' : t.text;
    return '<article class="nt-card hq-card">' +
      '<div class="nt-tags">' +
      '<span class="nt-tag hq-kind">' + esc(t.kind) + '</span>' +
      (t.section ? '<span class="nt-tag">' + esc(t.section) + '</span>' : '') +
      (t.dealTags.length ? t.dealTags.map(function (x) { return '<span class="nt-tag hq-deal">' + esc(x) + '</span>'; }).join('') : '') +
      (t.state ? '<span class="nt-tag state">' + esc(t.state) + '</span>' : '') +
      (t.due ? '<span class="nt-tag due">기한 ' + esc(t.due) + '</span>' : '') +
      '</div>' +
      '<h4>' + esc(String(t.title).replace(/^\[[^\]]*\]\s*/, '')) + '</h4>' +
      '<p>' + esc(body) + '</p>' +
      (t.speaker ? '<span class="nt-spk">' + esc(t.speaker) + '</span>' : '') +
      '<div class="hq-acts">' +
      (shareBadge(t)) +
      '<button type="button" class="mini-btn" data-hq-read="' + esc(t.id) + '">📄 원문</button>' +
      (canEditHq() ? '<button type="button" class="mini-btn" data-hq-edit="' + esc(t.id) + '">✏️ 수정</button>' : '') +
      '<button type="button" class="mini-btn" data-hq-hist="' + esc(t.id) + '">🕘 이력</button>' +
      (t.asset ? '<button type="button" class="mini-btn" data-hq-asset="' + esc(t.asset) + '">🗂 ' + esc(a) + '</button>' : '') +
      '</div></article>';
  }

  function renderBody() {
    var host = $('#adminHqBody');
    if (!host) return;
    if (S.mode === 'cal') { renderCalBody(host); return; }
    var note = $('#hqNote');
    if (note) note.textContent = S.loading ? '불러오는 중…' : (S.err || (S.src === 'articles' ? '※ 시트 admin 이관 전 원본(articles) 표시' : ''));
    if (S.loading && !S.items.length) { host.innerHTML = '<p class="ad-empty">회의록을 불러오는 중…</p>'; return; }
    if (!S.items.length) {
      host.innerHTML = '<div class="hq-empty">' +
        '<b>표시할 회의록이 없습니다.</b>' +
        '<p>' + esc(S.err || '관리자 로그인 상태와 네트워크를 확인한 뒤 ↻ 새로고침을 눌러 주세요.') + '</p>' +
        '</div>';
      return;
    }
    var list = rows();
    if (!list.length) { host.innerHTML = '<p class="ad-empty">조건에 맞는 회의록이 없습니다.</p>'; return; }
    host.innerHTML = '<div class="hq-count">' + list.length + '건</div>' + groupsHTML(list);
  }

  function render() {
    var host = $('#adminHqView');
    if (!host) return;
    if (!built()) { host.innerHTML = shellHTML(); bindShell(); }
    applyTab();
    var nd = $('#hqNaiDealWrap');
    if (nd) nd.innerHTML = naiDealHTML();
    renderMode(); renderKpi(); renderChips(); renderBody();
  }

  function bindShell() {
    var host = $('#adminHqView');
    if (!host) return;
    var rf = $('#hqRefresh');
    if (rf) rf.addEventListener('click', function () { load(true); });
    var nw = $('#hqNew');
    if (nw) nw.addEventListener('click', function () { openEditor(null); });
    var acl = $('#hqAcl');
    if (acl) acl.addEventListener('click', function () {
      if (window.NAI_ACL && window.NAI_ACL.open) { window.NAI_ACL.open(); return; }
      openAcl();
    });
    var bc = $('#hqBroadcast');
    if (bc) bc.addEventListener('click', function () {
      if (window.NAI_BROADCAST) window.NAI_BROADCAST.open();
      else toast('배포 화면(broadcast.js)을 불러오지 못했습니다. 새로고침해 주세요.', true);
    });
    var q = $('#hqQ');
    if (q) {
      var t = null;
      q.addEventListener('input', function () {
        clearTimeout(t);
        t = setTimeout(function () { S.q = q.value; renderBody(); }, 180);
      });
      q.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
        e.preventDefault(); e.stopPropagation();
        S.q = q.value; renderBody();
      });
    }
    var so = $('#hqSort');
    if (so) so.addEventListener('change', function () { S.sort = so.value; renderBody(); });
    host.addEventListener('click', function (e) {
      var tb = e.target.closest('[data-hq-tab]');
      if (tb) { S.tab = tb.getAttribute('data-hq-tab'); render(); return; }
      var ndb = e.target.closest('[data-hq-naideal]');
      if (ndb) {
        var ndk = ndb.getAttribute('data-hq-naideal');
        if (window.naiMap && window.naiMap.setDealType) { try { window.naiMap.setDealType(ndk); } catch (eNd) { /* noop */ } }
        if (window.naiShowView) { try { window.naiShowView('map'); } catch (eNd2) { /* noop */ } }
        return;
      }
      var md = e.target.closest('[data-hq-mode]');
      if (md) {
        S.mode = md.getAttribute('data-hq-mode'); S.q = '';
        var qi = $('#hqQ'); if (qi) qi.value = '';
        renderMode(); renderKpi(); renderChips(); renderBody(); return;
      }
      var pa = e.target.closest('[data-hq-past]');
      if (pa) { S.calPast = pa.getAttribute('data-hq-past') === '1'; renderChips(); renderBody(); return; }
      var cb = e.target.closest('[data-hq-cal]');
      if (cb) { openCal(cb.getAttribute('data-hq-cal')); return; }
      var k = e.target.closest('[data-hq-kind]');
      if (k) { S.kind = k.getAttribute('data-hq-kind'); renderChips(); renderBody(); return; }
      var d = e.target.closest('[data-hq-deal]');
      if (d) { S.deal = d.getAttribute('data-hq-deal'); renderChips(); renderBody(); return; }
      var r = e.target.closest('[data-hq-read]');
      if (r) { openReader(r.getAttribute('data-hq-read')); return; }
      var ed = e.target.closest('[data-hq-edit]');
      if (ed) { openEditor(byId(ed.getAttribute('data-hq-edit'))); return; }
      var hs = e.target.closest('[data-hq-hist]');
      if (hs) { openHistory(hs.getAttribute('data-hq-hist')); return; }
      var as = e.target.closest('[data-hq-asset]');
      if (as) {
        var id = as.getAttribute('data-hq-asset');
        /* 회의록·행정 목록의 물건 — 지도로 바로 가지 않고 그 자리에서 내용부터 (2026-12-09) */
        if (window.NAI_DETAIL && window.NAI_DETAIL.open(as, id,
            { backView: 'adminhq', backLabel: '행정' })) return;
        if (window.naiShowView) window.naiShowView('map');
        if (window.naiMap && window.naiMap.select) window.naiMap.select(id);
      }
    });
    var modal = $('#poolModal');
    if (modal && !modal._hqBound) {
      modal._hqBound = true;
      modal.addEventListener('click', function (e) {
        if (e.target === modal || e.target.closest('[data-close-modal]')) modal.classList.add('hidden');
      });
    }
  }

  function byId(id) {
    var all = S.items.concat(S.cal);
    return all.filter(function (x) { return x.id === id; })[0] || null;
  }

  function shareBadge(t) {
    if (!isAdmin()) return '';
    var sc = String(t.shareScope || 'all').toLowerCase();
    if (sc === 'admin') return '<span class="nt-tag" title="관리자만 볼 수 있습니다">🔒 관리자만</span>';
    if (sc === 'restricted') return '<span class="nt-tag" title="' + esc(t.shareWith || '') + '">👥 지정 ' + esc(String(t.shareWith || '').split(',').filter(Boolean).length) + '명</span>';
    return '<span class="nt-tag" title="행정 범위를 받은 사람 모두">🌐 전체 공유</span>';
  }

  function modalOpen(title, body) {
    var modal = $('#poolModal');
    if (!modal) { toast('화면을 열 수 없습니다.', true); return; }
    modal.innerHTML = '<div class="modal-card wide"><div class="modal-head"><h3>' + title + '</h3>' +
      '<button type="button" class="icon-btn" data-close-modal="1">×</button></div>' +
      '<div class="modal-body">' + body + '</div></div>';
    modal.classList.remove('hidden');
  }

  function paragraphs(text) {
    return String(text || '').split(/\n{2,}/).map(function (p) {
      return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }

  function openReader(id) {
    var t = byId(id);
    if (!t) return;
    var body = '<div class="read-meta">' + esc(t.date) + ' · ' + esc(t.kind) +
      (t.dealTags.length ? ' · ' + esc(t.dealTags.join(' / ')) : '') + ' · 관리자 전용</div>' +
      '<h2 class="read-title">' + esc(String(t.title).replace(/^\[[^\]]*\]\s*/, '')) + '</h2>' +
      (t.summary ? '<p class="read-sum">' + esc(t.summary) + '</p>' : '') +
      '<div class="read-body nw-body">' + (t.text ? paragraphs(t.text) : '<p class="hs-empty">본문이 비어 있습니다.</p>') + '</div>' +
      (t.asset ? '<p class="hq-meta">연결 물건: <b>' + esc(assetName(t.asset)) + '</b></p>' : '') +
      '<p class="hq-meta">최근 수정 ' + esc(t.updated_at || '—') + (t.updated_by ? ' · ' + esc(t.updated_by) : '') + '</p>';
    modalOpen('📄 회의록 원문', body);
  }

  function options(cur, list) {
    return list.map(function (o) {
      return '<option value="' + esc(o) + '"' + (cur === o ? ' selected' : '') + '>' + esc(o || '—') + '</option>';
    }).join('');
  }

  function openEditor(t) {
    var isNew = !t;
    var item = t || { id: '', date: todayStr(), kind: '팀장회의', title: '', summary: '', section: '', speaker: '', due: '', state: '', asset: '', dealTags: [], text: '' };
    var assetOpts = ['<option value="">— 없음 —</option>'].concat(assets().filter(function (a) {
      return String(a.source || '').indexOf('NAI') === 0 || String(a.id).indexOf('nai-') === 0 || String(a.id).indexOf('mtg-') === 0 || String(a.id).indexOf('hotel-') === 0;
    }).slice(0, 400).map(function (a) {
      return '<option value="' + esc(a.id) + '"' + (item.asset === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>';
    })).join('');
    var body = '<div class="fm-grid">' +
      '<label class="fm-row"><span>구분</span><select id="hqKind">' + options(item.kind, ['팀장회의', '월간회의']) + '</select></label>' +
      '<label class="fm-row"><span>일자</span><input id="hqDate" type="date" value="' + esc(item.date) + '"></label>' +
      '<label class="fm-row wide"><span>제목 *</span><input id="hqTitle" type="text" value="' + esc(String(item.title).replace(/^\[[^\]]*\]\s*/, '')) + '"></label>' +
      '<label class="fm-row"><span>섹션</span><input id="hqSection" type="text" value="' + esc(item.section) + '"></label>' +
      '<label class="fm-row"><span>발언·담당</span><input id="hqSpeaker" type="text" value="' + esc(item.speaker) + '"></label>' +
      '<label class="fm-row"><span>상태</span><input id="hqState" type="text" value="' + esc(item.state) + '"></label>' +
      '<label class="fm-row"><span>기한</span><input id="hqDue" type="text" value="' + esc(item.due) + '" placeholder="예) 2026-12-01"></label>' +
      '<label class="fm-row wide"><span>연결 물건</span><select id="hqAsset">' + assetOpts + '</select></label>' +
      '<label class="fm-row wide"><span>딜 구분 (TR/LM/매입/매각)</span><div class="hq-dealpick">' +
      ['TR', 'LM', '매입', '매각'].map(function (x) {
        return '<label><input type="checkbox" class="hq-dealck" value="' + x + '"' + (item.dealTags.indexOf(x) >= 0 ? ' checked' : '') + '> ' + x + '</label>';
      }).join('') + '</div></label>' +
      '<label class="fm-row wide"><span>요약</span><input id="hqSummary" type="text" value="' + esc(item.summary) + '"></label>' +
      '<label class="fm-row wide"><span>본문 *</span><textarea id="hqText" rows="12">' + esc(item.text) + '</textarea></label>' +
      (isAdmin() ? '<label class="fm-row"><span>공유 범위</span><select id="hqShare">' +
        [['all', '전체 공유 (행정 범위를 받은 사람 모두)'], ['restricted', '지정 인원만'], ['admin', '관리자만']].map(function (o) {
          return '<option value="' + o[0] + '"' + (String(item.shareScope || 'all') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select></label>' +
        '<label class="fm-row wide"><span>공유 대상 (이메일·쉼표 구분 — 지정 인원만 선택 시)</span>' +
        '<input id="hqShareWith" type="text" value="' + esc(item.shareWith || '') + '" placeholder="예) lead@example.com, acl-20261128-120000"></label>' : '') +
      '</div>' +
      '<p class="hq-meta">저장하면 이 회의록의 시트 행이 갱신되고, 누가·언제·무엇을 고쳤는지가 접속 로그(access_logs)에 수정 이력으로 남습니다. 다른 글은 건드리지 않습니다.</p>' +
      '<div class="fm-actions"><button type="button" class="btn btn-solid" id="hqSave">저장</button></div>' +
      '<div class="fm-err hidden" id="hqErr"></div>';
    modalOpen(isNew ? '＋ 회의록 등록' : '✏️ 회의록 수정', body);
    var btn = $('#hqSave');
    if (btn) btn.addEventListener('click', function () { save(t); });
  }

  function todayStr() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function val(id) { var el = $('#' + id); return el ? String(el.value || '').trim() : ''; }
  function formErr(msg) {
    var el = $('#hqErr');
    if (el) { el.textContent = msg; el.classList.remove('hidden'); }
  }

  /** 저장 — 구조화(JSON) 회의록은 text 필드만 바꾸고 나머지 키는 보존합니다. */
  function save(orig) {
    var title = val('hqTitle');
    var text = val('hqText');
    if (!title) { formErr('제목을 입력하세요.'); return; }
    if (!text) { formErr('본문을 입력하세요.'); return; }
    var kind = val('hqKind') || '팀장회의';
    var deal = $$('.hq-dealck').filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
    var body = text;
    if (orig && orig.raw === false) {
      var obj = {};
      try { obj = JSON.parse(orig.body || '{}') || {}; } catch (e) { obj = {}; }
      obj.section = val('hqSection'); obj.speaker = val('hqSpeaker');
      obj.due = val('hqDue'); obj.state = val('hqState'); obj.asset = val('hqAsset');
      obj.text = text;
      body = JSON.stringify(obj);
    }
    var tags = orig ? String(orig.tags || '') : '';
    tags = tags.split(',').map(function (x) { return x.trim(); }).filter(function (x) {
      return x && x !== '팀장회의' && x !== '월요회의' && x !== '월간회의' && !/^\d{4}-\d{2}-\d{2}$/.test(x);
    });
    tags.unshift(kind === '팀장회의' ? '팀장회의' : '월요회의');
    tags.push(val('hqDate'));
    var item = {
      id: orig ? orig.id : ('team-' + val('hqDate').replace(/-/g, '') + '-' + String(Date.now()).slice(-4)),
      date: val('hqDate') || todayStr(),
      kind: kind,
      title: '[' + kind + '] ' + title.replace(/^\[[^\]]*\]\s*/, ''),
      summary: val('hqSummary') || (val('hqSection') ? val('hqSection') + ' · ' + title : title),
      body: body,
      section: val('hqSection'), speaker: val('hqSpeaker'), due: val('hqDue'),
      state: val('hqState'), asset: val('hqAsset'),
      deal_tags: deal.join(','),
      tags: tags.join(','),
      source: orig ? '' : ('딜브릿지 직접 등록 ' + todayStr()),
      status: '비공개',
      updated_by: (window.naiMap && window.naiMap.state && window.naiMap.state.me && window.naiMap.state.me.name) || '관리자',
      updated_at: new Date().toISOString()
    };
    if (isAdmin()) {
      item.share_scope = val('hqShare') || 'all';
      item.share_with = val('hqShareWith');
    }
    var btn = $('#hqSave');
    if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }
    var changed = orig ? changedFields(orig, item) : ['신규 등록'];

    /* admin 탭을 서버가 실제로 읽어 주고 있을 때만 admin_save를 씁니다.
       (그렇지 않으면 서버가 알 수 없는 액션으로 조용히 넘겨 저장이 유실될 수 있어 articles 경로만 사용) */
    var tryAdminSave = (S.src === 'admin');
    (tryAdminSave ? apiPost({ action: 'admin_save', item: item }) : Promise.resolve(null)).then(function (j) {
      if (j && j.ok) return j;
      /* 서버에 admin_save 가 아직 없을 때 — 기존 articles 경로로 저장(이관 전 호환) */
      return apiPost({
        action: 'article_save',
        item: {
          id: item.id, title: item.title, date: item.date, status: '비공개',
          summary: item.summary, body: item.body, tags: item.tags, source: item.source || '딜브릿지 직접 등록'
        }
      }).then(function (k) {
        if (k && k.ok) { k.via = 'articles'; return k; }
        return k;
      });
    }).then(function (j) {
      if (!j || !j.ok) {
        if (btn) { btn.disabled = false; btn.textContent = '저장'; }
        formErr('저장하지 못했습니다: ' + ((j && j.error) || '서버 응답 없음'));
        return;
      }
      var detail = 'id=' + item.id + '|fields=' + changed.join('·').slice(0, 90) + '|by=' + item.updated_by;
      apiPost({ action: 'log_event', kind: 'admin_edit', detail: detail }).catch(function () { /* 로그 실패는 저장과 무관 */ });
      var modal = $('#poolModal');
      if (modal) modal.classList.add('hidden');
      toast(j.via === 'articles' ? '수정했습니다. (articles 경로 — admin 탭은 이관 시 동기화)' : '회의록을 저장했습니다.');
      load(true);
    }).catch(function () {
      if (btn) { btn.disabled = false; btn.textContent = '저장'; }
      formErr('네트워크 오류로 저장하지 못했습니다.');
    });
  }

  function changedFields(a, b) {
    var out = [];
    if (a.title !== b.title) out.push('제목');
    if (a.date !== b.date) out.push('일자');
    if (a.kind !== b.kind) out.push('구분');
    if (a.summary !== b.summary) out.push('요약');
    if (a.section !== b.section) out.push('섹션');
    if (a.speaker !== b.speaker) out.push('발언');
    if (a.state !== b.state) out.push('상태');
    if (a.due !== b.due) out.push('기한');
    if (a.asset !== b.asset) out.push('물건');
    if (a.dealTags.join(',') !== b.deal_tags) out.push('딜구분');
    if (a.text !== b.body) out.push('본문');
    return out.length ? out : ['변경 없음'];
  }

  /* 수정 이력 — access_logs(admin_edit) + 행의 updated_by/edit_log */
  function openHistory(id) {
    var t = byId(id);
    var body = '<div class="read-meta">' + esc(t ? t.title : id) + '</div>' +
      (t && t.edit_log ? '<p class="hq-meta">시트 기록: ' + esc(t.edit_log) + '</p>' : '') +
      '<div id="hqHistBody"><p class="hs-empty">이력을 불러오는 중…</p></div>';
    modalOpen('🕘 수정 이력', body);
    var host = $('#hqHistBody');
    apiGet('type=logs').then(function (j) {
      var logs = (j && j.ok && Array.isArray(j.logs)) ? j.logs : [];
      var hit = logs.filter(function (l) {
        return l.action === 'admin_edit' && String(l.detail || '').indexOf(id) >= 0;
      });
      if (!host) return;
      if (!hit.length) {
        host.innerHTML = '<p class="hs-empty">아직 앱에서 남긴 수정 이력이 없습니다.' +
          (t && t.updated_at ? '<br>시트 최근 수정: ' + esc(t.updated_at) + (t.updated_by ? ' · ' + esc(t.updated_by) : '') : '') + '</p>';
        return;
      }
      host.innerHTML = '<div class="ad-tablewrap"><table class="ad-table"><thead><tr><th>시각</th><th>수정자</th><th>내용</th></tr></thead><tbody>' +
        hit.sort(function (a, b) { return String(b.timestamp).localeCompare(String(a.timestamp)); }).map(function (l) {
          return '<tr><td class="nowrap">' + esc(String(l.timestamp || '').replace('T', ' ').slice(0, 16)) + '</td>' +
            '<td>' + esc(l.name || l.role || '—') + '</td><td class="ad-det">' + esc(l.detail || '') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }).catch(function () {
      if (host) host.innerHTML = '<p class="hs-empty">이력을 불러오지 못했습니다.</p>';
    });
  }

  /* ───────────────── 접근 명단 (admin_access) ─────────────────
     운영: 대표가 이름을 말하면 이 명단에 등록한다. 이름은 표시용이고,
     실제 접근 판정은 명함 이메일(account)로 한다. 등록·해제는 모두 이력으로 남는다. */

  function loadAcl(force) {
    if (!isAdmin()) return Promise.resolve(false);
    if (S.aclLoaded && !force) return Promise.resolve(true);
    return apiGet('type=admin_access').then(function (j) {
      S.aclLoaded = true;
      if (j && j.ok && Array.isArray(j.items)) { S.acl = j.items; S.aclErr = ''; return true; }
      S.acl = []; S.aclErr = 'server';
      return false;
    }).catch(function () { S.aclLoaded = true; S.acl = []; S.aclErr = 'net'; return false; });
  }

  function aclTableHTML() {
    if (!S.aclLoaded) return '<p class="hs-empty">명단을 불러오는 중…</p>';
    if (S.aclErr) {
      return '<div class="hq-empty"><b>명단을 서버에서 읽지 못했습니다.</b>' +
        '<p>지금은 비공개 시트의 <b>admin_access</b> 탭을 직접 고쳐 주세요. 한 줄에 ' +
        'id · 이름 · 소속 · 명함 이메일 · 권한(VIEW/EDIT) · 상태(허용/해제) · 부여자 · 부여일 · 해제자 · 해제일 · 메모 순서입니다. ' +
        '시트를 고친 뒤 ↻ 새로고침을 누르면 반영됩니다.</p></div>';
    }
    var live = S.acl.filter(function (r) { return String(r.status || '허용') !== '해제'; });
    if (!live.length) return '<p class="hs-empty">등록된 사람이 없습니다. 이름·명함 이메일을 넣고 [등록]을 누르면 그 사람에게만 행정 탭이 열립니다.</p>';
    return '<div class="ad-tablewrap"><table class="ad-table"><thead><tr>' +
      '<th>이름</th><th>소속</th><th>명함 이메일</th><th>권한</th><th>부여</th><th></th></tr></thead><tbody>' +
      live.map(function (r) {
        return '<tr><td><b>' + esc(r.name || '') + '</b></td><td>' + esc(r.org || '') + '</td>' +
          '<td>' + esc(r.email || '') + '</td>' +
          '<td>' + esc(r.access || 'VIEW') + '</td>' +
          '<td class="nowrap">' + esc([r.granted_by, String(r.granted_at || '').slice(0, 10)].filter(Boolean).join(' · ')) + '</td>' +
          '<td><button type="button" class="mini-btn danger" data-hq-revoke="' + esc(r.id || r.email) + '">해제</button></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function openAcl() {
    var body = '<div class="read-meta">내부 주소록 · 행정 탭 접근 명단 · 관리자 전용</div>' +
      '<p class="hq-meta">이름을 말씀하시면 여기에 등록합니다. <b>실제 접근 판정은 명함 이메일</b>로 하고, 이름은 표시용입니다(동명이인 구분). ' +
      '등록·해제는 누가·언제 했는지 이력으로 남습니다.</p>' +
      '<div class="hq-acl-pick">' +
      '<label style="display:block;font-size:12px;opacity:.75;margin-bottom:4px">직원 찾기 (네이버웍스 조직도)</label>' +
      '<input id="aclSearch" type="search" autocomplete="off" placeholder="이름 또는 이메일 — 예) 김광연, noah@" style="width:100%;padding:8px 10px;border:1px solid rgba(11,43,74,.18);border-radius:8px;font-size:13px">' +
      '<div id="aclHits" class="hq-acl-hits"></div>' +
      '<div class="hq-acl-dir" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px"><span id="aclDirInfo" class="hq-meta" style="flex:1;min-width:180px"></span>' +
      '<label class="mini-btn" style="cursor:pointer;display:inline-block">직원 목록 파일<input id="aclDirFile" type="file" accept=".json,.csv,text/csv,application/json" style="display:none"></label>' +
      '<button type="button" class="mini-btn" id="aclDirSync">서버에서 새로고침</button></div>' +
      '</div>' +
      '<div class="hq-acl-form">' +
      '<label><span>이름 *</span><input id="aclName" type="text" placeholder="예) 김광연"></label>' +
      '<label><span>소속</span><input id="aclOrg" type="text" placeholder="예) CM팀"></label>' +
      '<label><span>명함 이메일 *</span><input id="aclEmail" type="email" placeholder="name@example.com"></label>' +
      '<label><span>권한</span><select id="aclAccess"><option value="VIEW">열람만</option><option value="EDIT">열람 + 수정</option></select></label>' +
      '<button type="button" class="btn btn-solid" id="aclAdd">등록</button></div>' +
      '<div id="aclBody">' + aclTableHTML() + '</div>' +
      '<div class="fm-err hidden" id="aclErr"></div>';
    modalOpen('🔐 내부 주소록 · 권한 명단', body);
    loadAcl(true).then(function () {
      var host = $('#aclBody');
      if (host) host.innerHTML = aclTableHTML();
    });
    var add = $('#aclAdd');
    if (add) add.addEventListener('click', function () { saveAcl(); });
    wireDirPicker();
    if (!dirGet()) {
      dirFetch().then(function () {
        var info2 = $('#aclDirInfo');
        if (info2) info2.innerHTML = dirInfoHTML();
        renderHits();
      });
    }
    var box = $('#aclBody');
    if (box && !box._bound) {
      box._bound = true;
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-hq-revoke]');
        if (!b) return;
        var key = b.getAttribute('data-hq-revoke');
        var row = S.acl.filter(function (r) { return (r.id || r.email) === key; })[0];
        if (!row) return;
        if (!window.confirm('“' + (row.name || row.email) + '” 님의 행정 탭 접근을 해제할까요?')) return;
        b.disabled = true;
        apiPost({ action: 'admin_acl_revoke', id: row.id || '', email: row.email || '' }).then(function (j) {
          b.disabled = false;
          if (j && j.ok) {
            row.status = '해제';
            logAcl('revoke', row);
            var host = $('#aclBody'); if (host) host.innerHTML = aclTableHTML();
            toast('접근을 해제했습니다.');
          } else toast('해제하지 못했습니다: ' + ((j && j.error) || '서버 응답 없음'), true);
        }).catch(function () { b.disabled = false; toast('해제하지 못했습니다(네트워크)', true); });
      });
    }
  }

  /* ── 직원 목록(후보) — 네이버웍스 조직도 수집본 ─────────────────
     이 목록은 내부 직원 이름·이메일이라 공개 저장소(GitHub Pages)에 넣지 않습니다.
     ① 서버가 type=admin_directory 로 내려주면 그것을, ② 아니면 관리자가 한 번
     불러온 파일(JSON/CSV)을 이 브라우저(localStorage)에 저장해 썼니다. */
  var DIR_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':admin-dir:v1';

  function dirGet() {
    if (S.dir) return S.dir;
    try {
      var raw = localStorage.getItem(DIR_KEY);
      if (raw) {
        var j = JSON.parse(raw);
        if (j && Array.isArray(j.people) && j.people.length) { S.dir = j; S.dirSrc = 'file'; }
      }
    } catch (e) { /* 손상된 캐시는 무시 */ }
    return S.dir;
  }

  function dirSave(obj, src) {
    S.dir = obj; S.dirSrc = src;
    try { localStorage.setItem(DIR_KEY, JSON.stringify(obj)); } catch (e) { /* 저장 불가는 무시 */ }
  }

  function dirInfoHTML() {
    var d = dirGet();
    if (!d || !d.people || !d.people.length) {
      return '직원 목록이 아직 없습니다.' +
        (S.dirChecked ? ' (서버 <b>admin_directory</b>에도 없음)' : '') +
        ' <b>직원 목록 파일</b>(JSON/CSV)을 한 번 불러오면 이 브라우저에 저장됩니다.';
    }
    var when = d.collected_at || d.saved_at || '';
    return '직원 ' + d.people.length + '명' + (when ? ' · ' + esc(String(when).slice(0, 10)) + ' 수집' : '') +
      (S.dirSrc === 'server' ? ' · 서버' : ' · 이 브라우저 저장본') +
      ' <span style="opacity:.7">— 내부 전용, 외부 공개 금지</span>';
  }

  function dirFilter(q) {
    var d = dirGet();
    if (!d || !Array.isArray(d.people)) return [];
    var k = String(q || '').trim().toLowerCase();
    var list = d.people.filter(function (p) {
      if (!k) return true;
      return (p.name || '').toLowerCase().indexOf(k) >= 0 ||
        (p.email || '').toLowerCase().indexOf(k) >= 0 ||
        (p.dept || '').toLowerCase().indexOf(k) >= 0;
    });
    return list.slice(0, 8);
  }

  function renderHits() {
    var host = $('#aclHits');
    if (!host) return;
    var q = aclVal('aclSearch');
    var d = dirGet();
    if (!d || !d.people || !d.people.length) {
      host.innerHTML = '<div class="hq-meta" style="padding:6px 0">' +
        (S.dirChecked
          ? '직원 목록이 서버에도 없어 이름·이메일로 찾을 수 없습니다. '
          : '직원 목록을 아직 불러오지 않았습니다. ') +
        '아래 <b>이름 · 명함 이메일</b>을 직접 입력해도 바로 등록됩니다.</div>';
      return;
    }
    if (!q) { host.innerHTML = ''; return; }
    var hits = dirFilter(q);
    if (!hits.length) { host.innerHTML = '<div class="hq-meta" style="padding:6px 0">일치하는 직원이 없습니다. 이름 두 글자 이상 또는 이메일 앞부분으로 시도해 보세요.</div>'; return; }
    host.innerHTML = hits.map(function (p, i) {
      var sub = [p.dept, p.title].filter(Boolean).join(' · ');
      return '<button type="button" class="hq-acl-hit" data-dir-hit="' + i + '" style="display:block;width:100%;text-align:left;border:1px solid rgba(11,43,74,.14);background:#fff;border-radius:8px;padding:7px 10px;margin:4px 0;cursor:pointer">' +
        '<b>' + esc(p.name) + '</b> <span style="opacity:.75;font-size:11.5px">' + esc(sub) + '</span><br>' +
        '<span style="font-size:11.5px;opacity:.85">' + esc(p.email || '') + '</span></button>';
    }).join('');
    Array.prototype.forEach.call(host.querySelectorAll('[data-dir-hit]'), function (b) {
      b.addEventListener('click', function () {
        var p = hits[Number(b.getAttribute('data-dir-hit'))];
        if (!p) return;
        var n = $('#aclName'), o = $('#aclOrg'), e = $('#aclEmail');
        if (n) n.value = p.name || '';
        if (o) o.value = p.dept || p.org || '';
        if (e) e.value = p.email || '';
        host.innerHTML = '<div class="hq-meta" style="padding:6px 0">선택: <b>' + esc(p.name) + '</b> · ' + esc([p.dept, p.title].filter(Boolean).join(' · ')) + ' · ' + esc(p.email || '') + ' — 권한을 고르고 [등록]을 누르세요.</div>';
        var acc = $('#aclAccess');
        if (acc) acc.focus();
      });
    });
  }

  function dirImportText(text) {
    var people = [];
    var t = String(text || '').replace(/^\ufeff/, '').trim();
    if (!t) return 0;
    if (t.charAt(0) === '{' || t.charAt(0) === '[') {
      var j = JSON.parse(t);
      people = (j && Array.isArray(j.people)) ? j.people : (Array.isArray(j) ? j : []);
    } else {
      var lines = t.split(/\r?\n/).filter(function (l) { return l.trim(); });
      var hdr = lines.shift().split(',').map(function (h) { return h.trim().replace(/^"|"$/g, ''); });
      lines.forEach(function (ln) {
        var cells = [], cur = '', q = false, i, c;
        for (i = 0; i < ln.length; i++) {
          c = ln.charAt(i);
          if (c === '"') { if (q && ln.charAt(i + 1) === '"') { cur += '"'; i++; } else q = !q; }
          else if (c === ',' && !q) { cells.push(cur); cur = ''; }
          else cur += c;
        }
        cells.push(cur);
        var o = {};
        hdr.forEach(function (h, k) { o[h] = String(cells[k] || '').trim(); });
        people.push({ name: o.name, org: o.org, dept: o.dept, title: o.title, email: o.email });
      });
    }
    people = people.filter(function (p) { return p && p.name && p.email; });
    if (!people.length) return 0;
    dirSave({ version: 'import', collected_at: new Date().toISOString().slice(0, 10), people: people }, 'file');
    return people.length;
  }

  function wireDirPicker() {
    var info = $('#aclDirInfo');
    if (info) info.innerHTML = dirInfoHTML();
    var s = $('#aclSearch');
    if (s) {
      s.addEventListener('input', renderHits);
      s.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          var first = $('#aclHits [data-dir-hit]');
          if (first) first.click();
        }
      });
    }
    var f = $('#aclDirFile');
    if (f) f.addEventListener('change', function () {
      var file = f.files && f.files[0];
      if (!file) return;
      var rd = new FileReader();
      rd.onload = function () {
        var n = 0;
        try { n = dirImportText(String(rd.result || '')); } catch (e) { n = 0; }
        if (!n) { toast('직원 목록을 읽지 못했습니다. JSON(admin_directory.json) 또는 CSV 파일인지 확인해 주세요.', true); return; }
        if (info) info.innerHTML = dirInfoHTML();
        toast('직원 ' + n + '명 목록을 불러왔습니다. 이 브라우저에만 저장됩니다.');
        renderHits();
      };
      rd.readAsText(file, 'utf-8');
    });
    var sync = $('#aclDirSync');
    if (sync) sync.addEventListener('click', function () {
      sync.disabled = true; sync.textContent = '확인 중…';
      dirFetch().then(function (okd) {
        sync.disabled = false; sync.textContent = '서버에서 새로고침';
        if (info) info.innerHTML = dirInfoHTML();
        renderHits();
        if (!okd) toast('서버에 직원 목록이 아직 없습니다. 파일로 불러와 주세요.', true);
      });
    });
  }

  function dirFetch() {
    return apiGet('type=admin_directory').then(function (j) {
      S.dirChecked = true;
      if (j && j.ok && Array.isArray(j.people) && j.people.length) {
        dirSave({ people: j.people, version: j.version || '', collected_at: j.collected_at || '', saved_at: j.saved_at || '' }, 'server');
        return true;
      }
      return false;
    }).catch(function () { return false; });
  }

  function aclVal(id) { var el = $('#' + id); return el ? String(el.value || '').trim() : ''; }

  function saveAcl() {
    var name = aclVal('aclName'), email = aclVal('aclEmail');
    var err = $('#aclErr');
    var fail = function (m) { if (err) { err.textContent = m; err.classList.remove('hidden'); } };
    if (!name) return fail('이름을 입력하세요.');
    if (!email || email.indexOf('@') < 0) return fail('명함 이메일을 정확히 입력하세요(판정 기준).');
    var me = (window.naiMap && window.naiMap.state && window.naiMap.state.me && window.naiMap.state.me.name) || '관리자';
    var item = {
      id: 'acl-' + Date.now().toString(36),
      name: name, org: aclVal('aclOrg'), email: email.toLowerCase(),
      access: aclVal('aclAccess') || 'VIEW', status: '허용',
      granted_by: me, granted_at: new Date().toISOString(),
      revoked_by: '', revoked_at: '', note: ''
    };
    var btn = $('#aclAdd');
    if (btn) { btn.disabled = true; btn.textContent = '등록 중…'; }
    apiPost({ action: 'admin_acl_save', item: item }).then(function (j) {
      if (btn) { btn.disabled = false; btn.textContent = '등록'; }
      if (j && j.ok) {
        S.acl.push(item);
        logAcl('grant', item);
        var host = $('#aclBody'); if (host) host.innerHTML = aclTableHTML();
        ['aclName', 'aclOrg', 'aclEmail', 'aclSearch'].forEach(function (k) { var el = $('#' + k); if (el) el.value = ''; });
        var hitsHost = $('#aclHits'); if (hitsHost) hitsHost.innerHTML = '';
        toast(item.name + ' 님에게 행정 탭 ' + (item.access === 'EDIT' ? '열람·수정' : '열람') + ' 권한을 등록했습니다.');
      } else {
        fail('등록하지 못했습니다: ' + ((j && j.error) || '서버 응답 없음') + ' — 서버 패치(Admin.gs) 전에는 시트 admin_access 탭에 직접 한 줄 추가해 주세요.');
      }
    }).catch(function () {
      if (btn) { btn.disabled = false; btn.textContent = '등록'; }
      fail('등록하지 못했습니다(네트워크).');
    });
  }

  function logAcl(action, row) {
    var detail = 'id=' + (row.id || '') + '|' + action + '|' + (row.name || '') + '|' + (row.email || '') + '|' + (row.access || 'VIEW');
    apiPost({ action: 'log_event', kind: action === 'grant' ? 'admin_access_grant' : 'admin_access_revoke', detail: detail })
      .catch(function () { /* 로그 실패는 화면과 무관 */ });
  }

  /* ───────────────── 공개 인터페이스 ───────────────── */

  function show() {
    if (!canAccess()) {
      toast('회의록 열람 권한이 없습니다.', true);
      if (window.naiShowView) window.naiShowView('home');
      return;
    }
    render();
    load(false);
  }
  function reset() {
    clear();
    if ($('#adminHqView') && !$('#adminHqView').classList.contains('hidden')) { render(); load(false); }
  }
  function prefetch() { syncTab(); load(false); }

  window.NAI_HQ = {
    show: show, reset: reset, prefetch: prefetch, load: load,
    canAccess: canAccess, acl: function () { return S.acl; },
    openAcl: openAcl,
    state: S, team: function () { return S.items; }, isReady: function () { return S.loaded; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { prefetch(); });
  else prefetch();
})();
