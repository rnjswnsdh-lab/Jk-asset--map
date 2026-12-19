/* ==== rtms.js — 국토부 부동산 매매 실거래 신고분 (2026-12-19, 2026-12-19 유형 7종 확장) ====
   유형: 상업업무용 · 공장창고 · 토지 · 아파트 · 오피스텔 · 연립다세대 · 단독다가구
   데이터: data/rtms_deals_{YYYY}.json  (딜브릿지) · assets/market/rtms_deals_{YYYY}.json (JK 캐피탈마켓)
           — tools/rtms_sync.py 가 매일 갱신하는 '추가 전용' 파일. 기존 comps(market_dash_2026q3.js)는 안 건드린다.
   노출:   window.OAAB_RTMS.deals({assetId, sector, type}) · byAsset(id) · byAssetType(id) · unmatched({type}) · summary() · applyToDash()
   원칙:   · 지번 완전일치로 매칭된 '확정(신고)' 거래만 들어 있다(추정 매칭 없음).
           · level==='일반(건물)' 거래만 기존 시장분석 거래사례(comps) 표에 덧붙인다.
             level==='집합(호별)' 은 건물 전체 거래가 아니므로(isPartial) comps 에 섞지 않는다.
             level==='토지(필지)' 도 건물 comps 에 섞지 않는다.
   로딩:   market_dash_2026q3.js 뒤에 <script src="rtms.js"> 로 불러야 한다. */
(function () {
  'use strict';
  if (window.OAAB_RTMS && window.OAAB_RTMS.__loaded) return;

  var NOW_YEAR = new Date().getFullYear();
  var YEARS = [NOW_YEAR];
  if (YEARS.indexOf(2026) < 0 && NOW_YEAR <= 2026) YEARS.push(2026);
  /* 이 스크립트가 놓인 위치로 데이터 경로를 고른다 — assets/market/ 이면 그 폴더, 아니면 data/ */
  var SELF_SRC = (document.currentScript && document.currentScript.src) || '';
  var BASES = /\/assets\/market\//.test(SELF_SRC) ? ['assets/market/'] : ['data/'];
  var SECTOR_KEY = { datacenter: 'dc' };

  var state = { ready: false, promise: null, data: { meta: {}, deals: [], unmatched: [] }, applied: 0 };

  function fetchJson(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('rtms ' + r.status + ' ' + url);
      return r.json();
    });
  }

  function loadYear(y) {
    var urls = BASES.map(function (b) { return b + 'rtms_deals_' + y + '.json'; });
    return (function tryNext(i) {
      if (i >= urls.length) return Promise.resolve(null);
      return fetchJson(urls[i]).catch(function () { return tryNext(i + 1); });
    })(0);
  }

  function mergeDoc(acc, doc) {
    if (!doc) return;
    if (doc.meta) {
      acc.meta = acc.meta || {};
      Object.keys(doc.meta).forEach(function (k) {
        if (k === 'assets') { acc.meta.assets = Object.assign(acc.meta.assets || {}, doc.meta.assets); return; }
        if (k === 'counts' || k === 'window') return;
        acc.meta[k] = acc.meta[k] || doc.meta[k];
      });
      if (doc.meta.asOf && (!acc.asOf || doc.meta.asOf > acc.asOf)) acc.asOf = doc.meta.asOf;
    }
    (doc.deals || []).forEach(function (d) { acc.deals.push(d); });
    (doc.unmatched || []).forEach(function (u) { acc.unmatched.push(u); });
  }

  function load() {
    if (state.promise) return state.promise;
    state.promise = Promise.all(YEARS.map(loadYear)).then(function (docs) {
      var acc = { meta: {}, deals: [], unmatched: [] };
      docs.forEach(function (d) { mergeDoc(acc, d); });
      acc.deals.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
      acc.unmatched.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
      state.data = acc;
      state.ready = true;
      state.applied = applyToDash();
      return acc;
    }).catch(function (e) { state.ready = true; return state.data; });
    return state.promise;
  }

  /* 유형 라벨 표시 순서(데이터의 type 필드 그대로 — 이 목록에 없는 값도 받는다) */
  var TYPE_ORDER = ['상업업무용', '공장창고', '토지', '아파트', '오피스텔', '연립다세대', '단독다가구'];

  function toComp(d) {
    var kind = d.type || '상업업무용';
    var tail = d.bldgNm ? ' · ' + d.bldgNm : '';
    var c = {
      id: d.id, assetId: d.assetId, sector: SECTOR_KEY[d.sector] || d.sector, type: kind,
      name: d.name, region: d.region, sub: d.sub, addr: d.addr,
      py: d.py, sqm: d.sqm, price: d.price, ppp: d.ppp, date: d.date,
      status: d.status, src: (d.src || '국토부 실거래 신고') + ' · ' + (d.asOf || ''),
      grade: d.grade || '확정(신고)',
      extra: '국토부 실거래 신고 매칭(지번 일치) · ' + kind + tail + ' · ' + (d.use || '') + ' / ' + (d.dealType || '') +
             ' · 매도 ' + (d.sellerGbn || '-') + ' / 매수 ' + (d.buyerGbn || '-') +
             (d.areaKind ? ' · ' + d.areaKind : ''),
      source: d.source, asOf: d.asOf, level: d.level, isPartial: !!d.isPartial
    };
    return c;
  }

  /* '일반(건물)' 단위 거래만 기존 거래사례(comps)에 덧붙인다. 기존 항목은 지우지 않는다. */
  function applyToDash() {
    var deals = (state.data && state.data.deals) || [];
    var targets = [];
    if (window.OAAB_MKT_DASH && window.OAAB_MKT_DASH.sectors) targets.push(window.OAAB_MKT_DASH);
    if (window.JKCM_MKT_DASH && window.JKCM_MKT_DASH.sectors) targets.push(window.JKCM_MKT_DASH);
    var added = 0;
    targets.forEach(function (D) {
      deals.forEach(function (d) {
        if (d.level !== '일반(건물)') return;              // 집합(호별) 제외
        var sec = D.sectors[SECTOR_KEY[d.sector] || d.sector];
        if (!sec) return;
        sec.comps = sec.comps || [];
        for (var i = 0; i < sec.comps.length; i++) {
          if (sec.comps[i] && sec.comps[i].id === d.id) return;
        }
        sec.comps.push(toComp(d));
        added++;
      });
    });
    return added;
  }

  var api = {
    __loaded: true,
    ready: function () { return load(); },
    types: function () { return TYPE_ORDER.slice(); },
    deals: function (opt) {
      opt = opt || {};
      return (state.data.deals || []).filter(function (d) {
        if (opt.assetId && d.assetId !== opt.assetId) return false;
        if (opt.sector && d.sector !== opt.sector) return false;
        if (opt.type && (d.type || '상업업무용') !== opt.type) return false;
        return true;
      });
    },
    byAsset: function (assetId) { return api.deals({ assetId: assetId }); },
    byAssetType: function (assetId) {
      var out = {};
      api.deals({ assetId: assetId }).forEach(function (d) {
        var k = d.type || '상업업무용';
        out[k] = out[k] || [];
        out[k].push(d);
      });
      return out;
    },
    unmatched: function (opt) {
      opt = opt || {};
      return (state.data.unmatched || []).filter(function (u) {
        if (opt.type && (u.type || '상업업무용') !== opt.type) return false;
        return true;
      });
    },
    summary: function () {
      var ds = state.data.deals || [];
      var assets = {}, byType = {}, byAssetType = {};
      ds.forEach(function (d) {
        var k = d.type || '상업업무용';
        byType[k] = (byType[k] || 0) + 1;
        if (d.assetId) {
          assets[d.assetId] = (assets[d.assetId] || 0) + 1;
          byAssetType[d.assetId] = byAssetType[d.assetId] || {};
          byAssetType[d.assetId][k] = (byAssetType[d.assetId][k] || 0) + 1;
        }
      });
      var types = TYPE_ORDER.filter(function (t) { return byType[t]; });
      Object.keys(byType).forEach(function (t) { if (types.indexOf(t) < 0) types.push(t); });
      return {
        asOf: state.data.asOf || (state.data.meta && state.data.meta.asOf) || '',
        deals: ds.length, assets: Object.keys(assets).length,
        unmatched: (state.data.unmatched || []).length,
        general: ds.filter(function (d) { return d.level === '일반(건물)'; }).length,
        unit: ds.filter(function (d) { return d.isPartial; }).length,
        land: ds.filter(function (d) { return d.level === '토지(필지)'; }).length,
        types: types, byType: byType, byAssetType: byAssetType,
        byAsset: assets
      };
    },
    applyToDash: applyToDash,
    isReady: function () { return state.ready; }
  };
  window.OAAB_RTMS = api;

  function boot() {
    load().then(function () { api.applyToDash(); }).catch(function () { /* 파일 없으면 조용히 넘어간다 */ });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
