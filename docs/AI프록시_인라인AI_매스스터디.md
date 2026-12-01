# ✨ 인라인 AI 분석 · 🧱 개략 가설계(매스 스터디) — 프런트 배포 완료 / 서버 재배포 안내 (2026-11-29)

> **이번 커밋에서 프런트는 이미 배포됐고, 서버(Apps Script)만 남았습니다.**
> 서버를 붙이지 않아도 화면은 정상 동작합니다 — 인라인 AI는 `키 미등록` 안내와 함께
> 기존 방식(프롬프트 복사 → Gemini·Claude 새 창)으로 폴백하고, 매스 스터디는 서버 없이 전부 계산됩니다.
> 서버를 붙이면 ① 인라인 AI가 이 창에서 바로 답하고 ② AI 조감도·투시도 이미지가 생성됩니다.

---

## 1. 이번에 프런트에 들어간 것

| 파일 | 무엇 | 적용 위치 |
|---|---|---|
| `ai_inline.js` · `ai_inline.css` | 창 안 인라인 AI 분석 — 기존 AI CTA 자리에 `⚡ 인라인 AI 분석` 버튼 자동 주입, 마크다운·표 렌더, 실패 시 프롬프트 복사 폴백 | 저장소 루트 + `index.html` |
| `mass_study.js` · `mass_study.css` | 개략 가설계(매스 스터디) — 연면적·층수·주차 산출, 단면 SVG, 등각 3D 매스(회전·뷰·PNG), RLV·밸류에이션 전달, AI HBU·AI 조감도 | 저장소 루트 + `index.html` |
| `ai.js` (수정) | 피클 CTA에 `📱 모바일 전용` 배지·안내. **PC에서 누르면 새 탭을 열지 않고** 피클 주소만 복사 + 토스트. 모바일은 기존 동작 그대로 | `ai.js` |
| `index.html` | CSS 2줄(`ai_inline.css`·`mass_study.css`) + JS 2줄(`ai_inline.js`·`mass_study.js`) 추가, `ai.js` 캐시버스트 `?v=20261129x` | — |

- 파일 버전 쿼리는 `?v=20261129x` 입니다. **다음에 이 파일들을 고칠 때는 x를 올려 주세요** (브라우저 캐시).
- 키는 프런트에 없습니다. 프런트는 `config.js` 의 `SYNC_URL`(웹앱 URL)만 알고, `GEMINI_API_KEY` 는 Apps Script 스크립트 속성에만 둡니다.

### 화면에서 보이는 곳

| 화면 | 버튼 |
|---|---|
| 물건 상세 (`🗺️ 지도` → 물건 선택) | `✨ AI 심층분석(Pickle) 📱 모바일 전용` · `Gemini로 분석` · `Claude로 검토` · **`⚡ 인라인 AI 분석`** · **`🧱 개략 가설계`** |
| `🤖 AI 매칭` 결과 상단 | `✨ AI 심층분석 📱 모바일 전용` · **`⚡ 인라인 AI 분석`** |
| `📊 밸류에이션` 상단 즐겨찾기 줄 | **`🧱 매스 스터디 · 개략 가설계 열기`** |

---

## 2. 서버 — AiProxy.gs 추가 (v17 배포)

대상 프로젝트: **`NAI 물건DB 동기화 API`**
scriptId `1O_igCuBDJ7vCNztqf-80Ze_yzaJrlN_hF0bjCWx0LQQmwAIFQpDVpmSr`
웹앱 URL = `config.js` 의 `SYNC_URL` (`AKfycbz2Kxvr6Mow5LBWLZcCxK1jE-XTWIiVnFxNEBCeoDjAvwOiWAR_419LvLkAepQtqknz`)
현재 배포 v16(2026-11-28 13:23) → 이 작업이 **v17** 이 됩니다.

### 2-1. 파일 추가

1. 편집기 좌측 파일 목록 **＋ → 스크립트** → 이름 `AiProxy`
2. **`docs/AiProxy.gs`** 전체를 붙여넣기 → 저장
   (붙여넣기 팁: `gog docs create` 로 임시 문서를 만들어 내용을 넣고, 브라우저에서 Ctrl+A → Ctrl+C → 편집기에 Ctrl+V. 끝나면 임시 문서는 휴지통으로)
3. 파일 목록 확인: `Code.gs` · `Home.gs` · `Hub.gs` · `SiWatch.gs` · `Admin.gs` · `Acl.gs` · `Rfp.gs` · `ContactsSync.gs`(있다면) · **`AiProxy.gs`**

### 2-2. `Code.gs` 라우팅 — `doGet` 2줄 · `doPost` 2줄

> ⚠️ **기존 라우팅 순서(acl → hub → home)를 바꾸지 말고 그 앞에** 넣으세요. 줄 번호는 배포본에 따라 조금씩 다르니 **아래 찾을 코드**로 위치를 잡으세요.

**`doGet` — `var type = String(p.type || '');` 바로 다음**

```javascript
  /* ✨ AI 프록시 상태(GET ?type=ai_status) — AiProxy.gs */
  var aiG_ = (typeof aiGet_ === 'function') ? aiGet_(type, role, who, me, p) : null;
  if (aiG_) return aiG_;
```

**`doPost` — `var role = who.role;` 다음(토큰 검사 뒤·ACL 라우팅 앞)**

```javascript
  /* ✨ AI 프록시(ai_analyze · ai_render_mass · ai_status) — AiProxy.gs */
  var aiP_ = (typeof aiPost_ === 'function') ? aiPost_(act, b, who) : null;
  if (aiP_) return aiP_;
```

주의
- `AiProxy.gs` 는 **`out_()` 을 직접 반환**합니다. `doGet/doPost` 에서 `out_()` 으로 한 번 더 감싸지 마세요(이중 문자열화).
- `doPost` 의 `b.token` 은 프런트가 이미 보내고 있습니다(프런트 수정 불필요).
- 배포 ID(`AKfycbz2…`)는 그대로 두고 **버전만 새로** 만들면 `config.js` 는 손대지 않습니다.

### 2-3. 스크립트 속성 (프로젝트 설정 ⚙ → 스크립트 속성)

| 속성 | 값 | 필수 |
|---|---|---|
| `GEMINI_API_KEY` | `AIza…` (https://aistudio.google.com/apikey) | ✅ (텍스트·이미지 공용) |
| `OPENAI_API_KEY` | `sk-…` (https://platform.openai.com/api-keys) — **2026-12-02 추가** | 선택(ChatGPT 문서작성) |
| `ANTHROPIC_API_KEY` | `sk-ant-…` | 선택 |
| `GEMINI_MODEL` | 기본 `gemini-4-hydrogen` (2.5-flash 는 2026-12-01 종료) | 선택 |
| `OPENAI_MODEL` | 기본 `gpt-6.2-sol` (상위 `gpt-6.2-astra`) | 선택 |
| `ANTHROPIC_MODEL` | 기본 `claude-sonnet-5-5` | 선택 |
| `GEMINI_IMAGE_MODEL` | 비우면 자동 탐색 · 예: `gemini-3.1-flash-image` | 선택 |
| `AI_DAILY_LIMIT` | `admin=300,internal=150,default=40` | 선택 |
| `AI_IMAGE_LIMIT` | `admin=30,internal=20,default=6` | 선택 |

**이미지 모델 주의** — Google 은 Imagen 계열을 종료하고 Gemini 이미지 모델(Nano Banana 계열)로 옮겼습니다.
`AiProxy.gs` 는 ① `GEMINI_IMAGE_MODEL` 지정값 → ② `ListModels` 자동 탐색(24시간 캐시) → ③ 실패 시 `image_model_unsupported` 순으로 처리하고, 프런트는 프롬프트 복사 폴백으로 넘어갑니다.
**무료 키에서 텍스트만 되고 이미지가 `image_model_unsupported` 로 오는 것은 정상 동작**입니다(이미지 생성은 유료 등급에서만 열리는 경우가 있음).

### 2-4. 새 버전 배포

1. 모든 파일 저장 표시가 사라졌는지 확인
2. **배포 → 배포 관리 → 연필(수정) → 버전: 새 버전**
3. 설명: `v17 AI 프록시(인라인 분석·조감도 생성) · AI 사용량 시트`
4. **배포** — 배포 ID(URL) 유지

---

## 3. 한 번에 재배포 체크리스트 — 다른 서버 패치와 함께

Apps Script 를 열 때 **아래를 한 번에** 넣는 것이 가장 안전합니다(잘못 배포된 코드가 남아 있으면 매일 08:00 자동 작업이 이웃 물건을 덮어쓸 수 있습니다).

| # | 파일 / 위치 | 할 일 | 근거 문서 | 상태(2026-11-29) |
|---|---|---|---|---|
| 1 | `Code.gs` | 시트 행 번호 밀림 수정(`rowsAt_`·`indexFrom_`·쓰기 전 id 확인) + 읽기 전용 진단 `GET ?type=diag` | `docs/시트행번호_인덱스_서버패치.md` | **미배포 — 최우선** |
| 2 | `Hub.gs` | 접수 내역 수정·삭제(`request_update`·`request_delete`) | `docs/요청_수정삭제_서버패치.md` | 미배포 |
| 3 | `ContactsSync.gs` | 구글 주소록 자동 동기화(People API 서비스·트리거 설치 포함) | `docs/구글주소록_자동동기화_패치.md` | 배포 여부 확인 필요 |
| 4 | `Rfp.gs` | RFP 18개 탭 API | `docs/RFP_서버_패치.md` | 미배포(프런트 로컬 모드) |
| 5 | `Jkv.gs` | JK Value CA·VDR·LOI 서버 모드 | `docs/JKV_서버_패치.md` | 미배포(프런트 로컬 모드) |
| 6 | **`AiProxy.gs` + `Code.gs` 4줄** | **이번 작업 — 인라인 AI·AI 조감도** | **이 문서 2절** | 미배포 |

순서 팁: ① 1번(안전장치)을 먼저 넣고 ② 나머지는 파일 추가만 하고 ③ 라우팅 줄은 모두 한 번에 정리한 뒤 ④ **버전은 한 번만** 올리면 됩니다.

---

## 4. 배포 후 확인

```bash
T=<관리자 토큰(sha256)>
U='https://script.google.com/macros/s/AKfycbz2Kxvr6Mow5LBWLZcCxK1jE-XTWIiVnFxNEBCeoDjAvwOiWAR_419LvLkAepQtqknz/exec'

# ① 상태 — 키 설정 여부(boolean)만 나오고 키 값은 절대 나오지 않습니다
curl -s "$U?type=ai_status&token=$T"
#   → {"ok":true,"type":"ai_status","allowed":true,"text":{"gemini":true},"image":true,"limits":{...},...}

# ② 기존 기능 회귀 확인
curl -s "$U?token=$T" | head -c 200                # assets (3,175건)
curl -s "$U?type=investors&token=$T" | head -c 120 # 기존 라우팅 그대로
curl -s "$U?type=admin&token=$T" | head -c 120     # 관리자 라우팅 그대로

# ③ 텍스트 호출 (프런트와 같은 text/plain POST)
curl -s -X POST "$U" -H 'Content-Type: text/plain;charset=utf-8' \
  -d '{"action":"ai_analyze","token":"'"$T"'","prompt":"한 문장으로 연결 확인이라고만 답하세요."}' | head -c 300

# ④ 이미지 호출 (실패해도 정상 — 프런트는 폴백)
curl -s -X POST "$U" -H 'Content-Type: text/plain;charset=utf-8' \
  -d '{"action":"ai_render_mass","token":"'"$T"'","prompt":"서울 도심 오피스 개념 조감도","view":"aerial"}' | head -c 200
```

- 편집기에서 `aiSelfTest()` 실행 → 키 설정·텍스트 호출 결과를 로그로 확인. `aiSelfTest('image')` → 이미지 후보 모델 목록 + 1회 생성.
- 시트에 새 탭 **`ai_usage`**(timestamp · token_hash · kind · provider · model · chars · ok · code · ms)가 생깁니다. **프롬프트 원문·토큰 원문은 저장하지 않고**, 30일 지난 행은 자동 정리됩니다.
- 사이트에서: 물건 상세 → `⚡ 인라인 AI 분석` → 우측 상단 상태가 **`연결됨 · Gemini`** 로 바뀌는지. `키 미등록` 이면 2-3절 속성과 버전 배포를 다시 확인합니다.

---

## 5. 동작 원칙 · 권한 · 비용

- **키는 서버에만** — 정적 사이트라 프런트에 키를 둘 수 없습니다. `ai_status` 는 설정 여부만 응답합니다.
- **실패해도 일은 굴러감** — `no_api_key`·서버 미배포·한도 초과·네트워크 어느 경우든 프런트는 "프롬프트 복사 → Gemini/Claude 새 창" 폴백을 그대로 보여 줍니다. 기존 버튼은 손대지 않았습니다.
- **권한** — 기존 ACL(`valuation`·`map` 범위)을 통과한 계정만 호출. 역할별 일일 한도(`AI_LIMITS`)와 5초 중복 클릭 차단이 걸립니다.
  배포본 `Acl.gs` 에 `aclHas_()` 라는 이름의 도우미가 없으면 `aiAllowed_()` 의 범위 검사가 건너뛰어지고 역할 기준(admin·internal·external·person·guest 허용, `logi` 0회)으로 동작합니다. **Acl.gs 함수명이 다르면 `aiAllowed_()` 한 줄만 맞춰 주세요.**
- **비용** — 텍스트 `gemini-2.5-flash` 기준 호출당 수십 원, 이미지 1장 수십~수백 원. 한도는 **재배포 없이** 스크립트 속성 값만 바꾸면 다음 호출부터 적용됩니다(코드가 매 호출 속성을 읽음).
- **매스 스터디 계산은 서버를 쓰지 않습니다** — 대지면적·건폐율·용적률·층고·전용률 가정으로 브라우저에서 계산하고, RLV·밸류에이션은 기존 `valuation.js` 엔진을 그대로 호출합니다(계산식 복제 없음).

---

## 6. 되돌리기

| 상황 | 조치 |
|---|---|
| AI만 끄기 | 스크립트 속성에서 `GEMINI_API_KEY` 삭제 → 새 버전 배포. 프런트는 `키 미등록` 폴백으로 자동 전환(오류 화면 아님) |
| 라우팅 문제 | `Code.gs` 의 `aiG_`·`aiP_` 4줄 삭제 → 새 버전 배포 (`AiProxy.gs` 는 남겨도 호출되지 않음) |
| 서버 전체 원복 | 이전 배포본(`work/oaab/backup/apps_script_20261128/final/*.gs`)으로 되돌리고 새 버전 배포 |
| 프런트만 원복 | `index.html` 의 `ai_inline`·`mass_study` script/link 4줄 삭제 + 파일 4개 제거. `ai.js` 는 `git revert` (피클 CTA 원복) |

---

## 7. 이 기능의 알려진 한계 (화면에도 표기)

- **개략 가설계입니다.** 초기 사업성·HBU 검토용이며 인허가·실시설계 CAD 도면이 아닙니다. 패널 상단·캡션·하단·PNG 각인·AI 프롬프트에 모두 같은 문구가 들어갑니다.
- **법정 상한**은 국토계획법 시행령 §84·§85 값이고, 실제 한도는 **시·군 조례·지구단위계획이 더 낮습니다.** 화면에 명시.
- **주차**는 서울시 조례 별표2(2023.12.29)·주차장법 시행령 별표1(2026.8.25) 기준 개략치. 감면·기계식·부설 조정, 공동주택 주택건설기준 세부는 미반영.
- **매스 기하**(타워 기준층 비율 기본 62%·층고·전용률)는 가정치이며 화면·PNG에 가정임을 표기.
- 용도지역 자동 추정(`guessZone`)·대지면적 추출(`assetAreaPy`)은 물건 텍스트 기반이라 **확인 필요**.
- **피클 모바일 전용** 표기는 요청 기준(2026-11-29)입니다. PC용 웹 진입이 생기면 `ai.js` 의 `isMobileUA()` 조건만 지우면 기존(항상 새 창) 동작으로 돌아갑니다.
