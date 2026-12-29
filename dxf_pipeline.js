/* =============================================================================
   딜브릿지 (DealBridge) — dxf_pipeline.js  (2026-12-29)
   -----------------------------------------------------------------------------
   개략설계 화면 안 「📐 도면(DXF)」 탭 — 8단계 도면 기반 3D·물량·하중·공사비·공정표 파이프라인.

     [3D 모델링]            1) 2D 도면 인식   2) 3D 모형   3) 외장 마감·재질
     [물량·비용 산정]       4) 물량 측정      5) 하중 계산  6) 공사비 견적 → 사업수지 반영
     [일정·보고서]          7) 공사 일정      8) 내보내기·검증(JSON / DXF 왕복 재파싱 대조)

   · 100% 브라우저(순수 JS) — 외부 API·서버 없이 GitHub Pages 에서 동작.
   · ASCII DXF 파서: LINE · LWPOLYLINE · POLYLINE/VERTEX · CIRCLE · ARC · ELLIPSE(근사) ·
     SPLINE(근사) · INSERT/BLOCK 전개(중첩·배열) · TEXT · MTEXT · 3DFACE · SOLID.
   · 레이어 자동 분류(한글/영문 동의어) + 사용자 재지정 + 레이어별 재질·높이·켜기/끄기.
   · 배치계획도(외곽/대지만)는 2D 인식·3D 매스까지만 — 물량·하중·견적·공정표는
     「산정 불가 — 층별 평면도 필요」로 정직하게 표시.
   · 자재 프리셋 표는 dxf_material_presets.js 에 분리(window.NAI_DXF_MATERIALS).
   · 단가·자중·공기 계수는 표준품셈 원문이 아닌 일반 현장 범위 가정값.
   · 기존 개략설계(mass_study.js)의 「사업수지로」 경로(NAI_DEVCASE.open)로
     공사비(cost)·연면적(area)을 실어 보냅니다 — devcase.js 가 payload.cost/area 를 받음.

   공개 API: window.NAI_DXF.attach(root, ctx) · .show() · .parseDXF(text) ·
             .sample(kind) · .state · .recalc()
   ========================================================================== */
(function () {
  'use strict';

  var M = window.NAI_DXF_MATERIALS;
  var PY = 3.305785;
  var VER = '2026-12-29a';
  var DISCLAIMER = '초기 사업성·HBU 검토용 개략 가설계이며 인허가·실시설계 CAD 도면이 아닙니다.';
  var ASSUME_NOTE = '표준품셈 원문이 아닌 일반 현장 범위 가정값 — 실시설계·시공사 견적으로 보정하세요.';

  /* 레이어 카테고리 라벨 */
  function catLabel(k) {
    for (var i = 0; i < M.cats.length; i++) if (M.cats[i].k === k) return M.cats[i].n;
    return k || '기타';
  }
  function catColor(k) {
    for (var i = 0; i < M.cats.length; i++) if (M.cats[i].k === k) return M.cats[i].color;
    return '#b0bccb';
  }
  function catOrder(k) {
    for (var i = 0; i < M.cats.length; i++) if (M.cats[i].k === k) return i;
    return 99;
  }

  /* ───────────────────────────── util ───────────────────────────── */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function num(v, d) { var n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : (d || 0); }
  function n0(v) { return isFinite(v) ? Math.round(v).toLocaleString('ko-KR') : '-'; }
  function n1(v) { return isFinite(v) ? (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: 1 }) : '-'; }
  function n2(v) { return isFinite(v) ? (Math.round(v * 100) / 100).toLocaleString('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : '-'; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function round2(v) { return Math.round(v * 100) / 100; }
  function fmt(n) { var r = Math.round(n * 1000) / 1000; if (!isFinite(r)) r = 0; return String(r); }
  function yes(v) { return !!v; }

  function hexToRgb(h) {
    h = String(h || '#888').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return { r: parseInt(h.slice(0, 2), 16) || 0, g: parseInt(h.slice(2, 4), 16) || 0, b: parseInt(h.slice(4, 6), 16) || 0 };
  }
  function shade(hex, k) {
    var c = hexToRgb(hex);
    var f = function (v) { return clamp(Math.round(v * k), 0, 255); };
    return 'rgb(' + f(c.r) + ',' + f(c.g) + ',' + f(c.b) + ')';
  }
  function toast(msg, isErr) {
    if (window.naiToast) { try { window.naiToast(msg, isErr); return; } catch (e) { /* noop */ } }
    var el = $('#toast');
    if (el) { el.textContent = msg; el.className = 'toast' + (isErr ? ' err' : ''); el.classList.remove('hidden'); setTimeout(function () { el.classList.add('hidden'); }, 3200); }
  }

  /* ═══════════════════════════════════════════════════════════════════════
     1. ASCII DXF 파서
     ═══════════════════════════════════════════════════════════════════════ */
  function tokenize(text) {
    var lines = String(text || '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
    var out = [], i = 0, n = lines.length;
    while (i < n) {
      var t = String(lines[i]).trim();
      if (!/^-?\d+$/.test(t)) { i++; continue; }
      var code = parseInt(t, 10);
      var val = (i + 1 < n) ? lines[i + 1] : '';
      out.push([code, val]);
      i += 2;
    }
    return out;
  }

  function splitSections(pairs) {
    var secs = {}, cur = null, i = 0, n = pairs.length;
    while (i < n) {
      var c = pairs[i][0], v = String(pairs[i][1]).trim();
      if (c === 0 && v === 'SECTION') {
        var name = (i + 1 < n && pairs[i + 1][0] === 2) ? String(pairs[i + 1][1]).trim().toUpperCase() : '';
        cur = secs[name] || (secs[name] = []);
        i += 2; continue;
      }
      if (c === 0 && v === 'ENDSEC') { cur = null; i++; continue; }
      if (cur) cur.push(pairs[i]);
      i++;
    }
    return secs;
  }

  function gFirst(g, code) {
    for (var i = 0; i < g.length; i++) if (g[i][0] === code) return g[i][1];
    return undefined;
  }
  function gRaw(g, code) {
    var v = gFirst(g, code);
    return v === undefined ? '' : String(v).replace(/\r/g, '');
  }
  function gStr(g, code, d) { var v = gFirst(g, code); return v === undefined ? d : String(v).trim(); }
  function gNum(g, code, d) { var v = gFirst(g, code); if (v === undefined) return d; var x = parseFloat(String(v)); return isFinite(x) ? x : d; }
  function gAll(g, code) { var a = []; for (var i = 0; i < g.length; i++) if (g[i][0] === code) a.push(String(g[i][1])); return a; }

  function cleanMText(s) {
    return String(s || '')
      .replace(/\\P/g, ' ')
      .replace(/\\[A-Za-z][^;]*;/g, '')
      .replace(/\\[~]/g, ' ')
      .replace(/[{}]/g, '')
      .replace(/\s+/g, ' ').trim();
  }

  function bulgePts(p1, p2, b) {
    if (!b || Math.abs(b) < 1e-6) return [];
    var theta = 4 * Math.atan(b);
    var dx = p2.x - p1.x, dy = p2.y - p1.y;
    var chord = Math.sqrt(dx * dx + dy * dy);
    if (chord < 1e-9) return [];
    var dmid = (chord / 2) * (1 - b * b) / (2 * b);
    var mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
    var nx = -dy / chord, ny = dx / chord;
    var cx = mx + nx * dmid, cy = my + ny * dmid;
    var a0 = Math.atan2(p1.y - cy, p1.x - cx);
    var seg = clamp(Math.ceil(Math.abs(theta) / (Math.PI / 12)), 2, 24);
    var out = [];
    for (var k = 1; k < seg; k++) {
      var a = a0 + theta * k / seg;
      var r = Math.sqrt((p1.x - cx) * (p1.x - cx) + (p1.y - cy) * (p1.y - cy));
      out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, z: p1.z || 0 });
    }
    return out;
  }

  function buildEntity(type, g, skipped) {
    var layer = gStr(g, 8, '0') || '0';
    var e, i;
    if (type === 'LINE') {
      return { type: 'LINE', layer: layer,
        pts: [{ x: gNum(g, 10, 0), y: gNum(g, 20, 0), z: gNum(g, 30, 0) }, { x: gNum(g, 11, 0), y: gNum(g, 21, 0), z: gNum(g, 31, 0) }] };
    }
    if (type === 'LWPOLYLINE') {
      var closed = (gNum(g, 70, 0) & 1) === 1;
      var elev = gNum(g, 38, 0);
      var pts = [], cur = null;
      for (i = 0; i < g.length; i++) {
        var c = g[i][0];
        if (c === 10) { cur = { x: parseFloat(String(g[i][1])) || 0, y: 0, z: elev, bulge: 0 }; pts.push(cur); }
        else if (c === 20 && cur) { cur.y = parseFloat(String(g[i][1])) || 0; }
        else if (c === 42 && cur) { cur.bulge = parseFloat(String(g[i][1])) || 0; }
        else if (c === 30 && cur) { cur.z = parseFloat(String(g[i][1])) || 0; }
      }
      if (pts.length < 2) return null;
      /* bulge(곡선) → 꺾은선 근사 */
      var hasB = false; for (i = 0; i < pts.length; i++) if (Math.abs(pts[i].bulge || 0) > 1e-6) { hasB = true; break; }
      if (hasB) {
        var out = [];
        for (i = 0; i < pts.length; i++) {
          var p1 = pts[i], p2 = pts[(i + 1) % pts.length];
          if (i === pts.length - 1 && !closed) { out.push({ x: p1.x, y: p1.y, z: p1.z }); break; }
          out.push({ x: p1.x, y: p1.y, z: p1.z });
          var bp = bulgePts(p1, p2, p1.bulge);
          for (var j = 0; j < bp.length; j++) out.push(bp[j]);
        }
        pts = out;
      }
      return { type: 'POLY', layer: layer, closed: closed, pts: pts.map(function (p) { return { x: p.x, y: p.y, z: p.z || 0 }; }) };
    }
    if (type === 'CIRCLE') {
      return { type: 'CIRCLE', layer: layer, center: { x: gNum(g, 10, 0), y: gNum(g, 20, 0), z: gNum(g, 30, 0) }, r: Math.abs(gNum(g, 40, 0)) };
    }
    if (type === 'ARC') {
      return { type: 'ARC', layer: layer, center: { x: gNum(g, 10, 0), y: gNum(g, 20, 0), z: gNum(g, 30, 0) },
        r: Math.abs(gNum(g, 40, 0)), a0: gNum(g, 50, 0), a1: gNum(g, 51, 360) };
    }
    if (type === 'TEXT' || type === 'ATTDEF') {
      var hx = (gNum(g, 72, 0) || gNum(g, 73, 0)) ? gNum(g, 11, gNum(g, 10, 0)) : gNum(g, 10, 0);
      var hy = (gNum(g, 72, 0) || gNum(g, 73, 0)) ? gNum(g, 21, gNum(g, 20, 0)) : gNum(g, 20, 0);
      var txt = gRaw(g, 1).trim();
      if (!txt) return null;
      return { type: 'TEXT', layer: layer, pos: { x: hx, y: hy, z: gNum(g, 30, 0) }, text: txt, h: gNum(g, 40, 2.5), rot: gNum(g, 50, 0) };
    }
    if (type === 'MTEXT') {
      var mt = '';
      var chunks = gAll(g, 3);
      for (i = 0; i < chunks.length; i++) mt += chunks[i];
      mt += gRaw(g, 1);
      mt = cleanMText(mt);
      if (!mt) return null;
      return { type: 'TEXT', layer: layer, pos: { x: gNum(g, 10, 0), y: gNum(g, 20, 0), z: gNum(g, 30, 0) }, text: mt, h: gNum(g, 40, 2.5), rot: gNum(g, 50, 0) };
    }
    if (type === 'INSERT') {
      return { type: 'INSERT', layer: layer, name: gStr(g, 2, ''), pos: { x: gNum(g, 10, 0), y: gNum(g, 20, 0), z: gNum(g, 30, 0) },
        sx: gNum(g, 41, 1) || 1, sy: gNum(g, 42, 1) || 1, sz: gNum(g, 43, 1) || 1, rot: gNum(g, 50, 0),
        cols: Math.max(1, Math.round(gNum(g, 70, 1))), rows: Math.max(1, Math.round(gNum(g, 71, 1))),
        colSp: gNum(g, 44, 0), rowSp: gNum(g, 45, 0) };
    }
    if (type === '3DFACE') {
      var fp = [];
      var codes = [[10, 20, 30], [11, 21, 31], [12, 22, 32], [13, 23, 33]];
      for (i = 0; i < 4; i++) fp.push({ x: gNum(g, codes[i][0], 0), y: gNum(g, codes[i][1], 0), z: gNum(g, codes[i][2], 0) });
      /* 13 == 12 이면 삼각형 */
      if (Math.abs(fp[3].x - fp[2].x) < 1e-9 && Math.abs(fp[3].y - fp[2].y) < 1e-9 && Math.abs(fp[3].z - fp[2].z) < 1e-9) fp.pop();
      return { type: 'FACE', layer: layer, pts: fp };
    }
    if (type === 'SOLID' || type === 'TRACE') {
      var sp = [];
      var sc = [[10, 20, 30], [11, 21, 31], [12, 22, 32], [13, 23, 33]];
      for (i = 0; i < 4; i++) sp.push({ x: gNum(g, sc[i][0], 0), y: gNum(g, sc[i][1], 0), z: gNum(g, sc[i][2], 0) });
      /* SOLID 꼭짓점 순서: 1,2,4,3 */
      var o = [sp[0], sp[1], sp[3], sp[2]];
      return { type: 'POLY', layer: layer, closed: true, pts: o };
    }
    if (type === 'ELLIPSE') {
      var cx0 = gNum(g, 10, 0), cy0 = gNum(g, 20, 0), cz0 = gNum(g, 30, 0);
      var mx = gNum(g, 11, 1), my = gNum(g, 21, 0), mz = gNum(g, 31, 0);
      var ratio = gNum(g, 40, 1);
      var t0 = gNum(g, 41, 0), t1 = gNum(g, 42, Math.PI * 2);
      var mlen = Math.sqrt(mx * mx + my * my), mnx = -my * ratio, mny = mx * ratio;
      var epts = [];
      for (i = 0; i <= 32; i++) {
        var t = t0 + (t1 - t0) * i / 32;
        epts.push({ x: cx0 + Math.cos(t) * mx + Math.sin(t) * mnx, y: cy0 + Math.cos(t) * my + Math.sin(t) * mny, z: cz0 + Math.sin(t) * mz });
      }
      var eclosed = Math.abs(Math.abs(t1 - t0) - Math.PI * 2) < 0.01;
      if (eclosed) epts.pop();
      return { type: 'POLY', layer: layer, closed: eclosed, pts: epts, _mlen: mlen };
    }
    if (type === 'SPLINE') {
      var fx = gAll(g, 11), fy = gAll(g, 21), fz = gAll(g, 31);
      var sx = gAll(g, 10), sy = gAll(g, 20), sz = gAll(g, 30);
      var xs = fx.length >= 2 ? fx : sx, ys = fx.length >= 2 ? fy : sy, zs = fx.length >= 2 ? fz : sz;
      var spts = [];
      for (i = 0; i < Math.min(xs.length, ys.length); i++) spts.push({ x: parseFloat(xs[i]) || 0, y: parseFloat(ys[i]) || 0, z: parseFloat(zs[i] || 0) || 0 });
      if (spts.length < 2) return null;
      return { type: 'POLY', layer: layer, closed: false, pts: spts };
    }
    if (type === 'LEADER') {
      var lx = gAll(g, 10), ly = gAll(g, 20);
      var lpts = [];
      for (i = 0; i < Math.min(lx.length, ly.length); i++) lpts.push({ x: parseFloat(lx[i]) || 0, y: parseFloat(ly[i]) || 0, z: 0 });
      if (lpts.length < 2) return null;
      return { type: 'POLY', layer: layer, closed: false, pts: lpts };
    }
    if (type === 'DIMENSION' || type === 'HATCH' || type === 'POINT' || type === 'XLINE' || type === 'RAY' || type === 'VIEWPORT' || type === 'WIPEOUT' || type === 'IMAGE') {
      if (skipped) skipped[type] = (skipped[type] || 0) + 1;
      return null;
    }
    if (skipped) skipped[type] = (skipped[type] || 0) + 1;
    return null;
  }

  function parseEntityList(pairs, skipped) {
    var list = [], i = 0, n = pairs.length;
    while (i < n) {
      while (i < n && pairs[i][0] !== 0) i++;
      if (i >= n) break;
      var type = String(pairs[i][1]).trim().toUpperCase();
      i++;
      var g = [];
      while (i < n && pairs[i][0] !== 0) { g.push(pairs[i]); i++; }
      if (!type || type === 'SEQEND' || type === 'VERTEX' || type === 'ENDBLK' || type === 'BLOCK' || type === 'SECTION' || type === 'ENDSEC') continue;
      if (type === 'POLYLINE') {
        var flags = gNum(g, 70, 0), layer = gStr(g, 8, '0') || '0';
        var verts = [];
        while (i < n && pairs[i][0] === 0 && String(pairs[i][1]).trim().toUpperCase() === 'VERTEX') {
          i++;
          var vg = [];
          while (i < n && pairs[i][0] !== 0) { vg.push(pairs[i]); i++; }
          var vf = gNum(vg, 70, 0);
          if (vf & 16) continue;   /* spline frame control vertex */
          verts.push({ x: gNum(vg, 10, 0), y: gNum(vg, 20, 0), z: gNum(vg, 30, 0), bulge: gNum(vg, 42, 0) });
        }
        if (i < n && pairs[i][0] === 0 && String(pairs[i][1]).trim().toUpperCase() === 'SEQEND') {
          i++; while (i < n && pairs[i][0] !== 0) i++;
        }
        if (verts.length >= 2) {
          list.push({ type: 'POLY', layer: layer, closed: !!(flags & 1), pts: verts.map(function (p) { return { x: p.x, y: p.y, z: p.z }; }) });
        }
        continue;
      }
      var e = buildEntity(type, g, skipped);
      if (e) list.push(e);
    }
    return list;
  }

  function parseBlocks(pairs) {
    var blocks = {}, i = 0, n = pairs.length;
    while (i < n) {
      if (pairs[i][0] === 0 && String(pairs[i][1]).trim().toUpperCase() === 'BLOCK') {
        i++;
        var blk = { name: '', base: { x: 0, y: 0, z: 0 }, entities: [] };
        while (i < n && pairs[i][0] !== 0) {
          if (pairs[i][0] === 2) blk.name = String(pairs[i][1]).trim();
          if (pairs[i][0] === 10) blk.base.x = num(pairs[i][1], 0);
          if (pairs[i][0] === 20) blk.base.y = num(pairs[i][1], 0);
          if (pairs[i][0] === 30) blk.base.z = num(pairs[i][1], 0);
          i++;
        }
        var ep = [];
        while (i < n) {
          if (pairs[i][0] === 0 && String(pairs[i][1]).trim().toUpperCase() === 'ENDBLK') { i++; break; }
          ep.push(pairs[i]); i++;
        }
        var sk = {};
        blk.entities = parseEntityList(ep, sk);
        if (blk.name) blocks[blk.name.toUpperCase()] = blk;
        continue;
      }
      i++;
    }
    return blocks;
  }

  /* 2D 아핀행렬 [a,b,c,d,e,f] — x'=a x + c y + e, y'=b x + d y + f */
  function mId() { return [1, 0, 0, 1, 0, 0]; }
  function mMul(m1, m2) {
    return [
      m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1],
      m1[0] * m2[2] + m1[2] * m2[3], m1[1] * m2[2] + m1[3] * m2[3],
      m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
    ];
  }
  function mTr(x, y) { return [1, 0, 0, 1, x, y]; }
  function mSc(sx, sy) { return [sx, 0, 0, sy, 0, 0]; }
  function mRot(deg) { var r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0]; }
  function applyXY(m, x, y) { return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] }; }

  function cloneEnt(e) {
    if (e.type === 'LINE' || e.type === 'POLY' || e.type === 'FACE') {
      return { type: e.type, layer: e.layer, closed: e.closed, pts: e.pts.map(function (p) { return { x: p.x, y: p.y, z: p.z || 0 }; }) };
    }
    if (e.type === 'CIRCLE' || e.type === 'ARC') {
      return { type: e.type, layer: e.layer, center: { x: e.center.x, y: e.center.y, z: e.center.z || 0 }, r: e.r, a0: e.a0, a1: e.a1 };
    }
    if (e.type === 'TEXT') return { type: 'TEXT', layer: e.layer, pos: { x: e.pos.x, y: e.pos.y, z: e.pos.z || 0 }, text: e.text, h: e.h, rot: e.rot };
    if (e.type === 'INSERT') return JSON.parse(JSON.stringify(e));
    return JSON.parse(JSON.stringify(e));
  }

  function transformEnt(e, m, zs, zo) {
    var i, q;
    if (e.type === 'LINE' || e.type === 'POLY' || e.type === 'FACE') {
      for (i = 0; i < e.pts.length; i++) {
        q = applyXY(m, e.pts[i].x, e.pts[i].y);
        e.pts[i].x = q.x; e.pts[i].y = q.y; e.pts[i].z = (e.pts[i].z || 0) * zs + zo;
      }
    } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
      q = applyXY(m, e.center.x, e.center.y);
      e.center.x = q.x; e.center.y = q.y; e.center.z = (e.center.z || 0) * zs + zo;
      var det = Math.abs(m[0] * m[3] - m[1] * m[2]);
      e.r = e.r * Math.sqrt(det);
      if (e.type === 'ARC') { var rot = Math.atan2(m[1], m[0]) * 180 / Math.PI; e.a0 += rot; e.a1 += rot; }
    } else if (e.type === 'TEXT') {
      q = applyXY(m, e.pos.x, e.pos.y);
      e.pos.x = q.x; e.pos.y = q.y; e.pos.z = (e.pos.z || 0) * zs + zo;
      var det2 = Math.abs(m[0] * m[3] - m[1] * m[2]);
      e.h = e.h * Math.sqrt(det2);
      e.rot += Math.atan2(m[1], m[0]) * 180 / Math.PI;
    }
    return e;
  }

  function expandInserts(rawList, blocks) {
    var out = [], LIMIT = 60000, truncated = false;

    function walk(list, layerInherit, m, zs, zo, depth) {
      for (var i = 0; i < list.length; i++) {
        if (out.length >= LIMIT) { truncated = true; return; }
        var e = list[i];
        if (e.type === 'INSERT') {
          if (depth > 6) continue;
          var blk = blocks[String(e.name || '').toUpperCase()];
          if (!blk) continue;
          var cols = Math.max(1, e.cols || 1), rows = Math.max(1, e.rows || 1);
          for (var cc = 0; cc < cols; cc++) {
            for (var rr = 0; rr < rows; rr++) {
              var ix = e.pos.x + cc * (e.colSp || 0), iy = e.pos.y + rr * (e.rowSp || 0);
              var local = mMul(mTr(ix, iy), mMul(mRot(e.rot || 0), mMul(mSc(e.sx || 1, e.sy || 1), mTr(-blk.base.x, -blk.base.y))));
              var nm = mMul(m, local);
              var nl = (e.layer && e.layer !== '0') ? e.layer : layerInherit;
              walk(blk.entities, nl, nm, zs * (e.sz || 1), zo + zs * (e.pos.z || 0), depth + 1);
            }
          }
        } else {
          var c = cloneEnt(e);
          if (layerInherit && (!c.layer || c.layer === '0')) c.layer = layerInherit;
          transformEnt(c, m, zs, zo);
          out.push(c);
        }
      }
    }
    walk(rawList, '', mId(), 1, 0, 0);
    return { list: out, truncated: truncated };
  }

  function parseRaw(text) {
    var pairs = tokenize(text);
    if (!pairs.length) return { error: 'DXF 내용을 읽지 못했습니다 (그룹코드 없음).' };
    var secs = splitSections(pairs);
    var header = {};
    var hp = secs.HEADER || [];
    for (var i = 0; i < hp.length; i++) {
      if (hp[i][0] === 9) {
        var name = String(hp[i][1]).trim().toUpperCase();
        var val = (i + 1 < hp.length) ? String(hp[i + 1][1]).trim() : '';
        header[name] = val;
      }
    }
    var blocks = parseBlocks(secs.BLOCKS || []);
    var skipped = {};
    var ents = parseEntityList(secs.ENTITIES || [], skipped);
    var exp = expandInserts(ents, blocks);
    if (!exp.list.length) return { error: 'DXF ENTITIES 에서 그릴 수 있는 요소를 찾지 못했습니다.' };
    return { header: header, blocks: blocks, rawEntities: exp.list, truncated: exp.truncated, skipped: skipped, insunits: parseInt(header['$INSUNITS'] || '0', 10) || 0, entityTypeIn: (secs.ENTITIES || []).length };
  }

  var UNIT_INFO = {
    mm: { n: 'mm', scale: 0.001 }, cm: { n: 'cm', scale: 0.01 }, m: { n: 'm', scale: 1 },
    dm: { n: 'dm', scale: 0.1 }, 'in': { n: 'in', scale: 0.0254 }, ft: { n: 'ft', scale: 0.3048 }
  };
  var INSUNITS_MAP = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm', 14: 'dm' };

  function rawBBox(list) {
    var minX = 1e18, minY = 1e18, maxX = -1e18, maxY = -1e18, has = false;
    function pt(x, y) { if (!isFinite(x) || !isFinite(y)) return; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; has = true; }
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.type === 'LINE' || e.type === 'POLY' || e.type === 'FACE') {
        for (var j = 0; j < e.pts.length; j++) pt(e.pts[j].x, e.pts[j].y);
      } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
        pt(e.center.x - e.r, e.center.y - e.r); pt(e.center.x + e.r, e.center.y + e.r);
      } else if (e.type === 'TEXT') {
        pt(e.pos.x, e.pos.y);
      }
    }
    if (!has) return null;
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY, w: maxX - minX, d: maxY - minY };
  }

  function detectUnit(doc) {
    var iu = doc.insunits;
    if (INSUNITS_MAP[iu]) {
      var k = INSUNITS_MAP[iu];
      return { unit: k, scale: UNIT_INFO[k].scale, src: '$INSUNITS ' + iu, auto: true };
    }
    var bb = doc._rawBBox || rawBBox(doc.rawEntities);
    var mx = bb ? Math.max(bb.w, bb.d) : 0;
    if (mx > 1500) return { unit: 'mm', scale: 0.001, src: '도면 크기 추정 (' + n0(mx) + ')', auto: true };
    if (mx > 150) return { unit: 'cm', scale: 0.01, src: '도면 크기 추정 (' + n0(mx) + ')', auto: true };
    return { unit: 'm', scale: 1, src: '도면 크기 추정 (' + n0(mx) + ')', auto: true };
  }

  /* 레이어 이름 → 카테고리 자동 분류 */
  function classifyLayer(name) {
    var s = String(name || '').toUpperCase().replace(/[\[\]\(\)\{\}]/g, ' ').trim();
    if (!s) return 'other';
    if (/(^|[^A-Z])(DIM|DIMS|DIMENSION|ANNO|TEXT|TXT|NOTE|NOTES|TITLE|LABEL|LABELS|GRID|AXIS|DEFPOINT|HATCH|CENTER|MARK|TAG)($|[^A-Z])/.test(s) ||
        /치수|주석|문자|텍스트|축선|태그|도면명|표제/.test(s)) return 'anno';
    if (/SITE|SITEPLAN|BOUND|BOUNDARY|PROPERTY|PARCEL|PLOT|LAND|대지|부지|경계|용지/.test(s)) return 'site';
    if (/CORE|STAIR|ELEV|ELEVATOR|ESCAL|LIFT|SHAFT|TOILET|RESTROOM|코어|계단|엘리|승강|화장실|전기실|기계실|AHU|(^|[^A-Z])WC($|[^A-Z])|(^|[^A-Z])PS($|[^A-Z])/.test(s)) return 'core';
    if (/PARTITION|PARTI|칸막|내벽|INTERIOR|INT[-_ ]?WALL|(^|[^A-Z])IW[-_ ]/.test(s)) return 'partition';
    if (/COLUMN|PILLAR|기둥|^COL([-_ ]|$)|^C[-_ ]|^C\d/.test(s)) return 'column';
    if (/WALL|벽|^W[-_ ]|^W\d/.test(s)) return 'wall';
    if (/DOOR|WINDOW|WINS|(^|[^A-Z])WIN($|[^A-Z])|창|문|^D[-_ ]|^D\d|^WD|GLASS|CURTAIN|^MW[-_ ]|OPENING|개구|도어|도크/.test(s)) return 'opening';
    if (/ROOF|지붕|옥상/.test(s)) return 'roof';
    if (/SLAB|FLOOR|DECK|PLATE|바닥|^S[-_ ]|^S\d/.test(s)) return 'slab';
    return 'other';
  }

  /* ═══════════════════════════════════════════════════════════════════════
     2. 정규화 · 지표
     ═══════════════════════════════════════════════════════════════════════ */
  function polyLen(pts, closed) {
    var L = 0, n = pts.length, i;
    for (i = 1; i < n; i++) L += Math.sqrt(Math.pow(pts[i].x - pts[i - 1].x, 2) + Math.pow(pts[i].y - pts[i - 1].y, 2));
    if (closed && n > 1) L += Math.sqrt(Math.pow(pts[0].x - pts[n - 1].x, 2) + Math.pow(pts[0].y - pts[n - 1].y, 2));
    return L;
  }
  function polyArea(pts) {
    var a = 0, n = pts.length;
    for (var i = 0; i < n; i++) {
      var j = (i + 1) % n;
      a += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
    }
    return a / 2;
  }
  function entLength(e) {
    if (e.type === 'LINE') return Math.sqrt(Math.pow(e.pts[1].x - e.pts[0].x, 2) + Math.pow(e.pts[1].y - e.pts[0].y, 2));
    if (e.type === 'POLY') return polyLen(e.pts, !!e.closed);
    if (e.type === 'CIRCLE') return 2 * Math.PI * e.r;
    if (e.type === 'ARC') {
      var sw = e.a1 - e.a0; while (sw < 0) sw += 360; while (sw > 360) sw -= 360;
      return Math.abs(sw) * Math.PI / 180 * e.r;
    }
    if (e.type === 'FACE') return polyLen(e.pts, true);
    return 0;
  }
  function closedArea(e) {
    if (e.type === 'POLY' && e.closed && e.pts.length >= 3) { var a = Math.abs(polyArea(e.pts)); return a; }
    if (e.type === 'CIRCLE') return Math.PI * e.r * e.r;
    return 0;
  }
  function entZ(e) {
    if (e.type === 'LINE' || e.type === 'POLY' || e.type === 'FACE') {
      var s = 0, k = 0; for (var i = 0; i < e.pts.length; i++) { s += e.pts[i].z || 0; k++; }
      return k ? s / k : 0;
    }
    if (e.type === 'CIRCLE' || e.type === 'ARC') return e.center.z || 0;
    if (e.type === 'TEXT') return e.pos.z || 0;
    return 0;
  }

  /* 도면 정규화(단위 스케일 → m, 원점을 도면 중심으로) */
  function normalizeDoc(doc, unitKey) {
    var u = (unitKey && unitKey !== 'auto') ? { unit: unitKey, scale: UNIT_INFO[unitKey].scale, src: '사용자 선택' } : doc.unitDetect;
    var sc = u.scale;
    var ents = doc.rawEntities.map(function (e) {
      var c = cloneEnt(e), i, q;
      if (c.type === 'LINE' || c.type === 'POLY' || c.type === 'FACE') {
        for (i = 0; i < c.pts.length; i++) { c.pts[i].x *= sc; c.pts[i].y *= sc; c.pts[i].z = (c.pts[i].z || 0) * sc; }
      } else if (c.type === 'CIRCLE' || c.type === 'ARC') {
        c.center.x *= sc; c.center.y *= sc; c.center.z = (c.center.z || 0) * sc; c.r *= sc;
      } else if (c.type === 'TEXT') {
        c.pos.x *= sc; c.pos.y *= sc; c.pos.z = (c.pos.z || 0) * sc; c.h *= sc;
      }
      return c;
    });
    var bb = rawBBox(ents) || { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, d: 0 };
    var cx = (bb.minX + bb.maxX) / 2, cy = (bb.minY + bb.maxY) / 2;
    var minZ = 1e18;
    ents.forEach(function (e) { var z = entZ(e); if (z < minZ) minZ = z; });
    if (!isFinite(minZ)) minZ = 0;
    ents.forEach(function (e) {
      if (e.type === 'LINE' || e.type === 'POLY' || e.type === 'FACE') {
        for (var i = 0; i < e.pts.length; i++) { e.pts[i].x -= cx; e.pts[i].y -= cy; e.pts[i].z -= minZ; }
      } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
        e.center.x -= cx; e.center.y -= cy; e.center.z -= minZ;
      } else if (e.type === 'TEXT') {
        e.pos.x -= cx; e.pos.y -= cy; e.pos.z -= minZ;
      }
    });
    /* 레이어 집계 */
    var lmap = {}, layers = [];
    ents.forEach(function (e) {
      var nm = e.layer || '0';
      var L = lmap[nm];
      if (!L) { L = lmap[nm] = { name: nm, count: 0, types: {}, length: 0, area: 0 }; layers.push(L); }
      L.count++;
      L.types[e.type] = (L.types[e.type] || 0) + 1;
      L.length += entLength(e);
      L.area += closedArea(e);
    });
    layers.forEach(function (L) { L.length = Math.round(L.length * 100) / 100; L.area = Math.round(L.area * 100) / 100; });
    layers.sort(function (a, b) { return b.count - a.count; });
    return { entities: ents, extent: { w: bb.w, d: bb.d }, layers: layers, unitUsed: u, center: { x: cx, y: cy }, minZ: minZ };
  }

  /* ═══════════════════════════════════════════════════════════════════════
     3. 파이프라인 상태
     ═══════════════════════════════════════════════════════════════════════ */
  var state = {
    root: null, ctx: null, doc: null, raw: null,
    activeStep: 2,
    unitSel: 'auto',
    floors: 1, floorH: 4.0, use: 'office',
    presets: null,           /* 부위별 자재 프리셋 (용도 프리셋으로 채움) */
    ls: {},                  /* 레이어별 설정 { enabled, material, height } */
    catOv: {},               /* 레이어 분류 재지정 */
    floorSel: 'all',
    view: { yaw: -32, pitch: 34, zoom: 1 },
    viewMode: 'iso',
    q: null,
    verify: null,
    msg: null,
    sampleName: '',
    fileName: '',
    _drag: null,
    _timer: null,
    _rootDoc: null,
    _showPending: false
  };

  function presetDefault(useKey) {
    var p = M.usePresets[useKey] || M.usePresets.office;
    var o = {};
    M.parts.forEach(function (pt) { o[pt.k] = p[pt.k]; });
    return o;
  }

  function layerSet(name) {
    if (!state.ls[name]) state.ls[name] = { enabled: true, material: 'auto', height: '' };
    return state.ls[name];
  }

  function itemOf(partKey, itemKey) {
    for (var i = 0; i < M.parts.length; i++) if (M.parts[i].k === partKey) {
      for (var j = 0; j < M.parts[i].items.length; j++) if (M.parts[i].items[j].k === itemKey) return M.parts[i].items[j];
    }
    return null;
  }
  function itemAny(itemKey) {
    for (var i = 0; i < M.parts.length; i++) {
      for (var j = 0; j < M.parts[i].items.length; j++) if (M.parts[i].items[j].k === itemKey) return { part: M.parts[i].k, item: M.parts[i].items[j] };
    }
    return null;
  }

  function applyDocSettings() {
    var doc = state.doc; if (!doc) return;
    doc.layers.forEach(function (L) {
      var s = layerSet(L.name);
      L.cat = state.catOv[L.name] || classifyLayer(L.name);
      L.enabled = s.enabled !== false;
      L.material = s.material || 'auto';
      L.height = s.height === '' || s.height == null ? '' : num(s.height, 0);
      L.color = catColor(L.cat);
    });
    doc.layers.sort(function (a, b) {
      var d = catOrder(a.cat) - catOrder(b.cat);
      return d !== 0 ? d : (b.count - a.count);
    });
  }

  /* 해석된 레이어 재질 (auto → 부위 프리셋, flat → 단색) */
  function resolveLayerItem(L) {
    if (L.material && L.material !== 'auto') {
      if (L.material === 'flat') return { k: 'flat', n: '단색', short: '단색', color: null, pat: 'none', dead: 0, delta: 0, sched: 1, _flat: true };
      var it = itemAny(L.material);
      if (it) return it.item;
      return null;
    }
    var partK = M.catToPart[L.cat];
    if (!partK) return null;
    var it2 = itemOf(partK, state.presets[partK]);
    return it2;
  }
  function autoLabelFor(L) {
    if (L.cat === 'site' || L.cat === 'anno' || L.cat === 'other') return '단색';
    var it = resolveLayerItem(L);
    if (!it) return '단색';
    return it.n;
  }
  function layerH(L) {
    var h = num(L.height, 0);
    return h > 0.05 ? h : Math.max(1, num(state.floorH, 4));
  }

  /* ── 층 감지 (Z 또는 층명) ── */
  function layerFloorTag(layerName) {
    var s = String(layerName || '');
    var m = s.match(/(?:^|[-_ ])B?(\d{1,2})\s*F(?:[-_ ]|$)/i);
    if (m) return parseInt(m[1], 10);
    m = s.match(/(\d{1,2})\s*층/);
    if (m) return parseInt(m[1], 10);
    return null;
  }
  function detectFloors(doc, fh) {
    if (!doc) return null;
    var hasTag = false, i;
    for (i = 0; i < doc.entities.length; i++) { if (layerFloorTag(doc.entities[i].layer) != null) { hasTag = true; break; } }
    if (hasTag) {
      var tm = {};
      doc.entities.forEach(function (e) {
        var t = layerFloorTag(e.layer);
        var key = (t == null) ? 1 : t;
        (tm[key] = tm[key] || []).push(e);
      });
      var keys = [];
      for (var k in tm) if (Object.prototype.hasOwnProperty.call(tm, k)) keys.push(parseInt(k, 10));
      keys.sort(function (a, b) { return a - b; });
      if (keys.length >= 2) return keys.map(function (kk) { return tm[kk]; });
      return null;
    }
    /* Z 좌표로 층 구분 */
    var zs = {}, anyZ = false;
    doc.entities.forEach(function (e) {
      var z = entZ(e);
      if (Math.abs(z) > 0.05) anyZ = true;
      var key = Math.round(z / 0.5) * 0.5;
      (zs[key] = zs[key] || []).push(e);
    });
    var zk = [];
    for (var zz in zs) if (Object.prototype.hasOwnProperty.call(zs, zz)) zk.push(parseFloat(zz));
    zk.sort(function (a, b) { return a - b; });
    if (zk.length >= 2 && anyZ) return zk.map(function (z2) { return zs[z2]; });
    return null;
  }

  /* ── 엔티티 집합의 물량 지표 ── */
  function metricsFor(ents, layerInfo) {
    var m = {
      wallLen: 0, wallCount: 0, partitionLen: 0, partitionCount: 0, openingCount: 0, openingLen: 0,
      colCount: 0, colArea: 0, colClosed: 0, colLineLen: 0,
      coreArea: 0, coreCount: 0, slabArea: 0, slabCount: 0, roofArea: 0, siteArea: 0, otherArea: 0,
      allLen: 0, bbox: null, colLayersHit: {}
    };
    var minX = 1e18, minY = 1e18, maxX = -1e18, maxY = -1e18;
    function pt(x, y) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i];
      var inf = layerInfo[e.layer] || { cat: 'other', enabled: true };
      if (!inf.enabled) continue;
      var cat = inf.cat, len = entLength(e), area = closedArea(e);
      m.allLen += len;
      if (cat === 'wall') { m.wallLen += len; m.wallCount++; ptBounds(e, pt); }
      else if (cat === 'partition') { m.partitionLen += len; m.partitionCount++; ptBounds(e, pt); }
      else if (cat === 'opening') { m.openingCount++; m.openingLen += len; ptBounds(e, pt); }
      else if (cat === 'column') {
        if (area > 0.01 && area < 9) { m.colCount++; m.colArea += area; m.colClosed++; }
        else if (e.type === 'LINE') m.colLineLen += len;
        if (e.type === 'POLY' || e.type === 'CIRCLE' || e.type === 'LINE') ptBounds(e, pt);
      }
      else if (cat === 'core') { if (area > 0.01) { m.coreArea += area; m.coreCount++; } ptBounds(e, pt); }
      else if (cat === 'slab') { if (area > 1) { m.slabArea += area; m.slabCount++; } ptBounds(e, pt); }
      else if (cat === 'roof') { if (area > 1) m.roofArea += area; ptBounds(e, pt); }
      else if (cat === 'site') { if (area > 1) m.siteArea += area; ptBounds(e, pt); }
      else if (cat === 'other') { if (area > 1) m.otherArea += area; ptBounds(e, pt); }
    }
    if (!m.colClosed && m.colLineLen > 0) {
      /* 닫힌 폴리곤이 없는 기둥 레이어 — 선분 길이 휴리스틱 */
      var side = M.qtyDefaults.colFallbackSide;
      m.colCount = Math.max(1, Math.round(m.colLineLen / (4 * side)));
      m.colArea = m.colCount * M.qtyDefaults.colSection;
      m.colEst = 1;
    }
    if (minX < 1e17) m.bbox = { minX: minX, minY: minY, maxX: maxX, maxY: maxY, w: maxX - minX, d: maxY - minY, area: (maxX - minX) * (maxY - minY) };
    return m;
  }
  function ptBounds(e, fn) {
    if (e.type === 'LINE' || e.type === 'POLY' || e.type === 'FACE') {
      for (var i = 0; i < e.pts.length; i++) fn(e.pts[i].x, e.pts[i].y);
    } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
      fn(e.center.x - e.r, e.center.y - e.r); fn(e.center.x + e.r, e.center.y + e.r);
    }
  }

  /* ── 큰 닫힌 폴리곤(배치계획도 매스) ── */
  function bigClosedPoly(ents, layerInfo) {
    var best = null, bestA = 0;
    for (var i = 0; i < ents.length; i++) {
      var e = ents[i], inf = layerInfo[e.layer] || {};
      if (!inf.enabled || inf.cat === 'anno' || inf.cat === 'site') continue;
      if (e.type === 'POLY' && e.closed) {
        var a = Math.abs(polyArea(e.pts));
        if (a > bestA) { bestA = a; best = e; }
      }
    }
    return best ? { pts: best.pts, area: bestA, layer: best.layer } : null;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     4. 계산 (물량 · 하중 · 공사비 · 공정표)
     ═══════════════════════════════════════════════════════════════════════ */
  function baseCostRow(useKey) {
    var map = M.costRowByUse[useKey] || M.costRowByUse.office;
    var row = null;
    try {
      var CC = window.ConstructionCost && window.ConstructionCost.data && window.ConstructionCost.data.latest2026;
      if (CC) for (var i = 0; i < CC.length; i++) if (CC[i].id === map.id) { row = CC[i]; break; }
    } catch (e) { /* noop */ }
    if (row && row.p && row.total) {
      return { id: map.id, name: row.name || map.n, total: row.total, p: row.p, source: '범CM 2026.02 — 딜브릿지 홈 공사비 위젯 원문' };
    }
    var fb = M.costRowsFallback[map.id];
    return { id: map.id, name: map.n, total: fb.total, p: fb.p, source: '범CM 2026.02 — 내장 사본' };
  }

  function derive() {
    var doc = state.doc;
    if (!doc) { state.q = null; return null; }
    applyDocSettings();
    var fh = Math.max(1, num(state.floorH, 4));
    var QD = M.qtyDefaults;

    /* 레이어 정보 맵 */
    var linfo = {};
    doc.layers.forEach(function (L) { linfo[L.name] = { cat: L.cat, enabled: L.enabled !== false }; });

    /* 층 구분 */
    var groups = detectFloors(doc, fh);
    var multi = !!(groups && groups.length > 1);
    var floorsIn = Math.max(1, Math.round(num(state.floors, 1)));
    var effFloors = multi ? groups.length : floorsIn;

    /* 지표 — 단층 도면이면 전체, 다층이면 층별 합산 */
    var mAll = metricsFor(doc.entities, linfo);
    /* 도면 유형 판정은 레이어 켜기/끄기와 무관하게 — 전체 레이어 기준(한 번 판정) */
    var linfoFull = {};
    doc.layers.forEach(function (L) { linfoFull[L.name] = { cat: L.cat, enabled: true }; });
    var mFull = metricsFor(doc.entities, linfoFull);
    var mPerFloor = mAll, aboveGfa = 0, floorFootprints = [];

    function footprintOf(mm) {
      if (mm.slabArea > 1) return { area: mm.slabArea, src: 'DXF 슬래브 폴리곤 면적' };
      if (mm.bbox && mm.bbox.area > 1) return { area: mm.bbox.area, src: '벽·기둥·코어 외곽 bbox (DXF)' };
      return { area: 0, src: '—' };
    }

    var q = {
      multi: multi, floors: effFloors, floorH: fh, aboveGfa: 0, footprint: 0, footprintSrc: '',
      coreArea: mAll.coreArea, columnCount: mAll.colCount, columnArea: mAll.colArea, colEst: !!mAll.colEst,
      wallLen: mAll.wallLen, wallCount: mAll.wallCount, partitionLen: mAll.partitionLen, partitionCount: mAll.partitionCount,
      openingCount: mAll.openingCount, openingLen: mAll.openingLen,
      slabArea: mAll.slabArea, roofArea: mAll.roofArea, siteArea: mAll.siteArea, otherArea: mAll.otherArea,
      extent: doc.extent,
      planType: 'site', planTypeBasis: '',
      wallThick: QD.wallThick, partitionThick: QD.partitionThick, slabThick: QD.slabThick, roofThick: QD.roofThick,
      massPoly: null, groups: groups
    };

    /* 도면 유형 판정: 벽·기둥이 충분하면 평면도, 외곽/대지만 있으면 배치계획도 */
    var isFloor = (mFull.wallLen >= 6 && mFull.wallCount >= 2) || mFull.colCount >= 4 || (mFull.coreArea > 1 && (mFull.wallLen >= 2 || mFull.colCount >= 2));
    q.planType = isFloor ? 'floor' : 'site';
    q.planTypeBasis = '벽 ' + n1(mFull.wallLen) + 'm(' + mFull.wallCount + '개) · 기둥 ' + mFull.colCount + '개 · 코어 ' + n1(mFull.coreArea) + '㎡ · 슬래브 ' + n0(mFull.slabArea) + '㎡ · 대지 ' + n0(mFull.siteArea) + '㎡';

    if (isFloor) {
      if (multi) {
        groups.forEach(function (gs) {
          var mm = metricsFor(gs, linfo);
          var fp = footprintOf(mm);
          floorFootprints.push(fp.area);
          aboveGfa += fp.area > 0 ? fp.area : 0;
        });
        q.footprint = effFloors > 0 ? aboveGfa / effFloors : 0;
        q.footprintSrc = '다층 도면 — 층별 슬래브 폴리곤 합';
        /* 다층 도면: 레이어 길이·개수는 전체 합(이미 전 층 포함) */
        q.coreArea = mAll.coreArea;
      } else {
        var fp1 = footprintOf(mAll);
        q.footprint = fp1.area;
        q.footprintSrc = fp1.src;
        aboveGfa = fp1.area * effFloors;
      }
      q.aboveGfa = aboveGfa;
    } else {
      var bp = bigClosedPoly(doc.entities, linfo);
      q.massPoly = bp;
      var massArea = bp ? bp.area : (mAll.bbox ? mAll.bbox.area : 0);
      q.massArea = massArea;
      q.footprint = massArea;
      q.footprintSrc = bp ? '배치계획도 건물 외곽 폴리곤 (매스)' : '도면 외곽 bbox (매스 추정)';
      q.aboveGfa = massArea * effFloors;
    }

    /* 레이어별 가중치(재질 배분용) */
    doc.layers.forEach(function (L) {
      var w = 0;
      if (L.enabled === false) { L._w = 0; return; }
      if (L.cat === 'wall' || L.cat === 'partition') w = L.length * layerH(L);
      else if (L.cat === 'opening') w = L.length * Math.min(QD.openingHeight, layerH(L));
      else if (L.cat === 'slab' || L.cat === 'roof' || L.cat === 'core') w = L.area;
      else if (L.cat === 'column') w = L.area > 0.01 ? L.area : (L.count * QD.colSection);
      L._w = w;
    });

    /* 자재 구성 — 부위별 가중 평균 */
    var mix = {};
    M.parts.forEach(function (pt) {
      mix[pt.k] = { k: pt.k, n: pt.n, wl: 0, items: {}, shares: [], wDead: 0, wDelta: 0, wSched: 1, main: null };
    });
    doc.layers.forEach(function (L) {
      if (L.enabled === false) return;
      var partK = M.catToPart[L.cat];
      if (!partK) return;
      var it = resolveLayerItem(L);
      if (!it) return;
      var w = L._w > 0 ? L._w : (L.count || 0);
      if (!(w > 0)) return;
      var mx = mix[partK];
      mx.items[it.k] = mx.items[it.k] || { item: it, w: 0 };
      mx.items[it.k].w += w;
      mx.wl += w;
    });
    M.parts.forEach(function (pt) {
      var mx = mix[pt.k];
      if (!(mx.wl > 0)) {
        var de = itemOf(pt.k, state.presets[pt.k]);
        if (de) { mx.items[de.k] = { item: de, w: 1 }; mx.wl = 1; }
      }
      var ids = Object.keys(mx.items);
      ids.sort(function (a, b) { return mx.items[b].w - mx.items[a].w; });
      ids.forEach(function (id) {
        var zu = mx.items[id], sh = zu.w / (mx.wl || 1);
        mx.shares.push({ k: zu.item.k, n: zu.item.n, short: zu.item.short, color: zu.item.color, pat: zu.item.pat, dead: zu.item.dead, delta: zu.item.delta, sched: zu.item.sched, share: sh, note: zu.item.note });
        mx.wDead += sh * zu.item.dead;
        mx.wDelta += sh * zu.item.delta;
        mx.wSched += sh * (zu.item.sched - 1);
      });
      mx.main = mx.shares.length ? mx.shares[0] : null;
    });
    q.mix = mix;

    /* 물량 — 레이어별 높이 반영 */
    var wallVol = 0, partVol = 0, wallAreaTotal = 0, partAreaTotal = 0, facDeadTotal = 0, partDeadTotal = 0;
    doc.layers.forEach(function (L) {
      if (L.enabled === false) return;
      var it = resolveLayerItem(L);
      var dead = it ? num(it.dead, 0) : 0;
      if (L.cat === 'wall') {
        var vh = layerH(L);
        wallVol += L.length * QD.wallThick * vh;
        wallAreaTotal += L.length * vh;
        facDeadTotal += L.length * vh * dead;
      } else if (L.cat === 'partition') {
        var ph = layerH(L);
        partVol += L.length * QD.partitionThick * ph;
        partAreaTotal += L.length * ph;
        partDeadTotal += L.length * ph * dead;
      }
    });
    if (!multi) {
      wallVol *= effFloors; partVol *= effFloors; wallAreaTotal *= effFloors; partAreaTotal *= effFloors;
      facDeadTotal *= effFloors; partDeadTotal *= effFloors;
    }
    var colVol = q.columnArea * fh * (multi ? 1 : effFloors);
    var coreVol = q.coreArea * fh * (multi ? 1 : effFloors);
    var slabVol = q.slabArea * QD.slabThick * (multi ? 1 : effFloors);
    var roofAreaAll = q.roofArea > 1 ? q.roofArea : (isFloor ? q.footprint : 0);
    var roofVol = roofAreaAll * QD.roofThick * (multi ? 1 : 1);

    q.vol = {
      wallLenTotal: q.wallLen * (multi ? 1 : effFloors),
      partitionLenTotal: q.partitionLen * (multi ? 1 : effFloors),
      wallVol: wallVol, partitionVol: partVol, columnVol: colVol, coreVol: coreVol, slabVol: slabVol, roofVol: roofVol,
      totalVol: wallVol + partVol + colVol + coreVol + slabVol + roofVol,
      wallAreaTotal: wallAreaTotal, partitionAreaTotal: partAreaTotal,
      slabAreaTotal: q.slabArea * (multi ? 1 : effFloors)
    };
    q.wallVol = wallVol; q.partitionVol = partVol; q.columnVol = colVol; q.coreVol = coreVol; q.slabVol = slabVol; q.roofVol = roofVol;

    /* 하중 */
    if (isFloor) {
      var floorAreaTotal = q.aboveGfa;
      var perFloorArea = effFloors > 0 ? floorAreaTotal / effFloors : 0;
      var structDead = mix.structure.wDead;
      var finDead = mix.floorFinish.wDead;
      var roofDead = mix.roof.wDead;
      /* partDeadTotal·facDeadTotal 은 이미 전 층 합계(단층 도면은 ×floors) → 전체 연면적으로 나누면 바닥면적 환산 kN/㎡ */
      var partShare = floorAreaTotal > 0 ? partDeadTotal / floorAreaTotal : 0;
      var facShare = floorAreaTotal > 0 ? facDeadTotal / floorAreaTotal : 0;
      var floorDead = structDead + finDead + partShare + facShare;
      var lv = M.liveLoads[state.use] || M.liveLoads.office;
      var totalDead = floorDead * floorAreaTotal + roofDead * (q.footprint || 0);
      var totalLive = lv.v * floorAreaTotal;
      q.loads = {
        key: state.use, live: lv,
        structDead: structDead, finDead: finDead, partShare: partShare, facShare: facShare, roofDead: roofDead,
        floorDead: floorDead, floorTotal: floorDead + lv.v,
        floorArea: perFloorArea, perFloorLoad: (floorDead + lv.v) * perFloorArea,
        totalDead: totalDead, totalLive: totalLive, total: totalDead + totalLive,
        tonf: (totalDead + totalLive) / 9.80665
      };
    } else q.loads = null;

    /* 공사비 견적 */
    if (isFloor && q.aboveGfa > 0) {
      var row = baseCostRow(state.use);
      var deltaTotal = mix.structure.wDelta + mix.facade.wDelta + mix.partition.wDelta + mix.floorFinish.wDelta + mix.roof.wDelta;
      var gfaPy = q.aboveGfa / PY;
      var partsOut = [], sumThk = 0, sumLo = 0, sumHi = 0;
      M.costParts.forEach(function (cp) {
        var rng = row.p[cp.k] || [0, 0];
        var lo = rng[0], hi = rng[1];
        var adj = cp.k === 'b' ? deltaTotal : 0;
        var mid = Math.max(0, (lo + hi) / 2 + adj);
        sumThk += mid; sumLo += Math.max(0, lo + adj); sumHi += Math.max(0, hi + adj);
        partsOut.push({ k: cp.k, n: cp.n, lo: lo, hi: hi, adj: adj, thk: mid, man: mid / 10, eok: mid * gfaPy / 100000 });
      });
      partsOut.forEach(function (p) { p.share = sumThk > 0 ? p.thk / sumThk : 0; });
      q.cost = {
        row: row, baseName: row.name, source: row.source, deltaTotal: deltaTotal,
        parts: partsOut, sumThk: sumThk, perPyMan: sumThk / 10, perPyThk: sumThk,
        totalEok: sumThk * gfaPy / 100000, lowEok: sumLo * gfaPy / 100000, highEok: sumHi * gfaPy / 100000,
        gfaPy: gfaPy,
        deltaDetail: [
          { n: '구조체', v: mix.structure.wDelta, label: mix.structure.shares.map(function (s) { return s.n; }).join(' + ') },
          { n: '외장재', v: mix.facade.wDelta, label: mix.facade.shares.map(function (s) { return s.n; }).join(' + ') },
          { n: '내벽·칸막이', v: mix.partition.wDelta, label: mix.partition.shares.map(function (s) { return s.n; }).join(' + ') },
          { n: '바닥 마감', v: mix.floorFinish.wDelta, label: mix.floorFinish.shares.map(function (s) { return s.n; }).join(' + ') },
          { n: '단열·지붕', v: mix.roof.wDelta, label: mix.roof.shares.map(function (s) { return s.n; }).join(' + ') }
        ]
      };
    } else q.cost = null;

    /* 공정표 */
    if (isFloor) {
      var bs = doc.basement || 0;
      var siteM2 = q.siteArea > 1 ? q.siteArea : (q.footprint * 1.6 || 1000);
      var fl = Math.max(1, effFloors);
      var permit = clamp(4 + q.aboveGfa / 25000 + fl * 0.06, 4, 9);
      var siteD = 1.5 + bs * 0.4 + clamp(siteM2 / 15000, 0.3, 4);
      var found = 2 + bs * 0.5 + clamp(q.footprint / 3000, 0.3, 5);
      var fS = mix.structure.wSched, faS = mix.facade.wSched, fiS = Math.max(mix.partition.wSched, mix.floorFinish.wSched);
      var frame = Math.max(1.5, fl * (0.5 + fl * 0.006)) * fS;
      var facadeD = Math.max(1.2, frame * 0.45) * faS;
      var finishD = Math.max(1.5, fl * 0.2) * fiS + 1.5;
      var mepD = frame * 0.55 + finishD * 0.5 + 1.5;
      var closeD = 1.5;
      var tasks = [
        { k: 'permit',  n: '설계·인허가',       s: 0,                                   d: permit,  note: '설계·심의·인허가 — 규모 연동 ' + n1(permit) + '개월' },
        { k: 'site',    n: '토공',               s: Math.max(0, permit * 0.75),          d: siteD,   note: '대지 ' + n0(siteM2) + '㎡ · 지하 ' + bs + '층' },
        { k: 'found',   n: '기초',               s: Math.max(0, permit * 0.75) + siteD,  d: found,   note: '지하 ' + bs + '층 · 건축면적 ' + n0(q.footprint) + '㎡' },
        { k: 'frame',   n: '골조',               s: Math.max(0, permit * 0.75) + siteD + found, d: frame, note: fl + '층 × 구조 공기계수 ' + n2(fS) + ' (' + (mix.structure.main ? mix.structure.main.n : '') + ')' },
        { k: 'facade',  n: '외장',               s: 0, d: facadeD, note: '골조 30% 시점 착수 · 외장 공기계수 ' + n2(faS) },
        { k: 'mep',     n: '설비(MEP)',          s: 0, d: mepD, note: '기초 후 착수 — 골조·마감과 병행' },
        { k: 'finish',  n: '마감',               s: 0, d: finishD, note: '골조 80% 시점 착수 · 마감 공기계수 ' + n2(fiS) },
        { k: 'close',   n: '준공·사용승인',      s: 0, d: closeD, note: '외장·설비·마감 완료 후' }
      ];
      var frameT = tasks[3], facadeT = tasks[4], mepT = tasks[5], finishT = tasks[6];
      facadeT.s = frameT.s + frameT.d * 0.3;
      mepT.s = frameT.s + 0.3;   /* 기초 종료(골조 착수) + 0.3 */
      finishT.s = frameT.s + frameT.d * 0.8;
      var pre = Math.max(facadeT.s + facadeT.d, mepT.s + mepT.d, finishT.s + finishT.d);
      tasks[7].s = pre;
      var total = pre + closeD;
      /* PC·철골 비교용 골조 개월 */
      var altFrame = {};
      M.parts[0].items.forEach(function (it) { altFrame[it.k] = Math.max(1.5, fl * (0.5 + fl * 0.006)) * it.sched; });
      q.sched = { tasks: tasks, total: total, permit: permit, frame: frame, altFrame: altFrame, close: closeD };
    } else q.sched = null;

    q.heightM = (effFloors - 1) * fh + fh;
    /* 레이어별 높이 override 가 층고보다 크면 건물 최고 높이에 반영 */
    var maxLh = 0;
    doc.layers.forEach(function (L) { if (L.enabled !== false && num(L.height, 0) > maxLh) maxLh = num(L.height, 0); });
    if (maxLh > fh) q.heightM = (effFloors - 1) * fh + maxLh;
    q.fh = fh;
    q.gfaPy = q.aboveGfa / PY;

    state.q = q;
    return q;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     5. 샘플 DXF 3종 (원클릭 체험)
     ═══════════════════════════════════════════════════════════════════════ */
  function dxfHead(insunits) {
    return ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1027', '9', '$INSUNITS', '70', String(insunits), '0', 'ENDSEC'];
  }
  function dLine(layer, x1, y1, x2, y2) {
    return ['0', 'LINE', '8', layer, '10', fmt(x1), '20', fmt(y1), '30', '0', '11', fmt(x2), '21', fmt(y2), '31', '0'];
  }
  function dPoly(layer, pts, closed) {
    var a = ['0', 'LWPOLYLINE', '8', layer, '90', String(pts.length), '70', closed ? '1' : '0'];
    for (var i = 0; i < pts.length; i++) { a.push('10', fmt(pts[i][0]), '20', fmt(pts[i][1])); }
    return a;
  }
  function dRect(layer, x0, y0, x1, y1) { return dPoly(layer, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], true); }
  function dCircle(layer, cx, cy, r) { return ['0', 'CIRCLE', '8', layer, '10', fmt(cx), '20', fmt(cy), '30', '0', '40', fmt(r)]; }
  function dText(layer, x, y, h, txt) { return ['0', 'TEXT', '8', layer, '10', fmt(x), '20', fmt(y), '30', '0', '40', fmt(h), '1', txt]; }
  function dIns(layer, name, x, y) { return ['0', 'INSERT', '8', layer, '2', name, '10', fmt(x), '20', fmt(y), '30', '0', '41', '1', '42', '1', '43', '1', '50', '0']; }
  function dBlock(name, ents) {
    var a = ['0', 'BLOCK', '8', '0', '2', name, '70', '0', '10', '0', '20', '0', '30', '0'];
    for (var i = 0; i < ents.length; i++) a = a.concat(ents[i]);
    a = a.concat(['0', 'ENDBLK']);
    return a;
  }
  function wrapDXF(head, blockPairs, entPairs) {
    var lines = head.slice();
    if (blockPairs && blockPairs.length) lines = lines.concat(['0', 'SECTION', '2', 'BLOCKS'], blockPairs, ['0', 'ENDSEC']);
    lines = lines.concat(['0', 'SECTION', '2', 'ENTITIES'], entPairs, ['0', 'ENDSEC', '0', 'EOF']);
    return lines.join('\n');
  }

  function sampleDXF(kind) {
    var L = [];
    if (kind === 'office') {
      /* 오피스 기준층 — 40m × 24m (mm 단위) */
      var blk = dBlock('COL600', [dRect('0', -300, -300, 300, 300)]);
      var E = [];
      E = E.concat(dRect('SLAB', 0, 0, 40000, 24000));
      E = E.concat(dRect('WALL', 0, 0, 40000, 24000));
      E = E.concat(dRect('CORE', 16000, 7000, 24000, 17000));
      E = E.concat(dLine('PARTITION', 20000, 0, 20000, 7000));
      E = E.concat(dLine('PARTITION', 20000, 17000, 20000, 24000));
      var xs = [0, 8000, 16000, 24000, 32000, 40000], ys = [0, 8000, 16000, 24000], i, j;
      for (i = 0; i < xs.length; i++) for (j = 0; j < ys.length; j++) E = E.concat(dIns('COL', 'COL600', xs[i], ys[j]));
      /* 개구부 — door 4, window 4 */
      [8000, 16000, 24000, 32000].forEach(function (x) { E = E.concat(dLine('DOOR', x - 450, 0, x + 450, 0)); });
      [4000, 10000, 14000, 20000].forEach(function (y) { E = E.concat(dLine('WIN', 40000, y - 1000, 40000, y + 1000)); });
      E = E.concat(dLine('DIM', 0, -1200, 40000, -1200));
      E = E.concat(dText('DIM', 19000, -2200, 500, '40,000'));
      E = E.concat(dText('TEXT', 1000, 22500, 600, 'OFFICE TYPICAL FLOOR 40m x 24m'));
      return wrapDXF(dxfHead(4), blk, E);
    }
    if (kind === 'logistics') {
      /* 물류센터 평면 — 100m × 60m (mm 단위, 한글 레이어) */
      var blk2 = dBlock('COL800', [dRect('0', -400, -400, 400, 400)]);
      var E2 = [];
      E2 = E2.concat(dRect('바닥', 0, 0, 100000, 60000));
      E2 = E2.concat(dRect('벽', 0, 0, 100000, 60000));
      E2 = E2.concat(dRect('코어', 44000, 25000, 56000, 35000));
      var x2, y2;
      for (x2 = 0; x2 <= 100000; x2 += 12500)
        for (y2 = 0; y2 <= 60000; y2 += 12000)
          E2 = E2.concat(dIns('기둥', 'COL800', x2, y2));
      var dk;
      for (dk = 0; dk < 12; dk++) E2 = E2.concat(dLine('도크(문)', 6000 + dk * 7500, 0, 9000 + dk * 7500, 0));
      E2 = E2.concat(dLine('치수', 0, -1500, 100000, -1500));
      E2 = E2.concat(dText('치수', 47000, -2600, 700, '100,000'));
      E2 = E2.concat(dText('치수', 101500, 28000, 700, '60,000'));
      E2 = E2.concat(dText('TEXT', 1500, 57000, 800, 'LOGISTICS CENTER FLOOR PLAN 100m x 60m'));
      return wrapDXF(dxfHead(4), blk2, E2);
    }
    if (kind === 'site') {
      /* 배치계획도 — 대지 140m × 90m (m 단위) */
      var E3 = [];
      E3 = E3.concat(dRect('SITE', 0, 0, 140, 90));
      E3 = E3.concat(dRect('BUILDING', 30, 20, 110, 70));
      E3 = E3.concat(dPoly('ROAD', [[0, 8], [140, 8]], false));
      E3 = E3.concat(dPoly('ROAD', [[10, 0], [10, 90]], false));
      E3 = E3.concat(dCircle('GREEN', 122, 78, 9));
      E3 = E3.concat(dCircle('GREEN', 122, 30, 7));
      E3 = E3.concat(dText('TEXT', 32, 73, 2.2, 'PLANNED BUILDING 80m x 50m'));
      E3 = E3.concat(dText('TEXT', 4, 86, 2.2, 'SITE BOUNDARY 140m x 90m'));
      return wrapDXF(dxfHead(6), null, E3);
    }
    return null;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     6. 내보내기 — 정리된 DXF · JSON · 왕복 재파싱 검증
     ═══════════════════════════════════════════════════════════════════════ */
  function buildDXFString(doc) {
    var out = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1027', '9', '$INSUNITS', '70', '6', '9', '$EXTMIN', '10', '0', '20', '0', '30', '0', '9', '$EXTMAX', '10', '0', '20', '0', '30', '0', '0', 'ENDSEC'];
    var ents = [];
    doc.entities.forEach(function (e) {
      var layer = String(e.layer || '0').replace(/[\r\n]/g, ' ') || '0';
      if (e.type === 'LINE') {
        ents.push('0', 'LINE', '8', layer, '10', fmt(e.pts[0].x), '20', fmt(e.pts[0].y), '30', fmt(e.pts[0].z || 0), '11', fmt(e.pts[1].x), '21', fmt(e.pts[1].y), '31', fmt(e.pts[1].z || 0));
      } else if (e.type === 'POLY') {
        ents.push('0', 'LWPOLYLINE', '8', layer, '90', String(e.pts.length), '70', e.closed ? '1' : '0');
        for (var i = 0; i < e.pts.length; i++) ents.push('10', fmt(e.pts[i].x), '20', fmt(e.pts[i].y));
        var z0 = e.pts.length ? (e.pts[0].z || 0) : 0;
        if (Math.abs(z0) > 1e-6) ents.push('38', fmt(z0));
      } else if (e.type === 'CIRCLE') {
        ents.push('0', 'CIRCLE', '8', layer, '10', fmt(e.center.x), '20', fmt(e.center.y), '30', fmt(e.center.z || 0), '40', fmt(e.r));
      } else if (e.type === 'ARC') {
        ents.push('0', 'ARC', '8', layer, '10', fmt(e.center.x), '20', fmt(e.center.y), '30', fmt(e.center.z || 0), '40', fmt(e.r), '50', fmt(e.a0), '51', fmt(e.a1));
      } else if (e.type === 'TEXT') {
        ents.push('0', 'TEXT', '8', layer, '10', fmt(e.pos.x), '20', fmt(e.pos.y), '30', fmt(e.pos.z || 0), '40', fmt(e.h), '50', fmt(e.rot || 0), '1', String(e.text).replace(/[\r\n]/g, ' '));
      } else if (e.type === 'FACE') {
        var cp = [['10', '20', '30'], ['11', '21', '31'], ['12', '22', '32'], ['13', '23', '33']];
        ents.push('0', '3DFACE', '8', layer);
        for (var k = 0; k < 4; k++) {
          var p = e.pts[Math.min(k, e.pts.length - 1)];
          ents.push(cp[k][0], fmt(p.x), cp[k][1], fmt(p.y), cp[k][2], fmt(p.z || 0));
        }
      }
    });
    out = out.concat(['0', 'SECTION', '2', 'ENTITIES'], ents, ['0', 'ENDSEC', '0', 'EOF']);
    return out.join('\n');
  }

  function verifyRoundtrip(doc) {
    if (!doc) return null;
    var text = buildDXFString(doc);
    var raw2 = parseRaw(text);
    if (raw2.error) return { ok: false, error: raw2.error, text: text };
    var n2doc = normalizeDoc(Object.assign({}, raw2, { unitDetect: { unit: 'm', scale: 1, src: '$INSUNITS 6' } }), 'm');
    var a = doc.entities.length, b = n2doc.entities.length;
    var ta = {}, tb = {};
    doc.entities.forEach(function (e) { ta[e.type] = (ta[e.type] || 0) + 1; });
    n2doc.entities.forEach(function (e) { tb[e.type] = (tb[e.type] || 0) + 1; });
    var types = ['LINE', 'POLY', 'CIRCLE', 'ARC', 'TEXT', 'FACE'];
    var rows = [];
    var allExact = (a === b);
    types.forEach(function (t) {
      var ca = ta[t] || 0, cb = tb[t] || 0;
      if (ca || cb) { rows.push({ k: t, a: ca, b: cb, ok: ca === cb }); if (ca !== cb) allExact = false; }
    });
    function sumLen(d, f) { var s = 0; d.entities.forEach(function (e) { if (f(e)) s += entLength(e); }); return s; }
    function sumArea(d, f) { var s = 0; d.entities.forEach(function (e) { if (f(e)) s += closedArea(e); }); return s; }
    var LA = sumLen(doc, function () { return true; }), LB = sumLen(n2doc, function () { return true; });
    var catMap = {};
    doc.layers.forEach(function (L) { catMap[L.name] = L.cat; });
    var SA = sumArea(doc, function (e) { var c = catMap[e.layer]; return c === 'slab' || c === 'core'; });
    var SB = sumArea(n2doc, function (e) { var c = catMap[e.layer]; return c === 'slab' || c === 'core'; });
    var dL = LA > 0 ? Math.abs(LA - LB) / LA * 100 : 0;
    var dS = SA > 0 ? Math.abs(SA - SB) / SA * 100 : 0;
    var areaOk = dS < 0.1, lenOk = dL < 0.2;
    return {
      ok: !!(allExact && areaOk && lenOk),
      at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      rows: rows, countA: a, countB: b, countOk: allExact,
      layerA: doc.layers.length, layerB: n2doc.layers.length, layerOk: doc.layers.length === n2doc.layers.length,
      lenA: LA, lenB: LB, lenDiffPct: dL, lenOk: lenOk,
      areaA: SA, areaB: SB, areaDiffPct: dS, areaOk: areaOk,
      textLen: text.length,
      text: text
    };
  }
  function layerOf(doc, name) {
    for (var i = 0; i < doc.layers.length; i++) if (doc.layers[i].name === name) return doc.layers[i];
    return null;
  }

  function buildExportJSON() {
    var q = state.q, doc = state.doc;
    var v = state.verify;
    var layers = doc.layers.map(function (L) {
      return {
        name: L.name, category: L.cat, categoryLabel: catLabel(L.cat), count: L.count, types: L.types,
        lengthM: L.length, areaM2: L.area, enabled: L.enabled !== false,
        material: L.material || 'auto', resolvedMaterial: (function () { var it = resolveLayerItem(L); return it ? it.n : '단색'; })(),
        heightOverrideM: L.height === '' ? null : num(L.height, 0)
      };
    });
    var partsOut = {};
    M.parts.forEach(function (pt) {
      var mx = q && q.mix ? q.mix[pt.k] : null;
      partsOut[pt.k] = {
        label: pt.n, selected: state.presets[pt.k],
        selectedName: (itemOf(pt.k, state.presets[pt.k]) || {}).n || '',
        shares: mx && mx.shares ? mx.shares.map(function (s) { return { k: s.k, n: s.n, share: Math.round(s.share * 1000) / 10, dead: s.dead, delta: s.delta, sched: s.sched }; }) : [],
        weightedDead: mx ? mx.wDead : null, weightedDelta: mx ? mx.wDelta : null, weightedSched: mx ? mx.wSched : null
      };
    });
    return {
      schema: 'dealbridge.dxf-pipeline.v1',
      version: VER,
      generatedAt: new Date().toISOString(),
      generator: '딜브릿지 개략설계 · 도면(DXF) 파이프라인',
      disclaimer: DISCLAIMER,
      assumptionsNote: ASSUME_NOTE,
      file: {
        name: state.fileName || state.sampleName || '',
        unitDetected: doc.unitDetect ? doc.unitDetect.unit : null,
        unitApplied: doc.unitUsed.unit, unitScaleToM: doc.unitUsed.scale, unitSource: doc.unitUsed.src,
        insunits: state.raw ? state.raw.insunits : null,
        entityCount: doc.entities.length, layerCount: doc.layers.length,
        extentM: { w: Math.round(doc.extent.w * 100) / 100, d: Math.round(doc.extent.d * 100) / 100 }
      },
      planType: q.planType, planTypeLabel: q.planType === 'floor' ? '평면도' : '배치계획도', planTypeBasis: q.planTypeBasis,
      inputs: { use: state.use, useName: (M.usePresets[state.use] || {}).n || state.use, floors: q.floors, floorH: q.floorH, multiFloorDetected: q.multi },
      layers: layers,
      materialPresets: {
        use: state.use, useName: (M.usePresets[state.use] || {}).n || state.use,
        parts: partsOut,
        layerOverrides: doc.layers.filter(function (L) { return L.material && L.material !== 'auto'; }).map(function (L) { return { layer: L.name, material: L.material }; }),
        heightOverrides: doc.layers.filter(function (L) { return L.height !== '' && num(L.height, 0) > 0; }).map(function (L) { return { layer: L.name, heightM: num(L.height, 0) }; }),
        table: 'dxf_material_presets.js (v' + M.version + ') — ' + M.note
      },
      quantities: q.planType === 'floor' ? {
        footprintM2: Math.round(q.footprint * 100) / 100, footprintSource: q.footprintSrc,
        aboveGfaM2: Math.round(q.aboveGfa * 100) / 100, aboveGfaPy: Math.round(q.gfaPy * 100) / 100,
        floorH: q.floorH, floors: q.floors, heightM: Math.round(q.heightM * 100) / 100,
        wallLenM: Math.round(q.wallLen * 100) / 100, partitionLenM: Math.round(q.partitionLen * 100) / 100,
        openingCount: q.openingCount, columnCount: q.columnCount, columnSectionM2: Math.round(q.columnArea * 100) / 100,
        coreAreaM2: Math.round(q.coreArea * 100) / 100, slabAreaM2: Math.round(q.slabArea * 100) / 100,
        wallVolumeM3: Math.round(q.wallVol * 10) / 10, partitionVolumeM3: Math.round(q.partitionVol * 10) / 10,
        columnVolumeM3: Math.round(q.columnVol * 10) / 10, coreVolumeM3: Math.round(q.coreVol * 10) / 10,
        slabVolumeM3: Math.round(q.slabVol * 10) / 10, roofVolumeM3: Math.round(q.roofVol * 10) / 10,
        totalVolumeM3: Math.round(q.vol.totalVol * 10) / 10,
        defaults: M.qtyDefaults, grades: '수량·면적·길이 = 확정(DXF) / 두께·높이 기반 체적 = 추정(기본값)'
      } : { blocked: '산정 불가 — 층별 평면도 필요', massAreaM2: Math.round((q.massArea || 0) * 100) / 100 },
      loads: q.loads ? {
        liveLoadUse: q.loads.key, liveLoadName: q.loads.live.n, liveLoadKNm2: q.loads.live.v,
        liveLoadRange: [q.loads.live.lo, q.loads.live.hi], liveLoadNote: q.loads.live.note,
        deadKNm2: { structure: q.loads.structDead, floorFinish: q.loads.finDead, partitionShare: Math.round(q.loads.partShare * 1000) / 1000, facadeShare: Math.round(q.loads.facShare * 1000) / 1000, roof: q.loads.roofDead, floorTotal: Math.round(q.loads.floorDead * 1000) / 1000 },
        floorTotalKNm2: Math.round(q.loads.floorTotal * 1000) / 1000,
        totalDeadKN: Math.round(q.loads.totalDead), totalLiveKN: Math.round(q.loads.totalLive), totalKN: Math.round(q.loads.total), totalTonf: Math.round(q.loads.tonf),
        note: 'KDS 41 10 15 일반 범위 가정값 — 구조 설계하중 아님'
      } : null,
      cost: q.cost ? {
        baseRow: q.cost.row.id, baseName: q.cost.baseName, baseSource: q.cost.source, costSource: M.costSource,
        materialDeltaTotalThk: q.cost.deltaTotal, materialDeltaDetail: q.cost.deltaDetail,
        parts: q.cost.parts.map(function (p) { return { k: p.k, name: p.n, baseRangeThk: [p.lo, p.hi], materialAdjThk: p.adj, appliedThk: p.thk, appliedMan: Math.round(p.man * 10) / 10, amountEok: Math.round(p.eok * 10) / 10, sharePct: Math.round(p.share * 1000) / 10 }; }),
        perPyMan: Math.round(q.cost.perPyMan * 10) / 10, totalEok: Math.round(q.cost.totalEok * 10) / 10,
        rangeEok: [Math.round(q.cost.lowEok * 10) / 10, Math.round(q.cost.highEok * 10) / 10],
        grade: '추정(근거) — 일반 현장 범위 가정값', note: ASSUME_NOTE
      } : null,
      schedule: q.sched ? {
        totalMonths: Math.round(q.sched.total * 10) / 10,
        tasks: q.sched.tasks.map(function (t) { return { key: t.k, name: t.n, startMonth: Math.round(t.s * 10) / 10, durationMonths: Math.round(t.d * 10) / 10, endMonth: Math.round((t.s + t.d) * 10) / 10, note: t.note }; }),
        structureFactor: q.mix.structure.wSched, facadeFactor: q.mix.facade.wSched, finishFactor: Math.max(q.mix.partition.wSched, q.mix.floorFinish.wSched),
        note: '규모·자재 계수 기반 일반 범위 가정 — 실제 공정표 아님'
      } : null,
      verification: v ? { ok: v.ok, entityCountOriginal: v.countA, entityCountReparsed: v.countB, byType: v.rows, layerCount: [v.layerA, v.layerB], totalLenM: [Math.round(v.lenA * 10) / 10, Math.round(v.lenB * 10) / 10], lenDiffPct: Math.round(v.lenDiffPct * 10000) / 10000, areaM2: [Math.round(v.areaA * 100) / 100, Math.round(v.areaB * 100) / 100], areaDiffPct: Math.round(v.areaDiffPct * 10000) / 10000, at: v.at } : null
    };
  }

  /* ═══════════════════════════════════════════════════════════════════════
     7. 파일 로드 · 샘플
     ═══════════════════════════════════════════════════════════════════════ */
  function setMsg(msg, isErr) { state.msg = msg ? { text: msg, err: !!isErr } : null; renderMsg(); }

  function loadText(text, label, isSample) {
    var raw = parseRaw(text);
    if (raw.error) { setMsg('⚠️ ' + raw.error, true); return false; }
    raw._rawBBox = rawBBox(raw.rawEntities);
    raw.unitDetect = detectUnit(raw);
    state.raw = raw;
    var norm = normalizeDoc(Object.assign({}, raw), state.unitSel);   /* raw.unitDetect 를 그대로 태워 넘김 */
    norm.unitDetect = raw.unitDetect;
    norm.unitUsed = (state.unitSel && state.unitSel !== 'auto')
      ? { unit: state.unitSel, scale: UNIT_INFO[state.unitSel].scale, src: '사용자 선택' }
      : raw.unitDetect;
    state.doc = norm;
    state.fileName = label || '';
    state.sampleName = isSample ? label : '';
    state.verify = null;
    state.floorSel = 'all';
    state.msg = null;
    applyDocSettings();
    derive();
    if (state.q && state.q.planType === 'floor') state.verify = verifyRoundtrip(state.doc);
    state.activeStep = 2;
    renderAll();
    return true;
  }

  function loadSample(kind) {
    var txt = sampleDXF(kind);
    if (!txt) return;
    var names = { office: '샘플 · 오피스 기준층.dxf', logistics: '샘플 · 물류센터 평면.dxf', site: '샘플 · 배치계획도.dxf' };
    var uses = { office: 'office', logistics: 'logistics', site: null };
    if (uses[kind]) setUse(uses[kind], true);
    state.unitSel = 'auto';
    var ok = loadText(txt, names[kind], true);
    if (ok) { setMsg('📐 ' + names[kind] + ' 를 불러왔습니다 — 8단계 파이프라인을 바로 확인하세요.', false); }
  }

  function setUse(useKey, silent) {
    if (!M.usePresets[useKey]) useKey = 'office';
    state.use = useKey;
    state.presets = presetDefault(useKey);
    /* 레이어별 수동 재질은 'auto' 로 초기화 (용도 프리셋 일괄 적용) */
    Object.keys(state.ls).forEach(function (k) { if (state.ls[k].material !== 'auto') state.ls[k].material = 'auto'; });
    if (!silent) { derive(); renderAll(); }
  }

  function handleFile(file) {
    if (!file) return;
    var nm = String(file.name || '');
    var low = nm.toLowerCase();
    if (/\.(dwg|pdf|dxf)$/i.test(low) === false) {
      /* 확장자가 없어도 내용으로 판별 */
    }
    if (/\.(dwg)$/i.test(low)) {
      setMsg('⚠️ DWG는 브라우저에서 직접 파싱할 수 없습니다 — CAD에서 「다른 이름으로 저장 → ASCII DXF」로 저장한 뒤 올려 주세요. (지금 도면은 그대로 유지)', true);
      return;
    }
    if (/\.(pdf)$/i.test(low)) {
      setMsg('⚠️ PDF 도면은 브라우저 직접 파싱(ASCII DXF)을 지원하지 않습니다 — CAD에서 DXF로 저장 후 업로드하세요. (지금 도면은 그대로 유지)', true);
      return;
    }
    var fr = new FileReader();
    fr.onload = function () {
      var txt = String(fr.result || '');
      if (/^%PDF/.test(txt) || /^AC10\d\d/.test(txt) || txt.indexOf('\u0000') >= 0) {
        setMsg('⚠️ 이 파일은 텍스트 ASCII DXF가 아닙니다(DWG·PDF·이진 DXF) — CAD에서 ASCII DXF로 저장 후 업로드하세요.', true);
        return;
      }
      if (txt.indexOf('SECTION') < 0) { setMsg('⚠️ DXF 형식으로 읽지 못했습니다 — ASCII DXF 파일인지 확인해 주세요.', true); return; }
      state.unitSel = 'auto';
      var ok = loadText(txt, nm, false);
      if (ok) setMsg('📐 ' + nm + ' 를 불러왔습니다.', false);
    };
    fr.onerror = function () { setMsg('⚠️ 파일을 읽지 못했습니다.', true); };
    fr.readAsText(file);
  }

  /* ═══════════════════════════════════════════════════════════════════════
     8. 2D 미리보기
     ═══════════════════════════════════════════════════════════════════════ */
  function paint2D() {
    if (!state.root || !state.doc) return;
    var cv = state.root.querySelector('#dxfCanvas2d');
    if (!cv) return;
    var wrap = cv.parentNode;
    var cssW = Math.max(280, (wrap ? wrap.clientWidth : 600) - 2);
    if (!cssW || wrap.clientWidth < 20) return;
    var cssH = clamp(Math.round(cssW * 0.5), 220, 420);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    var ctx = cv.getContext('2d'); if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = '#f7fbff'; ctx.fillRect(0, 0, cssW, cssH);
    /* 격자 */
    ctx.strokeStyle = '#e6eef8'; ctx.lineWidth = 1;
    for (var gx = 24; gx < cssW; gx += 24) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, cssH); ctx.stroke(); }
    for (var gy = 24; gy < cssH; gy += 24) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(cssW, gy); ctx.stroke(); }

    var doc = state.doc, ext = doc.extent;
    var pad = 22;
    var sc = Math.min((cssW - 2 * pad) / Math.max(0.1, ext.w), (cssH - 2 * pad) / Math.max(0.1, ext.d));
    var cx = cssW / 2, cy = cssH / 2;
    function px(x) { return cx + x * sc; }
    function py(y) { return cy - y * sc; }

    var closedFills = [], lines = [], texts = [];
    var info = {};
    doc.layers.forEach(function (L) { info[L.name] = L; });
    doc.entities.forEach(function (e) {
      var L = info[e.layer] || { cat: 'other', enabled: true, color: '#b0bccb' };
      var col = L.color || catColor(L.cat);
      if (e.type === 'POLY' && e.closed && e.pts.length >= 3) closedFills.push({ e: e, col: col, cat: L.cat, en: L.enabled });
      else if (e.type === 'CIRCLE') closedFills.push({ e: e, col: col, cat: L.cat, en: L.enabled });
      else if (e.type === 'TEXT') texts.push({ e: e, en: L.enabled });
      else lines.push({ e: e, col: col, cat: L.cat, en: L.enabled });
    });
    /* 채움 — 큰 것부터(뒤로) */
    closedFills.sort(function (a, b) { return (b.e.type === 'CIRCLE' ? Math.PI * b.e.r * b.e.r : Math.abs(polyArea(b.e.pts))) - (a.e.type === 'CIRCLE' ? Math.PI * a.e.r * a.e.r : Math.abs(polyArea(a.e.pts))); });
    closedFills.forEach(function (it) {
      var e = it.e;
      ctx.globalAlpha = it.en ? 0.16 : 0.05;
      ctx.fillStyle = it.col;
      ctx.beginPath();
      if (e.type === 'CIRCLE') ctx.arc(px(e.center.x), py(e.center.y), Math.max(0.6, e.r * sc), 0, Math.PI * 2);
      else { ctx.moveTo(px(e.pts[0].x), py(e.pts[0].y)); for (var i = 1; i < e.pts.length; i++) ctx.lineTo(px(e.pts[i].x), py(e.pts[i].y)); ctx.closePath(); }
      ctx.fill();
      ctx.globalAlpha = it.en ? 0.9 : 0.3;
      ctx.strokeStyle = it.col; ctx.lineWidth = it.cat === 'slab' || it.cat === 'site' ? 1.1 : 1.8;
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
    /* 선 */
    lines.forEach(function (it) {
      var e = it.e;
      ctx.globalAlpha = it.en ? 1 : 0.25;
      ctx.strokeStyle = it.col;
      ctx.lineWidth = (it.cat === 'wall' || it.cat === 'partition') ? 2.1 : (it.cat === 'column' ? 1.8 : 1.1);
      ctx.beginPath();
      if (e.type === 'LINE') { ctx.moveTo(px(e.pts[0].x), py(e.pts[0].y)); ctx.lineTo(px(e.pts[1].x), py(e.pts[1].y)); }
      else if (e.type === 'POLY') {
        ctx.moveTo(px(e.pts[0].x), py(e.pts[0].y));
        for (var i = 1; i < e.pts.length; i++) ctx.lineTo(px(e.pts[i].x), py(e.pts[i].y));
        if (e.closed) ctx.closePath();
      } else if (e.type === 'ARC') {
        var a0 = -e.a1 * Math.PI / 180, a1 = -e.a0 * Math.PI / 180;
        ctx.arc(px(e.center.x), py(e.center.y), Math.max(0.6, e.r * sc), a0, a1);
      } else if (e.type === 'FACE') {
        ctx.moveTo(px(e.pts[0].x), py(e.pts[0].y));
        for (var j = 1; j < e.pts.length; j++) ctx.lineTo(px(e.pts[j].x), py(e.pts[j].y));
        ctx.closePath();
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
    /* 텍스트 */
    ctx.fillStyle = '#7a8ba0';
    ctx.font = '600 9.5px ' + (getComputedStyle(document.body).fontFamily || 'sans-serif');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var tcnt = 0;
    texts.forEach(function (it) {
      if (!it.en || tcnt > 40) return;
      ctx.fillText(String(it.e.text).slice(0, 28), px(it.e.pos.x), py(it.e.pos.y));
      tcnt++;
    });
    /* 축 안내 */
    ctx.fillStyle = '#5b6b7f'; ctx.font = '700 10px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('N ↑', cssW - 32, 14);
    ctx.textAlign = 'right';
    ctx.fillText('외곽 ' + n1(ext.w) + ' × ' + n1(ext.d) + ' m', cssW - 8, cssH - 8);
  }

  /* ═══════════════════════════════════════════════════════════════════════
     9. 3D 모형 (등각투영 캔버스 · 드래그 회전/휠 확대)
     ═══════════════════════════════════════════════════════════════════════ */
  var VIEW_PRESETS = {
    iso:   { yaw: -32, pitch: 34, zoom: 1 },
    plan:  { yaw: 0,   pitch: 89, zoom: 1 },
    south: { yaw: 0,   pitch: 10, zoom: 1.05 },
    east:  { yaw: 90,  pitch: 10, zoom: 1.05 }
  };

  function setView(mode) {
    if (!VIEW_PRESETS[mode]) return;
    state.viewMode = mode;
    state.view = { yaw: VIEW_PRESETS[mode].yaw, pitch: VIEW_PRESETS[mode].pitch, zoom: VIEW_PRESETS[mode].zoom };
    $$('.dxf-vbtn', state.root).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-dxf-view') === mode); });
    paint3D();
  }

  function proj3(p, s, cx, cy) {
    var yaw = state.view.yaw * Math.PI / 180, pitch = state.view.pitch * Math.PI / 180;
    var cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    var X = p.x * cyaw - p.z * syaw;
    var Z = p.x * syaw + p.z * cyaw;
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    return { x: cx + X * s, y: cy + (Z * sp - p.y * cp) * s, d: -(p.y * sp + Z * cp) };
  }

  function vNormal(pts, ctr) {
    if (!pts || pts.length < 3) return { x: 0, y: 1, z: 0 };
    var a = pts[0], b = pts[1], c = pts[2];
    var ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
    var vx = c.x - b.x, vy = c.y - b.y, vz = c.z - b.z;
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= len; ny /= len; nz /= len;
    if (ctr) {
      var cx = 0, cy = 0, cz = 0, i;
      for (i = 0; i < pts.length; i++) { cx += pts[i].x; cy += pts[i].y; cz += pts[i].z; }
      cx /= pts.length; cy /= pts.length; cz /= pts.length;
      if (nx * (cx - ctr.x) + ny * (cy - ctr.y) + nz * (cz - ctr.z) < 0) { nx = -nx; ny = -ny; nz = -nz; }
    }
    return { x: nx, y: ny, z: nz };
  }

  /* 2D 선분 → 두께 있는 벽 상자(프리즘) */
  function addWallBox(list, p1, p2, th, y0, y1, color, pat, opt) {
    var dx = p2.x - p1.x, dz = p2.y - p1.y;
    var L = Math.sqrt(dx * dx + dz * dz);
    if (L < 1e-4) return;
    var nx = -dz / L * th / 2, nz = dx / L * th / 2;
    var a = { x: p1.x + nx, z: p1.y + nz }, b = { x: p2.x + nx, z: p2.y + nz };
    var c = { x: p2.x - nx, z: p2.y - nz }, d = { x: p1.x - nx, z: p1.y - nz };
    var o = opt || {};
    var ctr = { x: (p1.x + p2.x) / 2, y: (y0 + y1) / 2, z: (p1.y + p2.y) / 2 };
    function push(pts, kind) {
      list.push({ pts: pts, color: color, pat: pat, kind: kind, alpha: o.alpha === undefined ? 1 : o.alpha, nrm: vNormal(pts, ctr) });
    }
    push([{ x: a.x, y: y0, z: a.z }, { x: b.x, y: y0, z: b.z }, { x: b.x, y: y1, z: b.z }, { x: a.x, y: y1, z: a.z }], 'side');
    push([{ x: c.x, y: y0, z: c.z }, { x: d.x, y: y0, z: d.z }, { x: d.x, y: y1, z: d.z }, { x: c.x, y: y1, z: c.z }], 'side');
    push([{ x: a.x, y: y0, z: a.z }, { x: d.x, y: y0, z: d.z }, { x: d.x, y: y1, z: d.z }, { x: a.x, y: y1, z: a.z }], 'side');
    push([{ x: b.x, y: y0, z: b.z }, { x: c.x, y: y0, z: c.z }, { x: c.x, y: y1, z: c.z }, { x: b.x, y: y1, z: b.z }], 'side');
    push([{ x: a.x, y: y1, z: a.z }, { x: b.x, y: y1, z: b.z }, { x: c.x, y: y1, z: c.z }, { x: d.x, y: y1, z: d.z }], 'top');
  }

  /* 닫힌 폴리곤 → 프리즘(측면 + 윗면) */
  function addPrism(list, pts2d, y0, y1, color, pat, opt) {
    if (!pts2d || pts2d.length < 3) return;
    var o = opt || {};
    var cx = 0, cz = 0, i;
    for (i = 0; i < pts2d.length; i++) { cx += pts2d[i].x; cz += pts2d[i].y; }
    cx /= pts2d.length; cz /= pts2d.length;
    var ctr = { x: cx, y: (y0 + y1) / 2, z: cz };
    function push(pts, kind) { list.push({ pts: pts, color: color, pat: pat, kind: kind, alpha: o.alpha === undefined ? 1 : o.alpha, nrm: vNormal(pts, ctr) }); }
    for (i = 0; i < pts2d.length; i++) {
      var p1 = pts2d[i], p2 = pts2d[(i + 1) % pts2d.length];
      if (Math.abs(p1.x - p2.x) < 1e-6 && Math.abs(p1.y - p2.y) < 1e-6) continue;
      push([{ x: p1.x, y: y0, z: p1.y }, { x: p2.x, y: y0, z: p2.y }, { x: p2.x, y: y1, z: p2.y }, { x: p1.x, y: y1, z: p1.y }], 'side');
    }
    var top = pts2d.map(function (p) { return { x: p.x, y: y1, z: p.y }; });
    push(top, 'top');
  }

  function circlePoly(c, r, n) {
    var a = [];
    for (var i = 0; i < n; i++) { var t = i / n * Math.PI * 2; a.push({ x: c.x + Math.cos(t) * r, y: c.y + Math.sin(t) * r }); }
    return a;
  }

  function buildScene3D() {
    var doc = state.doc, q = state.q;
    var ground = [], faces = [];
    if (!doc || !q) return { ground: ground, faces: faces };
    var info = {};
    doc.layers.forEach(function (L) { info[L.name] = L; });
    var fh = q.floorH;
    var floors = q.floors;
    var sel = state.floorSel;
    var showAll = (sel === 'all' || sel === '' || sel == null);
    var selIdx = showAll ? -1 : Math.max(0, Math.min(floors - 1, parseInt(sel, 10) || 0));

    /* 바닥(대지) */
    var sitePolys = [];
    doc.entities.forEach(function (e) {
      var L = info[e.layer]; if (!L || L.cat !== 'site' || L.enabled === false) return;
      if (e.type === 'POLY' && e.closed && e.pts.length >= 3) sitePolys.push(e.pts);
      else if (e.type === 'CIRCLE') sitePolys.push(circlePoly(e.center, e.r, 20));
    });
    if (sitePolys.length) {
      sitePolys.forEach(function (sp) {
        ground.push({ pts: sp.map(function (p) { return { x: p.x, y: -0.04, z: p.y }; }), color: '#dfeaf5', kind: 'ground' });
      });
    } else {
      var hw = doc.extent.w / 2 + 1.5, hd = doc.extent.d / 2 + 1.5;
      ground.push({ pts: [{ x: -hw, y: -0.04, z: -hd }, { x: hw, y: -0.04, z: -hd }, { x: hw, y: -0.04, z: hd }, { x: -hw, y: -0.04, z: hd }], color: '#e6eef7', kind: 'ground' });
    }

    /* 층별 엔티티 목록 */
    var floorEnts = null;
    if (q.multi && q.groups && q.groups.length > 1) floorEnts = q.groups;
    var nMats = {};
    function matFor(L) {
      var it = resolveLayerItem(L);
      if (!it) return { color: L.color || catColor(L.cat), pat: 'none' };
      return { color: it.color || L.color || catColor(L.cat), pat: it.pat || 'none' };
    }

    function buildFloor(ents, baseY, floorIdx) {
      for (var i = 0; i < ents.length; i++) {
        var e = ents[i];
        var L = info[e.layer]; if (!L || L.enabled === false) continue;
        var cat = L.cat;
        if (cat === 'anno' || cat === 'site') continue;
        var mm = matFor(L);
        var lh = layerH(L);
        if (cat === 'wall' || cat === 'partition') {
          var th = cat === 'wall' ? q.wallThick : q.partitionThick;
          var segs = [];
          if (e.type === 'LINE') segs.push([e.pts[0], e.pts[1]]);
          else if (e.type === 'POLY') {
            for (var s = 1; s < e.pts.length; s++) segs.push([e.pts[s - 1], e.pts[s]]);
            if (e.closed && e.pts.length > 2) segs.push([e.pts[e.pts.length - 1], e.pts[0]]);
          }
          for (var k = 0; k < segs.length; k++) addWallBox(faces, segs[k][0], segs[k][1], th, baseY, baseY + lh, mm.color, mm.pat);
        } else if (cat === 'column') {
          if (e.type === 'POLY' && e.closed) addPrism(faces, e.pts, baseY, baseY + lh, mm.color, mm.pat);
          else if (e.type === 'CIRCLE') addPrism(faces, circlePoly(e.center, e.r, 10), baseY, baseY + lh, mm.color, mm.pat);
        } else if (cat === 'core') {
          if (e.type === 'POLY' && e.closed) addPrism(faces, e.pts, baseY, baseY + lh, mm.color, mm.pat);
          else if (e.type === 'CIRCLE') addPrism(faces, circlePoly(e.center, e.r, 12), baseY, baseY + lh, mm.color, mm.pat);
        } else if (cat === 'slab') {
          if (e.type === 'POLY' && e.closed && Math.abs(polyArea(e.pts)) > 1) addPrism(faces, e.pts, baseY, baseY + 0.16, mm.color, mm.pat, { alpha: 0.92 });
        } else if (cat === 'roof') {
          if (e.type === 'POLY' && e.closed && Math.abs(polyArea(e.pts)) > 1) addPrism(faces, e.pts, baseY, baseY + 0.16, mm.color, mm.pat);
        } else if (cat === 'opening') {
          var oh = Math.min(M.qtyDefaults.openingHeight, lh);
          if (e.type === 'LINE') addWallBox(faces, e.pts[0], e.pts[1], 0.12, baseY, baseY + oh, mm.color, mm.pat, { alpha: 0.9 });
          else if (e.type === 'POLY' && e.closed) addPrism(faces, e.pts, baseY, baseY + oh, mm.color, mm.pat, { alpha: 0.9 });
        } else if (cat === 'other') {
          if (q.planType === 'site' && e.type === 'POLY' && e.closed) {
            var a = Math.abs(polyArea(e.pts));
            if (a > 1 && a >= (q.massArea || 0) * 0.5) addPrism(faces, e.pts, baseY, baseY + q.heightM - (floors - 1) * fh, mm.color, mm.pat);
          }
        }
      }
    }

    if (q.planType === 'site') {
      /* 배치계획도 — 건물 외곽 폴리곤을 매스로 압출 */
      var bp = q.massPoly;
      if (bp && bp.pts && bp.pts.length >= 3) {
        var mp = info[bp.layer] || {};
        var colM = matFor({ cat: 'structure', color: catColor('other'), enabled: true, material: 'auto' }).color;
        addPrism(faces, bp.pts, 0, q.heightM, colM, 'concrete');
      }
    } else if (showAll) {
      var maxF = Math.min(floors, 80);
      for (var f = 0; f < maxF; f++) {
        var ents = floorEnts ? floorEnts[Math.min(floorEnts.length - 1, f)] : doc.entities;
        buildFloor(ents, f * fh, f);
      }
    } else {
      var entsS = floorEnts ? floorEnts[Math.min(floorEnts.length - 1, selIdx)] : doc.entities;
      buildFloor(entsS, 0, selIdx);
    }
    return { ground: ground, faces: faces };
  }

  function paint3D() {
    if (!state.root || !state.doc) return;
    var cv = state.root.querySelector('#dxfCanvas3d');
    if (!cv) return;
    var wrap = cv.parentNode;
    var cssW = Math.max(300, (wrap ? wrap.clientWidth : 640) - 2);
    if (!wrap || wrap.clientWidth < 20) return;
    var cssH = clamp(Math.round(cssW * 0.56), 260, 440);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    var ctx = cv.getContext('2d'); if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, cssH);
    g.addColorStop(0, '#eef6ff'); g.addColorStop(0.6, '#f7fbff'); g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, cssW, cssH);

    var scene = buildScene3D();
    var o = state.view, s = 1 * o.zoom, cx = cssW / 2, cy = cssH / 2;

    if (!scene.faces.length && !scene.ground.length) {
      ctx.fillStyle = '#8a9bb0'; ctx.font = '600 13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('표시할 레이어가 없습니다 — 오른쪽 레이어 패널에서 레이어를 켜 주세요.', cssW / 2, cssH / 2);
      return;
    }

    /* 화면 맞춤 — 모든 꼭짓점 투영 */
    var minX = 1e18, maxX = -1e18, minY = 1e18, maxY = -1e18;
    function fitPt(p) {
      var q = proj3(p, 1, 0, 0);
      if (q.x < minX) minX = q.x; if (q.x > maxX) maxX = q.x;
      if (q.y < minY) minY = q.y; if (q.y > maxY) maxY = q.y;
    }
    scene.ground.forEach(function (f) { f.pts.forEach(fitPt); });
    scene.faces.forEach(function (f) { f.pts.forEach(fitPt); });
    var needW = Math.max(0.5, maxX - minX), needH = Math.max(0.5, maxY - minY);
    var sBase = Math.min((cssW - 40) / needW, (cssH - 36) / needH);
    s = sBase * o.zoom;
    cx = cssW / 2 - ((minX + maxX) / 2) * s;
    cy = cssH / 2 - ((minY + maxY) / 2) * s;

    var Ld = { x: -0.45, y: 0.82, z: 0.35 };
    var llen = Math.sqrt(Ld.x * Ld.x + Ld.y * Ld.y + Ld.z * Ld.z); Ld.x /= llen; Ld.y /= llen; Ld.z /= llen;

    /* 지면 먼저 */
    scene.ground.forEach(function (f) {
      var pts = f.pts.map(function (p) { return proj3(p, s, cx, cy); });
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath(); ctx.fillStyle = f.color || '#e6eef7'; ctx.fill();
      ctx.strokeStyle = 'rgba(150,170,195,.5)'; ctx.lineWidth = 0.8; ctx.stroke();
    });

    var drawn = scene.faces.map(function (f) {
      var pts = f.pts.map(function (p) { return proj3(p, s, cx, cy); });
      var dd = 0; pts.forEach(function (p) { dd += p.d; });
      return { f: f, pts: pts, depth: dd / pts.length };
    }).sort(function (a, b) { return b.depth - a.depth; });

    drawn.forEach(function (item) {
      var f = item.f, pts = item.pts;
      var n = f.nrm || { x: 0, y: 1, z: 0 };
      var dot = Math.max(0, n.x * Ld.x + n.y * Ld.y + n.z * Ld.z);
      var k = 0.72 + 0.38 * dot + (f.kind === 'top' ? 0.05 : 0);
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.globalAlpha = f.alpha === undefined ? 1 : f.alpha;
      ctx.fillStyle = shade(f.color, k);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(25,45,70,.22)'; ctx.lineWidth = 0.7; ctx.stroke();
      /* 질감 힌트 — 측면(4점: 아래 2 + 위 2)에만 */
      var pat = f.pat;
      if (f.kind === 'side' && pts.length === 4 && pat && pat !== 'none') {
        ctx.strokeStyle = 'rgba(255,255,255,.34)'; ctx.lineWidth = 0.6;
        var p0 = pts[0], p1 = pts[1], p2 = pts[2], p3 = pts[3];
        function interp(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
        if (pat === 'glass' || pat === 'panel' || pat === 'tile' || pat === 'stone') {
          [1 / 3, 2 / 3].forEach(function (t) {
            var b = interp(p0, p1, t), u = interp(p3, p2, t);
            ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(u.x, u.y); ctx.stroke();
          });
        }
        if (pat === 'metal' || pat === 'brick' || pat === 'block' || pat === 'tile' || pat === 'stone' || pat === 'drywall' || pat === 'panel') {
          [0.5].concat(pat === 'brick' || pat === 'block' ? [0.25, 0.75] : []).forEach(function (t) {
            var l = interp(p0, p3, t), r = interp(p1, p2, t);
            ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(r.x, r.y); ctx.stroke();
          });
        }
      }
    });

    /* 범례 각주 */
    ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.fillRect(8, cssH - 22, 250, 16);
    ctx.fillStyle = '#5b6b7f'; ctx.font = '600 9.5px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('드래그 회전 · 휠 확대 · 더블클릭 초기화', 12, cssH - 10);
  }

  /* ═══════════════════════════════════════════════════════════════════════
     10. UI 렌더
     ═══════════════════════════════════════════════════════════════════════ */
  var STEPS = [
    { n: 1, k: 'recognize', g: '3D 모델링',   t: '2D 도면 인식',   s: '도면 업로드 및 분석' },
    { n: 2, k: 'model3d',   g: '3D 모델링',   t: '3D 모형',        s: '층별 입체 모형 제작' },
    { n: 3, k: 'material',  g: '3D 모델링',   t: '외장 마감·재질', s: '부위별 자재 프리셋 · 재질' },
    { n: 4, k: 'qty',       g: '물량·비용 산정', t: '물량 측정',   s: '면적 · 체적' },
    { n: 5, k: 'load',      g: '물량·비용 산정', t: '하중 계산',   s: '자중 · 활하중' },
    { n: 6, k: 'cost',      g: '물량·비용 산정', t: '공사비 견적', s: '개략 공사비 · 사업수지 반영' },
    { n: 7, k: 'sched',     g: '일정·보고서', t: '공사 일정',      s: '공정 · 기간' },
    { n: 8, k: 'export',    g: '일정·보고서', t: '내보내기·검증',  s: 'JSON · DXF 왕복 대조' }
  ];

  function topHTML() {
    var opt = '';
    Object.keys(M.usePresets).forEach(function (k) {
      opt += '<option value="' + k + '">' + esc(M.usePresets[k].n) + '</option>';
    });
    return '' +
      '<div class="dxf-top">' +
      '  <div class="dxf-top-l">' +
      '    <label class="dxf-filebtn" title="ASCII DXF 파일을 선택하세요 (DWG·PDF는 CAD에서 DXF로 저장 후)">📂 DXF 파일<input type="file" id="dxfFile" accept=".dxf,.DXF,.dwg,.DWG,.pdf,.PDF"></label>' +
      '    <span class="dxf-or">샘플</span>' +
      '    <button type="button" class="dxf-sbtn" data-dxf-sample="office">🏢 오피스 기준층</button>' +
      '    <button type="button" class="dxf-sbtn" data-dxf-sample="logistics">🏭 물류센터 평면</button>' +
      '    <button type="button" class="dxf-sbtn" data-dxf-sample="site">🗺️ 배치계획도</button>' +
      '  </div>' +
      '  <div class="dxf-top-r">' +
      '    <label class="dxf-tf">단위 <select id="dxfUnit">' +
      '      <option value="auto">자동</option><option value="mm">mm</option><option value="cm">cm</option><option value="m">m</option>' +
      '    </select></label>' +
      '    <label class="dxf-tf">층수 <input id="dxfFloors" type="number" min="1" max="200" step="1" value="1"></label>' +
      '    <label class="dxf-tf">층고 <input id="dxfFh" type="number" min="2" max="20" step="0.1" value="4"> m</label>' +
      '    <label class="dxf-tf">용도 <select id="dxfUse">' + opt + '</select></label>' +
      '  </div>' +
      '</div>' +
      '<div id="dxfMsg" class="dxf-msg hidden"></div>';
  }

  function stepsHTML() {
    var h = '<nav class="dxf-steps" aria-label="도면 파이프라인 단계">';
    var lastG = '';
    STEPS.forEach(function (s) {
      if (s.g !== lastG) { h += '<div class="dxf-sgroup">' + esc(s.g) + '</div>'; lastG = s.g; }
      h += '<button type="button" class="dxf-step' + (state.activeStep === s.n ? ' on' : '') + '" data-dxf-step="' + s.n + '">' +
        '<i>' + s.n + '</i><span><b>' + esc(s.t) + '</b><em>' + esc(s.s) + '</em></span></button>';
    });
    h += '</nav>';
    return h;
  }

  function renderSteps() {
    if (!state.root) return;
    var nav = state.root.querySelector('.dxf-steps');
    if (nav) nav.outerHTML = stepsHTML();
  }

  function layersPanelHTML() {
    var doc = state.doc;
    if (!doc) return '<aside class="dxf-layers"><div class="dxf-lp-head"><b>레이어</b></div><div class="dxf-lp-empty">도면을 불러오면 레이어가 여기에 나옵니다.</div></aside>';
    var h = '<aside class="dxf-layers">';
    h += '<div class="dxf-lp-head"><b>레이어</b><span class="dxf-lp-cnt">' + doc.layers.length + '개</span>' +
      '<span class="dxf-lp-acts"><button type="button" class="dxf-mini" data-dxf-act="alloff">모두 끄기</button>' +
      '<button type="button" class="dxf-mini" data-dxf-act="reset">초기화</button></span></div>';
    h += '<p class="dxf-lp-note">도면 레이어 그대로입니다. 켜고 끄면 3D와 물량에서 바로 빠지고, 높이를 적으면(예: 10) 그 레이어만 그 높이(m)로 섭니다. 비우면 층고를 따릅니다.</p>';
    h += '<div class="dxf-lp-list">';
    doc.layers.forEach(function (L) {
      var opt = '<option value="auto"' + (L.material === 'auto' ? ' selected' : '') + '>자동 (' + esc(autoLabelFor(L)) + ')</option>';
      opt += '<option value="flat"' + (L.material === 'flat' ? ' selected' : '') + '>단색 (레이어 색)</option>';
      M.parts.forEach(function (pt) {
        opt += '<optgroup label="' + esc(pt.n) + '">';
        pt.items.forEach(function (it) {
          opt += '<option value="' + it.k + '"' + (L.material === it.k ? ' selected' : '') + '>' + esc(it.n) + '</option>';
        });
        opt += '</optgroup>';
      });
      var catOpt = '';
      M.cats.forEach(function (c) {
        catOpt += '<option value="' + c.k + '"' + (L.cat === c.k ? ' selected' : '') + '>' + esc(c.n) + '</option>';
      });
      h += '<div class="dxf-lrow' + (L.enabled === false ? ' off' : '') + '" data-layer="' + esc(L.name) + '">';
      h += '<div class="dxf-lr1">' +
        '<input type="checkbox" class="dxf-lon"' + (L.enabled !== false ? ' checked' : '') + ' title="켜기/끄기 — 3D·물량에서 제외">' +
        '<span class="dxf-swatch" style="background:' + esc(L.color) + '"></span>' +
        '<span class="dxf-lname" title="' + esc(L.name) + '">' + esc(L.name) + '</span>' +
        '<select class="dxf-cat" title="분류 재지정">' + catOpt + '</select>' +
        '<span class="dxf-lcnt" title="요소 개수">' + n0(L.count) + '</span>' +
        '<input class="dxf-lh" type="number" min="0" max="40" step="0.1" placeholder="층고" value="' + (L.height === '' || L.height == null ? '' : esc(L.height)) + '" title="레이어 높이(m) — 비우면 층고">' +
      '</div>';
      h += '<div class="dxf-lr2"><select class="dxf-mat" title="레이어 재질">' + opt + '</select></div>';
      h += '</div>';
    });
    h += '</div>';
    h += '<p class="dxf-lp-foot">분류·재질·높이를 바꾸면 3D 색/높이 · 물량 · 하중 · 공사비 · 공정표가 즉시 다시 계산됩니다.</p>';
    h += '</aside>';
    return h;
  }

  function renderLayers() {
    if (!state.root) return;
    var host = state.root.querySelector('.dxf-layers-host');
    if (host) { host.innerHTML = layersPanelHTML(); return; }
    var old = state.root.querySelector('.dxf-layers');
    if (old) old.outerHTML = layersPanelHTML();
  }

  function blockedHTML() {
    return '<div class="dxf-blocked"><div class="dxf-blocked-t">⛔ 산정 불가 — 층별 평면도 필요</div>' +
      '<p>이 도면은 <b>배치계획도</b>로 판정됐습니다(벽·기둥 레이어 없음). 2D 인식과 3D 매스까지만 생성하며, <b>물량·하중·공사비·공정표</b>는 기준층 평면도(벽·기둥·슬래브 레이어 포함)를 올려야 산정됩니다.</p>' +
      '<p class="dxf-muted">← 1) 2D 도면 인식 · 2) 3D 모형 단계는 그대로 사용할 수 있습니다. 샘플 「🏢 오피스 기준층」으로 전체 단계를 볼 수 있습니다.</p></div>';
  }

  function chip(label, val, cls) {
    return '<span class="dxf-chip' + (cls ? ' ' + cls : '') + '"><b>' + val + '</b> ' + esc(label) + '</span>';
  }

  function mainHTML() {
    var q = state.q, doc = state.doc;
    if (!doc) {
      return '<div class="dxf-empty">' +
        '<div class="dxf-empty-t">📐 도면(DXF) 기반 3D · 물량 · 공사비 파이프라인</div>' +
        '<p>ASCII DXF 도면을 올리면 <b>① 2D 인식 → ② 3D 모형 → ③ 외장 마감·재질 → ④ 물량 → ⑤ 하중 → ⑥ 공사비(사업수지 반영) → ⑦ 공정표 → ⑧ JSON/DXF 내보내기·검증</b>까지 이어집니다.</p>' +
        '<p class="dxf-muted">파일 없이도 위 <b>샘플 3종</b>(오피스 기준층 · 물류센터 평면 · 배치계획도)을 눌러 바로 전 단계를 체험할 수 있습니다. DWG·PDF는 브라우저 직접 파싱은 ASCII DXF만 지원하므로 CAD에서 DXF로 저장 후 업로드하세요.</p>' +
        '</div>';
    }
    var n = state.activeStep;
    if (n === 1) return mainRecognize();
    if (n === 2) return mainModel3D();
    if (n === 3) return mainMaterial();
    if (n >= 4 && n <= 7) {
      if (q.planType !== 'floor') return blockedHTML();
      if (!(q.aboveGfa > 0)) return '<div class="dxf-blocked"><div class="dxf-blocked-t">⚠️ 면적을 읽지 못했습니다</div><p>켜진 레이어에서 기준층 면적을 읽지 못했습니다(슬래브·벽·기둥 레이어가 모두 꺼졌거나 없음). 오른쪽 레이어 패널에서 레이어를 켜 주세요.</p></div>';
    }
    if (n === 4) return mainQty();
    if (n === 5) return mainLoad();
    if (n === 6) return mainCost();
    if (n === 7) return mainSched();
    if (n === 8) return mainExport();
    return '';
  }

  /* ── 1) 2D 도면 인식 ── */
  function mainRecognize() {
    var doc = state.doc, q = state.q, raw = state.raw;
    var tc = {}, i;
    doc.entities.forEach(function (e) { tc[e.type] = (tc[e.type] || 0) + 1; });
    var typeName = { LINE: 'LINE (선)', POLY: 'LWPOLYLINE·POLYLINE (폴리라인)', CIRCLE: 'CIRCLE (원)', ARC: 'ARC (호)', TEXT: 'TEXT·MTEXT (문자)', FACE: '3DFACE (면)' };
    var rows = '';
    Object.keys(tc).forEach(function (k) { rows += '<tr><td>' + esc(typeName[k] || k) + '</td><td class="num b">' + n0(tc[k]) + '</td></tr>'; });
    var sk = raw && raw.skipped ? Object.keys(raw.skipped) : [];
    var skTxt = sk.length ? sk.map(function (k) { return k + ' ' + raw.skipped[k]; }).join(' · ') : '';
    var ft = state.q.planType === 'floor' ? '평면도 (전 8단계 산정)' : '배치계획도 (2D 인식 · 3D 매스까지만)';
    var h = '';
    h += '<div class="dxf-card">';
    h += '<div class="dxf-card-h">2D 도면 미리보기 <span>' + esc(state.fileName || '') + '</span></div>';
    h += '<div class="dxf-c2d-wrap"><canvas id="dxfCanvas2d"></canvas></div>';
    h += '<div class="dxf-chips">' +
      chip('파일', esc(state.fileName || '—')) +
      chip('단위 감지', 'unitDetect' in doc ? esc(doc.unitDetect.unit) + ' → ×' + doc.unitDetect.scale : '') +
      chip('적용 단위', esc(doc.unitUsed.unit)) +
      chip('도면 크기', n1(doc.extent.w) + ' × ' + n1(doc.extent.d) + ' m') +
      chip('엔티티', n0(doc.entities.length) + '개') +
      chip('레이어', doc.layers.length + '개') +
      '</div>';
    h += '</div>';
    h += '<div class="dxf-2col">';
    h += '<div class="dxf-card"><div class="dxf-card-h">판정 · 정규화 요약</div><table class="dxf-tbl"><tbody>' +
      '<tr><th>도면 유형</th><td><b class="' + (q.planType === 'floor' ? 'ok' : 'warn') + '">' + ft + '</b></td></tr>' +
      '<tr><th>판정 근거</th><td>' + esc(q.planTypeBasis) + '</td></tr>' +
      '<tr><th>단위</th><td>' + esc(doc.unitDetect ? doc.unitDetect.unit : '-') + ' (감지: ' + esc(doc.unitDetect ? doc.unitDetect.src : '-') + ') → 적용 <b>' + esc(doc.unitUsed.unit) + '</b> × ' + doc.unitUsed.scale + ' → m</td></tr>' +
      '<tr><th>정규화</th><td>원점 → 도면 중심 (' + n2(doc.center.x) + ', ' + n2(doc.center.y) + ') · 외곽 ' + n1(doc.extent.w) + ' × ' + n1(doc.extent.d) + ' m</td></tr>' +
      '<tr><th>INSERT 전개</th><td>' + (raw && raw.truncated ? '⚠️ 60,000개 상한에서 일부 생략' : '블록 전개 완료') + (raw && raw.skipped && Object.keys(raw.skipped).length ? ' · 미지원 요소: ' + esc(skTxt) : '') + '</td></tr>' +
      '</tbody></table></div>';
    h += '<div class="dxf-card"><div class="dxf-card-h">엔티티 수</div><table class="dxf-tbl"><tbody>' + rows + '</tbody></table></div>';
    h += '</div>';
    h += '<p class="dxf-hint">레이어 자동 분류 규칙(벽 WALL·벽·W- / 기둥 COL·기둥·C- / 슬래브 SLAB·바닥 / 개구부 DOOR·WIN·창·문 / 코어 CORE·STAIR·EV / 대지 SITE·BOUND · 치수 DIM·TEXT·ANNO)으로 분류했습니다. 오분류 레이어는 오른쪽 <b>레이어 패널의 분류 드롭다운</b>으로 즉시 바꿀 수 있습니다. 체크 해제한 레이어는 3D와 물량에서 제외됩니다.</p>';
    return h;
  }

  /* ── 2) 3D 모형 ── */
  function mainModel3D() {
    var q = state.q, doc = state.doc;
    var qq = q;
    var summary = '';
    if (q.planType === 'floor') {
      summary = '<b>' + n0(q.floors) + '개 층</b> · 연면적 <b>' + n0(q.aboveGfa) + ' m²</b> · 최고 <b>' + n1(q.heightM) + ' m</b>';
    } else {
      summary = '<b>배치계획도</b> · 매스 <b>' + n0(q.massArea || 0) + ' m²</b> · 최고 <b>' + n1(q.heightM) + ' m</b>';
    }
    var dd = doc.extent;
    var h = '';
    h += '<div class="dxf-modelbar">' +
      '<span class="dxf-mb-l">' + summary + '</span>' +
      '<span class="dxf-mb-r">' + (q.planType === 'floor' ? '도면 외곽' : '대지') + ' ' + n1(dd.w) + ' × ' + n1(dd.d) + ' m</span></div>';
    h += '<div class="dxf-c3d-wrap"><canvas id="dxfCanvas3d"></canvas></div>';
    h += '<div class="dxf-3dbar">';
    [['iso', '아이소'], ['plan', '평면'], ['south', '남측'], ['east', '동측']].forEach(function (v) {
      h += '<button type="button" class="dxf-vbtn' + (state.viewMode === v[0] ? ' on' : '') + '" data-dxf-view="' + v[0] + '">' + v[1] + '</button>';
    });
    h += '<select id="dxfFloorSel" class="dxf-floorsel" title="표시 층"><option value="all">층: 전부 (' + n0(q.floors) + '개 층)</option>';
    for (var f = 0; f < Math.min(q.floors, 120); f++) {
      h += '<option value="' + f + '"' + (String(state.floorSel) === String(f) ? ' selected' : '') + '>' + (f + 1) + '층</option>';
    }
    h += '</select>';
    h += '</div>';
    /* 인식 공간/요소 카운트 칩 */
    h += '<div class="dxf-legends">';
    doc.layers.forEach(function (L) {
      if (L.cat === 'anno') return;
      h += '<span class="dxf-lg' + (L.enabled === false ? ' off' : '') + '"><i style="background:' + esc(L.color) + '"></i>' + esc(L.name) + ' <b>' + n0(L.count) + '</b></span>';
    });
    h += '</div>';
    if (q.multi) h += '<p class="dxf-hint">다층 도면 감지 — Z/층명 기준 <b>' + n0(q.floors) + '개 층</b>을 각각 적층했습니다.</p>';
    if (q.planType === 'site') h += '<p class="dxf-hint">배치계획도 — 건물 외곽 폴리곤을 매스로 압출한 3D 모형입니다. 물량·하중·공사비·공정표는 층별 평면도가 필요합니다.</p>';
    return h;
  }

  /* ── 3) 외장 마감·재질 ── */
  function mainMaterial() {
    var q = state.q, doc = state.doc;
    if (q.planType !== 'floor') {
      return blockedHTML() + '<p class="dxf-hint">배치계획도에서는 매스 색 표현만 구조체 프리셋을 따릅니다.</p>';
    }
    var h = '';
    h += '<div class="dxf-card"><div class="dxf-card-h">부위별 자재 프리셋 <span>바꾸면 3D 색 · 하중 · 공사비 · 공정표가 즉시 재계산</span></div>';
    h += '<div class="dxf-usechips">';
    h += '<span class="dxf-usechips-l">용도 프리셋</span>';
    Object.keys(M.usePresets).forEach(function (k) {
      h += '<button type="button" class="dxf-uchip' + (state.use === k ? ' on' : '') + '" data-dxf-use="' + k + '">' + esc(M.usePresets[k].n) + '</button>';
    });
    h += '</div>';
    h += '<div class="dxf-parts">';
    M.parts.forEach(function (pt) {
      var mx = q.mix[pt.k];
      h += '<div class="dxf-prow">' +
        '<div class="dxf-pl"><i>' + pt.icon + '</i><b>' + esc(pt.n) + '</b><em>' + esc(pt.unit || '') + '</em></div>' +
        '<select class="dxf-partsel" data-dxf-part="' + pt.k + '">';
      pt.items.forEach(function (it) {
        h += '<option value="' + it.k + '"' + (state.presets[pt.k] === it.k ? ' selected' : '') + '>' + esc(it.n) + (it.delta ? ' (' + (it.delta > 0 ? '+' : '') + it.delta + '천원/평)' : '') + '</option>';
      });
      h += '</select>' +
        '<span class="dxf-pmeta" title="자중 ' + n2(mx.wDead) + ' kN/㎡ · 단가 조정 ' + (mx.wDelta > 0 ? '+' : '') + n0(mx.wDelta) + '천원/평 · 공기 계수 ×' + n2(mx.wSched) + '">자중 <b>' + n2(mx.wDead) + '</b> · <b>' + (mx.wDelta > 0 ? '+' : '') + n0(mx.wDelta) + '</b>천원/평 · <b>×' + n2(mx.wSched) + '</b></span>' +
        '<span class="dxf-swatch lg" style="background:' + esc((mx.main && mx.main.color) || '#ccc') + '"></span>' +
        '</div>';
    });
    h += '</div></div>';
    /* 레이어 재질 구성 요약 */
    h += '<div class="dxf-card"><div class="dxf-card-h">3D 재질 구성 (레이어별 자동/수동 반영)</div><table class="dxf-tbl"><thead><tr><th>부위</th><th>적용 재질</th><th>비중</th><th>자중</th><th>단가 조정</th><th>공기</th></tr></thead><tbody>';
    M.parts.forEach(function (pt) {
      var mx = q.mix[pt.k];
      if (!mx.shares.length) { h += '<tr><td>' + esc(pt.n) + '</td><td colspan="5" class="dxf-muted">해당 레이어 없음</td></tr>'; return; }
      mx.shares.forEach(function (s, idx) {
        h += '<tr><td>' + (idx === 0 ? esc(pt.n) : '') + '</td><td><i class="dxf-dotc" style="background:' + esc(s.color) + '"></i>' + esc(s.n) + '</td>' +
          '<td class="num">' + n0(s.share * 100) + '%</td><td class="num">' + n2(s.dead) + ' kN/㎡</td>' +
          '<td class="num">' + (s.delta > 0 ? '+' : '') + s.delta + '</td><td class="num">×' + n2(s.sched) + '</td></tr>';
      });
    });
    h += '</tbody></table></div>';
    var ov = doc.layers.filter(function (L) { return L.material && L.material !== 'auto'; });
    h += '<p class="dxf-hint">레이어별 수동 재질 <b>' + ov.length + '개</b>' + (ov.length ? ' (' + esc(ov.map(function (L) { return L.name + '→' + (resolveLayerItem(L) || {}).n; }).join(', ')) + ')' : '') + ' — 오른쪽 레이어 패널에서 레이어마다 따로 바꿀 수 있습니다.</p>';
    h += '<p class="dxf-hint">🤖 AI 실사 렌더링은 현재 미연동입니다 — 여기서는 개념 재질(색·질감 힌트)만 3D에 반영합니다. 단가·자중·공기 값은 <b>' + esc(ASSUME_NOTE) + '</b></p>';
    return h;
  }

  /* ── 4) 물량 측정 ── */
  function mainQty() {
    var q = state.q, QD = M.qtyDefaults;
    var h = '';
    h += '<div class="dxf-kpis">' +
      kpi('연면적', n0(q.aboveGfa) + ' ㎡', n0(q.gfaPy) + '평 · ' + n0(q.floors) + '층 × 기준층 ' + n0(q.footprint) + '㎡', 'strong') +
      kpi('기준층 면적', n0(q.footprint) + ' ㎡', q.footprintSrc, '') +
      kpi('벽체 길이', n0(q.wallLen) + ' m', '기준층 · ' + n0(q.wallCount) + '개 요소 · 두께 ' + q.wallThick + 'm 가정', '') +
      kpi('기둥', n0(q.columnCount) + '개', '단면 합 ' + n2(q.columnArea) + '㎡' + (q.colEst ? ' (선분 휴리스틱 추정)' : ' · DXF'), '') +
      kpi('코어 면적', n0(q.coreArea) + ' ㎡', q.footprint > 0 ? '기준층의 ' + n1(q.coreArea / q.footprint * 100) + '%' : '', '') +
      kpi('슬래브 면적', n0(q.slabArea) + ' ㎡', '기준층 · 두께 ' + q.slabThick + 'm 가정', '') +
      kpi('벽체 체적', n0(q.wallVol) + ' m³', '전 층 · 레이어 높이 반영', '') +
      kpi('부재 체적 합계', n0(q.vol.totalVol) + ' m³', '벽·내벽·기둥·코어·슬래브·지붕', 'strong') +
      '</div>';
    h += '<div class="dxf-tblwrap"><table class="dxf-tbl"><thead><tr><th>부위</th><th>항목</th><th class="num">수량</th><th class="num">단위</th><th>산출 근거</th><th>등급</th></tr></thead><tbody>';
    function row(g, item, v, u, basis, grade) {
      h += '<tr><td class="b">' + esc(g) + '</td><td>' + esc(item) + '</td><td class="num b">' + v + '</td><td class="num">' + u + '</td><td class="memo">' + esc(basis) + '</td><td>' + gbadge(grade) + '</td></tr>';
    }
    row('면적', '기준층 면적(건축면적)', n0(q.footprint), '㎡', q.footprintSrc, '확정(DXF)');
    row('면적', '연면적 (' + n0(q.floors) + '개 층)', n0(q.aboveGfa), '㎡', n0(q.footprint) + '㎡ × ' + n0(q.floors) + '층', '확정(DXF)');
    row('면적', '코어 면적(기준층)', n0(q.coreArea), '㎡', '닫힌 코어 폴리곤 합' + (q.footprint ? ' · ' + n1(q.coreArea / q.footprint * 100) + '%' : ''), '확정(DXF)');
    row('면적', '슬래브 면적(기준층)', n0(q.slabArea), '㎡', '닫힌 슬래브 폴리곤 합', '확정(DXF)');
    if (q.roofArea > 1) row('면적', '지붕 면적', n0(q.roofArea), '㎡', '지붕 레이어 폴리곤', '확정(DXF)');
    row('길이', '벽체 길이(기준층)', n0(q.wallLen), 'm', n0(q.wallCount) + '개 벽 요소 선분 길이 합 · 전층 ' + n0(q.vol.wallLenTotal) + 'm', '확정(DXF)');
    if (q.partitionLen > 0) row('길이', '내벽·칸막이 길이(기준층)', n0(q.partitionLen), 'm', n0(q.partitionCount) + '개 · 전층 ' + n0(q.vol.partitionLenTotal) + 'm', '확정(DXF)');
    row('길이', '개구부(문·창)', n0(q.openingCount), '개', '길이 합 ' + n0(q.openingLen) + 'm · 체적 공제 미반영', '확정(DXF)');
    row('개소', '기둥 개소', n0(q.columnCount), '개', q.colEst ? '닫힌 단면 없음 — 선분 길이 휴리스틱' : '닫힌 폴리라인·원 단면 1개 = 기둥 1개', q.colEst ? '추정(휴리스틱)' : '확정(DXF)');
    row('단면', '기둥 단면적 합', n2(q.columnArea), '㎡', 'DXF 단면 폴리곤·원 면적 합' + (q.colEst ? ' (기본 0.36㎡)' : ''), q.colEst ? '추정(기본값)' : '확정(DXF)');
    row('체적', '벽체 체적', n0(q.wallVol), 'm³', '길이 ' + n0(q.wallLen) + 'm × 두께 ' + QD.wallThick + 'm × 층고·레이어 높이 × ' + n0(q.floors) + '층', '추정(두께 기본값)');
    row('체적', '내벽·칸막이 체적', n0(q.partitionVol), 'm³', '길이 × 두께 ' + QD.partitionThick + 'm × 높이 × ' + n0(q.floors) + '층', '추정(두께 기본값)');
    row('체적', '기둥 체적', n0(q.columnVol), 'm³', '단면적 ' + n2(q.columnArea) + '㎡ × 층고 ' + n1(q.floorH) + 'm × ' + n0(q.floors) + '층', '추정(높이 기본값)');
    row('체적', '코어 체적', n0(q.coreVol), 'm³', '코어 면적 ' + n0(q.coreArea) + '㎡ × 층고 ' + n1(q.floorH) + 'm × ' + n0(q.floors) + '층', '추정(높이 기본값)');
    row('체적', '슬래브 체적', n0(q.slabVol), 'm³', '면적 × 두께 ' + QD.slabThick + 'm × ' + n0(q.floors) + '층', '추정(두께 기본값)');
    row('체적', '지붕 체적', n0(q.roofVol), 'm³', '지붕 면적 × 두께 ' + QD.roofThick + 'm', '추정(두께 기본값)');
    row('합계', '부재 체적 합계', n0(q.vol.totalVol), 'm³', '벽 + 내벽 + 기둥 + 코어 + 슬래브 + 지붕', '추정(기본값)');
    h += '</tbody></table></div>';
    h += '<p class="dxf-hint">📐 <b>확정(DXF)</b> = 도면 엔티티에서 직접 집계(면적·길이·개수) · <b>추정(기본값)</b> = DXF에 없는 두께·단면·높이에 기본 가정값 적용 (두께 외벽 ' + QD.wallThick + 'm·내벽 ' + QD.partitionThick + 'm·슬래브 ' + QD.slabThick + 'm·지붕 ' + QD.roofThick + 'm·기둥 ' + QD.colSection + '㎡). 개구부 공제·구조 보·보강은 미반영입니다. 레이어별 높이를 바꾸면 벽체 체적이 즉시 바뀝니다.</p>';
    return h;
  }
  function kpi(label, value, sub, cls) {
    return '<div class="dxf-kpi' + (cls ? ' ' + cls : '') + '"><span class="dxf-kpi-l">' + esc(label) + '</span><span class="dxf-kpi-v">' + value + '</span><span class="dxf-kpi-s">' + esc(sub) + '</span></div>';
  }
  function gbadge(g) {
    var cls = /확정/.test(g) ? 'ok' : (/추정|가정/.test(g) ? 'est' : '');
    return '<span class="dxf-g ' + cls + '">' + esc(g) + '</span>';
  }

  /* ── 5) 하중 계산 ── */
  function mainLoad() {
    var q = state.q, ld = q.loads;
    var h = '';
    h += '<div class="dxf-kpis">' +
      kpi('층 고정하중', n2(ld.floorDead) + ' kN/㎡', '구조체 ' + n2(ld.structDead) + ' + 마감·외장·내벽', '') +
      kpi('층 활하중', n2(ld.live.v) + ' kN/㎡', ld.live.n + ' · KDS 일반 범위 ' + n2(ld.live.lo) + '~' + n2(ld.live.hi), '') +
      kpi('층 합계 하중', n2(ld.floorTotal) + ' kN/㎡', '층 면적 ' + n0(ld.floorArea) + '㎡ → 층당 ' + n0(ld.perFloorLoad) + ' kN', 'strong') +
      kpi('건물 총하중', n0(ld.tonf) + ' tonf', n0(ld.total) + ' kN · 고정 ' + n0(ld.totalDead) + ' + 활 ' + n0(ld.totalLive), 'strong') +
      '</div>';
    h += '<div class="dxf-tblwrap"><table class="dxf-tbl"><thead><tr><th>하중 항목</th><th class="num">값</th><th class="num">단위</th><th>산출 근거</th><th>등급</th></tr></thead><tbody>';
    function row(item, v, u, basis, grade) {
      h += '<tr><td class="b">' + esc(item) + '</td><td class="num b">' + v + '</td><td class="num">' + u + '</td><td class="memo">' + esc(basis) + '</td><td>' + gbadge(grade) + '</td></tr>';
    }
    var sm = q.mix.structure, fm = q.mix.floorFinish, pm = q.mix.partition, fcm = q.mix.facade, rm = q.mix.roof;
    row('고정 — 구조체 자중', n2(ld.structDead), 'kN/㎡', (sm.main ? sm.main.n : '') + ' — ' + (sm.main ? sm.main.note : ''), '추정(가정값)');
    row('고정 — 바닥 마감', n2(ld.finDead), 'kN/㎡', fm.main ? fm.main.n : '', '추정(가정값)');
    row('고정 — 외장재 (바닥면적 환산)', n2(ld.facShare), 'kN/㎡', (fcm.main ? fcm.main.n : '') + ' · 외피 면적 × 자중 ' + n2(fcm.wDead) + ' kN/㎡ ÷ 기준층 면적', '추정(가정값)');
    row('고정 — 내벽·칸막이 (바닥면적 환산)', n2(ld.partShare), 'kN/㎡', (pm.main ? pm.main.n : '') + ' · 내벽 면적 × 자중 ' + n2(pm.wDead) + ' kN/㎡ ÷ 기준층 면적', '추정(가정값)');
    row('고정 — 지붕 단열·방수 (최상층)', n2(ld.roofDead), 'kN/㎡', rm.main ? rm.main.n : '', '추정(가정값)');
    row('고정하중 합계 (층)', n2(ld.floorDead), 'kN/㎡', '구조체 + 바닥 마감 + 외장 환산 + 내벽 환산', '추정(가정값)');
    row('활하중 — ' + ld.live.n, n2(ld.live.v), 'kN/㎡', ld.live.note + ' (범위 ' + n2(ld.live.lo) + '~' + n2(ld.live.hi) + ')', '추정(KDS 일반 범위)');
    row('층 합계 (고정+활)', n2(ld.floorTotal), 'kN/㎡', n2(ld.floorDead) + ' + ' + n2(ld.live.v), '추정');
    row('건물 고정하중 합계', n0(ld.totalDead), 'kN', '층 고정하중 × 연면적 ' + n0(q.aboveGfa) + '㎡ + 지붕 자중 × ' + n0(q.footprint) + '㎡', '추정');
    row('건물 활하중 합계', n0(ld.totalLive), 'kN', n2(ld.live.v) + ' kN/㎡ × 연면적 ' + n0(q.aboveGfa) + '㎡', '추정');
    row('건물 총하중', n0(ld.total) + ' kN · ' + n0(ld.tonf) + ' tonf', '', '고정 + 활 (지진·풍하중 제외)', '추정');
    h += '</tbody></table></div>';
    h += '<p class="dxf-hint">⚠️ <b>KDS 41 10 15 건축물 하중기준의 일반 범위 가정값</b>이며 구조 설계하중이 아닙니다. 자중·활하중은 <b>자재 선택(구조체·외장·내벽·바닥·지붕)</b>을 바꾸면 즉시 다시 계산됩니다. 지진·풍하중, 보·보강재 자중, 장비 하중은 미반영입니다.</p>';
    return h;
  }

  /* ── 6) 공사비 견적 ── */
  function mainCost() {
    var q = state.q, c = q.cost;
    var h = '';
    h += '<div class="dxf-kpis">' +
      kpi('총 공사비', n0(c.totalEok) + ' 억원', '공사비만 — 설계·감리·예비비 별도(사업수지) ', 'strong') +
      kpi('평당 공사비', n0(c.perPyMan) + ' 만원/평', n0(c.perPyThk) + ' 천원/평 · 지상 연면적 기준', '') +
      kpi('범위', n0(c.lowEok) + ' ~ ' + n0(c.highEok) + ' 억원', '기준 단가 범위 + 자재 조정', '') +
      kpi('연면적', n0(q.aboveGfa) + ' ㎡', n0(c.gfaPy) + '평 × ' + n0(c.perPyMan) + '만원/평', '') +
      '</div>';
    h += '<div class="dxf-tblwrap"><table class="dxf-tbl"><thead><tr><th>공종</th><th class="num">기준 단가 (천원/평)</th><th class="num">자재 조정</th><th class="num">적용 단가</th><th class="num">금액 (억원)</th><th class="num">비중</th></tr></thead><tbody>';
    c.parts.forEach(function (p) {
      h += '<tr><td class="b"><i class="dxf-dotc" style="background:' + esc((M.costParts.filter(function (x) { return x.k === p.k; })[0] || {}).color || '#888') + '"></i>' + esc(p.n) + '</td>' +
        '<td class="num">' + n0(p.lo) + '~' + n0(p.hi) + ' <span class="dxf-muted">(' + n0((p.lo + p.hi) / 2) + ')</span></td>' +
        '<td class="num">' + (p.adj ? (p.adj > 0 ? '+' : '') + n0(p.adj) : '—') + '</td>' +
        '<td class="num b">' + n0(p.thk) + '</td>' +
        '<td class="num b">' + n1(p.eok) + '</td>' +
        '<td class="num">' + n1(p.share * 100) + '%</td></tr>';
    });
    h += '<tr class="sum"><td>합계</td><td class="num">—</td><td class="num">' + (c.deltaTotal ? (c.deltaTotal > 0 ? '+' : '') + n0(c.deltaTotal) : '—') + '</td><td class="num">' + n0(c.sumThk) + '</td><td class="num">' + n1(c.totalEok) + '</td><td class="num">100%</td></tr>';
    h += '</tbody></table></div>';
    /* 자재 조정明细 */
    h += '<div class="dxf-adj">' + c.deltaDetail.map(function (d) {
      return '<span class="dxf-adjchip">' + esc(d.n) + ' <b>' + (d.v > 0 ? '+' : '') + n0(d.v) + '</b> 천원/평 <em>' + esc(d.label) + '</em></span>';
    }).join('') + '</div>';
    h += '<div class="dxf-cost-foot">' +
      '<button type="button" class="dxf-btn main" data-dxf-act="tocase">📊 사업수지에 공사비·연면적 반영</button>' +
      '<span class="dxf-cost-note">총 <b>' + n0(c.totalEok) + '억</b> · 연면적 <b>' + n0(q.aboveGfa) + '㎡</b>(' + n0(q.floors) + '층) · 평당 <b>' + n0(c.perPyMan) + '만원</b>을 사업수지에 넣고 엽니다 (지하층 제외).</span>' +
      '</div>';
    h += '<p class="dxf-hint">기준 단가: <b>' + esc(M.costSource) + '</b> — <b>' + esc(c.baseName) + '</b> 행. 자재 조정(건축 공종 ±)은 <b>' + esc(ASSUME_NOTE) + '</b> 등급 <b>추정(근거)</b>. 설계·감리·인허가(6%)·예비비(5%)는 사업수지에서 별도로 더해집니다.</p>';
    return h;
  }

  /* ── 7) 공사 일정 ── */
  function mainSched() {
    var q = state.q, sc = q.sched;
    var total = sc.total;
    var W = 760, rowH = 26, padL = 118, padR = 14, topPad = 26;
    var H = topPad + sc.tasks.length * rowH + 14;
    var xw = W - padL - padR;
    var maxM = Math.max(1, Math.ceil(total));
    var svg = '<svg class="dxf-gantt" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="개략 공정표">';
    /* 축 */
    var stepM = Math.max(1, Math.ceil(maxM / 10));
    for (var m = 0; m <= maxM; m += stepM) {
      var x = padL + m / maxM * xw;
      svg += '<line x1="' + x + '" y1="' + (topPad - 8) + '" x2="' + x + '" y2="' + (H - 8) + '" stroke="#e3ebf4" stroke-width="1"/>';
      svg += '<text x="' + x + '" y="' + (topPad - 12) + '" text-anchor="middle" class="dxf-gt-t">' + m + '개월</text>';
    }
    var COLORS = { permit: '#8795a8', site: '#a97b4f', found: '#8c6239', frame: '#2f6fed', facade: '#0f9d8f', mep: '#8b5cf6', finish: '#3f9e5a', close: '#d97706' };
    sc.tasks.forEach(function (t, i) {
      var y = topPad + i * rowH;
      svg += '<text x="' + (padL - 8) + '" y="' + (y + rowH * 0.62) + '" text-anchor="end" class="dxf-gt-l">' + esc(t.n) + '</text>';
      var bx = padL + (t.s / maxM) * xw, bw = Math.max(3, (t.d / maxM) * xw);
      svg += '<rect x="' + bx + '" y="' + (y + 5) + '" width="' + bw + '" height="' + (rowH - 11) + '" rx="4" fill="' + (COLORS[t.k] || '#3b82f6') + '" opacity="0.9"/>';
      svg += '<text x="' + (bx + bw + 5) + '" y="' + (y + rowH * 0.62) + '" class="dxf-gt-v">' + n1(t.d) + '개월</text>';
    });
    svg += '</svg>';
    var h = '';
    h += '<div class="dxf-kpis">' +
      kpi('총 공사기간', n1(total) + ' 개월', '인허가 포함 · 착공 전 설계·심의 포함', 'strong') +
      kpi('골조', n1(sc.frame) + ' 개월', esc(q.mix.structure.main ? q.mix.structure.main.n : '') + ' 공기계수 ×' + n2(q.mix.structure.wSched), '') +
      kpi('외장', n1(sc.tasks[4].d) + ' 개월', '골조 30% 시점 착수', '') +
      kpi('마감', n1(sc.tasks[6].d) + ' 개월', '골조 80% 시점 착수', '') +
      '</div>';
    h += '<div class="dxf-card"><div class="dxf-card-h">개략 공정표 (Gantt) <span>규모·자재 계수 기반 일반 범위 가정</span></div>' + svg + '</div>';
    h += '<div class="dxf-tblwrap"><table class="dxf-tbl"><thead><tr><th>공정</th><th class="num">기간(개월)</th><th class="num">시작</th><th class="num">종료</th><th>산출 근거</th></tr></thead><tbody>';
    sc.tasks.forEach(function (t) {
      h += '<tr><td class="b">' + esc(t.n) + '</td><td class="num b">' + n1(t.d) + '</td><td class="num">' + n1(t.s) + '개월</td><td class="num">' + n1(t.s + t.d) + '개월</td><td class="memo">' + esc(t.note) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    /* RC vs PC/철골 비교 */
    h += '<p class="dxf-hint">구조체 자재에 따른 골조 기간: ' +
      M.parts[0].items.map(function (it) { return '<b>' + esc(it.short) + ' ' + n1(sc.altFrame[it.k]) + '개월</b> (×' + n2(it.sched) + ')'; }).join(' · ') +
      '. 외장·마감 자재도 각각 공기 계수로 반영됩니다. <b>' + esc(ASSUME_NOTE) + '</b> — 실제 공정표(선후행·품셈 기준)가 아닙니다.</p>';
    h += '<p class="dxf-muted">공정표는 자재 선택을 바꾸면 즉시 다시 그려집니다 — 예: RC → PC·철골로 바꾸면 골조·외장·마감 기간이 함께 줄어듭니다.</p>';
    return h;
  }

  /* ── 8) 내보내기·검증 ── */
  function mainExport() {
    var doc = state.doc, v = state.verify;
    var h = '';
    h += '<div class="dxf-actions">' +
      '<button type="button" class="dxf-btn main" data-dxf-act="dl-json">⬇ 파싱 결과 JSON</button>' +
      '<button type="button" class="dxf-btn" data-dxf-act="dl-dxf">⬇ 정리된 DXF (미터·정규화)</button>' +
      '<button type="button" class="dxf-btn" data-dxf-act="verify">🔁 왕복 재파싱 검증</button>' +
      '</div>';
    if (v) {
      h += '<div class="dxf-card"><div class="dxf-card-h">DXF 왕복 검증 — 내보낸 DXF를 다시 파싱해 원본과 대조 <span>' + esc(v.at || '') + '</span></div>';
      h += '<div class="dxf-verify ' + (v.ok ? 'ok' : 'warn') + '">' + (v.ok ? '✅ 일치 — 엔티티 수·면적·길이 모두 허용 오차 이내' : '⚠️ 차이 있음 — 아래 항목 확인') + '</div>';
      h += '<div class="dxf-tblwrap"><table class="dxf-tbl"><thead><tr><th>대조 항목</th><th class="num">원본</th><th class="num">재파싱</th><th>결과</th></tr></thead><tbody>';
      h += '<tr><td class="b">엔티티 수</td><td class="num">' + n0(v.countA) + '</td><td class="num">' + n0(v.countB) + '</td><td>' + gbadge(v.countOk ? '일치' : '불일치') + '</td></tr>';
      v.rows.forEach(function (r) {
        h += '<tr><td>' + esc(r.k) + '</td><td class="num">' + n0(r.a) + '</td><td class="num">' + n0(r.b) + '</td><td>' + gbadge(r.ok ? '일치' : '불일치') + '</td></tr>';
      });
      h += '<tr><td class="b">레이어 수</td><td class="num">' + n0(v.layerA) + '</td><td class="num">' + n0(v.layerB) + '</td><td>' + gbadge(v.layerOk ? '일치' : '불일치') + '</td></tr>';
      h += '<tr><td class="b">총 길이 (m)</td><td class="num">' + n1(v.lenA) + '</td><td class="num">' + n1(v.lenB) + '</td><td>' + gbadge(v.lenOk ? '일치 (오차 ' + (Math.round(v.lenDiffPct * 1000) / 1000) + '%)' : '차이 ' + n1(v.lenDiffPct) + '%') + '</td></tr>';
      h += '<tr><td class="b">슬래브+코어 면적 (㎡)</td><td class="num">' + n0(v.areaA) + '</td><td class="num">' + n0(v.areaB) + '</td><td>' + gbadge(v.areaOk ? '일치 (오차 ' + (Math.round(v.areaDiffPct * 1000) / 1000) + '%)' : '차이 ' + n1(v.areaDiffPct) + '%') + '</td></tr>';
      h += '</tbody></table></div>';
      h += '<p class="dxf-hint">정리된 DXF는 <b>미터 단위(INSUNITS=6)·원점 정규화·INSERT 전개 완료</b> 상태로 다시 씁니다. 같은 파서로 재파싱해 엔티티 수•면적•길이를 대조한 결과입니다. (원본 도면이 0이 아닌 폴리라인 bulge 등은 근사 구간으로 전개되어 엔티티 수가 달라질 수 있음)</p></div>';
    } else {
      h += '<div class="dxf-muted">아직 검증 결과가 없습니다 — 「🔁 왕복 재파싱 검증」을 누르세요.</div>';
    }
    /* JSON 미리보기 */
    h += '<div class="dxf-card"><div class="dxf-card-h">파싱 결과 JSON 미리보기<span class="dxf-muted"> 선택 자재 조합 · 단가 가정 근거 · 확정/추정 등급 포함</span></div>';
    var jtxt = serializeExport();
    h += '<pre class="dxf-json" id="dxfJsonPre">' + esc(jtxt.slice(0, 4000)) + (jtxt.length > 4000 ? '\n… (' + n0(jtxt.length) + '자)' : '') + '</pre></div>';
    h += '<p class="dxf-hint">JSON에는 파일·단위·정규화, 레이어 분류·재질·높이, 물량, 하중, 공사비(공종별·자재 조정·사업수지 전달 단가), 공정표, 검증 결과와 <b>' + esc(ASSUME_NOTE) + '</b> 가정 근거가 함께 들어갑니다.</p>';
    return h;
  }

  function serializeExport() {
    try { return JSON.stringify(buildExportJSON(), null, 2); } catch (e) { return '{"error":"' + String(e) + '"}'; }
  }

  /* ── 메시지 바 ── */
  function renderMsg() {
    if (!state.root) return;
    var el = state.root.querySelector('#dxfMsg');
    if (!el) return;
    if (!state.msg) { el.classList.add('hidden'); el.textContent = ''; return; }
    el.classList.remove('hidden');
    el.classList.toggle('err', !!state.msg.err);
    el.textContent = state.msg.text;
  }

  function refreshTopValues() {
    if (!state.root) return;
    var u = state.root.querySelector('#dxfUnit'); if (u) u.value = state.unitSel || 'auto';
    var f = state.root.querySelector('#dxfFloors');
    if (f) {
      var mf = !!(state.q && state.q.multi);
      f.value = mf ? state.q.floors : state.floors;
      f.disabled = mf;
      f.title = mf ? '도면의 Z/층명에서 ' + state.q.floors + '개 층을 감지해 자동 적용했습니다' : '도면 기준층을 적층할 층수';
    }
    var fh = state.root.querySelector('#dxfFh'); if (fh) fh.value = state.floorH;
    var us = state.root.querySelector('#dxfUse'); if (us) us.value = state.use;
    var uo = state.root.querySelector('#dxfUnit');
    if (uo && state.doc && state.doc.unitDetect) {
      var first = uo.querySelector('option[value="auto"]');
      if (first) first.textContent = '자동 (' + state.doc.unitDetect.unit + ')';
    }
  }

  function renderMain() {
    if (!state.root) return;
    var main = state.root.querySelector('.dxf-main');
    if (main) main.innerHTML = mainHTML();
    paint2D(); paint3D();
    bind3DCanvas();
  }

  function renderAll() {
    if (!state.root) return;
    refreshTopValues();
    renderMsg();
    renderSteps();
    renderLayers();
    renderMain();
  }

  /* ═══════════════════════════════════════════════════════════════════════
     11. 이벤트
     ═══════════════════════════════════════════════════════════════════════ */
  function bind3DCanvas() {
    if (!state.root) return;
    var cv = state.root.querySelector('#dxfCanvas3d');
    if (!cv || cv._dxfBound) return;
    cv._dxfBound = 1;
    cv.addEventListener('pointerdown', function (e) {
      state._drag = { x: e.clientX, y: e.clientY, yaw: state.view.yaw, pitch: state.view.pitch };
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    });
    cv.addEventListener('pointermove', function (e) {
      var d = state._drag; if (!d) return;
      state.view.yaw = d.yaw + (e.clientX - d.x) * 0.4;
      state.view.pitch = clamp(d.pitch - (e.clientY - d.y) * 0.3, 4, 89.5);
      paint3D();
    });
    function end() { state._drag = null; }
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      state.view.zoom = clamp(state.view.zoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.4, 6);
      paint3D();
    }, { passive: false });
    cv.addEventListener('dblclick', function () { setView(state.viewMode || 'iso'); });
  }

  function layerByName(name) {
    if (!state.doc) return null;
    for (var i = 0; i < state.doc.layers.length; i++) if (state.doc.layers[i].name === name) return state.doc.layers[i];
    return null;
  }

  function recalcMainOnly() {
    derive();
    renderMain();
    refreshTopValues();
  }

  function onRootClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b;
    if ((b = t.closest('[data-dxf-sample]'))) { loadSample(b.getAttribute('data-dxf-sample')); return; }
    if ((b = t.closest('[data-dxf-step]'))) {
      state.activeStep = parseInt(b.getAttribute('data-dxf-step'), 10) || 1;
      renderSteps(); renderMain(); return;
    }
    if ((b = t.closest('[data-dxf-view]'))) { setView(b.getAttribute('data-dxf-view')); return; }
    if ((b = t.closest('[data-dxf-use]'))) { setUse(b.getAttribute('data-dxf-use')); return; }
    if ((b = t.closest('[data-dxf-act]'))) { doAct(b.getAttribute('data-dxf-act')); return; }
  }

  function onRootChange(e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'dxfFile') { handleFile(t.files && t.files[0]); t.value = ''; return; }
    if (t.id === 'dxfUnit') {
      state.unitSel = t.value || 'auto';
      if (state.raw && state.doc) {
        var norm = normalizeDoc(Object.assign({}, state.raw), state.unitSel);
        norm.unitDetect = state.raw.unitDetect;
        norm.unitUsed = (state.unitSel && state.unitSel !== 'auto')
          ? { unit: state.unitSel, scale: UNIT_INFO[state.unitSel].scale, src: '사용자 선택' }
          : state.raw.unitDetect;
        state.doc = norm;
        state.verify = verifyRoundtrip(state.doc);
        recalcMainOnly(); renderLayers(); refreshTopValues();
      }
      return;
    }
    if (t.id === 'dxfFloors') { state.floors = clamp(parseInt(t.value, 10) || 1, 1, 200); recalcMainOnly(); return; }
    if (t.id === 'dxfFh') { state.floorH = clamp(num(t.value, 4), 2, 20); recalcMainOnly(); return; }
    if (t.id === 'dxfUse') { setUse(t.value); return; }
    if (t.id === 'dxfFloorSel') { state.floorSel = t.value; paint3D(); return; }
    if (t.classList && t.classList.contains('dxf-lon')) {
      var row = t.closest('.dxf-lrow'); var nm = row && row.getAttribute('data-layer');
      if (nm != null) { layerSet(nm).enabled = t.checked; derive(); renderLayers(); renderMain(); }
      return;
    }
    if (t.classList && t.classList.contains('dxf-cat')) {
      var row2 = t.closest('.dxf-lrow'); var nm2 = row2 && row2.getAttribute('data-layer');
      if (nm2 != null) { state.catOv[nm2] = t.value; derive(); renderLayers(); renderMain(); }
      return;
    }
    if (t.classList && t.classList.contains('dxf-mat')) {
      var row3 = t.closest('.dxf-lrow'); var nm3 = row3 && row3.getAttribute('data-layer');
      if (nm3 != null) { layerSet(nm3).material = t.value; derive(); renderLayers(); renderMain(); }
      return;
    }
    if (t.classList && t.classList.contains('dxf-partsel')) {
      var pk = t.getAttribute('data-dxf-part');
      if (pk) { state.presets[pk] = t.value; derive(); renderMain(); }
      return;
    }
  }

  function onRootInput(e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains('dxf-lh')) {
      var row = t.closest('.dxf-lrow'); var nm = row && row.getAttribute('data-layer');
      if (nm == null) return;
      layerSet(nm).height = t.value === '' ? '' : t.value;
      clearTimeout(state._timer);
      state._timer = setTimeout(function () { derive(); renderMain(); refreshTopValues(); }, 180);
    }
  }

  function doAct(act) {
    if (act === 'alloff') {
      if (!state.doc) return;
      state.doc.layers.forEach(function (L) { layerSet(L.name).enabled = false; });
      derive(); renderLayers(); renderMain(); return;
    }
    if (act === 'reset') {
      if (!state.doc) return;
      var keepUse = state.use;
      state.ls = {}; state.catOv = {};
      state.presets = presetDefault(keepUse);
      state.unitSel = 'auto';
      state.floorSel = 'all';
      if (state.raw) {
        var norm = normalizeDoc(Object.assign({}, state.raw), 'auto');
        norm.unitDetect = state.raw.unitDetect; norm.unitUsed = state.raw.unitDetect;
        state.doc = norm;
      }
      state.verify = state.doc ? verifyRoundtrip(state.doc) : null;
      derive(); renderAll();
      setMsg('레이어 분류·재질·높이를 도면 기본값으로 초기화했습니다.', false);
      return;
    }
    if (act === 'verify') {
      if (!state.doc) return;
      state.verify = verifyRoundtrip(state.doc);
      renderMain();
      toast(state.verify.ok ? '✅ DXF 왕복 재파싱 검증 — 엔티티·면적 일치' : '⚠️ DXF 왕복 검증에서 차이가 있습니다.', !state.verify.ok);
      return;
    }
    if (act === 'dl-json') {
      if (!state.doc) return;
      download('dxf-pipeline-' + fileBase() + '.json', serializeExport(), 'application/json');
      return;
    }
    if (act === 'dl-dxf') {
      if (!state.doc) return;
      download('dxf-clean-' + fileBase() + '.dxf', buildDXFString(state.doc), 'text/plain');
      return;
    }
    if (act === 'tocase') {
      if (!state.doc || !state.q) return;
      var q = state.q;
      if (q.planType !== 'floor' || !q.cost) { toast('평면도(벽·기둥·슬래브) 도면에서만 사업수지로 반영할 수 있습니다.', true); return; }
      if (!state.ctx || typeof state.ctx.toCase !== 'function') { toast('개략설계 연결을 찾지 못했습니다.', true); return; }
      var massD = (state.ctx.getCalc && state.ctx.getCalc()) || {};
      var siteM2 = num(massD.siteM2, 0);
      var aboveGfa = q.aboveGfa;
      var gfaPy = aboveGfa / PY;
      var perPyMan = q.cost.totalEok * 1e4 / gfaPy;
      var far = siteM2 > 0 ? round2(aboveGfa / siteM2 * 100) : 0;
      var bcr = siteM2 > 0 ? round2(q.footprint / siteM2 * 100) : 0;
      var payload = {
        cost: {
          perPy: perPyMan, totalEok: q.cost.totalEok, aboveGfa: aboveGfa,
          src: '도면(DXF) 자재 프리셋 견적 — ' + q.cost.baseName + ' + 자재 조정 ' + (q.cost.deltaTotal > 0 ? '+' : '') + Math.round(q.cost.deltaTotal) + '천원/평 (일반 현장 범위 가정값)',
          grade: '추정(근거)'
        },
        area: {
          footprintM2: q.footprint, floors: q.floors, aboveGfa: aboveGfa, totalGfa: aboveGfa,
          basementM2: 0, far: far, bcr: bcr, heightM: q.heightM, floorH: q.floorH,
          src: '도면(DXF) 기준층 ' + Math.round(q.footprint) + '㎡ × ' + q.floors + '층'
        }
      };
      state.ctx.toCase(payload);
      return;
    }
  }
  function fileBase() {
    var nm = state.fileName || state.sampleName || 'drawing';
    return String(nm).replace(/\.[A-Za-z0-9]+$/, '').replace(/[^\w가-힣.-]+/g, '_').slice(0, 40);
  }
  function download(name, text, mime) {
    try {
      var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { a.remove(); URL.revokeObjectURL(url); } catch (e) { /* noop */ } }, 500);
    } catch (e) { toast('다운로드에 실패했습니다: ' + e.message, true); }
  }

  /* ═══════════════════════════════════════════════════════════════════════
     12. attach / show / 공개 API
     ═══════════════════════════════════════════════════════════════════════ */
  function buildRoot(root) {
    root.innerHTML =
      '<div class="dxf-wrap">' +
      topHTML() +
      '<div class="dxf-work">' +
      stepsHTML() +
      '<main class="dxf-main"></main>' +
      '<div class="dxf-layers-host"></div>' +
      '</div>' +
      '<div class="dxf-foot">※ ' + esc(DISCLAIMER) + ' · ' + esc(ASSUME_NOTE) + ' · 단위·층수·층고·용도를 바꾸면 모든 단계가 다시 계산됩니다.</div>' +
      '</div>';
    root.removeEventListener('click', onRootClick);
    root.addEventListener('click', onRootClick);
    root.removeEventListener('change', onRootChange);
    root.addEventListener('change', onRootChange);
    root.removeEventListener('input', onRootInput);
    root.addEventListener('input', onRootInput);
  }

  function attach(root, ctx) {
    if (!root) return;
    state.ctx = ctx || state.ctx || {};
    if (!state.presets) state.presets = presetDefault(state.use);
    if (state.root !== root) {
      state.root = root;
      buildRoot(root);
    }
    /* 첫 진입 — 개략설계 값에서 용도·층수·층고 기본값을 가져온다 */
    if (!state._inited) {
      state._inited = true;
      var d = (state.ctx.getCalc && state.ctx.getCalc()) || {};
      var mu = (d.inp && d.inp.use) || 'office';
      var mapUse = M.usePresets[mu] ? mu : (mu === 'mixed' ? 'retail' : 'office');
      state.use = mapUse;
      state.presets = presetDefault(mapUse);
      state.floorH = clamp(num(d.fh, 4) || 4, 2, 20);
      state.floors = clamp(Math.round(num(d.aboveFloors, 1)) || 1, 1, 80);
    }
    if (state.doc) {
      applyDocSettings();
      renderAll();
    } else {
      refreshTopValues(); renderSteps(); renderLayers(); renderMain(); renderMsg();
    }
  }

  function show() {
    if (!state.root) return;
    refreshTopValues();
    if (state.doc) { derive(); renderSteps(); renderLayers(); renderMain(); }
    else renderMain();
  }

  window.NAI_DXF = {
    version: VER,
    attach: attach,
    show: show,
    parseDXF: function (text) { var r = parseRaw(text); if (r.error) return r; r._rawBBox = rawBBox(r.rawEntities); r.unitDetect = detectUnit(r); return r; },
    sample: sampleDXF,
    classifyLayer: classifyLayer,
    loadSample: loadSample,
    loadText: loadText,
    state: state,
    derive: derive,
    verifyRoundtrip: verifyRoundtrip,
    exportJSON: buildExportJSON,
    buildDXF: function () { return state.doc ? buildDXFString(state.doc) : ''; },
    recalc: function () { derive(); renderAll(); }
  };
})();
