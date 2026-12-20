/* =========================================================================
   딜브릿지 — auction_report.js  (📊 2026 3Q 경·공매 분기별 마켓 리포트 뷰어, 2026-12-20)
   - auction_report_2026q3.js (window.DB_AUCTION_REPORT_2026Q3)를 읽어 섹터 탭형 모달로 렌더
   - 탭: 요약 · 주거(아파트·빌라·오피스텔) · 근린·상가 · 토지·기타 · 공매(온비드·신탁·PF) · 4Q·2027 전망 · 출처·한계
   - 상업용 report.js 와 같은 .rp-* 스타일을 그대로 씁니다
   - 원칙: 모든 지표에 기준일(as_of)·기준(basis)·표본(sample)·출처(source) 병기.
           공표되지 않은 값은 미공표로 두고 추정으로 채우지 않습니다.
   ========================================================================= */
(function () {
  'use strict';

  var BOOT = { el: null, panel: 'summary', data: null };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function h4(t) { return '<h4 style="margin:14px 0 8px;font-size:12.5px;color:#33475b">' + esc(t) + '</h4>'; }

  function load() {
    if (BOOT.data) return BOOT.data;
    var d = window.DB_AUCTION_REPORT_2026Q3 || null;
    if (d && d.sectors_detail) BOOT.data = d;
    return BOOT.data;
  }

  /* 범용 표 */
  function tableHTML(tb) {
    if (!tb || !(tb.rows || []).length) return '';
    var cols = tb.cols || [];
    var head = '<thead><tr>' + cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead>';
    var body = (tb.rows || []).map(function (r) {
      return '<tr>' + r.map(function (c, i) {
        var v = String(c == null ? '' : c);
        var num = i > 0 && /^[\s\d,.%pEe+\-\u2212~<>()\[\]계산]*\d[\s\d,.%pEe+\-\u2212~<>()\[\]계산]*$/.test(v);
        var tag = i === 0 ? 'th' : 'td';
        return '<' + tag + (num ? ' class="num"' : '') + '>' + esc(v) + '</' + tag + '>';
      }).join('') + '</tr>';
    }).join('');
    var foot = (tb.foot || []).length ? '<tfoot>' + tb.foot.map(function (r) {
      return '<tr>' + r.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr>';
    }).join('') + '</tfoot>' : '';
    var wide = cols.length >= 5;
    return h4(tb.title) +
      '<div class="rp-table-wrap"><table class="rp-table' + (wide ? ' rp-wide" style="min-width:' + (cols.length * 92) + 'px' : '') + '">' + head +
      '<tbody>' + body + '</tbody>' + foot + '</table></div>' +
      (tb.note ? '<p class="rp-hint">' + esc(tb.note) + '</p>' : '') +
      '<p class="rp-hint">*Source : ' + esc(tb.source || '') + (tb.as_of ? ' · 기준일 ' + esc(tb.as_of) : '') + '</p>';
  }

  function kpiHTML(k) {
    return '<div class="rp-k' + (k.cls ? ' ' + k.cls : '') + '"><span>' + esc(k.label) + '</span>' +
      '<b>' + esc(k.value) + (k.unit ? '<small>' + esc(k.unit) + '</small>' : '') + '</b>' +
      '<i>' + esc(k.sub || k.basis || '') + '</i></div>';
  }

  function sectorPanelHTML(sp) {
    if (!sp) return '';
    var kpis = (sp.kpis || []).map(kpiHTML).join('');
    var tables = (sp.tables || []).map(tableHTML).join('');
    var comments = (sp.comments || []).length
      ? h4('해석 · 시사점') + '<ul class="rp-li rp-li-sm">' +
        sp.comments.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>'
      : '';
    var basis = (sp.kpis || []).map(function (k) {
      return '<li>' + esc(k.label) + ' <b>' + esc(k.value) + esc(k.unit || '') + '</b> — 기준 ' + esc(k.basis || '—') +
        ' · 표본 ' + esc(k.sample || '—') + ' · ' + esc(k.source || '—') + ' (' + esc(k.as_of || '—') + ')</li>';
    }).join('');
    return '<section class="rp-sec">' +
      '<div class="rp-sechead"><h3>' + esc(sp.icon || '') + ' ' + esc(sp.name) + ' <span>' +
        esc((sp.kpis || []).length + '개 지표 · ' + (sp.tables || []).length + '개 표 · ' + (sp.comments || []).length + '개 해석') +
      '</span></h3><span class="rp-grade">' + esc(sp.grade || '') + '</span></div>' +
      '<p class="rp-lead">' + esc(sp.lead || '') + '</p>' +
      '<div class="rp-kpis">' + kpis + '</div>' + tables + comments +
      (sp.implication ? '<p class="rp-impl"><b>시사점</b>' + esc(sp.implication) + '</p>' : '') +
      '<ul class="rp-li rp-basis">' + basis + '</ul>' +
      '<p class="rp-hint">*Source : ' + esc(sp.source || '') + (sp.note ? ' · ' + esc(sp.note) : '') + '</p></section>';
  }

  function outlookHTML(o) {
    if (!o) return '';
    var rows = (o.rows || []).map(function (r) {
      return '<tr><th>' + esc(r.label) + '</th><td>' + esc(r.text) + '</td><td class="rp-remark">' + esc(r.tag) + '</td></tr>';
    }).join('');
    var im = (o.implications || []).map(function (r) {
      return '<li><b>' + esc(r.label) + '</b> — ' + esc(r.text) + '</li>';
    }).join('');
    return '<section class="rp-sec"><h3>🔮 ' + esc(o.title || '4Q·2027 전망') + ' <span>금리 · 대출규제 · 경매 공급 · PF · 세제</span></h3>' +
      '<p class="rp-lead">' + esc(o.lead || '') + '</p>' +
      '<div class="rp-table-wrap"><table class="rp-table"><thead><tr><th>항목</th><th>전망 · 근거</th><th>구분</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>' +
      h4('시사점') + '<ul class="rp-li rp-li-sm">' + im + '</ul>' +
      '<p class="rp-hint">*Source : 한국은행 · 금융위원회 · 금융투자협회 · 한국신용평가 · 지지옥션 · 한국부동산원 · 국내 언론 보도(2026-11~12). 전망 문장은 기관·전문가 전망 인용이며 확정치가 아닙니다.</p></section>';
  }

  function sourcesHTML(d) {
    var src = (d.sources || []).map(function (r) {
      return '<li>' + esc(r.org) + ' — ' + esc(r.doc) + ' <span style="color:#7b8a99;font-size:10.4px;white-space:nowrap">' + esc(r.date || '') + '</span>' +
        (r.url ? ' <a href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer" style="white-space:nowrap">원문</a>' : '') + '</li>';
    }).join('');
    var limits = (d.limits || []).map(function (r) {
      return '<li><b>' + esc(r.item) + '</b> — ' + esc(r.text) + '</li>';
    }).join('');
    return '<section class="rp-sec"><h3>출처·한계 <span>출처 ' + (d.sources || []).length + '종 · 한계 ' + (d.limits || []).length + '건</span></h3>' +
      h4('출처 일람 (' + (d.sources || []).length + ')') +
      '<ul class="rp-li rp-li-sm">' + src + '</ul>' +
      h4('한계와 후속 확인') +
      '<ul class="rp-li rp-li-sm">' + limits + '</ul>' +
      '<p class="rp-hint">외부 리포트·기사의 문장·도표는 옮기지 않고, 공개 수치·사실만 자체 표·자체 문장으로 재구성했습니다. 공표되지 않은 값은 미공표로 두었고, 딜브릿지가 계산한 값은 [계산]으로 표시했습니다.</p></section>';
  }

  function coverHTML(d) {
    var m = d.meta || {};
    return '<section class="rp-cover">' +
      '<p class="rp-kicker">' + esc(m.kicker || '딜브릿지') + '</p>' +
      '<h2>2026 3Q <em>경·공매 마켓 리포트</em></h2>' +
      '<p class="rp-msg">' + esc(m.subtitle || '') + '</p>' +
      '<div class="rp-meta">' +
      '<span>기준일 ' + esc(m.as_of || '') + '</span>' +
      '<span>발간 ' + esc(m.published || '') + '</span>' +
      '<span>범위 ' + esc(m.scope || '') + '</span>' +
      '<span>출처 ' + (d.sources || []).length + '종</span>' +
      '</div></section>';
  }

  function sectorGridHTML(d) {
    var list = d.sectors_home || [];
    if (!list.length) return '';
    var cards = list.map(function (s) {
      return '<button type="button" class="rp-homecard" data-rp-go="' + esc(s.key) + '">' +
        '<span>' + esc(s.icon || '') + ' ' + esc(s.name) + '</span>' +
        '<b>' + esc(s.value) + (s.unit ? '<small>' + esc(s.unit) + '</small>' : '') + '</b>' +
        '<em>' + esc(s.label) + '</em><em>' + esc(s.delta || '') + '</em></button>';
    }).join('');
    return '<section class="rp-sec"><h3>섹터 한눈에 <span>2026 3Q · 카드를 누르면 해당 섹터로</span></h3>' +
      '<div class="rp-homegrid">' + cards + '</div>' +
      '<p class="rp-hint">기준 시점: 2026 3Q(9월 말), 법원경매·온비드 월별 통계는 2026년 11월까지 반영. [계산]은 공표 수치의 단순 가중평균 등 산술입니다.</p></section>';
  }

  function summaryPanel(d) {
    var h = coverHTML(d);
    h += '<section class="rp-sec"><h3>핵심 요약 <span>2026 3Q · 최신 월별 2026-11</span></h3><ul class="rp-li">' +
      (d.headline || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      '<div class="rp-kpis" style="margin-top:12px">' +
      (d.summary_kpis || []).map(function (k) {
        return '<div class="rp-k' + (k.cls ? ' ' + k.cls : '') + '"><span>' + esc(k.label) + '</span><b>' + esc(k.value) +
          (k.unit ? '<small>' + esc(k.unit) + '</small>' : '') + '</b><i>' + esc(k.sub || '') + '</i></div>';
      }).join('') + '</div></section>';
    var rd = d.readme || [];
    h += '<section class="rp-sec"><h3>읽는 법 · 표기 원칙</h3>';
    for (var i = 0; i < rd.length; i += 2) {
      h += '<div class="rp-cols" style="margin-top:' + (i ? 8 : 0) + 'px">' +
        rd.slice(i, i + 2).map(function (r) {
          return '<div class="rp-col"><h4>' + esc(r.label) + '</h4><p style="margin:0;font-size:11.6px;color:#4a5b6b;line-height:1.6">' + esc(r.text) + '</p></div>';
        }).join('') + '</div>';
    }
    h += '</section>';
    h += sectorGridHTML(d);
    return h;
  }

  function tabsOf(d) {
    var tabs = [{ key: 'summary', label: '요약' }];
    (d.sectors_detail || []).forEach(function (sp) { tabs.push({ key: sp.key, label: (sp.icon ? sp.icon + ' ' : '') + (sp.tab || sp.name) }); });
    /* 2026-12-20 — DB 자체 계산 지표·거래량 · 가격 결정요인 탭 (auction_market_db.js) */
    if (window.NAI_AUC_MKT) {
      tabs.push({ key: 'db', label: '🧮 DB·거래량' });
      tabs.push({ key: 'drivers', label: '🧭 가격 결정요인' });
    }
    tabs.push({ key: 'outlook', label: '🔮 4Q·2027 전망' });
    tabs.push({ key: 'sources', label: '📚 출처·한계' });
    return tabs;
  }

  function bodyHTML(d) {
    var tabs = tabsOf(d).map(function (t) {
      return '<button type="button" class="' + (t.key === BOOT.panel ? 'on' : '') + '" data-rp-tab="' + esc(t.key) + '">' +
        esc(t.label) + '</button>';
    }).join('');
    var panels = '<div class="rp-panel' + (BOOT.panel === 'summary' ? ' on' : '') + '" data-rp-panel="summary">' + summaryPanel(d) + '</div>';
    (d.sectors_detail || []).forEach(function (sp) {
      panels += '<div class="rp-panel' + (BOOT.panel === sp.key ? ' on' : '') + '" data-rp-panel="' + esc(sp.key) + '">' + sectorPanelHTML(sp) + '</div>';
    });
    if (window.NAI_AUC_MKT) {
      panels += '<div class="rp-panel' + (BOOT.panel === 'db' ? ' on' : '') + '" data-rp-panel="db">' + (window.NAI_AUC_MKT.dbMetricsHTML ? window.NAI_AUC_MKT.dbMetricsHTML() : '') + (window.NAI_AUC_MKT.rtmsHTML ? window.NAI_AUC_MKT.rtmsHTML() : '') + '</div>';
      panels += '<div class="rp-panel' + (BOOT.panel === 'drivers' ? ' on' : '') + '" data-rp-panel="drivers">' + (window.NAI_AUC_MKT.driversHTML ? window.NAI_AUC_MKT.driversHTML() : '') + '</div>';
    }
    panels += '<div class="rp-panel' + (BOOT.panel === 'outlook' ? ' on' : '') + '" data-rp-panel="outlook">' + outlookHTML(d.outlook) + '</div>';
    panels += '<div class="rp-panel' + (BOOT.panel === 'sources' ? ' on' : '') + '" data-rp-panel="sources">' + sourcesHTML(d) + '</div>';
    var m = d.meta || {};
    return '<div class="rp-tabs" role="tablist">' + tabs + '</div>' + panels +
      '<p class="rp-foot">딜브릿지 경·공매 분기별 마켓 리포트 · ' + esc(m.as_of || '') + ' 기준 · ' + esc(m.published || '') + ' 발간<br>' +
      esc(m.note || '') + '<br>본 리포트는 시장 참고 자료이며, 수치의 기준(표본·기준일·출처)을 확인한 뒤 인용해야 합니다.</p>';
  }

  function showPanel(key) {
    if (!BOOT.el) return;
    BOOT.panel = key;
    var body = BOOT.el.querySelector('.rp-body');
    if (!body) return;
    Array.prototype.forEach.call(body.querySelectorAll('.rp-tabs button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-rp-tab') === key);
    });
    Array.prototype.forEach.call(body.querySelectorAll('.rp-panel'), function (p) {
      p.classList.toggle('on', p.getAttribute('data-rp-panel') === key);
    });
    var tabs = body.querySelector('.rp-tabs');
    if (tabs) {
      var top = tabs.offsetTop - 4;
      try { BOOT.el.querySelector('.rp-body').scrollTop = 0; } catch (e) { /* noop */ }
      try { var card = BOOT.el.querySelector('.rp-card'); if (card) card.scrollTop = top > 0 ? top : 0; } catch (e2) { /* noop */ }
    }
  }

  function bindBody(el) {
    if (!el || el._aucRpBound) return;
    el._aucRpBound = 1;
    el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-rp-tab]');
      if (t) { showPanel(t.getAttribute('data-rp-tab')); return; }
      var g = e.target.closest('[data-rp-go]');
      if (g) { showPanel(g.getAttribute('data-rp-go')); }
    });
  }

  function close() {
    if (BOOT.el && BOOT.el.parentNode) BOOT.el.parentNode.removeChild(BOOT.el);
    BOOT.el = null;
    document.body.classList.remove('rp-open');
  }

  function openModal(title, body, sub) {
    close();
    var el = document.createElement('div');
    el.className = 'rp-modal';
    el.setAttribute('data-auc-report-modal', '1');
    el.innerHTML = '<div class="rp-card" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="rp-head"><div><strong>' + esc(title) + '</strong>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>' +
      '<button type="button" class="rp-close" aria-label="닫기">×</button></div>' +
      '<div class="rp-body">' + body + '</div></div>';
    document.body.appendChild(el);
    document.body.classList.add('rp-open');
    BOOT.el = el;
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('.rp-close')) close();
    });
    document.addEventListener('keydown', function esc2(e) {
      if (e.key === 'Escape' && BOOT.el && !document.documentElement.classList.contains('mg-panel-lock')) {
        close(); document.removeEventListener('keydown', esc2);
      }
    });
    if (window.OAAB_GROW) window.OAAB_GROW.attach(el.querySelector('.rp-card'), { head: '.rp-head' });
    bindBody(el);
    return el;
  }

  function open(tabKey) {
    var d = load();
    BOOT.panel = tabKey || 'summary';
    if (!d) {
      openModal('📊 2026 3Q 경·공매 마켓 리포트',
        '<p class="rp-loading">경·공매 마켓 리포트 데이터를 열지 못했습니다. 잠시 후 다시 시도해 주세요.<br><code>auction_report_2026q3.js</code></p>',
        '');
      return;
    }
    var m = d.meta || {};
    openModal('📊 ' + (m.title || '2026 3Q 경·공매 마켓 리포트'), bodyHTML(d),
      '딜브릿지 · ' + (m.as_of || '') + ' 기준 · ' + (m.published || '') + ' 발간');
  }

  window.NAI_AUC_REPORT = { open: open, close: close, showPanel: showPanel, data: function () { return BOOT.data; } };
})();
