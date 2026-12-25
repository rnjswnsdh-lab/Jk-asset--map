# 📡 국토부 실거래 신고분 자동 반영 파이프라인 (rtms)

작성 2026-12-19 · 지시: 준오님 "딜브릿지와 JK 캐피탈마켓 물건에 최근에 실제로 거래된 건이 반영되지 않고 있다 → 국토부 실거래 신고분을 주기적으로 받아 자동 반영"

## 0. 한 줄 요약

- **공식 출처는 공공데이터포털 「국토교통부_상업업무용 부동산 매매 실거래가 자료」(15126463)이고, 인증키(serviceKey)가 필수다.**
  지금 작업 환경에는 그 키가 없다 → **인증키 신청 대기**. 키 없이 되는 길은 실거래가 공개시스템(rt.molit.go.kr) CSV 다운로드인데, 이 셸에서는 2026-12-19 현재 접속이 막힌다(브라우저로는 됨). 대신 2026-11-27에 받아 둔 5년치 원본(`work/rtms/rtms_all.csv`)으로 **최근 6개월(2026-06~11) 시드**를 만들어 파이프라인 전체를 검증했다.
- 수집기·매처·데이터·렌더 모듈·스케줄 정의까지 완성했다. 키를 넣고 스케줄을 등록하면 매일 06:45에 자동 누적된다.

## 1. 출처 실사 (2026-12-19 확인)

### ① 공공데이터포털 — 국토교통부_상업업무용 부동산 매매 실거래가 자료 (권장·주 경로)

| 항목 | 확인값 |
|---|---|
| 문서 URL | https://www.data.go.kr/data/15126463/openapi.do |
| OpenAPI명 | 국토교통부_상업업무용 부동산 매매 실거래가 자료 (등록 2024-01-25, 수정 2026-07-22) |
| 요청 URL | `https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade` |
| 인증키 | **필수**. `serviceKey` (공공데이터포털 일반 인증키). 2026-12-19 키 없이 호출 → HTTP 401 `SERVICE_KEY_IS_NULL`(returnReasonCode 20) 확인 |
| 요청변수 | `LAWD_CD`(법정동코드 앞 5자리, 예 11110 서울 종로구), `DEAL_YMD`(계약년월 6자리, 예 202611), `numOfRows`, `pageNo` (문서상 앞 둘은 필수, 뒤 둘은 선택) |
| 응답 | XML. 정상 `resultCode` 000. 목록 `<item>`: `sggCd`(지역코드) `sggNm`(시군구) `umdNm`(법정동) `buildingType`(일반/집합) `jibun`(지번) `buildingUse`(건물주용도) `landUse`(용도지역) `dealYear` `dealMonth` `dealDay` `floor` `buildYear` `dealAmount`(만원) `shareDealingType`(지분거래구분) `plottageAr`(대지면적) `buildingAr`(건물면적) `cdealType`(해제여부) `cdealDay`(해제사유발생일) `dealingGbn`(중개/직거래) `estateAgentSggNm`(중개사소재지 시군구) `slerGbn`(매도자 개인/법인/공공기관/기타) `buyerGbn`(매수자 개인/법인/공공기관/기타) + `totalCount` `numOfRows` `pageNo` |
| 비용·허락 | 무료 · 이용허락범위 제한 없음(공공누리 1유형 상당) · 업데이트 실시간 |
| 신청·승인 | 개발단계 자동승인 / 운영단계 자동승인 |
| 트래픽 | **개발계정 일 10,000회**. 운영계정은 활용사례 등록 후 신청하면 증설. 초과 시 에러코드 22 · HTTP 429. **2026-12-25 실측: 토지(`LandTrade`, 15126466)만 일 1,000회** (응답 헤더 `X-RateLimit-Limit: 1000`). 한 번 수집에 512콜(시군구 256×월 2)이라 토지는 하루 두 번 돌리면 한도 초과 — 같은 날 재실행 반복 금지 |
| 개인정보 | "상업업무용 부동산 중 **일반건축물의 지번정보는 일부만 제공**"(화면 설명 그대로) — 지번이 `1**`처럼 마스킹된다. 매수·매도는 실명이 아니라 개인/법인/공공기관/기타 **구분**만 온다 |

**같은 계열(2차 신청 후보)**: 국토교통부_공장 및 창고 등 부동산 매매 실거래가 자료 — https://www.data.go.kr/data/15126470/openapi.do · `https://apis.data.go.kr/1613000/RTMSDataSvcInduTrade/getRTMSDataSvcInduTrade` (동일 조건: 키 필요·개발 10,000/일·자동승인). 물류센터·공장·창고 물건엔 이쪽이 맞다.

**키 신청 절차 (사람이 할 일 — data.go.kr 로그인 필요)**
1. data.go.kr 로그인(준오님 계정) → 위 문서 URL 열기 → **활용신청** 버튼.
2. 활용목적·활용내용·활용기간 등 입력(아래 문구를 그대로 넣으면 된다) → **자동승인**(개발·운영).
3. 마이페이지 → 활용신청 현황(또는 인증키 발급)에서 **일반 인증키** 확인. (Encoding/Decoding 두 종류가 나오면 **Decoding** 키를 저장. 코드가 URL 인코딩을 한다.)
4. 승인 직후에는 게이트웨이 반영에 수분~수시간 걸릴 수 있다(일시적 403은 키 오류가 아닐 수 있음).
5. 받은 키는 공개 저장소가 아닌 곳에 둔다: `/workspace/.config/rtms/service_key` 파일(한 줄) 또는 환경변수 `RTMS_SERVICE_KEY`. 키를 코드·커밋에 넣지 않는다.

**신청서에 넣을 문구**
- 서비스명: `딜브릿지`
- 서비스 URL: `https://dealbridge.co.kr/`
- 활용 목적: `상업용 부동산 물건별 실거래 확인`
- 활용 내용(보완): 상업용 부동산 물건 DB(오피스·물류·호텔·리테일·DC 등)의 지번·주소와 국토교통부 상업업무용 부동산 매매 실거래 신고 자료를 대조해, 물건별 최근 실거래 사례(계약일·금액·평당가)를 사내 물건 검색·시장분석 화면에 반영. (필요하면 「공장 및 창고 등 부동산 매매 실거래가 자료」도 같은 문구로 함께 신청.)

### ② 키 없이 — 국토교통부 실거래가 공개시스템 자료제공 CSV

| 항목 | 확인값 |
|---|---|
| 페이지 | https://rt.molit.go.kr/pt/xls/xls.do (상업/업무용 → 매매) |
| 다운로드 | `POST https://rt.molit.go.kr/pt/xls/ptXlsCSVDown.do` (xls.do 폼의 "CSV 다운") — `srhThingNo=F`(상업/업무용) `srhDelngSecd=1`(매매) `srhAddrGbn=1`(지번)/2(도로명) `srhSidoCd` `srhFromDt` `srhToDt` |
| 한도 | **시도별 계약일자 범위 최대 1년**. **일 100건 다운로드**(`ptXlsDownCheck.do` → `{"cnt":N}`, IP 기준) |
| 컬럼 | `시군구, 유형, 지번, 도로명, 용도지역, 건축물주용도, 도로조건, 전용/연면적(㎡), 대지면적(㎡), 거래금액(만원), 층, 매수, 매도, 계약년월, 계약일, 지분구분, 건축년도, 해제사유발생일, 거래유형, 중개사소재지` (CP949) |
| 2026-12-19 실측 | **이 작업 셸에서는 rt.molit.go.kr 접속 타임아웃**(DNS는 27.101.224.26). **브라우저(원격 Chrome)로는 다운로드 성공** — 서울 2026-10-01~12-19 도로명주소 CSV 1,782행 확보(검증 후 `downloads/상업업무용(매매)_실거래가_20261219110045.csv`) |
| 주의 | 사이트 안내: "법적 효력 없음, 참고용. 외부 공개 시에는 신고일 기준 **공식통계**를 이용" — 화면·보고에는 공식 API를 쓰는 게 맞다 |

**지번 마스킹 실측(보관 5년치 142,857건)**
- `일반`(건물 전체) 거래 **2,549건(최근 6개월) 전부 지번 마스킹**(`1**` 등). 5년치 전체에서도 **일반건축물은 100% 마스킹**이었다.
- 마스킹 안 된 거래는 전부 `집합`(호별) 거래다. → **지번 완전일치 매칭은 집합(호별) 거래에서만 가능**하다. 건물 단위 거래는 unmatched(지번 마스킹)로 쌓아 사람이 본다.
- 도로명주소 모드로 받아도 `도로명`은 번지 없는 도로명뿐(예 `청계천로`)이고 지번은 그대로 마스킹 — 도로명 매칭에도 도움이 안 됐다.

### ③ 2026년 행정구역 개편 반영 (LAWD_CD)

2026년 개편으로 5자리 시군구 코드가 바뀌었다(강원 42→51, 전북 45→52, 광주·전남→전남광주통합특별시 12, 인천 중구·동구·서구→제물포·영종·서해·검단구, 화성시→만세·효행·병점·동탄구, 군위군→대구 27720). **옛 코드로는 0건이 온다.**
`tools/rtms_lawd_cd.json` — 2026년 개편 반영 256개 시군구 코드표(교차 확인: 2026-10-05 실측 공개표 `kimju1416/realestate-mcp lawd-codes.js`, `화성시 동탄구 41597` 등 법정동코드 조회 사이트 일치).

## 2. 구성 (저장소 `Jk-asset--map`)

| 파일 | 하는 일 |
|---|---|
| `tools/rtms_collect.py` | 수집. `--source api`(인증키 필요, LAWD_CD×월 페이지네이션) · `--source csv`(키 없이, rt.molit.go.kr) · `--source archive`(보관 CSV 변환). 해제 건 제외 전 레코드를 표준 21필드로 정규화, 매수·매도는 `개인/법인/공공기관/기타`만 허용(그 밖의 값은 버림 = 실명 방지), 내용 해시로 중복 제거 |
| `tools/rtms_match.py` | 지번 매칭 → `data/rtms_deals_{YYYY}.json` 갱신(append·upsert, 기존 것 삭제 안 함) |
| `tools/rtms_sync.py` | 한 번에: 수집 → assets 시트 읽기(`gog --readonly sheets get assets!A:F`, 3000행씩) → 매칭 → 저장. 키 없으면 `no_service_key` 반환 |
| `tools/rtms_lawd_cd.json` | 2026년 개편 반영 시군구 코드표 256개 |
| `tools/rtms_selftest.py` | 샘플 10건 자체검증(매칭/미매칭 분리) |
| `data/rtms_deals_2026.json` | **추가 전용** 실거래 데이터(기존 `comps` 덮어쓰지 않음). `meta` · `deals`(매칭) · `unmatched`(미매칭) |
| `rtms.js` | 렌더 모듈. 데이터를 읽어 `window.OAAB_RTMS` 로 노출. **`일반(건물)` 거래만** 기존 시장분석 `comps` 표에 덧붙임(집합 호별은 섞지 않음) |

### 데이터 스키마 (`data/rtms_deals_2026.json`)

```json
{"meta": {"schema":"rtms-deals-v1", "asOf":"…", "window":{"from":"2026-06","to":"2026-11"},
          "source":{"name":"국토교통부 실거래가 공개시스템 상업업무용 매매 신고","apiDoc":"…","apiUrl":"…"},
          "rules":{…}, "counts":{…}, "assets":{ "<assetId>": {dealCount, latest, suggest} }},
 "deals": [{"id":"rtms-…","assetId":"off-fnd-104","sector":"office","name":"로즈데일빌딩",
            "addr":"서울특별시 강남구 수서동 724","jibun":"724","sub":"수서동",
            "py":12.0,"sqm":39.55,"price":2.24,"ppp":1867.0,"date":"2026-11-25",
            "status":"실거래신고","src":"국토교통부 실거래가 공개시스템 상업업무용 매매 신고",
            "grade":"확정(신고)","source":"…","asOf":"…",
            "level":"집합(호별)","isPartial":true,"buildingType":"집합","use":"…","zone":"…",
            "floor":…,"built":…,"dealType":"중개거래","sellerGbn":"개인","buyerGbn":"개인",
            "match":"지번 일치"}],
 "unmatched": [{"id":"…","reason":"지번 마스킹(일반건축물 — 지번 확정 불가) | 동일 지번 복수 자산(모호)",
               "sgg":"…","jibun":"1**","type":"일반","use":"업무","amt":9612.09,"date":"2026-10-…",
               "source":"…","asOf":"…","grade":"미매칭", "candidates":["…"]}]}
```

- `comps` 스키마와 맞춘 필드: `sector, name, region, sub, addr, py, sqm, price(억원), ppp(만원/평), date, status, src, grade`.
- 추가 필드: `source`(원본 API/URL), `asOf`(기준일), `grade`(확정(신고)/미매칭), `level`, `isPartial`, `sellerGbn`/`buyerGbn`(구분만), `match`.
- `meta.assets[assetId].suggest` — `updated_at`·`price_info` 보강용 **제안 문구**(시트에는 자동으로 쓰지 않는다).

## 3. 매칭 규칙과 한계

**규칙 (추정 금지)**
1. assets `address`에서 `시도 · 시군구 · 동 · 번지`를 뽑아 정규화(시도 약칭 통일, 공백 제거, 번지 선행 0 제거, `산` 유지). 지번이 없는 도로명 주소는 후보에서 빠진다(assets 13,956건 중 지번 파싱 11,140건).
2. 실거래 `sgg`(예 `경기도 성남시 분당구 삼평동`)와 `jibun`을 같은 방식으로 정규화해 **네 조각이 모두 같을 때만** 매칭.
3. 같은 지번에 자산이 2건 이상이면(동일치) 매칭하지 않고 `unmatched`(동일 지번 복수 자산)에 후보 ID와 함께 남김.
4. 지번에 `*`가 있으면(마스킹) 절대 매칭하지 않음 → `unmatched`(지번 마스킹). 이 중 **거래금액 100억 이상만** 파일에 수록(그 아래 소액 호별거래는 건수만 `meta`에 기록).
5. 같은 동에 자산이 있지만 번지가 다르면 매칭하지 않음(건수만 `meta`에 기록).
6. 해제 신고(`해제사유발생일`) 건은 매칭에서 제외.
7. `grade`는 매칭된 거래 모두 `확정(신고)` — 국토부 신고 자료 + 지번 완전일치. 추정 등급은 만들지 않는다.

**한계 (숨기지 않음)**
- **일반건축물 지번 마스킹** 때문에 건물 단위(일반) 거래는 지번으로 확정 매칭할 수 없다(최근 6개월 실측: 일반 2,207건 중 매칭 0건, 전부 마스킹). 지금 매칭되는 것은 **집합건물 호별 거래**뿐이다(같은 지번 건물 안의 호별 신고). `level: "집합(호별)", isPartial: true` 로 표시했고 `comps` 표(연면적·매매가 기준 건물 사례)에는 섞지 않는다.
- `집합` 거래의 면적은 호별 전용/연면적이라 건물 전체 연면적이 아니다 → 평당가(`ppp`)도 호별 기준이다.
- assets 주소가 도로명만이거나 구·동 단위인 건(약 2,800건)은 지번 대조 자체가 불가.
- 2026년 개편으로 이름이 바뀐 지역(인천 중구→제물포구 등)은 assets 주소 표기가 옛 이름이면 매칭이 안 된다.
- 실거래는 신고 기준이라 해제·정정이 뒤에 반영된다(해제 신고 건은 매칭 제외).
- rt.molit.go.kr CSV 경로는 이 셸에서 접속 불가(키 확보 전까지는 자동 수집이 멈춘다). 브라우저로는 받아진다.

## 4. 스케줄 (매일 06:45) · 초기 백필

- 정의: `scheduled-actions/📡-국토부-실거래-자동-반영/action.md` (+ `check.sh` — 인증키가 준비됐을 때만 실행)
- 매일: 최근 2개월(전월·당월) API 재조회 → 새 신고·정정 반영(upsert) → `data/rtms_deals_{YYYY}.json` → `git add <그 파일>` → 커밋·푸시.
- 초기 백필(키 발급 직후 1회): `python3 tools/rtms_sync.py --months 6 --refresh` (256개 시군구 × 6개월 = 1,536콜 + 페이지, 개발계정 일 10,000회 안에 들어간다).
- 키가 없으면 check.sh가 quiet(실행 안 함) → 준오님이 data.go.kr에서 키를 발급해 `/workspace/.config/rtms/service_key`에 넣으면 그날부터 돈다.

## 5. 2026-12-19 시드·검증 결과

- 시드: 2026-11-27 수집 보관본(`work/rtms/rtms_all.csv`, 서울+경기) → 최근 6개월(**2026-06 ~ 2026-11**) 9,642건(해제 406건 제외 9,236건) → assets 13,956건(2026-12-19 시트 스냅샷)과 지번 매칭.
  - **매칭 552건 / 52개 물건**, 미매칭 수록 276건(지번 마스킹 205건 + 동일 지번 복수 자산 71건), 같은 동·다른 번지 4,941건(미수록), 해당 동 자산 없음 1,595건(미수록).
  - 매칭 상위: rtms-004 99 · rtms-003 85 · off-fnd-104(로즈데일빌딩) 49 · off-rst-018 40 · off-rst-015 36 …
- 검증: `tools/rtms_selftest.py`(샘플 10건 매칭/미매칭 분리) · 로컬 페이지 하네스에서 `window.__errs` 0건 — 아래 "검증" 절.

## 5-1. 검증 (2026-12-19)

| 항목 | 결과 |
|---|---|
| 샘플 10건(`tools/rtms_selftest.py`, 실제 2026-06~11 신고분) | **ok: true**. 매칭 4(지번 일치, grade 확정(신고)·source·asOf 있음) / 미매칭 2(지번 마스킹) / 미매칭 2(동일 지번 복수 자산·candidates 포함) / 같은 동·다른 번지 1·해당 동 자산 없음 1 → 둘 다 매칭 안 됨(미매칭 목록에도 안 넣음) |
| 딜브릿지 로컬 페이지 하네스 (index.html 에 rtms.js 주입, playwright) | 주입 전 `window.__errs` 0 → 주입 후 **0**. `OAAB_RTMS.summary()`: deals 552·assets 52·unmatched 276·general 0·unit 552. `byAsset('off-fnd-104')` 49건 |
| 기존 comps 보존 | `OAAB_MKT_DASH.sectors.office.comps` 226 → 226 (집합 호별 거래는 안 섞임) |
| '일반(건물)' 거래 경로 확인 | 첫 거래를 일반(건물)로 바꾼 사본으로 실험 → comps 226 → **227** (신규 추가), `__errs` 0 |
| JK 캐피탈마켓(app.html, 게이트 통과 후) | `OAAB_RTMS` 로드·summary 동일, 페이지 오류 0 |
| 라이브 `dealbridge.co.kr` 현재 | `window.__errs` 0 (rtms.js 미머지 상태 — 당연히 없음). `OAAB_RTMS` undefined |
| API 키 없음 | 수집기`no_service_key`(rc 2). 가짜 키로 호출 → `공공데이터포털 오류 30 SERVICE_KEY_IS_NOT_REGISTERED_ERROR`(키 자리·URL·파서 정상) |
| 키 없는 CSV 경로 (셸) | `URLError timed out`(rc 4) — 이 환경에서 rt.molit.go.kr 차단 확인 |
| 스케줄 check.sh | 키 없음 → quiet(exit 1) · 임시 키 파일 → fired(exit 0) · 다시 지우고 quiet 확인 |
| `rtms_sync.py` (수집 생략, 보관본으로) | `ok:true changed:true matched 552` · 같은 입력 재실행 → `changed:false`(파일 그대로) |

## 5-2. 머지·등록 (메인에서 할 일)

- 브랜치: `feat/rtms-pipeline-20261219` — 딜브릿지 `75873c1` · JK 캐피탈마켓 `50b786c` (둘 다 origin/main 에서 한 커밋).
  머지는 fast-forward: 각 저장소 main 체크아웃에서 `git merge --ff-only origin/feat/rtms-pipeline-20261219` → push.
- 딜브릿지 `index.html` 한 줄(충돌 작업 끝난 뒤): `market_dash_2026q3.js` 다음에 `<script src="rtms.js?v=20261219a"></script>`.
- 스케줄 등록(키 없이 지금 등록할 때 — check 가 quiet 라 `--allow-unproven` 필요):
  `scheduled-action register "scheduled-actions/📡-국토부-실거래-자동-반영" --allow-unproven`
  (키를 먼저 넣으면 check 가 fired 상태라 그냥 `scheduled-action register …` 만으로 된다.)
- 키 발급 뒤 1회 백필: `cd /workspace/work/rtms-pipeline-wt && python3 tools/rtms_sync.py --months 6 --refresh`


## 6. 화면 연결 (남은 한 줄)

`index.html`(딜브릿지)은 다른 작업이 같은 파일을 고치는 중이라 **건드리지 않았다**. 충돌이 끝나면 `market_dash_2026q3.js` 바로 뒤에 한 줄을 넣으면 된다:

```html
<script src="rtms.js?v=20261219a"></script>
```

(JK 캐피탈마켓은 같은 브랜치에 이미 `app.html` 한 줄과 `assets/market/rtms.js`·`assets/market/rtms_deals_2026.json` 이 들어 있다.)

## 7. 운영할 때 염두에 둘 것

- `price_info`·`updated_at` 보강 문구는 `data/rtms_deals_2026.json` 의 `meta.assets[id].suggest` 에 생성했지만 **시트에는 쓰지 않았다** — 현재 매칭은 모두 집합(호별) 거래라 기존 `price_info`(감정가·매각가 등)를 덮어쓸 수 있어서다. 사람 확인 후 반영.
- `rtms-001~032` (price_chart_20y.js) 는 2026-11-27 작업에서 등록된 자산이고, 이 파이프라인은 그 자산들과도 지번이 맞으면 자동으로 거래를 붙인다(랄 중 rtms-002·003·004·005·008·012·015·016·020·022·027·028·029·031 14개).
- 기존 `work/rtms/` (5년치 CSV·매칭 스크립트) 의 `collect.py`·`match_v2.py` 로직을 extends 해서 `tools/` 로 옮겼다 — 새 수집 코드를 따로 만든 게 아니다.



## 8. 2026-12-19 실API 6개월 백필 결과 (인증키 반영)

- **인증키**: 준오님이 볼트 named secret `RTMS_SERVICE_KEY`(국토부 상업업무용 실거래 API 인증키)로 저장 → 코드는 환경변수로만 읽는다(값은 어디에도 기록하지 않는다).
- **수집**: `tools/rtms_collect.py --source api --months 6 --end 2026-12-19 --refresh` 와 같은 조건. 256개 시군구(2026년 개편 코드표) × 6개월(2026-07 ~ 2026-12) = 1,536캐시파일(페이지 포함), **API 오류 0건**. 개발계정 일 10,000콜 한도 안.
  - 원시 응답 캐시: `/workspace/work/rtms_pipeline/raw_api/{LAWD}_{YYYYMM}.json` (공개 저장소 밖).
  - 수집 레코드 **17,495건**(내용 해시 중복 제거 후), 해제 신고 535건 제외 → 매칭 대상 16,960건.
- **버그 수정 — `sgg` 시도 누락**: API 응답의 `sggNm` 에는 시도가 없다(예 `종로구`). `sgg = sggNm + ' ' + umdNm` 로 저장하면 `종로구 낙원동` 이 되어 자산 주소(`서울특별시 종로구 낙원동 …`)와 시도가 어긋나 매칭이 0건이 된다.
  - `api_item_to_rec(d, lawd)`: `sgg = LAWD[lawd]`(정식 시도+시군구, 예 `서울특별시 종로구`) + `' '` + `umdNm`.
  - 이미 받아 둔 캐시를 읽을 때도 파일명의 `lawd` 로 `sgg` 를 보정하고, 키(해시)에 `sgg` 가 들어가므로 `key` 를 함께 재계산한다(`fix_cached_sgg`).
- **매칭 결과(API 6개월분)**: 매칭 **465건 / 62개 물건**(전부 집합(호별), 일반(건물) 0건 — 지번 마스킹), 미매칭 수록 418건(지번 마스킹 223 · 동일 지번 복수 자산 195), 같은 동·다른 번지 7,424 · 해당 동 자산 없음 4,079 · 지번 마스킹 4,797 · 동일 지번 복수 자산 195.
- **병합 후 파일(시드 2026-06~11 + API 2026-07~12, upsert)**: `data/rtms_deals_2026.json`
  - deals **552 → 697건**(시드 552건 중 320건은 같은 거래가 API 신고분으로 id 일치 갱신, 신규 145건: 07 9 · 08 10 · 09 27 · 10 41 · 11 41 · **12 17**), 물건 **52 → 70곳**, unmatched **276 → 472건**, window **2026-06 ~ 2026-12**, asOf **2026-12-19**.
  - 시드 6월분 231건은 6개월 창(7~12월) 밖이라 그대로 남는다(CSV 출처·asOf 2026-11-27). 중복(같은 물건·계약일·층·금액·면적) 0건.
- `tools/rtms_selftest.py` 재실행 ok(오류 0).


## 9. 2026-12-19 유형 확장 — 공장창고·토지·아파트·오피스텔·연립다세대·단독다가구 (매매 6종 추가)

### 9-1. 활용승인 9종 실호출 확인 (2026-12-19, 같은 serviceKey · 단건 프로브 + 전국 수집)

| 구분 | 유형 | API 코드 | 엔드포인트 (`apis.data.go.kr/1613000/…`) | 문서(data.go.kr) | 실호출 |
|---|---|---|---|---|---|
| 매매 | 상업업무용 | `NrgTrade` | `RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade` | 15126463 | 000 (기존) |
| 매매 | 공장 및 창고 등 | `InduTrade` | `RTMSDataSvcInduTrade/getRTMSDataSvcInduTrade` | 15126470 | 000 |
| 매매 | 토지 | `LandTrade` | `RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade` | 15126466 | 000 |
| 매매 | 아파트(상세) | `AptTradeDev` | `RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev` | 15126468 | 000 |
| 매매 | 오피스텔 | `OffiTrade` | `RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade` | 15126464 | 000 |
| 매매 | 연립다세대 | `RHTrade2` | `RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade2` | 15126467 | 000 (2026-10 개편판 — 이름 끝 `2`) |
| 매매 | 단독/다가구 | `SHTrade` | `RTMSDataSvcSHTrade/getRTMSDataSvcSHTrade` | 15126465 | 000 |
| 전월세 | 아파트 전월세 | `AptRent` | `RTMSDataSvcAptRent/getRTMSDataSvcAptRent` | 15126474 | 000 (이번 연동 범위 밖) |
| 전월세 | 오피스텔 전월세 | `OffiRent` | `RTMSDataSvcOffiRent/getRTMSDataSvcOffiRent` | 15126475 | 000 (이번 연동 범위 밖) |

- **미승인(코드 30 `SERVICE_KEY_IS_NOT_REGISTERED_ERROR`)**: `AptTrade`(구 비상세 — 상세 Dev 가 승인)·`RHTrade`(구버전 — `RHTrade2` 가 승인)·`SilvTrade`(분양/입주권)·`RHRent`·`SHRent`. → **9종 = 매매 7종 + 전월세 2종**.
- 이 파이프라인은 **매매 7종**(상업업무용 + 이번에 추가한 6종)을 다룬다. 전월세 2종은 응답은 되지만 매매가 아니므로 넣지 않았다.
- `--types` 값: `all` 또는 `nrg`(상업업무용) `indu`(공장창고) `land`(토지) `apt`(아파트) `offi`(오피스텔) `rh`(연립다세대) `sh`(단독다가구). **기본값은 기존과 같은 `nrg`** — 전 유형은 `--types all`.

### 9-2. 응답 필드 → 표준 레코드 매핑 (`tools/rtms_collect.py` `api_item_to_rec`)

| 유형 | sggNm | 면적(`area`) | 대지(`land`) | 건물/단지명(`name`) | 유형메모 | 비고 필드 |
|---|---|---|---|---|---|---|
| 상업업무용·공장창고 | 있음(시도 없음 → lawd 보정) | `buildingAr` | `plottageAr` | — | `buildingType`(일반/집합)·`buildingUse`·`landUse` | `shareDealingType`·`floor` |
| 토지 | 있음 | `dealArea` | `dealArea` | — | 지목 `jimok`→`use`·`jimok` | `shareDealingType` · **buildingType 없음** |
| 아파트(`AptTradeDev`) | **없음** → lawd | `excluUseAr` | — | `aptNm` | `type=집합`·`use=아파트` | `aptSeq`·`aptDong`·`roadNm`→`road`·`bonbun/bubun`(지번 비면 복원)·`rgstDate` |
| 오피스텔 | 있음 | `excluUseAr` | — | `offiNm` | `type=집합`·`use=오피스텔` | `floor` |
| 연립다세대(`RHTrade2`) | **없음** → lawd | `excluUseAr` | `landAr` | `mhouseNm` | `houseType`(연립/다세대)→`use`·`house_type` | `rgstDate` |
| 단독/다가구 | **없음** → lawd | `totalFloorAr` | `plottageAr` | — | `houseType`(단독/다가구)→`use`·`house_type`, `type=일반` | — |

- **`sgg` 시도 보정**(§8 과 같은 이유): API `sggNm` 에는 시도가 없다 → `LAWD[lawd]`(정식 시도+시군구)+` `+`umdNm`. 구버전 캐시도 `fix_cached_sgg` 로 보정하고 `key` 재계산.
- **`key`(id) 규칙**: 기존 상업업무용·시드/CSV 키는 **그대로**(이미 쌓인 697건과 일치). 새 6개 유형만 해시 입력 끝에 API 코드를 붙여 유형 간 충돌을 막는다.
- **유형 표기(`type`)**: `상업업무용`, `공장창고`, `토지`, `아파트`, `오피스텔`, `연립다세대`, `단독다가구`. 함께 `api`(API 코드)·`bldgNm`(단지명)·`houseType`·`jimok`·`areaKind`·`land` 를 넣는다.
- **레벨(`level`)**: `type=집합`(상업업무용·공장창고 집합분 · 아파트 · 오피스텔 · 연립다세대) → `집합(호별)`·`isPartial: true` / `토지` → `토지(필지)` / 그 밖(상업업무용·공장창고 일반, 단독다가구) → `일반(건물)`.
- **면적 종류(`areaKind`)**: 상업업무용·공장창고 `건물면적`, 토지 `토지면적`, 아파트·오피스텔·연립다세대 `전용면적`, 단독다가구 `연면적` (평당가 `ppp` 도 이 면적 기준).
- **출처**: 레코드 `source` = 해당 API URL(`https://apis.data.go.kr/1613000/<서비스>/get…`), `sourceDoc` = 해당 data.go.kr 문서 URL, `asOf`, `grade: "확정(신고)"`. `meta.sources` 에 유형별 목록.

### 9-3. 지번 마스킹 실측 (전국 256개 시군구 × 2026-11, 해제 포함)

| 유형 | 수집 | 지번 마스킹(`*`) | 비율 | 해제 | 해제 제외 후 매칭 대상 | 매칭 | 비고 |
|---|---:|---:|---:|---:|---:|---:|---|
| 공장창고 | 676 | 396 | 58.6% | 19 | 657 | **4건 / 3물건** | 일반 건물은 마스킹, `집합`(지식산업센터 호실 등)은 지번 공개 |
| 토지 | 25,140 | 25,140 | **100%** | 380 | 24,760 | **0건** | 지번 완전 마스킹(`산*` 등) — 지번 매칭 불가 |
| 아파트 | 33,727 | 0 | 0% | 328 | 33,399 | **317건 / 82물건** | 상세 자료(`AptTradeDev`)는 지번 완전 공개 |
| 오피스텔 | 2,652 | 0 | 0% | 23 | 2,629 | **75건 / 37물건** | 지번 완전 공개 |
| 연립다세대 | 5,753 | 0 | 0% | 79 | 5,674 | **14건 / 12물건** | `RHTrade2` 지번 완전 공개 |
| 단독다가구 | 2,529 | 2,529 | **100%** | 64 | 2,465 | **0건** | 지번 일부만 공개(전부 마스킹) — 지번 매칭 불가 |
| **합계** | **70,477** | | | **893** | **69,584** | **410건 / 131물건** | 미매칭 수록 132건(마스킹 85 · 동일 지번 복수 자산 47) |

- 유형별 미매칭 사유(해제 제외 후): 아파트 — 해당 동 자산 없음 14,360 · 같은 동·다른 번지 18,708 · 동일 지번 복수 자산 14 / 오피스텔 — 541 · 1,980 · 26 (+지번 없음 7) / 연립다세대 — 1,888 · 3,771 · 1 / 공장창고 — 지번 마스킹 380 · 같은 동·다른 번지 199 · 해당 동 자산 없음 68 · 동일 지번 복수 자산 6 / 토지·단독다가구 — 전부 지번 마스킹.
- 매칭 물건의 섹터: living 98곳(330건: 아파트 260 · 오피스텔 54 · 연립다세대 14 · 공장창고 2), 그 밖 retail 67건 · office 11건 · hotel 2건(33곳) — 주상복합·복합단지처럼 **한 지번에 여러 건물**이 있어 지번만 일치하는 사례(예: 롯데마트와 아파트 단지가 같은 지번). 지번 완전일치 규칙상 매칭으로 두되, 레코드에 `type`·`bldgNm` 이 있으니 화면에서 건물명으로 걸러 볼 수 있다.
- **한계(숨기지 않음)**: 토지·단독다가구는 공개 지번이 마스킹돼 지번 완전일치 매칭이 사실상 0건이다(거래 건수·금액은 수집되나 매칭 불가 → 마스킹 100억 이상만 unmatched 에 수록). 아파트·오피스텔·연립다세대 매칭은 모두 `집합(호별)`(전용면적 기준 평당가)이며, 지번은 같지만 호실은 다른 거래일 수 있다(기존 상업업무용 집합 거래와 같은 성질).

### 9-4. 파일 반영 · 검증 (2026-12-19)

- `data/rtms_deals_2026.json` (기존 697건/70물건 위에 2026-11 6개 유형 upsert): **deals 1,107건 / 물건 179곳 / unmatched 604건**, window 2026-06 ~ 2026-12, asOf 2026-12-19.
  - 유형별: 상업업무용 697(70곳) · 아파트 317(82곳) · 오피스텔 75(37곳) · 연립다세대 14(12곳) · 공장창고 4(3곳). 전부 `집합(호별)`(일반(건물)·토지(필지) 0건 — 지번 마스킹).
  - `meta.types`·`meta.sources`·`counts.byType`·`counts.byLevel`·`counts.landMatched` 추가. 기존 697건은 손대지 않음(id 동일).
- `rtms.js`: `deals({type})` 필터 · `byAssetType(id)` · `unmatched({type})` · `summary()` 에 `byType`·`types`·`land` 추가 · `toComp().extra` 에 유형·단지명·면적종류. `level==='일반(건물)'` 만 comps 에 덧붙이는 원칙 그대로(토지(필지)·집합(호별)은 제외). `index.html` 캐시 버전 `rtms.js?v=20261219b`.
- 검증: `tools/rtms_selftest.py` — 기존 10건 + 확장 9건(7개 유형 실응답 필드 모양으로 수집→매칭; 유형·레벨·면적종류·마스킹 거부·시도 보충·키 안정성·구캐시 보정) **ok: true**.
  quickjs 하네스(`OAAB_MKT_DASH` + `rtms.js` + `data/rtms_deals_2026.json`): summary deals 1107 · byType(아파트 317·오피스텔 75·연립다세대 14·공장창고 4·상업업무용 697) · `deals({type:'아파트'})` 317 · 시장분석 comps 6섹터 수 226/45/5/3/2/5 그대로.

### 9-5. 운영(스케줄·백필)에 필요한 변경

- `scheduled-actions/📡-국토부-실거래-자동-반영/action.md` 실행 명령에 **`--types all`** 추가:
  `RTMS_SERVICE_KEY="$RTMS_SERVICE_KEY" python3 tools/rtms_sync.py --months 2 --refresh --types all`
  (2개월 × 256개 시군구 × 7개 API ≈ 3,584콜, API 별 ≈ 512콜 — 개발계정 일 10,000콜/API 안. 새 유형 캐시는 `raw_api/<ApiId>/<LAWD>_<YYYYMM>.json`, 상업업무용은 기존 `raw_api/<LAWD>_<YYYYMM>.json` 그대로.)
  `--types` 를 빼면 기존처럼 상업업무용만 돈다(하위호환).
- 이번 1차 수집은 **2026-11 한 달**(신규 6개 유형) 전국 분이다. 나머지 5개월(2026-07~10, 2026-12) 백필 명령(API 별 1,280콜, 한도 안):
  `python3 tools/rtms_sync.py --types indu land apt offi rh sh --months 6 --end 2026-12-19 --refresh`
  (또는 후속 회차에서 `--types all --months 2 --refresh` 로 매일 누적).
- JK 캐피탈마켓 사본: `assets/market/rtms.js`·`assets/market/rtms_deals_2026.json` 을 이 브랜치 것으로 갱신하고 `app.html` 의 `rtms.js?v=20261219a` → `v=20261219b`.



## 10. 2026-12-19 추가 — 지번 마스킹 거래 추정 매칭 (면적·연도 대조)

지시: 준오님 "면적 등으로 다동으로 매칭해볼 수 있지 않나?" → 지번이 `1**` 로 가려진 거래를 자산의 대지면적·연면적·건축년도·용도지역/지목으로 대조해 **별도 등급**으로만 기록한다.

### 10-1. 원칙(엄격)
- 대상: 매매 4종(`NrgTrade` 일반건축물 · `InduTrade` 일반 · `SHTrade` · `LandTrade`)의 지번 마스킹(`*` 포함) 거래. `집합`(호별) 마스킹 거래는 제외.
- 조건: ① 같은 시도·시군구·법정동 ② 지번 앞자리 일치(예 `1**`→1로 시작, `산*`→산 여부 일치, `*`는 산 여부만) ③ 대지면적 ±2%(`plottageAr`/`dealArea` ↔ 자산 `대지면적`) ④ 건물연면적 ±2%(`buildingAr`/`totalFloorAr` ↔ 자산 `연면적`, 건물 유형만 — 토지는 면적만) ⑤ 건축년도 ±1년(`buildYear` ↔ 자산 사용승인/준공 연도, 양쪽 다 있을 때만) ⑥ 용도지역(양쪽 다 있을 때; `지역/지구/구역` 떼고 부분일치) ⑦ 지목(토지, 양쪽 다 있을 때 일치).
- 산출: **확정 `deals[]`·`comps` 와 절대 섞지 않는다.** 별도 `approx[]` 배열에만 넣고 `grade: "추정(면적·연도 대조)"`, `matchKind: "approx"`, `candidateCount`(동일 조건 후보 자산 수), `candidateRank`, `candidateAssetIds`, `matchFields`(실제로 대조된 조건 목록), `dealId`(원 거래 키), `areaDiffPct`, `yearDiff` 를 명시. 레코드 id는 `<거래키>@<자산id>`.
- 임계치: 후보가 **3곳을 초과하면 오매칭 방지를 위해 제외**(`--approx-max-candidates`, 기본 3). 제외된 거래는 `counts.reasons["추정 후보 다수(제외)"]` 에 세고, 100억 이상이면 unmatched 에 사유와 후보 ID(상위 10)를 남긴다.
- 자산 속성 출처: 시트 `assets` A:W(23열 — 특히 L `scale_info`·R `notes`·W `facts`)에서 추출. `facts` 라벨 `대지면적/연면적/면적(대지/건물)/연면적(평)/용도지역/지목` 및 `사용승인일·준공·준공년도·건축년도·개장연도`(예정·목표·계획 문구는 제외), `scale_info`·`notes` 의 `대지/연면적 …㎡`·`YYYY년 준공/사용승인` 문구. 없으면 대조하지 않는다(추정하지 않음).
- `assets` 스냅샷은 A:W 를 **1,000행씩** 읽는다(gog 출력 한도 ≈1.3MB — 2,000행은 capture limit 초과로 실패). 기존 `assets_<날짜>.json`(A:F) 스냅샷도 계속 읽히지만 그러면 추정 매칭은 0건이 된다.

### 10-2. 실측 결과 (캐시 재수집 없이 · 2026-11 전국 + 상업업무용 2026-07~12 · assets 2026-12-19 스냅샷 13,956건)

- 자산 속성 추출 커버리지(지번 파싱 11,140건 중): 대지면적 1,389 · 연면적 1,617 · 둘 다 1,188 · 건축년도 313 · 용도지역 710 · 지목 483. → 자산 DB의 면적 사실이 얇아 추정 매칭 건수는 작다.
- 추정 매칭 단계별(대상 마스킹 거래 33,382건): 동+지번 앞자리 후보 자산 있음 1,894 → 대지면적 ±2% 12 → 건물연면적 ±2% 4 → 건축년도·용도지역·지목(확인 시) 통과 **최종 4건**. 후보 수 분포: 1곳 4건 · 2곳 이상 0건 · 3곳 초과 제외 0건.
- 유형별: 상업업무용 마스킹 대상 4,779 → 후보자산 901 → 대지 ±2% 10 → 최종 **3건** / 단독다가구 2,465 → 314 → 2 → **1건** / 공장창고 378 → 45 → 0 / 토지 24,760 → 634 → 0.
- 최종 추정 매칭 4건(전부 `candidateCount: 1`):

| 자산 ID | 자산명 | 유형 | 계약일 | 금액 | 면적(㎡) | 대지(㎡) | 건축년도 | 일치 조건 |
|---|---|---|---|---:|---:|---:|---:|---|
| `off-fnd-011` | 퍼시픽타워 (중구 서소문동 1**) | 상업업무용 | 2026-11-27 | 6,974.53억 | 59,500.43 | 3,525.1 | 2002 | 앞자리·대지·연면적·건축년도(0년차) |
| `hotel-mighty-myeongdong` | 명동 마이티빌딩 (중구 을지로2가 1**) | 상업업무용 | 2026-11-23 | 700억 | 4,384.45 | 495.9 | 2018 | 앞자리·대지·연면적·건축년도(0년차) |
| `auc-onbid-2042968` | 중구 충무로2가 65-4 명동Expace (6*) | 상업업무용 | 2026-08-28 | 1,280억 | 4,191.09 | 727.6 | 1992(자산 연도 없음) | 앞자리·대지·연면적 |
| `auc-onbid-1979197` | 강동구 길동 366-4 (3**) | 단독다가구 | 2026-11-25 | 205억 | 3,533.22 | 997.4 | 1990(자산 연도 없음) | 앞자리·대지·연면적 |

- 파일 반영 후: **deals 3,431건(확정) / 물건 317곳 · approx 4건(거래 4·물건 4) · unmatched 891건**, window 2026-06~2026-12, asOf 2026-12-19. 추정 매칭으로 바뀐 거래의 기존 unmatched(지번 마스킹) 기록은 merge 에서 걷어냈다. 2026-06 CSV 시드 232건은 API 캐시 범위 밖이라 추정 재대조에서 빠졌다(확정 그대로 유지).
- `rtms.js`: `OAAB_RTMS.approx({assetId,type,sector})` · `byAssetApprox(id)` 추가. `deals()`·`applyToDash()`(comps)는 `matchKind==='approx'`/`grade!=='확정(신고)'` 를 제외해 확정만 돌려준다. `summary()` 에 `approx·approxDeals·approxAssets·approxByType·approxByAsset` 추가.


## 11. 2026-12-19 추가 — 전월세 2종(`AptRent`·`OffiRent`) 연동

- 엔드포인트(실호출 000 · probe_all XML 실측): 아파트 전월세 `RTMSDataSvcAptRent/getRTMSDataSvcAptRent`(15126474) · 오피스텔 전월세 `RTMSDataSvcOffiRent/getRTMSDataSvcOffiRent`(15126475). `--types aptrent offirent`(또는 `all` = 9종 전체).
- 응답 필드 → 표준 레코드: `deposit`(보증금 만원) · `monthlyRent`(월세 만원) · `excluUseAr`(전용면적) · `aptNm`/`offiNm` → `name` · `aptSeq` · `floor` · `dealYear/Month/Day` · `contractTerm` · `contractType` · `useRRRight` · `preDeposit` · `preMonthlyRent` · `roadnm`(AptRent) · `buildYear` · `umdNm`. AptRent 는 `sggNm` 이 없어 lawd 코드로 `시도 시군구` 를 보충하고, OffiRent 는 `sggNm` 이 있다.
- 표준 레코드: `deal_category="rent"` · `deposit`/`monthly_rent`(만원) · `contract_term/contract_type/use_rr_right/pre_deposit/pre_monthly_rent`. `key`(id)는 전월세일 때만 보증금·월세·계약조건을 해시에 추가(매매 키 불변).
- 출력: `type` = `아파트전월세`/`오피스텔전월세`, `dealCategory: "rent"`, `deposit`(억원)·`depositMan`(만원)·`monthlyRent`(만원)·`rentType`(전세/월세) · `price: null`·`ppp: null` · `level: "집합(호별)"`·`isPartial: true`. 매매 레코드는 `dealCategory: "sale"`·`matchKind: "exact"`.
- `OAAB_RTMS.summary()`: `sale`·`rent`·`byCategory {sale, rent}`·`rentTypes {전세, 월세}`·`byType`(전월세 유형 포함). `deals({dealCategory:'rent'})` 필터. `applyToDash()`(comps)는 전월세를 절대 넣지 않는다.
- **2026-11 전국 256개 시군구 1차 수집 결과**: AptRent **73,434건** + OffiRent **19,431건** = 92,865건(지번 마스킹 0 · 해제 0 — 전월세 API에는 해제 필드 없음). 수집 캐시는 `raw_api_all/AptRent/<LAWD>_202611.json`·`raw_api_all/OffiRent/…`(API 오류 0).
- 매칭 결과: **아파트전월세 1,481건 / 161곳** · **오피스텔전월세 843건 / 97곳** → 합 **2,324건 / 240곳** (아파트전월세 161곳 · 오피스텔전월세 97곳, 두 유형 겹침 18곳). 전세 666건 · 월세 1,658건. 미매칭 수록·사유: 아파트전월세 같은동·다른번지 45,057 · 해당동 자산없음 26,802 · 동일지번 복수자산 93 · 지번없음 1 / 오피스텔전월세 14,689 · 3,665 · 198 · 36. 전부 `집합(호별)(전용면적)` 기준이며 호실 거래다.
- 병합 후 파일: **deals 3,431건 = 매매 1,107건(상업업무용 697 · 아파트 317 · 오피스텔 75 · 연립다세대 14 · 공장창고 4) + 전월세 2,324건(아파트전월세 1,481 · 오피스텔전월세 843)**, 물건 317곳. `meta.sources` 에 전월세 2종 API 추가.
- 스케줄 인자: 기존 명령 `python3 tools/rtms_sync.py --months 2 --refresh --types all` 그대로면 **`all` 이 7종 → 9종(전월세 포함)** 으로 자동 확장된다(3개월×256×9 ≈ 6,912콜, API별 ≈ 512콜 — 개발계정 일 10,000콜/API 안). 추가 인자 변경 불필요. 단 `assets` 읽기가 `A:F` → `A:W`(1,000행×14회)로 바뀌어 회차당 gog 호출이 늘어난다.
- `index.html` 캐시 버스터 `rtms.js?v=20261219b` → `v=20261219c`. JK 캐피탈마켓 `app.html` 도 같은 값으로 동기화.
- 검증: `tools/rtms_selftest.py` — 기존 샘플 10건 + 유형 확장 자체검증 + 추가 29검증(추정 매칭 등급·필드·후보 수·모호 제외·전월세 필드 매핑·키 안정성) **ok: true**. quickjs 하네스에서 `OAAB_RTMS.summary()`: deals 3,431 · sale 1,107 · rent 2,324 · 전세 666 · 월세 1,658 · approx 4 · comps 6섹터 수 불변(226/45/5/3/2/5).

