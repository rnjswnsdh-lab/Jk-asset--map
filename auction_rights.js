/* =========================================================================
   딜브릿지 — auction_rights.js  (법원경매 뷰 분리 · 실투자금 계산기 · AI 권리분석기)
   -------------------------------------------------------------------------
   2026-11-29 신설.  배포 파일 2개: auction_rights.js + auction_rights.css
   index.html 에 <script> 한 줄, app.js 에 track 필터 3곳만 추가하면 동작합니다.
   (자세한 적용 위치는 DEPLOY_GUIDE.md / app_auction.patch.md)

   ①  경·공매 뷰 분리 — [상업·개발 | 주거·소액] 세그먼트 토글
       · app.js 의 state.filters.track ('commercial' | 'residential') 을 조작합니다.
       · 토글 UI·집계는 이 모듈이 그립니다(applyFilters 결과를 그대로 읽음).

   ②  실투자금 계산기 — 입찰가·낙찰가율·인수 보증금·취득세·명도비·수선비·
       경락잔금대출(LTV·금리)로 총 필요 자기자본 / 총 취득원가 / 월 이자 /
       임대수익률을 즉시 산출합니다.

   ③  AI 권리분석기 — 물건 rights + 매각물건명세서·현황조사서 붙여넣기 텍스트를
       AiProxy.gs 의 ai_analyze 로 보내 말소기준권리·대항력·인수위험·HUG
       우선매수권·특수물건 리스크를 요약합니다. 키 미설정/오프라인이면
       프롬프트 복사 + Gemini/Claude/Pickle 새 창 폴백으로 넘어갑니다.

   개인정보: 화면·프롬프트·내보내기에 임차인 실명·주민번호·전화번호가
   나가지 않도록 maskPersonal() 을 거칩니다. (임차인 1, 2 … / 집계 수치만)
   면책: 모든 결과 하단에 "초기 투자 검토용 개략 권리분석" 문구를 표시합니다.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var DISCLAIM = '초기 투자 검토용 개략 권리분석이며 최종 입찰 전 등기부등본·법원 기록 원본 대조가 필요합니다.';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function num(v) {
    if (v === null || v === undefined) return null;
    var n = Number(String(v).replace(/[,\s원억]/g, ''));
    return isFinite(n) ? n : null;
  }
  function n0(v) { var x = num(v); return x === null ? 0 : x; }
  function eok(won) {
    if (won === null || won === undefined || !isFinite(won)) return '-';
    var e = won / 1e8;
    var s = Math.round(e * 100) / 100;
    return (s % 1 === 0 ? s.toLocaleString('ko-KR') : s.toLocaleString('ko-KR', { maximumFractionDigits: 2 })) + '억원';
  }
  function manwon(won) {
    if (!isFinite(won)) return '-';
    return Math.round(won / 1e4).toLocaleString('ko-KR') + '만원';
  }
  function pct(v, d) {
    if (!isFinite(v)) return '-';
    return (Math.round(v * (d === undefined ? 10 : d)) / (d === undefined ? 10 : d)) + '%';
  }
  function toast(msg, isErr) {
    if (window.naiToast) { try { window.naiToast(msg, isErr); return; } catch (e) { /* noop */ } }
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (isErr ? ' err' : '');
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.add('hidden'); }, 3400);
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return legacyCopy(t); });
    }
    return Promise.resolve(legacyCopy(t));
  }
  function legacyCopy(t) {
    try {
      var ta = document.createElement('textarea');
      ta.value = t; ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  /* ══════════════════════════════════════════════════════════════════════
     1. 개인정보 마스킹
     ──────────────────────────────────────────────────────────────────────
     · 주민등록번호 → ******-*******
     · 휴대전화·일반전화 → 010-****-****
     · 점유인/임차인/성명/대표자 뒤에 오는 이름 → 임차인 1, 임차인 2 …
     · names 옵션으로 넘긴 실명 목록은 문서 전체에서 치환
     ══════════════════════════════════════════════════════════════════════ */
  var NAME_LABELS = ['점유인', '임차인', '성명', '대표자', '채무자', '소유자', '신청인', '이해관계인'];
  /* 현황조사서 표의 '필드 이름' — 이름으로 오인하면 안 됩니다. */
  var FIELD_LABELS = ['당사자구분', '점유부분', '용도', '점유기간', '보증(전세)금', '보증금', '차임',
    '전입일자', '확정일자', '소재지', '점유관계', '기타', '임대차관계', '사건번호', '조사일시'];

  function isNameLike(s) {
    var t = String(s || '').replace(/\s+/g, ' ').trim();
    if (!t || t.length < 2 || t.length > 20) return false;
    if (FIELD_LABELS.indexOf(t) !== -1) return false;
    if (/[()（）]/.test(t)) return false;
    if (/^(임차인|점유인|소유자|채무자|성명|대표자|없음|미상|해당없음|상가|주거|점포|사무실|근린시설|기타)$/.test(t)) return false;
    /* 법인은 상호 그대로 두면 개인정보가 아니지만, 실무에서는 법인명도 감춰서
       배포본에 회사명이 남지 않게 합니다(옵션 hideCorp=false 로 끌 수 있음). */
    return true;
  }

  /** 현황조사서 텍스트에서 (라벨 → 다음 줄) 형태로 이름 후보를 뽑습니다. */
  function findNames(text) {
    var out = [];
    var lines = String(text || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i].replace(/\t/g, ' ').trim();
      if (!l) continue;
      for (var j = 0; j < NAME_LABELS.length; j++) {
        if (l === NAME_LABELS[j] || l === NAME_LABELS[j] + ':') {
          for (var k = i + 1; k < Math.min(lines.length, i + 4); k++) {
            var nx = lines[k].replace(/\t/g, ' ').trim();
            if (!nx) continue;
            if (isNameLike(nx)) out.push(nx);
            break;
          }
        }
      }
    }
    return out;
  }

  /**
   * maskPersonal(text, opt)
   *   opt.names  : 미리 알고 있는 실명 배열 (예: rights.tenant_names)
   *   opt.prefix : 익명 라벨 접두어 (기본 '임차인')
   * 반환 { text, map: [{orig, masked}], count }
   */
  function maskPersonal(text, opt) {
    opt = opt || {};
    var src = String(text == null ? '' : text);
    var prefix = opt.prefix || '임차인';
    var names = (opt.names || []).slice();
    findNames(src).forEach(function (n) { if (names.indexOf(n) === -1) names.push(n); });

    /* 긴 이름부터 치환해야 '김철수'가 '김철'보다 먼저 처리됩니다. */
    names.sort(function (a, b) { return b.length - a.length; });
    var map = [];
    var out = src;
    names.forEach(function (n, idx) {
      if (!n) return;
      var label = prefix + ' ' + (idx + 1);
      var re = new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
      if (re.test(out)) {
        out = out.replace(re, label);
        map.push({ orig: n, masked: label });
      }
    });

    /* 주민등록번호 (외국인등록번호 포함) */
    out = out.replace(/\b(\d{2})(\d{2})(\d{2})\s?-\s?([1-8])(\d{6})\b/g, '$1$2$3-$4******');
    /* 휴대전화·일반전화 */
    out = out.replace(/\b(01[016789]|02|0[3-6]\d)\s?-\s?(\d{3,4})\s?-\s?(\d{4})\b/g, '$1-****-****');
    /* 계좌번호 형태 (3자리 이상-2자리 이상-5자리 이상) */
    out = out.replace(/\b(\d{3,6})\s?-\s?(\d{2,6})\s?-\s?(\d{4,8})\b/g, '****-****-****');
    /* '점유인' 라벨 바로 뒤 첫 줄이 남아 있으면(목록에 없던 이름) 2~4자 한글을 가림 */
    out = out.replace(/((?:점유인|임차인|성명|대표자)\s*[:：]?\s*\n?\s*)([가-힣]{2,4})(?=\s|$|\n|,)/g, function (m, p1, p2) {
      if (/^(점유인|임차인|성명|대표자)$/.test(p2)) return m;
      if (/^임차인\s*\d+$/.test(p2)) return m;
      return p1 + prefix + ' (성명 비공개)';
    });

    return { text: out, map: map, count: map.length };
  }

  /** 화면 표시용 — 이름이 남지 않도록 한 번 더 감쌉니다. */
  function maskLabel(name, idx) {
    var m = maskPersonal(String(name || ''), {});
    if (m.count) return '임차인 ' + (idx + 1);
    return String(name || '');
  }

  /* ══════════════════════════════════════════════════════════════════════
     2. 경·공매 트랙 (상업·개발 / 주거·소액)
     ══════════════════════════════════════════════════════════════════════ */
  var TRACK_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':auction-track:v1';
  var TRACKS = {
    commercial:  { key: 'commercial',  label: '상업·개발', icon: '🏢', color: '#b45309' },
    residential: { key: 'residential', label: '주거·소액', icon: '🏠', color: '#0f766e' }
  };
  function getTrack() {
    try { var v = localStorage.getItem(TRACK_KEY); if (TRACKS[v]) return v; } catch (e) { /* noop */ }
    var st = window.naiMap && window.naiMap.state;
    return (st && st.filters && TRACKS[st.filters.track]) ? st.filters.track : 'commercial';
  }
  function setTrack(t) {
    if (!TRACKS[t]) return;
    try { localStorage.setItem(TRACK_KEY, t); } catch (e) { /* noop */ }
    if (window.naiMap && window.naiMap.setAuctionTrack) {
      window.naiMap.setAuctionTrack(t);
    } else {
      var st = window.naiMap && window.naiMap.state;
      if (st && st.filters) st.filters.track = t;
    }
    paintTrack();
  }

  /** app.js 밖에서도 같은 기준을 쓸 수 있게 노출합니다. (app.js 의 auctionTrack() 과 동일 규칙) */
  function trackOf(a) {
    if (!a) return '';
    if (window.naiMap && window.naiMap.auctionTrack) {
      try { return window.naiMap.auctionTrack(a); } catch (e) { /* noop */ }
    }
    var t = String(a.track || '').toLowerCase();
    if (t === 'residential' || t === '주거' || t === '주거·소액') return 'residential';
    if (t === 'commercial' || t === '상업' || t === '상업·개발') return 'commercial';
    var hay = [a.sub_type, a.name, a.scale_info, a.status, a.notes].join(' ');
    (a.facts || []).forEach(function (f) { if (/용도|경매구분/.test(String(f.label || ''))) hay += ' ' + f.value; });
    if (/주거용건물|아파트|오피스텔|다세대|연립|단독주택|다가구|빌라|원룸|주상복합|주택/.test(hay)) return 'residential';
    return 'commercial';
  }

  /** 집계 — state.assets 전체에서 경·공매 트랙별 건수 */
  function trackCounts() {
    var st = window.naiMap && window.naiMap.state;
    var c = { commercial: 0, residential: 0 };
    if (!st || !st.assets) return c;
    st.assets.forEach(function (a) {
      if (!isAuction(a)) return;
      var t = trackOf(a);
      if (c[t] !== undefined) c[t]++;
    });
    return c;
  }
  function isAuction(a) {
    if (window.naiMap && window.naiMap.isAuction) {
      try { return !!window.naiMap.isAuction(a); } catch (e) { /* noop */ }
    }
    if (!a) return false;
    if (a.deal_type === 'auction') return true;
    if (/^auc-/i.test(String(a.id || ''))) return true;
    if (a.status_group === '경·공매') return true;
    return (a.facts || []).some(function (f) { return String(f.label || '') === '경매구분'; });
  }

  function trackToggleHTML() {
    var cur = getTrack();
    var c = trackCounts();
    var seg = Object.keys(TRACKS).map(function (k) {
      var T = TRACKS[k];
      var on = cur === k;
      return '<button type="button" class="ar-seg' + (on ? ' is-on' : '') + '" data-ar-track="' + k + '" ' +
        'style="--seg-color:' + T.color + '" aria-pressed="' + on + '">' +
        '<span class="ar-seg-i">' + T.icon + '</span>' +
        '<span class="ar-seg-l">' + T.label + '</span>' +
        '<span class="ar-seg-c">' + (c[k] || 0) + '</span></button>';
    }).join('');
    return '<div class="ar-track" role="group" aria-label="경·공매 구분">' +
      '<span class="ar-track-h">경·공매 구분</span>' +
      '<div class="ar-seg-row">' + seg + '</div>' +
      '<span class="ar-track-note">주거·소액에는 주거용 건물과 감정가 ' +
      (CFG.AUCTION_RESI_MAX_EOK || 5) + '억원 미만 소액 물건이 들어갑니다.</span>' +
      '</div>';
  }

  function paintTrack() {
    var host = $('#arTrackHost');
    if (!host) {
      host = ensureTrackHost();
      if (!host) return;
    }
    /* 트랙·건수가 그대로면 다시 그리지 않습니다. (1.2초 폴링마다 innerHTML 을 통째로 교체하면
       버튼이 새 노드로 갈리면서 누르던 클릭이 빗나가고 DOM 변경도 계속 반복됩니다 — 2026-11-29) */
    var cur = getTrack();
    var c = trackCounts();
    var sig = cur + '|' + (c.commercial || 0) + '|' + (c.residential || 0);
    if (host.querySelector('.ar-track') && host.getAttribute('data-ar-sig') === sig) return;
    host.innerHTML = trackToggleHTML();
    host.setAttribute('data-ar-cur', cur);
    host.setAttribute('data-ar-sig', sig);
  }

  /** 2026-12-20 개편 — 상업·개발 / 주거·소액 트랙 토글은 폐지했습니다.
      혹시 남아 있는 토글 호스트가 있으면 제거하고 새로 만들지 않습니다. */
  function ensureTrackHost() {
    var host = $('#arTrackHost');
    if (host && host.parentNode) host.parentNode.removeChild(host);
    return null;
  }

  function bindTrack() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ar-track]');
      if (!b) return;
      e.preventDefault();
      var t = b.getAttribute('data-ar-track');
      var st = window.naiMap && window.naiMap.state;
      /* 주거·소액을 고르면 경·공매 목록으로 바로 전환합니다. */
      if (t === 'residential' && st && st.filters && st.filters.dealType !== 'auction') {
        if (window.naiMap.setDealType) window.naiMap.setDealType('auction');
        else st.filters.dealType = 'auction';
      }
      setTrack(t);
      if (window.naiMap && window.naiMap.refreshFilters) {
        try { window.naiMap.refreshFilters(); } catch (e2) { /* noop */ }
      }
    }, true);
  }

  /* ══════════════════════════════════════════════════════════════════════
     3. 물건의 권리 데이터 읽기
     ══════════════════════════════════════════════════════════════════════ */
  function factOf(a, name) {
    var v = '';
    (a && a.facts || []).forEach(function (f) {
      if (!v && String(f.label || '').indexOf(name) === 0) v = String(f.value || '');
    });
    return v;
  }
  function rightsOf(a) {
    var r = (a && a.rights) || {};
    var out = {
      tenant_cnt: r.tenant_cnt !== undefined && r.tenant_cnt !== '' ? n0(r.tenant_cnt) : n0(factOf(a, '임차인 수')),
      deposit_sum: n0(r.deposit_sum || factOf(a, '보증금 합계')),
      senior_deposit_sum: n0(r.senior_deposit_sum || factOf(a, '선순위 보증금')),
      inherit_risk: r.inherit_risk || factOf(a, '인수위험'),
      special_terms: r.special_terms || factOf(a, '특수조건') || factOf(a, '비고'),
      hug_priority: r.hug_priority || factOf(a, 'HUG'),
      tenant_names: r.tenant_names || []
    };
    return out;
  }
  /** 금액 문자열 → 원 단위. "63.5억원", "8억 5,000만원", "120,000,000원" 모두 처리 */
  function parseWon(t) {
    var s = String(t == null ? '' : t);
    var won = 0, hit = false;
    var me = s.match(/([\d,]+(?:\.\d+)?)\s*억/);
    if (me) { won += Number(me[1].replace(/,/g, '')) * 1e8; hit = true; }
    var mm = s.match(/([\d,]+(?:\.\d+)?)\s*만\s*원/);
    if (mm) { won += Number(mm[1].replace(/,/g, '')) * 1e4; hit = true; }
    if (!hit) {
      var mn = s.replace(/[^\d]/g, '');
      if (mn) { won = Number(mn); hit = true; }
    }
    return hit ? won : null;
  }
  function appraisalOf(a) {
    var v = parseWon(factOf(a, '감정가') || factOf(a, '감정평가액'));
    if (v !== null) return v;
    /* price_info 예: "최저 20.8억원 (감정 63.5억원 · 32%)" */
    var m = String(a.price_info || '').match(/감정\s*([\d.,]+)\s*억/);
    if (m) return Number(m[1].replace(/,/g, '')) * 1e8;
    return 0;
  }
  function minPriceOf(a) {
    var v = parseWon(factOf(a, '최저입찰가') || factOf(a, '최저매각가격'));
    if (v !== null) return v;
    var m = String(a.price_info || '').match(/최저\s*([\d.,]+)\s*억/);
    if (m) return Number(m[1].replace(/,/g, '')) * 1e8;
    return 0;
  }

  var TAX = {
    commercial: { key: 'commercial', label: '상업용 건물·업무용 (4.6%)', rate: 4.6 },
    resi1:      { key: 'resi1', label: '주거 1주택 (1.1%)', rate: 1.1 },
    resi2adj:   { key: 'resi2adj', label: '주거 2주택 · 조정대상지역 (8.4%)', rate: 8.4 },
    resi3adj:   { key: 'resi3adj', label: '주거 3주택↑ · 조정대상지역 (12.4%)', rate: 12.4 },
    resi2non:   { key: 'resi2non', label: '주거 2주택 · 비조정 (1.1%)', rate: 1.1 },
    resi3non:   { key: 'resi3non', label: '주거 3주택↑ · 비조정 (8.4%)', rate: 8.4 },
    corp:       { key: 'corp', label: '법인 취득 (주거 12.4% · 상업 4.6%)', rate: 12.4 },
    custom:     { key: 'custom', label: '직접입력', rate: 4.6 }
  };

  /* ══════════════════════════════════════════════════════════════════════
     4. 실투자금 계산기
     ══════════════════════════════════════════════════════════════════════ */
  function calcState(a) {
    var appr = appraisalOf(a), minp = minPriceOf(a);
    var key = THEME.state && THEME.state.assetId === a.id ? THEME.state.calc : null;
    if (key) return key;
    var rate = appr && minp ? Math.round((minp / appr) * 1000) / 10 : 100;
    return {
      assetId: a.id,
      mode: 'min',           // min | rate | manual
      bidRate: rate,         // %
      bidManual: minp,       // 원
      taxKey: 'commercial',
      taxRate: 4.6,
      senior: rightsOf(a).senior_deposit_sum || 0,
      eviction: 0,           // 명도비
      repair: 0,             // 수선비
      misc: 0,               // 등기·법무 등 부대비용
      ltv: 0,                // %
      ltvBase: 'bid',        // bid | appr
      rate: 4.5,             // 대출금리 %
      rent: 0,               // 월 임대료 (원)
      vacancy: 5,            // 공실·운영비 차감률 %
      months: 12
    };
  }

  function compute(c, appr) {
    var bid = c.mode === 'manual' ? n0(c.bidManual)
      : (c.mode === 'rate' ? appr * n0(c.bidRate) / 100 : Math.round(appr * n0(c.bidRate) / 100));
    if (c.mode === 'min') bid = appr * n0(c.bidRate) / 100;
    var tax = bid * n0(c.taxRate) / 100;
    var base = c.ltvBase === 'appr' ? appr : bid;
    var loan = Math.max(0, base * n0(c.ltv) / 100);
    var acquire = bid + tax + n0(c.eviction) + n0(c.repair) + n0(c.misc) + n0(c.senior);
    var equity = acquire - loan;
    var monthlyInt = loan * n0(c.rate) / 100 / 12;
    var annualRent = n0(c.rent) * 12;
    var netRent = annualRent * (1 - n0(c.vacancy) / 100);
    var capCost = acquire > 0 ? (annualRent / acquire) * 100 : 0;
    var capEquity = equity > 0 ? ((netRent - monthlyInt * 12) / equity) * 100 : 0;
    return {
      bid: bid, tax: tax, loan: loan, acquire: acquire, equity: equity,
      monthlyInt: monthlyInt, annualInt: monthlyInt * 12,
      annualRent: annualRent, netRent: netRent,
      capCost: capCost, capEquity: capEquity,
      discount: appr > 0 ? (1 - bid / appr) * 100 : 0
    };
  }

  function calcHTML(a) {
    var c = calcState(a);
    var appr = appraisalOf(a), minp = minPriceOf(a);
    var r = compute(c, appr);
    var taxOpts = Object.keys(TAX).map(function (k) {
      return '<option value="' + k + '"' + (c.taxKey === k ? ' selected' : '') + '>' + esc(TAX[k].label) + '</option>';
    }).join('');

    return '' +
      '<section class="detail-section ar-calc" id="arCalc">' +
      '<h4>💰 실투자금 계산기 <span class="ar-sub">입찰가·인수금·취득세·대출 반영</span></h4>' +
      '<div class="ar-grid2">' +
        '<label class="ar-f"><span>감정가</span><b id="arAppr">' + eok(appr) + '</b></label>' +
        '<label class="ar-f"><span>최저입찰가</span><b id="arMin">' + (minp ? eok(minp) : '-') + '</b></label>' +

        '<label class="ar-f"><span>입찰가 기준</span>' +
          '<select id="arMode">' +
            '<option value="min"' + (c.mode === 'min' ? ' selected' : '') + '>최저입찰가</option>' +
            '<option value="rate"' + (c.mode === 'rate' ? ' selected' : '') + '>감정가 × 낙찰가율</option>' +
            '<option value="manual"' + (c.mode === 'manual' ? ' selected' : '') + '>직접입력</option>' +
          '</select></label>' +
        '<label class="ar-f ar-when-rate" id="arFldRate"><span>낙찰가율(%)</span><input type="number" id="arBidRate" min="1" max="150" step="0.1" value="' + c.bidRate + '"></label>' +
        '<label class="ar-f ar-span2 ar-when-manual" id="arFldManual"><span>입찰가 직접입력(원)</span><input type="number" id="arBidManual" min="0" step="1000000" value="' + Math.round(c.bidManual) + '"></label>' +

        '<label class="ar-f ar-span2"><span>예상 취득세</span><select id="arTax">' + taxOpts + '</select></label>' +
        '<label class="ar-f"><span>세율(%)</span><input type="number" id="arTaxRate" min="0" max="30" step="0.1" value="' + c.taxRate + '"></label>' +
        '<label class="ar-f"><span>선순위 보증금 인수(원)</span><input type="number" id="arSenior" min="0" step="1000000" value="' + Math.round(c.senior) + '"></label>' +
        '<label class="ar-f"><span>명도비(원)</span><input type="number" id="arEvict" min="0" step="1000000" value="' + Math.round(c.eviction) + '"></label>' +
        '<label class="ar-f"><span>수선비(원)</span><input type="number" id="arRepair" min="0" step="1000000" value="' + Math.round(c.repair) + '"></label>' +
        '<label class="ar-f"><span>부대비용(등기·법무, 원)</span><input type="number" id="arMisc" min="0" step="100000" value="' + Math.round(c.misc) + '"></label>' +
        '<label class="ar-f"><span>LTV(%)</span><input type="number" id="arLtv" min="0" max="100" step="1" value="' + c.ltv + '"></label>' +
        '<label class="ar-f"><span>대출 기준</span><select id="arLtvBase">' +
          '<option value="bid"' + (c.ltvBase === 'bid' ? ' selected' : '') + '>낙찰가</option>' +
          '<option value="appr"' + (c.ltvBase === 'appr' ? ' selected' : '') + '>감정가</option></select></label>' +
        '<label class="ar-f"><span>대출금리(연 %)</span><input type="number" id="arRate" min="0" max="30" step="0.1" value="' + c.rate + '"></label>' +
        '<label class="ar-f"><span>월 임대료(원)</span><input type="number" id="arRent" min="0" step="100000" value="' + Math.round(c.rent) + '"></label>' +
        '<label class="ar-f"><span>공실·운영비 차감(%)</span><input type="number" id="arVac" min="0" max="50" step="1" value="' + c.vacancy + '"></label>' +
      '</div>' +

      '<div class="ar-kpis">' +
        '<div class="ar-kpi primary"><span>총 필요 자기자본 (실투자금)</span><b>' + eok(r.equity) + '</b></div>' +
        '<div class="ar-kpi"><span>총 취득원가</span><b>' + eok(r.acquire) + '</b></div>' +
        '<div class="ar-kpi"><span>낙찰가</span><b>' + eok(r.bid) + '</b><i>' + pct(r.discount, 1) + ' 할인</i></div>' +
        '<div class="ar-kpi"><span>취득세</span><b>' + manwon(r.tax) + '</b></div>' +
        '<div class="ar-kpi"><span>경락잔금대출</span><b>' + eok(r.loan) + '</b></div>' +
        '<div class="ar-kpi"><span>추정 월 이자</span><b>' + manwon(r.monthlyInt) + '</b><i>연 ' + manwon(r.annualInt) + '</i></div>' +
        '<div class="ar-kpi"><span>표면 임대수익률</span><b>' + (r.annualRent ? pct(r.capCost, 2) : '-') + '</b><i>총취득원가 기준</i></div>' +
        '<div class="ar-kpi"><span>레버리지 수익률</span><b>' + (r.equity > 0 && r.annualRent ? pct(r.capEquity, 2) : '-') + '</b><i>자기자본 기준·이자 차감</i></div>' +
      '</div>' +

      '<table class="ar-tb">' +
        '<tr><th>낙찰가</th><td>' + manwon(r.bid) + '</td><th>취득세</th><td>' + manwon(r.tax) + '</td></tr>' +
        '<tr><th>선순위 보증금 인수</th><td>' + manwon(c.senior) + '</td><th>명도비</th><td>' + manwon(c.eviction) + '</td></tr>' +
        '<tr><th>수선비</th><td>' + manwon(c.repair) + '</td><th>부대비용</th><td>' + manwon(c.misc) + '</td></tr>' +
        '<tr class="sum"><th>총 취득원가</th><td>' + manwon(r.acquire) + '</td><th>− 대출</th><td>' + manwon(r.loan) + '</td></tr>' +
        '<tr class="sum"><th>총 필요 자기자본</th><td colspan="3"><b>' + manwon(r.equity) + '</b> (' + eok(r.equity) + ')</td></tr>' +
      '</table>' +
      '<p class="ar-note">취득세율은 지방세법 기준 참고값입니다(상업용 4.6% = 취득세 4% + 지방교육세 0.4% + 농특세 0.2%). 주거용은 주택 수·조정대상지역·법인 여부에 따라 달라지며, 2026년 이후 개정으로 실제 고지액이 다를 수 있습니다. 보증금 인수액은 임차인 대항력 요건 충족 여부에 따라 달라지므로 권리분석 결과와 함께 확인하세요.</p>' +
      '<p class="ar-disc">' + esc(DISCLAIM) + '</p>' +
      '</section>';
  }

  function bindCalc(a) {
    var box = $('#arCalc');
    if (!box) return;
    var c = calcState(a);
    var appr = appraisalOf(a);
    function sync() {
      THEME.state = { assetId: a.id, calc: c };
      var r = compute(c, appr);
      var h = box.querySelector('.ar-kpis');
      var t = box.querySelector('.ar-tb');
      if (h) {
        h.innerHTML =
          '<div class="ar-kpi primary"><span>총 필요 자기자본 (실투자금)</span><b>' + eok(r.equity) + '</b></div>' +
          '<div class="ar-kpi"><span>총 취득원가</span><b>' + eok(r.acquire) + '</b></div>' +
          '<div class="ar-kpi"><span>낙찰가</span><b>' + eok(r.bid) + '</b><i>' + pct(r.discount, 1) + ' 할인</i></div>' +
          '<div class="ar-kpi"><span>취득세</span><b>' + manwon(r.tax) + '</b></div>' +
          '<div class="ar-kpi"><span>경락잔금대출</span><b>' + eok(r.loan) + '</b></div>' +
          '<div class="ar-kpi"><span>추정 월 이자</span><b>' + manwon(r.monthlyInt) + '</b><i>연 ' + manwon(r.annualInt) + '</i></div>' +
          '<div class="ar-kpi"><span>표면 임대수익률</span><b>' + (r.annualRent ? pct(r.capCost, 2) : '-') + '</b><i>총취득원가 기준</i></div>' +
          '<div class="ar-kpi"><span>레버리지 수익률</span><b>' + (r.equity > 0 && r.annualRent ? pct(r.capEquity, 2) : '-') + '</b><i>자기자본 기준·이자 차감</i></div>';
      }
      if (t) {
        t.innerHTML =
          '<tr><th>낙찰가</th><td>' + manwon(r.bid) + '</td><th>취득세</th><td>' + manwon(r.tax) + '</td></tr>' +
          '<tr><th>선순위 보증금 인수</th><td>' + manwon(c.senior) + '</td><th>명도비</th><td>' + manwon(c.eviction) + '</td></tr>' +
          '<tr><th>수선비</th><td>' + manwon(c.repair) + '</td><th>부대비용</th><td>' + manwon(c.misc) + '</td></tr>' +
          '<tr class="sum"><th>총 취득원가</th><td>' + manwon(r.acquire) + '</td><th>− 대출</th><td>' + manwon(r.loan) + '</td></tr>' +
          '<tr class="sum"><th>총 필요 자기자본</th><td colspan="3"><b>' + manwon(r.equity) + '</b> (' + eok(r.equity) + ')</td></tr>';
      }
    }
    function on(id, key, fn) {
      var el = $('#' + id, box);
      if (!el) return;
      el.addEventListener('input', function () {
        var v = fn ? fn(el.value) : num(el.value);
        c[key] = (v === null || isNaN(v)) ? 0 : v;
        sync();
      });
      el.addEventListener('change', function () {
        var v = fn ? fn(el.value) : num(el.value);
        c[key] = (v === null || isNaN(v)) ? 0 : v;
        sync();
      });
    }
    on('arBidRate', 'bidRate');
    on('arBidManual', 'bidManual');
    on('arTaxRate', 'taxRate');
    on('arSenior', 'senior');
    on('arEvict', 'eviction');
    on('arRepair', 'repair');
    on('arMisc', 'misc');
    on('arLtv', 'ltv');
    on('arRate', 'rate');
    on('arRent', 'rent');
    on('arVac', 'vacancy');

    function applyMode() {
      var f1 = $('#arFldRate', box), f2 = $('#arFldManual', box);
      if (f1) f1.style.display = (c.mode === 'manual') ? 'none' : '';
      if (f2) f2.style.display = (c.mode === 'manual') ? '' : 'none';
    }
    var mode = $('#arMode', box);
    if (mode) mode.addEventListener('change', function () { c.mode = mode.value; applyMode(); sync(); });
    applyMode();
    var tax = $('#arTax', box);
    if (tax) tax.addEventListener('change', function () {
      c.taxKey = tax.value;
      if (TAX[c.taxKey]) { c.taxRate = TAX[c.taxKey].rate; var el = $('#arTaxRate', box); if (el) el.value = c.taxRate; }
      sync();
    });
    var base = $('#arLtvBase', box);
    if (base) base.addEventListener('change', function () { c.ltvBase = base.value; sync(); });
    sync();
  }

  /* ══════════════════════════════════════════════════════════════════════
     5. AI 권리분석기
     ══════════════════════════════════════════════════════════════════════ */
  var AI = {
    assetId: null,
    text: '',       // 붙여넣은 명세서 원문 (마스킹 전)
    result: '',
    status: '',
    busy: false
  };

  function aiSystemPrompt() {
    return [
      '당신은 대한민국 법원경매 실무를 아는 상업용 부동산 투자 검토 보조입니다.',
      '제공된 물건 정보와 매각물건명세서·현황조사서 발췌만 근거로 삼고, 근거가 없는 내용은 "확인 필요"로 표시하세요.',
      '임차인 실명은 이미 마스킹되어 있으니 추측해서 이름을 만들지 마세요.',
      '출력은 한국어 마크다운으로, 다음 순서를 지키세요:',
      '1) 결론(3줄 이내) 2) 말소기준권리 3) 임차인 대항력·우선변제·배당 순위 4) 인수위험(보증금 인수액 추정)',
      '5) HUG 우선매수권·특수물건(지분·일괄매각·제시외 건물·법정지상권 등) 리스크 6) 입찰 전 확인 체크리스트',
      '표를 적극 사용하고, 각 항목에 근거(문서의 어느 부분인지)를 짧게 붙이세요.',
      '마지막 줄에 "초기 투자 검토용 개략 분석이며 등기부등본·법원 기록 원본 대조 필요"를 넣으세요.'
    ].join(' ');
  }

  function buildPrompt(a, rawText) {
    var r = rightsOf(a);
    var masked = maskPersonal(rawText || AI.text || '', { names: r.tenant_names || [] });
    var lines = [];
    lines.push('[물건]');
    lines.push('- 명칭: ' + String(a.name || ''));
    lines.push('- 소재지: ' + String(a.address || ''));
    lines.push('- 용도/구분: ' + [a.sub_type, factOf(a, '물건용도'), a.scale_info].filter(Boolean).join(' / '));
    lines.push('- 법원·사건번호: ' + [factOf(a, '사건번호') || factOf(a, '법원'), a.case_no].filter(Boolean).join(' '));
    lines.push('- 감정가: ' + eok(appraisalOf(a)) + ' / 최저입찰가: ' + eok(minPriceOf(a)));
    lines.push('- 유찰: ' + (factOf(a, '유찰횟수') || '-') + ' / 매각기일: ' + (factOf(a, '매각기일') || factOf(a, '입찰일') || a.maturity_schedule || '-'));
    lines.push('- 특수조건·비고: ' + (r.special_terms || a.notes || '-'));
    lines.push('');
    lines.push('[권리 요약 (앱 입력값)]');
    lines.push('- 임차인 수: ' + (r.tenant_cnt || '미확인'));
    lines.push('- 보증금 합계: ' + (r.deposit_sum ? manwon(r.deposit_sum) : '미확인'));
    lines.push('- 선순위 보증금(인수 추정): ' + (r.senior_deposit_sum ? manwon(r.senior_deposit_sum) : '미확인'));
    lines.push('- 인수위험 메모: ' + (r.inherit_risk || '-'));
    lines.push('- HUG 우선매수권: ' + (r.hug_priority || '해당 없음/미확인'));
    lines.push('');
    lines.push('[매각물건명세서·현황조사서 붙여넣기 — 개인정보 마스킹 완료]');
    lines.push(masked.text ? masked.text.slice(0, 6000) : '(붙여넣은 내용 없음 — 위 정보만으로 개략 분석)');
    lines.push('');
    lines.push('[요청] 위 물건의 입찰 전 권리분석을 위 형식으로 정리해 주세요.');
    return lines.join('\n');
  }

  function token() { try { return localStorage.getItem((CFG.STORAGE_PREFIX || 'nai-map') + ':token:v1') || ''; } catch (e) { return ''; } }

  function askServer(prompt) {
    var url = String(CFG.SYNC_URL || '').trim();
    if (!url) return Promise.resolve({ ok: false, code: 'no_server', message: 'SYNC_URL 없음' });
    var t = token();
    if (!t) return Promise.resolve({ ok: false, code: 'no_token', message: '접속 세션 없음' });
    var opt = {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'ai_analyze', token: t, prompt: prompt, provider: 'auto',
        mode: 'rights', system: aiSystemPrompt(), scope: 'rights', asset_id: AI.assetId || ''
      })
    };
    if (window.AbortController) {
      AI.abort = new AbortController();
      opt.signal = AI.abort.signal;
    }
    return fetch(url, opt).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      j = j || { ok: false, code: 'bad_response', message: '빈 응답' };
      /* 서버가 실패를 {error: 'unknown_action'} 형태로 돌려주는 경우(구 AiProxy 미배포)를
         '알 수 없는 오류' 대신 그대로 보여 줍니다 — ai_inline.js 와 같은 규칙 (2026-11-29) */
      if (!j.ok && !j.code && j.error) j.code = String(j.error);
      return j;
    }).catch(function (e) {
      return { ok: false, code: 'network', message: '서버에 닿지 못했습니다 — ' + (e && e.message ? e.message : 'network') };
    });
  }

  function mdToHtml(src) {
    var t = String(src || '').replace(/\r\n/g, '\n');
    var out = [];
    var lines = t.split('\n');
    var i = 0;
    function inline(s) {
      return esc(s)
        .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');
    }
    while (i < lines.length) {
      var ln = lines[i];
      if (/^\s*\|/.test(ln) && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] || '')) {
        var head = ln.split('|').map(function (x) { return x.trim(); }).filter(function (x, idx, arr) { return !(x === '' && (idx === 0 || idx === arr.length - 1)); });
        i += 2;
        var body = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) {
          var cells = lines[i].split('|').map(function (x) { return x.trim(); });
          if (cells[0] === '') cells.shift();
          if (cells[cells.length - 1] === '') cells.pop();
          body.push(cells);
          i++;
        }
        out.push('<table class="ar-md-tb"><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          body.map(function (r2) { return '<tr>' + head.map(function (_, ci) { return '<td>' + inline(r2[ci] || '') + '</td>'; }).join('') + '</tr>'; }).join('') +
          '</tbody></table>');
        continue;
      }
      var h = ln.match(/^(#{1,4})\s+(.*)$/);
      if (h) { out.push('<h5 class="ar-md-h">' + inline(h[2]) + '</h5>'); i++; continue; }
      if (/^\s*[-*]\s+/.test(ln)) {
        var items = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          items.push('<li>' + inline(lines[i].replace(/^\s*[-*]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ul class="ar-md-ul">' + items.join('') + '</ul>');
        continue;
      }
      if (/^\s*\d+[.)]\s+/.test(ln)) {
        var oitems = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
          oitems.push('<li>' + inline(lines[i].replace(/^\s*\d+[.)]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ol class="ar-md-ol">' + oitems.join('') + '</ol>');
        continue;
      }
      if (!ln.trim()) { i++; continue; }
      out.push('<p>' + inline(ln) + '</p>');
      i++;
    }
    return out.join('');
  }

  function aiHTML(a) {
    var r = rightsOf(a);
    return '' +
      '<section class="detail-section ar-ai" id="arAi">' +
      '<h4>🧠 AI 권리분석기 <span class="ar-sub">말소기준권리 · 대항력 · 인수위험 · HUG</span></h4>' +
      '<div class="ar-rights">' +
        '<div class="ar-rt"><span>임차인</span><b>' + (r.tenant_cnt ? r.tenant_cnt + '명' : '미확인') + '</b></div>' +
        '<div class="ar-rt"><span>보증금 합계</span><b>' + (r.deposit_sum ? manwon(r.deposit_sum) : '미확인') + '</b></div>' +
        '<div class="ar-rt"><span>선순위 인수 추정</span><b>' + (r.senior_deposit_sum ? manwon(r.senior_deposit_sum) : '-') + '</b></div>' +
        '<div class="ar-rt"><span>HUG 우선매수권</span><b>' + esc(r.hug_priority || '-') + '</b></div>' +
      '</div>' +
      '<label class="ar-f ar-block"><span>매각물건명세서 · 현황조사서 텍스트 붙여넣기 (임차인 실명·주민번호는 자동 마스킹)</span>' +
        '<textarea id="arAiText" rows="5" placeholder="법원경매정보 상세 → 매각물건명세서/현황조사서 내용을 그대로 붙여넣으세요. 예) 점유인 / 임차인 / 보증금 / 전입일자 …"></textarea></label>' +
      '<div class="ar-ai-actions">' +
        '<button type="button" class="ar-btn primary" id="arAiRun">🧠 AI 권리분석</button>' +
        '<button type="button" class="ar-btn" id="arAiCopy">📋 프롬프트 복사</button>' +
        '<button type="button" class="ar-btn" id="arAiGemini">Gemini ↗</button>' +
        '<button type="button" class="ar-btn" id="arAiClaude">Claude ↗</button>' +
        '<span class="ar-ai-status" id="arAiStatus"></span>' +
      '</div>' +
      '<div class="ar-ai-out hidden" id="arAiOut"></div>' +
      '<p class="ar-note">서버 AI(AiProxy.gs)에 키가 없거나 오프라인이면 프롬프트 복사 폴백으로 전환합니다. 붙여넣은 원문은 화면에만 남고 저장하지 않습니다.</p>' +
      '<p class="ar-disc">' + esc(DISCLAIM) + '</p>' +
      '</section>';
  }

  function aiStatusLabel(msg, isErr) {
    var el = $('#arAiStatus');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'ar-ai-status' + (isErr ? ' err' : '');
  }
  function aiRender(text) {
    var out = $('#arAiOut');
    if (!out) return;
    out.classList.remove('hidden');
    out.innerHTML = mdToHtml(text) + '<p class="ar-disc">' + esc(DISCLAIM) + '</p>';
  }

  function bindAi(a) {
    var box = $('#arAi');
    if (!box) return;
    AI.assetId = a.id;
    var ta = $('#arAiText', box);
    if (ta) {
      ta.value = AI.assetId === a.id ? AI.text : '';
      ta.addEventListener('input', function () { AI.text = ta.value; });
    }
    if (AI.result) aiRender(AI.result);

    var run = $('#arAiRun', box);
    if (run) run.addEventListener('click', function () {
      if (AI.busy) return;
      var src = ta ? ta.value : '';
      AI.text = src;
      var prompt = buildPrompt(a, src);
      AI.result = '';
      aiStatusLabel('분석 중…');
      AI.busy = true;
      run.disabled = true;
      askServer(prompt).then(function (j) {
        AI.busy = false;
        run.disabled = false;
        if (j && j.ok && j.text) {
          AI.result = j.text;
          aiRender(j.text);
          aiStatusLabel((j.provider ? j.provider + ' · ' : '') + '분석 완료');
          return;
        }
        var reason = (j && (j.message || j.code)) || '알 수 없는 오류';
        aiStatusLabel('서버 AI 사용 불가(' + reason + ') — 프롬프트 복사 폴백', true);
        copyText(prompt).then(function (ok) {
          toast(ok ? 'AI 권리분석 프롬프트를 복사했습니다. Gemini·Claude·피클 창에 붙여넣으세요.' : '복사에 실패했습니다. [프롬프트 복사]를 눌러 주세요.', !ok);
        });
        aiRender('## 서버 AI 연결 안 됨\n' +
          '**사유**: ' + reason + '\n\n' +
          '아래 순서로 이어서 진행하세요.\n' +
          '1. [프롬프트 복사] → Gemini·Claude·피클 대화창에 붙여넣기\n' +
          '2. Apps Script 에 `AiProxy.gs`(ai_analyze) 가 배포돼 있는지, 스크립트 속성에 `GEMINI_API_KEY` 가 있는지 확인 후 새 버전 배포\n' +
          '3. 앱을 새로고침하면 이 화면에서 바로 분석됩니다.\n\n' +
          '### 이번 요청의 프롬프트 요약\n- 물건: ' + String(a.name || '') + '\n- 감정가: ' + eok(appraisalOf(a)) + ' / 최저입찰가: ' + eok(minPriceOf(a)) + '\n- 붙여넣은 명세서: ' + (src ? '있음(' + src.length + '자)' : '없음'));
      });
    });

    var cp = $('#arAiCopy', box);
    if (cp) cp.addEventListener('click', function () {
      var prompt = buildPrompt(a, ta ? ta.value : '');
      copyText(prompt).then(function (ok) {
        toast(ok ? '프롬프트를 복사했습니다(개인정보 마스킹 포함).' : '복사 실패 — 직접 선택해 복사해 주세요.', !ok);
        aiStatusLabel(ok ? '프롬프트 복사됨' : '복사 실패', !ok);
      });
    });
    var g = $('#arAiGemini', box);
    if (g) g.addEventListener('click', function () {
      copyText(buildPrompt(a, ta ? ta.value : ''));
      window.open('https://gemini.google.com/app', '_blank', 'noopener');
    });
    var c2 = $('#arAiClaude', box);
    if (c2) c2.addEventListener('click', function () {
      copyText(buildPrompt(a, ta ? ta.value : ''));
      window.open('https://claude.ai/new', '_blank', 'noopener');
    });
  }

  /* ══════════════════════════════════════════════════════════════════════
     6. 상세 패널에 붙이기
     ══════════════════════════════════════════════════════════════════════ */
  var THEME = { state: null };

  function selectedAsset() {
    var st = window.naiMap && window.naiMap.state;
    if (!st || !st.selectedId || !st.index) return null;
    return st.index[st.selectedId] || null;
  }

  function mountDetail() {
    var panel = $('#detailPanel');
    if (!panel || panel.classList.contains('hidden')) return;
    var a = selectedAsset();
    if (!a || !isAuction(a)) return;
    /* 2026-12-20 — 경·공매 전용 권리분석기(auction_analyzer.js)가 상세 탭을 대체합니다.
       새 호스트가 있으면 기존 계산기·AI 섹션은 붙이지 않습니다(계산식·마스킹·AI 프롬프트는 그대로 공유). */
    if (panel.querySelector('#aucAnalyzerHost')) return;
    if ($('#arCalc') && $('#arCalc').getAttribute('data-asset') === a.id) return;

    /* 경·공매 핵심 지표 섹션 뒤에 계산기, 그 뒤에 AI 분석기를 넣습니다. */
    var calc = document.createElement('div');
    calc.innerHTML = calcHTML(a);
    var calcEl = calc.firstChild;
    calcEl.setAttribute('data-asset', a.id);
    var ai = document.createElement('div');
    ai.innerHTML = aiHTML(a);
    var aiEl = ai.firstChild;

    /* 2026-12-20 개편 — 계산기·AI 권리분석기는 상세 패널의 [⚖️ 권리분석] 탭 안에 붙입니다. */
    var host = panel.querySelector('#aucCalcAiHost');
    if (host) {
      host.innerHTML = '';
      host.appendChild(calcEl);
      host.appendChild(aiEl);
    } else {
      var anchor = panel.querySelector('.auc-block') || panel.querySelector('.detail-section');
      if (anchor && anchor.parentNode) {
        anchor.parentNode.insertBefore(calcEl, anchor.nextSibling);
        calcEl.parentNode.insertBefore(aiEl, calcEl.nextSibling);
      } else {
        panel.appendChild(calcEl);
        panel.appendChild(aiEl);
      }
    }
    if (THEME.state && THEME.state.assetId !== a.id) THEME.state = null;
    bindCalc(a);
    bindAi(a);
  }

  function onMutation() {
    ensureTrackHost();
    paintTrack();
    /* 상세 패널이 다시 그려지면 계산기·AI 섹션이 사라지므로 다시 붙입니다. */
    if ($('#detailPanel') && !$('#detailPanel').classList.contains('hidden')) mountDetail();
  }

  function start() {
    bindTrack();
    /* 지난번 선택(주거·소액)이 저장돼 있으면 앱 상태(state.filters.track)도 같이 맞춥니다.
       안 맞추면 토글에는 '주거·소액'이 켜져 있는데 목록은 상업·개발이 나오는 불일치가 생깁니다. */
    try {
      var saved = localStorage.getItem(TRACK_KEY);
      var cur = window.naiMap && window.naiMap.state && window.naiMap.state.filters;
      if (saved && TRACKS[saved] && cur && cur.track !== saved) setTrack(saved);
    } catch (e) { /* noop */ }
    ensureTrackHost();
    paintTrack();
    var obs = new MutationObserver(function () {
      if (onMutation._t) return;
      onMutation._t = setTimeout(function () { onMutation._t = 0; onMutation(); }, 60);
    });
    obs.observe(document.body, { childList: true, subtree: true });
    setInterval(function () {
      ensureTrackHost();
      if (!document.querySelector('#arTrackHost .ar-track')) paintTrack();
      if (window.naiMap && window.naiMap.state && window.naiMap.state.selectedId) mountDetail();
    }, 1200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  /* ── 외부(다른 모듈·검증 스크립트)에서 쓰는 인터페이스 ── */
  window.NAI_RIGHTS = {
    maskPersonal: maskPersonal,
    findNames: findNames,
    buildPrompt: buildPrompt,
    trackOf: trackOf,
    trackCounts: trackCounts,
    getTrack: getTrack,
    setTrack: setTrack,
    rightsOf: rightsOf,
    appraisalOf: appraisalOf,
    minPriceOf: minPriceOf,
    compute: function (a, over) {
      var c = Object.assign(calcState(a), over || {});
      return compute(c, appraisalOf(a));
    },
    calcState: calcState,
    mountDetail: mountDetail,
    DISCLAIM: DISCLAIM
  };
})();
