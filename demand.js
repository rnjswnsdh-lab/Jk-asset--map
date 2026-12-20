/* =========================================================================
   딜브릿지 — demand.js  (📦 화주 수요 · 임차 매칭 탭 + 물류 준공예정 레이어, 2026-12-02)
   -------------------------------------------------------------------------
   데이터 : demand_data.js (window.NAI_DMD)
            · 화주 수요 21개사 · 매칭 86건 · 임대 리스팅 685건 · 준공예정 311건 · 권역수급 18 · 시장지표 · 출처
   화면   : (1) 📦 화주 수요 탭 — 화주 카드 / 임차 매칭 / 공급(임대·준공예정) / 권역·시장
            (2) 물건 지도 우측 하단 '📦 물류 임대·준공예정 레이어'
   표기   : 근거 등급 A(공시·회사발표)·B(언론)·C(사내 검토)·D(추정) 배지
            매칭 점수 100점 내역(권역 40 + 규모 25 + 온도 15 + 시점 10)을 후보마다 표기
            자체개발·기확보 물량은 임차 후보와 섞지 않고 '자체·기확보' 영역으로 분리
   원칙   : 개인 이름·담당자 연락처·내부 파일명 없이 공개 자료 기준(블라인드 운영)
   ========================================================================= */
(function () {
  'use strict';

  var D = window.NAI_DMD;
  if (!D) return;

  var DEMAND = D.demand || [], MATCH = D.matches || [], LEASE = D.lease || [], PIPE = D.pipeline || [];
  var REGION = D.region || [], SRC = D.sources || [], MKT = D.market || {}, META = D.meta || {}, ST = D.stats || {};

  var AS_OF = META.as_of || '2026-12-02';
  var LIMITS = '임대 리스팅의 상태·임대가는 중개 리스팅 기준으로 계약 가능성·실임대료는 별도 확인이 필요합니다. 준공예정은 Rsquare 25.4Q 파일 시점 값이라 최근 보도와 다를 수 있습니다(예: 무신사 여주 — 파일 2026 4Q ↔ 보도 2028년 말).';

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function fmt(v, d) {
    if (!isNum(v)) return '-';
    return v.toLocaleString('ko-KR', { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: 0 });
  }
  function clip(s, n) {
    s = String(s == null ? '' : s);
    if (!s) return '<span class="dmd-dim">-</span>';
    return '<span title="' + esc(s) + '">' + esc(s.length > n ? s.slice(0, n) + '…' : s) + '</span>';
  }
  function infoTip(t) { return '<span class="dmd-i" title="' + esc(t) + '">i</span>'; }
  function toast(msg, err) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    el.style.background = err ? '#b3262c' : '';
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.add('hidden'); el.style.background = ''; }, 3400);
  }

  /* 근거 등급 · 수요 유형 표기 */
  var EV_TIP = {
    A: 'A — 공시·회사발표 등 1차 공개 자료',
    B: 'B — 언론 보도',
    C: 'C — 사내 검토(비공개) · 공개 근거 없음',
    D: 'D — 추정(공개 근거 미확인)'
  };
  function evBadge(ev) {
    var k = String(ev || '-').toUpperCase().slice(0, 1);
    return '<span class="dmd-badge ev-' + esc(k) + '" title="' + esc(EV_TIP[k] || '근거 등급 미확인') + '">근거 ' + esc(k) + '</span>';
  }
  function modeKey(mode) {
    if (!mode) return 'out';
    if (mode.indexOf('스크리닝') >= 0) return 'out';
    if (mode.indexOf('자체') >= 0) return 'self';
    return 'lease';
  }
  function modeBadge(mode) {
    var k = modeKey(mode);
    if (k === 'out') return '<span class="dmd-badge mb-out" title="신규 임차 수요가 없는 화주(스크리닝 아웃)">스크리닝 아웃</span>';
    if (k === 'self') return '<span class="dmd-badge mb-self" title="화주가 직접 개발·기확보한 물량 — 임차 후보가 아니라 지역 수급 참고용">자체개발·참고</span>';
    return '<span class="dmd-badge mb-lease" title="직접 임차 후보 — 매칭 후보가 임차 협상 대상">임차형</span>';
  }
  function modeLabel(mode) {
    var k = modeKey(mode);
    return k === 'out' ? '스크리닝 아웃' : (k === 'self' ? '자체개발·참고' : '임차형');
  }
  function kindBadge(kind) {
    return kind === 'pipeline'
      ? '<span class="dmd-badge warn">준공예정</span>'
      : '<span class="dmd-badge teal">임대 리스팅</span>';
  }
  function statBadge(st) {
    var s = String(st || '');
    if (s.indexOf('임대 진행') >= 0) return '<span class="dmd-badge teal">임대 진행 중</span>';
    if (s.indexOf('수탁') >= 0) return '<span class="dmd-badge gray">수탁 모집</span>';
    if (s.indexOf('준공') >= 0) return '<span class="dmd-badge warn">' + esc(s) + '</span>';
    return '<span class="dmd-badge gray">' + esc(s || '확인 필요') + '</span>';
  }
  function rentCell(v) {
    return isNum(v) ? '<b>' + fmt(v, 0) + '</b><span class="dmd-dim">원/평</span>' : '<span class="dmd-dim">미표기</span>';
  }
  function scoreParts(c) {
    var p = c.parts || {};
    return '<span class="dmd-part p-region">권역 ' + (p.region || 0) + '</span>' +
      '<span class="dmd-part p-size">규모 ' + (p.size || 0) + '</span>' +
      '<span class="dmd-part p-temp">온도 ' + (p.temp || 0) + '</span>' +
      '<span class="dmd-part p-timing">시점 ' + (p.timing || 0) + '</span>';
  }
  function scoreTip(c) {
    var p = c.parts || {};
    return '권역 ' + (p.region || 0) + '(' + (p.region_note || '') + ') + 규모 ' + (p.size || 0) + '(' + (p.size_note || '') +
      ') + 온도 ' + (p.temp || 0) + '(' + (p.temp_note || '') + ') + 시점 ' + (p.timing || 0) + '(' + (p.timing_note || '') +
      ') = ' + (c.score || 0) + ' / 100';
  }
  function scoreCell(c) {
    var s = Math.max(0, Math.min(100, Number(c.score) || 0));
    return '<span class="dmd-score" title="' + esc(scoreTip(c)) + '"><b>' + s + '</b><span class="dmd-bar"><i style="width:' + s + '%"></i></span></span>';
  }

  /* ───────────────────────────── 상태 ───────────────────────────── */
  var S = {
    tab: 'demand',      // demand | match | supply | market
    sup: 'lease',       // lease | pipe
    q: '', mode: 'ALL', ev: 'ALL',
    lq: '', lstatus: '임대 진행 중', ltemp: 'ALL', lregion: 'ALL', lmin: '',
    pq: '', pyear: 'ALL', pregion: 'ALL', ptemp: 'ALL', pmin: '',
    mkind: 'ALL', mmode: 'ALL', mev: 'ALL',
    sel: null,
    built: false
  };

  function demandOf(id) { for (var i = 0; i < DEMAND.length; i++) if (DEMAND[i].id === id) return DEMAND[i]; return null; }
  function matchOf(id) { for (var i = 0; i < MATCH.length; i++) if (MATCH[i].demand === id) return MATCH[i]; return null; }
  function regionsOf(list) {
    var m = {};
    list.forEach(function (r) { if (r.region) m[r.region] = 1; });
    return Object.keys(m).sort();
  }
  function subsOf(list) {
    var m = {};
    list.forEach(function (r) { if (r.sub) m[r.sub] = 1; });
    return Object.keys(m).sort();
  }

  /* ─────────────────────────── 화면 골격 ─────────────────────────── */
  function buildView() {
    var host = $('#demandView');
    if (!host || S.built) return;
    S.built = true;

    var modes = { lease: 0, self: 0, out: 0 };
    DEMAND.forEach(function (d) { modes[modeKey(d.mode)]++; });
    var evc = { A: 0, B: 0, C: 0, D: 0 };
    DEMAND.forEach(function (d) { var k = String(d.ev || '').slice(0, 1).toUpperCase(); if (evc[k] != null) evc[k]++; });
    var leaseGo = (ST.lease_status && ST.lease_status['임대 진행 중']) || 0;
    var py = ST.pipe_year || {};

    host.innerHTML =
      '<div class="dmd-shell">' +
        '<div class="dmd-top">' +
          '<div class="dmd-title">' +
            '<h2>📦 화주 수요 — 확장계획 기반 임차 매칭</h2>' +
            '<p>화주 <b>' + DEMAND.length + '개사</b>(임차형 ' + modes.lease + ' · 자체개발·참고 ' + modes.self + ' · 스크리닝 아웃 ' + modes.out + ')' +
              ' · 매칭 <b>' + (ST.match_rows || 86) + '건</b> · 임대 리스팅 <b>' + LEASE.length + '</b>(임대 진행 중 ' + leaseGo + ')' +
              ' · 준공예정 <b>' + PIPE.length + '</b> · 기준일 <b>' + esc(AS_OF) + '</b></p>' +
          '</div>' +
          '<div class="dmd-top-actions">' +
            '<button type="button" class="dmd-btn" id="dmdBtnLayer" title="물건 지도에 물류 임대·준공예정 레이어를 켜고 지도 탭으로 이동">🗺️ 지도 레이어 켜기</button>' +
            '<button type="button" class="dmd-btn" id="dmdBtnCsv" title="현재 화면의 필터 결과를 CSV로 내려받기">📥 CSV</button>' +
          '</div>' +
        '</div>' +

        '<div class="dmd-notes">' +
          '<b>읽는 법</b>' +
          '<ul>' +
            '<li><b>매칭 점수</b> = 권역 40 + 규모 25 + 온도 15 + 시점 10 = 100점. 점수 위에 마우스를 올리면 항목별 내역이 보입니다. (세부 입지 40 / 같은 시·도 22 · 규모 0.5~1.5배 25 · 온도 일치 15 · 임대 진행 중 10 · 준공 2026 8 · 2027 5)</li>' +
            '<li><b>근거 등급</b> — A(공시·회사발표) · B(언론) · C(사내 검토·비공개) · D(추정). C·D는 계약 전 확인이 필요합니다. ' + infoTip('A 13 · B 5 · C 1 · D 2 — 화주 기준') + '</li>' +
            '<li><b>자체·기확보</b> — 쿠팡·다이소·무신사·BGF 등 화주가 직접 개발·확보한 물량은 <b>임차 후보에서 빼고</b> 별도 영역에 표기합니다(지역 수급 참고용).</li>' +
            '<li><b>한계</b> — ' + esc(LIMITS) + ' 출처는 공개 보도·공시·리포트와 Rsquare 25.4Q이며, 개인 이름·연락처는 싣지 않습니다.</li>' +
          '</ul>' +
        '</div>' +

        '<div class="dmd-kpi">' +
          '<div class="dmd-kpi-card"><div class="dmd-kpi-label">화주 수요</div>' +
            '<div class="dmd-kpi-val">' + DEMAND.length + '<small>개사</small></div>' +
            '<div class="dmd-kpi-sub">임차형 ' + modes.lease + ' · 자체개발 ' + modes.self + ' · 스크리닝 아웃 ' + modes.out + '</div></div>' +
          '<div class="dmd-kpi-card"><div class="dmd-kpi-label">임차 매칭</div>' +
            '<div class="dmd-kpi-val">' + (ST.match_rows || 86) + '<small>건</small></div>' +
            '<div class="dmd-kpi-sub">화주별 상위 3~5건 · 근거 A ' + evc.A + ' · B ' + evc.B + ' · C ' + evc.C + ' · D ' + evc.D + '</div></div>' +
          '<div class="dmd-kpi-card"><div class="dmd-kpi-label">임대 리스팅(즉시)</div>' +
            '<div class="dmd-kpi-val">' + LEASE.length + '<small>건</small></div>' +
            '<div class="dmd-kpi-sub">임대 진행 중 ' + leaseGo + ' · 수탁 모집 ' + ((ST.lease_status && ST.lease_status['수탁 모집 중']) || 0) + ' · 확인 필요 ' + ((ST.lease_status && ST.lease_status['확인 필요']) || 0) + '</div></div>' +
          '<div class="dmd-kpi-card"><div class="dmd-kpi-label">준공예정 파이프라인</div>' +
            '<div class="dmd-kpi-val">' + PIPE.length + '<small>건</small></div>' +
            '<div class="dmd-kpi-sub">2026 ' + (py['2026'] || 0) + ' · 2027 ' + (py['2027'] || 0) + ' · 2028 ' + (py['2028'] || 0) + ' · 미정 ' + (py['미정'] || 0) + '건</div></div>' +
        '</div>' +

        '<div class="dmd-tabs" role="tablist" aria-label="화주 수요 화면">' +
          '<button type="button" class="dmd-tab is-on" data-dmdtab="demand">화주 수요<span class="dmd-n">' + DEMAND.length + '</span></button>' +
          '<button type="button" class="dmd-tab" data-dmdtab="match">임차 매칭<span class="dmd-n">' + (ST.match_rows || 86) + '</span></button>' +
          '<button type="button" class="dmd-tab" data-dmdtab="supply">공급 — 임대·준공예정<span class="dmd-n">' + (LEASE.length + PIPE.length) + '</span></button>' +
          '<button type="button" class="dmd-tab" data-dmdtab="market">권역 수급·시장<span class="dmd-n">' + REGION.length + '</span></button>' +
        '</div>' +

        '<div class="dmd-filters" id="dmdFilters"></div>' +
        '<div id="dmdBody"></div>' +
      '</div>' +
      '<aside class="dmd-detail hidden" id="dmdDetail" aria-label="화주 상세"></aside>';

    bind();
    renderFilters();
    renderBody();
  }

  /* ─────────────────────────── 필터 영역 ─────────────────────────── */
  function renderFilters() {
    var f = $('#dmdFilters');
    if (!f) return;
    if (S.tab === 'demand') {
      var mc = { lease: 0, self: 0, out: 0 }, ec = { A: 0, B: 0, C: 0, D: 0 };
      DEMAND.forEach(function (d) {
        mc[modeKey(d.mode)]++;
        var k = String(d.ev || '').slice(0, 1).toUpperCase(); if (ec[k] != null) ec[k]++;
      });
      f.innerHTML =
        '<div class="dmd-frow">' +
          '<span class="dmd-search"><span class="dmd-sico">⌕</span>' +
            '<input id="dmdSearch" type="search" autocomplete="off" placeholder="화주 · 업종 · 임차유형 · 권역 · 근거 · 리스크 검색" value="' + esc(S.q) + '">' +
            '<button type="button" class="dmd-sclear' + (S.q ? '' : ' hidden') + '" id="dmdSearchClear" aria-label="검색어 지우기">×</button></span>' +
          '<button type="button" class="dmd-chip' + (S.mode === 'ALL' ? ' is-on' : '') + '" data-dmdmode="ALL">전체<span class="dmd-n">' + DEMAND.length + '</span></button>' +
          '<button type="button" class="dmd-chip' + (S.mode === 'lease' ? ' is-on' : '') + '" data-dmdmode="lease">임차형<span class="dmd-n">' + mc.lease + '</span></button>' +
          '<button type="button" class="dmd-chip' + (S.mode === 'self' ? ' is-on' : '') + '" data-dmdmode="self">자체개발·참고<span class="dmd-n">' + mc.self + '</span></button>' +
          '<button type="button" class="dmd-chip' + (S.mode === 'out' ? ' is-on' : '') + '" data-dmdmode="out">스크리닝 아웃<span class="dmd-n">' + mc.out + '</span></button>' +
          '<span class="dmd-count" id="dmdCount"></span>' +
        '</div>' +
        '<div class="dmd-frow">' +
          ['ALL', 'A', 'B', 'C', 'D'].map(function (k) {
            return '<button type="button" class="dmd-chip' + (S.ev === k ? ' is-on' : '') + '" data-dmdev="' + k + '">' +
              (k === 'ALL' ? '근거 전체' : '근거 ' + k) + (k === 'ALL' ? '' : '<span class="dmd-n">' + ec[k] + '</span>') + '</button>';
          }).join('') +
          '<button type="button" class="dmd-btn sm" id="dmdReset">필터 초기화</button>' +
        '</div>';
    } else if (S.tab === 'match') {
      f.innerHTML =
        '<div class="dmd-frow">' +
          '<span class="dmd-search"><span class="dmd-sico">⌕</span>' +
            '<input id="dmdSearch" type="search" autocomplete="off" placeholder="화주 · 후보 물건 · 주소 · 권역 · 온도 검색" value="' + esc(S.q) + '">' +
            '<button type="button" class="dmd-sclear' + (S.q ? '' : ' hidden') + '" id="dmdSearchClear" aria-label="검색어 지우기">×</button></span>' +
          '<select class="dmd-select" id="dmdMKind"><option value="ALL">유형 전체</option><option value="lease">임대 리스팅</option><option value="pipeline">준공예정</option></select>' +
          '<select class="dmd-select" id="dmdMMode"><option value="ALL">수요 구분 전체</option><option value="lease">임차형</option><option value="self">자체개발·참고</option></select>' +
          '<select class="dmd-select" id="dmdMEv"><option value="ALL">근거 전체</option><option value="A">근거 A</option><option value="B">근거 B</option><option value="C">근거 C</option><option value="D">근거 D</option></select>' +
          '<button type="button" class="dmd-btn sm" id="dmdReset">필터 초기화</button>' +
          '<span class="dmd-count" id="dmdCount"></span>' +
        '</div>';
    } else if (S.tab === 'supply') {
      if (S.sup === 'lease') {
        f.innerHTML =
          '<div class="dmd-frow">' +
            '<span class="dmd-search"><span class="dmd-sico">⌕</span>' +
              '<input id="dmdSearch" type="search" autocomplete="off" placeholder="물건명 · 주소 · 권역 검색" value="' + esc(S.lq) + '">' +
              '<button type="button" class="dmd-sclear' + (S.lq ? '' : ' hidden') + '" id="dmdSearchClear" aria-label="검색어 지우기">×</button></span>' +
            '<button type="button" class="dmd-chip is-on" data-dmdsup="lease">임대 리스팅<span class="dmd-n">' + LEASE.length + '</span></button>' +
            '<button type="button" class="dmd-chip" data-dmdsup="pipe">준공예정<span class="dmd-n">' + PIPE.length + '</span></button>' +
            '<span class="dmd-count" id="dmdCount"></span>' +
          '</div>' +
          '<div class="dmd-frow">' +
            ['ALL', '임대 진행 중', '수탁 모집 중', '확인 필요'].map(function (k) {
              var n = k === 'ALL' ? LEASE.length : LEASE.filter(function (r) { return r.status === k; }).length;
              return '<button type="button" class="dmd-chip' + (S.lstatus === k ? ' is-on' : '') + '" data-dmdls="' + esc(k) + '">' +
                (k === 'ALL' ? '상태 전체' : esc(k)) + '<span class="dmd-n">' + n + '</span></button>';
            }).join('') +
            '<select class="dmd-select" id="dmdLTemp"><option value="ALL">온도 전체</option><option value="상온">상온</option><option value="저온">저온</option><option value="복합">복합</option><option value="미상">미상</option></select>' +
            '<select class="dmd-select" id="dmdLRegion"><option value="ALL">권역 전체</option>' +
              regionsOf(LEASE).map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + '</option>'; }).join('') + '</select>' +
            '<label style="font-size:11.6px;color:var(--text-2)">임대가용 <input id="dmdLMin" type="number" min="0" step="500" value="' + esc(S.lmin) + '" placeholder="0" style="width:78px;height:30px;border:1px solid var(--line);border-radius:7px;padding:0 6px;font-family:inherit"> 평 이상</label>' +
            '<button type="button" class="dmd-btn sm" id="dmdReset">필터 초기화</button>' +
          '</div>';
      } else {
        f.innerHTML =
          '<div class="dmd-frow">' +
            '<span class="dmd-search"><span class="dmd-sico">⌕</span>' +
              '<input id="dmdSearch" type="search" autocomplete="off" placeholder="물건명 · 주소 · 소유주체 검색" value="' + esc(S.pq) + '">' +
              '<button type="button" class="dmd-sclear' + (S.pq ? '' : ' hidden') + '" id="dmdSearchClear" aria-label="검색어 지우기">×</button></span>' +
            '<button type="button" class="dmd-chip" data-dmdsup="lease">임대 리스팅<span class="dmd-n">' + LEASE.length + '</span></button>' +
            '<button type="button" class="dmd-chip is-on" data-dmdsup="pipe">준공예정<span class="dmd-n">' + PIPE.length + '</span></button>' +
            '<span class="dmd-count" id="dmdCount"></span>' +
          '</div>' +
          '<div class="dmd-frow">' +
            ['ALL', '2026', '2027', '2028', '미정'].map(function (k) {
              var n = k === 'ALL' ? PIPE.length : PIPE.filter(function (r) { return (r.y ? String(r.y) : '미정') === k; }).length;
              return '<button type="button" class="dmd-chip' + (S.pyear === k ? ' is-on' : '') + '" data-dmdpy="' + k + '">' +
                (k === 'ALL' ? '준공시기 전체' : (k === '미정' ? '준공 미정' : k + '년')) + '<span class="dmd-n">' + n + '</span></button>';
            }).join('') +
            '<select class="dmd-select" id="dmdPTemp"><option value="ALL">온도 전체</option><option value="상온">상온</option><option value="저온">저온</option><option value="상온/저온">상온/저온</option><option value="미상">미상</option></select>' +
            '<select class="dmd-select" id="dmdPRegion"><option value="ALL">세부 권역 전체</option>' +
              subsOf(PIPE).map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + '</option>'; }).join('') + '</select>' +
            '<label style="font-size:11.6px;color:var(--text-2)">연면적 <input id="dmdPMin" type="number" min="0" step="1000" value="' + esc(S.pmin) + '" placeholder="0" style="width:84px;height:30px;border:1px solid var(--line);border-radius:7px;padding:0 6px;font-family:inherit"> 평 이상</label>' +
            '<button type="button" class="dmd-btn sm" id="dmdReset">필터 초기화</button>' +
          '</div>';
      }
    } else {
      f.innerHTML = '<div class="dmd-frow"><span class="dmd-dim" style="font-size:12px">권역별 임대 공급·준공예정 물량과 시장지표, 출처·한계를 정리했습니다.</span>' +
        '<button type="button" class="dmd-btn sm" id="dmdBtnLayer2" style="margin-left:auto">🗺️ 지도 레이어</button></div>';
    }
    var sel = { dmdLTemp: S.ltemp, dmdLRegion: S.lregion, dmdPTemp: S.ptemp, dmdPRegion: S.pregion, dmdMKind: S.mkind, dmdMMode: S.mmode, dmdMEv: S.mev };
    Object.keys(sel).forEach(function (id) { var el = $('#' + id); if (el && sel[id]) el.value = sel[id]; });
    bindFilters();
  }

  function bindFilters() {
    var q = $('#dmdSearch');
    if (q) {
      var t = null;
      q.addEventListener('input', function () {
        clearTimeout(t);
        var v = q.value;
        t = setTimeout(function () {
          if (S.tab === 'demand' || S.tab === 'match') S.q = v; else if (S.sup === 'lease') S.lq = v; else S.pq = v;
          renderBody();
          var c = $('#dmdSearchClear'); if (c) c.classList.toggle('hidden', !v);
        }, 130);
      });
      q.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
        e.preventDefault(); clearTimeout(t);
        if (S.tab === 'demand' || S.tab === 'match') S.q = q.value; else if (S.sup === 'lease') S.lq = q.value; else S.pq = q.value;
        renderBody();
      });
    }
    var sc = $('#dmdSearchClear');
    if (sc) sc.addEventListener('click', function () {
      if (q) q.value = '';
      if (S.tab === 'demand' || S.tab === 'match') S.q = ''; else if (S.sup === 'lease') S.lq = ''; else S.pq = '';
      sc.classList.add('hidden'); renderBody();
    });
    var rs = $('#dmdReset');
    if (rs) rs.addEventListener('click', function () {
      if (S.tab === 'demand') { S.q = ''; S.mode = 'ALL'; S.ev = 'ALL'; }
      else if (S.tab === 'match') { S.q = ''; S.mkind = 'ALL'; S.mmode = 'ALL'; S.mev = 'ALL'; }
      else if (S.sup === 'lease') { S.lq = ''; S.lstatus = 'ALL'; S.ltemp = 'ALL'; S.lregion = 'ALL'; S.lmin = ''; }
      else { S.pq = ''; S.pyear = 'ALL'; S.ptemp = 'ALL'; S.pregion = 'ALL'; S.pmin = ''; }
      renderFilters(); renderBody();
    });
    ['dmdLTemp:ltemp', 'dmdLRegion:lregion', 'dmdPTemp:ptemp', 'dmdPRegion:pregion', 'dmdMKind:mkind', 'dmdMMode:mmode', 'dmdMEv:mev'].forEach(function (pair) {
      var p = pair.split(':'), el = $('#' + p[0]);
      if (el) el.addEventListener('change', function () { S[p[1]] = el.value; renderBody(); });
    });
    var lm = $('#dmdLMin'); if (lm) lm.addEventListener('change', function () { S.lmin = lm.value; renderBody(); });
    var pm = $('#dmdPMin'); if (pm) pm.addEventListener('change', function () { S.pmin = pm.value; renderBody(); });
    var l2 = $('#dmdBtnLayer2'); if (l2) l2.addEventListener('click', function () { toggleLayerAndGo(); });
  }

  /* ─────────────────────────── 본문 ─────────────────────────── */
  function renderBody() {
    var body = $('#dmdBody');
    if (!body) return;
    if (S.tab === 'demand') return renderDemand(body);
    if (S.tab === 'match') return renderMatch(body);
    if (S.tab === 'supply') return S.sup === 'lease' ? renderLease(body) : renderPipe(body);
    return renderMarket(body);
  }

  function dText(d) {
    return [d.shipper, d.sector, d.dtype, d.region_label, d.size_note, d.temp, d.timing, d.ev_note, d.risk, d.mode].join(' ').toLowerCase();
  }
  function filteredDemand() {
    var q = S.q.trim().toLowerCase();
    return DEMAND.filter(function (d) {
      if (S.mode !== 'ALL' && modeKey(d.mode) !== S.mode) return false;
      if (S.ev !== 'ALL' && String(d.ev || '').toUpperCase() !== S.ev) return false;
      if (q && dText(d).indexOf(q) < 0) return false;
      return true;
    });
  }

  function renderDemand(body) {
    var rows = filteredDemand();
    var cnt = $('#dmdCount');
    if (cnt) cnt.innerHTML = '결과 <b>' + rows.length + '</b> / ' + DEMAND.length + '개사';
    if (!rows.length) { body.innerHTML = '<div class="dmd-empty">조건에 맞는 화주가 없습니다. 필터를 초기화해 보세요.</div>'; return; }
    body.innerHTML = '<div class="dmd-cards">' + rows.map(function (d) {
      return '<button type="button" class="dmd-card' + (S.sel === d.id ? ' is-sel' : '') + '" data-dmdid="' + esc(d.id) + '">' +
        '<span class="dmd-c-top">' +
          '<span class="dmd-c-name">' + esc(d.shipper) + '</span>' +
          '<span class="dmd-c-sector">' + esc(d.sector || '') + '</span>' +
          '<span style="margin-left:auto;display:inline-flex;gap:4px">' + evBadge(d.ev) + modeBadge(d.mode) + '</span>' +
        '</span>' +
        '<span class="dmd-c-dtype">' + esc(d.dtype || '') + '</span>' +
        '<span class="dmd-c-meta">' +
          '<span>권역 <b>' + esc(d.region_label || '-') + '</b></span>' +
          '<span>규모 <b>' + (isNum(d.size_py) ? fmt(d.size_py, 0) + '평' : '미공개') + '</b></span>' +
          '<span>온도 <b>' + esc(d.temp || '-') + '</b></span>' +
          '<span>시점 <b>' + esc(d.timing || '-') + '</b></span>' +
        '</span>' +
        (d.risk ? '<span class="dmd-c-risk">⚠ ' + esc(String(d.risk).slice(0, 88)) + (String(d.risk).length > 88 ? '…' : '') + '</span>' : '') +
        '<span class="dmd-c-foot">' +
          '<span class="dmd-dim" style="font-size:10.8px">' + clip(d.src, 44) + '</span>' +
          '<span class="dmd-c-cnt">임차 후보 <b>' + (d.cand_cnt || 0) + '</b>건' + (d.own_cnt ? ' · 자체·기확보 ' + d.own_cnt + '건' : '') + '</span>' +
        '</span>' +
      '</button>';
    }).join('') + '</div>';
  }

  function allCands() {
    var out = [];
    MATCH.forEach(function (m) {
      (m.candidates || []).forEach(function (c) { out.push({ m: m, c: c }); });
    });
    return out;
  }
  function renderMatch(body) {
    var q = S.q.trim().toLowerCase();
    var rows = allCands().filter(function (x) {
      if (S.mkind !== 'ALL' && x.c.kind !== S.mkind) return false;
      if (S.mmode !== 'ALL' && modeKey(x.m.mode) !== S.mmode) return false;
      if (S.mev !== 'ALL' && String(x.m.ev || '').toUpperCase() !== S.mev) return false;
      if (q) {
        var hay = [x.m.shipper, x.m.sector, x.c.name, x.c.address, x.c.region, x.c.temp, x.c.status, x.m.mode].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(function (a, b) { return (b.c.score || 0) - (a.c.score || 0); });
    var cnt = $('#dmdCount');
    if (cnt) cnt.innerHTML = '결과 <b>' + rows.length + '</b> / ' + allCands().length + '건';
    if (!rows.length) { body.innerHTML = '<div class="dmd-empty">조건에 맞는 매칭이 없습니다.</div>'; return; }
    var head = '<thead><tr><th>화주</th><th>근거</th><th>후보 물건</th><th>유형</th><th>권역</th><th>면적(평)</th><th>임대가</th><th>온도</th><th>상태</th><th>점수' + infoTip('권역 40 + 규모 25 + 온도 15 + 시점 10 = 100점. 점수 위에 마우스를 올리면 내역이 보입니다.') + '</th></tr></thead>';
    var tb = rows.map(function (x) {
      var c = x.c;
      return '<tr>' +
        '<td><span class="dmd-nm" data-dmdid="' + esc(x.m.demand) + '">' + esc(x.m.shipper) + '</span>' +
          '<span class="dmd-sub">' + esc(modeLabel(x.m.mode)) + ' · ' + esc(x.m.dtype || '') + '</span></td>' +
        '<td>' + evBadge(x.m.ev) + '</td>' +
        '<td><b>' + esc(c.name || '-') + '</b><span class="dmd-sub">' + esc(c.address || c.region || '') + '</span></td>' +
        '<td>' + kindBadge(c.kind) + '</td>' +
        '<td>' + esc(c.region || '-') + '</td>' +
        '<td class="num">' + (isNum(c.area_py) ? fmt(c.area_py, 0) : '<span class="dmd-dim">-</span>') + '</td>' +
        '<td class="num">' + rentCell(c.rent) + '</td>' +
        '<td>' + esc(c.temp || '-') + '</td>' +
        '<td>' + statBadge(c.status) + '</td>' +
        '<td class="num">' + scoreCell(c) + '<div class="dmd-parts">' + scoreParts(c) + '</div></td>' +
      '</tr>';
    }).join('');
    body.innerHTML = '<div class="dmd-tablewrap"><table class="dmd-table">' + head + '<tbody>' + tb + '</tbody></table></div>';
  }

  function filteredLease() {
    var q = S.lq.trim().toLowerCase(), min = Number(S.lmin) || 0;
    return LEASE.filter(function (r) {
      if (S.lstatus !== 'ALL' && r.status !== S.lstatus) return false;
      if (S.ltemp !== 'ALL' && r.temp !== S.ltemp) return false;
      if (S.lregion !== 'ALL' && r.region !== S.lregion) return false;
      if (min && !(Number(r.avail_py) >= min)) return false;
      if (q) {
        var hay = [r.name, r.address, r.region, r.temp, r.status, r.price_info, r.notes].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(function (a, b) { return (Number(b.avail_py) || 0) - (Number(a.avail_py) || 0); });
  }
  function renderLease(body) {
    var rows = filteredLease();
    var cnt = $('#dmdCount');
    if (cnt) cnt.innerHTML = '결과 <b>' + rows.length + '</b> / ' + LEASE.length + '건';
    if (!rows.length) { body.innerHTML = '<div class="dmd-empty">조건에 맞는 임대 리스팅이 없습니다.</div>'; return; }
    var head = '<thead><tr><th>물건 · 주소</th><th>권역</th><th>임대가용(평)</th><th>임대가(원/평/월)</th><th>온도</th><th>상태</th><th>갱신</th><th>지도</th></tr></thead>';
    var tb = rows.slice(0, 400).map(function (r) {
      return '<tr>' +
        '<td><b>' + esc(r.name || '-') + '</b><span class="dmd-sub">' + esc(r.address || '') + '</span></td>' +
        '<td>' + esc(r.region || '-') + '</td>' +
        '<td class="num"><b>' + (isNum(r.avail_py) ? fmt(r.avail_py, 0) : '-') + '</b></td>' +
        '<td class="num">' + rentCell(r.rent) + '</td>' +
        '<td>' + esc(r.temp || '-') + '</td>' +
        '<td>' + statBadge(r.status) + '</td>' +
        '<td>' + esc(String(r.updated || '').slice(0, 10) || '-') + '</td>' +
        '<td><button type="button" class="dmd-mini" data-dmdmap="' + esc(r.id) + '" data-dmdkind="lease">지도</button></td>' +
      '</tr>';
    }).join('');
    body.innerHTML = '<div class="dmd-tablewrap"><table class="dmd-table">' + head + '<tbody>' + tb + '</tbody></table>' +
      (rows.length > 400 ? '<div class="dmd-empty">' + rows.length + '건 중 400건 표시 — 검색·필터로 좁혀 보세요.</div>' : '') + '</div>';
  }

  function filteredPipe() {
    var q = S.pq.trim().toLowerCase(), min = Number(S.pmin) || 0;
    return PIPE.filter(function (r) {
      var yk = r.y ? String(r.y) : '미정';
      if (S.pyear !== 'ALL' && yk !== S.pyear) return false;
      if (S.ptemp !== 'ALL' && r.temp !== S.ptemp) return false;
      if (S.pregion !== 'ALL' && r.sub !== S.pregion) return false;
      if (min && !(Number(r.gfa_py) >= min)) return false;
      if (q) {
        var hay = [r.name, r.addr, r.owner, r.prog, r.temp].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(function (a, b) {
      var ya = a.y || 9999, yb = b.y || 9999;
      if (ya !== yb) return ya - yb;
      return (Number(b.gfa_py) || 0) - (Number(a.gfa_py) || 0);
    });
  }
  function renderPipe(body) {
    var rows = filteredPipe();
    var cnt = $('#dmdCount');
    if (cnt) cnt.innerHTML = '결과 <b>' + rows.length + '</b> / ' + PIPE.length + '건' +
      (ST.pipe_coord_missing ? ' <span class="dmd-dim">(좌표 미확인 ' + ST.pipe_coord_missing + '건은 지도 제외)</span>' : '');
    if (!rows.length) { body.innerHTML = '<div class="dmd-empty">조건에 맞는 준공예정 물건이 없습니다.</div>'; return; }
    var head = '<thead><tr><th>준공</th><th>물건 · 주소</th><th>권역</th><th>대지(평)</th><th>연면적(평)</th><th>온도</th><th>소유·시행</th><th>25.4Q 공정</th><th>지도</th></tr></thead>';
    var tb = rows.slice(0, 500).map(function (r) {
      return '<tr>' +
        '<td><b>' + (isNum(Number(r.y)) && Number(r.y) > 2000 ? esc(String(r.y)) + '년' + (r.q ? ' ' + esc(r.q) : '') : '<span class="dmd-badge gray">미정</span>') + '</b></td>' +
        '<td><b>' + esc(r.name || '-') + '</b><span class="dmd-sub">' + esc(r.addr || '') + '</span></td>' +
        '<td>' + esc(r.region || '-') + (r.sub ? '<span class="dmd-sub">' + esc(r.sub) + '</span>' : '') + '</td>' +
        '<td class="num">' + (isNum(r.land_py) ? fmt(r.land_py, 0) : '<span class="dmd-dim">-</span>') + '</td>' +
        '<td class="num"><b>' + (isNum(r.gfa_py) ? fmt(r.gfa_py, 0) : '-') + '</b></td>' +
        '<td>' + esc(r.temp || '-') + '</td>' +
        '<td>' + clip(r.owner, 18) + '</td>' +
        '<td>' + clip(r.prog, 26) + '</td>' +
        '<td><button type="button" class="dmd-mini" data-dmdmap="' + esc(r.id) + '" data-dmdkind="pipe"' + (r.lat ? '' : ' disabled title="좌표 미확인"') + '>지도</button></td>' +
      '</tr>';
    }).join('');
    body.innerHTML = '<div class="dmd-tablewrap"><table class="dmd-table">' + head + '<tbody>' + tb + '</tbody></table>' +
      (rows.length > 500 ? '<div class="dmd-empty">' + rows.length + '건 중 500건 표시 — 필터로 좁혀 보세요.</div>' : '') + '</div>';
  }

  function renderMarket(body) {
    var mk = MKT || {};
    var marketKeys = [
      ['수도권_공실률', '수도권 공실률'], ['수도권_상온임대료', '수도권 상온 임대료'], ['수도권_신규공급', '수도권 신규 공급'],
      ['인허가_착공', '인허가·착공'], ['알스퀘어_상온', '알스퀘어 상온(26 상반기)'], ['알스퀘어_저온', '알스퀘어 저온(26 상반기)'], ['시사점', '시사점']
    ];
    var regRows = REGION.slice().sort(function (a, b) { return (b.lease_cnt || 0) - (a.lease_cnt || 0); }).map(function (r) {
      return '<tr>' +
        '<td><b>' + esc(r.region) + '</b></td>' +
        '<td class="num">' + fmt(r.lease_cnt) + '</td>' +
        '<td class="num">' + fmt(r.lease_avail_py) + '</td>' +
        '<td class="num">' + (isNum(r.rent_median) ? fmt(r.rent_median) : '<span class="dmd-dim">-</span>') + '</td>' +
        '<td class="num">' + fmt(r.pipe_cnt) + '</td>' +
        '<td class="num">' + fmt(r.pipe26_py) + '</td>' +
        '<td class="num">' + fmt(r.pipe27_py) + '</td>' +
        '<td class="num">' + fmt(r.pipe28_py) + '</td>' +
        '<td class="num">' + fmt(r.pipe_und_py) + '</td>' +
        '<td class="num">' + fmt(r.demand_cnt) + '</td>' +
      '</tr>';
    }).join('');
    body.innerHTML =
      '<div class="dmd-grid2">' +
        '<div class="dmd-panel">' +
          '<h3>권역별 수급 — 임대 공급 · 준공예정 · 수요</h3>' +
          '<div class="dmd-tablewrap" style="box-shadow:none">' +
            '<table class="dmd-table"><thead><tr><th>권역</th><th>임대(건)</th><th>임대가용(평)</th><th>중앙 임대가' + infoTip('원/평/월 · 임대가가 표기된 리스팅의 중앙값') + '</th><th>준공예정(건)</th><th>2026(평)</th><th>2027(평)</th><th>2028(평)</th><th>준공 미정(평)</th><th>수요(화주)</th></tr></thead><tbody>' + regRows + '</tbody></table>' +
          '</div>' +
          '<p class="dmd-dim" style="font-size:10.8px;margin:6px 2px 0">임대가용 합계는 임대가용면적이 표기된 리스팅 기준입니다. 준공예정 면적은 연면적(gfa_py) 합계.</p>' +
        '</div>' +
        '<div class="dmd-panel">' +
          '<h3>시장지표 — 2026 3Q</h3>' +
          '<div class="dmd-mkt">' + marketKeys.filter(function (k) { return mk[k[0]]; }).map(function (k) {
            return '<div class="dmd-mkt-card"><div class="k">' + esc(k[1]) + '</div><div class="v">' + esc(mk[k[0]]) + '</div></div>';
          }).join('') + '</div>' +
          '<h3 style="margin-top:14px">출처 · 한계</h3>' +
          '<p class="dmd-quote">' + esc(LIMITS) + '</p>' +
          '<ul class="dmd-src">' + SRC.map(function (s) {
            return '<li>' + (s[1] ? '<a href="' + esc(s[1]) + '" target="_blank" rel="noopener">' + esc(s[0]) + '</a>' : esc(s[0])) +
              '<span class="dmd-src-meta">' + esc([s[3], s[2]].filter(Boolean).join(' · ')) + '</span></li>';
          }).join('') + '</ul>' +
        '</div>' +
      '</div>';
  }

  /* ─────────────────────────── 상세 패널 ─────────────────────────── */
  function openDetail(id) {
    var d = demandOf(id), m = matchOf(id);
    var el = $('#dmdDetail');
    if (!d || !el) return;
    S.sel = id;
    $$('#dmdBody .dmd-card').forEach(function (c) { c.classList.toggle('is-sel', c.getAttribute('data-dmdid') === id); });

    var cands = (m && m.candidates) || [];
    var owns = (m && m.own_projects) || [];
    el.innerHTML =
      '<div class="dmd-detail-head">' +
        '<div><h3>' + esc(d.shipper) + '</h3>' +
          '<div class="dmd-detail-sub">' + esc(d.sector || '') + ' · ' + esc(d.dtype || '') + '</div></div>' +
        '<button type="button" class="dmd-detail-x" data-dmdclose aria-label="닫기">×</button>' +
      '</div>' +
      '<div style="margin-top:6px;display:flex;gap:4px;flex-wrap:wrap">' + evBadge(d.ev) + modeBadge(d.mode) +
        '<span class="dmd-badge gray">매칭 ' + cands.length + '건</span>' +
        (owns.length ? '<span class="dmd-badge mb-self">자체·기확보 ' + owns.length + '</span>' : '') + '</div>' +

      '<div class="dmd-dsec"><h4>수요 내용</h4><dl class="dmd-kv">' +
        '<dt>권역</dt><dd>' + esc(d.region_label || '-') + '</dd>' +
        '<dt>규모</dt><dd>' + (isNum(d.size_py) ? '<b>' + fmt(d.size_py, 0) + '평</b>' : '미공개') + (d.size_note ? '<br><span class="dmd-dim">' + esc(d.size_note) + '</span>' : '') + '</dd>' +
        '<dt>온도</dt><dd>' + esc(d.temp || '-') + '</dd>' +
        '<dt>시점</dt><dd>' + esc(d.timing || '-') + '</dd>' +
        '<dt>임차유형</dt><dd>' + esc(d.mode || '-') + '</dd>' +
        '<dt>근거</dt><dd>' + esc(d.ev_note || '-') + '</dd>' +
        '<dt>출처</dt><dd>' + esc(d.src || '-') + '</dd>' +
      '</dl></div>' +

      (d.risk ? '<div class="dmd-dsec"><h4>리스크 · 유의</h4><p class="dmd-quote">' + esc(d.risk) + '</p>' +
        (d.db ? '<p class="dmd-quote dmd-dim" style="margin-top:4px">참고: ' + esc(d.db) + '</p>' : '') + '</div>' : '') +

      '<div class="dmd-dsec"><h4>임차 후보 ' + cands.length + '건 <span class="dmd-dim" style="font-weight:600">— 점수 내역 포함</span></h4>' +
        (cands.length ? cands.map(function (c) {
          return '<div class="dmd-cand">' +
            '<div class="dmd-cand-h"><b style="color:var(--muted);font-size:11px">' + (c.rank || '') + '.</b>' +
              '<span class="dmd-nm">' + esc(c.name || '-') + '</span>' + kindBadge(c.kind) + '</div>' +
            '<div class="dmd-cand-meta">' + esc([c.region, isNum(c.area_py) ? fmt(c.area_py, 0) + '평' : '', c.rent ? fmt(c.rent, 0) + '원/평/월' : '', c.temp, c.status].filter(Boolean).join(' · ')) + '</div>' +
            (c.address ? '<div class="dmd-cand-meta dmd-dim" style="font-size:10.6px">' + esc(c.address) + '</div>' : '') +
            '<div class="dmd-cand-meta" style="margin-top:4px">' + scoreCell(c) + '<span class="dmd-dim" style="font-size:10.6px"> / 100</span></div>' +
            '<div class="dmd-parts">' + scoreParts(c) + '</div>' +
            '<div class="dmd-cand-reason">' + esc(c.reasons || '') + (c.cautions ? '<br>⚠ ' + esc(c.cautions) : '') + '</div>' +
            '<div class="dmd-cand-actions">' +
              '<button type="button" class="dmd-mini" data-dmdmap="' + esc(c.sid) + '" data-dmdkind="' + esc(c.kind) + '"' +
                ((c.lat && c.lng) ? '' : ' disabled title="좌표 미확인 — 주소로 카카오맵에서 확인하세요"') + '>🗺️ 지도</button>' +
              '<button type="button" class="dmd-mini" data-dmdkakao="' + esc(c.address || c.name || '') + '">카카오맵 주소 검색</button>' +
            '</div>' +
          '</div>';
        }).join('') : '<p class="dmd-quote dmd-dim">임차 후보가 없습니다.</p>') +
      '</div>' +

      (owns.length ? '<div class="dmd-dsec"><h4>자체·기확보 물량 <span class="dmd-dim" style="font-weight:600">— 임차 후보에서 제외</span></h4><div class="dmd-own">' +
        '<div class="dmd-own-h">🏗️ 화주가 직접 개발·확보한 물량(지역 수급 참고용)</div>' +
        owns.map(function (p) {
          return '<div class="dmd-own-item"><b>' + esc(p.name || '-') + '</b> <span class="dmd-badge mb-self">자체·기확보</span><br>' +
            esc([p.region, isNum(p.area_py) ? fmt(p.area_py, 0) + '평' : '', p.status, p.owner].filter(Boolean).join(' · ')) +
            (p.address ? '<br><span class="dmd-dim">' + esc(p.address) + '</span>' : '') + '</div>';
        }).join('') + '</div></div>' : '') +

      (m && m.known_link ? '<div class="dmd-dsec"><h4>확인된 링크(추정 포함)</h4><p class="dmd-quote">' + esc(m.known_link) + '</p></div>' : '');

    el.classList.remove('hidden');
    el.scrollTop = 0;
  }
  function closeDetail() {
    var el = $('#dmdDetail');
    if (el) { el.classList.add('hidden'); el.innerHTML = ''; }
    S.sel = null;
    $$('#dmdBody .dmd-card.is-sel').forEach(function (c) { c.classList.remove('is-sel'); });
  }

  /* ─────────────────────────── 이벤트 ─────────────────────────── */
  function bind() {
    var host = $('#demandView');
    host.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('[data-dmdclose]')) { closeDetail(); return; }

      var tab = t.closest('[data-dmdtab]');
      if (tab) {
        closeDetail();
        S.tab = tab.getAttribute('data-dmdtab');
        $$('#demandView .dmd-tab').forEach(function (b) { b.classList.toggle('is-on', b === tab); });
        renderFilters(); renderBody(); return;
      }
      var mode = t.closest('[data-dmdmode]');
      if (mode) { S.mode = mode.getAttribute('data-dmdmode'); renderFilters(); renderBody(); return; }
      var ev = t.closest('[data-dmdev]');
      if (ev) { S.ev = ev.getAttribute('data-dmdev'); renderFilters(); renderBody(); return; }
      var sup = t.closest('[data-dmdsup]');
      if (sup) { S.sup = sup.getAttribute('data-dmdsup'); renderFilters(); renderBody(); return; }
      var ls = t.closest('[data-dmdls]');
      if (ls) { S.lstatus = ls.getAttribute('data-dmdls'); renderFilters(); renderBody(); return; }
      var py = t.closest('[data-dmdpy]');
      if (py) { S.pyear = py.getAttribute('data-dmdpy'); renderFilters(); renderBody(); return; }

      var mapb = t.closest('[data-dmdmap]');
      if (mapb) { goMapById(mapb.getAttribute('data-dmdmap'), mapb.getAttribute('data-dmdkind')); return; }
      var kk = t.closest('[data-dmdkakao]');
      if (kk) {
        window.open('https://map.kakao.com/?q=' + encodeURIComponent(kk.getAttribute('data-dmdkakao')), '_blank', 'noopener');
        return;
      }
      var idEl = t.closest('[data-dmdid]');
      if (idEl) { openDetail(idEl.getAttribute('data-dmdid')); return; }
      var card = t.closest('.dmd-card');
      if (card) { openDetail(card.getAttribute('data-dmdid')); return; }
    });

    $('#dmdBtnCsv').addEventListener('click', exportCsv);
    $('#dmdBtnLayer').addEventListener('click', toggleLayerAndGo);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDetail(); });
  }

  /* ─────────────────────────── CSV ─────────────────────────── */
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function download(name, rows) {
    var csv = '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    var d = new Date();
    a.download = name + '_' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }
  function exportCsv() {
    if (S.tab === 'demand') {
      var rows = [['화주', '업종', '임차유형', '수요구분', '근거', '권역', '규모(평)', '온도', '시점', '임차후보(건)', '자체기확보(건)', '출처', '리스크']];
      filteredDemand().forEach(function (d) {
        rows.push([d.shipper, d.sector, d.dtype, modeLabel(d.mode), d.ev, d.region_label, d.size_py, d.temp, d.timing, d.cand_cnt, d.own_cnt, d.src, d.risk]);
      });
      download('딜브릿지_화주수요', rows);
    } else if (S.tab === 'match') {
      var rows2 = [['화주', '수요구분', '근거', '후보', '유형', '권역', '주소', '면적(평)', '임대가(원/평/월)', '온도', '상태', '점수', '권역점', '규모점', '온도점', '시점점']];
      allCands().forEach(function (x) {
        var p = x.c.parts || {};
        rows2.push([x.m.shipper, modeLabel(x.m.mode), x.m.ev, x.c.name, x.c.kind === 'pipeline' ? '준공예정' : '임대', x.c.region, x.c.address, x.c.area_py, x.c.rent, x.c.temp, x.c.status, x.c.score, p.region, p.size, p.temp, p.timing]);
      });
      download('딜브릿지_임차매칭', rows2);
    } else if (S.tab === 'supply' && S.sup === 'lease') {
      var rows3 = [['물건', '주소', '권역', '임대가용(평)', '임대가(원/평/월)', '온도', '상태', '갱신']];
      filteredLease().forEach(function (r) { rows3.push([r.name, r.address, r.region, r.avail_py, r.rent, r.temp, r.status, r.updated]); });
      download('딜브릿지_물류임대리스팅', rows3);
    } else if (S.tab === 'supply') {
      var rows4 = [['준공연도', '분기', '물건', '주소', '권역', '대지(평)', '연면적(평)', '온도', '소유·시행', '공정', '좌표']];
      filteredPipe().forEach(function (r) { rows4.push([r.y || '미정', r.q, r.name, r.addr, r.region, r.land_py, r.gfa_py, r.temp, r.owner, r.prog, r.lat ? '근사' : '미확인']); });
      download('딜브릿지_물류준공예정', rows4);
    } else {
      var rows5 = [['권역', '임대(건)', '임대가용(평)', '중앙임대가', '준공예정(건)', '2026(평)', '2027(평)', '2028(평)', '미정(평)', '수요(화주)']];
      REGION.forEach(function (r) { rows5.push([r.region, r.lease_cnt, r.lease_avail_py, r.rent_median, r.pipe_cnt, r.pipe26_py, r.pipe27_py, r.pipe28_py, r.pipe_und_py, r.demand_cnt]); });
      download('딜브릿지_물류권역수급', rows5);
    }
    toast('CSV를 내려받았습니다.');
  }

  /* ───────────────────── 물건 지도: 📦 물류 공급 레이어 ───────────────────── */
  var LKEY = 'nai-map:dmd-layers:v2';   /* 2026-12-08 v2 — 기본 OFF·접힘 */
  var LS = (function () {
    try { var x = localStorage.getItem(LKEY); return x ? JSON.parse(x) : null; } catch (e) { return null; }
  })() || {};
  var L = {
    lease: Array.isArray(LS.lease) ? LS.lease : [],
    pipe: Array.isArray(LS.pipe) ? LS.pipe : [],
    collapsed: LS.collapsed === undefined ? true : !!LS.collapsed
  };
  var M = { map: null, overlays: [], panel: null, info: null };

  /* 📦 화주 수요는 관리자·내부(CM팀) 전용 (2026-12-02) — 탭과 같은 규칙(app.js canSeeInternalOps).
     지도 레이어 패널·오버레이도 같은 규칙으로 막습니다. */
  function allowed() {
    return !!(window.naiMap && window.naiMap.canSeeInternalOps && window.naiMap.canSeeInternalOps());
  }
  function dropPanel() {
    if (M.panel) { try { if (M.panel.parentNode) M.panel.parentNode.removeChild(M.panel); } catch (e) { /* noop */ } M.panel = null; }
    var stale = document.getElementById('dmdLayerPanel');
    if (stale && stale.parentNode) { try { stale.parentNode.removeChild(stale); } catch (e2) { /* noop */ } }
  }
  function refreshLayer() {
    if (!allowed()) { dropPanel(); clearOverlays(); M.map = null; return; }
    buildLayerPanel();
    draw(false);
  }

  function saveL() { try { localStorage.setItem(LKEY, JSON.stringify(L)); } catch (e) { /* noop */ } }
  function mapState() { return (window.naiMap && window.naiMap.state) ? window.naiMap.state : null; }
  function pipeKey(r) { return r.y ? String(r.y) : '미정'; }

  function buildLayerPanel() {
    if (!allowed()) { dropPanel(); return; }
    if (M.panel && document.body.contains(M.panel)) return;
    /* 🗺️ 2026-12-20 — 지도 위 우측 플로팅 패널 대신 상단 탭 [🗺️ 레이어] 팝오버 안에 붙입니다 */
    var pop = document.getElementById('dbLayerPopBody');
    var host = document.getElementById('dbLayerPopAdmin') || pop || document.querySelector('.map-area');
    var inPop = !!pop;
    if (!host) return;
    var el = document.createElement('div');
    el.className = 'dmd-layer' + (!inPop && L.collapsed ? ' dmd-collapsed' : '');
    el.id = 'dmdLayerPanel';
    var statuses = ['임대 진행 중', '수탁 모집 중', '확인 필요'];
    var years = ['2026', '2027', '2028', '미정'];
    el.innerHTML =
      '<div class="dmd-layer-head" id="dmdLayerHead" title="물류 임대·준공예정 레이어 접기/펼치기">📦 물류 임대·준공예정 레이어<span class="dmd-lh-r">' + (inPop ? '▾' : (L.collapsed ? '▸' : '▾')) + '</span></div>' +
      '<div class="dmd-layer-body">' +
        '<label class="dmd-lrow"><input type="checkbox" id="dmdLAll"' + (L.lease.length ? ' checked' : '') + '>' +
          '<span class="dmd-dotc" style="background:#0f766e"></span>임대 리스팅<span class="dmd-ln">' + LEASE.length + '</span></label>' +
        '<div class="dmd-lsub">' + statuses.map(function (s) {
          var n = LEASE.filter(function (r) { return r.status === s; }).length;
          return '<label title="' + esc(s) + ' ' + n + '건"><input type="checkbox" data-dmdls-layer="' + esc(s) + '"' +
            (L.lease.indexOf(s) >= 0 ? ' checked' : '') + '>' + esc(s.replace(' 중', '')) + '</label>';
        }).join('') + '</div>' +
        '<div class="dmd-lsep"></div>' +
        '<label class="dmd-lrow"><input type="checkbox" id="dmdPAll"' + (L.pipe.length ? ' checked' : '') + '>' +
          '<span class="dmd-sqc" style="background:#b45309"></span>준공예정<span class="dmd-ln">' + PIPE.length + '</span></label>' +
        '<div class="dmd-lsub">' + years.map(function (y) {
          var n = PIPE.filter(function (r) { return pipeKey(r) === y; }).length;
          return '<label title="' + esc(y === '미정' ? '준공 미정' : y + '년') + ' ' + n + '건"><input type="checkbox" data-dmdpy-layer="' + y + '"' +
            (L.pipe.indexOf(y) >= 0 ? ' checked' : '') + '>' + esc(y === '미정' ? '미정' : y) + '</label>';
        }).join('') + '</div>' +
        '<div class="dmd-lnote">임대 리스팅은 실좌표, <b>준공예정은 같은 동/읍·면 자산의 중앙값(동 중심 근사)</b>입니다' +
          (ST.pipe_coord_missing ? ' · 좌표 미확인 ' + ST.pipe_coord_missing + '건은 지도에서 제외' : '') + '. 25.4Q 파일 시점 값.</div>' +
      '</div>';
    host.appendChild(el);
    M.panel = el;

    $('#dmdLayerHead').addEventListener('click', function (e) {
      if (e.target && e.target.tagName === 'INPUT') return;
      if (inPop) return;   /* 팝오버에서는 항상 펼침 */
      L.collapsed = !L.collapsed;
      el.classList.toggle('dmd-collapsed', L.collapsed);
      var r = el.querySelector('.dmd-lh-r'); if (r) r.textContent = L.collapsed ? '▸' : '▾';
      saveL();
    });
    el.addEventListener('change', function (e) {
      var t = e.target;
      if (!t) return;
      if (t.id === 'dmdLAll') {
        L.lease = t.checked ? statuses.slice() : [];
        $$('[data-dmdls-layer]', el).forEach(function (c) { c.checked = !!t.checked; });
      } else if (t.id === 'dmdPAll') {
        L.pipe = t.checked ? years.slice() : [];
        $$('[data-dmdpy-layer]', el).forEach(function (c) { c.checked = !!t.checked; });
      } else if (t.hasAttribute('data-dmdls-layer')) {
        var s = t.getAttribute('data-dmdls-layer');
        if (t.checked) { if (L.lease.indexOf(s) < 0) L.lease.push(s); }
        else L.lease = L.lease.filter(function (x) { return x !== s; });
        var all = $('#dmdLAll'); if (all) all.checked = L.lease.length === statuses.length;
      } else if (t.hasAttribute('data-dmdpy-layer')) {
        var y = t.getAttribute('data-dmdpy-layer');
        if (t.checked) { if (L.pipe.indexOf(y) < 0) L.pipe.push(y); }
        else L.pipe = L.pipe.filter(function (x) { return x !== y; });
        var all2 = $('#dmdPAll'); if (all2) all2.checked = L.pipe.length === years.length;
      }
      saveL();
      draw(true);
    });
  }

  function clearOverlays() {
    M.overlays.forEach(function (o) { try { o.setMap(null); } catch (e) { /* noop */ } });
    M.overlays = [];
    if (M.info) { try { M.info.setMap(null); } catch (e2) { /* noop */ } M.info = null; }
  }
  function leaseById(id) { for (var i = 0; i < LEASE.length; i++) if (LEASE[i].id === id) return LEASE[i]; return null; }
  function pipeById(id) { for (var i = 0; i < PIPE.length; i++) if (PIPE[i].id === id) return PIPE[i]; return null; }

  function makePin(r, kind, map) {
    var el = document.createElement('div');
    var cls = 'dmd-pin k-' + kind;
    if (kind === 'lease' && !r.verified) cls += ' is-unverified';
    if (kind === 'pipe') cls += ' is-approx';
    el.className = cls;
    var ov = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(Number(r.lat), Number(r.lng)),
      content: el, zIndex: 6, yAnchor: 0.5, xAnchor: 0.5, clickable: true
    });
    el.addEventListener('click', function (ev) {
      if (ev) ev.stopPropagation();
      showInfo(r, kind, ov.getPosition(), map);
    });
    ov.setMap(map);
    return ov;
  }

  function showInfo(r, kind, pos, map) {
    if (M.info) { try { M.info.setMap(null); } catch (e) { /* noop */ } }
    var el = document.createElement('div');
    el.className = 'dmd-mapinfo';
    var rows = [];
    if (kind === 'pipe') {
      rows.push('<div class="dmd-mi-row">' + (r.y ? esc(String(r.y)) + '년 ' + esc(r.q || '') + ' 준공예정' : '준공 미정') + ' · ' + esc(r.temp || '온도 미상') + '</div>');
      rows.push('<div class="dmd-mi-row">' + (isNum(r.gfa_py) ? '연면적 <b>' + fmt(r.gfa_py, 0) + '평</b>' : '연면적 미공개') +
        (r.owner ? ' · ' + esc(r.owner) : '') + '</div>');
      if (r.prog) rows.push('<div class="dmd-mi-row">25.4Q: ' + esc(String(r.prog).slice(0, 40)) + '</div>');
      rows.push('<div class="dmd-mi-note">좌표는 같은 동/읍·면 자산의 중앙값(동 중심 근사)입니다.</div>');
    } else {
      rows.push('<div class="dmd-mi-row">' + esc(r.status || '') + ' · ' + esc(r.temp || '온도 미상') + '</div>');
      rows.push('<div class="dmd-mi-row">임대가용 <b>' + (isNum(r.avail_py) ? fmt(r.avail_py, 0) + '평' : '미표기') + '</b>' +
        (isNum(r.rent) ? ' · ' + fmt(r.rent, 0) + '원/평/월' : '') + '</div>');
      if (r.address) rows.push('<div class="dmd-mi-row">' + esc(r.address) + '</div>');
      rows.push('<div class="dmd-mi-note">중개 리스팅 기준 · ' + esc(String(r.updated || '').slice(0, 10)) + '</div>');
    }
    el.innerHTML = '<b>' + esc(r.name || '-') + '</b>' + rows.join('') +
      '<button type="button" class="dmd-mi-act" data-dmdopen="' + esc(r.id) + '" data-dmdkind="' + kind + '">📦 화주 수요 탭에서 보기</button>';
    var ov = new kakao.maps.CustomOverlay({ position: pos, content: el, zIndex: 20, clickable: true, yAnchor: 1.2, xAnchor: 0.5 });
    ov.setMap(map);
    M.info = ov;
    var btn = el.querySelector('[data-dmdopen]');
    if (btn) btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var id = btn.getAttribute('data-dmdopen'), k = btn.getAttribute('data-dmdkind');
      if (window.naiShowView) window.naiShowView('demand');
      setTimeout(function () {
        S.tab = 'supply';
        S.sup = k === 'pipe' ? 'pipe' : 'lease';
        if (k === 'pipe') { var p = pipeById(id); S.pq = p ? (p.name || '') : ''; }
        else { var l = leaseById(id); S.lq = l ? (l.name || '') : ''; }
        $$('#demandView .dmd-tab').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-dmdtab') === 'supply'); });
        renderFilters(); renderBody();
      }, 150);
    });
  }

  function inAuctionMode() {
    return !!(document.body && document.body.getAttribute('data-mode') === 'auction');
  }

  function draw(force) {
    if (!allowed() || inAuctionMode()) { clearOverlays(); M.map = null; return; }
    var st = mapState();
    if (!st || !st.map || typeof kakao === 'undefined' || !kakao.maps) return;
    if (!force && M.map === st.map) return;
    M.map = st.map;
    clearOverlays();
    var i, r, p;
    if (L.lease.length) {
      for (i = 0; i < LEASE.length; i++) {
        r = LEASE[i];
        if (!r.lat || !r.lng) continue;
        if (L.lease.indexOf(r.status) < 0) continue;
        M.overlays.push(makePin(r, 'lease', st.map));
      }
    }
    if (L.pipe.length) {
      for (i = 0; i < PIPE.length; i++) {
        p = PIPE[i];
        if (!p.lat || !p.lng) continue;
        if (L.pipe.indexOf(pipeKey(p)) < 0) continue;
        M.overlays.push(makePin(p, 'pipe', st.map));
      }
    }
  }

  function ensureMapHooks() {
    buildLayerPanel();
    var api = window.naiMap;
    if (api && typeof api.onShow === 'function' && !api.__dmdWrapped) {
      var orig = api.onShow;
      api.onShow = function () {
        var out = orig.apply(this, arguments);
        setTimeout(function () { buildLayerPanel(); draw(false); }, 120);
        setTimeout(function () { draw(false); }, 700);
        return out;
      };
      api.__dmdWrapped = true;
    }
    setInterval(function () {
      var st = mapState();
      if (!st || !st.map) return;
      var body = document.querySelector('.app-body');
      if (body && body.classList.contains('hidden')) return;
      buildLayerPanel();
      if (st.map !== M.map) draw(false);
    }, 1500);
  }

  function toggleLayerAndGo() {
    if (!allowed()) { toast('화주 수요는 사용 제한 화면입니다.'); return; }
    if (!L.lease.length) L.lease = ['임대 진행 중'];
    if (!L.pipe.length) L.pipe = ['2026', '2027'];
    saveL();
    buildLayerPanel();
    syncPanel();
    if (window.naiShowView) window.naiShowView('map');
    var tries = 0;
    (function focus() {
      var st = mapState();
      tries++;
      if (st && st.map && typeof kakao !== 'undefined' && kakao.maps) {
        draw(true);
        try { st.map.setLevel(9); st.map.panTo(new kakao.maps.LatLng(37.35, 127.4)); } catch (e) { /* noop */ }
        return;
      }
      if (tries < 12) setTimeout(focus, 300);
    })();
    toast('물건 지도에 물류 임대·준공예정 레이어를 켰습니다.');
  }

  function syncPanel() {
    var el = $('#dmdLayerPanel');
    if (!el) return;
    $$('[data-dmdls-layer]', el).forEach(function (c) { c.checked = L.lease.indexOf(c.getAttribute('data-dmdls-layer')) >= 0; });
    $$('[data-dmdpy-layer]', el).forEach(function (c) { c.checked = L.pipe.indexOf(c.getAttribute('data-dmdpy-layer')) >= 0; });
    var a = $('#dmdLAll'); if (a) a.checked = L.lease.length === 3;
    var b = $('#dmdPAll'); if (b) b.checked = L.pipe.length === 4;
  }

  function goMapById(sid, kind) {
    if (!allowed()) { toast('화주 수요는 사용 제한 화면입니다.'); return; }
    var rec = kind === 'pipe' ? pipeById(sid) : leaseById(sid);
    if (!rec) {
      rec = pipeById(sid) || leaseById(sid);
      if (!rec) { toast('이 후보의 위치 정보를 찾지 못했습니다.', true); return; }
      kind = pipeById(sid) ? 'pipe' : 'lease';
    }
    if (!rec.lat || !rec.lng) { toast('좌표가 없습니다. 카카오맵 주소 검색을 이용하세요.', true); return; }
    if (!L.lease.length) L.lease = ['임대 진행 중'];
    if (!L.pipe.length) L.pipe = ['2026', '2027'];
    if (kind === 'pipe') {
      var k = pipeKey(rec);
      if (L.pipe.indexOf(k) < 0) L.pipe.push(k);
    } else if (L.lease.indexOf(rec.status) < 0) {
      L.lease.push(rec.status);
    }
    saveL();
    buildLayerPanel();
    syncPanel();
    if (window.naiShowView) window.naiShowView('map');
    var tries = 0;
    (function focus() {
      var st = mapState();
      tries++;
      if (st && st.map && typeof kakao !== 'undefined' && kakao.maps) {
        draw(true);
        var pos = new kakao.maps.LatLng(Number(rec.lat), Number(rec.lng));
        try { st.map.setLevel(kind === 'pipe' ? 7 : 6); st.map.panTo(pos); } catch (e) { /* noop */ }
        showInfo(rec, kind, pos, st.map);
        return;
      }
      if (tries < 12) setTimeout(focus, 300);
    })();
  }

  /* ─────────────────────────── 초기화 ─────────────────────────── */
  function boot() {
    ensureMapHooks();
    window.NAI_DMD = {
      show: function () { buildView(); renderFilters(); renderBody(); },
      goMap: goMapById,
      layer: toggleLayerAndGo,
      refreshLayer: refreshLayer,
      data: D
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
