/* =========================================================================
   딜브릿지 — match.js  (🤖 AI 매물 매칭, 2026-11-24)
   -------------------------------------------------------------------------
   · API 키 없이 브라우저 안에서만 도는 클라이언트 내장 자연어 조건 파서
     "용인 15,000평 임차 물류센터" / "GBD 3,000평 사옥 매입" / "부산 호텔 컨버전"
   · 지역·권역 · 섹터 · 거래유형(매각·임차·개발·경공매) · 면적(평) · 가격(억) ·
     온도(상온·냉동·냉장·신선) 를 뽑아 전체 DB(2,429건)를 부합도 순으로 정렬
   · 결과 → 지도·상세 / 밸류에이션 / TR 임차의뢰 로 바로 연결
   · 하단에 ✨ AI 심층분석(Pickle) + Gemini·Claude 보조 CTA (ai.js)
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var S = { built: false, q: '', parsed: null, results: [], shown: 0, page: 20, ranAt: 0, loose: false, total: 0 };
  /* ✨ 피클 진입 URL은 ai.js 가 config.js 의 PICKLE_MODE 로 결정합니다(초대 링크는 쓰지 않음, 2026-11-28) */
  var PICKLE_URL = (window.NAI_AI && window.NAI_AI.pickleUrl) ? window.NAI_AI.pickleUrl()
    : (CFG.PICKLE_DEFAULT_URL || 'https://pickle.com');

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function assets() {
    var st = window.naiMap && window.naiMap.state;
    return (st && st.assets) ? st.assets : [];
  }
  function toast(msg, err) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast' + (err ? ' err' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.add('hidden'); }, 3000);
  }
  function nfmt(v) { return (v == null || !isFinite(v)) ? '' : Number(v).toLocaleString('ko-KR'); }
  function sectorMeta(k) {
    var SECT = CFG.SECTORS || {};
    return SECT[k] || { label: k, color: '#64748b' };
  }

  /* ───────────────────────── 사전 ───────────────────────── */

  var SECTOR_RULES = [
    { k: 'golf', re: /골프장|골프|컨트리\s*클럽|그린피|(^|\s)CC(\s|$)|(^|\s)GC(\s|$)/i, label: '골프장' },
    { k: 'kic', re: /지식\s*산업\s*센[터타]/, label: '지식산업센터' },
    { k: 'datacenter', re: /데이터\s*센터|데이타\s*센터|전산\s*센터|IDC|엣지\s*DC|서버\s*센터|(^|\s)DC(\s|$)/i, label: '데이터센터' },
    { k: 'hotel', re: /호텔|리조트|숙박|객실|모텔|호스텔|호텔\s*컨버전|컨버전\s*호텔/, label: '호텔' },
    { k: 'logistics', re: /물류|창고|냉동|냉장|저온|풀필먼트|3\s*PL|허브\s*센터|라스트\s*마일|배송\s*센터|택배|상온\s*센터|신선\s*센터/, label: '물류센터' },
    { k: 'office', re: /오피스|사옥|빌딩|타워|업무\s*시설|사무실|오피스\s*빌딩|메디컬/, label: '오피스' },
    { k: 'retail', re: /리테일|백화점|아울렛|쇼핑몰|상가|마트|근린|판매\s*시설/, label: '리테일' },
    { k: 'living', re: /임대\s*주택|멀티\s*패밀리|코리빙|기숙사|오피스텔|청년\s*주택|뉴스테이|주거|아파트/, label: '멀티패밀리·임대' },
    { k: 'land', re: /토지|부지|나대지|개발\s*부지|대지|임야|공장\s*부지|잡종지/, label: '토지·개발부지' },
    { k: 'shipper', re: /화주|임차\s*수요|입주\s*수요/, label: '화주·임차수요' }
  ];

  /* 시·군 → 광역 권역 (긴 이름을 먼저 매칭) */
  var CITY_REGION = [
    ['서울', '서울'], ['경기', '경기'], ['인천', '인천'], ['부산', '부산'], ['대구', '대구'],
    ['대전', '대전'], ['세종', '세종'], ['울산', '울산'], ['강원', '강원'], ['제주', '제주'],
    ['충북', '충북'], ['충남', '충남'], ['전북', '전북'], ['전남', '전남광주'], ['경북', '경북'], ['경남', '경남'],
    ['광주시', '경기'], ['광주', '전남광주'],
    ['수원', '경기'], ['성남', '경기'], ['용인', '경기'], ['이천', '경기'], ['평택', '경기'], ['안성', '경기'],
    ['화성', '경기'], ['김포', '경기'], ['파주', '경기'], ['양주', '경기'], ['포천', '경기'], ['하남', '경기'],
    ['남양주', '경기'], ['시흥', '경기'], ['부천', '경기'], ['안양', '경기'], ['광명', '경기'], ['군포', '경기'],
    ['의왕', '경기'], ['과천', '경기'], ['구리', '경기'], ['여주', '경기'], ['양평', '경기'], ['가평', '경기'],
    ['연천', '경기'], ['동두천', '경기'], ['의정부', '경기'], ['고양', '경기'], ['오산', '경기'], ['안산', '경기'],
    ['동탄', '경기'], ['기흥', '경기'], ['분당', '경기'], ['판교', '경기'], ['일산', '경기'], ['송도', '인천'],
    ['김해', '경남'], ['양산', '경남'], ['창원', '경남'], ['진주', '경남'], ['천안', '충남'], ['아산', '충남'],
    ['청주', '충북'], ['음성', '충북'], ['진천', '충북'], ['전주', '전북'], ['익산', '전북'], ['포항', '경북'],
    ['구미', '경북'], ['원주', '강원'], ['춘천', '강원']
  ];

  var ZONE_RULES = [
    { re: /(^|\s)CBD(\s|$)|종로|중구|광화문|을지로|시청|청진|서대문|마포/, zone: 'CBD' },
    { re: /(^|\s)GBD(\s|$)|강남|서초|역삼|삼성역|테헤란/, zone: 'GBD' },
    { re: /(^|\s)BBD(\s|$)|여의도|영등포|마포|당산/, zone: 'BBD' },
    { re: /(^|\s)YBD(\s|$)|용산|한남|이촌/, zone: 'YBD' }
  ];

  /* ───────────────────────── 파서 ───────────────────────── */

  function parseQuery(q) {
    var raw = String(q || '').trim();
    var p = { raw: raw, sector: null, region: null, city: null, zone: null, deal: null, area: null,
      price: null, priceMode: 'eq', temp: null, tokens: [], notes: [] };

    /* 섹터 */
    for (var i = 0; i < SECTOR_RULES.length; i++) {
      if (SECTOR_RULES[i].re.test(raw)) { p.sector = SECTOR_RULES[i].k; p.notes.push(SECTOR_RULES[i].label); break; }
    }

    /* 권역 코드 (CBD/GBD/BBD/YBD) — 시·군보다 우선 */
    for (var z = 0; z < ZONE_RULES.length; z++) {
      if (ZONE_RULES[z].re.test(raw)) { p.zone = ZONE_RULES[z].zone; break; }
    }

    /* 지역 (긴 이름 우선: '광주시' > '광주') */
    for (var c = 0; c < CITY_REGION.length; c++) {
      if (raw.indexOf(CITY_REGION[c][0]) >= 0) {
        p.region = CITY_REGION[c][1];
        p.city = CITY_REGION[c][0];
        break;
      }
    }

    /* 거래 유형 */
    if (/경매|공매|경·공매|입찰/.test(raw)) p.deal = 'auction';
    else if (/매입|매수|인수|매각|매도|엑시트/.test(raw)) p.deal = 'sale';
    else if (/임차|임대|리스|입주|lease/i.test(raw)) p.deal = 'lease';
    else if (/개발|신축|컨버전|증축|리모델링|재개발|용도변경/.test(raw)) p.deal = 'dev';
    if (/컨버전|용도변경/.test(raw)) { p.notes.push('컨버전'); if (!p.deal) p.deal = 'dev'; }

    /* 면적 — "15,000평" / "1만5천평" / "3,000 ㎡" */
    var man = raw.match(/(\d+(?:\.\d+)?)\s*만\s*(\d+(?:\.\d+)?)?\s*평/);
    /* 소수점 평(723.66평)도 한 값으로 읽습니다 — 평방미터(117.96평방미터)는 평이 아니므로 제외 (2026-12-17) */
    var py = raw.match(/([\d,]+(?:\.\d+)?)\s*(?:평(?!방)|py|PY|坪)/);
    var m2 = raw.match(/([\d,]{3,})\s*(㎡|m2|M2|제곱미터)/);
    if (man) {
      p.area = Number(man[1]) * 10000 + (man[2] ? Number(String(man[2]).padEnd(4, '0')) : 0);
    } else if (py) {
      p.area = Number(String(py[1]).replace(/,/g, ''));
    } else if (m2) {
      p.area = Math.round(Number(String(m2[1]).replace(/,/g, '')) / 3.3058);
    }

    /* 가격 — "3,000억" / "1조 2,000억" / "3,000억 이하" */
    if (/이하|미만|까지|max/i.test(raw)) p.priceMode = 'max';
    else if (/이상|부터|최소/i.test(raw)) p.priceMode = 'min';
    var jo = raw.match(/([\d,\.]+)\s*조/);
    var eok = raw.match(/([\d,\.]+)\s*억/);
    var won = raw.match(/([\d,]{3,})\s*원/);
    if (jo || eok) {
      p.price = (jo ? Number(String(jo[1]).replace(/,/g, '')) * 10000 : 0) +
        (eok ? Number(String(eok[1]).replace(/,/g, '')) : 0);
    } else if (won) {
      var w = Number(String(won[1]).replace(/,/g, ''));
      if (w >= 100000000) p.price = Math.round(w / 100000000);
    }

    /* 온도대 */
    if (/냉동|-?\s*2[0-9]\s*℃/.test(raw)) p.temp = '냉동';
    else if (/냉장/.test(raw)) p.temp = '냉장';
    else if (/상온/.test(raw)) p.temp = '상온';
    else if (/신선|콜드체인/.test(raw)) p.temp = '신선';

    /* 남은 검색어 토큰 — 이미 조건으로 읽은 말(지역·섹터·거래·단위)은 제외 */
    var strip = raw
      .replace(/([\d,.]+\s*(만)?\s*(억|조|평|py|㎡|m2|원|℃))/gi, ' ')
      .replace(/(매입|매각|매수|매도|인수|임차|임대|입주|개발|신축|컨버전|경매|공매|경·공매|물건|알려\s*줘|찾아\s*줘|추천|보여\s*줘|이하|이상|미만|까지|대략|정도|내외|규모|면적|가격)/g, ' ');
    if (p.city) strip = strip.split(p.city).join(' ');
    if (p.zone) strip = strip.split(p.zone).join(' ');
    p.tokens = strip.split(/\s+/).map(function (t) { return t.replace(/[.,·]/g, '').trim(); })
      .filter(function (t) { return t.length >= 2; })
      .filter(function (t) {
        if (p.region && t === p.region) return false;
        if (p.sector) {
          var rule = SECTOR_RULES.filter(function (r) { return r.k === p.sector; })[0];
          if (rule && rule.label.indexOf(t) >= 0) return false;
          if (rule && (t === '물류센터' || t === '오피스' || t === '호텔' || t === '사옥')) return false;
        }
        return true;
      })
      .slice(0, 6);
    return p;
  }

  /* ───────────────────────── 물건 파생값 ───────────────────────── */

  function factOf(a, names) {
    var f = a.facts || [];
    for (var i = 0; i < f.length; i++) {
      for (var n = 0; n < names.length; n++) {
        if (String(f[i].label || '').indexOf(names[n]) >= 0) return String(f[i].value || '');
      }
    }
    return '';
  }

  function areaOf(a) {
    var s = String(a.scale_info || '');
    /* 소수점 평(164.01평·19,510.95평)을 온전히 읽습니다 — 앞자리만 잡으면 1평·95평으로 잘못 표시됨 (2026-12-17) */
    var m = s.match(/([\d,]+(?:\.\d+)?)\s*평(?!방)/);
    if (m) return Number(String(m[1]).replace(/,/g, ''));
    var m2 = s.match(/([\d,]{3,})\s*㎡/);
    if (m2) return Math.round(Number(String(m2[1]).replace(/,/g, '')) / 3.3058);
    var f = factOf(a, ['연면적', '매각면적', '대지면적', '면적']);
    var fm = String(f).match(/([\d,]+(?:\.\d+)?)\s*평(?!방)/);
    if (fm) return Number(String(fm[1]).replace(/,/g, ''));
    var fm2 = String(f).match(/([\d,]{3,})\s*㎡/);
    if (fm2) return Math.round(Number(String(fm2[1]).replace(/,/g, '')) / 3.3058);
    return null;
  }

  function priceOf(a) {
    var m = String(a.price_info || '').match(/([\d,]+(?:\.\d+)?)\s*억/);
    if (m) return Number(String(m[1]).replace(/,/g, ''));
    var f = factOf(a, ['최저입찰가', '감정가']);
    var fm = String(f).match(/([\d,]+(?:\.\d+)?)\s*억/);
    return fm ? Number(String(fm[1]).replace(/,/g, '')) : null;
  }

  function isAuctionAsset(a) {
    if (a.deal_type === 'auction') return true;
    if (/^auc-/i.test(String(a.id || ''))) return true;
    if (String(a.status_group || '') === '경·공매') return true;
    for (var i = 0; i < (a.facts || []).length; i++) {
      if (String(a.facts[i].label || '') === '경매구분') return true;
    }
    return false;
  }

  function hayOf(a) {
    if (a._mhay) return a._mhay;
    var parts = [a.name, a.address, a.region, a.owner_amc, a.fund_vehicle, a.tenants,
      a.sub_type, a.status, a.status_group, a.scale_info, a.price_info, a.notes];
    (a.facts || []).forEach(function (f) { parts.push(String(f.label || '') + ' ' + String(f.value || '')); });
    a._mhay = parts.filter(Boolean).join(' ').toLowerCase();
    return a._mhay;
  }

  /* ───────────────────────── 채점 ───────────────────────── */

  function scoreAsset(a, p) {
    var sc = 0, why = [];
    var hay = hayOf(a);

    if (p.sector) {
      if (a.sector === p.sector) { sc += 34; why.push({ ok: true, t: sectorMeta(a.sector).label }); }
      else {
        var rule = SECTOR_RULES.filter(function (r) { return r.k === p.sector; })[0];
        if (rule && rule.re.test(hay)) { sc += 18; why.push({ ok: true, t: '본문에 ' + rule.label }); }
        else sc -= 12;
      }
    }

    if (p.zone) {
      if (String(a.region || '') === p.zone) { sc += 26; why.push({ ok: true, t: p.zone + ' 권역' }); }
      else if (new RegExp(p.zone, 'i').test(hay)) { sc += 18; why.push({ ok: true, t: p.zone + ' 언급' }); }
      else sc -= 6;
    }

    if (p.region) {
      var where = String(a.name || '') + ' ' + String(a.address || '');
      var cityHit = p.city ? where.indexOf(p.city) >= 0 : false;
      if (cityHit) { sc += 34; why.push({ ok: true, t: p.city }); }
      else if (String(a.region || '') === p.region) { sc += 14; why.push({ ok: true, t: p.region + ' 권역' }); }
      else if (String(a.region || '').indexOf(p.region) >= 0) sc += 10;
      else sc -= 14;
    }

    if (p.deal) {
      var g = String(a.status_group || '');
      var auc = isAuctionAsset(a);
      if (p.deal === 'auction') {
        if (auc) { sc += 20; why.push({ ok: true, t: '경·공매' }); } else sc -= 20;
      } else if (p.deal === 'sale') {
        if (auc) sc -= 8;
        else if (/거래진행중|만기·매각예정|검토중|매각철회/.test(g) || /매각|매도|인수/.test(String(a.sub_type || '') + String(a.status || ''))) {
          sc += 16; why.push({ ok: true, t: '매각 추진' });
        } else sc += 4;
      } else if (p.deal === 'lease') {
        if (/운영중|운용중/.test(g) || a.tenants) { sc += 16; why.push({ ok: true, t: '운용·임차' }); }
        else if (/개발중|🏗️/.test(g)) sc -= 4;
      } else if (p.deal === 'dev') {
        if (/개발중|🏗️ 개발 인허가|검토중/.test(g)) { sc += 16; why.push({ ok: true, t: '개발·인허가' }); }
        else if (/운영중|운용중/.test(g)) sc -= 4;
      }
    }

    if (p.area) {
      var av = areaOf(a);
      if (av) {
        var r = av / p.area;
        if (r >= 0.85 && r <= 1.15) { sc += 20; why.push({ ok: true, t: nfmt(av) + '평' }); }
        else if (r >= 0.6 && r <= 1.45) { sc += 14; why.push({ ok: true, t: nfmt(av) + '평' }); }
        else if (r >= 0.3 && r <= 2.0) { sc += 7; why.push({ ok: false, t: nfmt(av) + '평' }); }
        else sc -= 6;
      } else { sc -= 2; }
    }

    if (p.price) {
      var pv = priceOf(a);
      if (pv) {
        var okPrice = false, nearPrice = false;
        if (p.priceMode === 'max') { okPrice = pv <= p.price * 1.05; nearPrice = pv <= p.price * 1.5; }
        else if (p.priceMode === 'min') { okPrice = pv >= p.price * 0.95; nearPrice = pv >= p.price * 0.6; }
        else {
          var rp = pv / p.price;
          okPrice = (rp >= 0.8 && rp <= 1.25);
          nearPrice = (rp >= 0.5 && rp <= 1.8);
        }
        if (okPrice) { sc += 14; why.push({ ok: true, t: nfmt(pv) + '억' }); }
        else if (nearPrice) { sc += 6; why.push({ ok: false, t: nfmt(pv) + '억' }); }
        else sc -= 8;
      } else sc -= 3;
    }

    if (p.temp) {
      var tv = factOf(a, ['온도대', '온도']) + ' ' + String(a.scale_info || '') + ' ' + String(a.name || '') + ' ' + String(a.notes || '');
      if (p.temp === '냉동' && /냉동/.test(tv)) { sc += 14; why.push({ ok: true, t: '냉동' }); }
      else if (p.temp === '냉장' && /냉장|냉동/.test(tv)) { sc += 12; why.push({ ok: true, t: '냉장' }); }
      else if (p.temp === '신선' && /신선|냉장|냉동/.test(tv)) { sc += 12; why.push({ ok: true, t: '신선·저온' }); }
      else if (p.temp === '상온' && /상온/.test(tv)) { sc += 12; why.push({ ok: true, t: '상온' }); }
      else sc -= 6;
    }

    if (p.tokens.length) {
      var hit = 0;
      for (var t = 0; t < p.tokens.length; t++) {
        if (hay.indexOf(String(p.tokens[t]).toLowerCase()) >= 0) hit++;
      }
      if (hit) { sc += Math.min(18, hit * 6); why.push({ ok: true, t: '키워드 ' + hit + '/' + p.tokens.length }); }
      else sc -= 4;
    }

    if (String(a.im_url || '').match(/^https?:/)) sc += 2;

    return { score: sc, pct: Math.max(0, Math.min(100, Math.round(sc))), why: why };
  }

  /* 후보 기준선 — 강한 조건(섹터·지역·권역)이 있으면 60, 없으면 40 */
  function thresholdFor(p) {
    return (p.sector || p.region || p.zone) ? 60 : 40;
  }

  function runQuery(q, loose) {
    var p = parseQuery(q);
    var list = assets();
    if (!list.length) return { parsed: p, results: [] };
    var all = [];
    for (var i = 0; i < list.length; i++) {
      var r = scoreAsset(list[i], p);
      if (r.score >= 20) all.push({ a: list[i], score: r.score, pct: r.pct, why: r.why });
    }
    all.sort(function (x, y) {
      if (y.score !== x.score) return y.score - x.score;
      return String(x.a.name).localeCompare(String(y.a.name), 'ko');
    });
    var th = loose ? 20 : thresholdFor(p);
    var out = all.filter(function (x) { return x.score >= th; });
    if (out.length < 4 && !loose) out = all.filter(function (x) { return x.score >= 35; }).slice(0, 40);
    return { parsed: p, results: out, total: all.length, threshold: th };
  }

  /* ───────────────────────── 화면 ───────────────────────── */

  function renderShell() {
    var host = $('#matchView');
    if (!host) return;
    var all = assets();
    var html = '';
    html += '<div class="mt-wrap">';
    html += '<div class="mt-hero">';
    html += '<div class="mt-hero-top"><h1>🤖 AI 매물 매칭</h1>' +
      '<span class="mt-db">전체 DB <b>' + nfmt(all.length) + '</b>건 · API 키 없이 브라우저 내장 엔진</span></div>';
    html += '<p class="mt-sub">문장으로 조건을 적으면 지역·권역 · 섹터 · 거래유형 · 면적(평) · 가격 · 온도대를 읽어 <b>부합도 순</b>으로 추천합니다.</p>';
    html += '<form id="mtForm" class="mt-form" autocomplete="off">';
    html += '<span class="mt-ico" aria-hidden="true">⌕</span>';
    html += '<input id="mtQ" type="search" placeholder="예) 용인 15,000평 임차 물류센터 / GBD 3,000평 사옥 매입 / 부산 호텔 컨버전" aria-label="자연어 조건 검색">';
    html += '<button type="submit" class="btn btn-solid mt-go">매칭</button>';
    html += '</form>';
    html += '<div class="mt-examples">' + [
      '용인 15,000평 임차 물류센터',
      'GBD 3,000평 사옥 매입',
      '부산 호텔 컨버전',
      '수도권 냉동 5,000평',
      '3,000억 이하 오피스 매각',
      '경·공매 토지 100억'
    ].map(function (x) { return '<button type="button" class="mt-ex" data-mt-ex="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>';
    html += '</div>';

    html += '<div id="mtParsed" class="mt-parsed hidden"></div>';
    html += '<div id="mtResult" class="mt-result"><p class="mt-empty">문장을 입력하고 <b>매칭</b>을 눌러 주세요. (예: ‘이천 10,000평 상온 물류센터 임차’)</p></div>';

    html += '<div class="mt-cta">';
    html += '<div class="mt-cta-l">';
    html += '<strong>더 깊은 AI 분석 · 교차 검토가 필요하신가요?</strong>';
    html += '<p><b>✨ AI 심층분석</b>은 이 창 안에서 조건과 상위 후보를 바로 분석합니다(기본 Gemini 무료 · 서버가 연 경우 ChatGPT·Claude). <b>모두의 AI(에이닷올·톡톡박사·이음큐브)</b>는 조건·후보 스펙이 정리된 <b>프롬프트가 자동 복사</b>되며 새 창이 열립니다 — 붙여넣기(Ctrl+V)만 하면 됩니다.</p>';
    html += '<ul class="mt-cta-li"><li>“이 후보 3개를 임대료·공실·WALE 기준으로 비교해 줘”</li>' +
      '<li>“용인 물류 후보 중 2027년 입주 가능한 곳만 남겨 줘”</li></ul>';
    html += '</div>';
    html += (window.NAI_AI && window.NAI_AI.matchCtaHtml) ? window.NAI_AI.matchCtaHtml() :
      ('<div class="mt-cta-r"><a class="mt-pickle" href="' + PICKLE_URL + '" target="_blank" rel="noopener noreferrer" id="mtPickle">✨ AI 심층분석 ↗</a>' +
        '<span class="mt-cta-note">이 창에서 바로 분석 · pickle.com</span></div>');
    html += '</div>';
    html += '</div>';

    host.innerHTML = html;
    host.dataset.count = String(all.length);
    S.built = true;

    $('#mtForm').addEventListener('submit', function (e) {
      e.preventDefault();
      run($('#mtQ').value);
    });
    /* 화면을 다시 그릴 때마다 위임 리스너를 또 달면 한 번 클릭에 신청 모달이 두 번 열립니다 — 최초 1회만 */
    if (host.dataset.bound === '1') return;
    host.dataset.bound = '1';
    host.addEventListener('click', function (e) {
      var ex = e.target.closest('[data-mt-ex]');
      if (ex) { $('#mtQ').value = ex.getAttribute('data-mt-ex'); run($('#mtQ').value); return; }
      /* #mtPickle 로그·프롬프트 복사는 ai.js 가 위임 처리합니다 (2026-11-28) */
      var go = e.target.closest('[data-mt-open]');
      if (go) {
        var id = go.getAttribute('data-mt-open');
        var card = go.closest('.mt-card') || go;
        /* 결과 카드는 내용부터 — 지도는 상세 안 버튼으로만 (2026-12-09) */
        if (window.NAI_DETAIL && window.NAI_DETAIL.open(card, id,
            { backView: 'match', backLabel: 'AI 매칭' })) return;
        window.naiShowView('map'); if (window.naiMap) window.naiMap.select(id); return;
      }
      var vl = e.target.closest('[data-mt-val]');
      if (vl) {
        var a = assets().filter(function (x) { return x.id === vl.getAttribute('data-mt-val'); })[0];
        if (!a) return;
        window.naiShowView('valuation');
        setTimeout(function () { if (window.NAI_VAL && window.NAI_VAL.openForAsset) window.NAI_VAL.openForAsset(a); }, 60);
        return;
      }
      var tr2 = e.target.closest('[data-mt-tr]');
      if (tr2) {
        var id2 = tr2.getAttribute('data-mt-tr');
        var as2 = assets().filter(function (x) { return x.id === id2; })[0] || {};
        openTR({
          region: S.parsed && (S.parsed.zone || S.parsed.region) ? (S.parsed.zone || S.parsed.region) : (as2.region || ''),
          sector: S.parsed && S.parsed.sector ? S.parsed.sector : (as2.sector || ''),
          area: S.parsed && S.parsed.area ? String(S.parsed.area) : '',
          deal: (S.parsed && S.parsed.deal === 'sale') ? '매입' : '임차',
          memo: 'AI 매칭 후보 참고: ' + (as2.name || ''),
          source: 'ai-match'
        });
        return;
      }
      var more = e.target.closest('#mtMore');      if (more) { S.shown = Math.min(S.results.length, S.shown + S.page); renderResults(); return; }
      var loose = e.target.closest('#mtLoose');
      if (loose) { run(S.q, !S.loose); return; }
    });
  }

  function openTR(prefill) {
    if (window.NAI_TR) window.NAI_TR.open(prefill);
    else toast('TR 모듈을 불러오지 못했습니다. 새로고침해 주세요.', true);
  }

  function chip(label, val, ok) {
    return '<span class="mt-chip' + (ok === false ? ' off' : '') + '"><b>' + esc(label) + '</b> ' + esc(val) + '</span>';
  }

  /* ─────────── 🧭 판정 근거·단계 점검 연계 (2026-12-16) ───────────
     match.js 는 물건을 채점합니다. 그 물건이 딜(자문사 딜)로 등록돼 있으면
     dealsteps.js 의 단계별 점검과 investors_evidence.js 의 후보 판정을 같이 읽어
     "이 물건에 왜 이 후보를 붙이고 왜 빼는가"를 카드에 한 줄로 보여 줍니다. */
  function evidenceOf(a) {
    var D = window.NAI_DEALSTEPS, E = window.NAI_INV_EVIDENCE;
    if (!D || !D.byAssetId || !a) return null;
    if (D.canSee && !D.canSee()) return null;   /* 사내만 */
    var hit = null;
    try { hit = D.byAssetId(a.id); } catch (e) { return null; }
    if (!hit) return null;
    var out = { deal: hit.id, steps: D.counts(hit.deal) };
    try {
      if (E && E.canSee && E.canSee()) {
        var c1 = (E.candidates(hit.id, {}) || []).length;
        var c2 = (E.candidates(hit.id, { includeSecond: true }) || []).length;
        out.tier1 = c1; out.tier2 = Math.max(0, c2 - c1);
      }
    } catch (e2) { /* noop */ }
    return out;
  }
  function evidenceLine(a) {
    var ev = evidenceOf(a);
    if (!ev) return '';
    var bits = ['<span class="mt-ev-i">🧭 단계 점검 <b>' + ev.steps.open + '</b>' + (ev.steps.gaps ? ' · 미확인 ' + ev.steps.gaps : '') + '</span>'];
    if (ev.tier1 != null) {
      bits.push('<span class="mt-ev-i t1">1차 후보 <b>' + ev.tier1 + '</b></span>');
      bits.push('<span class="mt-ev-i">2차 <b>' + ev.tier2 + '</b></span>');
    }
    return '<div class="mt-ev">' + bits.join('') + '</div>';
  }

  /* ─────────── 🎯 매수인 타깃 SI 3분류 연계 (2026-12-19) ───────────
     호텔 물건 → 🏨 Hotel Op.Co · DC 물건 → ⚡ DC Op.Co · 오피스·물류·공장 등 그 밖 → 🏢 임차사 투자자
     (매수인 탭 SI 풀의 같은 분류 — si_roles.js 한 곳의 규칙을 함께 읽습니다) */
  function siTargetOf(assetOrSector) {
    var SR = window.NAI_SI_ROLES;
    if (!SR || !SR.targetForSector) return null;
    var sec = (assetOrSector && typeof assetOrSector === 'object') ? assetOrSector.sector : assetOrSector;
    var k = SR.targetForSector(sec);
    var d = SR.def(k);
    var sm = (SR.summary && SR.summary[k]) ? SR.summary[k] : null;
    return { k: k, def: d, rows: sm ? sm.rows : null, companies: sm ? sm.companies : null };
  }
  function siTargetLine(a) {
    var t = siTargetOf(a);
    if (!t) return '';
    var cnt = (t.rows != null) ? ' <em>SI 풀 ' + nfmt(t.rows) + '건 · ' + nfmt(t.companies) + '개사</em>' : '';
    return '<div class="mt-si"><span class="mt-si-i ' + t.def.cls + '" title="' + esc(t.def.desc) + '">🎯 우선 매칭 매수인 <b>' + t.def.icon + ' ' + esc(t.def.label) + '</b>' + cnt + '</span></div>';
  }

  function renderParsed(p) {
    var host = $('#mtParsed');
    if (!host) return;
    var bits = [];
    if (p.sector) bits.push(chip('섹터', sectorMeta(p.sector).label));
    /* 2026-12-19 — 이 섹터 물건에 우선 매칭할 SI 3분류(호텔→Hotel Op.Co · DC→DC Op.Co · 그 밖→임차사 투자자) */
    if (p.sector && window.NAI_SI_ROLES) {
      var std = window.NAI_SI_ROLES.targetDefForSector(p.sector);
      if (std) bits.push(chip('매수인 타깃', std.icon + ' ' + std.label));
    }
    if (p.zone) bits.push(chip('권역', p.zone));
    if (p.region) bits.push(chip('지역', p.city || p.region));
    if (p.deal) bits.push(chip('거래', { auction: '경·공매', sale: '매각·매입', lease: '임차', dev: '개발·컨버전' }[p.deal] || p.deal));
    if (p.area) bits.push(chip('면적', nfmt(p.area) + '평'));
    if (p.price) bits.push(chip('가격', nfmt(p.price) + '억' + (p.priceMode === 'max' ? ' 이하' : (p.priceMode === 'min' ? ' 이상' : ''))));
    if (p.temp) bits.push(chip('온도', p.temp));
    if (p.tokens.length) bits.push(chip('키워드', p.tokens.join(' · ')));
    host.classList.remove('hidden');
    host.innerHTML = '<span class="mt-ptitle">해석된 조건</span>' + (bits.length ? bits.join('') :
      '<span class="mt-chip off">조건을 읽지 못했습니다 — 지역·섹터·면적을 넣어 보세요</span>');
  }

  function renderResults() {
    var host = $('#mtResult');
    if (!host) return;
    if (!S.results.length) {
      host.innerHTML = '<p class="mt-empty">조건에 맞는 물건이 없습니다. 지역을 넓히거나 면적·가격 조건을 빼고 다시 시도해 보세요.</p>';
      return;
    }
    var shown = Math.min(S.results.length, S.shown || S.page);
    var hiddenN = Math.max(0, (S.total || 0) - S.results.length);
    var html = '<div class="mt-rhead"><span><b>' + nfmt(S.results.length) + '건</b> 부합도 순' +
      (S.parsed && S.parsed.raw ? ' · “' + esc(S.parsed.raw) + '”' : '') +
      (hiddenN ? ' <button type="button" class="mini-btn mt-loose" id="mtLoose">' +
        (S.loose ? '기준 높이기 (상위 60%↑)' : '인근·낮은 부합도 ' + nfmt(hiddenN) + '건 더 보기') + '</button>' : '') +
      '</span>' +
      '<span class="mt-rtime">' + nfmt(assets().length) + '건 전체 대조</span></div>';
    html += '<div class="mt-list">';
    for (var i = 0; i < shown; i++) {
      var o = S.results[i];
      var a = o.a;
      var sm = sectorMeta(a.sector);
      var pv = priceOf(a);
      var av = areaOf(a);
      html += '<article class="mt-card">';
      html += '<div class="mt-rank">' + (i + 1) + '</div>';
      html += '<div class="mt-score" style="--sc:' + (o.pct != null ? o.pct : o.score) + '"><span>' + (o.pct != null ? o.pct : o.score) + '</span><em>%</em></div>';
      html += '<div class="mt-main">';
      html += '<div class="mt-name-row"><span class="mt-dot" style="background:' + (sm.color || '#64748b') + '"></span>' +
        '<strong class="mt-name">' + esc(a.name) + '</strong>' +
        '<span class="mt-tag" style="color:' + (sm.color || '#64748b') + '">' + esc(sm.label || a.sector || '') + '</span>' +
        (String(a.status_group || '') ? '<span class="mt-status">' + esc(a.status_group) + '</span>' : '') + '</div>';
      html += '<div class="mt-meta">' + esc([a.region, av ? nfmt(av) + '평' : '', pv ? nfmt(pv) + '억' : (a.price_info || ''), a.owner_amc].filter(Boolean).join(' · ')) + '</div>';
      html += '<div class="mt-why">' + o.why.map(function (w) {
        return '<span class="mt-why-i' + (w.ok ? '' : ' partial') + '">' + (w.ok ? '✓ ' : '△ ') + esc(w.t) + '</span>';
      }).join('') + '</div>';
      html += '<div class="mt-addr">' + esc(a.address || '') + '</div>';
      html += evidenceLine(a);
      html += siTargetLine(a);
      html += '</div>';
      html += '<div class="mt-acts">' +
        '<button type="button" class="mini-btn" data-mt-open="' + esc(a.id) + '">📄 내용 보기</button>' +
        '<button type="button" class="mini-btn" data-mt-val="' + esc(a.id) + '">📊 밸류에이션</button>' +
        '<button type="button" class="mini-btn" data-mt-tr="' + esc(a.id) + '">📋 TR</button>' +
        '</div>';
      html += '</article>';
    }
    html += '</div>';
    if (S.results.length > shown) {
      html += '<div class="mt-more"><button type="button" class="btn btn-outline" id="mtMore">더 보기 (+' +
        Math.min(S.page, S.results.length - shown) + '건) — ' + nfmt(shown) + '/' + nfmt(S.results.length) + '</button></div>';
    }
    /* 🏭 인근 산단 입주기업 — 잠재 SI 매수자·여유전력 협업 후보 (indtenants.js, 2026-12-19) */
    if (window.NAI_IND_TENANTS && window.NAI_IND_TENANTS.matchBlock) {
      try { html += window.NAI_IND_TENANTS.matchBlock(S.results); } catch (eInd) { /* noop */ }
    }
    host.innerHTML = html;
  }

  function run(q, loose) {
    q = String(q || '').trim();
    if (!q) { toast('조건을 입력하세요. 예) 용인 15,000평 임차 물류센터', true); return; }
    if (!S.built) renderShell();
    var t0 = (window.performance && performance.now) ? performance.now() : Date.now();
    var res = runQuery(q, !!loose);
    var ms = Math.round(((window.performance && performance.now) ? performance.now() : Date.now()) - t0);
    S.q = q; S.parsed = res.parsed; S.results = res.results; S.total = res.total || res.results.length;
    S.loose = !!loose; S.shown = S.page; S.ranAt = Date.now();
    renderParsed(res.parsed);
    renderResults();
    var head = $('#mtResult .mt-rtime');
    if (head) head.textContent = nfmt(assets().length) + '건 전체 대조 · ' + ms + 'ms';
    if (window.naiMap && window.naiMap.log) window.naiMap.log('ai_match', q.slice(0, 80) + ' · ' + res.results.length + '건');
  }

  /* ══════════════════════════════════════════════════════════════════
     🔨 경·공매 모드 🤖 AI매칭 (2026-12-20 신설)
     — 상업용 매칭(섹터·TR/LM·밸류에이션·딜 점검)을 그대로 쓰지 않고
       경·공매 전용: 실투자금으로 입찰 가능한 물건을 역산하고, 규칙 점수로
       추천 이유(수익률·입찰 여유·권리 안전성·기일)를 설명합니다.
       같은 계산: auction_analyzer.js matchByEquity() 와 NAI_RIGHTS.compute() 를 공유합니다.
     ══════════════════════════════════════════════════════════════════ */
  var AM = { built: false, ranAt: 0, last: null, aiText: '', aiBusy: false };
  function isAuctionMode() {
    var st = window.naiMap && window.naiMap.state;
    return !!(st && st.filters && st.filters.mode === 'auction');
  }
  function amEsc(s) { return esc(s); }
  function amEok(won) {
    if (won === null || won === undefined || !isFinite(won)) return '-';
    var e = won / 1e8;
    return (Math.round(e * 100) / 100).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '억원';
  }
  function amRegionList() {
    var seen = {}, out = [];
    assets().forEach(function (a) { if (isAuctionAsset(a) && a.region && !seen[a.region]) { seen[a.region] = 1; out.push(a.region); } });
    out.sort(function (x, y) { return x.localeCompare(y, 'ko'); });
    return out;
  }
  function amSectorList() {
    var defs = (window.naiMap && window.naiMap.auctionSectorDefs) ? window.naiMap.auctionSectorDefs() : null;
    if (!defs) return [];
    return (window.naiMap.auctionSectorKeys ? window.naiMap.auctionSectorKeys() : Object.keys(defs)).map(function (k) {
      return { k: k, label: (defs[k] && defs[k].label) || k, icon: (defs[k] && defs[k].icon) || '' };
    });
  }
  function renderAuctionShell() {
    var host = $('#matchView');
    if (!host) return;
    var aucN = assets().filter(function (a) { return isAuctionAsset(a); }).length;
    var secs = amSectorList();
    var regions = amRegionList();
    var h = '';
    h += '<div class="mt-wrap am-wrap">';
    h += '<div class="mt-hero am-hero"><div class="mt-hero-top"><h1>🤖 경·공매 AI 매칭</h1>' +
      '<span class="mt-db">경·공매 물건 <b>' + nfmt(aucN) + '</b>건 · 규칙 기반 점수(계산식 공개) + AI 문장 요약</span></div>';
    h += '<p class="mt-sub">실투자금과 관심 조건을 넣으면 <b>그 돈으로 입찰 가능한 경·공매 물건</b>을 역산해 추천하고, 왜 골랐는지(수익률·입찰 여유·권리 안전성·기일)를 보여 줍니다.</p>';
    h += '<form id="amForm" class="am-form" autocomplete="off"><div class="am-grid">' +
      '<label class="am-f"><span>💰 실투자금(자기자본, 억원)</span><input id="amEq" type="number" min="0" step="0.5" value="3" inputmode="decimal"></label>' +
      '<label class="am-f"><span>관심 지역</span><select id="amRegion"><option value="ALL">전체</option>' + regions.map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + '</option>'; }).join('') + '</select></label>' +
      '<label class="am-f"><span>관심 용도</span><select id="amSector"><option value="ALL">전체</option>' + secs.map(function (s) { return '<option value="' + esc(s.k) + '">' + esc(s.icon + ' ' + s.label) + '</option>'; }).join('') + '</select></label>' +
      '<label class="am-f"><span>투자 목적</span><select id="amGoal"><option value="rent">임대 수익</option><option value="sale" selected>단기 매매(낙찰 후 매도)</option><option value="hold">보유(시세차익)</option></select></label>' +
      '<label class="am-f"><span>위험 성향</span><select id="amRisk"><option value="low">안정 — 권리 ‘안전’만</option><option value="mid" selected>중립 — 위험 제외</option><option value="high">공격 — 전체(위험 표시)</option></select></label>' +
      '<label class="am-f"><span>경락잔금대출 LTV(%)</span><input id="amLtv" type="number" min="0" max="100" step="5" value="0"></label>' +
      '<label class="am-f"><span>대출 금리(연 %)</span><input id="amRate" type="number" min="0" max="30" step="0.1" value="4.5"></label>' +
      '<label class="am-f"><span>명도비(만원)</span><input id="amEvict" type="number" min="0" step="10" value="0"></label>' +
      '</div><div class="am-acts"><button type="submit" class="btn btn-solid mt-go">🎯 매칭 실행</button>' +
      '<span class="am-note">비회원도 금액을 넣어 바로 볼 수 있습니다 — 저장·알림·상세 리포트는 회원 기능입니다.</span></div></form>';
    h += '</div>';
    h += '<div id="amSummary" class="am-summary"></div>';
    h += '<div id="amResult" class="am-result"><p class="mt-empty">실투자금을 넣고 <b>매칭 실행</b>을 눌러 주세요. 예: 실투자금 3억원 → 최저가 기준 입찰 가능한 물건을 역산합니다.</p></div>';
    h += '<section class="am-formula"><h4>추천 점수 계산식 (규칙 기반 · 공개)</h4>' +
      '<table><thead><tr><th>항목</th><th>점수</th><th>설명</th></tr></thead><tbody>' +
      '<tr><th>수익률</th><td>0~45점</td><td>목적에 따라 매도 수익률(단기·보유) 또는 임대 수익률(임대) — 30% 기준 최대 45점(초과분은 상한)</td></tr>' +
      '<tr><th>입찰 여유율</th><td>0~15점</td><td>(최대 입찰가 − 최저입찰가) ÷ 최저입찰가 — 100% 이상 최대 15점</td></tr>' +
      '<tr><th>권리 안전성</th><td>+15~−30점</td><td>안전 +15 · 주의 0 · 판정 불가 −10(배지 표시) · 위험 −30(중립·안정 성향은 제외)</td></tr>' +
      '<tr><th>기일</th><td>0~10점</td><td>D-7 이내 +10 · D-14 이내 +6 · D-30 이내 +3 · 이후 0 · 지난 기일은 제외</td></tr>' +
      '<tr><th>유찰</th><td>0~5점</td><td>유찰 2회 이상 +5(낙찰가율 하락 참고) — 단순 참고점</td></tr>' +
      '</tbody></table>' +
      '<p class="am-note">점수는 계산식 그대로이며 문장 요약만 AI(선택)가 맡습니다. AI가 없어도 목록·점수·이유는 그대로 표시됩니다. 모든 금액은 <em>추정</em>이며 최종 판단은 권리분석기·등기부등본 원문 대조로 하세요.</p></section>';
    h += '</div>';
    host.innerHTML = h;
    host.dataset.amcount = String(assets().length);
    AM.built = true;
    var form = $('#amForm');
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); amRun(); });
    if (host.dataset.ambound === '1') return;
    host.dataset.ambound = '1';
    host.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-am-rights]') : null;
      if (b) {
        var id = b.getAttribute('data-am-rights');
        var st = window.naiMap && window.naiMap.state;
        if (st && st.filters && window.naiMap.setMode) {
          if (window.naiShowView) window.naiShowView('map');
        }
        if (st && st.filters) st.filters.aucTab = 'rights';
        if (window.naiMap && window.naiMap.select) window.naiMap.select(id, { pan: true });
        setTimeout(function () { var tb = document.querySelector('.auc-tab[data-auc-tab="rights"]'); if (tb) tb.click(); }, 80);
        return;
      }
      var ai = e.target.closest ? e.target.closest('#amAiBtn') : null;
      if (ai) { amAskAi(); return; }
      var cp = e.target.closest ? e.target.closest('#amAiCopy') : null;
      if (cp) { amCopyPrompt(); return; }
      var more = e.target.closest ? e.target.closest('#amMore') : null;
      if (more && AM.last) { AM.last.shown = Math.min(AM.last.rows.length, (AM.last.shown || 6) + 6); amPaint(); return; }
    });
  }

  /** 기일 스냅샷(2026-11-29 수집분)이 오래되어 지난 날짜로 보이는 물건은 '기일 미확인'으로 취급합니다 */
  function amStale(x) { return x.ai && (x.ai.bidSrc === 'maturity' || x.ai.bidSrc === 'facts' || x.ai.bidSrc === 'detail'); }
  function amPast(x) {
    var d = x.dday; if (d === null || d === undefined || d >= 0) return false;
    return !amStale(x);
  }
  function amEffDday(x) { var d = x.dday; if (d === null || d === undefined || d < 0) return null; return d; }
  function amScore(x, goal) {
    var out = x.out || {};
    var ret = goal === 'rent' ? x.rentYield : x.saleReturn;
    if (ret === null || ret === undefined) ret = (x.saleReturn !== null && x.saleReturn !== undefined) ? x.saleReturn : (x.rentYield || 0);
    var sRet = Math.max(0, Math.min(45, ret / 30 * 45));
    var hr = (x.headroom === null || x.headroom === undefined) ? 0 : Math.max(0, Math.min(15, x.headroom / 100 * 15));
    var sg = x.sf.gradeKey;
    var sSg = sg === 'safe' ? 15 : (sg === 'warn' ? 0 : ((sg === 'danger' || sg === 'caution') ? -30 : -10));
    var d = amEffDday(x);
    var sD = (d === null) ? 0 : (d <= 7 ? 10 : (d <= 14 ? 6 : (d <= 30 ? 3 : 0)));
    var sF = (x.fails !== null && x.fails >= 2) ? 5 : 0;
    return { total: Math.round((sRet + hr + sSg + sD + sF) * 10) / 10, sRet: Math.round(sRet * 10) / 10, hr: Math.round(hr * 10) / 10, sSg: sSg, sD: sD, sF: sF, ret: ret };
  }

  function amRun() {
    var AN = window.NAI_AUC_AN;
    if (!AN || !AN.matchByEquity) { toast('권리분석 모듈을 불러오지 못했습니다. 새로고침해 주세요.', true); return; }
    var opt = {
      equityEok: Number(($('#amEq') || {}).value || 0), region: ($('#amRegion') || {}).value || 'ALL',
      sector: ($('#amSector') || {}).value || 'ALL', risk: ($('#amRisk') || {}).value || 'mid',
      ltv: Number(($('#amLtv') || {}).value || 0), rate: Number(($('#amRate') || {}).value || 4.5),
      evictionMan: Number(($('#amEvict') || {}).value || 0), src: 'small'
    };
    var goal = ($('#amGoal') || {}).value || 'sale';
    if (!(opt.equityEok > 0)) { toast('실투자금을 입력하세요. (예: 3억원)', true); return; }
    var res = AN.matchByEquity(opt);
    /* 집계용: 조건(지역·용도) 전체 풀 — 걸러진 이유 요약을 위해 */
    var st = window.naiMap && window.naiMap.state;
    var pool = 0, riskExcluded = 0, pastExcluded = 0;
    if (st && st.assets) {
      st.assets.forEach(function (a) {
        if (!isAuctionAsset(a)) return;
        if (window.naiMap.isSmallAuction && !window.naiMap.isSmallAuction(a)) return;
        if (opt.region !== 'ALL' && a.region !== opt.region) return;
        if (opt.sector !== 'ALL' && window.naiMap.auctionSector && window.naiMap.auctionSector(a) !== opt.sector) return;
        pool++;
      });
    }
    var rows = res.items.map(function (x) {
      var sc = amScore(x, goal);
      return { x: x, sc: sc };
    });
    var filtered = [];
    rows.forEach(function (r) {
      if (amPast(r.x)) { pastExcluded++; r.reason = '기일 경과'; filtered.push(r); return; }
      filtered.push(r);
    });
    var eligible = rows.filter(function (r) { return !amPast(r.x); });
    eligible.sort(function (p, q) { return q.sc.total - p.sc.total; });
    AM.last = { opt: opt, goal: goal, rows: eligible, pool: pool, affordable: res.total, summary: res.summary, pastExcluded: pastExcluded };
    AM.aiText = '';
    amPaint();
  }

  function amPaint() {
    var L = AM.last; if (!L) return;
    var sum = $('#amSummary');
    if (sum) {
      var top = L.rows.slice(0, 3).map(function (r) { return r.x.a.name; }).join(' · ');
      sum.innerHTML = '<div class="am-sum-main">' + esc(L.summary) + '</div>' +
        '<div class="am-sum-sub">전체 조건 물건 ' + nfmt(L.pool) + '건 → 실투자금으로 입찰 가능 <b>' + nfmt(L.affordable) + '</b>건 → 추천 후보 <b>' + L.rows.length + '</b>건' +
        (L.pastExcluded ? ' (기일 경과 ' + L.pastExcluded + '건 제외)' : '') +
        ' · <em class="an-g g-est">추정</em> · 위험 성향: ' + ({ low: '안정', mid: '중립', high: '공격' }[L.opt.risk] || L.opt.risk) +
        ' — 안정은 권리 ‘안전’만, 중립은 위험만 제외(판정 불가는 배지 표시), 공격은 전체 포함</div>';
    }
    var box = $('#amResult'); if (!box) return;
    if (!L.rows.length) {
      box.innerHTML = '<p class="mt-empty">조건에 맞는 추천 물건이 없습니다. — 실투자금·지역·용도·위험 성향을 조정해 보세요.<br>' +
        '실투자금 초과로 걸러진 물건이 대부분일 수 있습니다(입찰 가능 ' + nfmt(L.affordable) + '건 중 기일 경과 등 제외).</p>';
      return;
    }
    var shown = Math.min(L.rows.length, AM.last.shown || 10);
    var h = '<div class="mt-rhead"><span><b>' + nfmt(L.rows.length) + '건</b> 점수 순 추천' + (L.goal === 'rent' ? ' · 임대 수익 목적' : (L.goal === 'hold' ? ' · 보유 목적' : ' · 단기 매매 목적')) + '</span>' +
      '<span class="mt-rtime">점수 = 수익률 + 입찰 여유 + 권리 안전성 + 기일 + 유찰</span></div>';
    if (!AM.aiText) {
      h += '<div class="am-aibar"><button type="button" class="an-btn primary" id="amAiBtn">✨ AI 추천 사유 문장 요약</button>' +
        '<button type="button" class="an-btn" id="amAiCopy">📋 프롬프트 복사</button>' +
        '<span class="am-ainote">AI는 문장만 생성 — 목록·점수는 AI 없이도 그대로 표시됩니다. (회원 로그인 필요, 없으면 프롬프트 복사 폴백)</span></div>';
    } else {
      h += '<div class="am-aiout"><div class="am-aiout-h">✨ AI 요약 <button type="button" class="an-btn" id="amAiBtn">다시 요약</button> <button type="button" class="an-btn" id="amAiCopy">📋 프롬프트 복사</button></div><div class="am-aiout-b">' + L.aiHtml + '</div></div>';
    }
    h += '<div class="mt-list">';
    for (var i = 0; i < shown; i++) {
      var r = L.rows[i], x = r.x, a = x.a, ai = x.ai, sg = x.sf.gradeKey;
      var sgLbl = { safe: '🟢 안전', warn: '🟡 주의', caution: '🟠 경고', danger: '🔴 위험', na: '⚪ 미확인' }[sg] || sg;
      var why = [];
      why.push('⚖️ 권리: ' + ({ safe: '안전(수집 요약 기준)', warn: '주의 — 원문 대조 필요', caution: '경고 — 인수 위험·권리 부담 기재', danger: '위험 — 위험 성향으로도 주의', na: '미확인 — 권리 요약 미수집(공개 응답 미포함)' }[sg] || sg));
      if (x.saleReturn !== null && x.saleReturn !== undefined) why.push('📈 매도 수익률 ' + (Math.round(x.saleReturn * 10) / 10) + '% (' + (x.estSaleSrc || '추정') + ' 매도가 기준 · 추정)');
      if (x.rentYield !== null && x.rentYield !== undefined) why.push('🏠 임대 수익률 ' + (Math.round(x.rentYield * 10) / 10) + '% (전월세 실거래 기반 추정)');
      if (x.mb.headroomPct !== null) why.push('💰 입찰 여유 ' + (Math.round(x.mb.headroomPct * 10) / 10) + '% (최대 입찰가 ' + amEok(x.mb.maxBid) + ')');
      if (amEffDday(x) !== null) why.push('⏱ ' + (amEffDday(x) === 0 ? 'D-DAY' : 'D-' + amEffDday(x)) + ' · ' + (ai.bidDate || ''));
      else if (x.dday !== null && x.dday !== undefined && x.dday < 0) why.push('⏱ 기일 미확인 — 수집 스냅샷 기일(' + (ai.bidDate || '') + ') 경과 · 원문 확인');
      h += '<article class="mt-card am-card">';
      h += '<div class="mt-rank">' + (i + 1) + '</div>';
      h += '<div class="mt-score" style="--sc:' + Math.max(0, Math.min(100, r.sc.total)) + '"><span>' + Math.round(r.sc.total) + '</span><em>점</em></div>';
      h += '<div class="mt-main"><div class="mt-name-row"><strong class="mt-name">' + esc(a.name) + '</strong>' +
        '<span class="an-sg an-sg-' + sg + '">' + sgLbl + '</span></div>';
      h += '<div class="mt-meta">' + esc([(window.naiMap.auctionSectorLabel ? window.naiMap.auctionSectorLabel(window.naiMap.auctionSector(a)) : ''), a.region, '감정 ' + (ai.appraisal !== null ? ai.appraisal + '억' : '미확인'), '최저 ' + (ai.minBid !== null ? ai.minBid + '억' : '미확인') + (ai.ratio !== null ? '(' + ai.ratio + '%)' : ''), ai.fails].filter(Boolean).join(' · ')) + '</div>';
      h += '<div class="am-kpis"><span>최대 입찰가 <b>' + amEok(x.mb.maxBid) + '</b></span><span>필요 자기자본 <b>' + amEok(x.out ? x.out.equity : null) + '</b></span><span>월 이자 <b>' + esc(x.out ? x.out.monthlyInt.toLocaleString('ko-KR') + '원' : '-') + '</b></span><span>최저가율 <b>' + (ai.ratio !== null ? ai.ratio + '%' : '-') + '</b></span></div>';
      h += '<div class="mt-why">' + why.map(function (w) { return '<span class="mt-why-i">' + esc(w) + '</span>'; }).join('') + '</div>';
      h += '<div class="am-scbreak">점수 내역: 수익률 ' + r.sc.sRet + ' + 여유 ' + r.sc.hr + ' + 권리 ' + r.sc.sSg + ' + 기일 ' + r.sc.sD + ' + 유찰 ' + r.sc.sF + ' = <b>' + r.sc.total + '</b></div>';
      h += '<div class="mt-addr">' + esc(a.address || '') + '</div>';
      h += '</div><div class="mt-acts">' +
        '<button type="button" class="mini-btn" data-am-rights="' + esc(a.id) + '">⚖️ 권리분석기</button>' +
        '<button type="button" class="mini-btn" data-mt-open="' + esc(a.id) + '">📄 내용 보기</button></div></article>';
    }
    h += '</div>';
    if (L.rows.length > shown) h += '<div class="mt-more"><button type="button" class="btn btn-outline" id="amMore">더 보기 (+' + Math.min(6, L.rows.length - shown) + '건) — ' + shown + '/' + L.rows.length + '</button></div>';
    box.innerHTML = h;
  }

  function amPrompt() {
    var L = AM.last; if (!L) return '';
    var lines = ['[경·공매 실투자금 매칭 — 규칙 점수 상위 후보]',
      '- 실투자금: ' + L.opt.equityEok + '억원 · 지역: ' + L.opt.region + ' · 용도: ' + L.opt.sector + ' · 목적: ' + L.goal + ' · 위험 성향: ' + L.opt.risk,
      '- 요약: ' + L.summary, ''];
    L.rows.slice(0, 8).forEach(function (r, i) {
      var x = r.x, ai = x.ai;
      lines.push((i + 1) + ') ' + x.a.name + ' | ' + (ai.appraisal !== null ? '감정 ' + ai.appraisal + '억' : '') + ' / 최저 ' + (ai.minBid !== null ? ai.minBid + '억' : '') + ' (' + (ai.ratio !== null ? ai.ratio + '%' : '-') + ') | 최대입찰가 ' + amEok(x.mb.maxBid) + ' | 필요자기자본 ' + amEok(x.out ? x.out.equity : null) + ' | 매도수익률 ' + (x.saleReturn !== null ? Math.round(x.saleReturn * 10) / 10 + '%' : '-') + ' | 임대수익률 ' + (x.rentYield !== null ? Math.round(x.rentYield * 10) / 10 + '%' : '-') + ' | 입찰여유 ' + (x.mb.headroomPct !== null ? Math.round(x.mb.headroomPct * 10) / 10 + '%' : '-') + ' | 권리 ' + ({ safe: '안전', warn: '주의', caution: '경고', danger: '위험', na: '미확인' }[x.sf.gradeKey] || '') + ' | 기일 ' + (ai.dday !== null ? 'D-' + ai.dday : '미확인') + ' | 점수 ' + r.sc.total);
    });
    lines.push('', '[요청] 위 후보 3~5건을 골라 “왜 이 물건이 이 실투자금에 맞는지”를 수익률·입찰 여유·권리 안전성·기일 순서로 3줄 이내씩 설명하고, 걸러진 물건이 있다면 그 이유를 한 줄로 요약해 주세요. 데이터 등급(실거래/공표/추정/미확인)을 함께 표시하세요.');
    return lines.join('\n');
  }
  function amCopyPrompt() {
    var t = amPrompt();
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast('매칭 프롬프트를 복사했습니다.'); }, function () { toast('복사 실패 — 직접 선택해 주세요.', true); });
    else toast('복사 기능을 쓸 수 없습니다.', true);
  }
  function amAskAi() {
    var L = AM.last; if (!L || AM.aiBusy) return;
    var CFG2 = window.NAI_MAP_CONFIG || {};
    var tok = ''; try { tok = localStorage.getItem((CFG2.STORAGE_PREFIX || 'nai-map') + ':token:v1') || ''; } catch (e) { /* noop */ }
    if (!tok) { amCopyPrompt(); toast('회원 로그인 세션이 없어 AI 요약 대신 프롬프트를 복사했습니다.', true); return; }
    AM.aiBusy = true;
    var btn = $('#amAiBtn'); if (btn) btn.disabled = true;
    fetch(CFG2.SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'ai_analyze', token: tok, prompt: amPrompt(), provider: 'auto', mode: 'match', system: '당신은 경·공매 투자 검토 보조입니다. 제공된 후보와 규칙 점수만 근거로 설명하고, 없는 값을 만들지 마세요. 데이터 등급(실거래/공표/추정/미확인)을 표시하세요.', scope: 'match' }) })
      .then(function (r) { return r.json(); }).then(function (j) {
        AM.aiBusy = false; if (btn) btn.disabled = false;
        if (j && j.ok && j.text) { L.aiHtml = esc(j.text).replace(/\n/g, '<br>'); amPaint(); }
        else { amCopyPrompt(); toast('AI 요약을 쓰지 못해 프롬프트를 복사했습니다.', true); }
      }).catch(function () { AM.aiBusy = false; if (btn) btn.disabled = false; amCopyPrompt(); toast('AI 서버에 닿지 못해 프롬프트를 복사했습니다.', true); });
  }

  function show() {
    var host = $('#matchView');
    if (!host) return;
    if (isAuctionMode()) {
      if (!AM.built || host.dataset.amcount !== String(assets().length)) renderAuctionShell();
      return;
    }
    if (!S.built || host.dataset.count !== String(assets().length)) {
      renderShell();
      if (S.q && S.results.length) { renderParsed(S.parsed); renderResults(); }
    }
  }

  window.NAI_MATCH = { show: show, run: run, parse: parseQuery, score: scoreAsset, query: runQuery, areaOf: areaOf, priceOf: priceOf,
    /* 🔨 경·공매 AI매칭 (2026-12-20) */ auctionRun: function () { amRun(); return AM.last; },
    /* 🎯 매수인 타깃(호텔→Hotel Op.Co · DC→DC Op.Co · 그 밖→임차사 투자자) (2026-12-19) */
    siTargetOf: siTargetOf,
    /* 🧭 판정 근거·단계 점검 (2026-12-16) — 다른 화면·AI 프롬프트가 같은 값을 읽습니다 */
    evidenceOf: evidenceOf,
    evidenceByDeal: function (dealId) {
      var E = window.NAI_INV_EVIDENCE, D = window.NAI_DEALSTEPS;
      if (!E || !E.dealOf) return null;
      var d = E.dealOf(dealId);
      if (!d) return null;
      var out = { deal: dealId, need: d.need || null, asof: d.asof };
      try {
        if (E.canSee && E.canSee()) {
          out.candidates = E.candidates(dealId, { includeSecond: true }) || [];
          out.one = (E.candidates(dealId, {}) || []).length;
        }
      } catch (e) { /* noop */ }
      if (D && D.keys) out.keys = D.keys(dealId);
      return out;
    },
    /* ai.js 가 프롬프트를 만들 때 쓰는 현재 조건·후보 (2026-11-28) */
    context: function () { return { q: S.q, parsed: S.parsed, results: S.results || [], total: S.total }; } };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { /* lazy */ });
})();
