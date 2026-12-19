/* =========================================================================
   딜브릿지 — auction_adv.js  (경·공매 고도화 — 2026-12-20)
   -------------------------------------------------------------------------
   경매마당(madangs.com) 실무 화면(감정가·최저가·최저가율·유찰·보증금·기일·
   권리 태그·실거래 시세 비교)을 참고해, 이미 확보된 데이터만으로
   경·공매 물건 상세 패널에 아래 3개 카드를 붙입니다.

     ① 📉 유찰 · 최저가율 추이   — 유찰 횟수 · 최저가율 · 입찰보증금(참고) · 매각기일 강조
     ② 📊 주변 국토부 실거래 비교 — OAAB_RTMS 확정(신고)과 추정 매칭을 섞지 않고 분리
     ③ ⚖️ 권리분석 요약          — §RIGHTS(현황조사서·매각물건명세서) + facts, 없으면 '미확인'

   원칙
   - 값 등급을 지킵니다: 확정(수집 공고값) / 실측(계산) / 추정 / 미확인.
   - 데이터가 없는 항목은 임의로 만들지 않고 '미확인'으로 적습니다.
   - 개인정보(임차인 실명 등)는 원천에서 마스킹된 값만 쓰며 새로 만들지 않습니다.
   - 값 계산은 app.js 의 window.naiMap.auctionInfo(a) 와 같은 기준을 씁니다.
   ========================================================================= */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* 값 등급 배지 — 확정 / 실측 / 추정 / 미확인 */
  var G_FIX = '<em class="aa-g g-fix" title="수집된 공고·신고 값">확정</em>';
  var G_CAL = '<em class="aa-g g-cal" title="확정 값으로 계산">실측</em>';
  var G_EST = '<em class="aa-g g-est" title="법정 기준 등 가정으로 계산한 참고값">추정</em>';
  var G_NA = '<em class="aa-g g-na" title="확보된 데이터 없음">미확인</em>';

  /** 금액(억원) 표기 — 0.1억 미만은 만원 단위 */
  function eokFmt(v) {
    if (v === null || v === undefined || !isFinite(v)) return '-';
    if (Math.abs(v) < 0.1) return Math.round(v * 10000).toLocaleString('ko-KR') + '만원';
    var r = Math.round(v * 100) / 100;
    return r.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '억원';
  }
  function wonFmt(won) {
    var n = Number(won);
    if (!isFinite(n)) return '-';
    if (n === 0) return '0원';
    if (n >= 1e8) return eokFmt(n / 1e8);
    return Math.round(n / 1e4).toLocaleString('ko-KR') + '만원';
  }
  function pppFmt(v) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0) return '-';
    return Math.round(n).toLocaleString('ko-KR') + '만원/평';
  }
  function wonFromText(t) {
    var s = String(t == null ? '' : t);
    var won = 0, hit = false;
    var me = s.match(/([\d,]+(?:\.\d+)?)\s*억/);
    if (me) { won += Number(me[1].replace(/,/g, '')) * 1e8; hit = true; }
    var mm = s.match(/([\d,]+(?:\.\d+)?)\s*만\s*원/);
    if (mm) { won += Number(mm[1].replace(/,/g, '')) * 1e4; hit = true; }
    if (!hit) { var mn = s.replace(/[^\d]/g, ''); if (mn) { won = Number(mn); hit = true; } }
    return hit ? won : null;
  }
  function median(arr) {
    if (!arr || !arr.length) return null;
    var s = arr.slice().sort(function (x, y) { return x - y; });
    var m = Math.floor(s.length / 2);
    return (s.length % 2) ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  function numArr(list, key) {
    var out = [];
    (list || []).forEach(function (d) {
      var v = Number(d && d[key]);
      if (isFinite(v) && v > 0) out.push(v);
    });
    return out;
  }
  function cell(k, v, cls) {
    return '<div class="aa-cell' + (cls ? ' ' + cls : '') + '"><span class="aa-k">' + esc(k) + '</span><span class="aa-v">' + v + '</span></div>';
  }

  function infoOf(a) {
    if (window.naiMap && window.naiMap.auctionInfo) {
      try { return window.naiMap.auctionInfo(a); } catch (e) { /* noop */ }
    }
    return null;
  }
  function factOf(a, name) {
    var out = '';
    (a && a.facts || []).forEach(function (f) { if (!out && String(f.label || '') === name) out = String(f.value || ''); });
    return out;
  }
  function isAuction(a) {
    if (window.naiMap && window.naiMap.isAuction) { try { return !!window.naiMap.isAuction(a); } catch (e) { /* noop */ } }
    return false;
  }

  /* ── 면적(평) — scale_info 에서 읽습니다. 어느 면적 기준인지 함께 돌려줍니다. */
  function areaOf(a) {
    var s = String((a && a.scale_info) || '');
    var isLand = a && a.sector === 'land';
    var mB = s.match(/건물\s*([\d,.]+)\s*평/);
    var mL = s.match(/대지\s*([\d,.]+)\s*평/);
    if (isLand && mL) return { py: Number(mL[1].replace(/,/g, '')), basis: '대지면적' };
    if (mB) return { py: Number(mB[1].replace(/,/g, '')), basis: '건물면적' };
    if (mL) return { py: Number(mL[1].replace(/,/g, '')), basis: '대지면적' };
    var ms = s.match(/([\d,.]+)\s*㎡/g);
    if (ms && ms.length) {
      var tot = 0;
      ms.forEach(function (x) { tot += Number(String(x).replace(/[^\d.,]/g, '').replace(/,/g, '')); });
      if (tot > 0) return { py: Math.round((tot / 3.3058) * 10) / 10, basis: ms.length > 1 ? '표시면적 합' : '표시면적' };
    }
    var mP = s.match(/([\d,.]+)\s*평/);
    if (mP) return { py: Number(mP[1].replace(/,/g, '')), basis: '표시면적' };
    return null;
  }

  /* ══════════════════════════════════════════════════════════════════
     ① 📉 유찰 · 최저가율 추이
     ══════════════════════════════════════════════════════════════════ */
  function trendHTML(a, ai) {
    var isCourt = /법원/.test(String(ai.kind || '')) || String(a.sub_type || '') === '법원경매';
    var dateLabel = isCourt ? '매각기일' : '입찰일·방식';
    var h = '<section class="detail-section aa-block aa-trend" data-aa="trend">';
    h += '<h4>📉 유찰 · 최저가율 추이 <span class="aa-sub">최저가율 = 최저입찰가 ÷ 감정가</span></h4>';

    if (ai.appraisal !== null && ai.minBid !== null && ai.ratio !== null) {
      var w = Math.max(2, Math.min(100, ai.ratio));
      h += '<div class="aa-bars">' +
        '<div class="aa-bar-row"><span class="aa-bk">감정가</span><span class="aa-bt"><span class="aa-bf" style="width:100%"></span></span><span class="aa-bv">' + esc(eokFmt(ai.appraisal)) + ' · 100%</span></div>' +
        '<div class="aa-bar-row"><span class="aa-bk">현재 최저가</span><span class="aa-bt"><span class="aa-bf min" style="width:' + w + '%"></span></span><span class="aa-bv">' + esc(eokFmt(ai.minBid)) + ' · ' + ai.ratio + '%</span></div>' +
        '</div>';
    }

    h += '<div class="aa-grid">';
    h += cell('유찰 횟수', ai.failsN !== null ? esc(ai.failsN === 0 ? '신건 (0회)' : ai.failsN + '회') + ' ' + G_FIX : G_NA);
    h += cell('최저가율', ai.ratio !== null ? ai.ratio + '% ' + G_CAL : G_NA, 'ac');
    h += cell('감정가 대비 하락', ai.ratio !== null ? (Math.round((100 - ai.ratio) * 10) / 10) + '% ' + G_CAL : G_NA);
    h += cell('입찰보증금(참고)', ai.deposit !== null ? '≈ ' + esc(eokFmt(ai.deposit)) + ' ' + G_EST : G_NA);
    if (ai.bidD) {
      var ddTxt = ai.dday < 0 ? ('기일 경과 · D+' + Math.abs(ai.dday)) : (ai.dday === 0 ? 'D-DAY' : 'D-' + ai.dday);
      h += cell(dateLabel, esc(ai.bidDate) +
        ' <span class="aa-dd' + (ai.dday < 0 ? ' past' : (ai.dday <= 3 ? ' hot' : '')) + '">' + esc(ddTxt) + '</span> ' +
        (ai.bidSrc === 'index' ? G_FIX + ' <i class="aa-fsrc">법원경매정보 2026-12-08 수집</i>' : G_FIX));
    } else if (ai.bidDate) {
      h += cell(dateLabel, esc(ai.bidDate) + ' ' + G_FIX);
    } else {
      h += cell(dateLabel, G_NA);
    }
    if (isCourt) {
      h += cell('법원·사건번호', (ai.court || ai.caseNo)
        ? esc([ai.court, ai.caseNo].filter(Boolean).join(' ')) + (ai.itemNo ? ' · 물건' + esc(ai.itemNo) : '') + ' ' + G_FIX
        : G_NA);
    }
    h += '</div>';

    h += '<p class="aa-note">회차별 최저가 내역(기일 내역)은 수집분에 없어 <b>미확인</b>입니다 — 대법원 법원경매정보 사건 화면의 기일내역에서 확인하세요. ' +
      '유찰 시 최저매각가격은 법원이 정하는 비율(관행 20~30%)만큼 낮춰 새 기일을 정합니다(민사집행법 제119조). ' +
      '입찰보증금은 민사집행규칙 제63조(최저매각가격의 1/10) 기준으로 계산한 <b>추정</b> 참고값이며, 법원이 달리 정할 수 있습니다(재매각 등 20~30%).' +
      (isCourt ? '' : ' 온비드 공매의 보증금·입찰기간은 공고문을 확인하세요.') + '</p>';
    h += '</section>';
    return h;
  }

  /* ══════════════════════════════════════════════════════════════════
     ② 📊 주변 국토부 실거래 비교 (OAAB_RTMS)
     ══════════════════════════════════════════════════════════════════ */
  function dealCat(d) {
    if (d && d.dealCategory) return d.dealCategory;
    return (d && (d.type === '아파트전월세' || d.type === '오피스텔전월세')) ? 'rent' : 'sale';
  }
  var RTMS_ASOF = '';
  function rtmsAsOf() {
    if (RTMS_ASOF) return RTMS_ASOF;
    try { var s = window.OAAB_RTMS && window.OAAB_RTMS.summary ? window.OAAB_RTMS.summary() : null; RTMS_ASOF = (s && s.asOf) || ''; } catch (e) { RTMS_ASOF = ''; }
    return RTMS_ASOF;
  }
  function sidoNorm(s) {
    var t = String(s || '').trim();
    var M = {
      '서울특별시': '서울', '부산광역시': '부산', '대구광역시': '대구', '인천광역시': '인천', '광주광역시': '광주',
      '대전광역시': '대전', '울산광역시': '울산', '세종특별자치시': '세종', '경기도': '경기', '강원도': '강원',
      '강원특별자치도': '강원', '충청북도': '충북', '충청남도': '충남', '전라북도': '전북', '전북특별자치도': '전북',
      '전라남도': '전남', '경상북도': '경북', '경상남도': '경남', '제주도': '제주', '제주특별자치도': '제주'
    };
    return M[t] || t.replace(/(특별시|광역시|특별자치도|특별자치시|도)$/, '').slice(0, 2);
  }
  /** 주소 토큰 → '시도 시군구…|동' 키 (없으면 '') */
  function addrKey(tokens) {
    tokens = tokens || [];
    if (tokens.length < 3) return '';
    var sido = sidoNorm(tokens[0]);
    var gu = [], dong = '';
    for (var i = 1; i < tokens.length; i++) {
      var t = String(tokens[i] || '');
      if (!t) continue;
      if (/^\d/.test(t)) break;
      if (dong) break;
      if (/(동|가|읍|면|리)$/.test(t)) { dong = t; break; }
      if (/(시|군|구)$/.test(t)) { gu.push(t); continue; }
      break;
    }
    if (!dong || !gu.length) return '';
    return sido + ' ' + gu.join(' ') + '|' + dong;
  }
  function assetAddrKey(a) { return addrKey(String((a && a.address) || '').split(/\s+/)); }

  function rtmsTypeOf(a) {
    var hay = [a && a.name, factOf(a, '물건용도'), factOf(a, '용도'), a && a.sub_type].join(' ');
    if (/아파트/.test(hay)) return '아파트';
    if (/오피스텔/.test(hay)) return '오피스텔';
    if (/다세대|연립|빌라/.test(hay)) return '연립다세대';
    if (/공장|창고|물류/.test(hay)) return '공장창고';
    if (a && a.sector === 'land') return '';   /* 토지 실거래 수집분 없음 */
    return '상업업무용';
  }

  var RTMS_DONG_IDX = null;
  function rtmsDongIndex() {
    if (RTMS_DONG_IDX) return RTMS_DONG_IDX;
    var idx = {};
    var R = window.OAAB_RTMS;
    if (!R) return idx;
    function push(key, d) {
      if (!key) return;
      var v = Number(d && d.price), p = Number(d && d.ppp);
      if (!isFinite(v) || v <= 0) return;
      (idx[key] = idx[key] || []).push({ price: v, ppp: (isFinite(p) && p > 0) ? p : null, date: d.date || '', type: d.type || '' });
    }
    try {
      (R.deals({ dealCategory: 'sale' }) || []).forEach(function (d) {
        var k = addrKey(String(d.addr || '').split(/\s+/));
        if (k) push(k + '|' + (d.type || '상업업무용'), d);
      });
    } catch (e1) { /* noop */ }
    try {
      (R.unmatched({ dealCategory: 'sale' }) || []).forEach(function (d) {
        var k = addrKey(String(d.sgg || '').split(/\s+/));
        if (k) push(k + '|' + (d.type || '상업업무용'), { price: d.amt, ppp: (d.area && d.amt) ? (Number(d.amt) * 10000 / (Number(d.area) / 3.3058)) : null, date: d.date || '', type: d.type || '' });
        /* unmatched.area 는 ㎡ (면적) — 평당가(만원/평)는 억×10000 ÷ (㎡÷3.3058) 로 계산. 확정(신고) 거래입니다. */
      });
    } catch (e2) { /* noop */ }
    RTMS_DONG_IDX = idx;
    return idx;
  }

  function rtmsCompare(a, ai) {
    var R = window.OAAB_RTMS;
    if (!R) return { noLib: true };
    var all = (R.byAsset ? R.byAsset(a.id) : []) || [];
    var sales = all.filter(function (d) { return dealCat(d) === 'sale'; });
    var rents = all.length - sales.length;
    var approx = ((R.byAssetApprox ? R.byAssetApprox(a.id) : []) || []).filter(function (d) { return dealCat(d) === 'sale'; });
    var ar = areaOf(a);

    var st = null;
    if (sales.length) {
      var prices = numArr(sales, 'price'), ppps = numArr(sales, 'ppp'), pys = numArr(sales, 'py');
      var dates = sales.map(function (d) { return d.date; }).filter(Boolean).sort();
      st = {
        n: sales.length, from: dates[0] || '', to: dates[dates.length - 1] || '',
        pMin: prices.length ? Math.min.apply(null, prices) : null,
        pMax: prices.length ? Math.max.apply(null, prices) : null,
        pMed: median(prices), pppMed: median(ppps), pyMed: median(pys),
        compN: 0, compMed: null
      };
      if (ar && ar.py) {
        var comp = sales.filter(function (d) { var py = Number(d.py); return isFinite(py) && py > 0 && py / ar.py >= 0.7 && py / ar.py <= 1.3; });
        if (comp.length) {
          st.compN = comp.length;
          st.compMed = median(numArr(comp, 'price'));
        }
      }
    }
    var ratios = null;
    if (st && ai && ai.appraisal !== null && ai.minBid !== null && ar && ar.py) {
      var apprPpp = ai.appraisal * 10000 / ar.py;   /* 억 → 만원 / 평 */
      var minPpp = ai.minBid * 10000 / ar.py;
      ratios = { apprPpp: apprPpp, minPpp: minPpp, basis: '', apprPct: null, minPct: null };
      if (st.compN && st.compMed) {
        ratios.basis = '같은 면적대(±30%) 실거래 중앙값 대비';
        ratios.apprPct = Math.round(ai.appraisal / st.compMed * 1000) / 10;
        ratios.minPct = Math.round(ai.minBid / st.compMed * 1000) / 10;
        ratios.compN = st.compN; ratios.compMed = st.compMed;
      } else if (st.pppMed) {
        ratios.basis = '실거래 평당가 중앙값 대비';
        ratios.apprPct = Math.round(apprPpp / st.pppMed * 1000) / 10;
        ratios.minPct = Math.round(minPpp / st.pppMed * 1000) / 10;
        ratios.pppMed = st.pppMed;
      }
    }
    /* 인근(같은 법정동·같은 유형) 확정 실거래 참고 — 수집분 전체에서 집계 */
    var dong = null;
    var akey = assetAddrKey(a), atype = rtmsTypeOf(a);
    if (akey && atype) {
      var list = rtmsDongIndex()[akey + '|' + atype] || [];
      if (list.length >= 3) {
        var dp = [], dd = [], dppp = [];
        list.forEach(function (x) { dp.push(x.price); if (x.date) dd.push(x.date); if (x.ppp) dppp.push(x.ppp); });
        dd.sort();
        dong = { n: list.length, type: atype, from: dd[0] || '', to: dd[dd.length - 1] || '', pMed: median(dp), pppMed: median(dppp) };
        if (ar && ar.py && ai && ai.appraisal !== null && dong.pppMed) {
          dong.apprPct = Math.round((ai.appraisal * 10000 / ar.py) / dong.pppMed * 1000) / 10;
          dong.minPct = ai.minBid !== null ? Math.round((ai.minBid * 10000 / ar.py) / dong.pppMed * 1000) / 10 : null;
        }
      }
    }
    return { sales: sales, rents: rents, approx: approx, st: st, ratios: ratios, ar: ar, dong: dong };
  }

  function dealLi(d, approx) {
    var bits = [];
    bits.push('<span class="aa-d-date">' + esc(d.date || '-') + '</span>');
    if (d.type) bits.push('<span class="aa-d-type">' + esc(d.type) + '</span>');
    if (d.py) bits.push('<span class="aa-d-py">' + Number(d.py).toLocaleString('ko-KR') + '평</span>');
    if (d.price) bits.push('<b>' + esc(eokFmt(Number(d.price))) + '</b>');
    if (d.ppp) bits.push('<span class="aa-d-ppp">' + esc(pppFmt(Number(d.ppp))) + '</span>');
    if (d.floor) bits.push('<span class="aa-d-fl">' + esc(d.floor) + '층</span>');
    if (d.dealType) bits.push('<span class="aa-d-dt">' + esc(d.dealType) + '</span>');
    bits.push(approx ? '<em class="aa-g g-est" title="지번 마스킹 거래를 면적·연도로 대조한 추정 매칭">추정(면적·연도 대조)</em>'
      : '<em class="aa-g g-fix">확정(신고)</em>');
    return '<li class="' + (approx ? 'is-approx' : '') + '">' + bits.join(' ') + '</li>';
  }

  function rtmsHTML(a) {
    var ai = infoOf(a);
    var cmp = rtmsCompare(a, ai);
    var asOf = rtmsAsOf();
    var h = '<section class="detail-section aa-block aa-rtms" data-aa="rtms">';
    h += '<h4>📊 주변 국토부 실거래 비교 <span class="aa-sub">국토교통부 실거래 신고분' + (asOf ? ' · 기준일 ' + esc(asOf) : '') + '</span></h4>';
    if (cmp.noLib) {
      h += '<div class="aa-empty">국토부 실거래 데이터(OAAB_RTMS)를 불러오지 못했습니다 — <b>미확인</b></div></section>';
      return h;
    }
    var st = cmp.st, rt = cmp.ratios, ar = cmp.ar;

    /* ① 동일 지번(같은 주소) 확정 실거래 */
    if (st) {
      if (rt && rt.apprPct !== null) {
        h += '<div class="aa-ratios">' +
          '<div class="aa-ratio"><span>실거래 대비 감정가</span><b>' + rt.apprPct + '%</b><i>' + esc(rt.basis) + ' · 실측(계산)</i></div>' +
          '<div class="aa-ratio ac"><span>실거래 대비 최저입찰가</span><b>' + rt.minPct + '%</b><i>' + esc(rt.basis) + ' · 실측(계산)</i></div>' +
          '</div>';
      }
      h += '<div class="aa-grid">';
      h += cell('동일 지번 확정(신고)', esc(st.n + '건') + ' ' + G_FIX + ' <i class="aa-fsrc">' + esc((st.from ? st.from.slice(0, 7) : '?') + ' ~ ' + (st.to ? st.to.slice(0, 7) : '?')) + '</i>');
      h += cell('거래 가격대', st.pMin !== null ? esc(st.pMin === st.pMax ? eokFmt(st.pMin) : (eokFmt(st.pMin) + ' ~ ' + eokFmt(st.pMax))) + ' ' + G_FIX : G_NA);
      h += cell('가격 중앙값', st.pMed !== null ? esc(eokFmt(st.pMed)) + ' ' + G_CAL : G_NA);
      h += cell('평당가 중앙값', st.pppMed !== null ? esc(pppFmt(st.pppMed)) + ' ' + G_CAL : G_NA);
      if (st.compN) h += cell('같은 면적대(±30%)', esc(st.compN + '건 · 중앙값 ' + eokFmt(st.compMed)) + ' ' + G_CAL);
      if (ar && ar.py) h += cell('물건 면적(' + ar.basis + ')', esc(ar.py.toLocaleString('ko-KR') + '평') + ' ' + G_CAL);
      h += cell('감정가 평당가', (rt && rt.apprPpp) ? esc(pppFmt(rt.apprPpp)) + ' ' + G_CAL : G_NA);
      h += cell('최저가 평당가', (rt && rt.minPpp) ? esc(pppFmt(rt.minPpp)) + ' ' + G_CAL : G_NA);
      h += '</div>';

      var sorted = cmp.sales.slice().sort(function (x, y) { return String(y.date || '').localeCompare(String(x.date || '')); });
      h += '<ul class="aa-deals">' + sorted.slice(0, 5).map(function (d) { return dealLi(d, false); }).join('') + '</ul>';
      if (sorted.length > 5) h += '<div class="aa-more-line">최근 5건 표시 · 외 ' + (sorted.length - 5) + '건</div>';
      if (cmp.rents) h += '<div class="aa-more-line">전월세 신고 ' + cmp.rents + '건은 매매 시세 비교에서 제외했습니다.</div>';
    } else {
      h += '<div class="aa-empty">동일 지번 국토부 실거래 매칭 없음 — <b>미확인</b>' + (cmp.rents ? ' <span>(전월세 ' + cmp.rents + '건만 있음 · 매매 제외)</span>' : '') + '</div>';
    }

    /* ② 추정 매칭 — 확정과 섞지 않고 별도 */
    if (cmp.approx && cmp.approx.length) {
      h += '<div class="aa-apx-h">추정 매칭 <small>지번 마스킹 거래를 면적·연도로 대조 · 확정 통계에 합산하지 않음</small></div>';
      h += '<ul class="aa-deals">' + cmp.approx.slice(0, 4).map(function (d) { return dealLi(d, true); }).join('') + '</ul>';
    }

    /* ③ 인근(같은 법정동·같은 유형) 확정 실거래 참고 */
    if (cmp.dong) {
      var dg = cmp.dong;
      h += '<div class="aa-dong">' +
        '<div class="aa-dong-h">인근 참고 시세 — 같은 법정동·같은 유형(' + esc(dg.type) + ') ' + G_FIX + '</div>' +
        '<div class="aa-dong-b">' + esc(dg.n + '건') + ' · ' + esc((dg.from ? dg.from.slice(0, 7) : '?') + ' ~ ' + (dg.to ? dg.to.slice(0, 7) : '?')) +
        (dg.pppMed ? ' · 평당가 중앙값 <b>' + esc(pppFmt(dg.pppMed)) + '</b>' : '') +
        (dg.apprPct !== undefined && dg.apprPct !== null ? ' · 감정가 대비 <b>' + dg.apprPct + '%</b>' : '') +
        (dg.minPct !== undefined && dg.minPct !== null ? ' · 최저가 대비 <b>' + dg.minPct + '%</b>' : '') +
        ' <i>실측(계산)·참고</i></div></div>';
    }

    h += '<p class="aa-note">출처: 국토교통부 실거래가 공개시스템 신고분(OAAB_RTMS' + (asOf ? ' · 기준일 ' + esc(asOf) : '') + ' · 2026-06~12 수집분). ' +
      '<b>확정(신고)</b>은 지번이 완전히 일치하는 신고 거래, <b>추정</b>은 지번이 마스킹된 거래를 면적·연도로 대조한 것으로 확정이 아닙니다. ' +
      '같은 지번이라도 호실·층·면적·용도가 다른 거래가 섞일 수 있어 <b>평당가·참고 지표</b>로 해석하세요. ' +
      '인근 참고 시세는 같은 법정동·같은 유형의 OAAB_RTMS 수집분(모든 물건 매칭 거래 포함)에서 계산한 참고값입니다.</p>';
    h += '</section>';
    return h;
  }

  /* ══════════════════════════════════════════════════════════════════
     ③ ⚖️ 권리분석 요약
     ══════════════════════════════════════════════════════════════════ */
  function rightsData(a) {
    var r = (a && a.rights) || null;
    var out = {
      has: !!r, tenant_cnt: null, deposit_sum: null, senior_deposit_sum: null,
      inherit_risk: '', special_terms: '', hug_priority: '', malso_date: '',
      rights_source: '', tenants: [], myeongse: null
    };
    if (r) {
      if (r.tenant_cnt !== undefined && r.tenant_cnt !== null && r.tenant_cnt !== '') out.tenant_cnt = Number(r.tenant_cnt);
      if (r.deposit_sum !== undefined && r.deposit_sum !== null && r.deposit_sum !== '') out.deposit_sum = Number(r.deposit_sum);
      if (r.senior_deposit_sum !== undefined && r.senior_deposit_sum !== null && r.senior_deposit_sum !== '') out.senior_deposit_sum = Number(r.senior_deposit_sum);
      out.inherit_risk = String(r.inherit_risk || '');
      out.special_terms = String(r.special_terms || '');
      out.hug_priority = String(r.hug_priority || '');
      out.malso_date = String(r.malso_date || '');
      out.rights_source = String(r.rights_source || '');
      out.tenants = Array.isArray(r.tenants) ? r.tenants : [];
      if (r.myeongse_available !== undefined) out.myeongse = !!r.myeongse_available;
    }
    /* facts 폴백 — 권리요약이 없어도 수집된 임차인·특수조건 fact 는 표시 */
    if (!out.special_terms) { var st = factOf(a, '특수조건'); if (st) out.special_terms = st; }
    if (out.tenant_cnt === null) { var m = factOf(a, '임차인').match(/(\d+)\s*명/); if (m) out.tenant_cnt = Number(m[1]); }
    if (out.deposit_sum === null) { var d = wonFromText(factOf(a, '임차보증금')); if (d !== null) out.deposit_sum = d; }
    return out;
  }

  function hugCell(v) {
    if (!v || v === '미확인') return G_NA;
    if (/있음|우선매수/.test(v)) return esc(v) + ' ' + G_FIX;
    return esc(v) + ' ' + G_FIX;
  }

  function alertList(a) {
    try {
      if (window.naiMap && window.naiMap.auctionAlerts) return window.naiMap.auctionAlerts(a) || [];
    } catch (e) { /* noop */ }
    return [];
  }

  function wonAny(v) {
    if (v === null || v === undefined || v === '') return '-';
    var n = Number(String(v).replace(/[^0-9.]/g, ''));
    if (isFinite(n) && n > 0) return wonFmt(n);
    return esc(String(v));
  }

  function rightsHTML(a) {
    var r = rightsData(a);
    var isPublic = false;
    try { isPublic = !!(window.naiMap && window.naiMap.state && window.naiMap.state.role === 'external'); } catch (e) { /* noop */ }
    var alerts = alertList(a);
    var h = '<section class="detail-section aa-block aa-rights" data-aa="rights">';
    h += '<h4>⚖️ 권리분석 <span class="aa-sub">현황조사서 · 매각물건명세서 기반 · 인수 위험 우선 확인</span></h4>';
    /* 인수 위험·특수조건 배너 — 권리 요약이 있는데 경고가 없을 때만 '경고 없음', 데이터가 없으면 미확인으로 둡니다. */
    if (alerts.length) {
      h += '<div class="auc-alert-banner danger"><div class="auc-alert-h">⚠ 인수 위험·특수조건 경고 ' + alerts.length + '건</div>' +
        '<div class="auc-alert-chips">' + alerts.map(function (al) {
          return '<span class="auc-warn-chip ' + (al.cls === 'danger' ? 'danger' : 'warn') + '">' + esc(al.label) + '</span>';
        }).join('') + '</div>' +
        '<div class="auc-alert-note">인수 범위·대항력은 전입일·확정일자·말소기준권리와 함께 최종 판단해야 합니다. 아래 권리 요약과 등기부등본·매각물건명세서 원문을 비교하세요.</div></div>';
    } else if (r.has) {
      h += '<div class="auc-alert-banner ok">✓ 수집된 권리 요약 기준 인수 위험·특수조건 경고 없음 <span>— 말소기준권리·등기 권리·배당요구종기는 미수집이므로 원문 확인</span></div>';
    } else {
      h += '<div class="auc-alert-banner neutral">권리 요약(현황조사서·매각물건명세서) 미확인 — 아래 항목은 등기부등본·법원경매정보 원문으로 확인하세요.</div>';
    }
    h += '<div class="aa-grid">';
    h += cell('임차인 수', r.tenant_cnt !== null ? esc(r.tenant_cnt + '명') + ' ' + G_FIX : G_NA);
    h += cell('임차보증금 합계', r.deposit_sum !== null ? esc(wonFmt(r.deposit_sum)) + ' ' + G_FIX : G_NA);
    h += cell('선순위 인수 보증금', r.senior_deposit_sum !== null ? esc(wonFmt(r.senior_deposit_sum)) + ' ' + G_FIX : G_NA);
    h += cell('HUG 우선매수권', hugCell(r.hug_priority));
    h += cell('인수 위험', r.inherit_risk ? esc(r.inherit_risk) + ' ' + G_FIX : G_NA, 'aa-wide');
    h += cell('특수조건', r.special_terms ? esc(r.special_terms) + ' ' + G_FIX : (r.has ? '기재 없음 ' + G_FIX : G_NA), 'aa-wide');
    h += cell('말소기준권리', r.malso_date ? esc(r.malso_date) + ' ' + G_FIX : G_NA + ' <i class="aa-fsrc">미수집</i>');
    h += cell('등기 권리(근저당·가압류 등)', G_NA + ' <i class="aa-fsrc">미수집</i>');
    h += cell('배당요구종기', G_NA + ' <i class="aa-fsrc">미수집</i>');
    h += cell('매각물건명세서', r.myeongse === null ? G_NA : (r.myeongse ? '확보 ' + G_FIX : '미확보 ' + G_FIX));
    h += '</div>';

    if (r.tenants.length) {
      h += '<div class="aa-tlist-h">임차 내역 표 <span>현황조사서 기재 · 실명은 원천에서 마스킹됨 · 보증금 0은 미기재</span></div>' +
        '<div class="aa-tb-wrap"><table class="aa-tb"><thead><tr><th>#</th><th>구분</th><th>호·부분</th><th>용도</th><th>보증금</th><th>월세</th><th>전입일</th><th>확정일자</th></tr></thead><tbody>';
      r.tenants.slice(0, 12).forEach(function (t, i) {
        h += '<tr>' +
          '<td>' + esc(t.no || (i + 1)) + '</td>' +
          '<td>' + esc(t.party || t.kind || '-') + '</td>' +
          '<td>' + esc(t.part || '-') + '</td>' +
          '<td>' + esc(t.usage || '-') + '</td>' +
          '<td class="num">' + (t.deposit !== undefined && t.deposit !== null && t.deposit !== '' && Number(t.deposit) > 0 ? wonAny(t.deposit) : '-') + '</td>' +
          '<td class="num">' + (t.rent !== undefined && t.rent !== null && t.rent !== '' && Number(t.rent) > 0 ? wonAny(t.rent) : '-') + '</td>' +
          '<td>' + esc(t.move_in || '-') + '</td>' +
          '<td>' + esc(t.fixed_date || '-') + '</td>' +
        '</tr>';
      });
      h += '</tbody></table></div>';
      if (r.tenants.length > 12) h += '<div class="aa-more-line">상위 12명 표시 · 외 ' + (r.tenants.length - 12) + '명</div>';
    }

    if (r.has) {
      h += '<p class="aa-note">출처: ' + esc(r.rights_source || '현황조사서·매각물건명세서') + ' 수집분(2026-11-29~12-13). ' +
        '말소기준권리·등기 권리(근저당·가압류 등)·배당요구종기는 수집분에 없어 <b>미확인</b> — 등기부등본·법원경매정보 사건 화면에서 확인하세요. 초기 검토용 요약입니다.</p>';
    } else if (isPublic) {
      h += '<div class="aa-empty">공개(비회원) 화면에는 권리 요약이 제공되지 않습니다 — 말소기준권리·임차인·인수 범위 모두 <b>미확인</b>. 등기부등본·매각물건명세서 원문으로 확인하세요.</div>';
    } else {
      h += '<div class="aa-empty">권리 요약(현황조사서·매각물건명세서) 데이터가 없습니다 — 말소기준권리·임차인·인수 범위 모두 <b>미확인</b>. 등기부등본·매각물건명세서 원문으로 확인하세요.</div>';
    }
    h += '</section>';
    return h;
  }

  /* ══════════════════════════════════════════════════════════════════
     4. 상세 패널에 붙이기
     ══════════════════════════════════════════════════════════════════ */
  function selectedAsset() {
    var st = window.naiMap && window.naiMap.state;
    if (!st || !st.selectedId || !st.index) return null;
    return st.index[st.selectedId] || null;
  }

  function fillRtms(assetId) {
    var panel = $('#detailPanel');
    if (!panel) return;
    var goodsHost = $('#aucAdvGoodsHost', panel);
    if (!goodsHost || goodsHost.getAttribute('data-asset') !== assetId) return;
    var slot = goodsHost.querySelector('[data-aa-rtms-slot]');
    if (!slot) return;
    var st = window.naiMap && window.naiMap.state;
    var a = st && st.index ? st.index[assetId] : null;
    if (!a) return;
    try { slot.innerHTML = rtmsHTML(a); } catch (e) {
      slot.innerHTML = '<section class="detail-section aa-block aa-rtms"><h4>📊 주변 국토부 실거래 비교</h4><div class="aa-empty">시세 비교를 그리지 못했습니다 — <b>미확인</b></div></section>';
    }
  }

  function mount() {
    var panel = $('#detailPanel');
    if (!panel || panel.classList.contains('hidden')) return;
    var a = selectedAsset();
    if (!a || !isAuction(a)) return;
    var ai = infoOf(a);
    if (!ai) return;

    /* 2026-12-20 개편 — 상세 패널이 [📋 물건·시세] / [⚖️ 권리분석] 전용 탭으로 나뉘어
       시세 카드는 goods 탭, 권리 카드는 rights 탭 호스트에 각각 채웁니다. */
    var goodsHost = $('#aucAdvGoodsHost', panel);
    var rightsHost = $('#aucRightsHost', panel);
    if (goodsHost && goodsHost.getAttribute('data-filled') !== a.id) {
      goodsHost.setAttribute('data-filled', a.id);
      goodsHost.innerHTML = trendHTML(a, ai) + '<div class="aa-rtms-slot" data-aa-rtms-slot="1">' + rtmsHTML(a) + '</div>';
      var R = window.OAAB_RTMS;
      if (R && R.ready) {
        Promise.resolve().then(function () { return R.ready(); }).then(function () { fillRtms(a.id); }).catch(function () { fillRtms(a.id); });
      }
    }
    if (rightsHost && rightsHost.getAttribute('data-filled') !== a.id) {
      rightsHost.setAttribute('data-filled', a.id);
      rightsHost.innerHTML = rightsHTML(a);
    }
    /* 호스트가 없는 예전 상세(호환) — 기존 방식으로 붙입니다. */
    if (goodsHost || rightsHost) return;
    var old = $('#aucAdv', panel);
    if (old && old.getAttribute('data-asset') === a.id) return;
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var host = document.createElement('div');
    host.id = 'aucAdv';
    host.className = 'auc-adv';
    host.setAttribute('data-asset', a.id);
    host.innerHTML = trendHTML(a, ai) + '<div class="aa-rtms-slot" data-aa-rtms-slot="1">' + rtmsHTML(a) + '</div>' + rightsHTML(a);
    var anchor = panel.querySelector('.auc-block') || panel.querySelector('.detail-section');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(host, anchor.nextSibling);
    else panel.appendChild(host);
  }

  function start() {
    var t = 0;
    function schedule() {
      if (t) return;
      t = setTimeout(function () { t = 0; try { mount(); } catch (e) { /* noop */ } }, 80);
    }
    try {
      var obs = new MutationObserver(schedule);
      obs.observe(document.body, { childList: true, subtree: true });
    } catch (e) { /* noop */ }
    setInterval(function () { try { mount(); } catch (e2) { /* noop */ } }, 1500);
    schedule();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  window.NAI_AUC_ADV = {
    version: '20261220a',
    mount: mount,
    trendHTML: trendHTML,
    rtmsHTML: rtmsHTML,
    rightsHTML: rightsHTML,
    rightsData: rightsData,
    alerts: alertList,
    rtmsCompare: rtmsCompare,
    areaOf: areaOf
  };
})();
