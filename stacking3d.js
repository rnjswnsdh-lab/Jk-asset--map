/* =============================================================================
   🏢 오피스 층별 투시 (스태킹플랜) 시범 — 2026-12-20
   -----------------------------------------------------------------------------
   3D 시범 화면(pilot3d.js)에서 오피스 물건을 고르면 카드·상세 패널에
   [🏢 층별 투시] 버튼이 생기고, 누르면 브이월드 3D(iframe, Cesium) 위에
   지상 층별 반투명 블록을 쌓아 올려 층별 임대·공실 상태를 보여 줍니다.

   데이터 원칙 — 지어내지 않습니다:
     · 확인된 층별 자료가 있는 물건만 상태를 칠합니다.
        ① NAI 임대 Flyer '임대가능 층' facts (공실 층·면적·일부/전체)
        ② BSKit 공실 상세 facts (2026-11-30 수집 — 태광타워·섬유센터·동훈타워 등)
        ③ 종로플레이스(off-008) — 매도측 Rent roll(2026.10.31 체결 기준)·
           Teaser Memorandum(Nov.2026)·Q&A(2026-12-04)에 적힌 층별 임차인·만기만.
           (임대료·보증금·개인 연락처는 옮기지 않습니다)
     · 층별 임대차 상세가 없는 물건은 지상 층수(scale_info·규모)만으로
       '미확인' 회색 개략 블록을 만들고 임차인을 지어내지 않습니다.
     · 지상 층수조차 확인되지 않으면 층별 투시를 제공하지 않습니다.

   층 상태(state):
     tenant  임차 확인(임차인·만기 확인)     #2563eb
     leaving 퇴거·만기 예정                   #7c3aed
     vacant  공실(전체)                        #ef4444
     partial 일부 공실                         #f59e0b
     leased  공실 없음 확인(만실)             #12a06b
     unknown 미확인                            #94a3b8

   공개 API:
     window.NAI_STACK.plan(asset)       → 층별 투시 계획 객체 또는 null
     window.NAI_STACK.cardSection(asset)→ 3D 카드(.p3-card) HTML 조각
     window.NAI_STACK.assetSection(a)   → 2D 상세 패널 HTML 조각
     window.NAI_STACK.open3d(id)        → 3D 로 이동해 층별 투시 표시
     window.NAI_STACK.states()          → 상태 정의(점검용)
   ========================================================================== */
(function () {
  'use strict';

  var STATES = {
    tenant:  { label: '임차 확인',            short: '임차',      color: '#2563eb' },
    leaving: { label: '퇴거·만기 예정',        short: '퇴거 예정', color: '#7c3aed' },
    vacant:  { label: '공실(전체)',           short: '공실',      color: '#ef4444' },
    partial: { label: '일부 공실',            short: '일부 공실', color: '#f59e0b' },
    leased:  { label: '공실 없음 확인(만실)', short: '만실 확인', color: '#12a06b' },
    unknown: { label: '미확인',              short: '미확인',    color: '#94a3b8' }
  };
  var ORDER = ['tenant', 'leaving', 'vacant', 'partial', 'leased', 'unknown'];
  var DEFAULT_FLOOR_H = 4.0;      /* 기준층 층고 가정(m) — 자료에 층고가 없을 때 */
  var DEFAULT_SIDE = 24;          /* 면적 자료도 없을 때 풋프린트 정사각 한 변 가정(m) */

  /* ── 종로플레이스(off-008) 확인된 층별 자료 ─────────────────────────────
     출처: 매도측 Rent roll(2026.10.31 계약 체결 기준) · Teaser Memorandum(Nov.2026)
           · Q&A 2026-12-04(현대건설 9·10·12F 2027-10-31 만기 갱신 의사 없음)
     · 대상그룹(대상㈜·대상웰라이프) 5년 재계약으로 2031-12-31 만기, 임대율 100%
     · 14F~3F 바닥면적 3,214.14㎡ · 2F 2,835.81㎡ · 1F 1,174.37㎡ (Rent roll)
     · 층고 3.8~4.0m 내외(Q&A) → 4.0m 가정
     · 임대료·보증금 등 가격 조건, 개인 연락처는 싣지 않습니다. */
  var JONGNO_FLOORS_DEF = [
    { f: 14, areaM2: 3214.14, state: 'tenant',  label: '14F 대상㈜', detail: '대상㈜ 972.28평 · 2031-12-31 만기' },
    { f: 13, areaM2: 3214.14, state: 'tenant',  label: '13F 대상㈜', detail: '대상㈜ 972.28평 · 2031-12-31 만기' },
    { f: 12, areaM2: 3214.14, state: 'tenant',  label: '12F 한화손해보험 외 2',
      detail: '한화손해보험 466.94평(2028-10-31) · 현대건설 300.27평(2027-10-31 만기) · 대상웰라이프 205.07평(2031-12-31)' },
    { f: 11, areaM2: 3214.14, state: 'tenant',  label: '11F 네이버', detail: '네이버㈜ 972.28평 · 2029-06-30 만기' },
    { f: 10, areaM2: 3214.14, state: 'tenant',  label: '10F 현대건설 외 2',
      detail: '현대건설 515.98평(2027-10-31 만기) · 한국보건복지인재원 272.85평(2029-03-31) · 디홀릭커머스 183.45평(2030-12-31)' },
    { f: 9,  areaM2: 3214.14, state: 'leaving', label: '9F 현대건설 · 2027-10 퇴거 예정',
      detail: '현대건설 972.28평 (전층) · 2027-10-31 만기, 갱신 의사 없음(Q&A #2)' },
    { f: 8,  areaM2: 3214.14, state: 'tenant',  label: '8F 대상웰라이프', detail: '대상웰라이프 972.28평(870.68 + 101.60) · 2031-12-31 만기' },
    { f: 7,  areaM2: 3214.14, state: 'tenant',  label: '7F 한국보건복지인재원', detail: '한국보건복지인재원 972.28평 · 2029-03-31 만기' },
    { f: 6,  areaM2: 3214.14, state: 'tenant',  label: '6F 대상㈜', detail: '대상㈜ 972.28평 · 2031-12-31 만기' },
    { f: 5,  areaM2: 3214.14, state: 'tenant',  label: '5F 대상㈜', detail: '대상㈜ 972.28평 · 2031-12-31 만기' },
    { f: 4,  areaM2: 3214.14, state: 'tenant',  label: '4F 대상㈜', detail: '대상㈜ 972.28평 · 2031-12-31 만기' },
    { f: 3,  areaM2: 3214.14, state: 'tenant',  label: '3F 대상㈜', detail: '대상㈜ 972.28평 · 2031-12-31 만기' },
    { f: 2,  areaM2: 2835.81, state: 'tenant',  label: '2F 대상㈜', detail: '대상㈜ 857.83평 · 2031-12-31 만기' },
    { f: 1,  areaM2: 1174.37, state: 'tenant',  label: '1F 3개사',
      detail: '대상㈜ 89.33평(2031-12-31) · 반포식스 82.88평(2027-07-31) · 스타벅스코리아 183.04평(2028-06-30)' }
  ];

  var CURATED = {
    'off-008': {
      aboveFloors: 14, belowFloors: 7, floorH: 4.0,
      floors: JONGNO_FLOORS_DEF,
      source: '매도측 Rent roll(2026.10.31 계약 체결 기준) · Teaser Memorandum(Nov.2026) · Q&A 2026-12-04',
      note: '층고 3.8~4.0m 내외(Q&A) → 4.0m 가정 · 풋프린트는 Rent roll 층별 임대면적 기준(정사각 가정) · 임대율 100%',
      belowNote: 'B1 대상㈜ 954.50평 · B2~B7 주차장 202대(자주식)'
    }
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function toast(msg, isErr) {
    if (window.naiToast) { try { window.naiToast(msg, !!isErr); return; } catch (e) { /* noop */ } }
    if (window.console) { try { console[isErr ? 'warn' : 'log'](msg); } catch (e2) { /* noop */ } }
  }
  function num(v) {
    var n = Number(String(v == null ? '' : v).replace(/,/g, ''));
    return isFinite(n) ? n : NaN;
  }
  function factsOf(a) { return (a && Array.isArray(a.facts)) ? a.facts : []; }
  function fLabel(f) { return String((f && f.label) != null ? f.label : '').trim(); }
  function fVal(f) { return String((f && f.value) != null ? f.value : '').trim(); }
  function fmtPy(v) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return '';
    return (Math.round(n * 10) / 10).toLocaleString('ko-KR') + '평';
  }

  /* ── 층수·면적 파싱 (scale_info + 규모/층수/연면적 facts) ─────────────── */
  function parseBuilding(asset) {
    var fs = factsOf(asset);
    var texts = [String((asset && asset.scale_info) || '')];
    fs.forEach(function (f) {
      var l = fLabel(f);
      if (/규모|층수|연면적/.test(l)) texts.push(l + ' ' + fVal(f));
    });
    var blob = texts.join(' | ');
    var above = NaN, below = NaN, m;
    m = /지상\s*(\d+)\s*층/.exec(blob);
    if (m) above = Number(m[1]);
    m = /지하\s*(\d+)\s*층/.exec(blob);
    if (m) below = Number(m[1]);
    if (!isFinite(above)) {
      m = /B\s*\d+\s*[~\-]\s*(\d+)\s*F/i.exec(blob);   /* 예: B7~14F */
      if (m) above = Number(m[1]);
    }
    if (!isFinite(below)) {
      m = /B\s*(\d+)\s*[~\-]/i.exec(blob);
      if (m) below = Number(m[1]);
    }

    var areaBlob = [String((asset && asset.scale_info) || '')].concat(fs.map(function (f) {
      return fLabel(f) + ' ' + fVal(f);
    })).join(' | ');
    var gfaM2 = NaN, siteM2 = NaN;
    m = /연면적\s*([\d,]+(?:\.\d+)?)\s*㎡/.exec(areaBlob);
    if (m) gfaM2 = num(m[1]);
    if (!isFinite(gfaM2)) {
      m = /연면적\s*([\d,]+(?:\.\d+)?)\s*(?:\([^)]*\)\s*)?평/.exec(areaBlob);
      if (m) gfaM2 = num(m[1]) * 3.305785;
    }
    m = /대지(?:면적)?\s*([\d,]+(?:\.\d+)?)\s*㎡/.exec(areaBlob);
    if (m) siteM2 = num(m[1]);

    return { aboveFloors: above, belowFloors: below, gfaM2: gfaM2, siteM2: siteM2 };
  }

  /* 연면적 ÷ (지상+지하) 층수 → 개략 기준층 면적(㎡). 지하 비중을 지상 면적에
     몰아넣지 않도록 전체 층수로 나눈 뒤, 대지면적을 넘지 않게 자릅니다. */
  function estimateFloorAreaM2(b) {
    if (isFinite(b.gfaM2) && b.gfaM2 > 0 && isFinite(b.aboveFloors) && b.aboveFloors > 0) {
      var total = b.aboveFloors + (isFinite(b.belowFloors) ? b.belowFloors : 0);
      var fa = b.gfaM2 / Math.max(1, total);
      if (isFinite(b.siteM2) && b.siteM2 > 0 && fa > b.siteM2) fa = b.siteM2;
      if (fa > 25 && fa < 60000) return fa;
    }
    return NaN;
  }

  /* ── NAI 임대 Flyer '임대가능 층' facts 파싱 ─────────────────────────── */
  function parseFloorToken(tok) {
    var t = String(tok == null ? '' : tok).trim();
    if (!t) return null;
    if (/전층|전체/.test(t) && !/\d/.test(t)) return { all: true };
    if (!/\d/.test(t)) return null;
    /* 범위: 9~13층 / 9-13F / B1~8F */
    var m = /(?:^|[^\d])(\d{1,2})\s*(?:F|층)?\s*[~\-]\s*(\d{1,2})\s*(?:F|층)/.exec(t);
    if (m) return { from: Number(m[1]), to: Number(m[2]), part: /일부|호/.test(t) ? 'partial' : 'full' };
    /* 'A1F·B3F·B12F' 처럼 건물동 글자인지 지하 표기인지 모호한 토큰은 해석하지 않음 */
    if (/^[ABab]\d+\s*F/.test(t) && !/(?:동|관)/.test(t)) return { ambiguous: true };
    var cleaned = t.replace(/^(?:본관|신관|별관|[A-Za-z가-힣]+(?:동|관))\s*/, '');
    m = /(\d{1,2})\s*(?:F|층)/.exec(cleaned);
    if (m) {
      var n = Number(m[1]);
      if (!(n >= 1)) return null;
      return { floor: n, part: /일부|호/.test(cleaned) ? 'partial' : 'full' };
    }
    return null;
  }

  function parseFlyerFloors(asset) {
    var fs = factsOf(asset);
    var vac = {}, none = false, all = false, unparsed = [];
    fs.forEach(function (f) {
      var lab = fLabel(f);
      if (lab.replace(/\s+/g, '') !== '임대가능층') return;
      var v = fVal(f);
      if (!v) return;
      if (/공실\s*없음|공실없음/.test(v)) none = true;
      /* 한 칸에 머리글과 층 줄이 함께 들어 있는 경우가 있음:
         "월임대료 · 월관리비 / 입주시기 / 8층일부 / 96.00 / 43.13" → '/' 로 나눠 훑습니다 */
      var parts = v.split('/').map(function (x) { return x.trim(); });
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (!p) continue;
        var dot = p.indexOf('·');
        var tok = dot >= 0 ? p.slice(0, dot).trim() : p;
        var rest = dot >= 0 ? p.slice(dot + 1).trim() : '';
        if (/월임대료|월관리비|입주시기|^임대료$|^관리비$|^VAT|공실\s*없음|공실없음|뒷면\s*참조|^-$/.test(tok)) continue;
        var pf = parseFloorToken(tok);
        if (!pf) { if (/\d\s*(?:F|층)/.test(tok)) unparsed.push(tok); continue; }
        if (pf.all) { all = true; continue; }
        if (pf.ambiguous) { unparsed.push(tok); continue; }
        var area = NaN;
        var am = /([\d,]+(?:\.\d+)?)/.exec(rest);
        if (!am) {
          for (var j = i + 1; j < parts.length; j++) {
            var mj = /^([\d,]+(?:\.\d+)?)/.exec(parts[j]);
            if (mj) { am = mj; break; }
          }
        }
        if (am) area = num(am[1]);
        var part = pf.part;
        if (rest && /일부/.test(rest)) part = 'partial';
        if (parts[i + 1] && /^일부$/.test(parts[i + 1])) part = 'partial';
        if (pf.from != null) {
          /* 층 범위(예: B1~8F 전체 · 1,303평)의 면적은 층별 면적이 아니므로 붙이지 않습니다 */
          for (var n = pf.from; n <= pf.to; n++) {
            var prev = vac[n];
            if (!prev || (prev.part === 'partial' && part === 'full')) vac[n] = { part: part, area: NaN };
          }
        } else {
          var p0 = vac[pf.floor];
          if (!p0 || (p0.part === 'partial' && part === 'full')) vac[pf.floor] = { part: part, area: area };
        }
      }
    });
    return { vac: vac, none: none, all: all, unparsed: unparsed };
  }

  /* ── BSKit 공실 상세 facts 파싱 ───────────────────────────────────────
     예: "9~13층 전체(각 337.05평) 2027-03 입주 가능, 14층 일부 170.34평·166.71평 등 다수"
         "지하1층 전체, 8층 일부"
         "6층 일부 248.16평 · 전용율 49.97% · 즉시 입주 ..." */
  function parseBSKitVacancy(asset) {
    var out = { vac: {}, belowNote: '', source: false };
    factsOf(asset).forEach(function (f) {
      if (!/^BSKit\s*공실/i.test(fLabel(f))) return;
      var v = fVal(f);
      if (!v) return;
      out.source = true;
      v.split(/\s*,\s*/).forEach(function (seg) {
        if (/지하\s*\d+\s*층/.test(seg)) {
          out.belowNote = (out.belowNote ? out.belowNote + ' · ' : '') + seg.trim();
          return;
        }
        var m = /(\d{1,2})\s*[~\-]\s*(\d{1,2})\s*층\s*(전체|일부)?/.exec(seg);
        if (m) {
          var part = (m[3] || '') === '일부' ? 'partial' : 'full';
          var am = /([\d,]+(?:\.\d+)?)\s*평/.exec(seg);
          var area = am ? num(am[1]) : NaN;
          for (var n = Number(m[1]); n <= Number(m[2]); n++) {
            if (!out.vac[n] || (out.vac[n].part === 'partial' && part === 'full')) out.vac[n] = { part: part, area: area };
          }
          return;
        }
        m = /(\d{1,2})\s*층\s*(전체|일부)?/.exec(seg);
        if (m) {
          var part2 = (m[2] || '') === '전체' ? 'full' : 'partial';
          var am2 = /([\d,]+(?:\.\d+)?)\s*평/.exec(seg);
          var area2 = am2 ? num(am2[1]) : NaN;
          var fl = Number(m[1]);
          if (!out.vac[fl] || (out.vac[fl].part === 'partial' && part2 === 'full')) out.vac[fl] = { part: part2, area: area2 };
        }
      });
    });
    return out;
  }

  function findLeaseRate(asset) {
    var texts = [String((asset && asset.notes) || '')];
    factsOf(asset).forEach(function (f) { texts.push(fLabel(f) + ' ' + fVal(f)); });
    var m = /임대율\s*([0-9]+(?:\.[0-9]+)?)\s*%/.exec(texts.join(' | '));
    return m ? m[1] : '';
  }

  /* ── 상태 요약 ───────────────────────────────────────────────────────── */
  function summarize(floors) {
    var s = { tenant: 0, leaving: 0, vacant: 0, partial: 0, leased: 0, unknown: 0 };
    (floors || []).forEach(function (fl) { if (s[fl.state] != null) s[fl.state]++; });
    return s;
  }
  function summaryText(plan) {
    var s = plan.summary || {};
    var parts = ['지상 ' + plan.aboveFloors + '층' + (plan.belowFloors ? ' · 지하 ' + plan.belowFloors + '층' : '')];
    if (s.tenant) parts.push('임차 ' + s.tenant + '층');
    if (s.leaving) parts.push('퇴거 예정 ' + s.leaving + '층');
    if (s.vacant) parts.push('공실 ' + s.vacant + '층');
    if (s.partial) parts.push('일부 공실 ' + s.partial + '층');
    if (s.leased) parts.push('공실 없음(만실) 확인');
    if (s.unknown) parts.push('미확인 ' + s.unknown + '층');
    return parts.join(' · ');
  }
  /* 3D 라벨용 짧은 요약 — 예 "임차 13 · 퇴거 1" */
  function shortSummary(plan) {
    var s = plan.summary || {}, out = [];
    if (s.tenant) out.push('임차 ' + s.tenant);
    if (s.leaving) out.push('퇴거 ' + s.leaving);
    if (s.vacant) out.push('공실 ' + s.vacant);
    if (s.partial) out.push('일부 ' + s.partial);
    if (s.leased) out.push('만실 확인');
    if (s.unknown) out.push('미확인 ' + s.unknown);
    return out.join(' · ');
  }

  /* ── 계획 만들기 ─────────────────────────────────────────────────────── */
  function plan(asset) {
    if (!asset || String(asset.sector || '') !== 'office') return null;
    var id = String(asset.id || '');
    var lat = Number(asset.lat), lng = Number(asset.lng);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) < 0.01 || Math.abs(lng) < 0.01) return null;

    var cur = CURATED[id] || null;
    var b = parseBuilding(asset);
    var above = cur ? cur.aboveFloors : b.aboveFloors;
    var below = cur ? cur.belowFloors : b.belowFloors;
    if (!(above >= 1)) return null;                    /* 지상 층수 없음 → 제공 안 함 */
    above = Math.round(above);
    if (above > 120) above = 120;
    below = isFinite(below) && below > 0 ? Math.round(below) : 0;

    var floorH = (cur && cur.floorH) ? cur.floorH : DEFAULT_FLOOR_H;
    var floors = [], notes = [], source = '', confirmed = false;
    var floorArea = estimateFloorAreaM2(b);
    if (cur && !(floorArea > 0)) {
      (cur.floors || []).forEach(function (x) { if (Number(x.areaM2) > 0 && !(floorArea > Number(x.areaM2))) floorArea = Number(x.areaM2); });
    }

    if (cur) {
      var byF = {};
      (cur.floors || []).forEach(function (x) { byF[x.f] = x; });
      for (var n = above; n >= 1; n--) {
        var x = byF[n];
        var fl = { f: n, state: 'unknown', label: '', detail: '', areaM2: (x && x.areaM2) || floorArea || NaN };
        if (x) {
          fl.state = x.state || 'tenant';
          fl.label = x.label || (' ' + n + 'F');
          fl.detail = x.detail || '';
          confirmed = true;
        }
        floors.push(fl);
      }
      source = cur.source || '';
      if (cur.note) notes.push(cur.note);
      if (cur.belowNote) notes.push(cur.belowNote);
    } else {
      var fly = parseFlyerFloors(asset);
      var bk = parseBSKitVacancy(asset);
      var vac = {};
      Object.keys(bk.vac).forEach(function (k) { vac[k] = bk.vac[k]; });
      Object.keys(fly.vac).forEach(function (k) {
        var a = vac[k], f2 = fly.vac[k];
        if (!a || (a.part === 'partial' && f2.part === 'full')) vac[k] = f2;
        else if (a.part === 'full' && f2.part === 'full' && !(a.area > 0) && f2.area > 0) vac[k] = f2;
      });
      var hasFloorData = Object.keys(vac).length > 0 || fly.all || fly.none;

      for (var i = above; i >= 1; i--) {
        var st = 'unknown', label = '', detail = '', areaPy = NaN;
        if (fly.all) {
          st = 'vacant'; detail = '전층 임대가능(공실)';
        } else if (vac[i]) {
          var v = vac[i];
          areaPy = v.area;
          if (v.part === 'full') {
            st = 'vacant';
            detail = '공실(전체)' + (isFinite(areaPy) ? ' · ' + fmtPy(areaPy) : '');
            label = i + 'F 공실' + (isFinite(areaPy) ? ' ' + Math.round(areaPy) + '평' : '');
          } else {
            st = 'partial';
            detail = '일부 공실' + (isFinite(areaPy) ? ' · ' + fmtPy(areaPy) : '');
            label = i + 'F 일부 공실';
          }
        } else if (fly.none) {
          st = 'leased'; detail = '공실 없음(만실) 확인';
        }
        floors.push({ f: i, state: st, label: label, detail: detail, areaM2: floorArea || NaN });
      }

      if (hasFloorData) {
        confirmed = true;
        var srcs = [];
        if (Object.keys(fly.vac).length || fly.all || fly.none) srcs.push('NAI 임대 Flyer 임대가능 층');
        if (bk.source) srcs.push('BSKit 공실 상세 2026-11-30');
        source = srcs.join(' · ');
        if (bk.belowNote) notes.push(bk.belowNote + ' (지하층은 3D 블록 제외)');
        if (fly.unparsed && fly.unparsed.length) notes.push('해석하지 않은 층 표기: ' + fly.unparsed.slice(0, 3).join(', '));
      } else {
        source = '공개 층수·면적(scale_info)만 확인 — 층별 임대차 상세 미확인';
        notes.push('층별 임대차 상세 자료가 없어 지상 ' + above + '층 기준 개략 블록만 표시합니다(세부 임차인 미확인).');
      }
    }

    if (!source) source = '공개 층수·면적(scale_info)';

    var sum = summarize(floors);
    var leaseRate = findLeaseRate(asset);
    var side = floorArea > 0 ? Math.sqrt(floorArea) : DEFAULT_SIDE;
    if (!(side > 6)) side = DEFAULT_SIDE;
    if (side > 130) side = 130;
    if (!cur && !(floorArea > 0)) notes.push('면적 자료가 없어 풋프린트를 ' + DEFAULT_SIDE + 'm 정사각으로 가정했습니다.');

    var short = shortSummary({ summary: sum });
    var p = {
      assetId: id,
      name: String(asset.name || '오피스'),
      lat: lat, lng: lng,
      aboveFloors: above, belowFloors: below,
      floorH: floorH,
      floorAreaM2: floorArea > 0 ? floorArea : side * side,
      footSide: side,
      floors: floors,                                  /* 오름차순 1..N */
      summary: sum,
      confirmed: confirmed,
      hasTenantNames: floors.some(function (f) { return f.state === 'tenant' || f.state === 'leaving'; }),
      source: source,
      notes: notes,
      leaseRate: leaseRate,
      belowNote: cur && cur.belowNote ? cur.belowNote : (notes.length ? '' : ''),
      topLabel: '🏢 ' + String(asset.name || '오피스') + ' · 지상 ' + above + '층',
      subLabel: short + (leaseRate ? ' · 임대율 ' + leaseRate + '%' : '')
    };
    p.caption = summaryText(p) + (leaseRate ? ' · 임대율 ' + leaseRate + '%' : '');
    return p;
  }

  /* ── HTML: 3D 카드(.p3-card) 섹션 ─────────────────────────────────────── */
  function stateChip(st) {
    var d = STATES[st] || STATES.unknown;
    return '<span class="p3-stk-chip" data-state="' + esc(st) + '"><i style="background:' + d.color + '"></i>' + esc(d.label) + '</span>';
  }

  function legendChips(sum) {
    var out = [];
    ORDER.forEach(function (st) { if (sum[st]) out.push(stateChip(st)); });
    return out.join('');
  }

  function floorRows(planObj) {
    var out = [];
    /* plan.floors 는 위층(14F) → 아래층(1F) 순서 */
    planObj.floors.forEach(function (fl) {
      var d = STATES[fl.state] || STATES.unknown;
      var detail = fl.detail || (fl.state === 'unknown' ? '층별 임대차 상세 미확인' : '');
      var head = fl.label ? String(fl.label).replace(/^\s*\d+\s*F\s*/, '') : '';
      if (!head) head = d.short;
      out.push('<div class="p3-stk-row" data-state="' + esc(fl.state) + '" title="' + esc(fl.label || (fl.f + 'F')) + '">' +
        '<span class="p3-stk-fl">' + fl.f + 'F</span>' +
        '<i class="p3-stk-dot" style="background:' + d.color + '"></i>' +
        '<span class="p3-stk-tx"><b>' + esc(head) + '</b>' +
        (detail ? '<span>' + esc(detail) + '</span>' : '') + '</span></div>');
    });
    return out.join('');
  }

  function cardSection(asset) {
    if (!asset || String(asset.sector || '') !== 'office') return '';
    var p = null;
    try { p = plan(asset); } catch (e) { p = null; }
    if (!p) {
      return '<section class="p3-sec p3-stk">' +
        '<h4>🏢 층별 투시 (스태킹플랜) <span class="p3-badge">시범</span></h4>' +
        '<p class="p3-note">이 물건은 지상 층수 정보가 없어 층별 블록을 만들 수 없습니다.</p>' +
        '</section>';
    }
    var html = '<section class="p3-sec p3-stk" data-stk-asset="' + esc(p.assetId) + '">' +
      '<h4>🏢 층별 투시 (스태킹플랜) <span class="p3-badge">시범</span></h4>' +
      '<p class="p3-stk-sub">' + esc(p.caption) + '</p>' +
      '<div class="p3-stk-legend">' + legendChips(p.summary) + '</div>' +
      '<button type="button" class="p3-stk-toggle" data-act="stack-toggle" aria-pressed="false" ' +
        'title="브이월드 3D 지도 위에 이 물건의 지상 층별 블록을 띄웁니다(시범)">🏢 3D에 층별 투시 띄우기</button>' +
      '<div class="p3-stk-list" role="list" aria-label="층별 현황(위에서 아래로)">' + floorRows(p) + '</div>';
    if (p.belowNote) html += '<p class="p3-note">' + esc(p.belowNote) + '</p>';
    html += '<p class="p3-note">출처: ' + esc(p.source) + (p.notes.length ? ' · ' + esc(p.notes.join(' · ')) : '') + '</p>';
    html += '<p class="p3-note">층별 블록은 시범 표시입니다 — 임대차 계약 조건(임대료·보증금)은 자산 상세에서 확인하세요.</p>';
    html += '</section>';
    return html;
  }

  /* ── HTML: 2D 상세 패널 섹션 (app.js renderDetail 에서 호출) ───────────── */
  function assetSection(a) {
    if (!a || String(a.sector || '') !== 'office') return '';
    var p = null;
    try { p = plan(a); } catch (e) { p = null; }
    if (!p) return '';
    return '<section class="detail-section stk-sec" data-stk-panel="' + esc(p.assetId) + '">' +
      '<h4>🏢 층별 투시(스태킹플랜) <span class="stk-tag">시범</span></h4>' +
      '<p class="stk-cap">' + esc(p.caption) + '</p>' +
      '<div class="stk-leg">' + legendChips(p.summary).replace(/p3-stk-chip/g, 'stk-chip') + '</div>' +
      '<div class="stk-btns"><button type="button" class="stk-btn primary" data-stk-act="open3d" data-stk-id="' + esc(p.assetId) + '" ' +
        'title="브이월드 3D 로 이동해 이 물건의 층별 블록을 띄웁니다">🏢 3D에서 층별 투시로 보기</button></div>' +
      '<p class="stk-note">출처: ' + esc(p.source) + ' · 층별 블록은 시범 표시입니다.</p>' +
      '</section>';
  }

  /* ── 3D 열기 (상세 패널 버튼) ─────────────────────────────────────────── */
  function open3d(id) {
    if (!window.NAI_PILOT3D || typeof window.NAI_PILOT3D.openStack !== 'function') {
      toast('3D 시범 모드를 찾지 못했습니다 — 새로고침 후 다시 시도해 주세요.', true);
      return;
    }
    var body = document.querySelector('.app-body');
    if (body && body.classList.contains('hidden') && typeof window.naiShowView === 'function') {
      try { window.naiShowView('map'); } catch (e0) { /* noop */ }
    }
    try { window.NAI_PILOT3D.openStack(id); } catch (e) {
      toast('층별 투시를 열지 못했습니다: ' + String((e && e.message) || e), true);
    }
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest('[data-stk-act="open3d"]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    open3d(b.getAttribute('data-stk-id') || '');
  });

  window.NAI_STACK = {
    plan: plan,
    cardSection: cardSection,
    assetSection: assetSection,
    open3d: open3d,
    states: function () { return STATES; },
    curatedIds: function () { return Object.keys(CURATED); },
    summaryText: summaryText,
    _parseBuilding: parseBuilding,
    _parseFlyerFloors: parseFlyerFloors,
    _parseBSKitVacancy: parseBSKitVacancy
  };
})();
