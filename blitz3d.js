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

  /* ─────────────────────────── 1. 대상 2건 데이터 ─────────────────────────── */
  var ITEMS = {
    'off-084': {
      id: 'off-084',
      name: '용산 특계7 크리에이티브 오피스',
      tag: '특계7',
      address: '서울 용산구 한강로3가 3-23 일원 (청파로 112)',
      lat: 37.5330548,
      lng: 126.9637642,
      source: '블리츠자산운용 선임차 제안서(2026.11) · NAI 투자 IM(2026.12)',
      specs: [
        ['규모', '지하 8층 ~ 지상 20층'],
        ['대지면적', '2,018.1㎡ (610.5평) — IM p.5 (p.4 요약표 1,993㎡·603평)'],
        ['연면적', '29,334㎡ (8,873평)'],
        ['건폐율 · 용적률', '52.57% · 940.82%'],
        ['용도', '업무시설 · 근린생활시설 · 문화시설'],
        ['층고', '기준층 4.6m · Super Floor(16~20F) 5.5m · 로비(2F) 6.0m · 라운지(3F) 7.4m'],
        ['계획 높이(개략)', '약 102m — IM 층고 합산(1층 6.0m 가정, IM 1층 층고 미기재)'],
        ['선임차 대상', '업무시설 7,776.45평'],
        ['일정', '건축허가 완료 · 2026.01 철거 착수 · 2030년 상반기 준공 예정']
      ],
      renderings: [
        { src: R + 'teukgye7-perspective.jpg', w: 914, h: 1918,
          title: '특계7 외관 투시도', cap: 'IM 원문 조감도 · 블리츠자산운용 선임차 제안서(2026.11) 수록' },
        { src: R + 'teukgye7-district-map.jpg', w: 3121, h: 587,
          title: '특계7 구역도', cap: '대상지(특계7) · 특계8·특계10 등 인접 구역 포함 (IM 원문)' }
      ],
      mass: {
        id: 'blitz-off-084', blitzId: 'off-084', blitz: true,
        name: '용산 특계7 크리에이티브 오피스',
        lat: 37.5330548, lng: 126.9637642,
        heightM: 102.1, topY: 102.1,
        aboveFloors: 20, far: 940.82, bcr: 52.57,
        gfaM2: 29334, aboveGfa: 29334, siteM2: 2018.1,
        fh: 4.6, useName: '오피스', useKey: 'office',
        footW: 32.6, footD: 32.6, towerW: 31.7, towerD: 31.7,
        bands: [
          /* 1F 층고는 IM 미기재 — 2F 로비와 같은 6.0m 가정 */
          { poly: rectPoly(0, 0, 32.6, 32.6), y0: 0, y1: 6.0, floorH: 6.0, use: 'retail', color: '#38bdf8', podium: true, note: '1F (6.0m 가정)' },
          { poly: rectPoly(0, 0, 32.6, 32.6), y0: 6.0, y1: 12.0, floorH: 6.0, use: 'lobby', color: '#7dd3fc', podium: true, note: '2F 오피스 전용 로비 6.0m' },
          { poly: rectPoly(0, 0, 32.6, 32.6), y0: 12.0, y1: 19.4, floorH: 7.4, use: 'lobby', color: '#7dd3fc', podium: true, note: '3F 개방형 라운지 7.4m' },
          /* 기준층 4~15F (12개 층 × 4.6m) */
          { poly: rectPoly(0, 0, 31.7, 31.7), y0: 19.4, y1: 74.6, floorH: 4.6, use: 'office', color: '#22d3ee', podium: false, note: '기준층 4~15F 4.6m' },
          /* Super Floor 16~20F (5개 층 × 5.5m) */
          { poly: rectPoly(0, 0, 31.7, 31.7), y0: 74.6, y1: 102.1, floorH: 5.5, use: 'office', color: '#22d3ee', podium: false, note: 'Super Floor 16~20F 5.5m' }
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
      source: '블리츠자산운용 Teaser Memorandum(2026.12) · NAI 투자 IM(2026.12)',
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
      renderings: [
        { src: R + 'teukgye8-perspective.jpg', w: 1746, h: 1326,
          title: '특계8 듀얼타워 조감도', cap: 'IM 원문 조감도 · 블리츠자산운용 Teaser Memorandum(2026.12) 수록' },
        { src: R + 'teukgye8-location-map.jpg', w: 1642, h: 1355,
          title: '특계8 입지도', cap: '용산역 도보 4분(약 300m) · 3개 역·5개 노선 (IM 원문)' }
      ],
      mass: {
        id: 'blitz-off-085', blitzId: 'off-085', blitz: true,
        name: '용산 특계8 듀얼타워 업무복합',
        lat: 37.5339128, lng: 126.9656717,
        heightM: 133.5, topY: 133.5,
        aboveFloors: 26, far: 958.65, bcr: 47.97,
        gfaM2: 155393, aboveGfa: 98459, siteM2: 10142,
        fh: 4.5, useName: '오피스', useKey: 'office',
        footW: 114, footD: 42.7, towerW: 54, towerD: 36.8,
        bands: [
          /* 저층부(지상 1~3층) 로비 9.0m — 건폐율 47.97% 풋프린트 약 4,866㎡ (114m × 42.7m) */
          { poly: rectPoly(0, 0, 114, 42.7), y0: 0, y1: 27.0, floorH: 9.0, use: 'lobby', color: '#7dd3fc', podium: true, note: '저층부 1~3F 로비·상업 (층고 9.0m)' },
          /* 타워1 — 기준층 556평 = 1,838㎡ (50m × 36.8m) */
          { poly: rectPoly(-31, 0, 50, 36.8), y0: 27.0, y1: 133.5, floorH: 4.5, use: 'office', color: '#22d3ee', podium: false, note: '타워1 · 업무 20,609평' },
          /* 타워2 — 기준층 593평 = 1,961㎡ (54m × 36.3m) */
          { poly: rectPoly(31, 0, 54, 36.3), y0: 27.0, y1: 133.5, floorH: 4.5, use: 'office', color: '#22d3ee', podium: false, note: '타워2 · 업무 20,131평' }
        ],
        labels: [
          { x: -31, z: 0, y: 104, text: '타워1 · 업무 20,609평', small: true, near: 0, far: 1400 },
          { x: 31, z: 0, y: 104, text: '타워2 · 업무 20,131평', small: true, near: 0, far: 1400 }
        ]
      }
    }
  };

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
    var r0 = it.renderings[0];
    var btns = '<button type="button" class="p3-blitz-btn" data-blitz-act="view" data-blitz-id="' + esc(it.id) + '" data-blitz-idx="0">🖼 조감도 크게 보기</button>';
    if (it.renderings[1]) {
      btns += '<button type="button" class="p3-blitz-btn" data-blitz-act="view" data-blitz-id="' + esc(it.id) + '" data-blitz-idx="1">🗺 ' + esc(it.renderings[1].title) + '</button>';
    }
    btns += '<button type="button" class="p3-blitz-btn on" data-blitz-act="mass" data-blitz-id="' + esc(it.id) + '">🏗️ 3D 매스 맞추기</button>';

    return '' +
      '<section class="p3-sec p3-blitz" data-blitz-card="' + esc(it.id) + '">' +
        '<h4>🏗️ 계획 3D 매스 · IM 조감도 <span class="p3-badge">IM 원문</span></h4>' +
        '<button type="button" class="p3-blitz-cover" data-blitz-act="view" data-blitz-id="' + esc(it.id) + '" data-blitz-idx="0" aria-label="' + esc(r0.title) + ' 크게 보기">' +
          '<img src="' + esc(r0.src) + '" alt="' + esc(r0.title) + ' — ' + esc(r0.cap) + '" loading="lazy">' +
          '<span class="p3-blitz-zoom">🔍 크게 보기</span>' +
        '</button>' +
        '<p class="p3-blitz-cap">' + esc(r0.cap) + '</p>' +
        '<ul class="p3-blitz-specs">' + specRows(it, 5) + '</ul>' +
        '<div class="p3-blitz-btns">' + btns + '</div>' +
        '<p class="p3-note">3D 매스는 IM의 층수·건폐율·용적률·층고를 반영한 개략 형상입니다(인허가·실시설계 도면 아님).</p>' +
      '</section>';
  }

  /* 물건 상세 패널(app.js renderDetail) 안에 들어가는 섹션 */
  function assetSection(a) {
    if (!a || !ITEMS[a.id]) return '';
    var it = ITEMS[a.id];
    var r0 = it.renderings[0];
    var btns = '<button type="button" class="blz-btn primary" data-blitz-act="mass" data-blitz-id="' + esc(it.id) + '" title="브이월드 3D 로 이동해 이 물건의 계획 매스를 띄웁니다">🏗️ 3D 매스로 보기</button>';
    btns += '<button type="button" class="blz-btn" data-blitz-act="view" data-blitz-id="' + esc(it.id) + '" data-blitz-idx="0">🖼 IM 조감도 크게 보기</button>';
    if (it.renderings[1]) {
      btns += '<button type="button" class="blz-btn" data-blitz-act="view" data-blitz-id="' + esc(it.id) + '" data-blitz-idx="1">' + esc(it.renderings[1].title) + '</button>';
    }
    return '' +
      '<section class="detail-section blz-sec" data-blitz-panel="' + esc(it.id) + '">' +
        '<h4>🏗️ 3D 매스 · IM 조감도 <span class="blz-tag">IM 원문</span></h4>' +
        '<button type="button" class="blz-cover" data-blitz-act="view" data-blitz-id="' + esc(it.id) + '" data-blitz-idx="0" aria-label="' + esc(r0.title) + ' 크게 보기">' +
          '<img src="' + esc(r0.src) + '" alt="' + esc(r0.title) + ' — ' + esc(r0.cap) + '" loading="lazy">' +
          '<span class="blz-cover-zoom">🔍 크게 보기</span>' +
        '</button>' +
        '<p class="blz-cap">' + esc(r0.cap) + '</p>' +
        '<table class="facts blz-facts">' +
          it.specs.map(function (r) { return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('') +
        '</table>' +
        '<div class="blz-btns">' + btns + '</div>' +
        '<p class="blz-note">3D 매스는 IM의 층수·건폐율·용적률·층고를 반영한 개략 형상입니다(인허가·실시설계 도면 아님). 조감도는 ' + esc(it.source) + ' 수록 원문 이미지입니다.</p>' +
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
    el.setAttribute('aria-label', 'IM 조감도·투시도 크게 보기');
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
    if (!it) return;
    var r = it.renderings[vState.idx] || it.renderings[0];
    var img = viewerEl.querySelector('.blz-v-stage img');
    img.src = r.src;
    img.alt = r.title + ' — ' + r.cap;
    viewerEl.querySelector('.blz-v-title b').textContent = it.name + ' · ' + r.title;
    viewerEl.querySelector('.blz-v-cap').textContent = r.cap;
    viewerEl.querySelector('.blz-v-note').textContent = 'IM 원문 이미지 — ' + it.source;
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
    if (!it) return;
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
