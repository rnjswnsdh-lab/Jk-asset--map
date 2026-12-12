/** JK 캐피탈마켓 2027 — 섹터·회의 보드 팀 메모 (cm_board) · 2026-12-13
 *  ---------------------------------------------------------------------------
 *  · 저장 위치: 같은 비공개 시트의 `meta` 시트(key-value). 키는 `cm_board:<섹터>`.
 *    - 새 시트·새 열을 만들지 않습니다(meta는 updated_at 기록에 이미 쓰는 시트).
 *    - 한 섹터 = 한 행. 저장할 때 그 행의 value 칸 **하나만** 다시 씁니다(부분 갱신).
 *    - 직전 메모·시각·작성자를 value 안에 1건 보존합니다(prev_*).
 *    - 삭제 없음. 빈 메모 저장 = 메모 비우기(행은 남고 prev_* 에 직전 값 보존).
 *  · 권한: 관리자(admin)·CM팀(internal)만 조회·저장. 그 밖은 {ok:false, error:'readonly'}.
 *  · 작성자·시각은 서버가 다시 찍습니다(클라이언트 값 신뢰하지 않음).
 *  · GET  ?type=cm_board  → {ok, items:[{sector, memo, at, by, prev_memo, prev_at, prev_by}], count}
 *  · POST action=cm_board_save {sector, memo} → {ok, sector, memo, at, writer, prev}
 *
 *  doGet 훅(Code.gs):
 *    var cbG_ = (typeof cmBoardGet_ === 'function') ? cmBoardGet_(type, role, who) : null; if (cbG_) return cbG_;
 *  doPost 훅(Code.gs):
 *    var cbP_ = (typeof cmBoardSave_ === 'function') ? cmBoardSave_(role, act, b, who) : null; if (cbP_) return cbP_;
 *
 *  같은 파일 아래 stripCmFacts_ — `?type=assets` 응답에서 CM팀·관리자가 아닌 역할에게
 *  `CM·…` facts 라벨(CM·주력 순위 포함)을 내리지 않습니다. CM팀·관리자 응답은 그대로입니다.
 *  doGet 자산 응답(Code.gs)에 한 줄:
 *    if (typeof stripCmFacts_ === 'function') assets = stripCmFacts_(assets, role);
 */

var CM_BOARD_ORDER = ['logistics', 'hotel', 'datacenter', 'office', 'golf'];
var CM_BOARD_SECTORS = { logistics: 1, hotel: 1, datacenter: 1, office: 1, golf: 1 };
var CM_BOARD_PREFIX = 'cm_board:';

/* meta 시트(key-value) — 없으면 updated_at 행과 함께 만듭니다. */
function cmBoardMeta_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('meta');
  if (!sh) {
    sh = ss.insertSheet('meta');
    sh.getRange(1, 1, 2, 2).setValues([['key', 'value'], ['updated_at', new Date().toISOString()]]);
  }
  return sh;
}

/* 키가 있는 행 번호(1-based). 없으면 0. */
function cmBoardRow_(sh, key) {
  var last = sh.getLastRow();
  if (last < 1) return 0;
  var vals = sh.getRange(1, 1, last, 1).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0] || '').trim() === key) return i + 1;
  }
  return 0;
}

function cmBoardParse_(raw) {
  var o = null;
  try { o = JSON.parse(String(raw || '{}')); } catch (e) { o = null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) o = {};
  return o;
}

/* ───────────────────────── 조회 (?type=cm_board) ───────────────────────── */
function cmBoardGet_(type, role, who) {
  if (String(type || '') !== 'cm_board') return null;
  if (role !== 'admin' && role !== 'internal') return out_({ ok: false, error: 'readonly', role: role });
  var map = {};
  try {
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('meta');
    if (sh && sh.getLastRow() >= 2) {
      var vals = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
      for (var i = 0; i < vals.length; i++) {
        var k = String(vals[i][0] || '').trim();
        if (k.indexOf(CM_BOARD_PREFIX) !== 0) continue;
        var sec = k.slice(CM_BOARD_PREFIX.length);
        if (!CM_BOARD_SECTORS[sec]) continue;
        map[sec] = cmBoardParse_(vals[i][1]);
      }
    }
  } catch (eR) {
    return out_({ ok: false, error: 'read_failed', detail: String((eR && eR.message) || eR) });
  }
  var items = CM_BOARD_ORDER.map(function (sec) {
    var o = map[sec] || {};
    return {
      sector: sec,
      memo: String(o.memo == null ? '' : o.memo),
      at: String(o.at == null ? '' : o.at),
      by: String(o.by == null ? '' : o.by),
      prev_memo: String(o.prev_memo == null ? '' : o.prev_memo),
      prev_at: String(o.prev_at == null ? '' : o.prev_at),
      prev_by: String(o.prev_by == null ? '' : o.prev_by)
    };
  });
  var filled = items.filter(function (x) { return x.memo; }).length;
  return out_({ ok: true, role: role, type: 'cm_board', count: filled, updated_at: nowIso_(), items: items });
}

/* ───────────────────────── 저장 (action=cm_board_save) ───────────────────────── */
function cmBoardSave_(role, act, b, who) {
  if (String(act || '') !== 'cm_board_save') return null;
  if (role !== 'admin' && role !== 'internal') return out_({ ok: false, error: 'readonly', role: role });
  var sec = String((b && b.sector) || '').trim().toLowerCase();
  if (!CM_BOARD_SECTORS[sec]) return out_({ ok: false, error: 'bad_sector', sector: sec });
  var memo = String((b && b.memo) == null ? '' : b.memo).replace(/\r\n?/g, '\n').slice(0, 2000);
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (eL) { return out_({ ok: false, error: 'busy' }); }
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = cmBoardMeta_();
    var key = CM_BOARD_PREFIX + sec;
    var row = cmBoardRow_(sh, key);
    var cur = row ? cmBoardParse_(sh.getRange(row, 2).getValue()) : {};
    var at = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
    var writer = String((who && who.name) || '').trim() || ((role === 'admin') ? 'NAI Korea 관리자' : 'NAI Korea CM팀');
    var rec = {
      memo: memo,
      at: at,
      by: writer,
      prev_memo: String(cur.memo == null ? '' : cur.memo),
      prev_at: String(cur.at == null ? '' : cur.at),
      prev_by: String(cur.by == null ? '' : cur.by)
    };
    var val = JSON.stringify(rec);
    if (row) {
      sh.getRange(row, 2).setValue(val);
    } else {
      /* meta 2행은 touch_ 가 updated_at 으로 쓰므로 새 키는 3행 아래에만 붙입니다. */
      var atRow = Math.max(sh.getLastRow() + 1, 3);
      sh.getRange(atRow, 1, 1, 2).setValues([[key, val]]);
    }
    touch_(ss);
    logRow_(who, 'cm_board', '섹터 메모 저장 ' + sec + (memo ? '' : ' (비움)'));
    return out_({
      ok: true, role: role, type: 'cm_board', sector: sec, updated: 1,
      memo: rec.memo, at: at, writer: writer,
      prev: rec.prev_memo, prev_at: rec.prev_at, prev_by: rec.prev_by
    });
  } catch (e) {
    return out_({ ok: false, error: 'save_failed', detail: String((e && e.message) || e) });
  } finally {
    try { lock.releaseLock(); } catch (eR) { }
  }
}

/* ─────────── ?type=assets — CM팀·관리자 외 역할에는 CM· facts 라벨을 내리지 않음 ───────────
 *  CM·주력(메인 타겟 순위)·CM·메모·CM·상태 등 팀 내부 판단은 외부 멤버쉽·물류TF 응답에
 *  남지 않습니다. CM팀(internal)·관리자는 그대로 받습니다(화면 표시에 영향 없음).
 *  자산 행 자체(이름·주소·규모 등)는 건드리지 않고 facts 배열만 거릅니다. */
function stripCmFacts_(list, role) {
  if (role === 'admin' || role === 'internal') return list;
  if (!list || !list.length) return list;
  return list.map(function (a) {
    if (!a) return a;
    var f = a.facts;
    if (typeof f === 'string') { try { f = JSON.parse(f); } catch (e) { return a; } }
    if (!Array.isArray(f)) return a;
    var o = {};
    Object.keys(a).forEach(function (k) { o[k] = a[k]; });
    o.facts = f.filter(function (x) { return String((x && x.label) || '').indexOf('CM·') !== 0; });
    return o;
  });
}
