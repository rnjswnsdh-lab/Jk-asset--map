/* =========================================================================
   딜브릿지 — qrcode_min.js  (경량 QR 생성기, 2026-12-08)
   -------------------------------------------------------------------------
   게이트의 '명함 인증' 화면에서 접속 링크를 QR로 보여 주기 위한 최소 구현입니다.
   외부 CDN·라이브러리 없이 바이트 모드 · 오류정정 M · 버전 1~10 만 지원합니다
   (URL 1개 ≈ 40~100자 → 버전 2~5). 화면에는 SVG 문자열로 넣습니다.

     window.NAI_QR.svg('https://dealbridge.co.kr/?join=1', { size: 132 })  → '<svg …>'
     window.NAI_QR.matrix(text)                                           → 2차원 0/1 배열

   수식은 ISO/IEC 18004 표준(RS 오류정정 · 마스크 8종 · 포맷/버전 정보)을 따릅니다.
   ========================================================================= */
(function (global) {
  'use strict';

  /* ── GF(256) ── */
  var EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();
  function gmul(a, b) { return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]]; }
  function genPoly(n) {
    var g = [1];
    for (var i = 0; i < n; i++) {
      var ng = new Array(g.length + 1);
      for (var k = 0; k < ng.length; k++) ng[k] = 0;
      for (var j = 0; j < g.length; j++) {
        ng[j] ^= g[j];
        ng[j + 1] ^= gmul(g[j], EXP[i]);
      }
      g = ng;
    }
    return g;
  }
  function rsEncode(data, ecLen) {
    var gen = genPoly(ecLen);
    var res = data.concat(new Array(ecLen));
    for (var i = 0; i < res.length; i++) if (res[i] === undefined) res[i] = 0;
    for (var i2 = 0; i2 < data.length; i2++) {
      var f = res[i2];
      if (!f) continue;
      for (var j = 0; j < gen.length; j++) res[i2 + j] ^= gmul(gen[j], f);
    }
    return res.slice(data.length);
  }

  /* ── 버전별 표 (오류정정 M) ──
     [전체 코드워드, 블록당 EC 코드워드, [[블록수, 블록당 데이터 코드워드], …]] */
  var VER = {
    1: [26, 10, [[1, 16]]],
    2: [44, 16, [[1, 28]]],
    3: [70, 26, [[1, 44]]],
    4: [100, 18, [[2, 32]]],
    5: [134, 24, [[2, 43]]],
    6: [172, 16, [[4, 27]]],
    7: [196, 18, [[4, 31]]],
    8: [242, 22, [[2, 38], [2, 39]]],
    9: [292, 22, [[3, 36], [2, 37]]],
    10: [346, 26, [[4, 43], [1, 44]]]
  };
  var ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
  };

  function dataCodewords(v) {
    var blocks = VER[v][2], n = 0;
    blocks.forEach(function (b) { n += b[0] * b[1]; });
    return n;
  }
  function pickVersion(len) {
    for (var v = 1; v <= 10; v++) {
      var cap = dataCodewords(v) - (v >= 10 ? 3 : 2);
      if (len <= cap) return v;
    }
    return 0;
  }

  function utf8Bytes(str) {
    var s = unescape(encodeURIComponent(str));
    var out = [];
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff);
    return out;
  }

  /* ── 데이터 코드워드 만들기 ── */
  function makeCodewords(bytes, v) {
    var total = dataCodewords(v);
    var bits = [];
    function push(val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); }
    push(4, 4);                       /* 바이트 모드 0100 */
    push(bytes.length, v >= 10 ? 16 : 8);
    bytes.forEach(function (b) { push(b, 8); });
    var capBits = total * 8;
    var term = Math.min(4, capBits - bits.length);
    push(0, term);
    while (bits.length % 8 !== 0) bits.push(0);
    var cw = [];
    for (var i = 0; i < bits.length; i += 8) {
      var b = 0;
      for (var j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      cw.push(b);
    }
    var pad = [0xEC, 0x11], p = 0;
    while (cw.length < total) { cw.push(pad[p++ % 2]); }
    return cw;
  }

  /* ── 블록 분할 · EC 생성 · 인터리브 ── */
  function interleave(cw, v) {
    var spec = VER[v], ec = spec[1], dataBlocks = [], ecBlocks = [];
    var off = 0, maxD = 0;
    spec[2].forEach(function (g) {
      for (var i = 0; i < g[0]; i++) {
        var d = cw.slice(off, off + g[1]); off += g[1];
        dataBlocks.push(d); ecBlocks.push(rsEncode(d, ec)); maxD = Math.max(maxD, d.length);
      }
    });
    var out = [];
    for (var c = 0; c < maxD; c++) {
      dataBlocks.forEach(function (d) { if (c < d.length) out.push(d[c]); });
    }
    for (var e = 0; e < ec; e++) {
      ecBlocks.forEach(function (b) { if (e < b.length) out.push(b[e]); });
    }
    return out;
  }

  function formatBits(mask) {
    var d = (0 << 3) | mask;                     /* 오류정정 M = 00 */
    var rem = d;
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((d << 10) | rem) ^ 0x5412;
  }
  function versionBits(ver) {
    var rem = ver;
    for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    return (ver << 12) | rem;
  }

  function maskAt(m, r, c) {
    switch (m) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  }

  var EC_BITS_M = (function () {
    var bits = formatBits(0);
    return bits;
  })();

  /* ── 행렬 골격 ── */
  function buildMatrix(codewords, v, mask) {
    var size = v * 4 + 17;
    var m = [], fn = [];
    for (var r = 0; r < size; r++) {
      m.push(new Array(size).fill(0));
      fn.push(new Array(size).fill(false));
    }
    function set(r, c, dark) { m[r][c] = dark ? 1 : 0; fn[r][c] = true; }

    /* 파인더 + 분리형 */
    [[0, 0], [size - 7, 0], [0, size - 7]].forEach(function (p) {
      var r0 = p[0], c0 = p[1];
      for (var dr = -1; dr <= 7; dr++) {
        for (var dc = -1; dc <= 7; dc++) {
          var r = r0 + dr, c = c0 + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          var inRing = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          set(r, c, inRing);
        }
      }
    });
    /* 타이밍 */
    for (var i = 8; i < size - 8; i++) {
      set(6, i, i % 2 === 0);
      set(i, 6, i % 2 === 0);
    }
    /* 정렬 패턴 */
    var al = ALIGN[v];
    al.forEach(function (r0) {
      al.forEach(function (c0) {
        if ((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === al[al.length - 1]) || (r0 === al[al.length - 1] && c0 === 6)) return;
        for (var dr = -2; dr <= 2; dr++) {
          for (var dc = -2; dc <= 2; dc++) {
            var on = Math.max(Math.abs(dr), Math.abs(dc));
            set(r0 + dr, c0 + dc, on !== 1);
          }
        }
      });
    });
    /* 포맷 정보 자리 예약 (값은 마스크 확정 후) */
    for (var k = 0; k < 9; k++) {
      if (k !== 6) { fn[8][k] = true; fn[k][8] = true; }
    }
    fn[8][8] = true;
    for (var k2 = 0; k2 < 8; k2++) { fn[8][size - 1 - k2] = true; fn[size - 1 - k2][8] = true; }
    fn[size - 8][8] = true;
    /* 버전 정보 자리 */
    if (v >= 7) {
      for (var a = 0; a < 6; a++) {
        for (var b = 0; b < 3; b++) { fn[size - 11 + b][a] = true; fn[a][size - 11 + b] = true; }
      }
    }

    /* 데이터 배치 */
    var bits = [];
    codewords.forEach(function (cw) { for (var i2 = 7; i2 >= 0; i2--) bits.push((cw >> i2) & 1); });
    var bit = 0, dir = -1, row = size - 1, col = size - 1;
    while (col > 0) {
      if (col === 6) col--;
      for (;;) {
        for (var c2 = 0; c2 < 2; c2++) {
          var cc = col - c2;
          if (!fn[row][cc]) {
            var dark = (bit < bits.length) ? bits[bit] : 0;
            bit++;
            m[row][cc] = dark ^ (maskAt(mask, row, cc) ? 1 : 0);
          }
        }
        row += dir;
        if (row < 0 || row >= size) { row -= dir; dir = -dir; break; }
      }
      col -= 2;
    }

    /* 포맷 정보 기록 — 왼쪽 위(세로 6 + 가로 9), 오른쪽 위·왼쪽 아래 사본 */
    var fb = formatBits(mask);
    for (var i3 = 0; i3 < 15; i3++) {
      var b3 = (fb >> i3) & 1;
      /* 왼쪽 위 */
      if (i3 < 6) m[i3][8] = b3;
      else if (i3 === 6) m[7][8] = b3;
      else if (i3 === 7) m[8][8] = b3;
      else if (i3 === 8) m[8][7] = b3;
      else m[8][14 - i3] = b3;
      /* 오른쪽 위 / 왼쪽 아래 */
      if (i3 < 8) m[8][size - 1 - i3] = b3;
      else m[size - 15 + i3][8] = b3;
    }
    m[size - 8][8] = 1;   /* 다크 모듈 */

    /* 버전 정보 (v>=7) */
    if (v >= 7) {
      var vb = versionBits(v);
      for (var i4 = 0; i4 < 18; i4++) {
        var bitv = (vb >> i4) & 1;
        m[Math.floor(i4 / 3)][size - 11 + (i4 % 3)] = bitv;
        m[size - 11 + (i4 % 3)][Math.floor(i4 / 3)] = bitv;
      }
    }
    return m;
  }

  /* 마스크 선택용 간단 페널티 (유효성과는 무관, 미관·판독성만) */
  function penalty(m) {
    var size = m.length, p = 0;
    for (var r = 0; r < size; r++) {
      var run = 1;
      for (var c = 1; c < size; c++) {
        if (m[r][c] === m[r][c - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p += 1; }
        else run = 1;
      }
    }
    for (var c2 = 0; c2 < size; c2++) {
      var run2 = 1;
      for (var r2 = 1; r2 < size; r2++) {
        if (m[r2][c2] === m[r2 - 1][c2]) { run2++; if (run2 === 5) p += 3; else if (run2 > 5) p += 1; }
        else run2 = 1;
      }
    }
    var dark = 0;
    for (var r3 = 0; r3 < size - 1; r3++) {
      for (var c3 = 0; c3 < size - 1; c3++) {
        var v0 = m[r3][c3];
        if (v0 === m[r3][c3 + 1] && v0 === m[r3 + 1][c3] && v0 === m[r3 + 1][c3 + 1]) p += 3;
      }
    }
    for (var r4 = 0; r4 < size; r4++) for (var c4 = 0; c4 < size; c4++) if (m[r4][c4]) dark++;
    var ratio = Math.abs(dark * 100 / (size * size) - 50);
    p += Math.floor(ratio / 5) * 10;
    return p;
  }

  function matrix(text, forceMask) {
    var bytes = utf8Bytes(String(text));
    var v = pickVersion(bytes.length);
    if (!v) throw new Error('QR: too long');
    var cw = interleave(makeCodewords(bytes, v), v);
    if (forceMask !== undefined && forceMask !== null) return buildMatrix(cw, v, forceMask | 0);
    var best = null, bestP = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var m = buildMatrix(cw, v, mask);
      var p = penalty(m);
      if (p < bestP) { bestP = p; best = m; }
    }
    return best;
  }

  function svg(text, opt) {
    opt = opt || {};
    var m = matrix(text);
    var n = m.length;
    var q = 4;                              /* 조용한 영역(모듈 수) */
    var size = opt.size || 132;
    var total = n + q * 2;
    var unit = size / total;
    var path = [];
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (!m[r][c]) continue;
        path.push('M' + (c + q) + ' ' + (r + q) + 'h1v1h-1z');
      }
    }
    return '<svg class="qr-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total + '" ' +
      'width="' + Math.round(size) + '" height="' + Math.round(size) + '" role="img" ' +
      'aria-label="' + (opt.label || 'QR 코드') + '" shape-rendering="crispEdges">' +
      '<rect width="' + total + '" height="' + total + '" fill="' + (opt.light || '#ffffff') + '"/>' +
      '<path d="' + path.join('') + '" fill="' + (opt.dark || '#0b2a4a') + '"/>' +
      '</svg>';
  }

  global.NAI_QR = { matrix: matrix, svg: svg, dataUrl: null };
})(window);
