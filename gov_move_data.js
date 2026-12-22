/* =========================================================================
   딜브릿지 — gov_move_data.js  (🏛️ 종전 부동산 · 지방이전 물건 목록, 2026-12-20 · 2026-12-23 보강)
   -------------------------------------------------------------------------
   · 지방이전·청사 신축으로 비워질 가능성이 있는 공공 청사·부지 목록입니다.
   · 기존 assets(물건 DB)와 섞지 않고 이 화면(서브탭 🏛️ 종전 부동산)에서만 보여 줍니다.
     같은 지번의 물건이 assets에 있으면 상세에서 연결합니다.
   · 모든 수치는 공개 자료(정부 보도자료·지자체·기관 누리집·언론 보도)만 인용했고,
     확인하지 못한 값은 '미확인'으로 표시했습니다. 추정치를 넣지 않았습니다.
   · 2026-12-23 보강: 누락 좌표 7건 중 6건을 공개 주소로 지오코딩(1건은 주소 미확인으로 null),
     기관별 하위 보유·개발 부동산(sub_assets — 한국은행 강남본부 역삼동 개발 부지 등) 추가.
     지도 화면의 [🏛️ 종전부동산 / 공공기관] 레이어(govmove_layer.js)에서도 같은 카드를 봅니다.
   · 2026-12-23 보강②: 공제회·공공기관 최근(2023~2026) 인수·개발 자산 56건 중 기존 gm-* 기관 매칭 8건을
     해당 기관 sub_assets에 병합(7건 추가·1건 기존 행 보강 → sub_assets 53건/16개 기관).
     신규 7개 기관 48건은 public_recent_data.js(NAI_GOVMOVE_RECENT)의 별도 섹션·지도 핀으로 표시합니다.
   · 기준일: 2026-12-20(종전부동산) / 2026-12-23(최근 인수·개발). 2차 공공기관 지방이전 계획은 2026-12-23 발표 예정입니다.
   ========================================================================= */
window.NAI_GOVMOVE_DATA = [
 {
  "id": "gm-01",
  "category": "중앙행정기관 세종 이전",
  "org": "감사원·감사연구원",
  "building": "감사원 본원(제3별관 포함)",
  "address": "서울 종로구 북촌로 112",
  "jibun": "삼청동 25-23",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시 신축청사",
  "stage": "승인",
  "timing": "2031년까지",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 신축청사 건립 후 2031년까지 이전하는 9개 기관에 포함(정원 기준). 정원은 2026-09-29 기준.",
  "note": "감사연구원은 감사원 제3별관 입주. 감사교육원(경기 파주)은 이전 대상에서 제외됐습니다.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "감사원 찾아오시는 길",
    "url": "https://www.bai.go.kr/bai/intro/location/",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.587143,
  "lng": 126.98445,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-02",
  "category": "중앙행정기관 세종 이전",
  "org": "경찰청",
  "building": "경찰청 본관·별관",
  "address": "서울 서대문구 통일로 97",
  "jibun": "미근동 209",
  "region": "서울",
  "tenure": "국유",
  "site": "16,863.89㎡",
  "floor": "51,520.70㎡",
  "areaNote": "설계사 공간그룹 공개값(본관·별관)",
  "dest": "세종특별자치시 신축청사",
  "stage": "승인",
  "timing": "2031년까지",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 신축청사 신설 후 2031년까지 이전 9개 기관(정원 3,860명)에 포함.",
  "note": "경찰병원(서울)·시도경찰청·경찰서·경찰대학(충남 아산) 등 소속기관은 이전 대상에서 제외됐습니다.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "정부24 기관정보 — 경찰청",
    "url": "https://www.gov.kr/portal/orgInfo/1320000",
    "date": "2026-12-20"
   },
   {
    "name": "공간그룹 — 경찰청사",
    "url": "http://www.spacea.com/renew/works_detail.html?idx=171&p_gbn=all",
    "date": ""
   }
  ],
  "lat": 37.564226,
  "lng": 126.966827,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-03",
  "category": "중앙행정기관 세종 이전",
  "org": "국가경찰위원회",
  "building": "경찰위원회 청사",
  "address": "서울 서대문구 통일로 81",
  "jibun": "미근동",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시 신축청사",
  "stage": "승인",
  "timing": "2031년까지",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 신축청사 이전 9개 기관에 포함.",
  "note": "주소는 공개 백과 기준. 경찰청 청사 인근에 있습니다.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "위키백과 — 경찰위원회",
    "url": "https://ko.wikipedia.org/wiki/경찰위원회",
    "date": "2026-02-14"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.562374,
  "lng": 126.968592,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-04",
  "category": "중앙행정기관 세종 이전",
  "org": "고위공직자범죄수사처(공수처)",
  "building": "정부과천청사 5동",
  "address": "경기 과천시 관문로 47",
  "jibun": "중앙동",
  "region": "경기",
  "tenure": "국유",
  "dest": "세종특별자치시 신축청사",
  "stage": "승인",
  "timing": "2031년까지",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 신축청사 이전 9개 기관에 포함.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "고위공직자범죄수사처 — 오시는 길",
    "url": "https://www.cio.go.kr/content/205",
    "date": "2026-12-04"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.4278,
  "lng": 126.984816,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-05",
  "category": "중앙행정기관 세종 이전",
  "org": "국가인권위원회",
  "building": "나라키움 저동빌딩 10~15층(임차)",
  "address": "서울 중구 삼일대로 340",
  "jibun": "저동1가",
  "region": "서울",
  "tenure": "임차",
  "dest": "세종특별자치시 신축청사",
  "stage": "승인",
  "timing": "2031년까지",
  "grade": "확정",
  "gradeBasis": "2026-11-24 고시에서 신축청사 이전 대상(9개 기관)으로 변경 — 당초 2027년 임차청사 이전 예정이었으나 2031년으로 연기.",
  "note": "인권위·시민사회가 독립성·접근성 우려로 재검토를 요청해 별도 신축청사로 변경됐습니다.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "국가인권위원회 — 찾아오시는길",
    "url": "https://humanrights.go.kr/base/contents/view?contentsNo=15&menuLevel=2&menuNo=108",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.56504,
  "lng": 126.988162,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-06",
  "category": "중앙행정기관 세종 이전",
  "org": "방송미디어통신위원회",
  "building": "정부과천청사 2동",
  "address": "경기 과천시 관문로 47",
  "jibun": "중앙동",
  "region": "경기",
  "tenure": "국유",
  "dest": "세종특별자치시 임차청사 → 향후 신축청사",
  "stage": "승인",
  "timing": "2027년(상반기 우선 이전)",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 활용 22개 기관(2027년까지)에 포함. 2027년 상반기 우선 이전 6개 기관.",
  "note": "지역사무소(서울)는 이전 대상 제외.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "방송미디어통신위원회 — 찾아오시는 길",
    "url": "https://kcc.go.kr/user.do?dc=K06050000&page=A06050000",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.4278,
  "lng": 126.984816,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-07",
  "category": "중앙행정기관 세종 이전",
  "org": "개인정보보호위원회",
  "building": "정부서울청사 본관 4·12층",
  "address": "서울 종로구 세종대로 209",
  "jibun": "세종로",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년(상반기 우선 이전)",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함. 2027년 상반기 우선 이전 6개 기관.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "개인정보보호위원회 — 찾아오시는 길",
    "url": "https://pipc.go.kr/np/default/page.do?mCode=F010070000",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.574908,
  "lng": 126.975207,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-08",
  "category": "중앙행정기관 세종 이전",
  "org": "원자력안전위원회",
  "building": "광화문KT빌딩 WEST 12~13층(임차)",
  "address": "서울 종로구 세종대로 178",
  "jibun": "공평동",
  "region": "서울",
  "tenure": "임차",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년(상반기 우선 이전)",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함. 2027년 상반기 우선 이전 6개 기관.",
  "note": "지역사무소(부산·대전·울산·경주·울진·광주·영광)는 이전 대상 제외.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "원자력안전위원회 — 찾아오시는 길",
    "url": "https://www.nssc.go.kr/ko/cms/FR_CON/index.do?MENU_ID=140",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.572151,
  "lng": 126.977792,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-09",
  "category": "중앙행정기관 세종 이전",
  "org": "국가교육위원회",
  "building": "정부서울청사",
  "address": "서울 종로구 세종대로 209",
  "jibun": "세종로",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년(상반기 우선 이전)",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함. 2027년 상반기 우선 이전 6개 기관.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "국가교육위원회 — 오시는 길",
    "url": "https://www.ne.go.kr/user/contents/BD_selectContents.do?q_userMenuEngNm=010400",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.574908,
  "lng": 126.975207,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-10",
  "category": "중앙행정기관 세종 이전",
  "org": "재외동포청",
  "building": "부영송도타워 34~36층(임차)",
  "address": "인천 연수구 인천타워대로 241",
  "jibun": "송도동",
  "region": "인천",
  "tenure": "임차",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년(상반기 우선 이전)",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함. 2027년 상반기 우선 이전 6개 기관.",
  "note": "본청은 인천 송도 임차청사. 통합민원실은 서울 종로구 율곡로 6 트윈트리타워 A동 15층.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "재외동포청 — 청사안내",
    "url": "https://www.oka.go.kr/web/content.do?menu_cd=000039",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.392538,
  "lng": 126.634203,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-11",
  "category": "중앙행정기관 세종 이전",
  "org": "금융위원회",
  "building": "정부서울청사",
  "address": "서울 종로구 세종대로 209",
  "jibun": "세종로",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년 하반기",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함. 정원 340명, 2027년 하반기 이전.",
  "note": "소속기관 금융정보분석원과 함께 이전합니다.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "금융위원회 — 찾아오시는 길",
    "url": "https://www.fsc.go.kr/fsc050101",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.574908,
  "lng": 126.975207,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-12",
  "category": "중앙행정기관 세종 이전",
  "org": "금융정보분석원(FIU)",
  "building": "정부서울청사 본관 14층",
  "address": "서울 종로구 세종대로 209",
  "jibun": "세종로",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년(금융위와 함께)",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함. 금융위원회 소속기관.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "금융정보분석원 — 오시는 길",
    "url": "https://www.kofiu.go.kr/kor/intro/direction.do",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.574908,
  "lng": 126.975207,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-13",
  "category": "중앙행정기관 세종 이전",
  "org": "국립국어원",
  "building": "국립국어원 청사",
  "address": "서울 강서구 금낭화로 154",
  "jibun": "방화동 827",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "국립국어원 — 오시는 길",
    "url": "https://korean.go.kr/front/page/pageView.do?mn_id=84&page_id=P000184",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.579155,
  "lng": 126.813835,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-14",
  "category": "중앙행정기관 세종 이전",
  "org": "국사편찬위원회",
  "building": "국사편찬위원회 청사",
  "address": "경기 과천시 교육원로 86",
  "jibun": "미확인",
  "region": "경기",
  "tenure": "국유",
  "dest": "세종특별자치시 신축청사",
  "stage": "승인",
  "timing": "2031년까지",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 신축청사 이전 9개 기관에 포함.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "국사편찬위원회 — 찾아오시는길",
    "url": "https://www.history.go.kr/contents/contentsPage.do?groupId=000000000304&menuId=000000000434&pageId=000000000096",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.42467,
  "lng": 126.979741,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-15",
  "category": "중앙행정기관 세종 이전",
  "org": "국립국제교육원",
  "building": "국립국제교육원 청사",
  "address": "경기 성남시 분당구 정자일로 191",
  "jibun": "정자동",
  "region": "경기",
  "tenure": "국유",
  "dest": "세종특별자치시 신축청사",
  "stage": "승인",
  "timing": "2031년까지",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 신축청사 이전 9개 기관에 포함.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "국립국제교육원 — 찾아오시는길",
    "url": "https://niied.go.kr/web/niied/contents/niied_about_map",
    "date": "2026-11-17"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.367263,
  "lng": 127.104999,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-16",
  "category": "중앙행정기관 세종 이전",
  "org": "국토지리정보원",
  "building": "국토지리정보원 청사",
  "address": "경기 수원시 영통구 월드컵로 92",
  "jibun": "원천동",
  "region": "경기",
  "tenure": "국유",
  "dest": "세종특별자치시 신축청사",
  "stage": "승인",
  "timing": "2031년까지",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 신축청사 이전 9개 기관에 포함.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「정부, 31개 기관 세종 이전계획 고시…인권위 청사신축 후 이전」",
    "url": "https://www.yna.co.kr/view/AKR20261124175900530",
    "date": "2026-11-24"
   },
   {
    "name": "국토지리정보원 누리집(주소 안내)",
    "url": "https://www.ngii.go.kr",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.275771,
  "lng": 127.054963,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-17",
  "category": "중앙행정기관 세종 이전",
  "org": "국민경제자문회의(지원단)",
  "building": "광화문KT빌딩 WEST 13층(임차)",
  "address": "서울 종로구 세종대로 178",
  "jibun": "공평동",
  "region": "서울",
  "tenure": "임차",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함(정원 14명).",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「[표] 2027~2031년 세종 이전 대상 중앙행정기관 등 44곳」",
    "url": "https://www.yna.co.kr/view/AKR20261013103400530",
    "date": "2026-10-13"
   },
   {
    "name": "국민경제자문회의 — 오시는길",
    "url": "https://neac.go.kr/agency/location.do",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.572151,
  "lng": 126.977792,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-18",
  "category": "중앙행정기관 세종 이전",
  "org": "국가과학기술자문회의",
  "building": "광화문KT빌딩 WEST 13층(임차)",
  "address": "서울 종로구 세종대로 178",
  "jibun": "공평동",
  "region": "서울",
  "tenure": "임차",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함(정원 9명).",
  "note": "2026-05-26 교보생명빌딩에서 광화문KT빌딩 WEST로 이전.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「[표] 2027~2031년 세종 이전 대상 중앙행정기관 등 44곳」",
    "url": "https://www.yna.co.kr/view/AKR20261013103400530",
    "date": "2026-10-13"
   },
   {
    "name": "국가과학기술자문회의 — 찾아오시는길",
    "url": "https://pacst.go.kr/jsp/pacstinfo/visit.jsp",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.572151,
  "lng": 126.977792,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-19",
  "category": "중앙행정기관 세종 이전",
  "org": "경제사회노동위원회",
  "building": "S타워 7~8층(임차)",
  "address": "서울 종로구 새문안로 82",
  "jibun": "신문로1가 116",
  "region": "서울",
  "tenure": "임차",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함(정원 24명).",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「[표] 2027~2031년 세종 이전 대상 중앙행정기관 등 44곳」",
    "url": "https://www.yna.co.kr/view/AKR20261013103400530",
    "date": "2026-10-13"
   },
   {
    "name": "경제사회노동위원회 — 찾아오시는 길",
    "url": "https://eslc.go.kr/ibuilder.do?menu_idx=1978&root_yn=",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.569795,
  "lng": 126.973932,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-20",
  "category": "중앙행정기관 세종 이전",
  "org": "국가건축정책위원회",
  "building": "S타워 6층(임차)",
  "address": "서울 종로구 새문안로 82",
  "jibun": "신문로1가 116",
  "region": "서울",
  "tenure": "임차",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함(정원 7명).",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「[표] 2027~2031년 세종 이전 대상 중앙행정기관 등 44곳」",
    "url": "https://www.yna.co.kr/view/AKR20261013103400530",
    "date": "2026-10-13"
   },
   {
    "name": "국가건축정책위원회 — 오시는길",
    "url": "http://pcap.go.kr/sub.cs?m=12",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.569795,
  "lng": 126.973932,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-21",
  "category": "중앙행정기관 세종 이전",
  "org": "농어업·농어촌특별위원회",
  "building": "S타워 16층(임차)",
  "address": "서울 종로구 새문안로 82",
  "jibun": "신문로1가 116",
  "region": "서울",
  "tenure": "임차",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함(정원 10명).",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「[표] 2027~2031년 세종 이전 대상 중앙행정기관 등 44곳」",
    "url": "https://www.yna.co.kr/view/AKR20261013103400530",
    "date": "2026-10-13"
   },
   {
    "name": "농어업·농어촌특별위원회 — 찾아오시는 길",
    "url": "https://www.pcafrp.go.kr/menu.es?mid=a10104000000",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.569795,
  "lng": 126.973932,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-22",
  "category": "중앙행정기관 세종 이전",
  "org": "국가도서관위원회",
  "building": "국립중앙도서관 7층",
  "address": "서울 서초구 반포대로 201",
  "jibun": "반포동",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함(정원 2명).",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「[표] 2027~2031년 세종 이전 대상 중앙행정기관 등 44곳」",
    "url": "https://www.yna.co.kr/view/AKR20261013103400530",
    "date": "2026-10-13"
   },
   {
    "name": "국가도서관위원회 — 찾아오시는 길",
    "url": "https://www.clip.go.kr/base/contents/view?contentsNo=11&menuLevel=2&menuNo=7",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.497639,
  "lng": 127.002908,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-23",
  "category": "중앙행정기관 세종 이전",
  "org": "사행산업통합감독위원회",
  "building": "정부과천청사 5동",
  "address": "경기 과천시 관문로 47",
  "jibun": "중앙동",
  "region": "경기",
  "tenure": "국유",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함(정원 24명).",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「[표] 2027~2031년 세종 이전 대상 중앙행정기관 등 44곳」",
    "url": "https://www.yna.co.kr/view/AKR20261013103400530",
    "date": "2026-10-13"
   },
   {
    "name": "사행산업통합감독위원회 — 찾아오시는 길",
    "url": "https://www.ngcc.go.kr/committee/map.do",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.4278,
  "lng": 126.984816,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-24",
  "category": "중앙행정기관 세종 이전",
  "org": "국민통합위원회·인구전략위원회·국가인공지능전략위원회·국가바이오혁신위원회·부마민주항쟁진상규명및관련자명예회복심의위원회·여수·순천사건진상규명및희생자명예회복위원회",
  "building": "미확인",
  "address": "미확인",
  "jibun": "미확인",
  "region": "서울",
  "tenure": "",
  "dest": "세종특별자치시 임차청사",
  "stage": "승인",
  "timing": "2027년",
  "grade": "확정",
  "gradeBasis": "행안부 2026-11-24 변경고시 — 임차청사 이전 22개 기관에 포함. 연합뉴스 표에는 6개 기관 모두 서울 소재로 표기.",
  "note": "6개 기관의 개별 청사 명칭·주소·좌표는 공개 자료에서 확인하지 못했습니다(미확인). 지도에는 표시되지 않습니다.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "연합뉴스 「[표] 2027~2031년 세종 이전 대상 중앙행정기관 등 44곳」",
    "url": "https://www.yna.co.kr/view/AKR20261013103400530",
    "date": "2026-10-13"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": null,
  "lng": null,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-25",
  "category": "중앙행정기관 세종 이전",
  "org": "외교부",
  "building": "외교부 청사",
  "address": "서울 종로구 사직로8길 60",
  "jibun": "미확인",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시 신축청사(2031년경)",
  "stage": "계획",
  "timing": "법 개정 후(2031년경)",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함. 행복도시법상 이전 제외기관이라 법 개정 후 추가 고시 예정(2026-11-24 고시에서는 제외).",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "정부24 기관정보 — 외교부",
    "url": "https://www.gov.kr/portal/orgInfo/1262000",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.57361,
  "lng": 126.975098,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-26",
  "category": "중앙행정기관 세종 이전",
  "org": "통일부",
  "building": "정부서울청사 6~8층",
  "address": "서울 종로구 세종대로 209",
  "jibun": "세종로",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시",
  "stage": "계획",
  "timing": "법 개정 후(2027년 목표)",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함. 행복도시법 이전 제외기관으로 2026-11-24 고시에서는 제외 — 당정은 2027년 이전을 추진.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "통일부 — 찾아오시는 길",
    "url": "https://www.unikorea.go.kr/web/unikorea/contents/about_map",
    "date": "2026-09-07"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.574908,
  "lng": 126.975207,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-27",
  "category": "중앙행정기관 세종 이전",
  "org": "국방부",
  "building": "국방부 청사(용산)",
  "address": "서울 용산구 이태원로 22",
  "jibun": "용산동3가",
  "region": "서울",
  "tenure": "국유",
  "floor": "약 150,000㎡",
  "areaNote": "옛 국방부 청사(2022~2025 대통령실 사용) 공개 백과 기준",
  "dest": "세종특별자치시 신축청사(2031년경)",
  "stage": "계획",
  "timing": "법 개정 후(2031년경)",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함. 행복도시법 이전 제외기관이라 법 개정 후 추가 고시 예정.",
  "note": "2022~2025년 대통령실로 쓰인 청사는 2026-08-14 국방부 청사로 환원됐습니다. 국방전산정보원·국방홍보원도 같은 주소입니다.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "정부24 기관정보 — 국방부",
    "url": "https://www.gov.kr/portal/orgInfo/1290000",
    "date": "2026-12-20"
   },
   {
    "name": "위키백과 — 대한민국 대통령실(용산 청사)",
    "url": "https://ko.wikipedia.org/wiki/대한민국_대통령실",
    "date": "2026-12-10"
   }
  ],
  "site": "미확인",
  "lat": 37.533658,
  "lng": 126.977571,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-28",
  "category": "중앙행정기관 세종 이전",
  "org": "법무부",
  "building": "정부과천청사 1동",
  "address": "경기 과천시 관문로 47",
  "jibun": "중앙동",
  "region": "경기",
  "tenure": "국유",
  "dest": "세종특별자치시",
  "stage": "계획",
  "timing": "행복도시법 개정 후",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함. 행복도시법 이전 제외기관이라 법 개정 후 추가 고시 예정.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "법무부 — 찾아오시는길",
    "url": "https://moj.go.kr/moj/133/subview.do",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.4278,
  "lng": 126.984816,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-29",
  "category": "중앙행정기관 세종 이전",
  "org": "성평등가족부",
  "building": "정부서울청사",
  "address": "서울 종로구 세종대로 209",
  "jibun": "세종로",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시",
  "stage": "계획",
  "timing": "행복도시법 개정 후(2027년 목표)",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함. 행복도시법 이전 제외기관으로 2026-11-24 고시에서는 제외 — 당정은 2027년 이전을 추진.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "성평등가족부 — 찾아오시는길",
    "url": "https://www.mogef.go.kr/mi/hwc/mi_hwc_f001.do",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.574908,
  "lng": 126.975207,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-30",
  "category": "중앙행정기관 세종 이전",
  "org": "공소청",
  "building": "공소청 본청(옛 대검찰청 청사)",
  "address": "서울 서초구 반포대로 157",
  "jibun": "서초동",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시 신축청사(2031년경)",
  "stage": "계획",
  "timing": "법 개정 후(2031년경)",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함. 소재지를 수도로 규정한 대통령령 개정이 필요해 2026-11-24 고시에서는 제외.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "공소청 — 찾아오시는 길",
    "url": "https://www.spo.go.kr/site/spo/06/10606000000002018100812.jsp",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.494154,
  "lng": 127.006172,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-31",
  "category": "중앙행정기관 세종 이전",
  "org": "중대범죄수사청(중수청)",
  "building": "중대범죄수사청 본청",
  "address": "서울 중구 충무로9길 38-5",
  "jibun": "수표동 35-10",
  "region": "서울",
  "tenure": "",
  "dest": "세종특별자치시 신축청사(2031년경)",
  "stage": "계획",
  "timing": "법 개정 후(2031년경)",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함. 소재지를 서울특별시로 규정한 대통령령 개정이 필요해 2026-11-24 고시에서는 제외.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "중대범죄수사청 — 찾아오시는 길",
    "url": "https://sci.go.kr/content.do?key=10104",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.567154,
  "lng": 126.990046,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-32",
  "category": "중앙행정기관 세종 이전",
  "org": "국립외교원",
  "building": "국립외교원 청사",
  "address": "서울 서초구 남부순환로 2572",
  "jibun": "서초동 1376-2",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시 신축청사(2031년경)",
  "stage": "계획",
  "timing": "법 개정 후(2031년경)",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함(외교부 소속기관). 법 개정 후 추가 고시 예정.",
  "note": "2020년 8·4 대책 당시 이 부지에 600가구 공급 계획이 거론됐다가 중단됐고, 외교부 세종 이전 확정으로 주택공급 후보지로 다시 거론됩니다(대한경제 2026-10-16).",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "대한경제 「세종 이전 부처땅, 서울 주택공급 카드 부상」",
    "url": "https://www.cnews.co.kr/uhtml/view.jsp?idxno=202610141516434800584",
    "date": "2026-10-16"
   },
   {
    "name": "위키백과 — 국립외교원",
    "url": "https://ko.wikipedia.org/wiki/외교안보연구원",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.483772,
  "lng": 127.031187,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-33",
  "category": "중앙행정기관 세종 이전",
  "org": "북한인권기록센터(통일부)",
  "building": "이마빌딩 10층",
  "address": "서울 종로구 종로1길 42",
  "jibun": "미확인",
  "region": "서울",
  "tenure": "임차",
  "dest": "세종특별자치시 신축청사",
  "stage": "계획",
  "timing": "2031년까지",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함(통일부 소속기관, 2031년 신축청사 이전). 2026-11-24 고시에서는 제외.",
  "note": "공공데이터 기준 주소는 종로1길 42 이마빌딩 10층. 통일부 누리집 하단에는 정부서울청사 주소가 함께 표기됩니다.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "공공데이터 기반 사업장 정보 — 북한인권기록센터",
    "url": "https://qbt.purpleo.kr/article/9005",
    "date": "2026-07-01"
   },
   {
    "name": "머니투데이 「北인권기록물 보존대책없이 세종 이전부터…」",
    "url": "https://www.mt.co.kr/politics/2026/10/27/2026102710061783868",
    "date": "2026-10-27"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.573903,
  "lng": 126.978984,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-34",
  "category": "중앙행정기관 세종 이전",
  "org": "국방전산정보원",
  "building": "국방부 청사(용산)",
  "address": "서울 용산구 이태원로 22",
  "jibun": "용산동3가",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시",
  "stage": "계획",
  "timing": "법 개정 후(2031년경)",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함. 법 개정 후 추가 고시 예정(2026-11-24 고시 제외).",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "국방전산정보원 누리집",
    "url": "https://sdd.mnd.go.kr/dcia/index.do",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.533658,
  "lng": 126.977571,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-35",
  "category": "중앙행정기관 세종 이전",
  "org": "국방홍보원",
  "building": "국방부 청사(용산)",
  "address": "서울 용산구 이태원로 22",
  "jibun": "용산동3가",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시",
  "stage": "계획",
  "timing": "법 개정 후(2031년경)",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함. 법 개정 후 추가 고시 예정(2026-11-24 고시 제외).",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "국방홍보원 — 오시는 길",
    "url": "http://www.dema.mil.kr/web/dema/intro/map_st.do",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.533658,
  "lng": 126.977571,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-36",
  "category": "중앙행정기관 세종 이전",
  "org": "북한인권기록보존소(법무부)",
  "building": "정부과천청사 4동",
  "address": "경기 과천시 관문로 47",
  "jibun": "중앙동",
  "region": "경기",
  "tenure": "국유",
  "dest": "세종특별자치시 임차청사",
  "stage": "계획",
  "timing": "2027년(이전 대상 선정)",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함(법무부 소속기관). 2026-10-27 국정감사 자료에서 2027년 민간 임차청사 이전 대상으로 선정된 것으로 확인.",
  "note": "2023-08 정부과천청사 4동으로 환원한 뒤 2027년 다시 세종으로 이전을 추진합니다.",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "법무부 보도자료 「북한인권기록보존소 정상화를 위해 과천 청사로 환원」",
    "url": "https://www.moj.go.kr/bbs/moj/182/574382/artclView.do",
    "date": "2023-08-18"
   },
   {
    "name": "머니투데이 「北인권기록물 보존대책없이 세종 이전부터…」",
    "url": "https://www.mt.co.kr/politics/2026/10/27/2026102710061783868",
    "date": "2026-10-27"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.4278,
  "lng": 126.984816,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-37",
  "category": "중앙행정기관 세종 이전",
  "org": "이북5도위원회",
  "building": "이북5도위원회 청사",
  "address": "서울 종로구 비봉길 64",
  "jibun": "미확인",
  "region": "서울",
  "tenure": "국유",
  "dest": "세종특별자치시",
  "stage": "계획",
  "timing": "법 개정 후(2031년경)",
  "grade": "높음",
  "gradeBasis": "행안부 2026-10-13 이전 대상 44개 기관에 포함. 법 개정 후 추가 고시 예정(2026-11-24 고시 제외).",
  "sources": [
   {
    "name": "행정안전부 보도자료 「중앙행정기관 등의 이전계획 변경안 확정 고시」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=131216",
    "date": "2026-11-24"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   },
   {
    "name": "이북5도위원회 누리집",
    "url": "https://www.ibuk5do.go.kr/main.do",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.614238,
  "lng": 126.955918,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-38",
  "category": "2차 공공기관 지방이전 검토",
  "org": "한국은행",
  "building": "한국은행 본점(본관·통합별관)",
  "address": "서울 중구 남대문로 39",
  "jibun": "남대문로3가 110",
  "region": "서울",
  "tenure": "국유",
  "site": "22,327.6㎡",
  "floor": "98,797.2㎡",
  "areaNote": "통합별관 기준(2026-05-18 사용승인, 지하4층·지상16층). 대지면적 22,327.6㎡.",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 2026-12-16 보도에서 이전 대상 포함 가능성이 거론. 한국은행법 제7조는 주된 사무소를 서울특별시에 두도록 해 이전하려면 법 개정이 필요하고, 총재·노조가 반대 입장을 밝혔습니다.",
  "sources": [
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   },
   {
    "name": "한국은행 — 본부 오시는 길",
    "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200505",
    "date": "2026-12-20"
   },
   {
    "name": "디비리츠 빌드맵 — 남대문로3가 110 한국은행 통합별관",
    "url": "https://buildmap.dbritz.kr/parcel/1114011600101100000",
    "date": "2026-12-16"
   },
   {
    "name": "브릿지경제 「계룡건설, 한국은행 통합별관 건축공사 기공식」",
    "url": "https://www.viva100.com/article/201912264422465",
    "date": "2019-12-26"
   }
  ],
  "note": "",
  "lat": 37.562515,
  "lng": 126.979724,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "한국은행 강남본부 신축(역삼동 개발 부지)",
    "address": "서울 강남구 테헤란로 202 (역삼동 717)",
    "lat": 37.500605,
    "lng": 127.038096,
    "area": "대지 15,840㎡(4,792평) · 신축 연면적 86,757㎡(지하 2층~지상 17층)",
    "status": "개발중",
    "note": "기존 한국은행 강남본부(1991년 개점, 지하 2층~지상 11층, 연면적 45,864㎡)를 철거하고 지상 17층 업무시설과 데이터실(전산실) 별동으로 재건축. 2024-12 강남구 도시관리계획 결정·고시(일반상업지역, 건폐율 60% 이하·기준용적률 600% 이하), 2025-03-14 건축허가, 2026-05-26 착공, 2029년 말 준공 목표. 시공 삼성물산(총 공사비 약 5,469억원, 도급액 4,484억원), 설계 삼우건축, CM 한미글로벌(약 237억원). 2026년 공시지가 ㎡당 7,116만원·토지 합계 약 11,271.7억원(디비리츠 빌드맵). 2025-07부터 화폐교환 업무 중지, 대체근무지 아이콘 삼성빌딩.",
    "source_url": "https://buildmap.dbritz.kr/parcel/1168010100107170000",
    "sources": [
     {
      "name": "디비리츠 빌드맵 「강남구 역삼동 717 (논현로 432) 한국은행 강남본부 행사 지상 17층 업무시설 신축 착공」",
      "url": "https://buildmap.dbritz.kr/parcel/1168010100107170000",
      "date": "2026-12-16"
     },
     {
      "name": "IT조선 「[단독] 5천억 규모 한은 강남본부 재건축, 삼성물산 낙점」",
      "url": "https://it.chosun.com/news/articleView.html?idxno=2023092161754",
      "date": "2026-05-11"
     },
     {
      "name": "헤럴드경제 「[단독] “역삼역 금싸라기 땅”…한국은행 강남본부, 리모델링 가이드라인 정해졌다」",
      "url": "https://biz.heraldcorp.com/article/10015756",
      "date": "2024-12-14"
     },
     {
      "name": "디지털타임스 「한은, 본관 이어 강남본부도 재건축」",
      "url": "https://www.dt.co.kr/article/11668004",
      "date": "2025-05-28"
     },
     {
      "name": "대한경제 「‘한국은행 강남본부 신축’ 삼성물산 수의계약 가나」",
      "url": "https://www.dnews.co.kr/uhtml/view.jsp?idxno=202509231020514330645",
      "date": "2025-09-24"
     },
     {
      "name": "이데일리 「한은 강남본부, 다음달부터 화폐관련 업무 중단」",
      "url": "https://www.edaily.co.kr/News/Read?newsId=03237366642203360",
      "date": "2025-06-19"
     },
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치(테헤란로 202 → 역삼동 717)"
   },
   {
    "name": "한국은행 경기본부(광교 신청사)",
    "address": "경기 수원시 영통구 센트럴타운로 35 (이의동)",
    "lat": 37.289347,
    "lng": 127.055366,
    "area": "대지 4,778㎡ · 연면적 19,813㎡(지하 3층~지상 5층)",
    "status": "보유",
    "note": "2020-07 착공, 2023-03-15 준공, 2023-07 광교 경기융합타운 신청사로 이전(2023-08-30 이전 기념식). 기존 수원시 영화동 청사를 대체. 경인일보 2023-08-30 보도에는 2025년 하반기 서울 강남 IT센터가 이곳으로 이전해올 예정이라고 전함.",
    "source_url": "https://www.kihoilbo.co.kr/news/articleView.html?idxno=1047068",
    "sources": [
     {
      "name": "기호일보 「한은 경기본부 광교 경기융합타운 이전」",
      "url": "https://www.kihoilbo.co.kr/news/articleView.html?idxno=1047068",
      "date": "2023-08-30"
     },
     {
      "name": "경인일보 「50년 영화동 기억 ‘안녕’… 테이프 끊은 ‘광교 시대’」",
      "url": "https://www.kyeongin.com/article/1653616",
      "date": "2023-08-30"
     },
     {
      "name": "삼우종합건축사사무소 — 한국은행 경기본부 신축",
      "url": "https://www.samoo.com/kr/project/43695",
      "date": ""
     },
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ]
   },
   {
    "name": "한국은행 부산본부",
    "address": "부산광역시 남구 문현금융로 25 (문현동)",
    "lat": 35.145337,
    "lng": 129.064475,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부. 부산국제금융단지 내. 1층 화폐전시관 운영.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 대구경북본부",
    "address": "대구광역시 중구 동덕로 145 (동인동2가 80)",
    "lat": 35.867939,
    "lng": 128.603368,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부. 1층 화폐전시실 운영.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 목포본부",
    "address": "전라남도 목포시 영산로 109 (명륜동 3-1)",
    "lat": 34.792621,
    "lng": 126.386043,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 광주전남본부",
    "address": "광주광역시 서구 상무중앙로 126 (치평동 1202)",
    "lat": 35.158263,
    "lng": 126.850001,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 전북본부",
    "address": "전라북도 전주시 덕진구 팔달로 325 (진북동 301-3)",
    "lat": 35.829567,
    "lng": 127.139318,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 대전세종충남본부",
    "address": "대전광역시 서구 둔산북로 65 (둔산동 1377)",
    "lat": 36.356577,
    "lng": 127.38151,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 충북본부",
    "address": "충청북도 청주시 상당구 대성로 145 (수동 309-2)",
    "lat": 36.638678,
    "lng": 127.491559,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 강원본부",
    "address": "강원특별자치도 춘천시 중앙로 31 (중앙로1가 60-1)",
    "lat": 37.881972,
    "lng": 127.729014,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 인천본부",
    "address": "인천광역시 중구 인항로 10 (신흥동3가 7-208)",
    "lat": 37.457114,
    "lng": 126.630972,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 제주본부",
    "address": "제주특별자치도 제주시 복지로1길 20 (도남동)",
    "lat": 33.488079,
    "lng": 126.519782,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 경남본부",
    "address": "경상남도 창원시 성산구 원이대로 633 (신월동 94)",
    "lat": 35.226546,
    "lng": 128.684124,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 강릉본부",
    "address": "강원특별자치도 강릉시 경강로 2063 (성내동 3)",
    "lat": 37.753277,
    "lng": 128.893032,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 울산본부",
    "address": "울산광역시 남구 돋질로 52 (신정동 650-7)",
    "lat": 35.537325,
    "lng": 129.312384,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   },
   {
    "name": "한국은행 포항본부",
    "address": "경상북도 포항시 북구 중흥로 180 (죽도동 643-1)",
    "lat": 36.019497,
    "lng": 129.35622,
    "area": "미확인",
    "status": "보유",
    "note": "한국은행 지역본부.",
    "source_url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
    "sources": [
     {
      "name": "한국은행 — 지역본부 오시는 길",
      "url": "https://www.bok.or.kr/portal/main/contents.do?menuNo=200507",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 도로명 주소검색 일치"
   }
  ],
  "sub_assets_status": "확인 16건"
 },
 {
  "id": "gm-39",
  "category": "2차 공공기관 지방이전 검토",
  "org": "KDB산업은행",
  "building": "KDB산업은행 본점",
  "address": "서울 영등포구 은행로 14",
  "jibun": "여의도동",
  "region": "서울",
  "tenure": "",
  "site": "21,468㎡",
  "areaNote": "2022년 공시지가 기준 대지면적(뉴스투데이 2022-07-04)",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 3대 국책은행(산업·수출입·기업)으로 이전 후보로 거론. 설립법상 본점을 서울에 두도록 해 법 개정이 필요하고 노조가 반발합니다.",
  "sources": [
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   },
   {
    "name": "KDB산업은행 — 본점 안내",
    "url": "https://www.kdb.co.kr/CHBIBI19N00.act?_mnuId=IHIHIR0020",
    "date": "2026-12-20"
   },
   {
    "name": "뉴스투데이 「금융 공기업 본사 최대 면적 국민연금…땅값 1위 산업은행」",
    "url": "https://news2day.co.kr/article/20220701500298",
    "date": "2022-07-04"
   },
   {
    "name": "이코노미스트 「국책은행 어디로…2차 이전이 바꿀 지역 금융지도」",
    "url": "https://economist.co.kr/article/view/ecn202608260057",
    "date": "2026-09-07"
   }
  ],
  "floor": "미확인",
  "note": "",
  "lat": 37.527122,
  "lng": 126.920832,
  "asof": "2026-12-20",
  "sub_assets_note": "국회 정무위 자료 기준 2021-07 산업은행 보유 부동산은 전국 152곳 — 본점·IT센터·연수원·영업점을 제외한 130곳은 직원 합숙소(더벨 2021-05-04).",
  "sub_assets": [
   {
    "name": "KDB산업은행 연수원(산은아카데미)",
    "address": "경기 하남시 미사대로 350 (망월동 290-1)",
    "lat": 37.571559,
    "lng": 127.194959,
    "area": "부지 33,570㎡ · 건물 2,679㎡",
    "status": "보유",
    "note": "2004-07 개원. 하남 미사강변도시 내. 2011년 이투데이 보도 기준 부지 33,570㎡·건물 2,679㎡.",
    "source_url": "https://www.etoday.co.kr/news/view/504301",
    "sources": [
     {
      "name": "이투데이 「하남 보금자리 노른자위 ‘산업銀 연수원’ 존치되나」",
      "url": "https://www.etoday.co.kr/news/view/504301",
      "date": "2011-11-14"
     }
    ]
   },
   {
    "name": "KDB산업은행 IT센터",
    "address": "경기 하남시 미사강변한강로 177 (망월동 836-1)",
    "lat": 37.574082,
    "lng": 127.194556,
    "area": "연면적 약 1만 7,400평(지하 3층~지상 10층, 2015년 계획 기준)",
    "status": "보유",
    "note": "2015년 착공 계획 당시 부지 5,100평·연면적 1만 7,400평·지하 3층~지상 10층으로 발표. 기존 여의도 별관 데이터센터를 대체하는 IT센터.",
    "source_url": "https://www.ddaily.co.kr/page/view/2015071507171851114",
    "sources": [
     {
      "name": "디지털데일리 「산업은행, 메머드급 IT센터 구축 본격화 …2018년 가동 목표」",
      "url": "https://www.ddaily.co.kr/page/view/2015071507171851114",
      "date": "2015-07-15"
     }
    ]
   },
   {
    "name": "부산 문현금융단지 신사옥(본점 이전) 추진 — 사실상 중단",
    "address": "부산 남구 문현동 문현금융단지 내 일반용지(약 5,330평)",
    "lat": null,
    "lng": null,
    "area": "부지 약 5,330평 · 지상 45층 규모",
    "status": "추진 중단(사실상 백지화)",
    "note": "부산시가 BIFC 3단계 인접 일반용지에 45층 신사옥 건립을 제안했다. 2023-07 산업은행이 전 기능 부산 이전 계획을 금융위에 보고했으나, 2024-12 비상계엄·탄핵 정국 이후 2025년 신년 조직개편에서 관련 부서·인력 확대가 없었고 대통령 선거 과정에서 부산 이전 반대 입장이 나오며 사실상 중단됐다.",
    "source_url": "http://www.kookje.co.kr/news2011/asp/newsbody.asp?code=0200&key=20221208.22003002193",
    "sources": [
     {
      "name": "국제신문 「산업은행 부산사옥 논의 착수…내년 초 이전기관 지정」",
      "url": "http://www.kookje.co.kr/news2011/asp/newsbody.asp?code=0200&key=20221208.22003002193",
      "date": "2022-12-07"
     },
     {
      "name": "연합뉴스 「산업은행 “전 기능 부산 이전”…노조 “10년간 7조원 손실”」",
      "url": "https://www.yna.co.kr/view/AKR20230727113252002",
      "date": "2023-07-27"
     },
     {
      "name": "뉴데일리 「산업은행, 부산 이전 올스톱… 백지화 수순 밟나」",
      "url": "https://biz.newdaily.co.kr/site/data/html/2025/01/08/2025010800196.html",
      "date": "2025-01-08"
     }
    ],
    "coordNote": null,
    "deal_type": "개발·신축(본점 이전)",
    "amount": "총사업비 약 4,000억원",
    "timeline": "2022-12 부산시 제안 → 2023-05 국토부 이전공공기관 지정 고시 → 2023-07 전 기능 이전 방안 보고 → 2025-01 부산 이전 올스톱",
    "recent_id": "pra-54",
    "badge": "cancel",
    "badge_label": "취소·중단",
    "badge_cls": "cancel"
   }
  ],
  "sub_assets_status": "확인 3건"
 },
 {
  "id": "gm-40",
  "category": "2차 공공기관 지방이전 검토",
  "org": "한국수출입은행",
  "building": "한국수출입은행 본점",
  "address": "서울 영등포구 은행로 38",
  "jibun": "여의도동 16-1",
  "region": "서울",
  "tenure": "",
  "site": "9,110㎡",
  "floor": "34,110.6㎡",
  "areaNote": "건축도시정책정보센터(AURUM) 공개값",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 3대 국책은행으로 이전 후보 거론. 설립법상 본점 서울 규정으로 법 개정이 필요합니다.",
  "sources": [
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   },
   {
    "name": "건축도시정책정보센터(AURUM) — 한국수출입은행 본점",
    "url": "http://www.aurum.re.kr/Bits/BuildingDoc.aspx?mm=4&num=361&ss=1",
    "date": ""
   },
   {
    "name": "한국수출입은행 — 본점 오시는 길",
    "url": "https://koreaeximgo.com/HPHKBI055M01",
    "date": "2026-12-20"
   },
   {
    "name": "이코노미스트 「국책은행 어디로…2차 이전이 바꿀 지역 금융지도」",
    "url": "https://economist.co.kr/article/view/ecn202608260057",
    "date": "2026-09-07"
   }
  ],
  "note": "",
  "lat": 37.528637,
  "lng": 126.923399,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "한국수출입은행 인재개발원(연수원)",
    "address": "경기 용인시 기흥구 동백죽전대로 219",
    "lat": 37.260967,
    "lng": 127.155601,
    "area": "연면적 약 1,000평(지하 1층~지상 3층, 100명 수용)",
    "status": "보유",
    "note": "2004-10 개원(옛 국제화 인력개발센터 개축). 초당역 도보 5분.",
    "source_url": "https://koreaeximgo.com/HPHKBI063M01",
    "sources": [
     {
      "name": "한국수출입은행 — 영업점안내(인재개발원)",
      "url": "https://koreaeximgo.com/HPHKBI063M01",
      "date": "2026-12-23"
     },
     {
      "name": "문화일보 「수출입銀 ‘인재개발원’ 개원」",
      "url": "https://www.munhwa.com/article/10476538",
      "date": "2004-10-23"
     }
    ]
   },
   {
    "name": "수은 IT센터 신축(용인 인재개발원 부지)",
    "address": "경기 용인시 기흥구 동백죽전대로 219 (중동 39-1)",
    "lat": 37.262019,
    "lng": 127.157443,
    "area": "부지 9,877㎡ · 지상 3층 전산동 + 지하 1층~지상 4층 업무동",
    "status": "준공(2025-05 사용승인·2025-06-25 개소)",
    "note": "수은 인재개발원 부지 내 IT센터. 녹색건축인증 우수 등급, 에너지효율 1++ 등급을 받았다. 기존 gov_move_enriched gm-40의 sub_asset ‘한국수출입은행 인재개발원(연수원)’(경기 용인시 기흥구 동백죽전대로 219) 부지 안에 신축한 별도 건물이다.",
    "source_url": "https://www.newspim.com/news/view/20250626000075",
    "sources": [
     {
      "name": "뉴스핌 「수출입銀, 50년 디지털 미래 전진기지 ‘IT센터’ 개소」",
      "url": "https://www.newspim.com/news/view/20250626000075",
      "date": "2025-06-26"
     }
    ],
    "coordNote": "카카오 키워드 검색 일치(한국수출입은행 IT센터, 동백죽전대로 219)",
    "deal_type": "개발·신축",
    "amount": "미확인",
    "timeline": "2019 부지 선정 → 2023 착공 → 2025-05 용인시 사용승인 → 2025-06-25 개소식",
    "recent_id": "pra-55",
    "badge": "done",
    "badge_label": "준공·완료",
    "badge_cls": "done"
   }
  ],
  "sub_assets_status": "확인 2건"
 },
 {
  "id": "gm-41",
  "category": "2차 공공기관 지방이전 검토",
  "org": "IBK기업은행",
  "building": "IBK기업은행 본점",
  "address": "서울 중구 을지로 79",
  "jibun": "을지로2가 50",
  "region": "서울",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 3대 국책은행 중 하나로 이전 후보 거론 — 대구·대전 등 지자체 유치 경쟁이 가장 치열한 기관. 설립법상 본점 서울 규정으로 법 개정이 필요합니다.",
  "note": "맞은편 IBK파이낸스타워(을지로 82)도 함께 사용합니다.",
  "sources": [
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   },
   {
    "name": "IBK기업은행 — 본부안내",
    "url": "https://kiupbank.ttmap.co.kr/list.jsp?menu=6",
    "date": "2026-12-20"
   },
   {
    "name": "이코노미스트 「국책은행 어디로…2차 이전이 바꿀 지역 금융지도」",
    "url": "https://economist.co.kr/article/view/ecn202608260057",
    "date": "2026-09-07"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.566494,
  "lng": 126.986565,
  "asof": "2026-12-20",
  "sub_assets_note": "2025-04 유휴 부동산 4곳 매각 추진 — 옛 목포지점 36억원·수성트럼프월드지점 33억원·성남IT지점 14억원·용인 수지지점 26억원, 합계 약 110억원(아주경제 2025-04-16, 조선비즈 2025-04-28).",
  "sub_assets": [
   {
    "name": "IBK파이낸스타워",
    "address": "서울 중구 을지로 82 (을지로2가)",
    "lat": 37.565671,
    "lng": 126.987128,
    "area": "미확인",
    "status": "보유",
    "note": "본점(을지로 79) 맞은편 빌딩으로 함께 사용.",
    "source_url": "https://kiupbank.ttmap.co.kr/list.jsp?menu=6",
    "sources": [
     {
      "name": "IBK기업은행 — 본부안내",
      "url": "https://kiupbank.ttmap.co.kr/list.jsp?menu=6",
      "date": "2026-12-20"
     }
    ]
   }
  ],
  "sub_assets_status": "확인 1건"
 },
 {
  "id": "gm-42",
  "category": "2차 공공기관 지방이전 검토",
  "org": "NH농협중앙회",
  "building": "농협중앙회 본관",
  "address": "서울 중구 새문안로 16",
  "jibun": "충정로1가",
  "region": "서울",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 2차 지방이전 후보로 거론되며 전북 등이 유치를 희망하고 있습니다.",
  "sources": [
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   },
   {
    "name": "NH농협 — 찾아오시는 길",
    "url": "https://nonghyup.com/siteusageinfo/contactus.do",
    "date": "2026-12-20"
   },
   {
    "name": "아주경제 「수도권 공공기관 본사 168곳…2차 이전이 도심 주택공급으로 이어질까」",
    "url": "https://www.ajunews.com/view/20260906140016011",
    "date": "2026-09-06"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.566479,
  "lng": 126.968561,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-43",
  "category": "2차 공공기관 지방이전 검토",
  "org": "한국마사회",
  "building": "한국마사회 본사(렛츠런파크 서울)",
  "address": "경기 과천시 경마공원대로 107",
  "jibun": "주암동",
  "region": "경기",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 1·29 도심 주택공급 대책에서 과천 경마장·방첩사 부지에 9,800호 공급 계획이 발표되며 이전 가능성이 거론되고 있습니다.",
  "note": "과천 경마장 부지(방첩사 포함) 9,800호 공급 계획(2026-01-29).",
  "sources": [
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   },
   {
    "name": "한국마사회 — 오시는 길",
    "url": "https://m.kra.co.kr/comp/view/information/seoulMap.do",
    "date": "2026-12-20"
   },
   {
    "name": "뉴시스 「1·29대책 부지 과천 경마장·태릉CC 2029년 착공[8·13대책]」",
    "url": "https://www.newsis.com/view/NISX20260813_0003747486",
    "date": "2026-08-13"
   },
   {
    "name": "대한민국 정책브리핑 「서울 유휴부지 등에 6만 가구 짓는다…청년·신혼부부에 중점 공급」",
    "url": "https://www.korea.kr/news/policyNewsView.do?newsId=148958780",
    "date": "2026-01-29"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.441216,
  "lng": 127.016294,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "서초동 부지(옛 장외발매소 후보지)",
    "address": "서울 서초구 서초동 일원 (구체 지번 미확인)",
    "lat": null,
    "lng": null,
    "area": "1,400㎡",
    "status": "매각 완료",
    "note": "삼성전자판매에 임대 후 공공기관 혁신계획에 따라 매각 추진. 2023-08 최초 최저입찰가 1,722억원으로 공매, 6회 유찰 후 2024-12 7차 입찰에서 1,367억원에 매각(최초 평가액 대비 -20.6%). 토지는 마사회, 건물은 삼성전자판매 소유.",
    "source_url": "http://www.srtimes.kr/news/articleView.html?idxno=210581",
    "sources": [
     {
      "name": "SR타임스 「[기획] 전환점 앞둔 한국마사회, 풀어야 할 ‘숙제’…③부실한 자산 효율화」",
      "url": "http://www.srtimes.kr/news/articleView.html?idxno=210581",
      "date": "2026-08-26"
     },
     {
      "name": "매일경제 「“마사회 서초동 땅 팝니다”…공기업 허리띠 졸라맨다더니 정말이네」",
      "url": "https://www.mk.co.kr/news/economy/10498186",
      "date": "2022-10-21"
     }
    ]
   },
   {
    "name": "용산구 한강로동 사옥",
    "address": "서울 용산구 한강로동 일원 (구체 지번 미확인)",
    "lat": null,
    "lng": null,
    "area": "건물 18,213㎡",
    "status": "매각 추진",
    "note": "2022년 공공기관 자산 효율화 계획에 2025년 매각(980억원) 대상으로 제출.",
    "source_url": "https://www.mk.co.kr/news/economy/10498186",
    "sources": [
     {
      "name": "매일경제 「“마사회 서초동 땅 팝니다”…공기업 허리띠 졸라맨다더니 정말이네」",
      "url": "https://www.mk.co.kr/news/economy/10498186",
      "date": "2022-10-21"
     },
     {
      "name": "연합뉴스 「용산·서초·분당서 공공기관 토지·건물 매물로 나온다」",
      "url": "https://www.yna.co.kr/view/AKR20221106017000002",
      "date": "2022-11-07"
     }
    ]
   },
   {
    "name": "한국마사회 장학관(옛 장외발매소)",
    "address": "서울 용산구 청파로 52",
    "lat": 37.532258,
    "lng": 126.957198,
    "area": "미확인",
    "status": "보유(장학관 활용)",
    "note": "옛 마권 장외발매소 건물을 2019년 농어업인 자녀 대학생 장학시설(기숙사)로 전환. 2026-08 보도 기준 탁상가액 1,100억원대.",
    "source_url": "http://www.srtimes.kr/news/articleView.html?idxno=210581",
    "sources": [
     {
      "name": "SR타임스 「[기획] 전환점 앞둔 한국마사회, 풀어야 할 ‘숙제’…③부실한 자산 효율화」",
      "url": "http://www.srtimes.kr/news/articleView.html?idxno=210581",
      "date": "2026-08-26"
     }
    ],
    "coordNote": "카카오 키워드 검색(한국마사회 장학관) 일치"
   },
   {
    "name": "렛츠런파크 부산경남",
    "address": "부산광역시 강서구 가락대로 929",
    "lat": 35.156516,
    "lng": 128.875264,
    "area": "미확인",
    "status": "보유",
    "note": "부산·경남 권역 경마공원.",
    "source_url": "https://www.kra.co.kr",
    "sources": [
     {
      "name": "한국마사회 — 렛츠런파크 부산경남",
      "url": "https://www.kra.co.kr",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 키워드 검색 일치"
   },
   {
    "name": "렛츠런파크 영천",
    "address": "경상북도 영천시 금호읍 경마공원로 1",
    "lat": 35.948203,
    "lng": 128.867929,
    "area": "미확인",
    "status": "보유",
    "note": "경북 영천 경마공원 — 2026년 개장 준비(권역형 순회경마 도입).",
    "source_url": "http://www.srtimes.kr/news/articleView.html?idxno=210581",
    "sources": [
     {
      "name": "SR타임스 「[기획] 전환점 앞둔 한국마사회, 풀어야 할 ‘숙제’…③부실한 자산 효율화」",
      "url": "http://www.srtimes.kr/news/articleView.html?idxno=210581",
      "date": "2026-08-26"
     }
    ],
    "coordNote": "카카오 키워드 검색 일치"
   },
   {
    "name": "렛츠런파크 제주",
    "address": "제주특별자치도 제주시 애월읍 평화로 2144",
    "lat": 33.408248,
    "lng": 126.398077,
    "area": "미확인",
    "status": "보유",
    "note": "제주 경마공원.",
    "source_url": "https://www.kra.co.kr",
    "sources": [
     {
      "name": "한국마사회 — 렛츠런파크 제주",
      "url": "https://www.kra.co.kr",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 키워드 검색 일치"
   }
  ],
  "sub_assets_status": "확인 6건"
 },
 {
  "id": "gm-44",
  "category": "2차 공공기관 지방이전 검토",
  "org": "금융감독원",
  "building": "금융감독원 서울 본원",
  "address": "서울 영등포구 여의대로 38",
  "jibun": "여의도동",
  "region": "서울",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 금융당국 이전이 2차 지방이전 의제로 거론. 다만 2026-12-09 매일경제 보도에서는 \"금융감독원과 국책은행 3사는 서울에 남을 가능성이 크다\"고 전했고, 국토부는 이를 확인하지 않았습니다.",
  "sources": [
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   },
   {
    "name": "금융감독원 — 서울본원",
    "url": "https://www.fss.or.kr/fss/main/contents.do?menuNo=200248",
    "date": "2026-12-20"
   },
   {
    "name": "국토교통부 보도해명자료 「2차 공공기관 지방이전 계획의 발표 시기 및 종전부동산 처리 방안은 확정된 바 없습니다」",
    "url": "https://www.korea.kr/common/download.do?fileId=198607125&tblKey=PMN",
    "date": "2026-12-10"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.523083,
  "lng": 126.921422,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-45",
  "category": "2차 공공기관 지방이전 검토",
  "org": "예금보험공사",
  "building": "예금보험공사 본사",
  "address": "서울 중구 청계천로 30",
  "jibun": "다동",
  "region": "서울",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 금융 관련 공공기관 이전 후보로 거론됩니다.",
  "sources": [
   {
    "name": "예금보험공사 — 찾아오시는 길",
    "url": "https://www.kdic.or.kr/di/pbcritrd/PbcrPath/selectScrn.do",
    "date": "2026-12-20"
   },
   {
    "name": "이코노미스트 「국책은행 어디로…2차 이전이 바꿀 지역 금융지도」",
    "url": "https://economist.co.kr/article/view/ecn202608260057",
    "date": "2026-09-07"
   },
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.56853,
  "lng": 126.980804,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "예금보험공사 본사 1층 로비 리모델링(30주년 기념 공간 개편)",
    "address": "서울 중구 청계천로 30 (다동 33)",
    "lat": 37.568448,
    "lng": 126.980744,
    "area": "본사 연면적 37,033.17㎡ · 지하 6층~지상 19층 (1994년 준공)",
    "status": "완료(2026-03-23 오픈)",
    "note": "창립 30주년 기념사업의 하나로 1층 로비를 역사문화공간으로 개선했다. 1층에 커피전문점과 은행이 입점했다.",
    "source_url": "https://kdicwebzine.or.kr/vol58/sub_1_03.html",
    "sources": [
     {
      "name": "예보 웹진 KDIC ARCHIVE 2026 Vol.58 「30년의 기억, 미래를 준비하다」",
      "url": "https://kdicwebzine.or.kr/vol58/sub_1_03.html",
      "date": "2026"
     },
     {
      "name": "예금보험공사 청사현황 및 시설사용 안내",
      "url": "https://www.kdic.or.kr/di/bzpblnt/selectGovPstaFcltUtztnGudn.do",
      "date": null
     }
    ],
    "coordNote": "카카오 키워드 검색 일치(예금보험공사 본사, 청계천로 30)",
    "deal_type": "리모델링",
    "amount": "미확인",
    "timeline": "2024 하반기 설계 → 2025 하반기 공사 → 2026-03 완료·오픈",
    "recent_id": "pra-56",
    "badge": "done",
    "badge_label": "준공·완료",
    "badge_cls": "done"
   }
  ],
  "sub_assets_status": "확인 1건"
 },
 {
  "id": "gm-46",
  "category": "2차 공공기관 지방이전 검토",
  "org": "한국무역보험공사",
  "building": "한국무역보험공사 본사",
  "address": "서울 종로구 종로 14",
  "jibun": "서린동",
  "region": "서울",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 금융 관련 공공기관 이전 후보로 거론됩니다.",
  "sources": [
   {
    "name": "한국무역보험공사 — 본사",
    "url": "https://www.ksure.or.kr/rh-kr/cntnts/i-80/web.do",
    "date": "2026-12-20"
   },
   {
    "name": "이코노미스트 「국책은행 어디로…2차 이전이 바꿀 지역 금융지도」",
    "url": "https://economist.co.kr/article/view/ecn202608260057",
    "date": "2026-09-07"
   },
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.569812,
  "lng": 126.978862,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-47",
  "category": "2차 공공기관 지방이전 검토",
  "org": "대한무역투자진흥공사(KOTRA)",
  "building": "KOTRA 본사",
  "address": "서울 서초구 헌릉로 13",
  "jibun": "염곡동",
  "region": "서울",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 경남 등 지자체가 유치 대상으로 언급하고 있습니다.",
  "sources": [
   {
    "name": "KOTRA — 본사",
    "url": "https://www.kotra.or.kr/subList/20000005824?tabid=12547",
    "date": "2026-12-20"
   },
   {
    "name": "아주경제 「수도권 공공기관 본사 168곳…2차 이전이 도심 주택공급으로 이어질까」",
    "url": "https://www.ajunews.com/view/20260906140016011",
    "date": "2026-09-06"
   },
   {
    "name": "뉴스핌 「공공기관을 잡아라…전국 혁신도시 2차 유치전 불붙었다」",
    "url": "https://www.newspim.com/news/view/20260903001148",
    "date": "2026-09-03"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.465123,
  "lng": 127.044751,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-48",
  "category": "2차 공공기관 지방이전 검토",
  "org": "한국공항공사",
  "building": "한국공항공사 본사",
  "address": "서울 강서구 하늘길 78",
  "jibun": "과해동 676",
  "region": "서울",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 충북·제주 등 지자체가 유치 대상으로 언급하고 있습니다.",
  "sources": [
   {
    "name": "한국민족문화대백과사전 — 한국공항공사",
    "url": "https://encykorea.aks.ac.kr/Article/E0061055",
    "date": "2023-02-07"
   },
   {
    "name": "아주경제 「수도권 공공기관 본사 168곳…2차 이전이 도심 주택공급으로 이어질까」",
    "url": "https://www.ajunews.com/view/20260906140016011",
    "date": "2026-09-06"
   },
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.560902,
  "lng": 126.799711,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-49",
  "category": "2차 공공기관 지방이전 검토",
  "org": "한국학중앙연구원",
  "building": "한국학중앙연구원(분당 캠퍼스)",
  "address": "경기 성남시 분당구 하오개로 323",
  "jibun": "운중동 490-8",
  "region": "경기",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 2차 이전 대상에 포함될 가능성이 거론되는 기관 중 하나로, 성남 분당 부지의 활용 논의 가능성이 언급됩니다.",
  "sources": [
   {
    "name": "한국학중앙연구원 — 찾아오시는길",
    "url": "https://www.aks.ac.kr/com/cmm/EgovContentView.do?lang=kor&menuNo=5010181000",
    "date": "2026-12-20"
   },
   {
    "name": "아주경제 「수도권 공공기관 본사 168곳…2차 이전이 도심 주택공급으로 이어질까」",
    "url": "https://www.ajunews.com/view/20260906140016011",
    "date": "2026-09-06"
   },
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.391826,
  "lng": 127.055645,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-50",
  "category": "2차 공공기관 지방이전 검토",
  "org": "한국투자공사(KIC)",
  "building": "스테이트타워 남산 15·17~19층(임차)",
  "address": "서울 중구 퇴계로 100",
  "jibun": "회현동",
  "region": "서울",
  "tenure": "임차",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 전북 등 지자체가 유치 대상으로 언급하고 있습니다.",
  "sources": [
   {
    "name": "한국투자공사 — 찾아오시는 길",
    "url": "https://www.kic.kr/ko/about-kic/location",
    "date": "2026-12-20"
   },
   {
    "name": "이코노미스트 「국책은행 어디로…2차 이전이 바꿀 지역 금융지도」",
    "url": "https://economist.co.kr/article/view/ecn202608260057",
    "date": "2026-09-07"
   },
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.560207,
  "lng": 126.982926,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-51",
  "category": "2차 공공기관 지방이전 검토",
  "org": "서민금융진흥원",
  "building": "프레스센터 4~5층(임차)",
  "address": "서울 중구 세종대로 124",
  "jibun": "태평로1가",
  "region": "서울",
  "tenure": "임차",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 금융 관련 공공기관 이전 후보로 거론됩니다. 주소는 2019년 알리오 기준으로 현행 여부는 미확인.",
  "sources": [
   {
    "name": "공공기관 본사 위치 정리(알리오 기준)",
    "url": "https://m.blog.naver.com/bandclinic/221452432498",
    "date": "2019-01-27"
   },
   {
    "name": "이코노미스트 「국책은행 어디로…2차 이전이 바꿀 지역 금융지도」",
    "url": "https://economist.co.kr/article/view/ecn202608260057",
    "date": "2026-09-07"
   },
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.56742,
  "lng": 126.977874,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-52",
  "category": "2차 공공기관 지방이전 검토",
  "org": "한국벤처투자",
  "building": "서초대로45길 16, 5층(임차)",
  "address": "서울 서초구 서초대로45길 16",
  "jibun": "서초동",
  "region": "서울",
  "tenure": "임차",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 금융 관련 공공기관 이전 후보로 거론됩니다. 주소는 2019년 알리오 기준으로 현행 여부는 미확인.",
  "sources": [
   {
    "name": "공공기관 본사 위치 정리(알리오 기준)",
    "url": "https://m.blog.naver.com/bandclinic/221452432498",
    "date": "2019-01-27"
   },
   {
    "name": "이코노미스트 「국책은행 어디로…2차 이전이 바꿀 지역 금융지도」",
    "url": "https://economist.co.kr/article/view/ecn202608260057",
    "date": "2026-09-07"
   },
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.493906,
  "lng": 127.009273,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-53",
  "category": "2차 공공기관 지방이전 검토",
  "org": "수협중앙회",
  "building": "수협중앙회 본사",
  "address": "서울 송파구 오금로 62",
  "jibun": "오금동",
  "region": "서울",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 광주·전남 등 지자체가 유치를 희망하고 있습니다.",
  "sources": [
   {
    "name": "수협중앙회 — 오시는 길",
    "url": "https://suhyup.co.kr/suhyup/198/subview.do",
    "date": "2026-12-20"
   },
   {
    "name": "뉴스핌 「공공기관을 잡아라…전국 혁신도시 2차 유치전 불붙었다」",
    "url": "https://www.newspim.com/news/view/20260903001148",
    "date": "2026-09-03"
   },
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.516382,
  "lng": 127.105479,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-54",
  "category": "2차 공공기관 지방이전 검토",
  "org": "새마을금고중앙회",
  "building": "새마을금고중앙회 빌딩",
  "address": "서울 강남구 봉은사로114길 20",
  "jibun": "삼성동 164",
  "region": "서울",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 금융 관련 기관 이전 검토 대상범위에서 거론됩니다.",
  "sources": [
   {
    "name": "새마을금고 — 지점소개",
    "url": "https://www.kfcc.co.kr/map/locationOfKFCC.do",
    "date": "2026-12-20"
   },
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.513752,
  "lng": 127.065359,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-55",
  "category": "2차 공공기관 지방이전 검토",
  "org": "한국지역난방공사",
  "building": "한국지역난방공사 본사",
  "address": "경기 성남시 분당구 분당로 368",
  "jibun": "분당동",
  "region": "경기",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 충북 등 지자체가 유치 대상으로 언급하고 있습니다.",
  "sources": [
   {
    "name": "국가환경교육센터 — 환경분야 산하기관",
    "url": "https://www.keep.go.kr/front/envOrg/envAffiOrgList.html",
    "date": "2026-12-20"
   },
   {
    "name": "아주경제 「수도권 공공기관 본사 168곳…2차 이전이 도심 주택공급으로 이어질까」",
    "url": "https://www.ajunews.com/view/20260906140016011",
    "date": "2026-09-06"
   },
   {
    "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표…」",
    "url": "https://www.yna.co.kr/view/AKR20261216176200003",
    "date": "2026-12-16"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.365231,
  "lng": 127.147068,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "수서 열원부지(옛 교육훈련실 부지)",
    "address": "서울 강남구 수서동 일원 (구체 지번 미확인)",
    "lat": null,
    "lng": null,
    "area": "6,600㎡",
    "status": "매각 추진",
    "note": "2022년 공공기관 자산 효율화 계획에 2025년 하반기 매각 대상으로 제출(500억원 상당). SRT 수서역·삼성서울병원 인접.",
    "source_url": "https://www.yna.co.kr/view/AKR20221106017000002",
    "sources": [
     {
      "name": "연합뉴스 「용산·서초·분당서 공공기관 토지·건물 매물로 나온다」",
      "url": "https://www.yna.co.kr/view/AKR20221106017000002",
      "date": "2022-11-07"
     },
     {
      "name": "뉴스핌 「[국감] 지역난방공사, 1135억 알짜 부동산 헐값 매각 우려…개발잠재력 외면」",
      "url": "https://ir.newspim.com/news/view/20221020000350",
      "date": "2022-10-20"
     }
    ]
   },
   {
    "name": "미래개발원(용인 기흥)",
    "address": "경기 용인시 기흥구 일원 (구체 지번 미확인)",
    "lat": null,
    "lng": null,
    "area": "미확인",
    "status": "매각 추진",
    "note": "유휴부동산 5건(1,135억원) 중 1건 — 미래개발원 토지·건물 매각예상가 402억원(2022-10 보도).",
    "source_url": "https://www.newsfreezone.co.kr/news/articleView.html?idxno=413551",
    "sources": [
     {
      "name": "뉴스프리존 「공기업 강남·송파 등 ‘노른자땅’ 졸속 매각, ‘큰 손’에게만 혜택?」",
      "url": "https://www.newsfreezone.co.kr/news/articleView.html?idxno=413551",
      "date": "2022-10-03"
     }
    ]
   }
  ],
  "sub_assets_status": "확인 2건"
 },
 {
  "id": "gm-56",
  "category": "2차 공공기관 지방이전 검토",
  "org": "한국환경공단",
  "building": "한국환경공단 본사(종합환경연구단지)",
  "address": "인천 서구 환경로 42",
  "jibun": "경서동",
  "region": "인천",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 경남·충북 등 지자체가 유치 대상으로 언급하고 있습니다.",
  "sources": [
   {
    "name": "국가환경교육센터 — 환경분야 산하기관",
    "url": "https://www.keep.go.kr/front/envOrg/envAffiOrgList.html",
    "date": "2026-12-20"
   },
   {
    "name": "아주경제 「수도권 공공기관 본사 168곳…2차 이전이 도심 주택공급으로 이어질까」",
    "url": "https://www.ajunews.com/view/20260906140016011",
    "date": "2026-09-06"
   },
   {
    "name": "뉴스핌 「공공기관을 잡아라…전국 혁신도시 2차 유치전 불붙었다」",
    "url": "https://www.newspim.com/news/view/20260903001148",
    "date": "2026-09-03"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.569139,
  "lng": 126.638534,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-57",
  "category": "2차 공공기관 지방이전 검토",
  "org": "국민체육진흥공단",
  "building": "올림픽회관",
  "address": "서울 송파구 올림픽로 424",
  "jibun": "방이동",
  "region": "서울",
  "tenure": "",
  "dest": "미정",
  "stage": "계획",
  "timing": "미정(2026-12-23 발표 예정)",
  "grade": "검토 중",
  "gradeBasis": "2차 공공기관 지방이전 추진 방향(2026-09-03)에서 수도권 공공기관 350여 곳을 검토 대상으로 발표. 2026-12-23 제2차 공공기관 지방이전 계획 발표 예정으로, 아직 이전 대상·지역은 확정되지 않았습니다. 충북 등 지자체가 유치 대상으로 언급하고 있습니다.",
  "sources": [
   {
    "name": "국민체육진흥공단 — 본부 찾아오시는길",
    "url": "https://www.kspo.or.kr/kspo/main/contents.do?menuNo=200207",
    "date": "2026-12-20"
   },
   {
    "name": "아주경제 「수도권 공공기관 본사 168곳…2차 이전이 도심 주택공급으로 이어질까」",
    "url": "https://www.ajunews.com/view/20260906140016011",
    "date": "2026-09-06"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.520487,
  "lng": 127.11569,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-58",
  "category": "주택공급 연계 이전",
  "org": "한국국방연구원(KIDA)",
  "building": "한국국방연구원 청사",
  "address": "서울 동대문구 회기로 37",
  "jibun": "청량리동 산 5-7",
  "region": "서울",
  "tenure": "국유",
  "site": "약 55,000㎡",
  "areaNote": "한국국방연구원·한국경제발전전시관 합산 부지(1·29 대책)",
  "dest": "미정 (부지에 1,500가구 주택공급)",
  "stage": "계획",
  "timing": "2028년 상반기까지 이전, 2029년 착공 목표",
  "grade": "높음",
  "gradeBasis": "정부 1·29 도심 주택공급 대책 — 한국국방연구원·한국경제발전전시관 부지 55,000㎡에 1,500가구 공급, 2028년 상반기까지 이전. 8·13 대책 후속으로 올해 안에 이전 계획 수립 방침.",
  "sources": [
   {
    "name": "대한민국 정책브리핑 「서울 유휴부지 등에 6만 가구 짓는다…청년·신혼부부에 중점 공급」",
    "url": "https://www.korea.kr/news/policyNewsView.do?newsId=148958780",
    "date": "2026-01-29"
   },
   {
    "name": "뉴스핌 「[1·29 공급대책] 동대문·은평 연구단지에 청년주거 타운 2800가구 조성」",
    "url": "https://www.newspim.com/news/view/20260129000252",
    "date": "2026-01-29"
   },
   {
    "name": "뉴시스 「1·29대책 부지 과천 경마장·태릉CC 2029년 착공[8·13대책]」",
    "url": "https://www.newsis.com/view/NISX20260813_0003747486",
    "date": "2026-08-13"
   }
  ],
  "floor": "미확인",
  "note": "",
  "lat": 37.591571,
  "lng": 127.04007,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-59",
  "category": "주택공급 연계 이전",
  "org": "한국경제발전전시관",
  "building": "한국경제발전전시관(글로벌지식협력단지)",
  "address": "서울 동대문구 회기로 47",
  "jibun": "청량리동",
  "region": "서울",
  "tenure": "국유",
  "site": "약 55,000㎡",
  "areaNote": "한국국방연구원·한국경제발전전시관 합산 부지(1·29 대책)",
  "dest": "미정 (부지에 1,500가구 주택공급)",
  "stage": "계획",
  "timing": "2028년 상반기까지 이전, 2029년 착공 목표",
  "grade": "높음",
  "gradeBasis": "정부 1·29 도심 주택공급 대책 — 한국국방연구원과 함께 이전해 1,500가구 공급. 8·13 대책 후속으로 올해 안에 이전 계획 수립 방침.",
  "sources": [
   {
    "name": "대한민국 정책브리핑 「서울 유휴부지 등에 6만 가구 짓는다…청년·신혼부부에 중점 공급」",
    "url": "https://www.korea.kr/news/policyNewsView.do?newsId=148958780",
    "date": "2026-01-29"
   },
   {
    "name": "뉴스핌 「[1·29 공급대책] 동대문·은평 연구단지에 청년주거 타운 2800가구 조성」",
    "url": "https://www.newspim.com/news/view/20260129000252",
    "date": "2026-01-29"
   },
   {
    "name": "뉴시스 「1·29대책 부지 과천 경마장·태릉CC 2029년 착공[8·13대책]」",
    "url": "https://www.newsis.com/view/NISX20260813_0003747486",
    "date": "2026-08-13"
   },
   {
    "name": "동대문구 문화관광 — 한국경제발전전시관",
    "url": "https://www.ddm.go.kr/tour/selectTourCntntsWebView.do?key=1473&pageIndex=1&pageUnit=12&searchClNo=11&searchCnd=all&tourNo=232",
    "date": ""
   }
  ],
  "floor": "미확인",
  "note": "",
  "lat": 37.595024,
  "lng": 127.04217,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-60",
  "category": "주택공급 연계 이전",
  "org": "한국행정연구원",
  "building": "은평 불광동 연구단지 청사",
  "address": "서울 은평구 진흥로 235",
  "jibun": "불광동 산42-14",
  "region": "서울",
  "tenure": "",
  "site": "약 62,000㎡",
  "areaNote": "은평 불광동 4개 기관 합산 부지(1·29 대책)",
  "dest": "미정 (부지에 1,300가구 주택공급)",
  "stage": "계획",
  "timing": "2027년 상반기까지 이전, 2029년 착공 목표",
  "grade": "확정",
  "gradeBasis": "정부 1·29 도심 주택공급 대책 — 불광동 4개 기관 이전 부지 62,000㎡에 1,300가구 공급. 8·13 대책에서 2027년 상반기까지 4개 기관 이전 완료 방침.",
  "sources": [
   {
    "name": "대한민국 정책브리핑 「서울 유휴부지 등에 6만 가구 짓는다…청년·신혼부부에 중점 공급」",
    "url": "https://www.korea.kr/news/policyNewsView.do?newsId=148958780",
    "date": "2026-01-29"
   },
   {
    "name": "뉴스핌 「[1·29 공급대책] 동대문·은평 연구단지에 청년주거 타운 2800가구 조성」",
    "url": "https://www.newspim.com/news/view/20260129000252",
    "date": "2026-01-29"
   },
   {
    "name": "뉴시스 「1·29대책 부지 과천 경마장·태릉CC 2029년 착공[8·13대책]」",
    "url": "https://www.newsis.com/view/NISX20260813_0003747486",
    "date": "2026-08-13"
   }
  ],
  "floor": "미확인",
  "note": "",
  "lat": 37.609857,
  "lng": 126.935396,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-61",
  "category": "주택공급 연계 이전",
  "org": "한국환경산업기술원",
  "building": "은평 불광동 연구단지 청사",
  "address": "서울 은평구 진흥로 215",
  "jibun": "불광동 613-2",
  "region": "서울",
  "tenure": "",
  "site": "약 62,000㎡",
  "areaNote": "은평 불광동 4개 기관 합산 부지(1·29 대책)",
  "dest": "미정 (부지에 1,300가구 주택공급)",
  "stage": "계획",
  "timing": "2027년 상반기까지 이전, 2029년 착공 목표",
  "grade": "확정",
  "gradeBasis": "정부 1·29 도심 주택공급 대책 — 불광동 4개 기관 이전 부지 62,000㎡에 1,300가구 공급. 8·13 대책에서 2027년 상반기까지 4개 기관 이전 완료 방침.",
  "sources": [
   {
    "name": "대한민국 정책브리핑 「서울 유휴부지 등에 6만 가구 짓는다…청년·신혼부부에 중점 공급」",
    "url": "https://www.korea.kr/news/policyNewsView.do?newsId=148958780",
    "date": "2026-01-29"
   },
   {
    "name": "뉴스핌 「[1·29 공급대책] 동대문·은평 연구단지에 청년주거 타운 2800가구 조성」",
    "url": "https://www.newspim.com/news/view/20260129000252",
    "date": "2026-01-29"
   },
   {
    "name": "뉴시스 「1·29대책 부지 과천 경마장·태릉CC 2029년 착공[8·13대책]」",
    "url": "https://www.newsis.com/view/NISX20260813_0003747486",
    "date": "2026-08-13"
   }
  ],
  "floor": "미확인",
  "note": "",
  "lat": 37.609872,
  "lng": 126.934325,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-62",
  "category": "주택공급 연계 이전",
  "org": "한국양성평등교육진흥원",
  "building": "은평 불광동 연구단지 청사 (한국여성정책연구원 내)",
  "address": "서울 은평구 진흥로 225",
  "jibun": "불광동 1-363",
  "region": "서울",
  "tenure": "",
  "site": "약 62,000㎡",
  "areaNote": "은평 불광동 4개 기관 합산 부지(1·29 대책)",
  "dest": "미정 (부지에 1,300가구 주택공급)",
  "stage": "계획",
  "timing": "2027년 상반기까지 이전, 2029년 착공 목표",
  "grade": "확정",
  "gradeBasis": "정부 1·29 도심 주택공급 대책 — 불광동 4개 기관 이전 부지 62,000㎡에 1,300가구 공급. 8·13 대책에서 2027년 상반기까지 4개 기관 이전 완료 방침.",
  "sources": [
   {
    "name": "대한민국 정책브리핑 「서울 유휴부지 등에 6만 가구 짓는다…청년·신혼부부에 중점 공급」",
    "url": "https://www.korea.kr/news/policyNewsView.do?newsId=148958780",
    "date": "2026-01-29"
   },
   {
    "name": "뉴스핌 「[1·29 공급대책] 동대문·은평 연구단지에 청년주거 타운 2800가구 조성」",
    "url": "https://www.newspim.com/news/view/20260129000252",
    "date": "2026-01-29"
   },
   {
    "name": "뉴시스 「1·29대책 부지 과천 경마장·태릉CC 2029년 착공[8·13대책]」",
    "url": "https://www.newsis.com/view/NISX20260813_0003747486",
    "date": "2026-08-13"
   }
  ],
  "floor": "미확인",
  "note": "",
  "lat": 37.610924,
  "lng": 126.935843,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-63",
  "category": "주택공급 연계 이전",
  "org": "한국여성정책연구원",
  "building": "은평 불광동 연구단지 청사",
  "address": "서울 은평구 진흥로 225",
  "jibun": "불광동 1-363",
  "region": "서울",
  "tenure": "",
  "site": "약 62,000㎡",
  "areaNote": "은평 불광동 4개 기관 합산 부지(1·29 대책)",
  "dest": "미정 (부지에 1,300가구 주택공급)",
  "stage": "계획",
  "timing": "2027년 상반기까지 이전, 2029년 착공 목표",
  "grade": "확정",
  "gradeBasis": "정부 1·29 도심 주택공급 대책 — 불광동 4개 기관 이전 부지 62,000㎡에 1,300가구 공급. 8·13 대책에서 2027년 상반기까지 4개 기관 이전 완료 방침.",
  "sources": [
   {
    "name": "대한민국 정책브리핑 「서울 유휴부지 등에 6만 가구 짓는다…청년·신혼부부에 중점 공급」",
    "url": "https://www.korea.kr/news/policyNewsView.do?newsId=148958780",
    "date": "2026-01-29"
   },
   {
    "name": "뉴스핌 「[1·29 공급대책] 동대문·은평 연구단지에 청년주거 타운 2800가구 조성」",
    "url": "https://www.newspim.com/news/view/20260129000252",
    "date": "2026-01-29"
   },
   {
    "name": "뉴시스 「1·29대책 부지 과천 경마장·태릉CC 2029년 착공[8·13대책]」",
    "url": "https://www.newsis.com/view/NISX20260813_0003747486",
    "date": "2026-08-13"
   }
  ],
  "floor": "미확인",
  "note": "",
  "lat": 37.610924,
  "lng": 126.935843,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-64",
  "category": "주택공급 연계 이전",
  "org": "수원우편집중국",
  "building": "수원우편집중국 청사",
  "address": "경기 수원시 영통구 청명남로 57",
  "jibun": "영통동 997",
  "region": "경기",
  "tenure": "국유",
  "site": "48,371㎡",
  "areaNote": "기사 기준(청사 부지 15,578㎡)",
  "dest": "미정 (기존 부지에 936가구 주택공급)",
  "stage": "계획",
  "timing": "2030년 4월 착공 목표",
  "grade": "높음",
  "gradeBasis": "정부 1·29 도심 주택공급 대책 — 수원우편집중국을 이전하고 기존 부지에 936가구 공급. 우정사업본부가 2026-06 이전 청사 건립 기본계획·타당성 조사 용역에 착수.",
  "sources": [
   {
    "name": "대한민국 정책브리핑 「서울 유휴부지 등에 6만 가구 짓는다…청년·신혼부부에 중점 공급」",
    "url": "https://www.korea.kr/news/policyNewsView.do?newsId=148958780",
    "date": "2026-01-29"
   },
   {
    "name": "파이낸셜뉴스 「서울의료원·수원우편국 땅 활용…노후청사 개발해 9900가구」",
    "url": "https://www.fnnews.com/news/202601291814305319",
    "date": "2026-01-29"
   },
   {
    "name": "인천일보·다음 「떠나는 수원우편집중국…특화 주택단지 사업 첫발」",
    "url": "https://v.daum.net/v/zx5rozztXC",
    "date": "2026-06-18"
   },
   {
    "name": "수원우편집중국 — 찾아오시는길",
    "url": "https://kpds.koreapost.go.kr/442c/subIndex/2806.do",
    "date": "2026-12-20"
   }
  ],
  "floor": "미확인",
  "note": "",
  "lat": 37.254282,
  "lng": 127.076213,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-65",
  "category": "주택공급 연계 이전",
  "org": "부천우편집중국",
  "building": "부천우편집중국 청사",
  "address": "경기 부천시 오정구 오정로211번길 40",
  "jibun": "오정동",
  "region": "경기",
  "tenure": "국유",
  "dest": "미정 (기존 부지에 860가구 주택공급)",
  "stage": "계획",
  "timing": "2030년 9월 공사 착수 방침",
  "grade": "높음",
  "gradeBasis": "정부 1·29 도심 주택공급 대책 — 부천우편집중국 부지 860가구 공급. 8·13 대책에서 2030년 9월 공사 착수 방침.",
  "sources": [
   {
    "name": "대한민국 정책브리핑 「서울 유휴부지 등에 6만 가구 짓는다…청년·신혼부부에 중점 공급」",
    "url": "https://www.korea.kr/news/policyNewsView.do?newsId=148958780",
    "date": "2026-01-29"
   },
   {
    "name": "대한경제 「세종 이전 부처땅, 서울 주택공급 카드 부상」",
    "url": "https://www.cnews.co.kr/uhtml/view.jsp?idxno=202610141516434800584",
    "date": "2026-10-16"
   },
   {
    "name": "데일리안 「용산·태릉·과천 등 공공부지 입지별 주택 공급 방안은」",
    "url": "https://www.dailian.co.kr/news/view/1603980/",
    "date": "2026-01-29"
   },
   {
    "name": "부천우편집중국 — 찾아오시는길",
    "url": "https://www.koreapost.go.kr/421c/subIndex/2746.do",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.529542,
  "lng": 126.782501,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-66",
  "category": "국회 세종의사당",
  "org": "대한민국 국회(여의도 국회의사당)",
  "building": "국회의사당 본관(의원회관·국회도서관 등 포함)",
  "address": "서울 영등포구 의사당대로 1",
  "jibun": "여의도동 1",
  "region": "서울",
  "tenure": "국유",
  "site": "330,579㎡",
  "floor": "81,444㎡",
  "areaNote": "국회 공개 자료(의사당 본관 기준)",
  "dest": "세종특별자치시 세종동 국회 세종의사당",
  "stage": "계획",
  "timing": "2029년 착공·2033년 준공 목표(설계 완료 2028년 하반기 목표)",
  "grade": "검토 중",
  "gradeBasis": "국회 세종의사당은 2029년 착공·2033년 준공을 목표로 설계공모를 준비 중(설계 완료 2028년 하반기로 연기). 완공 후 국회 기능의 세종 이전 범위와 여의도 의사당의 활용 방안은 확정되지 않아 비워질 가능성은 검토 중입니다.",
  "sources": [
   {
    "name": "대한민국 국회 — 국회건물",
    "url": "https://www.assembly.go.kr/portal/main/contents.do?menuNo=600164",
    "date": "2026-12-20"
   },
   {
    "name": "전자신문 「김미애 세종의사당 준공 3년 지연…부지 매입도 못 해」",
    "url": "https://www.etnews.com/20261030000079",
    "date": "2026-10-30"
   },
   {
    "name": "행정안전부 보도자료 「세종 중심 국정운영 강화, 2차 중앙행정기관 이전 본격 추진」",
    "url": "https://www.mois.go.kr/frt/bbs/type010/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000008&nttId=130162",
    "date": "2026-10-13"
   }
  ],
  "note": "",
  "lat": 37.531863,
  "lng": 126.914102,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-67",
  "category": "지자체 청사 신축",
  "org": "서울 강서구청(옛 청사)",
  "building": "강서구청 화곡동 옛 청사",
  "address": "서울 강서구 화곡로 302",
  "jibun": "화곡동",
  "region": "서울",
  "tenure": "",
  "dest": "마곡 통합신청사(강서구 공항대로 135)",
  "stage": "완료",
  "timing": "2026년 10월 이전 완료",
  "grade": "확정",
  "gradeBasis": "2026-10-26 구청 본관 부서 이전 완료(구의회 10-29). 옛 부지는 문화복합시설로 조성할 계획입니다.",
  "sources": [
   {
    "name": "더팩트 「강서구청, 50년 만에 마곡 새 둥지…행정 넘어 문화공간으로」",
    "url": "https://news.tf.co.kr/read/life/2384995.htm",
    "date": "2026-11-05"
   },
   {
    "name": "강서구청 공식블로그 「2026년 10월! 강서구청이 마곡 통합신청사로 이전합니다」",
    "url": "https://m.blog.naver.com/PostView.naver?blogId=gangseokkachi&logNo=224393413950",
    "date": "2026-08-28"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.550966,
  "lng": 126.849532,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-68",
  "category": "지자체 청사 신축",
  "org": "서울 동작구청(옛 청사)",
  "building": "동작구청 옛 청사(노량진)",
  "address": "서울 동작구 장승배기로 161",
  "jibun": "노량진동 47-2",
  "region": "서울",
  "tenure": "",
  "floor": "8,941㎡",
  "areaNote": "옛 청사 연면적(2025-07 보도)",
  "dest": "동작구 신청사(장승배기로 70)",
  "stage": "완료",
  "timing": "2025~2026년 이전; 옛 부지 복합개발 2027년 말 착공 목표",
  "grade": "확정",
  "gradeBasis": "신청사 이전 후 노량진 옛 청사 부지 매각·민간 복합개발 추진.",
  "sources": [
   {
    "name": "오마이뉴스 「\"경제효과 1조\" 노량진 옛 청사 개발… 2027년 말 착공 전망」",
    "url": "https://www.ohmynews.com/NWS_Web/View/at_pg.aspx?CNTN_CD=A0003218069",
    "date": "2026-03-25"
   },
   {
    "name": "남양주일보 「동작구, 노량진 구청사 부지 민간사업자 공모…」",
    "url": "https://namyangju-daily.com/news/view.php?idx=311&mcode=m64tjc8",
    "date": "2025-07-08"
   },
   {
    "name": "동작구청 — 찾아오시는 길",
    "url": "https://www.dongjak.go.kr/portal/main/contents.do?menuNo=200665",
    "date": "2026-12-20"
   }
  ],
  "site": "미확인",
  "note": "",
  "lat": 37.512528,
  "lng": 126.939942,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-69",
  "category": "지자체 청사 신축",
  "org": "서울 광진구청(옛 청사)",
  "building": "광진구청 옛 청사",
  "address": "서울 광진구 자양로 117",
  "jibun": "자양동 777",
  "region": "서울",
  "tenure": "",
  "site": "15,266㎡",
  "areaNote": "옛 청사 부지(자양로 117 일대)",
  "dest": "광진구 신청사(구의역 KT부지 복합단지 내)",
  "stage": "완료",
  "timing": "2025년 이전",
  "grade": "확정",
  "gradeBasis": "2025년 청사 이전 완료. 옛 부지는 공공 체육·문화 복합거점으로 개발 추진.",
  "sources": [
   {
    "name": "파이낸셜뉴스 「광진구, 옛 청사부지 복합개발 본격 추진…전문가 자문단 가동」",
    "url": "https://www.fnnews.com/news/202603191627059787",
    "date": "2026-03-19"
   },
   {
    "name": "이투데이 「등본 떼는 곳 넘어 랜드마크로… 서울 자치구, 신청사 시대 열린다」",
    "url": "https://www.etoday.co.kr/news/view/2536043",
    "date": "2025-12-18"
   }
  ],
  "floor": "미확인",
  "note": "",
  "lat": 37.538532,
  "lng": 127.08191,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-70",
  "category": "지자체 청사 신축",
  "org": "서울 강북구청",
  "building": "강북구청 현 청사",
  "address": "서울 강북구 수유동 192-59",
  "jibun": "수유동 192-59",
  "region": "서울",
  "tenure": "",
  "dest": "수유동 192-59 일원 행정복합타운(신청사)",
  "stage": "설계",
  "timing": "2027년 8월 착공·2030년 11월 준공 목표",
  "grade": "확정",
  "gradeBasis": "현 청사 6개 동 철거 완료(2026). 신청사 연면적 약 6.9만㎡ 규모 설계 완료 단계로 2027년 8월 착공 목표.",
  "note": "신청사 연면적 69,080㎡(지하 6층~지상 17층).",
  "sources": [
   {
    "name": "연합뉴스 「강북구, 행정복합타운 공사 사전설명회…\"2030년말 준공 목표\"」",
    "url": "https://www.yna.co.kr/view/AKR20260921106600004",
    "date": "2026-09-21"
   },
   {
    "name": "파이낸셜뉴스 「강북구, 신청사 부지 협의 마무리…내년 구청사 철거 시작」",
    "url": "https://www.fnnews.com/news/202512111325093828",
    "date": "2025-12-11"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "lat": 37.639549,
  "lng": 127.02548,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-71",
  "category": "지자체 청사 신축",
  "org": "서울 영등포구청",
  "building": "영등포구청 현 청사",
  "address": "서울 영등포구 당산로 123",
  "jibun": "당산동3가",
  "region": "서울",
  "tenure": "",
  "site": "10,562㎡",
  "floor": "68,362㎡",
  "areaNote": "신청사 계획 기준(현 청사 면적 미확인)",
  "dest": "당산근린공원 남측·구청 주차문화과 부지(신청사)",
  "stage": "설계",
  "timing": "2027년 착공·2030년 준공 목표",
  "grade": "확정",
  "gradeBasis": "통합 신청사 순환개발 추진. 이전 후 기존 청사 철거·당산근린공원 재조성 예정.",
  "sources": [
   {
    "name": "연합뉴스 「영등포구 통합 신청사 건립 서울시 투자심사 통과」",
    "url": "https://www.yna.co.kr/view/AKR20240904083200004",
    "date": "2024-09-04"
   },
   {
    "name": "영등포구 보도자료 「구민을 위한 열린 청사…영등포구, 통합 신청사 건립 본격 추진」",
    "url": "https://www.ydp.go.kr/www/selectBbsNttView.do?bbsNo=45&key=2868&nttNo=410945",
    "date": "2026-02-19"
   }
  ],
  "note": "",
  "lat": 37.525963,
  "lng": 126.896367,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-72",
  "category": "지자체 청사 신축",
  "org": "인천 미추홀구청",
  "building": "미추홀구청 현 청사(옛 경인교대 건물)",
  "address": "인천 미추홀구 독정이로 95",
  "jibun": "숭의동 131-1",
  "region": "인천",
  "tenure": "",
  "site": "41,503㎡",
  "floor": "35,200㎡",
  "areaNote": "현 청사 부지 일대 / 신청사 연면적",
  "dest": "숭의동 현 청사 운동장 부지 신청사",
  "stage": "설계",
  "timing": "2027년 4월 착공·2029년 준공·이전, 2030년 옛 청사 철거",
  "grade": "확정",
  "gradeBasis": "기본설계안 공개(2026-12), 2026-12 청소년수련관 철거 시작 예정. 2027년 4월 본공사 착수 계획.",
  "sources": [
   {
    "name": "시사앤뉴스 「57년 된 미추홀구청, 문화·여가 품은 신청사로 다시 태어난다」",
    "url": "https://catn.kr/View.aspx?No=4347329",
    "date": "2026-12-07"
   },
   {
    "name": "공유재산저널 「미추홀구 신청사 9,450㎡ 넓힌다…」",
    "url": "https://www.jachiuijeong.co.kr/ko-kr/articles/7015",
    "date": "2026-11-28"
   }
  ],
  "note": "",
  "lat": 37.463477,
  "lng": 126.64998,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-73",
  "category": "지자체 청사 신축",
  "org": "경기 평택시청",
  "building": "평택시청 현 청사(본관·별관)",
  "address": "경기 평택시 경기대로 245",
  "jibun": "비전동 846",
  "region": "경기",
  "tenure": "",
  "site": "43,675㎡",
  "floor": "23,036㎡",
  "areaNote": "현 청사 기준(평택시사신문 2024-08-14)",
  "dest": "고덕국제신도시 업무6부지(고덕동 2521~2522) 신청사",
  "stage": "공사",
  "timing": "2025년 12월 착공·2029년 상반기 준공",
  "grade": "확정",
  "gradeBasis": "2025-12-16 신청사 기공식. 2029년 상반기 준공·이전 예정. 이전 후 현 청사는 남부거점 행정청사로 활용 계획.",
  "sources": [
   {
    "name": "한국일보 「노후청사 떠난다... 평택·여주시 신청사 잇달아 착공」",
    "url": "https://www.hankookilbo.com/news/article/A2026021811220001256",
    "date": "2026-02-18"
   },
   {
    "name": "Btv 뉴스 「평택, 2029년 신청사 이전… 기존 청사 활용 방안 관심」",
    "url": "https://news.skbroadband.com/news/articleView.html?idxno=242457",
    "date": "2026-11-05"
   },
   {
    "name": "평택시사신문 「평택시청 새 청사 국제디자인 공모」",
    "url": "https://www.ptsisa.com/news/articleView.html?idxno=46130",
    "date": "2024-08-14"
   }
  ],
  "note": "",
  "lat": 36.992298,
  "lng": 127.112534,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-74",
  "category": "지자체 청사 신축",
  "org": "경기 여주시청",
  "building": "여주시청 현 청사",
  "address": "경기 여주시 세종로 1",
  "jibun": "미확인",
  "region": "경기",
  "tenure": "",
  "floor": "약 32,000㎡",
  "areaNote": "신청사 연면적 기준",
  "dest": "가업동 4.7만㎡ 부지 신청사",
  "stage": "공사",
  "timing": "2026년 3월 착공·2028년 말 준공",
  "grade": "확정",
  "gradeBasis": "2026년 3월 착공 예정. 2028년 말 준공 목표. 현 청사 부지 활용 방안은 연구 중.",
  "sources": [
   {
    "name": "한국일보 「노후청사 떠난다... 평택·여주시 신청사 잇달아 착공」",
    "url": "https://www.hankookilbo.com/news/article/A2026021811220001256",
    "date": "2026-02-18"
   }
  ],
  "site": "미확인",
  "note": "",
  "lat": 37.298214,
  "lng": 127.636624,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-75",
  "category": "지자체 청사 신축",
  "org": "경기 안양시청",
  "building": "안양시청 현 청사(평촌)",
  "address": "경기 안양시 동안구 시민대로 235",
  "jibun": "관양동 1590",
  "region": "경기",
  "tenure": "",
  "site": "60,736㎡",
  "floor": "49,397㎡",
  "areaNote": "현 청사 부지·건물(매각 대상 56,736㎡)",
  "dest": "만안구 옛 농림축산검역본부 부지(안양시 만안구 480) 행정복합타운",
  "stage": "계획",
  "timing": "2026년 10월 시의회 통과·2027년 상반기 우선협상·2028년 매매계약 전망",
  "grade": "높음",
  "gradeBasis": "시의회 공유재산관리계획 통과. 현 부지 매각 공모 개시, 만안구 신청사 이전 추진.",
  "sources": [
   {
    "name": "경인일보 「안양시청사 매각 공유재산관리계획안 시의회 통과… 기업 유치 길 열려」",
    "url": "https://www.kyeongin.com/article/1773563",
    "date": "2026-10-28"
   },
   {
    "name": "경인일보 「안양시청사 이전·첨단 사업 성장 거점 시동」",
    "url": "https://www.kyeongin.com/article/1614398",
    "date": "2022-11-09"
   }
  ],
  "note": "",
  "lat": 37.394298,
  "lng": 126.956858,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-76",
  "category": "지자체 청사 신축",
  "org": "경기 남양주시청",
  "building": "남양주시청 제1청사",
  "address": "경기 남양주시 경춘로 1037",
  "jibun": "금곡동",
  "region": "경기",
  "tenure": "",
  "dest": "다산신도시 공공청사 부지(청사 5·6부지) 신청사",
  "stage": "계획",
  "timing": "2031년 12월 준공 목표",
  "grade": "높음",
  "gradeBasis": "다산신도시 부지 매입 완료(2022), 신청사 타당성조사·기본계획 용역 추진.",
  "sources": [
   {
    "name": "경기일보 「남양주시 신청사 건립 물살…타당성조사 용역→기본계획 수립」",
    "url": "https://www.kyeonggi.com/article/20241212580116",
    "date": "2024-12-12"
   },
   {
    "name": "이데일리 「남양주 새 시청사 다산신도시로…금곡동 위한 대책도 마련」",
    "url": "https://www.edaily.co.kr/News/Read?mediaCodeNo=257&newsId=02856886639117536",
    "date": "2024-12-11"
   }
  ],
  "site": "미확인",
  "floor": "미확인",
  "areaNote": "",
  "note": "",
  "lat": 37.636617,
  "lng": 127.217995,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-77",
  "category": "지자체 청사 신축",
  "org": "용인특례시 처인구청",
  "building": "처인구청 현 청사",
  "address": "경기 용인시 처인구 금령로 50",
  "jibun": "김량장동 286",
  "region": "경기",
  "tenure": "",
  "site": "약 10,000㎡",
  "areaNote": "현 청사 부지(용인시민신문)",
  "dest": "처인구 마평동 716-4 일원 옛 용인종합운동장 부지 복합청사",
  "stage": "계획",
  "timing": "2029년 하반기 착공·2032년 6월 준공 목표",
  "grade": "높음",
  "gradeBasis": "2026-06 경기도 지방재정투자심사 통과, 2026-12 공유재산관리계획 시의회 제출.",
  "sources": [
   {
    "name": "용인시민신문 「용인시, 처인구청 복합청사 2032년 목표 본격 추진」",
    "url": "https://www.yongin21.co.kr/news/articleView.html?idxno=86174",
    "date": "2026-12-18"
   }
  ],
  "floor": "미확인",
  "note": "",
  "lat": 37.23438,
  "lng": 127.201337,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-78",
  "category": "지자체 청사 신축",
  "org": "인천 옹진군(옛 군청 청사)",
  "building": "옹진군 옛 청사(현 별관)",
  "address": "인천 제물포구 신흥동3가 7-215",
  "jibun": "신흥동3가 7-215",
  "region": "인천",
  "tenure": "",
  "site": "6,235.6㎡",
  "floor": "9,123㎡",
  "areaNote": "토지 6,235.6㎡·건물 5개 동 연면적(2026-02 군의회 자료)",
  "dest": "매각 추진(2006년 군청 이전 완료)",
  "stage": "완료",
  "timing": "2026년 5월 입찰 유찰, 재입찰 추진",
  "grade": "확정",
  "gradeBasis": "2006년 옹진군청 이전 완료. 옛 청사·부지 매각 공매 추진(감정가 약 210억 원).",
  "note": "2026-07-01 인천 행정구역 개편으로 중구에서 제물포구로 변경됐습니다.",
  "sources": [
   {
    "name": "인천투데이 「감정평가 211억 옛 옹진군청사 매각 유찰…하반기 재도전」",
    "url": "https://www.incheontoday.com/news/articleView.html?idxno=321423",
    "date": "2026-07-22"
   },
   {
    "name": "연합뉴스 「인천 옹진군 옛 청사 매각 입찰공고…예정가 210억원」",
    "url": "https://www.yna.co.kr/view/AKR20260515033100065",
    "date": "2026-05-15"
   },
   {
    "name": "경인일보 「옹진군 옛 청사내 농기센터… 신축·이전 부지에 차량 빼곡」",
    "url": "https://www.kyeongin.com/article/1759511",
    "date": "2026-02-25"
   }
  ],
  "lat": 37.45988,
  "lng": 126.631928,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-79",
  "category": "1차 지방이전 종전부동산",
  "org": "한국토지주택공사(LH)",
  "building": "분당오리사옥(옛 경기남부본부, 본관·별관)",
  "address": "경기 성남시 분당구 성남대로54번길 3",
  "jibun": "구미동 175·181",
  "region": "경기",
  "tenure": "LH 소유",
  "dest": "매각 유보 — 성남시 오리역세권 개발계획 연계",
  "stage": "매각 추진",
  "timing": "2010년 최초 공고 후 16회 유찰 · 2026-05-28 LH 공지 기준 매각 유보",
  "grade": "확정",
  "gradeBasis": "1차 지방이전 종전부동산 미매각 부지. 국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29): 최초 매각공고(2010년) 후 16차례 유찰, 노후계획도시정비 관련 오리역세권 복합개발을 통한 매각방안 추진 중. 미매각금액 5,801억원(공시지가, 2025년 기준). LH 공지(2026-05-28): 現 경기남부본부, 성남시 오리역세권 개발계획과 연계하여 매각 유보 중.",
  "note": "매일경제(2026-12-09)가 국토교통부 「1차 이전기관 종전부동산 매각 실적」(국회 국토교통위원회 제출)을 인용해 보도한 미매각 4곳·110,578㎡ 중 기관명이 공개된 2곳 중 하나. 매각예정가 4,492억원(2019년 입찰, 뉴스핌), 4,500억원 수준(경인일보 2021). 성남시 제4테크노밸리 복합개발 대상지 지정·지구단위계획 재정비(인뉴스24 2026-09-04).",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "국회예산정책처 보고서 원문 PDF",
    "url": "https://nabo.go.kr/board/file/down.do?fid=33319219",
    "date": "2026-04-29"
   },
   {
    "name": "LH 공지사항 「분당오리사옥(現경기남부본부) 매수 사칭 사기 주의」(2026-05-28) — 성남시 오리역세권 개발계획 연계 매각 유보 명시",
    "url": "https://lh.or.kr/board.es?act=view&bid=0033&list_no=732549&mid=a10601010000&nPage=37",
    "date": "2026-05-28"
   },
   {
    "name": "인뉴스24 「[지방이전 격랑] 기관 떠나는 금싸라기 땅…도심 공급 구원투수 될까」(2026-09-04)",
    "url": "https://www.inews24.com/view/2002098",
    "date": "2026-09-04"
   },
   {
    "name": "매일경제 「公기관 떠난 수도권 땅에 공공주택 짓는다」(2026-12-09)",
    "url": "https://www.mk.co.kr/news/realestate/12230213",
    "date": "2026-12-09"
   },
   {
    "name": "공감뉴스 「LH, 오리사옥 공개경쟁입찰 방식 매각 추진」(2022-11-01)",
    "url": "https://theggnews.com/ko-kr/articles/20187",
    "date": "2022-11-01"
   },
   {
    "name": "경인일보 「LH, 종전부동산 성남 오리 사옥 매각방안 고민…공공개발 염두」(2021-06-13)",
    "url": "https://www.kyeongin.com/article/1554440",
    "date": "2021-06-13"
   }
  ],
  "site": "37,998㎡ (약 11,494평)",
  "floor": "72,011㎡ (약 21,783평)",
  "areaNote": "대지 37,998㎡·연면적 72,011㎡(본관 지상 8층·지하 2층, 별관 지상 4층·지하 2층, 1997년 준공). 국회예산정책처 표 38천·72천㎡.",
  "lat": 37.3407252,
  "lng": 127.1102887,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "LH 본사(진주사옥)",
    "address": "경상남도 진주시 충의로 19 (충무공동)",
    "lat": 35.178057,
    "lng": 128.145959,
    "area": "미확인",
    "status": "보유",
    "note": "경남 진주 혁신도시 본사.",
    "source_url": "https://lh.or.kr/menu.es?mid=a10708010000",
    "sources": [
     {
      "name": "한국토지주택공사 — 본사(진주사옥)",
      "url": "https://lh.or.kr/menu.es?mid=a10708010000",
      "date": "2026-12-23"
     }
    ]
   },
   {
    "name": "LH 서울지역본부",
    "address": "서울특별시 강남구 선릉로121길 12 (논현동 254)",
    "lat": 37.514501,
    "lng": 127.040981,
    "area": "사옥 연면적 8,601㎡(지하 2층~지상 5층, 1973년 사용승인) · 부지 약 2,000평",
    "status": "보유 · 개발 구상(2026-08 발표)",
    "note": "서울지역본부(서울시 관할). [최근 인수·개발 2026-08] 준공 52년 된 서울지역본부 사옥을 청년 주거공간으로 전환한다. 2020년 8·4 대책 당시 200가구 공급 후보지였다. 강남구청역·선정릉역 인근. 기존 gov_move_enriched gm-79의 sub_asset ‘LH 서울지역본부’와 같은 자산·주소이며, 이 항목은 2026년 청년주택 복합개발 구상이라는 신규 사실을 추가한다.",
    "source_url": "https://www.lh.or.kr/user/areaHdofc/comeList?mid=a10708020000",
    "sources": [
     {
      "name": "한국토지주택공사 — 지역본부(서울지역본부)",
      "url": "https://www.lh.or.kr/user/areaHdofc/comeList?mid=a10708020000",
      "date": "2026-12-23"
     },
     {
      "name": "매일경제 「LH, 알짜부지 2천평 강남사옥 청년주택 위해 푼다」",
      "url": "https://www.mk.co.kr/news/realestate/12119220",
      "date": "2026-08-06"
     }
    ],
    "deal_type": "개발·신축",
    "amount": "미확인",
    "timeline": "2026-08-06 이성훈 LH 사장 발표 → 보상·인허가·설계 병렬 추진",
    "recent_id": "pra-53",
    "badge": "dev",
    "badge_label": "개발중",
    "badge_cls": "dev"
   },
   {
    "name": "광명시흥사업본부 사옥부지",
    "address": "경기 광명시 일직동 508·508-1·508-2",
    "lat": 37.422467,
    "lng": 126.88253,
    "area": "3필지 합계 10,054㎡ (4,667.6 + 2,882.2 + 2,504.6)",
    "status": "매각 추진",
    "note": "2023-08 LH 수도권 사옥부지 3곳 매각 발표. 일반상업용지 3필지, 공급예정가 약 1,045억원(필지별 254~498억원), 용적률 700%.",
    "source_url": "https://www.lh.or.kr/galleryDownload.es?bid=0003&list_no=10669&seq=1",
    "sources": [
     {
      "name": "LH 보도자료 「LH, 수도권 3곳(분당·광명·하남)에 사옥부지 매각 나서」",
      "url": "https://www.lh.or.kr/galleryDownload.es?bid=0003&list_no=10669&seq=1",
      "date": "2023-08-18"
     },
     {
      "name": "경기일보 「LH, 오리 사옥 등 경기도내 사옥 3곳 매각 추진」",
      "url": "https://www.kyeonggi.com/article/20230818580134",
      "date": "2023-08-18"
     }
    ]
   },
   {
    "name": "하남사업본부 사옥부지",
    "address": "경기 하남시 풍산동 581-1·581",
    "lat": 37.550416,
    "lng": 127.188095,
    "area": "2필지 합계 12,123.8㎡ (4,218.2 + 7,905.6)",
    "status": "매각 추진",
    "note": "업무시설용지 2필지. 2023년 9월 감정평가, 10월 계약 예정으로 입찰 공고(매각 후 2년 임대조건부).",
    "source_url": "https://www.lh.or.kr/galleryDownload.es?bid=0003&list_no=10669&seq=1",
    "sources": [
     {
      "name": "LH 보도자료 「LH, 수도권 3곳(분당·광명·하남)에 사옥부지 매각 나서」",
      "url": "https://www.lh.or.kr/galleryDownload.es?bid=0003&list_no=10669&seq=1",
      "date": "2023-08-18"
     },
     {
      "name": "경기일보 「LH, 오리 사옥 등 경기도내 사옥 3곳 매각 추진」",
      "url": "https://www.kyeonggi.com/article/20230818580134",
      "date": "2023-08-18"
     }
    ]
   }
  ],
  "sub_assets_status": "확인 4건"
 },
 {
  "id": "gm-80",
  "category": "1차 지방이전 종전부동산",
  "org": "한국교육개발원(KEDI)",
  "building": "옛 본원 청사(우면동 사옥)",
  "address": "서울 서초구 바우뫼로1길 35",
  "jibun": "우면동 92-6 외",
  "region": "서울",
  "tenure": "한국교육개발원 소유",
  "dest": "매각 추진 — LH 약 700가구 공공주택 사업 추진",
  "stage": "매각 추진",
  "timing": "매각 공고 후 42차례 유찰 (2026-04-29 국회예산정책처)",
  "grade": "확정",
  "gradeBasis": "1차 지방이전 종전부동산 미매각 부지. 국회예산정책처(2026-04-29): 매각부지 일부가 개발제한구역·도시계획시설·토지거래허가구역·비오톱 1등급으로 지정돼 매각 공고 후 42차례 유찰, 공실 유지. 미매각금액 1,005억원(공시지가, 2025년 기준), 차입금 652억원·이자 151억원. 아주경제(2026-12-14): 서초구 우면동 옛 한국교육개발원 부지에 LH가 약 700가구 규모 공공주택 사업 추진 중.",
  "note": "제5차 매각 공고(2022-12-13) 매각예정가 822.5억원, 2023-01 기준 24번째 유찰(최저입찰가 823억원·감정가 914억원). 제1종일반주거지역·토지거래허가구역·개발제한구역 혼재.",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "국회예산정책처 보고서 원문 PDF",
    "url": "https://nabo.go.kr/board/file/down.do?fid=33319219",
    "date": "2026-04-29"
   },
   {
    "name": "아주경제 「[1차 이전의 숙제] 공공기관 떠난 서울 옛 청사 40곳…아파트 단 4곳뿐」(2026-12-14)",
    "url": "https://www.ajunews.com/view/20261214150724273",
    "date": "2026-12-14"
   },
   {
    "name": "한국교육개발원 「종전부동산 제5차 매각 공개경쟁 입찰 공고」(2022-12-09)",
    "url": "https://www.kedi.re.kr/khome/main/announce/selectNoticeAnnounceForm.do?article_sq_no=34885&board_sq_no=2&selectTp=0",
    "date": "2022-12-09"
   },
   {
    "name": "더벨 「한국교육개발원, 종전부동산 공매서 24번째 유찰」(2023-01-13)",
    "url": "https://www.thebell.co.kr/front/newsview.asp?code=0407&key=202301131553431400102518",
    "date": "2023-01-13"
   },
   {
    "name": "매일경제 「公기관 떠난 수도권 땅에 공공주택 짓는다」(2026-12-09)",
    "url": "https://www.mk.co.kr/news/realestate/12230213",
    "date": "2026-12-09"
   }
  ],
  "site": "60,037㎡ (약 18,161평)",
  "floor": "12,353.15㎡ (약 3,737평)",
  "areaNote": "토지 60,037㎡·건물 12,353.15㎡(구축물·설비·수목 포함 공매). 국회예산정책처 표 60천·12천㎡.",
  "lat": 37.4696895,
  "lng": 127.0235459,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "한국교육개발원 본원(진천)",
    "address": "충청북도 진천군 덕산읍 교학로 7",
    "lat": 36.897814,
    "lng": 127.536837,
    "area": "미확인",
    "status": "보유",
    "note": "충북혁신도시(진천 덕산) 본원.",
    "source_url": "https://www.kedi.re.kr/khome/main/intro/map.do",
    "sources": [
     {
      "name": "한국교육개발원 — 찾아오시는길",
      "url": "https://www.kedi.re.kr/khome/main/intro/map.do",
      "date": "2026-12-23"
     }
    ]
   }
  ],
  "sub_assets_status": "확인 1건"
 },
 {
  "id": "gm-81",
  "category": "1차 지방이전 종전부동산",
  "org": "공무원연금공단",
  "building": "서울상록회관(옛 본사 사옥)",
  "address": "서울 강남구 언주로 508",
  "jibun": "역삼동 701",
  "region": "서울",
  "tenure": "공무원연금기금 자산",
  "dest": "매각 대상 제외 — 공무원연금기금 자산 편입(임대·재건축 추진)",
  "stage": "활용 중",
  "timing": "2015년 기금 자산 편입 · 2023년 재건축 사전타당성조사 착수",
  "grade": "확정",
  "gradeBasis": "국회예산정책처(2026-04-29): 공무원연금기금 자산으로 편입되어 기금운용 수익 창출에 활용, 미매각금액 6,340억원(공시지가). 2026-01말 기준 임대면적 34,642.53㎡·서울지부 등 9,748.11㎡ 활용. 일반상업지역(용적률 800% 한도), 사용 용적률 약 197%로 재건축 사전타당성조사 착수(2023-02).",
  "note": "국회예산정책처 미매각 9개 기관 중 면적·금액이 가장 큰 사옥. 매일경제 보도의 미매각 4곳(110,578㎡)에 포함되는지는 공개 자료로 확인되지 않습니다.",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "아주경제 「공무원연금공단, 강남 역삼동 상록회관 재건축 추진 첫발」(2023-02-23)",
    "url": "https://www.ajunews.com/view/20230223112922343",
    "date": "2023-02-23"
   },
   {
    "name": "공무원연금공단 — 서울지부 찾아오시는 길",
    "url": "https://www.geps.or.kr/gepsIntro_locations_seoulBranch",
    "date": "2026-12-20"
   },
   {
    "name": "인사혁신처 2025년 예산 「지부시설관리」(서울회관 연면적 44,731㎡)",
    "url": "https://budget.moislab.net/api/open?id=MjAyNS_snbjsgqztmIHsi6DsspgvMDAxMF_sp4DrtoDsi5zshKTqtIDrpqwubWQ",
    "date": "2025"
   }
  ],
  "site": "11,643㎡ (약 3,522평)",
  "floor": "44,731㎡ (약 13,531평)",
  "areaNote": "토지 11,643㎡(아주경제 2023-02-23), 연면적 44,731㎡(2025년 예산 지부시설관리, 지상 17층·지하 3층, 1991년 준공). 국회예산정책처 표 12천·45천㎡.",
  "lat": 37.5040593,
  "lng": 127.0428569,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "공무원연금공단 본사(제주 서귀포)",
    "address": "제주특별자치도 서귀포시 서호중앙로 63 (서호동)",
    "lat": 33.253669,
    "lng": 126.518614,
    "area": "부지 19,560㎡ · 지상 7층",
    "status": "보유",
    "note": "2015-09 제주혁신도시(서귀포 서호동) 이전.",
    "source_url": "https://www.geps.or.kr/gepsIntro_locations_headOffice",
    "sources": [
     {
      "name": "공무원연금공단 — 본부(찾아오시는길)",
      "url": "https://www.geps.or.kr/gepsIntro_locations_headOffice",
      "date": "2026-12-23"
     },
     {
      "name": "디지털서귀포문화대전 — 공무원연금공단",
      "url": "https://seogwipo.grandculture.net/seogwipo/toc/GC04602046",
      "date": ""
     }
    ]
   },
   {
    "name": "원주문막 추모공원 조성사업(봉안당·자연장지)",
    "address": "강원특별자치도 원주시 문막읍 궁촌리 산 120-1",
    "lat": 37.250301,
    "lng": 127.819948,
    "area": "사업면적 55,000㎡ · 봉안당 3,522㎡(28,800위) · 자연장지 등 62,200㎡(35,000기)",
    "status": "설계·인허가",
    "note": "공무원연금공단이 2004년에 취득한 보유부지에 건립하는 전·현직 공무원 및 가족용 봉안시설·자연장지. 설계공모 공고문(2025-04-28)과 재해영향평가 과업내용서(2026-02)에서 위치·규모가 확인된다.",
    "source_url": "https://www.geps.or.kr/notiCommunication_bidContract/38223",
    "sources": [
     {
      "name": "공무원연금공단 입찰공고 「원주문막 추모공원 조성사업 설계용역」",
      "url": "https://www.geps.or.kr/notiCommunication_bidContract/38223",
      "date": "2025-04-28"
     },
     {
      "name": "나라장터 「원주문막 추모공원 조성사업 재해영향평가 용역」 과업내용서 (위치·규모 55,000㎡)",
      "url": "https://www.g2b.go.kr/pn/pnp/pnpe/UntyAtchFile/downloadFile.do?bidPbancNo=R26BK01341287&bidPbancOrd=000&fileSeq=3&fileType=&prcmBsneSeCd=05",
      "date": "2026-02"
     },
     {
      "name": "나라예산한눈에 「2026 신규시설건립(인사혁신처)」 사업설명자료 (총사업비 430억원)",
      "url": "https://budget.moislab.net/api/open?id=MjAyNi_snbjsgqztmIHsi6DsspgvMDAwOV_si6Dqt5zsi5zshKTqsbTrpr0ubWQ",
      "date": "2026"
     }
    ],
    "coordNote": "카카오 지번 주소검색 일치(궁촌리 산 120-1)",
    "deal_type": "개발·신축",
    "amount": "총사업비 430억원(2026년 예산안 기준; 2025년 계획 475억원)",
    "timeline": "2025-04-28 설계용역 입찰 → 2025년 공공건축심의 가결·설계 계약 → 2026년 개발계획·재해영향평가 → 2028년 준공 목표",
    "recent_id": "pra-42",
    "badge": "dev",
    "badge_label": "개발중",
    "badge_cls": "dev"
   }
  ],
  "sub_assets_status": "확인 2건"
 },
 {
  "id": "gm-82",
  "category": "1차 지방이전 종전부동산",
  "org": "사립학교교직원연금공단(사학연금)",
  "building": "서울회관(옛 본사, 현 TP타워)",
  "address": "서울 영등포구 의사당대로 96 (옛 여의나루로 27)",
  "jibun": "여의도동 27-2",
  "region": "서울",
  "tenure": "사학연금기금 자산",
  "dest": "매각 대상 제외 — 사학연금기금 자산(수익형 부동산), TP타워 재건축",
  "stage": "활용 중",
  "timing": "2014-12 나주 이전 · 2024-03 TP타워 준공",
  "grade": "확정",
  "gradeBasis": "국회예산정책처(2026-04-29): 사립학교교직원 부담금으로 적립한 기금의 자산(수익형 부동산)으로 기금운용 수익 창출·교직원 복지시설 제공을 위한 핵심 자산이어서 매각대상에서 제외. 미매각금액 3,286억원(공시지가). 2018년 코람코와 코크렙TP리츠 설립, 2024-03 여의도 TP타워 준공(리츠가 30년간 운영·수익 배당).",
  "note": "2014-12 본사를 나주로 이전. 옛 서울회관은 재건축돼 TP타워가 됐고, 사학연금 서울센터가 TP타워 3층에 입주.",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "파이낸셜뉴스 「[fn마켓워치] 사학연금, TP타워 준공」(2024-03-20)",
    "url": "https://www.fnnews.com/news/202403201003164445",
    "date": "2024-03-20"
   },
   {
    "name": "사립학교교직원연금공단 — 서울센터",
    "url": "https://www.tp.or.kr/tp-kr/cntnts/i-356/web.do",
    "date": "2026-12-20"
   },
   {
    "name": "위키백과 — 사립학교교직원연금공단(옛 주소 여의나루로 27)",
    "url": "https://ko.wikipedia.org/wiki/%EC%82%AC%EB%A6%BD%ED%95%99%EA%B5%90%EA%B5%90%EC%A7%81%EC%9B%90%EC%97%B0%EA%B8%88%EA%B3%B5%EB%8B%A8",
    "date": "2026-10-29"
   }
  ],
  "site": "약 10,000㎡ (약 3,025평)",
  "floor": "약 42,000㎡ (약 12,705평)",
  "areaNote": "국회예산정책처 표 10천·42천㎡(반올림값), 원면적 미확인. 2024-03 여의도 TP타워(지하6층~지상42층, 연면적 141,691㎡)로 재건축 준공.",
  "lat": 37.521548,
  "lng": 126.922943,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "사립학교교직원연금공단 본사(나주)",
    "address": "전라남도 나주시 문화로 245 (빛가람동)",
    "lat": 35.020774,
    "lng": 126.784207,
    "area": "미확인",
    "status": "보유",
    "note": "전남 나주 빛가람혁신도시 본사.",
    "source_url": "https://www.tp.or.kr/tp-kr/intro.do",
    "sources": [
     {
      "name": "사립학교교직원연금공단 — 홈페이지(주소)",
      "url": "https://www.tp.or.kr/tp-kr/intro.do",
      "date": "2026-12-23"
     }
    ]
   },
   {
    "name": "TP타워(옛 사학연금 서울회관 재건축)",
    "address": "서울 영등포구 의사당대로 96 (여의도동 27-2)",
    "lat": 37.521678,
    "lng": 126.922873,
    "area": "연면적 141,691㎡(약 4만3,000평) · 지하 6층~지상 42층",
    "status": "준공(2024-02-29)",
    "note": "국내 연기금 최초 리츠 활용 재건축. 삼성물산 시공, 코람코자산신탁이 코크렙TP리츠를 운용하고 사학연금이 토지주·주요 투자자다. 2024년 2월 사용승인 후 신한투자증권·키움증권·한국투자증권 등이 입주했다.",
    "source_url": "https://www.fnnews.com/news/202403201003164445",
    "sources": [
     {
      "name": "파이낸셜뉴스 「[fn마켓워치] 사학연금, TP타워 준공」",
      "url": "https://www.fnnews.com/news/202403201003164445",
      "date": "2024-03-20"
     },
     {
      "name": "연합뉴스 「‘여의도 핫플’ TP타워 오픈…한지붕 밑에 모이는 대우증권맨들」",
      "url": "https://www.yna.co.kr/view/AKR20240430140400008",
      "date": "2024-05-01"
     },
     {
      "name": "삼성물산 건축 포트폴리오 「사학연금 서울회관 재건축」(2020-09-23~2024-02-29)",
      "url": "https://secc.co.kr/ko/business/portfolio/building/275",
      "date": null
     }
    ],
    "coordNote": "카카오 키워드 검색 일치(여의도 TP타워, 의사당대로 96)",
    "deal_type": "재건축·개발",
    "amount": "미확인(코크렙TP리츠, 사학연금 지분 약 97%)",
    "timeline": "2020-09-23 착공 → 2024-02 사용승인 → 2024-05-30 개관",
    "recent_id": "pra-43",
    "badge": "done",
    "badge_label": "준공·완료",
    "badge_cls": "done"
   }
  ],
  "sub_assets_status": "확인 2건"
 },
 {
  "id": "gm-83",
  "category": "1차 지방이전 종전부동산",
  "org": "국민연금공단",
  "building": "잠실 사옥(옛 본사)",
  "address": "서울 송파구 올림픽로35다길 13",
  "jibun": "신천동 7-16",
  "region": "서울",
  "tenure": "국민연금기금 자산",
  "dest": "매각 대상 제외 — 국민연금기금 자산 편입(임대·자체 활용)",
  "stage": "활용 중",
  "timing": "2015년 기금 자산 편입",
  "grade": "확정",
  "gradeBasis": "국회예산정책처(2026-04-29): 국민연금기금 자산으로 편입되어 기금운용 수익 창출에 활용, 미매각금액 2,320억원(공시지가). 2026-03 현재 송파지사·장애심사센터 등 고유업무 6,845.9㎡ 활용, 나머지 5,431.98㎡는 임대(임대수익 전액 국민연금기금 적립).",
  "note": "2015년 7월 당시 신천동 옛 본사는 재건축·리모델링을 무기한 연기하고 개·보수만 진행(매일경제 2015-07-17).",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "국민연금공단 — 보유 사옥 안내(잠실 사옥 연면적 12,277.88㎡)",
    "url": "https://nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
    "date": "2026-12-20"
   },
   {
    "name": "매일경제 「[톡톡! 부동산] 국민연금 옛 사옥 리모델링 포기 왜?」(2015-07-17)",
    "url": "https://www.mk.co.kr/news/realestate/6853676",
    "date": "2015-07-17"
   }
  ],
  "site": "약 8,000㎡ (약 2,420평)",
  "floor": "12,277.88㎡ (약 3,714평)",
  "areaNote": "부지면적은 국회예산정책처 표 8천㎡(반올림, 원면적 미확인). 연면적 12,277.88㎡(국민연금공단 사옥 안내, 지하1층·지상7층, 1985년 4월 준공).",
  "lat": 37.5151177,
  "lng": 127.1012636,
  "asof": "2026-12-20",
  "sub_assets_note": "잠실 사옥은 2021년 재건축 타당성 조사 용역을 착수한 바 있음(이코미디어 2021-06-16). 부지면적 8,673㎡, 용적률 106.71%.",
  "sub_assets": [
   {
    "name": "국민연금공단 본사(전주)",
    "address": "전북특별자치도 전주시 덕진구 기지로 180 (만성동)",
    "lat": 35.837298,
    "lng": 127.072179,
    "area": "대지 33,839㎡ · 연면적 32,236㎡",
    "status": "보유",
    "note": "2015년 완공, 2015-07 전북혁신도시 이전 기념식.",
    "source_url": "https://www.asiae.co.kr/article/2015072213102063292",
    "sources": [
     {
      "name": "아시아경제 「국민연금 전주시대 개막…기금본부는 내년 10월 이전」",
      "url": "https://www.asiae.co.kr/article/2015072213102063292",
      "date": "2015-07-22"
     },
     {
      "name": "국민연금공단 — 사옥 안내",
      "url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
      "date": "2026-12-23"
     }
    ]
   },
   {
    "name": "충정로 사옥",
    "address": "서울특별시 서대문구 충정로 36",
    "lat": 37.561961,
    "lng": 126.964488,
    "area": "연면적 25,984.49㎡ (지하 4층·지상 17층)",
    "status": "보유",
    "note": "1995-06 준공. 주차 137대.",
    "source_url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
    "sources": [
     {
      "name": "국민연금공단 — 사옥 안내",
      "url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
      "date": "2026-12-23"
     }
    ]
   },
   {
    "name": "강남 사옥",
    "address": "서울특별시 강남구 도산대로 128 (논현동)",
    "lat": 37.516941,
    "lng": 127.022748,
    "area": "대지 2,585㎡ · 연면적 15,328.31㎡ (지하 3층·지상 10층)",
    "status": "보유",
    "note": "1988-12 준공. 서울남부지역본부 입주.",
    "source_url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
    "sources": [
     {
      "name": "국민연금공단 — 사옥 안내",
      "url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
      "date": "2026-12-23"
     }
    ]
   },
   {
    "name": "춘천 사옥",
    "address": "강원특별자치도 춘천시 남춘로 20 (퇴계동)",
    "lat": 37.862915,
    "lng": 127.730925,
    "area": "연면적 5,608.32㎡ (지하 2층·지상 7층)",
    "status": "보유",
    "note": "2012-06-22 준공.",
    "source_url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
    "sources": [
     {
      "name": "국민연금공단 — 사옥 안내",
      "url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
      "date": "2026-12-23"
     }
    ]
   },
   {
    "name": "청주 사옥",
    "address": "충청북도 청주시 상당구 사직대로362번길 20",
    "lat": 36.635783,
    "lng": 127.487375,
    "area": "연면적 8,633.87㎡ (지하 2층·지상 6층)",
    "status": "보유",
    "note": "2002-06-07 준공.",
    "source_url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
    "sources": [
     {
      "name": "국민연금공단 — 사옥 안내",
      "url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
      "date": "2026-12-23"
     }
    ]
   },
   {
    "name": "광주 사옥",
    "address": "광주광역시 광산구 무진로 251 (우산동 1582-4)",
    "lat": 35.162272,
    "lng": 126.807838,
    "area": "연면적 10,136.57㎡ (지하 3층·지상 7층)",
    "status": "보유",
    "note": "국민연금공단 광주지역본부.",
    "source_url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
    "sources": [
     {
      "name": "국민연금공단 — 사옥 안내",
      "url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
      "date": "2026-12-23"
     }
    ],
    "coordNote": "카카오 지번 주소검색 일치(우산동 1582-4)"
   },
   {
    "name": "전주 사옥",
    "address": "전북특별자치도 전주시 완산구 온고을로 13 (서신동)",
    "lat": 35.833457,
    "lng": 127.121689,
    "area": "연면적 9,998.79㎡ (지하 2층·지상 6층)",
    "status": "보유",
    "note": "1999-12-02 준공.",
    "source_url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
    "sources": [
     {
      "name": "국민연금공단 — 사옥 안내",
      "url": "https://www.nps.or.kr/pnsgdnc/ofbdletfcltpbow/getOHAE0020M0List.do",
      "date": "2026-12-23"
     }
    ]
   },
   {
    "name": "을지트윈타워 서관 — 국민연금 밸류애드 블라인드펀드 인수",
    "address": "서울 중구 을지로 170 (을지로4가)",
    "lat": 37.566139,
    "lng": 126.997327,
    "area": "거래면적 약 2만6,152평(서관 오피스+리테일)",
    "status": "인수완료(2026-04-22 딜 클로징)",
    "note": "국민연금이 2025년 선정한 밸류애드 블라인드펀드(퍼시픽자산운용)가 교직원공제회 케이리얼티제10호리츠로부터 을지트윈타워 서관을 인수했다. 개별 투자 한도 40%를 최대로 활용했다. 본 조사 pra-08(한국교직원공제회 매각)과 동일 자산의 매수 측 거래다.",
    "source_url": "https://seoulpi.io/article/00543557267464687616",
    "sources": [
     {
      "name": "서울파이낸스인사이트 「퍼시픽, 국민연금 밸류애드 펀드로 을지트윈타워 딜 클로징」",
      "url": "https://seoulpi.io/article/00543557267464687616",
      "date": "2026-04-22"
     },
     {
      "name": "조선일보 땅집고 「을지트윈타워 서관 6570억원에 팔린다」",
      "url": "https://realty.chosun.com/site/data/html_dir/2025/12/03/2025120303271.html",
      "date": "2025-12-03"
     }
    ],
    "coordNote": "카카오 주소검색 일치(을지로 170)",
    "deal_type": "선매입·펀드",
    "amount": "약 6,570억원(국민연금 출자 2,500억원)",
    "timeline": "2025년 국민연금 밸류애드 운용사 선정(퍼시픽자산운용 2,500억원) → 2026-04-22 딜 클로징",
    "recent_id": "pra-40",
    "badge": "acq",
    "badge_label": "인수완료",
    "badge_cls": "acq"
   },
   {
    "name": "시그니처타워(금호석유화학 본사) — 국민연금 출자 펀드 매각",
    "address": "서울 중구 청계천로 100 (수표동)",
    "lat": 37.567473,
    "lng": 126.988113,
    "area": "연면적 99,997㎡(3만2,491평) · 지하 6층~지상 17층",
    "status": "매각완료(2025-11 거래 종결)",
    "note": "이지스자산운용이 2017년 7,200억원에 인수할 때 국민연금공단·경찰공제회 등이 출자한 블라인드펀드가 활용됐다. KB자산운용이 1조 346억원에 재인수하며 매도 측이 3,000억원 이상 차익을 냈다.",
    "source_url": "https://www.thebell.co.kr/front/newsview.asp?code=0302&key=202602241351398880105482",
    "sources": [
     {
      "name": "더벨 리그테이블 「2025년 늘어난 오피스 거래 비중…KB운용 시그니처타워 1위」",
      "url": "https://www.thebell.co.kr/front/newsview.asp?code=0302&key=202602241351398880105482",
      "date": "2026-02-24"
     },
     {
      "name": "딜사이트 「시그니쳐타워 1조346억 거래 종결…투자구조 재편」",
      "url": "https://dealsite.co.kr/articles/152050",
      "date": "2025-11-25"
     },
     {
      "name": "서울경제 시그널 「‘1조’ 을지로 시그니쳐타워, KB운용이 품는다」",
      "url": "https://www.sedaily.com/NewsView/2GVH40ZEN4",
      "date": "2025-07-24"
     }
    ],
    "coordNote": "카카오 주소검색 일치(청계천로 100)",
    "deal_type": "매각",
    "amount": "매매가 1조 346억원(3.3㎡당 3,420만원; 총투자금 1조 695억원)",
    "timeline": "2025-07 KB자산운용 우선협상대상자 선정 → 2025-11 거래 종결",
    "recent_id": "pra-41",
    "badge": "sold",
    "badge_label": "매각완료",
    "badge_cls": "sold"
   }
  ],
  "sub_assets_status": "확인 9건"
 },
 {
  "id": "gm-84",
  "category": "1차 지방이전 종전부동산",
  "org": "신용보증기금",
  "building": "마포사옥(옛 본사, 현 FRONT 1·마포청년혁신타운)",
  "address": "서울 마포구 마포대로 122",
  "jibun": "공덕동 254-5",
  "region": "서울",
  "tenure": "신용보증기금 소유(매각 대신 임대·보유)",
  "dest": "매각 대상 제외 — '마포청년 혁신타운'으로 리모델링(현 FRONT 1)",
  "stage": "활용 중",
  "timing": "2014-12 대구 이전 · 2019-06 리모델링 착공",
  "grade": "확정",
  "gradeBasis": "국회예산정책처(2026-04-29): 경제관계장관회의 등에서 신용보증기금 사옥을 활용한 '마포청년 혁신타운' 조성방안이 정부안으로 공식 결정되어 매각대상에서 제외. 미매각금액 849억원(공시지가). 2014-12 대구 이전 후 15차례 매각 실패 → 2019-06 리모델링 착공, '프론트원(FRONT 1)'으로 운영.",
  "note": "신보가 2017-12까지 15차례 매각에 실패한 뒤 매각이 아닌 임대 방식으로 보유(2019년 보도).",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "서울신문 「신보 옛 사옥, 국내 최대 창업플랫폼으로 변신」(2019-06-11)",
    "url": "https://www.seoul.co.kr/news/economy/2019/06/11/20190611019025",
    "date": "2019-06-11"
   },
   {
    "name": "EBN 「매각 고민하던 신보 舊본사, 혁신성장 메카 변신」(2019-06-10)",
    "url": "https://www.ebn.co.kr/news/articleView.html?idxno=988465",
    "date": "2019-06-10"
   },
   {
    "name": "더주소 — 서울특별시 마포구 마포대로 122(신용보증기금빌딩)",
    "url": "https://thejuso.kr/address/1144010200102540005020088",
    "date": "2026-12-20"
   }
  ],
  "site": "3,379㎡ (약 1,022평)",
  "floor": "23,717㎡ (약 7,174평)",
  "areaNote": "대지면적 3,379㎡·연면적 23,717㎡(건축물대장, 지상 20층·지하 5층, 1985년 사용승인). 국회예산정책처 표 3천·36천㎡(리모델링 후 36,259㎡ 기준으로 보임).",
  "lat": 37.5453974,
  "lng": 126.9525905,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "신용보증기금 본사(대구)",
    "address": "대구광역시 동구 첨단로 7 (신서동)",
    "lat": 35.877287,
    "lng": 128.72872,
    "area": "미확인",
    "status": "보유",
    "note": "대구 동구 대구혁신도시 본사.",
    "source_url": "https://m.blog.naver.com/bandclinic/221452432498",
    "sources": [
     {
      "name": "국민일보(알리오 정리) — 공공기관 본사 위치",
      "url": "https://m.blog.naver.com/bandclinic/221452432498",
      "date": "2019-01-27"
     }
    ]
   }
  ],
  "sub_assets_status": "확인 1건"
 },
 {
  "id": "gm-85",
  "category": "1차 지방이전 종전부동산",
  "org": "한국관광공사",
  "building": "서울센터(옛 본사, 문화창조벤처 복합공간)",
  "address": "서울 중구 청계천로 40",
  "jibun": "다동 10",
  "region": "서울",
  "tenure": "한국관광공사 소유",
  "dest": "매각 대상 제외 — 문화창조벤처 복합공간으로 운영(서울센터·HiKR GROUND)",
  "stage": "활용 중",
  "timing": "2015년 국토부 지침에 따라 문화창조벤처 복합공간 운영",
  "grade": "확정",
  "gradeBasis": "국회예산정책처(2026-04-29): 국토교통부 기획총괄과-2160(2015.04.03)호에 의거 문화창조벤처 복합공간으로 운영 중이어서 매각 대상 아님. 미매각금액 1,649억원(감정평가액). 2025년 기준 종전부동산 26,418㎡에 잔류 인원 74명이 관광정보·체험·홍보 업무 수행.",
  "note": "2026년 기준 서울센터·HiKR GROUND로 활용 중.",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "우리동네안심지도 — 한국관광공사 서울센터(다동 10, 대지 2,881㎡·연면적 18,294㎡)",
    "url": "https://xn--hq1bk10a0wb12g.kr/building/100311385/",
    "date": "2026-12-20"
   },
   {
    "name": "오피스파인드 — 한국관광공사빌딩(cel벤처단지)",
    "url": "https://officefind.co.kr/%EB%8B%A4%EB%8F%9910%ED%95%9C%EA%B5%AD%EA%B4%80%EA%B4%91%EA%B3%B5%EC%82%AC%EB%B9%8C%EB%94%A9cel%EB%B2%A4%EC%B2%98%EB%8B%A8%EC%A7%80",
    "date": "2026-12-20"
   }
  ],
  "site": "약 2,800㎡ (약 847평)",
  "floor": "약 26,600㎡ (약 8,047평)",
  "areaNote": "국회예산정책처 표 2.8천·26.6천㎡, 2025년 잔류시설 면적 26,418㎡. 건축물대장(2026) 대지 2,881㎡·연면적 18,294㎡와 차이 — 기준에 따라 면적이 다릅니다.",
  "lat": 37.5685426,
  "lng": 126.9816242,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "한국관광공사 본사(원주)",
    "address": "강원특별자치도 원주시 세계로 10",
    "lat": 37.324302,
    "lng": 127.989937,
    "area": "지하 1층~지상 14층",
    "status": "보유",
    "note": "2014-11 신축 완공, 2015년 1~2월 서울에서 이전(2015-03-10 이전식).",
    "source_url": "https://www.ajunews.com/view/20150310074121837",
    "sources": [
     {
      "name": "아주경제 「한국관광공사 원주시대 본격 ‘개막’」",
      "url": "https://www.ajunews.com/view/20150310074121837",
      "date": "2015-03-10"
     }
    ]
   }
  ],
  "sub_assets_status": "확인 1건"
 },
 {
  "id": "gm-86",
  "category": "1차 지방이전 종전부동산",
  "org": "한국산업안전보건공단",
  "building": "인천 옛 본사(현 인천광역본부·인천노동복지합동청사)",
  "address": "인천 부평구 무네미로 478",
  "jibun": "구산동",
  "region": "인천",
  "tenure": "고용노동부에 기부채납",
  "dest": "매각 대상 아님 — 고용노동부에 기부채납",
  "stage": "활용 중",
  "timing": "2014-02 본부 울산 이전 · 고용노동부 기부채납",
  "grade": "확정",
  "gradeBasis": "국회예산정책처(2026-04-29): 종전부동산을 고용노동부에 기부채납, 미매각금액 668억원(공시지가). 2014년 2월 본부 청사를 인천에서 울산으로 이전. 현재 인천광역본부(인천노동복지합동청사)로 활용.",
  "note": "2025년 잔류시설 3,665㎡는 실습 교육과정 운영 등에 사용.",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "위키백과 — 한국산업안전보건공단(인천 부평구 무네미로 478 → 울산 이전)",
    "url": "https://ko.wikipedia.org/wiki/%ED%95%9C%EA%B5%AD%EC%82%B0%EC%97%85%EC%95%88%EC%A0%84%EB%B3%B4%EA%B1%B4%EA%B3%B5%EB%8B%A8",
    "date": "2026-11-27"
   },
   {
    "name": "안전보건공단 — 지역별 문의처(인천광역본부 무네미로 478-1)",
    "url": "https://oshri.kosha.or.kr/cms/resFileDownload.do?fileName=%EA%B1%B4%EA%B0%95%EA%B4%80%EB%A6%AC%EC%B9%B4%EB%93%9C_%EC%A7%80%EC%97%AD%EB%B3%84_%EB%AC%B8%EC%9D%98%EC%B2%98.pdf&siteId=kosha&type=etc",
    "date": "2026-12-20"
   }
  ],
  "site": "약 52,000㎡ (약 15,730평)",
  "floor": "약 36,000㎡ (약 10,890평)",
  "areaNote": "국회예산정책처 표 52천·36천㎡(반올림값), 원면적 미확인.",
  "lat": 37.4792255,
  "lng": 126.7521878,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "한국산업안전보건공단 본부(울산)",
    "address": "울산광역시 중구 종가로 400 (성안동)",
    "lat": 35.565006,
    "lng": 129.319845,
    "area": "미확인",
    "status": "보유",
    "note": "울산 중구 본부.",
    "source_url": "https://kosha.or.kr/introduction/directions/headquarters",
    "sources": [
     {
      "name": "한국산업안전보건공단 — 본부(찾아오시는 길)",
      "url": "https://kosha.or.kr/introduction/directions/headquarters",
      "date": "2026-12-23"
     }
    ]
   }
  ],
  "sub_assets_status": "확인 1건"
 },
 {
  "id": "gm-87",
  "category": "1차 지방이전 종전부동산",
  "org": "대한법률구조공단",
  "building": "서울중앙지부(옛 본사)",
  "address": "서울 서초구 법원로4길 17",
  "jibun": "서초동 1703-10",
  "region": "서울",
  "tenure": "대한법률구조공단 소유(지부 활용)",
  "dest": "매각 대상 아님 — 서울중앙지부로 활용",
  "stage": "활용 중",
  "timing": "2014년 본사 김천 이전 · 서울중앙지부로 사용 중",
  "grade": "확정",
  "gradeBasis": "국회예산정책처(2026-04-29): 서울 중앙지부(대한법률구조공단)로 활용 중이어서 매각 대상 아님. 미매각금액 237억원(공시지가). 2014년 04월 본사를 경북 김천으로 이전.",
  "note": "",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "대한법률구조공단 — 서울중앙지부(서울 서초구 법원로4길 17)",
    "url": "https://www.klac.or.kr/visit/subOfficeMapList.do?orgCd=20100",
    "date": "2026-12-20"
   },
   {
    "name": "우리동네안심지도 — 대한법률구조공단(대지 624.6㎡·연면적 2,392.81㎡)",
    "url": "https://xn--hq1bk10a0wb12g.kr/facility/asbestos-building-1x49r1/",
    "date": "2026-10"
   }
  ],
  "site": "624.6㎡ (약 189평)",
  "floor": "2,392.81㎡ (약 724평)",
  "areaNote": "대지 624.6㎡·연면적 2,392.81㎡(건축물대장, 지상 5층·지하 2층, 1996년 사용승인). 국회예산정책처 표 0.62천·2.39천㎡.",
  "lat": 37.494442,
  "lng": 127.0115113,
  "asof": "2026-12-20",
  "sub_assets": [
   {
    "name": "대한법률구조공단 본부(김천)",
    "address": "경상북도 김천시 혁신2로 26 (율곡동)",
    "lat": 36.116201,
    "lng": 128.182937,
    "area": "미확인",
    "status": "보유",
    "note": "경북 김천 혁신도시 본부(김천구미역 인근).",
    "source_url": "https://www.klac.or.kr/visit/mainOfficeList.do",
    "sources": [
     {
      "name": "대한법률구조공단 — 본부(전국 사무소 이용 안내)",
      "url": "https://www.klac.or.kr/visit/mainOfficeList.do",
      "date": "2026-12-23"
     }
    ]
   }
  ],
  "sub_assets_status": "확인 1건"
 },
 {
  "id": "gm-88",
  "category": "캠코 종전부동산 매입·매각",
  "org": "국방대학교(캠코 매입)",
  "building": "국방대학교 종전부동산(옛 국방대 캠퍼스)",
  "address": "경기 고양시 덕양구 덕은동 291-7 일원",
  "jibun": "덕은동 291-7",
  "region": "경기",
  "tenure": "한국자산관리공사(캠코) 소유",
  "dest": "개발사업 후 매각(도시개발) — 1·29 대책 2,570가구 주택용지 공급",
  "stage": "매각 추진",
  "timing": "2013.08 캠코 매입(3,652억원) → 도시개발 인허가 협의 중(2026-09 캠코 답변)",
  "grade": "확정",
  "gradeBasis": "캠코가 국토부 장관 매입요청으로 2011.11~2013.08 매입한 종전부동산 7건 중 유일하게 매각되지 않은 1건(2025.12말 기준). 도시개발법에 따른 '개발사업 후 매각' 방식 추진. 고양시 개발행위허가 제한 2028-02-13까지 연장(2026-02). 1·29 대책: 2029년 착공 목표 2,570가구. 2026-09-15 캠코 답변: 경기도 도시계획위원회 심의·현지조사 후 관계기관 협의·조치계획 보완 중(최종 승인 아님).",
  "note": "매입금액 3,652억원(2013.08). 2017년 국방대학교가 충남 논산으로 이전. 고양시는 2026-02 1·29 대책의 주택용지 우선 공급 방침에 유감 표명.",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "연합뉴스 「고양시, 국방대 도시개발사업 예정지 개발행위허가 제한 연장」(2026-02-03)",
    "url": "https://www.yna.co.kr/view/AKR20260203127400060",
    "date": "2026-02-03"
   },
   {
    "name": "연합뉴스 「남양주·고양 방치된 땅 신속 개발 기대…옛 국방대 2,570가구」(2026-01-29)",
    "url": "https://www.yna.co.kr/view/AKR20260129091800060",
    "date": "2026-01-29"
   },
   {
    "name": "고양특례시 보도자료 「국방대 종전부동산 주택용지 우선 공급 방침에 깊은 유감 표명」(2026-02)",
    "url": "https://www.goyang.go.kr/news/user/bbs/BD_selectBbs.do?q_bbsCode=1090&q_bbscttSn=20260205165942007&q_estnColumn1=All",
    "date": "2026-02"
   },
   {
    "name": "오동 — 국방대 부지 개발과 고등학교 신설(캠코 2026-09-15 답변 정리)",
    "url": "https://odong.im/deogeun/issues/gukbangdae-highschool/",
    "date": "2026-11-02"
   }
  ],
  "site": "296,507㎡ (약 89,693평)",
  "floor": "미확인",
  "areaNote": "부지면적 296,507㎡(국회예산정책처 표, 2025.12말 기준). 연합뉴스는 '옛 국방대 땅 33만㎡'로도 표기.",
  "lat": 37.5822467,
  "lng": 126.8662834,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-89",
  "category": "캠코 종전부동산 매입·매각",
  "org": "우정사업정보센터(캠코 매입)",
  "building": "옛 우정사업정보센터(캠코 매입 후 매각)",
  "address": "서울 광진구 자양동 680-81",
  "jibun": "자양동 680-81",
  "region": "서울",
  "tenure": "한국자산관리공사(캠코) 소유",
  "dest": "도시관리계획 반영 후 매각 — 2020년 6월 매각 완료",
  "stage": "완료",
  "timing": "2011.11 매입(1,673억원) → 2020.06 매각(2,558억원)",
  "grade": "확정",
  "gradeBasis": "국회예산정책처 표(2025.12말 기준) 캠코 위탁 '도시관리계획 반영 후 매각' 2건 중 1건. 매입 1,673억원·매각 2,558억원. 아주경제(2026-12-14): 광진구 자양동 옛 우정사업정보센터 부지, 캠코 2011년 1,673억원 매입→2020년 2,558억원 매각.",
  "note": "캠코가 2011-11 매입(1,673억원) 후 2020-06 매각(2,558억원). 옛 주소: 서울 광진구 자양동 680-81. 건물 19,537.86㎡. 2018-01 재정비촉진구역 지정·준주거지역 종상향.",
  "sources": [
   {
    "name": "아주경제 「[1차 이전의 숙제] 떠난 청사엔 또 공공기관이…2차는 다를까」(2026-12-14)",
    "url": "https://www.ajunews.com/view/20261214154511436",
    "date": "2026-12-14"
   },
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "이데일리 「캠코, 자양동 옛 우정사업정보센터 2478억원에 매각」",
    "url": "https://www.edaily.co.kr/News/Read?mediaCodeNo=257&newsId=01462886619142992",
    "date": "2018-03-13"
   },
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   }
  ],
  "site": "29,026㎡ (캠코 매입 부지면적)",
  "floor": "19,538㎡ (캠코 매입 건물면적)",
  "areaNote": "국회예산정책처 2025.12말 표 기준 부지 29,026㎡ (매입 1,673억원 → 매각 2,558억원, 2020-06 매각).",
  "lat": 37.534151,
  "lng": 127.087185,
  "asof": "2026-12-23",
  "coordNote": "카카오 지번 주소검색 일치",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-90",
  "category": "캠코 종전부동산 매입·매각",
  "org": "농식품공무원교육원(캠코 매입)",
  "building": "옛 농식품공무원교육원(캠코 매입 후 매각)",
  "address": "경기 수원시 권선구 서둔동 213-10",
  "jibun": "서둔동 213-10",
  "region": "경기",
  "tenure": "한국자산관리공사(캠코) 소유",
  "dest": "도시관리계획 반영 후 매각 — 2021년 11월 매각 완료",
  "stage": "완료",
  "timing": "2011.11 매입(612억원) → 2021.11 매각(693억원)",
  "grade": "확정",
  "gradeBasis": "국회예산정책처 표(2025.12말 기준) 캠코 위탁 '도시관리계획 반영 후 매각' 2건 중 1건. 매입 612억원·매각 693억원.",
  "note": "캠코가 2011-11 매입(612억원) 후 2021-11 매각(693억원). 옛 주소: 경기 수원시 권선구 서둔동 213-10 일원. 2018-05 매각예정가 689억원(2017년 762억원에서 인하).",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "매일경제 「캠코, 온비드 통해 농식품공무원교육원 종전부동산 매각」",
    "url": "https://www.mk.co.kr/news/economy/8335752",
    "date": "2018-05-31"
   },
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   }
  ],
  "site": "40,396㎡ (캠코 매입 부지면적)",
  "floor": "미확인",
  "areaNote": "국회예산정책처 2025.12말 표 기준 부지 40,396㎡ (매입 612억원 → 매각 693억원, 2021-11 매각).",
  "lat": 37.2744,
  "lng": 126.981294,
  "asof": "2026-12-23",
  "coordNote": "카카오 지번 주소검색 일치",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-91",
  "category": "캠코 종전부동산 매입·매각",
  "org": "국립농산물품질관리원(캠코 매입)",
  "building": "옛 국립농산물품질관리원(캠코 현상 매각)",
  "address": "경기 안양시 만안구 안양로 172",
  "jibun": "안양동 (지번 미확인)",
  "region": "경기",
  "tenure": "한국자산관리공사(캠코) 소유",
  "dest": "현상 매각 — 2015년 11월 매각 완료",
  "stage": "완료",
  "timing": "2011.11 매입(234억원) → 2015.11 매각(280억원)",
  "grade": "확정",
  "gradeBasis": "국회예산정책처 표(2025.12말 기준) 캠코 위탁 '현상 매각' 4건 중 1건. 매입 234억원·매각 280억원.",
  "note": "캠코가 2011-11 매입(234억원) 후 2015-11 매각(280억원). 옛 주소: 경기 안양시 만안구 안양로 172.",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "이데일리 「캠코, 매입 지방이전 공공기관 청사 첫 매각 추진」",
    "url": "https://www.edaily.co.kr/News/Read?mediaCodeNo=257&newsId=01922086609472896",
    "date": "2015-08-31"
   },
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   }
  ],
  "site": "6,612㎡ (캠코 매입 부지면적)",
  "floor": "미확인",
  "areaNote": "국회예산정책처 2025.12말 표 기준 부지 6,612㎡ (매입 234억원 → 매각 280억원, 2015-11 매각).",
  "lat": 37.389508,
  "lng": 126.929591,
  "asof": "2026-12-23",
  "coordNote": "안양로 170·174 사이 도로명 번호 보간(카카오 주소검색 172 미등재)",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-92",
  "category": "캠코 종전부동산 매입·매각",
  "org": "농림축산검역본부(캠코 매입)",
  "building": "옛 농림축산검역본부(캠코 현상 매각)",
  "address": "경기 안양시 만안구 안양로 178 (안양동 433-1)",
  "jibun": "안양동 433-1",
  "region": "경기",
  "tenure": "한국자산관리공사(캠코) 소유",
  "dest": "현상 매각 — 2016년 9월 매각 완료",
  "stage": "완료",
  "timing": "2011.11 매입(216억원) → 2016.09 매각(251억원)",
  "grade": "확정",
  "gradeBasis": "국회예산정책처 표(2025.12말 기준) 캠코 위탁 '현상 매각' 4건 중 1건. 매입 216억원·매각 251억원.",
  "note": "캠코가 2011-11 매입(216억원) 후 2016-09 매각(251억원). 옛 주소: 경기 안양시 만안구 안양동 433-1(안양로 178).",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "매일경제 「캠코, 농림축산검역본부 구청사 매각」",
    "url": "https://www.mk.co.kr/news/economy/7198746",
    "date": "2016-01-27"
   },
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   }
  ],
  "site": "6,078㎡ (캠코 매입 부지면적)",
  "floor": "미확인",
  "areaNote": "국회예산정책처 2025.12말 표 기준 부지 6,078㎡ (매입 216억원 → 매각 251억원, 2016-09 매각).",
  "lat": 37.390282,
  "lng": 126.929464,
  "asof": "2026-12-23",
  "coordNote": "카카오 지번 주소검색 일치(안양동 433-1)",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-93",
  "category": "캠코 종전부동산 매입·매각",
  "org": "국립종자원(캠코 매입)",
  "building": "옛 국립종자원(캠코 현상 매각)",
  "address": "경기 안양시 만안구 안양로 184",
  "jibun": "안양동 (지번 미확인)",
  "region": "경기",
  "tenure": "한국자산관리공사(캠코) 소유",
  "dest": "현상 매각 — 2015년 11월 매각 완료",
  "stage": "완료",
  "timing": "2011.11 매입(190억원) → 2015.11 매각(221억원)",
  "grade": "확정",
  "gradeBasis": "국회예산정책처 표(2025.12말 기준) 캠코 위탁 '현상 매각' 4건 중 1건. 매입 190억원·매각 221억원.",
  "note": "캠코가 2011-11 매입(190억원) 후 2015-11 매각(221억원). 옛 주소: 경기 안양시 만안구 안양로 184.",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "이데일리 「캠코, 매입 지방이전 공공기관 청사 첫 매각 추진」",
    "url": "https://www.edaily.co.kr/News/Read?mediaCodeNo=257&newsId=01922086609472896",
    "date": "2015-08-31"
   },
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   }
  ],
  "site": "5,424㎡ (캠코 매입 부지면적)",
  "floor": "미확인",
  "areaNote": "국회예산정책처 2025.12말 표 기준 부지 5,424㎡ (매입 190억원 → 매각 221억원, 2015-11 매각).",
  "lat": 37.390359,
  "lng": 126.92887,
  "asof": "2026-12-23",
  "coordNote": "안양로 180·186 사이 도로명 번호 보간(카카오 주소검색 184 미등재)",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-94",
  "category": "캠코 종전부동산 매입·매각",
  "org": "국세청 주류면허지원센터(캠코 매입)",
  "building": "옛 국세청 주류면허지원센터(캠코 현상 매각)",
  "address": "서울 마포구 아현동 618-19",
  "jibun": "아현동 618-19",
  "region": "서울",
  "tenure": "한국자산관리공사(캠코) 소유",
  "dest": "현상 매각 — 2016년 1월 매각 완료",
  "stage": "완료",
  "timing": "2012.09 매입(117억원) → 2016.01 매각(182억원)",
  "grade": "확정",
  "gradeBasis": "국회예산정책처 표(2025.12말 기준) 캠코 위탁 '현상 매각' 4건 중 1건. 매입 117억원·매각 182억원.",
  "note": "캠코가 2012-09 매입(117억원) 후 2016-01 매각(182억원). 옛 주소: 서울 마포구 아현동 618-19.",
  "sources": [
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   },
   {
    "name": "아시아타임즈 「캠코, 국세청주류면허지원센터 옛 청사 매각 추진」",
    "url": "https://www.asiatime.co.kr/article/20151027097249",
    "date": "2015-10-28"
   },
   {
    "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04)",
    "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244",
    "date": "2026-04-29"
   }
  ],
  "site": "1,799㎡ (캠코 매입 부지면적)",
  "floor": "미확인",
  "areaNote": "국회예산정책처 2025.12말 표 기준 부지 1,799㎡ (매입 117억원 → 매각 182억원, 2016-01 매각).",
  "lat": 37.551003,
  "lng": 126.953598,
  "asof": "2026-12-23",
  "coordNote": "카카오 지번 주소검색 일치",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-95",
  "category": "한국농어촌공사 종전부동산 사업지구",
  "org": "한국농어촌공사",
  "building": "종전부동산 이목(1지구)",
  "address": "경기 수원시 장안구 이목동·천천동·율전동 일원",
  "jibun": "이목동 475 일원",
  "region": "경기",
  "tenure": "한국농어촌공사 매입(종전부동산)",
  "dest": "도시개발사업 후 매각",
  "stage": "매각 추진",
  "timing": "사업기간 2012~2026년 (수원시: 2015~2026년) · 매각 추진",
  "grade": "확정",
  "gradeBasis": "한국농어촌공사가 매입한 종전부동산 사업지구(수원·화성 6개 지구) 중 1지구. 처분방식 도시개발사업 후 매각·가처분면적 280,817㎡(59.24%)·사업기간 2012~2026년. 추진: 토목공사 준공('25.12), 공원 및 도서관 공사 준공('26.7).",
  "note": "수원시: 이목지구 사업면적 474,021㎡·4,270세대·사업기간 2015~2026년. 2026-05-04 농어촌공사 「종전부동산 이목지구 매각을 위한 감정평가 용역」(A·B) 공고 — A1·A2블록(이목동 397 일원, 천천동 76-1 일원) 주택유형별(공공임대·공공분양) 매각금액 산정. 2026-08-24 감정평가(A) 낙찰(중앙감정평가법인 경기지사, 88%). 2026-07-20 수원시 도시미래위원회: A1·A2 공공임대 3차례 유찰로 공공분양 전환 의견청취 중(전환 확정 아님), 이목지구 공정률 88%·2026-12 준공 예정.",
  "sources": [
   {
    "name": "공공데이터포털 「한국농어촌공사_종전부동산 사업지구」(2026-09-01 수정)",
    "url": "https://www.data.go.kr/data/15135447/fileData.do",
    "date": "2026-09-01"
   },
   {
    "name": "수원시 — 종전부동산 도시개발사업(공공기관)",
    "url": "https://www.suwon.go.kr/sw-www/deptHome/dep_city/cityCreate01/cityCreate01-08.jsp",
    "date": "2026-06-25"
   },
   {
    "name": "공공데이터포털 「한국농어촌공사_종전부동산_공고관리」(2026-09-01 수정, 공고 53건)",
    "url": "https://www.data.go.kr/data/15149472/fileData.do",
    "date": "2026-09-01"
   },
   {
    "name": "조달엔 — 「종전부동산 이목지구 매각을 위한 감정평가 용역(A)」 입찰공고(2026-05-04)",
    "url": "https://jodaln.com/bid/R26BK01501345/000",
    "date": "2026-05-04"
   },
   {
    "name": "공공알림 — 종전부동산 이목지구 감정평가 용역(A) 낙찰(2026-08-24)",
    "url": "https://gongong.kr/notice/R26BK01694223",
    "date": "2026-08-24"
   },
   {
    "name": "수원시 잘하나 — 이목지구 공공임대 세 차례 유찰, 공공분양 전환 추진(2026-07-20)",
    "url": "https://jalhana.com/suwon/issues/suwon-imok-public-rental-conversion-shift",
    "date": "2026-07-20"
   }
  ],
  "site": "474,021.9㎡ (약 143,392평)",
  "floor": "미확인",
  "areaNote": "지구면적 474,021.9㎡·가처분면적 280,817㎡(59.24%)·사업기간 2012~2026년·구역지정 2017-12-29(공공데이터포털).",
  "lat": 37.3162616,
  "lng": 126.9848665,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-96",
  "category": "한국농어촌공사 종전부동산 사업지구",
  "org": "한국농어촌공사",
  "building": "종전부동산 서호(2지구)",
  "address": "경기 수원시 권선구 서둔동 일원",
  "jibun": "서둔동 일원",
  "region": "경기",
  "tenure": "한국농어촌공사 매입(종전부동산)",
  "dest": "지구단위계획(용도변경) 수립 후 매각",
  "stage": "매각 추진",
  "timing": "사업기간 2012~2024년",
  "grade": "확정",
  "gradeBasis": "종전부동산 사업지구 2지구. 처분방식 지구단위계획(용도변경) 수립 후 매각·가처분면적 141,995㎡(48.28%)·사업기간 2012~2024년. 추진: 지구단위계획 고시('18.6)···도로·공공공지 공사 준공('24.10).",
  "note": "개발방향: 여기산·서호저수지 자연환경을 활용한 주거·상업단지 및 공원(농업역사문화전시체험관) 조성. 온비드 공고 이력: 2021-12-23 서호지구 상업·주차장·준주거용지 공급공고 등 19건(공고관리).",
  "sources": [
   {
    "name": "공공데이터포털 「한국농어촌공사_종전부동산 사업지구」(2026-09-01 수정)",
    "url": "https://www.data.go.kr/data/15135447/fileData.do",
    "date": "2026-09-01"
   },
   {
    "name": "수원시 — 종전부동산 도시개발사업(공공기관)",
    "url": "https://www.suwon.go.kr/sw-www/deptHome/dep_city/cityCreate01/cityCreate01-08.jsp",
    "date": "2026-06-25"
   },
   {
    "name": "공공데이터포털 「한국농어촌공사_종전부동산_공고관리」(2026-09-01 수정, 공고 53건)",
    "url": "https://www.data.go.kr/data/15149472/fileData.do",
    "date": "2026-09-01"
   }
  ],
  "site": "294,095.0㎡ (약 88,964평)",
  "floor": "미확인",
  "areaNote": "지구면적 294,095.0㎡·가처분면적 141,995㎡(48.28%)·사업기간 2012~2024년·구역지정 2018-06-04(공공데이터포털).",
  "lat": 37.2722831,
  "lng": 126.9869531,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-97",
  "category": "한국농어촌공사 종전부동산 사업지구",
  "org": "한국농어촌공사",
  "building": "종전부동산 개발(3지구)",
  "address": "경기 수원시 권선구 서둔동 일원",
  "jibun": "서둔동 일원",
  "region": "경기",
  "tenure": "한국농어촌공사 매입(종전부동산)",
  "dest": "현상태 매각",
  "stage": "완료",
  "timing": "사업기간 2012~2022년 · 현상태 매각 완료",
  "grade": "확정",
  "gradeBasis": "종전부동산 사업지구 3지구. 처분방식 현상태 매각·가처분면적 149,706㎡(100%)·사업기간 2012~2022년. 데이터 기준 '도시개발사업 없이 현상태 매각 완료'.",
  "note": "온비드 공고: 2022-04-15 「종전부동산 현상태 3-1부지 공급 공고」(서둔동 88-2번지, 공고번호 202204-10485-00).",
  "sources": [
   {
    "name": "공공데이터포털 「한국농어촌공사_종전부동산 사업지구」(2026-09-01 수정)",
    "url": "https://www.data.go.kr/data/15135447/fileData.do",
    "date": "2026-09-01"
   },
   {
    "name": "공공데이터포털 「한국농어촌공사_종전부동산_공고관리」(2026-09-01 수정, 공고 53건)",
    "url": "https://www.data.go.kr/data/15149472/fileData.do",
    "date": "2026-09-01"
   }
  ],
  "site": "149,706.0㎡ (약 45,286평)",
  "floor": "미확인",
  "areaNote": "지구면적 149,706.0㎡·가처분면적 149,706㎡(100%)·사업기간 2012~2022년(공공데이터포털).",
  "lat": 37.2722831,
  "lng": 126.9869531,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-98",
  "category": "한국농어촌공사 종전부동산 사업지구",
  "org": "한국농어촌공사",
  "building": "종전부동산 고색2(4지구)",
  "address": "경기 수원시 권선구 고색동 일원",
  "jibun": "고색동 일원",
  "region": "경기",
  "tenure": "한국농어촌공사 매입(종전부동산)",
  "dest": "지구단위계획(용도변경) 수립 후 매각",
  "stage": "매각 추진",
  "timing": "사업기간 2012~2024년",
  "grade": "확정",
  "gradeBasis": "종전부동산 사업지구 4지구. 처분방식 지구단위계획(용도변경) 수립 후 매각·가처분면적 92,273㎡(59.38%)·사업기간 2012~2024년. 추진: 지구단위계획 고시('18.7)·변경('24.2), 도로·유수지 준공('24.12), 공원·공공공지 준공('25.9).",
  "note": "개발방향: 권선행정타운·배후단지와 연계한 상업·업무 거점 조성. 온비드 공고: 2021-07-09 고색2지구 판매시설용지 공급공고 등 3건.",
  "sources": [
   {
    "name": "공공데이터포털 「한국농어촌공사_종전부동산 사업지구」(2026-09-01 수정)",
    "url": "https://www.data.go.kr/data/15135447/fileData.do",
    "date": "2026-09-01"
   },
   {
    "name": "수원시 — 종전부동산 도시개발사업(공공기관)",
    "url": "https://www.suwon.go.kr/sw-www/deptHome/dep_city/cityCreate01/cityCreate01-08.jsp",
    "date": "2026-06-25"
   },
   {
    "name": "공공데이터포털 「한국농어촌공사_종전부동산_공고관리」(2026-09-01 수정, 공고 53건)",
    "url": "https://www.data.go.kr/data/15149472/fileData.do",
    "date": "2026-09-01"
   }
  ],
  "site": "155,398.0㎡ (약 47,008평)",
  "floor": "미확인",
  "areaNote": "지구면적 155,398.0㎡·가처분면적 92,273㎡(59.38%)·사업기간 2012~2024년·구역지정 2018-07-13(공공데이터포털).",
  "lat": 37.2516324,
  "lng": 126.9830331,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-99",
  "category": "한국농어촌공사 종전부동산 사업지구",
  "org": "한국농어촌공사",
  "building": "종전부동산 효행(5지구)",
  "address": "경기 수원시 권선구 오목천동, 화성시 봉담읍 수영리 일원",
  "jibun": "오목천동·수영리 일원",
  "region": "경기",
  "tenure": "한국농어촌공사 매입(종전부동산)",
  "dest": "도시개발사업 후 매각",
  "stage": "공사",
  "timing": "사업기간 2012~2035년 (화성시 고시 시행기간 2022~2030년)",
  "grade": "확정",
  "gradeBasis": "종전부동산 사업지구 5지구(최대 규모). 처분방식 도시개발사업 후 매각·가처분면적 817,237㎡(57.46%). 추진: 구역지정·개발계획 고시('22.8), 실시계획 인가('24.10), 기반시설공사 착공('26.하반기).",
  "note": "화성시 고시(2025-12-04): 종전부동산 효행지구 도시개발사업 구역지정·개발계획 변경(1차)·실시계획 인가 — 변경 면적 1,381,006.6㎡, 시행기간 2022.08.09~2030.12.31, 주택 10,041호(아파트 9,579·주상복합 321·연립 141), 공동주택 41.4%·상업 4.8%·기반시설 50.8%. 경인일보(2025-12-05) 「화성·수원 효행지구 1만세대 본격 개발」.",
  "sources": [
   {
    "name": "공공데이터포털 「한국농어촌공사_종전부동산 사업지구」(2026-09-01 수정)",
    "url": "https://www.data.go.kr/data/15135447/fileData.do",
    "date": "2026-09-01"
   },
   {
    "name": "수원시 — 종전부동산 도시개발사업(공공기관)",
    "url": "https://www.suwon.go.kr/sw-www/deptHome/dep_city/cityCreate01/cityCreate01-08.jsp",
    "date": "2026-06-25"
   },
   {
    "name": "화성시 고시 제2025-975호 「종전부동산 효행지구 도시개발사업 구역지정·개발계획 변경(1차)·실시계획 인가 및 지형도면 고시」(2025-12-04)",
    "url": "https://www.suwon.go.kr/component/file/ND_fileDownload.do?id=6afbb2e0-481d-46b9-9d8f-3377d1ab9621",
    "date": "2025-12-04"
   },
   {
    "name": "경인일보 「화성·수원 효행지구 1만세대 본격 개발」(2025-12-05)",
    "url": "https://www.kyeongin.com/article/1756042",
    "date": "2025-12-05"
   }
  ],
  "site": "1,422,361.0㎡ (약 430,264평)",
  "floor": "미확인",
  "areaNote": "공공데이터포털 지구면적 1,422,361.0㎡·가처분면적 817,237㎡(57.46%)·사업기간 2012~2035년·구역지정 2022-08-15. 화성시 고시 제2025-975호(2025-12-04) 변경 면적 1,381,006.6㎡(화성 920,489㎡·수원 460,517.6㎡), 시행기간 2022.08.09~2030.12.31 — 데이터셋과 시 고시 값이 다릅니다.",
  "lat": 37.2293752,
  "lng": 126.9695466,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 },
 {
  "id": "gm-100",
  "category": "한국농어촌공사 종전부동산 사업지구",
  "org": "한국농어촌공사",
  "building": "종전부동산 망포(6지구)",
  "address": "경기 수원시 영통구 망포동 일원",
  "jibun": "망포동 234 일원",
  "region": "경기",
  "tenure": "한국농어촌공사 매입(종전부동산)",
  "dest": "도시개발사업 후 매각",
  "stage": "매각 추진",
  "timing": "사업기간 2012~2024년 (수원시: 2015~2027년)",
  "grade": "확정",
  "gradeBasis": "종전부동산 사업지구 6지구. 처분방식 도시개발사업 후 매각·가처분면적 131,775㎡(59.95%)·사업기간 2012~2024년. 추진: 개발계획 수립('17.2), 기반시설공사 착공('19.11), 기반시설·공원·지하주차장 공사 준공('24.12).",
  "note": "수원시: 망포지구 사업면적 218,804㎡·2,406세대·사업기간 2015~2027년·사업비 2,705억원. 온비드 공고: 2021~2022년 망포지구 공동주택용지·공공임대용지 B1 공급공고 등 10건.",
  "sources": [
   {
    "name": "공공데이터포털 「한국농어촌공사_종전부동산 사업지구」(2026-09-01 수정)",
    "url": "https://www.data.go.kr/data/15135447/fileData.do",
    "date": "2026-09-01"
   },
   {
    "name": "수원시 — 종전부동산 도시개발사업(공공기관)",
    "url": "https://www.suwon.go.kr/sw-www/deptHome/dep_city/cityCreate01/cityCreate01-08.jsp",
    "date": "2026-06-25"
   },
   {
    "name": "공공데이터포털 「한국농어촌공사_종전부동산_공고관리」(2026-09-01 수정, 공고 53건)",
    "url": "https://www.data.go.kr/data/15149472/fileData.do",
    "date": "2026-09-01"
   }
  ],
  "site": "219,793.3㎡ (약 66,487평)",
  "floor": "미확인",
  "areaNote": "지구면적 219,793.3㎡·가처분면적 131,775㎡(59.95%)·사업기간 2012~2024년·구역지정 2017-02-20(공공데이터포털). 수원시: 사업면적 218,804㎡·2,406세대·사업기간 2015~2027년.",
  "lat": 37.2376459,
  "lng": 127.048911,
  "asof": "2026-12-20",
  "sub_assets": [],
  "sub_assets_status": "공개자료 미확인"
 }
]
;


/* 📌 종전부동산 현황 요약 — 종전 부동산 탭 상단 요약 카드 (2026-12-20 보강) */
window.NAI_GOVMOVE_OVERVIEW = {
 "asof": "2026-12-20",
 "cards": [
  {
   "key": "first",
   "icon": "🏛️",
   "title": "1차 지방이전 종전부동산 (2010~2019 완료)",
   "big": "미매각 4곳 · 110,578㎡",
   "lines": [
    "105개 이전기관 중 종전부동산 보유 67개 기관 · 매각액·평가액 16조 8,281억원 (국회예산정책처 2026-04-29)",
    "서울 처분 완료 토지 372,217㎡ · 처분금액 13조원+ (국토교통부 「1차 이전기관 종전부동산 매각 실적」, 매일경제 2026-12-09 보도)",
    "미매각 4곳 110,578㎡ 중 기관명이 공개된 곳: LH 성남 오리사옥(37,998㎡), 한국교육개발원 서초 우면동(60,037㎡). 나머지 2곳의 기관명은 공개 자료에서 확인되지 않음",
    "국회예산정책처 미매각 표(9개 기관) — LH·교육개발원은 매각 추진, 나머지 7개 기관은 기금 편입·공공활용·기부채납으로 매각 대상 제외 → 아래 「1차 지방이전 종전부동산」 9건 카드"
   ],
   "src": [
    {
     "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
     "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244"
    },
    {
     "name": "매일경제 「公기관 떠난 수도권 땅에 공공주택 짓는다」(2026-12-09)",
     "url": "https://www.mk.co.kr/news/realestate/12230213"
    }
   ]
  },
  {
   "key": "kamco",
   "icon": "🏦",
   "title": "캠코(매입공공기관) 종전부동산 · 온비드 공고",
   "big": "매입 7건 · 385,842㎡",
   "lines": [
    "캠코가 국토부 장관 매입요청으로 2011.11~2013.08 매입한 7건 · 매입 6,694억원 (국회예산정책처 2025.12말 기준)",
    "6건 매각 완료 — 매입 3,042억원 → 매각 4,185억원: 현상 매각 4건(19,913㎡) · 도시관리계획 반영 후 매각 2건(69,422㎡)",
    "국방대학교(고양 덕은동, 296,507㎡) 1건만 남아 개발사업 후 매각 진행 중 — 매입 3,652억원(2013.08), 도시계획위 심의·관계기관 협의 단계(2026-09 캠코 답변)",
    "매각 공고는 캠코 온비드(onbid.co.kr) 게시 · 공공데이터포털 「한국자산관리공사_종전부동산 물건별 현황 사진 및 설명」(2025-08 기준 6건 매각완료·국방대 1건 진행) · 「종전부동산 관련 현황 조회서비스」"
   ],
   "src": [
    {
     "name": "국회예산정책처 「제1차 공공기관 지방이전 사업 성과와 시사점」(2026-04-29)",
     "url": "https://www.nabo.go.kr/ko/report/analysisView.do?idx=9244"
    },
    {
     "name": "공공데이터포털 「한국자산관리공사_종전부동산 물건별 현황 사진 및 설명」",
     "url": "https://www.data.go.kr/data/15045703/fileData.do"
    }
   ]
  },
  {
   "key": "krc",
   "icon": "🌾",
   "title": "한국농어촌공사 종전부동산 사업지구 (수원·화성)",
   "big": "6개 지구 · 2,715,375㎡",
   "lines": [
    "6개 지구 합계 2,715,375.2㎡(약 821,401평) — 처분방식: 도시개발사업 후 매각 3(이목·효행·망포) / 지구단위계획(용도변경) 후 매각 2(서호·고색2) / 현상태 매각 1(개발)",
    "사업기간 2012~2035년(지구별 상이). 농어촌공사 토지개발사업단이 수원·화성 8개 기관 종전부동산 273만㎡를 매입해 지구별 매각 공고를 온비드에 게시 (공고관리 53건, 최근 2024-09-06 이목지구 상업 C4-3)",
    "2026-05 이목지구 A1·A2 블록 매각용 감정평가 용역 공고·낙찰(2026-08), 이목지구 공정률 88%·2026-12 준공 예정"
   ],
   "src": [
    {
     "name": "공공데이터포털 「한국농어촌공사_종전부동산 사업지구」(2026-09-01 수정)",
     "url": "https://www.data.go.kr/data/15135447/fileData.do"
    },
    {
     "name": "공공데이터포털 「한국농어촌공사_종전부동산_공고관리」",
     "url": "https://www.data.go.kr/data/15149472/fileData.do"
    },
    {
     "name": "공공데이터포털 「한국농어촌공사_종전부동산_공고조서」(2026-09-29 수정)",
     "url": "https://www.data.go.kr/data/15165676/fileData.do"
    },
    {
     "name": "수원시 — 종전부동산 도시개발사업",
     "url": "https://www.suwon.go.kr/sw-www/deptHome/dep_city/cityCreate01/cityCreate01-08.jsp"
    },
    {
     "name": "헤럴드경제 「농어촌公, 농진청 등 지방이전 공공기관 수원·화성 부지 맞춤형 개발…6개 지구」(2016-12-02)",
     "url": "https://biz.heraldcorp.com/article/1165604"
    }
   ]
  },
  {
   "key": "second",
   "icon": "🏢",
   "title": "2차 공공기관 지방이전 — 종전부동산 처리 방안",
   "big": "12월 23일 10시 발표 예정",
   "lines": [
    "2026-09-03 「2차 공공기관 지방이전의 원칙 및 추진방향」: 수도권 공공기관 350여 곳 검토, 잔류 최소화·혁신도시 중심 집적 배치",
    "2026-12-10 국토교통부 보도해명자료: 발표 시기·이전 대상 기관·지역별 배치·종전부동산 처리 방안 모두 \"확정된 바 없음\" — 처리 방안은 이전계획 발표 이후 마련 예정",
    "2026-12-16 국토교통부: 12월 23일 10시 정부서울청사에서 국무총리·지방시대위원장·국토부 장관 합동 브리핑으로 「제2차 공공기관 지방이전 계획」 발표 예고 (이전 대상·배치 기준·종사자 지원·정주 여건 포함)",
    "2027년 예산: 공공기관 2차 선도이전 사업비 약 1,647억원 편성 — 아래 「2차 공공기관 지방이전 검토」 20건은 모두 검토 중(후보)"
   ],
   "src": [
    {
     "name": "국토교통부 보도해명자료 (2026-12-10, 정책브리핑)",
     "url": "https://www.korea.kr/briefing/actuallyView.do?newsId=148977614"
    },
    {
     "name": "연합뉴스 「정부, 23일 제2차 공공기관 지방이전 계획 발표」(2026-12-16)",
     "url": "https://www.yna.co.kr/news/view/AKR20261216176200003"
    },
    {
     "name": "에너지경제 「국토부, 2차 지방이전 15일 발표 사실 아냐…내년 선도이전에 1,647억 편성」(2026-12-10)",
     "url": "https://m.ekn.kr/view.php?key=20261210027261641"
    }
   ]
  }
 ]
};

/* =========================================================================
   🏛️ 종전 부동산 — 목록·상세·지도 핀 (gov_move_data.js 안에 함께 둡니다)
   · 화면은 shell.js 의 viewGovMove() → NAI_GOVMOVE.render() 가 그립니다.
   · 강남 18개 블록(ownpo.js)의 카드 화면 방식을 그대로 참고했습니다.
   · 기존 assets 와 섞지 않고 이 목록(this DATA)에서만 보여 주며,
     같은 지번의 물건이 assets 에 있으면 상세에서 연결합니다.
   ========================================================================= */
(function () {
  'use strict';

  var STAGES = ['계획', '승인', '설계', '공사', '완료', '매각 추진', '활용 중'];
  var GRADES = ['확정', '높음', '검토 중', '미확인'];
  var REGIONS = ['서울', '경기', '인천'];
  var GROUPS = ['1차 지방이전 종전부동산', '주택공급 연계 이전', '중앙행정기관 세종 이전', '2차 공공기관 지방이전 검토', '국회 세종의사당', '지자체 청사 신축', '캠코 종전부동산 매입·매각', '한국농어촌공사 종전부동산 사업지구'];
  var GOV_LABEL = '종전 부동산';
  var GM = { stage: '', grade: '', region: '', openId: '' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function num(v) { return Number(v || 0).toLocaleString('ko-KR'); }
  function rows() { return Array.isArray(window.NAI_GOVMOVE_DATA) ? window.NAI_GOVMOVE_DATA : []; }
  function byId(id) { var a = rows(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function hasCoord(r) { return !!(r && r.lat != null && r.lng != null); }
  function isFormer(r) { return !!(r && (r.category === '1차 지방이전 종전부동산' || r.category === '캠코 종전부동산 매입·매각' || r.category === '한국농어촌공사 종전부동산 사업지구')); }
  function lab(r, a, b) { return isFormer(r) ? b : a; }
  function gradeCls(g) {
    if (g === '확정') return 'confirmed';
    if (g === '높음') return 'high';
    if (g === '검토 중') return 'review';
    return 'unknown';
  }
  function pass(r, skip) {
    if (skip !== 'stage' && GM.stage && r.stage !== GM.stage) return false;
    if (skip !== 'grade' && GM.grade && r.grade !== GM.grade) return false;
    if (skip !== 'region' && GM.region && r.region !== GM.region) return false;
    return true;
  }
  function filtered() { return rows().filter(function (r) { return pass(r, ''); }); }
  function countBy(field, val) {
    var n = 0;
    rows().forEach(function (r) { if (r[field] === val && pass(r, field)) n++; });
    return n;
  }
  function areaText(r) {
    var s = r.site || '미확인', f = r.floor || '미확인';
    if (s === '미확인' && f === '미확인') return '미확인';
    return '대지 ' + s + ' · 연면적 ' + f;
  }
  function chips(field, vals, cur) {
    var h = '<button type="button" class="sh-btn' + (!cur ? ' primary' : '') + '" data-gm-' + field + '="">전체 <b>' + num(rows().filter(function (r) { return pass(r, field); }).length) + '</b></button>';
    vals.forEach(function (v) {
      h += '<button type="button" class="sh-btn' + (cur === v ? ' primary' : '') + '" data-gm-' + field + '="' + esc(v) + '">' +
        esc(v) + ' <b>' + num(countBy(field, v)) + '</b></button>';
    });
    return h;
  }

  /* ── 같은 지번·도로명의 assets 연결 ───────────────────────────── */
  function reEsc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function linkedAssets(r) {
    var st = window.naiMap && window.naiMap.state;
    if (!st || !Array.isArray(st.assets)) return [];
    var out = [], seen = {};
    var addr = String(r.address || '');
    var city = /^(서울|경기|인천)/.test(addr);
    var gu = (addr.match(/[가-힣]+(?:구|시|군)/g) || []).filter(function (x) { return !/^(서울|경기|인천)/.test(x); });
    var jb = (r.jibun && r.jibun !== '미확인') ? String(r.jibun).replace(/\s+/g, ' ').trim() : '';
    var jbm = jb.match(/^(.+?)\s+(\d+(?:-\d+)?)$/);
    var road = '', m = addr.match(/([가-힣0-9]+(?:로|길))\s*(\d+(?:-\d+)?)/);
    if (m) road = m[1] + ' ' + m[2];
    var jre = jbm ? new RegExp('(?:^|[^가-힣0-9])' + reEsc(jbm[1]) + '\\s*' + reEsc(jbm[2]) + '(?![0-9-])') : null;
    var rre = null;
    if (road) { var rp = road.split(' '); rre = new RegExp('(?:^|[^가-힣0-9])' + reEsc(rp[0]) + '\\s*' + reEsc(rp[1]) + '(?![0-9-])'); }
    st.assets.forEach(function (a) {
      if (!a || !a.id) return;
      var hay = (String(a.address || '') + ' ' + String(a.name || '')).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
      var okD = (!city || hay.indexOf('서울') >= 0 || hay.indexOf('경기') >= 0 || hay.indexOf('인천') >= 0) &&
        (!gu.length || gu.some(function (g) { return hay.indexOf(g) >= 0; }));
      if (!okD) return;
      var hit = false;
      if (jre && jre.test(hay)) hit = true;
      if (!hit && rre && rre.test(hay)) hit = true;
      if (hit && !seen[a.id]) { seen[a.id] = 1; out.push(a); }
    });
    return out.slice(0, 8);
  }

  /* ── 카드·상세 HTML ─────────────────────────────────────────── */
  function detailHTML(r) {
    var la = linkedAssets(r);
    var h = '<div class="gm-detail" data-detail-for="' + esc(r.id) + '">';
    h += '<div class="gm-dgrid">' +
      '<div><i>기관</i><b>' + esc(r.org) + '</b></div>' +
      '<div><i>' + lab(r, '현 청사', '사옥·부지') + '</i><b>' + esc(r.building) + '</b></div>' +
      '<div><i>주소</i><b>' + esc(r.address) + '</b>' + (r.jibun && r.jibun !== '미확인' ? ' <span class="gm-jb">(' + esc(r.jibun) + ')</span>' : ' <span class="gm-jb">(지번 미확인)</span>') + '</div>' +
      '<div><i>면적</i><b>' + esc(areaText(r)) + '</b>' + (r.areaNote ? ' <span class="gm-jb">' + esc(r.areaNote) + '</span>' : '') + '</div>' +
      '<div><i>' + lab(r, '이전지', '처분·활용 방향') + '</i><b>' + esc(r.dest || '미확인') + '</b></div>' +
      '<div><i>단계</i><b>' + esc(r.stage) + '</b></div>' +
      '<div><i>' + lab(r, '이전 시기', '매각·사업 시기') + '</i><b>' + esc(r.timing || '미확인') + '</b></div>' +
      (r.tenure ? '<div><i>' + lab(r, '청사 소유', '소유·권리') + '</i><b>' + esc(r.tenure) + '</b></div>' : '') +
      '</div>';
    h += '<div class="gm-basis"><div class="gm-basis-h"><span class="gm-grade g-' + gradeCls(r.grade) + '">' + esc(r.grade) + '</span>' +
      '<span class="gm-basis-t">' + (isFormer(r) ? '등급 · 근거' : '비워질 가능성 등급 · 근거') + '</span></div><p>' + esc(r.gradeBasis || '미확인') + '</p></div>';
    if (r.note) h += '<div class="gm-note2"><i>비고</i> ' + esc(r.note) + '</div>';
    h += subAssetsHTML(r);
    if (r.sub_assets_note) h += '<div class="gm-note2"><i>추가 메모</i> ' + esc(r.sub_assets_note) + '</div>';
    if (la.length) {
      h += '<div class="gm-linked"><i>같은 지번·주소로 등록된 물건</i><div class="gm-linked-b">' + la.map(function (a) {
        return '<button type="button" class="sh-btn gm-asset-btn" data-gm-asset="' + esc(a.id) + '">📋 ' + esc(a.id) + ' · ' + esc(a.name || '') + '</button>';
      }).join('') + '</div></div>';
    }
    if (r.sources && r.sources.length) {
      h += '<div class="gm-src"><i>출처</i><ul>' + r.sources.map(function (s) {
        return '<li>' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + '</a>' : esc(s.name)) +
          (s.date ? ' <span>' + esc(s.date) + '</span>' : '') + '</li>';
      }).join('') + '</ul></div>';
    }
    h += '<div class="gm-dacts">' +
      (hasCoord(r) ? '<button type="button" class="sh-btn" data-gm-map="' + esc(r.id) + '">📍 지도에서 보기</button>' : '<span class="gm-jb">좌표 미확인 — 지도에 표시하지 않습니다</span>') +
      '<span class="gm-asof">기준일 ' + esc(r.asof || '2026-12-20') + '</span></div>';
    h += '</div>';
    return h;
  }

  /* ── 하위 보유·개발 부동산 목록 (2026-12-23) ─────────────────────── */
  function subAssetsHTML(r) {
    var subs = (r && Array.isArray(r.sub_assets)) ? r.sub_assets : [];
    if (!subs.length) {
      return '<div class="gm-subs gm-subs-none"><i>하위 보유·개발 부동산</i> <span>' + esc(r.sub_assets_status || '공개자료 미확인') + '</span></div>';
    }
    var h = '<div class="gm-subs"><i>하위 보유·개발 부동산 <b>' + subs.length + '건</b></i><ul class="gm-sublist">';
    subs.forEach(function (s, idx) {
      h += '<li class="gm-sub">' +
        '<div class="gm-sub-top"><span class="gm-sub-st st-' + esc(subStatusCls(s.status)) + '">' + esc(s.status || '미확인') + '</span>' +
        '<span class="gm-sub-nm">' + esc(s.name || '') + '</span></div>' +
        '<div class="gm-sub-ad">' + esc(s.address || '미확인') +
        (s.area && s.area !== '미확인' ? ' · ' + esc(s.area) : '') + '</div>' +
        (s.note ? '<div class="gm-sub-nt">' + esc(s.note) + '</div>' : '') +
        (s.sources && s.sources.length ? '<div class="gm-sub-src">' + s.sources.map(function (x) {
          return x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.name) + '</a>' : esc(x.name);
        }).join(' · ') + '</div>' : '') +
        (s.lat != null && s.lng != null ? '<button type="button" class="sh-btn gm-sub-map" data-gm-submap="' + esc(r.id) + '|' + idx + '">📍 지도에서 이 위치 보기</button>' : '') +
        '</li>';
    });
    h += '</ul></div>';
    return h;
  }
  function subStatusCls(st) {
    st = String(st || '');
    if (st.indexOf('취소') >= 0 || st.indexOf('중단') >= 0 || st.indexOf('백지화') >= 0) return 'cancel';
    if (st.indexOf('개발') >= 0) return 'dev';
    if (st.indexOf('매각 완료') >= 0) return 'sold';
    if (st.indexOf('매각') >= 0) return 'sell';
    if (st.indexOf('임대') >= 0 || st.indexOf('임차') >= 0) return 'lease';
    return 'own';
  }

  function cardHTML(r) {
    var open = GM.openId === r.id;
    var h = '<article class="gm-card' + (open ? ' is-open' : '') + '" data-gm-id="' + esc(r.id) + '" data-grade="' + esc(r.grade) + '">' +
      '<button type="button" class="gm-card-btn" data-gm-card="' + esc(r.id) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
      '<span class="gm-top"><span class="gm-grade g-' + gradeCls(r.grade) + '">' + esc(r.grade) + '</span>' +
      '<span class="gm-stage">' + esc(r.stage) + '</span><span class="gm-region">' + esc(r.region) + '</span>' +
      (r.category === '2차 공공기관 지방이전 검토' ? '<span class="gm-cat-tag">후보 검토</span>' : '') + '</span>' +
      '<span class="gm-org">' + esc(r.org) + '</span>' +
      '<span class="gm-bld">' + esc(r.building) + '</span>' +
      '<span class="gm-meta">' +
      '<span><i>주소</i><em>' + esc(r.address) + '</em></span>' +
      '<span><i>지번</i><em>' + esc(r.jibun || '미확인') + '</em></span>' +
      '<span><i>면적</i><em>' + esc(areaText(r)) + '</em></span>' +
      '<span><i>' + lab(r, '이전지', '처분·활용') + '</i><em>' + esc(r.dest || '미확인') + '</em></span>' +
      '<span><i>시기</i><em>' + esc(r.timing || '미확인') + '</em></span>' +
      '</span>' +
      '</button>' +
      (open ? detailHTML(r) : '') +
      '</article>';
    return h;
  }

  /* 📌 상단 요약 카드 — 1차 미매각·캠코·농어촌공사·2차 이전 (2026-12-20 보강) */
  function overviewHTML() {
    var O = window.NAI_GOVMOVE_OVERVIEW;
    if (!O || !O.cards || !O.cards.length) return '';
    var h = '<section class="gm-ov" aria-label="종전부동산 현황 요약">' +
      '<div class="gm-ov-h">📌 종전부동산 현황 요약<span>기준일 ' + esc(O.asof || '2026-12-20') + ' · 공개 자료 기준</span></div>' +
      '<div class="gm-ov-grid">';
    O.cards.forEach(function (c) {
      h += '<article class="gm-ov-card">' +
        '<div class="gm-ov-top"><span class="gm-ov-ic">' + esc(c.icon || '🏛') + '</span><span class="gm-ov-ttl">' + esc(c.title) + '</span></div>' +
        '<div class="gm-ov-big">' + esc(c.big) + '</div>' +
        '<ul>' + (c.lines || []).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' +
        '<div class="gm-ov-src">출처 · ' + (c.src || []).map(function (s) {
          return s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + '</a>' : esc(s.name);
        }).join(' · ') + '</div></article>';
    });
    h += '</div></section>';
    return h;
  }

  /* ── 🏢 최근 인수·개발 (2023~2026) — 공제회·공공기관 48건 (2026-12-23) ─────── */
  var GMR = { badge: '', q: '', openId: '' };
  function recData() { return window.NAI_GOVMOVE_RECENT || null; }
  function recItems() { var R = recData(); return (R && Array.isArray(R.items)) ? R.items : []; }
  function recById(id) { var a = recItems(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function recHasCoord(r) { return !!(r && typeof r.lat === 'number' && typeof r.lng === 'number' && isFinite(r.lat) && isFinite(r.lng)); }
  function recFiltered() {
    var q = String(GMR.q || '').toLowerCase();
    return recItems().filter(function (r) {
      if (GMR.badge && r.badge_label !== GMR.badge) return false;
      if (q) {
        var hay = (String(r.institution || '') + ' ' + String(r.name || '') + ' ' + String(r.address || '') + ' ' + String(r.deal_type || '') + ' ' + String(r.status || '')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }
  function recDetailHTML(r) {
    var h = '<div class="gm-detail gm-rdetail" data-rdetail-for="' + esc(r.id) + '">';
    h += '<div class="gm-dgrid">' +
      '<div><i>기관</i><b>' + esc(r.institution) + '</b></div>' +
      '<div><i>자산명</i><b>' + esc(r.name) + '</b></div>' +
      '<div><i>주소</i><b>' + esc(r.address || '미확인') + '</b></div>' +
      '<div><i>면적</i><b>' + esc(r.area || '미확인') + '</b></div>' +
      '<div><i>거래유형</i><b>' + esc(r.deal_type || '미확인') + '</b></div>' +
      '<div><i>금액</i><b>' + esc(r.amount || '미확인') + '</b></div>' +
      '<div><i>상태</i><b>' + esc(r.status || '미확인') + '</b></div>' +
      '<div><i>일정</i><b>' + esc(r.timeline || '미확인') + '</b></div>' +
      '</div>';
    if (r.note) h += '<div class="gm-note2"><i>비고</i> ' + esc(r.note) + '</div>';
    if (r.coord_note) h += '<div class="gm-rcm"><i>좌표</i> ' + esc(r.coord_note) + '</div>';
    if (r.sources && r.sources.length) {
      h += '<div class="gm-src"><i>출처</i><ul>' + r.sources.map(function (s) {
        return '<li>' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + '</a>' : esc(s.name)) + (s.date ? ' <span>' + esc(s.date) + '</span>' : '') + '</li>';
      }).join('') + '</ul></div>';
    }
    h += '<div class="gm-dacts">' +
      (recHasCoord(r) ? '<button type="button" class="sh-btn" data-gmr-map="' + esc(r.id) + '">📍 지도에서 보기</button>' : '<span class="gm-jb">좌표 미확인 — 지도에 표시하지 않습니다</span>') +
      '<span class="gm-asof">기준일 ' + esc(r.asof || '2026-12-23') + '</span></div>';
    h += '</div>';
    return h;
  }
  function recCardHTML(r) {
    var open = GMR.openId === r.id;
    var h = '<article class="gm-card gm-rcard' + (open ? ' is-open' : '') + '" data-gmr-item="' + esc(r.id) + '" data-rbadge="' + esc(r.badge || '') + '">' +
      '<button type="button" class="gm-card-btn" data-gmr-card="' + esc(r.id) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
      '<span class="gm-top"><span class="gm-rbadge b-' + esc(r.badge) + '">' + esc(r.badge_label) + '</span>' +
      '<span class="gm-stage">' + esc(r.deal_type || '미확인') + '</span>' +
      (recHasCoord(r) ? '' : '<span class="gm-nocoord-tag">좌표 미확인</span>') +
      '</span>' +
      '<span class="gm-org">' + esc(r.institution) + '</span>' +
      '<span class="gm-bld">' + esc(r.name) + '</span>' +
      '<span class="gm-rmeta">' +
      '<span><i>주소</i><em>' + esc(r.address || '미확인') + '</em></span>' +
      '<span><i>면적</i><em>' + esc(r.area || '미확인') + '</em></span>' +
      '<span><i>금액</i><em>' + esc(r.amount || '미확인') + '</em></span>' +
      '<span><i>상태</i><em>' + esc(r.status || '미확인') + '</em></span>' +
      '<span><i>일정</i><em>' + esc(r.timeline || '미확인') + '</em></span>' +
      '</span>' +
      '</button>' +
      (open ? recDetailHTML(r) : '') +
      '</article>';
    return h;
  }
  function recentHTML() {
    var R = recData();
    var all = recItems();
    if (!R || !all.length) return '';
    var list = recFiltered();
    var bcount = {}, borders = [];
    all.forEach(function (r) { if (!bcount[r.badge_label]) { bcount[r.badge_label] = 0; borders.push(r.badge_label); } bcount[r.badge_label]++; });
    var insts = (R.meta && R.meta.institutions) || [];
    var h = '<section class="gm-recent" id="gmRecent" aria-label="최근 인수·개발 자산">' +
      '<h3 class="gm-sec-h">🏢 최근 인수·개발 (2023~2026) — 공제회·공공기관 <span>' + num(all.length) + '건 · 신규 ' + num(insts.length) + '개 기관</span></h3>' +
      '<p class="gm-recent-sub">종전부동산 100건과 <b>별도 목록</b>입니다. 과학기술인공제회(SEMA)·한국교직원공제회·대한지방행정공제회(POBA)·군인공제회·경찰공제회·한국전력공사·한국자산관리공사(캠코)가 2023~2026년 인수·개발·신축·리모델링·매각 추진한 자산을 공개 기사·공시·입찰공고로 정리했습니다. 좌표가 확인되지 않은 ' + num(all.filter(function (r) { return !recHasCoord(r); }).length) + '건은 지도 핀 없이 <b>좌표 미확인</b>으로 표시합니다. 취소·중단 건은 별도 배지로 구분합니다.</p>';
    h += '<div class="gm-filters gm-rfilters">' +
      '<div class="sh-tools-line"><span class="gm-flabel">상태</span>' +
      '<button type="button" class="sh-btn' + (!GMR.badge ? ' primary' : '') + '" data-gmr-badge="">전체 <b>' + num(all.length) + '</b></button>' +
      borders.map(function (b) {
        return '<button type="button" class="sh-btn' + (GMR.badge === b ? ' primary' : '') + '" data-gmr-badge="' + esc(b) + '">' + esc(b) + ' <b>' + num(bcount[b]) + '</b></button>';
      }).join('') +
      ((GMR.badge || GMR.q) ? '<button type="button" class="sh-btn gm-reset" data-gmr-reset="1">✕ 필터 초기화</button>' : '') +
      '</div>' +
      '<div class="sh-tools-line"><span class="gm-flabel">검색</span><input type="search" id="gmrq" class="gm-rq" placeholder="기관 · 자산명 · 주소 · 거래유형 검색 후 Enter" value="' + esc(GMR.q || '') + '"></div>' +
      '</div>';
    if (!list.length) {
      h += '<div class="sh-empty">조건에 맞는 최근 인수·개발 자산이 없습니다. <button type="button" class="sh-btn" data-gmr-reset="1">필터 초기화</button></div>';
    } else {
      insts.forEach(function (inst) {
        var its = list.filter(function (r) { return r.institution === inst.institution; });
        if (!its.length) return;
        h += '<section class="gm-rinst"><h4 class="gm-rinst-h">' + esc(inst.institution) +
          '<span class="gm-grp-s">' + num(its.length) + '건 · 좌표 ' + num(its.filter(recHasCoord).length) + '건</span></h4>' +
          '<div class="gm-grid">' + its.map(recCardHTML).join('') + '</div></section>';
      });
    }
    var fm = (R.fund_mandates || []), nr = (R.no_recent_confirmed || []);
    if (fm.length || nr.length) {
      h += '<details class="gm-rappend"><summary>📎 부록 — 블라인드펀드 출자 ' + num(fm.length) + '건 · 최근 인수·개발 공개자료 미확인 ' + num(nr.length) + '개 기관</summary>';
      if (fm.length) {
        h += '<div class="gm-rapp-sec"><b>블라인드펀드 출자 (자산이 특정되지 않은 출자)</b><ul class="gm-rapp-list">' + fm.map(function (f) {
          return '<li><b>' + esc(f.institution) + '</b> — ' + esc(f.name) + ' <span>' + esc(f.amount || '') + ' · ' + esc(f.status || '') + (f.timeline ? ' · ' + esc(f.timeline) : '') + '</span>' +
            (f.note ? '<div>' + esc(f.note) + '</div>' : '') +
            (f.source_url ? ' <a href="' + esc(f.source_url) + '" target="_blank" rel="noopener">출처' + (f.source_date ? ' (' + esc(f.source_date) + ')' : '') + '</a>' : '') + '</li>';
        }).join('') + '</ul></div>';
      }
      if (nr.length) {
        h += '<div class="gm-rapp-sec"><b>최근(2023~2026) 인수·개발 공개자료 미확인 기관</b><ul class="gm-rapp-list">' + nr.map(function (n) {
          return '<li><b>' + esc(n.institution) + '</b> — ' + esc(n.note || '') + '</li>';
        }).join('') + '</ul></div>';
      }
      h += '</details>';
    }
    h += '</section>';
    return h;
  }
  function openRecent(id) {
    GMR.badge = ''; GMR.q = ''; GMR.openId = id;
    repaint(false);
    setTimeout(function () {
      scrollToOpen();
      var el = document.querySelector('#shellView .gm-card.is-open');
      if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'center' }); } catch (e) { /* noop */ } }
    }, 220);
  }

  function render() {
    var all = rows();
    if (!all.length) return '<div class="sh-empty">종전 부동산 자료를 불러오지 못했습니다. 새로고침해 주세요.</div>';
    var list = filtered();
    var nCoord = list.filter(hasCoord).length;
    var nConf = all.filter(function (r) { return r.grade === '확정'; }).length;
    var nHigh = all.filter(function (r) { return r.grade === '높음'; }).length;
    var nRev = all.filter(function (r) { return r.grade === '검토 중'; }).length;

    var h = '<div class="sh-head"><div><h2 class="sh-title">🏛️ 종전 부동산</h2>' +
      '<p class="sh-sub">지방이전·청사 신축 종전부동산과 매각·개발 추진 부지 · ' + num(all.length) + '건 · 기준일 2026-12-23(보강) · 지도 레이어 [🏛️ 종전부동산 / 공공기관]</p></div>' +
      '<div class="sh-tools"><button type="button" class="sh-btn primary" data-gm-map="1"' + (nCoord ? '' : ' disabled') + '>🗺️ 지도에서 보기 (' + num(nCoord) + ')</button></div></div>';

    h += '<div class="sh-kpis">' +
      '<div class="sh-kpi"><span class="k">전체</span><strong class="v">' + num(all.length) + '건</strong><span class="s">청사·부지 단위</span></div>' +
      '<div class="sh-kpi"><span class="k">확정</span><strong class="v">' + num(nConf) + '건</strong><span class="s">고시·정부 대책·이전 완료</span></div>' +
      '<div class="sh-kpi"><span class="k">높음</span><strong class="v">' + num(nHigh) + '건</strong><span class="s">이전 대상 포함 · 법령 개정 대기 등</span></div>' +
      '<div class="sh-kpi"><span class="k">검토 중</span><strong class="v">' + num(nRev) + '건</strong><span class="s">2차 공공기관 후보 · 국회</span></div>' +
      (recItems().length ? '<div class="sh-kpi"><span class="k">최근 인수·개발</span><strong class="v">' + num(recItems().length) + '건</strong><span class="s">공제회·공공기관 신규 7개 기관 · 별도 섹션</span></div>' : '') +
      '<div class="sh-kpi"><span class="k">지금 화면</span><strong class="v">' + num(list.length) + '건</strong><span class="s">지도 표시 가능 ' + num(nCoord) + '건</span></div>' +
      '</div>';

    h += overviewHTML();

    h += recentHTML();

    h += '<h3 class="gm-sec-h gm-sec-h2">🏛️ 지방이전 종전부동산·기관 현재 청사 <span>' + num(all.length) + '건</span></h3>';

    h += '<div class="sh-note">지방이전·청사 신축으로 비워질 수 있는 <b>종전 청사·부지 후보</b>와, 1차 지방이전 <b>미매각 종전부동산</b>·<b>캠코(매입공공기관)</b>·<b>한국농어촌공사 사업지구</b> 등 매각·개발이 진행 중인 종전부동산을 함께 정리했습니다. 확정·높음·검토 중은 정부 발표와 공개 자료 기준이며, 같은 지번의 물건이 기존 물건 DB에 있으면 카드 상세에서 연결합니다. <b>2차 공공기관 지방이전 계획은 2026-12-23 10시 발표 예정</b>(2026-12-16 국토교통부)이라 후보 기관은 모두 <b>검토 중</b>입니다.</div>';

    h += '<div class="gm-filters">' +
      '<div class="sh-tools-line"><span class="gm-flabel">단계</span>' + chips('stage', STAGES, GM.stage) + '</div>' +
      '<div class="sh-tools-line"><span class="gm-flabel">등급</span>' + chips('grade', GRADES, GM.grade) + '</div>' +
      '<div class="sh-tools-line"><span class="gm-flabel">지역</span>' + chips('region', REGIONS, GM.region) +
      ((GM.stage || GM.grade || GM.region) ? '<button type="button" class="sh-btn gm-reset" data-gm-reset="1">✕ 필터 초기화</button>' : '') +
      '</div>' +
      '</div>';

    if (!list.length) {
      h += '<div class="sh-empty">조건에 맞는 종전 부동산이 없습니다. 필터를 조정해 보세요. ' +
        '<button type="button" class="sh-btn" data-gm-reset="1">필터 초기화</button></div>';
    } else {
      GROUPS.forEach(function (g) {
        var items = list.filter(function (r) { return r.category === g; });
        if (!items.length) return;
        h += '<section class="gm-grp"><h3 class="gm-grp-h">' + esc(g) + '<span class="gm-grp-s">' + num(items.length) + '건</span></h3>' +
          '<div class="gm-grid">' + items.map(cardHTML).join('') + '</div></section>';
      });
    }

    h += '<div class="sh-note">면적·주소는 공개 자료 기준이며 확인하지 못한 항목은 <b>미확인</b>으로 두었습니다. 추정 수치는 넣지 않았습니다. 출처는 각 카드 상세에 링크로 표시했습니다.</div>';
    return '<div class="sh-page govmove">' + h + '</div>';
  }

  /* ── 지도 핀 (기존 지도 모듈 재사용: window.naiMap.state.map) ─────── */
  var OV = { map: null, overlays: [], info: null, ids: null, focusId: '', groups: [] };

  function clearOverlays() {
    OV.overlays.forEach(function (o) { try { o.setMap(null); } catch (e) { /* noop */ } });
    OV.overlays = [];
    if (OV.info) { try { OV.info.setMap(null); } catch (e2) { /* noop */ } OV.info = null; }
    OV.groups = [];
  }
  function mapClear() {
    clearOverlays();
    OV.map = null;
    OV.ids = null;
  }
  function mapVisibleNow() {
    var body = document.querySelector('.app-body');
    return !!(body && !body.classList.contains('hidden'));
  }

  function makePin(group, map) {
    var r = group[0];
    var el = document.createElement('div');
    el.className = 'gm-pin g-' + gradeCls(r.grade) + (group.length > 1 ? ' is-multi' : '') + (OV.focusId && group.some(function (x) { return x.id === OV.focusId; }) ? ' is-focus' : '');
    el.innerHTML = '<span class="gm-pin-ic">🏛</span>' + (group.length > 1 ? '<span class="gm-pin-n">' + group.length + '</span>' : '');
    el.title = r.org + (group.length > 1 ? ' 외 ' + (group.length - 1) + '건' : '') + ' · ' + r.grade;
    var pos = new kakao.maps.LatLng(Number(r.lat), Number(r.lng));
    var ov = new kakao.maps.CustomOverlay({ position: pos, content: el, zIndex: OV.focusId && group.some(function (x) { return x.id === OV.focusId; }) ? 30 : 12, clickable: true, xAnchor: 0.5, yAnchor: 0.5 });
    ov.setMap(map);
    el.addEventListener('click', function (ev) { if (ev) ev.stopPropagation(); showInfo(group, pos, map); });
    OV.overlays.push(ov);
    return ov;
  }

  function showInfo(group, pos, map) {
    if (OV.info) { try { OV.info.setMap(null); } catch (e) { /* noop */ } OV.info = null; }
    var el = document.createElement('div');
    el.className = 'gm-mapinfo';
    var h = '<div class="gm-mi-h">🏛 ' + (group.length > 1 ? '같은 위치 ' + group.length + '건' : '종전 부동산') + '</div>';
    group.forEach(function (r) {
      h += '<button type="button" class="gm-mi-row" data-gm-open="' + esc(r.id) + '">' +
        '<span class="gm-grade g-' + gradeCls(r.grade) + '">' + esc(r.grade) + '</span>' +
        '<span class="gm-mi-org">' + esc(r.org) + '</span>' +
        '<span class="gm-mi-sub">' + esc(r.stage) + ' · ' + esc(r.timing || '미확인') + '</span></button>';
    });
    h += '<button type="button" class="gm-mi-close" data-gm-mi-close="1">닫기</button>';
    el.innerHTML = h;
    var ov = new kakao.maps.CustomOverlay({ position: pos, content: el, zIndex: 60, clickable: true, yAnchor: 1.15, xAnchor: 0.5 });
    ov.setMap(map);
    OV.info = ov;
    el.querySelectorAll('[data-gm-open]').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var id = b.getAttribute('data-gm-open');
        GM.openId = id;
        mapClear();
        if (window.naiShowView) window.naiShowView('govmove');
        setTimeout(function () { scrollToOpen(); }, 260);
      });
    });
    var cb = el.querySelector('[data-gm-mi-close]');
    if (cb) cb.addEventListener('click', function (ev) { ev.stopPropagation(); if (OV.info) { try { OV.info.setMap(null); } catch (e3) { /* noop */ } OV.info = null; } });
  }

  function drawOverlays() {
    var st = window.naiMap && window.naiMap.state;
    if (!st || !st.map || typeof kakao === 'undefined' || !kakao.maps) return false;
    OV.map = st.map;
    clearOverlays();
    var ids = (OV.ids || []);
    var list = rows().filter(function (r) { return ids.indexOf(r.id) >= 0 && hasCoord(r); });
    if (!list.length) return true;
    /* 같은 좌표(5자리)는 한 핀으로 묶습니다 — 정부서울청사·정부과천청사 등 */
    var gmap = {}, groups = [];
    list.forEach(function (r) {
      var k = Number(r.lat).toFixed(5) + ',' + Number(r.lng).toFixed(5);
      if (!gmap[k]) { gmap[k] = []; groups.push(gmap[k]); }
      gmap[k].push(r);
    });
    OV.groups = groups;
    var bounds = null, pts = [];
    try { bounds = new kakao.maps.LatLngBounds(); } catch (e0) { bounds = null; }
    groups.forEach(function (g) {
      makePin(g, st.map);
      var ll = new kakao.maps.LatLng(Number(g[0].lat), Number(g[0].lng));
      pts.push(ll);
      if (bounds) { try { bounds.extend(ll); } catch (e1) { /* noop */ } }
    });
    try { st.map.relayout(); } catch (e2) { /* noop */ }
    var focusGroup = null;
    if (OV.focusId) {
      for (var i = 0; i < groups.length; i++) if (groups[i].some(function (x) { return x.id === OV.focusId; })) { focusGroup = groups[i]; break; }
    }
    if (focusGroup) {
      var fp = new kakao.maps.LatLng(Number(focusGroup[0].lat), Number(focusGroup[0].lng));
      try { st.map.setLevel(5); st.map.panTo(fp); } catch (e3) { /* noop */ }
      showInfo(focusGroup, fp, st.map);
    } else if (pts.length === 1) {
      try { st.map.setLevel(5); st.map.panTo(pts[0]); } catch (e4) { /* noop */ }
    } else if (bounds) {
      try { st.map.setBounds(bounds); } catch (e5) { /* noop */ }
    }
    return true;
  }

  function mapShow(onlyId) {
    var list = filtered().filter(hasCoord);
    if (onlyId) {
      var inList = list.some(function (r) { return r.id === onlyId; });
      if (!inList) { var r0 = byId(onlyId); if (r0 && hasCoord(r0)) list = [r0]; }
    }
    OV.ids = list.map(function (r) { return r.id; });
    OV.focusId = onlyId ? String(onlyId) : '';
    var tries = 0;
    (function attempt() {
      tries++;
      var st = window.naiMap && window.naiMap.state;
      if (!st || !st.map || typeof kakao === 'undefined' || !kakao.maps) {
        if (tries < 40) setTimeout(attempt, 160);
        return;
      }
      if (!mapVisibleNow()) { if (tries < 40) setTimeout(attempt, 160); return; }
      if (!drawOverlays()) { if (tries < 40) setTimeout(attempt, 160); return; }
      setTimeout(function () { try { st.map.relayout(); } catch (e) { /* noop */ } }, 350);
      setTimeout(function () { if (OV.map && mapVisibleNow() && OV.map === (window.naiMap.state || {}).map) { try { OV.map.relayout(); drawOverlays(); } catch (e2) { /* noop */ } } }, 700);
    })();
  }

  /* ── 클릭 처리 ─────────────────────────────────────────────── */
  function repaint(keepScroll) {
    var host = document.querySelector('#shellView');
    var y = keepScroll && host ? host.scrollTop : null;
    if (window.NAI_SHELL && window.NAI_SHELL.render) { try { window.NAI_SHELL.render('govmove'); } catch (e) { /* noop */ } }
    if (y != null) { var h2 = document.querySelector('#shellView'); if (h2) h2.scrollTop = y; }
  }
  function scrollToOpen() {
    var el = document.querySelector('#shellView .gm-card.is-open');
    if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'nearest' }); } catch (e) { /* noop */ } }
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b;
    if ((b = t.closest('[data-gm-reset]'))) {
      e.preventDefault(); GM.stage = ''; GM.grade = ''; GM.region = ''; GM.openId = ''; repaint(true); return;
    }
    if ((b = t.closest('[data-gm-stage]'))) { e.preventDefault(); GM.stage = b.getAttribute('data-gm-stage') || ''; GM.openId = ''; repaint(true); return; }
    if ((b = t.closest('[data-gm-grade]'))) { e.preventDefault(); GM.grade = b.getAttribute('data-gm-grade') || ''; GM.openId = ''; repaint(true); return; }
    if ((b = t.closest('[data-gm-region]'))) { e.preventDefault(); GM.region = b.getAttribute('data-gm-region') || ''; GM.openId = ''; repaint(true); return; }
    if ((b = t.closest('[data-gm-card]'))) {
      e.preventDefault();
      var id = b.getAttribute('data-gm-card');
      GM.openId = (GM.openId === id) ? '' : id;
      repaint(true);
      if (GM.openId) setTimeout(scrollToOpen, 40);
      return;
    }
    if ((b = t.closest('[data-gm-map]'))) {
      e.preventDefault();
      var mid = b.getAttribute('data-gm-map');
      if (mid === '1') mid = '';
      if (window.NAI_SHELL && window.NAI_SHELL.govmoveMap) { try { window.NAI_SHELL.govmoveMap(mid); } catch (e2) { /* noop */ } }
      return;
    }
    if ((b = t.closest('[data-gm-submap]'))) {
      e.preventDefault();
      var sp = String(b.getAttribute('data-gm-submap') || '').split('|');
      if (sp.length === 2 && window.NAI_GOVMOVE_LAYER && window.NAI_GOVMOVE_LAYER.showSub) {
        try { window.NAI_GOVMOVE_LAYER.showSub(sp[0], parseInt(sp[1], 10)); } catch (eSm) { /* noop */ }
      }
      return;
    }
    if ((b = t.closest('[data-gm-asset]'))) {
      e.preventDefault();
      var aid = b.getAttribute('data-gm-asset');
      if (window.naiMap && window.naiMap.focusAssets) {
        try { window.naiMap.focusAssets([aid], { label: '종전 부동산 연결 물건' }); } catch (e3) { /* noop */ }
      }
      return;
    }
    if ((b = t.closest('[data-gmr-badge]'))) {
      e.preventDefault(); GMR.badge = b.getAttribute('data-gmr-badge') || ''; GMR.openId = ''; repaint(true); return;
    }
    if ((b = t.closest('[data-gmr-reset]'))) {
      e.preventDefault(); GMR.badge = ''; GMR.q = ''; GMR.openId = ''; repaint(true); return;
    }
    if ((b = t.closest('[data-gmr-card]'))) {
      e.preventDefault();
      var rid0 = b.getAttribute('data-gmr-card');
      GMR.openId = (GMR.openId === rid0) ? '' : rid0;
      repaint(true);
      if (GMR.openId) setTimeout(scrollToOpen, 40);
      return;
    }
    if ((b = t.closest('[data-gmr-map]'))) {
      e.preventDefault();
      var rmid = b.getAttribute('data-gmr-map');
      if (window.NAI_GOVMOVE_LAYER && window.NAI_GOVMOVE_LAYER.showRecent) {
        try { window.NAI_GOVMOVE_LAYER.showRecent(rmid); } catch (eRm) { /* noop */ }
      }
      return;
    }
  });
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (t && t.id === 'gmrq' && e.key === 'Enter') {
      e.preventDefault(); GMR.q = String(t.value || '').trim(); GMR.openId = ''; repaint(true);
    }
  });

  /* 지도 핀이 남아야 하는 조건 — 지도 화면 + ids 필터 라벨이 '종전 부동산' 일 때만 */
  setInterval(function () {
    if (!OV.map) return;
    var st = window.naiMap && window.naiMap.state;
    var label = st && st.filters ? st.filters.idsLabel : '';
    if (!mapVisibleNow() || label !== GOV_LABEL) mapClear();
  }, 900);

  window.NAI_GOVMOVE = {
    render: render,
    ids: function () { return rows().map(function (r) { return r.id; }); },
    list: filtered,
    mapShow: mapShow,
    mapClear: mapClear,
    recent: recFiltered,
    recentItems: recItems,
    openRecent: openRecent,
    data: rows,
    state: GM
  };
})();
