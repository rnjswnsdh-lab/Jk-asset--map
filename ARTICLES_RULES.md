# 아티클 작성·발행 규칙 (ARTICLES_RULES) — v1.0 (2026-12-21 제정)

이 저장소에 게시되는 모든 아티클은 아래 5개 조항을 발행 전에 자동 검사(`tools/article_lint.py`)로 통과해야 합니다.
전체 기준·근거·예시: `deliverables/아티클_발행_기준_20261221.md` (+ `.pdf`).

## 5개 조항 (요약)

| 조항 | 통과 조건 | 반려(FAIL) |
|---|---|---|
| **A. 원문 유사도** | 원문과 공백 제외 연속 일치 **20자 미만** (15~19자는 경고) | 20자 이상 1건 이상 |
| **B. 직접인용** | 문장 1개당 1회, 본문 글자 수 10% 이내, 인용 직후 매체·날짜 표기(`"..."`만 직접인용, 강조는 `'...'`) | 다중 인용·10% 초과·출처 없는 인용 |
| **C. 출처 표기** | JSON `source`·`date`·`source_url` 필수, HTML·MD 블록마다 `(매체 날짜)` | 필드 누락, 블록 출처 없음(신규) |
| **D. 교차 중복** | NBL↔딜브릿지/캐마, 같은 사이트 다른 기사 간 **30자 미만** (20~29자는 경고) | 30자 이상. 단 딜브릿지↔캐마의 같은 정본 데일리 브리핑·trend 기사(공유 게재 페어)는 예외 |
| **E. 기타** | 추측·미확인 없음, 100 이상 수치 단위, 개인정보 없음 | 전화·이메일·주민번호형 문자열 |

- 판정: **PASS**(경고 포함) / **FAIL**(반려 → 문장 재작성 후 재검사) / **INCOMPLETE**(원문 텍스트 미확보 → `source_text` 저장 후 재검사).
- 신규 아티클은 원문 URL(`source_url`)과 원문 스니펫(`source_text`, 페이월·404 대비)을 반드시 남긴다. URL이 있으면 `--fetch-source`로 원문 본문을 받아 대조한다.
- 표준 고지·면책 문구는 `tools/data/boilerplate_allowlist.json`에 등록된 것만 D 교차 중복에서 제외한다.
- 기존 게재분 검사는 `--legacy` 모드(원문 대조 불가·블록 출처 누락을 WARN으로 집계).

## 검사기 실행

```bash
# JSON 아티클 1건
python3 tools/article_lint.py --article art.json --out report.json

# HTML 아티클(원문 스니펫 모음과 대조)
python3 tools/article_lint.py --html ../../deliverables/articles/daily_YYYYMMDD.html \
    --source-text-file ../../tools/data/original_snippets_20261221.json --out report.json

# 자가시험
python3 tools/tests/test_article_lint.py
```

- 종료 코드: 0 PASS / 2 FAIL / 3 INCOMPLETE. FAIL 0·INCOMPLETE 0일 때만 업로드한다.
- `tools/article_lint.py`는 워크스페이스 정본 `tools/article_lint.py`와 **바이트 동일 사본**이다(수정은 정본에서 하고 3개 저장소 사본을 함께 복사).
- 딜브릿지 시트 스냅샷(교차 중복 대조용)은 워크스페이스에서 `python3 tools/pull_dealbridge_articles.py`로 갱신한다.

## 딜브릿지(이 저장소) 적용 메모

- 아티클 본문은 이 저장소 파일이 아니라 **비공개 구글 시트 `articles` 탭**(Apps Script `POST {action:"article_save"}`)에 있다. `tools/data/dealbridge_articles_snapshot.json`(워크스페이스)이 시트 스냅샷이다.
- 저장 항목: `id, date, title, summary, body, tags, sectors, source, author, status`. 2026-12-21 기준 `source_url`·`source_text` 열은 **아직 없다** — `deliverables/nai_map_app/appsscript/Home.gs`의 `ART_FIELDS`에 추가해 두었고 Apps Script 재배포 후 활성화된다(그 전까지는 `source` 문자열에 원문 링크를 병기).
- 딜브릿지와 캐마(JK 캐피탈마켓)는 같은 정본 데일리 브리핑(`daily_*.html`)과 trend 정리를 함께 게재하는 **공유 게재 페어**다 — 같은 정본이면 D 교차 중복으로 세지 않는다. NBL과의 30자 중복은 FAIL이다.
- 이 저장소의 `tools/article_lint.py`는 정본 사본이다(버전 v1.0.0).
