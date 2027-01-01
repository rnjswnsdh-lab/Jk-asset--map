/* =========================================================================
   딜브릿지 — partners-ui.js  (🤝 파트너 매칭 화면 · 쌍방 등록 + 자동 매칭, 2026-12-10)
   -------------------------------------------------------------------------
   shell.js 의 viewPartners() 가 이 파일의 view() 를 부릅니다.
   데이터·매칭 엔진은 partners-data.js (window.NAI_PARTNERS) 가 맡습니다.
   · 첫 화면: KPI → 내 자동 매칭 → 받은 연결 요청 → 최근 요청·제공 → 축 카드(partners-data.js categories)
   · 축 상세: 요청 글 / 제공 글 / 매칭 / 확인 풀
   · 등록 마법사: 쌍(요청·제공) → 축 → 조건 → 연락처(비공개)
   · 연락처는 연결 '성립' 후에만 — 목록에는 절대 넣지 않습니다.
   ========================================================================= */
(function () {
  'use strict';

  var SEL = { cat: '' };
  var PM = { side: 'demand', cat: '', assetId: '', asset: null };
  var SYNC_TRIED = false;

  function D() { return window.NAI_PARTNERS; }
  function SH() { return window.NAI_DETAIL || {}; }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cnt(v) { return (v || 0).toLocaleString('ko-KR'); }
  function toast(m, e) { if (window.naiToast) { try { window.naiToast(m, e); } catch (x) { /* noop */ } } }
  function catOf(k) { var d = D(); return d ? d.category(k) : null; }
  function sectorLabel(k) { var d = D(); return d ? d.sectorLabel(k) : k; }
  function svcLabels(cat, arr) {
    var d = D();
    return (arr || []).map(function (k) { return d ? d.svcLabel(cat, k) : k; });
  }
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
  function chip(text, cls) { return '<span class="sh-chip' + (cls ? ' ' + cls : '') + '">' + esc(text) + '</span>'; }
  function openModal(title, body) { var s = SH(); if (s.modal) s.modal(title, body); }
  function closeModal() { var s = SH(); if (s.closeModal) s.closeModal(); }
  function rerender() { var s = SH(); if (s.render) s.render('partners'); }
  function setCat(k) {
    var s = SH();
    if (s.partnerCategory) s.partnerCategory(k || '');
    else if (window.NAI_SHELL && window.NAI_SHELL.partnerCategory) window.NAI_SHELL.partnerCategory(k || '');
    rerender();
    var host = $('#shellView');
    if (host) host.scrollTop = 0;
  }
  function money(n) { return n == null || n === '' || isNaN(n) ? '' : cnt(Number(n)) + '억'; }

  /* ══════════════════ 1. 화면 ══════════════════ */
  function view(sel) {
    var d = D();
    if (!d || !d.store) return pageHead('🤝 파트너 매칭', '', '') + emptyBox('파트너 데이터를 불러오지 못했습니다. 새로고침해 주세요.');
    SEL.cat = sel || '';
    /* 서버가 붙어 있으면 첫 진입에서 한 번 받아 로컬과 합칩니다(서버 없으면 즉시 통과) */
    if (!SYNC_TRIED && d.store.sync) {
      SYNC_TRIED = true;
      d.store.sync(function (r) { if (r && r.added) rerender(); });
    }
    var needs = d.store.needs();
    var pairs = d.match.all();
    if (SEL.cat) {
      var c0 = catOf(SEL.cat);
      if (!c0) { SEL.cat = ''; return mainView(d, needs, pairs); }
      return catView(d, c0, needs, pairs);
    }
    return mainView(d, needs, pairs);
  }

  function pairStatusChip(p) {
    if (p.status === '성립') return chip('연결 성립', 'on');
    if (p.status === '요청') return chip('수락 대기', 'hot');
    if (p.status === '거절') return chip('거절', 'off');
    return chip('자동 매칭', '');
  }

  function myPairs(pairs, d) {
    var k = d.meKey();
    return pairs.filter(function (p) { return p.demand.owner === k || p.supply.owner === k; });
  }
  function incomingPairs(pairs, d) {
    var k = d.meKey();
    return pairs.filter(function (p) {
      if (p.status !== '요청') return false;
      var iD = p.demand.owner === k, iS = p.supply.owner === k;
      if (!iD && !iS) return false;
      if (iD && iS) return true;                 /* 같은 브라우저 데모 — 양쪽 다 내 글 */
      var by = (p.conn && p.conn.by) || '';
      return iS ? by === p.demand.owner : by === p.supply.owner;
    });
  }

  function mainView(d, needs, pairs) {
    var mine = needs.filter(function (n) { return d.isMine(n); });
    var mp = myPairs(pairs, d);
    var inc = incomingPairs(pairs, d);
    var done = mp.filter(function (p) { return p.status === '성립'; });
    var dem = needs.filter(function (n) { return n.side === 'demand'; });
    var sup = needs.filter(function (n) { return n.side === 'supply'; });

    var body = pageHead('🤝 파트너 매칭',
      '요청(수요자)과 제공(공급자)을 <b>각각</b> 등록하면 서비스·지역·규모 조건으로 <b>자동 매칭</b>됩니다 — 연락처는 연결 성립 후 당사자에게만',
      '<button type="button" class="sh-btn primary" data-pw-new="demand">➕ 요청 등록</button>' +
      '<button type="button" class="sh-btn" data-pw-new="supply">🛠 제공 등록</button>' +
      '<button type="button" class="sh-btn" data-pw-refresh="1">🔄 자동 매칭</button>');

    body += '<div class="sh-kpis">' +
      kpiCard('등록 니즈', cnt(needs.length) + '건', '요청 ' + cnt(dem.length) + ' · 제공 ' + cnt(sup.length)) +
      kpiCard('자동 매칭', cnt(pairs.length) + '쌍', '45점 이상 · 조건 일치') +
      kpiCard('연결 성립', cnt(done.length) + '건', '연락처 공개 단계') +
      kpiCard('내 등록', cnt(mine.length) + '건', '요청 ' + cnt(mine.filter(function (n) { return n.side === 'demand'; }).length) +
        ' · 제공 ' + cnt(mine.filter(function (n) { return n.side === 'supply'; }).length)) +
      '</div>';

    body += '<div class="sh-note">🤝 <b>쌍방 등록</b> — 수요자는 <b>찾는 전문가와 조건</b>을, 공급자는 <b>제공 가능한 서비스·지역·규모·보수 기준</b>을 올립니다. ' +
      '같은 축에서 서비스가 겹치고 지역·규모가 맞으면 자동으로 서로에게 노출됩니다. ' +
      '<b>연락처는 연결 요청을 상대가 수락한 뒤</b> 두 당사자에게만 보입니다. (개인 전문가는 본인이 등록한 정보만 노출)</div>';

    /* ⚡ 내 자동 매칭 */
    body += '<h3 class="sh-h3">⚡ 내 자동 매칭 <span class="sh-h3s">' + (mp.length ? cnt(mp.length) + '쌍' : '아직 없음') + '</span></h3>';
    if (!mine.length) {
      body += emptyBox('먼저 <b>요청</b>이나 <b>제공</b>을 등록하세요. 등록하면 같은 축의 반대편 글과 자동으로 맞춰 봅니다. ' +
        '<button type="button" class="sh-mini" data-pw-new="demand">➕ 요청 등록</button> ' +
        '<button type="button" class="sh-mini" data-pw-new="supply">🛠 제공 등록</button>');
    } else if (!mp.length) {
      body += emptyBox('내 글과 조건이 맞는 반대편 글이 아직 없습니다. ' +
        (sup.length === 0 ? '<b>등록된 제공 글이 0건</b>입니다 — 공급자에게 제공 글 등록을 요청하세요.' :
          '같은 축·서비스가 겹치는지 확인해 보세요.') +
        ' <button type="button" class="sh-mini" data-pw-refresh="1">🔄 다시 계산</button>');
    } else {
      body += '<div class="sh-list">' + mp.slice(0, 12).map(pairRow).join('') + '</div>';
      if (mp.length > 12) body += '<p class="sh-sub2">화면에는 12쌍까지 — 축 상세에서 전체를 볼 수 있습니다.</p>';
    }

    /* 📥 받은 연결 요청 */
    if (inc.length) {
      body += '<h3 class="sh-h3">📥 받은 연결 요청 <span class="sh-h3s">' + cnt(inc.length) + '건 · 수락하면 연락처가 열립니다</span></h3>';
      body += '<div class="sh-list">' + inc.map(pairRow).join('') + '</div>';
    }

    /* 📌 최근 요청·제공 */
    body += '<h3 class="sh-h3">📌 최근 파트너 매칭 요청 · 제공 <span class="sh-h3s">' + (needs.length ? '총 ' + cnt(needs.length) + '건' : '아직 없음') + '</span></h3>';
    if (!needs.length) {
      body += emptyBox('아직 등록된 글이 없습니다. 위 <b>요청 등록</b>·<b>제공 등록</b>으로 첫 글을 올리세요. ' +
        '<b>물건 상세 › 🏦 파트너 매칭</b>에서 물건 정보가 채워진 요청서를 바로 만들 수도 있습니다.');
    } else {
      body += '<div class="sh-list">' + needs.slice(0, 8).map(needRow).join('') + '</div>';
    }

    /* 축 카드 — 축 목록은 partners-data.js categories 에서 그대로 읽습니다 */
    body += '<h3 class="sh-h3">' + cnt(d.categories.length) + '개 축 — ' + d.categories.map(function (c) { return c.label; }).join(' · ') + '</h3>';
    body += '<div class="ph-grid pw-grid">' + d.categories.map(function (c) {
      var dn = dem.filter(function (n) { return n.cat === c.key; }).length;
      var sn = sup.filter(function (n) { return n.cat === c.key; }).length;
      var mn = pairs.filter(function (p) { return p.demand.cat === c.key; }).length;
      return '<button type="button" class="ph-card" data-pw-cat="' + esc(c.key) + '">' +
        '<span class="ph-ico" aria-hidden="true">' + esc(c.icon) + '</span>' +
        '<span class="ph-body"><b class="ph-name">' + esc(c.label) + '</b>' +
        '<span class="ph-line">' + esc(c.line) + '</span>' +
        '<span class="pw-card-n">요청 ' + cnt(dn) + ' · 제공 ' + cnt(sn) + ' · 매칭 ' + cnt(mn) + '</span></span>' +
        '</button>';
    }).join('') + '</div>';

    body += '<div class="sh-note pw-ref">🏨 <b>호텔 운영사 참고표</b> — 위탁경영·프랜차이즈 계약 구조 비교는 별도 자료입니다. ' +
      '<button type="button" class="sh-mini" data-pw-hotel="1">호텔 운영사 14곳 보기</button></div>';
    body += '<p class="sh-sub2 pw-foot">※ 연락처가 없는 상대(확인 풀·예시)에게 연결을 요청하면 담당자가 배정해 회신합니다. ' +
      '실제 파트너 등록은 서버(Apps Script) 연동 후 계정별로 분리됩니다 — 지금은 이 브라우저에 저장됩니다' +
      (d.store.server ? ' (☁ 서버 저장됨)' : '') + '.</p>';
    return '<div class="sh-page pw-page">' + body + '</div>';
  }

  function needRow(n) {
    var d = D(), c = catOf(n.cat) || { icon: '🧩', label: n.cat };
    var mine = d.isMine(n);
    var pairN = d.match.all().filter(function (p) { return p.demand.id === n.id || p.supply.id === n.id; }).length;
    var label = mine ? (n.title || (n.side === 'supply' ? (n.org || '내 제공 글') : '내 요청')) : d.privacy.publicNeed(n).display;
    var meta = [];
    if (n.side === 'demand') {
      meta.push(n.region || '지역 미정');
      if (n.sector) meta.push(sectorLabel(n.sector));
      if (n.scale != null) meta.push(money(n.scale));
      if (n.timing) meta.push(n.timing);
    } else {
      var regs = (n.regions && n.regions.length) ? n.regions : (n.region ? [n.region] : []);
      if (regs.length) meta.push(regs.join('·'));
      if (n.scaleMin != null || n.scaleMax != null) meta.push((n.scaleMin == null ? '0' : n.scaleMin) + '~' + (n.scaleMax == null ? '∞' : n.scaleMax) + '억');
      if (n.careers) meta.push('경력 기재');
      if (n.verified === '확인') meta.push('확인');
    }
    return '<button type="button" class="sh-row pw-need" data-pw-need="' + esc(n.id) + '">' +
      '<span class="pw-side ' + (n.side === 'demand' ? 'dem' : 'sup') + '">' + (n.side === 'demand' ? '요청' : '제공') + '</span>' +
      '<span class="shr-main"><b>' + esc(label) + (mine ? ' <span class="sh-chip">내 글</span>' : '') + '</b>' +
      '<span class="shr-sub">' + esc(c.icon + ' ' + c.label + ' · ' + svcLabels(n.cat, n.services).slice(0, 3).join(' · ')) +
      (n.services.length > 3 ? ' 외 ' + (n.services.length - 3) : '') + '</span>' +
      '<span class="shr-meta">' + esc(meta.join(' · ')) + '</span></span>' +
      '<span class="shr-x">' + (pairN ? '<span class="sh-chip' + (pairN ? ' on' : '') + '">매칭 ' + cnt(pairN) + '</span>' : '<span class="sh-chip off">매칭 0</span>') +
      '<span class="pw-date">' + esc(String(n.at || '').slice(0, 10)) + '</span></span></button>';
  }

  function pairRow(p) {
    var d = D(), c = catOf(p.demand.cat) || { icon: '🧩', label: p.demand.cat };
    var iD = d.isMine(p.demand), iS = d.isMine(p.supply);
    var other = iD && !iS ? p.supply : (!iD && iS ? p.demand : p.supply);
    var otherTitle = other.side === 'supply'
      ? (other.org || other.person || '개인 전문가')
      : (iD && iS ? (p.demand.title || '수요 요청') : d.privacy.publicNeed(p.demand).display);
    if (iD && iS) otherTitle = (p.supply.org || p.supply.person || '내 제공 글') + ' ↔ ' + (p.demand.title || '내 요청');
    var svc = svcLabels(p.demand.cat, p.overlap).join(' · ');
    var btns = '<button type="button" class="sh-mini" data-pw-open="' + esc(p.id) + '">매칭 상세</button>';
    if (p.status === 'none') btns += ' <button type="button" class="sh-mini pw-connect" data-pw-ask="' + esc(p.id) + '">연결 요청</button>';
    if (p.status === '성립') {
      btns += ' <button type="button" class="sh-mini" data-pw-contact="' + esc(p.id) + '">연락처</button>';
      if (p.demand.cat === 'advisory' || p.demand.cat === 'legal') btns += ' <button type="button" class="sh-mini" data-pw-rfp="' + esc(p.id) + '">RFP</button>';
    }
    if (p.status === '요청') {
      var inc = incomingPairs([p], d).length > 0;
      if (inc) btns += ' <button type="button" class="sh-mini pw-connect" data-pw-accept="' + esc(p.id) + '">수락</button>' +
        ' <button type="button" class="sh-mini" data-pw-decline="' + esc(p.id) + '">거절</button>';
    }
    return '<div class="sh-row static pw-pair">' +
      '<span class="pw-score lv-' + (p.level === '강' ? 'hi' : p.level === '보통' ? 'mid' : 'lo') + '"><b>' + p.score + '</b><small>점</small></span>' +
      '<span class="shr-main"><b>' + esc(otherTitle) + ' ' + pairStatusChip(p) + '</b>' +
      '<span class="shr-sub">' + esc(c.icon + ' ' + c.label + ' · ' + svc) + '</span>' +
      '<span class="pw-bars">' + partChips(p) + '</span></span>' +
      '<span class="shr-x">' + btns + '</span></div>';
  }
  function partChips(p) {
    var x = p.parts || {};
    return [x.service, x.region, x.scale, x.extra].filter(Boolean).map(function (q) {
      return '<span class="pw-bar">' + esc(q.label) + ' <b>' + q.score + '</b></span>';
    }).join('');
  }

  /* ── 파트너 플레이어(업권별 법인) — 2026-12-20 추가 ──────────────────
     · 기본 풀(partners-data.js) + 화면에서 추가·수정·삭제한 플레이어(로컬 저장)
     · 연락처(전화·이메일·관리자 메모)는 관리자(DealBridgeContact.canSeeRaw)에게만
       표시하고, 그 밖에는 '관리자 전용 · 연결 요청 시 배정'으로 가립니다.
     · 추가·수정·삭제는 관리자만 할 수 있습니다. */
  function isAdminUser() {
    try { if (window.DealBridgeContact && window.DealBridgeContact.canSeeRaw) return !!window.DealBridgeContact.canSeeRaw(); } catch (e) { /* noop */ }
    try { return !!(window.naiMap && window.naiMap.role && window.naiMap.role() === 'admin'); } catch (e2) { /* noop */ }
    return false;
  }
  function contactHTML(p, admin) {
    var c = p.contact || {};
    if (!admin) {
      return '<span class="pw-pc-lock" title="관리자 전용 — 연결 요청 시 담당자가 배정">🔒 관리자 전용 · 연결 요청 시 배정</span>';
    }
    var bits = [];
    if (c.dept) bits.push('<span class="pw-pc-k">부서</span> ' + esc(c.dept));
    if (c.phone) bits.push('<span class="pw-pc-k">대표전화</span> <a href="tel:' + esc(String(c.phone).replace(/[^0-9+]/g, '')) + '">' + esc(c.phone) + '</a>');
    if (c.email) bits.push('<span class="pw-pc-k">이메일</span> <a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a>');
    if (c.memo) bits.push('<span class="pw-pc-k">관리자 메모</span> ' + esc(c.memo));
    if (!c.dept && !c.phone && !c.email && !c.memo) bits.push('<span class="pw-pc-empty">컨택포인트 미등록 — ✏️ 수정으로 입력</span>');
    return '<span class="pw-pc-full">' + bits.join('<br>') + '</span>';
  }
  function playerRow(p, admin) {
    return '<div class="sh-row static pw-player" data-pw-pid="' + esc(p.id) + '">' +
      '<span class="shr-main"><b>' + esc(p.name || '-') +
        (p.confirmed ? ' <span class="sh-chip on">확인</span>' : '') +
        (p.custom ? ' <span class="sh-chip">직접 등록</span>' : '') + '</b>' +
      (p.field ? '<span class="shr-sub">' + esc(p.field) + '</span>' : '') +
      (p.track ? '<span class="shr-tenant">' + esc(p.track) + '</span>' : '') +
      (p.src ? '<span class="pw-psrc">출처: ' + esc(p.src) + '</span>' : '') +
      '</span>' +
      '<span class="pw-pcontact' + (admin ? ' adm' : '') + '">' + contactHTML(p, admin) + '</span>' +
      (admin ? '<span class="shr-x pw-pbtns"><button type="button" class="sh-mini" data-pw-pedit="' + esc(p.id) + '" data-pw-pcat="' + esc(p.cat) + '">✏️ 수정</button> ' +
        '<button type="button" class="sh-mini" data-pw-pdel="' + esc(p.id) + '" data-pw-pcat="' + esc(p.cat) + '">🗑 삭제</button></span>' : '') +
      '</div>';
  }
  function playerSection(d, c) {
    var arr = (d.players && d.players.list) ? d.players.list(c.key) : [];
    var admin = isAdminUser();
    var h = '<h3 class="sh-h3">🤝 파트너 플레이어 <span class="sh-h3s">' + cnt(arr.length) + '곳 · 공개 자료 확인(제휴 아님)' + (admin ? ' · 관리자 편집 가능' : '') + '</span>' +
      (admin ? ' <button type="button" class="sh-mini" data-pw-padd="' + esc(c.key) + '">➕ 플레이어 추가</button>' : '') + '</h3>';
    if (!arr.length) {
      h += emptyBox('등록된 파트너 플레이어가 없습니다.' + (admin ? ' <button type="button" class="sh-mini" data-pw-padd="' + esc(c.key) + '">➕ 플레이어 추가</button>' : ''));
    } else {
      h += '<div class="sh-list pw-players">' + arr.map(function (p) { return playerRow(p, admin); }).join('') + '</div>';
    }
    h += '<p class="sh-sub2">업권 예시입니다 — 딜브릿지와의 제휴·수임 관계를 뜻하지 않습니다. 개인 직통번호·이메일 등 연락처는 관리자만 보고, 그 밖에는 "관리자 전용 · 연결 요청 시 배정"으로 표시합니다.' +
      (admin ? ' 추가·수정 내용은 이 브라우저에 저장됩니다.' : ' 실제 접촉은 제공 글이 등록된 뒤 매칭으로 이어집니다.') + '</p>';
    return h;
  }

  /* ── 플레이어 추가·수정·삭제(관리자) ── */
  var PF = { id: '', cat: '' };
  function openPlayerForm(cat, id) {
    if (!isAdminUser()) { toast('관리자만 편집할 수 있습니다.', true); return; }
    var d = D();
    var p = (id && d.players) ? d.players.get(id) : null;
    PF.id = p ? p.id : '';
    PF.cat = cat || (p && p.cat) || '';
    var c = (p && p.contact) || {};
    var catLabel = catOf(PF.cat) ? catOf(PF.cat).label : '';
    var body = '<div class="pw-form">' +
      '<label>법인·플레이어명<input id="pwPName" type="text" maxlength="120" value="' + esc(p ? p.name : '') + '" placeholder="예: OO법무법인 · 홍길동 세무사"></label>' +
      '<label>최근 주로 담당한 분야<input id="pwPField" type="text" maxlength="300" value="' + esc(p ? p.field : '') + '" placeholder="예: 부동산·건설 · PF (공개 프로필 기준)"></label>' +
      '<label>대표 트랙레코드·확인 내용<textarea id="pwPTrack" rows="2" maxlength="700">' + esc(p ? p.track : '') + '</textarea></label>' +
      '<label>공개 출처<input id="pwPSrc" type="text" maxlength="200" value="' + esc(p ? p.src : '') + '" placeholder="예: 공식 홈페이지 · 공시 · 보도(날짜)"></label>' +
      '<div class="pw-form-sec">📇 컨택포인트 <span class="pw-form-warn">— 전화·이메일·메모는 관리자 화면에만 표시됩니다</span></div>' +
      '<label>담당 부서<input id="pwPDept" type="text" maxlength="120" value="' + esc(c.dept || '') + '" placeholder="예: 부동산·건설팀"></label>' +
      '<label>공개 대표전화<input id="pwPPhone" type="text" maxlength="60" value="' + esc(c.phone || '') + '" placeholder="확인된 대표번호만"></label>' +
      '<label>공개 대표이메일<input id="pwPEmail" type="text" maxlength="140" value="' + esc(c.email || '') + '" placeholder="확인된 대표 이메일만"></label>' +
      '<label>관리자 전용 메모<textarea id="pwPMemo" rows="2" maxlength="700">' + esc(c.memo || '') + '</textarea></label>' +
      '<p class="sh-sub2">허위·추측은 적지 않습니다 — 확인된 공개 사실만 적고 출처를 남기세요.</p>' +
      '</div><div class="pq-actions">' +
      '<button type="button" class="sh-btn primary" data-pw-psave="1">💾 저장</button>' +
      '<button type="button" class="sh-btn" data-pq="close">취소</button></div>';
    openModal((p ? '✏️ 플레이어 수정' : '➕ 플레이어 추가') + (catLabel ? ' — ' + catLabel : ''), body);
  }
  function savePlayerForm() {
    if (!isAdminUser()) { toast('관리자만 편집할 수 있습니다.', true); return; }
    function g(id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }
    var name = g('pwPName');
    if (!name) { toast('법인·플레이어명을 입력하세요.', true); return; }
    var rec = { id: PF.id || '', cat: PF.cat, name: name, field: g('pwPField'), track: g('pwPTrack'), src: g('pwPSrc'),
      contact: { dept: g('pwPDept'), phone: g('pwPPhone'), email: g('pwPEmail'), memo: g('pwPMemo') } };
    var d = D();
    var saved = (d && d.players) ? d.players.save(rec) : null;
    closeModal();
    toast(saved ? (PF.id ? '플레이어를 수정했습니다.' : '플레이어를 추가했습니다.') : '저장하지 못했습니다.', !saved);
    rerender();
  }
  function confirmDelPlayer(id, cat) {
    if (!isAdminUser()) { toast('관리자만 삭제할 수 있습니다.', true); return; }
    var d = D();
    var p = (d && d.players) ? d.players.get(id) : null;
    var body = '<p>다음 플레이어를 목록에서 삭제할까요?</p><p><b>' + esc(p ? p.name : id) + '</b></p>' +
      '<div class="pq-actions"><button type="button" class="sh-btn" data-pw-pdelok="' + esc(id) + '" data-pw-pcat="' + esc(cat) + '">🗑 삭제</button>' +
      '<button type="button" class="sh-btn" data-pq="close">취소</button></div>';
    openModal('🗑 플레이어 삭제 확인', body);
  }

  /* ── 축 상세 ── */
  function catView(d, c, needs, pairs) {
    var dn = needs.filter(function (n) { return n.side === 'demand' && n.cat === c.key; });
    var sn = needs.filter(function (n) { return n.side === 'supply' && n.cat === c.key; });
    var mp = pairs.filter(function (p) { return p.demand.cat === c.key; });
    var mineMp = myPairs(mp, d);
    var body = pageHead(c.icon + ' ' + c.label, esc(c.line || ''),
      '<button type="button" class="sh-btn" data-pw-back="1">← 축 목록</button>' +
      '<button type="button" class="sh-btn primary" data-pw-new="demand">➕ 요청 등록</button>' +
      '<button type="button" class="sh-btn" data-pw-new="supply">🛠 제공 등록</button>');
    if (c.wants) body += '<div class="sh-note">' + esc(c.wants) + '</div>';
    body += '<div class="sh-kpis">' +
      kpiCard('요청 글', cnt(dn.length) + '건', '수요자 — 찾는 전문가·조건') +
      kpiCard('제공 글', cnt(sn.length) + '건', '공급자 — 가능 서비스·지역') +
      kpiCard('자동 매칭', cnt(mp.length) + '쌍', '45점 이상') +
      kpiCard('내 매칭', cnt(mineMp.length) + '쌍', '연결 요청 가능') + '</div>';

    if (mineMp.length) {
      body += '<h3 class="sh-h3">⚡ 내 매칭 — ' + esc(c.label) + ' <span class="sh-h3s">' + cnt(mineMp.length) + '쌍</span></h3>' +
        '<div class="sh-list">' + mineMp.map(pairRow).join('') + '</div>';
    }

    body += '<div class="ph-cols pw-cols">';
    body += '<div class="ph-col"><h3 class="sh-h3">🙋 요청 글 <span class="sh-h3s">' + cnt(dn.length) + '</span></h3>' +
      (dn.length ? '<div class="sh-list">' + dn.map(needRow).join('') + '</div>'
        : emptyBox('이 축의 요청 글이 아직 없습니다. <button type="button" class="sh-mini" data-pw-new="demand">➕ 요청 등록</button>')) + '</div>';
    body += '<div class="ph-col"><h3 class="sh-h3">🛠 제공 글 <span class="sh-h3s">' + cnt(sn.length) + '</span></h3>' +
      (sn.length ? '<div class="sh-list">' + sn.map(needRow).join('') + '</div>'
        : emptyBox('이 축의 제공 글이 아직 없습니다. 파트너에게 <b>제공 글 등록</b>을 요청하세요. ' +
          '<button type="button" class="sh-mini" data-pw-new="supply">🛠 제공 등록</button>')) + '</div>';
    body += '</div>';

    body += playerSection(d, c);

    body += '<div class="ph-cols pw-cols"><div class="ph-col"><h3 class="sh-h3">등록 전 확인</h3><ul class="sh-tips">' +
      (c.guides || []).map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ul></div>' +
      '<div class="ph-col"><h3 class="sh-h3">최근 파트너 매칭 요청 · 제공</h3>' +
      (needs.length ? '<div class="sh-list">' + needs.filter(function (n) { return n.cat === c.key; }).slice(0, 6).map(needRow).join('') + '</div>'
        : emptyBox('이 축에는 아직 글이 없습니다.')) + '</div></div>';

    if (c.link) {
      var s = SH();
      if (!c.link.acl || (s.canView && s.canView(c.link.view))) {
        body += '<div class="ph-cta"><button type="button" class="sh-btn" data-pw-go="' + esc(c.link.view) + '">' + esc(c.link.label) + '</button></div>';
      }
    }
    return '<div class="sh-page pw-page">' + body + '</div>';
  }

  /* ══════════════════ 2. 등록 마법사 ══════════════════ */
  function openWizard(assetId, cat, side) {
    PM.assetId = assetId || '';
    PM.asset = null;
    var s = SH();
    if (PM.assetId && s.asset) { try { PM.asset = s.asset(PM.assetId); } catch (e) { PM.asset = null; } }
    PM.cat = cat || '';
    PM.side = side === 'supply' ? 'supply' : 'demand';
    renderWizard();
  }

  function regionOpts(cur) {
    var d = D();
    return (d.regions || []).map(function (r) {
      return '<option value="' + esc(r) + '"' + (r === cur ? ' selected' : '') + '>' + esc(r) + '</option>';
    }).join('');
  }
  function sectorOpts(cur) {
    var d = D();
    return (d.sectors || []).map(function (r) {
      return '<option value="' + esc(r.k) + '"' + (r.k === cur ? ' selected' : '') + '>' + esc(r.label) + '</option>';
    }).join('');
  }
  function guessRegion(a) {
    var r = String((a && a.region) || '');
    var d = D();
    for (var i = 0; i < (d.regions || []).length; i++) if (r.indexOf(d.regions[i]) >= 0 && d.regions[i] !== '전국') return d.regions[i];
    return '서울';
  }
  function assetHead() {
    if (!PM.asset) return '';
    var a = PM.asset;
    return '<div class="pq-asset"><b>"' + esc(a.name) + '</b><span>' +
      esc([sectorLabel(a.sector), a.region, a.id].filter(Boolean).join(' · ')) + '</span>' +
      '<span>' + esc([a.scale_info, a.price_info].filter(Boolean).join(' · ')) + '</span></div>';
  }

  function renderWizard() {
    var d = D();
    if (!d) return;
    var body = '';
    if (!PM.cat) {
      body += '<p class="pq-guide"><b>1단계 — 누구로서 올릴까요?</b> ' +
        '수요자면 <b>요청</b>(찾는 전문가·조건), 공급자면 <b>제공</b>(가능한 서비스·지역·조건)을 등록합니다. ' +
        '다음 단계에서 축을 고르면 조건 입력이 열립니다.</p>';
      body += '<div class="pw-side-pick">' +
        '<button type="button" class="pw-side-btn' + (PM.side === 'demand' ? ' on' : '') + '" data-pw-side="demand">' +
        '<b>🙋 요청 (수요자)</b><span>찾는 전문가·서비스와 물건 조건을 올립니다</span></button>' +
        '<button type="button" class="pw-side-btn' + (PM.side === 'supply' ? ' on' : '') + '" data-pw-side="supply">' +
        '<b>🛠 제공 (공급자)</b><span>제공 가능한 서비스·지역·규모·보수 기준을 올립니다</span></button></div>';
      body += assetHead();
      body += '<div class="pq-cats">' + d.categories.map(function (x) {
        return '<button type="button" class="pq-cat" data-pmcat="' + esc(x.key) + '">' +
          '<span class="pqc-ico">' + esc(x.icon) + '</span><b>' + esc(x.label) + '</b>' +
          '<span class="pqc-line">' + esc(x.line) + '</span></button>';
      }).join('') + '</div>';
      openModal('🤝 파트너 매칭 — ' + (PM.side === 'supply' ? '제공' : '요청') + ' 등록 · 축 선택', body);
      var m0 = $('#dbModal');
      if (m0) m0.setAttribute('data-asset', PM.assetId || '');
      return;
    }
    var c = catOf(PM.cat) || { icon: '🧩', label: PM.cat, services: [] };
    var a = PM.asset;
    var isDemand = PM.side === 'demand';
    body += '<p class="pq-guide"><b>2단계 — 조건을 적으세요.</b> ' +
      '<button type="button" class="sh-mini" data-pmcat="">← 축 변경</button> ' +
      chip((isDemand ? '🙋 요청' : '🛠 제공'), 'on') + ' ' + chip(c.icon + ' ' + c.label) + '</p>';
    body += assetHead();
    body += '<div class="pw-form">';
    body += '<label>제목 <input type="text" id="pqTitle" placeholder="' +
      (isDemand ? '예) 저동1가 호텔 개발 — 법무·계약 검토' : '예) 수도권 오피스 매각 자문') + '" value="' +
      esc(isDemand ? ((a && a.name) || '') : '') + '"></label>';
    body += '<label>서비스 (여러 개 선택) <span class="pw-hint">겹치는 서비스가 자동 매칭의 첫 조건입니다</span></label>';
    body += '<div class="pq-types">' + (c.services || []).map(function (t, i) {
      return '<label class="pq-t"><input type="checkbox" value="' + esc(t.k) + '"' + (i === 0 ? ' checked' : '') + '> ' + esc(t.label) + '</label>';
    }).join('') + '</div>';
    if (isDemand) {
      body += '<div class="pw-f2"><label>지역 <select id="pqRegion">' + regionOpts(guessRegion(a)) + '</select></label>' +
        '<label>섹터 <select id="pqSector">' + sectorOpts(a && a.sector) + '</select></label></div>';
      body += '<div class="pw-f2"><label>규모 (억원) <input type="number" id="pqScale" min="0" step="1" placeholder="예) 500"></label>' +
        '<label>시점 <select id="pqTiming">' +
        ['', '즉시', '1개월', '3개월', '6개월', '1년 이상', '미정'].map(function (t) {
          return '<option value="' + esc(t) + '">' + esc(t || '선택') + '</option>';
        }).join('') + '</select></label></div>';
    } else {
      body += '<div class="pw-f2"><label>업체·활동명 <input type="text" id="pqOrg" placeholder="예) ○○법무법인 / 개인 전문가 활동명" value="' +
        esc((D().meInfo && D().meInfo().company) || '') + '"></label>' +
        '<label>담당자 <input type="text" id="pqPerson" placeholder="예) 김○○ 변호사" value="' +
        esc((D().meInfo && D().meInfo().name) || '') + '"></label></div>';
      body += '<label>가능 지역 (여러 개) <span class="pw-hint">전국이면 전국만 선택하세요</span></label>' +
        '<div class="pq-types pw-regions">' + (D().regions || []).map(function (r) {
          return '<label class="pq-t"><input type="checkbox" value="' + esc(r) + '"' + (r === '서울' ? ' checked' : '') + '> ' + esc(r) + '</label>';
        }).join('') + '</div>';
      body += '<div class="pw-f2"><label>규모 하한 (억원) <input type="number" id="pqMin" min="0" step="1" placeholder="예) 50"></label>' +
        '<label>규모 상한 (억원) <input type="number" id="pqMax" min="0" step="1" placeholder="예) 2000"></label></div>';
      body += '<div class="pw-f2"><label>자격·경력 <input type="text" id="pqCareers" placeholder="예) 감정평가사 15년 · 물류센터 120건"></label>' +
        '<label>보수 기준 <input type="text" id="pqFee" placeholder="예) 성공보수 1.0% · 착수금 별도"></label></div>';
    }
    body += '<label>상세 조건·요청 사항 <textarea id="pqNote" rows="3" placeholder="' +
      (isDemand ? '예) LTV 60% 기준 대출 가능액과 금리 조건, 3개월 내 실행' : '예) 수도권 오피스·물류 매각 주관, 외국인 투자자 접근 가능') + '"></textarea></label>';
    body += '<label class="pw-contact-in">연락처 — <span class="pw-hint">연결 성립 후에만 상대에게 표시됩니다(목록·공개 화면 비노출)</span>' +
      '<div class="pw-f3"><input type="text" id="pqCName" placeholder="담당자 이름" value="' + esc((D().meInfo && D().meInfo().name) || '') + '">' +
      '<input type="text" id="pqCPhone" placeholder="전화 010-0000-0000">' +
      '<input type="text" id="pqCEmail" placeholder="이메일"></div></label>';
    body += '</div>';
    body += '<div class="pq-actions">' +
      '<button type="button" class="sh-btn primary" data-pq="save">💾 ' + (isDemand ? '요청' : '제공') + ' 등록</button>' +
      '<button type="button" class="sh-btn" data-pq="copy">📋 요청서 복사</button>' +
      '<button type="button" class="sh-btn" data-pq="close">닫기</button></div>';
    body += '<p class="pq-foot">등록하면 같은 축의 반대편 글과 서비스·지역·규모를 자동으로 맞춰 봅니다. ' +
      '연락처는 매칭 상세에서 <b>연결 요청 → 상대 수락(성립)</b> 뒤에만 열립니다.</p>';
    openModal(c.icon + ' ' + c.label + ' — ' + (isDemand ? '요청' : '제공') + ' 등록', body);
    var m = $('#dbModal');
    if (m) m.setAttribute('data-asset', PM.assetId || '');
  }

  function pmCollect() {
    var d = D();
    var cat = PM.cat;
    var isDemand = PM.side === 'demand';
    var title = ($('#pqTitle') && $('#pqTitle').value || '').trim();
    var items = $$('#dbModal .pq-types input:checked').filter(function (x) {
      return !x.closest('.pw-regions');
    }).map(function (x) { return x.value; });
    var note = ($('#pqNote') && $('#pqNote').value || '').trim();
    var contact = {
      name: ($('#pqCName') && $('#pqCName').value || '').trim(),
      phone: ($('#pqCPhone') && $('#pqCPhone').value || '').trim(),
      email: ($('#pqCEmail') && $('#pqCEmail').value || '').trim()
    };
    if (!items.length) { toast('서비스를 하나 이상 고르세요.', true); return null; }
    var rec = {
      at: new Date().toISOString(), side: PM.side, cat: cat, title: title,
      services: items, note: note, contact: contact,
      owner: d.meKey(), ownerName: (d.meInfo && d.meInfo().name) || ''
    };
    if (isDemand) {
      rec.region = ($('#pqRegion') && $('#pqRegion').value) || '';
      rec.sector = ($('#pqSector') && $('#pqSector').value) || '';
      rec.scale = ($('#pqScale') && $('#pqScale').value) || null;
      rec.timing = ($('#pqTiming') && $('#pqTiming').value) || '';
      rec.assetId = PM.assetId || (PM.asset && PM.asset.id) || '';
      rec.assetName = (PM.asset && PM.asset.name) || '';
      if (!rec.title) rec.title = rec.assetName || (catOf(cat) || {}).label || '파트너 요청';
    } else {
      rec.org = ($('#pqOrg') && $('#pqOrg').value || '').trim();
      rec.person = ($('#pqPerson') && $('#pqPerson').value || '').trim();
      rec.regions = $$('#dbModal .pw-regions input:checked').map(function (x) { return x.value; });
      rec.scaleMin = ($('#pqMin') && $('#pqMin').value) || null;
      rec.scaleMax = ($('#pqMax') && $('#pqMax').value) || null;
      rec.careers = ($('#pqCareers') && $('#pqCareers').value || '').trim();
      rec.fee = ($('#pqFee') && $('#pqFee').value || '').trim();
      if (!rec.title) rec.title = rec.org || rec.person || '제공';
    }
    return rec;
  }

  function requestText(p) {
    var d = D();
    var dem = p.demand, sup = p.supply;
    var lines = ['[딜브릿지 파트너 매칭 — 자동 매칭 ' + p.score + '점]',
      '축: ' + ((catOf(dem.cat) || {}).label || dem.cat),
      '요청: ' + (dem.title || '') + ' · ' + svcLabels(dem.cat, dem.services).join(', '),
      '조건: ' + [dem.region, sectorLabel(dem.sector), dem.scale != null ? money(dem.scale) : '', dem.timing].filter(Boolean).join(' · '),
      '제공: ' + (sup.org || sup.person || '') + ' · ' + svcLabels(sup.cat, sup.services).join(', '),
      '제공 조건: ' + [(sup.regions || []).join('·'), sup.scaleMin != null || sup.scaleMax != null ? (sup.scaleMin || 0) + '~' + (sup.scaleMax || '∞') + '억' : '', sup.fee].filter(Boolean).join(' · '),
      '요청일: ' + new Date().toISOString().slice(0, 10)];
    return lines.join('\n');
  }

  function action(kind) {
    var d = D();
    if (!d) return;
    if (kind === 'close') { closeModal(); return; }
    if (!PM.cat) return;
    if (kind === 'copy') {
      var rec0 = null;
      var items = $$('#dbModal .pq-types input:checked').filter(function (x) { return !x.closest('.pw-regions'); }).map(function (x) { return x.value; });
      var c = catOf(PM.cat) || {};
      var txt = '[딜브릿지 파트너 매칭 ' + (PM.side === 'supply' ? '제공' : '요청') + ']\n축: ' + (c.label || PM.cat) +
        '\n서비스: ' + svcLabels(PM.cat, items).join(', ') + '\n' +
        (PM.asset ? '물건: ' + PM.asset.name + ' (' + PM.asset.id + ')\n' : '') +
        '요청일: ' + new Date().toISOString().slice(0, 10);
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast('요청서를 복사했습니다.'); });
      else toast('복사할 수 없습니다.', true);
      return;
    }
    if (kind !== 'save') return;
    var rec = pmCollect();
    if (!rec) return;
    d.store.addNeed(rec);
    closeModal();
    toast(rec.side === 'supply' ? '제공 글을 등록했습니다 — 자동 매칭을 다시 계산합니다.' : '요청을 등록했습니다 — 자동 매칭을 다시 계산합니다.');
    setCat(rec.cat);
  }

  /* ══════════════════ 3. 매칭·연결 상세 ══════════════════ */
  function findPair(id) {
    var arr = D().match.all();
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }

  function openPair(id) {
    var p = findPair(id);
    if (!p) { toast('매칭을 찾지 못했습니다. 새로고침 후 다시 시도하세요.', true); return; }
    var d = D(), c = catOf(p.demand.cat) || { label: p.demand.cat, icon: '🧩' };
    var iD = d.isMine(p.demand), iS = d.isMine(p.supply);
    var body = '<div class="pw-pair-head"><span class="pw-score lv-' + (p.level === '강' ? 'hi' : p.level === '보통' ? 'mid' : 'lo') + '"><b>' + p.score + '</b><small>점</small></span>' +
      '<div><b>' + esc(c.icon + ' ' + c.label) + ' · ' + esc(p.level) + ' 매칭</b>' +
      '<span class="pw-hint">' + (iD || iS ? '내 글 기준' : '내 글이 아닌 매칭') + ' · 기준 ' + esc(String(p.demand.at || '').slice(0, 10)) + '</span></div></div>';
    body += '<div class="pw-two">' +
      '<div class="pw-box"><h4>🙋 요청 (수요자)</h4>' +
      '<b>' + esc(p.demand.title || '요청') + '</b>' +
      '<span>' + esc(svcLabels(p.demand.cat, p.demand.services).join(' · ')) + '</span>' +
      '<span>' + esc([p.demand.region, sectorLabel(p.demand.sector), p.demand.scale != null ? money(p.demand.scale) : '', p.demand.timing].filter(Boolean).join(' · ')) + '</span>' +
      (p.demand.note ? '<p>' + esc(p.demand.note) + '</p>' : '') + '</div>' +
      '<div class="pw-box"><h4>🛠 제공 (공급자)</h4>' +
      '<b>' + esc(p.supply.org || p.supply.person || '개인 전문가') + '</b>' +
      '<span>' + esc(svcLabels(p.supply.cat, p.supply.services).join(' · ')) + '</span>' +
      '<span>' + esc([(p.supply.regions || []).join('·'), (p.supply.scaleMin != null || p.supply.scaleMax != null) ? (p.supply.scaleMin || 0) + '~' + (p.supply.scaleMax || '∞') + '억' : '', p.supply.fee].filter(Boolean).join(' · ')) + '</span>' +
      (p.supply.careers ? '<span class="pw-hint">' + esc(p.supply.careers) + '</span>' : '') +
      (p.supply.note ? '<p>' + esc(p.supply.note) + '</p>' : '') + '</div></div>';

    body += '<h4 class="sh-h3">점수 내역</h4><div class="pw-score-tbl">' +
      scoreRow('서비스 겹침', p.parts.service.score, 40, p.parts.service.label) +
      scoreRow('지역', p.parts.region.score, 25, p.parts.region.label) +
      scoreRow('규모', p.parts.scale.score, 20, p.parts.scale.label) +
      scoreRow('검증·실적', p.parts.extra.score, 15, p.parts.extra.label) + '</div>';

    body += '<div class="pw-conn">';
    if (p.status === '성립') {
      body += '<div class="pw-ok">✅ 연결 성립 — 아래 연락처는 두 당사자에게만 표시됩니다.</div>';
      var otherNeed = iD && !iS ? p.supply : (iS && !iD ? p.demand : p.supply);
      var ct = d.privacy.contactOf(otherNeed);
      body += ct ? '<div class="pw-contact-card">' + contactCard_(ct, otherNeed.org) + '</div>'
        : '<div class="pw-contact-card"><b>등록된 연락처가 없습니다</b><span>담당자가 배정되면 회신합니다.</span></div>';
    } else if (p.status === '요청') {
      body += '<div class="pw-wait">⏳ 연결 요청을 보냈습니다 — 상대가 수락하면 연락처가 열립니다. (요청: ' + esc(String((p.conn && p.conn.at) || '').slice(0, 10)) + ')</div>';
      if (incomingPairs([p], d).length) {
        body += '<button type="button" class="sh-btn primary" data-pw-accept="' + esc(p.id) + '">✅ 수락 (연락처 열기)</button> ' +
          '<button type="button" class="sh-btn" data-pw-decline="' + esc(p.id) + '">거절</button>';
      }
    } else if (p.status === '거절') {
      body += '<div class="pw-wait">거절된 연결입니다.</div>';
    } else {
      body += '<div class="pw-wait">🔗 아직 연결 전입니다 — <b>연결 요청</b>을 보내면 상대가 수락할 때 연락처가 열립니다.</div>' +
        '<button type="button" class="sh-btn primary" data-pw-ask="' + esc(p.id) + '">🔗 연결 요청</button>';
    }
    body += '</div>';
    body += '<div class="pq-actions">' +
      '<button type="button" class="sh-btn" data-pw-copy-pair="' + esc(p.id) + '">📋 의뢰서 복사</button>' +
      ((p.demand.cat === 'advisory' || p.demand.cat === 'legal') ? '<button type="button" class="sh-btn" data-pw-rfp="' + esc(p.id) + '">📑 RFP로 보내기</button>' : '') +
      '<button type="button" class="sh-btn" data-pq="close">닫기</button></div>';
    body += '<p class="pq-foot">연락처·개인정보는 목록과 공개 화면에 나오지 않습니다. 상대가 등록한 정보만, 연결 성립 후에만 표시됩니다.</p>';
    openModal('🤝 자동 매칭 상세 — ' + p.score + '점', body);
  }
  function scoreRow(label, got, max, detail) {
    var pct = Math.round((got / max) * 100);
    return '<div class="pw-sc"><span class="pw-sc-k">' + esc(label) + '</span>' +
      '<span class="pw-sc-bar"><i style="width:' + pct + '%"></i></span>' +
      '<span class="pw-sc-v">' + got + '/' + max + '</span>' +
      '<span class="pw-sc-d">' + esc(detail || '') + '</span></div>';
  }

  function ask(id) {
    var p = findPair(id);
    if (!p) return;
    D().store.setConn(p.demand.id, p.supply.id, '요청', D().meKey());
    toast('연결 요청을 보냈습니다 — 상대 수락 시 연락처가 열립니다.');
    closeModal();
    rerender();
  }
  function accept(id) {
    var p = findPair(id);
    if (!p) return;
    D().store.setConn(p.demand.id, p.supply.id, '성립', D().meKey());
    toast('연결 성립 — 이제 연락처를 볼 수 있습니다.');
    closeModal();
    rerender();
    openPair(id);
  }
  function decline(id) {
    var p = findPair(id);
    if (!p) return;
    D().store.setConn(p.demand.id, p.supply.id, '거절', D().meKey());
    toast('연결 요청을 거절했습니다.');
    closeModal();
    rerender();
  }

  /* 🔒 2026-12-15 — 외부 회원(내부 제외)에게는 연결된 상대의 이름·전화·이메일도 코드로.
     연결은 플랫폼(관리자)이 중간에서 잡아 줍니다. */
  function ctRaw_() {
    try { return !!(window.DealBridgeContact && window.DealBridgeContact.canSeeRaw && window.DealBridgeContact.canSeeRaw()); } catch (e) { return true; }
  }
  function ctCode_(kind, fn, v) {
    var C = window.DealBridgeContact;
    if (!v) return '';
    if (!C || ctRaw_()) return v;
    try { return C[fn](v, kind); } catch (e) { return v; }
  }
  function contactCard_(ct, orgFallback) {
    if (!ctRaw_()) {
      return '<b>' + esc((ct.name ? '담당자' : '') || orgFallback || '담당자') + '</b>' +
        (ct.phone ? '<span>📞 ' + esc(ctCode_('P', 'phone', ct.phone)) + '</span>' : '') +
        (ct.email ? '<span>✉️ ' + esc(ctCode_('P', 'email', ct.email)) + '</span>' : '') +
        '<span class="pq-foot">연결은 담당자(플랫폼)가 직접 잡아 드립니다 — 위 코드를 알려 주시면 연결해 드립니다.</span>';
    }
    return '<b>' + esc(ct.name || orgFallback || '담당자') + '</b>' +
      (ct.phone ? '<a href="tel:' + esc(ct.phone) + '">📞 ' + esc(ct.phone) + '</a>' : '') +
      (ct.email ? '<a href="mailto:' + esc(ct.email) + '">✉️ ' + esc(ct.email) + '</a>' : '');
  }
  function openContact(id) {
    var p = findPair(id);
    if (!p) return;
    var d = D();
    if (!d.privacy.canSeeContact(p.demand.id, p.supply.id)) { toast('연결이 성립된 뒤에만 연락처를 볼 수 있습니다.', true); return; }
    var iD = d.isMine(p.demand), iS = d.isMine(p.supply);
    var other = iD && !iS ? p.supply : p.demand;
    var ct = d.privacy.contactOf(other);
    if (d.store.logContact) { try { d.store.logContact(other.id, '연결처 열람 · ' + p.id); } catch (eL) { /* noop */ } }
    var body = '<div class="pw-ok">✅ 연결 성립된 상대입니다.</div>' +
      '<div class="pw-contact-card">' + (ct ? contactCard_(ct, other.org || other.person) : '<b>' + esc(other.org || other.person || '담당자') + '</b><span>등록된 연락처가 없습니다 — 담당자가 배정되면 회신합니다.</span>') + '</div>' +
      '<p class="pq-foot">이 연락처는 연결이 성립한 두 당사자에게만 표시됩니다. 외부 공개 화면에는 나오지 않습니다.</p>' +
      '<div class="pq-actions"><button type="button" class="sh-btn" data-pw-copy-pair="' + esc(id) + '">📋 의뢰서 복사</button>' +
      '<button type="button" class="sh-btn" data-pq="close">닫기</button></div>';
    openModal('📞 연결처 — ' + (other.org || other.person || '상대'), body);
  }

  function rfp(id) {
    var p = findPair(id);
    if (!p) return;
    var s = SH();
    var assetId = p.demand.assetId || '';
    if (assetId && s.rfpForAsset) { s.rfpForAsset(assetId); return; }
    closeModal();
    if (s.go) s.go('advise');
    toast('자문사 딜룸으로 이동했습니다 — 물건을 고르면 RFP 발주로 이어집니다.');
  }

  function copyPair(id) {
    var p = findPair(id);
    if (!p) return;
    var txt = requestText(p);
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast('매칭 의뢰서를 복사했습니다.'); });
    else toast('복사할 수 없습니다.', true);
  }

  function openNeed(id) {
    var d = D(), n = d.store.getNeed(id);
    if (!n) return;
    var c = catOf(n.cat) || { label: n.cat, icon: '🧩' };
    var mine = d.isMine(n);
    var pairs = d.match.forNeed(id);
    var body = '<div class="pw-two"><div class="pw-box"><h4>' + (n.side === 'demand' ? '🙋 요청' : '🛠 제공') + ' · ' + esc(c.icon + ' ' + c.label) + '</h4>' +
      '<b>' + esc(n.title || '') + '</b>' +
      '<span>' + esc(svcLabels(n.cat, n.services).join(' · ')) + '</span>' +
      '<span>' + esc([n.side === 'demand' ? n.region : (n.regions || []).join('·'),
        n.side === 'demand' ? sectorLabel(n.sector) : '', n.scale != null ? money(n.scale) : '',
        (n.scaleMin != null || n.scaleMax != null) ? (n.scaleMin || 0) + '~' + (n.scaleMax || '∞') + '억' : '',
        n.timing, n.careers, n.fee].filter(Boolean).join(' · ')) + '</span>' +
      (n.note ? '<p>' + esc(n.note) + '</p>' : '') +
      '<span class="pw-hint">등록 ' + esc(String(n.at || '').slice(0, 10)) + (mine ? ' · 내 글' : '') + '</span></div>' +
      '<div class="pw-box"><h4>연락처</h4>' +
      (mine ? '<span>' + esc((n.contact && n.contact.name) || '미기재') + (n.contact && n.contact.phone ? ' · ' + esc(n.contact.phone) : '') + '</span>' +
        '<p class="pw-hint">내 글의 연락처는 상대가 연결을 수락한 뒤에만 상대에게 표시됩니다.</p>'
        : '<span class="pw-hint">상대방 연락처는 목록·공개 화면에 표시되지 않습니다. 연결 성립 후 확인할 수 있습니다.</span>') +
      '</div></div>';
    body += '<h3 class="sh-h3">자동 매칭 <span class="sh-h3s">' + cnt(pairs.length) + '쌍</span></h3>';
    body += pairs.length ? '<div class="sh-list">' + pairs.map(pairRow).join('') + '</div>'
      : emptyBox('조건이 맞는 반대편 글이 아직 없습니다.');
    if (mine) body += '<div class="pq-actions"><button type="button" class="sh-btn" data-pw-del="' + esc(n.id) + '">🗑 내 글 삭제</button>' +
      '<button type="button" class="sh-btn" data-pq="close">닫기</button></div>';
    else body += '<div class="pq-actions"><button type="button" class="sh-btn" data-pq="close">닫기</button></div>';
    openModal('📄 ' + (n.title || '파트너 글'), body);
  }

  function delNeed(id) {
    if (!window.confirm('이 글을 삭제할까요? 연결 기록은 남습니다.')) return;
    D().store.removeNeed(id);
    closeModal();
    toast('삭제했습니다.');
    rerender();
  }

  function openHotel() {
    var d = D();
    var ops = d.hotelOperators || [];
    var body = '<div class="ph-tblwrap"><table class="ph-tbl"><thead><tr><th>운영사</th><th>대표 브랜드</th><th>운영 방식</th><th>특징 · 국내 접점</th><th>수수료 구조</th></tr></thead><tbody>';
    var lastG = '';
    ops.forEach(function (o) {
      if (o.g !== lastG) { lastG = o.g; body += '<tr class="ph-grp"><td colspan="5">' + (o.g === '글로벌' ? '🌐 글로벌 체인' : '🇰🇷 국내 사업자') + '</td></tr>'; }
      body += '<tr><td class="ph-op"><b>' + esc(o.name) + '</b>' + (o.en ? '<span class="ph-op-en">' + esc(o.en) + '</span>' : '') +
        (o.src ? '<span class="ph-src">근거: ' + esc(o.src) + '</span>' : '') + '</td>' +
        '<td>' + esc(o.brands || '') + '</td><td>' + esc(o.model || '') + '</td><td>' + esc(o.note || '') + '</td><td>' + esc(o.fee || '') + '</td></tr>';
    });
    body += '</tbody></table></div><p class="sh-sub2">공개 자료로 확인된 수치만 적었습니다. 운영수수료·로열티는 계약 비밀이라 개별 계약에서 확인합니다.</p>' +
      '<div class="pq-actions"><button type="button" class="sh-btn" data-pq="close">닫기</button></div>';
    openModal('🏨 호텔 운영사 참고표 — ' + ops.length + '곳', body);
  }

  /* ══════════════════ 4. 이벤트 ══════════════════ */
  function bind() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;

      var nb = t.closest('[data-pw-new]');
      if (nb) { openWizard('', '', nb.getAttribute('data-pw-new')); return; }
      var sb = t.closest('[data-pw-side]');
      if (sb) { PM.side = sb.getAttribute('data-pw-side') === 'supply' ? 'supply' : 'demand'; renderWizard(); return; }
      var cb = t.closest('[data-pw-cat]');
      if (cb) { setCat(cb.getAttribute('data-pw-cat')); return; }
      var bb = t.closest('[data-pw-back]');
      if (bb) { setCat(''); return; }
      var rf = t.closest('[data-pw-refresh]');
      if (rf) {
        var n0 = D().match.all().length;
        toast('자동 매칭 ' + cnt(n0) + '쌍 — 조건이 바뀌면 다시 계산됩니다.');
        rerender();
        return;
      }
      var op = t.closest('[data-pw-open]');
      if (op) { openPair(op.getAttribute('data-pw-open')); return; }
      var nd = t.closest('[data-pw-need]');
      if (nd) { openNeed(nd.getAttribute('data-pw-need')); return; }
      var ak = t.closest('[data-pw-ask]');
      if (ak) { ask(ak.getAttribute('data-pw-ask')); return; }
      var ac = t.closest('[data-pw-accept]');
      if (ac) { accept(ac.getAttribute('data-pw-accept')); return; }
      var dc = t.closest('[data-pw-decline]');
      if (dc) { decline(dc.getAttribute('data-pw-decline')); return; }
      var ct = t.closest('[data-pw-contact]');
      if (ct) { openContact(ct.getAttribute('data-pw-contact')); return; }
      var rp = t.closest('[data-pw-rfp]');
      if (rp) { rfp(rp.getAttribute('data-pw-rfp')); return; }
      var cp = t.closest('[data-pw-copy-pair]');
      if (cp) { copyPair(cp.getAttribute('data-pw-copy-pair')); return; }
      var dl = t.closest('[data-pw-del]');
      if (dl) { delNeed(dl.getAttribute('data-pw-del')); return; }
      var ht = t.closest('[data-pw-hotel]');
      if (ht) { openHotel(); return; }
      var gv = t.closest('[data-pw-go]');
      if (gv) { closeModal(); if (SH().go) SH().go(gv.getAttribute('data-pw-go')); return; }

      /* 파트너 플레이어 추가·수정·삭제 (관리자) */
      var padd = t.closest('[data-pw-padd]');
      if (padd) { openPlayerForm(padd.getAttribute('data-pw-padd') || '', ''); return; }
      var pedit = t.closest('[data-pw-pedit]');
      if (pedit) { openPlayerForm(pedit.getAttribute('data-pw-pcat') || '', pedit.getAttribute('data-pw-pedit') || ''); return; }
      var pdel = t.closest('[data-pw-pdel]');
      if (pdel) { confirmDelPlayer(pdel.getAttribute('data-pw-pdel') || '', pdel.getAttribute('data-pw-pcat') || ''); return; }
      var pdelok = t.closest('[data-pw-pdelok]');
      if (pdelok) {
        if (!isAdminUser()) { toast('관리자만 삭제할 수 있습니다.', true); return; }
        if (D().players) D().players.remove(pdelok.getAttribute('data-pw-pdelok') || '');
        closeModal(); toast('플레이어를 삭제했습니다.'); rerender(); return;
      }
      var psave = t.closest('[data-pw-psave]');
      if (psave) { savePlayerForm(); return; }

      /* 모달 안 — 축 선택 */
      var pmc = t.closest('#dbModal [data-pmcat]');
      if (pmc) { PM.cat = pmc.getAttribute('data-pmcat') || ''; renderWizard(); return; }
      var pq = t.closest('#dbModal [data-pq]');
      if (pq) { action(pq.getAttribute('data-pq')); return; }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();

  window.NAI_PARTNER_UI = {
    view: view,
    open: function (assetId, cat) { openWizard(assetId, cat, 'demand'); },
    openSupply: function (cat) { openWizard('', cat, 'supply'); },
    action: action,
    /* 테스트·딥링크용 */
    state: PM,
    pair: findPair
  };
})();
