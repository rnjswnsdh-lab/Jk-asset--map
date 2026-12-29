/* =============================================================================
   딜브릿지 (DealBridge) — 「전환·증축 검토 — 용적률」 4행 카드 + 개략설계 매스 시작값 (far_ui.js)
   -----------------------------------------------------------------------------
   2026-12-23 대표 지시: CM의 개략설계(용적률 4행 카드 포함)를 딜브릿지에도 반영.
   · ① 현재(현황) — 건축물대장 용적률(NAI_FAR.bld) → 시트 facts → 연면적 ÷ 대지면적
   · ② 기준(법정 상한) — 용도지역 프리셋(국토계획법 시행령 §84·§85)
   · ③ 허용(오피스 업무시설 / 물류 창고 기준 — 조례·지구단위계획)
   · ④ 호텔 전환 시 (관광숙박) — 서울 조례 §51②1호 다목 120% · 한시 130%
   · 숫자는 NAI_FAR(far_data.js, 2026-12-23 토지이음·조례·건축물대장 조회)와 물건 기록의
     확인값만 씁니다. 조회 전인 값은 '미조회'로 둡니다(추정 금지).
   · 개략 가설계(NAI_MASS.open)가 열리면 허용 용적률(③)을 매스 시작값으로 넣습니다.
   공개 API: window.NAI_FAR_UI = { cardHTML, seedOf, farOf, data }
   ========================================================================== */
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function n1(v) { return (v == null || !isFinite(v)) ? '—' : (Math.round(v * 10) / 10).toFixed(1); }
  function comma(n) { var s = String(Math.round(n)); return s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function gbadge(g) {
    var t = String(g || '미입력');
    var cls = /확정/.test(t) ? 'ok' : (/산출/.test(t) ? 'calc' : (/직접/.test(t) ? 'direct' : 'na'));
    return '<span class="far-g far-g-' + cls + '">' + esc(t) + '</span>';
  }
  function data() { return window.NAI_FAR || window.JKCM_FAR || { items: {}, unresolved: {} }; }
  function farOf(a) {
    var D = data();
    return (a && (D.items || {})[a.id]) || null;
  }
  function unresolvedOf(a) {
    var D = data();
    return (a && (D.unresolved || {})[a.id]) || null;
  }
  function zones() { return (window.NAI_MASS && window.NAI_MASS.zones) || []; }
  var ZONE_MAP = [
    [/중심상업/, 'ctr_com'], [/일반상업/, 'gen_com'], [/근린상업/, 'neu_com'], [/유통상업/, 'dist_com'],
    [/준주거/, 'quasi_res'], [/준공업/, 'jun_ind'], [/일반공업/, 'gen_ind'], [/제3종/, 'r3'], [/2종|제2종/, 'r2'], [/제1종/, 'r1'], [/자연녹지/, 'nat_green']
  ];
  function zoneKey(txt) {
    var s = String(txt || '');
    for (var i = 0; i < ZONE_MAP.length; i++) if (ZONE_MAP[i][0].test(s)) return ZONE_MAP[i][1];
    return '';
  }
  function zonePreset(k) {
    var zs = zones();
    for (var i = 0; i < zs.length; i++) if (zs[i].k === k) return zs[i];
    return null;
  }
  function factsOf(a) {
    if (window.NAI_VAL_CORE && window.NAI_VAL_CORE.assetFactsMap) { try { return window.NAI_VAL_CORE.assetFactsMap(a) || {}; } catch (e) { /* noop */ } }
    var m = {};
    ((a && a.facts) || []).forEach(function (f) { if (f && f.label && !m[f.label]) m[f.label] = String(f.value == null ? '' : f.value); });
    return m;
  }
  function m2Of(s) {
    var m = String(s == null ? '' : s).match(/([\d,]+(?:\.\d+)?)\s*(㎡|평)/);
    if (!m) return 0;
    var v = Number(m[1].replace(/,/g, ''));
    return m[2] === '평' ? v * 3.305785 : v;
  }
  /* 대지면적 — ① facts '대지면적' ② scale_info('대지 N㎡') ③ NAI_FAR.bld.siteM2 */
  function siteOf(a) {
    var f = factsOf(a), fd = farOf(a);
    var m2 = m2Of(f['대지면적'] || '');
    var src = m2 > 0 ? '시트 facts 대지면적' : '';
    if (!(m2 > 0)) {
      var sm = String((a && a.scale_info) || '').match(/(?:대지|부지|토지)\s*([\d,]+(?:\.\d+)?)\s*(㎡|평)/);
      if (sm) { var v = Number(sm[1].replace(/,/g, '')); m2 = sm[2] === '평' ? v * 3.305785 : v; src = '물건 기록 규모(대지)'; }
    }
    if (!(m2 > 0) && fd && fd.bld && fd.bld.siteM2 > 0) { m2 = Number(fd.bld.siteM2); src = '건축물대장 대지면적(공개자료 2026-10) · 토지이음 2026-12-23'; }
    return { m2: Math.round(m2 * 100) / 100, py: m2 / 3.305785, src: src, grade: m2 > 0 ? '확정' : '미입력' };
  }

  /* 용적률 4행 + 매스 시작값 */
  function seedOf(a) {
    var f = factsOf(a), fd = farOf(a), un = unresolvedOf(a);
    var site = siteOf(a);
    /* ① 현황 */
    var curFar = 0, curSrc = '';
    if (fd && fd.bld && fd.bld.far > 0) { curFar = Number(fd.bld.far); curSrc = '건축물대장 용적률(표제부 2026-10)'; }
    if (!curFar) {
      var ft = String(f['현황용적률'] || f['현적용용적률'] || f['적용용적률'] || '');
      var mm = ft.match(/([\d\.]+)\s*%/);
      if (mm) { curFar = Number(mm[1]); curSrc = '시트 facts'; }
    }
    if (!curFar && fd && fd.bld && fd.bld.siteM2 > 0 && fd.bld.gfaM2 > 0) {
      curFar = Math.round(fd.bld.gfaM2 / fd.bld.siteM2 * 1000) / 10; curSrc = '건축물대장 연면적 ÷ 대지면적';
    }
    if (!curFar && site.m2 > 0) {
      var gfa = m2Of(f['연면적'] || '') || (window.NAI_VAL_CORE && window.NAI_VAL_CORE.areaPyOf ? window.NAI_VAL_CORE.areaPyOf(a) * 3.305785 : 0);
      if (gfa > 0) { curFar = Math.round(gfa / site.m2 * 1000) / 10; curSrc = '산출 — 연면적 ÷ 대지면적'; }
    }
    /* ② 법정 상한 */
    var lim = { far: 0, bcr: 0, zoneName: '', src: '', grade: '미입력' };
    var zk = fd && fd.zone ? zoneKey(fd.zone) : '';
    if (zk && zonePreset(zk)) {
      var zp = zonePreset(zk);
      lim = { far: zp.far, bcr: zp.bcr, zoneName: fd.zone + ' (토지이음 2026-12-23)', src: '국토계획법 시행령 §85 법정 상한 — ' + fd.zone + (fd.core ? ' · 서울도심' : ''), grade: '확정' };
    } else if (fd && fd.ordFar > 0) {
      lim = { far: Number(fd.ordFar), bcr: Number(fd.bcr) || 0, zoneName: fd.zone + ' (토지이음 2026-12-23)', src: '조례 용적률 — ' + (fd.law || ''), grade: '확정' };
    } else {
      var zt = [f['용도지역'], a && a.sub_type, a && a.name].filter(Boolean).join(' ');
      var zk2 = zoneKey(zt);
      if (zk2 && zonePreset(zk2)) {
        var z2 = zonePreset(zk2);
        lim = { far: z2.far, bcr: z2.bcr, zoneName: z2.n, src: '국토계획법 시행령 §84·§85 법정 상한(조례·지구단위계획으로 더 낮을 수 있음)', grade: '확정' };
      }
    }
    /* ③ 허용 (오피스 업무시설 / 물류 창고 기준) */
    var isLogi = a && a.sector === 'logistics';
    var useLabel = (fd && fd.useLabel) || (isLogi ? '물류(창고) 기준 허용' : '오피스(업무시설) 기준');
    var allowed = (fd && fd.officeFar > 0) ? Number(fd.officeFar) : 0;
    var allowBasis = (fd && fd.officeBasis) ? fd.officeBasis : '';
    var allowGrade = (fd && fd.officeGrade) ? fd.officeGrade : '미조회';
    if (!allowed) {
      allowBasis = un ? un.note : '조례·지구단위계획 허용 용적률 미조회 — 토지이음 조사본 없음';
    }
    /* ④ 호텔 전환 시 */
    var hotelFar = (fd && fd.hotelFar > 0) ? Number(fd.hotelFar) : 0;
    var hotelMax = (fd && fd.hotelMax > 0) ? Number(fd.hotelMax) : 0;
    var hotelVal = '—', hotelSrc = '', hotelGrade = '미입력';
    if (fd && fd.hotelNote && /호텔 전환 대상 아님|변동 없음/.test(fd.hotelNote)) {
      hotelVal = fd.hotelNote; hotelSrc = fd.note || ''; hotelGrade = '확정';
    } else if (hotelFar > 0) {
      hotelVal = n1(hotelFar) + '%' + (hotelMax > 0 ? ' (한시 최대 ' + n1(hotelMax) + '%)' : '');
      hotelSrc = fd.hotelBasis || '서울특별시 도시계획조례 §51②1호 다목(관광숙박 120%)';
      hotelGrade = '확정(조례)';
    } else if (!isLogi) {
      hotelVal = '확인 필요';
      hotelSrc = un ? un.note : '조례·지구단위계획 확인 전';
      hotelGrade = '미확인';
    } else {
      hotelVal = '—'; hotelSrc = '물류(창고) 물건 — 호텔 전환 검토 대상 아님'; hotelGrade = '확정';
    }
    return {
      fd: fd, un: un, site: site, cur: { far: curFar, src: curSrc }, lim: lim,
      allow: { far: allowed, basis: allowBasis, grade: allowGrade, label: useLabel },
      hotel: { val: hotelVal, src: hotelSrc, grade: hotelGrade }
    };
  }

  function cardHTML(a) {
    if (!a || !a.id) return '';
    var s = seedOf(a);
    var fd = s.fd, un = s.un;
    var h = '<section class="detail-section farcmp" id="farCmp-' + esc(a.id) + '">';
    h += '<h4>전환·증축 검토 — 용적률 <span class="sub2">현황 vs 법정 상한 vs 허용(조례·지구단위) vs 호텔 전환 — 토지이음 2026-12-23 조회</span></h4>';
    h += '<div class="scorewrap"><table class="anat fart"><thead><tr><th>구분</th><th class="num">용적률</th><th>근거</th><th>등급</th></tr></thead><tbody>';
    h += '<tr><th>현재(현황)</th><td class="num">' + (s.cur.far > 0 ? n1(s.cur.far) + '%' : '—') + '</td><td class="srcq">' + esc(s.cur.src || '용적률 미확인 — 대지면적·연면적 없음') + '</td><td>' + gbadge(s.cur.far > 0 ? (/산출/.test(s.cur.src) ? '산출' : '확정') : '미입력') + '</td></tr>';
    h += '<tr><th>기준(법정 상한)</th><td class="num">' + (s.lim.far > 0 ? n1(s.lim.far) + '%' : '—') + '</td><td class="srcq">' + esc((s.lim.zoneName ? s.lim.zoneName + ' · ' : '') + (s.lim.src || '용도지역 미조회')) + '</td><td>' + gbadge(s.lim.grade) + '</td></tr>';
    /* 라벨이 이미 '… 기준 허용'으로 끝나는 항목(far_data useLabel)이 있어 '허용 허용' 중복을 막습니다 (2026-12-29) */
    var allowLabel = String(s.allow.label || '').replace(/\s*허용\s*$/, '');
    h += '<tr><th>' + esc(allowLabel) + ' 허용(조례·지구단위)</th><td class="num">' + (s.allow.far > 0 ? n1(s.allow.far) + '%' : '미조회') + '</td><td class="srcq">' + esc(s.allow.basis) + (fd && fd.districtNote ? ' · ' + esc(fd.districtNote) : '') + '</td><td>' + gbadge(s.allow.far > 0 ? s.allow.grade : '미조회') + '</td></tr>';
    h += '<tr><th>호텔 전환 시 (관광숙박)</th><td class="num">' + esc(s.hotel.val) + '</td><td class="srcq">' + esc(s.hotel.src) + '</td><td>' + gbadge(s.hotel.grade) + '</td></tr>';
    h += '</tbody></table></div>';
    var bits = [];
    if (s.cur.far > 0 && s.lim.far > 0) bits.push('법정 상한 대비 ' + n1(s.lim.far - s.cur.far) + '%p');
    if (s.cur.far > 0 && s.allow.far > 0) bits.push(s.allow.label + ' 대비 ' + n1(s.allow.far - s.cur.far) + '%p');
    if (bits.length) h += '<p class="sc-note">' + bits.join(' · ') + '.</p>';
    if (fd) {
      if (fd.districts && fd.districts.length) h += '<p class="sc-note"><b>용도지역·지구</b> ' + esc(fd.districts.join(' · ')) + (fd.note ? ' — ' + esc(fd.note) : '') + '</p>';
      h += '<p class="sc-note">출처: ' + esc(fd.src || '토지이음(eum.go.kr) 2026-12-23 · 조례 · 건축물대장 공개자료(건축HUB 2026-10)') + '</p>';
    } else if (un) {
      h += '<p class="sc-note far-na">' + esc(un.note) + '</p>';
    } else {
      h += '<p class="sc-note far-na">용적률 미조회 — 토지이음 조사본이 아직 없습니다(추정하지 않음).</p>';
    }
    h += '</section>';
    return h;
  }

  /* 개략 가설계가 열리면 허용 용적률·대지면적·용도지역을 시작값으로 넣습니다 (CM seedOf와 같은 규칙). */
  /* 고시·지구단위계획 높이 제한 — NAI_FAR officeBasis·gosiNote 의 "높이 Nm" 문구에서 숫자만 읽습니다(없으면 0).
     "높이 30~90m" 처럼 범위면 상한값을 제한으로 봅니다. */
  function parseHLimit(fd) {
    if (!fd) return 0;
    var t = String(fd.officeBasis || '') + ' ' + String(fd.gosiNote || '');
    var m = t.match(/높이\s*(?:최고\s*)?([\d.]+(?:\s*[~∼]\s*[\d.]+)?)\s*m/);
    if (!m) return 0;
    var nums = m[1].split(/[~∼]/).map(function (x) { return Number(String(x).trim()); });
    nums = nums.filter(function (v) { return v > 0 && isFinite(v); });
    if (!nums.length) return 0;
    return Math.max.apply(null, nums);
  }
  function seedMass(a) {
    var M = window.NAI_MASS;
    if (!M || !M.state || !M.state.inp || !a) return false;
    var s = seedOf(a);
    var inp = M.state.inp;
    if (s.site.m2 > 0) inp.siteM2 = Math.round(s.site.m2);
    var fd = s.fd;
    var zk = fd && fd.zone ? zoneKey(fd.zone) : '';
    if (zk && zonePreset(zk)) { inp.zone = zk; }
    else if (s.lim.far > 0) inp.zone = 'custom';
    var isHotel = String(inp.use || '') === 'hotel';
    var hotelFar = (fd && fd.hotelFar > 0) ? Number(fd.hotelFar) : 0;
    var officeFar = s.allow.far > 0 ? Number(s.allow.far) : 0;
    /* 용적률 시작값 — ① 고시·조례 허용(오피스 업무시설 기준) ② 없으면 법정 상한
       호텔 용도면 ③ 관광숙박 완화(조례 §51②1호 다목, 해당 용도지역 용적률의 120% 이하)로 시작하고
       호텔 완화 인센티브(+%p)는 중복 가산하지 않게 끕니다. */
    var farUse = (isHotel && hotelFar > 0) ? hotelFar : (officeFar > 0 ? officeFar : s.lim.far);
    if (farUse > 0) { inp.farBase = farUse; inp.far = farUse; }
    if (isHotel && hotelFar > 0) inp.inhHotel = false;
    /* 건폐율 — 조례·지구단위계획 건폐율(fd.bcr)이 용도지역 프리셋보다 우선합니다(2026-12-28 정정:
       종전은 용도지역 프리셋 bcr 이 fd.bcr 을 가렸습니다). */
    if (fd && fd.bcr > 0) inp.bcr = Number(fd.bcr);
    else if (s.lim.bcr > 0) inp.bcr = s.lim.bcr;
    /* 적용 규정 메타 — mass_study 화면이 지구단위계획·고시·높이 제한을 그대로 보여 줍니다 */
    inp._officeFar = officeFar; inp._hotelFar = hotelFar;
    inp._farSrc = [s.allow.basis || '', (fd && fd.gosiNo) ? ('고시 ' + fd.gosiNo) : '', (fd && fd.gosiStatus) ? fd.gosiStatus : '', (fd && fd.officeGrade) ? fd.officeGrade : ''].filter(Boolean).join(' · ');
    inp._districts = (fd && fd.districts) ? fd.districts.join(' · ') : '';
    inp._hLimit = parseHLimit(fd);
    inp._farZone = fd ? (fd.zone || '') : '';
    try { inp.farManual = false; } catch (e) { /* noop */ }
    try { if (M.render) M.render(); } catch (e2) { /* noop */ }
    return true;
  }

  function wrapMass() {
    var M = window.NAI_MASS;
    if (!M || M.__farWrapped) return;
    var orig = M.open;
    if (typeof orig !== 'function') return;
    M.open = function (asset) {
      var r = orig.apply(M, arguments);
      try { if (asset) seedMass(asset); } catch (e) { /* noop */ }
      return r;
    };
    M.__farWrapped = true;
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wrapMass);
    else setTimeout(wrapMass, 0);
  }

  window.NAI_FAR_UI = { cardHTML: cardHTML, seedOf: seedOf, farOf: farOf, data: data, seedMass: seedMass };
})();
