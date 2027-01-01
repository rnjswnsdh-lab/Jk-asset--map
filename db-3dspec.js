/* =========================================================================
   딜브릿지 (DealBridge) — 3D 스펙 정규화 (2027-01-01, 실내외 3D 시뮬레이션)
   -------------------------------------------------------------------------
   딜브릿지 물건(assets 행: 오피스·물류·호텔·데이터센터·리테일·주거·지산 등)의
   규모·면적 표기(scale_info)와 facts 를 실내외 3D 시뮬레이션(db-3d-sim.js)이
   쓰는 하나의 스펙(spec)으로 정리합니다. (캐피탈마켓·NBL 3D 스펙 규칙을 딜브릿지 필드에 맞춤)

   · 값이 없는 항목은 null 로 둡니다. 임의의 숫자를 만들지 않습니다.
   · 연면적·대지면적은 규모 문구(scale_info)와 facts(연면적·대지면적)에서만 읽습니다.
   · 층수는 규모 문구 표기('지하6~지상24층'·'B5~7F' 등)에서 읽습니다.
   · 층고·층수처럼 매스 높이에 반드시 필요한 값만 '가정'으로 명시하고
     assumed 에 적습니다(오피스 4.0m, 물류 10m(저온 12m) 등).
   · DEM(표고) 조회는 Open-Meteo Elevation(공개·CORS 허용)을 씁니다.
     실패하면 경사를 꾸미지 않고 평지(Δh=0)로 둡니다.
   ========================================================================= */
(function () {
  'use strict';
  var PY = 3.305785;
  var DEM_KEY = 'nai-map:dem:v1:';

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = parseFloat(String(v).replace(/,/g, ''));
    return isFinite(n) ? n : null;
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function round(v, d) { var p = Math.pow(10, d || 0); return Math.round(v * p) / p; }
  function fmtInt(v) { return (v === null || v === undefined || !isFinite(+v)) ? '—' : Math.round(+v).toLocaleString('ko-KR'); }
  function fmt1(v) { return (v === null || v === undefined || !isFinite(+v)) ? '—' : (Math.round(+v * 10) / 10).toLocaleString('ko-KR', { maximumFractionDigits: 1 }); }
  function fmt2(v) { return (v === null || v === undefined || !isFinite(+v)) ? '—' : (Math.round(+v * 100) / 100).toLocaleString('ko-KR', { maximumFractionDigits: 2 }); }

  /* '3만3,868평' · '12만 9,390㎡' 같은 만 단위 표기를 숫자로 편 자유 문자열 */
  function manExpand(s) {
    return String(s == null ? '' : s)
      .replace(/(\d+(?:\.\d+)?)\s*만\s*(\d[\d,]*(?:\.\d+)?)/g, function (_, a, b) {
        return String(Math.round((parseFloat(a) * 10000 + parseFloat(b.replace(/,/g, ''))) * 100) / 100);
      })
      .replace(/(\d+(?:\.\d+)?)\s*만/g, function (_, a) { return String(Math.round(parseFloat(a) * 10000 * 100) / 100); });
  }
  /* 문자열에서 ㎡(m2) 값 */
  function m2FromText(s) {
    var t = manExpand(s);
    var m = t.match(/([\d,]+(?:\.\d+)?)\s*(?:㎡|m2|m²|제곱미터)/i);
    return m ? parseFloat(m[1].replace(/,/g, '')) : null;
  }
  /* 문자열에서 평 값 */
  function pyFromText(s) {
    var t = manExpand(s);
    var m = t.match(/([\d,]+(?:\.\d+)?)\s*(?:평|py)(?![a-z])/i);
    return m ? parseFloat(m[1].replace(/,/g, '')) : null;
  }
  /* '…대지 …' 구간만 뽑기 — 연면적 문구와 섞이지 않게 */
  function segAfter(text, kw) {
    var t = String(text == null ? '' : text);
    var i = t.indexOf(kw);
    if (i < 0) return '';
    var rest = t.slice(i + kw.length);
    var cut = rest.indexOf('·');
    return cut >= 0 ? rest.slice(0, cut) : rest;
  }

  /* 층수 — '지상1~4층' '지하2층/지상4층' '지하1~지상4층' 'B2~4F' '최고 3층' '1층' 등 */
  function parseFloors(text) {
    var t = String(text == null ? '' : text);
    var above = null, below = null, m;
    var SEP = '\\s*[~∼\\-–]\\s*';
    /* 지하 N ~ 지상 M */
    var r1 = new RegExp('지하\\s*(\\d+)\\s*(?:층)?' + SEP + '(?:지상\\s*)?(\\d+)\\s*층');
    if ((m = t.match(r1))) { below = +m[1]; above = +m[2]; }
    /* 지상 N ~ M (또는 지상 N ~ 지상 M) */
    if (above === null) {
      var r2 = new RegExp('지상\\s*(\\d+)\\s*(?:층)?' + SEP + '(?:지상\\s*)?(\\d+)\\s*층');
      if ((m = t.match(r2))) above = Math.max(+m[1], +m[2]);
    }
    /* 지하 N ~ M */
    if (below === null) {
      var r3 = new RegExp('지하\\s*(\\d+)\\s*(?:층)?' + SEP + '(?:지하\\s*)?(\\d+)\\s*층');
      if ((m = t.match(r3))) below = Math.max(+m[1], +m[2]);
    }
    /* B2~4F · B1~6F */
    if ((m = t.match(/B\s*(\d+)\s*[~∼\-–]\s*(\d+)\s*F/i))) {
      if (below === null) below = +m[1];
      if (above === null) above = +m[2];
    }
    /* 단일 표기 — 여러 동이 나열되면 가장 높은 층 */
    if (above === null) {
      var mas = t.match(/지상\s*(\d+)\s*층/g) || [];
      for (var ai = 0; ai < mas.length; ai++) { var av = +mas[ai].match(/\d+/)[0]; if (above === null || av > above) above = av; }
    }
    if (below === null) {
      var mbs = t.match(/지하\s*(\d+)\s*층/g) || [];
      for (var bi = 0; bi < mbs.length; bi++) { var bv = +mbs[bi].match(/\d+/)[0]; if (below === null || bv > below) below = bv; }
    }
    if (above === null) {
      var mg = t.match(/(?:^|[\s·,/(])(\d{1,2})\s*층/);
      if (mg) above = +mg[1];
    }
    if (above !== null) above = clamp(above, 1, 40);
    if (below !== null) below = clamp(below, 0, 10);
    return { above: above, below: below };
  }

  /* 온도 — 상온/저온(냉동·냉장)/복합 */
  function tempOf(text) {
    var s = String(text == null ? '' : text);
    var cold = /저온|냉동|냉장/.test(s), warm = /상온/.test(s);
    if (/복합/.test(s)) return '복합';
    if (cold && warm) return '복합';
    if (cold) return '저온';
    if (warm) return '상온';
    return '';
  }
  /* 층고·천장고 — '층고 10m' '천장 9.6m' '유효고 10m' '높이 12m' */
  function heightOf(text) {
    var t = String(text == null ? '' : text);
    var m = t.match(/(?:층고|천장고?|유효고|높이)\s*(?:약\s*)?(\d+(?:\.\d+)?)\s*m/i);
    return m ? parseFloat(m[1]) : null;
  }
  function docksOf(text) {
    var t = String(text == null ? '' : text);
    var m = t.match(/(?:접안\s*)?도크\s*(\d+)\s*(?:개소|개|베이|면)?/);
    return m ? Math.round(+m[1]) : null;
  }
  function coldRatioOf(temp) {
    if (temp === '저온') return 1;
    if (temp === '복합') return 0.5;
    return 0;
  }

  /* ── 건물 용도별 기본값 — 스펙에 없는 값의 '가정' (매스 높이·형태에만 사용) ──
     · 층고: 오피스는 개략 매스와 같은 표준 층고 4.0m, 나머지도 용도별 통상치입니다.
     · 층수: 규모 문구에 층수가 없고 대지도 없을 때만 쓰는 기본 층수입니다(물류 창고=1층). */
  var SEC_FH = { '오피스': 4.0, '호텔': 3.6, '데이터센터': 6.0, '리테일': 4.5, '주거': 3.0, '골프': 4.0 };
  var SEC_FLOORS = { '오피스': 15, '물류': 1, '호텔': 10, '데이터센터': 4, '리테일': 4, '주거': 12, '골프': 1 };
  var SEC_LABEL = { '오피스': '오피스', '물류': '물류', '호텔': '호텔', '데이터센터': '데이터센터', '리테일': '리테일', '주거': '주거', '골프': '골프' };

  /* ── 딜브릿지 물건(assets 행) → 스펙 ─────────────────────────────────────
     · 규모 문구 scale_info 와 facts(연면적·대지면적·건폐율/용적률·용도지역)만 씁니다.
     · 값이 없으면 null 로 두고, 매스에 꼭 필요한 층수·층고만 '가정'으로 남깁니다. */
  var SEC_BY_CODE = {
    office: '오피스', logistics: '물류', hotel: '호텔', datacenter: '데이터센터',
    retail: '리테일', living: '주거', kic: '지식산업센터', senior: '시니어하우징',
    golf: '골프', land: '토지'
  };
  function factList(x) {
    var f = x && x.facts;
    if (typeof f === 'string') { try { f = JSON.parse(f); } catch (e) { f = []; } }
    return Array.isArray(f) ? f : [];
  }
  function factVal(fs, names) {
    for (var i = 0; i < names.length; i++) {
      for (var j = 0; j < fs.length; j++) {
        var f = fs[j]; if (!f) continue;
        if (String(f.label || f.l || '').trim() === names[i]) return String(f.value != null ? f.value : (f.v != null ? f.v : '')).trim();
      }
    }
    return '';
  }
  function areaM2(v) {
    if (v == null || v === '') return null;
    var m2 = m2FromText(v); if (m2 !== null && m2 > 0) return m2;
    var py = pyFromText(v); if (py !== null && py > 0) return py * PY;
    return null;
  }
  function landFromScale(s) {
    var t = String(s || '');
    var pref = t.match(/(?:대지면적|대지|사업지|부지|토지|매입면적)[^0-9]{0,6}([\d,\.]+)\s*(평|㎡)/);
    if (pref) { var v = parseFloat(pref[1].replace(/,/g, '')); return pref[2] === '평' ? v * PY : v; }
    /* 키워드가 없으면 '·'로 나눈 구간 중 면적 종류(연면적·매각면적·건축면적 등)가 아닌 구간의
       첫 면적만 대지로 봅니다. 괄호 안 '(2만204평)' 같은 연면적 환산값은 건너뜁니다. */
    var segs = t.split('·');
    for (var i = 0; i < segs.length; i++) {
      var sg = segs[i].replace(/\([^)]*\)/g, ' ');
      if (/(연면적|건축면적|전용면적|공급면적|임대면적|분양면적|매각면적|기존 건물)/.test(sg)) continue;
      var mm = sg.match(/([\d,\.]+)\s*(평|㎡)/);
      if (!mm) continue;
      var val = parseFloat(mm[1].replace(/,/g, ''));
      return mm[2] === '평' ? val * PY : val;
    }
    return null;
  }
  function farBcrFromText(t) {
    var s = String(t || ''); var m = s.match(/(\d+(?:\.\d+)?)\s*%?\s*\/\s*(\d+(?:\.\d+)?)\s*%?/);
    if (m) return { bcr: parseFloat(m[1]), far: parseFloat(m[2]) };
    return null;
  }

  function fromAsset(raw, opts) {
    var x = raw || {};
    opts = opts || {};
    var code = String(x.sector || '').toLowerCase();
    var sec = SEC_BY_CODE[code] || (SEC_LABEL[code] ? code : (SEC_LABEL[x.sector] ? x.sector : ''));
    var isLogi = sec === '물류';
    var isGolf = sec === '골프';
    var scaleTxt = String(x.scale_info || x.scale || '');
    var fs = factList(x);
    var spec = {
      origin: 'asset', key: String(x.id || ''), type: 'asset', sec: sec, id: x.id || '',
      name: x.name || x.id || '물건',
      address: x.address || x.region || '', status: x.status || '', scale: scaleTxt,
      lat: num(x.lat != null && x.lat !== '' ? x.lat : opts.lat), lng: num(x.lng != null && x.lng !== '' ? x.lng : opts.lng),
      landM2: null, landPy: null, gfaM2: null, gfaPy: null, basementM2: null,
      footprintM2: null, floorsAbove: null, floorsBelow: 0, fh: null, clearH: null,
      bcr: null, far: null, zoneName: '',
      temp: '', coldRatio: 0,
      docks: null, dockPitch: 3.8, apronD: 32,
      rampNeeded: false, rampLen: null, rampType: '', rampWidth: 9, rampLevels: 0,
      parkSlots: null,
      grades: {}, basis: [], assumed: [], gate: ''
    };
    spec.zoneName = factVal(fs, ['용도지역']);

    /* 연면적 — 규모 문구 '연면적'(시트 정본) → facts '연면적' */
    var gSrc = '';
    var gSeg = segAfter(scaleTxt, '연면적');
    var gm = areaM2(gSeg);
    if (gm !== null) { spec.gfaM2 = gm; gSrc = '규모(DB) 연면적 표기'; }
    if (spec.gfaM2 === null) {
      var gVal = factVal(fs, ['연면적']); var gM2 = areaM2(gVal);
      if (gM2 !== null) { spec.gfaM2 = gM2; gSrc = 'facts 연면적'; }
    }
    if (spec.gfaM2 !== null) spec.gfaPy = spec.gfaM2 / PY;

    /* 대지면적 — 규모 문구 '대지·부지·토지'(시트 정본) → facts '대지면적' */
    var lM2 = landFromScale(scaleTxt);
    var lSrc = lM2 !== null ? '규모(DB) 대지 표기' : '';
    if (lM2 === null) {
      var lVal = factVal(fs, ['대지면적', '대지', '면적(대지/건물)']); var lf = areaM2(lVal);
      if (lf !== null) { lM2 = lf; lSrc = 'facts 대지면적'; }
    }
    if (lM2 === null && (isGolf || sec === '토지')) {
      var gv = factVal(fs, ['면적(평)', '면적']);
      var gm2 = areaM2(gv);
      if (gm2 !== null) { lM2 = gm2; lSrc = 'facts 면적'; }
    }
    if (lM2 !== null) { spec.landM2 = lM2; spec.landPy = lM2 / PY; }

    /* 층수 — 규모 문구 → facts('규모'·'층수') */
    var fTxt = [scaleTxt, factVal(fs, ['규모']), factVal(fs, ['층수', '지상층수']), factVal(fs, ['주용도'])].join(' ');
    var fl = parseFloors(scaleTxt);
    if (fl.above === null && fl.below === null) fl = parseFloors(fTxt);
    spec.floorsAbove = fl.above; spec.floorsBelow = fl.below || 0;

    /* 건폐율·용적률 — facts '건폐율 / 용적률' 등 */
    var fbTxt = factVal(fs, ['건폐율 / 용적률', '건폐율/용적률']);
    var fb = fbTxt ? farBcrFromText(fbTxt) : null;
    if (!fb) {
      var fOnly = parseFloat(String(factVal(fs, ['용적률'])).replace(/[^\d.]/g, ''));
      var bOnly = parseFloat(String(factVal(fs, ['건폐율'])).replace(/[^\d.]/g, ''));
      if (isFinite(fOnly) && fOnly > 0) spec.far = fOnly;
      if (isFinite(bOnly) && bOnly > 0) spec.bcr = bOnly;
    } else { spec.bcr = fb.bcr; spec.far = fb.far; }

    /* 물류만 상온/저온·도크·층고를 스펙에 담습니다 */
    var factTxt = fs.map(function (f) { return f ? (String(f.label || '') + ' ' + String(f.value != null ? f.value : '')) : ''; }).join(' ');
    if (isLogi) {
      var tSrc = [scaleTxt, x.sub_type || '', x.name || '', factVal(fs, ['온도', '보관온도', '상온/저온', '자산유형', '주용도', '규모', '구분'])].join(' ');
      var tp = tempOf(tSrc);
      if (!tp) tp = tempOf(factTxt);
      spec.temp = tp; spec.coldRatio = coldRatioOf(tp);
      var dk = docksOf(scaleTxt + ' ' + factTxt);
      if (dk !== null && dk > 0 && dk <= 300) spec.docks = dk;
      var hh = heightOf(scaleTxt + ' ' + factTxt);
      if (hh !== null && hh >= 4 && hh <= 20) { spec.fh = hh; spec.clearH = round(Math.max(3, hh - 1.3), 1); }
    }

    spec.grades.area = spec.gfaM2 ? '확인(DB 공개값)' : '미확인';
    spec.grades.land = spec.landM2 ? '확인(DB 공개값)' : '미확인';
    spec.grades.floors = spec.floorsAbove ? '확인(DB 표기)' : '미확인';
    spec.grades.temp = spec.temp ? '확인(DB 표기)' : '미확인';
    spec.grades.fh = spec.fh ? '확인(DB 표기)' : '가정';

    if (spec.gfaM2) spec.basis.push('연면적 ' + fmtInt(spec.gfaPy) + '평 (' + fmtInt(spec.gfaM2) + '㎡) · ' + gSrc);
    if (spec.landM2) spec.basis.push('대지 ' + fmtInt(spec.landPy) + '평 (' + fmtInt(spec.landM2) + '㎡) · ' + lSrc);
    if (spec.floorsAbove) spec.basis.push('지상 ' + spec.floorsAbove + '층' + (spec.floorsBelow ? ' / 지하 ' + spec.floorsBelow + '층' : '') + ' · 규모 표기');
    if (spec.fh) spec.basis.push('층고 ' + fmt1(spec.fh) + 'm · 표기값');
    if (spec.temp) spec.basis.push(spec.temp + ' · 표기값');
    if (spec.far) spec.basis.push('용적률 ' + fmt1(spec.far) + '%' + (spec.bcr ? ' · 건폐율 ' + fmt1(spec.bcr) + '%' : ''));

    /* 풋프린트 추정 — 연면적 ÷ 지상 층수. 층수·대지가 없으면 가정을 남깁니다. */
    if (spec.gfaM2) {
      var fa = spec.floorsAbove;
      if (!fa) {
        if (spec.landM2) {
          fa = clamp(Math.ceil(spec.gfaM2 / Math.max(1, spec.landM2 * 0.5) - 1e-6), 1, 40);
          spec.assumed.push('층수 미기재 — 대지의 50% 건폐 가정으로 ' + fa + '층 역산');
        } else {
          fa = SEC_FLOORS[sec] || 1;
          spec.assumed.push('층수 미기재 — ' + (SEC_LABEL[sec] || '건물') + ' 기본 ' + fa + '층 가정');
        }
        spec.floorsAbove = fa;
        spec.grades.floors = '가정';
      }
      var fp = spec.gfaM2 / fa;
      if (spec.landM2 && fp > spec.landM2 * 0.95) {
        fp = spec.landM2 * 0.95;
        spec.assumed.push('건축면적이 대지의 95%를 넘어 대지 기준으로 제한');
      }
      spec.footprintM2 = fp;
    }

    /* 층고 기본값(스펙에 없으면 가정 — 패널·시뮬레이션 배지에 표시) */
    if (!spec.fh) {
      var fhDef = isLogi ? (spec.temp === '저온' ? 12 : 10) : (SEC_FH[sec] || 4.0);
      spec.fh = fhDef;
      spec.clearH = round(spec.fh - 1.3, 1);
      spec.assumed.push('층고 미기재 — ' + (SEC_LABEL[sec] || '건물') + (isLogi ? (spec.temp === '저온' ? ' 저온 12m' : ' 상온 10m') : ' ' + fmt1(fhDef) + 'm') + ' 가정');
    }
    if (isLogi && !spec.temp) { spec.temp = '상온'; spec.coldRatio = 0; spec.assumed.push('상·저온 구분 미기재 — 상온 가정'); }

    return spec;
  }

  /* ══════════════════════════════════════════════════════════════════════
     DEM · 지형 표고 — 키 없이 브라우저에서 부르는 공개 DEM (2027-01-01)
     ----------------------------------------------------------------------
     provider 구조 (window.NAI_MAP_CONFIG.terrain 또는 window.NAI_3D_TERRAIN 로 설정):
       { provider: 'auto' | 'terrarium' | 'open-meteo' | 'vworld',
         vworldKey: '', vworldDomain: '' }
     · terrarium   AWS Open Data Terrarium 고도 타일 (30m급 · 키 없음 · CORS 허용)
                   https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png
                   高 = (R*256 + G + B/256) − 32768 (m)
     · open-meteo  Open-Meteo Elevation (Copernicus GLO-90 · 90m · 키 없음 · CORS 허용)
                   https://api.open-meteo.com/v1/elevation?latitude=..&longitude=..
     · vworld      브이월드 DEM/WMTS 슬롯 — 키가 발급되면(설정의 terrain.vworldKey)
                   설정에 키·도메인만 넣으면 이 provider 가 먼저 호출됩니다(키 미설정 시 자동 건너뜀).
                   ※ 다른 도메인 전용 키는 넣지 않습니다.
     · 모두 실패하면 ok:false — 경사를 꾸미지 않고 평지(Δh=0)로 둡니다.
     ══════════════════════════════════════════════════════════════════════ */
  function terrConfig() {
    var c = (typeof window !== 'undefined' && (window.NAI_3D_TERRAIN || (window.NAI_MAP_CONFIG && window.NAI_MAP_CONFIG.terrain))) || {};
    return { provider: String(c.provider || 'auto'), vworldKey: String(c.vworldKey || ''), vworldDomain: String(c.vworldDomain || '') };
  }
  function lon2tile(lon, z) { return (lon + 180) / 360 * Math.pow(2, z); }
  function lat2tile(lat, z) { var r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z); }
  function gridOffsets(span, n) {
    var xs = [], zs = [], half = span / 2;
    for (var i = 0; i < n; i++) { xs.push(-half + span * i / (n - 1)); zs.push(-half + span * i / (n - 1)); }
    return { xs: xs, zs: zs };
  }
  /* 격자 표고(절대 해발 m, z행 우선 n×n) → 요약 통계. hs 는 기준면(평균) 상대 높이 */
  function summarize(elev, n, xs, zs, span) {
    var mn = Infinity, mx = -Infinity, sum = 0, i, k = elev.length;
    for (i = 0; i < k; i++) { var v = +elev[i]; if (!isFinite(v)) continue; if (v < mn) mn = v; if (v > mx) mx = v; sum += v; }
    if (!isFinite(mn)) return null;
    var mean = sum / k;
    /* 평균 경사도 — 격자 셀별 중심차분 기울기 크기의 평균 */
    var step = span / (n - 1), gsum = 0, gcount = 0, sx = 0, sz = 0;
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var c0 = Math.max(0, c - 1), c1 = Math.min(n - 1, c + 1), r0 = Math.max(0, r - 1), r1 = Math.min(n - 1, r + 1);
        var dz = (c1 - c0) * step, dr = (r1 - r0) * step;
        var gx = (elev[r * n + c1] - elev[r * n + c0]) / (dz || 1);
        var gz = (elev[r1 * n + c] - elev[r0 * n + c]) / (dr || 1);
        gsum += Math.sqrt(gx * gx + gz * gz); gcount++;
        sx += gx; sz += gz;
      }
    }
    var hs = [], dh = mx - mn;
    for (i = 0; i < k; i++) hs.push(Math.round((elev[i] - mean) * 100) / 100);
    var mgx = gcount ? sx / gcount : 0, mgz = gcount ? sz / gcount : 0, mgl = Math.sqrt(mgx * mgx + mgz * mgz);
    return {
      n: n, elev: elev.map(function (v) { return Math.round(v * 10) / 10; }), hs: hs,
      minElev: Math.round(mn * 10) / 10, maxElev: Math.round(mx * 10) / 10, meanElev: Math.round(mean * 10) / 10,
      dh: Math.round(dh * 10) / 10, slopePct: Math.round((gcount ? gsum / gcount : 0) * 1000) / 10,
      dirX: mgl > 1e-9 ? Math.round(mgx / mgl * 1000) / 1000 : 0, dirZ: mgl > 1e-9 ? Math.round(mgz / mgl * 1000) / 1000 : 1
    };
  }

  /* ── provider: AWS Terrarium 고도 타일 (30m급) ── */
  function provTerrarium(lat, lng, span, n, cb) {
    var half = span / 2;
    var dLat = 1 / 110574, dLng = 1 / (111320 * Math.cos(lat * Math.PI / 180));
    var latN = lat + half * dLat, latS = lat - half * dLat, lngW = lng - half * dLng, lngE = lng + half * dLng;
    var cosLat = Math.cos(lat * Math.PI / 180);
    /* 셀당 6px 이상 되도록 확대 수준 선택 */
    var mppTarget = span / (n * 6);
    var z = Math.ceil(Math.log2(40075016.686 * cosLat / (256 * Math.max(1, mppTarget))));
    z = clamp(z, 10, 14);
    var tries = 0;
    function tilesFor(zz) {
      var x0 = Math.floor(lon2tile(lngW, zz)), x1 = Math.floor(lon2tile(lngE, zz));
      var y0 = Math.floor(lat2tile(latN, zz)), y1 = Math.floor(lat2tile(latS, zz));
      return { x0: x0, x1: x1, y0: y0, y1: y1, nx: x1 - x0 + 1, ny: y1 - y0 + 1 };
    }
    var t = tilesFor(z);
    while (t.nx * t.ny > 9 && z > 8 && tries < 4) { z--; t = tilesFor(z); tries++; }
    if (t.nx * t.ny > 9) { cb({ ok: false, error: '타일 범위 초과' }); return; }
    var jobs = [];
    for (var ty = t.y0; ty <= t.y1; ty++) for (var tx = t.x0; tx <= t.x1; tx++) jobs.push([tx, ty]);
    if (typeof fetch !== 'function' || typeof document === 'undefined') { cb({ ok: false, error: '브라우저 아님' }); return; }
    Promise.all(jobs.map(function (xy) {
      var u = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/' + z + '/' + xy[0] + '/' + xy[1] + '.png';
      return fetch(u, { mode: 'cors' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); });
    })).then(function (blobs) {
      return Promise.all(blobs.map(function (b) {
        if (typeof createImageBitmap === 'function') return createImageBitmap(b);
        return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = URL.createObjectURL(b); });
      }));
    }).then(function (imgs) {
      var cv = document.createElement('canvas');
      cv.width = t.nx * 256; cv.height = t.ny * 256;
      var cx = cv.getContext('2d');
      for (var i = 0; i < jobs.length; i++) cx.drawImage(imgs[i], (jobs[i][0] - t.x0) * 256, (jobs[i][1] - t.y0) * 256, 256, 256);
      var data = cx.getImageData(0, 0, cv.width, cv.height).data;
      var g = gridOffsets(span, n), elev = [];
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          var la = lat - g.zs[r] * dLat, lo = lng + g.xs[c] * dLng;
          var px = Math.floor(lon2tile(lo, z) * 256 - t.x0 * 256);
          var py = Math.floor(lat2tile(la, z) * 256 - t.y0 * 256);
          px = clamp(px, 0, cv.width - 1); py = clamp(py, 0, cv.height - 1);
          var o = (py * cv.width + px) * 4;
          elev.push((data[o] * 256 + data[o + 1] + data[o + 2] / 256) - 32768);
        }
      }
      var s = summarize(elev, n, g.xs, g.zs, span);
      if (!s) { cb({ ok: false, error: '표고 해석 실패' }); return; }
      s.ok = true; s.provider = 'terrarium'; s.providerLabel = 'AWS Terrarium DEM'; s.resolutionM = Math.round(40075016.686 * cosLat / (256 * Math.pow(2, z)) * 10) / 10;
      s.zoom = z; s.xs = g.xs; s.zs = g.zs; s.span = span; s.at = Date.now();
      cb(s);
    }).catch(function (e) { cb({ ok: false, error: (e && e.message) ? e.message : 'terrarium 실패' }); });
  }

  /* ── provider: Open-Meteo Elevation (Copernicus GLO-90 · 90m) ── */
  function provOpenMeteo(lat, lng, span, n, cb) {
    if (typeof fetch !== 'function') { cb({ ok: false, error: 'fetch 없음' }); return; }
    var dLat = 1 / 110574, dLng = 1 / (111320 * Math.cos(lat * Math.PI / 180));
    var g = gridOffsets(span, n), lats = [], lngs = [];
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      lats.push((lat - g.zs[r] * dLat).toFixed(6));
      lngs.push((lng + g.xs[c] * dLng).toFixed(6));
    }
    var url = 'https://api.open-meteo.com/v1/elevation?latitude=' + lats.join(',') + '&longitude=' + lngs.join(',');
    var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var to = setTimeout(function () { try { if (ctl) ctl.abort(); } catch (e) { } }, 9000);
    fetch(url, ctl ? { signal: ctl.signal } : undefined).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      clearTimeout(to);
      var el = (j && j.elevation) || [];
      if (el.length < n * n) throw new Error('표고 개수 부족');
      for (var i = 0; i < n * n; i++) if (!isFinite(+el[i])) throw new Error('표고 값 오류');
      var s = summarize(el.slice(0, n * n).map(function (v) { return +v; }), n, g.xs, g.zs, span);
      if (!s) throw new Error('표고 해석 실패');
      s.ok = true; s.provider = 'open-meteo'; s.providerLabel = 'Open-Meteo Copernicus DEM'; s.resolutionM = 90;
      s.xs = g.xs; s.zs = g.zs; s.span = span; s.at = Date.now();
      cb(s);
    }).catch(function (err) {
      clearTimeout(to);
      cb({ ok: false, error: (err && err.message) ? err.message : 'open-meteo 실패' });
    });
  }

  /* ── provider 슬롯: 브이월드 (키 발급 후 연결) ──
     브이월드 키가 생기면 config 의 terrain.vworldKey 에 넣으면
     이 provider 가 먼저 시도됩니다. 지금은 키 미설정 → 건너뛰고 공개 DEM 으로 자동 폴백. */
  function provVworld(lat, lng, span, n, cb) {
    var cfg = terrConfig();
    if (!cfg.vworldKey) { cb({ ok: false, error: '브이월드 키 미설정', skip: true }); return; }
    cb({ ok: false, error: '브이월드 DEM 연동 슬롯 — 키 등록 후 사용' });
  }

  var TERR_PROVIDERS = { terrarium: provTerrarium, 'open-meteo': provOpenMeteo, vworld: provVworld };

  function demCacheGet(key) {
    try { var o = JSON.parse(localStorage.getItem(DEM_KEY + key) || 'null'); return (o && o.at && (Date.now() - o.at) < 30 * 86400 * 1000) ? o : null; }
    catch (e) { return null; }
  }
  function demCacheSet(key, data) {
    try { localStorage.setItem(DEM_KEY + key, JSON.stringify(data)); } catch (e) { /* 저장소 차단 시 캐시 없음 */ }
  }
  /* 부지 표고 격자 조회 — spanM: 표고를 샘플링할 정사각형 한 변(m), n: 격자 점 수(홀수 권장) */
  function fetchTerrainGrid(lat, lng, spanM, n, cb, pref) {
    var la = num(lat), ln = num(lng);
    if (la === null || ln === null || Math.abs(la) < 0.01 || Math.abs(ln) < 0.01) { cb({ ok: false, error: '좌표 없음' }); return; }
    n = n || 7;
    var span = clamp(Math.round(num(spanM) || 240), 60, 900);
    var cfg = terrConfig();
    /* pref: 물건 유형에 따른 우선 provider — 도심(오피스·호텔 등)은 표면 모델(건물 높이 포함)이 아닌
       지형 DEM 인 Open-Meteo(Copernicus GLO-90)를 먼저 씁니다. 없으면 기존 순서. */
    var chain = pref ? [pref, 'open-meteo', 'terrarium'] : (cfg.provider === 'auto' || !cfg.provider ? ['vworld', 'terrarium', 'open-meteo'] : [cfg.provider, 'terrarium', 'open-meteo']);
    var seenP = {};
    chain = chain.filter(function (p) { if (!TERR_PROVIDERS[p] || seenP[p]) return false; seenP[p] = 1; return true; });
    var key = 'g|' + la.toFixed(5) + ',' + ln.toFixed(5) + '|' + span + '|' + n + '|' + (pref || cfg.provider) + '|' + (cfg.vworldKey ? 'vw' : '');
    var hit = demCacheGet(key);
    if (hit && hit.ok) { hit.cached = true; setTimeout(function () { cb(hit); }, 0); return; }
    var idx = 0, errs = [];
    function next() {
      if (idx >= chain.length) { cb({ ok: false, error: errs.join(' / ') || 'DEM 조회 실패' }); return; }
      var p = chain[idx++];
      TERR_PROVIDERS[p](la, ln, span, n, function (res) {
        if (res && res.ok) { demCacheSet(key, res); cb(res); return; }
        if (res && res.error) errs.push(p + ': ' + res.error);
        next();
      });
    }
    next();
  }
  /* 대지 크기(㎡) 기준 표고 격자 한 변 — 대지 한 변의 약 1.4배(여유 포함), 60~900m */
  function demSpan(landM2, footprintM2) {
    var S = landM2 > 0 ? Math.sqrt(landM2) : (footprintM2 > 0 ? Math.sqrt(footprintM2) * 2.2 : 0);
    return clamp(Math.round(S * 1.4), 60, 900);
  }
  /* 수동 경사(경사 % · 방향)를 같은 격자 형식(hs)으로 합성 — DEM 없이 슬라이더로 보정할 때 */
  function syntheticGrid(span, n, slopePct, dirX, dirZ) {
    var g = gridOffsets(span, n), tan = (slopePct || 0) / 100, hs = [];
    var dX = +dirX || 0, dZ = +dirZ || 0, dl = Math.sqrt(dX * dX + dZ * dZ);
    if (dl > 1e-6) { dX /= dl; dZ /= dl; } else { dX = 0; dZ = 1; }
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) hs.push(Math.round(tan * (g.xs[c] * dX + g.zs[r] * dZ) * 100) / 100);
    return { n: n, xs: g.xs, zs: g.zs, hs: hs, span: span, slopePct: slopePct, dh: Math.round(tan * (Math.abs(dX) + Math.abs(dZ)) * span * 10) / 10, provider: 'manual' };
  }

  window.NAI_3DSPEC = {
    PY: PY, num: num, clamp: clamp,
    fmtInt: fmtInt, fmt1: fmt1, fmt2: fmt2,
    m2FromText: m2FromText, pyFromText: pyFromText, parseFloors: parseFloors, tempOf: tempOf,
    fromAsset: fromAsset,
    terrainConfig: terrConfig, fetchTerrainGrid: fetchTerrainGrid, demSpan: demSpan, syntheticGrid: syntheticGrid,
    providers: { terrarium: provTerrarium, 'open-meteo': provOpenMeteo, vworld: provVworld }
  };
})();
