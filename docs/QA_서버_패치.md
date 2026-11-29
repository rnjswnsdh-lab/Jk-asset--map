# 💬 물건 Q&A 서버(Apps Script) 반영 절차 — 2026-11-30

프런트(`comments.js`·`comments.css`·`index.html`)는 GitHub Pages에 배포되어 있지만,
**댓글 저장·조회·AI 답변은 Apps Script 웹앱**이 처리합니다.
아래 서버 파일을 반영하고 **새 버전(v20)** 으로 재배포해야 Q&A가 동작합니다.

| 파일 | 내용 |
|---|---|
| `docs/Comments.gs` (신규) | 댓글 시트·스레드·신고·숨김/삭제·AI 답변·마스킹·레이트리밋 |
| `docs/AiProxy.gs` (갱신, `aiproxy-2026-11-30-v19c`) | Q&A AI 블록(`aiCommentLimit_`·`aiCommentSystemPrompt_`·`aiCommentGuard_`·`aiCommentAnswer_`), 기존 `aiSystemPrompt_` 에 확정 권유·보장 금지 2줄 추가 |
| `Code.gs` (수정 2곳 + setup 1줄) | `doGet`·`doPost` 라우팅, `comments` 시트 자동 생성 |
| `docs/QA_서버_패치.diff` | 위 세 파일 전체 패치(참고용 원본) |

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

## 3. 서버 반영 전 프런트 동작

`comments.js` 는 서버가 아직 `Comments.gs` 를 모를 때(구버전 v19 배포) **오류를 쌓지 않고** 안내만 합니다.
구 서버 `Code.gs` 는 알 수 없는 `type`·`action` 을 마지막 기본 분기로 넘기므로(소스 기준):

- 목록 조회 `GET ?type=comments` → 자산 목록 payload(`ok:true, assets:[…]`)가 돌아오고 `comments` 키가 없어
  **"아직 등록된 질문이 없습니다" 빈 상태**로 그려집니다(입력 폼은 열림, `meta` 는 프런트 기본값 = 같은 면책·한도).
- 등록 `POST action:'comment_add'` → 비관리자는 `{ok:false, error:'readonly'}`, 관리자는 `unknown_action` →
  화면에 "요청을 처리하지 못했습니다." 안내만 뜨고 **저장되지 않습니다**.
- **사이트의 다른 기능(지도·물건·AI 분석·동기화)은 영향 없음.**
- v20 배포 후 새로고침 한 번이면 Q&A가 그대로 동작합니다(프런트 재배포 불필요).

## 4. 반영 후 3분 점검

1. 물건 상세 맨 아래 `💬 질문·의견` → 닉네임·본문 입력 → `질문 등록` → `🤖 딜브릿지 AI` 답변이 바로 달리는지
2. 로그아웃(시크릿 창)에서도 글이 보이는지(= 시트 저장 확인)
3. `comments` 탭이 생기고 19개 헤더·행이 쌓이는지
4. 관리자 계정에서 `🙈 숨김` / `🗑 삭제` 동작, 신고 3건 누적 시 자동 가림
5. 모바일에서 상세 패널 헤더가 줄어 본문이 넓게 보이는지
