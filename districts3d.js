/* =============================================================================
   🏙️ 서울 개발사업지 3D 매스 (공개 자료 기반 · 딜브릿지 개략 재현) — 2026-12-20
   -----------------------------------------------------------------------------
   · 특계7·8 실사 매스 렌더러(vworld3d.html)를 그대로 재사용합니다.
   · 수치는 아래 출처의 공개 자료에 적힌 값만 사용하고, 확인되지 않은 값은
     '미확인'으로 둡니다. 위치·경계는 공개된 위치 설명을 바탕으로 한 개략 배치이며
     실제 필지 경계 도면이 아닙니다(개략 재현). 화면에 시행자·운용사 실명 없음.
   · layer 그룹: yibd(용산 국제업무지구) · ichon1(이촌1구역) · seoulstn(서울역 북부)
                 jamsil(잠실 스포츠·MICE) · gbc(삼성동 GBC 부지)
   ========================================================================== */
(function () {
  'use strict';
  function rect(cx, cz, w, d) {
    var hw = w / 2, hd = d / 2;
    return [[cx - hw, cz - hd], [cx + hw, cz - hd], [cx + hw, cz + hd], [cx - hw, cz + hd]];
  }
  /* 한 매스 = 저층 포디움(선택) + 기준층 타워 */
  function mass(o) {
    var bands = [];
    var y0 = 0;
    if (o.podium) {
      bands.push({ poly: rect(o.x || 0, o.z || 0, o.podium.w, o.podium.d), y0: 0, y1: o.podium.h, floorH: o.podium.fh || 6, use: 'lobby', podium: true, cap: true, bays: o.podium.bays || 10, style: o.podium.style || o.style });
      y0 = o.podium.h;
    }
    bands.push({ poly: rect(o.x || 0, o.z || 0, o.w, o.d), y0: y0, y1: o.h, floorH: o.fh || 4.2, use: 'office', podium: false, cap: true, bays: o.bays || 0, style: o.style });
    var m = {
      id: 'dist-' + o.id, districtId: o.id, name: o.name, shortName: o.shortName,
      lat: o.lat, lng: o.lng, heightM: o.h, topY: o.h, aboveFloors: o.floors || Math.round(o.h / (o.fh || 4.2)),
      far: o.far || 0, gfaM2: o.gfa || 0, real: true, exterior: o.style || 'glass',
      stageTag: o.stageTag || '', bands: bands, extras: o.extras || [], labels: o.labels || [],
      detail: o.detail || null
    };
    return m;
  }

  var SOURCES = {
    yibd: [
      ['서울시 보도자료 「용산에 100층 랜드마크, 세계 최대 수직도시 생긴다」(2024-02-05)', 'https://www.seoul.go.kr'],
      ['서울시 용산국제업무지구 실시계획 인가 고시(2025-11-20) · 기공식 보도(2025-11-27)', 'https://www.mt.co.kr/index.php/estate/2025/12/08/2025120513314968172'],
      ['RCfolio 「용산국제업무지구, 서울시 자료로 읽는 51조」(2026-11-11 정리)', 'https://rcfolio.com/yongsan-international-business-district-facts-seoul-figures/']
    ],
    ichon: [
      ['서울특별시 고시 제2026-591호 — 이촌1구역 정비계획 결정·정비구역 지정 고시(2026-10-22)', 'https://jaegebal.com/gnotices/seoul-gs-2026-591'],
      ['서울시 도시계획위원회 신속통합기획 수권분과위원회 결과(2026-05-15) — 용적률 500%·최고 49층·806세대', 'https://www.seoul.go.kr/news/news_report.do?nttNo=457992']
    ],
    seoulstn: [
      ['서울시 서울역 북부역세권 사전협상 사업소개(공사중 · 2024-11 착공)', 'https://news.seoul.go.kr/citybuild/archives/537222'],
      ['서울특별시 고시 제2023-511호 서울역북부 지구단위계획 결정 고시(2023-11-23)', 'http://www.eum.go.kr/web/gs/gv/gvGosiDet.jsp?seq=584413'],
      ['한겨레 「서울역 북부 역세권에 최고 39층 업무복합단지 조성」(2024-07-11)', 'https://www.hani.co.kr/arti/area/capital/1148651.html']
    ],
    jamsil: [
      ['서울시 잠실 스포츠·MICE 복합공간 조성 민간투자사업 실시협약(안) 행정예고(2026-04-22)', 'https://www.seoul.go.kr/news/news_notice.do?nttNo=456745&tr_code=snews'],
      ['서울시 기자설명회 — 협상완료·2032년 완공 목표(2026-03-11)', 'https://www.seoul.go.kr/news/news_report.do?nttNo=453851'],
      ['서울균형발전포털 잠실 스포츠·MICE 사업개요(2026-11-04)', 'https://uri.seoul.go.kr/web/contents/63.do?mid=1157']
    ],
    gbc: [
      ['매일경제 「105층 대신 54층 삼둥이 빌딩」 GBC 변경 제안서 접수(2025-02-21)', 'https://www.mk.co.kr/news/realestate/11246615'],
      ['동아일보 「현대차 GBC 곧 공사 재개」(2025-12-29) — 54층 3개동 242m · 2031년 준공 목표', 'https://www.donga.com/news/Economy/article/all/20251228/133050438/1']
    ]
  };

  /* ── ① 용산 국제업무지구(정비창) — 한강로3가 40-1 일대 456,099㎡ ──────────
     실시계획 인가 2025-11-20 · 기공식 2025-11-27 → 기반시설(부지조성) 공사 중
     국제업무존 82,938㎡(4획지·100층 내외 랜드마크) · 업무복합존 81,036㎡(8획지·
     스카이트레일 45층·1.1km) · 업무지원존 93,723㎡(5획지·주거·교육·의료) */
  var yibdMasses = [
    mass({ id: 'yibd-a1', name: '용산국제업무지구 국제업무존 랜드마크(계획)', shortName: '국제업무존 랜드마크', lat: 37.5288, lng: 126.9618,
      w: 62, d: 62, h: 400, fh: 4.2, floors: 100, style: 'glass', stageTag: '기반공사 중',
      podium: { w: 118, d: 118, h: 24, fh: 8, bays: 12 },
      detail: { stage: 'construction', stageLabel: '기반시설(부지조성) 공사 중', address: '서울 용산구 한강로3가 40-1 일대 (정비창 부지)',
        date: '실시계획 인가 2025-11-20 · 기공 2025-11-27 (2025-11 기준)',
        items: [['구역 면적', '456,099㎡ (실시계획 기준)'], ['존 면적', '국제업무존 82,938㎡ (4개 획지)'], ['계획 높이', '100층 내외 랜드마크(계획 스펙)'], ['용적률', '최고 1,700% (국제업무존)'], ['용도', '업무·호텔·전시컨벤션(MICE)·광역환승센터'], ['사업 일정', '2028-12 부지조성 준공 목표 · 2029 건축 착공 예정 · 2035 전체 조성 목표'], ['시행 방식', '공공이 기반시설 조성 후 민간에 획지 분양(2단계)']],
        basis: '서울시 실시계획 인가 고시·기공식 자료(2025-11). 높이 400m는 100층 내외 계획을 층고 4.2m로 환산한 개략치(확정 높이 미공개).', sources: SOURCES.yibd } }),
    mass({ id: 'yibd-b1', name: '용산국제업무지구 업무복합존 B블록(계획)', shortName: '업무복합존 B', lat: 37.5308, lng: 126.9597,
      w: 52, d: 46, h: 185, fh: 4.1, floors: 45, style: 't8', stageTag: '기반공사 중',
      podium: { w: 84, d: 70, h: 20, fh: 7, bays: 8 },
      detail: { stage: 'construction', stageLabel: '기반시설(부지조성) 공사 중', address: '서울 용산구 한강로3가 40-1 일대 (업무복합존)',
        date: '실시계획 인가 2025-11-20 · 기공 2025-11-27',
        items: [['존 면적', '업무복합존 81,036㎡ (8개 획지)'], ['계획 높이', '고층부 45층·스카이트레일(길이 1.1km)'], ['용적률', '구역 전체 평균 약 900% (계획)'], ['용도', '오피스·오피스텔·리테일 복합']],
        basis: '서울시 개발계획 발표(2024-02)·실시계획 인가(2025-11). 185m는 45층 계획을 층고 기준으로 환산한 개략치.', sources: SOURCES.yibd } }),
    mass({ id: 'yibd-b2', name: '용산국제업무지구 업무복합존 B블록 2(계획)', shortName: '업무복합존 B2', lat: 37.5274, lng: 126.9652,
      w: 50, d: 44, h: 172, fh: 4.1, floors: 42, style: 't8', stageTag: '기반공사 중',
      podium: { w: 78, d: 66, h: 18, fh: 6, bays: 8 },
      detail: { stage: 'construction', stageLabel: '기반시설(부지조성) 공사 중', address: '서울 용산구 한강로3가 40-1 일대 (업무복합존)',
        date: '실시계획 인가 2025-11-20', items: [['존 면적', '업무복합존 81,036㎡ (8개 획지)'], ['계획 높이', '미확인(존 고층부 45층 계획)'], ['용도', '오피스·상업·주거 복합']],
        basis: '서울시 개발계획·실시계획(2025-11). 개략 배치.', sources: SOURCES.yibd } }),
    mass({ id: 'yibd-c1', name: '용산국제업무지구 업무지원존 주거·교육 블록(계획)', shortName: '업무지원존 C', lat: 37.5258, lng: 126.9602,
      w: 44, d: 30, h: 120, fh: 4.0, floors: 30, style: 'resid', stageTag: '기반공사 중',
      podium: { w: 70, d: 52, h: 14, fh: 7, bays: 8 },
      detail: { stage: 'construction', stageLabel: '기반시설(부지조성) 공사 중', address: '서울 용산구 한강로3가 40-1 일대 (업무지원존)',
        date: '실시계획 인가 2025-11-20', items: [['존 면적', '업무지원존 93,723㎡ (5개 획지)'], ['공급 계획', '지구 내 주택 약 6,000호 발표(세부 블록·층수 미확인)'], ['용도', '주거·의료·국제교육·문화']],
        basis: '서울시 개발계획(2024-02)·실시계획(2025-11). 블록별 층수·높이는 공개되지 않아 개략 재현.', sources: SOURCES.yibd } }),
    mass({ id: 'yibd-c2', name: '용산국제업무지구 업무지원존 주거 블록 2(계획)', shortName: '업무지원존 C2', lat: 37.5280, lng: 126.9662,
      w: 40, d: 28, h: 108, fh: 4.0, floors: 27, style: 'resid', stageTag: '기반공사 중',
      podium: { w: 62, d: 48, h: 12, fh: 6, bays: 7 },
      detail: { stage: 'construction', stageLabel: '기반시설(부지조성) 공사 중', address: '서울 용산구 한강로3가 40-1 일대 (업무지원존)',
        date: '실시계획 인가 2025-11-20', items: [['존 면적', '업무지원존 93,723㎡ (5개 획지)'], ['계획 높이', '미확인(개략 재현)'], ['용도', '주거·의료·교육']],
        basis: '서울시 개발계획·실시계획(2025-11). 개략 배치.', sources: SOURCES.yibd } })
  ];

  /* ── ② 이촌1구역 단독주택재건축 — 이촌동 203-40 일대 25,113.4㎡ ──────────
     서울시 고시 제2026-591호(2026-10-22) 정비구역 지정 · 최고 49층(167m 이하)
     용적률 500% 이하 · 806세대(일반 633·공공임대 173) */
  var ichonMasses = [
    mass({ id: 'ichon-t1', name: '이촌1구역 재건축 단지(정비구역 지정)', shortName: '이촌1구역', lat: 37.5227, lng: 126.9730,
      x: -18, z: 8, w: 34, d: 22, h: 167, fh: 3.4, floors: 49, style: 'resid', stageTag: '정비구역 지정',
      podium: { w: 84, d: 46, h: 10, fh: 5, bays: 12 },
      detail: { stage: 'approved', stageLabel: '정비구역 지정 고시(2026-10-22)', address: '서울 용산구 이촌동 203-40 일대',
        date: '고시 2026-10-22 (서울시 제2026-591호) · 도시계획위 수정가결 2026-05-14',
        items: [['구역 면적', '25,113.4㎡'], ['규모', '최고 49층 이하(167m 이하)'], ['용적률', '법적상한 500% 이하 (준주거지역 상향)'], ['세대수', '806세대 (일반분양 633 · 공공임대 173)'], ['용도', '공동주택·공공청사·공공지원시설']],
        basis: '서울시 고시 제2026-591호(2026-10-22), 서울시 도시계획위원회 결과(2026-05-15). 단지 배치·동별 층수는 개략 재현.', sources: SOURCES.ichon } }),
    mass({ id: 'ichon-t2', name: '이촌1구역 재건축 2동(개략)', shortName: '이촌1구역 2동', lat: 37.5227, lng: 126.9730,
      x: 22, z: -6, w: 32, d: 22, h: 152, fh: 3.4, floors: 45, style: 'resid', stageTag: '정비구역 지정',
      detail: { stage: 'approved', stageLabel: '정비구역 지정 고시(2026-10-22)', address: '서울 용산구 이촌동 203-40 일대',
        date: '고시 2026-10-22', items: [['규모', '최고 49층 이하(167m 이하) 중 개략 동'], ['세대수', '806세대'], ['용적률', '500% 이하']],
        basis: '서울시 고시 제2026-591호. 동 배치·높이는 개략 재현.', sources: SOURCES.ichon } })
  ];

  /* ── ③ 서울역 북부역세권 — 중구 봉래동2가 122 일대 29,048.9㎡ ────────────
     지구단위계획 고시 2023-11-23 · 건축허가 2023-12 · 착공 2024-11 → 공사 중
     지하6~지상39층 5개동 · 연면적 약 33.7만㎡ · MICE(2,000명+)·업무·호텔·판매 */
  var seoulstnMasses = [
    mass({ id: 'sstn-t1', name: '서울역 북부역세권 복합개발 1동(공사 중)', shortName: '서울역 북부 1동', lat: 37.5564, lng: 126.9718,
      x: -34, z: 14, w: 40, d: 34, h: 160, fh: 4.1, floors: 39, style: 'constr', stageTag: '공사 중',
      podium: { w: 198, d: 112, h: 24, fh: 8, bays: 20, style: 'constr' },
      detail: { stage: 'construction', stageLabel: '공사 중 (2024-11 착공)', address: '서울 중구 봉래동2가 122 일대',
        date: '지구단위계획 고시 2023-11-23 · 건축허가 2023-12 · 착공 2024-11 · 준공 예정 2029 상반기',
        items: [['대지면적', '29,048.9㎡'], ['규모', '지하 6층 ~ 지상 39층, 5개동'], ['연면적', '약 337,000㎡'], ['용도', '업무·판매·숙박·오피스텔·문화및집회시설(컨벤션, 2,000명 이상)'], ['공공기여', '47.45% (약 3,384억원 규모)']],
        basis: '서울시 사업소개(공사중), 서울시 고시 제2023-511호, 한겨레 2024-07-11. 동별 높이·배치는 개략 재현(최고 39층).', sources: SOURCES.seoulstn } }),
    mass({ id: 'sstn-t2', name: '서울역 북부역세권 복합개발 2동(공사 중)', shortName: '서울역 북부 2동', lat: 37.5564, lng: 126.9718,
      x: 12, z: 6, w: 38, d: 34, h: 148, fh: 4.1, floors: 36, style: 'constr', stageTag: '공사 중',
      detail: { stage: 'construction', stageLabel: '공사 중 (2024-11 착공)', address: '서울 중구 봉래동2가 122 일대', date: '착공 2024-11',
        items: [['규모', '지하 6층~지상 39층 5개동 중 개략 동'], ['연면적', '약 337,000㎡'], ['용도', '업무·호텔·판매·컨벤션']],
        basis: '서울시 사업소개. 개략 재현.', sources: SOURCES.seoulstn } }),
    mass({ id: 'sstn-t3', name: '서울역 북부역세권 복합개발 3동(공사 중)', shortName: '서울역 북부 3동', lat: 37.5564, lng: 126.9718,
      x: 58, z: 0, w: 36, d: 32, h: 132, fh: 4.1, floors: 32, style: 'constr', stageTag: '공사 중',
      detail: { stage: 'construction', stageLabel: '공사 중 (2024-11 착공)', address: '서울 중구 봉래동2가 122 일대', date: '착공 2024-11',
        items: [['규모', '지하 6층~지상 39층 5개동 중 개략 동'], ['용도', '호텔·오피스텔·판매']],
        basis: '서울시 사업소개. 개략 재현.', sources: SOURCES.seoulstn } })
  ];

  /* ── ④ 잠실 스포츠·MICE 복합공간 — 송파구 올림픽로 25 일대 357,576㎡ ─────
     협상완료 2026-03-11 · 실시협약(안) 행정예고 2026-04-22 · 2026 착공~2032 완공 목표
     전시컨벤션(전용 10.8만㎡) · 돔야구장 3만석 · 스포츠콤플렉스 1.1만석 ·
     호텔 841실 · 상업 11만㎡ · 프라임 오피스 지상 31층 연면적 약 20만㎡ */
  var jamsilMasses = [
    mass({ id: 'jamsil-office', name: '잠실 스포츠·MICE 프라임 오피스(계획)', shortName: '잠실 MICE 오피스', lat: 37.5142, lng: 127.0752,
      w: 58, d: 34, h: 135, fh: 4.2, floors: 31, style: 'glass', stageTag: '실시협약 단계',
      podium: { w: 92, d: 52, h: 18, fh: 9, bays: 12 },
      detail: { stage: 'planning', stageLabel: '실시협약(안) 행정예고(2026-04-22) · 2026년 착공 목표', address: '서울 송파구 올림픽로 25 잠실운동장 일대',
        date: '협상완료 2026-03-11 · 실시협약(안) 행정예고 2026-04-22 (2026-11 사업개요 기준)',
        items: [['부지면적', '357,576㎡ (잠실운동장 일대)'], ['연면적', '989,517.59㎡ (실시협약안)'], ['프라임 오피스', '지상 31층·연면적 약 200,000㎡'], ['용도', '전시컨벤션(전용 108,000㎡)·돔야구장 30,000석·스포츠콤플렉스 11,000석·수영장·호텔 841실·상업 110,000㎡'], ['일정', '공사기간 6년 · 2026년 착공~2032년 완공 목표'], ['사업방식', 'BTO 민간투자 (총사업비 2025년 기준 약 3조 3,000억원)']],
        basis: '서울시 실시협약(안) 행정예고(2026-04-22)·기자설명회(2026-03-11)·서울균형발전포털(2026-11-04). 배치·높이는 개략 재현.', sources: SOURCES.jamsil } }),
    mass({ id: 'jamsil-mice', name: '잠실 스포츠·MICE 전시컨벤션(계획)', shortName: '잠실 MICE 전시장', lat: 37.5142, lng: 127.0752,
      x: -96, z: 8, w: 96, d: 72, h: 42, fh: 10.5, style: 't8', stageTag: '실시협약 단계', bays: 20,
      roofOnly: true, detail: { stage: 'planning', stageLabel: '실시협약(안) 행정예고(2026-04-22) · 2026년 착공 목표', address: '서울 송파구 올림픽로 25 잠실운동장 일대',
        date: '2026-04-22 실시협약(안) 행정예고', items: [['규모', '전시 전용 108,000㎡ (전시장 89,000㎡·컨벤션 약 19,000㎡)'], ['계획 높이', '미확인 (개략 재현)']],
        basis: '서울시 행정예고(2026-04-22). 개략 재현.', sources: SOURCES.jamsil } }),
    mass({ id: 'jamsil-dome', name: '잠실 돔야구장(계획)', shortName: '잠실 돔야구장', lat: 37.5142, lng: 127.0752,
      x: 10, z: -48, w: 86, d: 78, h: 58, fh: 11.6, style: 't8', stageTag: '실시협약 단계', bays: 14,
      detail: { stage: 'planning', stageLabel: '실시협약(안) 행정예고(2026-04-22) · 2026년 착공 목표', address: '서울 송파구 올림픽로 25 잠실운동장 일대',
        date: '2026-04-22 실시협약(안) 행정예고', items: [['규모', '돔야구장 30,000석'], ['계획 높이', '미확인 (개략 재현)']],
        basis: '서울시 행정예고·기자설명회. 개략 재현.', sources: SOURCES.jamsil } }),
    mass({ id: 'jamsil-hotel', name: '잠실 스포츠·MICE 호텔·상업(계획)', shortName: '잠실 MICE 호텔', lat: 37.5142, lng: 127.0752,
      x: -30, z: 62, w: 34, d: 28, h: 110, fh: 3.8, floors: 28, style: 't8', stageTag: '실시협약 단계',
      detail: { stage: 'planning', stageLabel: '실시협약(안) 행정예고(2026-04-22) · 2026년 착공 목표', address: '서울 송파구 올림픽로 25 잠실운동장 일대',
        date: '2026-04-22', items: [['규모', '숙박 841실(5성 288·4성 306·레지던스 247) · 상업 연면적 110,000㎡'], ['계획 높이', '미확인 (개략 재현)']],
        basis: '서울시 행정예고·균형발전포털. 개략 재현.', sources: SOURCES.jamsil } })
  ];

  /* ── ⑤ 삼성동 GBC 부지 — 강남구 삼성동 옛 한전부지 79,341.8㎡ ───────────
     2020-05 착공 후 기초공사만 진행(공정률 4.94%, 2025-12 보도) · 2025-02-21
     변경 제안(105층 561m → 54층 242m 3개동 + 저층 2개동) · 추가협상·지구단위
     계획 변경 절차 진행, 2031-12 준공 목표. 확정 계획 아님(변경 협상 중). */
  var gbcMasses = [
    mass({ id: 'gbc-t1', name: 'GBC 부지 1동(변경 제안 · 협상 중)', shortName: 'GBC 1동', lat: 37.5097, lng: 127.0594,
      x: -30, z: 10, w: 46, d: 46, h: 242, fh: 4.4, floors: 54, style: 'glass', stageTag: '계획변경 협상 중',
      podium: { w: 150, d: 110, h: 22, fh: 11, bays: 16 },
      detail: { stage: 'review', stageLabel: '공사 중단 · 개발계획 변경 협상 중 (2025-12 기준)', address: '서울 강남구 삼성동 옛 한전부지 일대 (영동대로 512)',
        date: '변경 제안서 접수 2025-02-21 · 착공 2020-05 · 공정률 4.94%(2025-12 보도) · 준공 목표 2031-12',
        items: [['사업면적', '79,341.8㎡'], ['변경 제안 규모', '지상 54층(242m) 3개동 + 저층부 2개동'], ['기존 계획(2016)', '지상 105층(561m) 1개동 + 35층 1개동'], ['용적률', '최대 800% (2016 사전협상 기준 · 변경 협상 대상)'], ['용도', '업무·숙박·전시컨벤션·판매·공연장·전망시설'], ['현황', '기초공사 후 중단 · 2026-01까지 공공기여 이행협약 목표(보도)']],
        basis: '보도 기준(매일경제 2025-02-21, 동아일보 2025-12-29). 변경 제안은 확정 계획이 아니며 배치·높이는 개략 재현.', sources: SOURCES.gbc } }),
    mass({ id: 'gbc-t2', name: 'GBC 부지 2동(변경 제안 · 협상 중)', shortName: 'GBC 2동', lat: 37.5097, lng: 127.0594,
      x: 24, z: 8, w: 44, d: 44, h: 242, fh: 4.4, floors: 54, style: 'glass', stageTag: '계획변경 협상 중',
      detail: { stage: 'review', stageLabel: '공사 중단 · 개발계획 변경 협상 중', address: '서울 강남구 삼성동 옛 한전부지 일대', date: '2025-02-21 변경 제안',
        items: [['규모', '지상 54층(242m) 3개동 중 개략 동'], ['현황', '변경 협상 중']],
        basis: '보도 기준. 개략 재현.', sources: SOURCES.gbc } }),
    mass({ id: 'gbc-t3', name: 'GBC 부지 3동(변경 제안 · 협상 중)', shortName: 'GBC 3동', lat: 37.5097, lng: 127.0594,
      x: 76, z: 4, w: 42, d: 42, h: 242, fh: 4.4, floors: 54, style: 'glass', stageTag: '계획변경 협상 중',
      detail: { stage: 'review', stageLabel: '공사 중단 · 개발계획 변경 협상 중', address: '서울 강남구 삼성동 옛 한전부지 일대', date: '2025-02-21 변경 제안',
        items: [['규모', '지상 54층(242m) 3개동 중 개략 동'], ['현황', '변경 협상 중']],
        basis: '보도 기준. 개략 재현.', sources: SOURCES.gbc } })
  ];

  var GROUPS = {
    yibd: { id: 'yibd', label: '🏙️ 용산 국제업무지구', short: '국제업무지구', center: { lat: 37.5286, lng: 126.9628 }, range: 1650,
      intro: '용산 국제업무지구(정비창) — 실시계획 인가 2025-11-20 · 기반시설 공사 중. 5개 블록은 공개된 존별 면적·층수 계획(100층 내외·45층)을 바탕으로 한 개략 배치입니다.',
      masses: yibdMasses },
    ichon1: { id: 'ichon1', label: '🏘️ 이촌1구역', short: '이촌1구역', center: { lat: 37.5227, lng: 126.9730 }, range: 760,
      intro: '이촌1구역 단독주택재건축 — 정비구역 지정 고시 2026-10-22(서울시 제2026-591호). 최고 49층(167m)·806세대·용적률 500% 이하.',
      masses: ichonMasses },
    seoulstn: { id: 'seoulstn', label: '🚉 서울역 북부역세권', short: '서울역 북부', center: { lat: 37.5564, lng: 126.9718 }, range: 900,
      intro: '서울역 북부역세권 복합개발 — 착공 2024-11 · 공사 중. 지하 6층~지상 39층 5개동 · 연면적 약 33.7만㎡ · MICE·업무·호텔.',
      masses: seoulstnMasses },
    jamsil: { id: 'jamsil', label: '🏟️ 잠실 스포츠·MICE', short: '잠실 MICE', center: { lat: 37.5142, lng: 127.0750 }, range: 1500,
      intro: '잠실 스포츠·MICE 복합공간 — 실시협약(안) 행정예고 2026-04-22 · 2026년 착공 목표. 전시컨벤션·돔야구장·오피스(31층)·호텔.',
      masses: jamsilMasses },
    gbc: { id: 'gbc', label: '🏢 삼성동 GBC 부지', short: 'GBC', center: { lat: 37.5097, lng: 127.0594 }, range: 1500,
      intro: '삼성동 GBC 부지 — 2025-02 변경 제안(54층 242m 3개동), 계획변경 협상 중 · 기초공사 후 중단 상태. 확정 계획이 아닙니다.',
      masses: gbcMasses }
  };
  function findItem(id) {
    var k = Object.keys(GROUPS);
    for (var i = 0; i < k.length; i++) {
      var ms = GROUPS[k[i]].masses;
      for (var j = 0; j < ms.length; j++) if (ms[j].id === id || ms[j].districtId === id) return { group: GROUPS[k[i]], mass: ms[j] };
    }
    return null;
  }
  window.NAI_DISTRICTS = { groups: GROUPS, order: ['yibd', 'ichon1', 'seoulstn', 'jamsil', 'gbc'], find: findItem };
})();
