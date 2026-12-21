/* =============================================================================
   🏗️ 블리츠 용산 특계7(off-084) · 특계8(off-085) — IM 원문 조감도 · 계획 3D 매스
   (2026-12-19)
   -----------------------------------------------------------------------------
   사용자 지시: "조감도를 만들라는게 아니라 투시도나 조감도 이미지가 있으니
   3D 화면에 구현하라고" — AI 로 새로 그리지 않고, 블리츠자산운용 투자 IM
   (2026.12) 원문에 수록된 실제 투시도·조감도를 그대로 쓰고, IM 계획 규모를
   브이월드 3D 위 반투명 매스로 올립니다.

   · 원문 이미지: deliverables/blitz-teaser-20261218 의 IM pptx(ppt/media)에서
     추출한 원본 화질 → assets/renderings/ (teukgye7-*.jpg · teukgye8-*.jpg)
       - 특계7 외관 투시도 (914×1918) · 특계7 구역도 (3121×587)
       - 특계8 듀얼타워 조감도 (1746×1326) · 특계8 입지도 (1642×1355)
   · 3D 매스: vworld3d.html 의 setMass(spec) 형식 — x=동쪽(+E), z=북쪽(+N) m,
     y=지면 위 높이(m). bands 는 각각 { poly, y0, y1, floorH, use, color }.
   · 값은 IM 원문(및 assets 시트 off-084·off-085 행)에 적힌 것만 사용:
       특계7  대지 2,018.1㎡ · 연면적 29,334㎡ · 용적률 940.82% · 건폐율 52.57%
              지하 8층~지상 20층 · 기준층 4.6m · Super Floor(16~20F) 5.5m
              로비(2F) 6.0m · 라운지(3F) 7.4m
              → 개략 높이 102.1m (1층 6.0m 가정 — IM 에 1층 층고 미기재)
       특계8  사업면적 3,068평 · 연면적 47,006평 · 용적률 958.65% · 건폐율 47.97%
              지하 9층~지상 26층 · 최고높이 133.5m · 기준층 4.5m · 로비 9.0m
              타워1 업무 20,609평(기준층 556평) · 타워2 업무 20,131평(기준층 593평)
              → 듀얼 타워 매스 (타워1·타워2) + 저층부(1~3F) 매스
   · 공개 API: window.NAI_BLITZ.get(id) · .asset(id) · .cardSection(id) ·
              .assetSection(asset) · .openViewer(id, idx) · .open3d(id)
   ========================================================================== */
(function () {
  'use strict';

  var R = 'assets/renderings/';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function toast(msg, err) {
    if (window.naiToast) { try { window.naiToast(msg, !!err); return; } catch (e) { /* noop */ } }
    if (err && window.console) { try { console.warn(msg); } catch (e2) { /* noop */ } }
  }
  /* 매스 풋프린트 — 원점(물건 좌표) 기준 로컬 미터 사각형 (x 동쪽 · z 북쪽) */
  function rectPoly(cx, cz, w, d) {
    var hw = w / 2, hd = d / 2;
    return [[cx - hw, cz - hd], [cx + hw, cz - hd], [cx + hw, cz + hd], [cx - hw, cz + hd]];
  }

  /* 🧭 지적도 필지 경계·방위각 (VWorld 연속지적도 LP_PA_CBND_BUBUN 원문 · 2025 기준) — 2026-12-20
     특계7(한강로3가 3-23) · 특계8(한강로2가 15-2) 실제 필지 폴리곤을 지면에 그리고,
     최소 외접 회전 사각형(OBB)의 장축 방위각에 맞춰 매스 풋프린트를 정북 정렬에서 −9.6° 회전합니다. */
  var PARCELS = {
  'off-084': { pnu: '1117012800100030023', jibun: '한강로3가 3-23', addr: '서울특별시 용산구 한강로3가 3-23', rot: -9.6,
    note: '필지 한강로3가 3-23(2,006㎡) OBB 장축 방위 80.4° → 정북 대비 −9.6°',
    pts: [[126.9633787,37.5331775],[126.9635168,37.5331961],[126.9636568,37.5332149],[126.9637889,37.5332326],[126.9639438,37.5332528],[126.9639965,37.5332282],[126.9640128,37.5331604],[126.9640181,37.5331353],[126.9640834,37.5328357],[126.9640960,37.5327783],[126.9640183,37.5328043],[126.9639986,37.5328117],[126.9639661,37.5328226],[126.9639404,37.5328319],[126.9638342,37.5328707],[126.9637640,37.5328984],[126.9636521,37.5329421],[126.9635586,37.5329785],[126.9634702,37.5330133],[126.9633636,37.5330548],[126.9633556,37.5330612],[126.9633340,37.5330853],[126.9633292,37.5330953],[126.9633278,37.5331055],[126.9633278,37.5331175],[126.9633294,37.5331254],[126.9633329,37.5331367],[126.9633402,37.5331504],[126.9633477,37.5331583],[126.9633598,37.5331687]] },
  'off-085': { pnu: '1117012500100150002', jibun: '한강로2가 15-2', addr: '서울특별시 용산구 한강로2가 15-2', rot: -9.6,
    note: '필지 한강로2가 15-2 OBB 장축 방위 80.4° → 정북 대비 −9.6°',
    pts: [[126.9651286,37.5339713],[126.9653370,37.5339865],[126.9656219,37.5340066],[126.9657637,37.5340176],[126.9658440,37.5340226],[126.9658630,37.5340840],[126.9658995,37.5341999],[126.9658997,37.5342006],[126.9659129,37.5342429],[126.9659210,37.5342657],[126.9659214,37.5342669],[126.9660181,37.5342450],[126.9660273,37.5342429],[126.9660784,37.5342318],[126.9661293,37.5342211],[126.9663783,37.5341689],[126.9665002,37.5341424],[126.9665061,37.5340957],[126.9665074,37.5340958],[126.9666662,37.5341063],[126.9666666,37.5341046],[126.9666808,37.5340364],[126.9666814,37.5340337],[126.9666976,37.5339582],[126.9666449,37.5338987],[126.9665923,37.5338913],[126.9663741,37.5338593],[126.9660725,37.5338211],[126.9656406,37.5337621],[126.9651061,37.5336896],[126.9649328,37.5336670],[126.9648582,37.5336575],[126.9645053,37.5336076],[126.9643965,37.5335929],[126.9642556,37.5335752],[126.9641803,37.5335647],[126.9640970,37.5337298],[126.9640770,37.5337697],[126.9640472,37.5338291],[126.9640206,37.5338922],[126.9640199,37.5338938],[126.9640971,37.5338990],[126.9641258,37.5338409],[126.9646026,37.5339007],[126.9647691,37.5339245],[126.9647724,37.5339250],[126.9647701,37.5339454],[126.9647700,37.5339467],[126.9647896,37.5339488],[126.9649171,37.5339558],[126.9649197,37.5339560],[126.9651286,37.5339713]] },
  };
  /* 필지 폴리곤(경도,위도) → 매스 원점 기준 로컬 미터 [x(동), z(북)] */
  function parcelLocal(lat0, lng0, pts) {
    var kx = 111320 * Math.max(0.2, Math.cos(lat0 * Math.PI / 180));
    return pts.map(function (p2) { return [Math.round((p2[0] - lng0) * kx * 10) / 10, Math.round((p2[1] - lat0) * 111320 * 10) / 10]; });
  }
  /* 정북 정렬 사각형 폴리곤 → rot(도) 만큼 시계방향 회전 (중심 유지) */
  function rotPoly(poly, rot) {
    if (!rot) return poly;
    var a = rot * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
    var cx = 0, cz = 0, i;
    for (i = 0; i < poly.length; i++) { cx += poly[i][0]; cz += poly[i][1]; }
    cx /= poly.length; cz /= poly.length;
    return poly.map(function (q) {
      var x = q[0] - cx, z = q[1] - cz;
      return [cx + x * c + z * sn, cz - x * sn + z * c];
    });
  }

  /* ─────────────────────────── 1. 대상 2건 데이터 ─────────────────────────── */
  var ITEMS = {
    'off-084': {
      id: 'off-084',
      name: '용산 특계7 크리에이티브 오피스',
      tag: '특계7',
      address: '서울 용산구 한강로3가 3-23 일원 (청파로 112)',
      lat: 37.5330548,
      lng: 126.9637642,
      source: '공개 자료 · 계획 스펙',
      specs: [
        ['규모', '지하 8층 ~ 지상 20층'],
        ['대지면적', '2,018.1㎡ (610.5평)'],
        ['연면적', '29,334㎡ (8,873평)'],
        ['건폐율 · 용적률', '52.57% · 940.82%'],
        ['용도', '업무시설 · 근린생활시설 · 문화시설'],
        ['층고', '기준층 4.6m · Super Floor(16~20F) 5.5m · 로비(2F) 6.0m · 라운지(3F) 7.4m'],
        ['계획 높이(개략)', '약 102m (층고 합산 기준)'],
        ['선임차 대상', '업무시설 7,776.45평'],
        ['일정', '건축허가 완료 · 2026.01 철거 착수 · 2030년 상반기 준공 예정']
      ],
      renderings: [],   /* IM 원문 조감도는 비공개 자료라 공개 화면에서 제거 (2026-12-20) */
      mass: {
        id: 'blitz-off-084', blitzId: 'off-084', blitz: true,
        name: '용산 특계7 크리에이티브 오피스',
        lat: 37.5330548, lng: 126.9637642,
        heightM: 102.1, topY: 102.1,
        aboveFloors: 20, far: 940.82, bcr: 52.57,
        gfaM2: 29334, aboveGfa: 29334, siteM2: 2018.1,
        fh: 4.6, useName: '오피스', useKey: 'office',
        real: true, exterior: 'tukgye7',
        rot: PARCELS['off-084'].rot, parcel: parcelLocal(37.5330548, 126.9637642, PARCELS['off-084'].pts),
        parcelMeta: { pnu: PARCELS['off-084'].pnu, jibun: PARCELS['off-084'].jibun, note: PARCELS['off-084'].note },
        /* 🛣️ 실제 도로 중심선(OpenStreetMap 공개 도로 데이터 · 2026-12-21) — 사이트 원점 기준 로컬 m [x동,z북]
           청파로(왕복 6차선) · 새창로(4차선)를 위성영상 도로 위에 그대로 겹칩니다. */
        streets: [
          { name: '청파로', width: 22, lanes: 6, path: [[76.6,48.8],[20.3,39.7],[8.6,37.9],[-41.4,28.8],[-69.5,24.0],[-96.6,19.1]] },
          { name: '새창로', width: 14, lanes: 4, path: [[91.6,-78.6],[76.6,-65.8],[60.3,-55.5],[44.9,-48.0],[39.8,-45.7],[29.2,-41.0],[9.0,-31.7],[-28.9,-13.5],[-48.4,-8.9],[-52.9,-4.3],[-55.2,-0.5],[-58.7,6.8],[-69.5,24.0]] }
        ],
        footW: 29.0, footD: 29.0, towerW: 28.2, towerD: 28.2,
        extras: [
          { x: 3.4, z: -12.0, w: 16.5, d: 4.6, y0: 5.5, y1: 6.7, dayCol: [70, 86, 104] }
        ],
        bands: [
          /* 1F 층고는 IM 미기재 — 2F 로비와 같은 6.0m 가정 */
          { poly: rectPoly(3.4, 4.5, 29.0, 29.0), y0: 0, y1: 6.0, floorH: 6.0, use: 'retail', color: '#38bdf8', podium: true, note: '1F (6.0m 가정)' },
          { poly: rectPoly(3.4, 4.5, 29.0, 29.0), y0: 6.0, y1: 12.0, floorH: 6.0, use: 'lobby', color: '#7dd3fc', podium: true, note: '2F 오피스 전용 로비 6.0m' },
          { poly: rectPoly(3.4, 4.5, 29.0, 29.0), y0: 12.0, y1: 19.4, floorH: 7.4, use: 'lobby', color: '#7dd3fc', podium: true, note: '3F 개방형 라운지 7.4m' },
          /* 기준층 4~15F (12개 층 × 4.6m) */
          { poly: rectPoly(3.4, 4.5, 28.2, 28.2), y0: 19.4, y1: 74.6, floorH: 4.6, use: 'office', color: '#22d3ee', podium: false, note: '기준층 4~15F 4.6m' },
          /* Super Floor 16~20F (5개 층 × 5.5m) */
          { poly: rectPoly(3.4, 4.5, 28.2, 28.2), y0: 74.6, y1: 102.1, floorH: 5.5, use: 'office', color: '#22d3ee', podium: false, cap: true, bays: 16, note: 'Super Floor 16~20F 5.5m' }
        ],
        labels: [
          { x: 0, z: 0, y: 77.5, text: 'Super Floor 16~20층 · 층고 5.5m', small: true, near: 0, far: 900 }
        ]
      }
    },

    'off-085': {
      id: 'off-085',
      name: '용산 특계8 듀얼타워 업무복합',
      tag: '특계8',
      address: '서울 용산구 한강로2가 15-2 일대 (나진상가 17·18동)',
      lat: 37.5339128,
      lng: 126.9656717,
      source: '공개 자료 · 계획 스펙',
      specs: [
        ['규모', '지하 9층 ~ 지상 26층 (최고높이 133.5m)'],
        ['사업면적', '3,068평'],
        ['연면적', '지상 29,784평 + 지하 17,221평 = 47,006평'],
        ['건폐율 · 용적률', '47.97% · 958.65%'],
        ['용도', '업무 타워1 20,609평 · 타워2 20,131평 · 상업 2,734평 · 운동 699평 · 기부채납 2,833평'],
        ['기준층', '타워1 556평 · 타워2 593평 · 층고 4.5m (최상층 5.4m · 로비 9.0m)'],
        ['일정', '2027.02 착공 · 2031.05 준공·소유권 이전 예정'],
        ['건폐율 기준 풋프린트', '약 4,866㎡ (사업면적 10,142㎡ × 47.97%)']
      ],
      renderings: [],   /* IM 원문 조감도는 비공개 자료라 공개 화면에서 제거 (2026-12-20) */
      mass: {
        id: 'blitz-off-085', blitzId: 'off-085', blitz: true,
        name: '용산 특계8 듀얼타워 업무복합',
        lat: 37.5339128, lng: 126.9656717,
        heightM: 133.5, topY: 133.5,
        aboveFloors: 26, far: 958.65, bcr: 47.97,
        gfaM2: 155393, aboveGfa: 98459, siteM2: 10142,
        fh: 4.5, useName: '오피스', useKey: 'office',
        real: true, exterior: 'tukgye8',
        rot: PARCELS['off-085'].rot, parcel: parcelLocal(37.5339128, 126.9656717, PARCELS['off-085'].pts),
        parcelMeta: { pnu: PARCELS['off-085'].pnu, jibun: PARCELS['off-085'].jibun, note: PARCELS['off-085'].note },
        /* 🛣️ 실제 도로 중심선(OpenStreetMap 공개 도로 데이터 · 2026-12-21) — 사이트 원점 기준 로컬 m [x동,z북] */
        streets: [
          { name: '청파로', width: 22, lanes: 6, path: [[77.2,-18.9],[6.2,-30.6],[-91.7,-46.7]] },
          { name: '새창로45길', width: 9, lanes: 2, path: [[87.6,49.3],[-58.3,106.1]] }
        ],
        footW: 114, footD: 42.7, towerW: 54, towerD: 36.8,
        extras: [
          { x: -31, z: -23.4, w: 34, d: 4.8, y0: 7.8, y1: 9.4, dayCol: [210, 204, 190] },
          { x: 31, z: -23.4, w: 34, d: 4.8, y0: 7.8, y1: 9.4, dayCol: [210, 204, 190] }
        ],
        bands: [
          /* 저층부(지상 1~3층) 로비 9.0m — 건폐율 47.97% 풋프린트 약 4,866㎡ (114m × 42.7m) */
          { poly: rectPoly(0, 0, 114, 42.7), y0: 0, y1: 27.0, floorH: 9.0, use: 'lobby', color: '#7dd3fc', podium: true, cap: true, bays: 27, note: '저층부 1~3F 로비·상업 (층고 9.0m)' },
          /* 타워1 — 기준층 556평 = 1,838㎡ (50m × 36.8m) */
          { poly: rectPoly(-31, 0, 50, 36.8), y0: 27.0, y1: 133.5, floorH: 4.5, use: 'office', color: '#22d3ee', podium: false, cap: true, bays: 19, note: '타워1 · 업무 20,609평' },
          /* 타워2 — 기준층 593평 = 1,961㎡ (54m × 36.3m) */
          { poly: rectPoly(31, 0, 54, 36.3), y0: 27.0, y1: 133.5, floorH: 4.5, use: 'office', color: '#22d3ee', podium: false, cap: true, bays: 24, note: '타워2 · 업무 20,131평' }
        ],
        labels: [
          { x: -31, z: 0, y: 104, text: '타워1 · 업무 20,609평', small: true, near: 0, far: 1400 },
          { x: 31, z: 0, y: 104, text: '타워2 · 업무 20,131평', small: true, near: 0, far: 1400 }
        ]
      }
    }
  };

  /* 🧭 필지 방위각에 맞춰 매스 밴드 폴리곤을 회전 (특계7·8 모두 −9.6°) */
  Object.keys(ITEMS).forEach(function (k) {
    var ms = ITEMS[k].mass;
    if (!ms || !ms.rot) return;
    ms.bands.forEach(function (b) {
      if (b && b.poly) b.poly = rotPoly(b.poly, ms.rot);
      if (b && b.podium && b.rot == null) b.rot = ms.rot;
    });
  });

  /* ─────────────────────────── 2. HTML 조각 ─────────────────────────── */

  function specRows(it, limit) {
    var list = it.specs.slice(0, limit || it.specs.length);
    return list.map(function (r) {
      return '<li><b>' + esc(r[0]) + '</b><span>' + esc(r[1]) + '</span></li>';
    }).join('');
  }

  /* 3D 카드(pilot3d.js p3-card) 안에 들어가는 섹션 */
  function cardSection(id) {
    var it = ITEMS[id];
    if (!it) return '';
    var btns = '<button type="button" class="p3-blitz-btn on" data-blitz-act="mass" data-blitz-id="' + esc(it.id) + '">🏗️ 3D 매스 맞추기</button>';

    return '' +
      '<section class="p3-sec p3-blitz" data-blitz-card="' + esc(it.id) + '">' +
        '<h4>🏗️ 계획 3D 매스</h4>' +
        '<ul class="p3-blitz-specs">' + specRows(it, 5) + '</ul>' +
        '<div class="p3-blitz-btns">' + btns + '</div>' +
        '<p class="p3-note">3D 매스는 공개된 층수·건폐율·용적률·층고를 반영한 개략 형상입니다(인허가·실시설계 도면 아님). 외관·시간대 태양·야간 조명은 참고 투시도를 바탕으로 한 딜브릿지 개략 재현입니다.</p>' +
      '</section>';
  }

  /* 물건 상세 패널(app.js renderDetail) 안에 들어가는 섹션 */
  function assetSection(a) {
    if (!a || !ITEMS[a.id]) return '';
    var it = ITEMS[a.id];
    var btns = '<button type="button" class="blz-btn primary" data-blitz-act="mass" data-blitz-id="' + esc(it.id) + '" title="3D 로 이동해 이 물건의 계획 매스를 띄웁니다">🏗️ 3D 매스로 보기</button>';
    return '' +
      '<section class="detail-section blz-sec" data-blitz-panel="' + esc(it.id) + '">' +
        '<h4>🏗️ 계획 3D 매스</h4>' +
        '<table class="facts blz-facts">' +
          it.specs.map(function (r) { return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('') +
        '</table>' +
        '<div class="blz-btns">' + btns + '</div>' +
        '<p class="blz-note">3D 매스는 공개된 층수·건폐율·용적률·층고를 반영한 개략 형상입니다(인허가·실시설계 도면 아님). 외관·시간대 태양·야간 조명은 참고 투시도를 바탕으로 한 딜브릿지 개략 재현입니다.</p>' +
      '</section>';
  }

  /* ─────────────────────────── 3. 이미지 크게 보기(뷰어) ─────────────────────────── */
  var viewerEl = null;
  var vState = { id: null, idx: 0 };

  function ensureViewer() {
    if (viewerEl) return viewerEl;
    var el = document.createElement('div');
    el.id = 'blitzViewer';
    el.className = 'blz-viewer hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '이미지 크게 보기');
    el.innerHTML = '' +
      '<div class="blz-v-head">' +
        '<div class="blz-v-title"><b></b><span class="blz-v-cap"></span></div>' +
        '<button type="button" class="blz-v-x" data-blitz-act="close" aria-label="닫기">×</button>' +
      '</div>' +
      '<button type="button" class="blz-v-nav prev" data-blitz-act="prev" aria-label="이전 이미지">‹</button>' +
      '<div class="blz-v-stage"><img alt=""></div>' +
      '<button type="button" class="blz-v-nav next" data-blitz-act="next" aria-label="다음 이미지">›</button>' +
      '<div class="blz-v-foot">' +
        '<div class="blz-v-thumbs"></div>' +
        '<p class="blz-v-note"></p>' +
      '</div>';
    document.body.appendChild(el);
    viewerEl = el;
    return el;
  }

  function renderViewer() {
    if (!viewerEl) return;
    var it = ITEMS[vState.id];
    if (!it || !it.renderings || !it.renderings.length) return;
    var r = it.renderings[vState.idx] || it.renderings[0];
    var img = viewerEl.querySelector('.blz-v-stage img');
    img.src = r.src;
    img.alt = r.title + ' — ' + r.cap;
    viewerEl.querySelector('.blz-v-title b').textContent = it.name + ' · ' + r.title;
    viewerEl.querySelector('.blz-v-cap').textContent = r.cap;
    viewerEl.querySelector('.blz-v-note').textContent = it.source;
    var th = viewerEl.querySelector('.blz-v-thumbs');
    th.innerHTML = it.renderings.map(function (x, i) {
      return '<button type="button" class="blz-v-thumb' + (i === vState.idx ? ' on' : '') + '" data-blitz-act="pick" data-blitz-idx="' + i + '">' +
        '<img src="' + esc(x.src) + '" alt="' + esc(x.title) + '" loading="lazy"><span>' + esc(x.title) + '</span></button>';
    }).join('');
    var multi = it.renderings.length > 1;
    var pv = viewerEl.querySelector('.blz-v-nav.prev');
    var nx = viewerEl.querySelector('.blz-v-nav.next');
    if (pv) pv.style.display = multi ? '' : 'none';
    if (nx) nx.style.display = multi ? '' : 'none';
  }

  function openViewer(id, idx) {
    var it = ITEMS[id];
    if (!it || !it.renderings || !it.renderings.length) return;   /* IM 원문 이미지 없음 — 공개 화면 미노출 (2026-12-20) */
    var el = ensureViewer();
    var n = it.renderings.length;
    vState.id = id;
    vState.idx = Math.max(0, Math.min(n - 1, Number(idx) || 0));
    renderViewer();
    el.classList.remove('hidden');
    try { document.body.classList.add('blz-viewer-open'); } catch (e) { /* noop */ }
  }

  function closeViewer() {
    if (!viewerEl) return;
    viewerEl.classList.add('hidden');
    try { document.body.classList.remove('blz-viewer-open'); } catch (e) { /* noop */ }
  }

  function stepViewer(d) {
    var it = ITEMS[vState.id];
    if (!it) return;
    var n = it.renderings.length;
    if (n < 2) return;
    vState.idx = (vState.idx + d + n) % n;
    renderViewer();
  }

  /* ─────────────────────────── 4. 3D 매스 열기 ─────────────────────────── */
  function open3d(id) {
    var it = ITEMS[id];
    if (!it) return;
    if (!window.NAI_PILOT3D || typeof window.NAI_PILOT3D.openMass !== 'function') {
      toast('3D 시범 모드를 찾지 못했습니다 — 새로고침 후 다시 시도해 주세요.', true);
      return;
    }
    var body = document.querySelector('.app-body');
    if (body && body.classList.contains('hidden') && typeof window.naiShowView === 'function') {
      try { window.naiShowView('map'); } catch (e0) { /* noop */ }
    }
    var wasOpen = false;
    try { wasOpen = !!(window.NAI_PILOT3D.isOpen && window.NAI_PILOT3D.isOpen()); } catch (e1) { wasOpen = false; }
    try {
      window.NAI_PILOT3D.openMass(it.mass);
      if (wasOpen && typeof window.NAI_PILOT3D.openCardForAsset === 'function') {
        try { window.NAI_PILOT3D.openCardForAsset(id); } catch (e2) { /* noop */ }
      }
    } catch (e3) {
      toast('3D 매스를 띄우지 못했습니다: ' + String((e3 && e3.message) || e3), true);
    }
  }

  /* ─────────────────────────── 5. 이벤트 ─────────────────────────── */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest('[data-blitz-act]');
    if (b) {
      var act = b.getAttribute('data-blitz-act');
      var id = b.getAttribute('data-blitz-id') || vState.id;
      var idx = b.getAttribute('data-blitz-idx');
      if (act === 'view') { e.preventDefault(); openViewer(id, idx); return; }
      if (act === 'close') { e.preventDefault(); closeViewer(); return; }
      if (act === 'prev') { e.preventDefault(); stepViewer(-1); return; }
      if (act === 'next') { e.preventDefault(); stepViewer(1); return; }
      if (act === 'pick') { e.preventDefault(); vState.idx = Number(idx) || 0; renderViewer(); return; }
      if (act === 'mass') { e.preventDefault(); e.stopPropagation(); open3d(id); return; }
    }
    /* 뷰어 바깥(어두운 배경) 클릭 → 닫기 */
    if (viewerEl && !viewerEl.classList.contains('hidden') && t === viewerEl) closeViewer();
  });

  document.addEventListener('keydown', function (e) {
    if (!viewerEl || viewerEl.classList.contains('hidden')) return;
    /* 캡처 단계에서 처리 — 뷰어가 열려 있을 때 ESC 가 상세 패널·3D 카드까지 닫지 않게 막습니다 */
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeViewer(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); stepViewer(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); stepViewer(1); }
  }, true);

  /* ─────────────────────────── 6. 공개 API ─────────────────────────── */
  window.NAI_BLITZ = {
    get: function (id) { return ITEMS[id] || null; },
    ids: Object.keys(ITEMS),
    /* 3D 카드(pilot3d)에서 그룹에 물건이 없을 때 쓰는 최소 물건 객체 */
    asset: function (id) {
      var it = ITEMS[id];
      if (!it) return null;
      return {
        id: it.id, name: it.name, sector: 'office', sub_type: '개발 인허가',
        address: it.address, region: '서울', status_group: '거래진행중', scale_info: '',
        lat: it.lat, lng: it.lng
      };
    },
    cardSection: cardSection,
    assetSection: assetSection,
    openViewer: openViewer,
    closeViewer: closeViewer,
    open3d: open3d
  };
})();
