/* settle.js — 자문 보수 기여도 배분·정산 (2026-12-05, 자동 생성 파일)
   이 파일은 work/settle-engine.js + work/settle-ui.js 를 그대로 이어 붙인 것입니다.
   단독 시뮬레이터(tools/contribution.html)에도 같은 두 본문이 들어갑니다.
   수정은 work/ 쪽 원본에서 하고 python3 work/build_settle.py 로 다시 생성하세요. */

/* =========================================================================
   settle-engine.js — 자문 보수 기여도 배분·정산 계산 엔진 (v1, 2026-12-05)
   -------------------------------------------------------------------------
   딜브릿지 행정 화면(settle.js)과 단독 시뮬레이터(tools/contribution.html)가
   **같은 파일 본문**을 쓰도록 만든 순수 계산 모듈입니다. DOM·저장소를 모릅니다.

   계산 순서
     ① 자문별 보수   — 정액(원) 또는 요율(%) × 거래금액(원). 매각·매입 각각 계산 후 합산 = 총 보수
     ② 자문 간 배분 — 매각측 : 매입측 비율(기본 60:40). LM·TR 단독 딜은 100% 한 쪽
     ③ 참여자 기여도 — 역할 태그 가중치 합으로 자문별 몫을 나눔
     ④ 검산         — ㉠ 자문별 금액 합계 = 총 보수, ㉡ 몫 합계 = 100.0%, ㉢ 참여자 금액 합계 = 총 보수

   반올림 규칙 (감사 설명용)
     · 금액은 원 단위 정수. 자문 풀 금액 = floor(총 보수 × 비율/100) 후, 비율 합이 정확히 100이면
       남은 원(0 ~ 자문수-1원)을 소수부가 큰 자문부터 1원씩 배분해 **자문별 금액 합계 = 총 보수**를 맞춤.
       비율 합이 100이 아니면 배분하지 않고 그 차액을 검산에 그대로 드러냄(경고 목적).
     · 참여자 금액 = floor(자문 풀 × 본인 가중치/자문 가중치 합). 남은 끝수(0 ~ 인원수-1원)는
       **소수부가 가장 큰 한 사람에게 전액** 몰아주어 **참여자 금액 합계 = 자문 풀**이 정확히 맞음.
     · 참여자 몫(%)은 총 보수 대비 0.1% 단위 정수로 계산. 자문별 목표 단위(비율×10)를
       최대잔여법(소수부 큰 순, 같으면 입력 순서)으로 배분해 **몫 합계 = 100.0%**가 되게 함.
     · 몫(%)과 금액은 각각 다른 반올림을 거치므로 0.1% × 총 보수와 금액이 1원 수준에서 다를 수 있음.
       (검산은 두 값을 따로 확인하며, 어느 쪽도 총액을 넘지 않게 맞춘다.)
   ========================================================================= */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) { root.SETTLE_ENGINE = api; root.NAI_SETTLE_ENGINE = api; }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var VERSION = '2026-12-05.1';

  /* 역할 태그 — 기본 가중치. 회사 규정이 아니라 화면에서 조정하는 출발값입니다. */
  var TAGS = [
    { key: 'lead',      label: '리드(딜 총괄)',        w: 3.0 },
    { key: 'buyer',     label: '매수자·투자자 연결',   w: 2.5 },
    { key: 'tm',        label: 'TM',                  w: 2.0 },
    { key: 'im',        label: 'IM 작성',             w: 2.0 },
    { key: 'research',  label: '조사·분석',            w: 1.5 },
    { key: 'marketing', label: '마케팅·티저',          w: 1.0 },
    { key: 'doc',       label: '문서·계약',            w: 1.0 },
    { key: 'tf',        label: 'TF 활동',             w: 1.0 }
  ];
  var DEFAULT_WEIGHTS = {};
  TAGS.forEach(function (t) { DEFAULT_WEIGHTS[t.key] = t.w; });

  var DEAL_TYPES = [
    { key: 'sell', label: '매각자문',      sides: ['sell'] },
    { key: 'buy',  label: '매입자문',      sides: ['buy'] },
    { key: 'both', label: '매각+매입 동시', sides: ['sell', 'buy'] },
    { key: 'lm',   label: 'LM(임대)',      sides: ['lm'] },
    { key: 'tr',   label: 'TR(임차)',      sides: ['tr'] }
  ];
  var SIDE_LABEL = { sell: '매각측', buy: '매입측', lm: '임대(LM)측', tr: '임차(TR)측' };
  var STATUSES = ['진행중', '성사', '무산'];

  function num(v) {
    if (v === null || v === undefined || v === '') return 0;
    var n = Number(String(v).replace(/[,\s원%]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function sumArr(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; }

  function typeOf(key) {
    for (var i = 0; i < DEAL_TYPES.length; i++) if (DEAL_TYPES[i].key === key) return DEAL_TYPES[i];
    return DEAL_TYPES[0];
  }
  function activeSides(key) { return typeOf(key).sides.slice(); }
  function tagOf(key) {
    for (var i = 0; i < TAGS.length; i++) if (TAGS[i].key === key) return TAGS[i];
    return null;
  }

  /** 자문 한 쪽의 보수(원). 정액이면 그대로, 요율이면 거래금액 × 요율/100. */
  function sideFee(side) {
    if (!side) return 0;
    if (side.mode === 'fixed') return Math.max(0, Math.round(num(side.fixed)));
    return Math.max(0, Math.round(num(side.price) * num(side.rate) / 100));
  }

  /**
   * 최대잔여법 — weights[i] 비율로 정수 units 합계가 정확히 target 이 되게 배분.
   * 소수부가 큰 순서로 1씩, 같으면 입력 순서. (음수 가중치는 0으로 봄)
   */
  function largestRemainder(weights, target) {
    var n = weights.length, out = new Array(n), i;
    for (i = 0; i < n; i++) out[i] = 0;
    target = Math.round(target);
    if (!n || target <= 0) return out;
    var ws = [], totalW = 0;
    for (i = 0; i < n; i++) { ws.push(Math.max(0, num(weights[i]))); totalW += ws[i]; }
    if (totalW <= 0) return out;
    var raw = [], floorSum = 0;
    for (i = 0; i < n; i++) {
      var r = target * ws[i] / totalW;
      raw.push(r);
      out[i] = Math.floor(r);
      floorSum += out[i];
    }
    var rem = target - floorSum;
    var order = raw.map(function (r, idx) { return { i: idx, f: r - Math.floor(r) }; })
      .sort(function (a, b) { return (b.f - a.f) || (a.i - b.i); });
    if (rem > 0) {
      for (i = 0; i < rem; i++) out[order[i % n].i] += 1;
    } else if (rem < 0) {
      var rev = order.slice().reverse();
      for (i = 0; i < -rem; i++) out[rev[i % n].i] -= 1;
    }
    return out;
  }

  /**
   * 금액 배분 — floor 후 남은 끝수를 소수부가 가장 큰 한 사람에게 전액 몰아줌.
   * (합계 = pool 정확히 일치. 가중치 합이 0이면 전원 0원, pool은 미배분으로 남김)
   */
  function allocAmounts(weights, pool) {
    var n = weights.length, amounts = new Array(n), i;
    pool = Math.round(num(pool));
    for (i = 0; i < n; i++) amounts[i] = 0;
    if (!n) return { amounts: amounts, leftover: pool };
    var ws = [], totalW = 0;
    for (i = 0; i < n; i++) { ws.push(Math.max(0, num(weights[i]))); totalW += ws[i]; }
    if (totalW <= 0 || pool <= 0) return { amounts: amounts, leftover: Math.max(0, pool) };
    var frac = [], floorSum = 0;
    for (i = 0; i < n; i++) {
      var r = pool * ws[i] / totalW;
      amounts[i] = Math.floor(r);
      floorSum += amounts[i];
      frac.push(r - Math.floor(r));
    }
    var residue = pool - floorSum;
    if (residue > 0) {
      var best = 0;
      for (i = 1; i < n; i++) if (frac[i] > frac[best]) best = i;
      amounts[best] += residue;                 /* 끝수 한 사람에게 몰아주기 */
    }
    return { amounts: amounts, leftover: 0 };
  }

  /** 참여자 가중치 = 선택한 태그 가중치 합 */
  function personWeight(person, weights) {
    var tags = (person && person.tags) || [], s = 0;
    for (var i = 0; i < tags.length; i++) s += num(weights && weights[tags[i]]);
    return Math.round(s * 100) / 100;
  }

  /** 딜 객체에서 계산에 필요한 부분만 정규화 (원본은 건드리지 않음) */
  function normalize(deal) {
    var d = deal || {};
    var sides = activeSides(d.type);
    var out = {
      type: typeOf(d.type).key,
      split: { sell: clamp(num(d.split && d.split.sell), 0, 100), buy: clamp(num(d.split && d.split.buy), 0, 100) },
      weights: {},
      sides: {},
      people: []
    };
    TAGS.forEach(function (t) {
      var w = d.weights && d.weights[t.key] !== undefined ? num(d.weights[t.key]) : t.w;
      out.weights[t.key] = Math.max(0, w);
    });
    ['sell', 'buy', 'lm', 'tr'].forEach(function (k) {
      var s = (d.sides && d.sides[k]) || {};
      out.sides[k] = {
        mode: s.mode === 'fixed' ? 'fixed' : 'pct',
        rate: Math.max(0, num(s.rate)),
        price: Math.max(0, num(s.price)),
        fixed: Math.max(0, num(s.fixed))
      };
    });
    out.people = (Array.isArray(d.people) ? d.people : []).map(function (p, i) {
      var side = p && p.side;
      if (sides.indexOf(side) < 0) side = sides[0];
      return {
        id: (p && p.id) || ('p' + (i + 1)),
        name: (p && p.name) || '',
        org: (p && p.org) || '',
        side: side,
        tags: (p && Array.isArray(p.tags)) ? p.tags.filter(function (t) { return !!tagOf(t); }) : []
      };
    });
    out.active = sides;
    return out;
  }

  /**
   * 전체 계산. 반환값은 화면·CSV·인쇄가 모두 이 하나만 봅니다.
   * opts.tagWeights / opts.split 을 주면 그 값으로 덮어씁니다(B안 비교용).
   */
  function compute(deal, opts) {
    opts = opts || {};
    var d = normalize(deal);
    var weights = {};
    TAGS.forEach(function (t) {
      var w = (opts.weights && opts.weights[t.key] !== undefined) ? num(opts.weights[t.key]) : d.weights[t.key];
      weights[t.key] = Math.max(0, w);
    });
    var split = {
      sell: (opts.split && opts.split.sell !== undefined) ? clamp(num(opts.split.sell), 0, 100) : d.split.sell,
      buy: (opts.split && opts.split.buy !== undefined) ? clamp(num(opts.split.buy), 0, 100) : d.split.buy
    };

    var res = {
      version: VERSION,
      type: d.type,
      typeLabel: typeOf(d.type).label,
      sides: [],
      people: [],
      total: 0,
      pctSum: 0,
      amountSum: 0,
      split: split,
      single: d.active.length === 1,
      checks: [],
      warnings: [],
      ok: true
    };

    /* ① 자문별 보수 */
    d.active.forEach(function (k) {
      var s = d.sides[k];
      res.sides.push({
        key: k, label: SIDE_LABEL[k], mode: s.mode, rate: s.rate, price: s.price, fixed: s.fixed,
        fee: sideFee(s), pct: 0, amount: 0, alloc: 0, weightSum: 0, people: []
      });
    });
    res.total = sumArr(res.sides.map(function (s) { return s.fee; }));

    /* ② 자문 간 배분 (1차) */
    var pct = {};
    if (d.active.length === 1) pct[d.active[0]] = 100;
    else { pct.sell = split.sell; pct.buy = split.buy; }
    var pctSum = sumArr(d.active.map(function (k) { return pct[k]; }));
    res.pctSum = pctSum;
    var splitExact = Math.abs(pctSum - 100) < 1e-9;

    var rawAmt = d.active.map(function (k) { return res.total * pct[k] / 100; });
    var sideAmt = rawAmt.map(function (v) { return Math.floor(v); });
    if (splitExact) {
      var sideRem = res.total - sumArr(sideAmt);
      var order = rawAmt.map(function (v, i) { return { i: i, f: v - Math.floor(v) }; })
        .sort(function (a, b) { return (b.f - a.f) || (a.i - b.i); });
      for (var si = 0; si < sideRem; si++) sideAmt[order[si % d.active.length].i] += 1;
    }
    res.sides.forEach(function (s, i) { s.pct = pct[s.key]; s.amount = sideAmt[i]; });

    /* ③ 참여자 기여도 (2차) */
    var peopleOut = [];
    res.sides.forEach(function (s) {
      var group = d.people.filter(function (p) { return p.side === s.key; });
      var wts = group.map(function (p) { return personWeight(p, weights); });
      var wSum = sumArr(wts);
      s.weightSum = Math.round(wSum * 100) / 100;
      /* 몫(%) — 총 보수 대비 0.1% 단위, 자문 목표 단위(비율×10)로 최대잔여법 */
      var units = largestRemainder(wts, Math.round(pct[s.key] * 10));
      /* 금액 — 자문 풀에서 floor 후 끝수 몰아주기 */
      var alloc = allocAmounts(wts, s.amount);
      s.alloc = sumArr(alloc.amounts);
      group.forEach(function (p, i) {
        var row = {
          id: p.id, name: p.name, org: p.org, side: p.side, sideLabel: s.label,
          tags: p.tags.slice(), weight: Math.round(wts[i] * 100) / 100,
          pct: units[i] / 10, amount: alloc.amounts[i]
        };
        s.people.push(row);
      });
    });
    /* 원래 입력 순서 유지 */
    d.people.forEach(function (p) {
      for (var i = 0; i < res.sides.length; i++) {
        var found = res.sides[i].people.filter(function (x) { return x.id === p.id; })[0];
        if (found) { peopleOut.push(found); return; }
      }
    });
    res.people = peopleOut;
    res.pctSum = Math.round(sumArr(peopleOut.map(function (p) { return p.pct; })) * 10) / 10;
    res.amountSum = sumArr(peopleOut.map(function (p) { return p.amount; }));

    /* ④ 검산 — 화면 맨 아래에 항상 표시 */
    var sideFeeSum = sumArr(res.sides.map(function (s) { return s.amount; }));
    res.checks.push({
      key: 'sides',
      label: '자문별 금액 합계 = 총 보수',
      ok: sideFeeSum === res.total,
      got: sideFeeSum, want: res.total, diff: sideFeeSum - res.total, unit: 'won',
      hint: '매각측·매입측에 나눠 담은 금액의 합이 총 보수와 같은지'
    });
    var pctTenths = Math.round(sumArr(peopleOut.map(function (p) { return p.pct; })) * 10);
    res.checks.push({
      key: 'pct',
      label: '참여자 몫 합계 = 100.0%',
      ok: pctTenths === 1000,
      got: pctTenths / 10, want: 100, diff: Math.round((pctTenths / 10 - 100) * 10) / 10, unit: 'pct',
      hint: '참여자 몫(%)을 다 더하면 100.0%가 되는지'
    });
    res.checks.push({
      key: 'amount',
      label: '참여자 금액 합계 = 총 보수',
      ok: res.amountSum === res.total,
      got: res.amountSum, want: res.total, diff: res.amountSum - res.total, unit: 'won',
      hint: '참여자에게 나눠 준 금액의 합이 총 보수와 같은지'
    });
    res.ok = res.checks.every(function (c) { return c.ok; });

    /* 경고(검산과 별개 — 계산은 되지만 설명이 필요한 상태) */
    if (!res.single && !splitExact) {
      res.warnings.push('자문 간 비율 합이 ' + (Math.round(pctSum * 10) / 10) + '%입니다. 100%로 맞춰 주세요.');
    }
    if (res.total <= 0) res.warnings.push('보수가 0원입니다. 정액 또는 요율×거래금액을 입력해 주세요.');
    res.sides.forEach(function (s) {
      var cnt = s.people.length;
      if (!cnt && s.amount > 0) res.warnings.push(s.label + '에 배분할 참여자가 없습니다(' + Math.round(s.amount).toLocaleString('ko-KR') + '원 미배분).');
      if (cnt && s.weightSum <= 0) res.warnings.push(s.label + ' 참여자의 역할 태그 가중치 합이 0입니다.');
    });
    peopleOut.forEach(function (p) {
      if (!String(p.name || '').trim()) res.warnings.push('이름이 비어 있는 참여자가 있습니다.');
    });
    return res;
  }

  /** A안 대비 B안 증감표 — 협상용 */
  function compare(aDeal, bDeal, opts) {
    var A = compute(aDeal, opts && opts.a);
    var B = compute(bDeal, opts && opts.b);
    var byId = {};
    B.people.forEach(function (p) { byId[p.id] = p; });
    var rows = A.people.map(function (a) {
      var b = byId[a.id] || { pct: 0, amount: 0 };
      var diff = b.amount - a.amount;
      return {
        id: a.id, name: a.name, org: a.org, sideLabel: a.sideLabel,
        aPct: a.pct, aAmount: a.amount, bPct: b.pct, bAmount: b.amount,
        diff: diff,
        diffPct: a.amount > 0 ? (diff / a.amount * 100) : null,
        dpPct: Math.round((b.pct - a.pct) * 10) / 10,
        pctOfTotal: B.total > 0 ? Math.round((diff / B.total * 100) * 100) / 100 : 0
      };
    });
    return { A: A, B: B, rows: rows, moved: rows.filter(function (r) { return r.diff > 0; }).reduce(function (s, r) { return s + r.diff; }, 0) };
  }

  function blankDeal(id) {
    return {
      id: id || ('d' + Date.now().toString(36)),
      name: '', asset: '', type: 'sell', status: '진행중',
      sides: {
        sell: { mode: 'pct', rate: 1, price: 0, fixed: 0 },
        buy:  { mode: 'pct', rate: 1, price: 0, fixed: 0 },
        lm:   { mode: 'pct', rate: 1, price: 0, fixed: 0 },
        tr:   { mode: 'pct', rate: 1, price: 0, fixed: 0 }
      },
      split: { sell: 60, buy: 40 },
      weights: JSON.parse(JSON.stringify(DEFAULT_WEIGHTS)),
      people: []
    };
  }

  return {
    VERSION: VERSION,
    TAGS: TAGS,
    DEFAULT_WEIGHTS: DEFAULT_WEIGHTS,
    DEAL_TYPES: DEAL_TYPES,
    SIDE_LABEL: SIDE_LABEL,
    STATUSES: STATUSES,
    num: num,
    typeOf: typeOf,
    activeSides: activeSides,
    sideFee: sideFee,
    personWeight: personWeight,
    normalize: normalize,
    compute: compute,
    compare: compare,
    largestRemainder: largestRemainder,
    allocAmounts: allocAmounts,
    blankDeal: blankDeal
  };
});


/* =========================================================================
   settle-ui.js — 자문 보수 기여도 배분·정산 화면 (v1, 2026-12-05)
   -------------------------------------------------------------------------
   계산은 settle-engine.js 한 곳에서만 합니다. 이 파일은 화면·저장·내보내기만 담당하고,
   딜브릿지 행정 화면(#hqSettlePane)과 단독 시뮬레이터(#stMount)가 **같은 이 파일**을 씁니다.

   사용
     NAI_SETTLE.mount(element, { key:'nai-map:settle:v1', allow:function(){return true} })

   화면
     ① 딜 기본 정보 + 보수(정액 / 요율×거래금액, 매각+매입 합산)
     ② 자문 간 배분(1차) — 60:40 기본, 프리셋
     ③ 참여자별 기여도(2차) — 역할 태그 가중치
     ④ 유불리 비교 — A안(현재) vs B안(복사 후 수정), 비율/가중치 탭
     ⑤ 저장(localStorage) · CSV(UTF-8 BOM) · 인쇄 보기(A4)
     검산 3종은 화면 하단과 상단 배지에 항상 표시
   ========================================================================= */
(function (root) {
  'use strict';
  var E = root.SETTLE_ENGINE;
  if (!E) { if (root.console) root.console.error('[settle] SETTLE_ENGINE 없음'); return; }

  var DEFAULT_KEY = 'nai-map:settle:v1';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
  function fmtWon(n) { return fmt(n) + '원'; }
  function fmt1(n) { return (Math.round(Number(n) * 10) / 10).toFixed(1); }
  function fmtShort(n) {
    n = Math.round(Number(n) || 0);
    var sign = n < 0 ? '-' : '', a = Math.abs(n);
    if (a < 10000) return sign + a.toLocaleString('ko-KR') + '원';
    var man = Math.round(a / 10000);
    if (man < 10000) return sign + man.toLocaleString('ko-KR') + '만원';
    var eok = Math.floor(man / 10000), rest = man % 10000;
    return sign + eok + '억' + (rest ? ' ' + rest.toLocaleString('ko-KR') + '만' : '') + '원';
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(p) { return (p || 'p') + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function hhmm(d) {
    d = d || new Date();
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function setPath(obj, path, val) {
    var parts = String(path).split('.'), o = obj;
    for (var i = 0; i < parts.length - 1; i++) {
      var k = parts[i];
      if (o[k] === undefined || o[k] === null) o[k] = /^\d+$/.test(parts[i + 1]) ? [] : {};
      o = o[k];
    }
    o[parts[parts.length - 1]] = val;
  }
  function getPath(obj, path) {
    var parts = String(path).split('.'), o = obj;
    for (var i = 0; i < parts.length; i++) { if (o === undefined || o === null) return undefined; o = o[parts[i]]; }
    return o;
  }
  function round2(v) { return Math.round(Number(v) * 100) / 100; }

  /* ─────────────────────────── 상태 ─────────────────────────── */

  var S = {
    cur: null, b: null, deals: [], curId: '', cmpTab: 'ratio',
    savedAt: '', saveTimer: null, host: null, opts: {}
  };

  function key() { return S.opts.key || DEFAULT_KEY; }

  function loadStore() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem(key()) || 'null'); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return { deals: [], curId: '' };
    var deals = Array.isArray(o.deals) ? o.deals : [];
    deals = deals.map(function (d) { return fixDeal(d); });
    return { deals: deals, curId: o.curId || (deals[0] && deals[0].id) || '' };
  }

  function persist() {
    S.cur.updated = new Date().toISOString();
    var i = indexOf(S.cur.id);
    if (i >= 0) S.deals[i] = clone(S.cur); else S.deals.unshift(clone(S.cur));
    S.curId = S.cur.id;
    var payload = { v: 1, savedAt: S.cur.updated, curId: S.curId, deals: S.deals };
    try { localStorage.setItem(key(), JSON.stringify(payload)); } catch (e) { toast('저장하지 못했습니다(브라우저 저장 공간).', true); return; }
    S.savedAt = S.cur.updated;
    paintSaved();
  }
  function autosave() {
    clearTimeout(S.saveTimer);
    S.saveTimer = setTimeout(function () { persist(); }, 400);
  }
  function indexOf(id) {
    for (var i = 0; i < S.deals.length; i++) if (S.deals[i].id === id) return i;
    return -1;
  }

  /** 저장본·불러온 딜의 빠진 필드 채우기 */
  function fixDeal(d) {
    var base = E.blankDeal(d && d.id);
    var out = clone(base);
    if (!d || typeof d !== 'object') return out;
    ['id', 'name', 'asset', 'status'].forEach(function (k) { if (d[k] !== undefined) out[k] = d[k]; });
    if (E.typeOf(d.type).key === d.type) out.type = d.type;
    ['sell', 'buy', 'lm', 'tr'].forEach(function (k) {
      var s = (d.sides && d.sides[k]) || {};
      out.sides[k] = {
        mode: s.mode === 'fixed' ? 'fixed' : 'pct',
        rate: Math.max(0, E.num(s.rate)),
        price: Math.max(0, E.num(s.price)),
        fixed: Math.max(0, E.num(s.fixed))
      };
    });
    out.split = {
      sell: Math.min(100, Math.max(0, E.num(d.split && d.split.sell) || 0)),
      buy: Math.min(100, Math.max(0, E.num(d.split && d.split.buy) || 0))
    };
    if (!d.split || (d.split.sell === undefined && d.split.buy === undefined)) out.split = { sell: 60, buy: 40 };
    out.weights = {};
    E.TAGS.forEach(function (t) {
      var w = d.weights && d.weights[t.key] !== undefined ? E.num(d.weights[t.key]) : t.w;
      out.weights[t.key] = Math.max(0, w);
    });
    out.people = (Array.isArray(d.people) ? d.people : []).map(function (p, i) {
      var pid = (p && p.id) ? String(p.id).replace(/[^A-Za-z0-9_-]/g, '') : '';
      return {
        id: pid || uid('p'),
        name: (p && p.name) || '',
        org: (p && p.org) || '',
        side: (p && p.side) || E.activeSides(out.type)[0],
        tags: (p && Array.isArray(p.tags)) ? p.tags.filter(function (t) { return !!E.TAGS.filter(function (x) { return x.key === t; }).length; }) : []
      };
    });
    return out;
  }

  function syncB() {
    S.b = {
      split: { sell: S.cur.split.sell, buy: S.cur.split.buy },
      weights: clone(S.cur.weights)
    };
  }

  /* ─────────────────────────── 알림 ─────────────────────────── */

  function toast(msg, err) {
    var el = document.getElementById('stToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'stToast';
      el.className = 'st-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = 'st-toast show' + (err ? ' bad' : '');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.className = 'st-toast'; }, 2600);
  }

  /* ─────────────────────────── 마크업 ─────────────────────────── */

  function shellHTML() {
    return '<div class="st-wrap">' +
      '<div class="st-bar">' +
        '<label class="st-pick"><span>딜 목록</span><select id="stPick"></select></label>' +
        '<div class="st-acts">' +
          '<button type="button" class="st-btn" data-act="new">＋ 새 딜</button>' +
          '<button type="button" class="st-btn" data-act="dup">복제</button>' +
          '<button type="button" class="st-btn danger" data-act="del">삭제</button>' +
          '<button type="button" class="st-btn solid" data-act="save">저장</button>' +
          '<button type="button" class="st-btn" data-act="csv">CSV 내보내기</button>' +
          '<button type="button" class="st-btn" data-act="print">인쇄 보기</button>' +
        '</div>' +
        '<span class="st-saved" id="stSaved"></span>' +
        '<span class="st-badge" id="stBadge"></span>' +
      '</div>' +
      '<div id="stForm"></div>' +
      '<div id="stChecks" class="st-checks"></div>' +
      '<p class="st-note">입력한 값은 이 브라우저(localStorage · <code>' + esc(DEFAULT_KEY) + '</code>)에만 저장되며 서버로 보내지 않습니다. ' +
      '기본 가중치는 화면에서 조정하는 출발값이며 회사 규정이 아닙니다.</p>' +
      '</div>';
  }

  function optionsHTML(list, cur) {
    return list.map(function (o) {
      return '<option value="' + esc(o.key) + '"' + (o.key === cur ? ' selected' : '') + '>' + esc(o.label) + '</option>';
    }).join('');
  }

  function feeRow(side) {
    var k = side.key, s = side;
    var pctOn = s.mode !== 'fixed';
    return '<tr>' +
      '<th>' + esc(side.label) + '</th>' +
      '<td><span class="st-seg">' +
        '<button type="button" data-act="mode" data-side="' + k + '" data-mode="pct" class="' + (pctOn ? 'on' : '') + '">요율×금액</button>' +
        '<button type="button" data-act="mode" data-side="' + k + '" data-mode="fixed" class="' + (pctOn ? '' : 'on') + '">정액</button>' +
      '</span></td>' +
      '<td class="num"><input class="st-in num' + (pctOn ? '' : ' off') + '" type="number" min="0" step="0.01" inputmode="decimal" data-f="sides.' + k + '.rate" value="' + esc(s.rate) + '"' + (pctOn ? '' : ' disabled') + ' aria-label="' + esc(side.label) + ' 요율 %"></td>' +
      '<td class="num"><input class="st-in num' + (pctOn ? '' : ' off') + '" type="number" min="0" step="1000000" inputmode="numeric" data-f="sides.' + k + '.price" value="' + esc(s.price) + '"' + (pctOn ? '' : ' disabled') + ' aria-label="' + esc(side.label) + ' 거래금액 원"></td>' +
      '<td class="num"><input class="st-in num' + (pctOn ? ' off' : '') + '" type="number" min="0" step="1000000" inputmode="numeric" data-f="sides.' + k + '.fixed" value="' + esc(s.fixed) + '"' + (pctOn ? ' disabled' : '') + ' aria-label="' + esc(side.label) + ' 정액 원"></td>' +
      '<td class="num st-fee" id="stFee_' + k + '">0원</td>' +
      '</tr>';
  }

  function splitSection(d) {
    var sides = E.activeSides(d.type);
    if (sides.length === 1) {
      return '<section class="st-card">' +
        '<div class="st-card-head"><h3>② 자문 간 배분 (1차)</h3><span>LM·TR 단독 딜</span></div>' +
        '<p class="st-inline">한 쪽 자문만 있는 딜이라 이 단계를 건너뜁니다 — <b>' + esc(E.SIDE_LABEL[sides[0]]) + ' 100%</b>.</p>' +
        '</section>';
    }
    return '<section class="st-card">' +
      '<div class="st-card-head"><h3>② 자문 간 배분 (1차)</h3><span>기본 60:40 · 합계가 100이 아니면 경고</span></div>' +
      '<div class="st-split">' +
        '<div class="st-split-side">' +
          '<div class="st-split-head"><span>매각측</span><b id="stSplitSell">' + fmt1(d.split.sell) + '%</b></div>' +
          '<input class="st-range" type="range" min="0" max="100" step="1" value="' + esc(d.split.sell) + '" data-f="split.sell" data-range="1" aria-label="매각측 비율">' +
        '</div>' +
        '<div class="st-split-side">' +
          '<div class="st-split-head"><span>매입측</span><b id="stSplitBuy">' + fmt1(d.split.buy) + '%</b></div>' +
          '<input class="st-range" type="range" min="0" max="100" step="1" value="' + esc(d.split.buy) + '" data-f="split.buy" data-range="1" aria-label="매입측 비율">' +
        '</div>' +
      '</div>' +
      '<div class="st-row-line">' +
        '<span class="st-numin"><input class="st-in num" type="number" min="0" max="100" step="1" value="' + esc(d.split.sell) + '" data-f="split.sell" aria-label="매각측 비율 숫자">%</span>' +
        '<span class="st-colon">:</span>' +
        '<span class="st-numin"><input class="st-in num" type="number" min="0" max="100" step="1" value="' + esc(d.split.buy) + '" data-f="split.buy" aria-label="매입측 비율 숫자">%</span>' +
        '<span class="st-presets">프리셋' +
          [[60, 40], [70, 30], [50, 50], [100, 0]].map(function (p) {
            return '<button type="button" class="st-chip" data-act="preset" data-sell="' + p[0] + '" data-buy="' + p[1] + '">' + p[0] + ':' + p[1] + '</button>';
          }).join('') +
        '</span>' +
        '<span class="st-pools" id="stPools"></span>' +
      '</div>' +
      '<p class="st-inline sub">슬라이더를 움직이면 반대쪽이 100−값으로 자동 조정됩니다. 숫자로 직접 넣으면 합계가 100이 아닐 때 경고만 표시합니다(검산 ㉠㉢에서 차액 확인).</p>' +
      '</section>';
  }

  function weightGrid(prefix, weights) {
    return '<div class="st-wgrid">' + E.TAGS.map(function (t) {
      var attr = prefix === 'b' ? 'data-bw' : 'data-w';
      return '<label class="st-wf"><span>' + esc(t.label) + '</span>' +
        '<input class="st-in num" type="number" min="0" step="0.5" value="' + esc(weights[t.key]) + '" ' + attr + '="' + t.key + '" aria-label="' + esc(t.label) + ' 가중치"></label>';
    }).join('') + '</div>';
  }

  function peopleSection(d) {
    var sides = E.activeSides(d.type);
    var rows = d.people.map(function (p, i) { return personRow(p, i, sides); }).join('');
    return '<section class="st-card">' +
      '<div class="st-card-head"><h3>③ 참여자별 기여도 (2차)</h3><span>가중치 = 선택한 역할 태그 가중치 합</span></div>' +
      '<div class="st-sub">역할 태그 가중치 <em>기본값(조정 가능)</em></div>' +
      weightGrid('a', d.weights) +
      '<div class="st-tablewrap"><table class="st-table st-people"><thead><tr>' +
        '<th>이름</th><th>소속·직급</th><th>자문</th><th>역할 태그</th>' +
        '<th class="num">가중치</th><th class="num">몫(%)</th><th class="num">금액</th><th></th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="8" class="st-empty">참여자가 없습니다. ＋ 참여자 추가로 넣어 주세요.</td></tr>') + '</tbody></table></div>' +
      '<div class="st-row-line"><button type="button" class="st-btn" data-act="add-person">＋ 참여자 추가</button>' +
      '<span class="st-inline sub">몫은 자문별로 나눈 뒤 총 보수 대비 0.1% 단위로 표시합니다(최대잔여법, 합계 100.0%).</span></div>' +
      '</section>';
  }

  function personRow(p, i, sides) {
    return '<tr data-pid="' + esc(p.id) + '">' +
      '<td><input class="st-in" type="text" data-f="people.' + i + '.name" value="' + esc(p.name) + '" placeholder="이름" autocomplete="off"></td>' +
      '<td><input class="st-in" type="text" data-f="people.' + i + '.org" value="' + esc(p.org) + '" placeholder="소속·직급" autocomplete="off"></td>' +
      '<td class="st-side-cell">' + (sides.length > 1
        ? '<select class="st-in" data-f="people.' + i + '.side">' + sides.map(function (k) {
            return '<option value="' + k + '"' + (p.side === k ? ' selected' : '') + '>' + esc(E.SIDE_LABEL[k]) + '</option>';
          }).join('') + '</select>'
        : '<span class="st-side-only">' + esc(E.SIDE_LABEL[p.side] || '') + '</span>') + '</td>' +
      '<td><span class="st-tags">' + E.TAGS.map(function (t) {
        return '<button type="button" class="st-tag' + (p.tags.indexOf(t.key) >= 0 ? ' on' : '') + '" data-act="tag" data-pid="' + esc(p.id) + '" data-tag="' + t.key + '">' + esc(t.label) + '</button>';
      }).join('') + '</span></td>' +
      '<td class="num" id="stW_' + esc(p.id) + '">0</td>' +
      '<td class="num" id="stPct_' + esc(p.id) + '">0.0%</td>' +
      '<td class="num st-amt" id="stAmt_' + esc(p.id) + '">0원</td>' +
      '<td><button type="button" class="st-x" data-act="del-person" data-pid="' + esc(p.id) + '" title="이 참여자 삭제" aria-label="삭제">×</button></td>' +
      '</tr>';
  }

  function cmpSection(d) {
    return '<section class="st-card">' +
      '<div class="st-card-head"><h3>④ 유불리 비교 (협상용)</h3><span>A안 = 지금 입력값 · B안 = A안을 복사해 수정</span></div>' +
      '<div class="st-tabs" role="tablist">' +
        '<button type="button" class="st-tab' + (S.cmpTab === 'ratio' ? ' on' : '') + '" data-act="cmp-tab" data-tab="ratio" role="tab">자문 비율 비교</button>' +
        '<button type="button" class="st-tab' + (S.cmpTab === 'weight' ? ' on' : '') + '" data-act="cmp-tab" data-tab="weight" role="tab">참여자 가중치 비교</button>' +
      '</div>' +
      '<div id="stCmpCtl"></div>' +
      '<div id="stCmpTable" class="st-tablewrap"></div>' +
      '<div id="stNego"></div>' +
      '</section>';
  }

  function formHTML() {
    var d = S.cur;
    var sides = E.activeSides(d.type);
    var sideRows = sides.map(function (k) {
      return feeRow({ key: k, label: E.SIDE_LABEL[k], mode: d.sides[k].mode, rate: d.sides[k].rate, price: d.sides[k].price, fixed: d.sides[k].fixed });
    }).join('');
    return '<section class="st-card">' +
      '<div class="st-card-head"><h3>① 딜 기본 정보</h3><span>딜 단위로 저장</span></div>' +
      '<div class="st-grid">' +
        '<label class="st-field"><span>딜명</span><input class="st-in" type="text" data-f="name" value="' + esc(d.name) + '" placeholder="예: ○○물류센터 매각 자문" autocomplete="off"></label>' +
        '<label class="st-field"><span>물건명</span><input class="st-in" type="text" data-f="asset" value="' + esc(d.asset) + '" placeholder="물건·주소" autocomplete="off"></label>' +
        '<label class="st-field"><span>유형</span><select class="st-in" data-f="type">' + optionsHTML(E.DEAL_TYPES, d.type) + '</select></label>' +
        '<label class="st-field"><span>성사 여부</span><select class="st-in" data-f="status">' + E.STATUSES.map(function (s) {
          return '<option value="' + esc(s) + '"' + (d.status === s ? ' selected' : '') + '>' + esc(s) + '</option>';
        }).join('') + '</select></label>' +
      '</div>' +
      '<div class="st-sub">보수 입력 — 정액(원) 또는 요율(%) × 거래금액(원). 매각·매입이 둘 다 있으면 자동 합산합니다.</div>' +
      '<div class="st-tablewrap"><table class="st-table st-fee-table"><thead><tr>' +
        '<th>자문</th><th>산정 방식</th><th class="num">요율(%)</th><th class="num">거래금액(원)</th><th class="num">정액(원)</th><th class="num">자문 보수</th>' +
      '</tr></thead><tbody>' + sideRows + '</tbody></table></div>' +
      '<div class="st-sum" id="stSumLine"></div>' +
      '</section>' +
      splitSection(d) +
      peopleSection(d) +
      cmpSection(d);
  }

  /* ─────────────────────────── 계산·표시 ─────────────────────────── */

  function computeA() { return E.compute(S.cur); }

  function computeCmp() {
    var bDeal = clone(S.cur);
    if (S.cmpTab === 'ratio') return E.compare(S.cur, bDeal, { b: { split: S.b.split } });
    return E.compare(S.cur, bDeal, { b: { weights: S.b.weights } });
  }

  function sumLineHTML(c) {
    var parts = c.sides.map(function (s) { return esc(s.label) + ' ' + fmtWon(s.fee); });
    var head = c.sides.length > 1 ? '총 보수 = ' + parts.join(' + ') : '총 보수 = ' + (parts[0] || '0원');
    return '<span class="eq">' + head + '</span><b>' + fmtWon(c.total) + '</b><em>' + fmtShort(c.total) + '</em>';
  }

  function poolsHTML(c) {
    if (c.single) return '';
    return c.sides.map(function (s) {
      return '<span class="st-pool"><i>' + esc(s.label) + '</i>' + fmtWon(s.amount) + ' <em>(' + fmt1(s.pct) + '%)</em></span>';
    }).join('');
  }

  function checksHTML(c) {
    var rows = c.checks.map(function (ch) {
      var got = ch.unit === 'pct' ? fmt1(ch.got) + '%' : fmtWon(ch.got);
      var want = ch.unit === 'pct' ? '100.0%' : fmtWon(ch.want);
      var diff = ch.unit === 'pct' ? fmt1(Math.abs(ch.diff)) + '%p' : fmtWon(Math.abs(ch.diff));
      return '<div class="st-check ' + (ch.ok ? 'ok' : 'bad') + '" title="' + esc(ch.hint) + '">' +
        '<span class="mk">' + (ch.ok ? '✓' : '⚠') + '</span>' +
        '<span class="lb">' + esc(ch.label) + '</span>' +
        '<span class="vl">' + got + (ch.ok ? '' : '<em> ≠ ' + want + ' · 차액 ' + (ch.diff > 0 ? '+' : '−') + diff + '</em>') + '</span>' +
        '</div>';
    }).join('');
    var warn = c.warnings.length
      ? '<div class="st-warns">' + c.warnings.map(function (w) { return '<span>⚠ ' + esc(w) + '</span>'; }).join('') + '</div>'
      : '';
    return '<div class="st-check-head"><b>검산</b><span>합계가 맞는지 자동 확인 — 셋 다 ✓여야 정산표로 쓸 수 있습니다</span></div>' +
      '<div class="st-check-grid">' + rows + '</div>' + warn;
  }

  function badgeHTML(c) {
    var pass = c.checks.filter(function (x) { return x.ok; }).length;
    return '<span class="' + (pass === 3 ? 'on' : 'off') + '">검산 ' + pass + '/3 ' + (pass === 3 ? '✓' : '⚠') + '</span>';
  }

  function cmpCtlHTML() {
    if (S.cmpTab === 'ratio') {
      var sides = E.activeSides(S.cur.type);
      if (sides.length === 1) {
        return '<p class="st-inline">한 쪽 자문만 있는 딜이라 자문 간 비율을 바꿀 수 없습니다. 참여자 가중치 비교 탭을 쓰세요.</p>';
      }
      return '<div class="st-cmp-ctl">' +
        '<span class="st-sub2">B안 비율</span>' +
        '<span class="st-numin"><input class="st-in num" type="number" min="0" max="100" step="1" value="' + esc(S.b.split.sell) + '" data-bf="split.sell" aria-label="B안 매각측 비율">%</span>' +
        '<span class="st-colon">:</span>' +
        '<span class="st-numin"><input class="st-in num" type="number" min="0" max="100" step="1" value="' + esc(S.b.split.buy) + '" data-bf="split.buy" aria-label="B안 매입측 비율">%</span>' +
        '<input class="st-range" type="range" min="0" max="100" step="1" value="' + esc(S.b.split.sell) + '" data-bf="split.sell" data-range="1" aria-label="B안 매각측 비율 슬라이더">' +
        '<span class="st-presets">프리셋' + [[60, 40], [70, 30], [50, 50], [100, 0]].map(function (p) {
          return '<button type="button" class="st-chip" data-act="bpreset" data-sell="' + p[0] + '" data-buy="' + p[1] + '">' + p[0] + ':' + p[1] + '</button>';
        }).join('') + '</span>' +
        '<button type="button" class="st-btn" data-act="copy-a">B안 ← A안</button>' +
        '</div>';
    }
    return '<div class="st-cmp-ctl col">' +
      '<div class="st-row-line"><span class="st-sub2">B안 가중치 (A안과 다른 값만 바꿔 보세요)</span>' +
      '<button type="button" class="st-btn" data-act="copy-a">B안 ← A안</button></div>' +
      weightGrid('b', S.b.weights) + '</div>';
  }

  function cmpTableHTML(cmp) {
    var rows = cmp.rows.map(function (r) {
      var up = r.diff > 0, zero = r.diff === 0;
      return '<tr>' +
        '<th>' + esc(r.name || '(이름 없음)') + '<em>' + esc(r.sideLabel) + '</em></th>' +
        '<td class="num">' + fmt1(r.aPct) + '%</td><td class="num">' + fmt(r.aAmount) + '</td>' +
        '<td class="num">' + fmt1(r.bPct) + '%</td><td class="num">' + fmt(r.bAmount) + '</td>' +
        '<td class="num ' + (zero ? 'zero' : (up ? 'up' : 'down')) + '">' + (up ? '+' : '') + fmt(r.diff) + '</td>' +
        '<td class="num ' + (zero ? 'zero' : (up ? 'up' : 'down')) + '">' + (r.diffPct === null ? '—' : (up ? '+' : '') + fmt1(r.diffPct) + '%') + '</td>' +
        '</tr>';
    }).join('');
    if (!rows) rows = '<tr><td colspan="7" class="st-empty">참여자가 없습니다.</td></tr>';
    return '<table class="st-table st-cmp"><thead><tr>' +
      '<th>참여자</th><th class="num">A안 몫%</th><th class="num">A안 금액</th>' +
      '<th class="num">B안 몫%</th><th class="num">B안 금액</th><th class="num">증감액</th><th class="num">증감률</th>' +
      '</tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot><tr><th>합계</th><td class="num">' + fmt1(cmp.A.pctSum) + '%</td><td class="num">' + fmt(cmp.A.amountSum) + '</td>' +
      '<td class="num">' + fmt1(cmp.B.pctSum) + '%</td><td class="num">' + fmt(cmp.B.amountSum) + '</td>' +
      '<td class="num">' + (cmp.moved ? '+' + fmt(cmp.moved) : '0') + '</td><td></td></tr></tfoot></table>';
  }

  function negoHTML(cmp) {
    var moved = cmp.rows.filter(function (r) { return r.diff !== 0; })
      .sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); });
    if (!moved.length) {
      return '<p class="st-inline sub">B안 값이 A안과 같습니다. 위 B안 값을 바꾸면 사람별 증감이 여기에 표시됩니다.</p>';
    }
    var cards = moved.map(function (r) {
      var up = r.diff > 0;
      return '<div class="st-nego-row ' + (up ? 'up' : 'down') + '">' +
        '<span class="nm">' + esc(r.name || '(이름 없음)') + '<em>' + esc(r.sideLabel) + '</em></span>' +
        '<b>' + (up ? '+' : '−') + fmt(Math.abs(r.diff)) + '원</b>' +
        '<span class="sub">' + (r.diffPct === null ? '—' : (up ? '+' : '') + fmt1(r.diffPct) + '%') +
          ' · 총 보수 대비 ' + (r.pctOfTotal > 0 ? '+' : '') + fmt1(r.pctOfTotal) + '%p · 몫 ' + fmt1(r.aPct) + '% → ' + fmt1(r.bPct) + '%</span>' +
        '<span class="arrow">' + fmt(r.aAmount) + ' → ' + fmt(r.bAmount) + '원</span>' +
        '</div>';
    }).join('');
    return '<div class="st-nego-head">협상 읽기 — 이 사람이 B안에서 받는 폭' +
      '<em>총 이동 ' + fmtShort(cmp.moved) + ' (한쪽이 얻는 만큼 다른 쪽이 내놓는 구조)</em></div>' +
      '<div class="st-nego">' + cards + '</div>' +
      '<p class="st-inline sub">증감액은 A안 대비 차액, %p는 총 보수 대비 이동 폭입니다. "이 사람이 이만큼 가져가면, 저 사람은 이만큼 양보"의 근거로 쓰는 숫자입니다.</p>';
  }

  /* ─────────────────────────── 그리기 ─────────────────────────── */

  function $(sel, r) { return (r || S.host || document).querySelector(sel); }
  function $$(sel, r) { return Array.prototype.slice.call((r || S.host || document).querySelectorAll(sel)); }
  function setText(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function setHTML(id, v) { var el = document.getElementById(id); if (el) el.innerHTML = v; }

  function paintSaved() {
    var el = $('#stSaved');
    if (!el) return;
    if (!S.savedAt) { el.textContent = ''; return; }
    var d = new Date(S.savedAt);
    el.textContent = '저장됨 ' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) + ' ' + hhmm(d);
  }

  function paintPick() {
    var sel = $('#stPick');
    if (!sel) return;
    var list = S.deals.slice().sort(function (a, b) { return String(b.updated || '').localeCompare(String(a.updated || '')); });
    sel.innerHTML = list.length
      ? list.map(function (d) {
          var nm = d.name || '(이름 없는 딜)';
          return '<option value="' + esc(d.id) + '"' + (d.id === S.cur.id ? ' selected' : '') + '>' + esc(nm) + '</option>';
        }).join('')
      : '<option value="">저장된 딜 없음</option>';
  }

  function paint() {
    if (!S.cur) return;
    var c = computeA();
    S.lastA = c;

    /* ① 자문 보수·총 보수 */
    c.sides.forEach(function (s) { setText('stFee_' + s.key, fmtWon(s.fee)); });
    setHTML('stSumLine', sumLineHTML(c));
    setHTML('stPools', poolsHTML(c));

    /* ② 비율 표시 */
    if (!c.single) {
      setText('stSplitSell', fmt1(c.split.sell) + '%');
      setText('stSplitBuy', fmt1(c.split.buy) + '%');
    }

    /* ③ 참여자 셀 */
    c.people.forEach(function (p) {
      setText('stW_' + p.id, (Math.round(p.weight * 100) / 100).toString());
      setText('stPct_' + p.id, fmt1(p.pct) + '%');
      setText('stAmt_' + p.id, fmtWon(p.amount));
    });

    /* ④ 비교 */
    var cmp = computeCmp();
    setHTML('stCmpTable', cmpTableHTML(cmp));
    setHTML('stNego', negoHTML(cmp));

    /* 검산 */
    setHTML('stChecks', checksHTML(c));
    setHTML('stBadge', badgeHTML(c));
    paintSaved();
  }

  function paintCmpCtl() { setHTML('stCmpCtl', cmpCtlHTML()); }

  function renderAll() {
    setHTML('stForm', formHTML());
    paintCmpCtl();
    paintPick();
    paint();
  }

  /* ─────────────────────────── 이벤트 ─────────────────────────── */

  function sideOf(el) { return el.getAttribute('data-side'); }

  function onEdit(e, fromChange) {
    var el = e.target;
    if (!el || !el.getAttribute) return;
    /* select 는 input·change 가 함께 오므로 change 쪽(fromChange)에서만 처리 */
    if (el.tagName === 'SELECT' && !fromChange) return;
    var isRange = el.getAttribute('data-range') === '1';

    /* A안 필드 */
    var f = el.getAttribute('data-f');
    if (f) {
      var isNum = el.type === 'number' || el.type === 'range';
      var val = isNum ? E.num(el.value) : el.value;
      if (f === 'split.sell' || f === 'split.buy') {
        val = Math.min(100, Math.max(0, val));
        if (isRange) {
          /* 슬라이더는 반대쪽을 100−값으로 자동 조정 (숫자 입력은 경고만) */
          var other = f === 'split.sell' ? 'split.buy' : 'split.sell';
          S.cur.split[f.split('.')[1]] = val;
          S.cur.split[other.split('.')[1]] = Math.round((100 - val) * 10) / 10;
          $$('[data-f="' + f + '"]').forEach(function (x) { if (x !== el) x.value = val; });
          $$('[data-f="' + other + '"]').forEach(function (x) { x.value = S.cur.split[other.split('.')[1]]; });
        } else {
          S.cur.split[f.split('.')[1]] = val;
          $$('[data-f="' + f + '"]').forEach(function (x) { if (x !== el && x.type === 'range') x.value = val; });
        }
      } else if (f === 'type') {
        S.cur.type = el.value;
        var act = E.activeSides(S.cur.type);
        S.cur.people.forEach(function (p) { if (act.indexOf(p.side) < 0) p.side = act[0]; });
        renderAll(); autosave(); return;
      } else {
        setPath(S.cur, f, val);
      }
      paint(); autosave(); return;
    }

    /* A안 태그 가중치 */
    var w = el.getAttribute('data-w');
    if (w) { S.cur.weights[w] = Math.max(0, E.num(el.value)); paint(); autosave(); return; }

    /* B안 필드 */
    var bf = el.getAttribute('data-bf');
    if (bf) {
      var bv = Math.min(100, Math.max(0, E.num(el.value)));
      var bk = bf.split('.')[1];
      S.b.split[bk] = bv;
      if (isRange) {
        var bo = bk === 'sell' ? 'buy' : 'sell';
        S.b.split[bo] = Math.round((100 - bv) * 10) / 10;
        $$('[data-bf="split.' + bo + '"]').forEach(function (x) { x.value = S.b.split[bo]; });
      }
      $$('[data-bf="' + bf + '"]').forEach(function (x) { if (x !== el && x.type === 'range') x.value = bv; });
      paint(); return;
    }
    var bw = el.getAttribute('data-bw');
    if (bw) { S.b.weights[bw] = Math.max(0, E.num(el.value)); paint(); return; }
  }

  function onClick(e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');

    if (act === 'mode') {
      var sd = sideOf(el);
      S.cur.sides[sd].mode = el.getAttribute('data-mode');
      renderAll(); autosave(); return;
    }
    if (act === 'preset' || act === 'bpreset') {
      var sell = E.num(el.getAttribute('data-sell')), buy = E.num(el.getAttribute('data-buy'));
      if (act === 'preset') {
        S.cur.split = { sell: sell, buy: buy };
        $$('[data-f="split.sell"]').forEach(function (x) { x.value = sell; });
        $$('[data-f="split.buy"]').forEach(function (x) { x.value = buy; });
        paint(); autosave();
      } else {
        S.b.split = { sell: sell, buy: buy };
        $$('[data-bf="split.sell"]').forEach(function (x) { x.value = sell; });
        $$('[data-bf="split.buy"]').forEach(function (x) { x.value = buy; });
        paint();
      }
      return;
    }
    if (act === 'cmp-tab') {
      S.cmpTab = el.getAttribute('data-tab');
      $$('.st-tab').forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-tab') === S.cmpTab); });
      paintCmpCtl(); paint(); return;
    }
    if (act === 'copy-a') { syncB(); paintCmpCtl(); paint(); toast('B안을 A안 값으로 되돌렸습니다.'); return; }
    if (act === 'add-person') {
      var act2 = E.activeSides(S.cur.type);
      S.cur.people.push({ id: uid('p'), name: '', org: '', side: act2[0], tags: [] });
      renderAll(); autosave();
      var rows = $$('.st-people tbody tr');
      var last = rows[rows.length - 1];
      if (last) { var inp = last.querySelector('input'); if (inp) inp.focus(); }
      return;
    }
    if (act === 'del-person') {
      var pid = el.getAttribute('data-pid');
      var p = S.cur.people.filter(function (x) { return x.id === pid; })[0];
      if (p && String(p.name || '').trim() && !window.confirm('"' + p.name + '" 참여자를 뺄까요?')) return;
      S.cur.people = S.cur.people.filter(function (x) { return x.id !== pid; });
      renderAll(); autosave(); return;
    }
    if (act === 'tag') {
      var tpid = el.getAttribute('data-pid'), tk = el.getAttribute('data-tag');
      var person = S.cur.people.filter(function (x) { return x.id === tpid; })[0];
      if (!person) return;
      var i = person.tags.indexOf(tk);
      if (i >= 0) person.tags.splice(i, 1); else person.tags.push(tk);
      el.classList.toggle('on', person.tags.indexOf(tk) >= 0);
      paint(); autosave(); return;
    }
    if (act === 'new') {
      if (!window.confirm('새 딜을 만들까요? 지금 딜은 목록에 저장돼 있습니다.')) return;
      S.cur = E.blankDeal(uid('d'));
      syncB(); renderAll(); autosave(); toast('새 딜을 만들었습니다.'); return;
    }
    if (act === 'dup') {
      var cp = clone(S.cur);
      cp.id = uid('d');
      cp.name = (cp.name || '이름 없는 딜') + ' (복제)';
      cp.people = cp.people.map(function (p) { var q = clone(p); q.id = uid('p'); return q; });
      S.cur = cp; syncB(); renderAll(); autosave(); toast('복제했습니다. 이름을 고쳐 저장하세요.'); return;
    }
    if (act === 'del') {
      if (!window.confirm('"' + (S.cur.name || '이름 없는 딜') + '"을(를) 목록에서 삭제할까요? 되돌릴 수 없습니다.')) return;
      var idx = indexOf(S.cur.id);
      if (idx >= 0) S.deals.splice(idx, 1);
      try { localStorage.setItem(key(), JSON.stringify({ v: 1, savedAt: new Date().toISOString(), curId: (S.deals[0] || {}).id || '', deals: S.deals })); } catch (e) { /* noop */ }
      S.cur = S.deals.length ? fixDeal(clone(S.deals[0])) : E.blankDeal(uid('d'));
      syncB(); renderAll(); toast('삭제했습니다.'); return;
    }
    if (act === 'save') { clearTimeout(S.saveTimer); persist(); toast('저장했습니다 — ' + (S.cur.name || '이름 없는 딜')); return; }
    if (act === 'csv') { exportCSV(); return; }
    if (act === 'print') { openPrint(); return; }
  }

  function onChange(e) {
    var el = e.target;
    if (!el || !el.getAttribute) return;
    if (el.id === 'stPick') {
      var id = el.value;
      if (!id) return;
      var d = S.deals.filter(function (x) { return x.id === id; })[0];
      if (!d) return;
      S.cur = fixDeal(clone(d)); syncB(); S.curId = id; renderAll(); return;
    }
    if (el.tagName === 'SELECT' && el.getAttribute('data-f')) { onEdit(e, true); return; }
  }

  /* ─────────────────────────── 내보내기 ─────────────────────────── */

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCSV() {
    var c = computeA();
    var cmp = computeCmp();
    var byId = {};
    cmp.rows.forEach(function (r) { byId[r.id] = r; });
    var head = ['딜명', '물건', '유형', '성사', '자문', '참여자', '소속·직급', '역할', '가중치', '몫(%)', '금액(원)', 'B안 몫(%)', 'B안 금액(원)', '증감액(원)'];
    var lines = [head.map(csvCell).join(',')];
    c.people.forEach(function (p) {
      var tags = p.tags.map(function (t) {
        var o = E.TAGS.filter(function (x) { return x.key === t; })[0];
        return o ? o.label : t;
      }).join(' / ');
      var r = byId[p.id] || {};
      lines.push([S.cur.name || '', S.cur.asset || '', c.typeLabel, S.cur.status, p.sideLabel, p.name || '', p.org || '', tags,
        round2(p.weight), fmt1(p.pct), p.amount, r.bPct === undefined ? '' : fmt1(r.bPct),
        r.bAmount === undefined ? '' : r.bAmount, r.diff === undefined ? '' : r.diff].map(csvCell).join(','));
    });
    lines.push(['', '', '', '', '', '합계', '', '', '', fmt1(c.pctSum), c.amountSum, '', '', ''].map(csvCell).join(','));
    lines.push('');
    lines.push(['총 보수(원)', c.total].map(csvCell).join(','));
    c.sides.forEach(function (s) { lines.push([s.label + ' 보수(원)', s.fee, '배분액(원)', s.amount, '비율(%)', fmt1(s.pct)].map(csvCell).join(',')); });
    lines.push(['검산', c.checks.map(function (x) { return x.label + '=' + (x.ok ? 'OK' : 'FAIL(차액 ' + x.diff + ')'); }).join(' | ')]);

    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '정산_' + String(S.cur.name || '딜').replace(/[\\/:*?"<>|]/g, '_') + '_' + today().replace(/-/g, '') + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1200);
    toast('CSV를 내려받았습니다.');
  }

  function printSheetHTML(c) {
    var rows = c.people.map(function (p, i) {
      var tags = p.tags.map(function (t) {
        var o = E.TAGS.filter(function (x) { return x.key === t; })[0];
        return o ? o.label : t;
      }).join(' / ');
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(p.sideLabel) + '</td><td>' + esc(p.name || '') + '</td>' +
        '<td>' + esc(p.org || '') + '</td><td>' + esc(tags) + '</td>' +
        '<td class="num">' + round2(p.weight) + '</td><td class="num">' + fmt1(p.pct) + '%</td><td class="num">' + fmt(p.amount) + '</td></tr>';
    }).join('');
    var sideRows = c.sides.map(function (s) {
      return '<tr><td>' + esc(s.label) + '</td><td class="num">' + fmt1(s.pct) + '%</td><td class="num">' + fmt(s.amount) + '</td></tr>';
    }).join('');
    return '<div class="st-sheet">' +
      '<div class="st-sheet-head"><h1>자문 보수 배분·정산표</h1>' +
      '<p class="st-sheet-sub">' + esc(c.typeLabel) + ' · ' + esc(S.cur.status) + ' · ' + today() + '</p></div>' +
      '<table class="st-sheet-info"><tbody>' +
        '<tr><th>딜명</th><td>' + esc(S.cur.name || '—') + '</td><th>물건</th><td>' + esc(S.cur.asset || '—') + '</td></tr>' +
        '<tr><th>총 보수</th><td colspan="3"><b>' + fmtWon(c.total) + '</b> (' + fmtShort(c.total) + ')' +
          (c.sides.length > 1 ? ' — ' + c.sides.map(function (s) { return esc(s.label) + ' ' + fmtWon(s.fee); }).join(' + ') : '') + '</td></tr>' +
      '</tbody></table>' +
      '<table class="st-sheet-table"><thead><tr><th>#</th><th>자문</th><th>참여자</th><th>소속·직급</th><th>역할</th><th class="num">가중치</th><th class="num">몫(%)</th><th class="num">금액(원)</th></tr></thead>' +
      '<tbody>' + (rows || '<tr><td colspan="8">참여자 없음</td></tr>') + '</tbody>' +
      '<tfoot><tr><th colspan="6">합계</th><th class="num">' + fmt1(c.pctSum) + '%</th><th class="num">' + fmt(c.amountSum) + '</th></tr></tfoot></table>' +
      '<table class="st-sheet-side"><thead><tr><th>자문</th><th class="num">비율</th><th class="num">배분액(원)</th></tr></thead><tbody>' +
      sideRows + '<tr><th>총 보수</th><th class="num">' + (c.single ? '100.0%' : fmt1(c.split.sell) + ' : ' + fmt1(c.split.buy)) + '</th><th class="num">' + fmt(c.total) + '</th></tr></tbody></table>' +
      '<p class="st-sheet-foot">검산 — ' + c.checks.map(function (x) { return esc(x.label) + ' ' + (x.ok ? '✓' : '⚠(차액 ' + fmt(x.diff) + ')'); }).join(' · ') + '</p>' +
      '<p class="st-sheet-foot">기본 가중치는 화면에서 조정하는 출발값이며 회사 규정이 아닙니다. 이 표는 위 입력값 기준 계산 결과입니다.</p>' +
      '</div>';
  }

  function openPrint() {
    var c = computeA();
    var host = document.getElementById('stPrintHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'stPrintHost';
      host.className = 'st-print-host';
      document.body.appendChild(host);
    }
    host.innerHTML = '<div class="st-print-bar"><b>인쇄 보기</b><span>A4 · 정산표만 인쇄됩니다</span>' +
      '<button type="button" class="st-btn solid" data-act="do-print">인쇄</button>' +
      '<button type="button" class="st-btn" data-act="close-print">닫기</button></div>' +
      printSheetHTML(c);
    host.classList.add('show');
    host.onclick = function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) { if (e.target === host) closePrint(); return; }
      var a = b.getAttribute('data-act');
      if (a === 'close-print') closePrint();
      if (a === 'do-print') {
        document.body.classList.add('st-printing');
        var done = function () {
          document.body.classList.remove('st-printing');
          window.removeEventListener('afterprint', done);
        };
        window.addEventListener('afterprint', done);
        try { window.print(); } catch (err) { /* noop */ }
        setTimeout(done, 2000);
      }
    };
  }
  function closePrint() {
    var host = document.getElementById('stPrintHost');
    if (host) { host.classList.remove('show'); host.innerHTML = ''; }
    document.body.classList.remove('st-printing');
  }

  /* ─────────────────────────── 마운트 ─────────────────────────── */

  function allowed() {
    if (typeof S.opts.allow === 'function') return !!S.opts.allow();
    if (root.naiMap && typeof root.naiMap.role === 'function') return root.naiMap.role() === 'admin';
    return true;
  }

  function mount(host, opts) {
    if (!host) return;
    S.host = host;
    S.opts = opts || {};
    if (!allowed()) {
      host.innerHTML = '<div class="st-card"><p class="st-inline">이 화면은 관리자만 열 수 있습니다.</p></div>';
      return;
    }
    if (!host.__settleMounted) {
      host.__settleMounted = true;
      var st = loadStore();
      S.deals = st.deals;
      S.curId = st.curId;
      S.cur = S.deals.length ? fixDeal(clone(S.deals.filter(function (d) { return d.id === S.curId; })[0] || S.deals[0])) : E.blankDeal(uid('d'));
      if (!S.deals.length) S.deals = [];
      syncB();
      host.innerHTML = shellHTML();
      host.addEventListener('input', onEdit);
      host.addEventListener('change', onChange);
      host.addEventListener('click', onClick);
      renderAll();
    } else {
      paintPick(); paint();
    }
  }

  root.NAI_SETTLE = {
    mount: mount,
    version: E.VERSION,
    closePrint: closePrint,
    state: S
  };
})(typeof window !== 'undefined' ? window : this);
