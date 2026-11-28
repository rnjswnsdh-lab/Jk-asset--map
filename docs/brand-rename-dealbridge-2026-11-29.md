# 브랜드명 개편 — 딜브릿지 (DealBridge) · 2026-11-29

## 결정

| 구분 | 표기 |
| --- | --- |
| 메인 브랜드명 | **딜브릿지** |
| 영문 병기 / 약칭 | **DealBridge** (로고·타이틀은 `딜브릿지 (DealBridge)`) |
| 풀네임 / 부제 | **Open AI Deal Bridge** |
| 종전 표기(폐기) | `Open AI Asset Bridge`, `Asset Bridge`, 화면 문구의 `OAAB` |

블라인드 운영 원칙은 그대로입니다 — 개인 실명·직함·피클 링크·운영 주체(NAI Korea) 표기를 화면에 노출하지 않습니다. NAI Korea는 자산 `출처` 열에만 남습니다.

## 바뀐 곳 (사용자 화면에 보이는 표기만)

- `index.html` — `<title>`, `meta description`, `application-name`, `apple-mobile-web-app-title`, `og:site_name`·`og:title`, `twitter:title`, JSON-LD `name`(+`alternateName`), 헤더 로고(`DEAL / BRIDGE` 마크 + `딜브릿지 (DealBridge)`), 접속 게이트 제목·부제, 게이트 공개 소개 h2, SVG 파비콘 글자(`AB`→`DB`)
- `manifest.webmanifest` — `name`, `short_name`, `description`
- `icons/` — `icon-512`, `icon-192`, `apple-touch-icon`(마크 `NAI`→`DB`), `favicon-32`(아치 단순화)
- `config.js` — `PLATFORM.name=딜브릿지`, `enName`, `fullName` 추가 + `NAI_PLATFORM.enName()/fullName()/title()` 헬퍼
- 메일·문서·화면 문구의 `platName()` 폴백 문자열, `[딜브릿지]` 메일 제목, 접속코드 전달 문구, RFP 안내·문서 푸터, 자문사 포털 안내, 시장 리포트 kicker·footer·출처 표기
- 내려받는 파일 이름 접두 `AssetBridge_`·`OAAB_` → `DealBridge_`
- 홈 히어오 kicker: `딜브릿지 · Open AI Deal Bridge`, 제목: `오늘의 딜브릿지`
- 캐시 버스트: 변경된 CSS/JS의 `?v=` → `20261129f`

## 일부러 바꾸지 않은 것 (기능 식별자)

- 저장소·폴더명 `Jk-asset--map`, GitHub Pages URL
- `localStorage`·`sessionStorage` 키, URL 해시(`#nai`, `#lm`, `#pool` …)
- `window.OAAB_GROW`, `window.OAAB_BACK`, `window.OAAB_MARKET_REPORT_2026Q3`, `history.state.oaabApp`, 창 이름 `oaabGemini`·`oaabClaude`
- CSS 클래스명, JS 변수·함수명, 서버(Apps Script) 파라미터·시트 키
- `dataSource`의 `NAI Korea`(자산 출처 표기), `JK Value`(별도 하위 법인·모듈 명칭)
