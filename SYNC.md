# SYNC — 세 사이트(딜브릿지 · JK 캐피탈마켓 · NBL) 기능·기준 동기화

2027-01-01 준오님 지시: "한쪽에만 업데이트하지 말고 계속 업데이트를 같이 해줘. 티저, IM, 플라이어, 3D 구현, 매입가 역산하는 프로그램들도. 다 적용할 수 있는 것들 적용하고."

세 저장소는 한 벌로 갑니다. 한 사이트에 기능·수정·기준값을 넣으면 **같은 작업 안에서** 나머지 두 사이트를 대조하고, 이식 가능한 것은 이식합니다. 이식하지 못한 것은 사유를 이 문서 `남은 이식 후보`에 남깁니다.

## 1. 세 사이트

| 사이트 | 저장소 | 라이브 | 공개 규칙 |
|---|---|---|---|
| 딜브릿지 (DealBridge) | `rnjswnsdh-lab/Jk-asset--map` (이 저장소) | https://dealbridge.co.kr/ | 외부 노출 화면에 `NAI`·담당자 이메일·전화 금지. 로고 `icons/icon-192.png`, 문의 `mailto:doc@dealbridge.co.kr` |
| JK 캐피탈마켓 (CM) | `rnjswnsdh-lab/jk-capital-market` | https://rnjswnsdh-lab.github.io/jk-capital-market/ | `딜브릿지`·`dealbridge`·`NAI`(화면·문구)·`OAAB`·`Acl.gs` 금지. 접속 게이트, `noindex` |
| NBL | `rnjswnsdh-lab/nbl` | https://rnjswnsdh-lab.github.io/nbl/ | 외부 배포용 산출물에서 `NAI` 이름·내부 메모·담당자 연락처 제외(내부용은 유지) |

- 공개 저장소입니다. 비공개 JSON·내부 검토 메모·개인 연락처(마스킹 문자열 포함)를 커밋하지 않습니다.
- 커밋은 **파일을 지정해 `git add`**, `-A` 금지(2026-12-15 `08e3703` 비공개 JSON 유출 전례).
- GitHub App 에 workflows 권한이 없어 `.github/workflows/*.yaml` 수정 push 는 거부될 수 있습니다.

## 2. 기능 대조표 (2027-01-01 기준)

| 기능 | 딜브릿지 | JK 캐피탈마켓 | NBL |
|---|---|---|---|
| 티저·플라이어·IM | ✅ `db-teaser.js` (문서 유형 티저/플라이어/IM, 디자인 5종, A4 인쇄, 관리자 전용, 상세 버튼 주입) | ✅ `assets/dev/cm-teaser.js` v3 (TM/IM/Leasing Flyer, 테마 A/B/C, 섹션·담당자 선택, PDF·PPTX) + `doc-spec.js`·`cm-docs.js` | ✅ `assets/nbl_deck.js` (TM/플라이어/IM, 테마 A/B/C, 내부/외부용, 780×540pt) + `assets/flyer/nbl_flyer.js` (렌트롤 업로더·수익률) |
| 실내외 3D 시뮬레이션 (three r147) | ✅ `db-3d-sim.js`·`db-3dspec.js`·`db-3d-view.js` (상세 `📐 실내외 3D 시뮬레이션` 버튼, 2027-01-01) | ✅ `assets/dev/cm-3d-sim.js`·`cm-3dspec.js` (3D 지도 정보 패널 버튼) | ✅ `assets/nbl_3d_sim.js`·`nbl_3dspec.js` (지도 정보 패널·개략 설계, 램프 자동 설계) |
| 3D 지도 (물건 매스) | ✅ `pilot3d.js` (브이월드 3D Cesium + 개략설계 매스·시간대·불투명도) · `blitz3d.js` · `stacking3d.js` · `auction3d.js` | ✅ `assets/dev/map3d.js` (MapLibre + cm-3dspec 추정 매스·필지 `assets/parcels.js`) | ✅ `assets/map3d.js` (MapLibre + nbl_3dspec 추정 매스·필지 `nbl_parcels.js`) |
| 매입가 역산·사업수지 | ✅ `devcase.js`(IRR·역산 매입가·민감도) · `valuation.js` · `exit.js`(역산 매각가·매도인 IRR) · `score.js` · `valsec.js` | ✅ `assets/dev/devcase.js` · `valuation.js` · `cm-exit.js` · `cm-score.js` · `cm-buy.js` · `valsec.js` | ✅ `assets/nbl_mass.js`(사업수지·역산 최대 매입가·민감도) · `assets/ui.js` 밸류에이션(역산 매수가 10/12/18%) · `nbl_flyer.js` 매입원가 기준 추정 수익률·민감도 |
| 개략 설계·매스 | ✅ `mass_study.js` (등각 3D·단면·층별·주차) | ✅ `assets/dev/mass_study.js` | ✅ `assets/nbl_mass.js` (신축부지 473건, 물류 프리셋) |
| 도면(DXF) 8단계 파이프라인 | ✅ `dxf_pipeline.js`·`dxf_material_presets.js` (2026-12-29) | ✅ `assets/dev/dxf_pipeline.js` (2027-01-01 이식) | ❌ `nbl_3d_sim.js` 안 DXF 파서만 있음(물량·하중·공사비·공정표 단계는 없음) |
| 층별 현황 | ✅ `stacking3d.js`(층별 투시) · 개략설계 층별 내역 탭 | ✅ 개략설계 층별 내역 탭 · 3D 시뮬 층별 단면 | ✅ 3D 시뮬 층별 단면·플라이어 층별 렌트롤 |
| 지도 좌클릭/우클릭 분리 | ✅ 12-31 (`1409a92`) | ✅ 12-31 (`157e2be`) | ✅ 12-31 (`891cdc5`) |
| 우측 상세 패널·넓게 보기 | 상세 패널(지도 우측) | 상세는 탭 안 인라인 | ✅ `#drawer` 우측 패널 + 머리 ⤢ 확장(12-31) |
| 캐시 토큰 | 바꾼 파일마다 `?v=YYYYMMDDx` | 바꾼 파일마다 `?v=YYYYMMDDx` | 바꾼 파일마다 `?v=YYYYMMDDx` |

## 3. 공통 기준값 (어긋나면 안 됨)

| 기준 | 값 | 정본 |
|---|---|---|
| 요구수익률 — 코어 앤 코어플러스 | IRR 10.0% · CoC 6.0% (2026-12-28 상향) | `valuation.js` `VA_PROFILE` (세 저장소 각 복제본) |
| 요구수익률 — 밸류애드 | IRR 12.0% · CoC 7.5% | 〃 |
| 요구수익률 — 오퍼튜닉 | IRR 18.0% | 〃 |
| 임대면적 | 연면적(props.area) × 100% (70% 토글은 참고용) | `valuation.js`·`exit.js` |
| 순 OPEX | 오피스 5% · 물류 10% (관리비 별도 수령 가정) | 〃 |
| Exit Cap·임대료·공실 | 각 사이트 시장분석 원본 집계값 | valuation/exit |
| 조달 가정 | LTV 60% · 금리 5.7% · 보유 5년 | exit/cm-exit |
| 호텔 컨버전 4성 ADR 모델 | 객실 17.6평·ADR 220,000원·OCC 85%·NOI 30%·Exit Cap 5.0%·CapEx 650만원/평 | exit/cm-exit |
| 물류 취득 부대비용 | 4.6% (취득세 4.0 + 교육세 0.4 + 등기·법무 0.2) · 셰어딜 0.5% | devcase/cm-exit/nbl_mass |

- 2027-01-01 NBL `assets/ui.js` 의 코어 앤 코어플러스 7.0% 를 10.0% 로 정렬했습니다(나머지 두 사이트와 같은 값).
- 값을 바꿀 때는 **세 저장소 같은 날 같이** 바꾸고, 이 표의 날짜를 갱신합니다.

## 4. 새 기능·수정을 넣을 때 체크리스트

1. 이 저장소에 넣기 전에 나머지 두 사이트에 같은 기능이 있는지 이 표로 확인합니다.
2. 기존 양식·디자인·색·클래스를 재사용합니다. 새 모듈은 독자 파일로 붙여 `shell.js`·`app.js`·`ui.js` 충돌을 피합니다(예: `db-teaser.js`, `db-3d-view.js` 는 MutationObserver 로 버튼만 주입).
3. 넣은 뒤 나머지 사이트에 이식 가능하면 이식하고, 불가능하면 사유를 `남은 이식 후보`에 적습니다.
4. 바꾼 파일의 캐시 토큰 `?v=YYYYMMDDx` 를 올립니다.
5. 공개 화면 산출물의 금지 정보(위 1항)를 다시 확인합니다.
6. 커밋 후 라이브 HTTP 200·해시를 확인합니다.

## 5. 매일 자동 갱신

- `scheduled-actions/📰-세-사이트-아티클-자문사-현황-일일-갱신` (매일 07:10) 이 **세 사이트 모두**의 아티클·자문사 진행 현황을 갱신합니다(딜브릿지 `advisordata.js`·`auction_articles.json`, CM `assets/data.js`, NBL `data/nbl_*`).
- 기능·기준값 동기화는 자동 스케줄이 없습니다. 이 문서 대조표로 확인합니다.

## 6. 남은 이식 후보 (2027-01-01)

- NBL 개략 설계에 도면(DXF) 8단계 파이프라인 — NBL `nbl_mass.js` 는 탭 구조가 달라 화면 설계가 먼저 필요.
- NBL 3D 램프 자동 설계(1:10 경사·착지대 2F·지하 램프)의 딜브릿지·CM 물류 이식 여부.
- 딜브릿지 3D 지도(pilot3d)에도 캐마·NBL처럼 건당 추정 매스 패널을 붙일지(현재는 개략설계 `3D 매스 보기` 경로만).
- 딜브릿지 물류 렌트롤 업로더(NBL `nbl_flyer.js`) 이식 여부.
