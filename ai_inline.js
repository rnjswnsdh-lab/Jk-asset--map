/* =============================================================================
   딜브릿지 (DealBridge) — ai_inline.js  (딜브릿지 창 내 인라인 AI 분석, 2026-11-29 초안)
   -----------------------------------------------------------------------------
   · 기존 ai.js 의 ✨ AI 심층분석(Pickle)·바깥 AI(모두의 AI 3종) CTA 는 그대로 두고,
     같은 자리에 [⚡ 인라인 AI 분석] 버튼을 더합니다. (ai.js 수정 없이 동작)
     ★ 2026-12-15 — 바깥 AI 버튼을 Gemini·Claude 에서 모두의 AI(에이닷올·톡톡박사·이음큐브)로
       바꿨고, 피클 버튼은 모바일 전용 차단을 풀었습니다(PC Mac/Windows 앱용으로 프롬프트 복사 + pickle.com 열기).
   · 누르면 새 탭을 열지 않고, 현재 물건(또는 AI 매칭 조건) 프롬프트가 채워진
     패널에서 바로 질의 → 마크다운·표로 렌더링합니다.
   · 서버는 Apps Script AiProxy.gs (ai_analyze). 키가 없거나 서버 미배포면
     ok:false(code:'no_api_key' 등) 를 받아 "프롬프트 복사 + 모두의 AI 새 창"
     폴백을 그대로 안내합니다. (기존 방식 유지 = 실패해도 일은 굴러감)
   · 공개 API
       NAI_AI_INLINE.open({prompt, title, scope, assetId})  패널 열기(+바로 실행 옵션)
       NAI_AI_INLINE.ask(prompt, {scope, mode, system})     Promise<{ok, text|message, ...}>
       NAI_AI_INLINE.status()                               Promise<{ok, text:{gemini,anthropic}, ...}>
       NAI_AI_INLINE.isReady()                              서버 호출 가능 여부(캐시)
       NAI_AI_INLINE.mount()                                버튼 주입 재실행
   · 스타일: ai_inline.css (같이 추가)
   · 적용: ai_inline.patch.md
   ========================================================================== */
(function () {
  'use strict';

  var CFG = window.NAI_MAP_CONFIG || {};
  var TOKEN_KEY = (CFG.STORAGE_PREFIX || 'nai-map') + ':token:v1';
  var MAX_CHARS = 16000;

  var S = {
    mounted: false,
    busy: false,
    status: null,          /* null=미확인, {ok,...} */
    statusAt: 0,
    last: null,            /* 마지막 {prompt, text, provider, model, ms} */
    timer: null,
    abort: null,
    ctx: { title: '', scope: 'detail', assetId: '' }
  };

  /* ───────────────────────────── util ───────────────────────────── */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function txt(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function token() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function syncUrl() { return String(CFG.SYNC_URL || '').trim(); }
  function isMobile() {
    return /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(navigator.userAgent || '');
  }
  function toast(msg, isErr) {
    if (window.naiToast) { try { window.naiToast(msg, isErr); return; } catch (e) { /* noop */ } }
    var el = $('#toast');
    if (!el) { return; }
    el.textContent = msg;
    el.className = 'toast' + (isErr ? ' err' : '');
    setTimeout(function () { el.classList.add('hidden'); }, 3200);
  }
  function copyText(t) {
    if (!t) return Promise.resolve(false);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return legacyCopy(t); });
    }
    return Promise.resolve(legacyCopy(t));
  }
  function legacyCopy(t) {
    try {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  }
  function nowLabel() {
    var d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
  }

  /* ───────────────────────────── 현재 물건·프롬프트 ───────────────────────────── */
  function currentAsset() {
    try {
      var st = window.naiMap && window.naiMap.state;
      if (!st || !st.selectedId || !st.index) return null;
      return st.index[st.selectedId] || null;
    } catch (e) { return null; }
  }

  /** scope: 'detail' | 'match' | 'mass' | 'free' */
  function promptFor(scope) {
    try {
      if (scope === 'match' && window.NAI_AI && window.NAI_AI.matchPrompt) return window.NAI_AI.matchPrompt();
      if (window.NAI_AI && window.NAI_AI.detailPrompt) {
        var a = currentAsset();
        if (a) return window.NAI_AI.detailPrompt(a);
      }
    } catch (e) { /* noop */ }
    return '';
  }

  function contextTitle(scope) {
    if (scope === 'match') return 'AI 매물 매칭 · 후보 심층검토';
    var a = currentAsset();
    if (a && a.name) return String(a.name);
    return '자유 질의';
  }

  /* ───────────────────────────── 서버 호출 ───────────────────────────── */
  function post(payload) {
    var url = syncUrl();
    if (!url) return Promise.reject({ code: 'no_server', message: 'config.js 의 SYNC_URL 이 비어 있어 서버 AI 를 쓸 수 없습니다.' });
    var t = token();
    if (!t) return Promise.reject({ code: 'no_token', message: '접속 세션이 없습니다. 접속코드로 다시 로그인해 주세요.' });
    var body = Object.assign({ token: t }, payload);
    var opt = {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    };
    if (window.AbortController) {
      S.abort = new AbortController();
      opt.signal = S.abort.signal;
    }
    return fetch(url, opt).then(function (r) {
      if (!r.ok) throw { code: 'http_' + r.status, message: '서버 응답 오류(HTTP ' + r.status + ')' };
      return r.json();
    }).then(function (j) {
      if (!j) throw { code: 'bad_response', message: '서버 응답을 읽지 못했습니다.' };
      return j;
    }).catch(function (e) {
      if (e && e.name === 'AbortError') throw { code: 'aborted', message: '요청을 취소했습니다.' };
      if (e && e.code) throw e;
      throw { code: 'network', message: '서버에 닿지 못했습니다(네트워크·배포 주소 확인).' };
    });
  }

  /** 서버 응답 정규화 — 구버전 서버는 `{ok:false, error:'unknown_action'}` 처럼 code 없이 옵니다 */
  function normalize(j) {
    if (!j) return { ok: false, code: 'bad_response', message: '서버 응답을 읽지 못했습니다.' };
    if (!j.ok && !j.code && j.error) j.code = String(j.error);
    return j;
  }

  /** 서버 AI 연결 상태 — 30초 캐시 */
  function status() {
    var fresh = S.status && (Date.now() - S.statusAt < 30000);
    if (fresh) return Promise.resolve(S.status);
    return post({ action: 'ai_status' }).then(function (j) {
      j = normalize(j);
      S.status = j && j.ok ? j : { ok: false, code: (j && j.code) || 'error', message: (j && j.message) || '' };
      S.statusAt = Date.now();
      return S.status;
    }).catch(function (e) {
      S.status = { ok: false, code: e.code || 'error', message: e.message || '' };
      S.statusAt = Date.now();
      return S.status;
    });
  }

  function isReady() {
    return !!(S.status && S.status.ok && S.status.allowed !== false &&
      ((S.status.text && (S.status.text.gemini || S.status.text.anthropic)) || S.status.image));
  }

  /**
   * 텍스트 분석 호출. 실패해도 reject 하지 않고 {ok:false, code, message} 로 돌려줍니다
   * (프런트가 항상 폴백 UI 를 그릴 수 있게).
   */
  function ask(prompt, opt) {
    opt = opt || {};
    var p = String(prompt || '').trim();
    if (!p) return Promise.resolve({ ok: false, code: 'bad_request', message: '분석할 내용이 없습니다. 물건을 먼저 선택하거나 질문을 입력하세요.' });
    if (p.length > MAX_CHARS) p = p.slice(0, MAX_CHARS);
    return post({
      action: 'ai_analyze',
      prompt: p,
      provider: opt.provider || 'auto',
      mode: opt.mode || (opt.scope === 'mass' ? 'mass' : 'deal'),
      system: opt.system || '',
      scope: opt.scope || 'detail',
      asset_id: opt.assetId || ''
    }).then(function (j) {
      return normalize(j);
    }).catch(function (e) {
      return { ok: false, code: e.code || 'error', message: e.message || String(e) };
    });
  }

  /** 조감도/투시도 이미지 생성 — 실패 시 {ok:false,...} */
  function renderMass(payload) {
    return post(Object.assign({ action: 'ai_render_mass' }, payload || {})).then(normalize).catch(function (e) {
      return { ok: false, code: e.code || 'error', message: e.message || String(e) };
    });
  }

  /* ───────────────────────────── 마크다운 → HTML ───────────────────────────── */
  /* 안전 원칙: 먼저 전부 escape 한 뒤, 우리가 만든 태그만 넣습니다. 원문 HTML 은 실행되지 않습니다. */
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
    /* 코드 안의 | 는 살립니다 */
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
    function flushPara() {
      if (!para.length) return;
      out.push('<p>' + inlineMd(para.join(' ')) + '</p>');
      para = [];
    }
    while (i < lines.length) {
      var line = lines[i];
      /* 코드 블록 */
      if (/^\s*```/.test(line)) {
        flushPara();
        var lang = line.replace(/^\s*```/, '').trim();
        var buf = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { buf.push(lines[i]); i++; }
        i++;
        out.push('<pre class="aii-code"' + (lang ? ' data-lang="' + esc(lang) + '"' : '') + '><code>' + esc(buf.join('\n')) + '</code></pre>');
        continue;
      }
      /* 표: 헤더 줄 + 구분 줄 */
      if (/\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1]) && /\|/.test(lines[i + 1])) {
        flushPara();
        var head = splitRow(line);
        i += 2;
        var body = [];
        while (i < lines.length && /\|/.test(lines[i]) && String(lines[i]).trim() !== '') { body.push(splitRow(lines[i])); i++; }
        var h = '<div class="aii-table-wrap"><table class="aii-table"><thead><tr>' +
          head.map(function (c) { return '<th>' + inlineMd(c) + '</th>'; }).join('') + '</tr></thead><tbody>';
        body.forEach(function (r) {
          h += '<tr>' + head.map(function (_, ci) { return '<td>' + inlineMd(r[ci] || '') + '</td>'; }).join('') + '</tr>';
        });
        h += '</tbody></table></div>';
        out.push(h);
        continue;
      }
      /* 제목 */
      var hd = line.match(/^(#{1,4})\s+(.*)$/);
      if (hd) {
        flushPara();
        var lvl = Math.min(4, hd[1].length) + 2;   /* 패널 안에서는 h3~h6 */
        out.push('<h' + lvl + ' class="aii-h">' + inlineMd(hd[2]) + '</h' + lvl + '>');
        i++; continue;
      }
      /* 구분선 */
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flushPara(); out.push('<hr>'); i++; continue; }
      /* 인용 */
      if (/^\s*>\s?/.test(line)) {
        flushPara();
        var q = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
        out.push('<blockquote>' + inlineMd(q.join(' ')) + '</blockquote>');
        continue;
      }
      /* 목록 (ul/ol) */
      if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
        flushPara();
        var ordered = /^\s*\d+[.)]\s+/.test(line);
        var items = [];
        while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/, ''));
          i++;
        }
        out.push('<' + (ordered ? 'ol' : 'ul') + '>' + items.map(function (it) { return '<li>' + inlineMd(it) + '</li>'; }).join('') + '</' + (ordered ? 'ol' : 'ul') + '>');
        continue;
      }
      /* 빈 줄 */
      if (String(line).trim() === '') { flushPara(); i++; continue; }
      para.push(String(line).trim());
      i++;
    }
    flushPara();
    return out.join('\n');
  }

  /* ───────────────────────────── 패널 ───────────────────────────── */
  function ensurePanel() {
    var root = $('#aiInlineRoot');
    if (root) return root;
    root = document.createElement('div');
    root.id = 'aiInlineRoot';
    root.className = 'aii-overlay hidden';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'aiiTitle');
    root.innerHTML = [
      '<div class="aii-panel">',
      '  <div class="aii-head">',
      '    <div class="aii-head-t">',
      '      <span class="aii-spark" aria-hidden="true">✨</span>',
      '      <h3 id="aiiTitle">인라인 AI 분석</h3>',
      '      <span class="aii-ctx" id="aiiCtx"></span>',
      '    </div>',
      '    <div class="aii-head-r">',
      '      <span class="aii-status" id="aiiStatus" title="서버 AI 연결 상태">연결 확인 중…</span>',
      '      <button type="button" class="aii-x" id="aiiClose" data-close aria-label="닫기">×</button>',
      '    </div>',
      '  </div>',
      '  <div class="aii-note">물건 스펙·매스 스터디 수치를 서버 AI(Gemini)로 보내 이 창에서 바로 분석합니다. ',
      '    서버 AI가 꺼져 있으면 프롬프트를 복사해 모두의 AI(에이닷올·톡톡박사·이음큐브)나 피클에서 이어가면 됩니다.',
      '    확인된 사실과 추정을 구분해 표시하고, 수치는 가정을 밝힙니다.</div>',
      '  <div class="aii-row">',
      '    <label class="aii-lbl" for="aiiPrompt">질의·프롬프트</label>',
      '    <span class="aii-len" id="aiiLen">0자</span>',
      '  </div>',
      '  <textarea id="aiiPrompt" class="aii-input" spellcheck="false" placeholder="예) 이 물건을 매수자 관점에서 3줄로 평가하고, 실사 확인 항목 5개를 표로 정리해 주세요."></textarea>',
      '  <div class="aii-actions">',
      '    <button type="button" class="aii-btn main" id="aiiRun">⚡ 분석 실행</button>',
      '    <button type="button" class="aii-btn" id="aiiStop" hidden>■ 중지</button>',
      '    <label class="aii-sel"><span>AI</span><select id="aiiProvider"><option value="auto">자동</option><option value="gemini">Gemini</option><option value="anthropic">Claude</option></select></label>',
      '    <button type="button" class="aii-btn ghost" id="aiiCopy">프롬프트 복사</button>',
      '    <button type="button" class="aii-btn ghost" id="aiiAdot" title="모두의 AI · 에이닷올(SKT) — 프롬프트를 복사하고 새 창을 엽니다">에이닷올 ↗</button>',
      '    <button type="button" class="aii-btn ghost" id="aiiKakao" title="모두의 AI · 톡톡박사(카카오) — 프롬프트를 복사하고 새 창을 엽니다">톡톡박사 ↗</button>',
      '    <button type="button" class="aii-btn ghost" id="aiiKt" title="모두의 AI · 이음큐브(KT) — 프롬프트를 복사하고 새 창을 엽니다">이음큐브 ↗</button>',
      '    <button type="button" class="aii-btn ghost" id="aiiPickle" title="피클(Pickle) — 모바일·PC(Mac/Windows 앱) 모두 지원. 프롬프트를 복사하고 pickle.com(앱 다운로드·안내)을 엽니다">✨ Pickle ↗</button>',
      '  </div>',
      '  <div class="aii-meta" id="aiiMeta"></div>',
      '  <div class="aii-result" id="aiiResult">',
      '    <div class="aii-empty">왼쪽(위) 프롬프트를 확인하고 <b>⚡ 분석 실행</b>을 누르면 결과가 여기에 표로 정리됩니다.<br>',
      '      서버 AI가 꺼져 있으면 <b>프롬프트 복사 → 모두의 AI(에이닷올·톡톡박사·이음큐브)·피클 새 창</b> 폴백을 그대로 쓰시면 됩니다.</div>',
      '  </div>',
      '  <div class="aii-foot">',
      '    <span>결과는 참고용 분석입니다. 투자 판단 전 원문·공시로 재확인하세요.</span>',
      '    <span class="aii-time" id="aiiTime"></span>',
      '  </div>',
      '</div>'
    ].join('\n');
    document.body.appendChild(root);

    root.addEventListener('click', function (e) {
      if (e.target === root) close();
    });
    $('#aiiClose', root).addEventListener('click', close);
    $('#aiiRun', root).addEventListener('click', function () { run(); });
    $('#aiiStop', root).addEventListener('click', function () {
      if (S.abort) { try { S.abort.abort(); } catch (e) { /* noop */ } }
    });
    $('#aiiCopy', root).addEventListener('click', function () {
      copyText($('#aiiPrompt', root).value).then(function (ok) {
        toast(ok ? '프롬프트를 복사했습니다. 열린 창에 붙여넣기(Ctrl+V) 하세요.' : '복사가 차단되었습니다 — 자물쇠 아이콘에서 클립보드 권한을 허용하세요.', !ok);
      });
    });
    /* 바깥 AI — 모두의 AI 3종 (2026-12-15) */
    $('#aiiAdot', root).addEventListener('click', function () { openExternal('adot'); });
    $('#aiiKakao', root).addEventListener('click', function () { openExternal('kakao'); });
    $('#aiiKt', root).addEventListener('click', function () { openExternal('kt'); });
    /* 피클 — 모바일·PC 공통: 프롬프트 복사 + pickle.com(앱 다운로드·안내) 새 창 */
    $('#aiiPickle', root).addEventListener('click', function () {
      var u = (window.NAI_AI && window.NAI_AI.pickleUrl) ? window.NAI_AI.pickleUrl() : 'https://pickle.com';
      var text = $('#aiiPrompt', root) ? $('#aiiPrompt', root).value : '';
      var win = null;
      try { win = window.open(u, 'oaabPickle'); } catch (e) { win = null; }
      try { if (win) win.opener = null; } catch (e2) { /* noop */ }
      copyText(text).then(function (ok) {
        if (ok) toast('프롬프트가 복사되었습니다 — 피클 대화창에 붙여넣기(Ctrl+V) 하세요');
        else toast('복사가 차단되었습니다 — 피클 대화창에서 물건명으로 다시 물어보세요.', true);
        if (!win) toast('새 창이 차단되었습니다 — pickle.com 을 직접 열어 붙여넣기(Ctrl+V) 하세요.', true);
      });
    });
    $('#aiiPrompt', root).addEventListener('input', function () {
      $('#aiiLen', root).textContent = $('#aiiPrompt', root).value.length.toLocaleString('ko-KR') + '자';
    });
    document.addEventListener('keydown', function (e) {
      if (!S.open) return;
      if (e.key === 'Escape' && !S.busy) close();
    });
    return root;
  }

  /* 바깥 AI — 모두의 AI 3종 (2026-12-15 정식 오픈 · 전 국민 무료). 참고 허브: https://ai4all.go.kr */
  var MOAI = {
    adot:  { name: '에이닷올(SKT)',   url: 'https://all.adot.ai',       win: 'oaabAdot' },
    kakao: { name: '톡톡박사(카카오)', url: 'https://ai4all.kakao.com',  win: 'oaabKakao' },
    kt:    { name: '이음큐브(KT)',    url: 'https://ai.daum.net/moai', win: 'oaabKT' }
  };
  function openExternal(key) {
    var p = MOAI[key];
    if (!p) return;
    var text = $('#aiiPrompt') ? $('#aiiPrompt').value : '';
    var win = null;
    try { win = window.open(p.url, p.win); } catch (e) { win = null; }
    try { if (win) win.opener = null; } catch (e2) { /* noop */ }
    copyText(text).then(function (ok) {
      if (ok) toast('프롬프트가 복사되었습니다 — 대화창에 붙여넣기(Ctrl+V) 하세요');
      else toast('복사가 차단되었습니다 — 자물쇠 아이콘에서 클립보드 권한을 허용하세요.', true);
      if (!win) toast('새 창이 차단되었습니다 — ' + p.name + '을(를) 직접 열어 붙여넣기(Ctrl+V) 하세요.', true);
    });
  }

  function open(opt) {
    opt = opt || {};
    ensurePanel();
    var root = $('#aiInlineRoot');
    S.ctx = { title: opt.title || '', scope: opt.scope || 'detail', assetId: opt.assetId || '' };
    var prompt = opt.prompt;
    if (prompt === undefined) prompt = promptFor(S.ctx.scope);
    var ta = $('#aiiPrompt', root);
    if (prompt) ta.value = prompt;
    ta.dispatchEvent(new Event('input'));
    $('#aiiCtx', root).textContent = S.ctx.title || contextTitle(S.ctx.scope);
    $('#aiiMeta', root).innerHTML = '';
    if (!S.last || (S.last.prompt !== ta.value)) {
      $('#aiiResult', root).innerHTML = '<div class="aii-empty">프롬프트를 확인하고 <b>⚡ 분석 실행</b>을 누르세요. ' +
        '서버 AI가 꺼져 있으면 프롬프트 복사 → 모두의 AI(에이닷올·톡톡박사·이음큐브)·피클 새 창으로 그대로 진행할 수 있습니다.</div>';
    }
    root.classList.remove('hidden');
    S.open = true;
    document.body.classList.add('aii-body-lock');
    paintStatus();
    setTimeout(function () { try { ta.focus(); } catch (e) { /* noop */ } }, 30);
    if (opt.autoRun && ta.value) run();
    return root;
  }

  function close() {
    var root = $('#aiInlineRoot');
    if (!root) return;
    root.classList.add('hidden');
    S.open = false;
    document.body.classList.remove('aii-body-lock');
    if (S.busy && S.abort) { try { S.abort.abort(); } catch (e) { /* noop */ } }
  }

  function paintStatus() {
    var el = $('#aiiStatus');
    if (!el) return;
    if (!syncUrl()) { el.textContent = '서버 미설정'; el.className = 'aii-status off'; el.title = 'config.js SYNC_URL 이 비어 있습니다 — 외부 창 폴백만 가능'; return; }
    el.textContent = '연결 확인 중…'; el.className = 'aii-status wait';
    status().then(function (st) {
      if (!st || st.ok === false) {
        var code = st && st.code;
        var notYet = (code === 'no_server' || code === 'network' || code === 'unknown_action');
        el.textContent = notYet ? '서버 미배포'
          : (code === 'no_api_key' ? '키 미등록'
          : ((code === 'unauthorized' || code === 'forbidden') ? '권한 없음' : '연결 불가'));
        el.className = 'aii-status off';
        el.title = (st && st.message) || (notYet ? 'Apps Script 에 AiProxy.gs 를 추가하고 v17 로 배포하면 켜집니다(프롬프트 복사 폴백은 그대로 사용 가능).' : '');
        return;
      }
      var t = st.text || {};
      var on = [];
      if (t.gemini) on.push('Gemini');
      if (t.anthropic) on.push('Claude');
      if (on.length) {
        el.textContent = '연결됨 · ' + on.join('+');
        el.className = 'aii-status on';
        el.title = '모델 ' + ((st.model && st.model.gemini) || '') + ' · 오늘 한도 ' + ((st.limits && st.limits.text) || '-');
      } else {
        el.textContent = '키 미등록';
        el.className = 'aii-status off';
        el.title = 'Apps Script 스크립트 속성에 GEMINI_API_KEY 를 넣고 새 버전 배포하면 켜집니다.';
      }
    });
  }

  /* ───────────────────────────── 실행 ───────────────────────────── */
  function setBusy(on) {
    S.busy = on;
    var run = $('#aiiRun'), stop = $('#aiiStop'), root = $('#aiInlineRoot');
    if (run) { run.disabled = on; run.textContent = on ? '분석 중…' : '⚡ 분석 실행'; }
    if (stop) stop.hidden = !on;
    if (root) root.classList.toggle('aii-busy', on);
  }

  function run() {
    if (S.busy) return;
    var ta = $('#aiiPrompt');
    var prompt = ta ? ta.value.trim() : '';
    if (!prompt) { toast('질의 또는 프롬프트를 입력하세요.', true); return; }
    var res = $('#aiiResult'), meta = $('#aiiMeta');
    setBusy(true);
    var t0 = Date.now();
    var secs = 0;
    res.innerHTML = '<div class="aii-loading"><span class="aii-dots"><i></i><i></i><i></i></span> AI가 분석 중입니다… <span id="aiiSec">0</span>초' +
      '<div class="aii-loading-sub">보통 10~40초 걸립니다. 길면 [■ 중지] 후 프롬프트 복사 폴백을 쓰세요.</div></div>';
    meta.textContent = '';
    S.timer = setInterval(function () {
      secs = Math.round((Date.now() - t0) / 1000);
      var s = $('#aiiSec'); if (s) s.textContent = secs;
      var tt = $('#aiiTime'); if (tt) tt.textContent = '';
    }, 500);

    ask(prompt, { scope: S.ctx.scope, assetId: S.ctx.assetId, provider: ($('#aiiProvider') || {}).value || 'auto' })
      .then(function (j) {
        clearInterval(S.timer); setBusy(false);
        var ms = (Date.now() - t0);
        if (j && j.ok) {
          var when = nowLabel();
          S.last = { prompt: prompt, text: j.text, provider: j.provider, model: j.model, ms: j.ms || ms };
          meta.innerHTML = '<span class="aii-chip on">' + esc(j.provider || 'AI') + '</span>' +
            '<span class="aii-chip">' + esc(j.model || '') + '</span>' +
            '<span class="aii-chip">' + Math.round((j.ms || ms) / 100) / 10 + '초</span>' +
            '<button type="button" class="aii-mini" id="aiiCopyResult">결과 복사</button>' +
            '<button type="button" class="aii-mini" id="aiiDl">.md 저장</button>';
          res.innerHTML = '<div class="aii-md">' + mdToHtml(j.text) + '</div>';
          var cr = $('#aiiCopyResult');
          if (cr) cr.addEventListener('click', function () {
            copyText(j.text).then(function (ok) { toast(ok ? '결과를 복사했습니다.' : '복사가 차단되었습니다.', !ok); });
          });
          var dl = $('#aiiDl');
          if (dl) dl.addEventListener('click', function () { downloadText(j.text, '딜브릿지_AI분석_' + when.replace(/[: ]/g, '') + '.md'); });
          var tt = $('#aiiTime'); if (tt) tt.textContent = '기준 ' + when;
          try { if (window.naiMap && window.naiMap.log) window.naiMap.log('ai_analysis', 'inline|' + S.ctx.scope + '|' + (S.ctx.assetId || '')); } catch (e) { /* noop */ }
          return;
        }
        renderFailure(j || {});
      });
  }

  function downloadText(text, name) {
    try {
      var blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    } catch (e) { toast('파일 저장이 차단되었습니다.', true); }
  }

  var FAIL_LABEL = {
    no_api_key: '서버에 AI 키가 아직 없습니다',
    no_server: '서버 주소(SYNC_URL)가 설정되지 않았습니다',
    no_token: '접속 세션이 없습니다',
    forbidden: '이 계정에는 AI 권한이 없습니다',
    quota_exceeded: '오늘 호출 한도를 넘었습니다',
    model_not_found: '설정된 모델명을 쓸 수 없습니다',
    image_model_unsupported: '이미지 모델을 쓸 수 없습니다',
    upstream_error: 'AI 서버 오류',
    network: '서버에 닿지 못했습니다',
    aborted: '요청을 취소했습니다',
    bad_request: '요청 형식 오류',
    unknown_action: '서버에 AI 프록시가 아직 없습니다',
    unauthorized: '접속 세션이 만료되었습니다',
    readonly: '이 계정에는 AI 권한이 없습니다'
  };

  /* 구버전 서버(라우팅 미배포)에서 특히 도움이 되는 안내 */
  var FAIL_HINT = {
    unknown_action: 'Apps Script 에 AiProxy.gs 를 추가하고 Code.gs 라우팅 4줄을 넣은 뒤 새 버전(v17)으로 배포하면 이 창에서 바로 분석됩니다. 지금은 아래 [프롬프트 복사] → 모두의 AI(에이닷올·톡톡박사·이음큐브)·피클 로 그대로 진행할 수 있습니다.',
    readonly: '관리자·사용 제한 계정으로 접속하거나 관리자에게 AI 범위(valuation·map) 부여를 요청하세요.',
    unauthorized: '접속코드로 다시 로그인한 뒤 시도해 주세요.'
  };

  function renderFailure(j) {
    var res = $('#aiiResult'), meta = $('#aiiMeta');
    var code = j.code || 'error';
    var label = FAIL_LABEL[code] || 'AI 호출 실패';
    var hint = j.hint || FAIL_HINT[code] || '';
    var body = j.message || (code === 'unknown_action'
      ? '서버(Apps Script)가 이 요청을 모릅니다 — AI 프록시가 아직 배포되지 않았습니다.'
      : '잠시 후 다시 시도해 주세요.');
    meta.innerHTML = '<span class="aii-chip off">' + esc(label) + '</span>' + (code ? '<span class="aii-chip">' + esc(code) + '</span>' : '');
    res.innerHTML = [
      '<div class="aii-fail">',
      '  <div class="aii-fail-h">⚠️ ' + esc(label) + '</div>',
      '  <div class="aii-fail-b">' + esc(body) + '</div>',
      hint ? '  <div class="aii-fail-hint">' + esc(hint) + '</div>' : '',
      '  <div class="aii-fail-acts">',
      '    <button type="button" class="aii-btn main" data-fb="copy">프롬프트 복사</button>',
      '    <button type="button" class="aii-btn" data-fb="adot">에이닷올</button>',
      '    <button type="button" class="aii-btn" data-fb="kakao">톡톡박사</button>',
      '    <button type="button" class="aii-btn" data-fb="kt">이음큐브</button>',
      '    <button type="button" class="aii-btn ghost" data-fb="retry">다시 시도</button>',
      '  </div>',
      '  <div class="aii-fail-note">기존 방식(프롬프트 복사 → 새 창)은 그대로 쓸 수 있습니다. 서버 AI가 켜지면 이 창에서 바로 결과가 나옵니다.</div>',
      '</div>'
    ].join('\n');
    $$('[data-fb]', res).forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-fb');
        if (k === 'copy') { copyText($('#aiiPrompt').value).then(function (ok) { toast(ok ? '프롬프트를 복사했습니다.' : '복사가 차단되었습니다.', !ok); }); return; }
        if (k === 'adot' || k === 'kakao' || k === 'kt') { openExternal(k); return; }
        if (k === 'retry') run();
      });
    });
  }

  /* ───────────────────────────── CTA 버튼 주입 ───────────────────────────── */
  /* ai.js 가 그리는 .ai-cta(물건 상세)·.mt-cta-r(AI 매칭) 안에 버튼을 덧붙입니다.
     ai.js 를 고치지 않아도 되고, 이미 버튼이 있으면 건너뜁니다. */
  function injectButtons() {
    $$('.ai-cta').forEach(function (box) {
      if ($('[data-ai-inline]', box)) return;
      var row = $('.ai-cta-row', box);
      if (!row) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'aii-cta-btn';
      b.setAttribute('data-ai-inline', 'detail');
      b.innerHTML = '⚡ 인라인 AI 분석 <span class="aii-cta-sub">이 창에서 바로</span>';
      b.title = '새 탭 없이 이 창에서 AI 분석 — 서버 AI가 꺼져 있으면 프롬프트 복사 폴백을 안내합니다';
      row.appendChild(b);
    });
    $$('.mt-cta-r').forEach(function (box) {
      if ($('[data-ai-inline]', box)) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'aii-cta-btn slim';
      b.setAttribute('data-ai-inline', 'match');
      b.innerHTML = '⚡ 인라인 AI 분석';
      var host = $('.mt-ai-alt', box) || box;
      host.appendChild(b);
    });
  }

  function mount() {
    injectButtons();
    if (S.mounted) return;
    S.mounted = true;
    /* 상세 패널·매칭 결과는 다시 그려지므로 DOM 변화를 지켜봅니다 */
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () {
        if (S._mt) return;
        S._mt = setTimeout(function () { S._mt = null; injectButtons(); }, 120);
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var btn = t.closest('[data-ai-inline]');
      if (!btn) return;
      e.preventDefault();
      var scope = btn.getAttribute('data-ai-inline') || 'detail';
      var a = scope === 'match' ? null : currentAsset();
      open({ scope: scope, title: scope === 'match' ? 'AI 매물 매칭 · 후보 심층검토' : (a && a.name) || '', assetId: a && a.id ? a.id : '' });
    });
  }

  /* ───────────────────────────── 공개 API ───────────────────────────── */
  window.NAI_AI_INLINE = {
    open: open,
    close: close,
    ask: ask,
    renderMass: renderMass,
    status: status,
    isReady: isReady,
    promptFor: promptFor,
    mdToHtml: mdToHtml,
    mount: mount,
    state: S
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
