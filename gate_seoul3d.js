/* =========================================================================
   딜브릿지 접속 게이트 — 배경 3D 서울 스카이라인 와이어프레임 (2026-12-29)
   -------------------------------------------------------------------------
   · 외부 3D 라이브러리 없이 Canvas 2D + 자체 원근 투영(미니 3D).
   · 랜드마크 실루엣: 롯데월드타워형 초고층(오른쪽) · 남산 N서울타워형(능선+전망대+안테나)
     · 여의도 63빌딩(금색)/IFC 3개동 · 파크원 2개동 · 강남·광화문 고층 빌딩군 + 원근 도시 그리드.
   · 얇은 흰/금 와이어프레임 + 미세한 붉은 항공등(비콘 점).
   · 저속 좌우 스웨이(약 39초 주기) + 마우스 미세 패럴랙스.
   · prefers-reduced-motion: 정지 프레임 1장만 그림.  게이트가 보일 때만 렌더.
   ========================================================================= */
(function () {
  'use strict';
  var canvas = document.getElementById('gateSeoul');
  var gate = document.getElementById('gate');
  if (!canvas || !gate || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');

  /* ── 카메라(원점) · 도시 회전축 · 지평선 ── */
  var PIVOT_Z = 1150;   // 회전축 z (도시 중심)
  var CAM_H = 80;       // 카메라 높이(m)
  var HORIZON = 0.585;  // 화면 높이 대비 지평선 비율

  var S = { W: 0, H: 0, dpr: 1, cx: 0, hy: 0, F: 0 };
  var cosA = 1, sinA = 0, hyShift = 0;
  var curX = 0, curY = 0, tgtX = 0, tgtY = 0;
  var reduced = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || false;

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* ── 건물 목록 ── */
  var B = [];
  function add(x, z, w, d, h, o) {
    o = o || {};
    B.push({ kind: 'box', x: x, z: z, w: w, d: d, h: h, tone: o.tone || 0, rings: o.rings || 0, far: o.far || 0 });
  }

  /* 여의도 — 63빌딩(금색)·IFC 3개동·주변 (왼쪽 앞) */
  add(-356, 900, 62, 28, 249, { tone: 1, rings: 5 });
  add(-430, 948, 44, 40, 112, { rings: 2 });
  add(-486, 1014, 40, 36, 92);
  add(-330, 1040, 30, 30, 282, { tone: 1, rings: 5 });
  add(-288, 1070, 30, 30, 262, { rings: 5 });
  add(-246, 1100, 30, 30, 240, { rings: 4 });
  add(-398, 1096, 40, 36, 128, { rings: 2 });
  add(-238, 1136, 40, 36, 112, { rings: 2 });
  add(-140, 1190, 46, 40, 96);
  /* 왼쪽 전경 슬림 타워 · 낮은 블록 */
  add(-175, 720, 34, 34, 286, { rings: 5 });
  add(-350, 760, 36, 34, 84);
  add(-430, 820, 36, 36, 94);
  /* 광화문·도심 고층군 (왼쪽 뒤) */
  add(-470, 1470, 46, 42, 172, { rings: 3 });
  add(-405, 1510, 40, 40, 148, { rings: 3 });
  add(-345, 1550, 44, 40, 126, { rings: 2 });
  add(-290, 1490, 38, 36, 158, { rings: 3 });
  add(-565, 1560, 48, 44, 118);
  add(-640, 1500, 42, 38, 92);
  add(-520, 1610, 40, 38, 102);
  add(-700, 1420, 44, 40, 112);
  add(-780, 1350, 44, 40, 128, { rings: 2 });
  add(-610, 1260, 38, 36, 104);
  add(-690, 1180, 40, 38, 88);

  /* 파크원 2개동 + 강남 고층군 (오른쪽 앞) */
  add(215, 980, 42, 40, 333, { tone: 1, rings: 6 });
  add(262, 1000, 42, 40, 318, { rings: 6 });
  add(330, 1080, 40, 40, 228, { rings: 4 });
  add(385, 1150, 42, 40, 205, { rings: 4 });
  add(450, 1220, 44, 42, 185, { rings: 3 });
  add(300, 1180, 34, 34, 150, { rings: 3 });
  add(520, 1080, 40, 38, 128, { rings: 2 });
  add(610, 1150, 42, 40, 104);
  add(700, 1240, 44, 40, 96);
  /* 잠실 주변 · 강남 뒤 */
  add(610, 1400, 40, 38, 108);
  add(480, 1500, 44, 40, 122, { rings: 2 });
  add(360, 1560, 42, 38, 138, { rings: 2 });
  add(260, 1620, 38, 36, 120);
  add(560, 1660, 42, 40, 120);
  add(650, 1560, 40, 38, 96);
  add(430, 1640, 44, 40, 132, { rings: 2 });
  /* 중앙 뒤 클러스터 (카드 뒤 — 스웨이 시 가장자리로 드러남) */
  add(60, 1480, 44, 40, 220, { rings: 4 });
  add(120, 1560, 40, 38, 196, { rings: 3 });
  add(-30, 1600, 44, 40, 178, { rings: 3 });
  add(0, 1380, 40, 36, 150);
  add(180, 1500, 40, 38, 168, { rings: 3 });

  /* 특수 랜드마크 */
  B.push({ kind: 'lotte', x: 560, z: 1280, h: 556, tone: 1 });   // 롯데월드타워형
  B.push({ kind: 'nst', x: -520, z: 1750, h: 520, tone: 0 });     // 남산 N서울타워형

  /* 먼 배경 도시 (시드 고정 — 매번 같은 서울) */
  (function () {
    var rnd = mulberry32(20261229);
    var rows = [1900, 2160, 2440, 2740, 3060];
    for (var r = 0; r < rows.length; r++) {
      var z = rows[r];
      var x = -1700 + rnd() * 60;
      while (x < 1700) {
        var w = 42 + rnd() * 46, d = 36 + rnd() * 20;
        var h = 48 + rnd() * (70 + r * 10);
        add(x + w / 2, z + (rnd() - 0.5) * 30, w, d, h, { far: 1 });
        x += w + 40 + rnd() * 120;
      }
    }
  })();

  /* 먼 것부터 그리도록 정렬 */
  B.sort(function (a, b) { return b.z - a.z; });

  /* 붉은 항공등(비콘) — [x, y, z, 위상] */
  var BEACONS = [
    [560, 556, 1280, 0.0],   // 롯데월드타워 첨탑
    [560, 430, 1280, 1.9],
    [-520, 520, 1750, 1.4],  // N서울타워 안테나
    [-520, 470, 1750, 3.0],
    [215, 335, 980, 0.7],    // 파크원
    [262, 320, 1000, 2.3],
    [-356, 251, 900, 3.4],   // 63빌딩
    [-330, 284, 1040, 1.1],  // IFC
    [330, 230, 1080, 0.4],   // 강남
    [-175, 288, 720, 2.6],   // 왼쪽 전경 타워
    [450, 187, 1220, 3.7],
    [385, 207, 1150, 4.5]
  ];

  /* ── 크기·변환 ── */
  function resize() {
    var w = window.innerWidth || document.documentElement.clientWidth || 1440;
    var h = window.innerHeight || document.documentElement.clientHeight || 900;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === S.W && h === S.H && dpr === S.dpr) return false;
    S.W = w; S.H = h; S.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    S.cx = w / 2;
    S.hy = h * HORIZON;
    S.F = Math.max(w * 0.86, 700);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }

  /* 원근 투영: 월드(x,y,z) → 화면 [sx, sy, scale, zc] */
  function proj(x, y, z) {
    var dz = z - PIVOT_Z;
    var rx = x * cosA + dz * sinA;
    var rz = -x * sinA + dz * cosA + PIVOT_Z;
    if (rz < 70) return null;
    var s = S.F / rz;
    return [S.cx + rx * s, S.hy + hyShift - (y - CAM_H) * s, s, rz];
  }

  /* 거리 안개: 가까우면 1, 멀수록 옅게 */
  function fog(z) {
    var f = 1.12 - (z - 300) / 2900;
    return f < 0.14 ? 0.14 : (f > 1 ? 1 : f);
  }

  /* ── 지면 원근 그리드 + 지평선 금빛 라인 ── */
  function drawGround() {
    var z, p1, p2, a;
    ctx.lineWidth = 1;
    for (z = 480; z <= 3200; z += 180) {
      p1 = proj(-2200, 0, z); p2 = proj(2200, 0, z);
      if (!p1 || !p2) continue;
      a = 0.016 + 0.052 * fog(z);
      ctx.strokeStyle = 'rgba(168,186,214,' + a.toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
    }
    for (var x = -2200; x <= 2200; x += 180) {
      p1 = proj(x, 0, 480); p2 = proj(x, 0, 3200);
      if (!p1 || !p2) continue;
      a = 0.016 + 0.052 * fog(900);
      ctx.strokeStyle = 'rgba(168,186,214,' + a.toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
    }
    /* 지평선 발광 */
    var g = ctx.createLinearGradient(0, 0, S.W, 0);
    g.addColorStop(0, 'rgba(212,175,55,0)');
    g.addColorStop(0.26, 'rgba(212,175,55,.10)');
    g.addColorStop(0.5, 'rgba(232,201,107,.26)');
    g.addColorStop(0.74, 'rgba(212,175,55,.10)');
    g.addColorStop(1, 'rgba(212,175,55,0)');
    ctx.strokeStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, S.hy + hyShift);
    ctx.lineTo(S.W, S.hy + hyShift);
    ctx.stroke();
  }

  /* ── 직육면체 와이어프레임 ── */
  function drawBox(b) {
    var x0 = b.x - b.w / 2, x1 = b.x + b.w / 2;
    var z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, h = b.h;
    var p0 = proj(x0, 0, z0), p1 = proj(x1, 0, z0), p2 = proj(x1, 0, z1), p3 = proj(x0, 0, z1);
    var t0 = proj(x0, h, z0), t1 = proj(x1, h, z0), t2 = proj(x1, h, z1), t3 = proj(x0, h, z1);
    if (!p0 || !p1 || !p2 || !p3 || !t0 || !t1 || !t2 || !t3) return;
    var f = fog(b.z), gold = b.tone === 1;
    var a = gold ? (0.28 + 0.44 * f) : (0.09 + 0.21 * f);
    if (b.far) a *= 0.74;
    var rgb = gold ? '226,196,112' : '224,232,244';
    ctx.lineWidth = gold ? 1.15 : 1;
    ctx.strokeStyle = 'rgba(' + rgb + ',' + a.toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]); ctx.lineTo(t0[0], t0[1]);
    ctx.moveTo(p1[0], p1[1]); ctx.lineTo(t1[0], t1[1]);
    ctx.moveTo(p2[0], p2[1]); ctx.lineTo(t2[0], t2[1]);
    ctx.moveTo(p3[0], p3[1]); ctx.lineTo(t3[0], t3[1]);
    ctx.moveTo(t0[0], t0[1]); ctx.lineTo(t1[0], t1[1]); ctx.lineTo(t2[0], t2[1]); ctx.lineTo(t3[0], t3[1]); ctx.closePath();
    ctx.stroke();

    /* 바닥 링 — 가까운 건물만 (먼 배경 도시는 생략해 하단을 깔끔하게) */
    if (!b.far) {
      ctx.strokeStyle = 'rgba(' + rgb + ',' + (a * 0.5).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.closePath();
      ctx.stroke();
    }

    /* 층 링 — 높은 건물만 */
    if (b.rings > 1) {
      ctx.beginPath();
      var drew = false;
      for (var i = 1; i < b.rings; i++) {
        var y = h * i / b.rings;
        var q0 = proj(x0, y, z0), q1 = proj(x1, y, z0), q2 = proj(x1, y, z1), q3 = proj(x0, y, z1);
        if (!q0 || !q1 || !q2 || !q3) continue;
        ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.lineTo(q3[0], q3[1]); ctx.closePath();
        drew = true;
      }
      if (drew) {
        ctx.strokeStyle = 'rgba(' + rgb + ',' + (a * 0.42).toFixed(3) + ')';
        ctx.stroke();
      }
    }
  }

  /* ── 롯데월드타워형 — 체감하며 좁아지는 초고층 + 첨탑 ── */
  var LOTTE_FR = [0, 0.14, 0.30, 0.46, 0.62, 0.78, 0.92, 1];
  var LOTTE_WF = [1, 0.95, 0.86, 0.74, 0.60, 0.46, 0.33, 0.24];
  function drawLotte(b) {
    var rings = [], i, c;
    for (i = 0; i < LOTTE_FR.length; i++) {
      var y = 500 * LOTTE_FR[i], hw = 32 * LOTTE_WF[i], hd = 24 * LOTTE_WF[i];
      var q = [proj(b.x - hw, y, b.z - hd), proj(b.x + hw, y, b.z - hd), proj(b.x + hw, y, b.z + hd), proj(b.x - hw, y, b.z + hd)];
      for (c = 0; c < 4; c++) if (!q[c]) return;
      rings.push(q);
    }
    var f = fog(b.z);
    ctx.lineWidth = 1.15;
    ctx.strokeStyle = 'rgba(228,197,120,' + (0.28 + 0.42 * f).toFixed(3) + ')';
    ctx.beginPath();
    for (i = 0; i < rings.length - 1; i++) {
      for (c = 0; c < 4; c++) {
        ctx.moveTo(rings[i][c][0], rings[i][c][1]);
        ctx.lineTo(rings[i + 1][c][0], rings[i + 1][c][1]);
      }
    }
    for (i = 0; i < rings.length; i++) {
      var r = rings[i];
      ctx.moveTo(r[0][0], r[0][1]); ctx.lineTo(r[1][0], r[1][1]);
      ctx.lineTo(r[2][0], r[2][1]); ctx.lineTo(r[3][0], r[3][1]); ctx.closePath();
    }
    var top = proj(b.x, 500, b.z), tip = proj(b.x, 556, b.z);
    if (top && tip) { ctx.moveTo(top[0], top[1]); ctx.lineTo(tip[0], tip[1]); }
    ctx.stroke();
    /* 꼭대기 링 — 밝게 */
    var rt = rings[rings.length - 1];
    ctx.strokeStyle = 'rgba(247,227,181,' + (0.32 + 0.44 * f).toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(rt[0][0], rt[0][1]); ctx.lineTo(rt[1][0], rt[1][1]);
    ctx.lineTo(rt[2][0], rt[2][1]); ctx.lineTo(rt[3][0], rt[3][1]); ctx.closePath();
    ctx.stroke();
  }

  /* ── 남산 N서울타워형 — 능선 + 전망대 + 안테나 ── */
  var NAMSAN_PROF = [-300, 0, -250, 72, -205, 148, -160, 200, -118, 176, -78, 212, -42, 238, 0, 248, 36, 224, 80, 168, 128, 118, 176, 60, 228, 0];
  function strokeRidge(cx, cz, prof, sx, sy, alpha) {
    ctx.strokeStyle = 'rgba(224,232,244,' + alpha.toFixed(3) + ')';
    ctx.lineWidth = 1;
    ctx.beginPath();
    var started = false;
    for (var i = 0; i < prof.length; i += 2) {
      var p = proj(cx + prof[i] * sx, prof[i + 1] * sy, cz);
      if (!p) continue;
      if (!started) { ctx.moveTo(p[0], p[1]); started = true; } else ctx.lineTo(p[0], p[1]);
    }
    ctx.stroke();
  }
  function drawNamsan(b) {
    var CX = b.x, CZ = b.z, f = fog(CZ), i;
    strokeRidge(CX, CZ + 64, NAMSAN_PROF, 0.94, 0.88, 0.06 + 0.10 * f);
    strokeRidge(CX, CZ, NAMSAN_PROF, 1, 1, 0.10 + 0.16 * f);
    /* 뒤 능선 → 앞 능선 메쉬 연결 */
    ctx.strokeStyle = 'rgba(224,232,244,' + (0.045 + 0.07 * f).toFixed(3) + ')';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (i = 0; i < NAMSAN_PROF.length; i += 4) {
      var a1 = proj(CX + NAMSAN_PROF[i] * 0.94, NAMSAN_PROF[i + 1] * 0.88, CZ + 64);
      var a2 = proj(CX + NAMSAN_PROF[i], NAMSAN_PROF[i + 1], CZ);
      if (a1 && a2) { ctx.moveTo(a1[0], a1[1]); ctx.lineTo(a2[0], a2[1]); }
    }
    ctx.stroke();
    /* 타워: [높이, 반폭] — 기둥 → 전망대(24m) → 상부 기둥 → 안테나 */
    var rings = [[248, 11], [302, 8], [352, 6.5], [384, 6], [388, 24], [402, 24], [406, 7], [446, 5], [452, 2]];
    ctx.strokeStyle = 'rgba(232,238,247,' + (0.16 + 0.24 * f).toFixed(3) + ')';
    ctx.lineWidth = 1;
    ctx.beginPath();
    var prevL = null, prevR = null;
    for (i = 0; i < rings.length; i++) {
      var L = proj(CX - rings[i][1], rings[i][0], CZ), R = proj(CX + rings[i][1], rings[i][0], CZ);
      if (!L || !R) continue;
      if (prevL && prevR) {
        ctx.moveTo(prevL[0], prevL[1]); ctx.lineTo(L[0], L[1]);
        ctx.moveTo(prevR[0], prevR[1]); ctx.lineTo(R[0], R[1]);
      }
      ctx.moveTo(L[0], L[1]); ctx.lineTo(R[0], R[1]);
      prevL = L; prevR = R;
    }
    var aTop = proj(CX, 520, CZ), aBase = proj(CX, 452, CZ);
    if (aTop && aBase) { ctx.moveTo(aBase[0], aBase[1]); ctx.lineTo(aTop[0], aTop[1]); }
    ctx.stroke();
  }

  /* ── 붉은 항공등(비콘) — 미세한 펄스 ── */
  function drawBeacons(t) {
    for (var i = 0; i < BEACONS.length; i++) {
      var b = BEACONS[i];
      var p = proj(b[0], b[1], b[2]);
      if (!p) continue;
      var pulse = 0.22 + 0.78 * Math.pow(Math.max(0, Math.sin(t * 0.00155 + b[3])), 6);
      ctx.save();
      ctx.fillStyle = 'rgba(232,54,54,' + (0.35 + 0.6 * pulse).toFixed(3) + ')';
      ctx.shadowColor = 'rgba(224,49,49,.95)';
      ctx.shadowBlur = 10 + 14 * pulse;
      ctx.beginPath();
      ctx.arc(p[0], p[1], 1.5 + 1.1 * pulse, 0, 6.2832);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ── 한 프레임 ── */
  function draw(t) {
    resize();
    t = t || 0;

    /* 마우스 패럴랙스 완만하게 따라감 */
    if (!reduced) {
      curX += (tgtX - curX) * 0.045;
      curY += (tgtY - curY) * 0.045;
    }
    /* 저속 좌우 스웨이 (약 39초 주기) + 마우스 미세 회전 */
    var sway = reduced ? 0.045 : Math.sin(t * 0.00016) * 0.085;
    var yaw = sway + curX * 0.045;
    hyShift = curY * 10;
    cosA = Math.cos(yaw); sinA = Math.sin(yaw);

    ctx.clearRect(0, 0, S.W, S.H);
    drawGround();
    for (var i = 0; i < B.length; i++) {
      var b = B[i];
      if (b.kind === 'lotte') drawLotte(b);
      else if (b.kind === 'nst') drawNamsan(b);
      else drawBox(b);
    }
    drawBeacons(t);
  }

  /* ── 렌더 제어: 게이트가 보일 때만 ── */
  var running = false, rafId = 0;
  function isVisible() { return !gate.classList.contains('hidden'); }
  function frame(ts) {
    rafId = 0;
    if (!isVisible()) { running = false; return; }
    draw(ts);
    if (!reduced) rafId = requestAnimationFrame(frame);
  }
  function start() {
    if (running || !isVisible()) return;
    running = true;
    if (reduced) draw(0);
    else rafId = requestAnimationFrame(frame);
  }
  function stop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0; running = false;
  }

  if (window.MutationObserver) {
    new MutationObserver(function () {
      if (isVisible()) start(); else stop();
    }).observe(gate, { attributes: true, attributeFilter: ['class'] });
  }
  window.addEventListener('resize', function () {
    if (resize() && reduced && isVisible()) draw(0);
  });
  window.addEventListener('pointermove', function (e) {
    if (reduced) return;
    var w = S.W || window.innerWidth, h = S.H || window.innerHeight;
    tgtX = ((e.clientX || 0) / w - 0.5) * 2;
    tgtY = ((e.clientY || 0) / h - 0.5) * 2;
  }, { passive: true });

  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    var onChange = function (e) { reduced = e.matches; stop(); if (isVisible()) start(); };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  resize();
  start();
})();
