# 3D 대상 매스 재질 분류 규칙표 · 외관 캐시 (2026-12-21)

딜브릿지 3D(`pilot3d/vworld3d.html`)의 대상 건물 외장을 **게임 톤**으로 올리고, 경·공매 물건은
**배치에서 미리 생성한 외관 캐시**로 바로 보여 주기 위한 규칙표다.
배경(주변 도시·지형·위성영상)은 기존 브이월드 Cesium 타일을 그대로 쓰고, 대상 매스·앞 도로만 자체 톤으로 그린다.

## 1. 원칙

- **생성은 배치, 표시는 캐시.** 야간 배치(GitHub Actions `rtms-deals-daily.yml`)가
  `tools/mass_appearance_build.py` 로 물건별 외관·매스 파라미터를 계산해 `data/mass_appearance.json` 에 둔다.
  사용자가 `[🏗️ 3D 입체 보기]` 를 누르면 `auction3d.js` 가 캐시에서 O(1) 로 찾아 바로 표시한다(클릭 시점에 무거운 생성 없음).
- **규칙은 데이터 기준.** 규칙표 `tools/mass_material_rules.json` 대로 분류한다. 손으로 하는 에셋 작업이 아니다.
- **없는 값을 지어내지 않는다.** 건축물대장 API 데이터는 아직 없다(권리 데이터는 2026-11-29 수집분 694건에서 정지).
  대신 법원경매 물건상세(`auction_detail_index.js` `area` 필드 — 물건의 표시·감정 요약 텍스트)에 구조·층수·층별면적이
  적힌 항목은 규칙으로 추출하고 `source: c`, 없으면 대분류 기본 재질 `source: d(default)` 로 둔다.

## 2. 입력 데이터

| 원천 | 쓰는 필드 | 비고 |
|---|---|---|
| 공개 자산 스냅샷(`assets` 공개 필드) | `id`(auc-…), `sector`, `name`, `scale_info`, `lat`, `lng` | 비공개 필드(연락처·메모·가격 등)는 읽지 않고 내보내지도 않는다 |
| `auction_detail_index.js`(2026-11-29 수집분) | `usage`(4), `area`(6) — 구조·층수·층별면적 텍스트 | 대법원 법원경매정보 물건상세검색 수집분 |
| (예정) 건축물대장 API | 용도·구조·층수·연면적 | 아직 미연계 → 현재 모든 항목이 c 또는 d |

## 3. 재질 세트 (대분류 6종 · STY)

`vworld3d.html` 의 `STY` 에 정의. `metal`·`gloss`·`rough`(0~1), `reflSky`·`reflHor`(환경맵 반사색),
`mode`(curtain 커튼월 · corr 골판 금속 · balcony 주거), `bays`(공유 텍스처 기준 베이 수)로 톤을 잡는다.
저해상도 원본을 늘리는 방식이 아니라 재질 파라미터(캔버스 절차 드로잉)로 톤을 만든다.

| 키 | 대상 | mode | 특징 (metal / gloss / rough) |
|---|---|---|---|
| `office` | 오피스·업무시설 | curtain | 짙은 청회 유리 + 금속 멀리언 + 스팬드럴 띠 (0.86 / 0.92 / 0.42) |
| `retail` | 상가·근린생활시설 | curtain + podium | 따뜻한 베이지 프레임·큰 쇼윈도·간판 띠(브랜드명 없음) (0.42 / 0.74 / 0.62) |
| `warehouse` | 물류창고 | corr | 골판 금속 리브 벽 + 띠창 + 하역 도크(롤러셔터) (0.78 / 0.32 / 0.82) |
| `factory` | 공장·지식산업 | corr + saw | 진회색 골판 벽 + 고측창 + 톱니지붕 (0.72 / 0.28 / 0.84) |
| `resid` | 주거(아파트·다세대·오피스텔) | balcony | 발코니 파라펫 띠 + 금속 난간선 (0.22 / 0.58 / 0.70) |
| `mixed` | 기타 | → office 로 대체 | 분류 불가 시 기본값 |

기존 특계7·8(`t7`·`t8`)·개발사업지(`glass`·`resid`·`constr`) 도 같은 파라미터 체계로 환경맵 반사·금속 프레임을 추가했다.

## 4. 분류 규칙 (우선순위 순 · `tools/mass_material_rules.json`)

검색 텍스트 = `name` + `usage` + `area` 텍스트.

| 순위 | 재질 | 매칭 (any_text / sector) |
|---|---|---|
| 1 | `warehouse` | 물류·창고·냉동·냉장·보관·터미널 / logistics·datacenter |
| 2 | `factory` | 공장·제조·공업·산업단지·지식산업·공장용지 / kic |
| 3 | `office` | 업무시설·업무용·오피스·사무소·사무실 (단 `오피스텔` 제외) / office·hotel |
| 4 | `retail` | 근린시설·근린생활시설·상가·점포·판매시설·시장·상업시설·카페·음식점 / retail |
| 5 | `resid` | 아파트·주택·다세대·연립·다가구·빌라·오피스텔·주거·기숙사 / living |
| 6 | `land` | sector=land 이고 건물 설명(층·구조) 없음 → 매스 없음 |
| – | `mixed` | 위 규칙에 안 걸리면(45건) → 기본 재질 |

`area` 텍스트 파싱: 지하층 표기를 지운 뒤 `(\d{1,3})층` 최댓값(1~60)을 층수로,
`철근콘크리트|철골|경량철골|조적|연와조|벽돌|목조|판넬|프리캐스트|스라브|슬래브` 중 첫 구조로 기록한다.
높이 = 층수 × 기준층고(구조별 `floorHByStructure` 우선, 없으면 대분류 `floorH`) — **계산값(가정)**,
풋프린트 한변 = √(연면적 ÷ 층수), 연면적은 `scale_info` "건물 N평"(×3.3058) 우선, 없으면 층별 면적 합 — **계산값**.

## 5. 캐시 스키마 (`data/mass_appearance.json`)

```json
{
  "asOf": "2026-12-21", "rules": "2026-12-21a",
  "source": "assets(공개 필드) + auction_detail_index.js(법원경매 물건상세 2026-11-29 수집분)",
  "count": 14260,
  "items": {
    "auc-crt-…": ["retail", "c", 4, 16.0, 12.0]
  }
}
```

항목 = `[재질, 출처, 층수, 높이m, 풋프린트 한변m]`
- 출처 `c` = 법원 물건상세 텍스트에서 구조·층수를 추출(2,424건)
- 출처 `d` = 대분류 기본 재질(default). 건축물대장 미수집(11,836건). 없는 값은 `null`.

### 현재 생성 결과 (2026-12-21 · 공개 자산 18,317건 중 경·공매 14,260건)

| 재질 | 건수 | | 출처 | 건수 |
|---|---|---|---|---|
| retail | 3,867 | | c (법원 물건설명) | 2,424 |
| resid | 2,211 | | d (대분류 기본) | 11,836 |
| factory | 351 | | | |
| warehouse | 203 | | 층수 확인됨 | 883 |
| office | 95 | | 높이(계산) | 883 |
| mixed | 45 | | 연면적(계산) | 981 |
| land(매스 없음) | 7,488 | | | |

## 6. 표시 규칙 (`auction3d.js`)

- 캐시 hit → `[재질, 층수, 높이, 풋프린트]` 로 실사형 매스 스펙(`real:true`, `exterior`=재질)을 만들어 `NAI_PILOT3D.openMass` 로 전달.
  라벨에 `법원 물건설명 기반 외관 · 개략 재현`(c) 또는 `대분류 기본 재질 · 규모 미확인 · 개략 재현`(d) 을 적는다.
- 캐시 miss → **대분류 기본 재질로 즉시 표시**(`source:'default'`, 층수 없음 → 표준 자리표시자 매스 3~4층 규모, 라벨 `규모 미확인`)
  → 다음 틱(30ms)에 물건상세 텍스트로 층수·구조·면적을 다시 계산해 보정(배경 생성)한다.
- `land`(건물 없음) → 매스를 세우지 않고 "토지 물건(건물 없음)" 토스트.
- 개별 물건은 지적 필지 폴리곤·도로 중심선 데이터가 없어 **정북 정렬·직선 접도 1개(개략)** 로 표시한다(미확인 한계).

## 7. 배치 연결

`.github/workflows/rtms-deals-daily.yml` — 기존 국토부 실거래 야간 배치의 `match` 잡 안에 단계를 추가했다.
1) `tools/rtms_assets_fetch.py` 로 assets 스냅샷(러너 임시 경로) → 2) `rtms_sync.py` 실거래 반영 →
3) **`tools/mass_appearance_build.py --assets … --detail auction_detail_index.js --rules tools/mass_material_rules.json --out data/mass_appearance.json --asof $DATE`** →
4) 파일 지정 `git add "data/rtms_deals_${YEAR}.json" "data/mass_appearance.json"` 로 커밋(둘 중 하나라도 바뀌면 커밋).

로컬 실행:

```
python3 tools/mass_appearance_build.py --assets <assets.json> --detail auction_detail_index.js \
  --rules tools/mass_material_rules.json --out data/mass_appearance.json --asof 2026-12-21
```

## 8. 한계 (고칠 수 없는 것)

- **건축물대장 API 데이터 없음** → 층수·연면적·구조는 법원 물건상세 텍스트에 적힌 2,424건만(그것도 구조 2,390·층수 883건). 나머지는 대분류 기본 재질·자리표시자 매스.
- **브이월드 타일 해상도** — 위성영상·건물 모델 해상도는 외부 서비스에 종속 → 고칠 수 없음.
- **브이월드 주변 건물은 scene.light·그림자·시간대를 따르지 않음**(2026-12-19 실측) → 전역 후처리(ACES·노출·리프트)로 톤만 맞추고, 그림자는 대상 매스 바닥 그림자만.
- 경·공매 개별 물건의 **지적 필지 경계·도로 중심선 데이터 미연계**(대표 필지·OSM 도로가 확보된 특계7·8·개발사업지 17곳만 경계·도로 스냅).
