# 🤖 문서작성 AI 모델 선택 — 서버 패치·배포 안내 (2026-12-02)

> **✅ 2026-12-02 08:49 배포 완료 — Apps Script 새 버전(v20), `aiproxy-2026-12-02-v21`.**
> `Comments.gs` 신규 + `Code.gs` 라우팅 2곳 + `AiProxy.gs` 전체 교체를 한 번에 올렸습니다.
> 실배포 확인: `ai_status` → `version aiproxy-2026-12-02-v21`, `text:{gemini:true, openai:false, anthropic:false}`, `comment_qa:true` · Gemini 실제 호출 성공(문서형 208토큰, 1.2초) · `OPENAI_API_KEY`/`ANTHROPIC_API_KEY` 미등록 안내 정상 · 익명 요청 4종 모두 `unauthorized`(PII 0).
> ChatGPT·Claude 버튼은 **키를 넣기 전까지 "키 없음"** 으로 표시되고, Gemini로 조용히 대체되지 않습니다.

> 대상: `docs/AiProxy.gs` (Apps Script 프로젝트 「NAI 물건DB 동기화 API」의 `AiProxy` 파일)
> 프런트(`docstudio.js` · `docstudio.css` · `index.html` 캐시 버전)는 **이미 GitHub Pages에 올라갔습니다.**
> ChatGPT(OpenAI) 분기와 모델 기본값 변경은 **서버 파일을 붙여넣고 새 버전으로 배포해야** 켜집니다.

---

## 1. 무엇이 바뀌나

| 구분 | 이전 (배포본 v18) | 지금 저장소 (v21) |
| --- | --- | --- |
| 모델 선택 | 요청에 `provider`가 있어도 **gemini / anthropic** 두 갈래만 | **gemini / openai(ChatGPT) / anthropic(Claude)** 세 갈래 |
| 모델 기본값 | `gemini-2.5-flash`(2026-12-01 종료 → `gemini-3.5-flash-lite` 자동 라우팅) | `gemini-4-hydrogen` · `gpt-6.2-sol` · `claude-sonnet-5-5` |
| 키 없음 오류 | "서버에 AI 키가 등록되지 않았습니다" 한 문장 | **어느 모델의 어느 키가 없는지** + 등록 경로 안내 |
| 출력 | 공급자별 그대로 | 전체가 ```코드펜스```로 감싸인 경우만 벗겨 **셋 다 같은 마크다운** |

- **Gemini 경로는 그대로 동작합니다.** 재배포 전에도 문서작성 탭의 Gemini 생성은 지금처럼 됩니다.
- 재배포 전에는 화면에서 **ChatGPT를 고르면 "서버 재배포 필요"** 로 막고, Gemini로 조용히 대체하지 않습니다.
- 이 파일에는 2026-11-30 Q&A 패치(`aiCommentAnswer_` 등, v19c)도 함께 들어 있습니다. **한 번 붙여넣고 한 번 배포하면 Q&A + 모델 선택이 같이 켜집니다.**

## 2. 준오 님이 하실 일 (5분)

1. Apps Script 편집기(`NAI 물건DB 동기화 API`)를 엽니다.
2. 왼쪽 파일 목록의 **`AiProxy`** 파일 내용을 전부 지우고, 저장소 `docs/AiProxy.gs` **전체**를 붙여넣습니다.
   (부분 패치가 아니라 파일 전체 교체입니다 — 기존 함수는 모두 들어 있습니다.)
3. 저장(⌘/Ctrl+S).
4. **프로젝트 설정 → 스크립트 속성**에 키를 추가합니다.

   | 속성 | 필수 | 값 |
   | --- | --- | --- |
   | `GEMINI_API_KEY` | (이미 있음) | 그대로 |
   | `OPENAI_API_KEY` | ChatGPT를 쓰려면 | OpenAI Platform → API keys 에서 발급 (`sk-…`) |
   | `ANTHROPIC_API_KEY` | Claude를 쓰려면 | console.anthropic.com → API keys |

   선택 속성(없으면 코드 기본값):
   `GEMINI_MODEL=gemini-4-hydrogen` · `OPENAI_MODEL=gpt-6.2-sol` · `ANTHROPIC_MODEL=claude-sonnet-5-5`
5. **배포 관리 → (연필) 편집 → 버전: 새 버전 → 배포.**
   웹앱 URL(`…/exec`)은 그대로입니다.
6. 확인 —
   - 편집기에서 `aiSelfTest()` 한 번 실행 → 로그에 키 설정 여부·모델명·짧은 호출 결과가 찍힙니다.
   - 사이트에서 `GET ?type=ai_status`(관리자 접속코드) → `text:{gemini:true, openai:true, anthropic:false}`, `version:"aiproxy-2026-12-02-v21"` 이면 정상입니다.

## 3. 배포하지 않으면 어떻게 보이나

| 화면 | 재배포 전 | 재배포 후 |
| --- | --- | --- |
| AI 모델 버튼 | Gemini·ChatGPT·Claude 모두 보임 | 같음 |
| Gemini | 정상 생성 | 정상 생성(모델 기본값은 속성이 이김) |
| ChatGPT | 빨간 안내 "지금 서버(AiProxy v18)에는 ChatGPT 분기가 없습니다" | 키가 있으면 생성, 없으면 "OPENAI_API_KEY 미등록" |
| Claude | "ANTHROPIC_API_KEY 미등록"(현재 키 없음) | 키를 넣으면 생성 |

## 4. 모델명 근거 (2026-12-02 확인)

- **Gemini** — 서버 속성 `GEMINI_MODEL` 은 현재 **`gemini-3.5-flash-lite` 유지**(무료 등급, 문서 200~400토큰 1~2초).
  - `gemini-4-hydrogen` 은 짧은 답변은 되지만(7.5초) **문서형 프롬프트에서 thinking 이 출력 한도를 다 써 `finishReason: MAX_TOKENS` 빈 응답**이 나왔습니다(2026-12-02 실측). 올리려면 `thinkingConfig.thinkingBudget` 을 낮추는 코드 수정이 먼저입니다.
  - `gemini-3.8-flash` 는 같은 시각 `503 high demand` 로 일시 불가였습니다.
  - `gemini-2.5-flash` 는 2026-12-01 종료되어 `gemini-3.5-flash-lite` 로 자동 라우팅됩니다.
- **OpenAI** — `gpt-6.2-sol`(일반 업무용, $2/$10 per MTok) 기본, 최상위는 `gpt-6.2-astra`($8/$40).
  Chat Completions(`/v1/chat/completions`)를 쓰며 `max_completion_tokens`로 출력 한도를 보냅니다. 추론형 모델이 `temperature`를 거부하는 경우가 있어 **temperature는 보내지 않습니다**(문서 톤은 시스템 프롬프트가 잡음).
- **Anthropic** — `claude-sonnet-5-5`가 현역(2026-09-28 출시). `claude-sonnet-4-5`는 2026-11-30 종료.
- 모두 스크립트 속성으로 교체할 수 있으므로, 신모델이 나오면 코드 수정 없이 속성만 바꾸면 됩니다.

## 5. 되돌리기

- 문제가 생기면 Apps Script **배포 관리 → 이전 버전**(v19)으로 되돌리면 됩니다(프런트는 그대로 두어도 Gemini 생성은 동작).
- 프런트만 되돌리려면 `index.html`의 `docstudio.js?v=` 값을 이전 값(`20261201b`)으로 바꿔 푸시합니다.

## 6. 외부 사용자 키 방식 — 설계 방향 (2026-12-02 준오 님 지시)

> **✅ 2026-12-03 구현·테스트 완료(서버 v23 배포 완료 2026-12-03) — `docs/문서작성_외부사용자키_서버패치.md` 참고.**
> 스크립트 속성 `AI_ALLOW_USER_KEYS`(기본 off)로 화면·등록을 열고 닫으며, 키는 `AIUK_<userHash>` 속성에만 저장됩니다.

> "각자 회사 사람들이 해야지" · "외부에서 많이 쓸면 각자 결제, 각자 키(코드)를 해야지" — 외부 사용자는 **각자 회사 키로 돌리는 것**이 기본 설계입니다.

1. **키 보관** — `PropertiesService`(스크립트 속성)는 전 사용자 공용 한 벌뿐입니다. 사용자·회사별 키는 별도 저장소(시트 `tenant_keys`: tenant_id · key_cipher · 등록일 · 상태)에 **암호화(예: AES-GCM, 마스터 키는 스크립트 속성)** 해 두고 값은 절대 응답·로그에 싣지 않습니다.
2. **호출 라우팅** — `ai_analyze` 가 토큰의 소속(company/tenant)을 보고 그 회사 키를 골라 호출하고, 키가 없으면 `no_api_key(내 키 등록 필요)` 로 멈춥니다(준오 님 키로 대신 돌리지 않음).
3. **한도·과금 분리** — 오늘의 `AI_DAILY_LIMIT`(역할별)은 공용 키 기준입니다. 회사별 한도·사용량 집계(`ai_usage` 에 tenant_id 추가)와 회사별 차단이 필요합니다.
4. **실패 시 폴백 금지** — 회사 키 실패를 공용 키나 Gemini lite 로 자동 대체하지 않습니다(각자 결제 원칙과 충돌).
5. **등록 UI·검증** — 관리자 화면에서 회사별 키 등록·회수, 키 검증 1회 호출(짧은 프롬프트), 키 마지막 4자만 표시.
