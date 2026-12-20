/* =========================================================================
   딜브릿지 — gov_move_data.js  (🏛️ 종전 부동산 · 지방이전 물건 목록, 2026-12-20)
   -------------------------------------------------------------------------
   · 지방이전·청사 신축으로 비워질 가능성이 있는 공공 청사·부지 목록입니다.
   · 기존 assets(물건 DB)와 섞지 않고 이 화면(서브탭 🏛️ 종전 부동산)에서만 보여 줍니다.
     같은 지번의 물건이 assets에 있으면 상세에서 연결합니다.
   · 모든 수치는 공개 자료(정부 보도자료·지자체·기관 누리집·언론 보도)만 인용했고,
     확인하지 못한 값은 '미확인'으로 표시했습니다. 추정치를 넣지 않았습니다.
   · 기준일: 2026-12-20. 2차 공공기관 지방이전 계획은 2026-12-23 발표 예정입니다.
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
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
  "asof": "2026-12-20"
 }
];

/* =========================================================================
   🏛️ 종전 부동산 — 목록·상세·지도 핀 (gov_move_data.js 안에 함께 둡니다)
   · 화면은 shell.js 의 viewGovMove() → NAI_GOVMOVE.render() 가 그립니다.
   · 강남 18개 블록(ownpo.js)의 카드 화면 방식을 그대로 참고했습니다.
   · 기존 assets 와 섞지 않고 이 목록(this DATA)에서만 보여 주며,
     같은 지번의 물건이 assets 에 있으면 상세에서 연결합니다.
   ========================================================================= */
(function () {
  'use strict';

  var STAGES = ['계획', '승인', '설계', '공사', '완료'];
  var GRADES = ['확정', '높음', '검토 중', '미확인'];
  var REGIONS = ['서울', '경기', '인천'];
  var GROUPS = ['중앙행정기관 세종 이전', '2차 공공기관 지방이전 검토', '주택공급 연계 이전', '국회 세종의사당', '지자체 청사 신축'];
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
      '<div><i>현 청사</i><b>' + esc(r.building) + '</b></div>' +
      '<div><i>주소</i><b>' + esc(r.address) + '</b>' + (r.jibun && r.jibun !== '미확인' ? ' <span class="gm-jb">(' + esc(r.jibun) + ')</span>' : ' <span class="gm-jb">(지번 미확인)</span>') + '</div>' +
      '<div><i>면적</i><b>' + esc(areaText(r)) + '</b>' + (r.areaNote ? ' <span class="gm-jb">' + esc(r.areaNote) + '</span>' : '') + '</div>' +
      '<div><i>이전지</i><b>' + esc(r.dest || '미확인') + '</b></div>' +
      '<div><i>단계</i><b>' + esc(r.stage) + '</b></div>' +
      '<div><i>이전 시기</i><b>' + esc(r.timing || '미확인') + '</b></div>' +
      (r.tenure ? '<div><i>청사 소유</i><b>' + esc(r.tenure) + '</b></div>' : '') +
      '</div>';
    h += '<div class="gm-basis"><div class="gm-basis-h"><span class="gm-grade g-' + gradeCls(r.grade) + '">' + esc(r.grade) + '</span>' +
      '<span class="gm-basis-t">비워질 가능성 등급 · 근거</span></div><p>' + esc(r.gradeBasis || '미확인') + '</p></div>';
    if (r.note) h += '<div class="gm-note2"><i>비고</i> ' + esc(r.note) + '</div>';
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
      '<span><i>이전지</i><em>' + esc(r.dest || '미확인') + '</em></span>' +
      '<span><i>시기</i><em>' + esc(r.timing || '미확인') + '</em></span>' +
      '</span>' +
      '</button>' +
      (open ? detailHTML(r) : '') +
      '</article>';
    return h;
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
      '<p class="sh-sub">지방이전·청사 신축으로 비워질 가능성이 있는 공공 청사·부지 · ' + num(all.length) + '건 · 기준일 2026-12-20</p></div>' +
      '<div class="sh-tools"><button type="button" class="sh-btn primary" data-gm-map="1"' + (nCoord ? '' : ' disabled') + '>🗺️ 지도에서 보기 (' + num(nCoord) + ')</button></div></div>';

    h += '<div class="sh-kpis">' +
      '<div class="sh-kpi"><span class="k">전체</span><strong class="v">' + num(all.length) + '건</strong><span class="s">청사·부지 단위</span></div>' +
      '<div class="sh-kpi"><span class="k">확정</span><strong class="v">' + num(nConf) + '건</strong><span class="s">고시·정부 대책·이전 완료</span></div>' +
      '<div class="sh-kpi"><span class="k">높음</span><strong class="v">' + num(nHigh) + '건</strong><span class="s">이전 대상 포함 · 법령 개정 대기 등</span></div>' +
      '<div class="sh-kpi"><span class="k">검토 중</span><strong class="v">' + num(nRev) + '건</strong><span class="s">2차 공공기관 후보 · 국회</span></div>' +
      '<div class="sh-kpi"><span class="k">지금 화면</span><strong class="v">' + num(list.length) + '건</strong><span class="s">지도 표시 가능 ' + num(nCoord) + '건</span></div>' +
      '</div>';

    h += '<div class="sh-note">지방이전으로 비워질 수 있는 <b>종전 청사·부지 후보</b>입니다. 확정·높음·검토 중은 정부 발표와 공개 자료 기준이며, 같은 지번의 물건이 기존 물건 DB에 있으면 카드 상세에서 연결합니다. <b>2차 공공기관 지방이전 계획은 2026-12-23 발표 예정</b>이라 후보 기관은 모두 <b>검토 중</b>입니다.</div>';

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
    if ((b = t.closest('[data-gm-asset]'))) {
      e.preventDefault();
      var aid = b.getAttribute('data-gm-asset');
      if (window.naiMap && window.naiMap.focusAssets) {
        try { window.naiMap.focusAssets([aid], { label: '종전 부동산 연결 물건' }); } catch (e3) { /* noop */ }
      }
      return;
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
    data: rows,
    state: GM
  };
})();
