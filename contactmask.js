/* =========================================================================
   딜브릿지 — contactmask.js  (🔒 담당자 연락처 익명 코드 · 2026-12-15)
   -------------------------------------------------------------------------
   준오 님 지시(2026-12-15 07:47 통화): "연락처는 원본으로만 보관하고 화면엔
   익명 코드만 띄우고, 매칭되면 중간에서 연결" / "관리자는 다 볼 수 있어도
   상관없다. 내 건데." → **관리자(admin) 화면은 원본 그대로**, 그 밖의 모든
   역할(지정회원 CM팀·물류TF·범위 계정·게스트·일반 방문자)은 **원문 대신
   담당자 코드**만 봅니다.

   원칙  (2026-12-15 08:0x 확인 반영)
     ① 사내(admin·CM팀 internal·물류TF logi/logistics_tft) = 원본 그대로
        — 준오 님: "내부에서만 보면 공개 문제는 없습니다" / "관리자 화면은 그대로 두고 외부 회원 쪽만 가리면 됩니다"
     ② 그 밖의 모든 역할(범위 지정 person·게스트 guest·외부 external·비로그인·미지정)
        = 전화·이메일·개인명+직함 → `연락처 코드 JK-A-7K2M` 형태
     ③ 코드 → 원문 대조표는 admin 경로에만 존재(lookup/pool 은 admin 일 때만 값 반환)
     ④ 검색·정렬·엑셀 내보내기에서도 같은 규칙(각 모듈이 text()/cell() 을 거칩니다)
     ⑤ 화면 후처리 안전망(sweep) — 새로 그려진 화면에서도 남은 패턴을 코드로 바꿉니다.

   ⚠️ 사내 화면의 **기존** 가림(예: 비고·스펙의 전화 가림)은 그대로 둡니다 —
      이 파일은 "새로 더 가리는" 일만 하고, 사내에게 새로 보여 주는 일은 하지 않습니다.
      (그래서 app.js 처럼 종전에 내부까지 가리던 자리는 textStrict() 를 씁니다)

   ⚠️ 이 파일은 **화면 표시**를 바꿉니다. 서버(Apps Script) 응답 자체를 줄이는
      것은 docs/연락처_서버패치_20261215.md 의 v25 패치가 필요합니다.
      (응답 JSON 에는 지금도 비admin에게 원문이 내려갑니다 — 개발자도구로는 보임)

   코드 규칙
     · 값(전화는 숫자만, 이메일은 소문자, 이름은 앞뒤 공백 제거)을 FNV-1a 32bit
       로 해시해 32진 4자리로 만듭니다. 같은 값 → 항상 같은 코드(재접속·다른 화면 동일).
     · 접두 카테고리: A 물건·매물 / I 투자자·화주 / R TR·접수 / P 파트너 매칭 /
       D 자문사·금융기관 / C 캐피탈마켓 / X 기타  (예: JK-I-7K2M)
   ========================================================================= */
window.DealBridgeContact = (function () {
  'use strict';

  /* ── 개인정보 패턴 ───────────────────────────────────────────────── */
  var RE_PHONE = /(?<![\d-])(01[016789]|02|0[3-6][0-9]|070)[-\s.]?\d{3,4}[-\s.]?\d{4}(?![\d-])/g;
  var RE_EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  var RE_PERSON = /([가-힣]{2,4})\s?(상무|이사|팀장|본부장|전무|대표|차장|과장|부장|실장|센터장|사원|대리)/g;
  /* '담당 상무'·'운영 이사'처럼 이름이 아닌 조합은 건드리지 않습니다(엉뚱한 가림 방지) */
  var PERSON_STOP = { '담당': 1, '담당자': 1, '실무': 1, '운영': 1, '관리': 1, '책임': 1, '총괄': 1, '대행': 1, '현장': 1, '본사': 1, '지사': 1, '고객': 1, '상대': 1, '해당': 1, '관련': 1, '소속': 1, '전결': 1, '결재': 1, '회사': 1, '기관': 1, '업체': 1 };
  /* 패턴 보유 여부만 볼 때 쓰는 비전역 사본(/g 는 lastIndex 를 들고 있어 판정이 흔들립니다) */
  var RE_ANY = new RegExp(RE_PHONE.source + '|' + RE_EMAIL.source + '|' + RE_PERSON.source);

  var ALPH = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';   /* 0·1·I·O 제외(눈으로 읽어 불러주기 쉽게) */

  function norm(kind, raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (/^[+0-9()\-.\s]+$/.test(s)) return s.replace(/[^0-9]/g, '');   /* 전화 → 숫자만 */
    if (s.indexOf('@') > 0) return s.toLowerCase();
    return s.replace(/\s+/g, ' ');
  }
  function hash32(s) {
    var h = 2166136261, i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  /** 값 → 익명 코드. 같은 값이면 언제나 같은 코드. */
  function code(kind, raw) {
    var n = hash32('jkdb|' + String(kind || 'X').toUpperCase() + '|' + norm(kind, raw));
    var out = '', i;
    for (i = 0; i < 4; i++) { out += ALPH.charAt(n % 32); n = Math.floor(n / 32); }
    return 'JK-' + String(kind || 'X').toUpperCase() + '-' + out;
  }

  /* ── 역할 판정 ────────────────────────────────────────────────────
     관리자 판정은 app.js 의 curRole() 하나만 신뢰합니다(공개 미리보기면 external 로 떨어짐).
     naiMap 이 아직 없으면 **가리는 쪽**으로 판단합니다(안전 기본값). */
  function role() {
    try {
      if (window.naiMap && typeof window.naiMap.role === 'function') return window.naiMap.role();
    } catch (e) { /* noop */ }
    return '';
  }
  function isAdmin() {
    try {
      if (window.naiMap && typeof window.naiMap.previewPublic === 'function' && window.naiMap.previewPublic()) return false;
    } catch (e) { /* noop */ }
    return role() === 'admin';
  }
  /* 사내 역할 — 원본을 볼 수 있는 사람들(2026-12-15 지시). 공개 미리보기면 외부로 취급. */
  var SA_ROLES = { admin: 1, internal: 1, logi: 1, logistics_tft: 1 };
  function canSeeRaw() {
    try {
      if (window.naiMap && typeof window.naiMap.previewPublic === 'function' && window.naiMap.previewPublic()) return false;
    } catch (e) { /* noop */ }
    return !!SA_ROLES[role()];
  }

  /* ── 마스킹 ──────────────────────────────────────────────────────── */
  /* 공개해도 되는 플랫폼 연락처 — 개인정보 처리방침의 문의처는 가리지 않습니다 */
  var ALLOW_EMAIL = { 'doc@dealbridge.co.kr': 1, 'privacy@dealbridge.co.kr': 1 };
  function allowedEmail(m) { return !!ALLOW_EMAIL[String(m).trim().toLowerCase()]; }

  function phoneText(raw, kind) { return '연락처 코드 ' + code(kind || 'A', raw); }
  function emailText(raw, kind) { return '이메일 코드 ' + code(kind || 'A', raw); }
  function personText(raw, kind) { return '담당자 코드 ' + code(kind || 'A', raw); }

  function personHit(m, name) {
    return PERSON_STOP[String(name || '').trim()] ? m : personText(m, 'A');
  }

  /** 자유 텍스트 — 사내가 아니면 코드로 (외부 회원·게스트·미지정) */
  function text(s, kind) {
    if (s === null || s === undefined) return s;
    if (canSeeRaw()) return s;
    return scrub(s, kind);
  }
  /** 자유 텍스트 — 관리자 외 전부(종전 규칙 유지: 내부도 가리던 자리에 씁니다) */
  function textStrict(s, kind) {
    if (s === null || s === undefined) return s;
    if (isAdmin()) return s;
    return scrub(s, kind);
  }
  function scrub(s, kind) {
    var str = String(s);
    if (!str || str.length < 4) return str;
    return str
      .replace(RE_EMAIL, function (m) { return allowedEmail(m) ? m : emailText(m, kind); })
      .replace(RE_PHONE, function (m) { return phoneText(m, kind); })
      .replace(RE_PERSON, function (m, name) {
        return PERSON_STOP[String(name || '').trim()] ? m : personText(m, kind);
      });
  }

  /** 담당자 이름 — 사내가 아니면 '담당자 JK-I-7K2M' */
  function person(name, kind) {
    var s = String(name == null ? '' : name).trim();
    if (!s) return '';
    if (canSeeRaw()) return s;
    return '담당자 ' + code(kind || 'I', s);
  }

  /** 전화 한 칸 — 사내가 아니면 '연락처 코드 …' (값이 '비공개'/빈값이면 그대로) */
  function phone(v, kind) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '';
    if (s === '비공개') return s;
    if (canSeeRaw()) return s;
    return phoneText(s, kind);
  }

  /** 이메일 한 칸 */
  function email(v, kind) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '';
    if (canSeeRaw()) return s;
    return String(s).split(/[,;]/).map(function (one) {
      var t = one.trim();
      if (!t) return '';
      return allowedEmail(t) ? t : emailText(t, kind);
    }).filter(Boolean).join(', ');
  }

  /** 담당자 한 사람 {name,title,phone,email} 을 화면용으로 */
  function contact(c, kind) {
    c = c || {};
    if (canSeeRaw()) return c;
    return {
      name: person(c.name || c.contact || '', kind),
      title: c.title ? '담당자' : '',
      phone: phone(c.phone, kind),
      email: email(c.email, kind)
    };
  }

  /** 엑셀·CSV 셀 하나 — 사내가 아니면 같은 규칙으로 */
  function cell(v, kind) {
    if (v === null || v === undefined) return '';
    if (canSeeRaw()) return v;
    if (typeof v === 'number' || typeof v === 'boolean') return v;
    return scrub(v, kind);
  }

  /* ── 화면 후처리 안전망 ───────────────────────────────────────────
     개별 모듈을 다 고쳐도 표·모달·복사본처럼 남는 자리가 있어,
     그려진 화면에서 한 번 더 훑어 코드로 바꿉니다. admin 에서는 아무 일도 하지 않습니다. */
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, INPUT: 1, CODE: 1, PRE: 1 };
  function keep(el) {
    while (el) {
      if (el.nodeType === 1) {
        if (SKIP[el.tagName]) return true;
        if (el.getAttribute && el.getAttribute('data-cm-keep') === '1') return true;   /* admin 대조표 등 */
      }
      el = el.parentNode;
    }
    return false;
  }
  var stats = { swept: 0, replaced: 0 };
  function sweep(root) {
    if (canSeeRaw()) return 0;
    root = root || document.body;
    if (!root) return 0;
    var n = 0, i;
    /* ① 텍스트 노드 */
    var nodes = [];
    if (root.nodeType === 3) nodes.push(root);
    else if (document.createTreeWalker) {
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      while (w.nextNode()) nodes.push(w.currentNode);
    }
    for (i = 0; i < nodes.length; i++) {
      var t = nodes[i];
      if (!t.nodeValue || t.nodeValue.length < 4) continue;
      if (keep(t.parentNode)) continue;
      if (!RE_ANY.test(t.nodeValue)) continue;
      var out = t.nodeValue
        .replace(RE_EMAIL, function (m) { return allowedEmail(m) ? m : emailText(m, 'A'); })
        .replace(RE_PHONE, function (m) { return phoneText(m, 'A'); })
        .replace(RE_PERSON, function (m, name) {
          return PERSON_STOP[String(name || '').trim()] ? m : personText(m, 'A');
        });
      if (out !== t.nodeValue) { t.nodeValue = out; n++; }
    }
    /* ② title 속성 · tel/mailto 링크 (링크는 주소만 지우고 코드 문구로) */
    var els = root.querySelectorAll ? root.querySelectorAll('[title],a[href^="tel:"],a[href^="mailto:"]') : [];
    for (i = 0; i < els.length; i++) {
      var el = els[i];
      if (keep(el)) continue;
      var ti = el.getAttribute('title');
      if (ti && RE_ANY.test(ti)) {
        el.setAttribute('title', text(ti, 'A'));
        n++;
      }
      var href = el.getAttribute('href') || '';
      var mm = href.match(/(?:tel:|mailto:)(.*)$/i);
      if (mm && mm[1]) {
        var raw = decodeURIComponent(mm[1].split('?')[0]);
        el.removeAttribute('href');
        el.setAttribute('data-cm-code', code('A', raw));
        n++;
      }
    }
    stats.swept++; stats.replaced += n;
    return n;
  }

  /* ── 자동 실행(관찰자) ─────────────────────────────────────────────
     화면이 다시 그려질 때마다 바뀐 부분만 틈습니다. 역할이 admin 이면 즉시 반환. */
  var _obs = null, _timer = null, _busy = false, _pending = [];
  function queue(node) {
    if (canSeeRaw()) return;
    if (node) _pending.push(node);
    if (_timer) return;
    _timer = setTimeout(function () {
      _timer = null;
      if (_busy) { queue(); return; }        /* 처리 중이면 다시 예약(노드를 잃지 않게) */
      _busy = true;
      var list = _pending;                    /* 이번 배치는 전부 처리합니다 */
      _pending = [];
      try {
        for (var i = 0; i < list.length; i++) {
          try { sweep(list[i]); } catch (e) { /* noop */ }
        }
      } finally {
        setTimeout(function () { _busy = false; if (_pending.length) queue(); }, 30);
      }
    }, 120);
  }
  function start() {
    if (_obs || !document.body || !window.MutationObserver) return;
    sweep(document.body);
    _obs = new MutationObserver(function (muts) {
      if (canSeeRaw()) return;
      var i;
      for (i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'characterData') { queue(m.target); continue; }
        for (var j = 0; j < m.addedNodes.length; j++) {
          var nd = m.addedNodes[j];
          if (nd.nodeType === 1 || nd.nodeType === 3) queue(nd);
        }
      }
    });
    _obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  function rescan() { _pending = []; sweep(document.body); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else setTimeout(start, 0);

  /* ── admin 전용: 코드 → 원문 대조 ─────────────────────────────────
     admin 이 이미 받고 있는 데이터에서 코드를 다시 계산해 찾습니다.
     비admin 에게는 언제나 null (대조표 자체를 만들지 않습니다). */
  function pool() {
    if (!isAdmin()) return [];
    var out = [], seen = {};
    function add(kind, value, where) {
      var v = String(value == null ? '' : value).trim();
      if (!v) return;
      var c = code(kind, v);
      if (seen[c]) return;
      seen[c] = 1;
      out.push({ code: c, kind: kind, value: v, where: where || '' });
    }
    try {
      var st = (window.naiMap && window.naiMap.state) || {};
      (st.base || []).forEach(function (a) {
        if (!a) return;
        var where = (a.id || '') + ' ' + (a.name || '');
        add('A', a.owner_amc, where);
        ['notes', 'tenants'].forEach(function (k) {
          String(a[k] || '').replace(RE_EMAIL, function (m) { add('A', m, where); return m; })
            .replace(RE_PHONE, function (m) { add('A', m, where); return m; });
        });
        (a.facts || []).forEach(function (f) {
          String((f && f.value) || '').replace(RE_EMAIL, function (m) { add('A', m, where); return m; })
            .replace(RE_PHONE, function (m) { add('A', m, where); return m; });
        });
      });
    } catch (e) { /* noop */ }
    return out;
  }
  function lookup(c) {
    if (!isAdmin() || !c) return null;
    var key = String(c).trim().toUpperCase();
    var hit = pool().filter(function (x) { return x.code === key; });
    return hit.length ? hit[0] : null;
  }

  return {
    code: code, text: text, textStrict: textStrict, person: person, phone: phone, email: email,
    contact: contact, cell: cell, isAdmin: isAdmin, canSeeRaw: canSeeRaw, role: role,
    sweep: sweep, rescan: rescan, stats: stats,
    pool: pool, lookup: lookup,
    RE: { phone: RE_PHONE, email: RE_EMAIL, person: RE_PERSON }
  };
})();
