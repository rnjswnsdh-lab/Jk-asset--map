/* =========================================================================
 *  (사본) docs/AiProxy.gs — Apps Script 프로젝트 「NAI 물건DB 동기화 API」에
 *  새 스크립트 파일로 추가하는 파일입니다. 파일명은 AiProxy 로 만드세요.
 *  배포 절차·라우팅·확인 방법: docs/AI프록시_인라인AI_매스스터디.md
 *  기준: 2026-11-29, Jk-asset--map ebb3417 수신 패키지
 * ========================================================================== */

/** =============================================================================
 *  AiProxy.gs — 딜브릿지 인라인 AI · 조감도 생성 프록시  (2026-11-29 초안)
 *  -----------------------------------------------------------------------------
 *  이 파일은 「새 스크립트 파일」로 Apps Script 프로젝트에 추가하고,
 *  Code.gs 의 doGet / doPost 에 라우팅 2~4줄만 넣으면 동작합니다.
 *  (자세한 절차: DEPLOY_GUIDE.md · 적용 위치: Code_routing.patch.md)
 *
 *  ■ 하는 일
 *    1) ai_analyze     — 물건·매스 스터디 프롬프트를 Gemini 또는 Claude 로 보내
 *                        마크다운 텍스트 답변을 돌려줍니다(키는 서버 속성에만 존재).
 *    2) ai_render_mass — **img2img(이미지 편집)**: 프런트가 캡처한 3D 매스 PNG를
 *                        입력 이미지로 받아(요청 필드 image:{mime,base64}) 매스 형태·층수는
 *                        유지한 채 재질·조경·주변만 실사로 다시 그려 base64로 돌려줍니다.
 *                        텍스트→이미지 단독 생성은 하지 않습니다(형태 이탈 방지).
 *                        이미지 경로는 Gemini 계열만 씁니다 — Claude는 이미지 생성 불가.
 *    3) ai_status      — (GET) 프런트가 "서버에 AI가 붙어 있는지" 먼저 확인하는 용도.
 *                        키 값은 절대 내보내지 않고, 설정 여부(boolean)만 보냅니다.
 *
 *  ■ 응답 규격 (프런트가 그대로 분기)
 *    성공 텍스트 : { ok:true, provider:'gemini'|'openai'|'anthropic', model:'…',
 *                    text:'…', usage:{input,output}, ms:1234 }
 *    성공 이미지 : { ok:true, provider:'gemini', model:'…',
 *                    image:{ mime:'image/png', base64:'…', dataUrl:'data:image/png;base64,…' },
 *                    prompt:'…', ms:1234 }
 *    실패        : { ok:false, code:'no_api_key'|'forbidden'|'bad_request'|
 *                              'quota_exceeded'|'model_not_found'|
 *                              'image_model_unsupported'|'upstream_error'|'timeout',
 *                    message:'한국어 안내', hint:'설정 방법(선택)' }
 *    → 프런트는 ok:false 를 만나면 "기존 외부 창/프롬프트 복사" 폴백으로 자연히 넘어갑니다.
 *
 *  ■ 스크립트 속성(프로젝트 설정 → 스크립트 속성)
 *    GEMINI_API_KEY      (필수 · 텍스트+이미지)  Google AI Studio 키
 *    OPENAI_API_KEY      (선택)                  ChatGPT 를 쓰고 싶을 때 (2026-12-02 추가)
 *    ANTHROPIC_API_KEY   (선택)                  Claude 를 쓰고 싶을 때
 *    GEMINI_MODEL        (선택) 기본 gemini-4-hydrogen  ← 2026-12-01 부로 gemini-2.5-flash 는 종료·자동대체
 *    OPENAI_MODEL        (선택) 기본 gpt-6.2-sol         (상위: gpt-6.2-astra)
 *    ANTHROPIC_MODEL     (선택) 기본 claude-sonnet-5-5
 *    GEMINI_IMAGE_MODEL  (선택) 기본 자동탐색(아래 설명) — 예: gemini-3.1-flash-image
 *    GEMINI_THINKING_BUDGET (선택) 사고 모델에서 사고 토큰 상한 — 예: 0(사고 끔). 없으면 모델 기본값
 *    AI_DAILY_LIMIT      (선택) 역할별 호출 한도 덮어쓰기 "admin=300,internal=150,default=40"
 *    AI_IMAGE_LIMIT      (선택) 이미지 생성 한도 "admin=30,internal=20,default=6"
 *
 *  ■ 이미지 모델에 대한 주의 (2026-11 사실 확인)
 *    Google 은 Imagen 계열(`imagen-3.0-generate-002` 등)을 종료하고
 *    Gemini 이미지 모델(Nano Banana 계열: gemini-3.1-flash-image,
 *    gemini-2.5-flash-image 등)로 옮겼습니다. 그래서 이 프록시는
 *    · GEMINI_IMAGE_MODEL 이 있으면 그 모델을 먼저,
 *    · 없으면 ListModels 로 "이미지 생성이 가능한 모델"을 자동 탐색해
 *      최대 3개까지 차례로 시도합니다(24시간 캐시).
 *    모두 실패하면 code:'image_model_unsupported' 로 돌려주고,
 *    프런트는 프롬프트 복사 + 외부 생성 안내로 폴백합니다.
 *
 *  ■ 개인정보·보안
 *    - 키는 ScriptProperties 에만 있고 응답·로그·시트에 남기지 않습니다.
 *    - 프롬프트 원문은 저장하지 않습니다(길이·해시 앞 8자만 기록).
 *    - 호출 토큰은 해시 앞 16자만 기록합니다.
 *    - 기존 ACL 범위(valuation/map)를 통과한 사용자만 호출할 수 있고,
 *      역할별 일일 한도로 무분별한 호출(비용)을 막습니다.
 * ========================================================================== */

var AI_SHEET = 'ai_usage';
var AI_FIELDS = ['timestamp', 'token_hash', 'kind', 'provider', 'model', 'chars', 'ok', 'code', 'ms'];
var AI_USAGE_KEEP_DAYS = 30;

/* 역할별 기본 한도 (하루) — ScriptProperties 로 덮어쓸 수 있음 */
var AI_LIMITS = { text: { admin: 300, internal: 150, person: 60, external: 40, guest: 20, logi: 0, default: 40 },
                  image: { admin: 30, internal: 20, person: 8, external: 6, guest: 3, logi: 0, default: 6 } };
/* AI 사용 허용 범위(ACL scope) — 이 중 하나라도 있으면 통과 */
var AI_SCOPES = ['valuation', 'map'];

/* ── 모델 기본값 — 한 곳에서 관리합니다(스크립트 속성이 있으면 그 값이 우선) ──
   2026-12-02 확인: Google AI Studio 는 gemini-4-hydrogen 을 일반용 기본 모델로 안내,
   gemini-2.5-flash 는 2026-12-01 종료되어 gemini-3.5-flash-lite 로 자동 라우팅됩니다.
   OpenAI 는 gpt-6.2-sol(일반 업무용) / gpt-6.2-astra(최상위), Anthropic 은 claude-sonnet-5-5 가 현역. */
var AI_MODELS = {
  gemini:    'gemini-4-hydrogen',
  openai:    'gpt-6.2-sol',
  anthropic: 'claude-sonnet-5-5'
};

/* ── 분량 상한 (2026-12-02 상향) ───────────────────────────────────────────
   문서작성 스튜디오가 1페이지 요약이 아니라 8~15장 장표 수준의 초안을 만들도록
   프롬프트 40,000자 · 출력 16,384토큰까지 받습니다.
   · 모델이 요청 토큰을 거부하면(400) 한 단계 낮은 값(8,192)으로 1회 재시도합니다.
   · 출력이 잘린 응답은 성공이지만 truncated:true 로 표시해 프런트가 '이어쓰기'를 권합니다. */
var AI_MAX_TEXT_PROMPT = 40000;
var AI_MAX_IMAGE_PROMPT = 4000;
var AI_MAX_IMAGE_B64 = 8000000;          /* 약 6MB 원본 — 매스 캡처 PNG */
var AI_MAX_OUTPUT_TOKENS = 16384;
var AI_OUTPUT_FALLBACK_TOKENS = 8192;    /* 모델이 위 값을 거부할 때 1회 재시도 값 */

/* ───────────────────────────── 속성·키 ───────────────────────────── */

function aiProp_(k, dflt) {
  try {
    var v = PropertiesService.getScriptProperties().getProperty(k);
    return (v === null || v === undefined || String(v).trim() === '') ? (dflt === undefined ? '' : dflt) : String(v).trim();
  } catch (e) { return (dflt === undefined ? '' : dflt); }
}

function aiGeminiKey_() { return aiProp_('GEMINI_API_KEY'); }
function aiAnthropicKey_() { return aiProp_('ANTHROPIC_API_KEY'); }
function aiOpenAIKey_() { return aiProp_('OPENAI_API_KEY'); }

/** 공급자 이름·키 속성명 — 오류 안내에만 씁니다(키 값은 절대 내보내지 않음) */
function aiProviderLabel_(p) {
  return p === 'openai' ? 'ChatGPT(OpenAI)' : (p === 'anthropic' ? 'Claude(Anthropic)' : 'Gemini(Google)');
}
function aiKeyProp_(p) {
  return p === 'openai' ? 'OPENAI_API_KEY' : (p === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY');
}
function aiProviderKey_(p) {
  return p === 'openai' ? aiOpenAIKey_() : (p === 'anthropic' ? aiAnthropicKey_() : aiGeminiKey_());
}
/** 프런트가 보내는 별칭(chatgpt·gpt·claude·google)을 정식 이름으로 */
function aiNormProvider_(w) {
  var s = String(w || 'auto').toLowerCase().trim();
  if (s === 'openai' || s === 'chatgpt' || s === 'gpt' || s === 'chat-gpt') return 'openai';
  if (s === 'anthropic' || s === 'claude') return 'anthropic';
  if (s === 'gemini' || s === 'google') return 'gemini';
  return 'auto';
}

/** 어떤 공급자를 쓸지 결정 — 요청값 → 설정된 키 순서 */
function aiPickProvider_(want) {
  var w = aiNormProvider_(want);
  if (w !== 'auto') return aiProviderKey_(w) ? w : '';   /* 지정했는데 그 키가 없음 */
  if (aiGeminiKey_()) return 'gemini';
  if (aiAnthropicKey_()) return 'anthropic';
  if (aiOpenAIKey_()) return 'openai';
  return '';
}

function aiNoKey_(provider) {
  var p = aiNormProvider_(provider);
  if (p === 'openai' || p === 'anthropic') {
    return { ok: false, code: 'no_api_key',
      message: aiProviderLabel_(p) + ' 모델은 이 서버에 키가 등록되지 않았습니다. (관리자: Apps Script 스크립트 속성 ' + aiKeyProp_(p) + ')' +
        ' 다른 모델(Gemini)을 고르면 바로 생성됩니다.',
      hint: 'Apps Script → 프로젝트 설정 → 스크립트 속성 → ' + aiKeyProp_(p) + ' 추가 → 배포 관리 → 새 버전' };
  }
  return { ok: false, code: 'no_api_key',
    message: 'Gemini 모델은 이 서버에 키가 등록되지 않았습니다. 앱 관리자가 Apps Script 스크립트 속성 GEMINI_API_KEY 를 넣고 새 버전으로 배포하면 켜집니다.',
    hint: 'Apps Script → 프로젝트 설정 → 스크립트 속성 → GEMINI_API_KEY 추가 → 배포 관리 → 새 버전' };
}

/* ───────────────────────────── 사용량 시트 ───────────────────────────── */

function aiSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(AI_SHEET);
  if (!sh) {
    sh = ss.insertSheet(AI_SHEET);
    sh.getRange(1, 1, 1, AI_FIELDS.length).setValues([AI_FIELDS]);
    sh.setFrozenRows(1);
  } else if (sh.getLastRow() === 0 || String(sh.getRange(1, 1).getValue()) !== AI_FIELDS[0]) {
    sh.getRange(1, 1, 1, AI_FIELDS.length).setValues([AI_FIELDS]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function aiTokenHash_(who) {
  var t = String((who && who.token) || '');
  if (!t) return '';
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8);
  return d.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('').slice(0, 16);
}

/** 오늘 이 토큰이 kind 를 몇 번 불렀는지 (시트 기준) */
function aiUsedToday_(hash, kind) {
  if (!hash) return 0;
  var sh = aiSheet_();
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var rows = sh.getRange(2, 1, last - 1, AI_FIELDS.length).getValues();
  var day = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
  var n = 0;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][2]) !== kind) continue;                    /* kind 열은 3번째 */
    if (String(rows[i][1]) !== hash) continue;
    var ts = rows[i][0];
    var d = (ts instanceof Date) ? Utilities.formatDate(ts, 'Asia/Seoul', 'yyyy-MM-dd') : String(ts).slice(0, 10);
    if (d === day) n++;
  }
  return n;
}

function aiLimitFor_(kind, role) {
  var key = (kind === 'image') ? 'AI_IMAGE_LIMIT' : 'AI_DAILY_LIMIT';
  var spec = aiProp_(key);
  var table = AI_LIMITS[kind === 'image' ? 'image' : 'text'];
  var val = (table && table[role] !== undefined) ? table[role] : table['default'];
  if (spec) {
    String(spec).split(',').forEach(function (p) {
      var kv = p.split('=');
      if (kv.length !== 2) return;
      var k = kv[0].trim().toLowerCase(), v = parseInt(kv[1], 10);
      if (!isFinite(v)) return;
      if (k === role || (k === 'default' && !Object.prototype.hasOwnProperty.call(table, role))) val = v;
    });
  }
  return val;
}

/* 프롬프트 원문은 저장하지 않습니다(길이만). token 은 해시 앞 16자만. */
function aiLog_(who, kind, provider, model, chars, ok, code, ms) {
  try {
    var sh = aiSheet_();
    sh.appendRow([new Date().toISOString(), aiTokenHash_(who), kind, provider || '', model || '',
      chars || 0, ok ? 'Y' : 'N', code || '', ms || 0]);
    /* 30일 지난 행 정리 (100건 단위로만 시도) */
    if (Math.random() < 0.05) aiTrim_(sh);
  } catch (e) { /* 로그 실패가 호출을 막지 않게 */ }
}

function aiTrim_(sh) {
  try {
    var last = sh.getLastRow();
    if (last < 500) return;
    var rows = sh.getRange(2, 1, last - 1, AI_FIELDS.length).getValues();
    var cut = new Date().getTime() - AI_USAGE_KEEP_DAYS * 86400000;
    var keep = rows.filter(function (r) {
      var t = (r[0] instanceof Date) ? r[0].getTime() : new Date(String(r[0])).getTime();
      return isFinite(t) && t >= cut;
    });
    if (keep.length === rows.length) return;
    sh.getRange(2, 1, rows.length, AI_FIELDS.length).clearContent();
    if (keep.length) sh.getRange(2, 1, keep.length, AI_FIELDS.length).setValues(keep);
  } catch (e) { /* noop */ }
}

/* ───────────────────────────── 라우팅 훅 ───────────────────────────── */

/**
 * doPost 라우팅 — Code.gs 의 doPost 에서 who 검사 직후, ACL 라우팅 앞에 한 줄.
 *   var aiP_ = (typeof aiPost_ === 'function') ? aiPost_(act, b, who) : null;
 *   if (aiP_) return aiP_;
 */
function aiPost_(act, b, who) {
  if (!act) return null;
  if (act !== 'ai_analyze' && act !== 'ai_render_mass' && act !== 'ai_status') return null;
  try {
    if (act === 'ai_status') return out_(aiStatus_(who));
    if (!aiAllowed_(who)) return out_(aiForbidden_());
    if (act === 'ai_analyze') return out_(aiAnalyze_(b, who));
    return out_(aiRenderMass_(b, who));
  } catch (err) {
    return out_({ ok: false, code: 'upstream_error',
      message: 'AI 처리 중 서버 오류: ' + String((err && err.message) || err).slice(0, 300) });
  }
}

/**
 * doGet 라우팅 — Code.gs 의 doGet 에서 who 검사 직후 한 줄.
 *   var aiG_ = (typeof aiGet_ === 'function') ? aiGet_(type, role, who, me, p) : null;
 *   if (aiG_) return aiG_;
 */
function aiGet_(type, role, who, me, p) {
  if (String(type) !== 'ai_status') return null;
  return out_(aiStatus_(who));
}

function aiAllowed_(who) {
  if (!who) return false;
  var role = String(who.role || '');
  if (role === 'admin' || role === 'internal') return true;
  if (typeof aclHas_ === 'function') {
    for (var i = 0; i < AI_SCOPES.length; i++) { try { if (aclHas_(who, AI_SCOPES[i])) return true; } catch (e) { /* noop */ } }
    return false;
  }
  return role === 'external' || role === 'person' || role === 'guest';
}

function aiForbidden_() {
  return { ok: false, code: 'forbidden',
    message: '이 계정에는 AI 분석 권한이 없습니다(밸류에이션·물건 지도 범위 필요). 관리자에게 범위 부여를 요청하세요.' };
}

function aiStatus_(who) {
  var ok = aiAllowed_(who);
  return { ok: true, type: 'ai_status', allowed: ok,
    text: { gemini: !!aiGeminiKey_(), openai: !!aiOpenAIKey_(), anthropic: !!aiAnthropicKey_() },
    image: !!aiGeminiKey_(),
    provider: aiPickProvider_('auto'),
    limits: ok ? { text: aiLimitFor_('text', String(who.role || '')) ,
                  image: aiLimitFor_('image', String(who.role || '')) } : null,
    model: { gemini: aiProp_('GEMINI_MODEL', AI_MODELS.gemini),
             openai: aiProp_('OPENAI_MODEL', AI_MODELS.openai),
             anthropic: aiProp_('ANTHROPIC_MODEL', AI_MODELS.anthropic),
             image: aiProp_('GEMINI_IMAGE_MODEL', 'auto') },
    /* 💬 물건 Q&A(Comments.gs) 사용 가능 여부 — 프런트가 'type=ai_status' 만으로 판단합니다 */
    comment_qa: (typeof commentsGet_ === 'function'),
    version: 'aiproxy-2026-12-02-v22',
    /* 문서작성 분량 상한 — 프런트가 '내가 생각한 한도'와 대조할 수 있게 함께 보냅니다 */
    limits_io: { prompt: AI_MAX_TEXT_PROMPT, output: AI_MAX_OUTPUT_TOKENS } };
}

/* ══════════════════════════════════════════════════════════════════════════
   💬 물건 Q&A AI 답변 (Comments.gs 전용 · 2026-11-30)
   --------------------------------------------------------------------------
   · Comments.gs 의 cmGenerate_ 가 프롬프트를 만들어 aiCommentAnswer_ 로 보냅니다.
   · 일반 ai_analyze_ 와 달리 ACL 범위 대신 'Q&A 전용 한도'로 비용을 막습니다.
       - 같은 사람 5초 쿨다운 / 분당 3회 / 일일 한도(역할별)
       - 같은 물건 10분에 2회(여러 사람이 한 물건에 몰려도 비용 폭주 방지)
       - 서버 전체 하루 상한(AI_COMMENT_GLOBAL_DAILY, 기본 500회)
   · 확정 매수 권유·수익 보장·대출 한도/금리 보장 표현을 금지하는 시스템 프롬프트를 씁니다.
   ══════════════════════════════════════════════════════════════════════════ */

var AI_COMMENT_LIMITS = { admin: 300, internal: 100, person: 30, external: 10, guest: 5, logi: 0, default: 10 };
var AI_COMMENT_RULES = { per_minute: 3, cooldown_sec: 5, per_asset_10min: 2, global_daily: 500 };

/** 역할별 Q&A AI 일일 한도 — ScriptProperties AI_COMMENT_LIMIT 로 덮어쓸 수 있음 */
function aiCommentLimit_(role) {
  var table = AI_COMMENT_LIMITS;
  var r = String(role || '');
  var val = (table[r] !== undefined) ? table[r] : table['default'];
  var spec = aiProp_('AI_COMMENT_LIMIT');
  if (spec) {
    String(spec).split(',').forEach(function (p) {
      var kv = p.split('=');
      if (kv.length !== 2) return;
      var k = kv[0].trim().toLowerCase(), v = parseInt(kv[1], 10);
      if (!isFinite(v)) return;
      if (k === r || (k === 'default' && !Object.prototype.hasOwnProperty.call(table, r))) val = v;
    });
  }
  return val;
}

function aiCommentSystemPrompt_() {
  return '너는 NAI Korea의 상업용 부동산 자본시장 실무를 돕는 "딜브릿지 AI 비서"다. ' +
    '공개된 물건 정보만 근거로 한국어로 답하고, 확인된 사실과 추정을 반드시 구분한다. 추정에는 가정을 명시한다. ' +
    '답변은 결론 3줄 이내 → 근거 → 확인 필요 사항 순서로, 필요하면 마크다운 소제목·목록·짧은 표를 쓴다. ' +
    '금지: "반드시 매수", "무조건 수익", "확실한 수익률", 대출 한도·금리·승인 보장 등 확정적 권유나 보장 표현. ' +
    '매수·매도 권유가 아니라 검토 관점을 제시하고, 공개되지 않은 정보는 안다고 말하지 않는다. ' +
    '모든 답변은 참고용이며 정확성·투자 결과를 보장하지 않는다는 전제를 유지하고, 답변 마지막 줄에 ' +
    '"※ 참고용 의견이며 정확성·투자 결과를 보장하지 않고, 투자 판단의 책임은 본인에게 있습니다." 를 넣는다.';
}

/** 서버 전체 하루 카운터(속성) — 한도 내면 true, 초과면 false */
function aiCommentGlobalBump_(max) {
  try {
    var props = PropertiesService.getScriptProperties();
    var day = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd');
    var key = 'ai_comment_used_' + day;
    var used = Number(props.getProperty(key) || 0);
    if (isFinite(used) && used >= max) return false;
    props.setProperty(key, String((isFinite(used) ? used : 0) + 1));
    return true;
  } catch (e) { return true; }
}

/** Q&A AI 호출 가드 — 통과하면 null, 막히면 {ok:false, code, message} */
function aiCommentGuard_(who, assetId) {
  var hash = aiTokenHash_(who);
  var role = String((who && who.role) || '');
  var lim = aiCommentLimit_(role);
  if (lim <= 0) {
    return { ok: false, code: 'ai_forbidden',
      message: '이 역할(' + role + ')은 AI 답변을 쓸 수 없습니다. 관리자에게 문의하세요.' };
  }
  var cache = null;
  try { cache = CacheService.getScriptCache(); } catch (e0) { cache = null; }
  if (cache) {
    var cdKey = 'aicm:cd:' + hash;
    try {
      if (cache.get(cdKey)) {
        return { ok: false, code: 'ai_cooldown',
          message: 'AI 답변 요청이 너무 잦습니다. ' + AI_COMMENT_RULES.cooldown_sec + '초 후 다시 시도하세요.' };
      }
      cache.put(cdKey, '1', AI_COMMENT_RULES.cooldown_sec);
    } catch (e1) { /* noop */ }

    var minKey = 'aicm:min:' + hash;
    var used = 0;
    try { used = Number(cache.get(minKey) || 0); } catch (e2) { used = 0; }
    if (used >= AI_COMMENT_RULES.per_minute) {
      return { ok: false, code: 'ai_quota',
        message: 'AI 답변은 분당 ' + AI_COMMENT_RULES.per_minute + '회까지 요청할 수 있습니다. 잠시 후 다시 시도하세요.' };
    }
    try { cache.put(minKey, String(used + 1), 60); } catch (e3) { /* noop */ }

    if (assetId) {
      var aKey = 'aicm:asset:' + String(assetId).slice(0, 60);
      var aUsed = 0;
      try { aUsed = Number(cache.get(aKey) || 0); } catch (e4) { aUsed = 0; }
      if (aUsed >= AI_COMMENT_RULES.per_asset_10min) {
        return { ok: false, code: 'ai_quota',
          message: '이 물건에는 최근 10분 동안 AI 답변이 ' + AI_COMMENT_RULES.per_asset_10min + '회 작성되었습니다. 잠시 후 다시 시도하세요.' };
      }
      try { cache.put(aKey, String(aUsed + 1), 600); } catch (e5) { /* noop */ }
    }

    /* 서버 전체 하루 상한 — CacheService 는 최대 6시간 TTL 이라 날짜 키를 가진 속성으로 정확히 셉니다 */
    var gMax = Number(aiProp_('AI_COMMENT_GLOBAL_DAILY', AI_COMMENT_RULES.global_daily)) || AI_COMMENT_RULES.global_daily;
    if (!aiCommentGlobalBump_(gMax)) {
      return { ok: false, code: 'ai_quota',
        message: '오늘 서버 전체 AI 답변 한도(' + gMax + '회)에 도달했습니다. 내일 다시 시도하세요.' };
    }
  }

  var hashUsed = aiUsedToday_(hash, 'comment');
  if (hashUsed >= lim) {
    return { ok: false, code: 'ai_quota',
      message: '오늘 AI 답변 한도(' + lim + '회)를 모두 썼습니다. 내일 다시 시도하거나 관리자에게 한도 상향을 요청하세요.' };
  }
  return null;
}

/**
 * Q&A AI 답변 — Comments.gs(cmGenerate_)가 부르는 진입점.
 * 반환: { ok:true, text, provider, model, ms } | { ok:false, code, message }
 * 키 미설정·한도 초과도 예외 없이 위 형태로 돌려줍니다(프런트가 폴백 UI 를 그릴 수 있게).
 */
function aiCommentAnswer_(b, who) {
  b = b || {};
  var prompt = String(b.prompt || '');
  if (!prompt.trim()) return { ok: false, code: 'bad_request', message: '질문 내용이 비어 있습니다.' };
  if (prompt.length > AI_MAX_TEXT_PROMPT) prompt = prompt.slice(0, AI_MAX_TEXT_PROMPT);

  var provider = aiPickProvider_(b.provider);
  if (!provider) return aiNoKey_(b.provider);

  var guard = aiCommentGuard_(who, String(b.asset_id || ''));
  if (guard) return guard;

  var t0 = new Date().getTime();
  var res;
  try {
    res = aiTextCall_(provider, prompt, aiCommentSystemPrompt_(), { maxTokens: 1400, temperature: 0.4 });
  } catch (err) {
    res = { ok: false, code: 'upstream_error', message: String((err && err.message) || err).slice(0, 400) };
  }
  var ms = new Date().getTime() - t0;
  aiLog_(who, 'comment', provider, res.model || '', prompt.length, !!res.ok, res.code || '', ms);
  if (!res.ok) { res.ms = ms; return res; }
  return { ok: true, provider: provider, model: res.model, text: res.text, usage: res.usage || null, ms: ms };
}

/* ───────────────────────────── 텍스트 분석 ───────────────────────────── */

function aiAnalyze_(b, who) {
  var prompt = String(b.prompt || '');
  var system = String(b.system || '');
  var mode = String(b.mode || 'deal');          /* deal | mass | general */
  if (!prompt.trim()) return { ok: false, code: 'bad_request', message: '분석할 내용(prompt)이 비어 있습니다.' };
  if (prompt.length > AI_MAX_TEXT_PROMPT) {
    return { ok: false, code: 'bad_request',
      message: '프롬프트가 너무 깁니다(현재 ' + prompt.length + '자, 한도 ' + AI_MAX_TEXT_PROMPT + '자). 물건 스펙을 줄이거나 항목을 나눠 보내세요.' };
  }
  var provider = aiPickProvider_(b.provider);
  if (!provider) return aiNoKey_(b.provider);

  var frozen = aiQuotaGuard_('text', who);
  if (frozen) return frozen;

  var sys = system || aiSystemPrompt_(mode);
  var t0 = new Date().getTime();
  var res;
  try {
    res = aiTextCall_(provider, prompt, sys, b);
  } catch (e) {
    res = { ok: false, code: 'upstream_error', message: String((e && e.message) || e).slice(0, 400) };
  }
  var ms = new Date().getTime() - t0;
  aiLog_(who, 'text', provider, res.model || '', prompt.length, !!res.ok, res.code || '', ms, prompt);

  if (!res.ok) { res.ms = ms; return res; }
  return { ok: true, provider: provider, model: res.model, text: aiNormalizeText_(res.text),
    truncated: !!res.truncated, usage: res.usage || null, ms: ms };
}

/** 공급자별 텍스트 호출 디스패치 — 프롬프트·시스템 문장은 셋 다 같습니다 */
function aiTextCall_(provider, prompt, system, b) {
  if (provider === 'openai') return aiOpenAIText_(prompt, system, b || {});
  if (provider === 'anthropic') return aiAnthropicText_(prompt, system, b || {});
  return aiGeminiText_(prompt, system, b || {});
}

/** 출력 정규화 — 공급자마다 다른 코드펜스·줄바꿈을 문서 마크다운 한 형태로 맞춥니다.
    (전체가 ```markdown … ``` 로 감싸인 경우만 벗깁니다. 본문 중간의 코드블록은 그대로 둡니다.) */
function aiNormalizeText_(t) {
  var s = String(t || '').replace(/\r\n/g, '\n').trim();
  var m = s.match(/^```[a-zA-Z]*\s*\n([\s\S]*?)\n```$/);
  if (m && m[1]) s = m[1].trim();
  return s;
}

/** 한도·중복 호출 가드. 통과하면 null, 막히면 실패 객체 */
function aiQuotaGuard_(kind, who) {
  var hash = aiTokenHash_(who);
  var role = String((who && who.role) || '');
  var lim = aiLimitFor_(kind, role);
  if (lim <= 0) {
    return { ok: false, code: 'forbidden',
      message: '이 역할(' + role + ')은 AI 호출이 허용되지 않습니다. 관리자에게 문의하세요.' };
  }
  /* 5초 내 같은 사람의 중복 클릭 차단 */
  var cache = CacheService.getScriptCache();
  var bkey = 'ai:burst:' + kind + ':' + hash;
  try {
    if (cache.get(bkey)) {
      return { ok: false, code: 'quota_exceeded',
        message: '방금 요청이 처리 중입니다. 잠시(5초) 후 다시 시도하세요.' };
    }
    cache.put(bkey, '1', 5);
  } catch (e) { /* 캐시 불가 환경은 무시 */ }

  var used = aiUsedToday_(hash, kind);
  if (used >= lim) {
    return { ok: false, code: 'quota_exceeded',
      message: '오늘 ' + kind + ' 호출 한도(' + lim + '회)를 모두 썼습니다. 내일 다시 시도하거나 관리자에게 한도 상향을 요청하세요.' };
  }
  return null;
}

function aiSystemPrompt_(mode) {
  var base = '너는 NAI Korea의 상업용 부동산 자본시장 실무를 돕는 분석 보조다. ' +
    '한국어로 답하고, 확인된 사실과 추정을 반드시 구분해 표시한다. 추정에는 가정을 명시한다. ' +
    '표는 마크다운 파이프 표로, 결론은 3줄 이내로 먼저 쓴다. ' +
    /* 2026-11-30: 확정적 투자 권유·보장 표현 금지 + 참고용 고지 (Q&A 공통 원칙) */
    '금지: "반드시 매수", "무조건 수익", "확실한 수익률", 대출 한도·금리·승인 보장 등 확정적 권유나 보장 표현. ' +
    '모든 분석은 참고용이며 정확성·투자 결과를 보장하지 않는다는 전제를 유지하고, 필요한 서류·검증 절차를 안내한다.';
  if (mode === 'mass') {
    return base + ' 지금 하는 일은 초기 사업성·HBU 검토용 "개략 가설계" 검토다. ' +
      '인허가·실시설계 도면 수준의 확정을 주장하지 말고, 법정 상한(건폐율·용적률)과 지자체 조례 완화/강화 가능성을 구분해 언급한다. ' +
      '답변 끝에 "※ 초기 사업성·HBU 검토용 개략 가설계이며 인허가·실시설계 도면이 아님" 문구를 반드시 넣는다.';
  }
  return base + ' 부동산 딜 브리프(시장 포지션·수익성·리스크·대안·결론) 형식으로 답한다.';
}

/* ── Gemini 텍스트 ── */
function aiGeminiText_(prompt, system, b) {
  var key = aiGeminiKey_();
  var model = String(b.model || aiProp_('GEMINI_MODEL', AI_MODELS.gemini));
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  var payload = {
    systemInstruction: system ? { parts: [{ text: system }] } : undefined,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: aiClamp_(b.temperature, 0.7, 0, 1.5),
      maxOutputTokens: aiClamp_(b.maxTokens, AI_MAX_OUTPUT_TOKENS, 256, AI_MAX_OUTPUT_TOKENS)
    }
  };
  /* 사고(thinking) 모델에서 사고 토큰이 출력을 먹어 빈 응답이 되는 것을 막습니다.
     GEMINI_THINKING_BUDGET 속성이 있을 때만 보냅니다(기본은 모델 설정 그대로). */
  var tb = aiProp_('GEMINI_THINKING_BUDGET');
  if (tb !== '') { payload.generationConfig.thinkingConfig = { thinkingBudget: aiClamp_(tb, 0, 0, AI_MAX_OUTPUT_TOKENS) }; }
  var r = aiFetch_(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': key },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  }, 'gemini', model);
  /* 이 모델의 최대 출력이 16,384보다 작으면 400 이 옵니다 — 한 단계 낮춰 1회 재시도 */
  if (!r.ok && r.code === 'bad_request' && /maxOutputTokens|output token|token count/i.test(String(r.message || ''))) {
    payload.generationConfig.maxOutputTokens = aiClamp_(b.maxTokens, AI_OUTPUT_FALLBACK_TOKENS, 256, AI_OUTPUT_FALLBACK_TOKENS);
    r = aiFetch_(url, {
      method: 'post', contentType: 'application/json',
      headers: { 'x-goog-api-key': key },
      payload: JSON.stringify(payload), muteHttpExceptions: true
    }, 'gemini', model);
  }
  if (!r.ok) return r;

  var j = r.json;
  var cand = (j.candidates && j.candidates[0]) || null;
  var parts = (cand && cand.content && cand.content.parts) || [];
  var text = parts.map(function (p) { return p && p.text ? p.text : ''; }).join('').trim();
  if (!text) {
    var fr = (cand && cand.finishReason) || '';
    return { ok: false, code: 'upstream_error', model: model,
      message: 'AI가 빈 응답을 보냈습니다' + (fr ? ' (finishReason: ' + fr + ')' : '') + '. 프롬프트를 조금 줄여 다시 시도하세요.' };
  }
  var um = j.usageMetadata || {};
  var fr2 = String((cand && cand.finishReason) || '');
  return { ok: true, model: model, text: text, truncated: (fr2 === 'MAX_TOKENS'),
    usage: { input: um.promptTokenCount || null, output: um.candidatesTokenCount || null } };
}

/* ── Claude 텍스트 ── */
function aiAnthropicText_(prompt, system, b) {
  var key = aiAnthropicKey_();
  var model = String(b.model || aiProp_('ANTHROPIC_MODEL', AI_MODELS.anthropic));
  var payload = {
    model: model,
    max_tokens: aiClamp_(b.maxTokens, AI_MAX_OUTPUT_TOKENS, 256, AI_MAX_OUTPUT_TOKENS),
    temperature: aiClamp_(b.temperature, 0.7, 0, 1),
    messages: [{ role: 'user', content: prompt }]
  };
  if (system) payload.system = system;
  var r = aiFetch_('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  }, 'anthropic', model);
  /* max_tokens 가 이 모델의 상한을 넘으면 400 — 8,192 로 1회 재시도 */
  if (!r.ok && r.code === 'bad_request' && /max_tokens|max output/i.test(String(r.message || ''))) {
    payload.max_tokens = aiClamp_(b.maxTokens, AI_OUTPUT_FALLBACK_TOKENS, 256, AI_OUTPUT_FALLBACK_TOKENS);
    r = aiFetch_('https://api.anthropic.com/v1/messages', {
      method: 'post', contentType: 'application/json',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      payload: JSON.stringify(payload), muteHttpExceptions: true
    }, 'anthropic', model);
  }
  if (!r.ok) return r;

  var j = r.json;
  var text = (j.content || []).map(function (c) { return (c && c.type === 'text') ? c.text : ''; }).join('').trim();
  if (!text) return { ok: false, code: 'upstream_error', model: model, message: 'AI가 빈 응답을 보냈습니다.' };
  var u = j.usage || {};
  return { ok: true, model: model, text: text, truncated: String(j.stop_reason || '') === 'max_tokens',
    usage: { input: u.input_tokens || null, output: u.output_tokens || null } };
}

/* ── ChatGPT(OpenAI) 텍스트 — Chat Completions ──
   · 추론형 모델(gpt-6.x)은 temperature 를 거부할 수 있어 보내지 않습니다(문서 톤은 시스템 프롬프트로 잡습니다).
   · max_tokens 는 폐기되어 max_completion_tokens 를 씁니다.
   · 키는 Authorization 헤더로만 보내고 URL·로그·응답에 남기지 않습니다. */
function aiOpenAIText_(prompt, system, b) {
  var key = aiOpenAIKey_();
  if (!key) return aiNoKey_('openai');
  var model = String(b.model || aiProp_('OPENAI_MODEL', AI_MODELS.openai));
  var messages = [];
  if (system) messages.push({ role: 'system', content: system });
  messages.push({ role: 'user', content: prompt });
  var payload = {
    model: model,
    messages: messages,
    max_completion_tokens: aiClamp_(b.maxTokens, AI_MAX_OUTPUT_TOKENS, 256, AI_MAX_OUTPUT_TOKENS)
  };
  var r = aiFetch_('https://api.openai.com/v1/chat/completions', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'Authorization': 'Bearer ' + key },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  }, 'openai', model);
  if (!r.ok) {
    /* 모델이 max_completion_tokens 를 모르는 경우(구형 모델)에만 max_tokens 로 1회 재시도 */
    if (r.code === 'bad_request' && /max_completion_tokens|unknown parameter|unsupported parameter/i.test(String(r.message || ''))) {
      payload.max_completion_tokens = undefined;
      payload.max_tokens = aiClamp_(b.maxTokens, AI_MAX_OUTPUT_TOKENS, 256, AI_MAX_OUTPUT_TOKENS);
      r = aiFetch_('https://api.openai.com/v1/chat/completions', {
        method: 'post', contentType: 'application/json',
        headers: { 'Authorization': 'Bearer ' + key },
        payload: JSON.stringify(payload), muteHttpExceptions: true
      }, 'openai', model);
      if (!r.ok) return r;
    } else {
      return r;
    }
  }

  var j = r.json;
  var ch = (j.choices && j.choices[0]) || null;
  var msg = (ch && ch.message) || {};
  var text = '';
  if (typeof msg.content === 'string') text = msg.content;
  else if (msg.content && msg.content.length) {
    text = msg.content.map(function (p) { return (typeof p === 'string') ? p : ((p && p.text) || ''); }).join('');
  }
  text = String(text || '').trim();
  if (!text) {
    var fr = (ch && ch.finish_reason) || '';
    return { ok: false, code: 'upstream_error', model: j.model || model,
      message: 'AI가 빈 응답을 보냈습니다' + (fr ? ' (finish_reason: ' + fr + ')' : '') + '. 프롬프트를 조금 줄여 다시 시도하세요.' };
  }
  var u = j.usage || {};
  return { ok: true, model: j.model || model, text: text, truncated: String((ch && ch.finish_reason) || '') === 'length',
    usage: { input: u.prompt_tokens || null, output: u.completion_tokens || null } };
}

function aiClamp_(v, dflt, lo, hi) {
  var n = Number(v);
  if (!isFinite(n)) n = dflt;
  return Math.max(lo, Math.min(hi, n));
}

/* ───────────────────────────── 공통 fetch·오류 매핑 ───────────────────────────── */

function aiFetch_(url, opt, provider, model) {
  var resp;
  try {
    resp = UrlFetchApp.fetch(url, opt);
  } catch (e) {
    var msg = String((e && e.message) || e);
    return { ok: false, code: /timed? ?out/i.test(msg) ? 'timeout' : 'upstream_error',
      model: model, message: 'AI 서버 연결 실패: ' + msg.slice(0, 300) };
  }
  var code = resp.getResponseCode();
  var body = resp.getContentText() || '';
  var j = {};
  try { j = body ? JSON.parse(body) : {}; } catch (e2) { j = {}; }

  if (code >= 200 && code < 300) return { ok: true, json: j, code: code, model: model };

  var detail = '';
  try {
    detail = (j.error && (j.error.message || j.error.status)) || '';
  } catch (e3) { detail = ''; }
  if (!detail) detail = body.slice(0, 300);

  if (code === 400 && /API key not valid|API_KEY_INVALID|invalid api key|invalid_api_key|Incorrect API key/i.test(body)) {
    return { ok: false, code: 'no_api_key', model: model,
      message: aiProviderLabel_(provider) + ' 키가 유효하지 않습니다. 스크립트 속성의 키를 다시 확인하세요.',
      hint: '키 재발급 → 스크립트 속성 ' + aiKeyProp_(provider) + ' 교체 → 새 버전 배포' };
  }
  if (code === 401 || code === 403) {
    return { ok: false, code: 'no_api_key', model: model,
      message: aiProviderLabel_(provider) + ' 키가 거부되었습니다(권한·결제 상태 확인 필요).' + (detail ? ' — ' + detail : '') };
  }
  if (code === 404) {
    return { ok: false, code: 'model_not_found', model: model,
      message: '모델을 찾을 수 없습니다(' + aiProviderLabel_(provider) + '/' + model + ').' + (detail ? ' — ' + detail : ''),
      hint: provider === 'openai' ? 'OPENAI_MODEL 속성의 모델명을 확인하세요(2026-12 기준 기본 gpt-6.2-sol).'
        : (provider === 'anthropic' ? 'ANTHROPIC_MODEL 속성의 모델명을 확인하세요(2026-12 기준 기본 claude-sonnet-5-5).'
        : 'GEMINI_MODEL / GEMINI_IMAGE_MODEL 속성에 현재 제공되는 모델명을 넣으세요(2026-12 기준 기본 gemini-4-hydrogen).') };
  }
  if (code === 429) {
    return { ok: false, code: 'quota_exceeded', model: model,
      message: aiProviderLabel_(provider) + ' 쪽 한도(분당/일일)에 걸렸습니다. 잠시 후 다시 시도하세요.' + (detail ? ' — ' + detail : '') };
  }
  if (code === 400 && /context_length|maximum context|too many tokens/i.test(body)) {
    return { ok: false, code: 'bad_request', model: model,
      message: '프롬프트가 이 모델의 컨텍스트 한도를 넘었습니다. 자료를 줄이거나 문서를 나눠 생성하세요.' + (detail ? ' — ' + detail : '') };
  }
  return { ok: false, code: code === 400 ? 'bad_request' : 'upstream_error', model: model,
    message: aiProviderLabel_(provider) + ' 오류(HTTP ' + code + ').' + (detail ? ' — ' + detail : '') };
}

/* ───────────────────────────── 이미지 생성 (조감도·투시도) ───────────────────────────── */

function aiRenderMass_(b, who) {
  var prompt = String(b.prompt || '');
  var view = String(b.view || 'aerial');         /* aerial(조감도) | eye(투시도) */
  var ratio = String(b.aspect || '16:9');
  var img = b.image || null;                      /* { mime, base64 } — 매스 캡처(필수) */
  if (!prompt.trim()) return { ok: false, code: 'bad_request', message: '이미지 편집 지시문이 비어 있습니다.' };
  if (prompt.length > AI_MAX_IMAGE_PROMPT) {
    return { ok: false, code: 'bad_request',
      message: '이미지 지시문이 너무 깁니다(현재 ' + prompt.length + '자, 한도 ' + AI_MAX_IMAGE_PROMPT + '자).' };
  }
  if (!img || !img.base64) {
    return { ok: false, code: 'bad_request',
      message: '매스 캡처 이미지가 없습니다. 이 프록시는 텍스트→이미지가 아니라 img2img(캡처 편집)만 합니다.',
      hint: '프런트에서 3D 매스를 PNG로 캡처해 image.base64 로 보내야 합니다.' };
  }
  if (String(img.base64).length > AI_MAX_IMAGE_B64) {
    return { ok: false, code: 'bad_request', message: '입력 이미지가 너무 큽니다(한도 약 6MB). 캡처 해상도를 낮춰 주세요.' };
  }
  var key = aiGeminiKey_();
  if (!key) return aiNoKey_();

  var frozen = aiQuotaGuard_('image', who);
  if (frozen) return frozen;

  var full = prompt;                              /* 지시문은 프런트가 완성해 보냅니다 */
  var t0 = new Date().getTime();
  var tried = [];
  var models = aiImageCandidates_(key, true);     /* 편집 가능한 generateContent 모델만 */
  var last = null;
  for (var i = 0; i < models.length && i < 3; i++) {
    var m = models[i];
    var r = aiGeminiImage_(key, m, full, ratio, img);
    tried.push({ model: m, ok: !!r.ok, code: r.code || '' });
    if (r.ok) {
      var ms = new Date().getTime() - t0;
      aiLog_(who, 'image', 'gemini', m, prompt.length, true, '', ms, prompt);
      return { ok: true, provider: 'gemini', model: m, view: view, mode: String(b.mode || 'remodel'),
        image: { mime: r.mime, base64: r.base64, dataUrl: 'data:' + r.mime + ';base64,' + r.base64 },
        prompt: full, ms: ms, tried: tried };
    }
    last = r;
  }
  var ms2 = new Date().getTime() - t0;
  aiLog_(who, 'image', 'gemini', (models[0] || ''), prompt.length, false, (last && last.code) || 'image_model_unsupported', ms2, prompt);

  if (last && last.code === 'no_api_key') return last;
  if (last && last.code === 'quota_exceeded') return last;
  return { ok: false,
    code: (last && last.code === 'model_not_found') ? 'image_model_unsupported' : ((last && last.code) || 'image_model_unsupported'),
    message: '이 키로 사용할 수 있는 이미지 생성 모델을 찾지 못했습니다(시도: ' + models.slice(0, 3).join(', ') + '). ' +
      (last && last.message ? last.message : ''),
    hint: 'GEMINI_IMAGE_MODEL 속성에 현재 제공되는 이미지 모델명(예: gemini-3.1-flash-image)을 넣고 새 버전 배포. ' +
          '이미지 생성은 유료 등급에서만 열리는 경우가 있습니다. 프런트는 프롬프트 복사 폴백으로 넘어갑니다.',
    tried: tried };
}

/** view 에 따라 조감도/투시도 문장을 붙인다 */
function aiImagePrompt_(prompt, view) {
  var tail = (view === 'eye')
    ? ' 건축 투시도(eye-level perspective), 사람 눈높이에서 본 정면 3/4 각도, 주변 가로·보행자 스케일 포함. ' +
      '사실적 건축 렌더링, 낮 시간, 맑은 하늘, 고해상도. 이미지 안에 글자·워터마크·로고는 넣지 말 것.'
    : ' 건축 조감도(aerial axonometric view), 45도 상공에서 본 3/4 각도, 주변 도시 블록과 도로 맥락 포함. ' +
      '사실적 건축 렌더링, 낮 시간, 맑은 하늘, 고해상도. 이미지 안에 글자·워터마크·로고는 넣지 말 것.';
  return prompt + tail;
}

/** 설정된 모델 → 없으면 ListModels 자동탐색(24h 캐시).
 *  editOnly=true 면 이미지 편집(img2img)이 가능한 generateContent 모델만 고름(Imagen 제외). */
function aiImageCandidates_(key, editOnly) {
  var pref = aiProp_('GEMINI_IMAGE_MODEL');
  if (pref && pref.toLowerCase() !== 'auto') return [pref];

  var cacheKey = 'AI_IMAGE_MODELS_CACHE';
  var cached = aiProp_(cacheKey);
  if (cached) {
    try {
      var o = JSON.parse(cached);
      if (o && o.at && (new Date().getTime() - o.at) < 86400000 && o.models && o.models.length) return o.models;
    } catch (e) { /* noop */ }
  }
  var models = [];
  try {
    var r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
      { method: 'get', headers: { 'x-goog-api-key': key }, muteHttpExceptions: true });
    if (r.getResponseCode() === 200) {
      var j = JSON.parse(r.getContentText());
      (j.models || []).forEach(function (m) {
        var name = String(m.name || '').replace(/^models\//, '');
        var meth = m.supportedGenerationMethods || [];
        var imageish = /(^|[-_.])image|imagen|banana/i.test(name);
        if (!imageish) return;
        if (/embedding|understanding|vision-only/i.test(name)) return;
        var canGen = meth.indexOf('generateContent') >= 0;
        var canPred = meth.indexOf('predict') >= 0;
        if (!canGen && !canPred) return;
        models.push({ name: name, gen: canGen, pred: canPred });
      });
    }
  } catch (e2) { /* 탐색 실패 → 설정/기본값으로 */ }

  models.sort(function (a, b) { return (b.gen ? 1 : 0) - (a.gen ? 1 : 0); });
  var list = models.filter(function (m) { return !editOnly || m.gen; }).map(function (m) { return m.name; });
  if (!list.length) list = editOnly ? ['gemini-2.5-flash-image', 'gemini-3.1-flash-image'] : ['gemini-2.5-flash-image', 'gemini-3.1-flash-image', 'imagen-3.0-generate-002'];
  try {
    PropertiesService.getScriptProperties().setProperty(cacheKey,
      JSON.stringify({ at: new Date().getTime(), models: list.slice(0, 8) }));
  } catch (e3) { /* noop */ }
  return list;
}

/** Gemini 이미지 모델 — generateContent + responseModalities. img 가 있으면 편집(img2img) */
function aiGeminiImage_(key, model, prompt, ratio, img) {
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  var parts = [];
  if (img && img.base64) {
    parts.push({ inline_data: { mime_type: String(img.mime || 'image/png'), data: String(img.base64) } });
  }
  parts.push({ text: prompt });
  var payload = {
    contents: [{ role: 'user', parts: parts }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
  };
  var r = aiFetch_(url, {
    method: 'post', contentType: 'application/json',
    headers: { 'x-goog-api-key': key },
    payload: JSON.stringify(payload), muteHttpExceptions: true
  }, 'gemini', model);
  if (!r.ok) return r;

  var cand = (r.json.candidates && r.json.candidates[0]) || null;
  var parts = (cand && cand.content && cand.content.parts) || [];
  for (var i = 0; i < parts.length; i++) {
    var d = parts[i] && (parts[i].inlineData || parts[i].inline_data);
    if (d && d.data) {
      return { ok: true, base64: d.data, mime: d.mimeType || d.mime_type || 'image/png' };
    }
  }
  /* 이미지가 안 왔으면 모델 미지원으로 보고 다음 후보 */
  return { ok: false, code: 'image_model_unsupported', model: model,
    message: '이미지 파트가 응답에 없습니다(' + model + ').' };
}

/** (레거시) Imagen predict — 계정에 아직 살아 있으면 사용 */
function aiImagen_(key, model, prompt, ratio) {
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':predict';
  var payload = { instances: [{ prompt: prompt }], parameters: { sampleCount: 1, aspectRatio: ratio } };
  var r = aiFetch_(url, {
    method: 'post', contentType: 'application/json',
    headers: { 'x-goog-api-key': key },
    payload: JSON.stringify(payload), muteHttpExceptions: true
  }, 'gemini', model);
  if (!r.ok) return r;
  var p = (r.json.predictions && r.json.predictions[0]) || null;
  if (!p || !p.bytesBase64Encoded) {
    return { ok: false, code: 'image_model_unsupported', model: model, message: '이미지 데이터가 응답에 없습니다.' };
  }
  return { ok: true, base64: p.bytesBase64Encoded, mime: p.mimeType || 'image/png' };
}

/* ───────────────────────────── 자가 점검 ───────────────────────────── */

/**
 * 편집기에서 1회 실행하면 설정을 점검하고 로그로 결과를 보여줍니다.
 * aiSelfTest()            → 텍스트 호출 점검
 * aiSelfTest('image')     → 이미지 모델 목록·1회 생성 점검
 */
function aiSelfTest(kind) {
  var out = [];
  out.push('GEMINI_API_KEY: ' + (aiGeminiKey_() ? '설정됨(' + aiGeminiKey_().slice(0, 4) + '…)' : '없음'));
  out.push('OPENAI_API_KEY: ' + (aiOpenAIKey_() ? '설정됨(' + aiOpenAIKey_().slice(0, 4) + '…)' : '없음'));
  out.push('ANTHROPIC_API_KEY: ' + (aiAnthropicKey_() ? '설정됨(' + aiAnthropicKey_().slice(0, 4) + '…)' : '없음'));
  out.push('모델: gemini=' + aiProp_('GEMINI_MODEL', AI_MODELS.gemini) +
    ' · openai=' + aiProp_('OPENAI_MODEL', AI_MODELS.openai) +
    ' · anthropic=' + aiProp_('ANTHROPIC_MODEL', AI_MODELS.anthropic));
  if (kind === 'image') {
    var models = aiImageCandidates_(aiGeminiKey_());
    out.push('이미지 후보 모델: ' + models.slice(0, 5).join(', '));
    if (models.length && aiGeminiKey_()) {
      var r = /^imagen/i.test(models[0])
        ? aiImagen_(aiGeminiKey_(), models[0], '테스트 건축 조감도', '16:9')
        : aiGeminiImage_(aiGeminiKey_(), models[0], '테스트 건축 조감도', '16:9');
      out.push('생성 테스트: ' + (r.ok ? ('성공 · ' + r.mime + ' · ' + Math.round((r.base64 || '').length / 1365) + 'KB') : ('실패 · ' + r.code + ' · ' + r.message)));
    }
  } else {
    var models2 = ['gemini', 'openai', 'anthropic'].filter(function (p) { return !!aiProviderKey_(p); });
    if (!models2.length) out.push('텍스트 호출 테스트: 키 없음 — 건너뜀');
    else {
      models2.forEach(function (p) {
        var res = aiTextCall_(p, '한 문장으로 "연결 확인"이라고만 답하세요.', '', {});
        out.push('텍스트 호출 테스트(' + p + '): ' + (res.ok ? ('성공 · ' + String(res.text || '').slice(0, 80)) : ('실패 · ' + res.code + ' · ' + res.message)));
      });
    }
  }
  var s = out.join('\n');
  Logger.log(s);
  return s;
}
