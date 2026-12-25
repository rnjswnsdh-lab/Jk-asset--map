/* =========================================================================
   딜브릿지 — home-bid.js  (🗓️ 홈 '입찰 기일', 2026-12-09 개편)
   -------------------------------------------------------------------------
   홈에는 '언제 입찰인지'(기일)만 박스 카드로 보여 줍니다.
   · 데이터: advisordata.js 의 deals[].bid (point 서술문에서 구조화한 값만)
     — date(일자 확인) / when(월·시기만 확인) 이 있는 건만 올립니다.
   · 기일이 앞으로 남은 건만. 지난 기일·우협·클로징 나열은 홈에서 뺐습니다
     (자문사 딜 화면에서 확인 — 하단 버튼 하나만 남깁니다).
   · 일자(date)가 있으면 D-day 를 만들고, 월·시기(when)만 있으면
     '2027-01 말' 처럼 원문 표기 그대로 두고 D-day 는 만들지 않습니다.
   · 카드를 누르면 물건 인라인 상세(asset_id 연결) 또는 자문사 딜 검토 화면.
   · '입찰 참여' → 그 딜의 VDR 딜룸(정보공개 CA → LOI → 실사 → 최종 입찰)으로.
     딜룸이 없으면 '검토 요청'(업무 신청 · 매입 의향)으로 접수합니다.
   · 2026-12-08 의 무거운 '🔨 입찰 현황' 보드(우협·클로징 나열)는 홈에서 내렸고,
     HomeBid.list()/stats() 는 다른 화면·향후 재사용을 위해 그대로 남겨 둡니다.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var SHOW = 12;   /* 카드 최대 개수 */

  var SECTOR = {
    office: '오피스', kic: '지식산업센터', logistics: '물류센터', dc: '데이터센터', datacenter: '데이터센터',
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
  function toast(msg, err) {
    if (window.naiToast) { try { window.naiToast(msg, !!err); return; } catch (e) { /* noop */ } }
    var el = document.querySelector('#toast');
    if (el) { el.textContent = msg; el.className = 'toast' + (err ? ' err' : ''); el.classList.remove('hidden'); }
  }
  function sectorLabel(k) {
    if (SECTOR[k]) return SECTOR[k];
    var S = CFG.SECTORS || {};
    return (S[k] && S[k].label) || k || '기타';
  }
  function todayNum() {
    var d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }
  function monthNum(d) { return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100; }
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
  /* '2027-01 말' → 20270100 대역 (월 단위 비교용). 숫자를 못 읽으면 0 */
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
  function deals() { return (window.NAI_ADVISOR_DATA || {}).deals || []; }
  function dealOf(id) {
    var list = deals();
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    return null;
  }

  /* ── 1. 데이터 → 항목 ───────────────────────────────────────────────── */
  /** 입찰 신호(bid)가 있는 딜 전체 — 다른 화면이 재사용할 수 있게 남겨 둡니다. */
  function list() {
    var today = todayNum();
    var out = [];
    deals().forEach(function (d) {
      if (!d || !d.id) return;
      if (d.stage === 'done') return;                 /* 종결 건은 제외 */
      if (d.sector === 'corporate') return;           /* 기업 M&A 는 상업용 부동산 입찰이 아님 */
      if (isTft() && ['logistics', 'dc', 'datacenter'].indexOf(String(d.sector)) < 0) return;
      var b = d.bid;
      if (!b && d.stage !== 'rfp') return;            /* 입찰 신호가 없는 마케팅 단계는 제외 */
      b = b || {};
      var dn = dateNum(b.date);
      var past = !!(dn && dn < today);
      var buyerWinner = !!(b.winner && b.winnerKind !== '자문');
      out.push({
        id: d.id, name: d.name, sector: d.sector, region: d.region, seller: d.seller,
        asset_id: d.asset_id || null,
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

  /** 홈에 올릴 건 — 기일(date·when)이 확인됐고 아직 지나지 않은 건만 */
  function upcoming() {
    var mNow = monthNum(new Date());
    var ups = list().filter(function (x) {
      if (x.closed) return false;
      if (x.date) return x.dday !== null && x.dday >= 0;
      if (x.when) { var r = roughNum(x.when); return r === 0 || r >= mNow; }
      return false;
    });
    return ups.sort(function (a, b) {
      var ad = dateNum(a.date), bd = dateNum(b.date);
      if (ad && bd) return ad - bd;
      if (ad) return -1;                 /* 일자 확인 건이 먼저 */
      if (bd) return 1;
      var aw = roughNum(a.when), bw = roughNum(b.when);
      if (aw && bw && aw !== bw) return aw - bw;
      if (aw && !bw) return -1;
      if (bw && !aw) return 1;
      return dateNum(b.asOf) - dateNum(a.asOf);
    });
  }

  function stats() {
    var all = list();
    var ups = upcoming();
    return {
      upcoming: ups.length,
      dated: ups.filter(function (x) { return !!x.date; }).length,
      monthOnly: ups.filter(function (x) { return !x.date && !!x.when; }).length,
      total: all.length,
      past: all.filter(function (x) { return x.closed; }).length,
      winnerKnown: all.filter(function (x) { return !!x.winner; }).length,
      bidderKnown: all.filter(function (x) { return x.bidders != null; }).length
    };
  }

  /* ── 2. 렌더 ─────────────────────────────────────────────────────────── */
  function ddayChip(x) {
    var n = x.dday;
    var cls = 'bid-d ' + (n === 0 ? 'is-today' : (n <= 7 ? 'is-urgent' : (n <= 30 ? 'is-soon' : 'is-later')));
    var lab = n === 0 ? 'D-Day' : ('D-' + n);
    return '<span class="' + cls + '" title="입찰일 ' + esc(x.date) + '">' + esc(lab) + '</span>';
  }
  function whenChip(x) {
    return '<span class="bid-d is-month" title="원문에 월·시기만 확인 (일자 미공개)">' +
      esc(String(x.when).replace(/\s+/g, ' ')) + '</span>';
  }
  function cardHTML(x) {
    var when = x.date ? md(x.date) : '';
    var kind = x.kind === '자문RFP' ? '자문 RFP' : '입찰';
    var tip = [x.date ? '입찰일 ' + x.date : (x.when ? '원문 표기 ' + x.when : ''),
      x.note, x.asOf ? '기준 ' + x.asOf : ''].filter(Boolean).join(' / ');
    return '<article class="bid-card" data-deal="' + esc(x.id) + '">' +
      '<button type="button" class="bc-main" data-home="bid-row" data-deal="' + esc(x.id) + '" title="' + esc(tip) + '">' +
        '<span class="bc-top">' + (x.date ? ddayChip(x) : whenChip(x)) +
          '<span class="bc-kind' + (x.kind === '자문RFP' ? ' is-rfp' : '') + '">' + esc(kind) + '</span>' +
          (when ? '<span class="bc-when">' + esc(when) + '</span>' : '') +
        '</span>' +
        '<strong class="bc-name">' + esc(x.name) + (x.nai && role() === 'admin' ? '<em class="bid-nai">NAI</em>' : '') + '</strong>' +
        '<span class="bc-meta">' + [sectorLabel(x.sector), x.region].filter(Boolean).map(esc).join(' <i>·</i> ') + '</span>' +
        '<span class="bc-stage bid-stage ' + (STAGE_CLS[x.stage] || '') + '">' + esc(STAGE[x.stage] || x.stage || '') + '</span>' +
      '</button>' +
      '<div class="bc-foot">' +
        '<span class="bc-room is-wait" data-room-chip="1">딜룸 확인 중</span>' +
        '<button type="button" class="bc-join" data-home="bid-join" data-deal="' + esc(x.id) + '" data-room="">' +
          (x.kind === '자문RFP' ? '자문 참여' : '입찰 참여') + ' <span aria-hidden="true">→</span></button>' +
      '</div></article>';
  }

  function sectionHTML() {
    if (!isCommercial()) return '';
    var ups = upcoming();
    var dated = ups.filter(function (x) { return !!x.date; });
    var monthOnly = ups.filter(function (x) { return !x.date && !!x.when; });
    var st = stats();

    var h = '<section class="home-card hc-bid" id="hcBid">';
    h += '<div class="hc-head"><h2>🗓️ 입찰 기일 <span class="hc-tag">자문사 진행 중 · 입찰 예정 ' + ups.length + '건</span></h2>' +
      '<span class="hc-hint">기일이 가까운 순 · 카드를 누르면 물건·딜 검토, <b>입찰 참여</b>로 참여 절차</span></div>';

    if (!ups.length) {
      h += '<p class="hs-empty">앞으로 남은 입찰 기일이 확인된 건이 없습니다.</p>';
    }
    if (dated.length) {
      h += '<h3 class="bid-h"><span>기일 임박</span><b>' + dated.length + '건</b></h3>' +
        '<div class="bid-grid">' + dated.slice(0, SHOW).map(cardHTML).join('') + '</div>';
    }
    if (monthOnly.length) {
      h += '<h3 class="bid-h"><span>기일 미공개 · 월·시기만 확인</span><b>' + monthOnly.length + '건</b>' +
        '<em>일자 미공개 — D-day 는 만들지 않습니다</em></h3>' +
        '<div class="bid-grid">' + monthOnly.slice(0, SHOW).map(cardHTML).join('') + '</div>';
    }

    h += '<div class="hc-foot">' +
      '<button type="button" class="mini-btn bid-allbtn" data-home="bid-all" title="자문사 딜룸 › 자문사 딜의 RFP·입찰 단계로 이동합니다">자문사 딜 진행 단계 →</button>' +
      '<span class="bid-foot-note">지난 기일·우협·클로징 ' + st.past + '건은 자문사 딜에서 확인' +
        ' · 딜룸 있는 건은 VDR 참여 절차(CA → LOI → 실사 → 최종 입찰)</span>' +
      '</div>';
    h += '</section>';
    return h;
  }

  /* ── 3. 딜룸 상태 표시 (홈 렌더 뒤 비동기 1회) ─────────────────────── */
  function paintRooms() {
    var V = window.NAI_VDR;
    if (!V || !V.rooms || !V.roomFor) return;
    Promise.resolve(V.rooms()).then(function () {
      var cards = document.querySelectorAll('#hcBid .bid-card');
      Array.prototype.forEach.call(cards, function (card) {
        var id = card.getAttribute('data-deal');
        var d = dealOf(id);
        if (!d) return;
        var isRfp = (d.bid && d.bid.kind) === '자문RFP';
        var room = isRfp ? null : V.roomFor(d);
        var chip = card.querySelector('[data-room-chip]');
        var btn = card.querySelector('.bc-join');
        if (chip) {
          chip.className = 'bc-room ' + (isRfp ? 'is-na' : (room ? 'is-on' : 'is-off'));
          chip.textContent = isRfp ? '자문 RFP — 딜룸 대상 아님' : (room ? '딜룸 참여 가능' : '딜룸 미개설');
        }
        if (btn) {
          btn.setAttribute('data-room', room ? room.id : '');
          btn.setAttribute('data-room-ready', '1');
          btn.title = isRfp
            ? '자문사 참여 의향 접수로 이동합니다'
            : (room ? 'VDR 딜룸의 정보공개(CA) → LOI → 실사 → 최종 입찰 절차로 이동합니다'
                    : '딜룸이 아직 없습니다 — 매입 의향·검토 요청으로 접수합니다');
        }
      });
    }).catch(function () { /* 표시만 못 할 뿐 카드 동작에는 영향 없음 */ });
  }

  /* ── 4. 이동 ─────────────────────────────────────────────────────────── */
  /** 카드 본문 — 물건 인라인 상세(asset_id 연결) 또는 자문사 딜 검토 화면 */
  function openDeal(dealId) {
    var d = dealOf(dealId);
    if (!d) return;
    var st = window.naiMap && window.naiMap.state;
    var hasAsset = !!(d.asset_id && st && st.index && st.index[d.asset_id]);
    if (hasAsset) {
      if (window.naiShowView) window.naiShowView('map');
      setTimeout(function () {
        try { window.naiMap.select(d.asset_id); } catch (e) { /* noop */ }
      }, 90);
      return;
    }
    if (window.naiShowView) window.naiShowView('advise');
    setTimeout(function () {
      if (window.NAI_ADVISE && window.NAI_ADVISE.focus) window.NAI_ADVISE.focus(dealId);
    }, 90);
  }

  /** 검토 요청 — 기존 업무 신청(매입 의향 / 자문사 딜 참여) 흐름 그대로 */
  function openReview(d, type) {
    if (window.NAI_HUB && window.NAI_HUB.open) {
      window.NAI_HUB.open(type || 'buy', {
        asset: d.name,
        sector: d.sector,
        region: d.region,
        memo: '입찰 참여 검토 요청 — 기일 ' + ((d.bid && (d.bid.date || d.bid.when)) || '미공개')
      });
      return true;
    }
    toast('업무 신청 화면을 열 수 없습니다. 잠시 후 다시 시도해 주세요.', true);
    return false;
  }

  /** 입찰 참여 — 딜룸이 있으면 VDR 참여 절차, 없으면 검토 요청 */
  function join(dealId) {
    var d = dealOf(dealId);
    if (!d) return;
    if ((d.bid && d.bid.kind) === '자문RFP') { openReview(d, 'advisor'); return; }
    var btn = document.querySelector('#hcBid .bc-join[data-deal="' + String(dealId).replace(/"/g, '\\"') + '"]');
    var V = window.NAI_VDR;
    var ready = !!(btn && btn.getAttribute('data-room-ready') === '1');
    if (ready) {
      var roomId = btn.getAttribute('data-room') || '';
      if (roomId && V && V.openRoom) { V.openRoom(roomId, 'blind'); return; }
      openReview(d, 'buy');
      return;
    }
    /* 딜룸 상태를 아직 못 받았으면 한 번 확인한 뒤 진행 */
    if (V && V.rooms && V.roomFor) {
      Promise.resolve(V.rooms()).then(function () {
        var room = V.roomFor(d);
        if (room && V.openRoom) V.openRoom(room.id, 'blind');
        else openReview(d, 'buy');
      }).catch(function () { openReview(d, 'buy'); });
      return;
    }
    openReview(d, 'buy');
  }

  function openAll() {
    if (window.naiShowView) window.naiShowView('advise');
    setTimeout(function () {
      if (window.NAI_ADVISE && window.NAI_ADVISE.focusStage) { window.NAI_ADVISE.focusStage('rfp'); return; }
      var chip = document.querySelector('#adviseView [data-adx-stage="rfp"]');
      if (chip) chip.click();
    }, 90);
  }

  /* 이벤트 — 문서 단위 위임 (home.js 는 블록 삽입 한 줄만 건드립니다) */
  if (!window.__homeBidBound) {
    window.__homeBidBound = 1;
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-home="bid-row"],[data-home="bid-join"],[data-home="bid-all"]') : null;
      if (!el) return;
      var act = el.getAttribute('data-home');
      if (act === 'bid-row') { openDeal(el.getAttribute('data-deal')); return; }
      if (act === 'bid-join') { join(el.getAttribute('data-deal')); return; }
      if (act === 'bid-all') { openAll(); return; }
    });
  }

  window.HomeBid = {
    version: '2026-12-09a',
    sectionHTML: sectionHTML,
    afterRender: paintRooms,
    list: list,
    upcoming: upcoming,
    stats: stats,
    openDeal: openDeal,
    join: join,
    openAll: openAll
  };
})();
