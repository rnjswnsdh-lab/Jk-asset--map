/* =========================================================================
   딜브릿지 — advisor.js  (🧾 자문사 딜, 2026-11-28 개편)
   -------------------------------------------------------------------------
   [개편 내용]
   기존 '자문사 딜 참여 접수(lois) 처리 시트' → '자문사별 매각 자문 진행현황판'
   - 상단: 자문사 그룹(Big4·글로벌PM·국내) · 자문사 · 진행단계 필터, 요약 타일
   - 본문: 자산 카드(자산·섹터·권역·규모·자문사·단계·매도자·포인트·출처)
   - 하단: 자문사별 요약 매트릭스 + 자문사 동향 + (접이식) 참여 접수 처리 시트
   데이터는 advisordata.js(공개 보도·딜북·SPI·딜브릿지 자산 DB 확인분)에서 읽습니다.
   접수(lois) 시트는 읽기 전용으로 그대로 유지합니다.

   [2026-11-29 추가 — 물건 DB 연결]
   - advisordata.js 의 asset_id 로 카드·행 → 물건 상세(지도) 이동
   - 물건 상세(app.js) → '관련 자문사 딜' 역링크(NAI_ADVISE_LINKS.section → focus)
   - NAI Korea 참여 딜 배지 + 'NAI 참여' 필터
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var TOKEN_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':token:v1';
  var DATA = window.NAI_ADVISOR_DATA || { advisors: [], deals: [], stageDefs: [] };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var ADV = {};
  DATA.advisors.forEach(function (a) { ADV[a.id] = a; });
  var STAGE = {};
  DATA.stageDefs.forEach(function (s) { STAGE[s.id] = s; });
  var STAGE_ORDER = DATA.stageDefs.map(function (s) { return s.id; });

  var SECTOR = {
    office: { label: '오피스', icon: '🏢' },
    logistics: { label: '물류', icon: '📦' },
    dc: { label: '데이터센터', icon: '🖥️' },
    hotel: { label: '호텔', icon: '🏨' },
    golf: { label: '골프', icon: '⛳' },
    retail: { label: '리테일', icon: '🛍️' },
    land: { label: '개발부지', icon: '🗺️' },
    corporate: { label: '기업 M&A', icon: '🏭' }
  };

  var S = { group: 'all', adv: '', stage: 'all', q: '', view: 'card', intakeOpen: false, nai: false, highlight: '',
            sector: 'all', zone: 'all', seller: '',
            mode: 'deals' };   /* deals = 자문사 딜 / exp = 만기 예상 물건 */

  /* 물건 DB(assets) 역인덱스 — 물건 상세에서 '관련 자문사 딜'을 찾습니다 */
  var BY_ASSET = {};
  DATA.deals.forEach(function (d) {
    if (d.asset_id) (BY_ASSET[d.asset_id] = BY_ASSET[d.asset_id] || []).push(d);
  });
  function dealOf(id) {
    for (var i = 0; i < DATA.deals.length; i++) if (DATA.deals[i].id === id) return DATA.deals[i];
    return null;
  }

  /* ⏰ 만기 예상 딜 — deals 와 같은 자산은 deal(deals.id)로 연결 */
  var EXP = DATA.expectedDeals || [];
  var EXPMETA = DATA.expectedMeta || {};
  var EXP_BY_DEAL = {};
  EXP.forEach(function (e) { if (e.deal) (EXP_BY_DEAL[e.deal] = EXP_BY_DEAL[e.deal] || []).push(e); });
  function expOf(id) {
    for (var i = 0; i < EXP.length; i++) if (EXP[i].id === id) return EXP[i];
    return null;
  }
  function naiCount() { return DATA.deals.filter(function (d) { return d.nai; }).length; }

  /* ───────────── 공통 유틸 ───────────── */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function token() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function role() { return (window.naiMap && window.naiMap.role) ? window.naiMap.role() : 'external'; }
  function isAdmin() { return role() === 'admin'; }
  function toast(m, err) {
    if (window.naiToast) { window.naiToast(m, err); return; }
    var el = $('#toast');
    if (!el) return;
    el.textContent = m; el.className = 'toast' + (err ? ' err' : '');
    setTimeout(function () { el.classList.add('hidden'); }, 3000);
  }
  function fmtNum(n) { return (n === null || n === undefined || isNaN(n)) ? '' : Number(n).toLocaleString('ko-KR'); }
  function todayStr() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  /* 출처·근거 표기는 관리자(준오 님) 세션에만 보입니다 (2026-12-06) */
  function canSeeSource() { return role() === 'admin'; }
  function advOf(id) { return ADV[id] || { id: id, name: id, short: id, group: 'etc', color: '#64748b' }; }
  function advNames(d) {
    if (!d.advisors || !d.advisors.length) return '';
    return d.advisors.map(function (id) { return advOf(id).short; }).join(' · ');
  }
  function stageIdx(id) { var i = STAGE_ORDER.indexOf(id); return i < 0 ? 0 : i; }

  /* ───────────── 필터 ───────────── */
  function inGroup(d) {
    if (S.group === 'all') return true;
    if (!d.advisors || !d.advisors.length) return false;
    return d.advisors.some(function (id) { return advOf(id).group === S.group; });
  }

  /* ── 섹터·권역·매도인 필터 (2026-12-06) ── */
  var DEAL_SECTOR_ORDER = ['office', 'logistics', 'dc', 'hotel', 'golf', 'retail', 'land', 'corporate'];
  function dealSectorOf(d) { return (d && d.sector && SECTOR[d.sector]) ? d.sector : 'etc'; }
  function dealSectorLabel(k) {
    if (k === 'etc') return '미분류';
    var s = SECTOR[k] || {};
    return s.label || k;
  }
  function dealSectorIcon(k) { var s = SECTOR[k] || {}; return s.icon || ''; }
  function dealZone(d) {
    if (!d || d.sector !== 'office') return '';
    var r = String(d.region || '');
    if (r === 'BBD' || r === '분당' || r === '판교') return 'BBD';
    if (r === 'CBD' || r === 'GBD' || r === 'YBD') return r;
    return 'ETC';
  }
  function sellerOf(d) { return String((d && d.seller) || '').trim(); }
  function sellerList() {
    var seen = {};
    DATA.deals.forEach(function (d) {
      var s = sellerOf(d);
      if (s && s !== '—' && s !== '미공개') seen[s] = 1;
    });
    return Object.keys(seen).sort(function (a, b) { return a.localeCompare(b, 'ko'); });
  }
  /* 매도인 셀렉트 — 자문사·섭터 필터와 교차 적용됩니다 */
  function sellerSelectHTML(id, cur, list, label) {
    return '<select id="' + id + '" class="adx-xsort adx-seller" aria-label="' + esc(label || '매도인') + '">' +
      '<option value="">' + esc((label || '매도인') + ' 전체') + '</option>' +
      list.map(function (s) {
        return '<option value="' + esc(s) + '"' + (cur === s ? ' selected' : '') + '>' + esc(s) + '</option>';
      }).join('') + '</select>';
  }
  /* 섹터·권역을 뺀 나머지 조건 — 섹터 칩 건수·소계 계산에 씁니다 */
  function matchesBase(d) {
    if (S.nai && !d.nai) return false;
    if (S.adv && (d.advisors || []).indexOf(S.adv) < 0) return false;
    if (!S.adv && !inGroup(d)) return false;
    if (S.stage !== 'all' && d.stage !== S.stage) return false;
    if (S.seller && sellerOf(d).indexOf(S.seller) < 0) return false;
    var q = S.q.trim().toLowerCase();
    if (!q) return true;
    var blob = [d.name, d.where, d.seller, d.point, advNames(d), (d.co || []).join(' '),
      SECTOR[d.sector] && SECTOR[d.sector].label, d.region, d.price].join(' ').toLowerCase();
    return blob.indexOf(q) >= 0;
  }
  function matches(d) {
    if (!matchesBase(d)) return false;
    if (S.sector !== 'all' && dealSectorOf(d) !== S.sector) return false;
    if (S.sector === 'office' && S.zone !== 'all' && dealZone(d) !== S.zone) return false;
    return true;
  }
  function dealBreak(k) {
    var sum = 0, n = 0;
    DATA.deals.filter(matchesBase).forEach(function (d) {
      if (dealSectorOf(d) !== k) return;
      n++;
      if (typeof d.val === 'number') sum += d.val;
    });
    return { n: n, sum: sum };
  }
  function rows() {
    return DATA.deals.filter(matches).slice().sort(function (a, b) {
      var sa = stageIdx(a.stage), sb = stageIdx(b.stage);
      if (sa !== sb) return sa - sb;
      return String(b.asOf).localeCompare(String(a.asOf));
    });
  }
  function stageCount(id) {
    return DATA.deals.filter(function (d) { return d.stage === id; }).length;
  }
  function advCount(id) {
    return DATA.deals.filter(function (d) { return (d.advisors || []).indexOf(id) >= 0; }).length;
  }
  function sumVal(list) {
    var sum = 0, n = 0;
    list.forEach(function (d) { if (typeof d.val === 'number') { sum += d.val; n++; } });
    return { sum: sum, n: n };
  }

  /* ───────────── 화면: 헤더 ───────────── */
  /* 상단 모드 전환 (자문사 딜 ↔ 만기 예상 물건) */
  function modeBar() {
    return '<div class="adx-modebar">' +
      '<button type="button" class="adx-modebtn' + (S.mode === 'deals' ? ' is-on' : '') + '" data-adx-mode="deals">' +
        '🧾 자문사 딜 <b>' + DATA.deals.length + '</b></button>' +
      '<button type="button" class="adx-modebtn' + (S.mode === 'exp' ? ' is-on' : '') + '" data-adx-mode="exp">' +
        '⏰ 만기 예상 물건 <b>' + EXP.length + '</b></button>' +
      '<span class="adx-modehint">자문사 딜과 만기 예상 물건은 같은 화면에서 서로 전환해 볼 수 있고, 두 목록 모두 카드·표 보기를 지원합니다.</span>' +
      '</div>';
  }

  /* 섹터 칩 — 건수와 확인 규모(억원) 소계를 함께 표시 */
  function dealSectorChipsHTML() {
    var total = DATA.deals.filter(matchesBase).length;
    var h = '<button type="button" class="adx-group' + (S.sector === 'all' ? ' is-on' : '') + '" data-adx-sector="all">전체 섹터 <b>' + total + '</b></button>';
    var add = function (k) {
      var b = dealBreak(k);
      if (!b.n) return;
      h += '<button type="button" class="adx-group' + (S.sector === k ? ' is-on' : '') + '" data-adx-sector="' + k + '">' +
        (dealSectorIcon(k) ? dealSectorIcon(k) + ' ' : '') + esc(dealSectorLabel(k)) + ' <b>' + b.n + '</b>' +
        (b.sum ? ' · ' + fmtNum(b.sum) + '억' : '') + '</button>';
    };
    DEAL_SECTOR_ORDER.forEach(add);
    add('etc');
    return h;
  }
  function dealZoneChipsHTML() {
    var base = DATA.deals.filter(matchesBase).filter(function (d) { return d.sector === 'office'; });
    var h = '<button type="button" class="adx-zchip' + (S.zone === 'all' ? ' is-on' : '') + '" data-adx-zone="all">전체 <b>' + base.length + '</b></button>';
    EXP_ZONE_ORDER.forEach(function (z) {
      var sub = base.filter(function (d) { return dealZone(d) === z; });
      if (!sub.length) return;
      var sum = 0;
      sub.forEach(function (d) { if (typeof d.val === 'number') sum += d.val; });
      h += '<button type="button" class="adx-zchip' + (S.zone === z ? ' is-on' : '') + '" data-adx-zone="' + z + '">' +
        EXP_ZONE_LABEL[z] + ' <b>' + sub.length + '</b>' + (sum ? ' · ' + fmtNum(sum) + '억' : '') + '</button>';
    });
    return h;
  }

  function shell() {
    var live = DATA.deals.filter(function (d) { return d.stage !== 'done'; });
    var ex = DATA.deals.filter(function (d) { return d.stage === 'ex' || d.stage === 'spa'; });
    var undecided = DATA.deals.filter(function (d) { return !d.advisors.length; });
    var v = sumVal(DATA.deals);
    var h = '';
    h += modeBar();
    h += '<div class="adx-head">';
    h += '<div class="adx-head-main">' +
      '<h2>🧾 자문사 딜 — 자문사별 매각 자문 진행현황판</h2>' +
      '<p>Big 4 회계법인 · 글로벌 PM · 국내 자문사가 <b>지금 어느 자산을 어느 단계에서</b> 맡고 있는지 한 화면에 정리했습니다. ' +
      '투자자·자문사 모두 타사 진행 딜까지 비교할 수 있습니다.</p>' +
      '<p class="adx-meta">기준 <b>' + esc(DATA.asOf) + '</b> · 자문사 <b>' + (DATA.advisors.length - 1) + '곳</b>+기타 · ' +
      '수록 <b>' + DATA.deals.length + '건</b> · 규모 확인분 합계 <b>' + fmtNum(v.sum) + '억원</b>(' + v.n + '건, 거론가·추산 포함)' +
      (canSeeSource() ? ' · 출처: 보도·딜북·SPI·각사 발표 + 딜브릿지 자산 DB' : '') + '</p>' +
      '</div>';
    h += '<div class="adx-tools">' +
      '<button type="button" class="btn btn-primary" data-adx="intake">＋ 자문사 딜 참여 접수</button>' +
      '<button type="button" class="btn btn-ghost" data-adx="csv">📥 목록 CSV</button>' +
      '</div></div>';

    h += '<div class="adx-stats">' +
      statTile('진행 중 딜', live.length, '건', '완료·종결 제외') +
      statTile('우협·계약 단계', ex.length, '건', '가격 협상·계약 구간') +
      statTile('자문사 미정', undecided.length, '건', 'RFP 진행 중') +
      statTile('Big 4 비중', big4Share(), '%', '진행 딜 기준') +
      '</div>';

    /* 그룹 */
    h += '<div class="adx-groups">';
    DATA.groups && DATA.groups.forEach(function (g) {
      h += '<button type="button" class="adx-group' + (S.group === g.id ? ' is-on' : '') + '" data-adx-group="' + esc(g.id) + '">' + esc(g.label) + '</button>';
    });
    h += '</div>';

    /* 자문사 칩 */
    h += '<div class="adx-advs">';
    h += '<button type="button" class="adx-adv all' + (!S.adv ? ' is-on' : '') + '" data-adx-adv="">전체 자문사 <b>' + DATA.deals.length + '</b></button>';
    DATA.advisors.forEach(function (a) {
      var n = advCount(a.id);
      var show = S.group === 'all' || a.group === S.group;
      if (!show) return;
      h += '<button type="button" class="adx-adv' + (S.adv === a.id ? ' is-on' : '') + (n ? '' : ' is-zero') + '" data-adx-adv="' + esc(a.id) + '" ' +
        'style="--adx-c:' + esc(a.color) + '" title="' + esc(a.memo) + '">' +
        '<span class="dot"></span>' + esc(a.short) + ' <b>' + n + '</b></button>';
    });
    h += '</div>';

    /* 단계 */
    h += '<div class="adx-stages">';
    h += '<button type="button" class="adx-stage all' + (S.stage === 'all' ? ' is-on' : '') + '" data-adx-stage="all">전체 <b>' + DATA.deals.length + '</b></button>';
    DATA.stageDefs.forEach(function (st) {
      h += '<button type="button" class="adx-stage' + (S.stage === st.id ? ' is-on' : '') + '" data-adx-stage="' + esc(st.id) + '" style="--adx-c:' + esc(st.color) + '">' +
        '<i></i>' + esc(st.label) + ' <b>' + stageCount(st.id) + '</b></button>';
    });
    h += '</div>';

    /* NAI 참여 딜만 보기 — 타사 자문 딜과 섞여 보이지 않도록 (2026-11-29) */
    h += '<div class="adx-flags">' +
      '<button type="button" class="adx-flag' + (S.nai ? ' is-on' : '') + '" data-adx-nai="1" title="NAI Korea 가 자문·공동 수임으로 참여한 딜만 봅니다">' +
      '🏷️ NAI 참여 딜 <b>' + naiCount() + '</b></button>' +
      '<span class="adx-flag-help">우리(NAI) 수임·공동 수임 · RFP 제안 참여 건만 골라 봅니다. 타사 자문 딜은 🏢 NAI 매각·임대 탭과 별개로 이 화면에 그대로 남습니다.</span></div>';

    /* 섹터·권역 필터 — 만기 예상 물건 화면과 같은 기준 (2026-12-06) */
    h += '<div class="adx-groups adx-dsectors" id="adxSectors">' + dealSectorChipsHTML() + '</div>';
    h += '<div class="adx-groups adx-xzones" id="adxZones"' + (S.sector === 'office' && S.zone !== 'all' ? '' : ' style="display:none"') + '>' +
      '<span class="adx-xzlabel">오피스 권역</span>' + dealZoneChipsHTML() + '</div>';

    /* 툴바 */
    h += '<div class="adx-toolbar">' +
      '<input id="adxQ" type="search" placeholder="자산 · 자문사 · 매도인 · 권역 검색" autocomplete="off" value="' + esc(S.q) + '">' +
      sellerSelectHTML('adxSeller', S.seller, sellerList(), '매도인') +
      '<div class="adx-views">' +
      '<button type="button" class="adx-view' + (S.view === 'card' ? ' is-on' : '') + '" data-adx-view="card">카드</button>' +
      '<button type="button" class="adx-view' + (S.view === 'table' ? ' is-on' : '') + '" data-adx-view="table">표</button>' +
      '</div>' +
      '<span id="adxCount" class="adx-count"></span></div>';

    h += '<div id="adxBody" class="adx-body"></div>';
    h += '<div id="adxMatrix" class="adx-matrix"></div>';
    h += '<div class="adx-notes-wrap"><h3 class="adx-h3">📌 자문사 동향 메모</h3><div id="adxNotes" class="adx-notes"></div></div>';
    h += intakeShell();
    return h;
  }

  function statTile(label, value, unit, sub) {
    return '<div class="adx-tile"><span>' + esc(label) + '</span>' +
      '<b>' + esc(value) + '<em>' + esc(unit) + '</em></b>' +
      '<i>' + esc(sub) + '</i></div>';
  }
  function big4Share() {
    var live = DATA.deals.filter(function (d) { return d.stage !== 'done' && d.advisors && d.advisors.length; });
    var b4 = live.filter(function (d) { return d.advisors.some(function (id) { return advOf(id).group === 'big4'; }); });
    return live.length ? Math.round(b4.length / live.length * 100) : 0;
  }

  /* ───────────── 카드/표 ───────────── */
  function stagePill(id) {
    var st = STAGE[id] || { label: id, color: '#64748b' };
    return '<span class="adx-pill" style="--adx-c:' + esc(st.color) + '">' + esc(st.label) + '</span>';
  }
  function advChips(d) {
    var noteChip = d.advNote ? '<span class="adx-advchip none">' + esc(d.advNote) + '</span>' : '';
    if (!d.advisors || !d.advisors.length) {
      return '<span class="adx-advchip none">' + esc(d.advNote || '자문사 선정 중') + '</span>' +
        (d.co && d.co.length ? '<span class="adx-advchip co">공동·중개 ' + esc(d.co.join('·')) + '</span>' : '');
    }
    var out = d.advisors.map(function (id) {
      var a = advOf(id);
      return '<span class="adx-advchip' + (d.advUnconfirmed ? ' is-rumor' : '') + '" style="--adx-c:' + esc(a.color) + '"' +
        (d.advUnconfirmed ? ' title="공개 보도로 확인되지 않은 업계 전언입니다"' : '') + '>' + esc(a.name) + '</span>';
    }).join('');
    out += noteChip;
    if (d.co && d.co.length) out += '<span class="adx-advchip co">＋' + esc(d.co.join('·')) + '</span>';
    return out;
  }
  function srcLinks(d) {
    if (!canSeeSource()) return '';
    return (d.src || []).filter(function (s) { return s && s.label; }).map(function (s) {
      if (!s.url) return '<span class="adx-src">' + esc(s.label) + '</span>';
      return '<a class="adx-src" href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.label) + '</a>';
    }).join(' · ');
  }
  function naiBadge(d) {
    if (!d || !d.nai) return '';
    var t = d.naiRole === '제안' ? 'NAI 제안' : 'NAI 공동';
    return '<span class="adx-nai" title="NAI Korea ' + (d.naiRole === '제안' ? 'RFP 제안 참여(수임 전)' : '자문·공동 수임 참여') + '">' + t + '</span>';
  }
  /* 자문사 딜 카드에 붙는 만기 배지 — 같은 자산이 ⏰ 만기 예상 목록에 있으면 표시 */
  function expMini(d) {
    var list = EXP_BY_DEAL[d.id];
    if (!list || !list.length) return '';
    var e = list[0];
    return '<span class="adx-matmini" title="만기 예상 목록: ' + esc(e.mat + ' · ' + (e.matType || '') + ' · ' + (e.status || '')) + '">' +
      '⏰ ' + esc(e.mat) + '</span>';
  }
  /* 🧭 딜 단계별 점검 — dealsteps.js 가 없으면 아무것도 그리지 않습니다(2026-12-16) */
  function dstepsLine(id) {
    try {
      if (!window.NAI_DEALSTEPS || !window.NAI_DEALSTEPS.cardLine) return '';
      return window.NAI_DEALSTEPS.cardLine(id);
    } catch (e) { return ''; }
  }
  function cardHTML(d) {
    var st = STAGE[d.stage] || {};
    var sec = SECTOR[d.sector] || { label: d.sector, icon: '' };
    var priceLine = d.price ? '<div class="adx-price">' + esc(d.price) + (d.est ? '<em>추산·거론</em>' : '') + '</div>' : '';
    var linked = !!d.asset_id;
    return '<article class="adx-card' + (linked ? ' is-linked' : '') + (S.highlight === d.id ? ' is-focus' : '') + '"' +
      ' style="--adx-c:' + esc(st.color || '#64748b') + '"' +
      (linked ? ' data-deal="' + esc(d.id) + '" tabindex="0" role="button" title="이 물건의 내용 보기"' : '') + '>' +
      '<div class="adx-card-top">' +
        '<div class="adx-sec">' + (sec.icon ? sec.icon + ' ' : '') + esc(sec.label) + '</div>' +
        '<div class="adx-region">' + esc(d.region || '') + '</div>' +
        expMini(d) +
        naiBadge(d) +
        stagePill(d.stage) +
      '</div>' +
      '<h3>' + esc(d.name) + '</h3>' +
      '<p class="adx-where">' + esc(d.where || '') + (d.size ? ' · ' + esc(d.size) : '') + '</p>' +
      priceLine +
      '<div class="adx-advisors">' + advChips(d) + '</div>' +
      '<dl class="adx-kv">' +
        '<dt>매도자</dt><dd>' + esc(d.seller || '—') + '</dd>' +
        '<dt>포인트</dt><dd>' + esc(d.point || '') + '</dd>' +
      '</dl>' +
      dstepsLine(d.id) +
      '<div class="adx-foot"><span class="adx-date">' + esc(d.asOf || '') + ' 기준</span>' +
        (linked ? '<span class="adx-goto">📍 물건 내용 보기</span>' : '') +
        '<span class="adx-srcs">' + srcLinks(d) + '</span></div>' +
      '</article>';
  }
  function tableHTML(list) {
    var srcOn = canSeeSource();
    return '<div class="adx-table-wrap"><table class="adx-table"><thead><tr>' +
      '<th>단계</th><th>자산</th><th>섹터·권역</th><th>규모 / 금액</th><th>자문사</th><th>매도자</th><th>' + (srcOn ? '기준일·출처' : '기준일') + '</th>' +
      '</tr></thead><tbody>' + list.map(function (d) {
        var sec = SECTOR[d.sector] || { label: d.sector, icon: '' };
        return '<tr' + (d.asset_id ? ' class="is-linked"' : '') + (S.highlight === d.id ? ' is-focus' : '') +
          (d.asset_id ? ' data-deal="' + esc(d.id) + '" title="이 물건의 내용 보기"' : '') + '>' +
          '<td class="nowrap">' + stagePill(d.stage) + '</td>' +
          '<td class="adx-t-name"><b>' + esc(d.name) + (d.asset_id ? ' <span class="adx-goto-mini">📍</span>' : '') + '</b>' +
            naiBadge(d) + '<span>' + esc(d.where || '') + '</span></td>' +
          '<td class="nowrap">' + (sec.icon ? sec.icon + ' ' : '') + esc(sec.label) + ' · ' + esc(d.region || '') + '</td>' +
          '<td>' + (d.size ? esc(d.size) + '<br>' : '') + '<b>' + esc(d.price || '미공개') + '</b></td>' +
          '<td>' + (advNames(d) ? esc(advNames(d)) + (d.advNote ? '<span class="adx-co">' + esc(d.advNote) + '</span>' : '') : '<span class="muted">' + esc(d.advNote || '자문사 선정 중') + '</span>') + ((d.co && d.co.length) ? '<span class="adx-co">+' + esc(d.co.join('·')) + '</span>' : '') + '</td>' +
          '<td>' + esc(d.seller || '—') + '</td>' +
          '<td class="adx-src-cell">' + esc(d.asOf || '') + '<br>' + srcLinks(d) + '</td>' +
          '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function paintBody() {
    var body = $('#adxBody');
    if (!body) return;
    var list = rows();
    var cnt = $('#adxCount');
    if (cnt) cnt.textContent = list.length + '건 / 전체 ' + DATA.deals.length + '건';
    if (!list.length) {
      body.innerHTML = '<p class="adx-empty">조건에 맞는 자문 딜이 없습니다. 필터를 초기화하거나 검색어를 지워 보세요.</p>';
      return;
    }
    body.innerHTML = (S.view === 'table')
      ? tableHTML(list)
      : '<div class="adx-grid">' + list.map(cardHTML).join('') + '</div>';
  }

  /* ═════════════ ⏰ 만기 예상 물건 화면 ═════════════ */
  var ES = { sector: 'all', zone: 'all', link: 'all', when: 'all', sort: 'mat', q: '', view: 'card', seller: '' };
  var EXP_SECTOR = {
    office: { label: '오피스', icon: '🏢' }, logistics: { label: '물류', icon: '📦' },
    hotel: { label: '호텔', icon: '🏨' }, dc: { label: '데이터센터', icon: '🖥️' },
    golf: { label: '골프장', icon: '⛳' }
  };
  var EXP_SECTOR_ORDER = ['office', 'logistics', 'hotel', 'dc', 'golf'];
  /* 오피스 세부 권역 — CBD / GBD / YBD / 판교·분당(BBD) / 기타 */
  var EXP_ZONE_LABEL = { CBD: 'CBD', GBD: 'GBD', YBD: 'YBD', BBD: '판교·분당', ETC: '기타' };
  var EXP_ZONE_ORDER = ['CBD', 'GBD', 'YBD', 'BBD', 'ETC'];
  function expZone(e) {
    if (e.sector !== 'office') return '';
    var r = String(e.region || '');
    if (r === 'BBD' || r === '분당' || r === '판교') return 'BBD';
    if (r === 'CBD' || r === 'GBD' || r === 'YBD') return r;
    return 'ETC';
  }
  /* 자본구조·차입현황 표기 등급 */
  var CAP_ST = {
    A: ['공시 확인', 'a'], B: ['보도 확인', 'b'], C: ['당사 청취', 'c'], X: ['미확인', 'x']
  };
  function capSt(c) { return CAP_ST[(c || {}).s] || CAP_ST.X; }
  var EXP_WHEN = [
    { id: 'now', label: '2026·경과' }, { id: 'h1', label: '2027 상반기' },
    { id: 'h2', label: '2027 하반기' }, { id: 'est', label: '2027중·연장' }, { id: 'y2028', label: '2028 이후' }
  ];
  function expBucket(e) { return e.deal ? 'linked' : (e.gap ? 'gap' : 'prep'); }
  function expBucketPill(e) {
    var b = expBucket(e);
    var t = b === 'linked' ? '자문사 딜 연결' : (b === 'gap' ? '자문사 딜 누락' : '만기 예상 물건');
    return '<span class="adx-xpill ' + b + '">' + t + '</span>';
  }
  function expMonth(m) {
    var x = String(m).match(/(20\d\d)[.\-](\d{1,2})(?!Q)/);
    return x ? Number(x[2]) : 0;
  }
  function expWhen(e) {
    var m = String(e.mat || '');
    var y = (m.match(/(20\d\d)/) || [])[1] || '2027';
    if (y === '2028') return 'y2028';
    if (y === '2026' || /경과|도래/.test(m)) return 'now';
    var mo = expMonth(m);
    if (mo) return mo <= 6 ? 'h1' : 'h2';
    if (/1Q|1H|상반기/.test(m)) return 'h1';
    if (/2Q|2H|하반기|3Q|4Q|33Q/.test(m)) return 'h2';
    return 'est';
  }
  function expMatKey(e) {
    var m = String(e.mat || ''), y = (m.match(/(20\d\d)/) || [])[1] || '2027', q = 5;
    var mo = expMonth(m);
    if (/경과|도래/.test(m)) q = 0;
    else if (mo) q = Math.ceil(mo / 3);
    else if (/1Q|1H|상반기/.test(m)) q = 1;
    else if (/2Q|2H|하반기/.test(m)) q = 2;
    else if (/3Q/.test(m)) q = 3;
    else if (/4Q/.test(m)) q = 4;
    return Number(y) * 10 + q;
  }
  /* 섹터·권역 소계 (현재 필터 결과 기준) */
  function expBreak(list) {
    var useZone = (ES.sector === 'office');
    var keys = useZone ? EXP_ZONE_ORDER : EXP_SECTOR_ORDER;
    var lab = function (k) {
      if (useZone) return EXP_ZONE_LABEL[k];
      var s = EXP_SECTOR[k] || { label: k, icon: '' };
      return (s.icon ? s.icon + ' ' : '') + s.label;
    };
    var rows = keys.map(function (k) {
      var sub = list.filter(function (e) {
        return useZone ? (e.sector === 'office' && expZone(e) === k) : e.sector === k;
      });
      if (!sub.length) return '';
      var v = 0, pkg = false;
      sub.forEach(function (e) {
        if (typeof e.value !== 'number') return;
        if (e.pkg) { pkg = true; return; }
        v += e.value;
      });
      if (pkg) v += 15000;
      return '<span class="adx-subchip' + (useZone && ES.zone === k ? ' is-on' : '') + '">' +
        '<b>' + lab(k) + '</b> ' + sub.length + '건' + (v ? ' · ' + fmtNum(v) + '억' : '') + '</span>';
    }).join('');
    if (!rows) return '';
    return '<div class="adx-sub"><span class="adx-sub-h">' + (useZone ? '오피스 권역 소계' : '섹터 소계') +
      '</span>' + rows + '</div>';
  }
  function expSum() {
    var s = 0, n = 0, pkg = false;
    EXP.forEach(function (e) {
      if (typeof e.value !== 'number') return;
      if (e.pkg) { pkg = true; return; }
      s += e.value; n++;
    });
    if (pkg) { s += 15000; n++; }
    return { sum: s, n: n };
  }
  function expRows() {
    var q = ES.q.trim().toLowerCase();
    return EXP.filter(function (e) {
      if (ES.sector !== 'all' && e.sector !== ES.sector) return false;
      if (ES.sector === 'office' && ES.zone !== 'all' && expZone(e) !== ES.zone) return false;
      if (ES.link !== 'all' && expBucket(e) !== ES.link) return false;
      if (ES.when !== 'all' && expWhen(e) !== ES.when) return false;
      if (ES.seller && String(e.owner || '').indexOf(ES.seller) < 0) return false;
      if (!q) return true;
      var blob = [e.name, e.owner, e.where, e.region, e.status, e.mat, e.matType, e.prep, e.src,
        (EXP_SECTOR[e.sector] || {}).label, expZone(e) ? EXP_ZONE_LABEL[expZone(e)] : '',
        e.cap ? [e.cap.d, e.cap.e, e.cap.l, e.cap.r, e.cap.m, e.cap.g, e.cap.n].join(' ') : ''].join(' ').toLowerCase();
      return blob.indexOf(q) >= 0;
    }).slice().sort(function (a, b) {
      if (ES.sort === 'value') return (b.value || -1) - (a.value || -1);
      if (ES.sort === 'sector') {
        var sa = EXP_SECTOR_ORDER.indexOf(a.sector), sb = EXP_SECTOR_ORDER.indexOf(b.sector);
        if (sa !== sb) return sa - sb;
        return expMatKey(a) - expMatKey(b) || (b.value || 0) - (a.value || 0);
      }
      if (ES.sort === 'owner') {
        var oa = String(a.owner || ''), ob = String(b.owner || '');
        return oa.localeCompare(ob, 'ko') || expMatKey(a) - expMatKey(b);
      }
      return expMatKey(a) - expMatKey(b) || (b.value || 0) - (a.value || 0);
    });
  }
  function expOwnerList() {
    var seen = {};
    EXP.forEach(function (e) {
      var o = String(e.owner || '').trim();
      if (o && o !== '—' && o !== '미확인') seen[o] = 1;
    });
    return Object.keys(seen).sort(function (a, b) { return a.localeCompare(b, 'ko'); });
  }
  function expValue(e) {
    if (typeof e.value !== 'number') return '';
    var t = fmtNum(e.value) + '억원';
    if (e.pkg) t = '패키지 ' + t + ' 추산';
    else if (e.est) t += ' 추산·거론';
    return t + (e.basis ? ' <em>' + esc(e.basis) + '</em>' : '');
  }
  /* 자본구조·차입현황 — 공시·보도·청취로 확인된 값만 표기, 확인 불가 항목은 '미확인' */
  function expCapBlock(e) {
    var c = e.cap || {};
    var st = capSt(c);
    var h = '<div class="adx-cap s-' + st[1] + '">' +
      '<div class="adx-cap-h"><span>자본구조·차입현황</span><b>' + st[0] + '</b></div>';
    if (st[1] === 'x') {
      h += '<p class="adx-cap-x">' + esc(c.n || '차입액·금리·LTV 확인 안 됨') + '</p>';
      h += '</div>';
      return h;
    }
    var g = [];
    function cell(k, v) { if (v) g.push('<span><em>' + k + '</em>' + esc(v) + '</span>'); }
    cell('대출', c.d); cell('에쿼티', c.e); cell('LTV', c.l); cell('금리', c.r);
    cell('대출만기', c.m); cell('대주', c.g);
    h += '<div class="adx-cap-g">' + (g.length ? g.join('') : '<span><em>구조</em>금액 비공개</span>') + '</div>';
    if (c.n) h += '<p class="adx-cap-n">' + esc(c.n) + '</p>';
    if (c.src && canSeeSource()) h += '<p class="adx-cap-s">출처 ' + esc(c.src) + '</p>';
    h += '</div>';
    return h;
  }
  function expCapCell(e) {
    var c = e.cap || {}, st = capSt(c);
    if (st[1] === 'x') return '<td class="adx-capcell x"><span class="muted">미확인</span>' +
      (c.n ? '<br><span class="muted">' + esc(c.n) + '</span>' : '') + '</td>';
    var parts = [];
    if (c.d) parts.push('<b>' + esc(c.d) + '</b>');
    var sub = [];
    if (c.l) sub.push('LTV ' + esc(c.l));
    if (c.r) sub.push('금리 ' + esc(c.r));
    if (c.m) sub.push('만기 ' + esc(c.m));
    return '<td class="adx-capcell ' + st[1] + '">' + (parts.join('') || '<b>금액 비공개</b>') +
      (sub.length ? '<br><span class="muted">' + sub.join(' · ') + '</span>' : '') +
      '<br><span class="adx-capsrc">' + st[0] + '</span></td>';
  }
  function expCard(e) {
    var sec = EXP_SECTOR[e.sector] || { label: e.sector, icon: '' };
    var b = expBucket(e);
    var d = e.deal ? dealOf(e.deal) : null;
    var h = '<article class="adx-card adx-xcard b-' + b + '" style="--adx-c:' +
      (b === 'linked' ? '#10b981' : (b === 'gap' ? '#f59e0b' : '#8b5cf6')) + '">';
    h += '<div class="adx-card-top">' +
      '<div class="adx-sec">' + (sec.icon ? sec.icon + ' ' : '') + esc(sec.label) + '</div>' +
      '<div class="adx-region">' + esc(e.sector === 'office' ? EXP_ZONE_LABEL[expZone(e)] : (e.region || '')) + '</div>' +
      '<span class="adx-matpill">⏰ ' + esc(e.mat || '') + (e.matType ? ' · ' + esc(e.matType) : '') + '</span>' +
      '</div>';
    h += '<h3>' + esc(e.name) + '</h3>';
    h += '<p class="adx-where">' + esc(e.where || '') + (e.size ? ' · ' + esc(e.size) : '') + '</p>';
    if (e.value != null) h += '<div class="adx-price">' + expValue(e) + '</div>';
    h += expBucketPill(e);
    h += '<dl class="adx-kv">' +
      '<dt>운용사·소유주</dt><dd>' + esc(e.owner || '—') + '</dd>' +
      '<dt>현황</dt><dd>' + esc(e.status || '—') + ' · 확실성 ' + esc(e.conf || '—') + '</dd>' +
      '<dt>확인사항</dt><dd>' + esc(e.prep || '') + '</dd>' +
      '</dl>';
    h += expCapBlock(e);
    h += '<div class="adx-foot">';
    if (d) h += '<button type="button" class="adx-xlink" data-exp-deal="' + esc(d.id) + '">🧾 자문사 딜 · ' + esc(d.name) +
      ' <b>' + esc((STAGE[d.stage] || {}).label || '') + '</b> →</button>';
    else h += '<span class="adx-xprep">' + (e.gap ? '매각·자문 착수 — 자문사 딜 편입 검토' : '자문사 미정 — 접촉 검토') + '</span>';
    if (e.asset_id) h += '<button type="button" class="adx-goto" data-exp-asset="' + esc(e.asset_id) + '">📍 물건 상세·지도</button>';
    if (canSeeSource()) h += '<span class="adx-srcs">' + esc(e.src || '') + '</span>';
    h += '</div>';
    h += '</article>';
    return h;
  }
  function expTable(list) {
    return '<div class="adx-table-wrap"><table class="adx-table adx-xtable"><thead><tr>' +
      '<th>만기·시점</th><th>연계</th><th>자산</th><th>섹터·권역</th><th>운용사·소유주</th><th>규모 / 금액</th><th>자본구조·차입현황</th><th>현황</th><th>확인사항</th>' +
      '</tr></thead><tbody>' + list.map(function (e) {
        var sec = EXP_SECTOR[e.sector] || { label: e.sector, icon: '' };
        var b = expBucket(e);
        return '<tr class="b-' + b + '">' +
          '<td class="nowrap"><b>' + esc(e.mat || '') + '</b><br><span class="muted">' + esc(e.matType || '') + '</span></td>' +
          '<td class="nowrap">' + expBucketPill(e) + '</td>' +
          '<td class="adx-t-name"><b>' + esc(e.name) + '</b>' +
            (e.deal ? ' <button type="button" class="adx-xmini" data-exp-deal="' + esc(e.deal) + '">🧾</button>' : '') +
            (e.asset_id ? ' <button type="button" class="adx-xmini" data-exp-asset="' + esc(e.asset_id) + '">📍</button>' : '') +
            '<span>' + esc(e.where || '') + '</span></td>' +
          '<td class="nowrap">' + (sec.icon ? sec.icon + ' ' : '') + esc(sec.label) + ' · ' +
            esc(e.sector === 'office' ? EXP_ZONE_LABEL[expZone(e)] : (e.region || '')) + '</td>' +
          '<td>' + esc(e.owner || '—') + '</td>' +
          '<td>' + (e.size ? esc(e.size) + '<br>' : '') + '<b>' + (e.value != null ? expValue(e) : '미공개') + '</b></td>' +
          expCapCell(e) +
          '<td class="nowrap">' + esc(e.status || '') + '<br><span class="muted">확실성 ' + esc(e.conf || '—') + '</span></td>' +
          '<td class="adx-xprep-cell">' + esc(e.prep || '') + '</td>' +
          '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  function expShell() {
    var v = expSum();
    var c = { linked: 0, gap: 0, prep: 0 };
    EXP.forEach(function (e) { c[expBucket(e)]++; });
    var soon = EXP.filter(function (e) { var w = expWhen(e); return w === 'now' || w === 'h1'; }).length;
    var h = modeBar();
    h += '<div class="adx-head">' +
      '<div class="adx-head-main">' +
      '<h2>⏰ 만기 예상 물건 — 자문사 딜 연계</h2>' +
      '<p>펀드·리츠·대출·임차 만기가 <b>2026년 4분기~2027년</b>에 걸린 오피스·물류·호텔·DC·골프 자산과 2026~27년 매각 진행 자산을 모아 ' +
      '<b>자문사 딜과 같은 자산이면 연결</b>하고, 연결이 없으면 <b>만기 예상 물건</b>으로 표시했습니다.</p>' +
      '<p class="adx-meta">기준 <b>' + esc(EXPMETA.asOf || DATA.asOf) + '</b> · 수록 <b>' + EXP.length + '건</b> · ' +
      '규모 확인분 <b>' + fmtNum(v.sum) + '억원</b>(' + v.n + '건, 매입가·감정가·거론가)' +
      (canSeeSource() ? ' · 출처: ' + esc(EXPMETA.src || '') : '') + '</p>' +
      '</div>' +
      '<div class="adx-tools"><button type="button" class="btn btn-ghost" data-adx="exp-csv">📥 만기 예상 CSV</button></div></div>';
    h += '<div class="adx-stats">' +
      statTile('만기 예상 전체', EXP.length, '건', '2026.4Q~2027 + 2028 진행분') +
      statTile('자문사 딜 연결', c.linked, '건', '같은 자산 · 카드에서 이동') +
      statTile('자문사 딜 누락', c.gap, '건', '매각·자문 착수 · 편입 검토') +
      statTile('만기 예상 물건', c.prep, '건', '자문사 미정 · 접촉 대상') +
      statTile('2027 상반기 이내', soon, '건', '2026·경과 포함') +
      statTile('차입구조 확인', EXP.filter(function (e) { return e.cap && e.cap.s !== 'X'; }).length, '건', '공시·보도·청취로 확인') +
      '</div>';
    h += '<div class="adx-groups adx-xgroups">' +
      '<button type="button" class="adx-group' + (ES.sector === 'all' ? ' is-on' : '') + '" data-exp-sector="all">전체 섹터 <b>' + EXP.length + '</b></button>' +
      EXP_SECTOR_ORDER.map(function (id) {
        var n = EXP.filter(function (e) { return e.sector === id; }).length;
        if (!n) return '';
        return '<button type="button" class="adx-group' + (ES.sector === id ? ' is-on' : '') + '" data-exp-sector="' + id + '">' +
          EXP_SECTOR[id].icon + ' ' + EXP_SECTOR[id].label + ' <b>' + n + '</b></button>';
      }).join('') + '</div>';
    h += '<div class="adx-groups adx-xzones" id="adxXZones"' + (ES.sector === 'office' ? '' : ' style="display:none"') + '>' +
      '<span class="adx-xzlabel">오피스 권역</span>' +
      '<button type="button" class="adx-zchip' + (ES.zone === 'all' ? ' is-on' : '') + '" data-exp-zone="all">전체 <b>' +
        EXP.filter(function (e) { return e.sector === 'office'; }).length + '</b></button>' +
      EXP_ZONE_ORDER.map(function (z) {
        var n = EXP.filter(function (e) { return e.sector === 'office' && expZone(e) === z; }).length;
        if (!n) return '';
        return '<button type="button" class="adx-zchip' + (ES.zone === z ? ' is-on' : '') + '" data-exp-zone="' + z + '">' +
          EXP_ZONE_LABEL[z] + ' <b>' + n + '</b></button>';
      }).join('') + '</div>';
    h += '<div class="adx-xlinks">' +
      [['all', '전체 연계', EXP.length], ['linked', '자문사 딜 연결', c.linked], ['gap', '자문사 딜 누락', c.gap], ['prep', '만기 예상 물건', c.prep]]
        .map(function (x) {
          return '<button type="button" class="adx-xlinkchip ' + x[0] + (ES.link === x[0] ? ' is-on' : '') + '" data-exp-link="' + x[0] + '">' +
            x[1] + ' <b>' + x[2] + '</b></button>';
        }).join('') + '</div>';
    h += '<div class="adx-xwhens">' +
      '<button type="button" class="adx-in-chip' + (ES.when === 'all' ? ' is-on' : '') + '" data-exp-when="all">만기 전체</button>' +
      EXP_WHEN.map(function (w) {
        var n = EXP.filter(function (e) { return expWhen(e) === w.id; }).length;
        return '<button type="button" class="adx-in-chip' + (ES.when === w.id ? ' is-on' : '') + '" data-exp-when="' + w.id + '">' +
          w.label + ' <b>' + n + '</b></button>';
      }).join('') + '</div>';
    h += '<div class="adx-toolbar">' +
      '<input id="adxXQ" type="search" placeholder="자산 · 운용사·매도인 · 권역 검색" autocomplete="off" value="' + esc(ES.q) + '">' +
      sellerSelectHTML('adxXSeller', ES.seller, expOwnerList(), '매도인·운용사') +
      '<select id="adxXSort" class="adx-xsort" aria-label="정렬">' +
        '<option value="mat"' + (ES.sort === 'mat' ? ' selected' : '') + '>만기순</option>' +
        '<option value="value"' + (ES.sort === 'value' ? ' selected' : '') + '>규모순</option>' +
        '<option value="sector"' + (ES.sort === 'sector' ? ' selected' : '') + '>섹터순</option>' +
        '<option value="owner"' + (ES.sort === 'owner' ? ' selected' : '') + '>운용사순</option>' +
      '</select>' +
      '<div class="adx-views">' +
      '<button type="button" class="adx-view' + (ES.view === 'card' ? ' is-on' : '') + '" data-exp-view="card">카드</button>' +
      '<button type="button" class="adx-view' + (ES.view === 'table' ? ' is-on' : '') + '" data-exp-view="table">표</button>' +
      '</div>' +
      '<span id="adxXCount" class="adx-count"></span></div>';
    h += '<div id="adxXBody" class="adx-body"></div>';
    h += '<div class="adx-xnote">' +
      '<b>보는 법</b> · <span class="adx-xpill linked">자문사 딜 연결</span> 같은 자산이 자문사 딜에 있어 카드를 누르면 그 딜로 이동합니다. ' +
      '<span class="adx-xpill gap">자문사 딜 누락</span> 매각·자문 착수 보도는 있으나 자문사 딜에 없는 건(편입 검토). ' +
      '<span class="adx-xpill prep">만기 예상 물건</span> 자문사 미정·매각 미착수로 먼저 접촉할 건. ' +
      '금액은 매입가·감정가·거론가이며 현재 가치가 아닙니다. 운용사·조직까지만 표기합니다.</div>';
    return h;
  }
  function paintExpBody() {
    var body = $('#adxXBody');
    if (!body) return;
    var list = expRows();
    var cnt = $('#adxXCount');
    if (cnt) cnt.textContent = list.length + '건 / 전체 ' + EXP.length + '건';
    if (!list.length) {
      body.innerHTML = '<p class="adx-empty">조건에 맞는 만기 예상 딜이 없습니다. 필터를 초기화하거나 검색어를 지워 보세요.</p>';
      return;
    }
    body.innerHTML = expBreak(list) + ((ES.view === 'table') ? expTable(list)
      : '<div class="adx-grid">' + list.map(expCard).join('') + '</div>');
  }
  function expCsv() {
    var list = expRows();
    if (!list.length) { toast('내보낼 만기 예상 딜이 없습니다.', true); return; }
    var head = ['만기', '만기유형', '연계상태', '자산', '섹터', '권역', '소재지', '규모', '금액(억)', '금액기준',
      '운용사·소유주', '현황', '확실성', '대출', '에쿼티', 'LTV', '금리', '대출만기', '대주', '자본구조 확인',
      '연결 자문사 딜', '확인사항', '물건DB ID'];
    if (canSeeSource()) head.push('출처');
    var q = function (v) { var s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var csv = '\ufeff' + head.join(',') + '\n' + list.map(function (e) {
      var d = e.deal ? dealOf(e.deal) : null;
      var b = expBucket(e);
      var cells = [e.mat, e.matType, b === 'linked' ? '자문사 딜 연결' : (b === 'gap' ? '자문사 딜 누락' : '만기 예상 물건'),
        e.name, (EXP_SECTOR[e.sector] || {}).label || e.sector,
        e.sector === 'office' ? EXP_ZONE_LABEL[expZone(e)] : e.region,
        e.where, e.size,
        typeof e.value === 'number' ? e.value : '', e.basis, e.owner, e.status, e.conf,
        (e.cap || {}).d || '', (e.cap || {}).e || '', (e.cap || {}).l || '', (e.cap || {}).r || '',
        (e.cap || {}).m || '', (e.cap || {}).g || '', capSt(e.cap)[0],
        d ? d.name + ' (' + ((STAGE[d.stage] || {}).label || '') + ')' : '', e.prep, e.asset_id || ''];
      if (canSeeSource()) cells.push(e.src);
      return cells.map(q).join(',');
    }).join('\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'DealBridge_만기예상딜_' + todayStr().replace(/-/g, '') + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
    toast(list.length + '건을 CSV로 저장했습니다.');
  }

  /* ───────────── 자문사 요약 매트릭스 ───────────── */
  function paintMatrix() {
    var host = $('#adxMatrix');
    if (!host) return;
    var h = '<h3 class="adx-h3">📊 자문사별 요약 <span>진행 단계 분포 · 확인 규모</span></h3>';
    h += '<div class="adx-mtable-wrap"><table class="adx-mtable"><thead><tr>' +
      '<th>자문사</th><th>그룹</th><th class="num">진행</th>' +
      DATA.stageDefs.map(function (s) { return '<th class="num" title="' + esc(s.label) + '">' + esc(s.short) + '</th>'; }).join('') +
      '<th class="num">확인 규모(억)</th><th>최근 진행 딜</th></tr></thead><tbody>';
    DATA.advisors.forEach(function (a) {
      var mine = DATA.deals.filter(function (d) { return (d.advisors || []).indexOf(a.id) >= 0; });
      var live = mine.filter(function (d) { return d.stage !== 'done'; });
      var v = sumVal(mine);
      var recent = mine.slice().sort(function (x, y) { return String(y.asOf).localeCompare(String(x.asOf)); })[0];
      h += '<tr>' +
        '<td class="adx-m-name" style="--adx-c:' + esc(a.color) + '"><span class="dot"></span><b>' + esc(a.name) + '</b></td>' +
        '<td class="nowrap">' + esc(groupLabel(a.group)) + '</td>' +
        '<td class="num"><b>' + live.length + '</b></td>' +
        DATA.stageDefs.map(function (s) {
          var n = mine.filter(function (d) { return d.stage === s.id; }).length;
          return '<td class="num' + (n ? '' : ' zero') + '">' + (n || '·') + '</td>';
        }).join('') +
        '<td class="num">' + (v.n ? fmtNum(v.sum) : '—') + '</td>' +
        '<td class="adx-m-recent">' + (recent ? esc(recent.name) + ' <em>' + esc(STAGE[recent.stage] ? STAGE[recent.stage].short : '') + '</em>' : '—') + '</td>' +
        '</tr>';
      h += '<tr class="adx-m-memo"><td colspan="' + (4 + DATA.stageDefs.length + 1) + '">' + esc(a.memo) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    host.innerHTML = h;
  }
  function groupLabel(g) {
    return ({ big4: 'Big 4', global: '글로벌 PM', domestic: '국내·기타' })[g] || g;
  }

  function paintNotes() {
    var host = $('#adxNotes');
    if (!host) return;
    host.innerHTML = DATA.notes.map(function (n) {
      return '<div class="adx-note"><b>' + esc(n.title) + '</b><p>' + esc(n.body) + '</p>' +
        (canSeeSource() && n.src && n.src.label ? '<p class="adx-note-src">출처: ' +
          (n.src.url ? '<a href="' + esc(n.src.url) + '" target="_blank" rel="noopener">' + esc(n.src.label) + '</a>' : esc(n.src.label)) + '</p>' : '') +
        '</div>';
    }).join('');
  }

  /* ───────────── CSV ───────────── */
  function csvOut() {
    var list = rows();
    if (!list.length) { toast('내보낼 자문 딜이 없습니다.', true); return; }
    var head = ['단계', '자산', '섹터', '권역', '위치', '규모', '금액', '자문사', '공동·중개', '매도자', '포인트', '기준일', '물건DB ID', 'NAI 참여'];
    if (canSeeSource()) head.push('출처');
    var q = function (v) { var s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var csv = '\ufeff' + head.join(',') + '\n' + list.map(function (d) {
      var cells = [STAGE[d.stage] ? STAGE[d.stage].label : d.stage, d.name, SECTOR[d.sector] ? SECTOR[d.sector].label : d.sector, d.region,
        d.where, d.size, d.price, (advNames(d) ? advNames(d) + (d.advNote ? ' (' + d.advNote + ')' : '') : (d.advNote || '자문사 선정 중')), (d.co || []).join('·'), d.seller, d.point, d.asOf,
        d.asset_id || '', d.nai ? (d.naiRole === '제안' ? 'NAI 제안' : 'NAI 공동') : ''];
      if (canSeeSource()) cells.push((d.src || []).map(function (s) { return s.label; }).join(' / '));
      return cells.map(q).join(',');
    }).join('\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'DealBridge_자문사딜_' + todayStr().replace(/-/g, '') + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
    toast(list.length + '건을 CSV로 저장했습니다.');
  }

  /* ═════════════ 접수 시트(기존 기능 유지) ═════════════ */
  var IN = { items: [], loaded: false, loading: false, stage: 'ALL', q: '' };
  var IN_STAGES = ['접수', '자격·실적 확인', 'NDA·자료', '자문계약', '진행', '완료'];

  function apiGet(type) {
    var base = CFG.SYNC_URL;
    if (!base) return Promise.reject(new Error('no_sync'));
    var url = base + (base.indexOf('?') < 0 ? '?' : '&') + 'type=' + encodeURIComponent(type) +
      '&token=' + encodeURIComponent(token());
    return fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); });
  }
  function isAdvisorRow(row) {
    var t = String(row.request_type || '');
    if (t) return /자문사딜|자문사\s*딜|advisor/i.test(t);
    var memo = String(row.memo || '');
    return /자문사딜/.test(memo) || /^\[자문사딜\]/.test(String(row.asset_name || ''));
  }
  function memoKV(memo) {
    var out = {};
    String(memo || '').split('|').forEach(function (seg) {
      var i = seg.indexOf('=');
      if (i < 0) return;
      var k = seg.slice(0, i).trim(), v = seg.slice(i + 1).trim();
      if (k) out[k] = v;
    });
    return out;
  }
  function kv(obj, keys) {
    for (var i = 0; i < keys.length; i++) {
      var hit = Object.keys(obj).filter(function (k) { return k.indexOf(keys[i]) >= 0; })[0];
      if (hit && obj[hit]) return obj[hit];
    }
    return '';
  }
  function stageOf(row) {
    var st = String(row.stage || row.status || '').trim();
    if (!st || st === '접수' || st === '신규' || st === 'new') return '접수';
    for (var i = 0; i < IN_STAGES.length; i++) if (st.indexOf(IN_STAGES[i]) === 0) return IN_STAGES[i];
    if (/완료|종결|계약\s*체결/.test(st)) return '완료';
    if (/진행|착수/.test(st)) return '진행';
    if (/계약|선정/.test(st)) return '자문계약';
    if (/NDA|자료|실사/.test(st)) return 'NDA·자료';
    if (/자격|검토|확인/.test(st)) return '자격·실적 확인';
    return '접수';
  }
  function inRecords() {
    return IN.items.map(function (r) {
      var m = memoKV(r.memo);
      return {
        raw: r,
        when: String(r.timestamp || r.at || r.created_at || '').replace('T', ' ').slice(0, 16),
        stage: stageOf(r),
        advType: kv(m, ['자문 유형', '자문유형']) || '',
        deal: String(r.asset_name || '').replace(/^\[자문사딜\]\s*/, ''),
        company: isAdmin() ? (r.company || r.blind_name || '') : (r.blind_name || '비공개 자문사'),
        person: isAdmin() ? [r.name, r.title].filter(Boolean).join(' ') : (r.name ? String(r.name).slice(0, 1) + '○○' : ''),
        phone: isAdmin() ? (r.phone || '') : '',
        email: isAdmin() ? (r.email || '') : '',
        cred: kv(m, ['자격']) || '',
        fee: kv(m, ['수수료', '보수']) || '',
        region: r.region || kv(m, ['권역']) || '',
        memo: kv(m, ['메모', '비고']) || ''
      };
    });
  }
  function inFiltered() {
    var q = IN.q.toLowerCase();
    return inRecords().filter(function (r) {
      if (IN.stage !== 'ALL' && r.stage !== IN.stage) return false;
      if (!q) return true;
      return [r.deal, r.company, r.person, r.advType, r.cred, r.fee, r.region, r.memo].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function intakeShell() {
    return '<details class="adx-intake" id="adxIntake">' +
      '<summary><b>📥 자문사 딜 참여 접수 · 처리 시트</b>' +
      '<span>업무신청으로 접수된 자문사 참여 의향을 접수 → 자격·실적 확인 → NDA·자료 → 자문계약 → 진행 → 완료 순으로 관리합니다. (별도 시트 lois · 읽기 전용)</span></summary>' +
      '<div class="adx-intake-body">' +
      '<div class="adx-intake-bar">' +
      '<button type="button" class="btn btn-primary" data-adx="intake-new">＋ 자문사 딜 참여 접수</button>' +
      '<button type="button" class="btn btn-ghost" data-adx="intake-reload">↻ 새로고침</button>' +
      '<button type="button" class="btn btn-ghost" data-adx="intake-csv">📥 접수 CSV</button>' +
      '<input id="adxInQ" type="search" placeholder="대상 딜 · 자문사 · 자격 검색" autocomplete="off">' +
      '<span id="adxInCount" class="adx-count"></span></div>' +
      '<div id="adxInStages" class="adx-in-stages"></div>' +
      '<div id="adxInBody" class="adx-in-body"><p class="adx-empty">접이식 목록을 열면 접수 내역을 불러옵니다.</p></div>' +
      '</div></details>';
  }
  function paintIntakeStages() {
    var host = $('#adxInStages');
    if (!host) return;
    var counts = {};
    inRecords().forEach(function (r) { counts[r.stage] = (counts[r.stage] || 0) + 1; });
    var total = inRecords().length;
    var h = '<button type="button" class="adx-in-chip' + (IN.stage === 'ALL' ? ' is-on' : '') + '" data-adx-instage="ALL">전체 <b>' + total + '</b></button>';
    IN_STAGES.forEach(function (st, i) {
      h += '<button type="button" class="adx-in-chip' + (IN.stage === st ? ' is-on' : '') + '" data-adx-instage="' + esc(st) + '">' +
        (i + 1) + '. ' + esc(st) + ' <b>' + (counts[st] || 0) + '</b></button>';
    });
    host.innerHTML = h;
  }
  function paintIntake() {
    var body = $('#adxInBody');
    if (!body) return;
    if (!IN.loaded) { body.innerHTML = '<p class="adx-empty">불러오는 중…</p>'; return; }
    var list = inFiltered();
    var cnt = $('#adxInCount');
    if (cnt) cnt.textContent = list.length + '건 / 전체 ' + inRecords().length + '건';
    paintIntakeStages();
    if (!inRecords().length) {
      body.innerHTML = '<div class="adx-empty"><p><b>접수된 자문사 딜이 없습니다.</b></p>' +
        '<p>업무신청 → <b>🧾 자문사 딜 참여</b>에서 자문사 참여 의향을 접수하면 이 시트에 단계별로 쌓입니다.</p></div>';
      return;
    }
    if (!list.length) { body.innerHTML = '<p class="adx-empty">조건에 맞는 접수 건이 없습니다.</p>'; return; }
    body.innerHTML = '<div class="adx-table-wrap"><table class="adx-table"><thead><tr>' +
      '<th>접수</th><th>단계</th><th>자문 유형</th><th>대상 딜 · 자격</th><th>자문사</th><th>담당</th><th>연락처</th><th>수수료</th>' +
      '</tr></thead><tbody>' + list.map(function (r) {
        var idx = IN_STAGES.indexOf(r.stage);
        return '<tr>' +
          '<td class="nowrap">' + esc(r.when) + '</td>' +
          '<td class="nowrap"><span class="adv-pill s' + (idx < 0 ? 0 : idx) + '">' + esc(r.stage) + '</span></td>' +
          '<td class="nowrap">' + esc(r.advType || '—') + '</td>' +
          '<td class="adx-t-name"><b>' + esc(r.deal || '(대상 미정)') + '</b>' +
            (r.region ? '<span>' + esc(r.region) + '</span>' : '') +
            (r.cred ? '<span>자격 · ' + esc(r.cred) + '</span>' : '') +
            (r.memo ? '<span>' + esc(String(r.memo).slice(0, 120)) + '</span>' : '') + '</td>' +
          '<td>' + esc(r.company) + '</td>' +
          '<td class="nowrap">' + esc(r.person) + '</td>' +
          '<td class="nowrap">' + esc(r.phone || '—') + '</td>' +
          '<td class="nowrap">' + esc(r.fee || '—') + '</td>' +
          '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="adx-in-foot">단계는 접수 행의 <b>status</b> 값을 따릅니다. 자문사명·연락처는 관리자만 볼 수 있습니다.</p>';
  }
  function loadIntake(force) {
    if (IN.loading) return Promise.resolve();
    if (IN.loaded && !force) { paintIntake(); return Promise.resolve(); }
    IN.loading = true;
    paintIntake();
    function done(items) { IN.items = (items || []).filter(isAdvisorRow); IN.loaded = true; IN.loading = false; paintIntake(); }
    return apiGet('requests').then(function (j) {
      if (j && j.ok && j.items) return done(j.items);
      return apiGet('lois').then(function (j2) { return done((j2 && j2.ok && j2.items) ? j2.items : []); });
    }).catch(function () { done([]); });
  }
  function intakeCsv() {
    var list = inFiltered();
    if (!list.length) { toast('내보낼 접수 건이 없습니다.', true); return; }
    var head = ['접수일시', '단계', '자문 유형', '대상 딜', '권역', '자문사', '담당', '연락처', '이메일', '자격·실적', '수수료', '비고'];
    var q = function (v) { var s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var csv = '\ufeff' + head.join(',') + '\n' + list.map(function (r) {
      return [r.when, r.stage, r.advType, r.deal, r.region, r.company, r.person, r.phone, r.email, r.cred, r.fee, r.memo].map(q).join(',');
    }).join('\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'DealBridge_자문사딜접수_' + todayStr().replace(/-/g, '') + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
    toast(list.length + '건을 CSV로 저장했습니다.');
  }

  /* ───────────── 이벤트 ───────────── */
  function bind() {
    var host = $('#adviseView');
    if (!host) return;
    host.addEventListener('click', function (e) {
      var md = e.target.closest('[data-adx-mode]');
      if (md) {
        var mo = md.getAttribute('data-adx-mode');
        if (mo && mo !== S.mode) { S.mode = mo; render(); }
        return;
      }
      /* ⏰ 만기 예상 화면 — 연결 자문사 딜로 이동 / 물건 상세 / 필터 */
      var xd = e.target.closest('[data-exp-deal]');
      if (xd) {
        var did = xd.getAttribute('data-exp-deal');
        S.mode = 'deals'; render(); focusDeal(did); return;
      }
      var xa = e.target.closest('[data-exp-asset]');
      if (xa) { openAssetId(xa.getAttribute('data-exp-asset')); return; }
      var xs = e.target.closest('[data-exp-sector]');
      if (xs) {
        ES.sector = xs.getAttribute('data-exp-sector') || 'all';
        ES.zone = 'all';
        paintExpFilters(); paintExpBody(); return;
      }
      var xz = e.target.closest('[data-exp-zone]');
      if (xz) {
        var z = xz.getAttribute('data-exp-zone') || 'all';
        ES.zone = (z === 'all' || ES.zone === z) ? 'all' : z;
        paintExpFilters(); paintExpBody(); return;
      }
      var xl = e.target.closest('[data-exp-link]');
      if (xl) { ES.link = xl.getAttribute('data-exp-link') || 'all'; paintExpFilters(); paintExpBody(); return; }
      var xw = e.target.closest('[data-exp-when]');
      if (xw) { ES.when = xw.getAttribute('data-exp-when') || 'all'; paintExpFilters(); paintExpBody(); return; }
      var xv = e.target.closest('[data-exp-view]');
      if (xv) {
        ES.view = xv.getAttribute('data-exp-view') || 'card';
        $$('.adx-view', host).forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-exp-view') === ES.view); });
        paintExpBody(); return;
      }
      var g = e.target.closest('[data-adx-group]');
      if (g) { S.group = g.getAttribute('data-adx-group'); S.adv = ''; S.highlight = ''; renderChips(); paintBody(); return; }
      var a = e.target.closest('[data-adx-adv]');
      if (a) {
        var id = a.getAttribute('data-adx-adv') || '';
        S.adv = (id && S.adv !== id) ? id : '';
        if (S.adv) { var ad = ADV[S.adv]; if (ad && S.group !== 'all' && ad.group !== S.group) S.group = 'all'; }
        S.highlight = '';
        renderChips(); paintBody(); return;
      }
      var nf = e.target.closest('[data-adx-nai]');
      if (nf) {
        S.nai = !S.nai;
        S.highlight = '';
        renderChips(); paintBody(); return;
      }
      var st = e.target.closest('[data-adx-stage]');
      if (st) {
        var v = st.getAttribute('data-adx-stage');
        S.stage = (v === 'all' || S.stage === v) ? 'all' : v;
        S.highlight = '';
        renderChips(); paintBody(); return;
      }
      var dsec = e.target.closest('[data-adx-sector]');
      if (dsec) {
        var sv = dsec.getAttribute('data-adx-sector') || 'all';
        S.sector = (sv === 'all' || S.sector === sv) ? 'all' : sv;
        if (S.sector !== 'office') S.zone = 'all';
        S.highlight = '';
        renderChips(); paintBody(); return;
      }
      var dzn = e.target.closest('[data-adx-zone]');
      if (dzn) {
        var zv = dzn.getAttribute('data-adx-zone') || 'all';
        S.zone = (zv === 'all' || S.zone === zv) ? 'all' : zv;
        S.highlight = '';
        renderChips(); paintBody(); return;
      }
      var vw = e.target.closest('[data-adx-view]');
      if (vw) {
        S.view = vw.getAttribute('data-adx-view') || 'card';
        $$('.adx-view', host).forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-adx-view') === S.view); });
        paintBody(); return;
      }
      var b = e.target.closest('[data-adx]');
      if (b) {
        var act = b.getAttribute('data-adx');
        if (act === 'csv') { csvOut(); return; }
        if (act === 'exp-csv') { expCsv(); return; }
        if (act === 'intake') {
          if (window.NAI_HUB) window.NAI_HUB.open('advisor');
          return;
        }
        if (act === 'intake-new') { if (window.NAI_HUB) window.NAI_HUB.open('advisor'); return; }
        if (act === 'intake-reload') { loadIntake(true); return; }
        if (act === 'intake-csv') { intakeCsv(); return; }
      }
      var ins = e.target.closest('[data-adx-instage]');
      if (ins) { IN.stage = ins.getAttribute('data-adx-instage'); paintIntake(); return; }
      /* 딜 카드·행 → 이 물건의 내용을 그 자리에서 펼침 — 지도는 상세 안 버튼으로만 (2026-12-09) */
      var card = e.target.closest('[data-deal]');
      if (card) {
        if (e.target.closest('a')) return;   /* 출처 링크는 그대로 엽니다 */
        if (openAssetInline(card, card.getAttribute('data-deal'))) return;
        openAsset(card.getAttribute('data-deal'));
        return;
      }
    });
    host.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'adxQ') { S.q = e.target.value; S.highlight = ''; paintBody(); }
      if (e.target && e.target.id === 'adxXQ') { ES.q = e.target.value; paintExpBody(); }
      if (e.target && e.target.id === 'adxInQ') { IN.q = e.target.value; paintIntake(); }
    });
    host.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'adxXSort') { ES.sort = e.target.value || 'mat'; paintExpBody(); return; }
      if (e.target && e.target.id === 'adxSeller') { S.seller = e.target.value || ''; S.highlight = ''; renderChips(); paintBody(); return; }
      if (e.target && e.target.id === 'adxXSeller') { ES.seller = e.target.value || ''; paintExpBody(); return; }
    });
    host.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
      if (e.target && e.target.id === 'adxQ') { e.preventDefault(); S.q = e.target.value; paintBody(); return; }
      var card = e.target.closest && e.target.closest('[data-deal]');
      if (card && (e.target === card)) {
        e.preventDefault();
        if (!openAssetInline(card, card.getAttribute('data-deal'))) openAsset(card.getAttribute('data-deal'));
      }
    });
    host.addEventListener('toggle', function (e) {
      if (e.target && e.target.id === 'adxIntake' && e.target.open && !IN.loaded) loadIntake(false);
    }, true);
  }

  /* 필터 영역만 다시 그립니다(입력 포커스 유지) */
  function renderChips() {
    var host = $('#adviseView');
    if (!host) return;
    var gWrap = $('.adx-groups', host);
    if (gWrap) {
      $$('.adx-group', gWrap).forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-adx-group') === S.group); });
    }
    var aWrap = $('.adx-advs', host);
    if (aWrap) {
      var h = '<button type="button" class="adx-adv all' + (!S.adv ? ' is-on' : '') + '" data-adx-adv="">전체 자문사 <b>' + DATA.deals.length + '</b></button>';
      DATA.advisors.forEach(function (a) {
        var n = advCount(a.id);
        if (S.group !== 'all' && a.group !== S.group) return;
        h += '<button type="button" class="adx-adv' + (S.adv === a.id ? ' is-on' : '') + (n ? '' : ' is-zero') + '" data-adx-adv="' + esc(a.id) + '" ' +
          'style="--adx-c:' + esc(a.color) + '" title="' + esc(a.memo) + '">' +
          '<span class="dot"></span>' + esc(a.short) + ' <b>' + n + '</b></button>';
      });
      aWrap.innerHTML = h;
    }
    var sWrap = $('.adx-stages', host);
    if (sWrap) {
      $$('.adx-stage', sWrap).forEach(function (b) {
        var v = b.getAttribute('data-adx-stage');
        b.classList.toggle('is-on', v === S.stage || (v === 'all' && S.stage === 'all'));
      });
    }
    var fWrap = $('.adx-flags', host);
    if (fWrap) $$('.adx-flag', fWrap).forEach(function (b) { b.classList.toggle('is-on', S.nai); });
    var secWrap = $('#adxSectors');
    if (secWrap) secWrap.innerHTML = dealSectorChipsHTML();
    var zoneWrap = $('#adxZones');
    if (zoneWrap) {
      zoneWrap.style.display = (S.sector === 'office' && S.zone !== 'all') ? '' : 'none';
      zoneWrap.innerHTML = '<span class="adx-xzlabel">오피스 권역</span>' + dealZoneChipsHTML();
    }
    var sel = $('#adxSeller');
    if (sel) sel.value = S.seller || '';
  }

  /** 딜 카드·행 → 인라인 상세(물건 내용) — 지도로 바로 넘기지 않습니다 (2026-12-09) */
  function openAssetInline(el, dealId) {
    var d = dealOf(dealId);
    if (!d || !d.asset_id || !el) return false;
    if (!(window.NAI_DETAIL && window.NAI_DETAIL.open)) return false;
    return window.NAI_DETAIL.open(el, d.asset_id,
      { backView: 'advise', backLabel: '자문사 딜' });
  }
  /* ═════════ 딜 ↔ 물건 DB 양방향 연결 (2026-11-29) ═════════ */
  /** 딜 카드·행 → 지도 탭의 해당 물건 상세(인라인 상세를 쓸 수 없을 때만). */
  function openAsset(dealId) {
    var d = dealOf(dealId);
    if (!d || !d.asset_id) return;
    openAssetId(d.asset_id);
  }
  function openAssetId(assetId) {
    if (!assetId) return;
    var m = window.naiMap;
    var has = !!(m && m.state && m.state.index && m.state.index[assetId]);
    if (!has) {
      if (m && m.state && m.state.assets && m.state.assets.length) toast('물건 DB에서 ' + assetId + ' 를 찾지 못했습니다. 연결을 확인해 주세요.', true);
      return;
    }
    try { if (window.naiShowView) window.naiShowView('map'); } catch (e) { /* noop */ }
    setTimeout(function () {
      try { window.naiMap.select(assetId); } catch (e2) { /* noop */ }
      /* 숨김→표시 직후라 지도 중심이 어긋났으면 한 번 더 맞춥니다. */
      setTimeout(function () {
        try {
          var st = window.naiMap.state, a = st.index[assetId];
          if (!st.map || !a) return;
          var c = st.map.getCenter(), la = Number(a.lat), ln = Number(a.lng);
          if (!isFinite(la) || !isFinite(ln)) return;
          if (Math.abs(c.getLat() - la) + Math.abs(c.getLng() - ln) > 0.02) window.naiMap.select(assetId);
        } catch (e3) { /* noop */ }
      }, 360);
    }, 90);
  }

  /** 물건 상세 → 자문사 딜 탭의 해당 딜을 선택·강조 */
  function focusDeal(dealId) {
    var d = dealOf(dealId);
    if (!d) return;
    S.group = 'all'; S.adv = ''; S.stage = 'all'; S.q = ''; S.nai = false; S.view = 'card';
    S.highlight = dealId; S.mode = 'deals';
    try { if (window.naiShowView) window.naiShowView('advise'); } catch (e) { /* noop */ }
    var host0 = $('#adviseView');
    if (host0 && host0.dataset.mode !== 'deals') render();
    var q = $('#adxQ'); if (q) q.value = '';
    renderChips(); paintBody();
    setTimeout(function () {
      var host = $('#adviseView');
      var el = host ? host.querySelector('[data-deal="' + String(dealId).replace(/"/g, '') + '"]') : null;
      if (!el) return;
      try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e2) { try { el.scrollIntoView(); } catch (e3) { /* noop */ } }
    }, 150);
  }

  /** 단계 하나로 필터 — 홈 '🔨 입찰 현황'의 '전체 N건 →' 에서 부릅니다 (2026-12-08) */
  function focusStage(stageId) {
    if (STAGE_ORDER.indexOf(stageId) < 0) stageId = 'all';
    S.group = 'all'; S.adv = ''; S.stage = stageId; S.q = ''; S.nai = false; S.view = 'card';
    S.highlight = ''; S.mode = 'deals';
    try { if (window.naiShowView) window.naiShowView('advise'); } catch (e) { /* noop */ }
    var host0 = $('#adviseView');
    if (host0 && host0.dataset.mode !== 'deals') { render(); return; }
    renderChips(); paintBody();
    setTimeout(function () {
      var host = $('#adviseView');
      if (!host) return;
      try { host.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e2) { try { host.scrollIntoView(); } catch (e3) { /* noop */ } }
    }, 150);
  }

  /** 자문사 하나로 필터 — 아티클 본문의 자문사 링크에서 부릅니다 (entlink.js, 2026-12-06) */
  function focusAdvisor(advId) {
    if (!ADV[advId]) return;
    S.group = 'all'; S.adv = advId; S.stage = 'all'; S.q = ''; S.nai = false; S.view = 'card';
    S.highlight = ''; S.mode = 'deals';
    try { if (window.naiShowView) window.naiShowView('advise'); } catch (e) { /* noop */ }
    var host0 = $('#adviseView');
    if (host0 && host0.dataset.mode !== 'deals') render();
    var q = $('#adxQ'); if (q) q.value = '';
    renderChips(); paintBody();
    setTimeout(function () {
      var host = $('#adviseView');
      if (!host) return;
      try { host.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e2) { try { host.scrollIntoView(); } catch (e3) { /* noop */ } }
    }, 150);
  }

  /** 물건 상세(app.js renderDetail)에 붙는 '관련 자문사 딜' 섹션 — 연결이 없으면 빈 문자열 */
  function linkSection(a) {
    if (!a || !a.id) return '';
    var list = BY_ASSET[a.id];
    if (!list || !list.length) return '';
    var h = '<section class="detail-section adx-linksec"><h4>🧾 관련 자문사 딜 <span class="adx-ls-n">' + list.length + '건</span></h4>';
    h += '<p class="adx-ls-hint">이 물건의 매각·자문 진행을 <b>🧾 자문사 딜</b> 현황판에서 볼 수 있습니다.</p>';
    h += '<div class="adx-ls-list">';
    list.forEach(function (d) {
      var st = STAGE[d.stage] || { label: d.stage, color: '#64748b' };
      h += '<button type="button" class="adx-ls-item" data-advdeal="' + esc(d.id) + '">' +
        '<span class="adx-ls-stage" style="--adx-c:' + esc(st.color) + '">' + esc(st.label) + '</span>' +
        '<span class="adx-ls-body"><b>' + esc(d.name) + '</b>' + naiBadge(d) +
          '<em>' + esc(advNames(d) || '자문사 선정 중') + (d.seller ? ' · 매도자 ' + esc(d.seller) : '') + '</em></span>' +
        '<span class="adx-ls-asof">' + esc(d.asOf || '') + ' 기준 <i aria-hidden="true">→</i></span>' +
        '</button>';
    });
    h += '</div></section>';
    return h;
  }

  /* 상세 패널의 '관련 자문사 딜' 버튼 — app.js 수정을 최소화하려고 문서 레벨 위임으로 받습니다. */
  document.addEventListener('click', function (e) {
    var b = (e.target && e.target.closest) ? e.target.closest('[data-advdeal]') : null;
    if (!b) return;
    e.preventDefault();
    focusDeal(b.getAttribute('data-advdeal'));
  });

  /* ───────────── 공개 API ───────────── */
  function render() {
    var host = $('#adviseView');
    if (!host) return;
    host.innerHTML = (S.mode === 'exp') ? expShell() : shell();
    host.dataset.mode = S.mode;
    if (!host.dataset.ready) { host.dataset.ready = '1'; bind(); }
    if (S.mode === 'exp') {
      paintExpBody();
    } else {
      paintBody(); paintNotes(); paintMatrix();
      if (S.intakeOpen) loadIntake(false);
      if (window.NAI_DEALS && window.NAI_DEALS.mount) { try { window.NAI_DEALS.mount(host); } catch (e) { /* noop */ } }
    }
  }
  function paintExpFilters() {
    var host = $('#adviseView');
    if (!host) return;
    $$('[data-exp-sector]', host).forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-exp-sector') === ES.sector); });
    $$('[data-exp-link]', host).forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-exp-link') === ES.link); });
    $$('[data-exp-when]', host).forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-exp-when') === ES.when); });
    $$('[data-exp-zone]', host).forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-exp-zone') === ES.zone); });
    var zr = $('#adxXZones');
    if (zr) zr.style.display = (ES.sector === 'office') ? '' : 'none';
  }
  function show() {
    var host = $('#adviseView');
    if (!host) return;
    if (!host.dataset.ready || host.dataset.mode !== S.mode) { render(); return; }
    if (S.mode === 'exp') paintExpBody();
    else paintBody();
  }

  window.NAI_ADVISE = {
    show: show,
    reload: function () {
      if (S.mode === 'exp') { paintExpBody(); return; }
      paintBody(); paintMatrix(); paintNotes(); if (IN.loaded) loadIntake(true);
    },
    focus: focusDeal,                                /* 딜 선택·강조 */
    focusStage: focusStage,                          /* 단계 하나로 필터 (홈 입찰 보드) */
    focusAdvisor: focusAdvisor,                      /* 자문사 하나로 필터 */
    focusExpected: function (expId) {                /* 만기 예상 건 보기 */
      var e = expOf(expId);
      if (!e) return;
      if (e.deal) { focusDeal(e.deal); return; }
      S.mode = 'exp'; ES.q = e.name;
      try { if (window.naiShowView) window.naiShowView('advise'); } catch (err) { /* noop */ }
      render();
    },
    mode: function (m) { if (m === 'exp' || m === 'deals') { S.mode = m; render(); } },
    openAsset: openAsset,                            /* 딜 → 물건 상세(지도) */
    openAssetId: openAssetId,
    linkedOf: function (assetId) { return (BY_ASSET[assetId] || []).slice(); },
    expectedOf: function (dealId) { return (EXP_BY_DEAL[dealId] || []).slice(); },
    naiCount: naiCount
  };
  /* 물건 상세(app.js)에서 부르는 역링크 훅 — 연결이 없으면 아무것도 그리지 않습니다. */
  window.NAI_ADVISE_LINKS = { section: linkSection, focus: focusDeal };
})();
