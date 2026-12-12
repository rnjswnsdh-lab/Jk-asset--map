/** JK 캐피탈마켓 2027 — 자산 판단(상태·메모) 저장 (cm_judge) · 2026-12-12
 *  CM팀 코드(internal)·관리자만. assets 시트 'facts' 열 한 칸만 다시 쓰고,
 *  바꾸는 라벨은 CM 판단 4개(상태·메모·수정·이전)뿐입니다. 다른 열·다른 라벨은 그대로,
 *  새 열·새 시트 없음. 작성자·시각은 서버가 다시 찍고 직전 판단 1건은 'CM·메모이전' 에 보존.
 *  삭제 없음('패스'도 값 변경). 실패는 ok:false + error 로 돌려줍니다.
 *  doPost 훅(Code.gs): var cmjP_ = (typeof cmJudgePost_ === 'function') ? cmJudgePost_(role, act, b, who) : null; if (cmjP_) return cmjP_;
 */
function cmJudgePost_(role, act, b, who) {
  if (act !== 'cm_judge') return null;
  if (role !== 'admin' && role !== 'internal') return out_({ ok: false, error: 'readonly', role: role });
  var jid = String((b && b.id) || '').trim();
  if (!jid) return out_({ ok: false, error: 'no_id' });
  var inFacts = (b && Array.isArray(b.facts)) ? b.facts : [];
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (eL) { return out_({ ok: false, error: 'busy' }); }
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = getSheet_();
    var row = index_(sh)[jid];
    if (!row) return out_({ ok: false, error: 'not_found', id: jid });
    var colF = FIELDS.indexOf('facts') + 1;
    var cur = [];
    try { cur = JSON.parse(String(sh.getRange(row, colF).getValue() || '[]')); } catch (eP) { cur = []; }
    if (!Array.isArray(cur)) cur = [];
    var KEY = { 'CM·상태': 1, 'CM·메모': 1, 'CM·메모수정': 1, 'CM·메모이전': 1 };
    var lab = function (f) { return String((f && f.label) || '').replace(/\s/g, ''); };
    var pSt = '', pMemo = '', pUpd = '';
    cur.forEach(function (f) {
      var L = lab(f);
      if (L === 'CM·상태') pSt = String(f.value || '');
      else if (L === 'CM·메모') pMemo = String(f.value || '');
      else if (L === 'CM·메모수정') pUpd = String(f.value || '');
    });
    var got = {};
    inFacts.forEach(function (f) { var L = lab(f); if (KEY[L]) got[L] = f; });
    var clear = !got['CM·상태'] && !got['CM·메모'];
    var ST = { '수임 추진': 1, '검토': 1, '내가 할 가능성 있음': 1, '패스': 1, '미정': 1 };
    var st = got['CM·상태'] ? String(got['CM·상태'].value || '').trim() : '';
    if (!ST[st]) st = '미정';
    var memo = got['CM·메모'] ? String(got['CM·메모'].value || '').slice(0, 2000) : '';
    var roleTxt = (role === 'admin') ? 'NAI Korea 관리자' : 'NAI Korea CM팀';
    var by = '';
    if (got['CM·메모수정']) {
      String(got['CM·메모수정'].value || '').replace(/[｜\n\r]+/g, ' ').split('·').forEach(function (p) {
        var t = String(p || '').trim();
        if (!t || by) return;
        if (/^\d{4}-\d{2}-\d{2}/.test(t)) return;
        if (/서버 기록|NAI Korea CM팀|NAI Korea 관리자|관리자|캐피탈마켓팀/.test(t)) return;
        by = t.slice(0, 40);
      });
    }
    var at = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
    var keep = cur.filter(function (f) { return !KEY[lab(f)]; });
    if (!clear) {
      keep.push({ label: 'CM·상태', value: st });
      keep.push({ label: 'CM·메모', value: memo });
      keep.push({ label: 'CM·메모수정', value: at + ' · ' + (by ? by + ' · ' : '') + roleTxt + ' · 서버 기록' });
      keep.push({ label: 'CM·메모이전', value: ('상태 ' + (pSt || '미정') + ' · 메모 ' + (pMemo || '(없음)') + (pUpd ? ' · ' + pUpd : '')).slice(0, 900) });
    }
    sh.getRange(row, colF).setValue(JSON.stringify(keep));
    touch_(ss);
    logRow_(who, 'cm_judge', (clear ? '판단 비움' : '판단 저장 ' + st) + ' · ' + jid);
    return out_({ ok: true, role: role, id: jid, updated: 1, cleared: clear, state: clear ? '' : st,
      at: at, writer: by || roleTxt, cm_labels: keep.filter(function (f) { return KEY[lab(f)]; }).length });
  } catch (e) {
    return out_({ ok: false, error: 'save_failed', detail: String((e && e.message) || e) });
  } finally {
    try { lock.releaseLock(); } catch (eR) { }
  }
}
