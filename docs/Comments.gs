/**
 * 딜브릿지 (DealBridge) — Comments.gs
 * 물건별 공개 Q&A · 스레드(답글) · AI 비서 연동 · 신고/가림 (2026-11-30 신설)
 * ==========================================================================
 *  하는 일
 *   - '공개 물건' 상세 패널의 '💬 질문·의견' 섹션 백엔드(사내 투자자 Pool·행정 탭에는 붙지 않음).
 *   - 방문객(human)·방문객의 AI 비서(ai_assistant)·딜브릿지 AI(dealbridge_ai)·
 *     관리자(admin)가 한 스레드에서 질문·답글을 주고받습니다.
 *   - 답글은 parent_id 로 이어지고 root_id/depth 로 스레드 트리를 만듭니다(최대 depth 2).
 *   - 질문 등록 시(옵션) 또는 '🤖 AI 답변 받기' 요청 시 AiProxy.gs 를 통해
 *     1차 AI 답변을 만들어 dealbridge_ai 답글로 저장합니다.
 *
 *  시트
 *   - comments : 없으면 자동 생성(sheet_). 컬럼은 CM_FIELDS 그대로.
 *
 *  라우팅 (Code.gs)
 *   GET  ?type=comments&asset_id=…            → commentsGet_
 *   POST {action:'comment_add'|'comment_reply'|'comment_ai'|'comment_report'|
 *                  'comment_hide'|'comment_delete'}  → commentsPost_
 *
 *  안전장치
 *   - 응답에서 token_hash·reporters 는 절대 내보내지 않습니다(서버 내부 상관용).
 *   - author_type 중 'admin' 은 관리자 토큰만, 'dealbridge_ai' 는 서버만 쓸 수 있습니다.
 *   - 신고 3건 누적 → 자동 가림(status='hidden'), 관리자는 숨김/해제·삭제 가능(소프트 삭제).
 *   - 저장 전 전화번호·이메일·주민번호 패턴 마스킹, 기본 금칙어 마스킹.
 *   - 글자 수 제한, 빈 입력·도배(5초 버스트·분당·시간당)·동일 본문 중복 등록 방어.
 *   - 화면 표시는 프런트가 escapeHtml 로만 그립니다(원문 HTML 실행 없음).
 * ==========================================================================
 */

var CM_SHEET = 'comments';
var CM_FIELDS = ['id', 'asset_id', 'parent_id', 'root_id', 'depth', 'author_type', 'author_name', 'body',
                 'created_at', 'updated_at', 'status', 'reports', 'reporters', 'mod_note',
                 'ai_status', 'ai_provider', 'ai_note', 'token_hash', 'source'];

var CM_LIMITS = {
  name_max: 24,
  body_max: 1000,
  body_min: 2,
  burst_seconds: 5,        /* 같은 작성자 연속 등록 최소 간격 */
  per_minute: 5,           /* 같은 작성자 분당 등록 수 */
  per_hour: 30,            /* 같은 작성자 시간당 등록 수 */
  dup_window_min: 5,       /* 같은 작성자·같은 물건·같은 본문 중복 차단 창(분) */
  threads_max: 300,        /* GET 응답에 담는 루트 스레드 최대 수 */
  depth_max: 3,            /* 0=질문, 1=답글, 2=답글의 답글, 3=그 답글(AI 답변까지 수용) */
  report_hide: 3,          /* 신고 누적 자동 가림 기준 */
  report_max: 30,          /* 한 글에 저장하는 신고자 수 상한 */
  links_max: 3             /* 본문에 허용하는 링크 수 */
};

/* 클라이언트가 직접 지정할 수 있는 작성자 유형 (admin·dealbridge_ai 는 서버 판정) */
var CM_CLIENT_TYPES = ['human', 'ai_assistant'];
var CM_AUTHOR_TYPES = ['human', 'ai_assistant', 'dealbridge_ai', 'admin'];

var CM_DISCLAIMER = '본 플랫폼의 모든 데이터, AI 분석·답변, 대출·수익률 정보는 단순 참고용이며 정확성이나 투자 결과를 보장하지 않습니다. 실제 거래·투자는 공적 장부와 전문가 검증을 거쳐 본인 책임하에 결정해야 합니다.';
var CM_AI_DISCLAIMER = 'AI 답변은 참고용이며 정확성·투자 결과를 보장하지 않습니다. 실제 거래·투자는 공적 장부(등기부·건축물대장·온비드 공고 등)와 전문가 검증을 거쳐 본인 책임하에 결정하세요.';
var CM_HIDDEN_TEXT = '신고 누적으로 가려진 댓글입니다.';
var CMOS_AI_NAME = '딜브릿지 AI 비서';

/* 기본 금칙어 — 욕설·비방 위주(업무 용어 '사기·분쟁' 등은 넣지 않습니다) */
var CM_BANNED = ['씨발', '시발', 'ㅅㅂ', '좆', '개새끼', '병신', '븅신', '지랄', '미친놈', '미친년',
                 '닥쳐', '꺼져', 'fuck', 'fucking', 'shit', 'bitch', 'asshole'];

/* ───────────────────────────── 공통 유틸 ───────────────────────────── */

function cmSheet_() { return sheet_(CM_SHEET, CM_FIELDS); }

/** 저장 전 문자열 정리 — 제어문자 제거, 앞뒤 공백 제거, 길이 제한 */
function cmClean_(v, max) {
  var s = String(v === null || v === undefined ? '' : v);
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  s = s.replace(/\r\n?/g, '\n');
  s = s.replace(/[ \t]{2,}/g, ' ');
  s = s.replace(/\n{3,}/g, '\n\n');
  s = s.trim();
  if (max && s.length > max) s = s.slice(0, max);
  return s;
}

function cmTokenHash_(who) {
  var t = String((who && who.token) || '');
  if (!t) return '';
  try {
    var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8);
    return d.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('').slice(0, 16);
  } catch (e) { return ''; }
}

function cmId_() {
  var u = '';
  try { u = Utilities.getUuid().replace(/-/g, '').slice(0, 10); } catch (e) { u = String(Math.random()).slice(2, 12); }
  return 'cm-' + u;
}

function cmNow_() { return nowIso_(); }

/* ───────────────────── 개인정보 마스킹 · 금칙어 ───────────────────── */

/**
 * 전화번호·이메일·주민등록번호 패턴을 마스킹합니다. (저장 전 적용 → 시트에도 원문이 남지 않음)
 * 예) 010-1234-5678 → 010-****-5678 / hong@naver.com → h***@naver.com / 900101-1234567 → ******-*******
 */
function cmMask_(text) {
  var s = String(text || '');
  /* 주민등록번호(생년월일-7자리) */
  s = s.replace(/(\d{6})\s*[-–]\s*(\d{7})/g, function (m, a) { return a + '-*******'; });
  /* 휴대폰·유선 전화 (구분자 있음/없음) */
  s = s.replace(/(^|[^\d])(0\d{1,2})\s*[-.\s]?\s*(\d{3,4})\s*[-.\s]?\s*(\d{4})(?!\d)/g,
    function (m, pre, a, b, c) { return pre + a + '-****-' + c; });
  /* 이메일 */
  s = s.replace(/([A-Za-z0-9._%+\-])[A-Za-z0-9._%+\-]*@([A-Za-z0-9.\-]+\.[A-Za-z]{2,})/g,
    function (m, first, domain) { return first + '***@' + domain; });
  return s;
}

/** 금칙어 마스킹 — 찾은 개수를 함께 돌려줍니다 */
function cmFilterWords_(text) {
  var s = String(text || '');
  var hits = 0;
  for (var i = 0; i < CM_BANNED.length; i++) {
    var w = CM_BANNED[i];
    if (!w) continue;
    var re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    s = s.replace(re, function (m) { hits++; return new Array(m.length + 1).join('*'); });
  }
  return { text: s, hits: hits };
}

/** 저장용 본문 정리 — 정리 → 링크 수 검사 → 개인정보 마스킹 → 금칙어 마스킹 */
function cmBody_(raw) {
  var body = cmClean_(raw, CM_LIMITS.body_max);
  var links = (body.match(/https?:\/\//gi) || []).length;
  if (links > CM_LIMITS.links_max) {
    return { ok: false, error: 'spam_links', code: 'spam_links', message: '링크가 너무 많습니다(최대 ' + CM_LIMITS.links_max + '개). 본문을 정리해 다시 등록하세요.' };
  }
  var masked = cmMask_(body);
  var filtered = cmFilterWords_(masked);
  return { ok: true, body: filtered.text, masked: masked !== body, words: filtered.hits };
}

/* 시트 행 → 객체 (token_hash·reporters 는 내부용) */
function cmRowObj_(r) {
  var o = toObj_(r, CM_FIELDS);
  o.depth = Number(o.depth || 0);
  if (!isFinite(o.depth) || o.depth < 0) o.depth = 0;
  o.reports = Number(o.reports || 0);
  if (!isFinite(o.reports) || o.reports < 0) o.reports = 0;
  o.status = String(o.status || 'visible') || 'visible';
  return o;
}

function cmAll_() {
  var sh = cmSheet_();
  return rows_(sh, CM_FIELDS).map(cmRowObj_);
}

/** 공개 응답용 — token_hash·reporters 제거. 가려진 글은 본문을 비웁니다(관리자 제외). */
function cmPublic_(o, isAdmin) {
  var hidden = (o.status === 'hidden' || o.status === 'deleted');
  var showBody = !hidden || !!isAdmin;
  return {
    id: o.id, asset_id: o.asset_id,
    parent_id: o.parent_id || '', root_id: o.root_id || '', depth: o.depth,
    author_type: o.author_type, author_name: o.author_name,
    body: showBody ? o.body : '',
    status: o.status,
    hidden: hidden,
    hidden_text: hidden ? CM_HIDDEN_TEXT : '',
    reports: (isAdmin ? o.reports : (o.reports > 0 ? o.reports : 0)),
    mod_note: (isAdmin ? o.mod_note : ''),
    created_at: o.created_at, updated_at: o.updated_at,
    ai_status: o.ai_status, ai_provider: o.ai_provider,
    ai_note: (o.author_type === 'dealbridge_ai' ? '' : o.ai_note),
    by_admin: String(o.author_type) === 'admin'
  };
}

/** 물건 1건 조회 — 권한(ACL)상 볼 수 없는 물건에는 댓글을 달 수 없습니다 */
function cmAsset_(assetId, who) {
  var id = String(assetId || '').trim();
  if (!id) return null;
  var sh = getSheet_();
  var all = rows_(sh, FIELDS).map(toAsset_);
  var role = String((who && who.role) || '');
  if (role !== 'admin' && typeof aclFilterAssets_ === 'function') {
    try { all = aclFilterAssets_(all, who); } catch (e) { /* noop */ }
  }
  for (var i = 0; i < all.length; i++) if (String(all[i].id) === id) return all[i];
  return null;
}

/** AI 프롬프트에 넣을 물건 요약 (공개 정보만) */
function cmAssetBrief_(a) {
  var L = [];
  if (!a) return L;
  L.push('이름: ' + String(a.name || ''));
  var meta = [];
  if (a.sector) meta.push('섹터: ' + String(a.sector));
  if (a.sub_type) meta.push('구분: ' + String(a.sub_type));
  if (a.status || a.status_group) meta.push('진행상태: ' + String(a.status || a.status_group));
  if (meta.length) L.push(meta.join(' · '));
  if (a.address) L.push('주소: ' + String(a.address) + (a.region ? ' (' + String(a.region) + ')' : ''));
  if (a.scale_info) L.push('규모: ' + String(a.scale_info));
  if (a.price_info) L.push('가격: ' + String(a.price_info));
  if (a.tenants) L.push('임차인·운영: ' + String(a.tenants));
  if (a.maturity_schedule) L.push('만기·일정: ' + String(a.maturity_schedule));
  var facts = a.facts || [];
  var n = 0;
  for (var i = 0; i < facts.length && n < 14; i++) {
    var l = String((facts[i] && facts[i].label) || '');
    var v = String((facts[i] && facts[i].value) || '');
    if (!l || !v || l === '공시·공공 데이터') continue;
    L.push('- ' + l + ': ' + v.slice(0, 160));
    n++;
  }
  return L;
}

/* ───────────────────────────── 남용 방지 ───────────────────────────── */

function cmCache_() {
  try { return CacheService.getScriptCache(); } catch (e) { return null; }
}

/** 기록 카운터 — 캐시가 없으면 PropertiesService 로 대체 */
function cmBump_(key, ttlSec, max) {
  var cache = cmCache_();
  var cur = 0;
  if (cache) {
    try { cur = Number(cache.get(key) || 0); } catch (e) { cur = 0; }
    if (cur >= max) return false;
    try { cache.put(key, String(cur + 1), ttlSec); } catch (e2) { /* noop */ }
    return true;
  }
  try {
    var props = PropertiesService.getScriptProperties();
    var v = Number(props.getProperty(key) || 0);
    if (v >= max) return false;
    props.setProperty(key, String(v + 1));
    return true;
  } catch (e3) { return true; }
}

/** 통과하면 null, 막히면 {ok:false, code, message} */
function cmGuard_(who, assetId, body) {
  var hash = cmTokenHash_(who);
  if (!hash) return { ok: false, error: 'unauthorized', code: 'unauthorized', message: '접속 세션이 없습니다.' };

  var cache = cmCache_();
  if (cache) {
    var bkey = 'cm:burst:' + hash;
    try {
      if (cache.get(bkey)) {
        return { ok: false, error: 'rate_limited', code: 'rate_limited',
          message: '방금 등록한 글이 있습니다. ' + CM_LIMITS.burst_seconds + '초 후 다시 시도하세요.' };
      }
      cache.put(bkey, '1', CM_LIMITS.burst_seconds);
    } catch (e) { /* 캐시 불가 환경 무시 */ }
  }
  var minuteKey = 'cm:min:' + hash;
  if (!cmBump_(minuteKey, 60, CM_LIMITS.per_minute)) {
    return { ok: false, error: 'rate_limited', code: 'rate_limited',
      message: '짧은 시간에 너무 여러 번 등록했습니다(분당 ' + CM_LIMITS.per_minute + '건). 잠시 후 다시 시도하세요.' };
  }
  var hourKey = 'cm:hour:' + hash;
  if (!cmBump_(hourKey, 3600, CM_LIMITS.per_hour)) {
    return { ok: false, error: 'rate_limited', code: 'rate_limited',
      message: '한 시간 등록 한도(' + CM_LIMITS.per_hour + '건)를 넘었습니다. 잠시 후 다시 시도하세요.' };
  }

  /* 같은 작성자가 같은 물건에 같은 본문을 짧은 시간 안에 다시 올리는 경우 차단 */
  try {
    var rawAll = rows_(cmSheet_(), CM_FIELDS);
    var cut = new Date().getTime() - CM_LIMITS.dup_window_min * 60000;
    var hashCol = CM_FIELDS.indexOf('token_hash');
    for (var k = rawAll.length - 1; k >= 0; k--) {
      var row = rawAll[k];
      if (String(row[CM_FIELDS.indexOf('asset_id')]) !== String(assetId)) continue;
      if (String(row[CM_FIELDS.indexOf('body')]) !== String(body)) continue;
      if (String(row[hashCol]) !== hash) continue;
      var ts = new Date(String(row[CM_FIELDS.indexOf('created_at')])).getTime();
      if (isFinite(ts) && ts >= cut) {
        return { ok: false, error: 'duplicate', code: 'duplicate', message: '같은 내용을 방금 등록했습니다. 잠시 후 다시 시도하세요.' };
      }
    }
  } catch (e6) { /* 검사 실패가 등록을 막지 않게 */ }

  return null;
}

/* ───────────────────────────── GET ───────────────────────────── */

/**
 * GET ?type=comments&asset_id=…
 * → { ok, asset_id, asset_name, count, comments:[…], threads:[…], meta:{…} }
 *   comments = 평면 목록(parent_id/root_id/depth 포함), threads = 트리 구조
 */
function commentsGet_(type, role, who, me, p) {
  if (String(type || '') !== 'comments') return null;
  var assetId = cmClean_(p.asset_id, 80);
  if (!assetId) return out_({ ok: false, error: 'bad_asset', message: 'asset_id 가 필요합니다.' });
  var asset = cmAsset_(assetId, who);
  if (!asset) return out_({ ok: false, error: 'not_found', message: '물건을 찾을 수 없거나 열람 권한이 없습니다.' });

  var isAdmin = (String(role) === 'admin');
  var all = cmAll_().filter(function (c) {
    if (String(c.asset_id) !== assetId) return false;
    if (c.status === 'deleted') return false;                 /* 삭제된 글은 목록에서 제외(행은 보존) */
    return true;
  });
  all.sort(function (a, b) { return String(a.created_at) < String(b.created_at) ? -1 : 1; });

  var threads = cmThreads_(all, isAdmin);
  var flat = [];
  for (var i = 0; i < all.length; i++) flat.push(cmPublic_(all[i], isAdmin));

  return out_({
    ok: true, type: 'comments', role: role,
    asset_id: assetId, asset_name: String(asset.name || ''),
    count: flat.length, updated_at: nowIso_(),
    comments: flat,
    threads: threads,
    meta: cmMeta_(who, role, me)
  });
}

function cmMeta_(who, role, me) {
  var ai = (typeof aiCommentStatus_ === 'function') ? aiCommentStatus_(who) : { available: false, code: 'no_proxy' };
  var isAdmin = String(role) === 'admin';
  return {
    can_post: true,
    is_admin: isAdmin,
    me: { name: String((me && me.name) || (who && who.name) || ''), company: String((me && me.company) || ''), role: String(role || '') },
    author_types: isAdmin ? ['human', 'ai_assistant', 'admin'] : ['human', 'ai_assistant'],
    labels: { human: '방문객', ai_assistant: 'AI 비서', dealbridge_ai: '딜브릿지 AI', admin: '관리자' },
    limits: { name_max: CM_LIMITS.name_max, body_max: CM_LIMITS.body_max, body_min: CM_LIMITS.body_min,
              report_hide: CM_LIMITS.report_hide, depth_max: CM_LIMITS.depth_max },
    ai: ai,
    disclaimer: CM_DISCLAIMER,
    ai_disclaimer: CM_AI_DISCLAIMER,
    hidden_text: CM_HIDDEN_TEXT,
    api: {
      list: 'GET ?type=comments&asset_id={asset_id}&token={token}',
      add: 'POST {action:"comment_add", token, asset_id, parent_id?, author_type, author_name, body, ask_ai?}',
      ask_ai: 'POST {action:"comment_ai", token, asset_id, comment_id}',
      report: 'POST {action:"comment_report", token, id, reason?}',
      hide: 'POST {action:"comment_hide", token, id, hide:true|false}  (관리자)',
      del: 'POST {action:"comment_delete", token, id}  (관리자)',
      author_types: { human: '방문객 본인', ai_assistant: '방문객의 AI 비서(대리 작성)', dealbridge_ai: '서버 전용', admin: '서버 판정(관리자 토큰만)' }
    }
  };
}

/** 평면 목록 → 스레드 트리 (root_id/depth 기준, 최신 루트 먼저) */
function cmThreads_(list, isAdmin) {
  var byId = {};
  var i;
  for (i = 0; i < list.length; i++) byId[String(list[i].id)] = list[i];

  var roots = [];
  var children = {};
  for (i = 0; i < list.length; i++) {
    var c = list[i];
    var pid = String(c.parent_id || '');
    var isRoot = !pid || c.depth === 0 || !byId[pid];
    if (isRoot) { roots.push(c); continue; }
    if (!children[pid]) children[pid] = [];
    children[pid].push(c);
  }
  roots.sort(function (a, b) { return String(a.created_at) < String(b.created_at) ? 1 : -1; });
  if (roots.length > CM_LIMITS.threads_max) roots = roots.slice(0, CM_LIMITS.threads_max);

  function node(c, depth) {
    var o = cmPublic_(c, isAdmin);
    o.children = [];
    if (depth >= CM_LIMITS.depth_max) return o;
    var kids = (children[String(c.id)] || []).slice().sort(function (a, b) {
      return String(a.created_at) < String(b.created_at) ? -1 : 1;
    });
    for (var k = 0; k < kids.length; k++) o.children.push(node(kids[k], depth + 1));
    return o;
  }
  var out = [];
  for (i = 0; i < roots.length; i++) out.push(node(roots[i], 0));
  return out;
}

/* ───────────────────────────── POST ───────────────────────────── */

/**
 * POST action = comment_add | comment_reply(별칭) | comment_ai | comment_report | comment_hide | comment_delete
 * 반환은 out_() 로 감싼 ContentService 응답입니다(Code.gs 규칙과 동일).
 */
function commentsPost_(act, b, who) {
  var a = String(act || '');
  if (['comment_add', 'comment_reply', 'comment_ai', 'comment_report', 'comment_hide', 'comment_delete'].indexOf(a) < 0) return null;
  if (!who) return out_({ ok: false, error: 'unauthorized' });
  var role = String(who.role || '');

  if (a === 'comment_delete') {
    if (role !== 'admin') return out_({ ok: false, error: 'readonly', message: '삭제는 관리자만 가능합니다.' });
    return out_(cmDelete_(b, who));
  }
  if (a === 'comment_hide') {
    if (role !== 'admin') return out_({ ok: false, error: 'readonly', message: '숨김 처리는 관리자만 가능합니다.' });
    return out_(cmHide_(b, who));
  }
  if (a === 'comment_ai') return out_(cmAskAi_(b, who));
  if (a === 'comment_report') return out_(cmReport_(b, who));
  /* comment_reply 는 comment_add 의 별칭(외부 AI 비서가 쓰기 쉬운 이름) */
  return out_(cmAdd_(b, who));
}

/** 새 질문·답글 등록 */
function cmAdd_(b, who) {
  var role = String(who.role || '');
  var assetId = cmClean_(b.asset_id, 80);
  if (!assetId) return { ok: false, error: 'bad_asset', message: 'asset_id 가 필요합니다.' };
  var asset = cmAsset_(assetId, who);
  if (!asset) return { ok: false, error: 'not_found', message: '물건을 찾을 수 없거나 열람 권한이 없습니다.' };

  var clean = cmBody_(b.body);
  if (!clean.ok) return clean;
  var body = clean.body;
  if (body.length < CM_LIMITS.body_min) return { ok: false, error: 'empty_body', message: '내용을 2자 이상 입력하세요.' };
  if (String(b.body || '').length > CM_LIMITS.body_max) {
    return { ok: false, error: 'too_long', message: '본문은 ' + CM_LIMITS.body_max + '자까지 쓸 수 있습니다.' };
  }

  var authorType = String(b.author_type || 'human').trim() || 'human';
  if (authorType === 'dealbridge_ai') {
    return { ok: false, error: 'forbidden_type', message: 'dealbridge_ai 는 서버만 쓸 수 있습니다(comment_ai 사용).' };
  }
  if (authorType === 'admin' && role !== 'admin') authorType = 'human';          /* 관리자 사칭 차단 */
  if (CM_CLIENT_TYPES.indexOf(authorType) < 0 && authorType !== 'admin') authorType = 'human';

  var rawName = cmClean_(b.author_name, CM_LIMITS.name_max);
  if (authorType === 'ai_assistant' && !rawName) {
    return { ok: false, error: 'no_name', message: 'AI 비서는 표시 이름이 필요합니다(예: "김OO님 AI 비서").' };
  }
  var name = rawName || '익명';
  name = cmFilterWords_(cmMask_(name)).text;

  /* 스레드 연결 */
  var list = cmAll_();
  var parentId = cmClean_(b.parent_id, 60);
  var parent = null;
  if (parentId) {
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === parentId && String(list[i].asset_id) === assetId && list[i].status !== 'deleted') { parent = list[i]; break; }
    }
    if (!parent) return { ok: false, error: 'bad_parent', message: '답글을 달 원글을 찾을 수 없습니다.' };
  }
  var rootId = parent ? (String(parent.root_id || parent.id)) : '';
  var depth = parent ? Math.min(CM_LIMITS.depth_max, Number(parent.depth || 0) + 1) : 0;

  var guard = cmGuard_(who, assetId, body);
  if (guard) return guard;

  var lock = null;
  try { lock = LockService.getScriptLock(); lock.waitLock(20000); } catch (e0) { lock = null; }
  try {
    var sh = cmSheet_();
    var id = cmId_();
    var now = cmNow_();
    var askAi = (String(b.ask_ai) === 'true' || b.ask_ai === true);
    var modNote = [];
    if (clean.masked) modNote.push('개인정보 자동 마스킹');
    if (clean.words) modNote.push('금칙어 ' + clean.words + '건 마스킹');

    var row = [id, assetId, parentId || '', rootId, String(depth), authorType, name, body,
      now, now, 'visible', '0', '', modNote.join(' · '),
      askAi ? 'requested' : '', '', '', cmTokenHash_(who), String(b.source || 'web')];
    sh.appendRow(row);
    try { touch_(SpreadsheetApp.getActiveSpreadsheet()); } catch (e1) { /* noop */ }

    var saved = cmPublic_(cmRowObj_(row), role === 'admin');
    var res = { ok: true, id: id, comment: saved, created_at: now };
    if (modNote.length) res.moderation = modNote.join(' · ');

    if (askAi) {
      var target = { id: id, asset_id: assetId, parent_id: parentId || '', root_id: rootId, depth: depth, body: body, author_name: name };
      var ai = cmGenerate_(asset, target, list, who);
      if (ai && ai.ok) {
        res.ai = { ok: true, comment: ai.comment, provider: ai.provider || '' };
        cmMarkAi_(id, 'ok', ai.provider || '', '');
      } else {
        res.ai = { ok: false, code: (ai && ai.code) || 'ai_error', message: (ai && ai.message) || 'AI 답변을 만들지 못했습니다.', prompt: (ai && ai.prompt) || '' };
        cmMarkAi_(id, 'error', '', String(res.ai.message).slice(0, 280));
      }
    }
    return res;
  } finally {
    try { if (lock) lock.releaseLock(); } catch (e9) { /* noop */ }
  }
}

/** AI 답변 생성·저장 (dealbridge_ai 답글로) */
function cmAskAi_(b, who) {
  var assetId = cmClean_(b.asset_id, 80);
  var cid = cmClean_(b.comment_id || b.id, 60);
  if (!assetId || !cid) return { ok: false, error: 'bad_request', message: 'asset_id 와 comment_id 가 필요합니다.' };
  var asset = cmAsset_(assetId, who);
  if (!asset) return { ok: false, error: 'not_found', message: '물건을 찾을 수 없거나 열람 권한이 없습니다.' };

  var list = cmAll_();
  var target = null;
  for (var i = 0; i < list.length; i++) {
    if (String(list[i].id) === cid && String(list[i].asset_id) === assetId && list[i].status !== 'deleted') { target = list[i]; break; }
  }
  if (!target) return { ok: false, error: 'not_found', message: '질문을 찾을 수 없습니다.' };
  if (String(target.author_type) === 'dealbridge_ai') {
    return { ok: false, error: 'bad_target', message: 'AI 답변에는 AI 답변을 달 수 없습니다. 질문이나 사람의 답글에 요청하세요.' };
  }
  if (target.status === 'hidden') {
    return { ok: false, error: 'hidden_target', message: '가려진 글에는 AI 답변을 달 수 없습니다.' };
  }
  if (Number(target.depth || 0) >= CM_LIMITS.depth_max) {
    return { ok: false, error: 'too_deep', code: 'too_deep',
      message: '답글이 너무 깊어 AI 답변을 달 수 없습니다. 질문(원글)에서 요청해 주세요.' };
  }

  var ai = cmGenerate_(asset, target, list, who);
  if (!ai || !ai.ok) {
    cmMarkAi_(String(target.id), 'error', '', String((ai && ai.message) || 'AI 답변을 만들지 못했습니다.').slice(0, 280));
    return { ok: false, error: (ai && ai.code) || 'ai_error', code: (ai && ai.code) || 'ai_error',
      message: (ai && ai.message) || 'AI 답변을 만들지 못했습니다.', prompt: (ai && ai.prompt) || '' };
  }
  cmMarkAi_(String(target.id), 'ok', ai.provider || '', '');
  return { ok: true, comment: ai.comment, provider: ai.provider || '' };
}

/** 신고 — 같은 사람(토큰)은 한 글에 한 번만. 3건 누적 시 자동 가림 */
function cmReport_(b, who) {
  var id = cmClean_(b.id || b.comment_id, 60);
  if (!id) return { ok: false, error: 'no_id' };
  var hash = cmTokenHash_(who);
  var reason = cmClean_(b.reason, 60);

  var lock = null;
  try { lock = LockService.getScriptLock(); lock.waitLock(20000); } catch (e0) { lock = null; }
  try {
    var sh = cmSheet_();
    var at = rowsAt_(sh, CM_FIELDS);
    var iR = CM_FIELDS.indexOf('reporters') + 1;
    var nR = CM_FIELDS.indexOf('reports') + 1;
    var sR = CM_FIELDS.indexOf('status') + 1;
    var mR = CM_FIELDS.indexOf('mod_note') + 1;
    var uR = CM_FIELDS.indexOf('updated_at') + 1;

    for (var i = 0; i < at.length; i++) {
      if (String(at[i].values[0]).trim() !== id) continue;
      var o = cmRowObj_(at[i].values);
      if (o.status === 'deleted') return { ok: false, error: 'not_found' };
      var reporters = String(o.reporters || '');
      var listH = reporters ? reporters.split(',') : [];
      if (hash && listH.indexOf(hash) >= 0) {
        return { ok: false, error: 'already_reported', message: '이미 신고한 글입니다.', reports: o.reports, status: o.status };
      }
      if (hash && listH.length < CM_LIMITS.report_max) listH.push(hash);
      var reports = o.reports + 1;
      var status = o.status;
      var note = o.mod_note || '';
      if (status === 'visible' && reports >= CM_LIMITS.report_hide) {
        status = 'hidden';
        note = (note ? note + ' · ' : '') + '신고 ' + reports + '건 누적 자동 가림';
      }
      sh.getRange(at[i].row, iR).setValue(listH.join(','));
      sh.getRange(at[i].row, nR).setValue(String(reports));
      sh.getRange(at[i].row, sR).setValue(status);
      sh.getRange(at[i].row, mR).setValue(note);
      sh.getRange(at[i].row, uR).setValue(cmNow_());
      if (reason) logRow_(who, 'comment_report', id + ' · ' + reason, '');
      return { ok: true, id: id, reports: reports, status: status, hidden: status === 'hidden', threshold: CM_LIMITS.report_hide };
    }
    return { ok: false, error: 'not_found' };
  } finally {
    try { if (lock) lock.releaseLock(); } catch (e9) { /* noop */ }
  }
}

/** 관리자 숨김/숨김해제 */
function cmHide_(b, who) {
  var id = cmClean_(b.id || b.comment_id, 60);
  if (!id) return { ok: false, error: 'no_id' };
  var hide = !(String(b.hide) === 'false' || b.hide === false);
  var lock = null;
  try { lock = LockService.getScriptLock(); lock.waitLock(20000); } catch (e0) { lock = null; }
  try {
    var sh = cmSheet_();
    var at = rowsAt_(sh, CM_FIELDS);
    var sR = CM_FIELDS.indexOf('status') + 1;
    var mR = CM_FIELDS.indexOf('mod_note') + 1;
    var uR = CM_FIELDS.indexOf('updated_at') + 1;
    for (var i = 0; i < at.length; i++) {
      if (String(at[i].values[0]).trim() !== id) continue;
      var o = cmRowObj_(at[i].values);
      if (o.status === 'deleted') return { ok: false, error: 'not_found' };
      sh.getRange(at[i].row, sR).setValue(hide ? 'hidden' : 'visible');
      sh.getRange(at[i].row, mR).setValue(hide ? '관리자 숨김' : '관리자 숨김 해제');
      sh.getRange(at[i].row, uR).setValue(cmNow_());
      logRow_(who, hide ? 'comment_hide' : 'comment_unhide', id, '');
      return { ok: true, id: id, status: hide ? 'hidden' : 'visible', hidden: hide };
    }
    return { ok: false, error: 'not_found' };
  } finally {
    try { if (lock) lock.releaseLock(); } catch (e9) { /* noop */ }
  }
}

/** 관리자 삭제 — 행은 감사 기록으로 남기고 status='deleted' (자식 답글도 함께) */
function cmDelete_(b, who) {
  var id = cmClean_(b.id || b.comment_id, 60);
  if (!id) return { ok: false, error: 'no_id' };
  var lock = null;
  try { lock = LockService.getScriptLock(); lock.waitLock(20000); } catch (e0) { lock = null; }
  try {
    var sh = cmSheet_();
    var at = rowsAt_(sh, CM_FIELDS);
    var pidCol = CM_FIELDS.indexOf('parent_id');
    var sR = CM_FIELDS.indexOf('status') + 1;
    var uR = CM_FIELDS.indexOf('updated_at') + 1;

    /* 삭제 대상 + 자손 수집 */
    var doomed = {};
    doomed[id] = true;
    var changed = true;
    while (changed) {
      changed = false;
      for (var i = 0; i < at.length; i++) {
        var cid = String(at[i].values[0]).trim();
        var pid = String(at[i].values[pidCol] || '').trim();
        if (!doomed[cid] && pid && doomed[pid]) { doomed[cid] = true; changed = true; }
      }
    }
    var n = 0;
    for (var k = 0; k < at.length; k++) {
      var cid2 = String(at[k].values[0]).trim();
      if (!doomed[cid2]) continue;
      sh.getRange(at[k].row, sR).setValue('deleted');
      sh.getRange(at[k].row, uR).setValue(cmNow_());
      n++;
    }
    if (!n) return { ok: false, error: 'not_found' };
    logRow_(who, 'comment_delete', 'comment ' + id + ' (+' + (n - 1) + ')', '');
    return { ok: true, deleted: n, id: id };
  } finally {
    try { if (lock) lock.releaseLock(); } catch (e9) { /* noop */ }
  }
}

/** 질문 행의 AI 상태 메모 */
function cmMarkAi_(questionId, status, provider, note) {
  try {
    var sh = cmSheet_();
    var at = rowsAt_(sh, CM_FIELDS);
    for (var i = 0; i < at.length; i++) {
      if (String(at[i].values[0]).trim() !== String(questionId)) continue;
      sh.getRange(at[i].row, CM_FIELDS.indexOf('ai_status') + 1).setValue(status || '');
      sh.getRange(at[i].row, CM_FIELDS.indexOf('ai_provider') + 1).setValue(provider || '');
      sh.getRange(at[i].row, CM_FIELDS.indexOf('ai_note') + 1).setValue(note || '');
      sh.getRange(at[i].row, CM_FIELDS.indexOf('updated_at') + 1).setValue(cmNow_());
      return true;
    }
  } catch (e) { /* noop */ }
  return false;
}

/* ───────────────────────────── AI 답변 ───────────────────────────── */

/**
 * 질문 + 물건 스펙 + 스레드 맥락 → 프롬프트. AiProxy.gs 의 aiCommentAnswer_ 로 보냅니다.
 * 확정 매수 권유·수익 보장·대출 한도/금리 보장 표현 금지 규칙을 프롬프트에 명시합니다.
 */
function cmBuildPrompt_(asset, c, list) {
  var L = [];
  L.push('아래 공개 물건에 달린 방문객 질문에 대해, 상업용 부동산 투자·대출 관점의 1차 답변을 작성해 주세요.');
  L.push('');
  L.push('[물건 공개 정보]');
  var brief = cmAssetBrief_(asset);
  for (var i = 0; i < brief.length; i++) L.push(brief[i]);
  L.push('');
  L.push('[질문] ' + String(c.body || ''));
  if (c.author_name) L.push('(작성자 표시: ' + String(c.author_name) + ')');

  /* 같은 스레드의 앞선 대화 3~4개 — 토론 맥락 유지 */
  var rootId = String(c.root_id || c.id);
  var prior = list.filter(function (x) {
    return String(x.asset_id) === String(c.asset_id) && x.status !== 'deleted' && String(x.id) !== String(c.id) &&
      (String(x.id) === rootId || String(x.root_id) === rootId);
  }).sort(function (a, b) { return String(a.created_at) < String(b.created_at) ? -1 : 1; });
  if (prior.length) {
    L.push('');
    L.push('[같은 스레드의 앞선 대화]');
    var start = Math.max(0, prior.length - 4);
    for (var k = start; k < prior.length; k++) {
      var who = prior[k].author_type === 'admin' ? '관리자'
        : (prior[k].author_type === 'dealbridge_ai' ? '딜브릿지 AI'
        : (prior[k].author_type === 'ai_assistant' ? '방문객의 AI 비서' : (prior[k].author_name || '방문객')));
      L.push('- ' + who + ': ' + String(prior[k].body || '').replace(/\n/g, ' ').slice(0, 200));
    }
  }
  L.push('');
  L.push('[작성 규칙]');
  L.push('1. 위 물건 공개 정보에서 확인되는 사실과 추정(가정)을 구분해 표시합니다.');
  L.push('2. 투자 포인트 3개 이내, 대출·금융 관점(LTV·금리·만기·상환구조)과 리스크 2~3개, 추가 확인 서류를 제시합니다.');
  L.push('3. 400~800자, 마크다운 소제목과 목록을 쓰고 표는 3행 이내로 짧게 씁니다.');
  L.push('4. 금지: "반드시 매수", "무조건 수익", "확실한 수익률", 대출 한도·금리·승인 보장 등 확정적 권유·보장 표현.');
  L.push('5. 공개되지 않은 정보는 안다고 말하지 않고, 필요한 서류·확인 절차를 안내합니다.');
  L.push('6. 마지막 줄에 "※ 참고용 의견이며 정확성·투자 결과를 보장하지 않고, 투자 판단의 책임은 본인에게 있습니다." 를 넣습니다.');
  return L.join('\n');
}

/** AI 답변 생성 → dealbridge_ai 답글로 저장 */
function cmGenerate_(asset, target, list, who) {
  var prompt = cmBuildPrompt_(asset, target, list);
  var ai = null;
  if (typeof aiCommentAnswer_ === 'function') {
    ai = aiCommentAnswer_({ prompt: prompt, provider: 'auto', asset_id: String(asset && asset.id || '') }, who);
  } else {
    ai = { ok: false, code: 'no_proxy', message: 'AiProxy.gs 의 aiCommentAnswer_ 가 없습니다(서버 버전 확인).', prompt: prompt };
  }
  if (!ai || !ai.ok) {
    if (ai) ai.prompt = prompt;
    return ai || { ok: false, code: 'ai_error', message: 'AI 답변을 만들지 못했습니다.', prompt: prompt };
  }
  var text = cmClean_(ai.text, 6000);
  if (!text) return { ok: false, code: 'empty_answer', message: 'AI가 빈 답변을 보냈습니다. 다시 시도하세요.', prompt: prompt };

  var sh = cmSheet_();
  var id = cmId_();
  var now = cmNow_();
  var parentId = String(target.id);
  var rootId = String(target.root_id || target.id);
  var depth = Math.min(CM_LIMITS.depth_max, Number(target.depth || 0) + 1);
  var row = [id, String(target.asset_id), parentId, rootId, String(depth), 'dealbridge_ai', CMOS_AI_NAME, text,
    now, now, 'visible', '0', '', '', 'ok', String(ai.provider || ''), '', '', 'ai'];
  sh.appendRow(row);
  return { ok: true, provider: ai.provider || '', comment: cmPublic_(cmRowObj_(row), false) };
}

/* AI 답변 가능 여부 — 프런트가 안내·폴백을 미리 그릴 수 있게 */
function aiCommentStatus_(who) {
  var provider = (typeof aiPickProvider_ === 'function') ? aiPickProvider_('auto') : '';
  var lim = (typeof aiCommentLimit_ === 'function') ? aiCommentLimit_(String((who && who.role) || '')) : 0;
  return {
    available: !!provider && lim > 0,
    provider: provider || '',
    reason: provider ? (lim > 0 ? '' : 'no_quota') : 'no_api_key',
    message: provider ? (lim > 0 ? '' : '이 역할은 AI 답변 호출이 허용되지 않습니다.')
                      : '서버에 AI 키가 등록되어 있지 않아 AI 답변을 만들 수 없습니다. 질문은 정상 등록되며, 아래 안내에 따라 프롬프트를 복사해 외부 AI로 물어볼 수 있습니다.',
    limits: { per_day: lim }
  };
}
