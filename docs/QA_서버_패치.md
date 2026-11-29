# 💬 물건 Q&A 서버(Apps Script) 반영 절차 — 2026-11-30

프런트(`comments.js`·`comments.css`·`index.html`)는 GitHub Pages에 배포되어 있지만,
**댓글 저장·조회·AI 답변은 Apps Script 웹앱**이 처리합니다.
아래 서버 파일을 반영하고 **새 버전(v20)** 으로 재배포해야 Q&A가 동작합니다.

| 파일 | 내용 |
|---|---|
| `docs/Comments.gs` (신규) | 댓글 시트·스레드·신고·숨김/삭제·AI 답변·마스킹·레이트리밋 |
| `docs/AiProxy.gs` (갱신, `aiproxy-2026-11-30-v19c`) | Q&A AI 블록(`aiCommentLimit_`·`aiCommentSystemPrompt_`·`aiCommentGuard_`·`aiCommentAnswer_`), 기존 `aiSystemPrompt_` 에 확정 권유·보장 금지 2줄 추가 |
| `Code.gs` (수정 2곳 + setup 1줄) | `doGet`·`doPost` 라우팅, `comments` 시트 자동 생성 |
| `docs/QA_서버_패치.diff` | 수신 패키지의 원본 패치(참고용) — `AiProxy.gs` 는 `docs/AiProxy.gs` 전체본을 쓰세요(프런트 지원 감지용 `comment_qa` 플래그가 추가되어 패치와 1줄 다릅니다) |

## 1. 반영 순서

1. Apps Script 편집기 → **`Comments.gs` 새 파일** → `docs/Comments.gs` 전체 붙여넣기
2. **`AiProxy.gs`** → `docs/AiProxy.gs` 전체로 교체
3. **`Code.gs`** — 아래 3곳만 수동 반영 (다른 로직은 건드리지 않음)

   **① `doGet`** — `var type = String(p.type || '');` 바로 다음 줄
   ```js
   /* 💬 물건 공개 Q&A 댓글 — 물건별 전체 댓글 + 스레드 트리 (Comments.gs, 2026-11-30) */
   var cmG_ = (typeof commentsGet_ === 'function') ? commentsGet_(type, role, who, me, p) : null;
   if (cmG_) return cmG_;
   ```

   **② `doPost`** — `var role = who.role;` 바로 다음 줄
   ```js
   /* 💬 comment_add / comment_reply / comment_ai / comment_report / comment_hide / comment_delete */
   var cmP_ = (typeof commentsPost_ === 'function') ? commentsPost_(act, b, who) : null;
   if (cmP_) return cmP_;
   ```

   **③ `setup()`** — 시트 생성 묶음에 한 줄 (선택: 없어도 첫 호출 때 자동 생성)
   ```js
   if (typeof CM_SHEET !== 'undefined') sheet_(CM_SHEET, CM_FIELDS);
   ```

4. **배포 관리 → 새 버전(v20)**. `GEMINI_API_KEY` 가 이미 등록되어 있으므로 추가 설정은 없습니다.

## 2. 선택 속성 (스크립트 속성)

| 키 | 기본값 | 설명 |
|---|---|---|
| `AI_COMMENT_LIMIT` | 역할별 기본(관리자 300·내부 100·지인 30·외부 10·게스트 5) | `external=20,guest=5` 형식으로 덮어쓰기 |
| `AI_COMMENT_GLOBAL_DAILY` | 500 | 서버 전체 하루 AI 답변 상한 |

## 3. 서버 반영 전 프런트 동작 (배포 간극 대응)

프런트는 먼저 **`GET ?type=ai_status`(수백 바이트)** 로 서버가 Q&A 를 아는지 확인합니다.
(`AiProxy.gs` `aiStatus_()` 의 `comment_qa` 플래그 = `Comments.gs` 탑재 여부)

- **플래그 없음(현재 v18 배포 상태)** → 물건 상세 하단에
  `💬 Q&A 서버 준비 중 — 댓글·AI 답변은 Apps Script v20 배포 후 자동으로 열립니다` + `다시 확인` 버튼만 보입니다.
  입력 폼은 숨기고, **`type=comments` 요청을 보내지 않습니다.**
  (구 서버는 모르는 `type` 이면 자산 목록 전체를 돌려주는데, 현재 12.9MB·약 7초가 걸립니다 — 그래서 막았습니다.)
- **플래그 있음(v20 배포 후)** → 바로 목록·입력 폼이 열리고 AI 답변까지 동작합니다.
- 만약 `Comments.gs` 만 없이 `Code.gs` 라우팅이 빠진 상태라면, 첫 조회 응답에 `comments` 키가 없는 것을 보고
  스스로 미지원으로 내려가 같은 큰 응답을 반복하지 않습니다.
- **사이트의 다른 기능(지도·물건·AI 분석·동기화)은 영향 없음.** 프런트 재배포 없이 v20 배포 + 새로고침이면 열립니다.

## 4. 반영 후 3분 점검

1. 물건 상세 맨 아래 `💬 질문·의견` → 닉네임·본문 입력 → `질문 등록` → `🤖 딜브릿지 AI` 답변이 바로 달리는지
2. 로그아웃(시크릿 창)에서도 글이 보이는지(= 시트 저장 확인)
3. `comments` 탭이 생기고 19개 헤더·행이 쌓이는지
4. 관리자 계정에서 `🙈 숨김` / `🗑 삭제` 동작, 신고 3건 누적 시 자동 가림
5. 모바일에서 상세 패널 헤더가 줄어 본문이 넓게 보이는지
