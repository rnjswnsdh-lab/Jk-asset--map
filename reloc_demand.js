/* =========================================================================
   딜브릿지 — reloc_demand.js  (🏛️ 지방이전 주거수요 · 서울 공실, 2026-12-31)
   -------------------------------------------------------------------------
   · 데이터: reloc_demand_data.js (window.NAI_RELOC) — 국토교통부 2차 공공기관
     지방이전 계획(2026-12-23)·ALIO 2026 임직원수/일반현황·보도(조선비즈 등).
   · 경·공매 모드에서만 보입니다.
     ① 물건 목록·상세 배지/섹션: 물건 주소의 시·군·구가 이전지(2차 확정 또는
        1차 혁신도시)이면 그 지역의 이전 기관 수·ALIO 정원·추정 이주 가구를 표시.
     ② 경매검색·공매검색 필터: [🏛️ 이전지 수요] 칩 1개.
     ③ 경·공매 홈 카드 + 새 화면 auc-reloc (🏛️ 지방이전·공실):
        - 이전지 주거수요: 지역별 기관 수·정원·추정 이주 가구(산식·가정·출처)
        - 서울 공실: 서울 소재 이전 기관 145곳/3대 업무지구 74곳·권역별 면적 추정,
          자체 부지 12곳, 확인된 임차 사례, 1차 종전부동산 40곳, 서울 주소 103곳.
   · 숫자 등급: 정원·기관 수 = 확인(ALIO 2026/국토부), 면적·가구 = 추정(산식 명시),
     공개 근거 없는 기관 직원 수 = 미확인(추정하지 않음).
   ========================================================================= */
(function () {
  'use strict';

  var D = window.NAI_RELOC || null;
  if (!D) return;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function nfmt(n) {
    if (n === null || n === undefined || !isFinite(n)) return '미확인';
    return Math.round(n).toLocaleString('ko-KR');
  }
  var RMAP = {};
  D.regions.forEach(function (r) { RMAP[r.id] = r; });

  /* 주소 → 이전지 판정. 제주 서귀포(영천동) 등 지명 중복을 피하려고 시·군 접미형으로 매칭 */
  var RX = [
    ['jeju_seogwipo', /서귀포시/],
    ['chungbuk_cheongju', /청주시/],
    ['chungbuk_jincheon', /진천군|음성군/],
    ['chungnam_cheonan', /천안시/],
    ['chungnam_gyeryong', /계룡시/],
    ['chungnam_naepo', /홍성군|예산군/],
    ['jeonnam_naju', /나주시/],
    ['gyeongbuk_gimcheon', /김천시/],
    ['gyeongbuk_yeongcheon', /영천시/],
    ['gyeongnam_jinju', /진주시/],
    ['jeonbuk_jeonju', /전주시|완주군/],
    ['gangwon_wonju', /원주시/]
  ];
  var SIDO = { '세종': 'sejong', '대전': 'daejeon', '대구': 'daegu', '부산': 'busan', '울산': 'ulsan' };

  function regionFor(a) {
    if (!a) return null;
    var reg = String(a.region || '').replace(/\s+/g, '');
    if (SIDO[reg]) return RMAP[SIDO[reg]];
    var addr = String(a.address || '');
    if (/세종특별자치시/.test(addr)) return RMAP.sejong;
    if (/대전광역시/.test(addr)) return RMAP.daejeon;
    if (/대구광역시/.test(addr)) return RMAP.daegu;
    if (/부산광역시/.test(addr)) return RMAP.busan;
    if (/울산광역시/.test(addr)) return RMAP.ulsan;
    for (var i = 0; i < RX.length; i++) {
      if (RX[i][1].test(addr)) return RMAP[RX[i][0]];
    }
    return null;
  }

  function estText(r) {
    if (!r) return '';
    if (!r.p2.knownOrgs) return '직원 수 미확인';
    return '추정 이주 가구 약 ' + nfmt(r.p2.estHouseholds) + '호';
  }
  function chipTitle(r) {
    if (!r) return '';
    return '지방이전 이전지 — 2차 확정 ' + r.p2.orgs + '개 기관 · ALIO 정원 ' + nfmt(r.p2.staff) + '명(확인 ' + r.p2.knownOrgs + '/' + r.p2.orgs + '개 기관) · ' + estText(r) + ' (이주율 71% 가정, 추정)';
  }

  /* 목록·검색행 배지 */
  function chipHTML(a) {
    var r = regionFor(a);
    if (!r) return '';
    return '<span class="ar-chip rl-chip" title="' + esc(chipTitle(r)) + '">🏛️ 이전지 ' + esc(r.short) + ' · ' + (r.p2.knownOrgs ? '추정 ' + nfmt(r.p2.estHouseholds) + '호' : '수요 자료') + '</span>';
  }

  function orgListHTML(r) {
    var orgs = D.orgs.filter(function (o) { return o.region === r.id; })
      .sort(function (x, y) { return (y.staff || -1) - (x.staff || -1); });
    var h = '<details class="rl-orgs"><summary>2차 이전 기관 ' + orgs.length + '개 명단 <span>정원(ALIO 2026) · 미확인은 추정하지 않음</span></summary><div class="rl-org-list">';
    orgs.forEach(function (o) {
      h += '<div class="rl-org"><span class="rl-org-n">' + esc(o.org) + '</span>' +
        (o.staff ? '<b>' + nfmt(o.staff) + '명</b><em class="rl-g rl-g-ok" title="' + esc(o.src || '') + '">확인</em>'
          : '<em class="rl-g rl-g-na" title="공개된 직원 수 없음 — 추정하지 않음">미확인</em>') + '</div>';
    });
    h += '</div></details>';
    return h;
  }

  /* 상세 패널 섹션 */
  function sectionHTML(a) {
    var r = regionFor(a);
    var h = '';
    if (r) {
      var p = r.p2, q = r.p1;
      h += '<section class="detail-section rl-sec" data-reloc-region="' + esc(r.id) + '">' +
        '<h4>🏛️ 지방이전 주거수요 <span class="rl-sub">이전지 · ' + esc(r.name) + '</span></h4>' +
        '<div class="rl-cells">' +
          '<div class="rl-cell"><span>2차 이전 기관</span><b>' + p.orgs + '곳</b><em class="rl-g rl-g-fix">확정</em></div>' +
          '<div class="rl-cell"><span>ALIO 정원 합계</span><b>' + (p.knownOrgs ? nfmt(p.staff) + '명' : '미확인') + '</b><em class="rl-g rl-g-fix">확인 ' + p.knownOrgs + '/' + p.orgs + '개 기관</em></div>' +
          '<div class="rl-cell ac"><span>추정 이주 가구</span><b>' + (p.knownOrgs ? '약 ' + nfmt(p.estHouseholds) + '호' : '미확인') + '</b><em class="rl-g rl-g-est">추정</em></div>' +
          '<div class="rl-cell"><span>민감도(이주율 50~85%)</span><b>' + (p.knownOrgs ? nfmt(p.hhLow) + '~' + nfmt(p.hhHigh) + '호' : '—') + '</b><em class="rl-g rl-g-est">추정</em></div>' +
        '</div>' +
        '<p class="rl-formula"><b>산식</b> 추정 이전 인원 = ALIO 2026 정원 × ' + D.meta.calc.kMove + ' (국토부 3.5만 명 ÷ 확인 정원 ' + nfmt(D.meta.calc.alioStaff) + '명) → × 71%(1차 가족동반 이주율, 국회예산정책처 2026) = 추정 이주 가구. ' +
        '이주 1인 = 1가구 가정. 정원에는 지사·현장 인력이 포함돼 실제 이전 인원보다 클 수 있어 국토부 전망에 맞춰 비례 조정했습니다. 미확인 ' + p.unknownOrgs + '개 기관은 추정하지 않았습니다.</p>' +
        (q.orgs ? '<p class="rl-formula"><b>1차 이전(완료)</b> ' + q.orgs + '개 기관 · ' + nfmt(q.staff) + '명(국토부 혁신도시 현황 승인인원 재인용) — 이미 형성된 수요로 신규 추정에서 제외.</p>' : '') +
        orgListHTML(r) +
        '<div class="rl-actions"><button type="button" class="mini-btn" data-reloc-go="auc-reloc">🏛️ 지방이전·서울 공실 전체 보기 →</button></div>' +
        '<p class="rl-note">출처: 국토교통부 「제2차 공공기관 지방이전 계획」(2026-12-23) · ALIO 임직원수 공시 2026 · 국회예산정책처(2026-04-29). 기준일 2026-12-31. 실제 이전 인원은 2027년 상반기 기관별 이전계획에서 확정됩니다.</p>' +
      '</section>';
    }
    if (/서울/.test(String(a.address || '')) || String(a.region || '') === '서울') {
      var bz = D.seoul.biz, cz = D.seoul.ceiling, f1 = D.seoul.former1st.summary;
      h += '<section class="detail-section rl-sec rl-seoul-note">' +
        '<h4>🏢 서울 오피스 공실 — 지방이전 연계 <span class="rl-sub">서울 소재 물건</span></h4>' +
        '<p class="rl-p">2차 이전 대상 174곳 중 서울 소재 ' + D.seoul.orgsSeoulNews + '곳(83.3%) — 그중 3대 업무지구 본사 ' + bz.orgs + '곳의 사무실 추정 면적 ' + nfmt(bz.total) + '㎡(도심 ' + nfmt(bz.cbd) + '·강남 ' + nfmt(bz.gbd) + '·여의도 ' + nfmt(bz.ybd) + '㎡, 조선비즈 2026-12-29). 검토대상 122곳 전면 이전 가정 상한은 ' + nfmt(cz.total) + '㎡(젠스타메이트). 1차 때는 서울 옛 청사 40곳(' + f1.landArea + ')이 매각·재활용됐습니다.</p>' +
        '<div class="rl-actions"><button type="button" class="mini-btn" data-reloc-go="auc-reloc" data-reloc-tab-go="seoul">🏢 서울 공실·이전지 수요 자세히 →</button></div>' +
      '</section>';
    }
    return h;
  }

  /* 경·공매 홈 카드 */
  function homeCardHTML() {
    var c = D.meta.calc;
    var top = D.regions.slice().sort(function (a, b) { return b.p2.estHouseholds - a.p2.estHouseholds; }).slice(0, 6);
    var chips = top.map(function (r) {
      return '<button type="button" class="rl-rchip" data-reloc-go="auc-reloc" data-reloc-region-go="' + esc(r.id) + '" title="' + esc(chipTitle(r)) + '">' +
        esc(r.short) + ' <b>' + nfmt(r.p2.estHouseholds) + '호</b></button>';
    }).join('');
    var bz = D.seoul.biz;
    return '<section class="rl-home-card" aria-label="지방이전 주거수요와 서울 공실">' +
      '<div class="rl-home-head"><span class="rl-tag">🏛️ 지방이전</span>' +
        '<h3>지방이전 주거수요 · 서울 공실</h3>' +
        '<button type="button" class="sh-btn rl-home-go" data-reloc-go="auc-reloc">자세히 →</button></div>' +
      '<div class="rl-home-kpis">' +
        '<div class="rl-hk"><span>2차 이전 확정</span><b>174개 기관</b><em>국토부 2026-12-23 · 약 3.5만 명 · 2027년 하반기 착수</em></div>' +
        '<div class="rl-hk"><span>추정 이주 가구(전국)</span><b>약 ' + nfmt(c.estHouseholds) + '호</b><em>추정 · ALIO 정원 ' + nfmt(c.alioStaff) + '명 기준 이주율 71%</em></div>' +
        '<div class="rl-hk"><span>서울 3대 업무지구 사무실</span><b>약 ' + nfmt(bz.total) + '㎡</b><em>추정 · 74개 기관(조선비즈 2026-12-29)</em></div>' +
      '</div>' +
      '<div class="rl-home-top"><span class="rl-home-toph">추정 이주 가구 상위 지역</span>' + chips + '</div>' +
      '<p class="rl-note">정원은 ALIO 임직원수 공시 2026(확인 기관만), 가구 수는 이주율 71%(1차 실적) 가정의 추정입니다. 산식·출처·미확인 구분은 [자세히]에서.</p>' +
    '</section>';
  }

  /* ── 새 화면: 🏛️ 지방이전·공실 ─────────────────────────────────────────── */
  function demandPanelHTML() {
    var c = D.meta.calc;
    var h = '<div class="rl-kpis">' +
      '<div class="rl-kpi"><span>2차 이전 확정</span><b>174개 기관</b><em>국토부 2026-12-23 · 2027년 하반기 착수</em></div>' +
      '<div class="rl-kpi"><span>공식 전망 종사자</span><b>약 3.5만 명</b><em>가족·연관산업 포함 7.5만 명</em></div>' +
      '<div class="rl-kpi"><span>ALIO 정원 확인</span><b>' + nfmt(c.alioStaff) + '명</b><em>확인 ' + c.knownOrgs + '개 · 미확인 ' + c.unknownOrgs + '개 기관</em></div>' +
      '<div class="rl-kpi ac"><span>추정 이주 가구</span><b>약 ' + nfmt(c.estHouseholds) + '호</b><em>추정 · 이주율 71% 가정</em></div>' +
    '</div>';

    h += '<h3 class="sh-h3">📍 이전지별 주거 수요 <span class="sh-h3s">시·군·구 · 2차 확정 기관 기준 · 정원은 ALIO 2026</span></h3>' +
      '<div class="rl-tbl-wrap"><table class="rl-tbl"><thead><tr>' +
      '<th>이전지</th><th>2차 기관</th><th>ALIO 정원<small>확인 기관</small></th><th>추정 이주 가구<small>기본 71%</small></th><th>민감도<small>50~85%</small></th><th>1차 완료<small>기관 · 승인인원</small></th>' +
      '</tr></thead><tbody>';
    D.regions.forEach(function (r) {
      var p = r.p2, q = r.p1;
      h += '<tr data-reloc-row="' + esc(r.id) + '">' +
        '<td class="rl-td-name"><b>' + esc(r.name) + '</b></td>' +
        '<td>' + p.orgs + '곳</td>' +
        '<td>' + (p.knownOrgs ? nfmt(p.staff) + '명 <small>(' + p.knownOrgs + '/' + p.orgs + ')</small>' : '<span class="rl-na">미확인</span>') + '</td>' +
        '<td class="rl-td-hh">' + (p.knownOrgs ? '약 ' + nfmt(p.estHouseholds) + '호 <em class="rl-g rl-g-est">추정</em>' : '<span class="rl-na">미확인</span>') + '</td>' +
        '<td>' + (p.knownOrgs ? nfmt(p.hhLow) + '~' + nfmt(p.hhHigh) + '호' : '—') + '</td>' +
        '<td>' + (q.orgs ? q.orgs + '곳 · ' + nfmt(q.staff) + '명' : '—') + '</td>' +
      '</tr>';
    });
    h += '</tbody></table></div>';

    h += '<div class="rl-orgs-grid">';
    D.regions.forEach(function (r) {
      if (!r.p2.orgs) return;
      h += '<div class="rl-orgs-card" data-reloc-card="' + esc(r.id) + '"><div class="rl-orgs-h"><b>' + esc(r.short) + '</b><span>' + r.p2.orgs + '곳 · 정원 ' + nfmt(r.p2.staff) + '명</span></div>' + orgListHTML(r) + '</div>';
    });
    h += '</div>';

    h += '<section class="rl-box"><h4>🧮 산식 · 가정</h4><ol class="rl-ol">';
    D.meta.formula.forEach(function (line) { h += '<li>' + esc(line) + '</li>'; });
    h += '</ol><ul class="rl-ul">';
    D.meta.assumptions.slice(0, 4).forEach(function (line) { h += '<li>' + esc(line) + '</li>'; });
    h += '</ul></section>';

    h += '<section class="rl-box"><h4>📚 출처 · 기준시점</h4><ul class="rl-src">';
    D.meta.sources.forEach(function (s) {
      h += '<li><b>' + esc(s.name) + '</b> <span>' + esc(s.date || '') + '</span>' +
        (s.url ? ' <a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">원문 ↗</a>' : '') + '</li>';
    });
    h += '</ul><p class="rl-note">기준일 ' + esc(D.meta.asOf) + '. ALIO 정원은 2026년 공시값(임직원 총계 = 상임임원 + 일반정규직 + 무기계약직 정원)이며, 일부 기관은 공개 보도·기관 공시값을 사용하고 각 기관 명단의 [확인] 툴팁에 출처를 표시했습니다. 확인되지 않은 ' + c.unknownOrgs + '개 기관은 직원 수를 추정하지 않았습니다.</p></section>';
    return h;
  }

  function seoulPanelHTML() {
    var s = D.seoul, bz = s.biz, cz = s.ceiling, ry = s.realytics, f1 = s.former1st.summary;
    var h = '<div class="rl-kpis">' +
      '<div class="rl-kpi"><span>서울 소재 이전 기관</span><b>' + s.orgsSeoulNews + '곳</b><em>174곳의 83.3% (뉴스핌 2026-12-25)</em></div>' +
      '<div class="rl-kpi ac"><span>3대 업무지구 사무실 추정</span><b>약 ' + nfmt(bz.total) + '㎡</b><em>추정 · 74개 기관 (조선비즈 2026-12-29)</em></div>' +
      '<div class="rl-kpi"><span>전면 이전 가정 상한</span><b>' + nfmt(cz.total) + '㎡</b><em>추정 · 서울 122곳 (젠스타메이트 2026-12-14)</em></div>' +
      '<div class="rl-kpi"><span>1차 서울 종전부동산</span><b>40곳 · ' + f1.landArea + '</b><em>2015 백서 매각·매각추진 대상 (아주경제 2026-12-14)</em></div>' +
    '</div>';

    h += '<h3 class="sh-h3">🏢 권역별 공실 가능 물량 <span class="sh-h3s">면적은 보도 추정치 인용 · 기관 수는 ALIO 소재지 기준(서울 확인 ' + s.orgsAlioSeoul + '곳)</span></h3>' +
      '<div class="rl-tbl-wrap"><table class="rl-tbl"><thead><tr><th>권역</th><th>ALIO 소재지 기관<small>서울 확인 103곳</small></th><th>확정안 추정 면적<small>3대 업무지구 74곳 · 조선비즈</small></th><th>전면 이전 상한<small>서울 122곳 · 젠스타메이트</small></th></tr></thead><tbody>' +
      '<tr><td><b>도심권 CBD</b> <small>종로·중구·서대문</small></td><td>' + s.zonesFromAlio.CBD + '곳</td><td>' + nfmt(bz.cbd) + '㎡ <em class="rl-g rl-g-est">추정</em>' + ' <small>(한은 제외 ' + nfmt(bz.cbdExBok) + '㎡)</small></td><td>' + nfmt(cz.cbd) + '㎡ <em class="rl-g rl-g-est">상한</em></td></tr>' +
      '<tr><td><b>강남권 GBD</b> <small>강남·서초·송파</small></td><td>' + s.zonesFromAlio.GBD + '곳</td><td>' + nfmt(bz.gbd) + '㎡ <em class="rl-g rl-g-est">추정</em></td><td>' + nfmt(cz.gbd) + '㎡ <em class="rl-g rl-g-est">상한</em></td></tr>' +
      '<tr><td><b>여의도권 YBD</b> <small>영등포</small></td><td>' + s.zonesFromAlio.YBD + '곳</td><td>' + nfmt(bz.ybd) + '㎡ <em class="rl-g rl-g-est">추정</em></td><td>' + nfmt(cz.ybd) + '㎡ <em class="rl-g rl-g-est">상한</em></td></tr>' +
      '<tr><td><b>기타 권역</b> <small>마포·용산·광진·은평 등</small></td><td>' + s.zonesFromAlio.OTHERS + '곳</td><td>— <small>(3대 업무지구 외)</small></td><td>' + nfmt(cz.others) + '㎡ <em class="rl-g rl-g-est">상한</em></td></tr>' +
      '</tbody></table></div>' +
      '<p class="rl-note rl-notes-br">· 조선비즈(2026-12-29): 확정 174곳 중 서울 3대 업무지구 본사 74곳의 사무실 면적 추정 ' + nfmt(bz.total) + '㎡ — 1인당 전용 8.26㎡·전용률 55% 가정, 한국은행 제외 시 도심 ' + nfmt(bz.cbdExBok) + '㎡(도심 추정의 82%, 3대 업무지구 전체의 56%). ' + esc(bz.note) + '<br>· 젠스타메이트(2026-12-14): 검토대상 서울 본사 122곳 전면 이전 가정 상한 ' + nfmt(cz.total) + '㎡ — 서울 오피스 면적의 ' + esc(cz.shareOfSeoulOffice) + ', 2030년 서울 공실률 전망 ' + esc(cz.vacancy2030) + '. 리얼리틱스(2026-10-08): 125곳 임직원 6.9만 명 가정 상한 약 313,700평. ' + esc(cz.note) + '</p>';

    h += '<div class="rl-two">' +
      '<section class="rl-box"><h4>🏷️ 자치구 분포 <span class="rl-sub">서울 145곳 · 상위 7개 구 (뉴스핌)</span></h4><div class="rl-dist">';
    s.districtsNews.forEach(function (d) { h += '<span class="rl-dchip">' + esc(d[0]) + ' <b>' + d[1] + '</b></span>'; });
    h += '</div><p class="rl-note">ALIO 일반현황 주소 기준 서울 확인 ' + s.orgsAlioSeoul + '곳: ' + s.districtsFromAlio.slice(0, 8).map(function (d) { return esc(d[0]) + ' ' + d[1]; }).join(' · ') + ' (나머지 소수)</p></section>' +
      '<section class="rl-box"><h4>🏠 자체 부지 보유 확인 12곳 <span class="rl-sub">대지면적 합 ' + nfmt(s.ownTotal) + '㎡ (뉴스핌)</span></h4><div class="rl-own">';
    s.ownSites.forEach(function (o) {
      h += '<span class="rl-ochip">' + esc(o.org) + ' <b>' + nfmt(o.area) + '㎡</b>' + (o.addr ? ' <small>' + esc(o.addr) + '</small>' : '') + '</span>';
    });
    h += '</div><p class="rl-note">서울보증보험(종로 연지동 8,840㎡)·한국교직원공제회(6,476)·코레일유통(6,349)·KOTRA(5,643)·군인공제회(5,569) 순. 일부는 다른 기업에 임대 중인 공간을 포함하므로 실제 이전 범위는 추가 확인 필요. 용적률 200~300% 적용 시 777~1,168가구 공급 가능 추산(뉴스핌, 84㎡ 기준).</p></section>' +
    '</div>';

    h += '<h3 class="sh-h3">🧾 확인된 임차·사옥 사례 <span class="sh-h3s">보도·ALIO 주소로 확인된 것만 — 나머지는 미확인</span></h3>' +
      '<div class="rl-tbl-wrap"><table class="rl-tbl rl-tbl-cases"><thead><tr><th>기관</th><th>권역 · 건물</th><th>주소</th><th>소유 구분</th><th>규모</th><th>비고</th><th>출처</th></tr></thead><tbody>';
    s.leaseCases.forEach(function (c) {
      h += '<tr><td><b>' + esc(c.org) + '</b><br><small>→ ' + esc(c.dest) + '</small></td>' +
        '<td>' + esc(c.zone === 'CBD' ? '도심' : c.zone === 'GBD' ? '강남' : c.zone === 'YBD' ? '여의도' : '기타') + ' · ' + esc(c.building) + '<br><small>' + esc(c.gu) + '</small></td>' +
        '<td>' + esc(c.addr) + '</td>' +
        '<td>' + esc(c.tenure) + '</td>' +
        '<td>' + esc(c.size) + '</td>' +
        '<td>' + esc(c.note) + '</td>' +
        '<td><small>' + esc(c.src) + '</small></td></tr>';
    });
    h += '</tbody></table></div>';

    h += '<h3 class="sh-h3">🏚️ 1차 지방이전 서울 종전부동산 <span class="sh-h3s">2012~2019 완료 · 2015 백서 기준 40곳</span></h3>' +
      '<div class="rl-box"><p class="rl-p">서울 옛 청사 40곳(부지 ' + esc(f1.landArea) + ') 중 2026년 12월 현재 <b>아파트 준공 4곳 ' + nfmt(f1.aptHouseholds) + '가구</b>(임대 ' + esc(f1.rentShare) + ', 민간분양 ' + esc(f1.privateApt) + '), 민간 사옥·상가 16곳, 공공 업무·서비스 10곳, 주택사업 계획 3곳, 오피스텔 3곳, 업무·복합개발 3곳, 미확인 1곳. ' +
      '<br>아파트 준공: 마포 공덕동 옛 한국산업인력공단 350가구 · 중구 신당동 옛 도로교통공단 718가구 · 동작 신대방동 옛 한국광물자원공사 274가구 · 용산 원효로 옛 국립전파연구원 988가구. 서초 우면동 옛 한국교육개발원 부지는 LH 약 700가구 공공주택 사업 추진 중(매각 공고 42회 유찰·공실). ' +
      '<br><small>' + esc(f1.note) + ' 출처: ' + esc(f1.src) + ' · 국회예산정책처(2026-04-29) — 이전기관 종전부동산 미매각 4곳 110,578㎡</small></p>' +
      '<div class="rl-tbl-wrap"><table class="rl-tbl"><thead><tr><th>기관</th><th>사옥</th><th>주소</th><th>소유</th><th>규모(대지/연면적)</th><th>처리 상태</th></tr></thead><tbody>';
    s.former1st.items.forEach(function (x) {
      if (!/서울/.test(x.address)) return;
      h += '<tr><td><b>' + esc(x.org) + '</b></td><td>' + esc(x.building) + '</td><td>' + esc(x.address) + '</td><td>' + esc(x.tenure) + '</td><td>' + esc((x.site || '미확인') + ' / ' + (x.floor || '미확인')) + '</td><td>' + esc(x.dest) + '<br><small>' + esc(x.timing) + '</small></td></tr>';
    });
    h += '</tbody></table></div><p class="rl-note">지방·인천 소재 1차 종전부동산(LH 분당오리·산안공단 인천 등)은 상업용 모드 🏛️ 종전 부동산 탭 참고.</p></div>';

    h += '<details class="rl-addr-fold"><summary>🏢 2차 이전 기관 서울 주소 ' + s.addresses.length + '곳 (ALIO 일반현황 2026 소재지) — 소유·임차 구분은 공개 확인분 외 미확인</summary>' +
      '<div class="rl-tbl-wrap"><table class="rl-tbl"><thead><tr><th>권역</th><th>기관</th><th>주소</th><th>이전지</th></tr></thead><tbody>';
    s.addresses.slice().sort(function (a, b) { return String(a.zone).localeCompare(String(b.zone)) || String(a.gu).localeCompare(String(b.gu)) || String(a.org).localeCompare(String(b.org)); })
      .forEach(function (x) {
        h += '<tr><td>' + esc(x.zone === 'CBD' ? '도심' : x.zone === 'GBD' ? '강남' : x.zone === 'YBD' ? '여의도' : '기타') + ' <small>' + esc(x.gu) + '</small></td><td>' + esc(x.org) + '</td><td>' + esc(x.addr) + '</td><td>' + esc(x.dest) + '</td></tr>';
      });
    h += '</tbody></table></div></details>';

    h += '<section class="rl-box"><h4>📚 출처 · 기준시점</h4><ul class="rl-src">' +
      '<li><b>조선비즈 「공공기관 지방 가면… 서울 도심 사무실 4만7000평 빌 수도」</b> <span>2026-12-29</span></li>' +
      '<li><b>한국경제 「공제회까지 서울 떠나면…오피스 107만㎡ 공실 충격」(젠스타메이트)</b> <span>2026-12-14</span></li>' +
      '<li><b>빌딩로그인 「2차 공공기관 지방 이전 174곳 확정, 서울 사무실 공실 영향은」</b> <span>2026-12-24</span></li>' +
      '<li><b>뉴스핌 「서울 알짜 공공기관 부지, 주택공급 새 활로 열리나」</b> <span>2026-12-25</span></li>' +
      '<li><b>아주경제 「공공기관 떠난 서울 옛 청사 40곳…아파트 단 4곳뿐」</b> <span>2026-12-14</span></li>' +
      '<li><b>ALIO 일반현황 2026 — 기관 소재지(주소)</b> <span>2026</span></li>' +
      '</ul><p class="rl-note">서울 공실 면적은 모두 <b>추정</b>입니다 — 발표 전 검토대상 기준 상한(젠스타메이트·리얼리틱스)과 확정 174곳 기준 추정(조선비즈)을 구분해 표시했습니다. 확정안에서 국책은행 3곳·금융감독원·무역보험공사가 잔류하므로 상한은 실제보다 큽니다. 기관별 소유·임차와 실제 이전 면적은 2027년 상반기 기관별 이전계획·사옥 처리 방안에서 확정됩니다.</p></section>';
    return h;
  }

  var ACTIVE_TAB = 'demand';
  var FOCUS_REGION = '';

  function viewHTML() {
    var tabs = '<div class="rl-tabs" role="tablist" aria-label="지방이전·공실 구분">' +
      '<button type="button" role="tab" class="rl-tab' + (ACTIVE_TAB === 'demand' ? ' is-on' : '') + '" data-reloc-tab="demand" aria-selected="' + (ACTIVE_TAB === 'demand') + '">📍 이전지 주거수요</button>' +
      '<button type="button" role="tab" class="rl-tab' + (ACTIVE_TAB === 'seoul' ? ' is-on' : '') + '" data-reloc-tab="seoul" aria-selected="' + (ACTIVE_TAB === 'seoul') + '">🏢 서울 공실</button>' +
      '</div>';
    var head = '<div class="sh-hero auc rl-hero"><div class="sh-hero-txt"><h2>🏛️ 지방이전 주거수요 · 서울 공실</h2>' +
      '<p>2차 공공기관 지방이전(국토부 2026-12-23 확정, 174개 기관)으로 <b>이전지 주거 수요</b>가 늘고, 기관이 떠난 <b>서울 사무실</b>은 공실·매각 물량이 됩니다. 모든 숫자에 산식·출처·기준시점과 확인/추정 등급을 붙였습니다.</p></div></div>';
    return '<div class="rl-page" data-reloc-page="1">' + head + tabs +
      '<div class="rl-panel' + (ACTIVE_TAB === 'demand' ? '' : ' hidden') + '" data-reloc-panel="demand">' + demandPanelHTML() + '</div>' +
      '<div class="rl-panel' + (ACTIVE_TAB === 'seoul' ? '' : ' hidden') + '" data-reloc-panel="seoul">' + seoulPanelHTML() + '</div>' +
      '</div>';
  }

  function applyTab(root) {
    var host = root || document;
    Array.prototype.slice.call(host.querySelectorAll('[data-reloc-tab]')).forEach(function (b) {
      var on = b.getAttribute('data-reloc-tab') === ACTIVE_TAB;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    Array.prototype.slice.call(host.querySelectorAll('[data-reloc-panel]')).forEach(function (p) {
      p.classList.toggle('hidden', p.getAttribute('data-reloc-panel') !== ACTIVE_TAB);
    });
  }
  function mount(host) { applyTab(host || document); }

  /* 클릭 위임 — 탭 전환, 화면 이동, 지역 강조 */
  document.addEventListener('click', function (e) {
    var tb = e.target.closest && e.target.closest('[data-reloc-tab]');
    if (tb) {
      ACTIVE_TAB = tb.getAttribute('data-reloc-tab') === 'seoul' ? 'seoul' : 'demand';
      applyTab(document.querySelector('[data-reloc-page]') || document);
      return;
    }
    var go = e.target.closest && e.target.closest('[data-reloc-go]');
    if (go) {
      e.preventDefault();
      var dest = go.getAttribute('data-reloc-go') || 'auc-reloc';
      ACTIVE_TAB = go.getAttribute('data-reloc-tab-go') === 'seoul' ? 'seoul' : 'demand';
      FOCUS_REGION = go.getAttribute('data-reloc-region-go') || '';
      if (window.NAI_SHELL && window.NAI_SHELL.go) {
        window.NAI_SHELL.go(dest);
        setTimeout(function () {
          if (FOCUS_REGION) {
            var row = document.querySelector('[data-reloc-row="' + FOCUS_REGION + '"]');
            var card = document.querySelector('[data-reloc-card="' + FOCUS_REGION + '"]');
            if (card && card.scrollIntoView) card.scrollIntoView({ block: 'center' });
            var det = card && card.querySelector('details'); if (det) det.open = true;
            Array.prototype.slice.call(document.querySelectorAll('.rl-hl')).forEach(function (x) { x.classList.remove('rl-hl'); });
            if (card) card.classList.add('rl-hl');
          }
        }, 160);
      }
      return;
    }
  });

  window.NAI_RELOC_API = {
    data: D,
    regionFor: regionFor,
    chipHTML: chipHTML,
    sectionHTML: sectionHTML,
    homeCardHTML: homeCardHTML,
    viewHTML: viewHTML,
    mount: mount,
    setTab: function (t) { ACTIVE_TAB = t === 'seoul' ? 'seoul' : 'demand'; }
  };
})();
