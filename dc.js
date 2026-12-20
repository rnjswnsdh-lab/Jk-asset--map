/* =========================================================================
   딜브릿지 — dc.js  (⚡ DC 스크리닝 탭 · 물건 지도 DC·수전 레이어, 2026-12-02)
   -------------------------------------------------------------------------
   데이터 : dc_data.js (window.NAI_DC_META / window.NAI_DC_RECORDS, 913건)
            · 기존DC 44 · 후보지 19(인허가 15 · 거래 3 · 국공유지·공공후보지 11 · 민간공매 4 중 중복 정리) · 변전소 736
   화면   : (1) ⚡ DC 스크리닝 탭 — 필터·검색·정렬 표 + 상세 패널 + 지도 연동
            (2) 물건 지도 우측 상단 레이어 토글 — 기존DC / 후보지 / 변전소(154·345·765kV)
   표기   : 변전소 여유 = 한전ON 전력공급 여유용량(2026-12-18 조회) power_slack_154 → power_slack_22 → 미공시(사유) · Bay 여유 N대
            옛 grid345_slack_mw(2026-11-22)·slack_mw(2026-11-23)는 기본 표시 제외, 상세 참고(구자료)에만
            slack_mw 옛 표기 툴팁은 DC 후보지 레코드의 substation_slack_mw에만 남음 (수전 확정 용량 아님)
            capacity_mw null → '미확인' 배지 (0=여유 없음과 구분) · difficulty → '사전 판정' 배지
            coord_precision '근사 좌표' → 지도에 점선·반투명 마커
   원칙   : 특정 파트너명·개인 식별 정보 없이 공개 자료 기준의 중립 데이터로만 표기(블라인드 운영)
   ========================================================================= */
(function () {
  'use strict';

  var META = window.NAI_DC_META || {};
  /* ⚡ 데이터센터 물건목록·스크리닝에서 종로플레이스(DC-151 · 컨버전 검토) 제외 (2026-12-19 지시)
     — 종로플레이스는 오피스 자산(off-008)으로만 유지합니다. */
  var ALL = (window.NAI_DC_RECORDS || []).filter(function (r) {
    return !(String(r && r.id || '').toUpperCase() === 'DC-151' || /종로플레이스/.test(String(r && r.name || '')));
  });
  if (!ALL.length) return;

  var SITES = ALL.filter(function (r) { return r.type !== '변전소'; });
  var SUBS = ALL.filter(function (r) { return r.type === '변전소'; });

  /* ⚡ 산단·공장 여유전력 추정표 (2026-12-19) — dc_power_data.js (원본 xlsx 시트 02~05 그대로).
     모든 값은 후보 선별용 추정이며 확정 수전용량이 아닙니다. ① 한전ON 154kV 2026 공시 · ② 추정 · 상한 이론적 상한 · 공란은 0이 아니라 미확인. */
  var POW = window.NAI_DC_POWER || {};
  var POWER = Array.isArray(POW.complexes) ? POW.complexes : [];
  var PTEN = (POW.tenants && Array.isArray(POW.tenants.rows)) ? POW.tenants : { cols: [], rows: [], total: 0, note: '' };
  var PWR = {
    sort: { key: 'cap', dir: -1 },
    tOpen: false, tq: '', tSort: { key: 'rank', dir: 1 }
  };

  var SLACK_ASOF = META.slack_asof || '2026-11-23';
  var SLACK_TIP = '기준일 ' + SLACK_ASOF + ' · 분산전원 연계 공시값(발전 연계 기준). 수전 확정 용량이 아닙니다 — 실제 확정은 한전ON 접속가능용량 조회·전기사용신청으로만 가능.';
  var CAP_TIP = '수전 용량이 공개 자료에 없습니다(null) — 0(여유 없음)과 다릅니다.';
  var DIFF_TIP = '사전 판정 — 현장·인허가 실사 전 스크리닝 단계의 판정입니다.';

  /* ── 한전ON 공개 조회(2026-12-18) — 변전소 여유용량 연도별 값 · 링크 ──────────
     · 전력공급 여유용량(EWM104D04): 154kV·22.9kV 연도별(2026~2032) 표. 단위 표기 없음(규모상 MW).
     · 차단기 여유 Bay(EWM100D00) · 배전선로 여유용량(EWM092D00) — 로그인 없이 조회 가능.
     · 공개 조회값만 저장: power_slack_154/22 · power_slack_asof · power_slack_saved · power_slack_bay_*. */
  var KEPCO = META.kepco_on || {};
  var KEPCO_SUPPLY_URL = KEPCO.supply_url || 'https://online.kepco.co.kr/EWM104D04';
  var KEPCO_BAY_URL = KEPCO.bay_url || 'https://online.kepco.co.kr/EWM100D00';
  var KEPCO_ASOF = KEPCO.asof || '2026-12-18';
  var KEPCO_LOGIN = KEPCO.login_required === true;
  var KEPCO_LOGIN_TXT = KEPCO_LOGIN ? '로그인 필요' : '로그인 불필요';
  var KEPCO_SUPPLY_TITLE = '한전ON 전력공급 여유용량 공개 화면 — 시/도·시군구를 선택해 조회 · ' + KEPCO_LOGIN_TXT + ' (2026-12-18 확인)';
  var KEPCO_BAY_TITLE = '한전ON 22.9kV·154kV 변전소 차단기 여유 Bay 현황 — 시/도·시군구를 선택해 조회 · ' + KEPCO_LOGIN_TXT;
  var SLACK_YEARS = ['2026', '2027', '2028', '2029', '2030', '2031', '2032'];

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

  /* ─────────────── 변전소 여유용량 표기 (한전ON 2026-12-18 조회값이 정본) ───────────────
     · 표시 우선순위: power_slack_154 → power_slack_22 → 미공시(사유는 power_slack_note 문구).
     · 값이 없고 차단기 여유 Bay만 공시된 곳은 'Bay 여유 N대'로 표시한다.
     · 옛 grid345_slack_mw(한전 345kV 여유지도 2026-11-22)·slack_mw(분산전원 연계 2026-11-23)는
       지도·목록 기본 표시에서 제외하고 상세의 '참고(구자료)'에만 분리 표시한다. */
  function hasPowerFields(r) {
    return !!(r && (r.power_slack_154 || r.power_slack_22 || r.power_slack_asof || r.power_slack_src || r.power_slack_note));
  }
  function powerVal(r, kv, y) {
    var o = r && (kv === 22 ? r.power_slack_22 : r.power_slack_154);
    if (!o) return null;
    var v = o[String(y)];
    return (v == null || v === '') ? null : v;
  }
  function powerPairs(r) {
    var out = [];
    [154, 22].forEach(function (kv) {
      SLACK_YEARS.forEach(function (y) { var v = powerVal(r, kv, y); if (v != null) out.push({ kv: kv, y: y, v: v }); });
    });
    return out;
  }
  /** 한전ON 연도별 수치가 하나라도 있는지 — 736곳 전부에 있는 all-null 객체와 구분 */
  function hasPowerSlack(r) { return powerPairs(r).length > 0; }
  function powerAsOf(r) { return (r && r.power_slack_asof) || KEPCO_ASOF; }
  /** power_slack_note 사유를 짧게 — '전연도 공란' / '표 미수록' / 원문 */
  function powerNoteFull(r) { return String((r && r.power_slack_note) || ''); }
  function powerNoteShort(r) {
    var n = powerNoteFull(r);
    if (!n) return '';
    if (n.indexOf('전 연도 공란') >= 0 || n.indexOf('전연도 공란') >= 0) return '전연도 공란';
    if (n.indexOf('행 미수록') >= 0) return '표 미수록';
    return n;
  }
  /** 공시된 차단기 여유 Bay — 154kV · 22.9kV · 345kV */
  function powerBays(r) {
    var out = [];
    if (!r) return out;
    if (r.power_slack_bay_154) out.push({ kv: '154kV', b: r.power_slack_bay_154 });
    if (r.power_slack_bay_22) out.push({ kv: '22.9kV', b: r.power_slack_bay_22 });
    if (r.power_slack_bay_345) out.push({ kv: '345kV', b: r.power_slack_bay_345 });
    return out;
  }
  /** 공시된 Bay 여유 합계(대). 공시가 없으면 null */
  function powerBayFree(r) {
    var bays = powerBays(r);
    if (!bays.length) return null;
    var n = 0;
    bays.forEach(function (x) { if (isNum(x.b.free)) n += x.b.free; });
    return n;
  }
  function powerBayShort(r) {
    var n = powerBayFree(r);
    return n == null ? '' : 'Bay 여유 ' + n + '대';
  }
  function powerBayText(r) {
    return powerBays(r).map(function (x) {
      return x.kv + ' ' + x.b.free + '/' + x.b.total + '대(사용중 ' + x.b.used + ' · 예정 ' + x.b.planned + ')';
    }).join(' · ');
  }
  /** 짧은 값 — 이름 옆·지도 라벨용.
      예 '19MW(2026)' / '22.9kV 50MW(2026)' / '미공시(전연도 공란)' / 'Bay 여유 1대' */
  function powerShort(r) {
    var p = powerPairs(r);
    if (p.length) {
      var a = p[0];
      var has154 = p.some(function (x) { return x.kv === 154; });
      return (a.kv === 22 && !has154 ? '22.9kV ' : '') + fmt(a.v, 1) + 'MW(' + a.y + ')';
    }
    /* 수치 없음 — 레거시(slack_mw·grid345_slack_mw)로 절대 대체하지 않는다 */
    var noteS = powerNoteShort(r);
    var bayS = powerBayShort(r);
    if (bayS && noteS === '표 미수록') return bayS;   /* 표에 없어 Bay만 공시된 곳 */
    if (noteS) return '미공시(' + noteS + ')';
    if (bayS) return bayS;
    return '미공시(조회 ' + powerAsOf(r) + ')';
  }
  /** 연도 칸을 압축한 조각들 — [{y,v}] 또는 {miss:{a,b}} */
  function yearParts(r, kv) {
    var out = [], miss = null;
    SLACK_YEARS.forEach(function (y) {
      var v = powerVal(r, kv, y);
      if (v != null) { if (miss) { out.push({ miss: miss }); miss = null; } out.push({ y: y, v: v }); }
      else { if (!miss) miss = { a: y, b: y }; else miss.b = y; }
    });
    if (miss) out.push({ miss: miss });
    return out;
  }
  function powerLineHtml(r, kv) {
    var parts = yearParts(r, kv);
    var any = parts.some(function (p) { return p.v != null; });
    if (!any) return '<span class="dcs-dim">미공시</span>';
    return parts.map(function (p) {
      if (p.v != null) return p.y + ' <b>' + esc(fmt(p.v, 1)) + '</b>';
      return '<span class="dcs-dim">' + esc(p.miss.a === p.miss.b ? p.miss.a : p.miss.a + '~' + p.miss.b) + ' 미공시</span>';
    }).join(' · ');
  }
  function powerLineText(r, kv) {
    var parts = yearParts(r, kv);
    return parts.map(function (p) {
      if (p.v != null) return p.y + ' ' + fmt(p.v, 1);
      return (p.miss.a === p.miss.b ? p.miss.a : p.miss.a + '~' + p.miss.b) + ' 미공시';
    }).join(' · ');
  }
  function kepcoLink(url, label, title) {
    return '<a class="dcs-onlink" href="' + esc(url) + '" target="_blank" rel="noopener" title="' + esc(title || '') + '">' + esc(label) + ' ↗</a>';
  }
  function kepcoFoot(r, withBay) {
    var out = '<span class="dcs-yfoot">조회 <b>' + esc(powerAsOf(r)) + '</b>'
      + (r.power_slack_saved ? ' · DB 저장 ' + esc(r.power_slack_saved) : '')
      + ' · ' + kepcoLink(KEPCO_SUPPLY_URL, '한전ON', KEPCO_SUPPLY_TITLE)
      + ' <span class="dcs-onnote">' + KEPCO_LOGIN_TXT + '</span>';
    if (withBay) out += ' · ' + kepcoLink(KEPCO_BAY_URL, '차단기 여유 Bay', KEPCO_BAY_TITLE);
    return out + '</span>';
  }
  /** 변전소 목록 행의 여유용량 셀 — 한전ON 연도 칸을 함께 보여 주고, 값이 없으면 사유·Bay만 남긴다.
      레거시 slack_mw·grid345_slack_mw는 여기(기본 표시)에 절대 쓰지 않는다. */
  function subSlackCell(r) {
    if (hasPowerSlack(r)) {
      return '<div class="dcs-subslack">' +
        '<div class="dcs-yrow"><span class="dcs-ykv">154kV</span> ' + powerLineHtml(r, 154) + '</div>' +
        '<div class="dcs-yrow"><span class="dcs-ykv">22.9kV</span> ' + powerLineHtml(r, 22) + '</div>' +
        kepcoFoot(r, true) + '</div>';
    }
    var noteF = powerNoteFull(r), bayT = powerBayText(r);
    return '<div class="dcs-subslack">' +
      '<div class="dcs-yrow"><span class="dcs-badge gray">미공시</span>' +
        (noteF ? ' <span class="dcs-dim">· ' + esc(noteF) + '</span>' : '') + '</div>' +
      (bayT ? '<div class="dcs-yrow"><span class="dcs-ykv">차단기 여유 Bay</span> ' + esc(bayT) + '</div>' : '') +
      kepcoFoot(r, true) + '</div>';
  }
  function subSlackHead(r) {
    var kv = r.voltage_kv ? r.voltage_kv + 'kV' : '';
    return (kv ? kv + ' · ' : '') + powerShort(r);
  }
  function subSlackDetail(r) {
    if (!hasPowerFields(r)) return '';
    var bayT = powerBayText(r);
    var bayNote = bayT ? '<p class="dcs-ynote">차단기 여유 Bay: <b>' + esc(bayT) + '</b> · ' + kepcoLink(KEPCO_BAY_URL, '한전ON 차단기 여유 Bay', KEPCO_BAY_TITLE) + ' <span class="dcs-onnote">' + KEPCO_LOGIN_TXT + '</span></p>' : '';
    var srcNote = '<p class="dcs-ynote">출처: ' + kepcoLink(KEPCO_SUPPLY_URL, '한전ON 전력공급 여유용량에서 조회', KEPCO_SUPPLY_TITLE) +
      ' <span class="dcs-onnote">' + KEPCO_LOGIN_TXT + '</span> — 시/도·시군구 선택 후 조회 · 조회일 <b>' + esc(powerAsOf(r)) + '</b>' +
      (r.power_slack_saved ? ' · DB 저장 ' + esc(r.power_slack_saved) : '') + '</p>';
    if (hasPowerSlack(r)) {
      var rows = [154, 22].map(function (kv) {
        return '<tr><th>' + (kv === 22 ? '22.9kV' : '154kV') + '</th>' + SLACK_YEARS.map(function (y) {
          var v = powerVal(r, kv, y);
          return '<td' + (v != null ? ' class="has"' : ' class="na"') + '>' + (v != null ? esc(fmt(v, 1)) : '-') + '</td>';
        }).join('') + '</tr>';
      }).join('');
      return '<div class="dcs-sec"><h4>여유용량 — 한전ON 전력공급 여유용량 (연도별 · 부하)</h4>' +
        '<table class="dcs-years"><thead><tr><th>전압</th>' + SLACK_YEARS.map(function (y) { return '<th>' + y.slice(2) + '년</th>'; }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table>' +
        '<p class="dcs-ynote">단위: 한전ON 화면에 표기 없음(규모상 MW) · <b>-</b> = 한전ON 공란(미공시) · 조회일 <b>' + esc(powerAsOf(r)) + '</b>' +
          (r.power_slack_saved ? ' · DB 저장 ' + esc(r.power_slack_saved) : '') + '</p>' +
        srcNote + bayNote +
        '<p class="dcs-ynote">' + esc(KEPCO.note || '한전ON 계통여유정보 공개 화면 조회값. 전력공급 가능 여부를 최종 확정하는 참고자료가 아닙니다.') + '</p></div>';
    }
    /* 전 연도 공란 또는 표 미수록 — 사유 문구를 그대로 쓰고, Bay만 공시됐으면 Bay를 보여 준다 */
    return '<div class="dcs-sec"><h4>여유용량 — 한전ON 전력공급 여유용량 (연도별 · 부하)</h4>' +
      '<p class="dcs-ynote"><span class="dcs-badge gray">미공시</span> ' + esc(powerNoteFull(r) || '한전ON 전력공급 여유용량 표에 값이 공시되지 않았습니다.') + '</p>' +
      bayNote + srcNote +
      '<p class="dcs-ynote">' + esc(KEPCO.note || '한전ON 계통여유정보 공개 화면 조회값. 전력공급 가능 여부를 최종 확정하는 참고자료가 아닙니다.') + '</p></div>';
  }
  function siteSub(r) { return findSubByName(r && r.substation_name); }
  function findSubByName(name) {
    if (!name) return null;
    var full = String(name).replace(/\s+/g, '');
    var key = full.replace(/변전소$/, '');
    for (var i = 0; i < SUBS.length; i++) {
      if (SUBS[i].name_key === key || String(SUBS[i].name || '').replace(/\s+/g, '') === full) return SUBS[i];
    }
    return null;
  }
  function subJumpBtn(name, sub) {
    if (!name) return '';
    if (!sub) return esc(name);
    return '<button type="button" class="dcs-linkbtn" data-dcsubjump="' + esc(sub.id) + '" title="지도에서 이 변전소 위치 보기">' + esc(name) + ' <span>· 지도</span></button>';
  }
  function siteSlackCell(r) {
    var s = siteSub(r);
    if (s && hasPowerFields(s)) {
      return '<button type="button" class="dcs-linkbtn" data-dcsubjump="' + esc(s.id) + '" title="지도에서 ' + esc(s.name) + ' 보기"><b>' + esc(powerShort(s)) + '</b></button>';
    }
    return slackCell(r.substation_slack_mw);
  }
  function siteSlackKpi(r) {
    var s = siteSub(r);
    if (s && hasPowerFields(s)) {
      return '<button type="button" class="dcs-linkbtn" data-dcsubjump="' + esc(s.id) + '" title="지도에서 ' + esc(s.name) + ' 보기"><b>' + esc(powerShort(s)) + '</b></button> <small>한전ON ' + esc(powerAsOf(s)) + '</small>';
    }
    if (r.substation_slack_mw == null) return '<span class="dcs-badge gray">미공시</span>';
    if (r.substation_slack_mw === 0) return '<span class="dcs-badge zero">0 · 여유 없음</span>';
    return fmt(r.substation_slack_mw, 1) + '<small>MW</small>';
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
    group: false,   /* 2026-12-19 — 후보지 전체 178건을 그대로 보여 줍니다 (같은 명칭·좌표 중복 12건 포함, 기본은 묶지 않음) */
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
              ' · 민간공매·유휴 ' + (cnt['민간공매·유휴부지'] || 0) + ') · 변전소 <b>' + nSubs + '</b> (154/345/765kV) · 분산전원연계 기준일 ' + SLACK_ASOF + ' · 한전ON 여유용량 조회일 ' + KEPCO_ASOF + '</p>' +
          '</div>' +
          '<div class="dcs-top-actions">' +
            '<button type="button" class="dcs-btn" id="dcBtnSector" title="데이터센터 섹터의 물건 목록(매각중·진행 예정·임대중)을 엽니다">📋 물건 목록에서 보기</button>' +
            '<button type="button" class="dcs-btn" id="dcBtnMapLayer" title="물건 지도에 DC·후보지 레이어를 켜고 지도 탭으로 이동">🗺️ 지도 레이어 켜기</button>' +
            '<button type="button" class="dcs-btn" id="dcBtnCsv" title="현재 필터 결과를 CSV로 내려받기">📥 CSV</button>' +
          '</div>' +
        '</div>' +

        '<div class="dcs-notes">' +
          '<b>읽는 법</b>' +
          '<ul>' +
            '<li>⚡ <b>DC·후보지 ' + nSites + '건</b>은 개발 전 후보 부지(투자 전)입니다. 섹터별 물건정보(assets) 물건 목록·집계에서는 후보지 중복 건을 분리해 <b>투자·운영·거래 대상</b> 데이터센터만 셉니다 — 두 목록은 서로 겹치지 않습니다.</li>' +
            '<li>변전소 여유는 <b>한전ON 전력공급 여유용량 공개 조회값(연도별 2026~2032, 조회일 ' + KEPCO_ASOF + ' 저장)</b>이 정본입니다. 표시 우선순위는 <b>154kV → 22.9kV → 미공시</b>이며, 화면에 단위 표기가 없어 <b>규모상 MW</b>로 읽습니다. 조회는 <b>' + KEPCO_LOGIN_TXT + '</b>입니다.</li>' +
            '<li>값이 없는 변전소는 <b>미공시</b>로 표시하고 사유(<b>전연도 공란</b> / <b>표 미수록</b>)를 power_slack_note 문구 그대로 적습니다. 차단기 여유 Bay만 공시된 곳은 <b>Bay 여유 N대</b>로 표시합니다. <b>옛 345kV 여유(2026-11-22)와 분산전원 연계 여유(2026-11-23)는 기본 표시에서 제외</b>하고 상세의 참고(구자료)에만 남깁니다. 모두 수전(부하) 확정 용량이 아니며 실제 확정은 한전ON 접속가능용량 조회·전기사용신청으로만 가능합니다.</li>' +
            '<li><b>수전 미확인</b> = 공개 자료에 수전 용량이 없는 건(null)이며, <b>0(여유 없음)</b>과 다릅니다. 여유 0MW는 변전소 공시값 기준입니다.</li>' +
            '<li><b>난이도</b>는 현장·인허가 실사 전 <b>사전 판정</b>입니다. 목록의 <b>345kV 여유(구자료)</b>는 한전 345kV 여유지도 엑셀(2026-11-22) 값으로 관할 변전소가 여러 곳이면 <b>합계</b>입니다.</li>' +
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
            (POWER.length ? '<button type="button" class="dcs-chip" data-dctab="power" title="산단·공장 여유전력 추정표 — 한전ON 154kV 공시 여유 + 공장 잉여 추정 2층 판단 (추정)">⚡ 산단·공장 여유전력<span class="dcs-n">' + POWER.length + '</span></button>' : '') +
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
      setLayer('sites', true);   /* 변전소 레이어는 건드리지 않습니다 — 지도 우측 DC·수전 레이어의 [변전소] 토글로 켭니다 */
      if (window.naiShowView) window.naiShowView('map');
      toast('물건 지도에 DC·후보지 레이어를 켰습니다. 변전소는 지도 우측 ⚡ DC·수전 레이어에서 켜세요.');
    });
    $('#dcDetail').addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('[data-dcclose]')) { closeDetail(); return; }
      var go = t.closest('[data-dcmap]');
      if (go) { goMap(byId(go.getAttribute('data-dcmap'))); return; }
      var pg = t.closest('[data-pmap]');
      if (pg) { var pcr = powerById(pg.getAttribute('data-pmap')); if (pcr) { closeDetail(); goPowerMap(pcr); } return; }
      var sim = t.closest('[data-dcsim]');
      if (sim) { openDcFeas(byId(sim.getAttribute('data-dcsim'))); return; }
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
    /* ⚡ 산단·공장 여유전력 탭 — 정렬·상세·지도 이동 */
    var pts = t.closest('[data-tpsort]');
    if (pts) {
      var pk = pts.getAttribute('data-tpsort');
      if (PWR.sort.key === pk) PWR.sort.dir = -PWR.sort.dir;
      else PWR.sort = { key: pk, dir: (pk === 'name' || pk === 'rank') ? 1 : -1 };
      renderPowerRows();
      return;
    }
    var tts = t.closest('[data-ttsort]');
    if (tts) {
      var tk = tts.getAttribute('data-ttsort');
      if (PWR.tSort.key === tk) PWR.tSort.dir = -PWR.tSort.dir;
      else PWR.tSort = { key: tk, dir: (tk === 'rank' || tk === 'name' || tk === 'loc' || tk === 'industry' || tk === 'corp' || tk === 'grade' || tk === 'contract') ? 1 : -1 };
      renderTenants();
      return;
    }
    var pdet = t.closest('[data-pdetail]');
    if (pdet) { e.preventDefault(); var pdc = powerById(pdet.getAttribute('data-pdetail')); if (pdc) { PWR.sel = pdc.id; openPowerDetail(pdc); } return; }
    var pwsub = t.closest('[data-pwsub]');
    if (pwsub) {
      e.preventDefault();
      var pwsn = pwsub.getAttribute('data-pwsub');
      var pwsr = findSubByName(pwsn);
      if (pwsr) goMap(pwsr); else toast(pwsn + ' 위치를 변전소 목록에서 찾지 못했습니다.');
      return;
    }
    var prow = t.closest('[data-pcid]');
    if (prow) { e.preventDefault(); var pc = powerById(prow.getAttribute('data-pcid')); if (pc) goPowerMap(pc); return; }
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
    /* 변전소 바로 지도로 — 목록·상세의 변전소 항목을 누르면 그 위치로 이동·확대·핀 강조 */
    var sj = t.closest('[data-dcsubjump]');
    if (sj) { e.preventDefault(); var sr = byId(sj.getAttribute('data-dcsubjump')); if (sr) goMap(sr); return; }
    var dbtn = t.closest('[data-dcdetail]');
    if (dbtn) { var dr = byId(dbtn.getAttribute('data-dcdetail')); if (dr) { S.sel = dr.id; openDetail(dr); paintSelected(); } return; }
    if (t.closest('a')) return;   /* 한전ON 링크 등은 그대로 새 탭으로 */
    var row = t.closest('[data-dcid]');
    if (row) {
      var r = byId(row.getAttribute('data-dcid'));
      if (!r) return;
      if (S.tab === 'subs') { goMap(r); return; }
      S.sel = r.id; openDetail(r); paintSelected();
    }
  }

  /* 탭 전환(다른 화면에서 "스크리닝 상세 보기"로 들어올 때도 사용) */
  function switchTab(tab) {
    S.tab = tab === 'subs' ? 'subs' : (tab === 'power' ? 'power' : 'sites');
    $$('#dcView [data-dctab]').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-dctab') === S.tab); });
    var sf = $('#dcSiteFilters'), sbf = $('#dcSubFilters');
    if (sf) sf.classList.toggle('hidden', S.tab !== 'sites');
    if (sbf) sbf.classList.toggle('hidden', S.tab !== 'subs');
  }

  /** DC 스크리닝 화면에서 그 항목의 상세를 바로 연다(지도 팝업의 버튼). */
  function showInScreening(rec) {
    if (!rec) return;
    if (window.naiShowView) window.naiShowView('dc');
    setTimeout(function () {
      buildView();
      switchTab(rec.type === '변전소' ? 'subs' : 'sites');
      renderTable();
      S.sel = rec.id; openDetail(rec); paintSelected();
    }, 120);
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

  /** 정렬·필터용 대푯값 — 한전ON 연도별 값(154kV 우선)만. 없으면 -1 (레거시 값은 쓰지 않는다) */
  function subSlackVal(r) {
    var p = powerPairs(r);
    return p.length ? p[0].v : -1;
  }
  function subHasVal(r) {
    return powerPairs(r).length > 0;
  }
  function filteredSubs() {
    var out = SUBS.filter(function (r) {
      if (S.sido !== 'ALL' && r.sido !== S.sido) return false;
      if (S.kv !== 'ALL' && String(r.voltage_kv) !== S.kv) return false;
      if (S.slack === 'yes' && !(subHasVal(r) && subSlackVal(r) > 0)) return false;
      if (S.slack === 'zero' && !(subHasVal(r) && subSlackVal(r) === 0)) return false;
      if (S.slack === 'none' && subHasVal(r)) return false;
      if (S.q && !matchText(r, S.q)) return false;
      return true;
    });
    var k = S.ssort.key, d = S.ssort.dir;
    out.sort(function (a, b) {
      var va, vb;
      if (k === 'name') { va = String(a.name || ''); vb = String(b.name || ''); }
      else if (k === 'kv') { va = a.voltage_kv || 0; vb = b.voltage_kv || 0; }
      else if (k === 'slack') { va = subSlackVal(a); vb = subSlackVal(b); }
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
    var gn = $('#dcView .dcs-notes');
    if (gn) gn.classList.toggle('hidden', S.tab === 'power');   /* 산단 탭은 자체 주의문을 표에 붙입니다 */
    if (S.tab === 'subs') return renderSubs(wrap);
    if (S.tab === 'power') return renderPower(wrap);
    var rows = filteredSites();
    var dupExtra = rows.reduce(function (a, r) { return a + ((r._dup || 1) - 1); }, 0);
    if (!S.group) dupExtra = rows.length - collapseDups(rows).length;   /* 묶지 않아도 중복 건수는 알려 줍니다 */
    $('#dcCount').innerHTML = '결과 <b>' + rows.length + '</b> / ' + SITES.length + '건' +
      (dupExtra ? ' <span class="dcs-dim">(' + (S.group ? '중복 ' + dupExtra + '건 묶음' : '같은 명칭·좌표 중복 ' + dupExtra + '건 포함') + ')</span>' : '');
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
        '<td>' + (r.substation_name ? subJumpBtn(r.substation_name, siteSub(r)) : '<span class="dcs-dim">-</span>') + '</td>' +
        '<td>' + kvBadge(r.substation_voltage_kv) + '</td>' +
        '<td class="num">' + (isNum(r.substation_distance_km) ? fmt(r.substation_distance_km, 2) : '<span class="dcs-dim">-</span>') + '</td>' +
        '<td class="num">' + siteSlackCell(r) + '</td>' +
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
      '<th data-dcssort="name"' + thCls('name', 1) + '>변전소 · 여유용량' + sortMark('name', 1) + '</th>' +
      '<th data-dcssort="sido"' + thCls('sido', 1) + '>시도 · 시군구' + sortMark('sido', 1) + '</th>' +
      '<th data-dcssort="kv"' + thCls('kv', 1) + '>전압' + sortMark('kv', 1) + '</th>' +
      '<th data-dcssort="slack"' + thCls('slack', 1) + '>여유용량 — 한전ON 공개 조회' + infoTip('한전ON 전력공급 여유용량 공개 화면(EWM104D04)의 연도별 값(2026~2032, 조회일 2026-12-18 저장). 화면에 단위 표기가 없어 규모상 MW로 읽습니다. 공란(-)은 미공시입니다. 조회는 로그인 없이 가능합니다.') + sortMark('slack', 1) + '</th>' +
      '<th data-dcssort="g345"' + thCls('g345', 1) + '>345kV 여유(구자료·2026-11-22)' + infoTip('구자료 — 한전 345kV 여유지도 엑셀(2026-11-22) 기반 grid345_slack_mw. ' + (META.grid345_note || '') + ' 한전ON 2026-12-18 조회값이 정본이며 기본 표시에서 제외, 참고용으로만 남깁니다.') + sortMark('g345', 1) + '</th>' +
      '<th>좌표</th><th>조회일</th></tr></thead>';
    var body = rows.map(function (r) {
      var kv = r.voltage_kv ? r.voltage_kv + 'kV' : '';
      var asof = hasPowerFields(r) ? powerAsOf(r) : '';
      return '<tr class="dcs-subrow" data-dcid="' + esc(r.id) + '" title="눌러서 지도에서 이 변전소 위치 보기">' +
        '<td class="dcs-c-name"><div class="dcs-nmline"><span class="dcs-nm">' + esc(r.name || '-') + '</span>' +
          '<span class="dcs-subval">' + esc((kv ? kv + ' · ' : '') + powerShort(r)) + '</span>' +
          '<button type="button" class="dcs-minilink" data-dcdetail="' + esc(r.id) + '" title="상세 정보 보기">상세</button></div></td>' +
        '<td>' + esc([r.sido, r.sigungu].filter(Boolean).join(' ')) + '</td>' +
        '<td>' + kvBadge(r.voltage_kv) + '</td>' +
        '<td>' + subSlackCell(r) + '</td>' +
        '<td class="num">' + (r.grid345_slack_mw == null ? '<span class="dcs-dim">-</span>' : '<span class="dcs-dim">' + fmt(r.grid345_slack_mw, 1) + '</span>') + '</td>' +
        '<td>' + clip(isApprox(r) ? '근사 좌표' : '지도 좌표', 12) + '</td>' +
        '<td>' + (asof ? esc(asof) : '<span class="dcs-dim">-</span>') + '</td>' +
      '</tr>';
    }).join('');
    wrap.innerHTML = '<table class="dcs-table subs" style="min-width:1100px">' + head + '<tbody>' + (body || '') + '</tbody></table>' +
      (rows.length ? '' : '<div class="dcs-empty">조건에 맞는 변전소가 없습니다.</div>');
  }

  /* ═══════════════════ ⚡ 산단·공장 여유전력 (2026-12-19) ═══════════════════
     데이터: dc_power_data.js window.NAI_DC_POWER — 원본 xlsx 시트 02~05 그대로(새로 계산하지 않음).
     · 02 산단별 여유전력 추정표 10곳 → 표 · 상세 · 지도 이동
     · 03 변전소 매칭상세 → 상세 패널 표 · 지도 팝업
     · 04 양산 북정동 입주업체 558곳 → 접이식 표(기본 닫힘, 검색·정렬)
     · 05 양산시범 감축시나리오 → 1쪽 요약 카드
     · 10개 산단 입주기업 목록(2026-12-19) — dc_tenants/spXX.js 지연 로드 · indtenants.js 가 산단 상세에
       입주기업 탐색기(SI 매수 후보 · 여유전력 회수 후보 · 기존 등록 SI · 같은 산단 인근 물건)를 붙입니다.
     등급: ① 한전ON 154kV 2026 공시 · ② 추정(부하율 60%·계약/최대 80%·원단위 서광수 2014) · 상한 이론적 상한·공장주 동의·계통 제약 미반영 · 공란은 0이 아니라 미확인. */
  var PWR_TIP = {
    l1: '한전ON 154kV 2026 공시 — 산단 좌표 반경 10km 내 한전ON 전력공급 여유용량(EWM104D04) 154kV 2026년 공시값이 있는 최근접 변전소 최대 3곳의 합. 공란(-)은 0이 아니라 미확인으로 처리하며 합계에서 제외합니다. 실제 확정은 한전 기술검토·전기사용신청으로만 가능합니다.',
    l2: '추정 — 분양 산업시설구역 면적 × 업종 가중 원단위(서광수 2014) → 평균부하(÷8,760h) → 최대수요(부하율 60% 가정) → 계약전력(최대수요÷0.8 가정) → 잉여(계약−최대). 공개 자료가 없어 확인되지 않은 가정이며 실제는 공장별 한전 고지서로 확정해야 합니다.',
    cap: '회수 가능 개략 상한 = min(①,②). 모든 공장이 계약전력을 최대수요 수준까지 감축·환원한다는 이론적 상한이며 공장주 동의·협상 비용·계약 변경 가능성·조업 특성·계통 제약은 반영하지 않았습니다.',
    sub: '한전ON 154kV 2026 공시 여유는 수십 MW 수준인 사례가 많아 100MW 이상 DC 인입은 345kV 연계 또는 변전소 신설·보강이 전제입니다. 이 표의 수치는 확정 수전용량이 아닙니다.'
  };
  function powerById(id) { for (var i = 0; i < POWER.length; i++) if (POWER[i].id === id) return POWER[i]; return null; }
  function pwNum(v) {
    if (typeof v === 'number') return v;
    var s = String(v == null ? '' : v).replace(/,/g, '').trim();
    if (!s || s === '미확인' || s === '미공시') return null;
    var n = Number(s);
    return isFinite(n) ? n : null;
  }
  function pwShortName(c) {
    var s = String(c.name || '').replace(/\s*\(.*$/, '').replace(/\s*국가산업단지.*$/, '').replace(/\s*일반산업단지.*$/, '').trim();
    if (s.length > 12) s = s.replace(/\s*첨단시스템반도체.*$/, ' 첨단반도체');
    return s;
  }
  function pwSortVal(c, k) {
    if (k === 'cap') return c.cap == null ? -1 : c.cap;
    if (k === 'l1') return c.l1 == null ? -1 : c.l1;
    if (k === 'l2') return c.l2 == null ? -1 : c.l2;
    if (k === 'rank') return c.rank;
    if (k === 'name') return String(c.name || '');
    return c.rank;
  }
  function pwL1Cell(c) {
    var g = '<div class="dcs-pw-grade"><span class="dcs-badge soft" title="' + esc(PWR_TIP.l1) + '">한전ON 154kV 2026 공시</span></div>';
    if (c.l1 == null) {
      return '<span class="dcs-badge warn" title="' + esc('한전ON 154kV 2026년 154kV 공시값 없음(원본 표기: ' + c.l1_raw + '). 0이 아니라 미확인입니다.') + '">미확인</span>' + g;
    }
    return '<b>' + fmt(c.l1, 1) + '</b><span class="dcs-dim">MW</span>' + g;
  }
  function pwL2Cell(c) {
    var g = '<div class="dcs-pw-grade"><span class="dcs-badge warn" title="' + esc(POW.grades && POW.grades.l2 ? POW.grades.l2 : PWR_TIP.l2) + '">추정</span></div>';
    if (c.l2 == null) return '<span class="dcs-badge warn">미확인</span>' + g;
    var sub = (c.l2 === 0) ? '<div class="dcs-pw-sub dcs-dim">입주 0(개발 전)</div>' : '';
    return '<b>' + fmt(c.l2, 1) + '</b><span class="dcs-dim">MW</span>' + sub + g;
  }
  function pwCapCell(c) {
    var g = '<div class="dcs-pw-grade"><span class="dcs-badge soft" title="' + esc(PWR_TIP.cap) + '">이론적 상한</span></div>';
    if (c.cap == null) {
      return '<span class="dcs-badge warn" title="' + esc('① 인입 여유가 미확인이라 상한을 숫자로 내지 않습니다.') + '">미확인</span>' + g;
    }
    var sub = (c.cap === 0) ? '<div class="dcs-pw-sub dcs-dim">입주 0(개발 전)</div>' : '';
    return '<b class="dcs-pw-cap">' + (c.cap === 0 ? '0' : fmt(c.cap, 1)) + '</b><span class="dcs-dim">MW</span>' + sub + g;
  }
  /** ① 인입 여유 합산에 포함된 154kV 2026 공시값 보조 변전소(최근접 1~3 밖) — 03시트 구분 '154kV 공시값 보조' */
  function pwAuxRows(c) {
    return (c.det || []).filter(function (d) {
      var v = d.y154 && d.y154[0];
      return !/^최근접/.test(d.kind) && v != null && v !== '' && v !== '미공시' && v !== '미확인';
    });
  }
  function pwAuxHtml(c) {
    var aux = pwAuxRows(c);
    if (!aux.length) return '';
    return '<div class="dcs-pw-nrow dcs-pw-aux"><span class="dcs-dim">① 154kV 2026 공시 합산:</span> ' + aux.map(function (d) {
      return esc(d.name) + ' <b>' + esc(String(d.y154[0])) + '</b>MW';
    }).join(' · ') + '</div>';
  }
  function pwNearCell(c) {
    var rows = (c.det || []).filter(function (d) { return /^최근접/.test(d.kind); }).slice(0, 3);
    if (!rows.length) return '<span class="dcs-dim">-</span>';
    return '<div class="dcs-pw-near">' + rows.map(function (d) {
      var v = (d.y154 && d.y154[0]) ? String(d.y154[0]) : '';
      var vt = (!v || v === '미공시' || v === '미확인') ? '<span class="dcs-badge gray">미확인</span>' : (esc(v) + 'MW');
      var bay = (d.bay && d.bay !== '미공시') ? ('Bay ' + esc(d.bay)) : '<span class="dcs-dim">Bay 미확인</span>';
      return '<div class="dcs-pw-nrow"><button type="button" class="dcs-linkbtn" data-pwsub="' + esc(d.name) + '" title="지도에서 이 변전소 위치 보기">' + esc(d.name) + '</button> ' +
        '<span class="dcs-dim">' + esc(d.kv) + 'kV · ' + esc(d.km) + 'km</span> · ' + vt + ' · ' + bay + '</div>';
    }).join('') + pwAuxHtml(c) + '</div>';
  }

  /* 🏭 입주기업 · SI 후보 열 (2026-12-19) — 요약은 dc_power_data.js complexes[].tenants_summary, 목록은 상세에서 지연 로드 */
  function pwTenCell(c) {
    var s = (c && c.tenants_summary) || { n: 0 };
    if (!s.n) return '<span class="dcs-badge gray" title="KICOX 팩토리온 2026-11 입주업체 없음 — 개발 전">입주 0(개발 전)</span>';
    return '<button type="button" class="dcs-minilink" data-pdetail="' + esc(c.id) + '" title="산단 상세에서 입주기업 목록 · SI 매수 후보 · 여유전력 회수 후보 · 인근 물건 보기">🏭 ' + fmt(s.n) + '곳 보기</button>' +
      '<div class="dcs-pw-sub dcs-dim" style="margin-top:2px">상장 ' + fmt(s.listed_n || 0) + ' · 대기업 ' + fmt(s.big_n || 0) + ' · 잉여 합 ' + fmt(s.spare_sum || 0, 1) + 'MW</div>';
  }
  function renderPower(wrap) {
    if (!POWER.length) {
      $('#dcCount').innerHTML = '산단 <b>0</b>곳';
      wrap.innerHTML = '<div class="dcs-empty">산단·공장 여유전력 데이터가 없습니다.</div>';
      return;
    }
    if (!document.getElementById('dcPowerRows')) {
      var th = function (k, label, tip) {
        return '<th data-tpsort="' + k + '"' + (PWR.sort.key === k ? ' class="is-sort"' : '') + '>' + label + (tip ? infoTip(tip) : '') +
          '<span class="dcs-sort">' + (PWR.sort.key === k ? (PWR.sort.dir > 0 ? '▲' : '▼') : '↕') + '</span></th>';
      };
      wrap.innerHTML =
        '<div class="dcs-pw">' +
          '<div class="dcs-pw-warn">' +
            '<div><b>' + esc(POW.header_warn || '') + '</b></div>' +
            '<div class="dcs-pw-grades"><span class="dcs-badge soft">① 인입 여유 = 한전ON 154kV 2026 공시</span> <span class="dcs-badge warn">② 공장 잉여 = 추정(부하율 60%·계약/최대 80%·원단위 서광수 2014)</span> <span class="dcs-badge soft">상한 = 이론적 상한·공장주 동의·계통 제약 미반영</span> <span class="dcs-badge gray">공란은 0이 아니라 미확인</span></div>' +
            '<div class="dcs-pw-law"><b>법적 제약</b> ' + esc(POW.law || '') + '</div>' +
          '</div>' +
          '<div class="dcs-pw-tablewrap">' +
            '<table class="dcs-table pw" id="dcPowerTable">' +
              '<thead><tr>' +
                th('rank', '순위') +
                th('name', '산단명 · 소재지') +
                th('l1', '① 인입 여유(MW)', PWR_TIP.l1) +
                th('l2', '② 공장 잉여 추정(MW)', PWR_TIP.l2) +
                th('cap', '회수 가능 개략 상한(MW) = min(①,②)', PWR_TIP.cap) +
                '<th>🏭 입주기업 · SI 후보</th>' +
                '<th>병목 층</th>' +
                '<th>최근접 변전소 (전압 · 거리 · 154kV 2026 여유 · Bay)</th>' +
              '</tr></thead>' +
              '<tbody id="dcPowerRows"></tbody>' +
            '</table>' +
            '<div class="dcs-pw-footnote">' + esc(POW.coords_note || '') + ' 좌표 등급: 추정 · 기준일 ' + esc(POW.asof || '') + ' · 원본: 산단·공장 여유전력 추정표 시트 02~05</div>' +
          '</div>' +
          pilotCardHtml() +
          tenantsHtml() +
        '</div>';
      bindPowerTenants();
    }
    renderPowerRows();
  }

  function updatePowerSortMarks() {
    $$('#dcPowerTable th[data-tpsort]').forEach(function (el) {
      var k = el.getAttribute('data-tpsort');
      var sp = el.querySelector('.dcs-sort');
      if (sp) sp.textContent = PWR.sort.key === k ? (PWR.sort.dir > 0 ? '▲' : '▼') : '↕';
      el.classList.toggle('is-sort', PWR.sort.key === k);
    });
  }

  function renderPowerRows() {
    var tb = document.getElementById('dcPowerRows');
    if (!tb) return;
    var q = (S.q || '').toLowerCase();
    var rows = POWER.filter(function (c) {
      if (!q) return true;
      var hay = [c.name, c.loc, c.industry, c.bottleneck, c.t345, c.basis, c.sg].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    var s = PWR.sort, d = s.dir;
    rows.sort(function (a, b) {
      if (s.key === 'name') return String(a.name || '').localeCompare(String(b.name || '')) * d || (a.rank - b.rank);
      var va = pwSortVal(a, s.key), vb = pwSortVal(b, s.key);
      if (va === vb) return a.rank - b.rank;
      return (va - vb) * d;
    });
    var tenTotal = 0;
    POWER.forEach(function (c) { var ts = c.tenants_summary; tenTotal += (ts && ts.n) ? Number(ts.n) : 0; });
    $('#dcCount').innerHTML = '산단 <b>' + rows.length + '</b> / ' + POWER.length + '곳 · 입주업체 <b>' + fmt(tenTotal) + '</b>곳(10개 산단, KICOX 팩토리온 2026-11)';
    tb.innerHTML = rows.map(function (c) {
      return '<tr data-pcid="' + esc(c.id) + '" title="눌러서 지도에서 이 산단 위치로 이동 · 변전소 매칭 상세">' +
        '<td class="num"><b>' + esc(c.rank) + '</b></td>' +
        '<td class="dcs-c-name"><span class="dcs-nm">' + esc(c.name) + '</span>' +
          '<span class="dcs-sub">' + esc(c.loc) + ' · ' + esc(c.industry) + '</span>' +
          '<span class="dcs-sub" title="' + esc(c.coord_note) + '">좌표 등급: <b>' + esc(c.coord_grade) + '</b> (산단명 지오코딩 대표점)</span>' +
          '<div><button type="button" class="dcs-minilink" data-pdetail="' + esc(c.id) + '" title="02·03시트 상세 보기(변전소 매칭 상세)">상세 · 변전소 매칭</button> <span class="dcs-dim" style="font-size:10.4px">행을 누르면 🗺️ 지도로 이동</span></div></td>' +
        '<td class="num">' + pwL1Cell(c) + '</td>' +
        '<td class="num">' + pwL2Cell(c) + '</td>' +
        '<td class="num">' + pwCapCell(c) + '</td>' +
        '<td>' + pwTenCell(c) + '</td>' +
        '<td>' + esc(c.bottleneck) + '</td>' +
        '<td>' + pwNearCell(c) + '</td>' +
      '</tr>';
    }).join('') || '<tr><td colspan="8"><div class="dcs-empty">조건에 맞는 산단이 없습니다. 검색어를 지우거나 필터 초기화를 누르세요.</div></td></tr>';
    updatePowerSortMarks();
  }

  function pilotCardHtml() {
    var p = POW.pilot;
    if (!p || !p.sections || !p.sections.length) return '';
    var secs = p.sections.map(function (s) {
      return '<div class="dcs-pw-psec"><h5>' + esc(s.h) + '</h5>' + s.items.map(function (it) {
        var cls = /확정|법령|공시|절차/.test(it.grade || '') ? 'soft' : (/미확인/.test(it.grade || '') ? 'warn' : 'gray');
        return '<div class="dcs-pw-pitem"><div class="dcs-pw-pk">' + esc(it.k) + (it.grade ? ' <span class="dcs-badge ' + cls + '">' + esc(it.grade) + '</span>' : '') + '</div>' +
          '<div class="dcs-pw-pv">' + esc(it.v) + '</div>' +
          (it.src ? '<div class="dcs-pw-psrc">출처: ' + esc(it.src) + '</div>' : '') + '</div>';
      }).join('') + '</div>';
    }).join('');
    return '<section class="dcs-pw-pilot" id="dcPilotCard">' +
      '<div class="dcs-pw-phead"><span class="dcs-badge t-private">시범 1쪽</span> <b>' + esc(p.title) + '</b>' +
        '<div class="dcs-pw-psub">' + esc(p.sub) + '</div></div>' +
      '<div class="dcs-pw-pgrid">' + secs + '</div>' +
    '</section>';
  }

  /* ── 04 양산 북정동 입주업체 558곳 — 접이식 표(기본 닫힘, 검색·정렬) ── */
  var TEN_COLS = [
    { k: 'rank', i: 0, t: '순위' }, { k: 'loc', i: 1, t: '입지 구분' }, { k: 'name', i: 2, t: '회사명' },
    { k: 'addr', i: 3, t: '공장주소(도로명)' }, { k: 'industry', i: 4, t: '업종명(대표업종)' },
    { k: 'corp', i: 6, t: '구분' }, { k: 'aff', i: 7, t: '계열(확인된 경우만)' },
    { k: 'emp', i: 8, t: '종업원수(2026.11)' }, { k: 'area', i: 9, t: '용지면적(㎡, 2021 확인)' },
    { k: 'unit', i: 11, t: '원단위(kWh/㎡·연)' }, { k: 'mwh', i: 12, t: '연간 전력사용량 추정(MWh/연)' },
    { k: 'surplus', i: 13, t: '개별 공장 잉여 추정(MW)' }, { k: 'grade', i: 14, t: '등급' },
    { k: 'contract', i: 15, t: '개별 계약전력' }, { k: 'note', i: 16, t: '비고' }
  ];
  var TEN_NUM = { rank: 1, emp: 1, area: 1, unit: 1, mwh: 1, surplus: 1 };
  function tenantsHtml() {
    var t = POW.tenants;
    if (!t || !t.rows || !t.rows.length) return '';
    return '<details class="dcs-pw-tenants" id="dcPwTenants"' + (PWR.tOpen ? ' open' : '') + '>' +
      '<summary><b>📋 양산 북정동 일대 입주업체 ' + t.total + '곳</b> <span class="dcs-dim">— 양산산막일반산업단지 227 · 북정동 200 · 산막동 131 · 개별 공장 잉여 추정 큰 순 · 개별 계약전력 전 행 미확인</span></summary>' +
      '<div class="dcs-pw-tnote">' + esc(t.note) + '</div>' +
      '<div class="dcs-pw-ttools">' +
        '<span class="dcs-search"><span class="dcs-sico">⌕</span><input id="dcTenantSearch" type="search" autocomplete="off" placeholder="회사명 · 주소 · 업종 · 계열 검색" value="' + esc(PWR.tq) + '"></span>' +
        '<span class="dcs-count" id="dcTenantCount"></span>' +
      '</div>' +
      '<div class="dcs-pw-twrap" id="dcTenantWrap"></div>' +
    '</details>';
  }
  function bindPowerTenants() {
    var det = document.getElementById('dcPwTenants');
    if (!det) return;
    det.addEventListener('toggle', function () {
      PWR.tOpen = det.open;
      if (det.open) renderTenants();
    });
    var inp = document.getElementById('dcTenantSearch');
    if (inp) inp.addEventListener('input', function () { PWR.tq = inp.value.trim(); renderTenants(); });
    if (PWR.tOpen) renderTenants();
  }
  function renderTenants() {
    var wrap = document.getElementById('dcTenantWrap');
    if (!wrap) return;
    var t = POW.tenants, q = (PWR.tq || '').toLowerCase();
    var rows = t.rows.filter(function (r) {
      if (!q) return true;
      return [r[1], r[2], r[3], r[4], r[6], r[7], r[16]].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    var s = PWR.tSort, col = null;
    for (var ci = 0; ci < TEN_COLS.length; ci++) if (TEN_COLS[ci].k === s.key) col = TEN_COLS[ci];
    var idx = col ? col.i : 0;
    rows.sort(function (a, b) {
      if (TEN_NUM[s.key]) {
        var na = pwNum(a[idx]), nb = pwNum(b[idx]);
        if (na == null && nb == null) return a[0] - b[0];
        if (na == null) return 1;
        if (nb == null) return -1;
        return ((na - nb) * s.dir) || (a[0] - b[0]);
      }
      return String(a[idx] || '').localeCompare(String(b[idx] || '')) * s.dir || (a[0] - b[0]);
    });
    var cnt = document.getElementById('dcTenantCount');
    if (cnt) cnt.innerHTML = '결과 <b>' + rows.length + '</b> / ' + t.total + '곳';
    var head = '<thead><tr>' + TEN_COLS.map(function (c) {
      return '<th data-ttsort="' + c.k + '"' + (PWR.tSort.key === c.k ? ' class="is-sort"' : '') + '>' + esc(c.t) +
        '<span class="dcs-sort">' + (PWR.tSort.key === c.k ? (PWR.tSort.dir > 0 ? '▲' : '▼') : '↕') + '</span></th>';
    }).join('') + '</tr></thead>';
    var body = rows.map(function (r) {
      var isUnk = function (v) { return v === '' || v == null || String(v) === '미확인'; };
      return '<tr>' +
        '<td class="num">' + esc(r[0]) + '</td>' +
        '<td>' + esc(r[1]) + '</td>' +
        '<td class="dcs-c-name"><span class="dcs-nm">' + esc(r[2]) + '</span></td>' +
        '<td>' + esc(r[3]) + '</td>' +
        '<td>' + esc(r[4]) + (r[5] ? ' <span class="dcs-dim">(' + esc(r[5]) + ')</span>' : '') + '</td>' +
        '<td>' + (r[6] && r[6] !== '일반' ? '<span class="dcs-badge t-deal">' + esc(r[6]) + '</span>' : '<span class="dcs-dim">일반</span>') + '</td>' +
        '<td>' + (r[7] ? esc(r[7]) : '<span class="dcs-dim">-</span>') + '</td>' +
        '<td class="num">' + (r[8] !== '' ? esc(r[8]) : '<span class="dcs-dim">-</span>') + '</td>' +
        '<td class="num" title="면적 출처: ' + esc(r[10]) + '">' + (isUnk(r[9]) ? '<span class="dcs-badge gray">미확인</span>' : esc(r[9])) + '</td>' +
        '<td class="num">' + (isUnk(r[11]) ? '<span class="dcs-dim">미확인</span>' : esc(r[11])) + '</td>' +
        '<td class="num">' + (isUnk(r[12]) ? '<span class="dcs-badge gray">미확인</span>' : esc(r[12])) + '</td>' +
        '<td class="num">' + (isUnk(r[13]) ? '<span class="dcs-badge gray">미확인</span>' : '<b>' + esc(r[13]) + '</b>') + '</td>' +
        '<td>' + (isUnk(r[14]) ? '<span class="dcs-badge gray">미확인</span>' : '<span class="dcs-badge warn">' + esc(r[14]) + '</span>') + '</td>' +
        '<td>' + (isUnk(r[15]) ? '<span class="dcs-badge warn" title="개별 계약전력은 공개자료상 확인 불가(한전 전력데이터서비스 공장주 동의 필요)">미확인</span>' : esc(r[15])) + '</td>' +
        '<td>' + (r[16] ? esc(r[16]) : '') + '</td>' +
      '</tr>';
    }).join('');
    wrap.innerHTML = '<table class="dcs-table pw-ten" id="dcTenantTable">' + head + '<tbody>' + body + '</tbody></table>' +
      (rows.length ? '' : '<div class="dcs-empty">조건에 맞는 입주업체가 없습니다.</div>');
  }

  /* ── 상세 패널 — 02 표 + 03 변전소 매칭 상세 ── */
  function openPowerDetail(c) {
    var el = $('#dcDetail');
    if (!el) return;
    var sec = [];
    sec.push('<div class="dcs-kpis">' +
      '<div class="dcs-kpi"><div class="k">① 산단 인입 여유</div><div class="v">' + (c.l1 == null ? '<span class="dcs-badge warn">미확인</span>' : fmt(c.l1, 1) + '<small>MW</small>') + '</div><div class="dcs-pw-grade"><span class="dcs-badge soft" title="' + esc(PWR_TIP.l1) + '">한전ON 154kV 2026 공시</span></div></div>' +
      '<div class="dcs-kpi"><div class="k">② 공장 잉여 추정</div><div class="v">' + (c.l2 == null ? '<span class="dcs-badge warn">미확인</span>' : fmt(c.l2, 1) + '<small>MW</small>') + '</div><div class="dcs-pw-grade"><span class="dcs-badge warn" title="' + esc(PWR_TIP.l2) + '">추정</span></div></div>' +
      '<div class="dcs-kpi"><div class="k">회수 가능 개략 상한</div><div class="v">' + (c.cap == null ? '<span class="dcs-badge warn">미확인</span>' : (c.cap === 0 ? '0' : fmt(c.cap, 1)) + '<small>MW</small>') + '</div><div class="dcs-pw-grade"><span class="dcs-badge soft" title="' + esc(PWR_TIP.cap) + '">이론적 상한</span></div></div>' +
      '<div class="dcs-kpi"><div class="k">병목 층</div><div class="v" style="font-size:12.2px;line-height:1.4">' + esc(c.bottleneck) + '</div></div>' +
    '</div>');

    sec.push('<div class="dcs-sec"><h4>산단 개요 (02시트)</h4><dl class="dcs-kv">' +
      kvRow('산단명', esc(c.name)) +
      kvRow('소재지', esc(c.loc)) +
      kvRow('주요 업종', esc(c.industry)) +
      kvRow('입주 · 가동 업체', esc(String(c.firms)) + '곳 · ' + esc(String(c.run)) + '곳') +
      kvRow('총 부지면적(지정)', esc(String(c.total_area)) + '천㎡') +
      kvRow('산업시설구역 분양', esc(String(c.ind_area)) + '천㎡') +
      kvRow('산단 전력사용량 추정', (c.mwh === '—' || c.mwh === '' ? '미확인' : esc(String(c.mwh)) + 'MWh/연') + ' <span class="dcs-badge ' + (c.mwh_grade === '추정' ? 'warn' : 'gray') + '">' + esc(c.mwh_grade || '-') + '</span>') +
      kvRow('추정 근거', esc(c.basis)) +
      kvRow('345kV 최근접(참고)', esc(c.t345)) +
      kvRow('참고 실측', esc(c.sg)) +
      kvRow('좌표', esc(c.lat + ', ' + c.lng) + ' <span class="dcs-badge warn">' + esc(c.coord_grade) + '</span> <span class="dcs-dim">' + esc(c.coord_note) + '</span>') +
    '</dl></div>');

    var det = c.det || [];
    var detRows = det.map(function (d) {
      var ys = (d.y154 || []).map(function (v) {
        return '<td' + (v === '미공시' || v === '' ? ' class="na"' : ' class="has"') + '>' + (v === '미공시' || v === '' ? '-' : esc(String(v))) + '</td>';
      }).join('');
      return '<tr><td class="l">' + esc(d.kind) + '</td><td class="l"><b>' + esc(d.name) + '</b></td><td>' + esc(d.kv) + '</td><td>' + esc(d.km) + '</td>' + ys +
        '<td' + (d.y22_2026 === '미공시' ? ' class="na"' : ' class="has"') + '>' + (d.y22_2026 === '미공시' ? '-' : esc(String(d.y22_2026))) + '</td>' +
        '<td' + (d.slack === '미공시' ? ' class="na"' : ' class="has"') + '>' + (d.slack === '미공시' ? '-' : esc(String(d.slack))) + '</td>' +
        '<td>' + (d.bay === '미공시' ? '-' : esc(String(d.bay))) + '</td>' +
        '<td class="l">' + (d.note ? esc(d.note) : '') + '</td></tr>';
    }).join('');
    sec.push('<div class="dcs-sec"><h4>변전소 매칭 상세 (03시트) — 한전ON 2026-12-18 · slack_mw 2026-11-23</h4>' +
      '<div class="dcs-pw-dwrap"><table class="dcs-pw-dtable">' +
        '<thead><tr><th>구분</th><th>변전소</th><th>kV</th><th>km</th><th>154kV<br>2026</th><th>2027</th><th>2028</th><th>2029</th><th>2030</th><th>2031</th><th>2032</th><th>22.9kV<br>2026</th><th>slack<br>MW</th><th>Bay<br>free/total</th><th>비고</th></tr></thead>' +
        '<tbody>' + (detRows || '<tr><td colspan="15">매칭 상세 없음</td></tr>') + '</tbody>' +
      '</table></div>' +
      '<p class="dcs-ynote">154kV 2026 = 한전ON 전력공급 여유용량 공시값(MW) · <b>-</b> = 공란(미공시, 0이 아님) · 한전ON 공시값은 산단 좌표 반경 10km 내 최근접 변전소 기준입니다.</p></div>');

    sec.push('<div class="dcs-notes" style="margin-bottom:0"><b>주의</b> — 모든 수치는 후보 선별·우선순위용 <b>추정</b>이며 확정 수전용량이 아닙니다. ①은 한전ON 154kV 2026 공시, ②는 면적×업종 원단위(서광수 2014)에 부하율 60%·계약전력=최대수요/0.8 가정을 적용한 추정, 상한은 이론적 상한으로 공장주 동의·계통 제약 미반영입니다. ' + esc(POW.law || '') + '</div>');

    el.innerHTML =
      '<div class="dcs-dhead">' +
        '<button type="button" class="dcs-dclose" data-dcclose aria-label="닫기">×</button>' +
        '<div class="dcs-dtop"><span class="dcs-badge t-private">산단·공장 여유전력</span><span class="dcs-badge soft">' + esc(c.rank) + '순위</span><span class="dcs-badge warn">추정</span></div>' +
        '<h3>' + esc(c.name) + '</h3>' +
        '<div class="dcs-daddr">' + esc(c.loc) + '</div>' +
      '</div>' +
      '<div class="dcs-dbody">' + sec.join('') + '</div>' +
      '<div class="dcs-dfoot">' +
        '<button type="button" class="dcs-btn" data-pmap="' + esc(c.id) + '">🗺️ 지도에서 보기</button>' +
        '<button type="button" class="dcs-btn" data-dcclose>닫기</button>' +
      '</div>';
    el.classList.remove('hidden');
    /* 🏭 입주기업 · SI 매수자 연동 (2026-12-19) — indtenants.js 가 상세 본문에 입주기업 탐색기를 붙입니다 */
    if (window.NAI_IND_TENANTS && typeof window.NAI_IND_TENANTS.mount === 'function') {
      try { window.NAI_IND_TENANTS.mount(el, c); } catch (eInd) { /* noop */ }
    }
  }

  /* ── 지도 이동 + 매칭 상세 팝업 ── */
  function makePowerMark(c, map) {
    var el = document.createElement('div');
    el.className = 'dcs-pw-ov';
    var mark = document.createElement('div');
    mark.className = 'dcs-pw-mark';
    mark.textContent = '🏭';
    var lab = document.createElement('span');
    lab.className = 'dcs-pw-label';
    lab.textContent = pwShortName(c) + ' · 상한 ' + (c.cap == null ? '미확인' : (c.cap === 0 ? '0' : fmt(c.cap, 1) + 'MW'));
    el.appendChild(mark); el.appendChild(lab);
    el.title = c.name + ' · 회수 가능 개략 상한 ' + (c.cap == null ? '미확인' : c.cap + 'MW');
    var pos = new kakao.maps.LatLng(c.lat, c.lng);
    var ov = new kakao.maps.CustomOverlay({ position: pos, content: el, zIndex: 45, clickable: true, xAnchor: 0.5, yAnchor: 0.5 });
    ov.setMap(map);
    el.addEventListener('click', function (ev) { if (ev) ev.stopPropagation(); showPowerInfo(c, pos, map); });
    return ov;
  }
  function showPowerInfo(c, pos, map) { M.powerInfoRec = c; renderPowerInfo(map); }
  function renderPowerInfo(map) {
    var c = M.powerInfoRec;
    if (!c || !map) return;
    if (M.powerInfo) { try { M.powerInfo.setMap(null); } catch (e) { /* noop */ } M.powerInfo = null; }
    var el = document.createElement('div');
    el.className = 'dcs-mapinfo dcs-pw-info';
    var rows = [];
    rows.push('<div class="dcs-mi-row">① 인입 여유 <b>' + (c.l1 == null ? '미확인' : fmt(c.l1, 1) + 'MW') + '</b> <span class="dcs-dim">(한전ON 154kV 2026 공시)</span></div>');
    rows.push('<div class="dcs-mi-row">② 공장 잉여 추정 <b>' + (c.l2 == null ? '미확인' : fmt(c.l2, 1) + 'MW') + '</b> <span class="dcs-dim">(추정)</span></div>');
    rows.push('<div class="dcs-mi-row">회수 가능 개략 상한 <b>' + (c.cap == null ? '미확인' : (c.cap === 0 ? '0' : fmt(c.cap, 1) + 'MW')) + '</b> <span class="dcs-dim">· 이론적 상한</span></div>');
    rows.push('<div class="dcs-mi-row">병목: ' + esc(c.bottleneck) + '</div>');
    rows.push('<div class="dcs-pw-imatch">');
    (c.det || []).filter(function (d) { return /^최근접/.test(d.kind); }).slice(0, 3).forEach(function (d) {
      var v = (d.y154 && d.y154[0]) ? String(d.y154[0]) : '';
      var vt = (!v || v === '미공시' || v === '미확인') ? '미확인' : (esc(v) + 'MW');
      rows.push('<div class="dcs-mi-row"><b>' + esc(d.name) + '</b> ' + esc(d.kv) + 'kV · ' + esc(d.km) + 'km · 154kV 2026 ' + vt + (d.bay && d.bay !== '미공시' ? ' · Bay ' + esc(d.bay) : '') + '</div>');
    });
    pwAuxRows(c).forEach(function (d) {
      rows.push('<div class="dcs-mi-row"><span class="dcs-dim">① 공시 합산</span> <b>' + esc(d.name) + '</b> ' + esc(d.kv) + 'kV · ' + esc(d.km) + 'km · 154kV 2026 ' + esc(String(d.y154[0])) + 'MW' + (d.bay && d.bay !== '미공시' ? ' · Bay ' + esc(d.bay) : '') + '</div>');
    });
    rows.push('</div>');
    if (c.t345) rows.push('<div class="dcs-mi-row dcs-dim">345kV 최근접(참고): ' + esc(c.t345) + '</div>');
    rows.push('<div class="dcs-mi-note">상한 = 이론적 상한·공장주 동의·계통 제약 미반영 · 좌표: 산단명 지오코딩 대표점(추정)</div>');
    rows.push('<button type="button" class="dcs-mi-act" data-popen="' + esc(c.id) + '">⚡ 산단 상세 보기</button>');
    el.innerHTML = '<b>🏭 ' + esc(c.name) + '</b>' + rows.join('');
    var ov = new kakao.maps.CustomOverlay({ position: new kakao.maps.LatLng(c.lat, c.lng), content: el, zIndex: 65, clickable: true, yAnchor: 1.25, xAnchor: 0.5 });
    ov.setMap(map);
    M.powerInfo = ov;
    var btn = el.querySelector('[data-popen]');
    if (btn) btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (window.naiShowView) window.naiShowView('dc');
      setTimeout(function () { buildView(); switchTab('power'); renderTable(); openPowerDetail(c); }, 120);
    });
  }
  function goPowerMap(c) {
    if (!c) return;
    if (!allowed()) { toast('DC 스크리닝은 사용 제한 화면입니다.'); return; }
    M.powerFocusId = c.id;
    M.powerInfoRec = null;
    M.focusSubId = '';
    if (window.naiShowView) window.naiShowView('map');
    var tries = 0;
    (function focus() {
      tries++;
      var st = mapState();
      if (!st || !st.map || typeof kakao === 'undefined' || !kakao.maps) { if (tries < 30) setTimeout(focus, 250); return; }
      var pos = new kakao.maps.LatLng(c.lat, c.lng);
      var done = false;
      if (window.naiMap && typeof window.naiMap.focusPoint === 'function') {
        try { done = !!window.naiMap.focusPoint(c.lat, c.lng, 7); } catch (e) { done = false; }
      }
      if (!done) {
        var el = document.getElementById('map');
        var vis = !!(el && el.clientWidth > 0 && el.clientHeight > 0 && !el.classList.contains('hidden'));
        if (vis) { try { st.map.setLevel(7); st.map.panTo(pos); done = true; } catch (e2) { /* noop */ } }
      }
      if (!done) { if (tries < 30) setTimeout(focus, 250); return; }
      drawLayers(true);
      showPowerInfo(c, pos, st.map);
      setTimeout(function () {
        var s2 = mapState(); if (!s2 || !s2.map) return;
        try { s2.map.relayout(); } catch (e3) { /* noop */ }
        drawLayers(true); renderPowerInfo(s2.map);
      }, 420);
      setTimeout(function () {
        var s3 = mapState(); if (!s3 || !s3.map) return;
        drawLayers(true); renderPowerInfo(s3.map);
      }, 900);
    })();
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
      var psec = subSlackDetail(r);
      if (psec) sec.push(psec);
      sec.push('<div class="dcs-sec"><h4>변전소</h4><dl class="dcs-kv">' +
        kvRow('전압', kvBadge(r.voltage_kv)) +
        kvRow('한전ON 조회', kepcoLink(KEPCO_SUPPLY_URL, '한전ON 전력공급 여유용량', KEPCO_SUPPLY_TITLE) + ' <span class="dcs-onnote">' + KEPCO_LOGIN_TXT + '</span>' + (hasPowerFields(r) ? ' <span class="dcs-dim">· 마지막 조회 ' + esc(powerAsOf(r)) + '</span>' : '')) +
        kvRow('운영기관', r.operator ? esc(r.operator) : null) +
        kvRow('소재', esc([r.sido, r.sigungu].filter(Boolean).join(' ')) || null) +
        kvRow('좌표 정밀도', esc(r.coord_precision) + (isApprox(r) ? ' <span class="dcs-badge warn">근사 좌표</span>' : '')) +
        kvRow('조회 기준일', hasPowerFields(r) ? esc(powerAsOf(r)) : null) +
        kvRow('출처', r.power_slack_src ? esc(r.power_slack_src) + ' · ' + esc(r.power_slack_url || KEPCO_SUPPLY_URL) : null) +
        '</dl></div>');
      if (isNum(r.grid345_slack_mw) || isNum(r.slack_mw)) {
        sec.push('<div class="dcs-sec"><h4>참고 — 구자료 (한전ON 2026-12-18 조회 전 값)</h4><dl class="dcs-kv">' +
          kvRow('345kV 여유(구자료)', isNum(r.grid345_slack_mw) ? '<b>' + fmt(r.grid345_slack_mw, 1) + 'MW</b> <span class="dcs-dim">· 한전 345kV 여유지도 엑셀 2026-11-22 · 관할 합계</span>' : null, META.grid345_note) +
          kvRow('분산전원 연계 여유(구자료)', isNum(r.slack_mw) ? '<b>' + fmt(r.slack_mw, 1) + 'MW</b> <span class="dcs-dim">· 기준일 ' + esc(r.slack_asof || SLACK_ASOF) + ' · 분산전원 연계 공시(발전 연계)</span>' : null, SLACK_TIP) +
          '</dl><p class="dcs-ynote">한전ON 전력공급 여유용량(조회 ' + esc(powerAsOf(r)) + ')이 정본입니다. 위 구자료는 기본 표시에서 제외하고 참고로만 남깁니다.</p></div>');
      }
      sec.push('<div class="dcs-notes" style="margin-bottom:0"><b>주의</b> — 한전ON 여유용량은 ' + esc(powerAsOf(r)) + ' 공개 조회값(연도별, 화면에 단위 표기 없음·규모상 MW)입니다. 수전 확정 용량이 아니며 실제 확정은 한전ON 접속가능용량 조회·전기사용신청으로만 가능합니다.</div>');
    } else {
      var addr = r.address || [r.sido, r.sigungu, r.dong].filter(Boolean).join(' ');
      var kpi = '<div class="dcs-kpis">' +
        '<div class="dcs-kpi"><div class="k">수전 용량</div><div class="v">' + (r.capacity_mw == null ? capBadge() : fmt(r.capacity_mw, 1) + '<small>MW</small>') + '</div></div>' +
        '<div class="dcs-kpi"><div class="k">변전소 여유' + infoTip(SLACK_TIP) + '</div><div class="v">' + siteSlackKpi(r) + '</div></div>' +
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
        kvRow('최근접 변전소', r.substation_name ? (function () {
          var ss = siteSub(r);
          var label = esc(r.substation_name) + (r.substation_voltage_kv ? ' ' + esc(r.substation_voltage_kv) + 'kV' : '');
          return ss ? '<button type="button" class="dcs-linkbtn" data-dcmap="' + esc(ss.id) + '" title="지도에서 이 변전소 위치 보기 — 눌러서 확대">' + label + ' · 🗺️ 지도에서 보기</button> <span class="dcs-dim">' + esc(powerShort(ss)) + '</span>' : label;
        })() : null) +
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
        '<h3>' + esc(r.name || '-') + (isSub ? ' <small class="dcs-hval">' + esc(subSlackHead(r)) + '</small>' : '') + '</h3>' +
        '<div class="dcs-daddr">' + esc(isSub ? ([r.sido, r.sigungu].filter(Boolean).join(' ') + ' · ' + (r.voltage_kv || '') + 'kV') : (r.address || [r.sido, r.sigungu, r.dong].filter(Boolean).join(' '))) + '</div>' +
      '</div>' +
      '<div class="dcs-dbody">' + sec.join('') + '</div>' +
      '<div class="dcs-dfoot">' +
        '<button type="button" class="dcs-btn" data-dcmap="' + esc(r.id) + '">🗺️ 지도에서 보기</button>' +
        (isSub ? '' : '<button type="button" class="dcs-btn" data-dcsim="' + esc(r.id) + '" title="평당 매입가·MW로 DC 전환 사업수지(마진·IRR·민감도)를 계산합니다">🖥 DC 전환 사업수지</button>') +
        '<button type="button" class="dcs-btn" data-dcclose>닫기</button>' +
      '</div>';
    el.classList.remove('hidden');
  }

  function closeDetail() {
    var el = $('#dcDetail');
    if (el) el.classList.add('hidden');
    S.sel = null;
    paintSelected();
  }

  /* 🖥 DC 전환 사업수지 열기 (2026-12-18) — 레코드의 대지면적·평당 매입가·MW를 넘겨
     딜브릿지 DC 전환 사업수지(valuation.js 의 같은 화면 흐름 + DC 전환 블록)로 연결한다. */
  function openDcFeas(r) {
    if (!r) return;
    var siteM2 = isNum(r.site_area_m2) ? r.site_area_m2 : 0;
    var sitePy = siteM2 > 0 ? Math.round(siteM2 / 3.305785 * 10) / 10 : 0;
    var txt = [r.price_text, r.deal_terms, r.capacity_text].filter(Boolean).join(' ');
    var pm = txt.match(/평당\s*([\d,]+(?:\.\d+)?)\s*만원/);
    var landp = pm ? Number(String(pm[1]).replace(/,/g, '')) : NaN;
    var em = String(r.price_text || '').match(/([\d,]+(?:\.\d+)?)\s*억/);
    var priceEok = em ? Number(String(em[1]).replace(/,/g, '')) : NaN;
    if (!(landp > 0) && priceEok > 0 && sitePy > 0) landp = Math.round(priceEok * 1e4 / sitePy * 10) / 10;
    /* 공시지가 기준 토지가는 매입가가 아님 — 평당 매입가는 빈 입력으로 두고 화면에서 직접 입력 (2026-12-18) */
    if (r.price_basis === '공시지가') landp = NaN;
    var mm = String(r.capacity_text || '').match(/(\d+(?:\.\d+)?)\s*MW/);
    var mw = mm ? Number(mm[1]) : NaN;
    var info = [];
    if (siteM2 > 0) info.push('대지 ' + siteM2.toLocaleString('ko-KR') + '㎡(' + Math.round(sitePy).toLocaleString('ko-KR') + '평)');
    if (r.area_note) info.push(r.area_note);
    var pseudo = {
      id: r.id || '', name: r.name || 'DC 후보지', address: r.address || '',
      region: [r.sido, r.sigungu].filter(Boolean).join(' '),
      sector: 'datacenter', sub_type: '데이터센터',
      scale_info: info.join(' · '), price_info: r.price_text || '', notes: r.note || '',
      facts: [{ label: '용도지역', value: r.zoning || '' }]
    };
    var dc = {};
    if (sitePy > 0) dc.land = sitePy;
    if (landp > 0) dc.landp = landp;
    else if (r.price_basis === '공시지가') dc.landp = '';   /* 기본값(양산 249만원) 상속 방지 — 빈 입력으로 두고 직접 입력 대기 */
    if (mw > 0) dc.mw = mw;
    var payload = {
      asset: pseudo,
      inp: { use: 'dc', siteM2: siteM2, zone: 'gen_ind', bcr: 70, far: 300, donation: 0, hotelGrade: '4' },
      dc: dc
    };
    if (window.NAI_VAL && window.NAI_VAL.openDcFeas) { try { window.NAI_VAL.openDcFeas(payload); return; } catch (e) { /* noop */ } }
    if (window.NAI_DEVCASE) { try { window.NAI_DEVCASE.open(payload); return; } catch (e2) { /* noop */ } }
    toast('DC 사업수지 모듈을 불러오지 못했습니다.');
  }

  function exportPowerCsv() {
    var head = ['순위', '산단명', '소재지', '주요업종', '입주업체수', '가동업체수', '총부지면적(천㎡)', '산업시설구역분양(천㎡)',
      '산단전력사용량추정(MWh/연)', '전력사용량등급', '①인입여유(MW)', '①등급', '②공장잉여추정(MW)', '②등급', '회수 가능 개략 상한(MW)', '상한등급',
      '병목·비고', '추정근거', '최근접변전소1', '최근접변전소2', '최근접변전소3', '345kV최근접(참고)', '참고실측', '좌표등급', 'lat', 'lng'];
    var lines = POWER.map(function (c) {
      var near = (c.det || []).filter(function (d) { return /^최근접/.test(d.kind); }).slice(0, 3).map(function (d) {
        return d.name + ' ' + d.kv + 'kV ' + d.km + 'km 154kV2026:' + (d.y154 && d.y154[0] ? d.y154[0] : '미확인') + ' Bay:' + d.bay;
      });
      while (near.length < 3) near.push('');
      return [c.rank, c.name, c.loc, c.industry, c.firms, c.run, c.total_area, c.ind_area, c.mwh, c.mwh_grade,
        c.l1 == null ? '미확인' : c.l1, '한전ON 154kV 2026 공시', c.l2 == null ? '미확인' : c.l2, '추정', c.cap == null ? '미확인' : c.cap, c.cap_grade || '추정',
        c.bottleneck, c.basis, near[0], near[1], near[2], c.t345, c.sg, c.coord_grade, c.lat, c.lng];
    });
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
    a.download = '딜브릿지_산단여유전력_추정표_' + ymd + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast(POWER.length + '개 산단을 CSV로 내려받았습니다.');
  }

  function exportCsv() {
    if (S.tab === 'power') { exportPowerCsv(); return; }
    var rows = S.tab === 'subs' ? filteredSubs() : filteredSites();
    var head, lines;
    if (S.tab === 'subs') {
      head = ['name', 'sido', 'sigungu', 'voltage_kv']
        .concat(SLACK_YEARS.map(function (y) { return 'power_slack_154_' + y; }))
        .concat(SLACK_YEARS.map(function (y) { return 'power_slack_22_' + y; }))
        .concat(['power_slack_asof', 'power_slack_note', 'power_slack_bay_154_free', 'power_slack_bay_22_free', 'power_slack_bay_345_free', 'lat', 'lng', 'coord_precision']);
      lines = rows.map(function (r) {
        return [r.name, r.sido, r.sigungu, r.voltage_kv]
          .concat(SLACK_YEARS.map(function (y) { return powerVal(r, 154, y); }))
          .concat(SLACK_YEARS.map(function (y) { return powerVal(r, 22, y); }))
          .concat([powerAsOf(r), powerNoteFull(r),
            r.power_slack_bay_154 ? r.power_slack_bay_154.free : null,
            r.power_slack_bay_22 ? r.power_slack_bay_22.free : null,
            r.power_slack_bay_345 ? r.power_slack_bay_345.free : null,
            r.lat, r.lng, r.coord_precision]);
      });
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
  var LKEY = 'nai-map:dcs-layers:v4';   /* 2026-12-18 v4 — 변전소 레이어 기본 OFF(사용자가 토글을 켰을 때만 표시, 상태 저장) */
  var L = store(LKEY) || { types: [], subs: false, kv: [154, 345, 765], collapsed: true };
  if (L.collapsed === undefined) L.collapsed = true;   /* 레이어 패널은 기본 접힘 */
  if (!L.kv || !L.kv.length) L.kv = [154, 345, 765];
  if (!L.types) L.types = [];
  if (L.subs === undefined) L.subs = false;

  var M = { map: null, evMap: null, overlays: [], items: [], panel: null, info: null, infoKey: '', infoRec: null, infoPos: null, focusSubId: '', powerFocusId: '', powerInfo: null, powerInfoRec: null };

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
    /* 🗺️ 2026-12-20 — 지도 위 우측 플로팅 패널 대신 상단 탭 [🗺️ 레이어] 팝오버 안에 붙입니다 */
    var pop = document.getElementById('dbLayerPopBody');
    var host = document.getElementById('dbLayerPopAdmin') || pop || document.querySelector('.map-area');
    var inPop = !!pop;
    if (!host) return;
    var el = document.createElement('div');
    el.className = 'dcs-layer' + (!inPop && L.collapsed ? ' dcs-collapsed' : '');
    el.id = 'dcLayerPanel';
    var typeRows = TYPE_ORDER.map(function (t) {
      var n = SITES.filter(function (r) { return r.type === t; }).length;
      var col = { '기존DC': '#1d4ed8', '인허가': '#7c3aed', '거래': '#be123c', '국공유지·공공후보지': '#0d9488', '민간공매·유휴부지': '#b45309' }[t];
      return '<label class="dcs-lrow"><input type="checkbox" data-dctype-layer="' + esc(t) + '"' + (L.types.indexOf(t) >= 0 ? ' checked' : '') + '>' +
        '<span class="dcs-dotc" style="background:' + col + ';border-radius:3px"></span>' + esc(typeLabel(t)) +
        '<span class="dcs-ln">' + n + '</span></label>';
    }).join('');
    el.innerHTML =
      '<div class="dcs-layer-head" id="dcLayerHead" title="DC 스크리닝 레이어 접기/펼치기">⚡ DC·수전 레이어<span class="dcs-lh-r">' + (inPop ? '▾' : (L.collapsed ? '▸' : '▾')) + '</span></div>' +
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
          '<span class="dcs-ll"><span class="dcs-ring" style="border-color:#2563eb;background:#2563eb"></span>변전소 154kV · ⚡ 원형 배지 + 이름·값 라벨</span>' +
          '<span class="dcs-ll"><span class="dcs-ring" style="border-color:#d97706;background:#d97706"></span>변전소 345kV (더 큼)</span>' +
          '<span class="dcs-ll"><span class="dcs-ring" style="border-color:#dc2626;background:#dc2626"></span>변전소 765kV (가장 큼)</span>' +
          '<span class="dcs-ll"><span class="dcs-ring" style="border-color:#1d4ed8;background:#1d4ed8"></span>축소 시 숫자 = 묶인 변전소 수(눌러서 확대)</span>' +
        '</div>' +
        '<div class="dcs-lnote">라벨 = 이름 · 전압 · <b>한전ON 여유용량</b>(예: 산막 154kV · 19MW(2026)). 값이 없으면 미공시(전연도 공란 / 표 미수록), 차단기 Bay만 공시된 곳은 Bay 여유 N대. 옛 345kV 여유(2026-11-22)·분산전원 연계 여유는 기본 표시에서 제외합니다. 고배율에서는 확대해야 개별 핀과 라벨을 보여 주고, 라벨은 전압 높은 순으로 표시합니다. 점선·반투명 DC 마커 = 근사 좌표.</div>' +
      '</div>';
    host.appendChild(el);
    M.panel = el;

    $('#dcLayerHead').addEventListener('click', function (e) {
      if (e.target && e.target.tagName === 'INPUT') return;
      if (inPop) return;   /* 팝오버에서는 항상 펼침 */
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
      M.infoRec = null;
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
      TYPE_ORDER.forEach(function (t) {
        var cb = el.querySelector('[data-dctype-layer="' + t + '"]');
        if (cb) cb.checked = L.types.indexOf(t) >= 0;
      });
      var cb2 = el.querySelector('[data-dclayer="subs"]');
      if (cb2) cb2.checked = !!L.subs;
      [154, 345, 765].forEach(function (kv) {
        var ckv = el.querySelector('[data-dckv="' + kv + '"]');
        if (ckv) ckv.checked = L.kv.indexOf(kv) >= 0;
      });
    }
    drawLayers(true);
  }

  function clearOverlays(keepInfo) {
    M.overlays.forEach(function (o) { try { o.setMap(null); } catch (e) { /* noop */ } });
    M.overlays = [];
    M.items = [];
    if (M.info) { try { M.info.setMap(null); } catch (e2) { /* noop */ } M.info = null; M.infoKey = ''; }
    if (M.powerInfo) { try { M.powerInfo.setMap(null); } catch (e3) { /* noop */ } M.powerInfo = null; }
    if (!keepInfo) { M.infoRec = null; M.infoPos = null; M.powerInfoRec = null; }
  }

  /* ── 변전소 마커 (2026-12-18) ────────────────────────────────────────────
     · 전압별 색·크기: 154kV 파랑(20px) · 345kV 주황(25px) · 765kV 빨강(30px), ⚡ 원형 배지.
     · 이름 옆에 여유용량 값을 붙인 라벨 상시 표시 — 예) 산막 154kV · 19MW(2026).
     · 축소(레벨 8 이상)에서는 격자 클러스터(숫자 배지) → 눌러서 확대하면 개별 핀·라벨.
     · 개별 핀에서 라벨이 겹치면 전압 높은 순(765 → 345 → 154) 우선으로 표시. */
  var CLUSTER_LEVEL = 9;   /* 이 레벨 이상(더 축소)이면 클러스터 숫자 배지 (1곳짜리 칸은 개별 핀으로) */

  function subMarkSize(kv) { return kv >= 765 ? 32 : (kv >= 345 ? 27 : 22); }
  function subKvClass(kv) { return kv >= 765 ? ' kv765' : (kv >= 345 ? ' kv345' : ''); }
  function subLabelText(r) {
    var nm = String(r.name || '').replace(/\s*변전소$/, '');
    return nm + ' ' + (r.voltage_kv || '') + 'kV · ' + powerShort(r);
  }
  function subPriority(r) {
    if (M.focusSubId === r.id) return 1000;
    var kv = Number(r.voltage_kv) || 154;
    var p = kv >= 765 ? 900 : (kv >= 345 ? 800 : 500);
    if (hasPowerSlack(r)) p += 80;
    else if (powerBayFree(r) != null) p += 30;
    return p;
  }

  function makeSub(r, map) {
    var kv = Number(r.voltage_kv) || 154;
    var d = subMarkSize(kv);
    var isFocus = (M.focusSubId === r.id);
    var el = document.createElement('div');
    el.className = 'dcs-sub-ov' + subKvClass(kv) + (isFocus ? ' is-focus' : '');
    el.style.width = d + 'px';
    el.style.height = d + 'px';
    var mark = document.createElement('div');
    mark.className = 'dcs-sub-mark' + subKvClass(kv);
    mark.style.width = d + 'px';
    mark.style.height = d + 'px';
    mark.innerHTML = '<span class="dcs-sub-bolt">⚡</span>';
    var lab = document.createElement('span');
    lab.className = 'dcs-slabel';
    lab.textContent = subLabelText(r);
    el.appendChild(mark);
    el.appendChild(lab);
    el.title = subLabelText(r);
    var ov = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(r.lat, r.lng),
      content: el, zIndex: isFocus ? 30 : (kv >= 765 ? 12 : (kv >= 345 ? 10 : 8)),
      clickable: true, xAnchor: 0.5, yAnchor: 0.5
    });
    ov.setMap(map);
    var openInfo = function (ev) { if (ev) ev.stopPropagation(); showInfo(r, new kakao.maps.LatLng(r.lat, r.lng), map); };
    mark.addEventListener('click', openInfo);
    lab.addEventListener('click', openInfo);
    M.overlays.push(ov);
    M.items.push({ r: r, el: el, kv: kv, priority: subPriority(r), size: d, text: el.title });
  }

  /** 라벨 겹침 방지 — 우선순위(전압 높은 순, 선택 변전소 최우선)대로 배치하고 겹치면 낮은 쪽 라벨을 숨긴다.
      라벨 자리는 오른쪽 → 왼쪽 순으로 비어 있는 쪽을 쓴다. */
  function applyLabelDeclutter(map) {
    if (!map || !M.items.length) return;
    var proj = null; try { proj = map.getProjection(); } catch (e) { /* noop */ }
    if (!proj) return;
    var w = window.innerWidth, h = window.innerHeight;
    try { var cont = map.getContainer(); if (cont) { w = cont.clientWidth || w; h = cont.clientHeight || h; } } catch (e2) { /* noop */ }
    var placed = [];
    var sorted = M.items.slice().sort(function (a, b) { return b.priority - a.priority; });
    sorted.forEach(function (it) {
      var lab = it.el.querySelector('.dcs-slabel');
      if (!lab) return;
      lab.classList.remove('is-left');
      var pt = null;
      try { pt = proj.containerPointFromCoords(new kakao.maps.LatLng(it.r.lat, it.r.lng)); } catch (e3) { lab.style.display = ''; return; }
      if (!pt) return;
      var half = it.size / 2;
      var tw = Math.max(48, Math.round((it.text || lab.textContent || '').length * 7.1 + 16));
      var cands = [
        { left: false, box: { x: pt.x + half + 3, y: pt.y - 11, w: tw, h: 22 } },
        { left: true, box: { x: pt.x - half - 3 - tw, y: pt.y - 11, w: tw, h: 22 } }
      ];
      var chosen = null;
      for (var c = 0; c < cands.length; c++) {
        var bx = cands[c].box;
        if (bx.x + bx.w < 8 || bx.x > w - 8 || bx.y + bx.h < 8 || bx.y > h - 8) continue;
        var hit = false;
        for (var i = 0; i < placed.length; i++) {
          var b = placed[i];
          if (!(bx.x + bx.w <= b.x || b.x + b.w <= bx.x || bx.y + bx.h <= b.y || b.y + b.h <= bx.y)) { hit = true; break; }
        }
        if (!hit) { chosen = cands[c]; break; }
      }
      if (chosen) {
        lab.style.display = '';
        if (chosen.left) lab.classList.add('is-left');
        placed.push(chosen.box);
      } else if (it.priority >= 1000) {
        lab.style.display = '';
        placed.push(cands[0].box);
      } else {
        lab.style.display = 'none';
      }
    });
  }

  function renderSubClusters(map, list, proj) {
    var cells = {}, keys = [];
    list.forEach(function (s) {
      var pt = null;
      try { pt = proj.containerPointFromCoords(new kakao.maps.LatLng(s.lat, s.lng)); } catch (e) { return; }
      if (!pt) return;
      var k = Math.floor(pt.x / 70) + ',' + Math.floor(pt.y / 70);
      var c = cells[k];
      if (!c) { c = cells[k] = { lat: 0, lng: 0, n: 0, maxKv: 0, hasFocus: false, first: s }; keys.push(k); }
      c.lat += Number(s.lat); c.lng += Number(s.lng); c.n++;
      c.maxKv = Math.max(c.maxKv, Number(s.voltage_kv) || 154);
      if (M.focusSubId === s.id) c.hasFocus = true;
    });
    var singles = [];
    keys.forEach(function (k) {
      var c = cells[k];
      if (c.n === 1) { singles.push(c.first); return; }
      var lat = c.lat / c.n, lng = c.lng / c.n;
      var el = document.createElement('div');
      el.className = 'dcs-cluster' + subKvClass(c.maxKv) + (c.hasFocus ? ' is-focus' : '');
      el.innerHTML = '<span class="dcs-cl-n">' + c.n + '</span><span class="dcs-cl-u">곳</span>';
      el.title = '변전소 ' + c.n + '곳(최고 ' + c.maxKv + 'kV) — 눌러서 확대';
      var ov = new kakao.maps.CustomOverlay({
        position: new kakao.maps.LatLng(lat, lng), content: el, zIndex: c.hasFocus ? 25 : 14,
        clickable: true, xAnchor: 0.5, yAnchor: 0.5
      });
      ov.setMap(map);
      el.addEventListener('click', function (ev) {
        if (ev) ev.stopPropagation();
        try { map.setLevel(6); map.panTo(new kakao.maps.LatLng(lat, lng)); } catch (e) { /* noop */ }
      });
      M.overlays.push(ov);
    });
    if (singles.length) {
      singles.sort(function (a, b) { return subPriority(a) - subPriority(b); });
      singles.forEach(function (s) { makeSub(s, map); });
      applyLabelDeclutter(map);
    }
  }

  function renderSubsLayer(map) {
    var kvOn = L.kv || [];
    var list = SUBS.filter(function (s) {
      return s.lat && s.lng && kvOn.indexOf(Number(s.voltage_kv)) >= 0;
    });
    if (!list.length) return;
    var level = 0; try { level = map.getLevel(); } catch (e) { /* noop */ }
    var proj = null; try { proj = map.getProjection(); } catch (e2) { /* noop */ }
    if (level >= CLUSTER_LEVEL && proj) { renderSubClusters(map, list, proj); return; }
    var sw = null, ne = null;
    try { var b = map.getBounds(); sw = b.getSouthWest(); ne = b.getNorthEast(); } catch (e3) { /* noop */ }
    var padLat = sw ? (ne.getLat() - sw.getLat()) * 0.3 : 0;
    var padLng = sw ? (ne.getLng() - sw.getLng()) * 0.3 : 0;
    var vis = list.filter(function (s) {
      if (!sw) return true;
      return s.lat >= sw.getLat() - padLat && s.lat <= ne.getLat() + padLat &&
        s.lng >= sw.getLng() - padLng && s.lng <= ne.getLng() + padLng;
    });
    /* 우선순위 낮은 것부터 DOM에 넣어 높은 것(765kV·포커스)이 위에 그려지게 */
    vis.sort(function (a, b) { return subPriority(a) - subPriority(b); });
    vis.forEach(function (s) { makeSub(s, map); });
    applyLabelDeclutter(map);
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
    M.infoRec = r; M.infoPos = pos;
    renderInfo(map);
  }

  function renderInfo(map) {
    var r = M.infoRec;
    if (!r || !map) return;
    if (M.info) { try { M.info.setMap(null); } catch (e) { /* noop */ } M.info = null; }
    var el = document.createElement('div');
    el.className = 'dcs-mapinfo';
    var rows = [];
    var head = '<b>' + esc(r.name || '-') + '</b>';
    if (r.type === '변전소') {
      head += ' <span class="dcs-mi-val">' + esc(subSlackHead(r)) + '</span>';
      rows.push('<div class="dcs-mi-row">' + esc((r.voltage_kv || '') + 'kV') + ' · ' + esc(r.operator || '한국전력공사') + '</div>');
      var bayT = powerBayText(r);
      if (hasPowerSlack(r)) {
        rows.push('<div class="dcs-mi-row">154kV ' + powerLineHtml(r, 154) + '</div>');
        rows.push('<div class="dcs-mi-row">22.9kV ' + powerLineHtml(r, 22) + '</div>');
        if (bayT) rows.push('<div class="dcs-mi-row">차단기 여유 Bay ' + esc(bayT) + '</div>');
        rows.push('<div class="dcs-mi-note">조회 ' + esc(powerAsOf(r)) + (r.power_slack_saved ? ' · 저장 ' + esc(r.power_slack_saved) : '') + ' · 한전ON 연도별 공개 조회값(규모상 MW) · ' + kepcoLink(KEPCO_SUPPLY_URL, '한전ON', KEPCO_SUPPLY_TITLE) + ' <span class="dcs-onnote">' + KEPCO_LOGIN_TXT + '</span></div>');
      } else {
        rows.push('<div class="dcs-mi-row">여유용량 <span class="dcs-badge gray">미공시</span>' + (powerNoteFull(r) ? ' <span class="dcs-dim">· ' + esc(powerNoteFull(r)) + '</span>' : '') + '</div>');
        if (bayT) rows.push('<div class="dcs-mi-row">차단기 여유 <b>' + esc(powerBayShort(r)) + '</b> <span class="dcs-dim">' + esc(bayT) + '</span></div>');
        rows.push('<div class="dcs-mi-note">조회 ' + esc(powerAsOf(r)) + (r.power_slack_saved ? ' · 저장 ' + esc(r.power_slack_saved) : '') + ' · 한전ON 전력공급 여유용량 공개 조회(규모상 MW) · ' + kepcoLink(KEPCO_SUPPLY_URL, '한전ON', KEPCO_SUPPLY_TITLE) + ' <span class="dcs-onnote">' + KEPCO_LOGIN_TXT + '</span></div>');
      }
      rows.push('<button type="button" class="dcs-mi-act" data-dcopen="' + esc(r.id) + '">⚡ 스크리닝 상세 보기</button>');
    } else {
      rows.push('<div class="dcs-mi-row">' + typeBadge(r.type) + ' ' + (r.scale ? esc(r.scale) : '') + '</div>');
      var ss = siteSub(r);
      rows.push('<div class="dcs-mi-row">수전 ' + (r.capacity_mw == null ? '<b>미확인</b>' : fmt(r.capacity_mw, 1) + 'MW') +
        (ss && hasPowerFields(ss) ? ' · 최근접 변전소 여유 <b>' + esc(powerShort(ss)) + '</b>' :
          (r.substation_slack_mw == null ? '' : ' · 변전소 여유 ' + (r.substation_slack_mw === 0 ? '0' : fmt(r.substation_slack_mw, 1)) + 'MW')) + '</div>');
      if (r.capacity_text) rows.push('<div class="dcs-mi-row">' + esc(String(r.capacity_text).slice(0, 46)) + '</div>');
      rows.push('<div class="dcs-mi-note">' + (ss && hasPowerFields(ss) ? '여유는 한전ON ' + esc(powerAsOf(ss)) + ' 조회값' : '여유는 ' + SLACK_ASOF + ' 분산전원 연계 공시값') + '</div>');
      rows.push('<button type="button" class="dcs-mi-act" data-dcopen="' + esc(r.id) + '">⚡ 스크리닝에서 보기</button>');
    }
    el.innerHTML = head + rows.join('');
    var ov = new kakao.maps.CustomOverlay({
      position: M.infoPos, content: el, zIndex: 60, clickable: true, yAnchor: 1.25, xAnchor: 0.5
    });
    ov.setMap(map);
    M.info = ov; M.infoKey = r.id;
    var btn = el.querySelector('[data-dcopen]');
    if (btn) btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      showInScreening(byId(btn.getAttribute('data-dcopen')));
    });
  }

  var redrawTimer = null;
  function scheduleRedraw() {
    if (redrawTimer) clearTimeout(redrawTimer);
    redrawTimer = setTimeout(function () { redrawTimer = null; if (allowed()) drawLayers(true); }, 70);
  }
  function bindMapEvents(map) {
    if (!map || map === M.evMap) return;
    M.evMap = map;
    try {
      kakao.maps.event.addListener(map, 'idle', scheduleRedraw);
      kakao.maps.event.addListener(map, 'zoom_changed', scheduleRedraw);
      kakao.maps.event.addListener(map, 'resize', scheduleRedraw);
    } catch (e) { /* noop */ }
  }

  function inAuctionMode() {
    return !!(document.body && document.body.getAttribute('data-mode') === 'auction');
  }

  function drawLayers(force) {
    if (!allowed() || inAuctionMode()) { clearOverlays(); M.map = null; return; }
    var st = mapState();
    if (!st || !st.map || typeof kakao === 'undefined' || !kakao.maps) return;
    if (!force && M.map === st.map) return;
    M.map = st.map;
    bindMapEvents(st.map);
    clearOverlays(true);
    var map = st.map;
    var i;
    if (L.subs) renderSubsLayer(map);
    if (L.types && L.types.length) {
      for (i = 0; i < SITES.length; i++) {
        var r = SITES[i];
        if (!r.lat || !r.lng) continue;
        if (L.types.indexOf(r.type) < 0) continue;
        M.overlays.push(makeSite(r, map));
      }
    }
    if (M.infoRec) renderInfo(map);
    if (M.powerFocusId) {
      var pwc = powerById(M.powerFocusId);
      if (pwc && isNum(pwc.lat) && isNum(pwc.lng)) M.overlays.push(makePowerMark(pwc, map));
    }
    if (M.powerInfoRec) renderPowerInfo(map);
  }

  /** 지도가 새로 만들어졌는지 확인하고(탭 진입·재생성) 레이어를 다시 그립니다. */
  function attach() {
    if (!allowed()) { dropPanel(); clearOverlays(); M.map = null; return; }
    buildLayerPanel();
    drawLayers(false);
  }

  /** 변전소 항목 클릭 → 지도 탭으로 전환 · 해당 위치 중심 이동 + 확대(레벨 4) + 핀 강조(라벨·팝업).
      DC 후보지(사이트)면 그 물건의 최근접 변전소를 함께 강조합니다. */
  function goMap(r) {
    if (!r) return;
    if (!allowed()) { toast('DC 스크리닝은 사용 제한 화면입니다.'); return; }
    /* 산단 마커·팝업이 표시 중이면 지웁니다 — 변전소·후보지 보기로 전환 */
    M.powerFocusId = ''; M.powerInfoRec = null;
    if (M.powerInfo) { try { M.powerInfo.setMap(null); } catch (eP0) { /* noop */ } M.powerInfo = null; }
    var isSub = r.type === '변전소';
    var focusLevel = 4;
    if (isSub) {
      var kv = Number(r.voltage_kv) || 154;
      if (L.kv.indexOf(kv) < 0) L.kv.push(kv);
      M.focusSubId = r.id;
      setLayer('subs', true);
    } else {
      var ss = siteSub(r);
      M.focusSubId = ss ? ss.id : '';
      setLayer(r.type, true);   /* 사이트를 열 때는 변전소 토글 상태를 그대로 둡니다(변전소 항목 클릭 때만 자동 ON) */
    }
    if (window.naiShowView) window.naiShowView('map');
    var tries = 0;
    (function focus() {
      tries++;
      var st = mapState();
      if (!st || !st.map || typeof kakao === 'undefined' || !kakao.maps) {
        if (tries < 30) setTimeout(focus, 250);
        return;
      }
      var pos = new kakao.maps.LatLng(r.lat, r.lng);
      var done = false;
      if (window.naiMap && typeof window.naiMap.focusPoint === 'function') {
        try { done = !!window.naiMap.focusPoint(r.lat, r.lng, focusLevel); } catch (e) { done = false; }
      }
      if (!done) {
        var el = document.getElementById('map');
        var vis = !!(el && el.clientWidth > 0 && el.clientHeight > 0 && !el.classList.contains('hidden'));
        if (vis) {
          try { st.map.setLevel(focusLevel); st.map.panTo(pos); done = true; } catch (e2) { /* noop */ }
        }
      }
      if (!done) { if (tries < 30) setTimeout(focus, 250); return; }
      drawLayers(true);
      showInfo(r, pos, st.map);
      setTimeout(function () {
        var s2 = mapState(); if (!s2 || !s2.map) return;
        try { s2.map.relayout(); } catch (e3) { /* noop */ }
        drawLayers(true);
        showInfo(r, pos, s2.map);
      }, 420);
      setTimeout(function () {
        var s3 = mapState(); if (!s3 || !s3.map) return;
        drawLayers(true);
        showInfo(r, pos, s3.map);
      }, 900);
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
      buildLayerPanel();
      setLayer('sites', true);   /* 패널 체크박스·오버레이를 함께 갱신 */
      setLayer('subs', false);   /* 변전소는 사용자가 토글을 켰을 때만 (기본 OFF, 2026-12-18 정정) */
    },
    clearLayers: function () {
      if (!allowed()) return;
      buildLayerPanel();
      setLayer('sites', false);
      setLayer('subs', false);
    },
    /* 🏭 산단 입주기업 · SI 후보 바로 열기 (indtenants.js · match.js · 물건 상세에서 호출) */
    openPowerTenants: function (id) {
      buildView();
      switchTab('power');
      renderTable();
      var c = powerById(id);
      if (c) { PWR.sel = c.id; openPowerDetail(c); }
    } };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
