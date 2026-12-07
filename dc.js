/* =========================================================================
   딜브릿지 — dc.js  (⚡ DC 스크리닝 탭 · 물건 지도 DC·수전 레이어, 2026-12-02)
   -------------------------------------------------------------------------
   데이터 : dc_data.js (window.NAI_DC_META / window.NAI_DC_RECORDS, 913건)
            · 기존DC 44 · 후보지 19(인허가 15 · 거래 3 · 국공유지·공공후보지 11 · 민간공매 4 중 중복 정리) · 변전소 736
   화면   : (1) ⚡ DC 스크리닝 탭 — 필터·검색·정렬 표 + 상세 패널 + 지도 연동
            (2) 물건 지도 우측 상단 레이어 토글 — 기존DC / 후보지 / 변전소(154·345·765kV)
   표기   : slack_mw 옆에 항상 '기준일 2026-11-23 · 분산전원 연계 공시값' 툴팁 (수전 확정 용량 아님)
            capacity_mw null → '미확인' 배지 (0=여유 없음과 구분) · difficulty → '사전 판정' 배지
            coord_precision '근사 좌표' → 지도에 점선·반투명 마커
   원칙   : 특정 파트너명·개인 식별 정보 없이 공개 자료 기준의 중립 데이터로만 표기(블라인드 운영)
   ========================================================================= */
(function () {
  'use strict';

  var META = window.NAI_DC_META || {};
  var ALL = window.NAI_DC_RECORDS || [];
  if (!ALL.length) return;

  var SITES = ALL.filter(function (r) { return r.type !== '변전소'; });
  var SUBS = ALL.filter(function (r) { return r.type === '변전소'; });

  var SLACK_ASOF = META.slack_asof || '2026-11-23';
  var SLACK_TIP = '기준일 ' + SLACK_ASOF + ' · 분산전원 연계 공시값(발전 연계 기준). 수전 확정 용량이 아닙니다 — 실제 확정은 한전ON 접속가능용량 조회·전기사용신청으로만 가능.';
  var CAP_TIP = '수전 용량이 공개 자료에 없습니다(null) — 0(여유 없음)과 다릅니다.';
  var DIFF_TIP = '사전 판정 — 현장·인허가 실사 전 스크리닝 단계의 판정입니다.';

  var TYPE_ORDER = ['기존DC', '인허가', '거래', '국공유지·공공후보지', '민간공매·유휴부지'];
  var TYPE_LABEL = {
    '기존DC': '기존 DC',
    '인허가': '인허가',
    '거래': '거래',
    '국공유지·공공후보지': '국공유지·공공',
    '민간공매·유휴부지': '민간공매·유휴',
    '변전소': '변전소'
  };
  var TYPE_CLS = {
    '기존DC': 't-base', '인허가': 't-permit', '거래': 't-deal',
    '국공유지·공공후보지': 't-public', '민간공매·유휴부지': 't-private', '변전소': 't-sub'
  };

  /* ───────────────────────────── 유틸 ───────────────────────────── */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function fmt(v, d) {
    if (!isNum(v)) return '';
    return v.toLocaleString('ko-KR', { maximumFractionDigits: d == null ? 1 : d, minimumFractionDigits: 0 });
  }
  function typeCls(t) { return TYPE_CLS[t] || 't-sub'; }
  function typeLabel(t) { return TYPE_LABEL[t] || t || '-'; }
  function isApprox(r) { return String(r.coord_precision || '').indexOf('근사') >= 0; }
  function typeBadge(t) {
    return '<span class="dcs-badge ' + typeCls(t) + '">' + esc(typeLabel(t)) + '</span>';
  }
  /* 거래·진행 구분 (2026-12-08) — 거래·우협·매각·개발 진행 중인 건을 후보지와 눈으로 나눠 보이게 */
  function dealBadge(r) {
    var st = String((r && r.deal_status) || '').trim();
    if (!st) return '';
    var cls = (st.indexOf('완료') >= 0) ? 'dcs-deal done' : 'dcs-deal on';
    return ' <span class="' + cls + '" title="거래·진행 상태 — 물건 목록(섹터 물건정보·딜현황)에도 함께 나옵니다">' + esc(st) + '</span>';
  }
  function infoTip(text) { return '<span class="dcs-i" title="' + esc(text) + '">i</span>'; }
  function capBadge() { return '<span class="dcs-badge warn" title="' + esc(CAP_TIP) + '">미확인</span>'; }
  function diffBadge(d) {
    if (!d) return '<span class="dcs-dim">-</span>';
    var cls = d.indexOf('상') === 0 ? 'diff-high' : (d.indexOf('하') === 0 ? 'diff-low' : 'diff-mid');
    return '<span class="dcs-badge ' + cls + '" title="' + esc(DIFF_TIP) + '">' + esc(d) + '</span>' +
      '<div style="margin-top:2px"><span class="dcs-badge soft" title="' + esc(DIFF_TIP) + '">사전 판정</span></div>';
  }
  function slackCell(v) {
    if (v == null) return '<span class="dcs-badge gray" title="' + esc('기준일 ' + SLACK_ASOF + ' · 분산전원 연계 공시값이 공시되지 않은 변전소입니다.') + '">미공시</span>' + infoTip(SLACK_TIP);
    if (v === 0) return '<span class="dcs-badge zero" title="' + esc('공시 여유 0MW — 이 변전소 기준 신규 수전 여유가 없습니다(2026-11-23 공시).') + '">0 · 여유 없음</span>' + infoTip(SLACK_TIP);
    return '<b>' + fmt(v, 1) + '</b><span class="dcs-dim">MW</span>' + infoTip(SLACK_TIP);
  }
  function kvBadge(kv) {
    if (kv == null) return '<span class="dcs-dim">-</span>';
    var cls = kv === 765 ? 'zero' : (kv === 345 ? 'warn' : 'soft');
    return '<span class="dcs-badge ' + cls + '"><span class="dcs-kvn">' + esc(kv) + '</span>kV</span>';
  }
  function areaCell(r) {
    var t = isNum(r.site_area_m2) ? fmt(r.site_area_m2, 0) + '㎡' : (r.area_note ? '' : '');
    if (!t) return r.area_note ? '<span class="dcs-dim" title="' + esc(r.area_note) + '">' + esc(String(r.area_note).slice(0, 18)) + '</span>' : '<span class="dcs-dim">-</span>';
    return t + (r.area_note ? infoTip(r.area_note) : '');
  }
  function clip(s, n) {
    s = String(s == null ? '' : s);
    if (!s) return '<span class="dcs-dim">-</span>';
    var short = s.length > n ? s.slice(0, n) + '…' : s;
    return '<span class="dcs-clip" title="' + esc(s) + '">' + esc(short) + '</span>';
  }
  function store(k, v) {
    try {
      if (v === undefined) { var x = localStorage.getItem(k); return x ? JSON.parse(x) : null; }
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { /* noop */ }
    return null;
  }

  /* ─────────────────────── ⚡ DC 스크리닝 탭 ─────────────────────── */
  var S = {
    tab: 'sites',          // sites | subs
    q: '',
    type: 'ALL',
    sido: 'ALL',
    diff: 'ALL',
    cap: 'ALL',            // ALL | known | unknown
    slack: 'ALL',          // ALL | yes | zero | none
    kv: 'ALL',
    sort: { key: 'type', dir: 1 },
    ssort: { key: 'slack', dir: -1 },
    group: true,
    sel: null,
    built: false
  };

  function sidos(list) {
    var m = {};
    list.forEach(function (r) { if (r.sido) m[r.sido] = 1; });
    return Object.keys(m).sort();
  }

  function buildView() {
    var host = $('#dcView');
    if (!host || S.built) return;
    S.built = true;
    var cnt = META.counts || {};
    var nSites = SITES.length, nSubs = SUBS.length;

    host.innerHTML =
      '<div class="dcs-shell">' +
        '<div class="dcs-top">' +
          '<div class="dcs-title">' +
            '<h2>⚡ DC 스크리닝 — 전국 데이터센터 수전·후보지</h2>' +
            '<p>공개 자료 기준 <b>' + ALL.length + '건</b> · DC·후보지 <b>' + nSites + '</b> (기존DC ' + (cnt['기존DC'] || 0) +
              ' · 인허가 ' + (cnt['인허가'] || 0) + ' · 거래 ' + (cnt['거래'] || 0) + ' · 국공유지·공공 ' + (cnt['국공유지·공공후보지'] || 0) +
              ' · 민간공매·유휴 ' + (cnt['민간공매·유휴부지'] || 0) + ') · 변전소 <b>' + nSubs + '</b> (154/345/765kV) · 기준일 ' + SLACK_ASOF + '</p>' +
          '</div>' +
          '<div class="dcs-top-actions">' +
            '<button type="button" class="dcs-btn" id="dcBtnSector" title="데이터센터 섹터의 물건 목록(매각중·진행 예정·임대중)을 엽니다">📋 물건 목록에서 보기</button>' +
            '<button type="button" class="dcs-btn" id="dcBtnMapLayer" title="물건 지도에 DC·후보지·변전소 레이어를 켜고 지도 탭으로 이동">🗺️ 지도 레이어 켜기</button>' +
            '<button type="button" class="dcs-btn" id="dcBtnCsv" title="현재 필터 결과를 CSV로 내려받기">📥 CSV</button>' +
          '</div>' +
        '</div>' +

        '<div class="dcs-notes">' +
          '<b>읽는 법</b>' +
          '<ul>' +
            '<li>변전소 여유(<b>slack_mw</b>)는 <b>기준일 ' + SLACK_ASOF + ' · 분산전원 연계 공시값</b>입니다. <b>발전 연계 공시값이며 수전(부하) 확정 용량이 아닙니다.</b> 실제 확정은 한전ON 접속가능용량 조회·전기사용신청으로만 가능합니다.</li>' +
            '<li><b>수전 미확인</b> = 공개 자료에 수전 용량이 없는 건(null)이며, <b>0(여유 없음)</b>과 다릅니다. 여유 0MW는 변전소 공시값 기준입니다.</li>' +
            '<li><b>난이도</b>는 현장·인허가 실사 전 <b>사전 판정</b>입니다. <b>345kV 여유</b>는 관할 변전소가 여러 곳이면 <b>합계</b>입니다.</li>' +
            '<li><b>근사 좌표</b> 건은 지도에서 점선·반투명 마커로 표시됩니다. 특정 파트너명 없이 공개 자료 기준으로만 정리한 중립 데이터입니다.</li>' +
            '<li><b>거래·진행</b> 건은 명칭 옆에 <b>거래진행중·거래완료</b> 배지로 표시합니다. 이 건들은 물건 목록(<b>정렬: 섹터 물건정보 › 데이터센터</b>, <b>딜현황 › 거래·개발 진행중</b>)에도 함께 나옵니다 — 후보지 목록에 없는 딜은 물건(딜) 목록에서 봅니다.</li>' +
          '</ul>' +
        '</div>' +

        '<div class="dcs-filters">' +
          '<div class="dcs-frow">' +
            '<span class="dcs-search"><span class="dcs-sico">⌕</span>' +
              '<input id="dcSearch" type="search" autocomplete="off" placeholder="명칭 · 주소 · 변전소 · 비고 · 운영주체 검색">' +
              '<button type="button" class="dcs-sclear hidden" id="dcSearchClear" aria-label="검색어 지우기">×</button></span>' +
            '<button type="button" class="dcs-chip is-on" data-dctab="sites">DC·후보지<span class="dcs-n">' + nSites + '</span></button>' +
            '<button type="button" class="dcs-chip" data-dctab="subs">변전소<span class="dcs-n">' + nSubs + '</span></button>' +
            '<span class="dcs-count" id="dcCount"></span>' +
          '</div>' +
          '<div class="dcs-frow" id="dcSiteFilters">' +
            '<div id="dcTypeChips" class="dcs-frow" style="gap:6px"></div>' +
            '<select class="dcs-select" id="dcSido" aria-label="시도"></select>' +
            '<select class="dcs-select" id="dcDiff" aria-label="난이도(사전 판정)">' +
              '<option value="ALL">난이도 전체</option><option value="하">하</option><option value="중">중</option><option value="상">상</option>' +
            '</select>' +
            '<select class="dcs-select" id="dcCap" aria-label="수전 용량">' +
              '<option value="ALL">수전 전체</option><option value="known">수전 확인</option><option value="unknown">수전 미확인</option>' +
            '</select>' +
            '<select class="dcs-select" id="dcSlack" aria-label="변전소 여유">' +
              '<option value="ALL">여유 전체</option><option value="yes">여유 있음</option><option value="zero">여유 0</option><option value="none">미공시</option>' +
            '</select>' +
            '<select class="dcs-select" id="dcKv" aria-label="변전소 전압">' +
              '<option value="ALL">전압 전체</option><option value="154">154kV</option><option value="345">345kV</option><option value="765">765kV</option>' +
            '</select>' +
            '<button type="button" class="dcs-btn sm" id="dcReset">필터 초기화</button>' +
          '</div>' +
          '<div class="dcs-frow hidden" id="dcSubFilters">' +
            '<select class="dcs-select" id="dcSubSido" aria-label="변전소 시도"></select>' +
            '<select class="dcs-select" id="dcSubKv" aria-label="변전소 전압">' +
              '<option value="ALL">전압 전체</option><option value="154">154kV</option><option value="345">345kV</option><option value="765">765kV</option>' +
            '</select>' +
            '<select class="dcs-select" id="dcSubSlack" aria-label="변전소 여유">' +
              '<option value="ALL">여유 전체</option><option value="yes">여유 있음</option><option value="zero">여유 0</option><option value="none">미공시</option>' +
            '</select>' +
            '<label class="dcs-check"><input type="checkbox" id="dcSubSlackOnly"> 여유 공시된 곳만</label>' +
          '</div>' +
        '</div>' +

        '<div class="dcs-tablewrap" id="dcTableWrap"></div>' +
      '</div>' +
      '<aside class="dcs-detail hidden" id="dcDetail" aria-label="DC 스크리닝 상세"></aside>';

    /* 시도 셀렉트 */
    var sd = sidos(SITES), sd2 = sidos(SUBS);
    var o = '<option value="ALL">시도 전체</option>' + sd.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + '</option>'; }).join('');
    $('#dcSido').innerHTML = o;
    $('#dcSubSido').innerHTML = '<option value="ALL">시도 전체</option>' + sd2.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + '</option>'; }).join('');

    /* 유형 칩 */
    $('#dcTypeChips').innerHTML = '<button type="button" class="dcs-chip is-on" data-dctype="ALL">전체<span class="dcs-n">' + nSites + '</span></button>' +
      TYPE_ORDER.map(function (t) {
        var n = SITES.filter(function (r) { return r.type === t; }).length;
        return '<button type="button" class="dcs-chip" data-dctype="' + esc(t) + '">' + esc(typeLabel(t)) + '<span class="dcs-n">' + n + '</span></button>';
      }).join('');

    bindView();
    renderTable();
  }

  function bindView() {
    var host = $('#dcView');
    host.addEventListener('click', onViewClick);
    $('#dcSearch').addEventListener('input', function (e) {
      S.q = e.target.value.trim();
      var c = $('#dcSearchClear'); if (c) c.classList.toggle('hidden', !S.q);
      renderTable();
    });
    $('#dcSearchClear').addEventListener('click', function () {
      S.q = ''; $('#dcSearch').value = ''; this.classList.add('hidden'); renderTable();
    });
    $('#dcSido').addEventListener('change', function () { S.sido = this.value; renderTable(); });
    $('#dcDiff').addEventListener('change', function () { S.diff = this.value; renderTable(); });
    $('#dcCap').addEventListener('change', function () { S.cap = this.value; renderTable(); });
    $('#dcSlack').addEventListener('change', function () { S.slack = this.value; renderTable(); });
    $('#dcKv').addEventListener('change', function () { S.kv = this.value; renderTable(); });
    $('#dcReset').addEventListener('click', resetFilters);
    $('#dcSubSido').addEventListener('change', function () { S.sido = this.value; renderTable(); });
    $('#dcSubKv').addEventListener('change', function () { S.kv = this.value; renderTable(); });
    $('#dcSubSlack').addEventListener('change', function () { S.slack = this.value; renderTable(); });
    $('#dcSubSlackOnly').addEventListener('change', function () { S.slack = this.checked ? 'yes' : 'ALL'; $('#dcSubSlack').value = S.slack; renderTable(); });
    $('#dcBtnCsv').addEventListener('click', exportCsv);
    $('#dcBtnSector').addEventListener('click', function () {
      if (window.NAI_SHELL && window.NAI_SHELL.sectorList) { window.NAI_SHELL.sectorList('datacenter', 'progress'); return; }
      if (window.naiShowView) window.naiShowView('sectorlist');
    });
    $('#dcBtnMapLayer').addEventListener('click', function () {
      setLayer('sites', true); setLayer('subs', false);
      if (window.naiShowView) window.naiShowView('map');
      toast('물건 지도에 DC·후보지 레이어를 켰습니다. 변전소 레이어는 지도 우측 패널에서 켜세요.');
    });
    $('#dcDetail').addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('[data-dcclose]')) { closeDetail(); return; }
      var go = t.closest('[data-dcmap]');
      if (go) { goMap(byId(go.getAttribute('data-dcmap'))); return; }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeDetail();
    });
  }

  function resetFilters() {
    S.q = ''; S.type = 'ALL'; S.sido = 'ALL'; S.diff = 'ALL'; S.cap = 'ALL'; S.slack = 'ALL'; S.kv = 'ALL';
    var q = $('#dcSearch'); if (q) q.value = '';
    ['#dcSido', '#dcDiff', '#dcCap', '#dcSlack', '#dcKv', '#dcSubSido', '#dcSubKv', '#dcSubSlack'].forEach(function (sel) {
      var el = $(sel); if (el) el.value = 'ALL';
    });
    $$('#dcTypeChips .dcs-chip').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-dctype') === 'ALL'); });
    renderTable();
  }

  function onViewClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var tab = t.closest('[data-dctab]');
    if (tab) {
      S.tab = tab.getAttribute('data-dctab');
      $$('#dcView [data-dctab]').forEach(function (b) { b.classList.toggle('is-on', b === tab); });
      $('#dcSiteFilters').classList.toggle('hidden', S.tab !== 'sites');
      $('#dcSubFilters').classList.toggle('hidden', S.tab !== 'subs');
      S.sido = 'ALL'; S.kv = 'ALL'; S.slack = 'ALL';
      var s1 = $('#dcSido'), s2 = $('#dcSubSido'), s3 = $('#dcKv'), s4 = $('#dcSubKv'), s5 = $('#dcSlack'), s6 = $('#dcSubSlack');
      if (s1) s1.value = 'ALL'; if (s2) s2.value = 'ALL'; if (s3) s3.value = 'ALL'; if (s4) s4.value = 'ALL';
      if (s5) s5.value = 'ALL'; if (s6) s6.value = 'ALL';
      var chk = $('#dcSubSlackOnly'); if (chk) chk.checked = false;
      renderTable();
      return;
    }
    var chip = t.closest('[data-dctype]');
    if (chip) {
      S.type = chip.getAttribute('data-dctype');
      $$('#dcTypeChips .dcs-chip').forEach(function (b) { b.classList.toggle('is-on', b === chip); });
      renderTable();
      return;
    }
    var th = t.closest('[data-dcsort]');
    if (th) {
      var k = th.getAttribute('data-dcsort');
      if (S.sort.key === k) S.sort.dir = -S.sort.dir;
      else { S.sort.key = k; S.sort.dir = (k === 'area' || k === 'cap' || k === 'slack' || k === 'dist' || k === 'updated') ? -1 : 1; }
      renderTable();
      return;
    }
    var sth = t.closest('[data-dcssort]');
    if (sth) {
      var k2 = sth.getAttribute('data-dcssort');
      if (S.ssort.key === k2) S.ssort.dir = -S.ssort.dir;
      else { S.ssort.key = k2; S.ssort.dir = (k2 === 'slack' || k2 === 'kv') ? -1 : 1; }
      renderTable();
      return;
    }
    var row = t.closest('[data-dcid]');
    if (row) {
      var r = byId(row.getAttribute('data-dcid'));
      if (r) { S.sel = r.id; openDetail(r); paintSelected(); }
    }
  }

  function paintSelected() {
    $$('#dcTableWrap tr[data-dcid]').forEach(function (tr) {
      tr.classList.toggle('is-sel', tr.getAttribute('data-dcid') === S.sel);
    });
  }

  function byId(id) {
    for (var i = 0; i < ALL.length; i++) if (ALL[i].id === id) return ALL[i];
    return null;
  }

  function matchText(r, q) {
    if (!q) return true;
    q = q.toLowerCase();
    var hay = [r.name, r.address, r.sido, r.sigungu, r.dong, r.substation_name, r.operator, r.note,
      r.stage, r.type, r.scale, r.capacity_text, r.power_program, r.zoning, r.deal_status].join(' ').toLowerCase();
    return hay.indexOf(q) >= 0;
  }

  /** 같은 명칭·좌표(소수 5자리)로 중복 등록된 행을 하나로 묶고 _dup 에 건수를 남깁니다. */
  function collapseDups(rows) {
    var seen = {}, out = [];
    rows.forEach(function (r) {
      var key = [String(r.name || '').replace(/\s+/g, ''), Number(r.lat).toFixed(5), Number(r.lng).toFixed(5)].join('|');
      if (seen[key]) { seen[key]._dup = (seen[key]._dup || 1) + 1; return; }
      var c = Object.assign({}, r);
      seen[key] = c;
      out.push(c);
    });
    return out;
  }

  function filteredSites() {
    var out = SITES.filter(function (r) {
      if (S.type !== 'ALL' && r.type !== S.type) return false;
      if (S.sido !== 'ALL' && r.sido !== S.sido) return false;
      if (S.diff !== 'ALL' && String(r.difficulty || '').indexOf(S.diff) !== 0) return false;
      if (S.cap === 'known' && r.capacity_mw == null) return false;
      if (S.cap === 'unknown' && r.capacity_mw != null) return false;
      if (S.kv !== 'ALL' && String(r.substation_voltage_kv) !== S.kv) return false;
      if (S.slack === 'yes' && !(isNum(r.substation_slack_mw) && r.substation_slack_mw > 0)) return false;
      if (S.slack === 'zero' && r.substation_slack_mw !== 0) return false;
      if (S.slack === 'none' && r.substation_slack_mw != null) return false;
      return matchText(r, S.q);
    });
    if (S.group) out = collapseDups(out);
    var k = S.sort.key, d = S.sort.dir;
    var tOrd = function (t) { var i = TYPE_ORDER.indexOf(t); return i < 0 ? 9 : i; };
    out.sort(function (a, b) {
      var va, vb;
      if (k === 'type') { va = tOrd(a.type); vb = tOrd(b.type); }
      else if (k === 'name') { va = String(a.name || ''); vb = String(b.name || ''); }
      else if (k === 'area') { va = a.site_area_m2; vb = b.site_area_m2; }
      else if (k === 'cap') { va = a.capacity_mw == null ? -1 : a.capacity_mw; vb = b.capacity_mw == null ? -1 : b.capacity_mw; }
      else if (k === 'slack') { va = a.substation_slack_mw == null ? -1 : a.substation_slack_mw; vb = b.substation_slack_mw == null ? -1 : b.substation_slack_mw; }
      else if (k === 'dist') { va = a.substation_distance_km == null ? 9999 : a.substation_distance_km; vb = b.substation_distance_km == null ? 9999 : b.substation_distance_km; }
      else if (k === 'diff') { var o = { '하': 1, '하~중': 2, '중': 3, '중~상': 4, '상': 5 }; va = o[a.difficulty] || 0; vb = o[b.difficulty] || 0; }
      else if (k === 'updated') { va = String(a.updated || ''); vb = String(b.updated || ''); }
      if (va == null) va = ''; if (vb == null) vb = '';
      if (typeof va === 'number' || typeof vb === 'number') return ((va || 0) - (vb || 0)) * d;
      return va === vb ? String(a.name || '').localeCompare(String(b.name || '')) : (va > vb ? 1 : -1) * d;
    });
    return out;
  }

  function filteredSubs() {
    var out = SUBS.filter(function (r) {
      if (S.sido !== 'ALL' && r.sido !== S.sido) return false;
      if (S.kv !== 'ALL' && String(r.voltage_kv) !== S.kv) return false;
      if (S.slack === 'yes' && !(isNum(r.slack_mw) && r.slack_mw > 0)) return false;
      if (S.slack === 'zero' && r.slack_mw !== 0) return false;
      if (S.slack === 'none' && r.slack_mw != null) return false;
      return matchText(r, S.q);
    });
    var k = S.ssort.key, d = S.ssort.dir;
    out.sort(function (a, b) {
      var va, vb;
      if (k === 'name') { va = String(a.name || ''); vb = String(b.name || ''); }
      else if (k === 'kv') { va = a.voltage_kv || 0; vb = b.voltage_kv || 0; }
      else if (k === 'slack') { va = a.slack_mw == null ? -1 : a.slack_mw; vb = b.slack_mw == null ? -1 : b.slack_mw; }
      else if (k === 'g345') { va = a.grid345_slack_mw == null ? -1 : a.grid345_slack_mw; vb = b.grid345_slack_mw == null ? -1 : b.grid345_slack_mw; }
      else { va = String(a.sido || ''); vb = String(b.sido || ''); }
      if (typeof va === 'number' || typeof vb === 'number') return ((va || 0) - (vb || 0)) * d;
      return va === vb ? 0 : (va > vb ? 1 : -1) * d;
    });
    return out;
  }

  function sortMark(k, ss) {
    var s = ss ? S.ssort : S.sort;
    if (s.key !== k) return '<span class="dcs-sort">↕</span>';
    return '<span class="dcs-sort">' + (s.dir > 0 ? '▲' : '▼') + '</span>';
  }
  function thCls(k, ss) { var s = ss ? S.ssort : S.sort; return s.key === k ? ' class="is-sort"' : ''; }

  function renderTable() {
    var wrap = $('#dcTableWrap');
    if (!wrap) return;
    if (S.tab === 'subs') return renderSubs(wrap);
    var rows = filteredSites();
    var dupExtra = rows.reduce(function (a, r) { return a + ((r._dup || 1) - 1); }, 0);
    $('#dcCount').innerHTML = '결과 <b>' + rows.length + '</b> / ' + SITES.length + '건' +
      (dupExtra ? ' <span class="dcs-dim">(중복 ' + dupExtra + '건 묶음)</span>' : '');
    var head =
      '<thead><tr>' +
        '<th data-dcsort="type"' + thCls('type') + '>유형' + sortMark('type') + '</th>' +
        '<th data-dcsort="name"' + thCls('name') + '>명칭 · 소재' + sortMark('name') + '</th>' +
        '<th>규모</th>' +
        '<th>시도</th><th>시군구</th>' +
        '<th data-dcsort="area"' + thCls('area') + '>면적(㎡)' + sortMark('area') + '</th>' +
        '<th data-dcsort="cap"' + thCls('cap') + '>수전(MW)' + sortMark('cap') + '</th>' +
        '<th>규모 · 계획</th>' +
        '<th>변전소</th><th>전압</th>' +
        '<th data-dcsort="dist"' + thCls('dist') + '>거리(km)' + sortMark('dist') + '</th>' +
        '<th data-dcsort="slack"' + thCls('slack') + '>변전소 여유(MW)' + infoTip(SLACK_TIP) + sortMark('slack') + '</th>' +
        '<th>전력 프로그램</th><th>주거 인접</th><th>민원</th>' +
        '<th data-dcsort="diff"' + thCls('diff') + '>난이도' + sortMark('diff') + '</th>' +
        '<th>단계</th>' +
        '<th data-dcsort="updated"' + thCls('updated') + '>갱신' + sortMark('updated') + '</th>' +
      '</tr></thead>';

    var body = rows.map(function (r) {
      return '<tr data-dcid="' + esc(r.id) + '"' + (r.id === S.sel ? ' class="is-sel"' : '') + '>' +
        '<td>' + typeBadge(r.type) + '</td>' +
        '<td class="dcs-c-name"><span class="dcs-nm" data-dcid="' + esc(r.id) + '">' + esc(r.name) + '</span>' + dealBadge(r) +
          '<span class="dcs-sub">' + esc([r.sigungu, r.dong].filter(Boolean).join(' ')) + (isApprox(r) ? ' · 근사좌표' : '') + '</span>' +
          (r._dup > 1 ? ' <span class="dcs-badge gray" title="같은 명칭·좌표로 중복 등록된 건을 묶었습니다">외 ' + (r._dup - 1) + '건</span>' : '') + '</td>' +
        '<td>' + (r.scale ? esc(r.scale) : '<span class="dcs-dim">-</span>') + '</td>' +
        '<td>' + (r.sido ? esc(r.sido) : '<span class="dcs-dim">-</span>') + '</td>' +
        '<td>' + (r.sigungu ? esc(r.sigungu) : '<span class="dcs-dim">-</span>') + '</td>' +
        '<td class="num">' + areaCell(r) + '</td>' +
        '<td class="num">' + (r.capacity_mw == null ? capBadge() : '<b>' + fmt(r.capacity_mw, 1) + '</b><span class="dcs-dim">MW</span>') + '</td>' +
        '<td>' + clip(r.capacity_text || r.capacity_raw, 26) + '</td>' +
        '<td>' + (r.substation_name ? esc(r.substation_name) : '<span class="dcs-dim">-</span>') + '</td>' +
        '<td>' + kvBadge(r.substation_voltage_kv) + '</td>' +
        '<td class="num">' + (isNum(r.substation_distance_km) ? fmt(r.substation_distance_km, 2) : '<span class="dcs-dim">-</span>') + '</td>' +
        '<td class="num">' + slackCell(r.substation_slack_mw) + '</td>' +
        '<td>' + clip(r.power_program || r.grid_scope, 24) + '</td>' +
        '<td>' + clip(r.residential, 14) + '</td>' +
        '<td>' + clip(r.civil_risk, 10) + '</td>' +
        '<td>' + diffBadge(r.difficulty) + '</td>' +
        '<td>' + clip(r.stage, 22) + '</td>' +
        '<td>' + (r.updated ? esc(r.updated) : '<span class="dcs-dim">-</span>') + '</td>' +
      '</tr>';
    }).join('');

    wrap.innerHTML = '<table class="dcs-table sites">' + head + '<tbody>' + (body || '') + '</tbody></table>' +
      (rows.length ? '' : '<div class="dcs-empty">조건에 맞는 DC·후보지가 없습니다. 필터를 초기화해 보세요.</div>');
  }

  function renderSubs(wrap) {
    var rows = filteredSubs();
    $('#dcCount').innerHTML = '결과 <b>' + rows.length + '</b> / ' + SUBS.length + '곳';
    var head = '<thead><tr>' +
      '<th data-dcssort="name"' + thCls('name', 1) + '>변전소' + sortMark('name', 1) + '</th>' +
      '<th data-dcssort="sido"' + thCls('sido', 1) + '>시도 · 시군구' + sortMark('sido', 1) + '</th>' +
      '<th data-dcssort="kv"' + thCls('kv', 1) + '>전압' + sortMark('kv', 1) + '</th>' +
      '<th data-dcssort="slack"' + thCls('slack', 1) + '>분산전원 연계 여유(MW)' + infoTip(SLACK_TIP) + sortMark('slack', 1) + '</th>' +
      '<th data-dcssort="g345"' + thCls('g345', 1) + '>345kV 여유(MW)' + infoTip(META.grid345_note) + sortMark('g345', 1) + '</th>' +
      '<th>좌표</th><th>기준일</th></tr></thead>';
    var body = rows.map(function (r) {
      return '<tr data-dcid="' + esc(r.id) + '">' +
        '<td class="dcs-c-name"><span class="dcs-nm">' + esc(r.name || '-') + '</span></td>' +
        '<td>' + esc([r.sido, r.sigungu].filter(Boolean).join(' ')) + '</td>' +
        '<td>' + kvBadge(r.voltage_kv) + '</td>' +
        '<td class="num">' + slackCell(r.slack_mw) + '</td>' +
        '<td class="num">' + (r.grid345_slack_mw == null ? '<span class="dcs-dim">-</span>' : '<b>' + fmt(r.grid345_slack_mw, 1) + '</b>') + '</td>' +
        '<td>' + clip(isApprox(r) ? '근사 좌표' : '지도 좌표', 12) + '</td>' +
        '<td>' + (r.slack_asof ? esc(r.slack_asof) : '<span class="dcs-dim">-</span>') + '</td>' +
      '</tr>';
    }).join('');
    wrap.innerHTML = '<table class="dcs-table subs" style="min-width:900px">' + head + '<tbody>' + (body || '') + '</tbody></table>' +
      (rows.length ? '' : '<div class="dcs-empty">조건에 맞는 변전소가 없습니다.</div>');
  }

  /* ───────────────────────── 상세 패널 ───────────────────────── */
  function kvRow(k, v, tip) {
    if (v == null || v === '') return '';
    return '<dt>' + esc(k) + (tip ? infoTip(tip) : '') + '</dt><dd>' + v + '</dd>';
  }

  function openDetail(r) {
    var el = $('#dcDetail');
    if (!el) return;
    var isSub = r.type === '변전소';
    var sec = [];

    if (isSub) {
      sec.push('<div class="dcs-sec"><h4>변전소</h4><dl class="dcs-kv">' +
        kvRow('전압', kvBadge(r.voltage_kv)) +
        kvRow('분산전원 연계 여유', slackCell(r.slack_mw) ) +
        kvRow('345kV 여유', r.grid345_slack_mw == null ? null : '<b>' + fmt(r.grid345_slack_mw, 1) + 'MW</b> <span class="dcs-dim">관할 합계</span>', META.grid345_note) +
        kvRow('운영기관', r.operator ? esc(r.operator) : null) +
        kvRow('소재', esc([r.sido, r.sigungu].filter(Boolean).join(' ')) || null) +
        kvRow('좌표 정밀도', esc(r.coord_precision) + (isApprox(r) ? ' <span class="dcs-badge warn">근사 좌표</span>' : '')) +
        kvRow('공시 기준일', r.slack_asof ? esc(r.slack_asof) : null) +
        kvRow('출처', r.slack_src ? esc(r.slack_src) : null) +
        '</dl></div>');
      sec.push('<div class="dcs-notes" style="margin-bottom:0"><b>주의</b> — 여유 값은 ' + SLACK_ASOF + ' 기준 한전 분산전원연계정보 공시값(발전 연계)이며 수전 확정 용량이 아닙니다. 실제 수전 가능 용량은 한전ON 접속가능용량 조회·전기사용신청으로 확인해야 합니다.</div>');
    } else {
      var addr = r.address || [r.sido, r.sigungu, r.dong].filter(Boolean).join(' ');
      var kpi = '<div class="dcs-kpis">' +
        '<div class="dcs-kpi"><div class="k">수전 용량</div><div class="v">' + (r.capacity_mw == null ? capBadge() : fmt(r.capacity_mw, 1) + '<small>MW</small>') + '</div></div>' +
        '<div class="dcs-kpi"><div class="k">변전소 여유' + infoTip(SLACK_TIP) + '</div><div class="v">' + (r.substation_slack_mw == null ? '<span class="dcs-badge gray">미공시</span>' : (r.substation_slack_mw === 0 ? '<span class="dcs-badge zero">0 · 여유 없음</span>' : fmt(r.substation_slack_mw, 1) + '<small>MW</small>')) + '</div></div>' +
        '<div class="dcs-kpi"><div class="k">면적</div><div class="v">' + (isNum(r.site_area_m2) ? fmt(r.site_area_m2, 0) + '<small>㎡</small>' : '<span class="dcs-badge gray">-</span>') + '</div></div>' +
        '<div class="dcs-kpi"><div class="k">난이도' + infoTip(DIFF_TIP) + '</div><div class="v">' + (r.difficulty ? esc(r.difficulty) + ' <span class="dcs-badge soft">사전 판정</span>' : '<span class="dcs-badge gray">-</span>') + '</div></div>' +
      '</div>';

      sec.push(kpi);

      sec.push('<div class="dcs-sec"><h4>기본</h4><dl class="dcs-kv">' +
        kvRow('유형', typeBadge(r.type) + (r.subtype ? ' <span class="dcs-dim">' + esc(r.subtype) + '</span>' : '')) +
        kvRow('주소', esc(addr) || null) +
        kvRow('규모', r.scale ? esc(r.scale) : null) +
        kvRow('용도지역', r.zoning ? esc(r.zoning) : null) +
        kvRow('좌표 정밀도', r.coord_precision ? esc(r.coord_precision) + (isApprox(r) ? ' <span class="dcs-badge warn">근사 좌표</span>' : '') : null) +
        kvRow('갱신', r.updated ? esc(r.updated) : null) +
        '</dl></div>');

      sec.push('<div class="dcs-sec"><h4>규모 · 수전</h4><dl class="dcs-kv">' +
        kvRow('수전 용량', r.capacity_mw == null ? capBadge() + ' <span class="dcs-dim">0과 구분</span>' : '<b>' + fmt(r.capacity_mw, 1) + 'MW</b>' + (r.capacity_basis ? ' <span class="dcs-dim">(' + esc(r.capacity_basis) + ')</span>' : '')) +
        kvRow('IT 용량', r.it_mw == null ? null : fmt(r.it_mw, 1) + 'MW') +
        kvRow('규모 · 계획', r.capacity_text ? esc(r.capacity_text) : null) +
        kvRow('원문 용량', r.capacity_raw ? esc(r.capacity_raw) : null) +
        kvRow('면적', isNum(r.site_area_m2) ? fmt(r.site_area_m2, 0) + '㎡' : (r.area_note ? esc(r.area_note) : null)) +
        kvRow('연면적', isNum(r.gfa_m2) ? fmt(r.gfa_m2, 0) + '㎡' : null) +
        kvRow('DC 연면적', isNum(r.dc_gfa_m2) ? fmt(r.dc_gfa_m2, 0) + '㎡' : null) +
        kvRow('용적률', isNum(r.far_pct) ? fmt(r.far_pct, 1) + '%' : null) +
        '</dl></div>');

      sec.push('<div class="dcs-sec"><h4>수전 · 계통</h4><dl class="dcs-kv">' +
        kvRow('최근접 변전소', r.substation_name ? esc(r.substation_name) + ' ' + (r.substation_voltage_kv ? esc(r.substation_voltage_kv) + 'kV' : '') : null) +
        kvRow('거리', isNum(r.substation_distance_km) ? fmt(r.substation_distance_km, 2) + 'km' : null) +
        kvRow('변전소 여유', slackCell(r.substation_slack_mw)) +
        kvRow('345kV 여유(합계)', r.grid345_slack_mw == null ? null : '<b>' + fmt(r.grid345_slack_mw, 1) + 'MW</b>' + (r.grid345_substations ? ' <span class="dcs-dim">' + esc(r.grid345_substations) + '</span>' : ''), META.grid345_note) +
        kvRow('전력 프로그램', r.power_program ? esc(r.power_program) : (r.grid_scope ? esc(r.grid_scope) : null)) +
        kvRow('추가 전력', r.extra_power ? esc(r.extra_power) : null) +
        kvRow('용수', r.water ? esc(r.water) : null) +
        '</dl></div>');

      sec.push('<div class="dcs-sec"><h4>입지 · 리스크</h4><dl class="dcs-kv">' +
        kvRow('주거 인접', r.residential ? esc(r.residential) : null) +
        kvRow('민원 리스크', r.civil_risk ? esc(r.civil_risk) : null) +
        kvRow('난이도', r.difficulty ? diffBadge(r.difficulty) : null) +
        kvRow('판정 근거', r.difficulty_basis ? esc(r.difficulty_basis) : null) +
        kvRow('접근성', r.access ? esc(r.access) : null) +
        kvRow('미확인 사항', r.unknown ? esc(r.unknown) : null) +
        '</dl></div>');

      sec.push('<div class="dcs-sec"><h4>진행 · 거래</h4><dl class="dcs-kv">' +
        kvRow('진행 단계', r.stage ? esc(r.stage) : null) +
        kvRow('허가일', r.permit_date ? esc(r.permit_date) : null) +
        kvRow('준공', r.completion ? esc(r.completion) : null) +
        kvRow('거래 상태', r.deal_status ? esc(r.deal_status) : null) +
        kvRow('규모 · 조건', r.deal_terms ? esc(r.deal_terms) : (r.price_text ? esc(r.price_text) : null)) +
        kvRow('운영 · 소유', r.operator ? esc(r.operator) : (r.owner ? esc(r.owner) : null)) +
        kvRow('최근 보도', r.recent_news ? esc(r.recent_news) + (r.news_date ? ' <span class="dcs-dim">(' + esc(r.news_date) + ')</span>' : '') : null) +
        kvRow('보도 링크', r.news_link ? '<a href="' + esc(r.news_link) + '" target="_blank" rel="noopener">기사 열기 ↗</a>' : null) +
        '</dl></div>');

      sec.push('<div class="dcs-sec"><h4>근거</h4><dl class="dcs-kv">' +
        kvRow('사실 관계', r.fact_status ? esc(r.fact_status) : null) +
        kvRow('확인 내용', r.fact ? esc(r.fact) : null) +
        kvRow('비고', r.note ? esc(r.note) : null) +
        kvRow('공개 출처', (r.sources && r.sources.length) ? r.sources.map(function (u, i) {
          return '<a href="' + esc(u) + '" target="_blank" rel="noopener">출처 ' + (i + 1) + ' ↗</a>';
        }).join(' · ') : null) +
        '</dl></div>');
    }

    el.innerHTML =
      '<div class="dcs-dhead">' +
        '<button type="button" class="dcs-dclose" data-dcclose aria-label="닫기">×</button>' +
        '<div class="dcs-dtop">' + (isSub ? '<span class="dcs-badge t-sub">변전소</span>' : typeBadge(r.type)) +
          (r.difficulty ? '<span class="dcs-badge soft" title="' + esc(DIFF_TIP) + '">사전 판정</span>' : '') + '</div>' +
        '<h3>' + esc(r.name || '-') + '</h3>' +
        '<div class="dcs-daddr">' + esc(isSub ? ([r.sido, r.sigungu].filter(Boolean).join(' ') + ' · ' + (r.voltage_kv || '') + 'kV') : (r.address || [r.sido, r.sigungu, r.dong].filter(Boolean).join(' '))) + '</div>' +
      '</div>' +
      '<div class="dcs-dbody">' + sec.join('') + '</div>' +
      '<div class="dcs-dfoot">' +
        '<button type="button" class="dcs-btn" data-dcmap="' + esc(r.id) + '">🗺️ 지도에서 보기</button>' +
        (isSub ? '<button type="button" class="dcs-btn" data-dcclose>닫기</button>' : '<button type="button" class="dcs-btn" data-dcclose>닫기</button>') +
      '</div>';
    el.classList.remove('hidden');
  }

  function closeDetail() {
    var el = $('#dcDetail');
    if (el) el.classList.add('hidden');
    S.sel = null;
    paintSelected();
  }

  function exportCsv() {
    var rows = S.tab === 'subs' ? filteredSubs() : filteredSites();
    var head, lines;
    if (S.tab === 'subs') {
      head = ['name', 'sido', 'sigungu', 'voltage_kv', 'slack_mw', 'slack_asof', 'grid345_slack_mw', 'lat', 'lng', 'coord_precision'];
      lines = rows.map(function (r) { return [r.name, r.sido, r.sigungu, r.voltage_kv, r.slack_mw, r.slack_asof, r.grid345_slack_mw, r.lat, r.lng, r.coord_precision]; });
    } else {
      head = ['name', 'type', 'scale', 'sido', 'sigungu', 'site_area_m2', 'capacity_mw', 'capacity_text',
        'substation_name', 'substation_voltage_kv', 'substation_distance_km', 'substation_slack_mw',
        'grid345_slack_mw', 'power_program', 'residential', 'civil_risk', 'difficulty', 'stage', 'updated'];
      lines = rows.map(function (r) {
        return [r.name, r.type, r.scale, r.sido, r.sigungu, r.site_area_m2, r.capacity_mw, r.capacity_text,
          r.substation_name, r.substation_voltage_kv, r.substation_distance_km, r.substation_slack_mw,
          r.grid345_slack_mw, r.power_program, r.residential, r.civil_risk, r.difficulty, r.stage, r.updated];
      });
    }
    var csv = '\ufeff' + head.join(',') + '\n' + lines.map(function (l) {
      return l.map(function (v) {
        var s = v == null ? '' : String(v);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    var d = new Date();
    var ymd = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    a.download = '딜브릿지_DC스크리닝_' + (S.tab === 'subs' ? '변전소' : '후보지') + '_' + ymd + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast(rows.length + '건을 CSV로 내려받았습니다.');
    /* slack_mw 열은 기준일 2026-11-23 · 분산전원 연계 공시값(수전 확정 아님) */
  }

  function toast(msg) {
    if (typeof window.naiToast === 'function') { try { window.naiToast(msg); return; } catch (e) { /* noop */ } }
  }

  /* ─────────────── 물건 지도 — DC·수전 레이어 (토글) ─────────────── */
  var LKEY = 'nai-map:dcs-layers:v2';   /* 2026-12-08 v2 — 기본은 모든 DC 레이어 OFF(섹터 선택 때만 켬) */
  var L = store(LKEY) || { types: [], subs: false, kv: [154, 345, 765], collapsed: true };
  if (L.collapsed === undefined) L.collapsed = true;   /* 레이어 패널은 기본 접힘 */
  if (!L.kv) L.kv = [154, 345, 765];
  if (!L.types) L.types = [];

  var M = { map: null, overlays: [], panel: null, info: null, infoKey: '' };

  /* ⚡ DC 스크리닝은 관리자·내부(CM팀) 전용 (2026-12-02) — 탭과 같은 규칙(app.js canSeeInternalOps).
     지도 레이어 패널·오버레이도 같은 규칙으로 막습니다. */
  function allowed() {
    return !!(window.naiMap && window.naiMap.canSeeInternalOps && window.naiMap.canSeeInternalOps());
  }
  function dropPanel() {
    if (M.panel) { try { if (M.panel.parentNode) M.panel.parentNode.removeChild(M.panel); } catch (e) { /* noop */ } M.panel = null; }
    var stale = document.getElementById('dcLayerPanel');
    if (stale && stale.parentNode) { try { stale.parentNode.removeChild(stale); } catch (e2) { /* noop */ } }
  }

  function mapState() {
    return (window.naiMap && window.naiMap.state) ? window.naiMap.state : null;
  }

  function buildLayerPanel() {
    if (!allowed()) { dropPanel(); return; }
    if (M.panel && document.body.contains(M.panel)) return;
    var area = document.querySelector('.map-area');
    if (!area) return;
    var el = document.createElement('div');
    el.className = 'dcs-layer' + (L.collapsed ? ' dcs-collapsed' : '');
    el.id = 'dcLayerPanel';
    var typeRows = TYPE_ORDER.map(function (t) {
      var n = SITES.filter(function (r) { return r.type === t; }).length;
      var col = { '기존DC': '#1d4ed8', '인허가': '#7c3aed', '거래': '#be123c', '국공유지·공공후보지': '#0d9488', '민간공매·유휴부지': '#b45309' }[t];
      return '<label class="dcs-lrow"><input type="checkbox" data-dctype-layer="' + esc(t) + '"' + (L.types.indexOf(t) >= 0 ? ' checked' : '') + '>' +
        '<span class="dcs-dotc" style="background:' + col + ';border-radius:3px"></span>' + esc(typeLabel(t)) +
        '<span class="dcs-ln">' + n + '</span></label>';
    }).join('');
    el.innerHTML =
      '<div class="dcs-layer-head" id="dcLayerHead" title="DC 스크리닝 레이어 접기/펼치기">⚡ DC·수전 레이어<span class="dcs-lh-r">' + (L.collapsed ? '▸' : '▾') + '</span></div>' +
      '<div class="dcs-layer-body">' +
        typeRows +
        '<label class="dcs-lrow" style="margin-top:4px;border-top:1px dashed var(--line);padding-top:5px"><input type="checkbox" data-dclayer="subs"' + (L.subs ? ' checked' : '') + '>' +
          '<span class="dcs-ring"></span>변전소<span class="dcs-ln">' + SUBS.length + '</span></label>' +
        '<div class="dcs-lsub">' +
          [154, 345, 765].map(function (kv) {
            return '<label><input type="checkbox" data-dckv="' + kv + '"' + (L.kv.indexOf(kv) >= 0 ? ' checked' : '') + '>' + kv + '</label>';
          }).join('') +
        '</div>' +
        '<div class="dcs-llegend">' +
          '<span class="dcs-ll"><span class="dcs-ring" style="border-color:#3b82f6"></span>변전소 154kV</span>' +
          '<span class="dcs-ll"><span class="dcs-ring" style="border-color:#d97706"></span>변전소 345kV</span>' +
          '<span class="dcs-ll"><span class="dcs-ring" style="border-color:#dc2626"></span>765kV · 여유 0</span>' +
          '<span class="dcs-ll"><span class="dcs-ring" style="border-style:dashed;border-color:#94a3b8"></span>여유 미공시(작은 원)</span>' +
        '</div>' +
        '<div class="dcs-lnote">원 반경 = <b>slack_mw</b> 크기(클수록 큼). 값은 <b>기준일 ' + SLACK_ASOF + ' · 분산전원 연계 공시값</b>이며 수전 확정 용량이 아닙니다(발전 연계 기준). 점선·반투명 DC 마커 = 근사 좌표.</div>' +
      '</div>';
    area.appendChild(el);
    M.panel = el;

    $('#dcLayerHead').addEventListener('click', function (e) {
      if (e.target && e.target.tagName === 'INPUT') return;
      L.collapsed = !L.collapsed;
      el.classList.toggle('dcs-collapsed', L.collapsed);
      var r = el.querySelector('.dcs-lh-r'); if (r) r.textContent = L.collapsed ? '▸' : '▾';
      store(LKEY, L);
    });
    el.addEventListener('change', function (e) {
      var t = e.target;
      if (!t) return;
      if (t.hasAttribute('data-dctype-layer')) {
        var ty = t.getAttribute('data-dctype-layer');
        if (t.checked) { if (L.types.indexOf(ty) < 0) L.types.push(ty); }
        else L.types = L.types.filter(function (x) { return x !== ty; });
      } else if (t.hasAttribute('data-dclayer')) {
        L[t.getAttribute('data-dclayer')] = !!t.checked;
      } else if (t.hasAttribute('data-dckv')) {
        var kv = Number(t.getAttribute('data-dckv'));
        var i = L.kv.indexOf(kv);
        if (t.checked && i < 0) L.kv.push(kv);
        if (!t.checked && i >= 0) L.kv.splice(i, 1);
      }
      store(LKEY, L);
      drawLayers(true);
    });
  }

  /** 종류별 레이어 켜기/끄기 — kind: 'sites'(전체 DC·후보지) | 'subs' | 유형명 */
  function setLayer(kind, on) {
    if (kind === 'sites') {
      L.types = on ? TYPE_ORDER.slice() : [];
    } else if (kind === 'subs') {
      L.subs = !!on;
    } else if (TYPE_ORDER.indexOf(kind) >= 0) {
      if (on) { if (L.types.indexOf(kind) < 0) L.types.push(kind); }
      else L.types = L.types.filter(function (x) { return x !== kind; });
    }
    store(LKEY, L);
    buildLayerPanel();
    var el = $('#dcLayerPanel');
    if (el) {
      if (kind === 'sites' || TYPE_ORDER.indexOf(kind) >= 0) {
        TYPE_ORDER.forEach(function (t) {
          var cb = el.querySelector('[data-dctype-layer="' + t + '"]');
          if (cb) cb.checked = L.types.indexOf(t) >= 0;
        });
      }
      if (kind === 'subs') {
        var cb2 = el.querySelector('[data-dclayer="subs"]');
        if (cb2) cb2.checked = !!on;
      }
    }
    drawLayers(true);
  }

  function clearOverlays() {
    M.overlays.forEach(function (o) { try { o.setMap(null); } catch (e) { /* noop */ } });
    M.overlays = [];
    if (M.info) { try { M.info.setMap(null); } catch (e2) { /* noop */ } M.info = null; M.infoKey = ''; }
  }

  function subDiameter(r) {
    var s = r.slack_mw;
    if (s == null) return 7;
    if (s === 0) return 9;
    return Math.max(8, Math.min(46, 6 + Math.sqrt(s) * 2.6));
  }

  function makeSub(r, map) {
    var d = subDiameter(r);
    var el = document.createElement('div');
    el.className = 'dcs-sub-dot' + (r.voltage_kv === 345 ? ' kv345' : (r.voltage_kv === 765 ? ' kv765' : '')) +
      (r.slack_mw == null ? ' noslack' : (r.slack_mw === 0 ? ' zero' : ''));
    el.style.width = d + 'px';
    el.style.height = d + 'px';
    el.title = (r.name || '변전소') + ' · ' + (r.voltage_kv || '') + 'kV · ' +
      (r.slack_mw == null ? '여유 미공시' : '여유 ' + fmt(r.slack_mw, 1) + 'MW (기준일 ' + SLACK_ASOF + ' 공시)');
    var ov = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(r.lat, r.lng),
      content: el, zIndex: 1, clickable: true, xAnchor: 0.5, yAnchor: 0.5
    });
    ov.setMap(map);
    el.addEventListener('click', function (ev) { if (ev) ev.stopPropagation(); showInfo(r, new kakao.maps.LatLng(r.lat, r.lng), map); });
    return ov;
  }

  function makeSite(r, map) {
    var el = document.createElement('div');
    el.className = 'dcs-pin ' + typeCls(r.type) + (isApprox(r) ? ' is-approx' : '');
    el.title = (r.name || '') + ' · ' + typeLabel(r.type) + (isApprox(r) ? ' · 근사 좌표' : '');
    var ov = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(r.lat, r.lng),
      content: el, zIndex: 4, clickable: true, xAnchor: 0.5, yAnchor: 0.5
    });
    ov.setMap(map);
    el.addEventListener('click', function (ev) { if (ev) ev.stopPropagation(); showInfo(r, new kakao.maps.LatLng(r.lat, r.lng), map); });
    return ov;
  }

  function showInfo(r, pos, map) {
    if (M.info) { try { M.info.setMap(null); } catch (e) { /* noop */ } }
    var el = document.createElement('div');
    el.className = 'dcs-mapinfo';
    var rows = [];
    if (r.type === '변전소') {
      rows.push('<div class="dcs-mi-row">' + esc(r.voltage_kv || '') + 'kV · ' + esc(r.operator || '한국전력공사') + '</div>');
      rows.push('<div class="dcs-mi-row">여유 <b>' + (r.slack_mw == null ? '미공시' : fmt(r.slack_mw, 1) + 'MW') + '</b></div>');
      rows.push('<div class="dcs-mi-note">기준일 ' + SLACK_ASOF + ' · 분산전원 연계 공시값(수전 확정 아님)</div>');
    } else {
      rows.push('<div class="dcs-mi-row">' + typeBadge(r.type) + ' ' + (r.scale ? esc(r.scale) : '') + '</div>');
      rows.push('<div class="dcs-mi-row">수전 ' + (r.capacity_mw == null ? '<b>미확인</b>' : fmt(r.capacity_mw, 1) + 'MW') +
        (r.substation_slack_mw == null ? '' : ' · 변전소 여유 ' + (r.substation_slack_mw === 0 ? '0' : fmt(r.substation_slack_mw, 1)) + 'MW') + '</div>');
      if (r.capacity_text) rows.push('<div class="dcs-mi-row">' + esc(String(r.capacity_text).slice(0, 46)) + '</div>');
      rows.push('<div class="dcs-mi-note">여유는 ' + SLACK_ASOF + ' 분산전원 연계 공시값</div>');
      rows.push('<button type="button" class="dcs-mi-act" data-dcopen="' + esc(r.id) + '">⚡ 스크리닝에서 보기</button>');
    }
    el.innerHTML = '<b>' + esc(r.name || '-') + '</b>' + rows.join('');
    var ov = new kakao.maps.CustomOverlay({
      position: pos, content: el, zIndex: 20, clickable: true, yAnchor: 1.25, xAnchor: 0.5
    });
    ov.setMap(map);
    M.info = ov; M.infoKey = r.id;
    var btn = el.querySelector('[data-dcopen]');
    if (btn) btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var rec = byId(btn.getAttribute('data-dcopen'));
      if (window.naiShowView) window.naiShowView('dc');
      setTimeout(function () { buildView(); if (rec) { S.sel = rec.id; openDetail(rec); paintSelected(); } }, 120);
    });
  }

  function drawLayers(force) {
    if (!allowed()) { clearOverlays(); M.map = null; return; }
    var st = mapState();
    if (!st || !st.map || typeof kakao === 'undefined' || !kakao.maps) return;
    if (!force && M.map === st.map) return;
    M.map = st.map;
    clearOverlays();
    var map = st.map;
    var i;
    if (L.subs) {
      for (i = 0; i < SUBS.length; i++) {
        var s = SUBS[i];
        if (!s.lat || !s.lng) continue;
        if (L.kv.indexOf(Number(s.voltage_kv)) < 0) continue;
        M.overlays.push(makeSub(s, map));
      }
    }
    if (L.types && L.types.length) {
      for (i = 0; i < SITES.length; i++) {
        var r = SITES[i];
        if (!r.lat || !r.lng) continue;
        if (L.types.indexOf(r.type) < 0) continue;
        M.overlays.push(makeSite(r, map));
      }
    }
  }

  /** 지도가 새로 만들어졌는지 확인하고(탭 진입·재생성) 레이어를 다시 그립니다. */
  function attach() {
    if (!allowed()) { dropPanel(); clearOverlays(); M.map = null; return; }
    buildLayerPanel();
    drawLayers(false);
  }

  function goMap(r) {
    if (!r) return;
    if (!allowed()) { toast('DC 스크리닝은 사용 제한 화면입니다.'); return; }
    if (r.type === '변전소') { setLayer('subs', true); } else { setLayer(r.type, true); }
    if (window.naiShowView) window.naiShowView('map');
    var tries = 0;
    (function focus() {
      var st = mapState();
      tries++;
      if (st && st.map && typeof kakao !== 'undefined' && kakao.maps) {
        drawLayers(true);
        try {
          st.map.setLevel(r.type === '변전소' ? 5 : 6);
          st.map.panTo(new kakao.maps.LatLng(r.lat, r.lng));
        } catch (e) { /* noop */ }
        showInfo(r, new kakao.maps.LatLng(r.lat, r.lng), st.map);
        return;
      }
      if (tries < 12) setTimeout(focus, 300);
    })();
  }

  /* ───────────────────────── 초기화 ───────────────────────── */
  function boot() {
    buildView();
    buildLayerPanel();
    /* 지도 탭 진입·재생성 시 레이어 유지: app.js 의 onShow 를 감싼다 */
    var api = window.naiMap;
    if (api && typeof api.onShow === 'function' && !api.__dcWrapped) {
      var orig = api.onShow;
      api.onShow = function () {
        var out = orig.apply(this, arguments);
        setTimeout(attach, 80);
        setTimeout(attach, 600);
        return out;
      };
      api.__dcWrapped = true;
    }
    /* 지도 인스턴스가 바뀌면(재생성) 한 번 더 맞춘다 — 가벼운 감시(1.5s) */
    setInterval(function () {
      var st = mapState();
      if (!st || !st.map) return;
      if (document.querySelector('.app-body') && document.querySelector('.app-body').classList.contains('hidden')) return;
      if (st.map !== M.map) attach();
    }, 1500);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) attach(); });
    window.NAI_DC = { show: function () { buildView(); }, attach: attach, goMap: goMap, data: ALL,
    /* 섹터(데이터센터)를 골랐을 때만 DC·수전 레이어를 켭니다 (2026-12-08) */
    focusSector: function () {
      if (!allowed()) return;
      L.types = TYPE_ORDER.slice();
      L.subs = false;
      store(LKEY, L);
      buildLayerPanel();
      drawLayers(true);
    },
    clearLayers: function () {
      if (!allowed()) return;
      L.types = []; L.subs = false;
      store(LKEY, L);
      buildLayerPanel();
      drawLayers(true);
    } };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
