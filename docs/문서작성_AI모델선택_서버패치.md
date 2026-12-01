# 🤖 문서작성 AI 모델 선택 — 서버 패치·배포 안내 (2026-12-02)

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

- **Gemini** — Google AI Studio 최신 모델 안내에서 일반용 기본은 `gemini-4-hydrogen`. `gemini-2.5-flash`는 2026-12-01 종료되어 `gemini-3.5-flash-lite`로 자동 라우팅됩니다(문서작성에 쓰던 모델이 조용히 lite로 내려가 있었음).
  상위 reasoning이 필요하면 `gemini-4-carbon`·`gemini-4-neon`.
- **OpenAI** — `gpt-6.2-sol`(일반 업무용, $2/$10 per MTok) 기본, 최상위는 `gpt-6.2-astra`($8/$40).
  Chat Completions(`/v1/chat/completions`)를 쓰며 `max_completion_tokens`로 출력 한도를 보냅니다. 추론형 모델이 `temperature`를 거부하는 경우가 있어 **temperature는 보내지 않습니다**(문서 톤은 시스템 프롬프트가 잡음).
- **Anthropic** — `claude-sonnet-5-5`가 현역(2026-09-28 출시). `claude-sonnet-4-5`는 2026-11-30 종료.
- 모두 스크립트 속성으로 교체할 수 있으므로, 신모델이 나오면 코드 수정 없이 속성만 바꾸면 됩니다.

## 5. 되돌리기

- 문제가 생기면 Apps Script **배포 관리 → 이전 버전**으로 되돌리면 됩니다(프런트는 그대로 두어도 Gemini 생성은 동작).
- 프런트만 되돌리려면 `index.html`의 `docstudio.js?v=` 값을 이전 값(`20261201b`)으로 바꿔 푸시합니다.
