/* =========================================================================
   딜브릿지 — home-bid.js  (🔨 홈 '입찰 현황' 보드, 2026-12-08)
   -------------------------------------------------------------------------
   상업용 부동산 모드 홈에 '지금 입찰이 걸려 있는 물건'을 그대로 보여 줍니다.
   · 데이터: advisordata.js 의 deals[].bid (point 서술문에서 구조화한 값만)
   · ① 입찰 예정·진행중 — 일자 임박 순. 일자가 없으면 '일정 미공개'
   · ② 우협·클로징   — 우협 선정처·선정일·응찰 곳수가 확인된 건,
                        또는 입찰일이 이미 지난 건(결과 미확인 포함)
   · 확인되지 않은 값은 비우고 '미공개'·'미확인'으로 표시합니다.
     원문에 없는 숫자는 만들지 않습니다 (준오님 원칙).
   · 보드에서 누르면 자문사 딜(🧾)로, '전체 N건 →' 은 자문사 딜룸의 입찰 단계로.
   · 다른 브랜치와의 충돌을 줄이려고 이 파일 하나에 렌더·이벤트를 모두 넣었고,
     home.js 는 블록을 끼워 넣는 한 줄만 건드립니다.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var SHOW_PROGRESS = 6;   /* ① 한 번에 보이는 건수 */
  var SHOW_CLOSED = 6;     /* ② 한 번에 보이는 건수 */

  var SECTOR = {
    office: '오피스', logistics: '물류센터', dc: '데이터센터', datacenter: '데이터센터',
    hotel: '호텔', retail: '리테일', land: '토지·개발부지', golf: '골프',
    corporate: '기업 M&A', living: '멀티패밀리·임대', senior: '시니어 하우징'
  };
  var STAGE = { tf: '티저·마케팅', rfp: 'RFP·입찰', ex: '우협', spa: '매매계약', done: '완료·종결' };
  var STAGE_CLS = { tf: 'st-tf', rfp: 'st-rfp', ex: 'st-ex', spa: 'st-spa', done: 'st-done' };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function role() { return (window.naiMap && window.naiMap.role) ? window.naiMap.role() : 'external'; }
  function isAdmin() { return role() === 'admin'; }
  function sectorLabel(k) {
    if (SECTOR[k]) return SECTOR[k];
    var S = CFG.SECTORS || {};
    return (S[k] && S[k].label) || k || '기타';
  }
  function todayNum() {
    var d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }
  function dateNum(str) {
    var m = String(str || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]) : 0;
  }
  function daysTo(str) {
    var m = String(str || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    var n = new Date();
    var a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    var b = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
    return Math.round((a - b) / 86400000);
  }
  function md(str) {
    var m = String(str || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? (Number(m[2]) + '/' + Number(m[3])) : '';
  }
  /* '2027-01 말' → 20270100 대역 (월 단위 정렬용). 숫자를 못 읽으면 0 */
  function roughNum(when) {
    var m = String(when || '').match(/(20\d{2})[-.년\s]*(\d{1,2})/);
    if (!m) return 0;
    return Number(m[1]) * 10000 + Number(m[2]) * 100;
  }
  function isTft() {
    return !!(window.NAI_TFT && window.NAI_TFT.isActive && window.NAI_TFT.isActive());
  }
  function isCommercial() {
    var st = window.naiMap && window.naiMap.state;
    var mode = st && st.filters ? String(st.filters.mode || '') : '';
    return mode !== 'auction';
  }

  /* ── 1. 데이터 → 보드 항목 ───────────────────────────────────────────── */
  function list() {
    var D = window.NAI_ADVISOR_DATA || {};
    var deals = D.deals || [];
    var today = todayNum();
    var out = [];
    deals.forEach(function (d) {
      if (!d || !d.id) return;
      if (d.stage === 'done') return;                 /* 종결 건은 보드에서 내립니다 */
      if (d.sector === 'corporate') return;           /* 기업 M&A 는 상업용 부동산 입찰이 아님 */
      if (isTft() && ['logistics', 'dc', 'datacenter'].indexOf(String(d.sector)) < 0) return;
      var b = d.bid;
      if (!b && d.stage !== 'rfp') return;            /* 입찰 신호가 없는 마케팅 단계는 제외 */
      b = b || {};
      var dn = dateNum(b.date);
      var past = !!(dn && dn < today);
      var buyerWinner = !!(b.winner && b.winnerKind !== '자문');
      var win = !!(b.winner);
      out.push({
        id: d.id, name: d.name, sector: d.sector, region: d.region, seller: d.seller,
        stage: d.stage, asOf: d.asOf, val: d.val, est: !!d.est,
        nai: !!d.nai,
        date: b.date || null, when: b.when || null, kind: b.kind || '입찰',
        bidders: (typeof b.bidders === 'number') ? b.bidders : null,
        type: b.type || null,
        winner: b.winner || null, winnerKind: b.winnerKind || null, winnerDate: b.winnerDate || null,
        src: b.src || '', note: b.note || '',
        dday: dn ? daysTo(b.date) : null,
        closed: past || buyerWinner
      });
    });
    return out;
  }

  function sortProgress(a, b) {
    /* ① 일자 있는 건 임박 순 → 월 단위 → 일정 미공개(기준일 최신 순) */
    var ad = dateNum(a.date), bd = dateNum(b.date);
    if (ad && bd) return ad - bd;
    if (ad) return -1;
    if (bd) return 1;
    var aw = roughNum(a.when), bw = roughNum(b.when);
    if (aw && bw) return aw - bw;
    if (aw) return -1;
    if (bw) return 1;
    return dateNum(b.asOf) - dateNum(a.asOf);
  }
  function sortClosed(a, b) {
    var aw = dateNum(a.winnerDate), bw = dateNum(b.winnerDate);
    if (aw && bw) return bw - aw;
    if (aw) return -1;
    if (bw) return 1;
    var ad = dateNum(a.date), bd = dateNum(b.date);
    if (ad && bd) return bd - ad;
    return dateNum(b.asOf) - dateNum(a.asOf);
  }

  function split() {
    var all = list();
    var progress = all.filter(function (x) { return !x.closed; }).sort(sortProgress);
    var closed = all.filter(function (x) { return x.closed; }).sort(sortClosed);
    return { progress: progress, closed: closed, all: all };
  }

  function stats() {
    var s = split();
    var undated = s.progress.filter(function (x) { return !x.date && !x.when; }).length;
    var monthOnly = s.progress.filter(function (x) { return !x.date && !!x.when; }).length;
    return {
      progress: s.progress.length, closed: s.closed.length, total: s.all.length,
      undated: undated, monthOnly: monthOnly,
      winnerKnown: s.all.filter(function (x) { return !!x.winner; }).length,
      bidderKnown: s.all.filter(function (x) { return x.bidders != null; }).length
    };
  }

  /* ── 2. 렌더 ─────────────────────────────────────────────────────────── */
  function whenBadge(x) {
    if (x.date) {
      var n = x.dday;
      var cls = 'bid-d ' + (n < 0 ? 'is-past' : (n === 0 ? 'is-today' : (n <= 7 ? 'is-urgent' : (n <= 30 ? 'is-soon' : 'is-later'))));
      var lab = n === 0 ? 'D-Day' : (n > 0 ? 'D-' + n : '마감');
      return '<span class="' + cls + '" title="입찰일 ' + esc(x.date) + (x.kind === '자문RFP' ? ' (자문 RFP 제안 마감)' : '') + '">' + esc(lab) + '</span>';
    }
    if (x.when) return '<span class="bid-d is-month" title="원문에 월·시기만 확인 (일자 미공개)">' + esc(String(x.when).replace(/\s+/g, '')) + '</span>';
    return '<span class="bid-d is-none" title="입찰 일자가 원문에 없습니다">일정 미공개</span>';
  }
  function typeText(x) {
    var t = [];
    if (x.kind === '자문RFP') t.push('자문 RFP');
    if (x.type) t.push(x.type);
    else if (x.bidders === 1) t.push('단독');
    else if (x.bidders != null) t.push('경쟁입찰');
    if (x.bidders != null) t.push('응찰 ' + x.bidders + '곳');
    return t.length ? t.join(' · ') : '방식 미확인';
  }
  function metaLine(x) {
    var parts = [sectorLabel(x.sector), x.region, x.seller && x.seller !== '—' ? x.seller : '매도인 미공개'];
    parts.push(typeText(x));
    if (x.src) parts.push(x.src);
    return parts.filter(Boolean).map(esc).join(' <i>·</i> ');
  }
  function progressRow(x) {
    var when = x.date ? (md(x.date) + (x.kind === '자문RFP' ? ' 자문RFP' : '')) : '';
    var tip = [x.note, x.date ? '입찰일 ' + x.date : '', x.asOf ? '기준 ' + x.asOf : ''].filter(Boolean).join(' / ');
    return '<button type="button" class="bid-row" data-home="bid-row" data-deal="' + esc(x.id) + '" title="' + esc(tip) + '">' +
      whenBadge(x) +
      '<span class="bid-body">' +
        '<span class="bid-l1"><strong>' + esc(x.name) + '</strong>' +
          (x.nai ? '<em class="bid-nai">NAI</em>' : '') +
          '<em class="bid-stage ' + (STAGE_CLS[x.stage] || '') + '">' + esc(STAGE[x.stage] || x.stage) + '</em>' +
          (when ? '<span class="bid-when">' + esc(when) + '</span>' : '') +
        '</span>' +
        '<span class="bid-l2">' + metaLine(x) + '</span>' +
        (x.note ? '<span class="bid-l3">' + esc(x.note) + '</span>' : '') +
      '</span></button>';
  }
  function closedRow(x) {
    var res;
    if (x.winner) {
      res = (x.winnerKind === '자문' ? '자문 선정 ' : '우협 ') + esc(x.winner) +
        (x.winnerDate ? ' <span class="bid-when">' + esc(md(x.winnerDate)) + '</span>' : ' <span class="bid-when">선정일 미공개</span>');
    } else if (x.date) {
      res = '입찰 마감 ' + esc(md(x.date)) + ' · <span class="bid-when">우협 미확인</span>';
    } else {
      res = '<span class="bid-when">결과 미확인</span>';
    }
    var tip = [x.note, x.asOf ? '기준 ' + x.asOf : ''].filter(Boolean).join(' / ');
    return '<button type="button" class="bid-row" data-home="bid-row" data-deal="' + esc(x.id) + '" title="' + esc(tip) + '">' +
      '<span class="bid-d ' + (x.stage === 'spa' ? 'is-spa' : 'is-ex') + '">' + esc(STAGE[x.stage] || '우협') + '</span>' +
      '<span class="bid-body">' +
        '<span class="bid-l1"><strong>' + esc(x.name) + '</strong>' + (x.nai ? '<em class="bid-nai">NAI</em>' : '') +
          '<span class="bid-res">' + res + '</span></span>' +
        '<span class="bid-l2">' + metaLine(x) + '</span>' +
        (x.note ? '<span class="bid-l3">' + esc(x.note) + '</span>' : '') +
      '</span></button>';
  }

  function sectionHTML() {
    if (!isCommercial()) return '';
    var s = split();
    if (!s.all.length) return '';
    var h = '<section class="home-card hc-bid" id="hcBid">';
    h += '<div class="hc-head"><h2>🔨 입찰 현황 <span class="hc-tag">입찰 ' + s.progress.length + '건 · 우협·종결 ' + s.closed.length + '건</span></h2>' +
      '<span class="hc-hint">입찰일 임박 순 · 확인된 값만 (원문에 없으면 미공개)</span></div>';

    h += '<h3 class="bid-h"><span>① 입찰 예정·진행중</span><b>' + s.progress.length + '건</b>' +
      '<em>일자 임박 순 · 일자 미확인 건은 아래쪽</em></h3>';
    if (s.progress.length) {
      h += '<div class="bid-list">' + s.progress.slice(0, SHOW_PROGRESS).map(progressRow).join('') + '</div>';
      if (s.progress.length > SHOW_PROGRESS) {
        h += '<p class="bid-more">외 ' + (s.progress.length - SHOW_PROGRESS) + '건 — 아래 <b>전체 ' + s.all.length + '건</b>에서 봅니다</p>';
      }
    } else {
      h += '<p class="hs-empty">입찰 예정·진행중인 건이 확인되지 않았습니다.</p>';
    }

    h += '<h3 class="bid-h"><span>② 우협·클로징</span><b>' + s.closed.length + '건</b>' +
      '<em>우협 선정처·선정일 확인분 · 지난 입찰 포함</em></h3>';
    if (s.closed.length) {
      h += '<div class="bid-list">' + s.closed.slice(0, SHOW_CLOSED).map(closedRow).join('') + '</div>';
      if (s.closed.length > SHOW_CLOSED) {
        h += '<p class="bid-more">외 ' + (s.closed.length - SHOW_CLOSED) + '건 — 아래 <b>전체 ' + s.all.length + '건</b>에서 봅니다</p>';
      }
    } else {
      h += '<p class="hs-empty">우협·클로징 단계로 확인된 건이 없습니다.</p>';
    }

    var st = stats();
    h += '<div class="hc-foot">' +
      '<button type="button" class="mini-btn bid-allbtn" data-home="bid-all" title="자문사 딜룸 › 자문사 딜의 RFP·입찰 단계로 이동합니다 (우협·종결 건은 \'우협\' 단계 칩)">전체 ' + s.all.length + '건 → 자문사 딜 입찰 단계</button>' +
      '<span class="bid-foot-note">응찰 곳수 확인 ' + st.bidderKnown + '건 · 우협 선정처 확인 ' + st.winnerKnown + '건 · 일정 미공개 ' + st.undated + '건</span>' +
      '</div>';
    h += '</section>';
    return h;
  }

  /* ── 3. 이동 ─────────────────────────────────────────────────────────── */
  function goAdvise() {
    if (window.naiShowView) window.naiShowView('advise');
  }
  function open(dealId) {
    if (!dealId) return;
    goAdvise();
    setTimeout(function () {
      if (window.NAI_ADVISE && window.NAI_ADVISE.focus) window.NAI_ADVISE.focus(dealId);
    }, 70);
  }
  function openAll() {
    goAdvise();
    setTimeout(function () {
      if (window.NAI_ADVISE && window.NAI_ADVISE.focusStage) { window.NAI_ADVISE.focusStage('rfp'); return; }
      var chip = document.querySelector('#adviseView [data-adx-stage="rfp"]');
      if (chip) chip.click();
    }, 90);
  }

  /* 이벤트 — 문서 단위 위임 (home.js 는 건드리지 않음) */
  if (!window.__homeBidBound) {
    window.__homeBidBound = 1;
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-home="bid-row"],[data-home="bid-all"]') : null;
      if (!el) return;
      var act = el.getAttribute('data-home');
      if (act === 'bid-row') { open(el.getAttribute('data-deal')); return; }
      if (act === 'bid-all') { openAll(); return; }
    });
  }

  window.HomeBid = {
    version: '2026-12-08a',
    sectionHTML: sectionHTML,
    list: list,
    stats: stats,
    open: open,
    openAll: openAll
  };
})();
