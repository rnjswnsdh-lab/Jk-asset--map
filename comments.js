/* =========================================================================
   딜브릿지 — comments.js  (💬 물건 공개 Q&A · AI 비서 · 스레드, 2026-11-30)
   -------------------------------------------------------------------------
   · 모든 '공개 물건' 상세 패널 하단에 [💬 질문·의견 (AI 비서 + 방문객 댓글)] 을 붙입니다.
     사내 전용 탭(투자자 Pool · 행정 · 관리자)에서는 절대 붙지 않습니다.
   · 작성자 4종을 배지로 구분합니다.
       👤 방문객(human) · 🤖 AI 비서(ai_assistant) · ✨ 딜브릿지 AI(dealbridge_ai) · 🛡️ 관리자(admin)
   · 답글은 parent_id 로 이어지고, 한 스레드 안에서 사람·AI·관리자가 이어서 대화합니다.
   · 질문 등록 시(옵션) 또는 [🤖 AI 답변 받기] 로 서버(AiProxy.gs)가 1차 AI 답변을 만듭니다.
     키 미설정·한도 초과 등 실패 시 안내 + 프롬프트 복사 폴백을 보여 줍니다.
   · 면책 고지: 목록/입력 상단(①), AI 답변 하단(②)에 표시하고, 사이트 푸터·게이트는 index.html 담당(③).
   · 보안: 모든 사용자 텍스트는 escape 후에만 HTML 로 만들고, 서버가 개인정보 마스킹·금칙어
     마스킹·레이트리밋·신고 자동 가림을 처리합니다.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var TOKEN_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':token:v1';
  var NICK_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':qa:nick:v1';
  var TYPE_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':qa:type:v1';
  /* 서버가 Q&A(Comments.gs) 를 아는지 확인한 결과를 세션에 기억 — 지원 확인('1')만 캐시합니다 */
  var CAP_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':qa:cap:v1';

  /* 면책 문구 — 서버(meta.disclaimer)가 있으면 그것을 우선 사용합니다 */
  var DISCLAIMER = '본 플랫폼의 모든 데이터, AI 분석·답변, 대출·수익률 정보는 단순 참고용이며 정확성이나 투자 결과를 보장하지 않습니다. 실제 거래·투자는 공적 장부와 전문가 검증을 거쳐 본인 책임하에 결정해야 합니다.';
  var AI_DISCLAIMER = 'AI 답변은 참고용이며 정확성·투자 결과를 보장하지 않습니다. 실제 거래·투자는 공적 장부(등기부·건축물대장·온비드 공고 등)와 전문가 검증을 거쳐 본인 책임하에 결정하세요.';

  /* AI에게 항상 지키게 하는 규칙(프롬프트 폴백에도 그대로 넣습니다) */
  var AI_RULES = [
    '금지: "반드시 매수", "무조건 수익", "확실한 수익률", 대출 한도·금리·승인 보장 등 확정적 권유·보장 표현.',
    '모든 답변은 참고용이며 정확성·투자 결과를 보장하지 않는다는 전제를 유지할 것.',
    '확인된 사실과 추정을 구분하고, 공개되지 않은 정보는 안다고 말하지 말 것.'
  ];

  var AUTHOR = {
    human: { label: '방문객', icon: '👤', cls: 'human' },
    ai_assistant: { label: 'AI 비서', icon: '🤖', cls: 'assistant' },
    dealbridge_ai: { label: '딜브릿지 AI', icon: '✨', cls: 'dbai' },
    admin: { label: '관리자', icon: '🛡️', cls: 'admin' }
  };

  var LIMITS = { name: 24, body: 1000, bodyMin: 2 };

  var S = {
    assetId: '',
    asset: null,
    data: null,
    loading: false,
    error: '',
    seq: 0,
    replyTo: '',
    busy: false,
    notice: '',
    noticeKind: '',
    noticePrompt: '',
    lastFocus: '',
    supported: null,   /* null=미확인 · true=서버 v20 이상 · false=미지원(구 서버) */
    probeP: null
  };

  /* ───────────────────────────── 유틸 ───────────────────────────── */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function txt(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function token() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function syncUrl() { return String(CFG.SYNC_URL || ''); }
  function role() { try { return (window.naiMap && window.naiMap.role) ? window.naiMap.role() : ''; } catch (e) { return ''; } }
  function isAdmin() { return role() === 'admin'; }
  function meta() { return (S.data && S.data.meta) || {}; }
  function num(v, d) { var n = Number(v); return isFinite(n) ? n : d; }

  function whenText(iso) {
    var s = String(iso || '');
    var d = new Date(s);
    if (!s || isNaN(d.getTime())) return '';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    var now = new Date();
    var sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    return sameDay ? ('오늘 ' + p(d.getHours()) + ':' + p(d.getMinutes()))
      : ((d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()));
  }

  /* ── 안전한 마크다운 → HTML (먼저 전부 escape, 그 뒤 우리가 만든 태그만) ── */
  function inlineMd(s) {
    var t = esc(s);
    t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (m, label, url) {
      return '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
    });
    return t;
  }
  function splitRow(line) {
    var s = String(line).trim().replace(/^\|/, '').replace(/\|$/, '');
    var out = [], cur = '', inCode = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === '`') { inCode = !inCode; cur += ch; continue; }
      if (ch === '|' && !inCode) { out.push(cur.trim()); cur = ''; continue; }
      cur += ch;
    }
    out.push(cur.trim());
    return out;
  }
  function mdToHtml(src) {
    var lines = String(src || '').replace(/\r\n/g, '\n').split('\n');
    var out = [], i = 0, para = [];
    function flush() {
      if (!para.length) return;
      out.push('<p>' + inlineMd(para.join(' ')) + '</p>');
      para = [];
    }
    while (i < lines.length) {
      var line = lines[i];
      if (/^\s*```/.test(line)) {
        flush();
        var buf = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { buf.push(lines[i]); i++; }
        i++;
        out.push('<pre class="qa-code"><code>' + esc(buf.join('\n')) + '</code></pre>');
        continue;
      }
      if (/\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1]) && /\|/.test(lines[i + 1])) {
        flush();
        var head = splitRow(line);
        i += 2;
        var bodyRows = [];
        while (i < lines.length && /\|/.test(lines[i]) && String(lines[i]).trim() !== '') { bodyRows.push(splitRow(lines[i])); i++; }
        var h = '<div class="qa-table-wrap"><table class="qa-table"><thead><tr>' +
          head.map(function (c) { return '<th>' + inlineMd(c) + '</th>'; }).join('') + '</tr></thead><tbody>';
        bodyRows.forEach(function (r) {
          h += '<tr>' + head.map(function (_, ci) { return '<td>' + inlineMd(r[ci] || '') + '</td>'; }).join('') + '</tr>';
        });
        h += '</tbody></table></div>';
        out.push(h);
        continue;
      }
      var hd = line.match(/^(#{1,4})\s+(.*)$/);
      if (hd) {
        flush();
        var lvl = Math.min(4, hd[1].length) + 2;
        out.push('<h' + lvl + ' class="qa-h">' + inlineMd(hd[2]) + '</h' + lvl + '>');
        i++; continue;
      }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flush(); out.push('<hr>'); i++; continue; }
      if (/^\s*>\s?/.test(line)) {
        flush();
        var q = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
        out.push('<blockquote>' + inlineMd(q.join(' ')) + '</blockquote>');
        continue;
      }
      if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
        flush();
        var ordered = /^\s*\d+[.)]\s+/.test(line);
        var items = [];
        while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/, ''));
          i++;
        }
        out.push('<' + (ordered ? 'ol' : 'ul') + '>' + items.map(function (it) { return '<li>' + inlineMd(it) + '</li>'; }).join('') + '</' + (ordered ? 'ol' : 'ul') + '>');
        continue;
      }
      if (String(line).trim() === '') { flush(); i++; continue; }
      para.push(String(line).trim());
      i++;
    }
    flush();
    return out.join('\n');
  }

  /* ───────────────────────────── API ───────────────────────────── */

  function apiGet(qs) {
    var base = syncUrl();
    if (!base) return Promise.reject({ code: 'no_server', message: '서버 주소(SYNC_URL)가 설정되지 않았습니다.' });
    var url = base + (base.indexOf('?') < 0 ? '?' : '&') + qs + '&token=' + encodeURIComponent(token());
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw { code: 'http_' + r.status, message: '서버 응답 오류(HTTP ' + r.status + ')' };
      return r.json();
    }).catch(function (e) {
      if (e && e.code) throw e;
      throw { code: 'network', message: '서버에 닿지 못했습니다(네트워크·배포 주소 확인).' };
    });
  }

  function apiPost(body) {
    var base = syncUrl();
    if (!base) return Promise.reject({ code: 'no_server', message: '서버 주소(SYNC_URL)가 설정되지 않았습니다.' });
    body = body || {};
    body.token = token();
    return fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) throw { code: 'http_' + r.status, message: '서버 응답 오류(HTTP ' + r.status + ')' };
      return r.json();
    }).then(function (j) {
      return j || { ok: false, code: 'bad_response', message: '서버 응답을 읽지 못했습니다.' };
    }).catch(function (e) {
      if (e && e.code) throw e;
      throw { code: 'network', message: '서버에 닿지 못했습니다(네트워크·배포 주소 확인).' };
    });
  }

  function errMsg(j, e) {
    var code = (j && (j.code || j.error)) || (e && e.code) || 'error';
    var msg = (j && j.message) || (e && e.message) || '';
    var table = {
      unauthorized: '접속 세션이 만료되었습니다. 새로고침 후 다시 로그인해 주세요.',
      rate_limited: '너무 빨리 여러 번 등록했습니다. 잠시 후 다시 시도해 주세요.',
      duplicate: '같은 내용을 방금 등록했습니다.',
      empty_body: '내용을 2자 이상 입력해 주세요.',
      too_long: '본문이 너무 깁니다(최대 1000자).',
      forbidden_type: '이 작성자 유형으로는 등록할 수 없습니다.',
      bad_parent: '답글을 달 원글을 찾을 수 없습니다. 새로고침 후 다시 시도해 주세요.',
      ai_cooldown: 'AI 답변 요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요.',
      ai_quota: 'AI 답변 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.',
      no_api_key: '서버에 AI 키가 없어 AI 답변을 만들 수 없습니다.',
      spam_links: '링크가 너무 많습니다. 본문을 정리해 주세요.'
    };
    return table[code] || msg || '요청을 처리하지 못했습니다.';
  }

  /* ───────────────────────────── 상태 → 화면 ───────────────────────────── */

  function section() { return $('#qaSection'); }

  function buildShell(asset) {
    var name = esc(asset && asset.name || '');
    return '' +
      '<section id="qaSection" class="qa-block" data-qa-asset="' + esc(asset && asset.id || '') + '" aria-label="질문·의견">' +
      '  <div class="qa-head">' +
      '    <h4 class="qa-title">💬 질문·의견 <span class="qa-sub">AI 비서 + 방문객 댓글</span></h4>' +
      '    <div class="qa-head-r">' +
      '      <span class="qa-count" data-qa-count>0</span>' +
      '      <button type="button" class="qa-ico" data-qa-act="refresh" title="댓글 새로고침" aria-label="댓글 새로고침">↻</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="qa-law qa-law-top" role="note"><b>⚠️ 면책 고지</b> ' + esc(DISCLAIMER) + '</div>' +
      '  <div class="qa-notice hidden" data-qa-notice role="status"></div>' +
      '  <div class="qa-list" data-qa-list aria-live="polite"><div class="qa-empty">불러오는 중…</div></div>' +
      rootForm() +
      '  <p class="qa-foot">' + esc(name ? name + ' · ' : '') + 'AI 비서·방문객 댓글은 전체 공개됩니다. 개인정보(전화·이메일·주민번호)는 자동으로 가려집니다.</p>' +
      '</section>';
  }

  function typeOptions(selected) {
    var types = (meta().author_types || ['human', 'ai_assistant']).slice();
    return types.map(function (t) {
      var a = AUTHOR[t] || { label: t, icon: '·' };
      return '<option value="' + esc(t) + '"' + (t === selected ? ' selected' : '') + '>' + a.icon + ' ' + esc(a.label) + '</option>';
    }).join('');
  }

  function formHTML(mode, parentId) {
    var isReply = mode === 'reply';
    var nick = '';
    try { nick = localStorage.getItem(NICK_KEY) || ''; } catch (e) { nick = ''; }
    var sel = 'human';
    try { sel = localStorage.getItem(TYPE_KEY) || 'human'; } catch (e2) { sel = 'human'; }
    if (isAdmin() && sel === 'admin') sel = 'admin';
    if (!isAdmin() && sel === 'admin') sel = 'human';
    var ph = isReply ? '이 스레드에 답글을 남겨 주세요.' : '투자·대출·임대 등 궁금한 점을 남겨 주세요. (예: 이 물건의 LTV·금리 가정에서 주의할 점은?)';
    return '' +
      '<form class="qa-form' + (isReply ? ' qa-form-reply' : '') + '" data-qa-form="' + (isReply ? 'reply' : 'root') + '"' +
      (isReply ? ' data-parent="' + esc(parentId || '') + '"' : '') + ' autocomplete="off" novalidate>' +
      '  <div class="qa-form-top">' +
      '    <label class="qa-f qa-f-nick"><span>닉네임</span>' +
      '      <input name="name" type="text" maxlength="' + LIMITS.name + '" value="' + esc(isReply ? '' : nick) + '" placeholder="익명" aria-label="닉네임"></label>' +
      '    <label class="qa-f qa-f-type"><span>작성자</span>' +
      '      <select name="author_type" aria-label="작성자 유형">' + typeOptions(isReply ? 'human' : sel) + '</select></label>' +
      '  </div>' +
      '  <textarea name="body" rows="' + (isReply ? 2 : 3) + '" maxlength="' + LIMITS.body + '" placeholder="' + esc(ph) + '" aria-label="질문 내용"></textarea>' +
      '  <div class="qa-form-foot">' +
      '    <span class="qa-cc" data-qa-cc>0/' + LIMITS.body + '</span>' +
      (isReply ? '' : '    <label class="qa-ai-opt" title="체크하면 등록과 동시에 딜브릿지 AI 1차 답변이 달립니다"><input type="checkbox" name="ask_ai" checked> 🤖 AI 1차 답변 함께 받기</label>') +
      '    <span class="qa-form-btns">' +
      (isReply ? '      <button type="button" class="qa-btn ghost" data-qa-act="cancel">취소</button>' : '') +
      '      <button type="submit" class="qa-btn primary">' + (isReply ? '답글 등록' : '질문 등록') + '</button>' +
      '    </span>' +
      '  </div>' +
      (isReply ? '' : '  <p class="qa-form-hint" data-qa-hint></p>') +
      '</form>';
  }

  function rootForm() { return formHTML('root', ''); }

  function badge(authorType) {
    var a = AUTHOR[authorType] || AUTHOR.human;
    return '<span class="qa-badge qa-b-' + a.cls + '">' + a.icon + ' ' + esc(a.label) + '</span>';
  }

  function itemHTML(c, depth) {
    var a = AUTHOR[c.author_type] || AUTHOR.human;
    var hidden = !!c.hidden;
    var admin = meta().is_admin;
    var cls = 'qa-item qa-t-' + a.cls + (hidden ? ' qa-hidden' : '') + (depth ? ' qa-d' + Math.min(depth, 2) : '');
    var h = '';
    h += '<div class="' + cls + '" data-id="' + esc(c.id) + '" data-type="' + esc(c.author_type) + '">';
    h += '<div class="qa-line">' + badge(c.author_type) +
      '<b class="qa-nm">' + esc(c.author_name || '익명') + '</b>' +
      '<time class="qa-when">' + esc(whenText(c.created_at)) + '</time>' +
      (c.status === 'hidden' ? '<span class="qa-chip warn">가려짐</span>' : '') +
      (c.reports > 0 && admin ? '<span class="qa-chip">신고 ' + num(c.reports, 0) + '</span>' : '') +
      (c.mod_note && admin ? '<span class="qa-chip soft" title="' + esc(c.mod_note) + '">자동처리</span>' : '') +
      '</div>';

    if (hidden && !admin) {
      h += '<div class="qa-body qa-blinded">🚫 ' + esc(c.hidden_text || '신고 누적으로 가려진 댓글입니다.') + '</div>';
    } else if (hidden && admin) {
      h += '<div class="qa-body qa-blinded-admin">🚫 ' + esc(c.hidden_text || '가려진 댓글입니다.') + ' <span class="qa-muted">(관리자 화면 — 원문 표시)</span></div>';
      h += '<div class="qa-body">' + (c.author_type === 'dealbridge_ai' ? mdToHtml(c.body) : esc(c.body).replace(/\n/g, '<br>')) + '</div>';
    } else if (c.author_type === 'dealbridge_ai') {
      h += '<div class="qa-body qa-ai-body">' + mdToHtml(c.body) + '</div>';
      h += '<div class="qa-law qa-law-ai" role="note"><b>⚠️ AI 답변 고지</b> ' + esc(meta().ai_disclaimer || AI_DISCLAIMER) + '</div>';
    } else {
      h += '<div class="qa-body">' + esc(c.body).replace(/\n/g, '<br>') + '</div>';
    }
    if (c.author_type === 'ai_assistant' && !hidden) {
      h += '<div class="qa-law qa-law-ai qa-law-slim" role="note">🤖 AI 비서 대리 작성 — ' + esc(meta().ai_disclaimer || AI_DISCLAIMER) + '</div>';
    }

    /* 상태 안내 — AI 답변 실패 */
    if (!hidden && c.ai_status === 'error' && !(c.children && c.children.length)) {
      h += '<div class="qa-mini-note">🤖 AI 답변을 만들지 못했습니다' + (admin && c.ai_note ? ' — ' + esc(c.ai_note) : '') + '. [🤖 AI 답변 받기]로 다시 시도할 수 있습니다.</div>';
    }

    if (!hidden || admin) {
      h += '<div class="qa-acts">';
      if (!hidden) {
        h += '<button type="button" class="qa-link" data-qa-act="reply" data-id="' + esc(c.id) + '">↳ 답글</button>';
        if (c.author_type !== 'dealbridge_ai' && num(c.depth, 0) < num((meta().limits || {}).depth_max, 3)) h += '<button type="button" class="qa-link" data-qa-act="ai" data-id="' + esc(c.id) + '">🤖 AI 답변 받기</button>';
        if (c.author_type !== 'dealbridge_ai') h += '<button type="button" class="qa-link" data-qa-act="report" data-id="' + esc(c.id) + '">🚩 신고</button>';
      }
      if (admin) {
        h += '<button type="button" class="qa-link adm" data-qa-act="hide" data-id="' + esc(c.id) + '" data-hide="' + (c.status === 'hidden' ? 'false' : 'true') + '">' + (c.status === 'hidden' ? '👁 숨김해제' : '🙈 숨김') + '</button>';
        h += '<button type="button" class="qa-link del" data-qa-act="del" data-id="' + esc(c.id) + '">🗑 삭제</button>';
      }
      h += '</div>';
    }
    h += '</div>';

    if (S.replyTo === c.id) {
      h += '<div class="qa-reply-wrap">' + formHTML('reply', c.id) + '</div>';
    }
    if (c.children && c.children.length) {
      h += '<div class="qa-children">';
      for (var i = 0; i < c.children.length; i++) h += itemHTML(c.children[i], depth + 1);
      h += '</div>';
    }
    return h;
  }

  function paintList() {
    var box = $('[data-qa-list]', section());
    if (!box) return;
    var cnt = $('[data-qa-count]', section());
    if (S.loading && !S.data) { box.innerHTML = '<div class="qa-empty">댓글을 불러오는 중…</div>'; }
    else if (S.error) {
      box.innerHTML = '<div class="qa-empty qa-err">댓글을 불러오지 못했습니다 — ' + esc(S.error) +
        '<div><button type="button" class="qa-btn ghost" data-qa-act="refresh">다시 시도</button></div></div>';
    } else if (!S.data || !(S.data.threads || []).length) {
      box.innerHTML = '<div class="qa-empty">아직 질문이 없습니다. 이 물건에 대한 투자·대출·임대 질문을 남겨 보세요.<br>' +
        '<span class="qa-muted">등록하면 딜브릿지 AI 1차 답변이 함께 달립니다.</span></div>';
    } else {
      var html = '';
      var th = S.data.threads || [];
      for (var i = 0; i < th.length; i++) {
        html += '<article class="qa-thread" data-thread="' + esc(th[i].id) + '">' + itemHTML(th[i], 0) + '</article>';
      }
      box.innerHTML = html;
    }
    if (cnt) cnt.textContent = String((S.data && S.data.count) || 0);
    paintMeta();
  }

  function paintMeta() {
    var hint = $('[data-qa-hint]', section());
    if (!hint) return;
    if (!S.data) { hint.innerHTML = ''; return; }
    var ai = meta().ai || {};
    if (ai.available) {
      hint.innerHTML = '🤖 등록과 동시에 <b>딜브릿지 AI</b> 1차 답변이 달리고, 아래 [🤖 AI 답변 받기]로 추가 질문도 이어갈 수 있습니다.';
    } else {
      hint.innerHTML = '🤖 <b>지금은 AI 답변을 만들 수 없습니다</b> — ' + esc(ai.message || 'AI 연결이 준비되지 않았습니다.') +
        '<br>질문·댓글 등록은 정상 동작하며, AI 답변이 필요하면 등록 후 [🤖 AI 답변 받기]를 눌러 안내되는 프롬프트를 복사해 외부 AI(Gemini·Claude·Pickle)로 물어볼 수 있습니다.';
    }
  }

  function paintNotice() {
    var box = $('[data-qa-notice]', section());
    if (!box) return;
    if (!S.notice) { box.className = 'qa-notice hidden'; box.innerHTML = ''; return; }
    box.className = 'qa-notice' + (S.noticeKind ? ' ' + S.noticeKind : '');
    box.innerHTML = esc(S.notice) +
      (S.noticePrompt ? ' <button type="button" class="qa-btn ghost" data-qa-act="copy">프롬프트 복사</button>' +
        ' <a class="qa-btn ghost" href="https://gemini.google.com/app" target="_blank" rel="noopener noreferrer">Gemini 새 창</a>' : '') +
      ' <button type="button" class="qa-ico" data-qa-act="dismiss" aria-label="안내 닫기">×</button>';
  }

  /* ───────────────────────────── 데이터 ───────────────────────────── */

  function load(force) {
    var assetId = S.assetId;
    if (!assetId) return Promise.resolve();
    if (S.supported !== true) { paintPending(); return Promise.resolve(); }
    var seq = ++S.seq;
    S.loading = true; S.error = '';
    paintList();
    return apiGet('type=comments&asset_id=' + encodeURIComponent(assetId)).then(function (j) {
      if (seq !== S.seq) return;
      S.loading = false;
      if (!j || !j.ok) {
        S.data = null;
        S.error = errMsg(j);
      } else if (!('comments' in j)) {
        /* 구 서버(v20 이전): 'type=comments' 를 모르면 자산 목록 전체(수 MB)를 돌려줍니다.
           같은 큰 응답을 다시 받지 않도록 미지원으로 표시하고 안내만 합니다. */
        S.supported = false;
        S.data = null;
        paintPending();
        return;
      } else {
        S.data = j;
        if (j.meta && j.meta.disclaimer) DISCLAIMER = j.meta.disclaimer;
        if (j.meta && j.meta.ai_disclaimer) AI_DISCLAIMER = j.meta.ai_disclaimer;
      }
      paintList();
    }).catch(function (e) {
      if (seq !== S.seq) return;
      S.loading = false; S.data = null; S.error = errMsg(null, e);
      paintList();
    });
  }

  /* ── 서버 지원 확인 — 'type=ai_status'(수백 바이트)로 Comments.gs 유무를 봅니다 ──
     구 서버에 'type=comments' 를 직접 보내면 자산 목록(현재 12.9MB·7초)이 돌아오므로,
     v20 배포 전에는 큰 요청을 아예 보내지 않습니다. */
  function probe() {
    if (S.probeP) return S.probeP;
    S.probeP = apiGet('type=ai_status').then(function (j) {
      var ok = !!(j && j.ok && j.comment_qa === true);
      S.supported = ok;
      if (ok) { try { sessionStorage.setItem(CAP_KEY, '1'); } catch (e) { /* noop */ } }
      return ok;
    }).catch(function () {
      S.supported = false;
      return false;
    });
    return S.probeP;
  }

  /** v20 이전 안내 — 입력 폼은 숨기고 '준비 중' 블록만 보여 줍니다 */
  function paintPending() {
    var box = $('[data-qa-list]', section());
    if (box) {
      box.innerHTML = '<div class="qa-empty qa-pending">💬 <b>Q&A 서버 준비 중</b> — 댓글·AI 답변은 Apps Script <b>v20</b> 배포 후 자동으로 열립니다.<br>' +
        '<span class="qa-muted">배포하신 뒤 <b>다시 확인</b>을 눌러 주세요. (사이트의 다른 기능은 그대로 동작합니다)</span>' +
        '<div><button type="button" class="qa-btn ghost" data-qa-act="retry">다시 확인</button></div></div>';
    }
    var f = $('form[data-qa-form="root"]', section());
    if (f) f.classList.add('hidden');
    var hint = $('[data-qa-hint]', section());
    if (hint) hint.innerHTML = '';
    var cnt = $('[data-qa-count]', section());
    if (cnt) cnt.textContent = '0';
  }

  /** 지원 여부를 확인한 뒤 준비되면 목록을 불러옵니다 */
  function ensureSupport() {
    if (S.supported === true) {
      var f0 = $('form[data-qa-form="root"]', section());
      if (f0) f0.classList.remove('hidden');
      load(true);
      return;
    }
    if (S.supported === false) { paintPending(); return; }
    paintPending();
    probe().then(function (ok) {
      if (!section()) return;
      if (!ok) { paintPending(); return; }
      var f = $('form[data-qa-form="root"]', section());
      if (f) f.classList.remove('hidden');
      if (S.assetId) load(true);
    });
  }

  function readForm(form) {
    var el = function (n) { return form.querySelector('[name="' + n + '"]'); };
    var nameEl = el('name'), typeEl = el('author_type'), bodyEl = el('body'), aiEl = el('ask_ai');
    return {
      name: txt(nameEl && nameEl.value).slice(0, LIMITS.name),
      author_type: String((typeEl && typeEl.value) || 'human'),
      body: String((bodyEl && bodyEl.value) || ''),
      ask_ai: !!(aiEl && aiEl.checked)
    };
  }

  function submitForm(form) {
    if (S.busy) return;
    if (S.supported !== true) { setNotice('Q&A 서버 준비 중입니다 — Apps Script v20 배포 후 등록할 수 있습니다.', 'warn'); return; }
    var mode = form.getAttribute('data-qa-form');
    var parent = form.getAttribute('data-parent') || '';
    var v = readForm(form);
    var body = v.body.replace(/\r\n?/g, '\n').trim();
    if (body.length < LIMITS.bodyMin) { setNotice('내용을 2자 이상 입력해 주세요.', 'warn'); return; }
    if (body.length > LIMITS.body) { setNotice('본문은 ' + LIMITS.body + '자까지 쓸 수 있습니다.', 'warn'); return; }
    if (v.author_type === 'ai_assistant' && !v.name) { setNotice('AI 비서로 등록하려면 표시 이름이 필요합니다(예: "김OO님 AI 비서").', 'warn'); return; }

    try { localStorage.setItem(NICK_KEY, v.name); localStorage.setItem(TYPE_KEY, v.author_type); } catch (e) { /* noop */ }

    S.busy = true;
    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.setAttribute('data-label', btn.textContent); btn.textContent = mode === 'reply' ? '등록 중…' : '등록 중…'; }

    apiPost({
      action: 'comment_add',
      asset_id: S.assetId,
      parent_id: parent,
      author_type: v.author_type,
      author_name: v.name,
      body: body,
      ask_ai: mode === 'root' ? v.ask_ai : false,
      source: 'web'
    }).then(function (j) {
      S.busy = false;
      if (btn) { btn.disabled = false; btn.textContent = btn.getAttribute('data-label') || '등록'; }
      if (!j || !j.ok) { setNotice(errMsg(j), 'warn'); return; }
      S.replyTo = '';
      setNotice(j.moderation ? '등록했습니다. (' + j.moderation + ')' : '등록했습니다.', 'ok');
      if (j.ai && j.ai.ok) setNotice('등록했고 딜브릿지 AI 1차 답변을 달았습니다.', 'ok');
      else if (j.ai && !j.ai.ok) {
        setNotice('질문은 등록했습니다. AI 답변은 만들지 못했습니다 — ' + (j.ai.message || errMsg({ code: j.ai.code })), 'warn', j.ai.prompt || '');
      }
      return load(true).then(function () { focusThread(j.id); });
    }).catch(function (e) {
      S.busy = false;
      if (btn) { btn.disabled = false; btn.textContent = btn.getAttribute('data-label') || '등록'; }
      setNotice(errMsg(null, e), 'warn');
    });
  }

  function focusThread(id) {
    if (!id || !section()) return;
    var el = section().querySelector('.qa-item[data-id="' + String(id).replace(/"/g, '') + '"]');
    if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'nearest' }); } catch (e) { /* noop */ } }
  }

  function setNotice(msg, kind, prompt) {
    S.notice = msg || '';
    S.noticeKind = kind || '';
    S.noticePrompt = prompt || '';
    paintNotice();
  }

  function actAi(id) {
    if (S.busy) return;
    S.busy = true;
    setNotice('딜브릿지 AI가 답변을 작성하고 있습니다…', 'ok');
    apiPost({ action: 'comment_ai', asset_id: S.assetId, comment_id: id }).then(function (j) {
      S.busy = false;
      if (!j || !j.ok) {
        setNotice('AI 답변을 만들지 못했습니다 — ' + errMsg(j), 'warn', (j && j.prompt) || '');
        load(true);
        return;
      }
      setNotice('AI 답변을 달았습니다. 아래 스레드에서 확인하세요.', 'ok');
      load(true);
    }).catch(function (e) {
      S.busy = false;
      setNotice(errMsg(null, e), 'warn');
    });
  }

  function actReport(id) {
    apiPost({ action: 'comment_report', asset_id: S.assetId, id: id }).then(function (j) {
      if (!j || !j.ok) {
        if (j && j.error === 'already_reported') setNotice('이미 신고한 글입니다.', 'warn');
        else setNotice(errMsg(j), 'warn');
        return;
      }
      var th = num(j.threshold, 3);
      setNotice(j.hidden
        ? '신고가 ' + th + '건 누적되어 이 글을 가렸습니다. 관리자 검토 후 처리됩니다.'
        : '신고했습니다(' + num(j.reports, 1) + '/' + th + '). ' + th + '건이 모이면 자동으로 가려집니다.', 'ok');
      load(true);
    }).catch(function (e) { setNotice(errMsg(null, e), 'warn'); });
  }

  function actHide(id, hide) {
    apiPost({ action: 'comment_hide', asset_id: S.assetId, id: id, hide: !!hide }).then(function (j) {
      if (!j || !j.ok) { setNotice(errMsg(j), 'warn'); return; }
      setNotice(hide ? '댓글을 가렸습니다.' : '가림을 해제했습니다.', 'ok');
      load(true);
    }).catch(function (e) { setNotice(errMsg(null, e), 'warn'); });
  }

  function actDelete(id) {
    if (!window.confirm('이 댓글과 달린 답글을 삭제할까요? (행은 감사 기록으로 남습니다)')) return;
    apiPost({ action: 'comment_delete', asset_id: S.assetId, id: id }).then(function (j) {
      if (!j || !j.ok) { setNotice(errMsg(j), 'warn'); return; }
      setNotice('삭제했습니다.', 'ok');
      load(true);
    }).catch(function (e) { setNotice(errMsg(null, e), 'warn'); });
  }

  function copyText(t) {
    if (!t) return Promise.resolve(false);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return false; });
    }
    try {
      var ta = document.createElement('textarea');
      ta.value = t; ta.style.position = 'fixed'; ta.style.top = '-1000px';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      return Promise.resolve(ok);
    } catch (e) { return Promise.resolve(false); }
  }

  /* ───────────────────────────── 이벤트 ───────────────────────────── */

  function bind(root) {
    root.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var btn = t.closest('[data-qa-act]');
      if (!btn || !root.contains(btn)) return;
      var act = btn.getAttribute('data-qa-act');
      var id = btn.getAttribute('data-id') || '';
      if (act === 'refresh') { e.preventDefault(); if (S.supported === true) load(true); else { S.probeP = null; S.supported = null; ensureSupport(); } return; }
      if (act === 'retry') { e.preventDefault(); S.probeP = null; S.supported = null; ensureSupport(); return; }
      if (act === 'reply') {
        e.preventDefault();
        S.replyTo = (S.replyTo === id) ? '' : id;
        paintList();
        var f = root.querySelector('.qa-form-reply textarea');
        if (f) { try { f.focus(); } catch (e2) { /* noop */ } }
        return;
      }
      if (act === 'cancel') {
        e.preventDefault(); S.replyTo = ''; paintList(); return;
      }
      if (act === 'ai') { e.preventDefault(); actAi(id); return; }
      if (act === 'report') { e.preventDefault(); actReport(id); return; }
      if (act === 'hide') { e.preventDefault(); actHide(id, btn.getAttribute('data-hide') === 'true'); return; }
      if (act === 'del') { e.preventDefault(); actDelete(id); return; }
      if (act === 'copy') {
        e.preventDefault();
        copyText(S.noticePrompt).then(function (ok) {
          setNotice(ok ? '프롬프트를 복사했습니다. Gemini·Claude·Pickle 대화창에 붙여넣으세요.' : '복사하지 못했습니다. 본문을 직접 선택해 복사해 주세요.', ok ? 'ok' : 'warn', S.noticePrompt);
        });
        return;
      }
      if (act === 'dismiss') { e.preventDefault(); setNotice(''); return; }
    });

    root.addEventListener('submit', function (e) {
      var f = e.target;
      if (!f || !f.getAttribute || !f.getAttribute('data-qa-form')) return;
      e.preventDefault();
      submitForm(f);
    });

    root.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || t.tagName !== 'TEXTAREA') return;
      var cc = t.parentNode.querySelector('[data-qa-cc]');
      if (cc) cc.textContent = String(t.value.length) + '/' + LIMITS.body;
    });

    root.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !t.name || t.name !== 'author_type') return;
      var form = t.form;
      var nameEl = form && form.querySelector('[name="name"]');
      if (!nameEl) return;
      if (t.value === 'ai_assistant' && !txt(nameEl.value)) nameEl.value = 'AI 비서';
      if (t.value === 'admin' && !txt(nameEl.value)) nameEl.value = '관리자';
    });
  }

  /* ───────────────────────────── 붙이기 ───────────────────────────── */

  /** 사내 전용 화면(투자자 Pool·행정·관리자)에서는 Q&A 를 붙이지 않습니다 */
  function internalContext() {
    var b = document.body;
    if (!b || !b.classList) return false;
    return b.classList.contains('view-pool') || b.classList.contains('view-adminhq') || b.classList.contains('view-admin');
  }

  function selectedAsset() {
    var st = window.naiMap && window.naiMap.state;
    if (!st || !st.selectedId || !st.index) return null;
    return st.index[st.selectedId] || null;
  }

  /** 수요 핀(TR·SI)은 공개 물건이 아니므로 제외 */
  function publicAsset(a) {
    if (!a || !a.id) return false;
    var s = String(a.sector || '');
    if (s === 'tr' || s === 'si') return false;
    return true;
  }

  /** 🤖 AI 채팅 · 💬 문의는 우측 패널이 아니라 모달(#qaModal)에 붙입니다 (2026-12-08 지시). */
  function modalHost() {
    var m = $('#qaModal');
    if (!m || m.classList.contains('hidden')) return null;
    return $('#qaModalBody');
  }

  function detach() {
    var el = section();
    if (el && el.parentNode) el.parentNode.removeChild(el);
    S.data = null; S.assetId = ''; S.notice = ''; S.replyTo = '';
  }

  function mount() {
    if (internalContext()) { detach(); return; }
    /* 모달이 열려 있을 때만 그립니다 — 패널에는 입력창을 두지 않습니다 */
    var host = modalHost();
    if (!host) { detach(); return; }
    /* 보기 모드에서만 — '신규 물건 추가'·'수정' 폼에는 붙이지 않습니다 */
    var st = window.naiMap && window.naiMap.state;
    if (st && st.panelMode && st.panelMode !== 'view') { detach(); return; }
    var a = selectedAsset();
    if (!publicAsset(a)) { detach(); return; }

    var cur = section();
    if (cur && cur.getAttribute('data-qa-asset') === String(a.id) && host.contains(cur)) return;
    if (cur && cur.parentNode) cur.parentNode.removeChild(cur);

    S.assetId = String(a.id);
    S.asset = a;
    S.data = null; S.error = ''; S.replyTo = ''; S.notice = ''; S.noticeKind = ''; S.noticePrompt = '';
    host.insertAdjacentHTML('beforeend', buildShell(a));
    var root = section();
    if (!root) return;
    bind(root);
    paintNotice();
    if (S.supported === true) load(true);
    else ensureSupport();
    /* 열자마자 바로 쓸 수 있게 입력칸으로 초점 */
    setTimeout(function () {
      var ta = root.querySelector('textarea[name="body"]');
      if (ta && !root.querySelector('.qa-list .qa-item')) { try { ta.focus(); } catch (e) { /* noop */ } }
    }, 80);
  }

  function start() {
    try { if (sessionStorage.getItem(CAP_KEY) === '1') S.supported = true; } catch (e) { /* noop */ }
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () {
        if (start._t) return;
        start._t = setTimeout(function () { start._t = 0; try { mount(); } catch (e) { /* noop */ } }, 80);
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
    setInterval(function () {
      try { mount(); } catch (e) { /* noop */ }
    }, 1200);
    mount();
  }

  /* ───────────────────────────── 공개 API ───────────────────────────── */
  window.NAI_QA = {
    mount: mount,
    open: function () { try { mount(); } catch (e) { /* noop */ } },
    detach: detach,
    reload: function () { return load(true); },
    state: S,
    disclaimer: DISCLAIMER,
    aiRules: AI_RULES,
    mdToHtml: mdToHtml,
    esc: esc
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
