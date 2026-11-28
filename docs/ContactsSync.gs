/* =====================================================================
   ContactsSync.gs — 구글 주소록 → 명함첩 시트 자동 동기화 (2026-11-29)
   ---------------------------------------------------------------------
   무엇을 하나
     · 구글 주소록(구글 연락처)에 새로 들어온 명함을 읽어, 웹앱이 외부 방문자
       명함 인증에 대조하는 비공개 시트(remember_contacts)에 자동으로 덧붙입니다.
     · 이미 있는 사람(전화번호·이메일·이름+회사)은 건너뜁니다. 기존 행은 고치지 않습니다.
     · 구글 주소록 쪽에서 명함을 저장하는 앱(리멤버 등)의 "구글 주소록 자동저장"이
       켜져 있으면, 명함을 교환한 사람이 자동으로 인증 대상이 됩니다.

   연결 (Code.gs 의 doPost 안 — log_event 블록 다음, `if (role !== 'admin')` 앞)
     if (act === 'contacts_sync') return contactsSyncAction_(who);

   실행
     1) contactsDiagnose()           — 저장 없이 "지금 실행하면 몇 건 들어오는지"만 확인
     2) syncGoogleContactsToSheet()  — 실제 반영 (관리자 수동 실행도 같은 함수)
     3) installContactsSyncTrigger() — 매일 1회 자동 실행 등록 (1회만)

   ※ 고급 서비스 People API 가 필요합니다. 편집기 좌측 [서비스 +] → People API.
   ※ 읽기 전용입니다. 구글 주소록에는 아무것도 쓰지 않습니다.
   ===================================================================== */

/* ── 설정 ─────────────────────────────────────────────────────────────
   대부분의 경우 아래 값만 바꾸면 됩니다. */
var CS_CFG = {
  /* 어느 시트에 넣을지 — 비우면 Code.gs 의 REM_SHEET(remember_contacts) */
  target: '',

  /* 읽을 곳 — 구글 주소록의 두 갈래
     · connections  : '내 연락처'(myContacts). 리멤버가 저장하는 기본 위치
     · otherContacts: '기타 연락처'(자동 저장). 메일을 주고받은 주소가 쌓이는 곳
       ↳ 리멤버 명함이 '기타 연락처'로 들어가는 계정이면 true 로 바꾸세요.
         (contactsDiagnose() 가 양쪽 건수를 보여 줍니다) */
  includeConnections: true,
  includeOtherContacts: false,

  /* 누구를 넣을지 — 그룹(라벨) 필터
     · groupFilter: ['리멤버'] 처럼 그룹 이름을 직접 지정 (비우면 자동)
     · autoGroupDetect: 비어 있을 때 이름에 '리멤버/remember/명함'이 든 그룹을 자동 사용.
       그런 그룹이 하나도 없으면 아래 명함성 조건만으로 전체를 봅니다.
     · 명시한 그룹 이름이 실제로 없으면 0건으로 멈춥니다(엉뚱한 전체 유입 방지).
       contactsDiagnose() 로 실제 그룹 이름을 먼저 확인하세요. */
  groupFilter: [],
  autoGroupDetect: true,
  groupNamePattern: /리멤버|remember|명함/i,

  /* 명함성 조건 — 개인 주소록(가족·친구)이 인증 대상이 되지 않게 하는 안전장치 */
  requireCompany: true,
  requirePhone: true,

  /* 1회 실행에서 새로 넣을 최대 건수 — 넘으면 다음 실행에서 이어서 처리합니다 */
  maxPerRun: 500,
  pageSize: 1000,

  /* memo 칸에 '자동 동기화 날짜'를 남겨 나중에 구분·정리할 수 있게 합니다 */
  markSynced: true,

  /* 트리거 시각 — 설치는 installContactsSyncTrigger() 1회 */
  triggerHandler: 'syncGoogleContactsToSheet',
  triggerHour: 4,
  triggerMinute: 10
};

/* 구글 주소록에서 가져올 항목 (People API personFields)
   ※ '기타 연락처'(otherContacts)는 읽을 수 있는 항목이 제한돼 있어 아래 축소 마스크를 씁니다.
     (회사·직함·주소·그룹 정보가 없습니다) */
var CS_PERSON_FIELDS = 'names,organizations,phoneNumbers,emailAddresses,addresses,biographies,memberships,metadata';
var CS_PERSON_FIELDS_OTHER = 'names,phoneNumbers,emailAddresses,metadata';

/* 설정이 없을 때 쓰는 기본 컬럼 순서 (Code.gs REM_FIELDS 와 동일) */
var CS_FALLBACK_FIELDS = ['name', 'company', 'dept', 'title', 'email', 'office_phone', 'fax',
  'mobile', 'address', 'registered', 'book', 'group', 'memo'];

/* ── 대상 시트 ──────────────────────────────────────────────────────── */
function csTarget_() {
  var name = String(CS_CFG.target || '').trim();
  if (!name) name = (typeof REM_SHEET === 'string' && REM_SHEET) ? REM_SHEET : 'remember_contacts';
  var fields = (typeof REM_FIELDS !== 'undefined' && REM_FIELDS && REM_FIELDS.length)
    ? REM_FIELDS : CS_FALLBACK_FIELDS;
  return { name: name, fields: fields };
}

function csSheet_(name, fields) {
  if (typeof sheet_ === 'function') return sheet_(name, fields);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, fields.length).setValues([fields]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function csRows_(sh, fields) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, fields.length).getValues();
}

function csFlush_(sh, fields, rows) {
  if (!rows.length) return 0;
  var start = sh.getLastRow() + 1;
  sh.getRange(start, 1, rows.length, fields.length).setNumberFormat('@');
  sh.getRange(start, 1, rows.length, fields.length).setValues(rows);
  return rows.length;
}

function csToRow_(fields, rec) {
  var out = [];
  for (var i = 0; i < fields.length; i++) {
    var v = rec[fields[i]];
    out.push((v === undefined || v === null) ? '' : String(v));
  }
  return out;
}

/* ── 정규화 (Code.gs 규칙이 있으면 그대로 사용) ─────────────────────── */
function csNormName_(s) {
  if (typeof normName_ === 'function') return normName_(s);
  return String(s || '').replace(/[\s·.\-_()]/g, '').toLowerCase();
}
function csNormCompany_(s) {
  if (typeof normCompany_ === 'function') return normCompany_(s);
  return String(s || '').replace(/\(주\)|㈜|주식회사|\(유\)|유한회사/gi, '')
    .replace(/inc\.?|co\.?|corp\.?|ltd\.?|llc\.?/gi, '').replace(/[\s·.,\-_]/g, '').toLowerCase();
}
function csNormPhone_(s) {
  if (typeof normPhone_ === 'function') return normPhone_(s);
  var d = String(s || '').replace(/[^0-9]/g, '');
  if (d.length > 11 && d.indexOf('82') === 0) d = '0' + d.slice(2);
  return d;
}

/* ── 중복 판정 색인 ───────────────────────────────────────────────────
   기준: 전화번호(숫자만) · 이메일(소문자) · 이름+회사명 */
function csIndex_(rows, fields) {
  var iName = fields.indexOf('name'), iCo = fields.indexOf('company'), iMail = fields.indexOf('email');
  var iPhoneO = fields.indexOf('office_phone'), iPhoneM = fields.indexOf('mobile'), iPhoneF = fields.indexOf('fax');
  var idx = { phones: {}, emails: {}, nameco: {}, n: rows.length };

  function addPhone(v) {
    var p = csNormPhone_(v);
    if (p && p.length >= 7) idx.phones[p] = 1;
  }
  for (var r = 0; r < rows.length; r++) {
    var row = rows[r];
    addPhone(iPhoneO >= 0 ? row[iPhoneO] : '');
    addPhone(iPhoneM >= 0 ? row[iPhoneM] : '');
    addPhone(iPhoneF >= 0 ? row[iPhoneF] : '');
    var m = String(iMail >= 0 ? row[iMail] : '').toLowerCase().trim();
    if (m && m.indexOf('@') > 0) idx.emails[m] = 1;
    var nc = csNameCoKey_(iName >= 0 ? row[iName] : '', iCo >= 0 ? row[iCo] : '');
    if (nc) idx.nameco[nc] = 1;
  }
  return idx;
}

function csNameCoKey_(name, company) {
  var n = csNormName_(name), c = csNormCompany_(company);
  if (!n || !c) return '';
  return n + '|' + c;
}

/* ── 구글 주소록 읽기 ──────────────────────────────────────────────── */
function csPeople_() {
  if (typeof People === 'undefined' || !People || !People.People) {
    throw new Error('People API 고급 서비스가 꺼져 있습니다. 편집기 좌측 [서비스 +] → People API → 추가 후 다시 실행하세요.');
  }
  return People.People;
}

/**
 * 한 갈래(connections|otherContacts)를 읽습니다.
 * @param syncToken 있으면 증분(1회 응답), 없으면 전체(페이지 반복)
 * @return { items, nextSyncToken, incremental, pages, incomplete }
 */
function csFetch_(source, cfg, syncToken) {
  var api = csPeople_();
  var items = [], nextSyncToken = '', pageToken = '', pages = 0;
  var incremental = !!syncToken;

  do {
    var req = { pageSize: cfg.pageSize, requestSyncToken: true };
    if (source === 'otherContacts') req.readMask = CS_PERSON_FIELDS_OTHER;
    else req.personFields = CS_PERSON_FIELDS;
    if (incremental) req.syncToken = syncToken;
    if (pageToken) req.pageToken = pageToken;

    var resp = (source === 'otherContacts')
      ? api.OtherContacts.list(req)
      : api.Connections.list('people/me', req);

    var list = (source === 'otherContacts') ? (resp.otherContacts || []) : (resp.connections || []);
    for (var i = 0; i < list.length; i++) items.push(list[i]);
    if (resp.nextSyncToken) nextSyncToken = resp.nextSyncToken;
    pageToken = resp.nextPageToken || '';
    pages++;

    /* 증분 응답은 한 번에 끝납니다. 페이지가 더 남았다면 불완전하므로 전체로 다시 읽습니다. */
    if (incremental) break;
    if (pages > 40) break;
  } while (pageToken);

  return {
    items: items,
    nextSyncToken: nextSyncToken,
    incremental: incremental,
    pages: pages,
    incomplete: !!pageToken
  };
}

/** 증분 → 실패하거나 오래됐으면 전체로 다시 읽기
   ※ People API 동기화 토큰은 **전체 동기화 후 7일**이 지나면 만료됩니다.
     그래서 하루 1회 실행이라도 6일이 지나면 미리 전체를 한 번 읽어 둡니다. */
function csFetchSafe_(source, cfg, props) {
  var key = 'cs.syncToken.' + source;
  var fullKey = 'cs.fullAt.' + source;
  var token = '', fullAt = '', reason = '';
  try {
    token = props.getProperty(key) || '';
    fullAt = props.getProperty(fullKey) || '';
  } catch (e) { token = ''; fullAt = ''; }

  var stale = false;
  if (token) {
    if (!fullAt) stale = true;
    else {
      var ageDays = (new Date().getTime() - new Date(fullAt).getTime()) / 86400000;
      if (!(ageDays >= 0 && ageDays < 6)) stale = true;
    }
  }

  if (token && !stale) {
    var inc = null;
    try {
      inc = csFetch_(source, cfg, token);
    } catch (err) {
      inc = null;
      reason = String((err && err.message) || err);
    }
    if (inc && !inc.incomplete) return inc;
    if (inc && inc.incomplete && !reason) reason = '증분 응답이 페이지로 나뉘어 전체 다시 읽기';
    try { props.deleteProperty(key); } catch (e1) { /* noop */ }
  } else if (token && stale) {
    try { props.deleteProperty(key); } catch (e2) { /* noop */ }
  }

  var full = csFetch_(source, cfg, '');
  full.fellBack = !!token;
  full.fallbackReason = stale ? '동기화 토큰 7일 만료 전 전체 다시 읽기' : reason;
  try { props.setProperty(fullKey, new Date().toISOString()); } catch (e3) { /* noop */ }
  return full;
}

/* ── 그룹(라벨) ─────────────────────────────────────────────────────── */
function csGroupList_() {
  var api = csPeople_();
  var out = [], pageToken = '', pages = 0;
  do {
    var resp = api.ContactGroups.list({ pageSize: 200, pageToken: pageToken, groupFields: 'name,groupType,memberCount' });
    var gs = (resp && resp.contactGroups) || [];
    for (var i = 0; i < gs.length; i++) {
      var g = gs[i];
      if (!g || !g.resourceName) continue;
      out.push({
        rn: String(g.resourceName),
        name: String(g.name || ''),
        type: String(g.groupType || ''),
        count: Number(g.memberCount || 0)
      });
    }
    pageToken = (resp && resp.nextPageToken) || '';
    pages++;
  } while (pageToken && pages < 10);
  return out;
}

/** 어떤 그룹만 받을지 결정 — { mode, allowed:[그룹이름], missing:[요청했지만 없는 이름] } */
function csResolveGroups_(groups) {
  var cfg = CS_CFG;
  var list = groups || csGroupList_();
  var want = (cfg.groupFilter || []).slice();
  var allowed = [], missing = [], i;

  if (want.length) {
    for (i = 0; i < want.length; i++) {
      var hit = false;
      for (var j = 0; j < list.length; j++) {
        if (csSameGroup_(want[i], list[j].name)) { hit = true; break; }
      }
      if (hit) allowed.push(want[i]); else missing.push(want[i]);
    }
    return { mode: 'configured', allowed: allowed, missing: missing, groups: list };
  }

  if (!cfg.autoGroupDetect) return { mode: 'all', allowed: [], missing: [], groups: list };

  for (i = 0; i < list.length; i++) {
    if (list[i].type === 'SYSTEM_CONTACT_GROUP') continue;   /* 내 연락처·즐겨찾기 등 */
    if (cfg.groupNamePattern.test(list[i].name)) allowed.push(list[i].name);
  }
  if (allowed.length) return { mode: 'auto', allowed: allowed, missing: [], groups: list };
  return { mode: 'fallback-all', allowed: [], missing: [], groups: list };
}

function csSameGroup_(a, b) {
  return String(a || '').replace(/\s/g, '').toLowerCase() === String(b || '').replace(/\s/g, '').toLowerCase();
}

/* ── 사람 1명 → 시트 1행 ────────────────────────────────────────────── */
function csPrimary_(arr) {
  if (!arr || !arr.length) return null;
  for (var i = 0; i < arr.length; i++) {
    var md = arr[i] && arr[i].metadata;
    if (md && md.primary) return arr[i];
  }
  return arr[0];
}

function csMapPerson_(p, groupMap, source) {
  if (!p) return null;
  var meta = p.metadata || {};
  if (meta.deleted) return { __deleted: true };

  var nm = csPrimary_(p.names);
  var name = nm ? String(nm.displayName || nm.unstructuredName || '') : '';

  var og = csPrimary_(p.organizations) || {};
  var company = String(og.name || '');
  var dept = String(og.department || '');
  var title = String(og.title || '');

  var mail = '', mailAlt = '';
  var emails = p.emailAddresses || [];
  for (var e = 0; e < emails.length; e++) {
    var ev = String((emails[e] && emails[e].value) || '').trim();
    if (!ev || ev.indexOf('@') < 0) continue;
    var emd = (emails[e] && emails[e].metadata) || {};
    if (emd.primary && !mail) mail = ev;
    else if (!mailAlt) mailAlt = ev;
  }
  if (!mail) mail = mailAlt;

  var office = '', mobile = '', fax = '';
  var phones = p.phoneNumbers || [];
  for (var k = 0; k < phones.length; k++) {
    var pv = String((phones[k] && phones[k].value) || '').trim();
    if (!pv) continue;
    var t = String(((phones[k].type || '') + ' ' + (phones[k].formattedType || '')).toLowerCase());
    if (/fax|팩스/.test(t)) { if (!fax) fax = pv; continue; }
    if (/mobile|cell|휴대|모바일/.test(t)) { if (!mobile) mobile = pv; continue; }
    if (/work|office|company|main|회사|직장|대표/.test(t)) { if (!office) office = pv; continue; }
    if (!office) office = pv; else if (!mobile) mobile = pv;
  }

  var ad = csPrimary_(p.addresses) || {};
  var address = String(ad.formattedValue || ad.streetAddress || '');

  /* 그룹 이름 (시스템 그룹은 표시하지 않음) */
  var gnames = [];
  var mem = p.memberships || [];
  for (var m = 0; m < mem.length; m++) {
    var cgm = mem[m] && mem[m].contactGroupMembership;
    if (!cgm) continue;
    var rn = String(cgm.contactGroupResourceName || '');
    var gid = String(cgm.contactGroupId || '');
    if (gid === 'myContacts' || rn.indexOf('/myContacts') >= 0) continue;
    var gn = groupMap[rn] || groupMap[gid] || gid || '';
    if (gn && gnames.indexOf(gn) < 0) gnames.push(gn);
  }

  var bio = '';
  var bios = p.biographies || [];
  if (bios.length) bio = String((bios[0] && bios[0].value) || '').trim();

  var reg = '';
  var src = meta.sources && meta.sources.length ? meta.sources[0] : null;
  if (src && src.updateTime) reg = String(src.updateTime).slice(0, 10);

  return {
    name: name,
    company: company,
    dept: dept,
    title: title,
    email: mail,
    office_phone: office,
    fax: fax,
    mobile: mobile,
    address: address,
    registered: reg,
    book: '구글 주소록',
    group: gnames.join(', '),
    memo: csMemo_(bio),
    __src: source || 'connections'
  };
}

function csMemo_(bio) {
  if (!CS_CFG.markSynced) return bio || '';
  var d = new Date();
  var stamp = d.getFullYear() + '-' + cs2_(d.getMonth() + 1) + '-' + cs2_(d.getDate());
  var mark = '자동 동기화 ' + stamp;
  return bio ? (bio + ' · ' + mark) : mark;
}

function cs2_(n) { return (n < 10 ? '0' : '') + n; }

/** 명함성 조건 + 그룹 필터 → { ok:true } 또는 { ok:false, why } */
function csPick_(rec, allowed) {
  if (!rec || !rec.name) return { ok: false, why: 'no_name' };
  var weak = rec.__src === 'otherContacts';   /* 기타 연락처 — 회사·그룹 정보 없음 */
  if (!weak && CS_CFG.requireCompany && !rec.company) return { ok: false, why: 'no_company' };
  if (CS_CFG.requirePhone && !csNormPhone_(rec.mobile) && !csNormPhone_(rec.office_phone)) {
    return { ok: false, why: 'no_phone' };
  }
  if (!weak && allowed && allowed.length) {
    var mine = String(rec.group || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    var hit = false;
    for (var i = 0; i < mine.length; i++) {
      for (var j = 0; j < allowed.length; j++) {
        if (csSameGroup_(mine[i], allowed[j])) { hit = true; break; }
      }
      if (hit) break;
    }
    if (!hit) return { ok: false, why: 'group' };
  }
  return { ok: true };
}

function csDup_(rec, idx, seen) {
  var phones = [rec.mobile, rec.office_phone, rec.fax];
  for (var i = 0; i < phones.length; i++) {
    var p = csNormPhone_(phones[i]);
    if (p && p.length >= 7 && (idx.phones[p] || seen.phones[p])) return 'phone';
  }
  var m = String(rec.email || '').toLowerCase().trim();
  if (m && m.indexOf('@') > 0 && (idx.emails[m] || seen.emails[m])) return 'email';
  var nc = csNameCoKey_(rec.name, rec.company);
  if (nc && (idx.nameco[nc] || seen.nameco[nc])) return 'name_company';
  return '';
}

function csMarkSeen_(rec, seen) {
  var phones = [rec.mobile, rec.office_phone, rec.fax];
  for (var i = 0; i < phones.length; i++) {
    var p = csNormPhone_(phones[i]);
    if (p && p.length >= 7) seen.phones[p] = 1;
  }
  var m = String(rec.email || '').toLowerCase().trim();
  if (m && m.indexOf('@') > 0) seen.emails[m] = 1;
  var nc = csNameCoKey_(rec.name, rec.company);
  if (nc) seen.nameco[nc] = 1;
}

/* ── 실행 본체 ──────────────────────────────────────────────────────── */
/**
 * @param opts { dryRun: true } 이면 시트에 쓰지 않고 예상만 계산
 */
function csRun_(opts) {
  var o = opts || {};
  var cfg = CS_CFG;
  var lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch (e0) { /* 잠금 실패해도 계속 */ }

  var props = PropertiesService.getScriptProperties();
  var result = {
    ok: true, dryRun: !!o.dryRun, at: new Date().toISOString(),
    sheet: '', existing: 0, mode: '', groups: [], missing: [],
    sources: {}, fetched: 0, added: 0, pending: 0, truncated: false,
    skipped: { dup: 0, deleted: 0, no_name: 0, no_company: 0, no_phone: 0, group: 0 },
    tokens: {}, notes: []
  };

  try {
    var t = csTarget_();
    var sh = csSheet_(t.name, t.fields);
    var rows = csRows_(sh, t.fields);
    var idx = csIndex_(rows, t.fields);
    result.sheet = sh.getName();
    result.existing = rows.length;

    var resolved = csResolveGroups_();
    result.mode = resolved.mode;
    result.groups = resolved.allowed;
    result.missing = resolved.missing || [];
    if (resolved.mode === 'configured' && !resolved.allowed.length) {
      result.notes.push('지정한 그룹 이름을 주소록에서 찾지 못했습니다. 아무것도 넣지 않았습니다 — contactsDiagnose() 로 그룹 이름을 확인하세요.');
      result.total = result.existing;
      return result;
    }
    if (resolved.mode === 'fallback-all') {
      result.notes.push("'리멤버' 등 그룹 라벨이 없어 이름+회사+전화 조건으로 전체를 확인했습니다.");
    }

    var groupMap = {};
    (resolved.groups || []).forEach(function (g) {
      if (!g.rn) return;
      groupMap[g.rn] = g.name;                      /* contactGroups/1234 → 이름 */
      groupMap[g.rn.split('/').pop()] = g.name;     /* 1234 → 이름 */
    });

    var seen = { phones: {}, emails: {}, nameco: {} };
    var pending = [];
    var sources = [];
    if (cfg.includeConnections) sources.push('connections');
    if (cfg.includeOtherContacts) sources.push('otherContacts');
    if (!sources.length) sources.push('connections');
    if (cfg.includeOtherContacts) {
      result.notes.push("'기타 연락처'는 회사·그룹 정보가 없어 이름+전화 조건으로만 판정합니다.");
    }

    for (var s = 0; s < sources.length; s++) {
      var source = sources[s];
      var fetched;
      try {
        fetched = o.full ? csFetch_(source, cfg, '') : csFetchSafe_(source, cfg, props);
      } catch (err) {
        result.ok = false;
        result.error = String((err && err.message) || err);
        result.notes.push(source + ' 읽기 실패 — 이번 실행은 시트에 쓰지 않았습니다.');
        return result;
      }

      result.sources[source] = fetched.items.length;
      result.tokens[source] = {
        incremental: !!fetched.incremental,
        next: fetched.nextSyncToken ? '있음' : '없음',
        fellBack: !!fetched.fellBack,
        incomplete: !!fetched.incomplete
      };
      if (fetched.fellBack) {
        result.notes.push(source + ': ' + (fetched.fallbackReason || '증분으로 읽지 못해') + ' — 전체를 다시 읽었습니다.');
      }

      for (var i = 0; i < fetched.items.length; i++) {
        result.fetched++;
        var rec = csMapPerson_(fetched.items[i], groupMap, source);
        if (!rec) continue;
        if (rec.__deleted) { result.skipped.deleted++; continue; }

        var pick = csPick_(rec, resolved.allowed);
        if (!pick.ok) { result.skipped[pick.why] = (result.skipped[pick.why] || 0) + 1; continue; }

        var dup = csDup_(rec, idx, seen);
        if (dup) { result.skipped.dup++; continue; }

        if (pending.length >= cfg.maxPerRun) { result.truncated = true; continue; }
        pending.push(rec);
        csMarkSeen_(rec, seen);
      }

      /* 토큰은 "이번에 읽은 것을 모두 처리했을 때"만 저장합니다.
         잘렸거나 페이지가 남았으면 다음 실행에서 같은 변경분을 다시 읽고,
         이미 들어간 사람은 중복 판정으로 걸러집니다. */
      if (!o.dryRun && !o.full && fetched.nextSyncToken && !result.truncated && !fetched.incomplete) {
        props.setProperty('cs.syncToken.' + source, fetched.nextSyncToken);
      }
    }

    result.pending = pending.length;

    if (!o.dryRun && pending.length) {
      var rowOut = [];
      for (var r = 0; r < pending.length; r++) rowOut.push(csToRow_(t.fields, pending[r]));
      result.added = csFlush_(sh, t.fields, rowOut);
      try { if (typeof touch_ === 'function') touch_(SpreadsheetApp.getActiveSpreadsheet()); } catch (e2) { /* noop */ }
      csMeta_('contacts_synced_at', result.at);
      csMeta_('contacts_synced_added', String(result.added));
    } else if (!o.dryRun) {
      csMeta_('contacts_synced_at', result.at);
      csMeta_('contacts_synced_added', '0');
    }

    result.total = result.existing + result.added;
    return result;
  } catch (err) {
    result.ok = false;
    result.error = String((err && err.message) || err);
    return result;
  } finally {
    try { lock.releaseLock(); } catch (e1) { /* noop */ }
  }
}

/* ── 사용자가 실행하는 함수 ────────────────────────────────────────── */

/** 실제 반영 — 시간 트리거도 이 함수를 부릅니다. */
function syncGoogleContactsToSheet() {
  var res = csRun_({ dryRun: false });
  csSaveLast_(res);
  Logger.log(csPretty_(res));
  return res;
}

/** 저장 없이 예상만 — 처음 한 번, 그리고 필터를 바꿀 때마다 실행해 확인하세요. */
function contactsDiagnose() {
  var res = csRun_({ dryRun: true, full: true });
  var groups = res.groups && res.groups.length ? res.groups : [];
  var lines = [];
  lines.push('── 진단 (저장하지 않음) ──');
  lines.push('대상 시트: ' + res.sheet + ' · 현재 ' + res.existing + '건');
  lines.push('읽은 곳: ' + JSON.stringify(res.sources));
  lines.push('그룹 필터: ' + res.mode + (groups.length ? ' → ' + groups.join(', ') : ' → 전체(명함성 조건만)'));
  if (res.missing && res.missing.length) lines.push('※ 없는 그룹 이름: ' + res.missing.join(', '));
  lines.push('지금 실행하면: ' + res.pending + '건 추가 (중복 ' + res.skipped.dup +
    ' · 회사없음 ' + res.skipped.no_company + ' · 전화없음 ' + res.skipped.no_phone +
    ' · 그룹밖 ' + res.skipped.group + ' · 이름없음 ' + res.skipped.no_name + ')');
  if (res.notes && res.notes.length) lines.push('참고: ' + res.notes.join(' / '));
  try {
    var all = csGroupList_();
    lines.push('주소록 그룹 ' + all.length + '개: ' +
      all.slice(0, 20).map(function (g) { return g.name + '(' + g.count + ')'; }).join(', '));
  } catch (e) { lines.push('그룹 목록을 읽지 못했습니다: ' + ((e && e.message) || e)); }
  var txt = lines.join('\n');
  Logger.log(txt);
  return txt;
}

/** 마지막 실행 결과 */
function contactsSyncStatus() {
  var props = PropertiesService.getScriptProperties();
  var t = csTarget_();
  var sh = csSheet_(t.name, t.fields);
  var lines = [
    '대상 시트: ' + sh.getName() + ' · ' + Math.max(0, sh.getLastRow() - 1) + '건',
    '마지막 동기화: ' + (props.getProperty('cs.lastRun') || '(없음)'),
    '마지막 결과: ' + (props.getProperty('cs.lastResult') || '(없음)'),
    '증분 토큰: connections=' + (props.getProperty('cs.syncToken.connections') ? '있음' : '없음') +
      ' / otherContacts=' + (props.getProperty('cs.syncToken.otherContacts') ? '있음' : '없음')
  ];
  var txt = lines.join('\n');
  Logger.log(txt);
  return txt;
}

/** 증분 토큰을 지워 다음 실행에서 전체를 다시 읽게 합니다 (중복은 자동으로 걸러집니다) */
function resetContactsSyncToken() {
  var props = PropertiesService.getScriptProperties();
  props.deleteProperty('cs.syncToken.connections');
  props.deleteProperty('cs.syncToken.otherContacts');
  Logger.log('증분 토큰을 지웠습니다. 다음 실행은 전체를 다시 읽습니다.');
  return true;
}

/* ── 트리거 ────────────────────────────────────────────────────────── */
function installContactsSyncTrigger() {
  var removed = removeContactsSyncTrigger();
  ScriptApp.newTrigger(CS_CFG.triggerHandler).timeBased()
    .atHour(CS_CFG.triggerHour)
    .nearMinute(CS_CFG.triggerMinute)
    .everyDays(1)
    .create();
  var tz = '';
  try { tz = Session.getScriptTimeZone(); } catch (e) { tz = ''; }
  var msg = '매일 ' + cs2_(CS_CFG.triggerHour) + ':' + cs2_(CS_CFG.triggerMinute) +
    ' 자동 동기화를 등록했습니다' + (tz ? ' (프로젝트 시간대 ' + tz + ')' : '') +
    (removed ? ' · 기존 트리거 ' + removed + '개를 정리했습니다' : '');
  Logger.log(msg);
  return msg;
}

function installContactsSyncTriggerHourly() {
  var removed = removeContactsSyncTrigger();
  ScriptApp.newTrigger(CS_CFG.triggerHandler).timeBased().everyHours(1).create();
  var msg = '매시간 자동 동기화를 등록했습니다' + (removed ? ' · 기존 트리거 ' + removed + '개 정리' : '');
  Logger.log(msg);
  return msg;
}

function removeContactsSyncTrigger() {
  var n = 0;
  var list = ScriptApp.getProjectTriggers();
  for (var i = 0; i < list.length; i++) {
    if (list[i].getHandlerFunction() === CS_CFG.triggerHandler) {
      ScriptApp.deleteTrigger(list[i]);
      n++;
    }
  }
  return n;
}

/* ── 웹앱 액션 (관리자 전용) ──────────────────────────────────────────
   Code.gs 의 doPost 에 아래 한 줄을 넣으면 웹앱에서도 수동 실행할 수 있습니다.
     if (act === 'contacts_sync') return contactsSyncAction_(who); */
function contactsSyncAction_(who) {
  var w = who || {};
  if (String(w.role) !== 'admin') {
    return csOut_({ ok: false, error: 'readonly', role: String(w.role || '') });
  }
  var res = csRun_({ dryRun: false });
  csSaveLast_(res);
  return csOut_({
    ok: !!res.ok, type: 'contacts_sync', at: res.at, fetched: res.fetched,
    added: res.added, total: res.total || 0, mode: res.mode,
    error: res.error || ''
  });
}

function csOut_(o) {
  if (typeof out_ === 'function') return out_(o);
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ── 보조 ──────────────────────────────────────────────────────────── */
function csSaveLast_(res) {
  try {
    var props = PropertiesService.getScriptProperties();
    props.setProperty('cs.lastRun', res.at || new Date().toISOString());
    props.setProperty('cs.lastResult', JSON.stringify({
      ok: res.ok, added: res.added || 0, fetched: res.fetched || 0, pending: res.pending || 0,
      mode: res.mode || '', error: res.error || ''
    }));
  } catch (e) { /* noop */ }
}

function csMeta_(key, val) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var m = ss.getSheetByName('meta');
    if (!m) {
      m = ss.insertSheet('meta');
      m.getRange(1, 1, 1, 2).setValues([['key', 'value']]);
    }
    var last = m.getLastRow();
    var data = last > 1 ? m.getRange(2, 1, last - 1, 2).getValues() : [];
    for (var i = 0; i < data.length; i++) {
      if (String(data[i][0]) === key) { m.getRange(i + 2, 2).setValue(String(val)); return true; }
    }
    m.appendRow([key, String(val)]);
    return true;
  } catch (e) { return false; }
}

function csPretty_(res) {
  var lines = [
    '[' + (res.dryRun ? '진단' : '동기화') + '] ' + (res.ok ? '완료' : '실패') + ' · ' + res.at,
    '시트 ' + res.sheet + ' · 기존 ' + res.existing + ' → 추가 ' + res.added + ' · 합계 ' + (res.total || ''),
    '읽음 ' + res.fetched + '건 ' + JSON.stringify(res.sources) + ' · 필터 ' + res.mode +
      (res.groups && res.groups.length ? ' [' + res.groups.join(', ') + ']' : ''),
    '건너뜀 — 중복 ' + res.skipped.dup + ' · 삭제 ' + res.skipped.deleted +
      ' · 회사없음 ' + res.skipped.no_company + ' · 전화없음 ' + res.skipped.no_phone +
      ' · 그룹밖 ' + res.skipped.group + ' · 이름없음 ' + res.skipped.no_name,
    '토큰 ' + JSON.stringify(res.tokens)
  ];
  if (res.truncated) lines.push('※ 1회 상한(' + CS_CFG.maxPerRun + '건)에 걸려 나머지는 다음 실행에서 이어집니다.');
  if (res.notes && res.notes.length) lines.push('참고: ' + res.notes.join(' / '));
  if (res.error) lines.push('오류: ' + res.error);
  return lines.join('\n');
}
