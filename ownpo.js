/* =========================================================================
   딜브릿지 — ownpo.js  (📍 강남 18개 블록 · 임시 등록, 2026-12-09)
   -------------------------------------------------------------------------
   목적
     `assets` 시트의 own-po-001~018 (개인 소유 강남 18개 블록)을 권역 클러스터 ·
     블록 카드로 보여 주고, 지도에서 18핀만 남겨 보게 합니다.

   데이터는 **시트 한 벌**만 씁니다 (여기서 물건 정보를 따로 들고 있지 않습니다).
     · 공개(비회원·일반 접속자) : name · address · scale_info · status ·
       status_group · sub_type · owner_amc 만 서버가 내려 줍니다.
     · 사용 제한 권한·관리자  : facts(내부 전용 컬럼)에 담긴 개발 가정 매각가를 함께 봅니다.

   보안 규칙 (2026-12-09 지시)
     · 소유자 실명·가격 수치를 공개 화면에 쓰지 않습니다.
       → 공개 필드에는 "개인 소유 강남 18개 블록" / "임시 검토용 · 가격 비공개" 만 들어 있습니다.
       → 소유자·지분 상세는 facts 의 '소유·지분'(내부 전용)에만 있습니다 (2026-12-10 등기 확인 반영).
     · 가격은 `facts` 에만 있고, 화면에서도 사용 제한 권한·관리자에게만 그립니다.
       (👁️ 공개 화면 미리보기 중에는 naiMap.role() 이 external 이 되어 자동으로 숨습니다.)
   ========================================================================= */
(function () {
  'use strict';

  var ID_RE = /^own-po-\d{3}$/;
  var NAME_PREFIX = /^강남\s*18블록\s*\d+\s*·\s*/;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function num(v) { return Number(v || 0).toLocaleString('ko-KR'); }
  function st() { return (window.naiMap && window.naiMap.state) || null; }
  function role() { return (window.naiMap && window.naiMap.role) ? window.naiMap.role() : 'external'; }
  function isInternal() { var r = role(); return r === 'admin' || r === 'internal'; }

  function rows() {
    var s = st();
    if (!s || !Array.isArray(s.assets)) return [];
    return s.assets.filter(function (a) { return a && ID_RE.test(String(a.id || '')); })
      .sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
  }

  function fact(a, label) {
    var f = a && a.facts;
    if (!f || !f.length) return '';
    for (var i = 0; i < f.length; i++) {
      if (String((f[i] && f[i].label) || '') === label) return String((f[i] && f[i].value) || '');
    }
    return '';
  }

  /* scale_info "514.6평 · 일반상업" → { area:'514.6평', zone:'일반상업' } */
  function scale(a) {
    var t = String((a && a.scale_info) || '');
    var cut = t.indexOf('·');
    if (cut < 0) return { area: t, zone: '' };
    return { area: t.slice(0, cut).trim(), zone: t.slice(cut + 1).trim() };
  }
  function py(a) {
    var m = String(scale(a).area).replace(/,/g, '').match(/([\d.]+)\s*평/);
    return m ? Number(m[1]) : 0;
  }
  function cluster(a) {
    var addr = String((a && a.address) || '');
    if (addr.indexOf('삼성동') >= 0) return '삼성';
    if (addr.indexOf('대치동') >= 0) return '선릉·대치';
    return '강남';
  }
  function shortName(a) {
    var n = String((a && a.name) || '');
    return n.replace(NAME_PREFIX, '') || n;
  }
  function track(a) {
    /* 내부 권한이면 facts 의 '트랙' 이 원본입니다 — 화면이 임대 트랙으로 재분류해도 값이 흔들리지 않게 */
    var f = fact(a, '트랙');
    return String(f || (a && a.status_group) || '').trim() || '—';
  }
  function trackCls(t) {
    if (t.indexOf('가능') >= 0) return 'ok';
    if (t.indexOf('조건') >= 0) return 'cond';
    if (t.indexOf('보류') >= 0 || t.indexOf('불가') >= 0) return 'hold';
    return '';
  }
  function price(text) {
    var m = String(text || '').match(/([\d,]+)\s*억원/);
    return m ? Number(m[1].replace(/,/g, '')) : 0;
  }

  function card(a, i) {
    var sc = scale(a);
    var t = track(a);
    var note = fact(a, '비고');
    if (!note) note = isInternal() ? '—' : '권리관계 [미확인]';
    var p = isInternal() ? fact(a, '개발 가정 매각가') : '';
    var h = '<button type="button" class="opc" data-asset="' + esc(a.id) + '">' +
      '<span class="opc-h"><span class="opc-no">' + String(i + 1).padStart(2, '0') + '</span>' +
      '<b class="opc-n">' + esc(shortName(a)) + '</b>' +
      '<span class="opc-trk ' + trackCls(t) + '">' + esc(t) + '</span></span>' +
      '<span class="opc-f">' +
      '<span><i>유형</i><em>' + esc(a.sub_type || '매각') + '</em></span>' +
      '<span><i>권역</i><em>' + esc(cluster(a)) + '</em></span>' +
      '<span><i>면적</i><em>' + esc(sc.area || '—') + '</em></span>' +
      '<span><i>용도지역</i><em>' + esc(sc.zone || '—') + '</em></span>' +
      '</span>' +
      '<span class="opc-l"><i>현황</i>' + esc(a.status || '—') + '</span>' +
      '<span class="opc-l"><i>비고</i>' + esc(note) + '</span>' +
      (p ? '<span class="opc-p">개발 가정 매각가 <b>' + esc(p) + '</b></span>' : '') +
      '</button>';
    return h;
  }

  function render() {
    var list = rows();
    if (!list.length) {
      return '<div class="sh-page"><div class="sh-head"><div><h2 class="sh-title">📍 강남 18개 블록</h2>' +
        '<p class="sh-sub">임시 등록 · 개인 소유 강남 18개 블록</p></div></div>' +
        '<div class="sh-empty">지금 권한으로는 블록 자료가 보이지 않습니다. ' +
        '시트 <code>assets</code> 의 <code>own-po-001~018</code> 행과 서버 응답을 확인해 주세요.</div></div>';
    }

    var totalPy = 0, priceSum = 0, byTrack = { '가능': 0, '조건부': 0, '보류': 0 };
    var groups = {};
    list.forEach(function (a) {
      totalPy += py(a);
      var t = track(a);
      if (byTrack[t] === undefined) byTrack[t] = 0;
      byTrack[t]++;
      var c = cluster(a);
      (groups[c] = groups[c] || []).push(a);
      var pv = price(fact(a, '개발 가정 매각가'));
      if (pv) priceSum += pv;
    });
    var order = ['선릉·대치', '삼성'].filter(function (k) { return groups[k] && groups[k].length; });
    Object.keys(groups).forEach(function (k) { if (order.indexOf(k) < 0) order.push(k); });

    var body = '<div class="sh-head"><div><h2 class="sh-title">📍 강남 18개 블록</h2>' +
      '<p class="sh-sub">임시 등록 · 개인 소유 강남 18개 블록 · ' + num(list.length) + '개 블록 · 대지 합계 ' +
      num(Math.round(totalPy * 10) / 10) + '평</p></div>' +
      '<div class="sh-tools"><button type="button" class="sh-btn primary" data-ownpo-map="1">🗺️ 지도에서 18블록 보기</button></div></div>';

    body += '<div class="sh-kpis">' +
      '<div class="sh-kpi"><span class="k">블록</span><strong class="v">' + num(list.length) + '개</strong><span class="s">권역 ' + order.length + '개</span></div>' +
      '<div class="sh-kpi"><span class="k">대지 합계</span><strong class="v">' + num(Math.round(totalPy * 10) / 10) + '평</strong><span class="s">리스트 면적 기준</span></div>' +
      '<div class="sh-kpi"><span class="k">트랙</span><strong class="v">가능 ' + num(byTrack['가능'] || 0) + ' · 조건부 ' + num(byTrack['조건부'] || 0) + '</strong><span class="s">보류 ' + num(byTrack['보류'] || 0) + ' (3개월 내 어려움)</span></div>' +
      (isInternal()
        ? '<div class="sh-kpi"><span class="k">개발 가정 매각가 합계</span><strong class="v">' + num(priceSum) + '억원</strong><span class="s">가정치 · 내부 전용</span></div>'
        : '<div class="sh-kpi"><span class="k">가격</span><strong class="v">비공개</strong><span class="s">임시 검토용</span></div>') +
      '</div>';

    body += '<div class="sh-note">임시 검토용 목록입니다. <b>소유자·가격은 공개 화면에 표시하지 않습니다</b>' +
      (isInternal() ? ' — 개발 가정 매각가는 로그인한 사용 제한 권한·관리자에게만 보입니다.' : '.') +
      ' 소유자·지분은 <b>2026-12-10 등기 확인</b> 기준(상세는 카드 상세의 내부 항목)이고, 을구 제한물권은 <b>[미확인]</b>입니다. 면적은 889-40을 18번 블록에만 넣어 <b>중복 없이</b> 합산했습니다. ' +
      '3개월 트랙은 선행 정리가 필요한 블록(<b>143-5 · 1004-1~6</b>)만 <b>보류</b>로 두고, 가족 공유·상속·합필·대형 규모는 협의(<b>조건부</b>)로 봅니다. ' +
      '카드를 누르면 그 자리에서 상세가 열립니다.</div>';

    order.forEach(function (k) {
      var g = groups[k];
      var gp = 0;
      g.forEach(function (a) { gp += py(a); });
      body += '<section class="opg"><h3 class="opg-h">' + (k === '삼성' ? '🔸' : '🔹') + ' ' + esc(k) +
        '<span class="opg-s">' + num(g.length) + '블록 · ' + num(Math.round(gp * 10) / 10) + '평</span></h3>' +
        '<div class="opc-grid">' + g.map(function (a) {
          return card(a, list.indexOf(a));
        }).join('') + '</div></section>';
    });

    body += '<div class="sh-note">출처: 사내 보유부지 정리자료(2025.11) · 건축물대장·토지이음 조회(2026.11~12). ' +
      '지번·면적은 공개자료 기준이며 등기부등본으로 확인하지 않았습니다.</div>';

    return '<div class="sh-page ownpo">' + body + '</div>';
  }

  function ids() { return rows().map(function (a) { return a.id; }); }

  /* 🗺️ 지도에서 18핀만 — 지도로 넘기는 일은 shell.js(focusGangnam)가 맡아
     [← 블록 목록] 되돌아가기까지 함께 붙입니다 (2026-12-09) */
  function focusMap() {
    if (window.NAI_SHELL && window.NAI_SHELL.gangnamMap) { try { window.NAI_SHELL.gangnamMap(); return; } catch (e) { /* noop */ } }
    var list = ids();
    if (!list.length) return;
    if (window.naiShowView) { try { window.naiShowView('map'); } catch (e2) { /* noop */ } }
    setTimeout(function () {
      if (window.naiMap && window.naiMap.focusIds) { try { window.naiMap.focusIds(list); } catch (e3) { /* noop */ } }
    }, 140);
  }

  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-ownpo-map]') : null;
    if (!b) return;
    e.preventDefault();
    focusMap();
  });

  window.NAI_OWNPO = { render: render, ids: ids, focus: focusMap, count: function () { return rows().length; } };
})();
