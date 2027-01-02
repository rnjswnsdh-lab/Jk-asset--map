/* ═══════════════════════════════════════════════════════════════════════════
   딜브릿지 (DealBridge) — Public.gs   (2026-12-03, 서버 v23)
   ---------------------------------------------------------------------------
   목적
     ① 비로그인(무토큰) 공개 조회 — 홈 아티클·공지·물건 지도
     ② 4단계 회원 등급 — 관리자 / 지정회원(CM팀·물류TFT·일반) / 멤버쉽 / 일반고객
        · 리멤버 명함 등록 → NAI 주소록 매칭 → 관리자 승인 → 지정회원
        · 매칭 없음 → 멤버쉽 (자동 승인)
        · 제이케이딜브릿지 명함 등록 → 일반고객
   ---------------------------------------------------------------------------
   라우팅 (Code.gs doGet 맨 앞 한 줄)
     if (String((e&&e.parameter||{}).type||'').indexOf('public_') === 0 && typeof publicGet_ === 'function')
       return publicGet_(String((e&&e.parameter||{}).type||''), (e&&e.parameter)||{});
   엔드포인트 (전부 GET, 비로그인 호출 가능)
     ?type=public_articles          공개 아티클 (비공개·회의록 태그 제외)
     ?type=public_notices           공개 공지
     ?type=public_assets            물건 지도 — 공개 필드만(연락처·메모·IM 원문 제외)
     ?type=public_member_apply      리멤버 명함 등록 신청 (무토큰)
     ?type=public_member_status     본인 등급 조회 (&token=세션토큰)
     ?type=public_member_list       관리자 — 회원 명단 (&token=관리자토큰)
     ?type=public_member_decide     관리자 — 승인·반려·등급/팀 지정
   ═══════════════════════════════════════════════════════════════════════════ */

var MEM_SHEET = 'members';
var MEM_FIELDS = ['id', 'email', 'name', 'company', 'dept', 'title', 'phone', 'card',
  'grade', 'team', 'status', 'applied_at', 'token', 'decided_at', 'decided_by', 'note'];

/* 공개 물건 필드 — 담당자·메모·테넌트·만기·IM 원문 링크는 내보내지 않습니다. */
var PUBLIC_ASSET_FIELDS = ['id', 'sector', 'sub_type', 'name', 'address', 'region', 'lat', 'lng',
  'coord_precision', 'owner_amc', 'scale_info', 'price_info', 'status', 'status_group', 'updated_at'];

var PUBLIC_POST_LIMIT = 400;      // 최근 400건
var PUBLIC_ASSET_LIMIT = 35000;  /* 2027-01-02 v32 — 상업·산업·토지 법원경매 4,644행 추가 반영(총 25,715행)으로 25,000 → 35,000 */

/* ───────────────────────── 공통 ───────────────────────── */

function pubOut_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function pubNow_() { return new Date().toISOString(); }
function pubLog_(o) {
  try { if (typeof logEvent_ === 'function') logEvent_('public', o); } catch (e) { /* noop */ }
}

function publicGet_(type, p) {
  try {
    if (type === 'public_articles') return pubOut_(pubArticles_());
    if (type === 'public_notices') return pubOut_(pubNotices_());
    if (type === 'public_assets') return pubOut_(pubAssets_());
    if (type === 'public_member_apply') return pubOut_(memApply_(p));
    if (type === 'public_member_status') return pubOut_(memStatus_(p));
    if (type === 'public_member_list') return pubOut_(memList_(p));
    if (type === 'public_member_decide') return pubOut_(memDecide_(p));
    if (type === 'public_health') return pubOut_({ ok: true, server: 'dealbridge-v23-public', at: pubNow_() });
    return pubOut_({ ok: false, error: 'unknown_type', type: type });
  } catch (err) {
    return pubOut_({ ok: false, error: 'public_error', message: String((err && err.message) || err) });
  }
}

/* 시트 → 객체 배열 (헤더 이름 기준) */
function pubSheetObjects_(name) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(name);
  if (!sh) return [];
  var w = sh.getLastColumn();
  if (!w) return [];
  var head = sh.getRange(1, 1, 1, w).getValues()[0].map(function (h) { return String(h == null ? '' : h).trim(); });
  if (sh.getLastRow() < 2) return [];
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, w).getValues();
  return vals.map(function (r) {
    var o = {};
    head.forEach(function (h, i) { if (h) o[h] = r[i]; });
    return o;
  });
}

/* ───────────────────────── ① 공개 글 ───────────────────────── */

function pubPosts_(sheetName, fields) {
  var rows = pubSheetObjects_(sheetName);
  var out = [];
  rows.forEach(function (o) {
    var status = String(o.status || '').trim();
    var tags = String(o.tags || '') + ' ' + String(o.category || '');
    var title = String(o.title || '').trim();
    if (!title) return;
    if (status === '비공개') return;                       // 비공개 글 제외
    if (/팀장회의|월요회의|회의록/.test(tags)) return;      // 회의록 제외
    var r = {};
    fields.forEach(function (f) { r[f] = (o[f] === undefined || o[f] === null) ? '' : o[f]; });
    out.push(r);
  });
  out.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
  return out.slice(0, PUBLIC_POST_LIMIT);
}

function pubArticles_() {
  var items = pubPosts_('articles', ['id', 'date', 'title', 'summary', 'body', 'tags', 'source', 'status']);
  return { ok: true, role: 'public', grade: '일반고객', updated_at: pubNow_(), count: items.length, items: items };
}

function pubNotices_() {
  var items = pubPosts_('notices', ['id', 'date', 'title', 'body', 'category', 'pinned', 'status']);
  return { ok: true, role: 'public', grade: '일반고객', updated_at: pubNow_(), count: items.length, items: items };
}

/* ───────────────────────── ② 공개 물건 지도 ───────────────────────── */

function pubAssets_() {
  var rows = pubSheetObjects_(SHEET_NAME || 'assets');
  var out = [];
  for (var i = 0; i < rows.length && out.length < PUBLIC_ASSET_LIMIT; i++) {
    var o = rows[i];
    if (!String(o.id || '').trim()) continue;
    var r = {};
    PUBLIC_ASSET_FIELDS.forEach(function (f) { r[f] = (o[f] === undefined || o[f] === null) ? '' : o[f]; });
    out.push(r);
  }
  return { ok: true, role: 'public', grade: '일반고객', updated_at: pubNow_(), count: out.length, assets: out };
}

/* ───────────────────────── ③ 4단계 회원 ───────────────────────── */

function memSheet_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(MEM_SHEET);
  if (!sh) {
    sh = ss.insertSheet(MEM_SHEET);
    sh.appendRow(MEM_FIELDS);
    sh.setFrozenRows(1);
  } else if (sh.getLastRow() === 0) {
    sh.appendRow(MEM_FIELDS);
  }
  return sh;
}

function memRows_() {
  var rows = pubSheetObjects_(MEM_SHEET);
  return rows.map(function (r, i) { r._row = i + 2; return r; });
}

function memDigits_(s) { return String(s == null ? '' : s).replace(/[^0-9]/g, ''); }
function memKey_(s) { return String(s == null ? '' : s).trim().toLowerCase(); }

/* NAI 주소록(사내 직원) 대조 — 시트 이름이 여러 가지일 수 있어 있는 것을 씁니다. */
function memNaiMatch_(name, phone, email) {
  var names = ['admin_directory', 'nai_directory', 'directory', 'staff', 'nai_staff', 'employees'];
  var n = memKey_(name), ph = memDigits_(phone), em = memKey_(email);
  for (var s = 0; s < names.length; s++) {
    var rows = pubSheetObjects_(names[s]);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var rn = memKey_(r.name || r['이름'] || r['성명']);
      var rp = memDigits_(r.phone || r.mobile || r['휴대폰'] || r['전화'] || r['연락처']);
      var re = memKey_(r.email || r['이메일'] || r['메일']);
      if (!rn) continue;
      if (n && rn === n && ((ph && rp && ph === rp) || (em && re && em === re))) return true;
      if (em && re && em === re) return true;
    }
  }
  return false;
}

/* 리멤버 명함 등록 신청 — 무토큰. 같은 사람(이메일/전화)은 갱신합니다. */
function memApply_(p) {
  var name = String(p.name || '').trim();
  var company = String(p.company || '').trim();
  var phone = String(p.phone || '').trim();
  var email = String(p.email || '').trim();
  var dept = String(p.dept || '').trim();
  var title = String(p.title || '').trim();
  var card = String(p.card || 'remember').trim();       // remember | nai | jk
  if (!name) return { ok: false, error: 'name_required' };

  var sh = memSheet_();
  var rows = memRows_();
  var ph = memDigits_(phone), em = memKey_(email);
  var found = null;
  rows.forEach(function (r) {
    var hit = (em && memKey_(r.email) === em) || (ph && memDigits_(r.phone) === ph);
    if (hit && !found) found = r;
  });

  var isNai = (card === 'nai') || memNaiMatch_(name, phone, email);
  var grade = isNai ? '지정회원' : (card === 'jk' ? '일반고객' : '멤버쉽');
  var status = isNai ? '대기' : '승인';                  // NAI는 관리자 승인 후 지정회원 확정
  var note = isNai ? 'NAI 주소록 매칭 — 관리자 승인 대기' : '';

  if (found) {
    var rec = found;
    rec.name = name; rec.company = company; rec.phone = phone; rec.email = email;
    rec.dept = dept; rec.title = title; rec.card = card;
    if (String(rec.status || '') !== '승인' || String(rec.grade || '') !== '지정회원') {
      rec.grade = grade;
      if (String(rec.status || '') !== '승인') rec.status = status;
      rec.note = note || rec.note;
    }
    if (p.token) rec.token = String(p.token);
    var obj = {};
    MEM_FIELDS.forEach(function (f) { obj[f] = rec[f] === undefined ? '' : rec[f]; });
    sh.getRange(rec._row, 1, 1, MEM_FIELDS.length).setValues([MEM_FIELDS.map(function (f) { return obj[f]; })]);
    return { ok: true, mode: 'update', id: obj.id, grade: obj.grade, team: obj.team, status: obj.status };
  }

  var id = 'mem-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  var row = {
    id: id, email: email, name: name, company: company, dept: dept, title: title, phone: phone,
    card: card, grade: grade, team: '', status: status, applied_at: pubNow_(),
    token: p.token ? String(p.token) : '', decided_at: '', decided_by: '', note: note
  };
  sh.appendRow(MEM_FIELDS.map(function (f) { return row[f] === undefined ? '' : row[f]; }));
  return { ok: true, mode: 'create', id: id, grade: grade, team: '', status: status };
}

/* 본인 등급 조회 — 세션 토큰 또는 이메일·전화 */
function memStatus_(p) {
  var rows = memRows_();
  var ph = memDigits_(p.phone || ''), em = memKey_(p.email || '');
  var tok = String(p.token || '');
  var hit = null;
  rows.forEach(function (r) {
    if (hit) return;
    if (tok && String(r.token || '') === tok) hit = r;
    else if (em && memKey_(r.email) === em) hit = r;
    else if (ph && memDigits_(r.phone) === ph) hit = r;
  });
  if (!hit) return { ok: true, found: false, grade: '일반고객', status: '미등록' };
  return {
    ok: true, found: true, id: hit.id, name: hit.name, grade: hit.grade || '멤버쉽',
    team: hit.team || '', status: hit.status || '대기', note: hit.note || '', applied_at: hit.applied_at || ''
  };
}

/* 관리자 확인 — whoami_ 로 토큰 해석 */
function memAdmin_(p) {
  try {
    if (typeof whoami_ !== 'function') return null;
    var who = whoami_(p.token);
    if (who && who.role === 'admin') return who;
  } catch (e) { /* noop */ }
  return null;
}

function memList_(p) {
  var who = memAdmin_(p);
  if (!who) return { ok: false, error: 'unauthorized' };
  var rows = memRows_().map(function (r) {
    return {
      id: r.id, email: r.email, name: r.name, company: r.company, dept: r.dept, title: r.title,
      phone: r.phone, card: r.card, grade: r.grade, team: r.team, status: r.status,
      applied_at: r.applied_at, decided_at: r.decided_at, decided_by: r.decided_by, note: r.note
    };
  });
  rows.sort(function (a, b) {
    var sa = String(a.status || '') === '대기' ? 0 : 1, sb = String(b.status || '') === '대기' ? 0 : 1;
    if (sa !== sb) return sa - sb;
    return String(b.applied_at || '').localeCompare(String(a.applied_at || ''));
  });
  return { ok: true, role: 'admin', updated_at: pubNow_(), count: rows.length, items: rows,
    grades: ['지정회원', '멤버쉽', '일반고객'], teams: ['CM팀', '물류TFT', '일반'], statuses: ['대기', '승인', '반려'] };
}

function memDecide_(p) {
  var who = memAdmin_(p);
  if (!who) return { ok: false, error: 'unauthorized' };
  var id = String(p.id || '');
  if (!id) return { ok: false, error: 'id_required' };
  var sh = memSheet_();
  var rows = memRows_();
  var hit = null;
  rows.forEach(function (r) { if (String(r.id) === id) hit = r; });
  if (!hit) return { ok: false, error: 'not_found' };

  var status = String(p.status || hit.status || '대기');
  var grade = String(p.grade || hit.grade || '멤버쉽');
  var team = String(p.team || hit.team || '');
  if (status === '승인' && grade === '지정회원' && !team) team = '일반';

  hit.status = status; hit.grade = grade; hit.team = team;
  hit.decided_at = pubNow_();
  hit.decided_by = String((who && (who.name || who.company)) || 'admin');
  if (p.note !== undefined) hit.note = String(p.note);

  var obj = {};
  MEM_FIELDS.forEach(function (f) { obj[f] = hit[f] === undefined ? '' : hit[f]; });
  sh.getRange(hit._row, 1, 1, MEM_FIELDS.length).setValues([MEM_FIELDS.map(function (f) { return obj[f]; })]);
  return { ok: true, id: id, grade: grade, team: team, status: status };
}
